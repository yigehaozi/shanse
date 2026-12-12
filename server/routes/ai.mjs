import {
  AI_PROVIDERS,
  DEFAULT_AI_MODELS,
  DEFAULT_AI_PROVIDER_URLS,
  maskApiKeyPreview,
  normalizeAiSettings,
} from '../ai-config.mjs';
import { AiProviderError, listAiModels, testAiConnection } from '../ai-provider.mjs';
import {
  THREAD_AI_SUMMARY_MIN_REPLIES,
  generateThreadAiSummary,
  getThreadAiSummary,
  getUserAiQuotaStatus,
} from '../ai-service.mjs';
import { ensureAiAssistantUser } from '../db.mjs';
import { getBizDate } from '../economy-config.mjs';
import { ApiError, fields, invalid, pageParams, readJsonBody, writeAuditLog } from '../http-utils.mjs';
import { queryAiAssistantActivities } from '../queries.mjs';
import {
  getSecretSetting,
  getSiteSettings,
  hasSecretSetting,
  setRawSetting,
  setSecretSetting,
} from '../settings.mjs';

const VALID_SCENES = new Set(['circle_thread', 'circle_reply', 'post_comment', 'guestbook']);
const VALID_STATUSES = new Set(['pending', 'generating', 'completed', 'failed', 'cancelled']);

