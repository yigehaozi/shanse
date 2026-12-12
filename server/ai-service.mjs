import { randomUUID } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { AI_HANDLE, AI_USER_ID } from './ai-config.mjs';
import { AiProviderError, callAiProvider } from './ai-provider.mjs';
import { STAFF_ROLES } from './auth.mjs';
import { dispatchCircleNotification } from './circles-notify.mjs';
import { ensureAiAssistantUser } from './db.mjs';
import { applyLedgerDelta, consumeInventoryQtyTx, withEconomyTx } from './economy.mjs';
import { getBizDate } from './economy-config.mjs';
import { computeWordMatches } from './http-utils.mjs';
import { renderCommentMarkdown, renderReplyMarkdown } from './markdown.mjs';
import { getSecretSetting, getSiteSettings } from './settings.mjs';
import { getSseHub } from './sse-hub.mjs';

const MAX_CONCURRENCY = 3;
const STALE_PENDING_WINDOW_MS = 3 * 60 * 1000;
const RECENT_FAILED_WINDOW_MS = 10 * 60 * 1000;
const MAX_VISION_IMAGES = 4;
const MAX_VISION_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_VISION_TOTAL_BYTES = 8 * 1024 * 1024;
const VISION_EXT_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function isSafeFirstPartyUploadUrl(raw) {
  const s = String(raw || '').trim();
  return s.startsWith('/uploads/') && !s.startsWith('//') && !s.includes('..') && !s.includes('\\');
}

function extractFirstPartyImageUrls({ imagesJson = '', markdown = '', coverUrl = '' } = {}) {
  const urls = [];
  const seen = new Set();
  const pushUrl = (u) => {
    const clean = String(u || '').split('?')[0].split('#')[0].trim();
    if (!isSafeFirstPartyUploadUrl(clean) || seen.has(clean)) return;
    seen.add(clean);
    urls.push(clean);
  };

  if (imagesJson) {
    try {
      const parsed = typeof imagesJson === 'string' ? JSON.parse(imagesJson) : imagesJson;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          pushUrl(typeof item === 'string' ? item : item?.url);
        }
      }
    } catch {
      /* ignore malformed json */
    }
  }

  if (markdown && typeof markdown === 'string') {
    const mdImgRe = /!\[[^\]]*\]\(\s*([^)\s]+)[^)]*\)/g;
    let m;
    while ((m = mdImgRe.exec(markdown)) !== null) {
      pushUrl(m[1]);
    }
  }

  if (coverUrl) pushUrl(coverUrl);
  return urls;
}

/**
 * Safely reads first-party uploaded images from local disk (strictly confined under uploadsDir,
 * never fetches remote URLs -> zero SSRF risk) for multimodal vision-capable LLM calls.
 */
function loadFirstPartyVisionImages(urls, uploadsDir, maxCount = MAX_VISION_IMAGES) {
  if (!Array.isArray(urls) || urls.length === 0) return [];
  const safeRoot = resolve(uploadsDir || process.env.UPLOADS_DIR || 'data/uploads');
  const out = [];
  let totalBytes = 0;

  for (const rawUrl of urls) {
    if (out.length >= maxCount) break;
    if (!isSafeFirstPartyUploadUrl(rawUrl)) continue;
    const relPath = rawUrl.slice('/uploads/'.length);
    const mimeType = VISION_EXT_MIME[extname(relPath).toLowerCase()];
    if (!mimeType) continue;
    const fullPath = resolve(safeRoot, relPath);
    if (fullPath !== safeRoot && !fullPath.startsWith(safeRoot + sep)) continue;
    try {
      const st = statSync(fullPath);
      if (!st.isFile() || st.size <= 0 || st.size > MAX_VISION_IMAGE_BYTES) continue;
      if (totalBytes + st.size > MAX_VISION_TOTAL_BYTES) continue;
      const buf = readFileSync(fullPath);
      totalBytes += buf.byteLength;
      out.push({ mimeType, base64: buf.toString('base64') });
    } catch {
      /* skip missing or unreadable upload file */
    }
  }
  return out;
}

/** Per-DB in-memory bounded concurrency queue (clean isolation across tests & restarts) */
const dbQueues = new WeakMap();

function getQueueState(db) {
  let state = dbQueues.get(db);
  if (!state) {
    state = {
      running: 0,
      pending: [],
      idleResolvers: [],
    };
    dbQueues.set(db, state);
  }
  return state;
}

export function waitForAiQueueIdle(db, timeoutMs = 15000) {
  const state = getQueueState(db);
  if (state.running === 0 && state.pending.length === 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Timed out waiting for AI queue to drain'));
    }, timeoutMs);
    state.idleResolvers.push(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function checkIdle(state) {
  if (state.running === 0 && state.pending.length === 0 && state.idleResolvers.length > 0) {
    const list = state.idleResolvers.splice(0, state.idleResolvers.length);
    for (const fn of list) fn();
  }
}

/**
 * Detects `@ai` (case-insensitive) in user Markdown/text while ignoring fenced code blocks,
 * inline code spans, email addresses (e.g. foo@ai.com), and Markdown link URLs.
 */
export function hasAiMention(markdown) {
  const raw = String(markdown || '');
  if (!raw || !raw.includes('@')) return false;
  const stripped = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, ' $1 ');
  const re = new RegExp(`(?:^|[\\s(（\\[【,，。.;；:：!！?？])@${AI_HANDLE}(?![A-Za-z0-9._%+-])`, 'i');
  return re.test(stripped);
}

