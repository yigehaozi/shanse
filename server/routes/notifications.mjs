import { verifyCircleNotifyUnsubToken } from '../auth.mjs';
import {
  ALL_NOTIFICATION_TYPES,
  ECONOMY_NOTIFICATION_TYPES,
  NOTIFICATION_PREF_SUBKEYS,
  getUserNotificationSummary,
  markUserNotificationsRead,
  parseDisabledSubkeys,
} from '../circles-notify.mjs';
import { ApiError, fields, gravatarAvatarUrl, invalid, pageParams, readJsonBody } from '../http-utils.mjs';
import { getSseHub } from '../sse-hub.mjs';

const BASE = '/api/notifications';
const SSE_PATH = '/api/events/stream';

export async function handleNotificationRoutes(ctx) {
  const { req, res, url, path, method, db, config, send, auth, ip } = ctx;

  // 0. Native Server-Sent Events real-time stream (notifications + live thread replies + @ai streaming)
  if (method === 'GET' && path === SSE_PATH) {
    const viewer = auth.currentMember(req);
    const rawThreadId = String(url.searchParams.get('threadId') || '').trim();
    let threadId = null;

    if (rawThreadId) {
      if (rawThreadId.length > 64) throw new ApiError(400, 'invalid_thread_id');
      const row = db
        .prepare(
          `SELECT t.id, t.circle_id, t.status, c.visibility, c.status AS circle_status
           FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id
           WHERE t.id = ?`,
        )
        .get(rawThreadId);
      if (!row || row.status === 'deleted' || row.circle_status === 'deleted') {
        throw new ApiError(404, 'not_found');
      }
      const isStaff = Boolean(viewer && (viewer.role === 'admin' || viewer.role === 'moderator'));
      if (!isStaff && row.visibility !== 'public') {
        if (!viewer) throw new ApiError(403, 'forbidden');
        const mem = db
          .prepare('SELECT status FROM circle_members WHERE circle_id = ? AND user_id = ?')
          .get(row.circle_id, viewer.id);
        if (!mem || (mem.status !== 'active' && mem.status !== 'muted')) {
          throw new ApiError(403, 'forbidden');
        }
      }
      threadId = row.id;
    }

    if (!viewer && !threadId) {
      throw new ApiError(401, 'unauthorized');
    }

    const hub = getSseHub(db);
    const client = hub.subscribe(req, res, {
      userId: viewer?.id || null,
      threadId,
      ip,
    });

    if (viewer) {
      hub.sendToClient(client, 'notification', getUserNotificationSummary(db, viewer.id));
    }
    return true;
  }

  if (path !== BASE && !path.startsWith(`${BASE}/`)) return false;

  // 1. Public one-click email unsubscribe via HMAC token
  if (method === 'POST' && path === `${BASE}/unsubscribe`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['token'], ['token']);
    const userId = verifyCircleNotifyUnsubToken(String(input.token || ''), config.encryptionSecret);
    if (!userId) throw new ApiError(400, 'invalid_token');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO user_notification_prefs (
        user_id, inapp_replies, inapp_mentions, inapp_governance, inapp_economy,
        email_replies, email_mentions, email_governance, email_economy_events, email_economy_digest, updated_at
      ) VALUES (?, 1, 1, 1, 1, 0, 0, 0, 0, 0, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        email_replies = 0, email_mentions = 0, email_governance = 0,
        email_economy_events = 0, email_economy_digest = 0,
        updated_at = excluded.updated_at`,
    ).run(userId, now);
    send(200, { ok: true, unsubscribed: true });
    return true;
  }

  // Authenticated member notification endpoints
  const user = auth.requireMember(req);

  if (method === 'GET' && path === `${BASE}/unread-count`) {
    send(200, getUserNotificationSummary(db, user.id));
    return true;
  }

  if (method === 'GET' && path === BASE) {
    const { offset, limit } = pageParams(url, 25);
    const unreadOnly = url.searchParams.get('unread') === '1';
    const group = String(url.searchParams.get('group') || '').trim();
    const conds = ['n.recipient_id = ?'];
    const qParams = [user.id];
    if (unreadOnly) conds.push('n.is_read = 0');
    if (group === 'economy') {
      const ecoTypes = [...ECONOMY_NOTIFICATION_TYPES];
      conds.push(`n.type IN (${ecoTypes.map(() => '?').join(', ')})`);
      qParams.push(...ecoTypes);
    }
    const where = conds.join(' AND ');

    const rows = db
      .prepare(
        `SELECT n.*, u.username AS actor_username, u.display_name AS actor_name,
                u.avatar_url AS actor_avatar, u.avatar_frame AS actor_avatar_frame, u.email AS actor_email,
                c.slug AS circle_slug, c.name AS circle_name
         FROM user_notifications n
         LEFT JOIN users u ON u.id = n.actor_id
         LEFT JOIN circles c ON c.id = n.circle_id
         WHERE ${where}
         ORDER BY n.created_at DESC, n.id DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...qParams, limit + 1, offset);

    const hasMore = rows.length > limit;
    const slice = rows.slice(0, limit);
    const summary = getUserNotificationSummary(db, user.id);
    const total = db
      .prepare(`SELECT COUNT(*) AS c FROM user_notifications n WHERE ${where}`)
      .get(...qParams).c;

    send(200, {
      items: slice.map((r) => ({
        id: r.id,
        type: r.type,
        circleId: r.circle_id || null,
        threadId: r.thread_id || null,
        replyId: r.reply_id || null,
        title: r.title,
        excerpt: r.excerpt,
        linkUrl: r.link_url,
        isRead: Boolean(r.is_read),
        createdAt: r.created_at,
        readAt: r.read_at,
        circle: r.circle_slug ? { slug: r.circle_slug, name: r.circle_name } : null,
        actor: r.actor_username
          ? {
              username: r.actor_username,
              displayName: r.actor_name,
              avatarUrl: r.actor_avatar || gravatarAvatarUrl(r.actor_email) || '',
              avatarFrame: r.actor_avatar_frame || '',
            }
          : null,
      })),
      unreadCount: summary.unreadCount,
      unreadByCircle: summary.unreadByCircle,
      totalAll: summary.totalCount,
      total,
      hasMore,
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/read`) {
    const input = await readJsonBody(req, 16384);
    fields(input, ['ids', 'all', 'threadId', 'circleId', 'circleSlug', 'types'], []);

    let circleId = typeof input.circleId === 'string' ? input.circleId.trim() : '';
    if (!circleId && typeof input.circleSlug === 'string' && input.circleSlug.trim()) {
      const c = db
        .prepare('SELECT id FROM circles WHERE slug = ?')
        .get(input.circleSlug.trim().toLowerCase());
      if (c?.id) circleId = c.id;
    }

    const types = Array.isArray(input.types)
      ? input.types.filter((t) => typeof t === 'string' && ALL_NOTIFICATION_TYPES.has(t))
      : undefined;

    const hasValidTarget =
      input.all === true ||
      (Array.isArray(input.ids) && input.ids.length > 0) ||
      (typeof input.threadId === 'string' && input.threadId.trim().length > 0) ||
      circleId.length > 0 ||
      (typeof input.circleSlug === 'string' && input.circleSlug.trim().length > 0) ||
      (Array.isArray(types) && types.length > 0);

    if (!hasValidTarget) invalid();

    const result =
      !circleId && typeof input.circleSlug === 'string' && input.circleSlug.trim() && !input.all && !input.ids && !input.threadId
        ? { marked: 0, ...getUserNotificationSummary(db, user.id) }
        : markUserNotificationsRead(db, user.id, {
            all: input.all === true,
            ids: Array.isArray(input.ids) ? input.ids : undefined,
            threadId: typeof input.threadId === 'string' ? input.threadId : undefined,
            circleId: circleId || undefined,
            types,
          });

    send(200, {
      ok: true,
      ...result,
    });
    return true;
  }

  // Delete single notification: DELETE /api/notifications/:id
  const deleteOneMatch = /^\/api\/notifications\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && deleteOneMatch) {
    const id = decodeURIComponent(deleteOneMatch[1]);
    if (!id || id.length > 64) invalid();
    const res = db
      .prepare('DELETE FROM user_notifications WHERE recipient_id = ? AND id = ?')
      .run(user.id, id);
    send(200, {
      ok: true,
      deleted: Number(res.changes || 0),
      ...getUserNotificationSummary(db, user.id),
    });
    return true;
  }

  // Bulk delete notifications (clearRead or explicit ids): DELETE /api/notifications
  if (method === 'DELETE' && path === BASE) {
    const input = await readJsonBody(req, 16384);
    fields(input, ['ids', 'clearRead'], []);
    let deleted = 0;
    if (input.clearRead === true) {
      const res = db
        .prepare('DELETE FROM user_notifications WHERE recipient_id = ? AND is_read = 1')
        .run(user.id);
      deleted = Number(res.changes || 0);
    } else if (Array.isArray(input.ids) && input.ids.length > 0) {
      const cleanIds = input.ids
        .filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 64)
        .slice(0, 100);
      const stmt = db.prepare('DELETE FROM user_notifications WHERE recipient_id = ? AND id = ?');
      for (const id of cleanIds) deleted += Number(stmt.run(user.id, id).changes || 0);
    } else {
      invalid();
    }
    send(200, {
      ok: true,
      deleted,
      ...getUserNotificationSummary(db, user.id),
    });
    return true;
  }

  if (method === 'PATCH' && path === `${BASE}/prefs`) {
    const input = await readJsonBody(req, 4096);
    fields(
      input,
      [
        'inappReplies',
        'inappMentions',
        'inappGovernance',
        'inappEconomy',
        'emailReplies',
        'emailMentions',
        'emailGovernance',
        'emailEconomyEvents',
        'emailEconomyDigest',
        'disabledTypes',
      ],
      [],
    );
    const cur = db.prepare('SELECT * FROM user_notification_prefs WHERE user_id = ?').get(user.id) || {
      inapp_replies: 1,
      inapp_mentions: 1,
      inapp_governance: 1,
      inapp_economy: 1,
      email_replies: 1,
      email_mentions: 0,
      email_governance: 1,
      email_economy_events: 1,
      email_economy_digest: 0,
      disabled_types_json: '[]',
    };

    let nextDisabledTypes = parseDisabledSubkeys(cur.disabled_types_json);
    if (input.disabledTypes !== undefined) {
      if (!Array.isArray(input.disabledTypes) || input.disabledTypes.length > 64) {
        invalid('invalid_disabled_types');
      }
      for (const item of input.disabledTypes) {
        if (typeof item !== 'string' || !NOTIFICATION_PREF_SUBKEYS.has(item)) {
          invalid('invalid_disabled_types');
        }
      }
      nextDisabledTypes = parseDisabledSubkeys(input.disabledTypes);
    }

    const next = {
      inappReplies: input.inappReplies !== undefined ? Boolean(input.inappReplies) : Boolean(cur.inapp_replies),
      inappMentions: input.inappMentions !== undefined ? Boolean(input.inappMentions) : Boolean(cur.inapp_mentions),
      inappGovernance:
        input.inappGovernance !== undefined ? Boolean(input.inappGovernance) : Boolean(cur.inapp_governance),
      inappEconomy:
        input.inappEconomy !== undefined
          ? Boolean(input.inappEconomy)
          : cur.inapp_economy !== undefined
            ? Boolean(cur.inapp_economy)
            : true,
      emailReplies: input.emailReplies !== undefined ? Boolean(input.emailReplies) : Boolean(cur.email_replies),
      emailMentions: input.emailMentions !== undefined ? Boolean(input.emailMentions) : Boolean(cur.email_mentions),
      emailGovernance:
        input.emailGovernance !== undefined ? Boolean(input.emailGovernance) : Boolean(cur.email_governance),
      emailEconomyEvents:
        input.emailEconomyEvents !== undefined
          ? Boolean(input.emailEconomyEvents)
          : cur.email_economy_events !== undefined
            ? Boolean(cur.email_economy_events)
            : true,
      emailEconomyDigest:
        input.emailEconomyDigest !== undefined
          ? Boolean(input.emailEconomyDigest)
          : Boolean(cur.email_economy_digest),
      disabledTypes: nextDisabledTypes,
    };
    const now = new Date().toISOString();
    const disabledJson = JSON.stringify(nextDisabledTypes);
    db.prepare(
      `INSERT INTO user_notification_prefs (
        user_id, inapp_replies, inapp_mentions, inapp_governance, inapp_economy,
        email_replies, email_mentions, email_governance, email_economy_events, email_economy_digest,
        disabled_types_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        inapp_replies = excluded.inapp_replies,
        inapp_mentions = excluded.inapp_mentions,
        inapp_governance = excluded.inapp_governance,
        inapp_economy = excluded.inapp_economy,
        email_replies = excluded.email_replies,
        email_mentions = excluded.email_mentions,
        email_governance = excluded.email_governance,
        email_economy_events = excluded.email_economy_events,
        email_economy_digest = excluded.email_economy_digest,
        disabled_types_json = excluded.disabled_types_json,
        updated_at = excluded.updated_at`,
    ).run(
      user.id,
      next.inappReplies ? 1 : 0,
      next.inappMentions ? 1 : 0,
      next.inappGovernance ? 1 : 0,
      next.inappEconomy ? 1 : 0,
      next.emailReplies ? 1 : 0,
      next.emailMentions ? 1 : 0,
      next.emailGovernance ? 1 : 0,
      next.emailEconomyEvents ? 1 : 0,
      next.emailEconomyDigest ? 1 : 0,
      disabledJson,
      now,
    );
    send(200, { prefs: next });
    return true;
  }

  return false;
}
