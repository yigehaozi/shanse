import { randomBytes, randomUUID } from 'node:crypto';
import { STAFF_ROLES, can, sha256Hex, verifyPassword } from '../auth.mjs';
import {
  ApiError,
  GUESTBOOK_STATUSES,
  UUID_RE,
  computeWordMatches,
  email,
  escapeLike,
  fields,
  gravatarAvatarUrl,
  invalid,
  pageParams,
  readJsonBody,
  text,
  writeAuditLog,
} from '../http-utils.mjs';
import { getSiteSettings } from '../settings.mjs';
import { requirePowIfEnabled } from '../pow.mjs';
import { awardAction, clawbackByRef } from '../economy.mjs';
import { DEFAULT_AI_SETTINGS } from '../ai-config.mjs';
import { enqueueAiInvocation, queryPendingAiInvocations } from '../ai-service.mjs';

const BASE = '/api/guestbook';

export function publicGuestbookMessage(row, aiPending = null, aiDisplayName = '') {
  return {
    id: row.id,
    name: row.name,
    body: row.body,
    seed: row.seed,
    avatarUrl: row.user_avatar_url || gravatarAvatarUrl(row.email),
    avatarFrame: row.user_avatar_frame || '',
    ...(row.user_name_style ? { nameStyle: row.user_name_style } : {}),
    ...(row.user_floor_style ? { floorStyle: row.user_floor_style } : {}),
    createdAt: row.created_at,
    publishedAt: row.published_at,
    ...(row.ai_reply_html
      ? {
          aiReply: {
            bodyMd: row.ai_reply_md || '',
            bodyHtml: row.ai_reply_html,
            model: row.ai_reply_model || '',
            displayName: aiDisplayName || DEFAULT_AI_SETTINGS.displayName,
            repliedAt: row.ai_replied_at || row.published_at || row.created_at,
          },
        }
      : {}),
    ...(aiPending ? { aiPending } : {}),
  };
}

export function getWords(db) {
  return db
    .prepare('SELECT id, text, enabled FROM words ORDER BY rowid')
    .all()
    .map((word) => ({ ...word, enabled: Boolean(word.enabled) }));
}

export function formatAdminGuestbookMessage(row, currentWords) {
  return {
    ...publicGuestbookMessage(row),
    email: row.email,
    status: row.status,
    matches: computeWordMatches([row.name, row.body], currentWords),
  };
}

