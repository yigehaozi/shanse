import { randomUUID } from 'node:crypto';
import { getSseHub } from './sse-hub.mjs';

const SITE_CIRCLE_MOD_ROLES = new Set(['admin', 'moderator']);

const REPLY_TYPES = new Set([
  'thread_reply',
  'reply_reply',
  'reply_quoted',
  'thread_accepted',
  'ai_reply',
  'thread_watch_reply',
  'post_comment_reply',
  'board_watch_thread',
  'content_reaction',
  'event_rsvp',
]);
const MENTION_TYPES = new Set(['mention']);
const GOV_TYPES = new Set([
  'thread_essence',
  'thread_moved',
  'thread_pinned',
  'thread_locked',
  'thread_moderated',
  'reply_moderated',
  'pending_review',
  'join_approved',
  'join_rejected',
  'new_join_request',
  'circle_role_changed',
  'circle_muted',
  'circle_banned',
  'circle_restored',
  'new_report',
  'report_resolved',
  'comment_approved',
  'account_notice',
  'invite_redeemed',
  'security_alert',
]);

export const ECONOMY_NOTIFICATION_TYPES = new Set([
  'coin_tip',
  'coin_bounty',
  'coin_unlock',
  'coin_milestone',
  'coin_admin_adjust',
  'thread_boosted',
]);

export const ALL_NOTIFICATION_TYPES = new Set([
  ...REPLY_TYPES,
  ...MENTION_TYPES,
  ...GOV_TYPES,
  ...ECONOMY_NOTIFICATION_TYPES,
]);

/**
 * Granular opt-out subcategory keys stored in user_notification_prefs.disabled_types_json.
 * Every user-configurable notification type maps to one subcategory (except `mention`,
 * which already has its own dedicated top-level switch, and `security_alert`, which is
 * always delivered in-app for account safety).
 */
export const NOTIFICATION_PREF_SUBKEY_GROUPS = {
  // Replies & interactions
  forum_replies: ['thread_reply', 'reply_reply', 'thread_accepted', 'ai_reply'],
  reply_quotes: ['reply_quoted'],
  blog_comments: ['post_comment_reply'],
  watches: ['thread_watch_reply', 'board_watch_thread'],
  reactions: ['content_reaction'],
  events: ['event_rsvp'],
  // Governance & system
  thread_lifecycle: ['thread_moved', 'thread_pinned', 'thread_locked', 'thread_essence'],
  content_moderation: ['thread_moderated', 'reply_moderated', 'comment_approved'],
  board_membership: [
    'join_approved',
    'join_rejected',
    'circle_role_changed',
    'circle_muted',
    'circle_banned',
    'circle_restored',
  ],
  moderation_queue: ['new_join_request', 'new_report', 'report_resolved', 'pending_review'],
  account_invites: ['account_notice', 'invite_redeemed'],
  // Shanshi economy & boosts
  economy_rewards: ['coin_tip', 'coin_bounty', 'coin_unlock'],
  economy_honors: ['coin_milestone', 'coin_admin_adjust'],
  thread_boosts: ['thread_boosted'],
};

export const NOTIFICATION_PREF_SUBKEYS = new Set(Object.keys(NOTIFICATION_PREF_SUBKEY_GROUPS));

export const TYPE_TO_PREF_SUBKEY = new Map(
  Object.entries(NOTIFICATION_PREF_SUBKEY_GROUPS).flatMap(([subkey, types]) =>
    types.map((t) => [t, subkey]),
  ),
);