export async function handleAiRoutes(ctx) {
  const { req, url, path, method, db, config, send, auth, ip } = ctx;

  // ── 1. Public/Member Lightweight Invocation Status Polling (GET /api/ai/invocations/:id) ──
  const invMatch = /^\/api\/ai\/invocations\/([^/]+)$/.exec(path);
  if (invMatch && (method === 'GET' || method === 'HEAD')) {
    const id = decodeURIComponent(invMatch[1]).trim();
    if (!id || id.length > 64) invalid();
    const row = db
      .prepare(
        `SELECT inv.id, inv.scene, inv.thread_id, inv.post_id, inv.source_id, inv.reply_id,
                inv.status, inv.model, inv.coin_cost, inv.coin_refunded,
                inv.latency_ms, inv.error_code, inv.created_at, inv.completed_at,
                c.visibility AS circle_visibility
         FROM ai_invocations inv
         LEFT JOIN circles c ON c.id = inv.circle_id
         WHERE inv.id = ?`,
      )
      .get(id);
    if (!row) throw new ApiError(404, 'not_found');

    // Protect private circles from unauthorized status probing
    if (row.circle_visibility && row.circle_visibility !== 'public') {
      const viewer = auth.currentMember(req) || auth.currentUser(req, 'admin');
      if (!viewer) throw new ApiError(403, 'forbidden');
    }

    const aiCfg = getSiteSettings(db).ai;
    send(200, {
      invocation: {
        id: row.id,
        scene: row.scene,
        threadId: row.thread_id || null,
        postId: row.post_id || null,
        sourceId: row.source_id,
        replyId: row.reply_id || null,
        status: row.status,
        displayName: aiCfg.displayName,
        model: aiCfg.showModelBadge ? row.model || aiCfg.model : '',
        coinCost: Number(row.coin_cost || 0),
        coinRefunded: Boolean(row.coin_refunded),
        latencyMs: Number(row.latency_ms || 0),
        errorCode: row.error_code || '',
        createdAt: row.created_at,
        completedAt: row.completed_at || null,
      },
    });
    return true;
  }

  // ── 2. Authenticated Member AI Quota & Cost Summary (GET /api/ai/quota) ──
  if (path === '/api/ai/quota' && (method === 'GET' || method === 'HEAD')) {
    const viewer = auth.currentMember(req) || auth.currentUser(req, 'admin');
    if (!viewer) throw new ApiError(401, 'unauthorized');
    const quota = getUserAiQuotaStatus(db, viewer);
    send(200, { quota });
    return true;
  }

  // ── 2b. Public Paginated AI Assistance History (GET /api/ai/activities) ──
  if (path === '/api/ai/activities' && (method === 'GET' || method === 'HEAD')) {
    const scene = String(url.searchParams.get('scene') || 'all').trim();
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 8);
    const data = queryAiAssistantActivities(db, { scene, page, limit });
    send(200, data);
    return true;
  }

  // ── 2c. Long-Thread AI TL;DR Summary (GET/POST /api/ai/threads/:id/summary) ──
  const summaryMatch = /^\/api\/ai\/threads\/([^/]+)\/summary$/.exec(path);
  if (summaryMatch) {
    const threadId = decodeURIComponent(summaryMatch[1]).trim();
    if (!threadId || threadId.length > 64) invalid();
    const thread = db
      .prepare(
        `SELECT t.id, t.circle_id, t.reply_count, t.status, c.visibility AS board_visibility, c.status AS board_status
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         WHERE t.id = ? AND t.status = 'published' AND c.status != 'deleted'`,
      )
      .get(threadId);
    if (!thread) throw new ApiError(404, 'not_found');

    const viewer = auth.currentMember(req) || auth.currentUser(req, 'admin');
    const isStaff = Boolean(viewer && (viewer.role === 'admin' || viewer.role === 'moderator'));
    if (!isStaff && thread.board_visibility !== 'public') {
      if (!viewer) throw new ApiError(403, 'forbidden');
      const mem = db
        .prepare('SELECT status FROM circle_members WHERE circle_id = ? AND user_id = ?')
        .get(thread.circle_id, viewer.id);
      if (!mem || (mem.status !== 'active' && mem.status !== 'muted')) {
        throw new ApiError(403, 'forbidden');
      }
    }

    const aiCfg = getSiteSettings(db).ai;
    const aiReady = Boolean(aiCfg?.enabled && hasSecretSetting(db, 'aiApiKey'));
    const replyCount = Number(thread.reply_count || 0);
    const eligible = aiReady && (isStaff ? replyCount >= 1 : replyCount >= THREAD_AI_SUMMARY_MIN_REPLIES);

    if (method === 'GET' || method === 'HEAD') {
      const summary = getThreadAiSummary(db, thread.id);
      send(200, {
        summary,
        aiReady,
        eligible,
        minReplies: THREAD_AI_SUMMARY_MIN_REPLIES,
        replyCount,
      });
      return true;
    }

    if (method === 'POST') {
      const requester = auth.requireMember(req);
      if (typeof ctx.rateLimit === 'function') {
        ctx.rateLimit(req, 'submit');
      }
      const input = await readJsonBody(req, 4096).catch(() => ({}));
      const forceRefresh = Boolean(input && input.refresh === true);
      try {
        const summary = await generateThreadAiSummary(db, {
          threadId: thread.id,
          requester,
          encryptionSecret: config.encryptionSecret,
          forceRefresh,
          fetchImpl: config.aiFetchImpl || config.fetchImpl || globalThis.fetch,
        });
        send(200, {
          ok: true,
          summary,
          minReplies: THREAD_AI_SUMMARY_MIN_REPLIES,
          replyCount,
        });
      } catch (err) {
        if (err instanceof AiProviderError) {
          throw new ApiError(err.code === 'ai_not_configured' ? 503 : 502, err.code);
        }
        if (err?.status) {
          throw new ApiError(err.status, err.message || 'summary_failed', err.extra || null);
        }
        throw err;
      }
      return true;
    }
  }

  // ── 3. Admin AI Config Read/Write (/api/admin/ai/config) ──
  if (path === '/api/admin/ai/config') {
    if (method === 'GET' || method === 'HEAD') {
      auth.requirePermission(req, 'settings:manage');
      const full = getSiteSettings(db);
      const rawKey = getSecretSetting(db, 'aiApiKey', config.encryptionSecret);
      send(200, {
        config: {
          ...full.ai,
          hasApiKey: hasSecretSetting(db, 'aiApiKey'),
          apiKeyPreview: maskApiKeyPreview(rawKey),
        },
        defaults: {
          providers: AI_PROVIDERS,
          providerUrls: DEFAULT_AI_PROVIDER_URLS,
          providerModels: DEFAULT_AI_MODELS,
        },
      });
      return true;
    }

    if (method === 'PUT') {
      const admin = auth.requirePermission(req, 'settings:manage');
      const input = await readJsonBody(req, 65536);
      fields(
        input,
        [
          'enabled',
          'provider',
          'baseUrl',
          'model',
          'displayName',
          'bio',
          'systemPrompt',
          'temperature',
          'maxTokens',
          'timeoutSec',
          'maxContextChars',
          'maxHistoryTurns',
          'showModelBadge',
          'scenes',
          'access',
          'apiKey',
          'clearApiKey',
        ],
        [],
      );

      if (typeof input.baseUrl === 'string' && input.baseUrl.trim()) {
        try {
          const u = new URL(input.baseUrl.trim());
          if (u.protocol !== 'http:' && u.protocol !== 'https:') invalid('invalid_base_url');
        } catch {
          invalid('invalid_base_url');
        }
      }

      const current = getSiteSettings(db).ai;
      const merged = normalizeAiSettings({
        ...current,
        ...input,
        scenes: {
          ...current.scenes,
          ...(input.scenes && typeof input.scenes === 'object' ? input.scenes : {}),
        },
        access: {
          ...current.access,
          ...(input.access && typeof input.access === 'object' ? input.access : {}),
        },
      });

      setRawSetting(db, 'ai', merged, false);

      if (input.clearApiKey === true) {
        setSecretSetting(db, 'aiApiKey', '', config.encryptionSecret);
      } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
        setSecretSetting(db, 'aiApiKey', input.apiKey.trim(), config.encryptionSecret);
      }

      ensureAiAssistantUser(db, merged);

      writeAuditLog(db, {
        user: admin,
        action: 'ai.config.update',
        targetType: 'settings',
        targetId: 'ai',
        meta: {
          enabled: merged.enabled,
          provider: merged.provider,
          model: merged.model,
          scenes: merged.scenes,
          coinCost: merged.access.coinCost,
          updatedKey: Boolean(input.clearApiKey || (typeof input.apiKey === 'string' && input.apiKey.trim())),
        },
        ip,
      });

      const savedKey = getSecretSetting(db, 'aiApiKey', config.encryptionSecret);
      send(200, {
        config: {
          ...merged,
          hasApiKey: hasSecretSetting(db, 'aiApiKey'),
          apiKeyPreview: maskApiKeyPreview(savedKey),
        },
      });
      return true;
    }
  }

  // ── 4. Admin AI Connection Test (POST /api/admin/ai/test) ──
  if (path === '/api/admin/ai/test' && method === 'POST') {
    const admin = auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 32768);
    fields(input, ['provider', 'baseUrl', 'model', 'apiKey', 'timeoutSec'], []);

    const current = getSiteSettings(db).ai;
    const merged = normalizeAiSettings({
      ...current,
      ...(input.provider ? { provider: input.provider } : {}),
      ...(typeof input.baseUrl === 'string' && input.baseUrl.trim() ? { baseUrl: input.baseUrl } : {}),
      ...(typeof input.model === 'string' && input.model.trim() ? { model: input.model } : {}),
      ...(input.timeoutSec !== undefined ? { timeoutSec: input.timeoutSec } : {}),
    });

    const effectiveKey =
      typeof input.apiKey === 'string' && input.apiKey.trim()
        ? input.apiKey.trim()
        : getSecretSetting(db, 'aiApiKey', config.encryptionSecret);

    if (!effectiveKey) {
      throw new ApiError(400, 'ai_missing_api_key');
    }

    try {
      const result = await testAiConnection({
        provider: merged.provider,
        baseUrl: merged.baseUrl,
        apiKey: effectiveKey,
        model: merged.model,
        timeoutMs: Math.min(35000, (merged.timeoutSec || 30) * 1000),
        fetchImpl: config.aiFetch || globalThis.fetch,
      });
      writeAuditLog(db, {
        user: admin,
        action: 'ai.config.test',
        targetType: 'settings',
        targetId: 'ai',
        meta: { ok: true, provider: merged.provider, model: result.model, latencyMs: result.latencyMs },
        ip,
      });
      send(200, {
        ok: true,
        provider: merged.provider,
        model: result.model,
        reply: result.content.slice(0, 260),
        latencyMs: result.latencyMs,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
      });
    } catch (err) {
      const code = err instanceof AiProviderError ? err.code : 'ai_bad_gateway';
      const detail = err?.message || 'Connection test failed';
      writeAuditLog(db, {
        user: admin,
        action: 'ai.config.test',
        targetType: 'settings',
        targetId: 'ai',
        meta: { ok: false, provider: merged.provider, model: merged.model, code },
        ip,
      });
      send(200, {
        ok: false,
        provider: merged.provider,
        model: merged.model,
        errorCode: code,
        error: detail,
      });
    }
    return true;
  }

  // ── 4b. Admin AI Dynamic Model Discovery (POST /api/admin/ai/models) ──
  if (path === '/api/admin/ai/models' && method === 'POST') {
    auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 16384);
    fields(input, ['provider', 'baseUrl', 'apiKey'], []);

    const current = getSiteSettings(db).ai;
    const merged = normalizeAiSettings({
      ...current,
      ...(input.provider ? { provider: input.provider } : {}),
      ...(typeof input.baseUrl === 'string' && input.baseUrl.trim() ? { baseUrl: input.baseUrl } : {}),
    });

    const effectiveKey =
      typeof input.apiKey === 'string' && input.apiKey.trim()
        ? input.apiKey.trim()
        : getSecretSetting(db, 'aiApiKey', config.encryptionSecret);

    if (!effectiveKey) {
      throw new ApiError(400, 'ai_missing_api_key');
    }

    try {
      const result = await listAiModels({
        provider: merged.provider,
        baseUrl: merged.baseUrl,
        apiKey: effectiveKey,
        timeoutMs: 15000,
        fetchImpl: config.aiFetch || globalThis.fetch,
      });
      send(200, {
        ok: true,
        provider: merged.provider,
        models: result.models,
        latencyMs: result.latencyMs,
      });
    } catch (err) {
      const code = err instanceof AiProviderError ? err.code : 'ai_bad_gateway';
      send(200, {
        ok: false,
        provider: merged.provider,
        models: [],
        errorCode: code,
        error: err?.message || 'Failed to list models',
      });
    }
    return true;
  }

  // ── 5. Admin AI Invocation Logs & Usage KPIs (GET /api/admin/ai/invocations) ──
  if (path === '/api/admin/ai/invocations' && (method === 'GET' || method === 'HEAD')) {
    auth.requirePermission(req, 'settings:manage');
    const { offset, limit } = pageParams(url, 25, 100);
    const sceneFilter = String(url.searchParams.get('scene') || '').trim();
    const statusFilter = String(url.searchParams.get('status') || '').trim();

    const where = ['1 = 1'];
    const params = [];
    if (sceneFilter && VALID_SCENES.has(sceneFilter)) {
      where.push('inv.scene = ?');
      params.push(sceneFilter);
    }
    if (statusFilter && VALID_STATUSES.has(statusFilter)) {
      where.push('inv.status = ?');
      params.push(statusFilter);
    }
    const whereSql = where.join(' AND ');

    const total = Number(
      db.prepare(`SELECT COUNT(*) AS c FROM ai_invocations inv WHERE ${whereSql}`).get(...params)?.c || 0,
    );
    const rows = db
      .prepare(
        `SELECT inv.*,
                u.uid AS trigger_uid, u.username AS trigger_username, u.display_name AS trigger_display_name,
                c.slug AS circle_slug, c.name AS circle_name,
                p.slug AS post_slug, p.title AS post_title
         FROM ai_invocations inv
         LEFT JOIN users u ON u.id = inv.trigger_user_id
         LEFT JOIN circles c ON c.id = inv.circle_id
         LEFT JOIN posts p ON p.id = inv.post_id
         WHERE ${whereSql}
         ORDER BY inv.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);

    const settings = getSiteSettings(db);
    const tz = settings.economy?.timezone || 'Asia/Shanghai';
    const todayDate = getBizDate(new Date(), tz);
    const todayStartIso = (() => {
      try {
        const d = new Date(`${todayDate}T00:00:00+08:00`);
        if (!Number.isNaN(d.getTime())) return d.toISOString();
      } catch {
        /* fallback */
      }
      const n = new Date();
      return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())).toISOString();
    })();
    const weekAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const todayRow = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
         FROM ai_invocations WHERE created_at >= ?`,
      )
      .get(todayStartIso);

    const weekRow = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
                COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS tokens,
                COALESCE(SUM(CASE WHEN coin_refunded = 0 THEN coin_cost ELSE 0 END), 0) AS net_coins,
                COALESCE(SUM(CASE WHEN coin_refunded = 1 THEN coin_cost ELSE 0 END), 0) AS refunded_coins,
                COALESCE(AVG(CASE WHEN status = 'completed' AND latency_ms > 0 THEN latency_ms END), 0) AS avg_latency
         FROM ai_invocations WHERE created_at >= ?`,
      )
      .get(weekAgoIso);

    const allTimeRow = db
      .prepare(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS tokens
         FROM ai_invocations`,
      )
      .get();

    const items = rows.map((r) => {
      let linkUrl = '/guestbook';
      if (r.circle_slug && r.thread_id) {
        linkUrl = `/c/${encodeURIComponent(r.circle_slug)}/t/${encodeURIComponent(r.thread_id)}${
          r.reply_id ? `#reply-${encodeURIComponent(r.reply_id)}` : ''
        }`;
      } else if (r.post_slug) {
        linkUrl = `/posts/${encodeURIComponent(r.post_slug)}${
          r.reply_id ? `#comment-${encodeURIComponent(r.reply_id)}` : '#comments'
        }`;
      }
      return {
        id: r.id,
        scene: r.scene,
        status: r.status,
        provider: r.provider,
        model: r.model,
        promptExcerpt: r.prompt_excerpt || '',
        coinCost: Number(r.coin_cost || 0),
        coinRefunded: Boolean(r.coin_refunded),
        promptTokens: Number(r.prompt_tokens || 0),
        completionTokens: Number(r.completion_tokens || 0),
        latencyMs: Number(r.latency_ms || 0),
        errorCode: r.error_code || '',
        errorMessage: r.error_message || '',
        linkUrl,
        triggerUser: r.trigger_user_id
          ? {
              id: r.trigger_user_id,
              uid: r.trigger_uid ?? null,
              username: r.trigger_username || '',
              displayName: r.trigger_display_name || r.trigger_username || '',
            }
          : null,
        createdAt: r.created_at,
        completedAt: r.completed_at || null,
      };
    });

    const weekTotal = Number(weekRow?.total || 0);
    const weekCompleted = Number(weekRow?.completed || 0);

    send(200, {
      items,
      total,
      offset,
      limit,
      hasMore: offset + items.length < total,
      summary: {
        todayTotal: Number(todayRow?.total || 0),
        todayCompleted: Number(todayRow?.completed || 0),
        todayFailed: Number(todayRow?.failed || 0),
        weekTotal,
        weekSuccessRate: weekTotal > 0 ? Math.round((weekCompleted / weekTotal) * 100) : 100,
        weekTokens: Number(weekRow?.tokens || 0),
        weekNetCoins: Number(weekRow?.net_coins || 0),
        weekRefundedCoins: Number(weekRow?.refunded_coins || 0),
        weekAvgLatencyMs: Math.round(Number(weekRow?.avg_latency || 0)),
        allTimeTotal: Number(allTimeRow?.total || 0),
        allTimeTokens: Number(allTimeRow?.tokens || 0),
      },
    });
    return true;
  }

  return false;
}