function stripAiMentionNoise(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function clipText(str, maxChars) {
  const clean = String(str || '').trim();
  if (!clean) return '';
  const chars = [...clean];
  if (chars.length <= maxChars) return clean;
  return `${chars.slice(0, Math.max(0, maxChars - 1)).join('')}…`;
}

/**
 * Zero-vector-DB site-wide RAG over public SQLite FTS5 tables.
 * Strictly excludes drafts, encrypted posts, private/restricted boards, paid locked_content_md, and PII.
 */
export function retrieveSiteRagContext(db, queryText, { excludeThreadId = '', excludePostId = '' } = {}) {
  const cleaned = String(queryText || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/@ai\b/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';

  const rawTokens = cleaned.split(' ').filter((tok) => tok.length >= 2);
  const uniqueTokens = [];
  const seen = new Set();
  for (const tok of rawTokens) {
    const low = tok.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    uniqueTokens.push(tok.slice(0, 24));
    if (uniqueTokens.length >= 5) break;
  }
  if (uniqueTokens.length === 0) return '';

  const ftsQuery = uniqueTokens.map((t) => `"${t.replace(/"/g, '')}"`).join(' OR ');
  const snippets = [];

  try {
    const postRows = db
      .prepare(
        `SELECT p.id, p.slug, p.title, p.excerpt
         FROM posts_fts f
         JOIN posts p ON p.rowid = f.rowid
         WHERE posts_fts MATCH ?
           AND p.status = 'published'
           AND COALESCE(p.access_password_hash, '') = ''
           AND p.id != ?
         ORDER BY bm25(posts_fts)
         LIMIT 2`,
      )
      .all(ftsQuery, excludePostId || '');
    for (const p of postRows) {
      snippets.push(
        `- [站内文章] 《${clipText(p.title, 60)}》 (/posts/${encodeURIComponent(p.slug)}): ${clipText(p.excerpt || '', 160)}`,
      );
    }
  } catch {
    /* FTS query parse or table unavailable; ignore gracefully */
  }

  try {
    const threadRows = db
      .prepare(
        `SELECT t.id, t.title, t.content_md, c.name AS board_name
         FROM circle_threads_fts f
         JOIN circle_threads t ON t.rowid = f.rowid
         JOIN circles c ON c.id = t.circle_id
         WHERE circle_threads_fts MATCH ?
           AND t.status = 'published'
           AND c.status = 'active'
           AND c.visibility = 'public'
           AND COALESCE(t.unlock_price, 0) = 0
           AND COALESCE(t.locked_content_md, '') = ''
           AND t.id != ?
         ORDER BY bm25(circle_threads_fts)
         LIMIT 2`,
      )
      .all(ftsQuery, excludeThreadId || '');
    for (const th of threadRows) {
      snippets.push(
        `- [公开论坛·${clipText(th.board_name, 20)}] 《${clipText(th.title, 60)}》 (/t/${encodeURIComponent(th.id)}): ${clipText(th.content_md || '', 160)}`,
      );
    }
  } catch {
    /* ignore FTS error */
  }

  if (snippets.length === 0) return '';
  return clipText(`[站内公开知识参考（仅作补充，引用时请附站内路径）]\n${snippets.join('\n')}`, 920);
}

function sceneKeyForInvocation(scene) {
  if (scene === 'circle_thread' || scene === 'circle_reply') return 'circles';
  if (scene === 'post_comment') return 'comments';
  if (scene === 'guestbook') return 'guestbook';
  return '';
}

function getTodayUtcRangeForTz(tz = 'Asia/Shanghai') {
  const bizDate = getBizDate(new Date(), tz);
  // Query by created_at >= start of day in site timezone (fallback safely to last 24h boundary if needed)
  try {
    const startUtc = new Date(`${bizDate}T00:00:00+08:00`);
    if (tz === 'Asia/Shanghai' && !Number.isNaN(startUtc.getTime())) {
      return { bizDate, startIso: startUtc.toISOString() };
    }
  } catch {
    /* fallback below */
  }
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { bizDate, startIso: start.toISOString() };
}

function getEnabledWords(db) {
  try {
    return db
      .prepare('SELECT id, text, enabled FROM words WHERE enabled = 1')
      .all()
      .map((w) => ({ ...w, enabled: true }));
  } catch {
    return [];
  }
}

export function getUserAiQuotaStatus(db, user) {
  const settings = getSiteSettings(db);
  const aiCfg = settings.ai;
  const tz = settings.economy?.timezone || 'Asia/Shanghai';
  const { startIso } = getTodayUtcRangeForTz(tz);
  const isStaff = Boolean(user && STAFF_ROLES.includes(user.role));
  const exempt = Boolean(isStaff && aiCfg.access.staffExempt);

  const globalUsed = Number(
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM ai_invocations
         WHERE status IN ('pending', 'generating', 'completed') AND created_at >= ?`,
      )
      .get(startIso)?.c || 0,
  );

  let userUsed = 0;
  let cooldownRemainingSec = 0;
  let dailyUserBonus = 0;
  let aiFreePassCount = 0;
  const bizDate = getBizDate(new Date(), tz);
  if (user?.id) {
    const uBonus = db
      .prepare('SELECT ai_quota_bonus_date, ai_quota_bonus_amount, ai_cooldown_cleared_at FROM users WHERE id = ?')
      .get(user.id);
    if (uBonus?.ai_quota_bonus_date === bizDate) {
      dailyUserBonus = Math.max(0, Number(uBonus.ai_quota_bonus_amount || 0));
    }
    const passRow = db
      .prepare("SELECT quantity FROM user_inventory WHERE user_id = ? AND item_key = 'ai_free_pass'")
      .get(user.id);
    aiFreePassCount = Math.max(0, Number(passRow?.quantity || 0));

    userUsed = Number(
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM ai_invocations
           WHERE trigger_user_id = ? AND status IN ('pending', 'generating', 'completed') AND created_at >= ?`,
        )
        .get(user.id, startIso)?.c || 0,
    );
    const last = db
      .prepare(
        `SELECT created_at FROM ai_invocations
         WHERE trigger_user_id = ? AND status IN ('pending', 'generating', 'completed')
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(user.id);
    if (last?.created_at && aiCfg.access.cooldownSeconds > 0 && !exempt) {
      const lastMs = Date.parse(last.created_at);
      const clearedMs = uBonus?.ai_cooldown_cleared_at ? Date.parse(uBonus.ai_cooldown_cleared_at) : 0;
      if (!Number.isFinite(clearedMs) || clearedMs < lastMs) {
        const elapsedSec = Math.floor((Date.now() - lastMs) / 1000);
        if (elapsedSec < aiCfg.access.cooldownSeconds) {
          cooldownRemainingSec = Math.max(1, aiCfg.access.cooldownSeconds - elapsedSec);
        }
      }
    }
  }

  const effectiveDailyUserLimit = aiCfg.access.dailyUserLimit + dailyUserBonus;

  return {
    enabled: Boolean(aiCfg.enabled),
    exempt,
    minLevel: aiCfg.access.minLevel,
    userLevel: Number(user?.coin_level || 1),
    coinCost: exempt ? 0 : aiCfg.access.coinCost,
    aiFreePassCount,
    cooldownSeconds: exempt ? 0 : aiCfg.access.cooldownSeconds,
    cooldownRemainingSec,
    dailyUserBaseLimit: aiCfg.access.dailyUserLimit,
    dailyUserBonus,
    dailyUserLimit: effectiveDailyUserLimit,
    dailyUserUsed: userUsed,
    dailyUserRemaining: exempt ? effectiveDailyUserLimit : Math.max(0, effectiveDailyUserLimit - userUsed),
    dailyGlobalLimit: aiCfg.access.dailyGlobalLimit,
    dailyGlobalUsed: globalUsed,
    dailyGlobalRemaining: Math.max(0, aiCfg.access.dailyGlobalLimit - globalUsed),
  };
}

function refundInvocationCoins(db, inv, reasonNote = '@AI 助手回复失败，山石已自动原路退还') {
  if (!inv || Number(inv.coin_cost || 0) <= 0 || Number(inv.coin_refunded || 0) === 1) return false;
  const settings = getSiteSettings(db);
  const tz = settings.economy?.timezone || 'Asia/Shanghai';
  const bizDate = getBizDate(new Date(), tz);
  let refunded = false;
  withEconomyTx(db, () => {
    const fresh = db
      .prepare('SELECT id, trigger_user_id, coin_cost, coin_refunded FROM ai_invocations WHERE id = ?')
      .get(inv.id);
    if (!fresh || Number(fresh.coin_cost || 0) <= 0 || Number(fresh.coin_refunded || 0) === 1) return;
    const res = applyLedgerDelta(db, {
      userId: fresh.trigger_user_id,
      delta: Number(fresh.coin_cost),
      kind: 'ai_invoke_refund',
      bizDate,
      refType: 'ai_invocation',
      refId: fresh.id,
      note: reasonNote,
      meta: { invocationId: fresh.id },
      idempotencyKey: `ai:refund:${fresh.id}`,
      countEarned: false,
      countSpent: false,
    });
    if (res.applied || res.duplicate) {
      db.prepare('UPDATE ai_invocations SET coin_refunded = 1 WHERE id = ?').run(fresh.id);
      refunded = true;
    }
  });
  return refunded;
}

export function recoverStaleAiInvocations(db, notify = null) {
  try {
    const stale = db
      .prepare("SELECT * FROM ai_invocations WHERE status IN ('pending', 'generating')")
      .all();
    const now = new Date().toISOString();
    for (const inv of stale) {
      db.prepare(
        `UPDATE ai_invocations
         SET status = 'failed', error_code = 'server_restarted', error_message = 'Server restarted before completion', completed_at = ?
         WHERE id = ? AND status IN ('pending', 'generating')`,
      ).run(now, inv.id);
      const refunded = refundInvocationCoins(db, inv, '服务重启导致 @AI 生成中断，已自动退还山石');
      if (notify && inv.trigger_user_id) {
        try {
          dispatchCircleNotification(db, notify, {
            recipientId: inv.trigger_user_id,
            actorId: AI_USER_ID,
            type: 'ai_reply',
            circleId: inv.circle_id || null,
            threadId: inv.thread_id || null,
            title: refunded ? '@AI 助手本次生成中断，消耗的山石已自动退还' : '@AI 助手本次生成因服务重启中断',
            excerpt: inv.prompt_excerpt || '',
            linkUrl: resolveFallbackLinkUrl(db, inv),
          });
        } catch {
          /* ignore notification error on startup */
        }
      }
    }
    return stale.length;
  } catch {
    return 0;
  }
}

function resolveFallbackLinkUrl(db, inv) {
  if (inv.thread_id) {
    const row = db
      .prepare('SELECT c.slug FROM circle_threads t JOIN circles c ON c.id = t.circle_id WHERE t.id = ?')
      .get(inv.thread_id);
    if (row?.slug) return `/c/${encodeURIComponent(row.slug)}/t/${encodeURIComponent(inv.thread_id)}`;
  }
  if (inv.post_id) {
    const row = db.prepare('SELECT slug FROM posts WHERE id = ?').get(inv.post_id);
    if (row?.slug) return `/posts/${encodeURIComponent(row.slug)}#comments`;
  }
  return '/guestbook';
}

/**
 * Validates all policies, optionally deducts Shanshi coins atomically, creates the
 * `ai_invocations` record, and schedules background execution.
 * Never throws for normal policy skips — returns `{ status: 'queued' | 'skipped' | 'disabled', ... }`.
 */
export function enqueueAiInvocation(
  db,
  {
    notify,
    encryptionSecret,
    scene,
    triggerUser,
    circleId = null,
    threadId = null,
    postId = null,
    sourceId,
    sourceText,
    linkUrl = '',
    uploadsDir = '',
    fetchImpl = globalThis.fetch,
  },
) {
  if (!sourceId || !hasAiMention(sourceText)) {
    return null;
  }
  if (!triggerUser || !triggerUser.id || triggerUser.is_ai || triggerUser.id === AI_USER_ID) {
    return triggerUser?.is_ai ? null : { status: 'skipped', reason: 'login_required' };
  }
  if (triggerUser.status && triggerUser.status !== 'active') {
    return { status: 'skipped', reason: 'account_restricted' };
  }

  const settings = getSiteSettings(db);
  const aiCfg = settings.ai;
  const sceneKey = sceneKeyForInvocation(scene);
  if (!aiCfg?.enabled || !sceneKey || !aiCfg.scenes?.[sceneKey]) {
    return { status: 'disabled', reason: 'scene_disabled' };
  }

  const apiKey = getSecretSetting(db, 'aiApiKey', encryptionSecret);
  if (!apiKey || !aiCfg.model || !aiCfg.baseUrl) {
    return { status: 'disabled', reason: 'not_configured' };
  }

  // Prevent duplicate invocation on same source
  const dup = db
    .prepare('SELECT id, status FROM ai_invocations WHERE scene = ? AND source_id = ?')
    .get(scene, sourceId);
  if (dup) {
    return { status: 'skipped', reason: 'already_invoked', invocationId: dup.id };
  }

  const freshUser = db
    .prepare('SELECT id, username, display_name, role, status, coin_level, coin_balance, is_ai FROM users WHERE id = ?')
    .get(triggerUser.id);
  if (!freshUser || freshUser.is_ai || freshUser.status !== 'active') {
    return { status: 'skipped', reason: 'account_restricted' };
  }

  const isStaff = STAFF_ROLES.includes(freshUser.role);
  const exempt = Boolean(isStaff && aiCfg.access.staffExempt);

  if (!exempt && Number(freshUser.coin_level || 1) < aiCfg.access.minLevel) {
    return { status: 'skipped', reason: 'level_too_low', minLevel: aiCfg.access.minLevel };
  }

  const quota = getUserAiQuotaStatus(db, freshUser);
  if (!exempt && quota.cooldownRemainingSec > 0) {
    return {
      status: 'skipped',
      reason: 'cooldown',
      retryAfterSec: quota.cooldownRemainingSec,
    };
  }
  if (!exempt && quota.dailyUserUsed >= quota.dailyUserLimit) {
    return {
      status: 'skipped',
      reason: 'user_daily_limit',
      limit: quota.dailyUserLimit,
    };
  }
  if (quota.dailyGlobalUsed >= aiCfg.access.dailyGlobalLimit) {
    return {
      status: 'skipped',
      reason: 'global_daily_limit',
      limit: aiCfg.access.dailyGlobalLimit,
    };
  }

  const effectiveCost = exempt ? 0 : Math.max(0, Number(aiCfg.access.coinCost || 0));
  const invocationId = randomUUID();
  const now = new Date().toISOString();
  const excerpt = clipText(stripAiMentionNoise(sourceText), 140);
  const tz = settings.economy?.timezone || 'Asia/Shanghai';
  const bizDate = getBizDate(new Date(), tz);

  let insufficientCoins = false;
  let usedAiPass = false;
  let chargedCost = effectiveCost;
  let balanceAfter = Number(freshUser.coin_balance || 0);

  withEconomyTx(db, () => {
    // Re-check duplicate inside write transaction
    const existing = db
      .prepare('SELECT id FROM ai_invocations WHERE scene = ? AND source_id = ?')
      .get(scene, sourceId);
    if (existing) return;

    ensureAiAssistantUser(db, aiCfg, now);

    if (effectiveCost > 0) {
      if (consumeInventoryQtyTx(db, freshUser.id, 'ai_free_pass', 1, now)) {
        usedAiPass = true;
        chargedCost = 0;
      } else {
        const balRow = db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(freshUser.id);
        if (Number(balRow?.coin_balance || 0) < effectiveCost) {
          insufficientCoins = true;
          return;
        }
        const charge = applyLedgerDelta(db, {
          userId: freshUser.id,
          delta: -effectiveCost,
          kind: 'ai_invoke_cost',
          bizDate,
          refType: 'ai_invocation',
          refId: invocationId,
          note: `召唤 @${aiCfg.displayName} 协助回答`,
          meta: { scene, sourceId, model: aiCfg.model },
          idempotencyKey: `ai:cost:${invocationId}`,
          countEarned: false,
          countSpent: true,
          createdAt: now,
        });
        if (!charge.applied) {
          insufficientCoins = true;
          return;
        }
        balanceAfter = charge.balanceAfter;
      }
    }

    db.prepare(
      `INSERT INTO ai_invocations (
        id, scene, trigger_user_id, circle_id, thread_id, post_id, source_id,
        status, provider, model, prompt_excerpt, coin_cost, coin_refunded, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, 0, ?)`,
    ).run(
      invocationId,
      scene,
      freshUser.id,
      circleId || null,
      threadId || null,
      postId || null,
      sourceId,
      aiCfg.provider,
      aiCfg.model,
      excerpt,
      chargedCost,
      now,
    );
  });

  if (insufficientCoins) {
    return { status: 'skipped', reason: 'insufficient_coins', coinCost: effectiveCost };
  }

  const queue = getQueueState(db);
  queue.pending.push({
    invocationId,
    notify,
    encryptionSecret,
    linkUrl,
    uploadsDir,
    fetchImpl,
  });
  pumpQueue(db);

  return {
    status: 'queued',
    invocationId,
    coinCost: chargedCost,
    ...(usedAiPass ? { usedAiPass: true } : {}),
    ...(chargedCost > 0 ? { balanceAfter } : {}),
    displayName: aiCfg.displayName,
    model: aiCfg.showModelBadge ? aiCfg.model : '',
  };
}

function pumpQueue(db) {
  const queue = getQueueState(db);
  while (queue.running < MAX_CONCURRENCY && queue.pending.length > 0) {
    const job = queue.pending.shift();
    queue.running += 1;
    Promise.resolve()
      .then(() => runInvocationJob(db, job))
      .catch(() => {
        /* errors are persisted & handled inside runInvocationJob */
      })
      .finally(() => {
        queue.running -= 1;
        if (queue.pending.length > 0) {
          pumpQueue(db);
        } else {
          checkIdle(queue);
        }
      });
  }
}

function buildContextForInvocation(db, inv, aiCfg, uploadsDir = '') {
  const maxChars = Math.max(1000, Number(aiCfg.maxContextChars || 6000));
  const maxTurns = Math.max(0, Number(aiCfg.maxHistoryTurns ?? 8));
  const settings = getSiteSettings(db);
  const siteTitle = settings.siteTitle || '山色';

  if (inv.scene === 'circle_thread') {
    const row = db
      .prepare(
        `SELECT t.id, t.title, t.kind, t.content_md, t.images_json, t.status,
                c.name AS circle_name, COALESCE(NULLIF(c.tagline, ''), c.description_md) AS circle_desc,
                u.display_name AS author_name, u.username AS author_username
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         JOIN users u ON u.id = t.author_id
         WHERE t.id = ? AND t.status = 'published'`,
      )
      .get(inv.source_id);
    if (!row) return null;
    // Note: strictly omit t.locked_content_md so paid/locked secrets (and any images inside it) are NEVER sent to LLMs
    const body = clipText(row.content_md, maxChars);
    const authorLabel = row.author_name || row.author_username || 'Member';
    const imageUrls = extractFirstPartyImageUrls({
      imagesJson: row.images_json,
      markdown: row.content_md,
    });
    const visionImages = loadFirstPartyVisionImages(imageUrls, uploadsDir, MAX_VISION_IMAGES);
    const ragBlock = retrieveSiteRagContext(db, `${row.title} ${row.content_md}`, { excludeThreadId: row.id });
    return {
      messages: [
        {
          role: 'user',
          content: [
            `[场景: 社区论坛板块「${row.circle_name}」新主题]`,
            row.circle_desc ? `板块简介: ${clipText(row.circle_desc, 220)}` : '',
            `主题标题: ${row.title}`,
            `发帖成员: ${authorLabel}`,
            '',
            body,
            ragBlock ? `\n${ragBlock}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          images: visionImages,
        },
      ],
      meta: { threadTitle: row.title, circleName: row.circle_name },
    };
  }

  if (inv.scene === 'circle_reply') {
    const reply = db
      .prepare(
        `SELECT r.id, r.thread_id, r.circle_id, r.parent_id, r.body_md, r.images_json, r.created_at, r.status,
                u.display_name AS author_name, u.username AS author_username
         FROM circle_replies r
         JOIN users u ON u.id = r.author_id
         WHERE r.id = ? AND r.status = 'published'`,
      )
      .get(inv.source_id);
    if (!reply) return null;

    const thread = db
      .prepare(
        `SELECT t.id, t.title, t.content_md, t.images_json, c.name AS circle_name, c.slug AS circle_slug
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         WHERE t.id = ? AND t.status = 'published'`,
      )
      .get(reply.thread_id);
    if (!thread) return null;

    const replyImgUrls = extractFirstPartyImageUrls({
      imagesJson: reply.images_json,
      markdown: reply.body_md,
    });
    const threadImgUrls = extractFirstPartyImageUrls({
      imagesJson: thread.images_json,
      markdown: thread.content_md,
    });

    const rootFloorId = reply.parent_id || reply.id;
    const rootFloor = reply.parent_id
      ? db
          .prepare(
            `SELECT r.id, r.floor_num, r.body_md, r.images_json, r.created_at,
                    u.display_name, u.username, u.is_ai
             FROM circle_replies r
             JOIN users u ON u.id = r.author_id
             WHERE r.id = ? AND r.status = 'published'`,
          )
          .get(reply.parent_id)
      : null;

    const rootFloorImgUrls = rootFloor
      ? extractFirstPartyImageUrls({
          imagesJson: rootFloor.images_json,
          markdown: rootFloor.body_md,
        })
      : [];
    const mergedUrls = [...new Set([...replyImgUrls, ...rootFloorImgUrls, ...threadImgUrls])];
    const visionImages = loadFirstPartyVisionImages(mergedUrls, uploadsDir, MAX_VISION_IMAGES);

    const threadBudget = Math.floor(maxChars * (rootFloor ? 0.32 : 0.42));
    const rootFloorBudget = Math.floor(maxChars * 0.24);
    const historyBudget = Math.floor(maxChars * (rootFloor ? 0.28 : 0.42));
    const messages = [];

    const contextHeaderParts = [
      `[场景: 社区论坛板块「${thread.circle_name}」讨论楼层]`,
      `主题标题: ${thread.title}`,
      `【主贴（#1 楼主）】:\n${clipText(thread.content_md, threadBudget)}`,
    ];
    const ragBlock = retrieveSiteRagContext(db, `${thread.title} ${reply.body_md}`, { excludeThreadId: thread.id });
    if (ragBlock) {
      contextHeaderParts.push(ragBlock);
    }
    if (rootFloor && !rootFloor.is_ai) {
      const rootAuthor = rootFloor.display_name || rootFloor.username || '层主';
      const floorTag = rootFloor.floor_num && rootFloor.floor_num > 0 ? `#${rootFloor.floor_num} ` : '';
      contextHeaderParts.push(
        `【当前所在楼层（${floorTag}层主：${rootAuthor}）】:\n${clipText(rootFloor.body_md, rootFloorBudget)}`,
      );
    }
    const contextHeader = contextHeaderParts.join('\n\n');

    let historyRows = [];
    if (maxTurns > 0) {
      if (reply.parent_id) {
        // Sibling replies inside the current floor (root floor itself is always preserved in contextHeader)
        historyRows = db
          .prepare(
            `SELECT r.id, r.body_md, r.created_at, u.display_name, u.username, u.is_ai
             FROM circle_replies r
             JOIN users u ON u.id = r.author_id
             WHERE r.status = 'published'
               AND r.parent_id = ?
               AND r.created_at <= ?
               AND r.id != ?
             ORDER BY r.created_at ASC, r.id ASC`,
          )
          .all(rootFloorId, reply.created_at, reply.id)
          .slice(-maxTurns);
      } else {
        // Top-level reply: include a few recent published replies for continuity
        historyRows = db
          .prepare(
            `SELECT r.id, r.body_md, r.created_at, u.display_name, u.username, u.is_ai
             FROM circle_replies r
             JOIN users u ON u.id = r.author_id
             WHERE r.thread_id = ? AND r.parent_id IS NULL AND r.status = 'published'
               AND r.created_at <= ? AND r.id != ?
             ORDER BY r.created_at DESC LIMIT ?`,
          )
          .all(reply.thread_id, reply.created_at, reply.id, Math.min(4, maxTurns))
          .reverse();
      }
    }

    const triggerAuthor = reply.author_name || reply.author_username || '成员';
    const hasRootAiTurn = Boolean(rootFloor && rootFloor.is_ai);
    if (historyRows.length === 0 && !hasRootAiTurn) {
      messages.push({
        role: 'user',
        content: `${contextHeader}\n\n【当前提问（${triggerAuthor}）】:\n${clipText(reply.body_md, Math.floor(maxChars * 0.4))}`,
        images: visionImages,
      });
    } else {
      const perTurnBudget = Math.max(220, Math.floor(historyBudget / Math.max(1, historyRows.length)));
      messages.push({ role: 'user', content: contextHeader });
      if (hasRootAiTurn) {
        messages.push({ role: 'assistant', content: clipText(rootFloor.body_md, rootFloorBudget) });
      }
      for (const h of historyRows) {
        if (h.is_ai) {
          messages.push({ role: 'assistant', content: clipText(h.body_md, perTurnBudget) });
        } else {
          messages.push({
            role: 'user',
            content: `[楼内对话] ${h.display_name || h.username}: ${clipText(h.body_md, perTurnBudget)}`,
          });
        }
      }
      messages.push({
        role: 'user',
        content: `【当前提问（${triggerAuthor}）】:\n${clipText(reply.body_md, Math.floor(maxChars * 0.32))}`,
        images: visionImages,
      });
    }

    return {
      messages,
      meta: {
        threadTitle: thread.title,
        circleName: thread.circle_name,
        circleSlug: thread.circle_slug,
        parentReplyId: rootFloorId,
        replyToId: reply.id,
        replyToName: reply.author_name || reply.author_username || '',
      },
    };
  }

  if (inv.scene === 'post_comment') {
    const comment = db
      .prepare("SELECT * FROM comments WHERE id = ? AND status = 'published'")
      .get(inv.source_id);
    if (!comment) return null;

    const post = db
      .prepare(
        `SELECT id, slug, title, excerpt, content_md, cover_url
         FROM posts WHERE id = ? AND status = 'published'`,
      )
      .get(comment.post_id);
    if (!post) return null;

    const postImageUrls = extractFirstPartyImageUrls({
      markdown: post.content_md,
      coverUrl: post.cover_url,
    });
    const postVisionImages = loadFirstPartyVisionImages(postImageUrls, uploadsDir, 2);

    const articleBudget = Math.min(3200, Math.floor(maxChars * 0.55));
    const historyBudget = Math.floor(maxChars * 0.3);
    const rootCommentId = comment.parent_id || comment.id;

    const contextHeader = [
      `[场景: 博客文章评论区]`,
      `文章标题: ${post.title}`,
      post.excerpt ? `文章摘要: ${clipText(post.excerpt, 300)}` : '',
      `文章正文节选:\n${clipText(post.content_md, articleBudget)}`,
    ]
      .filter(Boolean)
      .join('\n');

    let historyRows = [];
    if (maxTurns > 0 && comment.parent_id) {
      historyRows = db
        .prepare(
          `SELECT c.id, c.name, c.body, c.created_at, COALESCE(u.is_ai, 0) AS is_ai
           FROM comments c
           LEFT JOIN users u ON u.id = c.author_user_id
           WHERE c.post_id = ? AND c.status = 'published'
             AND (c.id = ? OR c.parent_id = ?)
             AND c.created_at <= ? AND c.id != ?
           ORDER BY c.created_at ASC, c.id ASC`,
        )
        .all(post.id, rootCommentId, rootCommentId, comment.created_at, comment.id)
        .slice(-maxTurns);
    }

    const messages = [];
    if (historyRows.length === 0) {
      messages.push({
        role: 'user',
        content: `${contextHeader}\n\n读者「${comment.name}」评论：\n${clipText(comment.body, 1500)}`,
        images: postVisionImages,
      });
    } else {
      const perTurn = Math.max(200, Math.floor(historyBudget / historyRows.length));
      messages.push({ role: 'user', content: contextHeader, images: postVisionImages });
      for (const h of historyRows) {
        if (h.is_ai) {
          messages.push({ role: 'assistant', content: clipText(h.body, perTurn) });
        } else {
          messages.push({ role: 'user', content: `${h.name}: ${clipText(h.body, perTurn)}` });
        }
      }
      messages.push({ role: 'user', content: `${comment.name} 追问：\n${clipText(comment.body, 1200)}` });
    }

    return {
      messages,
      meta: {
        postId: post.id,
        postSlug: post.slug,
        postTitle: post.title,
        parentCommentId: rootCommentId,
        replyToId: comment.id,
        replyToName: comment.name,
      },
    };
  }

  if (inv.scene === 'guestbook') {
    const msg = db
      .prepare("SELECT * FROM messages WHERE id = ? AND status = 'published'")
      .get(inv.source_id);
    if (!msg) return null;
    return {
      messages: [
        {
          role: 'user',
          content: [
            `[场景: ${siteTitle} 访客留言墙]`,
            settings.siteDescription ? `站点简介: ${clipText(settings.siteDescription, 240)}` : '',
            `留言人: ${msg.name}`,
            `留言内容:\n${clipText(msg.body, 1000)}`,
            '',
            '请以友好、简洁、贴合社区氛围的口吻回应这条留言（建议 2-4 句话，不超过 260 字）。',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ],
      meta: { messageId: msg.id, authorName: msg.name },
    };
  }

  return null;
}

async function runInvocationJob(db, { invocationId, notify, encryptionSecret, linkUrl, uploadsDir, fetchImpl }) {
  const inv = db.prepare('SELECT * FROM ai_invocations WHERE id = ?').get(invocationId);
  if (!inv || inv.status !== 'pending') return;

  const startedAtMs = Date.now();
  const startedIso = new Date(startedAtMs).toISOString();
  db.prepare("UPDATE ai_invocations SET status = 'generating', started_at = ? WHERE id = ?").run(
    startedIso,
    invocationId,
  );

  const settings = getSiteSettings(db);
  const aiCfg = settings.ai;
  const apiKey = getSecretSetting(db, 'aiApiKey', encryptionSecret);

  const failJob = (code, message, meta = null) => {
    const doneIso = new Date().toISOString();
    const latencyMs = Math.max(1, Number(meta?.latencyMs || 0) || Date.now() - startedAtMs);
    const promptTokens = Number(meta?.promptTokens || 0) || 0;
    const completionTokens = Number(meta?.completionTokens || 0) || 0;
    db.prepare(
      `UPDATE ai_invocations
       SET status = 'failed', error_code = ?, error_message = ?,
           prompt_tokens = ?, completion_tokens = ?, latency_ms = ?, completed_at = ?
       WHERE id = ?`,
    ).run(
      String(code || 'ai_failed').slice(0, 64),
      String(message || '').slice(0, 260),
      promptTokens,
      completionTokens,
      latencyMs,
      doneIso,
      invocationId,
    );

    const refunded = refundInvocationCoins(db, inv);
    if (inv.thread_id) {
      try {
        getSseHub(db).emitToThread(inv.thread_id, 'ai_done', {
          invocationId,
          status: 'failed',
          errorCode: String(code || 'ai_failed').slice(0, 64),
        });
      } catch {
        /* ignore SSE error */
      }
    }
    if (notify && inv.trigger_user_id) {
      try {
        dispatchCircleNotification(db, notify, {
          recipientId: inv.trigger_user_id,
          actorId: AI_USER_ID,
          type: 'ai_reply',
          circleId: inv.circle_id || null,
          threadId: inv.thread_id || null,
          title: refunded
            ? `${aiCfg.displayName} 暂时无法回复，消耗的山石已自动原路退还`
            : `${aiCfg.displayName} 暂时无法完成本次回复`,
          excerpt: clipText(inv.prompt_excerpt || message, 120),
          linkUrl: linkUrl || resolveFallbackLinkUrl(db, inv),
        });
      } catch {
        /* ignore notification error */
      }
    }
  };

  if (!apiKey || !aiCfg.enabled) {
    failJob('ai_not_configured', 'AI assistant is disabled or missing API key');
    return;
  }

  const built = buildContextForInvocation(db, inv, aiCfg, uploadsDir);
  if (!built) {
    failJob('source_unavailable', 'Source content is no longer published');
    return;
  }

  const hasVisionAttachments = built.messages.some((m) => Array.isArray(m.images) && m.images.length > 0);
  let lastDeltaEmitMs = 0;
  const streamOnDelta =
    inv.thread_id && (inv.scene === 'circle_thread' || inv.scene === 'circle_reply')
      ? (_piece, accumulated) => {
          const nowMs = Date.now();
          if (nowMs - lastDeltaEmitMs < 110) return;
          lastDeltaEmitMs = nowMs;
          try {
            getSseHub(db).emitToThread(inv.thread_id, 'ai_delta', {
              invocationId,
              text: accumulated,
            });
          } catch {
            /* ignore SSE error */
          }
        }
      : null;
  const invokeProvider = (msgs) =>
    callAiProvider({
      provider: aiCfg.provider,
      baseUrl: aiCfg.baseUrl,
      apiKey,
      model: aiCfg.model,
      systemPrompt: aiCfg.systemPrompt,
      messages: msgs,
      temperature: aiCfg.temperature,
      maxTokens: aiCfg.maxTokens,
      timeoutMs: (aiCfg.timeoutSec || 45) * 1000,
      onDelta: streamOnDelta,
      fetchImpl: fetchImpl || globalThis.fetch,
    });

  let result;
  try {
    result = await invokeProvider(built.messages);
  } catch (err) {
    // Graceful text-only fallback if admin later switches to a text-only model that rejects image_url payloads
    if (hasVisionAttachments && err instanceof AiProviderError && err.code === 'ai_bad_request') {
      try {
        const textOnlyMsgs = built.messages.map(({ role, content }) => ({ role, content }));
        result = await invokeProvider(textOnlyMsgs);
      } catch (fallbackErr) {
        if (fallbackErr instanceof AiProviderError) {
          failJob(fallbackErr.code, fallbackErr.message, fallbackErr.meta);
        } else {
          failJob('ai_unknown_error', fallbackErr?.message || 'Unexpected error');
        }
        return;
      }
    } else if (err instanceof AiProviderError) {
      failJob(err.code, err.message, err.meta);
      return;
    } else {
      failJob('ai_unknown_error', err?.message || 'Unexpected error');
      return;
    }
  }

  const replyMd = String(result.content || '').trim();
  if (!replyMd) {
    failJob('ai_empty_response', 'Empty model response', {
      latencyMs: result.latencyMs,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
    });
    return;
  }

  // Safety filter against site sensitive words
  const wordHits = computeWordMatches([replyMd], getEnabledWords(db));
  if (wordHits.length > 0) {
    failJob('ai_content_filtered', 'AI output matched moderation word filter');
    return;
  }

  const completedIso = new Date().toISOString();
  const modelLabel = result.model || aiCfg.model;
  let generatedReplyId = null;
  let finalLinkUrl = linkUrl || resolveFallbackLinkUrl(db, inv);
  let notifTitle = `${aiCfg.displayName} 回复了你的提问`;

  try {
    ensureAiAssistantUser(db, aiCfg, completedIso);

    if (inv.scene === 'circle_thread' || inv.scene === 'circle_reply') {
      const threadRow = db
        .prepare(
          `SELECT t.id, t.circle_id, t.title, t.status, c.slug AS circle_slug
           FROM circle_threads t JOIN circles c ON c.id = t.circle_id
           WHERE t.id = ? AND t.status = 'published'`,
        )
        .get(inv.thread_id);
      if (!threadRow) {
        failJob('source_unavailable', 'Circle thread was removed before reply persisted');
        return;
      }

      const replyId = randomUUID();
      const bodyHtml = renderReplyMarkdown(replyMd);
      const parentId = inv.scene === 'circle_reply' ? built.meta.parentReplyId || null : null;
      const replyToId = inv.scene === 'circle_reply' ? built.meta.replyToId || null : null;
      const replyToName = inv.scene === 'circle_reply' ? built.meta.replyToName || '' : '';

      db.exec('BEGIN IMMEDIATE');
      try {
        let floorNum = 0;
        if (!parentId) {
          const curFloor = Number(
            db.prepare('SELECT COALESCE(last_floor_num, 1) AS f FROM circle_threads WHERE id = ?').get(threadRow.id)?.f || 1,
          );
          floorNum = curFloor + 1;
        }
        db.prepare(
          `INSERT INTO circle_replies (
            id, thread_id, circle_id, author_id, parent_id, reply_to_id, reply_to_name,
            body_md, body_html, images_json, status, ai_model, floor_num, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 'published', ?, ?, ?, ?)`,
        ).run(
          replyId,
          threadRow.id,
          threadRow.circle_id,
          AI_USER_ID,
          parentId,
          replyToId,
          replyToName,
          replyMd,
          bodyHtml,
          modelLabel,
          floorNum,
          completedIso,
          completedIso,
        );

        const repCount = db
          .prepare("SELECT COUNT(*) AS c FROM circle_replies WHERE thread_id = ? AND status = 'published'")
          .get(threadRow.id).c;
        if (floorNum > 0) {
          db.prepare(
            'UPDATE circle_threads SET reply_count = ?, last_floor_num = MAX(COALESCE(last_floor_num, 1), ?), last_reply_at = ?, last_reply_user_id = ?, updated_at = ? WHERE id = ?',
          ).run(repCount, floorNum, completedIso, AI_USER_ID, completedIso, threadRow.id);
        } else {
          db.prepare(
            'UPDATE circle_threads SET reply_count = ?, last_reply_at = ?, last_reply_user_id = ?, updated_at = ? WHERE id = ?',
          ).run(repCount, completedIso, AI_USER_ID, completedIso, threadRow.id);
        }

        db.prepare('UPDATE circles SET last_activity_at = ?, updated_at = ? WHERE id = ?').run(
          completedIso,
          completedIso,
          threadRow.circle_id,
        );

        db.prepare(
          `UPDATE ai_invocations
           SET status = 'completed', reply_id = ?, model = ?, prompt_tokens = ?,
               completion_tokens = ?, latency_ms = ?, completed_at = ?
           WHERE id = ?`,
        ).run(
          replyId,
          modelLabel,
          result.promptTokens,
          result.completionTokens,
          result.latencyMs,
          completedIso,
          invocationId,
        );
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      generatedReplyId = replyId;
      finalLinkUrl = `/c/${encodeURIComponent(threadRow.circle_slug)}/t/${encodeURIComponent(threadRow.id)}#reply-${encodeURIComponent(replyId)}`;
      notifTitle = `${aiCfg.displayName} 回复了你在「${clipText(threadRow.title, 36)}」的提问`;
      try {
        getSseHub(db).emitToThread(threadRow.id, 'ai_done', {
          invocationId,
          status: 'completed',
          replyId,
        });
      } catch {
        /* ignore SSE error */
      }
    } else if (inv.scene === 'post_comment') {
      const post = db
        .prepare("SELECT id, slug, title FROM posts WHERE id = ? AND status = 'published'")
        .get(inv.post_id);
      if (!post) {
        failJob('source_unavailable', 'Post is no longer published');
        return;
      }

      const commentId = randomUUID();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(
          `INSERT INTO comments (
            id, post_id, parent_id, reply_to_id, reply_to_name, author_user_id, is_admin_reply,
            name, email, website, body, seed, status, notify_replies, unsubscribed, ai_model, created_at, published_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, '', '', ?, ?, 'published', 0, 0, ?, ?, ?)`,
        ).run(
          commentId,
          post.id,
          built.meta.parentCommentId,
          built.meta.replyToId,
          built.meta.replyToName,
          AI_USER_ID,
          aiCfg.displayName,
          clipText(replyMd, 4000),
          AI_USER_ID,
          modelLabel,
          completedIso,
          completedIso,
        );

        db.prepare(
          `UPDATE ai_invocations
           SET status = 'completed', reply_id = ?, model = ?, prompt_tokens = ?,
               completion_tokens = ?, latency_ms = ?, completed_at = ?
           WHERE id = ?`,
        ).run(
          commentId,
          modelLabel,
          result.promptTokens,
          result.completionTokens,
          result.latencyMs,
          completedIso,
          invocationId,
        );
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      generatedReplyId = commentId;
      finalLinkUrl = `/posts/${encodeURIComponent(post.slug)}#comment-${encodeURIComponent(commentId)}`;
      notifTitle = `${aiCfg.displayName} 在文章《${clipText(post.title, 32)}》回复了你的评论`;
    } else if (inv.scene === 'guestbook') {
      const clipped = clipText(replyMd, 1500);
      const html = renderCommentMarkdown(clipped);
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(
          `UPDATE messages
           SET ai_reply_md = ?, ai_reply_html = ?, ai_reply_model = ?, ai_replied_at = ?
           WHERE id = ?`,
        ).run(clipped, html, modelLabel, completedIso, inv.source_id);

        db.prepare(
          `UPDATE ai_invocations
           SET status = 'completed', reply_id = ?, model = ?, prompt_tokens = ?,
               completion_tokens = ?, latency_ms = ?, completed_at = ?
           WHERE id = ?`,
        ).run(
          inv.source_id,
          modelLabel,
          result.promptTokens,
          result.completionTokens,
          result.latencyMs,
          completedIso,
          invocationId,
        );
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      generatedReplyId = inv.source_id;
      finalLinkUrl = `/guestbook#gb-${encodeURIComponent(inv.source_id)}`;
      notifTitle = `${aiCfg.displayName} 回应了你在留言墙的签名`;
    }
  } catch (err) {
    failJob('ai_persist_error', err?.message || 'Failed to save AI reply');
    return;
  }

  if (notify && inv.trigger_user_id) {
    try {
      dispatchCircleNotification(db, notify, {
        recipientId: inv.trigger_user_id,
        actorId: AI_USER_ID,
        type: 'ai_reply',
        circleId: inv.circle_id || null,
        threadId: inv.thread_id || null,
        replyId: inv.scene === 'circle_thread' || inv.scene === 'circle_reply' ? generatedReplyId : null,
        title: notifTitle,
        excerpt: clipText(replyMd.replace(/[#*`>_-]+/g, ' ').replace(/\s+/g, ' '), 140),
        linkUrl: finalLinkUrl,
      });
    } catch {
      /* ignore notification failure after successful persist */
    }
  }
}

export function queryPendingAiInvocations(
  db,
  { threadId = null, postId = null, guestbookIds = null, viewerId = null } = {},
) {
  const cutoffIso = new Date(Date.now() - STALE_PENDING_WINDOW_MS).toISOString();
  const failedCutoffIso = new Date(Date.now() - RECENT_FAILED_WINDOW_MS).toISOString();
  const aiCfg = getSiteSettings(db).ai;

  const formatRow = (r) => ({
    id: r.id,
    scene: r.scene,
    sourceId: r.source_id,
    parentId: r.parent_id || null,
    status: r.status,
    displayName: aiCfg.displayName,
    model: aiCfg.showModelBadge ? r.model || aiCfg.model : '',
    errorCode: r.status === 'failed' ? r.error_code || 'ai_failed' : '',
    coinCost: Number(r.coin_cost || 0),
    coinRefunded: Boolean(r.coin_refunded),
    createdAt: r.created_at,
  });

  // Keep all active pending/generating items + at most the latest unresolved recent failed item per slot for the triggering user
  const mergeWithViewerFailures = (activeRows, failedRows, latestGoodByKey) => {
    const out = activeRows.map(formatRow);
    const activeKeys = new Set(activeRows.map((r) => `${r.scene}:${r.parent_id || ''}`));
    const latestFailedByKey = new Map();
    for (const r of failedRows) {
      const key = `${r.scene}:${r.parent_id || ''}`;
      if (activeKeys.has(key)) continue;
      const latestGoodTs = latestGoodByKey.get(key) || '';
      if (latestGoodTs && latestGoodTs > r.created_at) continue;
      const prev = latestFailedByKey.get(key);
      if (!prev || r.created_at > prev.created_at) {
        latestFailedByKey.set(key, r);
      }
    }
    for (const r of latestFailedByKey.values()) {
      out.push(formatRow(r));
    }
    out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return out;
  };

  if (threadId) {
    const activeRows = db
      .prepare(
        `SELECT inv.id, inv.scene, inv.source_id, inv.status, inv.model, inv.error_code,
                inv.coin_cost, inv.coin_refunded, inv.created_at,
                COALESCE(cr.parent_id, CASE WHEN inv.scene = 'circle_reply' THEN inv.source_id ELSE NULL END) AS parent_id
         FROM ai_invocations inv
         LEFT JOIN circle_replies cr ON inv.scene = 'circle_reply' AND cr.id = inv.source_id
         WHERE inv.thread_id = ? AND inv.status IN ('pending', 'generating') AND inv.created_at >= ?
         ORDER BY inv.created_at ASC`,
      )
      .all(threadId, cutoffIso);
    if (!viewerId) return activeRows.map(formatRow);

    const failedRows = db
      .prepare(
        `SELECT inv.id, inv.scene, inv.source_id, inv.status, inv.model, inv.error_code,
                inv.coin_cost, inv.coin_refunded, inv.created_at,
                COALESCE(cr.parent_id, CASE WHEN inv.scene = 'circle_reply' THEN inv.source_id ELSE NULL END) AS parent_id
         FROM ai_invocations inv
         LEFT JOIN circle_replies cr ON inv.scene = 'circle_reply' AND cr.id = inv.source_id
         WHERE inv.thread_id = ? AND inv.trigger_user_id = ?
           AND inv.status = 'failed' AND inv.created_at >= ?
         ORDER BY inv.created_at DESC`,
      )
      .all(threadId, viewerId, failedCutoffIso);
    if (failedRows.length === 0) return activeRows.map(formatRow);

    const completedRows = db
      .prepare(
        `SELECT inv.scene, MAX(inv.created_at) AS max_ts,
                COALESCE(cr.parent_id, CASE WHEN inv.scene = 'circle_reply' THEN inv.source_id ELSE NULL END) AS parent_id
         FROM ai_invocations inv
         LEFT JOIN circle_replies cr ON inv.scene = 'circle_reply' AND cr.id = inv.source_id
         WHERE inv.thread_id = ? AND inv.status = 'completed' AND inv.created_at >= ?
         GROUP BY inv.scene, parent_id`,
      )
      .all(threadId, failedCutoffIso);
    const latestGoodByKey = new Map(completedRows.map((r) => [`${r.scene}:${r.parent_id || ''}`, r.max_ts || '']));
    return mergeWithViewerFailures(activeRows, failedRows, latestGoodByKey);
  }

  if (postId) {
    const activeRows = db
      .prepare(
        `SELECT inv.id, inv.scene, inv.source_id, inv.status, inv.model, inv.error_code,
                inv.coin_cost, inv.coin_refunded, inv.created_at,
                COALESCE(c.parent_id, c.id) AS parent_id
         FROM ai_invocations inv
         LEFT JOIN comments c ON c.id = inv.source_id
         WHERE inv.post_id = ? AND inv.status IN ('pending', 'generating') AND inv.created_at >= ?
         ORDER BY inv.created_at ASC`,
      )
      .all(postId, cutoffIso);
    if (!viewerId) return activeRows.map(formatRow);

    const failedRows = db
      .prepare(
        `SELECT inv.id, inv.scene, inv.source_id, inv.status, inv.model, inv.error_code,
                inv.coin_cost, inv.coin_refunded, inv.created_at,
                COALESCE(c.parent_id, c.id) AS parent_id
         FROM ai_invocations inv
         LEFT JOIN comments c ON c.id = inv.source_id
         WHERE inv.post_id = ? AND inv.trigger_user_id = ?
           AND inv.status = 'failed' AND inv.created_at >= ?
         ORDER BY inv.created_at DESC`,
      )
      .all(postId, viewerId, failedCutoffIso);
    if (failedRows.length === 0) return activeRows.map(formatRow);

    const completedRows = db
      .prepare(
        `SELECT inv.scene, MAX(inv.created_at) AS max_ts,
                COALESCE(c.parent_id, c.id) AS parent_id
         FROM ai_invocations inv
         LEFT JOIN comments c ON c.id = inv.source_id
         WHERE inv.post_id = ? AND inv.status = 'completed' AND inv.created_at >= ?
         GROUP BY inv.scene, parent_id`,
      )
      .all(postId, failedCutoffIso);
    const latestGoodByKey = new Map(completedRows.map((r) => [`${r.scene}:${r.parent_id || ''}`, r.max_ts || '']));
    return mergeWithViewerFailures(activeRows, failedRows, latestGoodByKey);
  }

  if (Array.isArray(guestbookIds) && guestbookIds.length > 0) {
    const ph = guestbookIds.map(() => '?').join(',');
    const activeRows = db
      .prepare(
        `SELECT id, scene, source_id, status, model, error_code, coin_cost, coin_refunded, created_at
         FROM ai_invocations
         WHERE scene = 'guestbook' AND source_id IN (${ph})
           AND status IN ('pending', 'generating') AND created_at >= ?`,
      )
      .all(...guestbookIds, cutoffIso);
    const bySource = new Map();
    for (const r of activeRows) bySource.set(r.source_id, formatRow(r));
    if (viewerId) {
      const failedRows = db
        .prepare(
          `SELECT id, scene, source_id, status, model, error_code, coin_cost, coin_refunded, created_at
           FROM ai_invocations
           WHERE scene = 'guestbook' AND source_id IN (${ph})
             AND trigger_user_id = ? AND status = 'failed' AND created_at >= ?
           ORDER BY created_at DESC`,
        )
        .all(...guestbookIds, viewerId, failedCutoffIso);
      for (const r of failedRows) {
        if (!bySource.has(r.source_id)) bySource.set(r.source_id, formatRow(r));
      }
    }
    return bySource;
  }

  return [];
}

export const THREAD_AI_SUMMARY_MIN_REPLIES = 10;

export function getThreadAiSummary(db, threadId) {
  if (!threadId) return null;
  const row = db
    .prepare(
      `SELECT thread_id, summary_md, summary_html, model, reply_count_snapshot, created_at, updated_at
       FROM ai_thread_summaries
       WHERE thread_id = ?`,
    )
    .get(threadId);
  if (!row || !row.summary_md) return null;
  return {
    threadId: row.thread_id,
    summaryMd: row.summary_md,
    summaryHtml: row.summary_html,
    model: row.model || '',
    replyCountSnapshot: Number(row.reply_count_snapshot || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Generates or retrieves a cached structured TL;DR summary for a forum thread.
 * Strictly excludes locked/paid content and user PII; enforces >= 10 replies for regular members (staff bypass).
 */
export async function generateThreadAiSummary(
  db,
  { threadId, requester, encryptionSecret = '', forceRefresh = false, fetchImpl = globalThis.fetch },
) {
  const settings = getSiteSettings(db);
  const aiCfg = settings.ai;
  const apiKey = getSecretSetting(db, 'aiApiKey', encryptionSecret);
  if (!aiCfg?.enabled || !apiKey) {
    throw new AiProviderError('ai_not_configured', 'AI assistant is not configured');
  }

  const thread = db
    .prepare(
      `SELECT t.id, t.circle_id, t.title, t.content_md, t.reply_count, t.accepted_reply_id, t.status,
              c.name AS board_name, c.visibility AS board_visibility, c.status AS board_status
       FROM circle_threads t
       JOIN circles c ON c.id = t.circle_id
       WHERE t.id = ? AND t.status = 'published' AND c.status != 'deleted'`,
    )
    .get(threadId);
  if (!thread) {
    const err = new Error('not_found');
    err.status = 404;
    throw err;
  }

  const isStaff = Boolean(requester && STAFF_ROLES.includes(requester.role));
  if (!isStaff && thread.board_visibility !== 'public') {
    const mem = requester
      ? db.prepare('SELECT status FROM circle_members WHERE circle_id = ? AND user_id = ?').get(thread.circle_id, requester.id)
      : null;
    if (!mem || (mem.status !== 'active' && mem.status !== 'muted')) {
      const err = new Error('forbidden');
      err.status = 403;
      throw err;
    }
  }

  const replyCount = Number(thread.reply_count || 0);
  const cached = getThreadAiSummary(db, thread.id);
  if (cached && !forceRefresh && cached.replyCountSnapshot === replyCount) {
    return { ...cached, cached: true };
  }

  if (!isStaff && replyCount < THREAD_AI_SUMMARY_MIN_REPLIES) {
    const err = new Error('min_replies_not_met');
    err.status = 400;
    err.extra = { minReplies: THREAD_AI_SUMMARY_MIN_REPLIES, replyCount };
    throw err;
  }

  // Strictly public replies only (zero PII, zero locked_content_md)
  const replies = db
    .prepare(
      `SELECT r.id, r.floor_num, r.body_md, r.reaction_count, u.display_name
       FROM circle_replies r
       JOIN users u ON u.id = r.author_id
       WHERE r.thread_id = ? AND r.status = 'published'
       ORDER BY CASE WHEN r.id = ? THEN 0 ELSE 1 END, r.reaction_count DESC, r.created_at ASC
       LIMIT 36`,
    )
    .all(thread.id, thread.accepted_reply_id || '');

  const replyLines = replies.map((r, idx) => {
    const floorTag = r.floor_num && r.floor_num > 0 ? `#${r.floor_num}` : `回复${idx + 1}`;
    const acceptedTag = thread.accepted_reply_id === r.id ? ' [已采纳答案]' : '';
    return `${floorTag}${acceptedTag} (${clipText(r.display_name || '成员', 24)}): ${clipText(r.body_md, 240)}`;
  });

  const promptContent = [
    `请用简洁客观的 Markdown 列表为以下论坛长帖生成「讨论总结（TL;DR）」，包含：`,
    `1. 核心议题（1 句话）`,
    `2. 主要观点与分歧（2-4 条要点）`,
    `3. 当前共识或结论（1-2 句话）`,
    `请使用与主贴相同的语言，总字数控制在 220 字以内，不要编造未出现的信息。`,
    '',
    `[板块: ${thread.board_name}]`,
    `[标题: ${thread.title}]`,
    `[主贴内容]:\n${clipText(thread.content_md, 1400)}`,
    '',
    `[精选与近期回复（共 ${replyCount} 条）]:\n${replyLines.join('\n')}`,
  ].join('\n');

  const result = await callAiProvider({
    provider: aiCfg.provider,
    baseUrl: aiCfg.baseUrl,
    apiKey,
    model: aiCfg.model,
    systemPrompt: '你是山色社区的技术编辑助手，擅长将长讨论提炼为结构清晰、客观克制的要点摘要。',
    messages: [{ role: 'user', content: promptContent }],
    temperature: 0.3,
    maxTokens: Math.min(800, Number(aiCfg.maxTokens || 800)),
    timeoutMs: (aiCfg.timeoutSec || 45) * 1000,
    fetchImpl,
  });

  const summaryMd = String(result.content || '').trim();
  if (!summaryMd) {
    throw new AiProviderError('ai_empty_response', 'Empty summary response');
  }
  const summaryHtml = renderReplyMarkdown(summaryMd);
  const nowIso = new Date().toISOString();
  const modelLabel = aiCfg.showModelBadge ? result.model || aiCfg.model : '';

  db.prepare(
    `INSERT INTO ai_thread_summaries (
      thread_id, summary_md, summary_html, model, reply_count_snapshot, generated_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(thread_id) DO UPDATE SET
      summary_md = excluded.summary_md,
      summary_html = excluded.summary_html,
      model = excluded.model,
      reply_count_snapshot = excluded.reply_count_snapshot,
      generated_by = excluded.generated_by,
      updated_at = excluded.updated_at`,
  ).run(
    thread.id,
    summaryMd,
    summaryHtml,
    modelLabel,
    replyCount,
    requester?.id || null,
    nowIso,
    nowIso,
  );

  return {
    threadId: thread.id,
    summaryMd,
    summaryHtml,
    model: modelLabel,
    replyCountSnapshot: replyCount,
    createdAt: nowIso,
    updatedAt: nowIso,
    cached: false,
  };
}