export function parseDisabledSubkeys(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item === 'string' && NOTIFICATION_PREF_SUBKEYS.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function formatNotificationPrefs(row) {
  const safe = row || {};
  return {
    inappReplies: safe.inapp_replies !== undefined ? Boolean(safe.inapp_replies) : true,
    inappMentions: safe.inapp_mentions !== undefined ? Boolean(safe.inapp_mentions) : true,
    inappGovernance: safe.inapp_governance !== undefined ? Boolean(safe.inapp_governance) : true,
    inappEconomy: safe.inapp_economy !== undefined ? Boolean(safe.inapp_economy) : true,
    emailReplies: safe.email_replies !== undefined ? Boolean(safe.email_replies) : true,
    emailMentions: safe.email_mentions !== undefined ? Boolean(safe.email_mentions) : false,
    emailGovernance: safe.email_governance !== undefined ? Boolean(safe.email_governance) : true,
    emailEconomyEvents: safe.email_economy_events !== undefined ? Boolean(safe.email_economy_events) : true,
    emailEconomyDigest: safe.email_economy_digest !== undefined ? Boolean(safe.email_economy_digest) : false,
    disabledTypes: parseDisabledSubkeys(safe.disabled_types_json),
  };
}

/** Circle-level notifications that are considered read once the recipient opens that circle's page */
export const CIRCLE_VIEW_READ_TYPES = [
  'join_approved',
  'circle_role_changed',
  'circle_muted',
  'circle_restored',
  'report_resolved',
];

/** Lobby/directory-level notifications whose link points to /circles or /forum */
export const LOBBY_VIEW_READ_TYPES = ['join_rejected', 'circle_banned'];

export function getUserNotificationSummary(db, userId) {
  if (!userId) return { unreadCount: 0, totalCount: 0, unreadByCircle: {} };
  const counts = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END), 0) AS unread
       FROM user_notifications
       WHERE recipient_id = ?`,
    )
    .get(userId);
  const byCircleRows = db
    .prepare(
      `SELECT circle_id, COUNT(*) AS c
       FROM user_notifications
       WHERE recipient_id = ? AND is_read = 0 AND circle_id IS NOT NULL
       GROUP BY circle_id`,
    )
    .all(userId);
  const unreadByCircle = {};
  for (const row of byCircleRows) {
    if (row.circle_id && Number(row.c || 0) > 0) {
      unreadByCircle[row.circle_id] = Number(row.c);
    }
  }
  return {
    unreadCount: Number(counts?.unread || 0),
    totalCount: Number(counts?.total || 0),
    unreadByCircle,
  };
}

/**
 * Mark unread notifications as read by explicit IDs, threadId, circleId, types, or all.
 * Returns { marked, unreadCount, totalCount, unreadByCircle }.
 */
export function markUserNotificationsRead(db, userId, scope = {}) {
  if (!userId) return { marked: 0, unreadCount: 0, totalCount: 0, unreadByCircle: {} };
  const now = new Date().toISOString();
  let marked = 0;

  const cleanTypes = Array.isArray(scope.types)
    ? [...new Set(scope.types.filter((t) => typeof t === 'string' && ALL_NOTIFICATION_TYPES.has(t)))]
    : [];

  if (scope.all === true) {
    const res = db
      .prepare('UPDATE user_notifications SET is_read = 1, read_at = ? WHERE recipient_id = ? AND is_read = 0')
      .run(now, userId);
    marked = Number(res.changes || 0);
  } else if (Array.isArray(scope.ids) && scope.ids.length > 0) {
    const cleanIds = scope.ids
      .filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 64)
      .slice(0, 100);
    const stmt = db.prepare(
      'UPDATE user_notifications SET is_read = 1, read_at = ? WHERE recipient_id = ? AND id = ? AND is_read = 0',
    );
    for (const id of cleanIds) {
      marked += Number(stmt.run(now, userId, id).changes || 0);
    }
  } else if (typeof scope.threadId === 'string' && scope.threadId.trim()) {
    const res = db
      .prepare(
        'UPDATE user_notifications SET is_read = 1, read_at = ? WHERE recipient_id = ? AND thread_id = ? AND is_read = 0',
      )
      .run(now, userId, scope.threadId.trim());
    marked = Number(res.changes || 0);
  } else if (typeof scope.circleId === 'string' && scope.circleId.trim()) {
    const targetTypes = cleanTypes.length > 0 ? cleanTypes : CIRCLE_VIEW_READ_TYPES;
    const placeholders = targetTypes.map(() => '?').join(', ');
    const res = db
      .prepare(
        `UPDATE user_notifications
         SET is_read = 1, read_at = ?
         WHERE recipient_id = ? AND circle_id = ? AND is_read = 0 AND type IN (${placeholders})`,
      )
      .run(now, userId, scope.circleId.trim(), ...targetTypes);
    marked = Number(res.changes || 0);
  } else if (cleanTypes.length > 0) {
    const placeholders = cleanTypes.map(() => '?').join(', ');
    const res = db
      .prepare(
        `UPDATE user_notifications
         SET is_read = 1, read_at = ?
         WHERE recipient_id = ? AND is_read = 0 AND type IN (${placeholders})`,
      )
      .run(now, userId, ...cleanTypes);
    marked = Number(res.changes || 0);
  }

  const summary = getUserNotificationSummary(db, userId);
  if (marked > 0) {
    try {
      getSseHub(db).emitToUser(userId, 'notification', summary);
    } catch {
      /* ignore SSE push failure */
    }
  }
  return {
    marked,
    ...summary,
  };
}

/**
 * Mark circle moderation notifications as read when a moderator handles a request or report.
 * Always clears the acting moderator's unread alerts for that circle/type; if the circle's
 * pending queue is now empty, also clears stale unread alerts for all other moderators.
 */
export function resolveCircleModNotifications(db, circleId, kind, actorUserId = null) {
  if (!circleId) return 0;
  const now = new Date().toISOString();
  const notifType = kind === 'reports' ? 'new_report' : 'new_join_request';
  let cleared = 0;

  if (actorUserId) {
    const own = db
      .prepare(
        'UPDATE user_notifications SET is_read = 1, read_at = ? WHERE recipient_id = ? AND circle_id = ? AND type = ? AND is_read = 0',
      )
      .run(now, actorUserId, circleId, notifType);
    cleared += Number(own.changes || 0);
  }

  const remaining =
    kind === 'reports'
      ? Number(
          db
            .prepare("SELECT COUNT(*) AS c FROM circle_reports WHERE circle_id = ? AND status = 'open'")
            .get(circleId)?.c || 0,
        )
      : Number(
          db
            .prepare("SELECT COUNT(*) AS c FROM circle_join_requests WHERE circle_id = ? AND status = 'pending'")
            .get(circleId)?.c || 0,
        );

  if (remaining === 0) {
    const allMods = db
      .prepare(
        'UPDATE user_notifications SET is_read = 1, read_at = ? WHERE circle_id = ? AND type = ? AND is_read = 0',
      )
      .run(now, circleId, notifType);
    cleared += Number(allMods.changes || 0);
  }

  return cleared;
}

export function extractMentions(markdown, max = 5) {
  const stripped = String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ');
  const found = new Set();
  const re = /(?:^|[\s(（[【,，。.;；:：!！?？])@([a-z0-9][a-z0-9_-]{1,31})\b/gi;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    found.add(m[1].toLowerCase());
    if (found.size >= max) break;
  }
  return [...found];
}

function getPrefs(db, userId) {
  const row = db.prepare('SELECT * FROM user_notification_prefs WHERE user_id = ?').get(userId);
  if (!row) {
    return {
      inapp_replies: 1,
      inapp_mentions: 1,
      inapp_governance: 1,
      inapp_economy: 1,
      email_replies: 1,
      email_mentions: 0,
      email_governance: 1,
      email_economy_events: 1,
      email_economy_digest: 0,
      last_economy_email_at: '',
      last_economy_digest_week: '',
      disabled_types_json: '[]',
      disabledSubkeys: new Set(),
    };
  }
  const disabledList = parseDisabledSubkeys(row.disabled_types_json);
  return {
    ...row,
    inapp_economy: row.inapp_economy !== undefined ? row.inapp_economy : 1,
    email_economy_events: row.email_economy_events !== undefined ? row.email_economy_events : 1,
    email_economy_digest: row.email_economy_digest !== undefined ? row.email_economy_digest : 0,
    last_economy_email_at: row.last_economy_email_at || '',
    last_economy_digest_week: row.last_economy_digest_week || '',
    disabled_types_json: JSON.stringify(disabledList),
    disabledSubkeys: new Set(disabledList),
  };
}

function canRecipientViewCircle(db, circleId, recipient) {
  if (!circleId) return true;
  const circle = db.prepare('SELECT visibility FROM circles WHERE id = ?').get(circleId);
  if (!circle) return false;
  const mem = db
    .prepare('SELECT status FROM circle_members WHERE circle_id = ? AND user_id = ?')
    .get(circleId, recipient.id);
  if (mem?.status === 'banned') return false;
  if (circle.visibility === 'public') return true;
  if (SITE_CIRCLE_MOD_ROLES.has(recipient.role)) return true;
  return Boolean(mem && (mem.status === 'active' || mem.status === 'muted'));
}

/**
 * Create an in-app notification and optionally queue an email via notify.sendCircleNotificationEmail.
 * Enforces self-trigger skip, private/restricted circle visibility checks, and user preferences.
 */
export function dispatchCircleNotification(
  db,
  notify,
  {
    recipientId,
    actorId = null,
    type,
    circleId = null,
    threadId = null,
    replyId = null,
    title,
    excerpt = '',
    linkUrl = '/forum',
    skipCircleVisibilityCheck = false,
    skipEmail = false,
    allowSelf = false,
    dedupeWindowMs = 0,
  },
) {
  if (!recipientId || !ALL_NOTIFICATION_TYPES.has(type)) return false;
  if (!allowSelf && actorId && recipientId === actorId) return false;

  const recipient = db.prepare("SELECT * FROM users WHERE id = ? AND status = 'active'").get(recipientId);
  if (!recipient) return false;

  if (!skipCircleVisibilityCheck && circleId && !canRecipientViewCircle(db, circleId, recipient)) {
    return false;
  }

  // Optional anti-spam deduplication window (e.g. 24h for reactions from the same actor on the same target)
  if (dedupeWindowMs > 0) {
    const cutoffIso = new Date(Date.now() - dedupeWindowMs).toISOString();
    const recent = db
      .prepare(
        `SELECT 1 FROM user_notifications
         WHERE recipient_id = ?
           AND type = ?
           AND COALESCE(actor_id, '') = COALESCE(?, '')
           AND COALESCE(thread_id, '') = COALESCE(?, '')
           AND COALESCE(reply_id, '') = COALESCE(?, '')
           AND created_at >= ?
         LIMIT 1`,
      )
      .get(recipientId, type, actorId, threadId, replyId, cutoffIso);
    if (recent) return false;
  }

  const prefs = getPrefs(db, recipientId);
  const subkey = TYPE_TO_PREF_SUBKEY.get(type);
  const subEnabled = !subkey || !prefs.disabledSubkeys.has(subkey);
  let wantInapp = true;
  let wantEmail = false;
  if (type === 'security_alert') {
    wantInapp = true;
    wantEmail = false;
  } else if (!subEnabled) {
    wantInapp = false;
    wantEmail = false;
  } else if (REPLY_TYPES.has(type)) {
    wantInapp = Boolean(prefs.inapp_replies);
    wantEmail = !skipEmail && Boolean(prefs.email_replies);
  } else if (MENTION_TYPES.has(type)) {
    wantInapp = Boolean(prefs.inapp_mentions);
    wantEmail = !skipEmail && Boolean(prefs.email_mentions);
  } else if (GOV_TYPES.has(type)) {
    wantInapp = Boolean(prefs.inapp_governance);
    wantEmail = !skipEmail && Boolean(prefs.email_governance);
  } else if (ECONOMY_NOTIFICATION_TYPES.has(type)) {
    wantInapp = Boolean(prefs.inapp_economy);
    wantEmail = false;
  }

  if (wantInapp) {
    db.prepare(
      `INSERT INTO user_notifications (
        id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
        title, excerpt, link_url, is_read, created_at, read_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL)`,
    ).run(
      randomUUID(),
      recipientId,
      actorId,
      type,
      circleId,
      threadId,
      replyId,
      String(title || '').slice(0, 180),
      String(excerpt || '').slice(0, 240),
      String(linkUrl || '/forum').slice(0, 300),
      new Date().toISOString(),
    );
    try {
      getSseHub(db).emitToUser(recipientId, 'notification', getUserNotificationSummary(db, recipientId));
    } catch {
      /* ignore SSE push failure */
    }
  }

  if (wantEmail && notify?.sendCircleNotificationEmail) {
    notify.sendCircleNotificationEmail({
      recipient,
      title: String(title || '').slice(0, 180),
      excerpt: String(excerpt || '').slice(0, 240),
      linkUrl,
    });
  }
  return true;
}

/**
 * Dispatch an L2 economy notification (in-app inbox + optional high-value instant email with anti-spam cooldown).
 * Respects user_notification_prefs.inapp_economy, email_economy_events, last_economy_email_at,
 * and dynamic site_settings.economy.notifications thresholds.
 */
export function dispatchEconomyNotification(
  db,
  notify,
  {
    recipientId,
    actorId = null,
    type,
    circleId = null,
    threadId = null,
    replyId = null,
    title,
    excerpt = '',
    linkUrl = '/me?tab=wallet',
    amount = 0,
    balanceAfter = null,
    eligibleForEmail = false,
    forceEmailThresholdBypass = false,
    economyConfig = null,
    nowDate = new Date(),
  },
) {
  if (!recipientId || !ECONOMY_NOTIFICATION_TYPES.has(type)) {
    return { inappSent: false, emailSent: false, emailSkippedReason: 'invalid' };
  }
  if (actorId && recipientId === actorId && type !== 'coin_milestone' && type !== 'coin_admin_adjust') {
    return { inappSent: false, emailSent: false, emailSkippedReason: 'self' };
  }

  const recipient = db.prepare("SELECT * FROM users WHERE id = ? AND status = 'active'").get(recipientId);
  if (!recipient) {
    return { inappSent: false, emailSent: false, emailSkippedReason: 'recipient_inactive' };
  }

  const prefs = getPrefs(db, recipientId);
  const subkey = TYPE_TO_PREF_SUBKEY.get(type);
  const subEnabled = !subkey || !prefs.disabledSubkeys.has(subkey);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const nowMs = Date.parse(nowIso);

  let inappSent = false;
  if (subEnabled && Boolean(prefs.inapp_economy)) {
    db.prepare(
      `INSERT INTO user_notifications (
        id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
        title, excerpt, link_url, is_read, created_at, read_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL)`,
    ).run(
      randomUUID(),
      recipientId,
      actorId,
      type,
      circleId,
      threadId,
      replyId,
      String(title || '').slice(0, 180),
      String(excerpt || '').slice(0, 240),
      String(linkUrl || '/me?tab=wallet').slice(0, 300),
      nowIso,
    );
    inappSent = true;
    try {
      getSseHub(db).emitToUser(recipientId, 'notification', getUserNotificationSummary(db, recipientId));
    } catch {
      /* ignore SSE push failure */
    }
  }

  let emailSent = false;
  let emailSkippedReason = '';
  const notifCfg = economyConfig?.notifications || {
    emailInstantEnabled: true,
    emailInstantMinAmount: 10,
    emailInstantCooldownMinutes: 10,
  };

  if (!eligibleForEmail) {
    emailSkippedReason = 'not_email_event';
  } else if (!subEnabled) {
    emailSkippedReason = 'user_opted_out';
  } else if (!notifCfg.emailInstantEnabled) {
    emailSkippedReason = 'global_disabled';
  } else if (!prefs.email_economy_events) {
    emailSkippedReason = 'user_opted_out';
  } else if (!recipient.email || !recipient.email_verified_at) {
    emailSkippedReason = 'unverified_email';
  } else if (!forceEmailThresholdBypass && Math.abs(Number(amount || 0)) < Number(notifCfg.emailInstantMinAmount || 10)) {
    emailSkippedReason = 'below_threshold';
  } else {
    const cooldownMs = Math.max(0, Number(notifCfg.emailInstantCooldownMinutes ?? 10)) * 60 * 1000;
    const lastMs = prefs.last_economy_email_at ? Date.parse(prefs.last_economy_email_at) : 0;
    if (cooldownMs > 0 && Number.isFinite(lastMs) && lastMs > 0 && nowMs - lastMs < cooldownMs) {
      emailSkippedReason = 'cooldown';
    } else if (notify?.sendEconomyNotificationEmail) {
      const queued = notify.sendEconomyNotificationEmail({
        recipient,
        title: String(title || '').slice(0, 180),
        excerpt: String(excerpt || '').slice(0, 300),
        linkUrl,
        amount: Number(amount || 0),
        balanceAfter: balanceAfter !== null && balanceAfter !== undefined ? Number(balanceAfter) : Number(recipient.coin_balance || 0),
        currencyNameZh: economyConfig?.currencyNameZh || '山石',
        currencySymbol: economyConfig?.currencySymbol || 'SS',
      });
      if (queued) {
        emailSent = true;
        db.prepare(
          `INSERT INTO user_notification_prefs (
            user_id, inapp_replies, inapp_mentions, inapp_governance, inapp_economy,
            email_replies, email_mentions, email_governance, email_economy_events, email_economy_digest,
            last_economy_email_at, updated_at
          ) VALUES (?, 1, 1, 1, 1, 1, 0, 1, 1, 0, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            last_economy_email_at = excluded.last_economy_email_at,
            updated_at = excluded.updated_at`,
        ).run(recipientId, nowIso, nowIso);
      } else {
        emailSkippedReason = 'smtp_disabled';
      }
    } else {
      emailSkippedReason = 'no_notify_service';
    }
  }

  return { inappSent, emailSent, emailSkippedReason };
}