export async function handleGuestbookRoutes(ctx) {
  const { req, res, url, path, method, db, config, send, rateLimit, auth, notify, ip } = ctx;
  if (!path.startsWith(`${BASE}/`)) return false;

  if (path.startsWith(`${BASE}/admin/`)) {
    if (['POST', 'PATCH', 'DELETE'].includes(method) && !config.allowedOrigins.has(req.headers.origin)) {
      throw new ApiError(403, 'origin_denied');
    }
    if (path !== `${BASE}/admin/login` && path !== `${BASE}/admin/session`) {
      const user = auth.currentUser(req);
      if (!user) throw new ApiError(401, 'unauthorized');
      if (!can(user, 'guestbook:moderate')) throw new ApiError(403, 'forbidden');
    }
  }

  // Public list
  if (method === 'GET' && path === `${BASE}/messages`) {
    const { offset, limit } = pageParams(url, 20);
    const rows = db
      .prepare(
        `SELECT m.*, u.avatar_url AS user_avatar_url, u.avatar_frame AS user_avatar_frame, u.name_style AS user_name_style, u.floor_style AS user_floor_style
         FROM messages m
         LEFT JOIN users u ON u.id = m.author_user_id
         WHERE m.status = 'published'
         ORDER BY m.published_at DESC, m.id DESC
         LIMIT ? OFFSET ?`,
      )
      .all(limit + 1, offset);
    const pageRows = rows.slice(0, limit);
    const viewer = auth?.currentUser(req, 'member') || auth?.currentUser(req, 'admin') || null;
    const pendingMap = queryPendingAiInvocations(db, {
      guestbookIds: pageRows.map((r) => r.id),
      viewerId: viewer?.id || null,
    });
    const aiCfg = getSiteSettings(db).ai;
    const aiName = aiCfg?.displayName || DEFAULT_AI_SETTINGS.displayName;
    send(200, {
      messages: pageRows.map((row) => {
        const formatted = publicGuestbookMessage(row, pendingMap.get(row.id) || null, aiName);
        if (formatted.aiReply && !aiCfg?.showModelBadge) {
          formatted.aiReply.model = '';
        }
        return formatted;
      }),
      hasMore: rows.length > limit,
    });
    return true;
  }

  // Public submit (16KB strict body cap)
  if (method === 'POST' && path === `${BASE}/messages`) {
    const authedUser = auth?.currentUser(req, 'member') || auth?.currentUser(req, 'admin') || null;
    const isStaffAuthor = Boolean(authedUser && STAFF_ROLES.includes(authedUser.role));

    const input = await readJsonBody(req, 16384);
    fields(
      input,
      ['name', 'email', 'body', 'seed', 'requestId', 'powToken'],
      authedUser ? ['body', 'seed', 'requestId'] : ['name', 'body', 'seed', 'requestId'],
    );
    const fallbackAuthedName = authedUser
      ? [...String(authedUser.display_name || authedUser.username || '').trim()].slice(0, 32).join('')
      : '';
    const name = fallbackAuthedName ? text(fallbackAuthedName, 32) : text(input.name, 32);
    const content = text(input.body, 1000);
    const rawAddress = email(input.email ?? '');
    const address = rawAddress || (authedUser?.email ? email(authedUser.email) : '');
    if (
      typeof input.seed !== 'string' ||
      !UUID_RE.test(input.seed) ||
      typeof input.requestId !== 'string' ||
      !UUID_RE.test(input.requestId)
    ) {
      invalid();
    }
    const payloadHash = sha256Hex(JSON.stringify([name, address, content, input.seed]));
    const prior = db.prepare('SELECT * FROM submissions WHERE request_id = ?').get(input.requestId);
    if (prior) {
      if (prior.payload_hash !== payloadHash) throw new ApiError(409, 'conflict');
      const existing = db.prepare('SELECT status FROM messages WHERE id = ?').get(prior.message_id);
      send(201, { id: prior.message_id, status: existing?.status ?? 'pending' });
      return true;
    }
    rateLimit(req, 'submit');

    const settings = getSiteSettings(db);
    requirePowIfEnabled(db, {
      settings,
      secret: config.encryptionSecret,
      scope: 'guestbook',
      token: input.powToken,
      authedUser,
    });
    const matches = computeWordMatches([name, content], getWords(db));
    const initialStatus =
      isStaffAuthor || (settings.guestbookModeration === 'auto_publish' && matches.length === 0)
        ? 'published'
        : 'pending';
    const now = new Date().toISOString();
    const publishedAt = initialStatus === 'published' ? now : null;
    const id = randomUUID();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        'INSERT INTO messages (id, author_user_id, name, email, body, seed, status, created_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(id, authedUser ? authedUser.id : null, name, address, content, input.seed, initialStatus, now, publishedAt);
      db.prepare('INSERT INTO submissions (request_id, payload_hash, message_id) VALUES (?, ?, ?)').run(
        input.requestId,
        payloadHash,
        id,
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    notify.notifyNewGuestbook({
      message: { id, name, body: content, status: initialStatus },
    });
    let coinReward = null;
    let aiTrigger = null;
    if (initialStatus === 'published' && authedUser?.id) {
      coinReward = awardAction(db, notify, {
        userId: authedUser.id,
        kind: 'guestbook_post',
        refType: 'guestbook',
        refId: id,
        note: '在访客留言墙签名留痕',
        linkUrl: '/guestbook',
      });
    }
    if (initialStatus === 'published') {
      aiTrigger = enqueueAiInvocation(db, {
        notify,
        encryptionSecret: config.encryptionSecret,
        scene: 'guestbook',
        triggerUser: authedUser,
        sourceId: id,
        sourceText: content,
        linkUrl: `/guestbook#gb-${encodeURIComponent(id)}`,
        fetchImpl: config.aiFetch || globalThis.fetch,
      });
    }
    send(201, {
      id,
      status: initialStatus,
      ...(coinReward?.awarded ? { coinReward } : {}),
      ...(aiTrigger ? { aiTrigger } : {}),
    });
    return true;
  }

  // Public Gravatar profile lookup (shared by guestbook & blog comments)
  if (method === 'POST' && path === `${BASE}/profile`) {
    rateLimit(req, 'profile');
    const input = await readJsonBody(req, 16384);
    fields(input, ['email']);
    const address = email(input.email);
    if (!address) invalid();
    let name = null;
    try {
      const response = await fetch(`https://api.gravatar.com/v3/profiles/${sha256Hex(address)}`, {
        headers: config.gravatarApiKey ? { Authorization: `Bearer ${config.gravatarApiKey}` } : {},
        signal: AbortSignal.timeout(3000),
        redirect: 'error',
      });
      if (response.ok) {
        const profile = await response.json();
        if (typeof profile.display_name === 'string' && profile.display_name.trim()) {
          name = [...profile.display_name.trim()].slice(0, 32).join('');
        }
      }
    } catch {
      /* Profile lookup is optional; generated avatars remain available. */
    }
    send(200, { name, avatarUrl: gravatarAvatarUrl(address) });
    return true;
  }

  // Legacy admin login (supports { password } for backward compat AND { username, password })
  if (method === 'POST' && path === `${BASE}/admin/login`) {
    rateLimit(req, 'login');
    const input = await readJsonBody(req, 16384);
    fields(input, ['username', 'password'], ['password']);
    if (typeof input.password !== 'string' || input.password.length < 1 || input.password.length > 1024) invalid();

    let user = null;
    if (typeof input.username === 'string' && input.username.trim()) {
      user = db
        .prepare("SELECT * FROM users WHERE username = ? AND status = 'active'")
        .get(input.username.trim().toLowerCase());
    } else {
      user = db.prepare("SELECT * FROM users WHERE role = 'admin' AND status = 'active' ORDER BY created_at ASC LIMIT 1").get();
    }

    if (
      !user ||
      !STAFF_ROLES.includes(user.role) ||
      !can(user, 'guestbook:moderate') ||
      !(await verifyPassword(input.password, user.password_hash))
    ) {
      throw new ApiError(401, 'unauthorized');
    }
    if (user.totp_enabled) {
      throw new ApiError(401, 'totp_required');
    }
    const rawToken = randomBytes(32).toString('hex');
    auth.createSession(req, res, user, rawToken, 'admin');
    send(200, { authenticated: true });
    return true;
  }

  if (method === 'GET' && path === `${BASE}/admin/session`) {
    const u = auth.currentUser(req, 'admin');
    send(200, { authenticated: Boolean(u && can(u, 'guestbook:moderate')) });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/admin/logout`) {
    const input = await readJsonBody(req, 16384);
    fields(input, []);
    auth.destroyCurrentSession(req, res, 'admin');
    send(200, { authenticated: false });
    return true;
  }

  if (method === 'GET' && path === `${BASE}/admin/messages`) {
    const { offset, limit } = pageParams(url, 30);
    const status = url.searchParams.get('status') ?? 'pending';
    const query = url.searchParams.get('q')?.trim() ?? '';
    if (![...GUESTBOOK_STATUSES, 'all'].includes(status) || [...query].length > 100) invalid();
    const pattern = `%${escapeLike(query)}%`;
    const rows = db
      .prepare(
        `SELECT m.*, u.avatar_url AS user_avatar_url, u.avatar_frame AS user_avatar_frame, u.name_style AS user_name_style, u.floor_style AS user_floor_style
         FROM messages m
         LEFT JOIN users u ON u.id = m.author_user_id
         WHERE (? = 'all' OR m.status = ?)
           AND (m.name LIKE ? ESCAPE '\\' OR m.body LIKE ? ESCAPE '\\' OR m.email LIKE ? ESCAPE '\\')
         ORDER BY m.created_at DESC, m.id DESC LIMIT ? OFFSET ?`,
      )
      .all(status, status, pattern, pattern, pattern, limit + 1, offset);
    const counts = { pending: 0, published: 0, rejected: 0 };
    for (const row of db.prepare('SELECT status, COUNT(*) AS count FROM messages GROUP BY status').all()) {
      counts[row.status] = row.count;
    }
    const currentWords = getWords(db);
    send(200, {
      messages: rows.slice(0, limit).map((row) => formatAdminGuestbookMessage(row, currentWords)),
      counts,
      hasMore: rows.length > limit,
    });
    return true;
  }

  const messageMatch = /^\/api\/guestbook\/admin\/messages\/([^/]+)$/.exec(path);
  if (messageMatch && ['PATCH', 'DELETE'].includes(method)) {
    const input = await readJsonBody(req, 16384);
    const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(messageMatch[1]);
    if (!row) throw new ApiError(404, 'not_found');
    const user = auth.currentUser(req);

    if (method === 'DELETE') {
      fields(input, []);
      db.prepare('DELETE FROM messages WHERE id = ?').run(row.id);
      clawbackByRef(db, notify, {
        refType: 'guestbook',
        refId: row.id,
        reason: '访客留言已删除，山石奖励自动回撤',
        actorId: user?.id || null,
      });
      writeAuditLog(db, { user, action: 'guestbook.delete', targetType: 'message', targetId: row.id, ip });
      send(200, { deleted: true });
      return true;
    }

    fields(input, ['status', 'name', 'body'], []);
    if (input && 'status' in input) {
      fields(input, ['status']);
      if (!GUESTBOOK_STATUSES.includes(input.status)) invalid();
      if (!(row.status === 'pending' ? ['published', 'rejected'].includes(input.status) : input.status === 'pending')) {
        throw new ApiError(409, 'conflict');
      }
      db.prepare('UPDATE messages SET status = ?, published_at = ? WHERE id = ?').run(
        input.status,
        input.status === 'published' ? new Date().toISOString() : null,
        row.id,
      );
      if (input.status === 'published' && row.author_user_id) {
        awardAction(db, notify, {
          userId: row.author_user_id,
          kind: 'guestbook_post',
          refType: 'guestbook',
          refId: row.id,
          note: '访客留言审核通过',
          linkUrl: '/guestbook',
        });
        const authorUser = db.prepare('SELECT * FROM users WHERE id = ?').get(row.author_user_id);
        if (authorUser) {
          enqueueAiInvocation(db, {
            notify,
            encryptionSecret: config.encryptionSecret,
            scene: 'guestbook',
            triggerUser: authorUser,
            sourceId: row.id,
            sourceText: row.body,
            linkUrl: `/guestbook#gb-${encodeURIComponent(row.id)}`,
            fetchImpl: config.aiFetch || globalThis.fetch,
          });
        }
      } else if (row.status === 'published' && input.status !== 'published') {
        clawbackByRef(db, notify, {
          refType: 'guestbook',
          refId: row.id,
          reason: '访客留言已退回，山石奖励自动回撤',
          actorId: user?.id || null,
        });
      }
      writeAuditLog(db, {
        user,
        action: `guestbook.${input.status}`,
        targetType: 'message',
        targetId: row.id,
        ip,
      });
    } else {
      fields(input, ['name', 'body']);
      db.prepare("UPDATE messages SET name = ?, body = ?, status = 'pending', published_at = NULL WHERE id = ?").run(
        text(input.name, 32),
        text(input.body, 1000),
        row.id,
      );
      writeAuditLog(db, { user, action: 'guestbook.edit', targetType: 'message', targetId: row.id, ip });
    }
    const updated = db.prepare('SELECT * FROM messages WHERE id = ?').get(row.id);
    send(200, { message: formatAdminGuestbookMessage(updated, getWords(db)) });
    return true;
  }

  if (method === 'GET' && path === `${BASE}/admin/words`) {
    send(200, { words: getWords(db) });
    return true;
  }

  const wordMatch = /^\/api\/guestbook\/admin\/words\/([^/]+)$/.exec(path);
  if ((method === 'POST' && path === `${BASE}/admin/words`) || (wordMatch && ['PATCH', 'DELETE'].includes(method))) {
    const input = await readJsonBody(req, 16384);
    const existingRow = wordMatch
      ? db.prepare('SELECT id, text, enabled FROM words WHERE id = ?').get(wordMatch[1])
      : null;
    if (wordMatch && !existingRow) throw new ApiError(404, 'not_found');
    const existing = existingRow ? { ...existingRow, enabled: Boolean(existingRow.enabled) } : null;
    const user = auth.currentUser(req);

    if (method === 'DELETE') {
      fields(input, []);
      db.prepare('DELETE FROM words WHERE id = ?').run(existing.id);
      writeAuditLog(db, { user, action: 'word.delete', targetType: 'word', targetId: existing.id, ip });
      send(200, { deleted: true });
      return true;
    }

    fields(input, ['text', 'enabled'], existing ? [] : ['text']);
    if (!Object.keys(input).length || ('enabled' in input && typeof input.enabled !== 'boolean')) invalid();
    const value = 'text' in input ? text(input.text, 64) : existing.text;
    const enabled = input.enabled ?? existing?.enabled ?? true;
    const duplicate = db.prepare('SELECT id FROM words WHERE normalized = ?').get(value.toLowerCase());
    if (duplicate && duplicate.id !== existing?.id) throw new ApiError(409, 'conflict');
    const id = existing?.id ?? randomUUID();
    if (existing) {
      db.prepare('UPDATE words SET text = ?, normalized = ?, enabled = ? WHERE id = ?').run(
        value,
        value.toLowerCase(),
        Number(enabled),
        id,
      );
    } else {
      db.prepare('INSERT INTO words (id, text, normalized, enabled) VALUES (?, ?, ?, ?)').run(
        id,
        value,
        value.toLowerCase(),
        Number(enabled),
      );
    }
    const saved = db.prepare('SELECT id, text, enabled FROM words WHERE id = ?').get(id);
    send(existing ? 200 : 201, { word: { ...saved, enabled: Boolean(saved.enabled) } });
    return true;
  }

  throw new ApiError(404, 'not_found');
}
