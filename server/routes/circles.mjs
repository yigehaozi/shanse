import { randomBytes, randomUUID } from 'node:crypto';
import { getSseHub } from '../sse-hub.mjs';
import { STAFF_ROLES, can, decryptSecret, encryptSecret, sha256Hex } from '../auth.mjs';
import {
  CIRCLE_VIEW_READ_TYPES,
  dispatchCircleNotification,
  extractMentions,
  markUserNotificationsRead,
  resolveCircleModNotifications,
} from '../circles-notify.mjs';
import {
  ApiError,
  UUID_RE,
  computeWordMatches,
  escapeLike,
  fields,
  invalid,
  isoDateOptional,
  pageParams,
  rawText,
  readJsonBody,
  readRawBody,
  safeUrl,
  strictSlug,
  text,
  writeAuditLog,
} from '../http-utils.mjs';
import {
  collectMentionHandlesFromHtml,
  deriveExcerpt,
  hydrateMentionsInHtml,
  lookupMentionUsers,
  renderReplyMarkdown,
  renderThreadMarkdown,
} from '../markdown.mjs';
import { parseMultipart, saveUploadedImage } from '../media.mjs';
import { getSiteSettings, hasSecretSetting } from '../settings.mjs';
import { AI_HANDLE, AI_USER_ID, DEFAULT_AI_SETTINGS } from '../ai-config.mjs';
import { enqueueAiInvocation, queryPendingAiInvocations } from '../ai-service.mjs';
import { classifyUidVanity } from '../uid.mjs';
import { VALID_HIGHLIGHT_STYLES, getShopItemConfig, resolveUserLevelState } from '../economy-config.mjs';
import {
  addThreadBounty,
  awardAction,
  awardThreadBounty,
  bumpThread,
  clawbackByRef,
  getEconomySettings,
  getTargetTipSummary,
  highlightThread,
  lockThreadBounty,
  refundThreadBounty,
  unlockPaidResource,
} from '../economy.mjs';
import { checkAndGrantAchievementMedals, getEquippedMedalsMap } from '../economy-market.mjs';
import {
  THREAD_KINDS,
  castPollVote,
  cleanupThreadWidgetTables,
  closePollEarly,
  getDebateAuthorStancesMap,
  getThreadWidgetDetail,
  getThreadWidgetSummaries,
  normalizeThreadPayloadByKind,
  normalizeThreadTypesConfig,
  prepareThreadWidgetUpdate,
  syncPollOptions,
  updateDebateStance,
  updateEventRsvp,
} from '../circle-widgets.mjs';
import {
  buildReplyOrderClause,
  buildThreadReadState,
  canUserPostInBoard,
  getForumSectionsTree,
  getForumTelemetry,
  getThreadFloorAnchors,
  getThreadParticipantsMap,
  getThreadViewerMetaMap,
  isValidPostPolicy,
  parseTagsJson,
  recomputeBoardWatcherCount,
  resolveEffectivePostPolicy,
  resolveReplyFloorLocation,
  syncThreadTags,
} from '../forum-helpers.mjs';

export const RESERVED_CIRCLE_SLUGS = new Set([
  'lobby',
  'sections',
  'tags',
  'boards',
  'thread-types',
  'search',
  'upload',
  'create',
  'new',
  'mine',
  'joined',
  'mod',
  'admin',
  'api',
  'settings',
]);

const VISIBILITIES = new Set(['public', 'restricted', 'private']);
const JOIN_MODES = new Set(['open', 'approval', 'invite_only']);
const REACTION_KINDS = new Set(['insight', 'spoton', 'useful', 'cheers']);
const REPORT_TARGET_TYPES = new Set(['thread', 'reply', 'member']);
const REPORT_REASONS = new Set(['spam', 'harassment', 'offtopic', 'nsfw', 'impersonation', 'other']);
const MOD_ACTIONS = new Set([
  'pin',
  'unpin',
  'global_pin',
  'global_unpin',
  'lock',
  'unlock',
  'feature',
  'unfeature',
  'essence',
  'unessence',
  'hide',
  'publish',
  'delete',
  'move',
]);

function getCirclesConfig(db) {
  const settings = getSiteSettings(db);
  return {
    settings,
    circles: {
      enabled: true,
      registrationMode: 'open',
      requireEmailVerification: false,
      creationPolicy: 'staff_only',
      defaultCircleQuota: 1,
      wordFilterAction: 'block',
      maxUploadBytes: 3 * 1024 * 1024,
      dailyUploadQuotaCount: 20,
      dailyUploadQuotaBytes: 30 * 1024 * 1024,
      ...(settings.circles || {}),
    },
  };
}

function isSiteAdmin(user) {
  return Boolean(user && user.role === 'admin');
}

function isSiteModerator(user) {
  return Boolean(user && (user.role === 'admin' || user.role === 'moderator'));
}

function getMembership(db, circleId, userId) {
  if (!circleId || !userId) return null;
  const row = db
    .prepare('SELECT * FROM circle_members WHERE circle_id = ? AND user_id = ?')
    .get(circleId, userId);
  if (!row) return null;
  if (row.status === 'muted' && row.muted_until && row.muted_until <= new Date().toISOString()) {
    const nowIso = new Date().toISOString();
    db.prepare(
      "UPDATE circle_members SET status = 'active', muted_until = NULL, updated_at = ? WHERE circle_id = ? AND user_id = ?",
    ).run(nowIso, circleId, userId);
    writeCircleModLog(db, {
      circleId,
      actorId: null,
      action: 'auto_unmute',
      targetType: 'member',
      targetId: userId,
      reason: 'mute_expired',
    });
    return { ...row, status: 'active', muted_until: null, updated_at: nowIso };
  }
  return row;
}

function canModerateCircle(circle, membership, user) {
  if (!user) return false;
  if (isSiteModerator(user)) return true;
  return Boolean(
    membership &&
      membership.status === 'active' &&
      (membership.role === 'owner' || membership.role === 'moderator'),
  );
}

function canManageCircleSettings(circle, membership, user) {
  if (!user) return false;
  if (isSiteAdmin(user)) return true;
  return Boolean(membership && membership.status === 'active' && membership.role === 'owner');
}

function assertCanViewCircle(circle, membership, user) {
  if (!circle) throw new ApiError(404, 'circle_not_found');
  if (circle.status === 'pending_approval') {
    if (!user || (!isSiteModerator(user) && circle.creator_id !== user.id)) {
      throw new ApiError(404, 'circle_not_found');
    }
    return;
  }
  if (circle.visibility === 'private') {
    if (isSiteModerator(user)) return;
    if (membership && (membership.status === 'active' || membership.status === 'muted')) return;
    throw new ApiError(404, 'circle_not_found');
  }
  if (membership?.status === 'banned' && !isSiteModerator(user)) {
    throw new ApiError(403, 'circle_banned', { reason: membership.ban_reason || '' });
  }
}

function assertCanReadThreads(circle, membership, user) {
  assertCanViewCircle(circle, membership, user);
  if (circle.visibility === 'public') return;
  if (isSiteModerator(user)) return;
  if (membership && (membership.status === 'active' || membership.status === 'muted')) return;
  if (circle.visibility === 'private') throw new ApiError(404, 'circle_not_found');
  throw new ApiError(403, 'circle_members_only');
}

function assertCanWriteInCircle(circle, membership, user) {
  if (!user) throw new ApiError(401, 'unauthorized');
  if (!circle) throw new ApiError(404, 'circle_not_found');
  if (circle.status !== 'active') {
    if (circle.visibility === 'private' && !membership && !isSiteModerator(user)) {
      throw new ApiError(404, 'circle_not_found');
    }
    throw new ApiError(403, 'circle_archived');
  }
  if (membership?.status === 'banned') {
    if (circle.visibility === 'private') throw new ApiError(404, 'circle_not_found');
    throw new ApiError(403, 'circle_banned', { reason: membership.ban_reason || '' });
  }
  if (membership?.status === 'muted') {
    throw new ApiError(403, 'circle_muted', { mutedUntil: membership.muted_until });
  }
  const isMod = canModerateCircle(circle, membership, user);
  if (canUserPostInBoard(circle, membership, user, isMod)) return;
  const policy = resolveEffectivePostPolicy(circle);
  if (policy === 'staff_only' || !circle.allow_member_threads) {
    throw new ApiError(403, 'posting_restricted');
  }
  if (circle.visibility === 'private') throw new ApiError(404, 'circle_not_found');
  throw new ApiError(403, 'circle_members_only');
}

function resolveForumPagination(url, defaultPageSize = 20, maxPageSize = 50) {
  const hasPageParam = url.searchParams.has('page') || url.searchParams.has('pageSize');
  if (hasPageParam) {
    const rawSize = Number(url.searchParams.get('pageSize') || url.searchParams.get('limit') || defaultPageSize);
    const limit = Number.isFinite(rawSize) ? Math.min(maxPageSize, Math.max(1, Math.round(rawSize))) : defaultPageSize;
    const rawPage = Number(url.searchParams.get('page') || 1);
    const page = Number.isFinite(rawPage) ? Math.max(1, Math.round(rawPage)) : 1;
    return { page, pageSize: limit, limit, offset: (page - 1) * limit };
  }
  const { offset, limit } = pageParams(url, defaultPageSize, maxPageSize);
  const page = Math.floor(offset / Math.max(1, limit)) + 1;
  return { page, pageSize: limit, limit, offset };
}

function canNonMemberInteract(circle) {
  return Boolean(
    circle &&
      circle.visibility === 'public' &&
      (circle.allow_non_member_interact === undefined ? true : Boolean(circle.allow_non_member_interact)),
  );
}

function assertCanInteractInCircle(circle, membership, user) {
  if (!user) throw new ApiError(401, 'unauthorized');
  if (!circle) throw new ApiError(404, 'circle_not_found');
  if (circle.status !== 'active') {
    if (circle.visibility === 'private' && !membership && !isSiteModerator(user)) {
      throw new ApiError(404, 'circle_not_found');
    }
    throw new ApiError(403, 'circle_archived');
  }
  if (membership?.status === 'banned') {
    if (circle.visibility === 'private') throw new ApiError(404, 'circle_not_found');
    throw new ApiError(403, 'circle_banned', { reason: membership.ban_reason || '' });
  }
  if (membership?.status === 'muted') {
    throw new ApiError(403, 'circle_muted', { mutedUntil: membership.muted_until });
  }
  if (membership?.status === 'active' || isSiteModerator(user) || canNonMemberInteract(circle)) return;
  if (circle.visibility === 'private') throw new ApiError(404, 'circle_not_found');
  throw new ApiError(403, 'circle_members_only');
}

function assertCanReactInCircle(circle, membership, user) {
  return assertCanInteractInCircle(circle, membership, user);
}

function assertCanReportInCircle(circle, membership, user) {
  if (!user) throw new ApiError(401, 'unauthorized');
  if (!circle) throw new ApiError(404, 'circle_not_found');
  if (membership?.status === 'banned') {
    if (circle.visibility === 'private') throw new ApiError(404, 'circle_not_found');
    throw new ApiError(403, 'circle_banned');
  }
  if (circle.visibility === 'public') return;
  if (
    isSiteModerator(user) ||
    (membership && (membership.status === 'active' || membership.status === 'muted'))
  ) {
    return;
  }
  if (circle.visibility === 'private') throw new ApiError(404, 'circle_not_found');
  throw new ApiError(403, 'circle_members_only');
}

export function writeCircleModLog(
  db,
  { circleId, actorId = null, action, targetType, targetId = '', reason = '', meta = {} },
) {
  try {
    db.prepare(
      `INSERT INTO circle_mod_logs (id, circle_id, actor_id, action, target_type, target_id, reason, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(),
      circleId,
      actorId,
      action,
      targetType,
      String(targetId || ''),
      String(reason || '').slice(0, 300),
      JSON.stringify(meta || {}),
      new Date().toISOString(),
    );
  } catch {
    /* keep primary tx safe */
  }
}

export function recomputeCircleCounts(db, circleId) {
  const memCount = db
    .prepare("SELECT COUNT(*) AS c FROM circle_members WHERE circle_id = ? AND status IN ('active', 'muted')")
    .get(circleId).c;
  const threadRow = db
    .prepare(
      `SELECT COUNT(*) AS c, MAX(COALESCE(last_reply_at, created_at)) AS last_act
       FROM circle_threads
       WHERE circle_id = ? AND status = 'published'`,
    )
    .get(circleId);
  db.prepare(
    'UPDATE circles SET member_count = ?, thread_count = ?, last_activity_at = COALESCE(?, last_activity_at) WHERE id = ?',
  ).run(memCount, threadRow.c, threadRow.last_act || null, circleId);
}

function recomputeThreadReplyStats(db, threadId) {
  const countRow = db
    .prepare("SELECT COUNT(*) AS c FROM circle_replies WHERE thread_id = ? AND status = 'published'")
    .get(threadId);
  const lastRow = db
    .prepare(
      "SELECT created_at, author_id FROM circle_replies WHERE thread_id = ? AND status = 'published' ORDER BY created_at DESC LIMIT 1",
    )
    .get(threadId);
  db.prepare(
    'UPDATE circle_threads SET reply_count = ?, last_reply_at = ?, last_reply_user_id = ? WHERE id = ?',
  ).run(countRow.c, lastRow?.created_at ?? null, lastRow?.author_id ?? null, threadId);
}

function parseJsonArray(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeImagesInput(rawImages, maxCount = 9) {
  if (rawImages === undefined || rawImages === null) return [];
  if (!Array.isArray(rawImages)) invalid();
  if (rawImages.length > maxCount) throw new ApiError(400, 'too_many_images');
  const out = [];
  const seen = new Set();
  for (const item of rawImages) {
    let url = '';
    let alt = '';
    if (typeof item === 'string') {
      url = item.trim();
    } else if (item && typeof item === 'object') {
      url = typeof item.url === 'string' ? item.url.trim() : '';
      alt = typeof item.alt === 'string' ? item.alt.trim().slice(0, 160) : '';
    } else {
      invalid();
    }
    if (!url || !url.startsWith('/uploads/') || url.includes('..') || url.includes('\0')) {
      throw new ApiError(400, 'invalid_attachment_url');
    }
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ url, alt });
  }
  return out;
}

function extractUploadUrlsFromMarkdown(md) {
  const urls = new Set();
  const re = /\/uploads\/\d{4}\/\d{2}\/[a-f0-9-]+\.(?:png|jpg|jpeg|webp|gif|avif)/gi;
  let m;
  while ((m = re.exec(String(md || ''))) !== null) {
    urls.add(m[0]);
  }
  return [...urls];
}

function verifyAndCollectMediaIds(db, { user, urls, existingTargetType = null, existingTargetId = null }) {
  const uniqueUrls = [...new Set(urls.filter((u) => typeof u === 'string' && u.startsWith('/uploads/')))];
  if (!uniqueUrls.length) return [];
  const existingMediaIds = new Set();
  if (existingTargetType && existingTargetId) {
    const bound = db
      .prepare('SELECT media_id FROM circle_attachments WHERE target_type = ? AND target_id = ?')
      .all(existingTargetType, existingTargetId);
    for (const b of bound) existingMediaIds.add(b.media_id);
  }
  const mediaRows = [];
  for (const url of uniqueUrls) {
    const media = db.prepare('SELECT id, uploader_id, url FROM media WHERE url = ?').get(url);
    if (!media) {
      throw new ApiError(400, 'attachment_not_found');
    }
    if (!isSiteAdmin(user) && media.uploader_id !== user.id && !existingMediaIds.has(media.id)) {
      throw new ApiError(403, 'attachment_not_owned');
    }
    mediaRows.push(media);
  }
  return mediaRows;
}

function syncTargetAttachments(db, { circleId, targetType, targetId, mediaRows, uploaderId }) {
  db.prepare('DELETE FROM circle_attachments WHERE target_type = ? AND target_id = ?').run(
    targetType,
    targetId,
  );
  if (!mediaRows.length) return;
  const nowIso = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO circle_attachments (media_id, circle_id, target_type, target_id, uploader_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const m of mediaRows) {
    stmt.run(m.id, circleId, targetType, targetId, m.uploader_id ?? uploaderId ?? null, nowIso);
  }
}

function formatAuthorBrief(row, prefix = 'author_', db = null) {
  const username = row[`${prefix}username`] || '';
  const role = row[`${prefix}role`] || 'member';
  const circleRole = row[`${prefix}circle_role`] || null;
  const rawUid = row[`${prefix}uid`] ?? null;
  const uidMeta =
    db && rawUid != null
      ? classifyUidVanity(db, rawUid)
      : { uid: rawUid != null ? Number(rawUid) : null, isVanityUid: false, uidLabel: '' };
  const kind = STAFF_ROLES.includes(role) ? 'staff' : 'member';
  const authorId = row[`${prefix}id`] || row.author_id || null;
  let eco = null;
  let isAi = authorId === AI_USER_ID || username.toLowerCase() === AI_HANDLE;
  if (db && authorId) {
    const u = db
      .prepare(
        'SELECT coin_level, coin_earned_total, custom_seal, custom_seal_enabled, avatar_frame, name_style, card_theme, seal_style, floor_style, COALESCE(is_ai, 0) AS is_ai FROM users WHERE id = ?',
      )
      .get(authorId);
    if (u) {
      if (u.is_ai) isAi = true;
      if (!isAi) {
        const ecoCfg = getEconomySettings(db);
        const lv = resolveUserLevelState(
          { coinLevel: Number(u.coin_level ?? 1), coinEarnedTotal: Number(u.coin_earned_total ?? 0), coinBalance: 0 },
          ecoCfg,
        );
        const equippedMedals = getEquippedMedalsMap(db, [authorId]).get(authorId) || [];
        eco = {
          coinLevel: lv.level,
          coinLevelInfo: {
            level: lv.level,
            nameZh: lv.current.nameZh,
            nameEn: lv.current.nameEn,
            badgeTone: lv.current.badgeTone,
          },
          customSeal: u.custom_seal_enabled && u.custom_seal ? String(u.custom_seal) : '',
          avatarFrame: u.avatar_frame || '',
          nameStyle: u.name_style || '',
          cardTheme: u.card_theme || '',
          sealStyle: u.seal_style || '',
          floorStyle: u.floor_style || '',
          equippedMedals,
        };
      }
    }
  }
  const effectiveRole = isAi ? 'ai' : role;
  const effectiveKind = isAi ? 'ai' : kind;
  return {
    id: authorId,
    uid: isAi ? null : uidMeta.uid,
    isVanityUid: isAi ? false : uidMeta.isVanityUid,
    uidLabel: isAi ? '' : uidMeta.uidLabel,
    username,
    displayName: row[`${prefix}display_name`] || username || 'Member',
    avatarUrl: isAi ? '' : row[`${prefix}avatar_url`] || '',
    role: effectiveRole,
    isAi,
    circleRole: isAi ? null : circleRole,
    kind: effectiveKind,
    profileUrl: isAi
      ? '#ai-assistant'
      : effectiveKind === 'staff'
        ? `/authors/${encodeURIComponent(username)}`
        : `/u/${encodeURIComponent(username)}`,
    ...(eco || {}),
  };
}

function formatCircleRow(row, membership = null, pendingRequest = null, extra = {}) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    descriptionMd: row.description_md,
    rulesMd: row.rules_md,
    avatarUrl: row.avatar_url,
    bannerUrl: row.banner_url,
    visibility: row.visibility,
    joinMode: row.join_mode,
    status: row.status,
    sectionId: row.section_id || null,
    sectionSlug: extra.sectionSlug ?? row.section_slug ?? null,
    sectionName: extra.sectionName ?? row.section_name ?? null,
    sortOrder: Number(row.sort_order || 0),
    accentColor: row.accent_color || '',
    iconKey: row.icon_key || 'hash',
    postPolicy: resolveEffectivePostPolicy(row),
    allowMemberThreads: Boolean(row.allow_member_threads),
    allowNonMemberInteract:
      row.allow_non_member_interact === undefined ? true : Boolean(row.allow_non_member_interact),
    memberCount: Number(row.member_count || 0),
    watcherCount: Number(row.watcher_count ?? row.member_count ?? 0),
    isWatching: extra.isWatching !== undefined ? Boolean(extra.isWatching) : undefined,
    notifyNewThread: extra.notifyNewThread !== undefined ? Boolean(extra.notifyNewThread) : undefined,
    threadCount: Number(row.thread_count || 0),
    lastActivityAt: row.last_activity_at,
    creatorId: row.creator_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    membership: membership
      ? {
          role: membership.role,
          status: membership.status,
          mutedUntil: membership.muted_until,
          joinedAt: membership.joined_at,
        }
      : null,
    hasPendingRequest: Boolean(pendingRequest),
  };
}

function getReactionsMap(db, targetType, targetIds, userId = null) {
  const countsMap = new Map();
  const mineMap = new Map();
  if (!targetIds.length) return { countsMap, mineMap };
  const placeholders = targetIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT target_id, kind, COUNT(*) AS c
       FROM circle_reactions
       WHERE target_type = ? AND target_id IN (${placeholders})
       GROUP BY target_id, kind`,
    )
    .all(targetType, ...targetIds);
  for (const r of rows) {
    const entry = countsMap.get(r.target_id) || { insight: 0, spoton: 0, useful: 0, cheers: 0 };
    entry[r.kind] = Number(r.c || 0);
    countsMap.set(r.target_id, entry);
  }
  if (userId) {
    const mine = db
      .prepare(
        `SELECT target_id, kind
         FROM circle_reactions
         WHERE target_type = ? AND user_id = ? AND target_id IN (${placeholders})`,
      )
      .all(targetType, userId, ...targetIds);
    for (const r of mine) {
      const list = mineMap.get(r.target_id) || [];
      list.push(r.kind);
      mineMap.set(r.target_id, list);
    }
  }
  return { countsMap, mineMap };
}

function formatThreadRow(
  row,
  {
    reactions = null,
    myReactions = [],
    db = null,
    mentionUsers = null,
    widgetSummary = null,
    widgetDetail = null,
    isUnlocked = false,
    includeTips = false,
    participants = undefined,
    readState = undefined,
    bookmarked = undefined,
    watching = undefined,
    watchLevel = undefined,
    bookmarkCount = undefined,
    watcherCount = undefined,
  } = {},
) {
  const contentHtml =
    db || mentionUsers ? hydrateMentionsInHtml(db, row.content_html, mentionUsers) : row.content_html;
  const unlockPrice = Number(row.unlock_price || 0);
  const hasLockedContent = Boolean(unlockPrice > 0 && row.locked_content_md && String(row.locked_content_md).trim());
  const unlockedNow = Boolean(hasLockedContent && isUnlocked);
  const lockedContentHtml =
    unlockedNow && row.locked_content_html
      ? db || mentionUsers
        ? hydrateMentionsInHtml(db, row.locked_content_html, mentionUsers)
        : row.locked_content_html
      : null;
  const unlockCount =
    hasLockedContent && db
      ? Number(
          db
            .prepare("SELECT COUNT(*) AS c FROM coin_unlocks WHERE target_type = 'thread' AND target_id = ?")
            .get(row.id)?.c || 0,
        )
      : 0;
  const highlightedUntil = row.highlighted_until || null;
  const isHighlighted = Boolean(highlightedUntil && Date.parse(highlightedUntil) > Date.now());
  const highlightStyle =
    isHighlighted && VALID_HIGHLIGHT_STYLES.has(row.highlight_style) ? row.highlight_style : 'vermilion';
  const tipSummary = includeTips && db ? getTargetTipSummary(db, 'thread', row.id) : undefined;

  const isEssence = Boolean(row.is_essence || row.featured);
  return {
    id: row.id,
    circleId: row.circle_id,
    circleSlug: row.circle_slug || undefined,
    circleName: row.circle_name || undefined,
    circleAccentColor: row.circle_accent_color || undefined,
    circleSectionSlug: row.circle_section_slug || undefined,
    circleSectionName: row.circle_section_name || undefined,
    kind: row.kind,
    title: row.title,
    contentMd: row.content_md,
    contentHtml,
    images: parseJsonArray(row.images_json),
    tags: parseTagsJson(row.tags_json),
    status: row.status,
    pinned: Boolean(row.pinned),
    globalPinned: Boolean(row.global_pinned),
    globalPinnedAt: row.global_pinned_at || null,
    locked: Boolean(row.locked),
    featured: isEssence,
    isEssence,
    essenceAt: row.essence_at || null,
    lastFloorNum: Math.max(1, Number(row.last_floor_num || 1)),
    acceptedReplyId: row.accepted_reply_id || null,
    bountyAmount: Number(row.bounty_amount || 0),
    bountyStatus: row.bounty_status || 'none',
    bountyWinnerId: row.bounty_winner_id || null,
    highlightedUntil,
    isHighlighted,
    highlightStyle,
    lastBumpedAt: row.last_bumped_at || null,
    unlockPrice,
    hasLockedContent,
    isUnlocked: unlockedNow,
    lockedContentHtml,
    unlockCount,
    ...(tipSummary ? { tipSummary } : {}),
    ...(participants !== undefined ? { participants } : {}),
    ...(readState !== undefined ? { readState } : {}),
    ...(bookmarked !== undefined ? { bookmarked: Boolean(bookmarked) } : {}),
    ...(watching !== undefined ? { watching: Boolean(watching) } : {}),
    ...(watchLevel !== undefined ? { watchLevel } : {}),
    ...(bookmarkCount !== undefined ? { bookmarkCount: Number(bookmarkCount || 0) } : {}),
    ...(watcherCount !== undefined ? { watcherCount: Number(watcherCount || 0) } : {}),
    replyCount: Number(row.reply_count || 0),
    reactionCount: Number(row.reaction_count || 0),
    viewCount: Number(row.view_count || 0),
    reactions: reactions || { insight: 0, spoton: 0, useful: 0, cheers: 0 },
    myReactions,
    lastReplyAt: row.last_reply_at || null,
    lastReplyUser: row.last_reply_username
      ? {
          username: row.last_reply_username,
          displayName: row.last_reply_display_name || row.last_reply_username,
        }
      : null,
    author: formatAuthorBrief(row, 'author_', db),
    ...(widgetSummary ? { widgetSummary } : {}),
    ...(widgetDetail || {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatReplyRow(
  row,
  {
    reactions = null,
    myReactions = [],
    children = undefined,
    childrenCount = undefined,
    db = null,
    mentionUsers = null,
    debateStance = null,
    tipSummary = null,
  } = {},
) {
  const isDeleted = row.status === 'deleted';
  const bodyHtml = isDeleted
    ? ''
    : db || mentionUsers
      ? hydrateMentionsInHtml(db, row.body_html, mentionUsers)
      : row.body_html;
  const author = isDeleted
    ? null
    : {
        ...formatAuthorBrief(row, 'author_', db),
        ...(debateStance ? { debateStance } : {}),
      };
  const base = {
    id: row.id,
    threadId: row.thread_id,
    circleId: row.circle_id,
    parentId: row.parent_id || null,
    replyToId: row.reply_to_id || null,
    replyToName: row.reply_to_name || '',
    floorNum: Number(row.floor_num || 0),
    quoteReplyId: row.quote_reply_id || null,
    quoteFloorNum: row.quote_floor_num ? Number(row.quote_floor_num) : null,
    editedAt: row.edited_at || null,
    editCount: Number(row.edit_count || 0),
    bodyMd: isDeleted ? '' : row.body_md,
    bodyHtml,
    images: isDeleted ? [] : parseJsonArray(row.images_json),
    status: row.status,
    reactionCount: isDeleted ? 0 : Number(row.reaction_count || 0),
    reactions: isDeleted ? { insight: 0, spoton: 0, useful: 0, cheers: 0 } : reactions || { insight: 0, spoton: 0, useful: 0, cheers: 0 },
    myReactions: isDeleted ? [] : myReactions,
    ...(tipSummary && !isDeleted ? { tipSummary } : {}),
    ...(row.ai_model && !isDeleted ? { aiModel: row.ai_model } : {}),
    author,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (children !== undefined) {
    base.children = children;
    base.childrenCount = Number(childrenCount || 0);
    base.hasMoreChildren = Number(childrenCount || 0) > children.length;
  }
  return base;
}

function notifyCircleModerators(
  db,
  notify,
  { circleId, actorId, type, title, excerpt, linkUrl, threadId = null, replyId = null, includeSiteMods = false },
) {
  const mods = db
    .prepare(
      `SELECT user_id FROM circle_members
       WHERE circle_id = ? AND status = 'active' AND role IN ('owner', 'moderator')`,
    )
    .all(circleId);
  const recipientIds = new Set(mods.map((m) => m.user_id).filter(Boolean));
  if (includeSiteMods || recipientIds.size === 0) {
    const siteStaff = db
      .prepare("SELECT id FROM users WHERE role IN ('admin', 'moderator') AND status = 'active' AND COALESCE(is_ai, 0) = 0")
      .all();
    for (const s of siteStaff) {
      if (s.id) recipientIds.add(s.id);
    }
  }
  for (const recipientId of recipientIds) {
    dispatchCircleNotification(db, notify, {
      recipientId,
      actorId,
      type,
      circleId,
      threadId,
      replyId,
      title,
      excerpt,
      linkUrl,
    });
  }
}

function buildThreadSearchCondition(q, params) {
  const trimmed = String(q || '').trim();
  if (!trimmed) return '';
  const hasCjk = /[\u3000-\u9FFF\uAC00-\uD7AF]/.test(trimmed);
  const like = `%${escapeLike(trimmed)}%`;
  if (hasCjk) {
    params.push(like, like);
    return "(t.title LIKE ? ESCAPE '\\' OR t.content_md LIKE ? ESCAPE '\\')";
  }
  const tokens = trimmed
    .replace(/["'*():^]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  if (!tokens.length) return '';
  const ftsQuery = tokens.map((tok) => `"${tok}"*`).join(' AND ');
  params.push(ftsQuery, like);
  return "(t.rowid IN (SELECT rowid FROM circle_threads_fts WHERE circle_threads_fts MATCH ?) OR t.title LIKE ? ESCAPE '\\')";
}

export async function handleCircleRoutes(ctx) {
  const { req, url, path: rawPath, method, db, config, send, rateLimit, auth, notify, ip, viewDedupe } = ctx;

  // Map /api/forum/* aliases cleanly onto the unified forum/circles route handler
  let path = rawPath;
  if (rawPath === '/api/forum') {
    path = '/api/circles';
  } else if (rawPath.startsWith('/api/forum/boards/')) {
    path = `/api/circles/${rawPath.slice('/api/forum/boards/'.length)}`;
  } else if (
    rawPath === '/api/forum/lobby' ||
    rawPath === '/api/forum/search' ||
    rawPath === '/api/forum/upload' ||
    rawPath === '/api/forum/thread-types'
  ) {
    path = `/api/circles/${rawPath.slice('/api/forum/'.length)}`;
  }

  // ── 0-forum-a. GET /api/forum/sections — Grouped board tree for nav & composer ──
  if (rawPath === '/api/forum/sections' && (method === 'GET' || method === 'HEAD')) {
    const viewer = auth.currentMember(req);
    const tree = getForumSectionsTree(db, viewer, { isSiteMod: isSiteModerator(viewer) });
    send(200, tree);
    return true;
  }

  // ── 0-forum-b. GET /api/forum/tags — Hot tags & autocomplete for composer ──
  if (rawPath === '/api/forum/tags' && (method === 'GET' || method === 'HEAD')) {
    const viewer = auth.currentMember(req);
    const q = String(url.searchParams.get('q') || '').trim().replace(/^#+/, '').toLowerCase().slice(0, 32);
    const limit = Math.min(40, Math.max(1, Number(url.searchParams.get('limit') || 20) || 20));
    const visWhere = ["c.status = 'active'", "t.status = 'published'"];
    const visParams = [];
    if (!viewer) {
      visWhere.push("c.visibility = 'public'");
    } else if (!isSiteModerator(viewer)) {
      visWhere.push(
        "(c.visibility = 'public' OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')))",
      );
      visWhere.push(
        "NOT EXISTS (SELECT 1 FROM circle_members cmb WHERE cmb.circle_id = c.id AND cmb.user_id = ? AND cmb.status = 'banned')",
      );
      visParams.push(viewer.id, viewer.id);
    }
    if (q) {
      visWhere.push("tt.tag LIKE ? ESCAPE '\\'");
      visParams.push(`%${escapeLike(q)}%`);
    }
    const rows = db
      .prepare(
        `SELECT tt.tag, MIN(tt.display_tag) AS display_tag, COUNT(*) AS cnt
         FROM circle_thread_tags tt
         JOIN circle_threads t ON t.id = tt.thread_id
         JOIN circles c ON c.id = t.circle_id
         WHERE ${visWhere.join(' AND ')}
         GROUP BY tt.tag
         ORDER BY cnt DESC, MAX(tt.created_at) DESC
         LIMIT ?`,
      )
      .all(...visParams, limit);
    send(200, {
      tags: rows.map((r) => ({ tag: r.tag, displayTag: r.display_tag || r.tag, count: Number(r.cnt || 0) })),
    });
    return true;
  }

  // ── 0-forum-c. GET /api/me/forum — Account Center "My Forum" 5-tab aggregation ──
  if (rawPath === '/api/me/forum' && (method === 'GET' || method === 'HEAD')) {
    const user = auth.requireMember(req);
    const tabRaw = String(url.searchParams.get('tab') || 'threads').trim().toLowerCase();
    const tab = ['threads', 'replies', 'bookmarks', 'watches', 'boards'].includes(tabRaw) ? tabRaw : 'threads';
    const { page, pageSize, limit, offset } = resolveForumPagination(url, 15, 50);

    const counts = {
      threads: Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c FROM circle_threads t JOIN circles c ON c.id = t.circle_id
             WHERE t.author_id = ? AND t.status = 'published' AND c.status = 'active'`,
          )
          .get(user.id)?.c || 0,
      ),
      replies: Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c FROM circle_replies r
             JOIN circle_threads t ON t.id = r.thread_id
             JOIN circles c ON c.id = t.circle_id
             WHERE r.author_id = ? AND r.status = 'published' AND t.status = 'published' AND c.status = 'active'`,
          )
          .get(user.id)?.c || 0,
      ),
      bookmarks: Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c FROM circle_thread_bookmarks b
             JOIN circle_threads t ON t.id = b.thread_id
             JOIN circles c ON c.id = t.circle_id
             WHERE b.user_id = ? AND t.status = 'published' AND c.status = 'active'`,
          )
          .get(user.id)?.c || 0,
      ),
      watches: Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c FROM circle_thread_watches w
             JOIN circle_threads t ON t.id = w.thread_id
             JOIN circles c ON c.id = t.circle_id
             WHERE w.user_id = ? AND w.level = 'watching' AND t.status = 'published' AND c.status = 'active'`,
          )
          .get(user.id)?.c || 0,
      ),
      boards: Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c FROM forum_board_watches fw
             JOIN circles c ON c.id = fw.circle_id
             WHERE fw.user_id = ? AND c.status = 'active'`,
          )
          .get(user.id)?.c || 0,
      ),
    };

    if (tab === 'boards') {
      const rows = db
        .prepare(
          `SELECT c.*, s.slug AS section_slug, s.name AS section_name, fw.created_at AS watched_at
           FROM forum_board_watches fw
           JOIN circles c ON c.id = fw.circle_id
           LEFT JOIN forum_sections s ON s.id = c.section_id
           WHERE fw.user_id = ? AND c.status = 'active'
           ORDER BY fw.created_at DESC
           LIMIT ? OFFSET ?`,
        )
        .all(user.id, limit, offset);
      send(200, {
        tab,
        counts,
        total: counts.boards,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(counts.boards / pageSize)),
        items: rows.map((r) => ({
          ...formatCircleRow(r, getMembership(db, r.id, user.id), null, { isWatching: true }),
          watchedAt: r.watched_at,
        })),
      });
      return true;
    }

    if (tab === 'replies') {
      const rows = db
        .prepare(
          `SELECT r.id, r.thread_id, r.parent_id, r.floor_num, r.body_md, r.reaction_count, r.created_at, r.edited_at,
                  t.title AS thread_title, t.kind AS thread_kind,
                  c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color
           FROM circle_replies r
           JOIN circle_threads t ON t.id = r.thread_id
           JOIN circles c ON c.id = t.circle_id
           WHERE r.author_id = ? AND r.status = 'published' AND t.status = 'published' AND c.status = 'active'
           ORDER BY r.created_at DESC
           LIMIT ? OFFSET ?`,
        )
        .all(user.id, limit, offset);
      send(200, {
        tab,
        counts,
        total: counts.replies,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(counts.replies / pageSize)),
        items: rows.map((r) => ({
          id: r.id,
          threadId: r.thread_id,
          threadTitle: r.thread_title,
          threadKind: r.thread_kind,
          circleSlug: r.circle_slug,
          circleName: r.circle_name,
          circleAccentColor: r.circle_accent_color || '',
          parentId: r.parent_id || null,
          floorNum: Number(r.floor_num || 0),
          excerpt: deriveExcerpt(r.body_md || '', 160),
          reactionCount: Number(r.reaction_count || 0),
          createdAt: r.created_at,
          editedAt: r.edited_at || null,
        })),
      });
      return true;
    }

    // threads | bookmarks | watches
    let querySql = '';
    let total = 0;
    if (tab === 'bookmarks') {
      total = counts.bookmarks;
      querySql = `SELECT t.*, b.created_at AS saved_at,
         c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color,
         s.slug AS circle_section_slug, s.name AS circle_section_name,
         u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
         u.avatar_url AS author_avatar_url, u.role AS author_role,
         lu.username AS last_reply_username, lu.display_name AS last_reply_display_name
       FROM circle_thread_bookmarks b
       JOIN circle_threads t ON t.id = b.thread_id
       JOIN circles c ON c.id = t.circle_id
       LEFT JOIN forum_sections s ON s.id = c.section_id
       JOIN users u ON u.id = t.author_id
       LEFT JOIN users lu ON lu.id = t.last_reply_user_id
       WHERE b.user_id = ? AND t.status = 'published' AND c.status = 'active'
       ORDER BY b.created_at DESC
       LIMIT ? OFFSET ?`;
    } else if (tab === 'watches') {
      total = counts.watches;
      querySql = `SELECT t.*, w.created_at AS watched_at,
         c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color,
         s.slug AS circle_section_slug, s.name AS circle_section_name,
         u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
         u.avatar_url AS author_avatar_url, u.role AS author_role,
         lu.username AS last_reply_username, lu.display_name AS last_reply_display_name
       FROM circle_thread_watches w
       JOIN circle_threads t ON t.id = w.thread_id
       JOIN circles c ON c.id = t.circle_id
       LEFT JOIN forum_sections s ON s.id = c.section_id
       JOIN users u ON u.id = t.author_id
       LEFT JOIN users lu ON lu.id = t.last_reply_user_id
       WHERE w.user_id = ? AND w.level = 'watching' AND t.status = 'published' AND c.status = 'active'
       ORDER BY COALESCE(t.last_reply_at, t.created_at) DESC
       LIMIT ? OFFSET ?`;
    } else {
      total = counts.threads;
      querySql = `SELECT t.*,
         c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color,
         s.slug AS circle_section_slug, s.name AS circle_section_name,
         u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
         u.avatar_url AS author_avatar_url, u.role AS author_role,
         lu.username AS last_reply_username, lu.display_name AS last_reply_display_name
       FROM circle_threads t
       JOIN circles c ON c.id = t.circle_id
       LEFT JOIN forum_sections s ON s.id = c.section_id
       JOIN users u ON u.id = t.author_id
       LEFT JOIN users lu ON lu.id = t.last_reply_user_id
       WHERE t.author_id = ? AND t.status = 'published' AND c.status = 'active'
       ORDER BY t.created_at DESC
       LIMIT ? OFFSET ?`;
    }
    const rows = db.prepare(querySql).all(user.id, limit, offset);
    const { readsMap, bookmarkedSet, watchMap } = getThreadViewerMetaMap(db, rows, user.id);
    const participantsMap = getThreadParticipantsMap(db, rows);
    send(200, {
      tab,
      counts,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      items: rows.map((row) => ({
        ...formatThreadRow(row, {
          db,
          participants: participantsMap.get(row.id) || [],
          readState: buildThreadReadState(row, readsMap.get(row.id)),
          bookmarked: bookmarkedSet.has(row.id),
          watching: watchMap.get(row.id) === 'watching',
          watchLevel: watchMap.get(row.id) || 'normal',
        }),
        savedAt: row.saved_at || undefined,
        watchedAt: row.watched_at || undefined,
        excerpt: deriveExcerpt(row.content_md || '', 140),
      })),
    });
    return true;
  }

  // ── 0a. STATIC ROUTE BEFORE :slug — GET /api/circles/thread-types ──
  if (path === '/api/circles/thread-types' && (method === 'GET' || method === 'HEAD')) {
    const { circles: cfg } = getCirclesConfig(db);
    send(200, { threadTypes: normalizeThreadTypesConfig(cfg.threadTypes) });
    return true;
  }

  // ── 0. STATIC ROUTE BEFORE :slug — GET /api/circles/lobby & /api/forum/lobby ──
  if (path === '/api/circles/lobby' && (method === 'GET' || method === 'HEAD')) {
    const viewer = auth.currentMember(req);
    const isSiteMod = isSiteModerator(viewer);
    const rawScope = String(url.searchParams.get('scope') || 'all').trim().toLowerCase();
    const rawFilter = String(url.searchParams.get('filter') || '').trim().toLowerCase();
    const scope =
      rawFilter === 'watched' || rawScope === 'watched'
        ? 'watched'
        : rawScope === 'joined' || rawScope === 'public'
          ? rawScope
          : 'all';
    const filter = ['essence', 'unanswered', 'watched'].includes(rawFilter) ? rawFilter : 'all';
    const sectionSlug = String(url.searchParams.get('section') || '').trim().toLowerCase();
    const kind = String(url.searchParams.get('kind') || '').trim();
    const circleSlug = String(url.searchParams.get('board') || url.searchParams.get('circle') || '')
      .trim()
      .toLowerCase();
    const tagParam = String(url.searchParams.get('tag') || '')
      .trim()
      .replace(/^#+/, '')
      .toLowerCase()
      .slice(0, 24);
    const sort = String(url.searchParams.get('sort') || 'latest').trim().toLowerCase();
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
    const includeMeta = url.searchParams.get('lite') !== '1';
    const { page, pageSize, limit, offset } = resolveForumPagination(url, 20, 50);

    const publicCircleCount = Number(
      db.prepare("SELECT COUNT(*) AS c FROM circles WHERE status = 'active' AND visibility = 'public'").get()?.c || 0,
    );
    const joinedCircleCount = viewer
      ? Number(
          db
            .prepare(
              `SELECT COUNT(*) AS c
               FROM forum_board_watches fw
               JOIN circles c ON c.id = fw.circle_id
               WHERE fw.user_id = ? AND c.status = 'active'`,
            )
            .get(viewer.id)?.c || 0,
        )
      : 0;

    const sectionTree = includeMeta ? getForumSectionsTree(db, viewer, { isSiteMod }) : null;
    const telemetryPayload = includeMeta ? getForumTelemetry(db, viewer, { isSiteMod }) : null;

    if ((scope === 'joined' || scope === 'watched' || filter === 'watched') && !viewer) {
      send(200, {
        threads: [],
        total: 0,
        page,
        pageSize,
        totalPages: 1,
        offset,
        limit,
        hasMore: false,
        scope,
        filter,
        stats: { totalThreads: 0, publicCircleCount, joinedCircleCount: 0 },
        ...(sectionTree ? { sections: sectionTree.sections, boards: sectionTree.boards } : {}),
        ...(telemetryPayload || {}),
      });
      return true;
    }

    const where = ["c.status = 'active'", "t.status = 'published'"];
    const params = [];

    if (!viewer) {
      where.push("c.visibility = 'public'");
    } else if (scope === 'watched' || filter === 'watched') {
      where.push(
        "(EXISTS (SELECT 1 FROM forum_board_watches fw WHERE fw.circle_id = c.id AND fw.user_id = ?) OR EXISTS (SELECT 1 FROM circle_thread_watches tw WHERE tw.thread_id = t.id AND tw.user_id = ? AND tw.level = 'watching'))",
      );
      params.push(viewer.id, viewer.id);
      if (!isSiteMod) {
        where.push(
          "NOT EXISTS (SELECT 1 FROM circle_members cmb WHERE cmb.circle_id = c.id AND cmb.user_id = ? AND cmb.status = 'banned')",
        );
        params.push(viewer.id);
      }
    } else if (scope === 'joined') {
      where.push(
        "(EXISTS (SELECT 1 FROM forum_board_watches fw WHERE fw.circle_id = c.id AND fw.user_id = ?) OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')))",
      );
      params.push(viewer.id, viewer.id);
    } else if (scope === 'public') {
      where.push("c.visibility = 'public'");
      if (!isSiteMod) {
        where.push(
          "NOT EXISTS (SELECT 1 FROM circle_members cmb WHERE cmb.circle_id = c.id AND cmb.user_id = ? AND cmb.status = 'banned')",
        );
        params.push(viewer.id);
      }
    } else if (!isSiteMod) {
      where.push(
        "(c.visibility = 'public' OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')))",
      );
      where.push(
        "NOT EXISTS (SELECT 1 FROM circle_members cmb WHERE cmb.circle_id = c.id AND cmb.user_id = ? AND cmb.status = 'banned')",
      );
      params.push(viewer.id, viewer.id);
    }

    const includeGlobalPinsInScopedBoard =
      filter === 'all' &&
      sort !== 'essence' &&
      !tagParam &&
      !kind &&
      !q &&
      scope !== 'watched' &&
      scope !== 'joined';

    if (sectionSlug) {
      if (includeGlobalPinsInScopedBoard) {
        where.push('(s.slug = ? OR t.global_pinned = 1)');
      } else {
        where.push('s.slug = ?');
      }
      params.push(sectionSlug);
    }
    if (circleSlug) {
      if (includeGlobalPinsInScopedBoard) {
        where.push('(c.slug = ? OR t.global_pinned = 1)');
      } else {
        where.push('c.slug = ?');
      }
      params.push(circleSlug);
    }
    if (tagParam) {
      where.push('EXISTS (SELECT 1 FROM circle_thread_tags tt WHERE tt.thread_id = t.id AND tt.tag = ?)');
      params.push(tagParam);
    }
    if (filter === 'essence' || sort === 'essence') {
      where.push('(t.is_essence = 1 OR t.featured = 1)');
    } else if (filter === 'unanswered') {
      where.push('t.reply_count = 0');
    }
    if (kind && THREAD_KINDS.has(kind)) {
      where.push('t.kind = ?');
      params.push(kind);
    }
    const searchSql = buildThreadSearchCondition(q, params);
    if (searchSql) where.push(searchSql);

    const whereClause = where.join(' AND ');
    const total = Number(
      db
        .prepare(
          `SELECT COUNT(*) AS c
           FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id
           LEFT JOIN forum_sections s ON s.id = c.section_id
           WHERE ${whereClause}`,
        )
        .get(...params)?.c || 0,
    );

    const pinPrefix = circleSlug
      ? "t.global_pinned DESC, COALESCE(t.global_pinned_at, '') DESC, t.pinned DESC,"
      : "t.global_pinned DESC, COALESCE(t.global_pinned_at, '') DESC,";

    const orderSql =
      sort === 'newest'
        ? `ORDER BY ${pinPrefix} t.created_at DESC`
        : sort === 'replies'
          ? `ORDER BY ${pinPrefix} t.reply_count DESC, COALESCE(t.last_reply_at, t.created_at) DESC`
          : sort === 'popular' || sort === 'hot'
            ? `ORDER BY ${pinPrefix} (t.reply_count * 3 + t.reaction_count * 2 + CAST(t.view_count / 10 AS INTEGER)) DESC, COALESCE(t.last_reply_at, t.created_at) DESC`
            : `ORDER BY ${pinPrefix} COALESCE(t.last_reply_at, t.created_at) DESC, t.created_at DESC`;

    const joinedJoinSql = viewer
      ? `LEFT JOIN forum_board_watches vw ON vw.circle_id = c.id AND vw.user_id = ?`
      : '';
    const joinedSelectSql = viewer ? 'CASE WHEN vw.user_id IS NOT NULL THEN 1 ELSE 0 END AS viewer_joined' : '0 AS viewer_joined';
    const queryParams = viewer ? [viewer.id, ...params, limit, offset] : [...params, limit, offset];

    const rows = db
      .prepare(
        `SELECT t.*,
           c.slug AS circle_slug,
           c.name AS circle_name,
           c.avatar_url AS circle_avatar_url,
           c.visibility AS circle_visibility,
           c.accent_color AS circle_accent_color,
           s.slug AS circle_section_slug,
           s.name AS circle_section_name,
           ${joinedSelectSql},
           u.uid AS author_uid, u.username AS author_username,
           u.display_name AS author_display_name,
           u.avatar_url AS author_avatar_url,
           u.role AS author_role,
           acm.role AS author_circle_role,
           lu.username AS last_reply_username,
           lu.display_name AS last_reply_display_name
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         LEFT JOIN forum_sections s ON s.id = c.section_id
         JOIN users u ON u.id = t.author_id
         LEFT JOIN circle_members acm ON acm.circle_id = t.circle_id AND acm.user_id = t.author_id
         LEFT JOIN users lu ON lu.id = t.last_reply_user_id
         ${joinedJoinSql}
         WHERE ${whereClause}
         ${orderSql}
         LIMIT ? OFFSET ?`,
      )
      .all(...queryParams);

    const { countsMap, mineMap } = getReactionsMap(
      db,
      'thread',
      rows.map((r) => r.id),
      viewer?.id ?? null,
    );
    const widgetSummaryMap = getThreadWidgetSummaries(db, rows, viewer?.id ?? null);
    const participantsMap = getThreadParticipantsMap(db, rows);
    const { readsMap, bookmarkedSet, watchMap } = getThreadViewerMetaMap(db, rows, viewer?.id ?? null);

    const threads = rows.map((row) => ({
      ...formatThreadRow(row, {
        reactions: countsMap.get(row.id) || null,
        myReactions: mineMap.get(row.id) || [],
        db,
        widgetSummary: widgetSummaryMap.get(row.id) || null,
        participants: participantsMap.get(row.id) || [],
        readState: viewer ? buildThreadReadState(row, readsMap.get(row.id)) : undefined,
        bookmarked: viewer ? bookmarkedSet.has(row.id) : false,
        watching: viewer ? watchMap.get(row.id) === 'watching' : false,
        watchLevel: viewer ? watchMap.get(row.id) || 'normal' : 'normal',
      }),
      circleAvatarUrl: row.circle_avatar_url || '',
      circleVisibility: row.circle_visibility,
      circleJoined: Boolean(row.viewer_joined),
      excerpt: deriveExcerpt(row.content_md || '', 160),
    }));

    const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
    send(200, {
      threads,
      total,
      page,
      pageSize,
      totalPages,
      offset,
      limit,
      hasMore: offset + rows.length < total,
      scope,
      filter,
      stats: {
        totalThreads: total,
        publicCircleCount,
        joinedCircleCount,
      },
      ...(sectionTree ? { sections: sectionTree.sections, boards: sectionTree.boards } : {}),
      ...(telemetryPayload || {}),
    });
    return true;
  }

  // ── 1. STATIC ROUTES BEFORE :slug — GET /api/circles/search ──
  if (path === '/api/circles/search' && (method === 'GET' || method === 'HEAD')) {
    const viewer = auth.currentMember(req);
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
    const circleSlug = String(url.searchParams.get('circle') || '').trim().toLowerCase();
    const kind = String(url.searchParams.get('kind') || '').trim();
    const { offset, limit } = pageParams(url, 20, 50);

    if (!q) {
      send(200, { q: '', circles: [], threads: [], total: 0 });
      return true;
    }

    // 1a. Matching circles (respecting private visibility & ban exclusion)
    const like = `%${escapeLike(q)}%`;
    const circleWhere = [
      "c.status = 'active'",
      "(c.name LIKE ? ESCAPE '\\' OR c.slug LIKE ? ESCAPE '\\' OR c.tagline LIKE ? ESCAPE '\\')",
    ];
    const circleParams = [like, like, like];
    if (!viewer) {
      circleWhere.push("c.visibility IN ('public', 'restricted')");
    } else if (!isSiteModerator(viewer)) {
      circleWhere.push(
        `(c.visibility IN ('public', 'restricted') OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')))`,
      );
      circleWhere.push(
        `NOT EXISTS (SELECT 1 FROM circle_members cmb WHERE cmb.circle_id = c.id AND cmb.user_id = ? AND cmb.status = 'banned')`,
      );
      circleParams.push(viewer.id, viewer.id);
    }
    const circleRows = db
      .prepare(
        `SELECT c.* FROM circles c WHERE ${circleWhere.join(' AND ')} ORDER BY c.member_count DESC LIMIT 8`,
      )
      .all(...circleParams);

    // 1b. Matching threads (public for anyone, restricted/private ONLY for active/muted members or site mod/admin)
    const threadWhere = ["c.status = 'active'", "t.status = 'published'"];
    const threadParams = [];
    if (!viewer) {
      threadWhere.push("c.visibility = 'public'");
    } else if (!isSiteModerator(viewer)) {
      threadWhere.push(
        `(c.visibility = 'public' OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')))`,
      );
      threadWhere.push(
        `NOT EXISTS (SELECT 1 FROM circle_members cmb WHERE cmb.circle_id = c.id AND cmb.user_id = ? AND cmb.status = 'banned')`,
      );
      threadParams.push(viewer.id, viewer.id);
    }
    if (circleSlug) {
      threadWhere.push('c.slug = ?');
      threadParams.push(circleSlug);
    }
    if (kind && THREAD_KINDS.has(kind)) {
      threadWhere.push('t.kind = ?');
      threadParams.push(kind);
    }
    const searchSql = buildThreadSearchCondition(q, threadParams);
    if (searchSql) threadWhere.push(searchSql);

    const whereClause = threadWhere.join(' AND ');
    const total = db
      .prepare(
        `SELECT COUNT(*) AS c
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         WHERE ${whereClause}`,
      )
      .get(...threadParams).c;

    const threadRows = db
      .prepare(
        `SELECT t.*, c.slug AS circle_slug, c.name AS circle_name,
           u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
           u.avatar_url AS author_avatar_url, u.role AS author_role
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         JOIN users u ON u.id = t.author_id
         WHERE ${whereClause}
         ORDER BY t.pinned DESC, COALESCE(t.last_reply_at, t.created_at) DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...threadParams, limit, offset);

    const searchWidgetSummaries = getThreadWidgetSummaries(db, threadRows, viewer?.id ?? null);

    send(200, {
      q,
      circles: circleRows.map((c) => formatCircleRow(c, viewer ? getMembership(db, c.id, viewer.id) : null)),
      threads: threadRows.map((t) =>
        formatThreadRow(t, { db, widgetSummary: searchWidgetSummaries.get(t.id) || null }),
      ),
      total,
      offset,
      limit,
    });
    return true;
  }

  // ── 2. STATIC ROUTES BEFORE :slug — POST /api/circles/upload ──
  if (path === '/api/circles/upload' && method === 'POST') {
    const user = auth.requireMember(req);
    const { settings, circles: cfg } = getCirclesConfig(db);
    if (!cfg.enabled && !isSiteAdmin(user)) throw new ApiError(403, 'circles_disabled');
    if (
      settings.smtp?.enabled &&
      cfg.requireEmailVerification &&
      !user.email_verified_at &&
      !STAFF_ROLES.includes(user.role)
    ) {
      throw new ApiError(403, 'email_not_verified');
    }

    // Optional circle context check: prevent muted/banned members from uploading inside a circle
    const circleSlug = String(url.searchParams.get('circle') || '').trim().toLowerCase();
    if (circleSlug) {
      const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(circleSlug);
      if (circle) {
        const mem = getMembership(db, circle.id, user.id);
        if (mem?.status === 'banned') {
          throw new ApiError(circle.visibility === 'private' ? 404 : 403, circle.visibility === 'private' ? 'circle_not_found' : 'circle_banned');
        }
        if (mem?.status === 'muted') {
          throw new ApiError(403, 'circle_muted', { mutedUntil: mem.muted_until });
        }
      }
    }

    rateLimit(req, 'upload');

    const maxBytes = Math.min(10 * 1024 * 1024, Math.max(256 * 1024, Number(cfg.maxUploadBytes || 3 * 1024 * 1024)));
    // Daily quota check for non-staff members
    if (!STAFF_ROLES.includes(user.role)) {
      const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const usage = db
        .prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS bytes FROM media WHERE uploader_id = ? AND created_at >= ?')
        .get(user.id, sinceIso);
      if (usage.cnt >= Number(cfg.dailyUploadQuotaCount || 20)) {
        throw new ApiError(429, 'upload_quota_exceeded');
      }
      if (usage.bytes >= Number(cfg.dailyUploadQuotaBytes || 30 * 1024 * 1024)) {
        throw new ApiError(429, 'upload_quota_exceeded');
      }
    }

    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      throw new ApiError(415, 'invalid_input');
    }
    const raw = await readRawBody(req, maxBytes + 65536);
    const { fields: formFields, files } = parseMultipart(raw, contentType);
    const file = files[0];
    if (!file || !file.buffer?.length) throw new ApiError(400, 'invalid_file');
    if (file.buffer.length > maxBytes) throw new ApiError(413, 'file_too_large');

    const mediaRow = saveUploadedImage({
      uploadsDir: config.uploadsDir,
      buffer: file.buffer,
      originalFilename: file.filename,
      alt: formFields.alt || '',
      uploaderId: user.id,
      db,
    });

    send(201, {
      mediaId: mediaRow.id,
      url: mediaRow.url,
      width: mediaRow.width,
      height: mediaRow.height,
      sizeBytes: mediaRow.size_bytes,
      mimeType: mediaRow.mime_type,
    });
    return true;
  }

  // ── 3. GET /api/circles — Directory ──
  if (path === '/api/circles' && (method === 'GET' || method === 'HEAD')) {
    const viewer = auth.currentMember(req);
    const filter = String(url.searchParams.get('filter') || 'all').trim();
    const sort = String(url.searchParams.get('sort') || 'active').trim();
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
    const { offset, limit } = pageParams(url, 24, 60);

    const where = ["c.status = 'active'"];
    const params = [];

    if (filter === 'joined') {
      if (!viewer) {
        send(200, { circles: [], total: 0, offset, limit });
        return true;
      }
      where.push(
        "EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted'))",
      );
      params.push(viewer.id);
    } else if (!viewer) {
      where.push("c.visibility IN ('public', 'restricted')");
    } else if (!isSiteModerator(viewer)) {
      where.push(
        `(c.visibility IN ('public', 'restricted') OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')))`,
      );
      where.push(
        `NOT EXISTS (SELECT 1 FROM circle_members cmb WHERE cmb.circle_id = c.id AND cmb.user_id = ? AND cmb.status = 'banned')`,
      );
      params.push(viewer.id, viewer.id);
    }

    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push("(c.name LIKE ? ESCAPE '\\' OR c.slug LIKE ? ESCAPE '\\' OR c.tagline LIKE ? ESCAPE '\\')");
      params.push(like, like, like);
    }

    const orderSql =
      sort === 'members'
        ? 'ORDER BY c.member_count DESC, c.created_at DESC'
        : sort === 'newest'
          ? 'ORDER BY c.created_at DESC'
          : 'ORDER BY COALESCE(c.last_activity_at, c.created_at) DESC, c.member_count DESC';

    const whereSql = where.join(' AND ');
    const total = db.prepare(`SELECT COUNT(*) AS c FROM circles c WHERE ${whereSql}`).get(...params).c;
    const rows = db
      .prepare(`SELECT c.* FROM circles c WHERE ${whereSql} ${orderSql} LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);

    // Hot public threads for sidebar
    const hotThreads = db
      .prepare(
        `SELECT t.id, t.title, t.kind, t.reply_count, t.reaction_count, t.created_at,
                c.slug AS circle_slug, c.name AS circle_name,
                u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         JOIN users u ON u.id = t.author_id
         WHERE c.status = 'active' AND c.visibility = 'public' AND t.status = 'published'
         ORDER BY (t.reply_count * 2 + t.reaction_count) DESC, t.created_at DESC
         LIMIT 6`,
      )
      .all()
      .map((t) => ({
        id: t.id,
        title: t.title,
        kind: t.kind,
        replyCount: Number(t.reply_count || 0),
        reactionCount: Number(t.reaction_count || 0),
        circleSlug: t.circle_slug,
        circleName: t.circle_name,
        authorName: t.author_display_name || t.author_username,
        createdAt: t.created_at,
      }));

    const formatted = rows.map((row) => {
      const mem = viewer ? getMembership(db, row.id, viewer.id) : null;
      const pendingReq = viewer
        ? db
            .prepare("SELECT id FROM circle_join_requests WHERE circle_id = ? AND user_id = ? AND status = 'pending'")
            .get(row.id, viewer.id)
        : null;
      return formatCircleRow(row, mem, pendingReq);
    });

    const { settings, circles: cfg } = getCirclesConfig(db);
    let canCreate = false;
    let canCreateReason = 'guest';
    let circleQuota = null;
    let ownedCirclesCount = 0;
    let canRedeemCircleQuota = false;

    if (viewer) {
      ownedCirclesCount = Number(
        db
          .prepare("SELECT COUNT(*) AS c FROM circles WHERE creator_id = ? AND status != 'archived'")
          .get(viewer.id)?.c || 0,
      );
      if (!cfg.enabled) {
        canCreate = false;
        canCreateReason = 'circles_disabled';
      } else if (STAFF_ROLES.includes(viewer.role)) {
        canCreate = true;
        canCreateReason = 'ok';
      } else if (cfg.creationPolicy === 'staff_only') {
        canCreate = false;
        canCreateReason = 'staff_only';
        circleQuota = Number(viewer.circle_quota ?? cfg.defaultCircleQuota ?? 1);
      } else if (cfg.creationPolicy === 'verified_quota' || cfg.creationPolicy === 'approval') {
        circleQuota = Number(viewer.circle_quota ?? cfg.defaultCircleQuota ?? 1);
        const ecoCfg = getEconomySettings(db);
        const circleQuotaItem = getShopItemConfig(ecoCfg, 'circle_quota');
        canRedeemCircleQuota = Boolean(ecoCfg.enabled && circleQuotaItem?.enabled);
        if (cfg.creationPolicy === 'verified_quota' && settings.smtp?.enabled && !viewer.email_verified_at) {
          canCreate = false;
          canCreateReason = 'email_not_verified';
        } else if (ownedCirclesCount < circleQuota) {
          canCreate = true;
          canCreateReason = 'ok';
        } else {
          canCreate = false;
          canCreateReason = 'quota_exhausted';
        }
      }
    }

    send(200, {
      circles: formatted,
      total,
      offset,
      limit,
      hotThreads,
      canCreate,
      canCreateReason,
      circleQuota,
      ownedCirclesCount,
      canRedeemCircleQuota,
      creationPolicy: cfg.creationPolicy,
    });
    return true;
  }

  // ── 4. POST /api/circles — Create circle ──
  if (path === '/api/circles' && method === 'POST') {
    const user = auth.requireMember(req);
    const { settings, circles: cfg } = getCirclesConfig(db);
    if (!cfg.enabled && !isSiteAdmin(user)) throw new ApiError(403, 'circles_disabled');

    const isStaff = STAFF_ROLES.includes(user.role);
    if (!isStaff) {
      if (cfg.creationPolicy === 'staff_only') {
        throw new ApiError(403, 'circle_creation_forbidden');
      }
      if (cfg.creationPolicy === 'verified_quota' && settings.smtp?.enabled && !user.email_verified_at) {
        throw new ApiError(403, 'email_not_verified');
      }
      const ownedCount = db
        .prepare("SELECT COUNT(*) AS c FROM circles WHERE creator_id = ? AND status != 'archived'")
        .get(user.id).c;
      const quota = Number(user.circle_quota ?? cfg.defaultCircleQuota ?? 1);
      if (ownedCount >= quota) {
        throw new ApiError(403, 'circle_quota_exceeded');
      }
    }

    rateLimit(req, 'submit');
    const body = await readJsonBody(req, 32768);
    fields(
      body,
      [
        'slug',
        'name',
        'tagline',
        'descriptionMd',
        'rulesMd',
        'avatarUrl',
        'bannerUrl',
        'visibility',
        'joinMode',
        'allowMemberThreads',
        'allowNonMemberInteract',
      ],
      ['slug', 'name'],
    );

    const slug = strictSlug(body.slug);
    if (slug.length < 2 || slug.length > 48 || RESERVED_CIRCLE_SLUGS.has(slug)) {
      throw new ApiError(400, 'reserved_circle_slug');
    }
    const existing = db.prepare('SELECT id FROM circles WHERE slug = ?').get(slug);
    if (existing) throw new ApiError(409, 'slug_taken');

    const name = text(body.name, 60, { min: 2 });
    const tagline = body.tagline !== undefined ? text(body.tagline, 160, { allowEmpty: true }) : '';
    const descriptionMd = body.descriptionMd !== undefined ? rawText(body.descriptionMd, 4000, { allowEmpty: true }) : '';
    const rulesMd = body.rulesMd !== undefined ? rawText(body.rulesMd, 4000, { allowEmpty: true }) : '';
    const avatarUrl = body.avatarUrl !== undefined ? safeUrl(body.avatarUrl, { allowRelative: true }) : '';
    const bannerUrl = body.bannerUrl !== undefined ? safeUrl(body.bannerUrl, { allowRelative: true }) : '';
    const visibility = body.visibility ?? 'public';
    const joinMode = body.joinMode ?? (visibility === 'private' ? 'invite_only' : 'open');
    const allowMemberThreads = body.allowMemberThreads === undefined ? 1 : body.allowMemberThreads ? 1 : 0;
    const allowNonMemberInteract =
      body.allowNonMemberInteract === undefined ? 1 : body.allowNonMemberInteract ? 1 : 0;

    if (!VISIBILITIES.has(visibility) || !JOIN_MODES.has(joinMode)) invalid();

    const avatarMedia = avatarUrl.startsWith('/uploads/')
      ? verifyAndCollectMediaIds(db, { user, urls: [avatarUrl] })
      : [];
    const bannerMedia = bannerUrl.startsWith('/uploads/')
      ? verifyAndCollectMediaIds(db, { user, urls: [bannerUrl] })
      : [];

    const id = randomUUID();
    const nowIso = new Date().toISOString();
    const status = !isStaff && cfg.creationPolicy === 'approval' ? 'pending_approval' : 'active';

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO circles (
          id, slug, name, tagline, description_md, rules_md, avatar_url, banner_url,
          visibility, join_mode, status, allow_member_threads, allow_non_member_interact,
          member_count, thread_count, last_activity_at, creator_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, ?)`,
      ).run(
        id,
        slug,
        name,
        tagline,
        descriptionMd,
        rulesMd,
        avatarUrl,
        bannerUrl,
        visibility,
        joinMode,
        status,
        allowMemberThreads,
        allowNonMemberInteract,
        nowIso,
        user.id,
        nowIso,
        nowIso,
      );
      db.prepare(
        `INSERT INTO circle_members (circle_id, user_id, role, status, joined_at, updated_at)
         VALUES (?, ?, 'owner', 'active', ?, ?)`,
      ).run(id, user.id, nowIso, nowIso);
      if (avatarMedia.length) {
        syncTargetAttachments(db, {
          circleId: id,
          targetType: 'circle_avatar',
          targetId: id,
          mediaRows: avatarMedia,
          uploaderId: user.id,
        });
      }
      if (bannerMedia.length) {
        syncTargetAttachments(db, {
          circleId: id,
          targetType: 'circle_banner',
          targetId: id,
          mediaRows: bannerMedia,
          uploaderId: user.id,
        });
      }
      writeCircleModLog(db, {
        circleId: id,
        actorId: user.id,
        action: 'circle_created',
        targetType: 'circle',
        targetId: id,
        meta: { slug, visibility, joinMode, status },
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    if (status === 'active') {
      checkAndGrantAchievementMedals(db, notify, user.id);
    }

    const row = db.prepare('SELECT * FROM circles WHERE id = ?').get(id);
    const mem = getMembership(db, id, user.id);
    send(status === 'pending_approval' ? 202 : 201, {
      circle: formatCircleRow(row, mem),
      pendingApproval: status === 'pending_approval',
    });
    return true;
  }

  // ── 5. /api/circles/:slug* sub-routes ──
  const circleDetailMatch = /^\/api\/circles\/([^/]+)$/.exec(path);
  if (circleDetailMatch) {
    const slug = decodeURIComponent(circleDetailMatch[1]).toLowerCase();
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);

    if (method === 'GET' || method === 'HEAD') {
      const viewer = auth.currentMember(req);
      const mem = viewer && circle ? getMembership(db, circle.id, viewer.id) : null;
      assertCanViewCircle(circle, mem, viewer);

      const pendingReq = viewer
        ? db
            .prepare("SELECT id, status, created_at FROM circle_join_requests WHERE circle_id = ? AND user_id = ? AND status = 'pending'")
            .get(circle.id, viewer.id)
        : null;

      const moderators = db
        .prepare(
          `SELECT cm.role, u.id, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.role AS site_role
           FROM circle_members cm
           JOIN users u ON u.id = cm.user_id
           WHERE cm.circle_id = ? AND cm.status = 'active' AND cm.role IN ('owner', 'moderator')
           ORDER BY CASE WHEN cm.role = 'owner' THEN 0 ELSE 1 END, cm.joined_at ASC`,
        )
        .all(circle.id)
        .map((m) => ({
          id: m.id,
          username: m.username,
          displayName: m.display_name || m.username,
          avatarUrl: m.avatar_url || '',
          avatarFrame: m.avatar_frame || '',
          circleRole: m.role,
          siteRole: m.site_role,
          profileUrl: STAFF_ROLES.includes(m.site_role)
            ? `/authors/${encodeURIComponent(m.username)}`
            : `/u/${encodeURIComponent(m.username)}`,
        }));

      const canRead =
        circle.visibility === 'public' ||
        isSiteModerator(viewer) ||
        Boolean(mem && (mem.status === 'active' || mem.status === 'muted'));
      const canModerate = canModerateCircle(circle, mem, viewer);

      let clearedNotifications = 0;
      if (method === 'GET' && viewer) {
        clearedNotifications = markUserNotificationsRead(db, viewer.id, {
          circleId: circle.id,
          types: CIRCLE_VIEW_READ_TYPES,
        }).marked;
      }

      let modPending = { requests: 0, reports: 0 };
      if (canModerate) {
        const pendingReqs = db
          .prepare("SELECT COUNT(*) AS c FROM circle_join_requests WHERE circle_id = ? AND status = 'pending'")
          .get(circle.id).c;
        const openReps = db
          .prepare("SELECT COUNT(*) AS c FROM circle_reports WHERE circle_id = ? AND status = 'open'")
          .get(circle.id).c;
        modPending = {
          requests: Number(pendingReqs || 0),
          reports: Number(openReps || 0),
        };
      }

      const secRow = circle.section_id
        ? db.prepare('SELECT id, slug, name FROM forum_sections WHERE id = ?').get(circle.section_id)
        : null;
      const watchRow = viewer
        ? db
            .prepare('SELECT notify_new_thread FROM forum_board_watches WHERE circle_id = ? AND user_id = ?')
            .get(circle.id, viewer.id)
        : null;
      const isWatching = Boolean(watchRow);
      const notifyNewThread = Boolean(watchRow && Number(watchRow.notify_new_thread || 0) === 1);

      send(200, {
        circle: formatCircleRow(circle, mem, pendingReq, {
          isWatching,
          notifyNewThread,
          sectionSlug: secRow?.slug || null,
          sectionName: secRow?.name || null,
        }),
        moderators,
        canRead,
        canPost: canUserPostInBoard(circle, mem, viewer, canModerate),
        canModerate,
        canManageSettings: canManageCircleSettings(circle, mem, viewer),
        isWatching,
        notifyNewThread,
        watcherCount: Number(circle.watcher_count ?? circle.member_count ?? 0),
        modPending,
        clearedNotifications,
      });
      return true;
    }

    if (method === 'PATCH') {
      const user = auth.requireMember(req);
      const mem = circle ? getMembership(db, circle.id, user.id) : null;
      assertCanViewCircle(circle, mem, user);
      if (!canManageCircleSettings(circle, mem, user)) throw new ApiError(403, 'forbidden');

      rateLimit(req, 'profile');
      const body = await readJsonBody(req, 32768);
      fields(
        body,
        [
          'name',
          'tagline',
          'descriptionMd',
          'rulesMd',
          'avatarUrl',
          'bannerUrl',
          'visibility',
          'joinMode',
          'allowMemberThreads',
          'allowNonMemberInteract',
          'postPolicy',
          'sectionId',
          'accentColor',
          'iconKey',
          'sortOrder',
          'status',
        ],
        [],
      );

      const name = body.name !== undefined ? text(body.name, 60, { min: 2 }) : circle.name;
      const tagline = body.tagline !== undefined ? text(body.tagline, 160, { allowEmpty: true }) : circle.tagline;
      const descriptionMd =
        body.descriptionMd !== undefined ? rawText(body.descriptionMd, 4000, { allowEmpty: true }) : circle.description_md;
      const rulesMd = body.rulesMd !== undefined ? rawText(body.rulesMd, 4000, { allowEmpty: true }) : circle.rules_md;
      const avatarUrl =
        body.avatarUrl !== undefined ? safeUrl(body.avatarUrl, { allowRelative: true }) : circle.avatar_url;
      const bannerUrl =
        body.bannerUrl !== undefined ? safeUrl(body.bannerUrl, { allowRelative: true }) : circle.banner_url;
      const visibility = body.visibility !== undefined ? body.visibility : circle.visibility;
      const joinMode = body.joinMode !== undefined ? body.joinMode : circle.join_mode;
      const allowMemberThreads =
        body.allowMemberThreads !== undefined ? (body.allowMemberThreads ? 1 : 0) : circle.allow_member_threads;
      const allowNonMemberInteract =
        body.allowNonMemberInteract !== undefined
          ? body.allowNonMemberInteract
            ? 1
            : 0
          : circle.allow_non_member_interact === undefined
            ? 1
            : circle.allow_non_member_interact;
      let postPolicy = resolveEffectivePostPolicy(circle);
      if (body.postPolicy !== undefined) {
        if (!isValidPostPolicy(body.postPolicy)) invalid('invalid_post_policy');
        postPolicy = body.postPolicy;
      } else if (body.allowMemberThreads !== undefined && !allowMemberThreads) {
        postPolicy = 'staff_only';
      }
      const sectionId =
        body.sectionId !== undefined
          ? body.sectionId
            ? String(body.sectionId).trim().slice(0, 64)
            : null
          : circle.section_id || null;
      const accentColor =
        body.accentColor !== undefined ? text(body.accentColor, 24, { allowEmpty: true }) : circle.accent_color || '';
      const iconKey =
        body.iconKey !== undefined ? text(body.iconKey, 24, { allowEmpty: true }) || 'hash' : circle.icon_key || 'hash';
      const sortOrder =
        body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
          ? Math.round(Number(body.sortOrder))
          : Number(circle.sort_order || 0);
      let status = circle.status;
      if (body.status !== undefined) {
        if (!['active', 'archived'].includes(body.status)) invalid();
        if (circle.status === 'pending_approval' && !isSiteAdmin(user)) throw new ApiError(403, 'forbidden');
        status = body.status;
      }
      if (!VISIBILITIES.has(visibility) || !JOIN_MODES.has(joinMode)) invalid();

      const avatarMedia = avatarUrl.startsWith('/uploads/')
        ? verifyAndCollectMediaIds(db, {
            user,
            urls: [avatarUrl],
            existingTargetType: 'circle_avatar',
            existingTargetId: circle.id,
          })
        : [];
      const bannerMedia = bannerUrl.startsWith('/uploads/')
        ? verifyAndCollectMediaIds(db, {
            user,
            urls: [bannerUrl],
            existingTargetType: 'circle_banner',
            existingTargetId: circle.id,
          })
        : [];

      const nowIso = new Date().toISOString();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(
          `UPDATE circles
           SET name = ?, tagline = ?, description_md = ?, rules_md = ?,
               avatar_url = ?, banner_url = ?, visibility = ?, join_mode = ?,
               allow_member_threads = ?, allow_non_member_interact = ?,
               post_policy = ?, section_id = ?, accent_color = ?, icon_key = ?, sort_order = ?,
               status = ?, updated_at = ?
           WHERE id = ?`,
        ).run(
          name,
          tagline,
          descriptionMd,
          rulesMd,
          avatarUrl,
          bannerUrl,
          visibility,
          joinMode,
          allowMemberThreads,
          allowNonMemberInteract,
          postPolicy,
          sectionId,
          accentColor,
          iconKey,
          sortOrder,
          status,
          nowIso,
          circle.id,
        );
        syncTargetAttachments(db, {
          circleId: circle.id,
          targetType: 'circle_avatar',
          targetId: circle.id,
          mediaRows: avatarMedia,
          uploaderId: user.id,
        });
        syncTargetAttachments(db, {
          circleId: circle.id,
          targetType: 'circle_banner',
          targetId: circle.id,
          mediaRows: bannerMedia,
          uploaderId: user.id,
        });
        writeCircleModLog(db, {
          circleId: circle.id,
          actorId: user.id,
          action: 'circle_updated',
          targetType: 'circle',
          targetId: circle.id,
          meta: { visibility, joinMode, status },
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const updated = db.prepare('SELECT * FROM circles WHERE id = ?').get(circle.id);
      send(200, { circle: formatCircleRow(updated, mem) });
      return true;
    }

    if (method === 'DELETE') {
      const user = auth.requireMember(req);
      if (!can(user, 'circles:manage')) throw new ApiError(403, 'forbidden');
      if (!circle) throw new ApiError(404, 'circle_not_found');
      rateLimit(req, 'profile');
      const body = await readJsonBody(req, 4096);
      fields(body, ['confirmSlug'], ['confirmSlug']);
      if (String(body.confirmSlug || '').trim().toLowerCase() !== circle.slug) {
        throw new ApiError(400, 'confirm_slug_mismatch');
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('DELETE FROM circle_reactions WHERE target_type = \'thread\' AND target_id IN (SELECT id FROM circle_threads WHERE circle_id = ?)').run(circle.id);
        db.prepare('DELETE FROM circle_reactions WHERE target_type = \'reply\' AND target_id IN (SELECT id FROM circle_replies WHERE circle_id = ?)').run(circle.id);
        db.prepare('DELETE FROM circles WHERE id = ?').run(circle.id);
        writeAuditLog(db, {
          user,
          action: 'circle.delete',
          targetType: 'circle',
          targetId: circle.id,
          detail: { slug: circle.slug, name: circle.name },
          ip,
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      send(200, { ok: true, deletedSlug: circle.slug });
      return true;
    }
  }

  // ── 6. POST /api/circles/:slug/join & /leave ──
  const joinMatch = /^\/api\/circles\/([^/]+)\/(join|leave)$/.exec(path);
  if (joinMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const slug = decodeURIComponent(joinMatch[1]).toLowerCase();
    const action = joinMatch[2];
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    if (!circle) throw new ApiError(404, 'circle_not_found');

    const mem = getMembership(db, circle.id, user.id);

    if (action === 'leave') {
      if (!mem) {
        if (circle.visibility === 'private' && !isSiteModerator(user)) {
          throw new ApiError(404, 'circle_not_found');
        }
        throw new ApiError(400, 'not_a_member');
      }
      if (mem.status === 'banned') {
        throw new ApiError(circle.visibility === 'private' ? 404 : 403, circle.visibility === 'private' ? 'circle_not_found' : 'circle_banned');
      }
      rateLimit(req, 'profile');
      if (mem.role === 'owner') {
        const ownersCount = db
          .prepare("SELECT COUNT(*) AS c FROM circle_members WHERE circle_id = ? AND role = 'owner' AND status = 'active'")
          .get(circle.id).c;
        if (ownersCount <= 1) {
          throw new ApiError(409, 'last_owner_cannot_leave');
        }
      }
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('DELETE FROM circle_members WHERE circle_id = ? AND user_id = ?').run(circle.id, user.id);
        recomputeCircleCounts(db, circle.id);
        writeCircleModLog(db, {
          circleId: circle.id,
          actorId: user.id,
          action: 'member_left',
          targetType: 'member',
          targetId: user.id,
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      send(200, { ok: true, joined: false });
      return true;
    }

    // action === 'join'
    if (circle.status !== 'active') {
      if (circle.visibility === 'private' && !isSiteModerator(user)) throw new ApiError(404, 'circle_not_found');
      throw new ApiError(403, 'circle_archived');
    }
    if (mem?.status === 'banned') {
      throw new ApiError(circle.visibility === 'private' ? 404 : 403, circle.visibility === 'private' ? 'circle_not_found' : 'circle_banned');
    }
    if (mem && (mem.status === 'active' || mem.status === 'muted')) {
      send(200, { ok: true, joined: true, status: mem.status });
      return true;
    }

    rateLimit(req, 'submit');
    let body = {};
    if ((req.headers['content-type'] || '').includes('application/json')) {
      body = await readJsonBody(req, 4096);
      fields(body, ['inviteCode', 'message'], []);
    }

    const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';
    const message = typeof body.message === 'string' ? text(body.message, 300, { allowEmpty: true }) : '';
    const nowIso = new Date().toISOString();

    let validInvite = null;
    if (inviteCode) {
      const codeHash = sha256Hex(inviteCode);
      const inv = db
        .prepare('SELECT * FROM circle_invites WHERE circle_id = ? AND code_hash = ? AND revoked_at IS NULL')
        .get(circle.id, codeHash);
      if (inv && (!inv.expires_at || inv.expires_at > nowIso) && inv.uses_count < inv.max_uses) {
        validInvite = inv;
      } else {
        if (circle.visibility === 'private' && !isSiteAdmin(user)) {
          throw new ApiError(404, 'circle_not_found');
        }
        throw new ApiError(400, 'invalid_invite');
      }
    }

    if (validInvite || isSiteAdmin(user) || (circle.join_mode === 'open' && circle.visibility !== 'private')) {
      db.exec('BEGIN IMMEDIATE');
      try {
        if (validInvite) {
          const updated = db
            .prepare(
              'UPDATE circle_invites SET uses_count = uses_count + 1 WHERE id = ? AND revoked_at IS NULL AND uses_count < max_uses',
            )
            .run(validInvite.id);
          if (updated.changes === 0) throw new ApiError(400, 'invalid_invite');
        }
        db.prepare(
          `INSERT INTO circle_members (circle_id, user_id, role, status, invited_by, joined_at, updated_at)
           VALUES (?, ?, 'member', 'active', ?, ?, ?)`,
        ).run(circle.id, user.id, validInvite?.created_by ?? null, nowIso, nowIso);
        db.prepare(
          "UPDATE circle_join_requests SET status = 'cancelled', reviewed_at = ? WHERE circle_id = ? AND user_id = ? AND status = 'pending'",
        ).run(nowIso, circle.id, user.id);
        recomputeCircleCounts(db, circle.id);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      send(201, { ok: true, joined: true, status: 'active' });
      return true;
    }

    if (circle.visibility === 'private') {
      throw new ApiError(404, 'circle_not_found');
    }

    if (circle.join_mode === 'invite_only') {
      throw new ApiError(403, 'invite_required');
    }

    // join_mode === 'approval'
    const existingPending = db
      .prepare("SELECT id FROM circle_join_requests WHERE circle_id = ? AND user_id = ? AND status = 'pending'")
      .get(circle.id, user.id);
    if (existingPending) {
      send(202, { ok: true, joined: false, pending: true, requestId: existingPending.id });
      return true;
    }

    const reqId = randomUUID();
    db.prepare(
      `INSERT INTO circle_join_requests (id, circle_id, user_id, message, status, created_at)
       VALUES (?, ?, ?, ?, 'pending', ?)`,
    ).run(reqId, circle.id, user.id, message, nowIso);

    notifyCircleModerators(db, notify, {
      circleId: circle.id,
      actorId: user.id,
      type: 'new_join_request',
      title: `${user.display_name || user.username} 申请加入板块「${circle.name}」`,
      excerpt: message || `@${user.username}`,
      linkUrl: `/f/${encodeURIComponent(circle.slug)}/mod?tab=requests`,
    });

    send(202, { ok: true, joined: false, pending: true, requestId: reqId });
    return true;
  }

  // ── 7. Circle Join Requests (GET + POST approve/reject + PATCH) ──
  const reqListMatch = /^\/api\/circles\/([^/]+)\/requests$/.exec(path);
  if (reqListMatch && (method === 'GET' || method === 'HEAD')) {
    const user = auth.requireMember(req);
    const slug = decodeURIComponent(reqListMatch[1]).toLowerCase();
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);
    if (!canModerateCircle(circle, mem, user)) throw new ApiError(403, 'forbidden');

    const status = String(url.searchParams.get('status') || 'pending').trim();
    const { offset, limit } = pageParams(url, 30, 100);
    const where = ['r.circle_id = ?'];
    const params = [circle.id];
    if (status && status !== 'all' && ['pending', 'approved', 'rejected', 'cancelled'].includes(status)) {
      where.push('r.status = ?');
      params.push(status);
    }
    const whereSql = where.join(' AND ');
    const total = db.prepare(`SELECT COUNT(*) AS c FROM circle_join_requests r WHERE ${whereSql}`).get(...params).c;
    const rows = db
      .prepare(
        `SELECT r.*, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.bio
         FROM circle_join_requests r
         JOIN users u ON u.id = r.user_id
         WHERE ${whereSql}
         ORDER BY r.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);

    const clearedNotifications =
      method === 'GET' && (status === 'pending' || status === 'all')
        ? markUserNotificationsRead(db, user.id, {
            circleId: circle.id,
            types: ['new_join_request'],
          }).marked
        : 0;

    send(200, {
      requests: rows.map((r) => ({
        id: r.id,
        circleId: r.circle_id,
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name || r.username,
        avatarUrl: r.avatar_url || '',
        avatarFrame: r.avatar_frame || '',
        bio: r.bio || '',
        message: r.message,
        status: r.status,
        reviewNote: r.review_note,
        createdAt: r.created_at,
        reviewedAt: r.reviewed_at,
      })),
      total,
      offset,
      limit,
      clearedNotifications,
    });
    return true;
  }

  const reqActionMatch = /^\/api\/circles\/([^/]+)\/requests\/([^/]+)(?:\/(approve|reject))?$/.exec(path);
  if (reqActionMatch && (method === 'POST' || method === 'PATCH')) {
    const user = auth.requireMember(req);
    const slug = decodeURIComponent(reqActionMatch[1]).toLowerCase();
    const reqId = decodeURIComponent(reqActionMatch[2]);
    const pathAction = reqActionMatch[3];
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);
    if (!canModerateCircle(circle, mem, user)) throw new ApiError(403, 'forbidden');

    rateLimit(req, 'profile');
    let body = {};
    if ((req.headers['content-type'] || '').includes('application/json')) {
      body = await readJsonBody(req, 4096);
    }
    const action = pathAction || body.action;
    if (!['approve', 'reject'].includes(action)) invalid();
    const note = typeof body.note === 'string' ? text(body.note, 300, { allowEmpty: true }) : '';

    const joinReq = db
      .prepare('SELECT * FROM circle_join_requests WHERE id = ? AND circle_id = ?')
      .get(reqId, circle.id);
    if (!joinReq) throw new ApiError(404, 'request_not_found');
    if (joinReq.status !== 'pending') throw new ApiError(409, 'request_already_handled');

    const nowIso = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        'UPDATE circle_join_requests SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = ? WHERE id = ?',
      ).run(action === 'approve' ? 'approved' : 'rejected', user.id, note, nowIso, joinReq.id);

      if (action === 'approve') {
        const existingMem = db
          .prepare('SELECT * FROM circle_members WHERE circle_id = ? AND user_id = ?')
          .get(circle.id, joinReq.user_id);
        if (!existingMem) {
          db.prepare(
            `INSERT INTO circle_members (circle_id, user_id, role, status, invited_by, joined_at, updated_at)
             VALUES (?, ?, 'member', 'active', ?, ?, ?)`,
          ).run(circle.id, joinReq.user_id, user.id, nowIso, nowIso);
        } else if (existingMem.status !== 'banned') {
          db.prepare("UPDATE circle_members SET status = 'active', updated_at = ? WHERE circle_id = ? AND user_id = ?").run(
            nowIso,
            circle.id,
            joinReq.user_id,
          );
        }
        recomputeCircleCounts(db, circle.id);
      }

      writeCircleModLog(db, {
        circleId: circle.id,
        actorId: user.id,
        action: action === 'approve' ? 'join_approved' : 'join_rejected',
        targetType: 'member',
        targetId: joinReq.user_id,
        reason: note,
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    resolveCircleModNotifications(db, circle.id, 'requests', user.id);

    dispatchCircleNotification(db, notify, {
      recipientId: joinReq.user_id,
      actorId: user.id,
      type: action === 'approve' ? 'join_approved' : 'join_rejected',
      circleId: circle.id,
      title:
        action === 'approve'
          ? `你已获准进入板块「${circle.name}」`
          : `进入板块「${circle.name}」的申请未通过`,
      excerpt: note,
      linkUrl: action === 'approve' ? `/f/${encodeURIComponent(circle.slug)}` : '/forum',
      skipCircleVisibilityCheck: true,
    });

    send(200, { ok: true, status: action === 'approve' ? 'approved' : 'rejected' });
    return true;
  }

  // ── 8. Circle Invites (GET, POST, DELETE) ──
  const inviteListMatch = /^\/api\/circles\/([^/]+)\/invites$/.exec(path);
  if (inviteListMatch) {
    const user = auth.requireMember(req);
    const slug = decodeURIComponent(inviteListMatch[1]).toLowerCase();
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);
    if (!canModerateCircle(circle, mem, user)) throw new ApiError(403, 'forbidden');

    if (method === 'GET' || method === 'HEAD') {
      const rows = db
        .prepare(
          `SELECT i.*, u.username AS creator_username, u.display_name AS creator_display_name
           FROM circle_invites i
           LEFT JOIN users u ON u.id = i.created_by
           WHERE i.circle_id = ?
           ORDER BY i.created_at DESC
           LIMIT 50`,
        )
        .all(circle.id);
      send(200, {
        invites: rows.map((r) => {
          let code = '';
          if (r.code_enc) {
            try {
              code = decryptSecret(r.code_enc, config.encryptionSecret) || '';
            } catch {
              code = '';
            }
          }
          return {
            id: r.id,
            code,
            codePrefix: r.code_prefix,
            maxUses: r.max_uses,
            usesCount: r.uses_count,
            expiresAt: r.expires_at,
            revokedAt: r.revoked_at,
            createdAt: r.created_at,
            creatorName: r.creator_display_name || r.creator_username || '',
          };
        }),
      });
      return true;
    }

    if (method === 'POST') {
      rateLimit(req, 'profile');
      const body = (req.headers['content-type'] || '').includes('application/json')
        ? await readJsonBody(req, 4096)
        : {};
      fields(body, ['maxUses', 'expiresAt'], []);
      const maxUses = body.maxUses === undefined ? 10 : Number(body.maxUses);
      if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 500) invalid();
      const expiresAt = isoDateOptional(body.expiresAt);
      const rawCode = `C-${randomBytes(9).toString('base64url')}`;
      const codeEnc = encryptSecret(rawCode, config.encryptionSecret);
      const id = randomUUID();
      const nowIso = new Date().toISOString();

      db.prepare(
        `INSERT INTO circle_invites (id, circle_id, code_hash, code_prefix, code_enc, created_by, max_uses, uses_count, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      ).run(id, circle.id, sha256Hex(rawCode), rawCode.slice(0, 8), codeEnc, user.id, maxUses, expiresAt, nowIso);

      writeCircleModLog(db, {
        circleId: circle.id,
        actorId: user.id,
        action: 'invite_created',
        targetType: 'invite',
        targetId: id,
        meta: { maxUses, expiresAt },
      });

      send(201, {
        invite: {
          id,
          code: rawCode,
          codePrefix: rawCode.slice(0, 8),
          maxUses,
          usesCount: 0,
          expiresAt,
          createdAt: nowIso,
        },
      });
      return true;
    }
  }

  const inviteDelMatch = /^\/api\/circles\/([^/]+)\/invites\/([^/]+)$/.exec(path);
  if (inviteDelMatch && method === 'DELETE') {
    const user = auth.requireMember(req);
    const slug = decodeURIComponent(inviteDelMatch[1]).toLowerCase();
    const invId = decodeURIComponent(inviteDelMatch[2]);
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);
    if (!canModerateCircle(circle, mem, user)) throw new ApiError(403, 'forbidden');

    rateLimit(req, 'profile');
    const nowIso = new Date().toISOString();
    const res = db
      .prepare('UPDATE circle_invites SET revoked_at = ? WHERE id = ? AND circle_id = ? AND revoked_at IS NULL')
      .run(nowIso, invId, circle.id);
    if (res.changes === 0) throw new ApiError(404, 'invite_not_found');

    writeCircleModLog(db, {
      circleId: circle.id,
      actorId: user.id,
      action: 'invite_revoked',
      targetType: 'invite',
      targetId: invId,
    });
    send(200, { ok: true });
    return true;
  }

  // ── 9. Circle Members (GET + PATCH role/mute/ban) ──
  const membersListMatch = /^\/api\/circles\/([^/]+)\/members$/.exec(path);
  if (membersListMatch && (method === 'GET' || method === 'HEAD')) {
    const viewer = auth.currentMember(req);
    const slug = decodeURIComponent(membersListMatch[1]).toLowerCase();
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const mem = viewer && circle ? getMembership(db, circle.id, viewer.id) : null;
    assertCanReadThreads(circle, mem, viewer);

    const isMod = canModerateCircle(circle, mem, viewer);
    const statusFilter = String(url.searchParams.get('status') || 'active').trim();
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 60);
    const { offset, limit } = pageParams(url, 30, 100);

    const where = ['cm.circle_id = ?'];
    const params = [circle.id];
    if (isMod && statusFilter === 'all') {
      // show all
    } else if (isMod && ['active', 'muted', 'banned'].includes(statusFilter)) {
      where.push('cm.status = ?');
      params.push(statusFilter);
    } else {
      where.push("cm.status IN ('active', 'muted')");
    }

    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push("(u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\')");
      params.push(like, like);
    }

    const whereSql = where.join(' AND ');
    const total = db
      .prepare(`SELECT COUNT(*) AS c FROM circle_members cm JOIN users u ON u.id = cm.user_id WHERE ${whereSql}`)
      .get(...params).c;

    const rows = db
      .prepare(
        `SELECT cm.*, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.role AS site_role
         FROM circle_members cm
         JOIN users u ON u.id = cm.user_id
         WHERE ${whereSql}
         ORDER BY CASE cm.role WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END, cm.joined_at ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);

    send(200, {
      members: rows.map((r) => ({
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name || r.username,
        avatarUrl: r.avatar_url || '',
        avatarFrame: r.avatar_frame || '',
        siteRole: r.site_role,
        role: r.role,
        status: r.status,
        mutedUntil: isMod ? r.muted_until : null,
        banReason: isMod ? r.ban_reason : '',
        joinedAt: r.joined_at,
        profileUrl: STAFF_ROLES.includes(r.site_role)
          ? `/authors/${encodeURIComponent(r.username)}`
          : `/u/${encodeURIComponent(r.username)}`,
      })),
      total,
      offset,
      limit,
    });
    return true;
  }

  // ── 9b. Circle Mention Autocomplete Candidates (GET /api/circles/:slug/mention-candidates) ──
  const mentionCandMatch = /^\/api\/circles\/([^/]+)\/mention-candidates$/.exec(path);
  if (mentionCandMatch && (method === 'GET' || method === 'HEAD')) {
    const viewer = auth.currentMember(req);
    const slug = decodeURIComponent(mentionCandMatch[1]).toLowerCase();
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const mem = viewer && circle ? getMembership(db, circle.id, viewer.id) : null;
    assertCanReadThreads(circle, mem, viewer);

    const q = String(url.searchParams.get('q') || '').trim().slice(0, 40);
    const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit') || 8) || 8));
    const selfId = viewer?.id || '';

    const like = q ? `%${escapeLike(q)}%` : '';
    const prefix = q ? `${escapeLike(q)}%` : '';

    const memberRows = q
      ? db
          .prepare(
            `SELECT u.id, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.role AS site_role, cm.role AS circle_role
             FROM circle_members cm
             JOIN users u ON u.id = cm.user_id
             WHERE cm.circle_id = ?
               AND cm.status IN ('active', 'muted')
               AND u.status = 'active'
               AND (u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\')
             ORDER BY
               CASE WHEN u.id = ? THEN 1 ELSE 0 END,
               CASE WHEN u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END,
               CASE cm.role WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END,
               u.username ASC
             LIMIT ?`,
          )
          .all(circle.id, like, like, selfId, prefix, prefix, limit)
      : db
          .prepare(
            `SELECT u.id, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.role AS site_role, cm.role AS circle_role
             FROM circle_members cm
             JOIN users u ON u.id = cm.user_id
             WHERE cm.circle_id = ?
               AND cm.status IN ('active', 'muted')
               AND u.status = 'active'
             ORDER BY
               CASE WHEN u.id = ? THEN 1 ELSE 0 END,
               CASE cm.role WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END,
               cm.joined_at ASC
             LIMIT ?`,
          )
          .all(circle.id, selfId, limit);

    const candidates = memberRows.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name || r.username,
      avatarUrl: r.avatar_url || '',
      avatarFrame: r.avatar_frame || '',
      siteRole: r.site_role,
      circleRole: r.circle_role || null,
      inCircle: true,
    }));

    // On public circles, fill remaining slots with other active community users so @mention works broadly
    if (circle.visibility === 'public' && candidates.length < limit) {
      const seenIds = new Set(candidates.map((c) => c.id));
      const remaining = limit - candidates.length;
      const extraRows = q
        ? db
            .prepare(
              `SELECT u.id, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.role AS site_role
               FROM users u
               WHERE u.status = 'active'
                 AND COALESCE(u.is_ai, 0) = 0
                 AND (u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\')
                 AND NOT EXISTS (
                   SELECT 1 FROM circle_members cmb
                   WHERE cmb.circle_id = ? AND cmb.user_id = u.id AND cmb.status = 'banned'
                 )
               ORDER BY
                 CASE WHEN u.id = ? THEN 1 ELSE 0 END,
                 CASE WHEN u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END,
                 u.username ASC
               LIMIT ?`,
            )
            .all(like, like, circle.id, selfId, prefix, prefix, remaining + seenIds.size)
        : db
            .prepare(
              `SELECT u.id, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.role AS site_role
               FROM users u
               WHERE u.status = 'active'
                 AND COALESCE(u.is_ai, 0) = 0
                 AND NOT EXISTS (
                   SELECT 1 FROM circle_members cmb
                   WHERE cmb.circle_id = ? AND cmb.user_id = u.id AND cmb.status = 'banned'
                 )
               ORDER BY
                 CASE WHEN u.id = ? THEN 1 ELSE 0 END,
                 u.created_at DESC
               LIMIT ?`,
            )
            .all(circle.id, selfId, remaining + seenIds.size);

      for (const r of extraRows) {
        if (seenIds.has(r.id)) continue;
        seenIds.add(r.id);
        candidates.push({
          id: r.id,
          username: r.username,
          displayName: r.display_name || r.username,
          avatarUrl: r.avatar_url || '',
          avatarFrame: r.avatar_frame || '',
          siteRole: r.site_role,
          circleRole: null,
          inCircle: false,
        });
        if (candidates.length >= limit) break;
      }
    }

    // Inject built-in @ai assistant candidate at top when enabled for circles
    const aiCfg = getSiteSettings(db).ai;
    const aiReady = Boolean(aiCfg?.enabled && aiCfg.scenes?.circles && hasSecretSetting(db, 'aiApiKey') && aiCfg.model);
    if (aiReady) {
      const qLower = q.toLowerCase();
      const dispLower = String(aiCfg.displayName || '').toLowerCase();
      const matchesAi = !qLower || AI_HANDLE.startsWith(qLower) || AI_HANDLE.includes(qLower) || dispLower.includes(qLower);
      if (matchesAi) {
        candidates.unshift({
          id: AI_USER_ID,
          username: AI_HANDLE,
          displayName: aiCfg.displayName || DEFAULT_AI_SETTINGS.displayName,
          avatarUrl: '',
          avatarFrame: '',
          siteRole: 'ai',
          circleRole: null,
          inCircle: true,
          isAi: true,
          aiCoinCost: Number(aiCfg.access?.coinCost || 0),
          aiModel: aiCfg.showModelBadge ? aiCfg.model : '',
        });
        if (candidates.length > limit) candidates.length = limit;
      }
    }

    send(200, { candidates });
    return true;
  }

  const memberPatchMatch = /^\/api\/circles\/([^/]+)\/members\/([^/]+)$/.exec(path);
  if (memberPatchMatch && method === 'PATCH') {
    const user = auth.requireMember(req);
    const slug = decodeURIComponent(memberPatchMatch[1]).toLowerCase();
    const targetUserId = decodeURIComponent(memberPatchMatch[2]);
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const actorMem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, actorMem, user);
    if (!canModerateCircle(circle, actorMem, user)) throw new ApiError(403, 'forbidden');

    const existingTargetMem = getMembership(db, circle.id, targetUserId);

    rateLimit(req, 'profile');
    const body = await readJsonBody(req, 4096);
    fields(body, ['role', 'status', 'mutedUntil', 'muteHours', 'reason'], []);

    const isActorAdmin = isSiteAdmin(user);
    const isActorOwner = actorMem?.status === 'active' && actorMem.role === 'owner';
    const isActorOwnerOrAdmin = isActorAdmin || isActorOwner;
    const reason = typeof body.reason === 'string' ? text(body.reason, 300, { allowEmpty: true }) : '';

    // Allow moderators to mute or ban non-members who interacted in an open-interact public circle
    const isNonMemberSanction =
      !existingTargetMem && (body.status === 'muted' || body.status === 'banned');
    if (!existingTargetMem && !isNonMemberSanction) {
      throw new ApiError(404, 'member_not_found');
    }
    if (isNonMemberSanction) {
      const targetUserRow = db.prepare('SELECT id, role FROM users WHERE id = ?').get(targetUserId);
      if (!targetUserRow) throw new ApiError(404, 'member_not_found');
      if (STAFF_ROLES.includes(targetUserRow.role) && !isActorAdmin) {
        throw new ApiError(403, 'forbidden');
      }
      if (body.role !== undefined && body.role !== 'member') {
        throw new ApiError(403, 'forbidden');
      }
    }

    const targetMem = existingTargetMem || {
      circle_id: circle.id,
      user_id: targetUserId,
      role: 'member',
      status: 'none',
      muted_until: null,
      ban_reason: '',
    };

    // Strict hierarchy enforcement: circle moderator / site moderator can ONLY moderate regular members (status only)
    if (!isActorOwnerOrAdmin) {
      if (targetMem.role !== 'member') throw new ApiError(403, 'forbidden');
      if (body.role !== undefined && body.role !== targetMem.role) throw new ApiError(403, 'forbidden');
    }

    const nextRole = body.role !== undefined ? body.role : targetMem.role;
    const nextStatus = body.status !== undefined ? body.status : targetMem.status;
    if (!['owner', 'moderator', 'member'].includes(nextRole)) invalid();
    if (!['active', 'muted', 'banned'].includes(nextStatus)) invalid();

    let nextMutedUntil = targetMem.muted_until;
    let nextBanReason = targetMem.ban_reason;

    if (nextStatus === 'muted') {
      if (body.mutedUntil) {
        nextMutedUntil = isoDateOptional(body.mutedUntil);
      } else {
        const hours = Number(body.muteHours ?? 24);
        if (!Number.isFinite(hours) || hours <= 0 || hours > 24 * 365) invalid();
        nextMutedUntil = new Date(Date.now() + hours * 3600 * 1000).toISOString();
      }
      nextBanReason = reason;
    } else if (nextStatus === 'banned') {
      nextMutedUntil = null;
      nextBanReason = reason;
    } else {
      nextMutedUntil = null;
      nextBanReason = '';
    }

    // Last active owner protection
    if (targetMem.role === 'owner' && (nextRole !== 'owner' || nextStatus !== 'active')) {
      const activeOwners = db
        .prepare("SELECT COUNT(*) AS c FROM circle_members WHERE circle_id = ? AND role = 'owner' AND status = 'active'")
        .get(circle.id).c;
      if (activeOwners <= 1) {
        throw new ApiError(409, 'last_owner_cannot_leave');
      }
    }

    const nowIso = new Date().toISOString();
    const isOwnershipTransfer = nextRole === 'owner' && targetMem.role !== 'owner';
    if (isOwnershipTransfer && !isActorOwnerOrAdmin) throw new ApiError(403, 'forbidden');

    db.exec('BEGIN IMMEDIATE');
    try {
      if (isNonMemberSanction) {
        db.prepare(
          `INSERT INTO circle_members (circle_id, user_id, role, status, muted_until, ban_reason, joined_at, updated_at)
           VALUES (?, ?, 'member', ?, ?, ?, ?, ?)`,
        ).run(circle.id, targetUserId, nextStatus, nextMutedUntil, nextBanReason, nowIso, nowIso);
      } else {
        if (isOwnershipTransfer && isActorOwner && targetUserId !== user.id) {
          db.prepare("UPDATE circle_members SET role = 'moderator', updated_at = ? WHERE circle_id = ? AND user_id = ?").run(
            nowIso,
            circle.id,
            user.id,
          );
        }
        db.prepare(
          `UPDATE circle_members
           SET role = ?, status = ?, muted_until = ?, ban_reason = ?, updated_at = ?
           WHERE circle_id = ? AND user_id = ?`,
        ).run(nextRole, nextStatus, nextMutedUntil, nextBanReason, nowIso, circle.id, targetUserId);
      }

      recomputeCircleCounts(db, circle.id);

      const logAction =
        nextStatus !== targetMem.status
          ? nextStatus === 'muted'
            ? 'member_muted'
            : nextStatus === 'banned'
              ? 'member_banned'
              : 'member_restored'
          : isOwnershipTransfer
            ? 'owner_transferred'
            : 'role_changed';

      writeCircleModLog(db, {
        circleId: circle.id,
        actorId: user.id,
        action: logAction,
        targetType: 'member',
        targetId: targetUserId,
        reason,
        meta: { prevRole: targetMem.role, nextRole, prevStatus: targetMem.status, nextStatus, mutedUntil: nextMutedUntil },
      });
      if (isSiteModerator(user) && !isActorOwner) {
        writeAuditLog(db, {
          user,
          action: `circle.${logAction}`,
          targetType: 'circle_member',
          targetId: `${circle.slug}:${targetUserId}`,
          detail: { reason, nextRole, nextStatus },
          ip,
        });
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    // Notifications
    const BOARD_ROLE_LABELS = { owner: '板块负责人', moderator: '版主', member: '成员' };
    if (nextStatus === 'muted' && targetMem.status !== 'muted') {
      dispatchCircleNotification(db, notify, {
        recipientId: targetUserId,
        actorId: user.id,
        type: 'circle_muted',
        circleId: circle.id,
        title: `你在板块「${circle.name}」中被禁言`,
        excerpt: reason || `解禁时间：${nextMutedUntil}`,
        linkUrl: `/f/${encodeURIComponent(circle.slug)}`,
        skipCircleVisibilityCheck: true,
      });
    } else if (nextStatus === 'banned' && targetMem.status !== 'banned') {
      dispatchCircleNotification(db, notify, {
        recipientId: targetUserId,
        actorId: user.id,
        type: 'circle_banned',
        circleId: circle.id,
        title: `你已被移出并禁止访问板块「${circle.name}」`,
        excerpt: reason,
        linkUrl: '/forum',
        skipCircleVisibilityCheck: true,
      });
    } else if (nextStatus === 'active' && (targetMem.status === 'muted' || targetMem.status === 'banned')) {
      const wasBanned = targetMem.status === 'banned';
      dispatchCircleNotification(db, notify, {
        recipientId: targetUserId,
        actorId: user.id,
        type: 'circle_restored',
        circleId: circle.id,
        title: wasBanned
          ? `你在板块「${circle.name}」的封禁已解除`
          : `你在板块「${circle.name}」的禁言已提前解除`,
        excerpt: reason || '你现在已恢复在该板块的正常发言与互动权限。',
        linkUrl: `/f/${encodeURIComponent(circle.slug)}`,
        skipCircleVisibilityCheck: true,
      });
    } else if (nextRole !== targetMem.role) {
      const roleLabel = BOARD_ROLE_LABELS[nextRole] || nextRole;
      dispatchCircleNotification(db, notify, {
        recipientId: targetUserId,
        actorId: user.id,
        type: 'circle_role_changed',
        circleId: circle.id,
        title: `你在板块「${circle.name}」的角色变更为「${roleLabel}」`,
        excerpt: reason,
        linkUrl: `/f/${encodeURIComponent(circle.slug)}`,
      });
    }

    send(200, {
      ok: true,
      member: {
        userId: targetUserId,
        role: nextRole,
        status: nextStatus,
        mutedUntil: nextMutedUntil,
        banReason: nextBanReason,
      },
    });
    return true;
  }

  // ── 10. Circle Reports (POST, GET, PATCH) ──
  const reportsMatch = /^\/api\/circles\/([^/]+)\/reports$/.exec(path);
  if (reportsMatch) {
    const slug = decodeURIComponent(reportsMatch[1]).toLowerCase();
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);

    if (method === 'POST') {
      const user = auth.requireMember(req);
      const mem = circle ? getMembership(db, circle.id, user.id) : null;
      assertCanReportInCircle(circle, mem, user);

      rateLimit(req, 'submit');
      const body = await readJsonBody(req, 4096);
      fields(body, ['targetType', 'targetId', 'reason', 'detail'], ['targetType', 'targetId', 'reason']);
      if (!REPORT_TARGET_TYPES.has(body.targetType) || !REPORT_REASONS.has(body.reason)) invalid();
      const targetId = text(body.targetId, 120);
      const detail = body.detail !== undefined ? text(body.detail, 500, { allowEmpty: true }) : '';

      const reportId = randomUUID();
      const nowIso = new Date().toISOString();
      db.prepare(
        `INSERT INTO circle_reports (id, circle_id, reporter_id, target_type, target_id, reason, detail, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
      ).run(reportId, circle.id, user.id, body.targetType, targetId, body.reason, detail, nowIso);

      notifyCircleModerators(db, notify, {
        circleId: circle.id,
        actorId: user.id,
        type: 'new_report',
        title: `板块「${circle.name}」收到新举报（${body.reason}）`,
        excerpt: detail || `${body.targetType}:${targetId}`,
        linkUrl: `/f/${encodeURIComponent(circle.slug)}/mod?tab=reports`,
      });

      send(201, { reportId, status: 'open' });
      return true;
    }

    if (method === 'GET' || method === 'HEAD') {
      const user = auth.requireMember(req);
      const mem = circle ? getMembership(db, circle.id, user.id) : null;
      assertCanViewCircle(circle, mem, user);
      if (!canModerateCircle(circle, mem, user)) throw new ApiError(403, 'forbidden');

      const status = String(url.searchParams.get('status') || 'open').trim();
      const { offset, limit } = pageParams(url, 30, 100);
      const where = ['r.circle_id = ?'];
      const params = [circle.id];
      if (status && status !== 'all' && ['open', 'resolved', 'dismissed'].includes(status)) {
        where.push('r.status = ?');
        params.push(status);
      }
      const whereSql = where.join(' AND ');
      const total = db.prepare(`SELECT COUNT(*) AS c FROM circle_reports r WHERE ${whereSql}`).get(...params).c;
      const rows = db
        .prepare(
          `SELECT r.*,
             ru.username AS reporter_username, ru.display_name AS reporter_display_name,
             hu.username AS handler_username, hu.display_name AS handler_display_name
           FROM circle_reports r
           JOIN users ru ON ru.id = r.reporter_id
           LEFT JOIN users hu ON hu.id = r.handled_by
           WHERE ${whereSql}
           ORDER BY r.created_at DESC
           LIMIT ? OFFSET ?`,
        )
        .all(...params, limit, offset);

      const clearedNotifications =
        method === 'GET' && (status === 'open' || status === 'all')
          ? markUserNotificationsRead(db, user.id, {
              circleId: circle.id,
              types: ['new_report'],
            }).marked
          : 0;

      send(200, {
        reports: rows.map((r) => ({
          id: r.id,
          circleId: r.circle_id,
          targetType: r.target_type,
          targetId: r.target_id,
          reason: r.reason,
          detail: r.detail,
          status: r.status,
          resolutionNote: r.resolution_note,
          reporter: {
            id: r.reporter_id,
            username: r.reporter_username,
            displayName: r.reporter_display_name || r.reporter_username,
          },
          handler: r.handler_username
            ? { username: r.handler_username, displayName: r.handler_display_name || r.handler_username }
            : null,
          createdAt: r.created_at,
          handledAt: r.handled_at,
        })),
        total,
        offset,
        limit,
        clearedNotifications,
      });
      return true;
    }
  }

  const reportPatchMatch = /^\/api\/circles\/([^/]+)\/reports\/([^/]+)$/.exec(path);
  if (reportPatchMatch && method === 'PATCH') {
    const user = auth.requireMember(req);
    const slug = decodeURIComponent(reportPatchMatch[1]).toLowerCase();
    const repId = decodeURIComponent(reportPatchMatch[2]);
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);
    if (!canModerateCircle(circle, mem, user)) throw new ApiError(403, 'forbidden');

    rateLimit(req, 'profile');
    const body = await readJsonBody(req, 4096);
    fields(body, ['status', 'resolutionNote'], ['status']);
    if (!['resolved', 'dismissed'].includes(body.status)) invalid();
    const resolutionNote =
      body.resolutionNote !== undefined ? text(body.resolutionNote, 400, { allowEmpty: true }) : '';

    const report = db.prepare('SELECT * FROM circle_reports WHERE id = ? AND circle_id = ?').get(repId, circle.id);
    if (!report) throw new ApiError(404, 'report_not_found');

    const nowIso = new Date().toISOString();
    db.prepare(
      'UPDATE circle_reports SET status = ?, handled_by = ?, resolution_note = ?, handled_at = ? WHERE id = ?',
    ).run(body.status, user.id, resolutionNote, nowIso, report.id);

    writeCircleModLog(db, {
      circleId: circle.id,
      actorId: user.id,
      action: `report_${body.status}`,
      targetType: report.target_type,
      targetId: report.target_id,
      reason: resolutionNote,
      meta: { reportId: report.id },
    });

    resolveCircleModNotifications(db, circle.id, 'reports', user.id);

    dispatchCircleNotification(db, notify, {
      recipientId: report.reporter_id,
      actorId: user.id,
      type: 'report_resolved',
      circleId: circle.id,
      title: `你在「${circle.name}」提交的举报已处理`,
      excerpt: resolutionNote || body.status,
      linkUrl: `/f/${encodeURIComponent(circle.slug)}`,
    });

    send(200, { ok: true, status: body.status });
    return true;
  }

  // ── 11. GET /api/circles/:slug/mod-logs ──
  const modLogsMatch = /^\/api\/circles\/([^/]+)\/mod-logs$/.exec(path);
  if (modLogsMatch && (method === 'GET' || method === 'HEAD')) {
    const user = auth.requireMember(req);
    const slug = decodeURIComponent(modLogsMatch[1]).toLowerCase();
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);
    if (!canModerateCircle(circle, mem, user)) throw new ApiError(403, 'forbidden');

    const { offset, limit } = pageParams(url, 30, 100);
    const total = db.prepare('SELECT COUNT(*) AS c FROM circle_mod_logs WHERE circle_id = ?').get(circle.id).c;
    const rows = db
      .prepare(
        `SELECT l.*, u.username AS actor_username, u.display_name AS actor_display_name
         FROM circle_mod_logs l
         LEFT JOIN users u ON u.id = l.actor_id
         WHERE l.circle_id = ?
         ORDER BY l.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(circle.id, limit, offset);

    send(200, {
      logs: rows.map((l) => ({
        id: l.id,
        action: l.action,
        targetType: l.target_type,
        targetId: l.target_id,
        reason: l.reason,
        meta: (() => {
          try {
            return JSON.parse(l.meta_json || '{}');
          } catch {
            return {};
          }
        })(),
        actor: l.actor_username
          ? { username: l.actor_username, displayName: l.actor_display_name || l.actor_username }
          : { username: 'system', displayName: 'System' },
        createdAt: l.created_at,
      })),
      total,
      offset,
      limit,
    });
    return true;
  }

  // ── 11b. POST /api/circles/:slug/watch — Lightweight board watch & new-thread bell toggle ──
  const boardWatchMatch = /^\/api\/circles\/([^/]+)\/watch$/.exec(path);
  if (boardWatchMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const slug = decodeURIComponent(boardWatchMatch[1]).toLowerCase();
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);

    rateLimit(req, 'profile');
    let body = {};
    try {
      body = await readJsonBody(req, 2048);
    } catch {
      body = {};
    }
    if (body && typeof body === 'object' && Object.keys(body).length > 0) {
      fields(body, ['notifyNewThread'], []);
    }
    const hasNotifyToggle = body && typeof body === 'object' && body.notifyNewThread !== undefined;

    const existing = db
      .prepare('SELECT notify_new_thread FROM forum_board_watches WHERE circle_id = ? AND user_id = ?')
      .get(circle.id, user.id);
    const nowIso = new Date().toISOString();
    let isWatching = false;
    let notifyNewThread = false;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (hasNotifyToggle) {
        const nextNotify = body.notifyNewThread ? 1 : 0;
        if (existing) {
          db.prepare('UPDATE forum_board_watches SET notify_new_thread = ? WHERE circle_id = ? AND user_id = ?').run(
            nextNotify,
            circle.id,
            user.id,
          );
        } else {
          db.prepare(
            'INSERT OR IGNORE INTO forum_board_watches (circle_id, user_id, notify_new_thread, created_at) VALUES (?, ?, ?, ?)',
          ).run(circle.id, user.id, nextNotify, nowIso);
        }
        isWatching = true;
        notifyNewThread = Boolean(nextNotify);
      } else if (existing) {
        db.prepare('DELETE FROM forum_board_watches WHERE circle_id = ? AND user_id = ?').run(circle.id, user.id);
        isWatching = false;
        notifyNewThread = false;
      } else {
        db.prepare(
          'INSERT OR IGNORE INTO forum_board_watches (circle_id, user_id, notify_new_thread, created_at) VALUES (?, ?, 0, ?)',
        ).run(circle.id, user.id, nowIso);
        isWatching = true;
        notifyNewThread = false;
      }
      const watcherCount = recomputeBoardWatcherCount(db, circle.id);
      db.exec('COMMIT');
      send(200, { ok: true, isWatching, notifyNewThread, watcherCount });
      return true;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // ── 12. GET & POST /api/circles/:slug/threads ──
  const threadsListMatch = /^\/api\/circles\/([^/]+)\/threads$/.exec(path);
  if (threadsListMatch) {
    const slug = decodeURIComponent(threadsListMatch[1]).toLowerCase();
    const circle = db.prepare('SELECT * FROM circles WHERE slug = ?').get(slug);

    if (method === 'GET' || method === 'HEAD') {
      const viewer = auth.currentMember(req);
      const mem = viewer && circle ? getMembership(db, circle.id, viewer.id) : null;
      assertCanReadThreads(circle, mem, viewer);

      const isMod = canModerateCircle(circle, mem, viewer);
      const isSiteMod = Boolean(viewer && isSiteModerator(viewer));
      const kind = String(url.searchParams.get('kind') || '').trim();
      const filter = String(url.searchParams.get('filter') || 'all').trim().toLowerCase();
      const tagParam = String(url.searchParams.get('tag') || '')
        .trim()
        .replace(/^#+/, '')
        .toLowerCase()
        .slice(0, 24);
      const sort = String(url.searchParams.get('sort') || 'latest').trim().toLowerCase();
      const statusParam = String(url.searchParams.get('status') || 'published').trim();
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
      const { page, pageSize, offset, limit } = resolveForumPagination(url, 20, 50);

      const effectiveStatus =
        isMod && ['published', 'pending_review', 'hidden'].includes(statusParam)
          ? statusParam
          : 'published';
      const includeCrossBoardGlobalPins =
        effectiveStatus === 'published' &&
        filter === 'all' &&
        sort !== 'essence' &&
        !kind &&
        !tagParam &&
        !q;

      const where = [];
      const params = [];
      if (includeCrossBoardGlobalPins) {
        if (!viewer) {
          where.push("(t.circle_id = ? OR (t.global_pinned = 1 AND c.status = 'active' AND c.visibility = 'public'))");
          params.push(circle.id);
        } else if (isSiteMod) {
          where.push("(t.circle_id = ? OR (t.global_pinned = 1 AND c.status = 'active'))");
          params.push(circle.id);
        } else {
          where.push(
            "(t.circle_id = ? OR (t.global_pinned = 1 AND c.status = 'active' AND (c.visibility = 'public' OR EXISTS (SELECT 1 FROM circle_members cm_gp WHERE cm_gp.circle_id = c.id AND cm_gp.user_id = ? AND cm_gp.status IN ('active', 'muted'))) AND NOT EXISTS (SELECT 1 FROM circle_members cmb_gp WHERE cmb_gp.circle_id = c.id AND cmb_gp.user_id = ? AND cmb_gp.status = 'banned')))",
          );
          params.push(circle.id, viewer.id, viewer.id);
        }
      } else {
        where.push('t.circle_id = ?');
        params.push(circle.id);
      }
      where.push('t.status = ?');
      params.push(effectiveStatus);
      if (kind && THREAD_KINDS.has(kind)) {
        where.push('t.kind = ?');
        params.push(kind);
      }
      if (filter === 'essence' || sort === 'essence') {
        where.push('(t.is_essence = 1 OR t.featured = 1)');
      } else if (filter === 'unanswered') {
        where.push('t.reply_count = 0');
      }
      if (tagParam) {
        where.push('EXISTS (SELECT 1 FROM circle_thread_tags tt WHERE tt.thread_id = t.id AND tt.tag = ?)');
        params.push(tagParam);
      }
      if (q) {
        const cond = buildThreadSearchCondition(q, params);
        if (cond) where.push(cond);
      }

      const orderSql =
        sort === 'popular' || sort === 'hot'
          ? "ORDER BY t.global_pinned DESC, COALESCE(t.global_pinned_at, '') DESC, t.pinned DESC, (t.reaction_count * 2 + t.reply_count) DESC, t.created_at DESC"
          : sort === 'replies'
            ? "ORDER BY t.global_pinned DESC, COALESCE(t.global_pinned_at, '') DESC, t.pinned DESC, t.reply_count DESC, COALESCE(t.last_reply_at, t.created_at) DESC"
            : sort === 'newest'
              ? "ORDER BY t.global_pinned DESC, COALESCE(t.global_pinned_at, '') DESC, t.pinned DESC, t.created_at DESC"
              : "ORDER BY t.global_pinned DESC, COALESCE(t.global_pinned_at, '') DESC, t.pinned DESC, COALESCE(t.last_reply_at, t.created_at) DESC, t.created_at DESC";

      const whereSql = where.join(' AND ');
      const total = db
        .prepare(
          `SELECT COUNT(*) AS c
           FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id
           WHERE ${whereSql}`,
        )
        .get(...params).c;
      const rows = db
        .prepare(
          `SELECT t.*,
             c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color,
             u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
             u.avatar_url AS author_avatar_url, u.role AS author_role,
             cm_au.role AS author_circle_role,
             lu.username AS last_reply_username, lu.display_name AS last_reply_display_name
           FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id
           JOIN users u ON u.id = t.author_id
           LEFT JOIN circle_members cm_au ON cm_au.circle_id = t.circle_id AND cm_au.user_id = t.author_id
           LEFT JOIN users lu ON lu.id = t.last_reply_user_id
           WHERE ${whereSql}
           ${orderSql}
           LIMIT ? OFFSET ?`,
        )
        .all(...params, limit, offset);

      const ids = rows.map((r) => r.id);
      const { countsMap, mineMap } = getReactionsMap(db, 'thread', ids, viewer?.id ?? null);
      const widgetSummaryMap = getThreadWidgetSummaries(db, rows, viewer?.id ?? null);
      const participantsMap = getThreadParticipantsMap(db, rows);
      const { readsMap, bookmarkedSet, watchMap } = getThreadViewerMetaMap(db, rows, viewer?.id ?? null);

      const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
      send(200, {
        threads: rows.map((r) => ({
          ...formatThreadRow(r, {
            reactions: countsMap.get(r.id),
            myReactions: mineMap.get(r.id) || [],
            db,
            widgetSummary: widgetSummaryMap.get(r.id) || null,
            participants: participantsMap.get(r.id) || [],
            readState: viewer ? buildThreadReadState(r, readsMap.get(r.id)) : undefined,
            bookmarked: viewer ? bookmarkedSet.has(r.id) : false,
            watching: viewer ? watchMap.get(r.id) === 'watching' : false,
            watchLevel: viewer ? watchMap.get(r.id) || 'normal' : 'normal',
          }),
          excerpt: deriveExcerpt(r.content_md || '', 160),
        })),
        total,
        page,
        pageSize,
        totalPages,
        offset,
        limit,
        hasMore: offset + rows.length < total,
      });
      return true;
    }

    if (method === 'POST') {
      const user = auth.requireMember(req);
      const mem = circle ? getMembership(db, circle.id, user.id) : null;
      assertCanWriteInCircle(circle, mem, user);

      const isMod = canModerateCircle(circle, mem, user);
      if (!circle.allow_member_threads && !isMod) {
        throw new ApiError(403, 'posting_restricted');
      }

      rateLimit(req, 'submit');
      const body = await readJsonBody(req, 65536);
      fields(
        body,
        [
          'title',
          'contentMd',
          'kind',
          'tags',
          'images',
          'requestId',
          'poll',
          'resource',
          'event',
          'debate',
          'bountyAmount',
          'unlockPrice',
          'lockedContentMd',
        ],
        ['title'],
      );

      const { circles: cfg } = getCirclesConfig(db);
      const ecoCfg = getEconomySettings(db);
      const threadTypesCfg = normalizeThreadTypesConfig(cfg.threadTypes);
      const kind = body.kind ?? 'discussion';
      if (!THREAD_KINDS.has(kind)) invalid();
      if (!threadTypesCfg.enabledKinds.includes(kind)) {
        throw new ApiError(403, 'thread_kind_disabled');
      }
      if (kind === 'announcement' && !isMod) {
        throw new ApiError(403, 'announcement_forbidden');
      }

      const isStructuredKind = kind === 'poll' || kind === 'resource' || kind === 'event' || kind === 'debate';
      const title = text(body.title, 160, { min: 2 });
      const contentMd = rawText(body.contentMd ?? '', 20000, { allowEmpty: isStructuredKind });
      const images = normalizeImagesInput(body.images, 9);
      const requestId = body.requestId ? text(body.requestId, 80) : null;
      const widgetNormalized = normalizeThreadPayloadByKind(kind, body, threadTypesCfg);

      const bountyAmount = body.bountyAmount !== undefined && body.bountyAmount !== null && body.bountyAmount !== ''
        ? Math.round(Number(body.bountyAmount))
        : 0;
      if (bountyAmount < 0 || !Number.isFinite(bountyAmount)) invalid('invalid_bounty_amount');
      if (bountyAmount > 0 && kind !== 'question') {
        throw new ApiError(400, 'bounty_question_only');
      }

      const unlockPrice = body.unlockPrice !== undefined && body.unlockPrice !== null && body.unlockPrice !== ''
        ? Math.round(Number(body.unlockPrice))
        : 0;
      const lockedContentMd =
        typeof body.lockedContentMd === 'string' ? rawText(body.lockedContentMd, 20000, { allowEmpty: true }) : '';
      if (unlockPrice < 0 || !Number.isFinite(unlockPrice)) invalid('invalid_unlock_price');
      if (unlockPrice > 0) {
        if (!ecoCfg.enabled || !ecoCfg.sinks.resourceUnlockEnabled) {
          throw new ApiError(403, 'resource_unlock_disabled');
        }
        if (unlockPrice < ecoCfg.sinks.resourceUnlockMin || unlockPrice > ecoCfg.sinks.resourceUnlockMax) {
          throw new ApiError(400, 'invalid_unlock_price', {
            min: ecoCfg.sinks.resourceUnlockMin,
            max: ecoCfg.sinks.resourceUnlockMax,
          });
        }
        if (!lockedContentMd.trim()) {
          throw new ApiError(400, 'locked_content_required');
        }
      }

      // Idempotency check
      if (requestId) {
        const prev = db
          .prepare("SELECT target_id FROM circle_submissions WHERE request_id = ? AND user_id = ? AND action = 'thread'")
          .get(requestId, user.id);
        if (prev) {
          const existingThread = db
            .prepare(
              `SELECT t.*, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
                 u.avatar_url AS author_avatar_url, u.role AS author_role
               FROM circle_threads t JOIN users u ON u.id = t.author_id WHERE t.id = ?`,
            )
            .get(prev.target_id);
          if (existingThread) {
            const widgetDetail = getThreadWidgetDetail(db, existingThread, user, { isMod });
            send(200, { thread: formatThreadRow(existingThread, { db, widgetDetail }), duplicate: true });
            return true;
          }
        }
      }

      const enabledWords = db.prepare('SELECT text, enabled FROM words WHERE enabled = 1').all();
      const matched = computeWordMatches(
        [title, contentMd, lockedContentMd, ...widgetNormalized.filterTexts],
        enabledWords,
      );
      let status = 'published';
      if (matched.length > 0 && !isSiteAdmin(user)) {
        if (cfg.wordFilterAction === 'review') {
          status = 'pending_review';
        } else {
          throw new ApiError(400, 'content_blocked', { matched });
        }
      }

      // IDOR ownership verification on all uploaded media (both structured images & markdown inline uploads)
      const allUrls = [
        ...images.map((i) => i.url),
        ...extractUploadUrlsFromMarkdown(contentMd),
        ...(lockedContentMd ? extractUploadUrlsFromMarkdown(lockedContentMd) : []),
      ];
      const mediaRows = verifyAndCollectMediaIds(db, { user, urls: allUrls });

      const contentHtml = contentMd.trim() ? renderThreadMarkdown(contentMd) : '';
      const lockedContentHtml = unlockPrice > 0 && lockedContentMd.trim() ? renderThreadMarkdown(lockedContentMd) : '';
      const id = randomUUID();
      const nowIso = new Date().toISOString();
      const metaJson = JSON.stringify(widgetNormalized.meta);
      const payloadHash = sha256Hex(`${circle.id}:${kind}:${title}:${contentMd}:${metaJson}:${unlockPrice}`);

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(
          `INSERT INTO circle_threads (
            id, circle_id, author_id, kind, title, content_md, content_html, images_json, meta_json,
            unlock_price, locked_content_md, locked_content_html,
            status, pinned, locked, featured, last_floor_num, reply_count, reaction_count, view_count,
            last_reply_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 1, 0, 0, 0, ?, ?, ?)`,
        ).run(
          id,
          circle.id,
          user.id,
          kind,
          title,
          contentMd,
          contentHtml,
          JSON.stringify(images),
          metaJson,
          unlockPrice,
          unlockPrice > 0 ? lockedContentMd : '',
          lockedContentHtml,
          status,
          nowIso,
          nowIso,
          nowIso,
        );
        if (body.tags !== undefined) {
          syncThreadTags(db, id, body.tags, nowIso);
        }
        db.prepare(
          "INSERT OR IGNORE INTO circle_thread_watches (user_id, thread_id, level, created_at) VALUES (?, ?, 'watching', ?)",
        ).run(user.id, id, nowIso);
        db.prepare(
          'INSERT OR REPLACE INTO circle_thread_reads (user_id, thread_id, last_read_floor, last_read_reply_id, last_read_at) VALUES (?, ?, 1, NULL, ?)',
        ).run(user.id, id, nowIso);
        if (bountyAmount > 0) {
          lockThreadBounty(db, { userId: user.id, threadId: id, threadTitle: title, amount: bountyAmount });
        }
        if (widgetNormalized.pollOptions) {
          syncPollOptions(db, id, widgetNormalized.pollOptions, nowIso);
        }
        syncTargetAttachments(db, {
          circleId: circle.id,
          targetType: 'thread',
          targetId: id,
          mediaRows,
          uploaderId: user.id,
        });
        if (requestId) {
          db.prepare(
            "INSERT OR IGNORE INTO circle_submissions (request_id, user_id, action, payload_hash, target_id, created_at) VALUES (?, ?, 'thread', ?, ?, ?)",
          ).run(requestId, user.id, payloadHash, id, nowIso);
        }
        if (status === 'published') {
          recomputeCircleCounts(db, circle.id);
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      let coinReward = null;
      let aiTrigger = null;
      if (status === 'published') {
        const shortThreadUrl = `/t/${encodeURIComponent(id)}`;
        coinReward = awardAction(db, notify, {
          userId: user.id,
          kind: 'circle_thread',
          refType: 'thread',
          refId: id,
          textLength: [...contentMd.trim()].length,
          circleId: circle.id,
          threadId: id,
          note: `在「${circle.name}」发布主题《${title.slice(0, 32)}》`,
          linkUrl: shortThreadUrl,
        });
        const notifiedOnThread = new Set([user.id]);
        const mentions = extractMentions(contentMd, 5);
        for (const handle of mentions) {
          if (handle.toLowerCase() === AI_HANDLE) continue;
          const mentioned = db
            .prepare("SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND status = 'active' AND COALESCE(is_ai, 0) = 0")
            .get(handle);
          if (mentioned && !notifiedOnThread.has(mentioned.id)) {
            notifiedOnThread.add(mentioned.id);
            dispatchCircleNotification(db, notify, {
              recipientId: mentioned.id,
              actorId: user.id,
              type: 'mention',
              circleId: circle.id,
              threadId: id,
              title: `${user.display_name || user.username} 在「${title}」中提到了你`,
              excerpt: contentMd.slice(0, 140),
              linkUrl: shortThreadUrl,
            });
          }
        }
        // Notify board followers who explicitly opted into new-thread alerts (in-app only)
        const boardWatchers = db
          .prepare('SELECT user_id FROM forum_board_watches WHERE circle_id = ? AND notify_new_thread = 1')
          .all(circle.id);
        for (const bw of boardWatchers) {
          if (!bw.user_id || notifiedOnThread.has(bw.user_id)) continue;
          notifiedOnThread.add(bw.user_id);
          dispatchCircleNotification(db, notify, {
            recipientId: bw.user_id,
            actorId: user.id,
            type: 'board_watch_thread',
            circleId: circle.id,
            threadId: id,
            title: `板块「${circle.name}」有新主题：${title}`,
            excerpt: contentMd.slice(0, 140),
            linkUrl: shortThreadUrl,
            skipEmail: true,
          });
        }
        aiTrigger = enqueueAiInvocation(db, {
          notify,
          encryptionSecret: config.encryptionSecret,
          scene: 'circle_thread',
          triggerUser: user,
          circleId: circle.id,
          threadId: id,
          sourceId: id,
          sourceText: contentMd,
          linkUrl: shortThreadUrl,
          uploadsDir: config.uploadsDir,
          fetchImpl: config.aiFetch || globalThis.fetch,
        });
      } else if (status === 'pending_review') {
        notifyCircleModerators(db, notify, {
          circleId: circle.id,
          actorId: user.id,
          type: 'pending_review',
          threadId: id,
          title: `板块「${circle.name}」有新主题待审核：${title}`,
          excerpt: contentMd.slice(0, 140),
          linkUrl: `/f/${encodeURIComponent(circle.slug)}/mod`,
          includeSiteMods: true,
        });
      }

      const row = db
        .prepare(
          `SELECT t.*, c.slug AS circle_slug, c.name AS circle_name,
             u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
             u.avatar_url AS author_avatar_url, u.role AS author_role
           FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id
           JOIN users u ON u.id = t.author_id
           WHERE t.id = ?`,
        )
        .get(id);

      const widgetDetail = getThreadWidgetDetail(db, row, user, { isMod });
      const widgetSummary = getThreadWidgetSummaries(db, [row], user.id).get(row.id) || null;
      send(status === 'pending_review' ? 202 : 201, {
        thread: formatThreadRow(row, { db, widgetDetail, widgetSummary, isUnlocked: true, includeTips: true }),
        pendingReview: status === 'pending_review',
        ...(coinReward?.awarded ? { coinReward } : {}),
        ...(aiTrigger ? { aiTrigger } : {}),
      });
      return true;
    }
  }

  // ── 13. GET / PATCH / DELETE /api/threads/:id ──
  const threadMatch = /^\/api\/threads\/([^/]+)$/.exec(path);
  if (threadMatch) {
    const threadId = decodeURIComponent(threadMatch[1]);
    const threadRow = db
      .prepare(
        `SELECT t.*, c.slug AS circle_slug, c.name AS circle_name,
           u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
           u.avatar_url AS author_avatar_url, u.role AS author_role,
           cm_au.role AS author_circle_role
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         JOIN users u ON u.id = t.author_id
         LEFT JOIN circle_members cm_au ON cm_au.circle_id = t.circle_id AND cm_au.user_id = t.author_id
         WHERE t.id = ?`,
      )
      .get(threadId);
    if (!threadRow) throw new ApiError(404, 'thread_not_found');

    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    if (!circle) throw new ApiError(404, 'circle_not_found');

    if (method === 'GET' || method === 'HEAD') {
      const viewer = auth.currentMember(req);
      const mem = viewer ? getMembership(db, circle.id, viewer.id) : null;
      assertCanReadThreads(circle, mem, viewer);

      const isMod = canModerateCircle(circle, mem, viewer);
      if (threadRow.status !== 'published' && !isMod && threadRow.author_id !== viewer?.id) {
        throw new ApiError(404, 'thread_not_found');
      }

      // Deduplicated view counter
      if (method === 'GET' && threadRow.status === 'published') {
        const viewKey = `thread:${threadId}:${ip}`;
        const now = Date.now();
        const prev = viewDedupe.get(viewKey) || 0;
        if (now - prev > 10 * 60 * 1000) {
          viewDedupe.set(viewKey, now);
          db.prepare('UPDATE circle_threads SET view_count = view_count + 1 WHERE id = ?').run(threadId);
          threadRow.view_count = Number(threadRow.view_count || 0) + 1;
        }
      }

      const rawSort = String(url.searchParams.get('sort') || 'asc').trim().toLowerCase();
      const replySort = ['asc', 'desc', 'top'].includes(rawSort) ? rawSort : 'asc';
      const onlyAuthor = url.searchParams.get('onlyAuthor') === '1' || url.searchParams.get('onlyAuthor') === 'true';
      const locateFloorRaw = url.searchParams.get('locateFloor');
      const locateFloor = locateFloorRaw ? Math.max(1, Math.round(Number(locateFloorRaw) || 0)) : 0;

      let { page, pageSize, offset, limit } = resolveForumPagination(url, 20, 50);
      let locatedFloor = null;
      if (locateFloor > 0) {
        const loc = resolveReplyFloorLocation(db, {
          threadId,
          locateFloor,
          sort: replySort,
          onlyAuthor,
          authorId: threadRow.author_id,
          acceptedReplyId: threadRow.accepted_reply_id || '',
          pageSize,
        });
        page = loc.page;
        offset = loc.offset;
        locatedFloor = loc.targetFloor;
      }

      // Top-level replies: published OR deleted-with-published-children (preserves 2-level skeleton)
      const topFilterParts = [
        "r.thread_id = ? AND r.parent_id IS NULL AND (r.status = 'published' OR (r.status = 'deleted' AND EXISTS (SELECT 1 FROM circle_replies c WHERE c.parent_id = r.id AND c.status = 'published')))",
      ];
      const topFilterParams = [threadId];
      if (onlyAuthor) {
        topFilterParts.push('r.author_id = ?');
        topFilterParams.push(threadRow.author_id);
      }
      const topFilter = topFilterParts.join(' AND ');
      const totalTop = db.prepare(`SELECT COUNT(*) AS c FROM circle_replies r WHERE ${topFilter}`).get(...topFilterParams).c;
      const acceptedId = threadRow.accepted_reply_id || '';
      const replyOrderSql = buildReplyOrderClause(replySort, acceptedId);
      const orderBind =
        replySort === 'top' || (replySort === 'asc' && acceptedId) ? [acceptedId] : [];
      const topRows = db
        .prepare(
          `SELECT r.*, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
             u.avatar_url AS author_avatar_url, u.role AS author_role,
             cm_au.role AS author_circle_role
           FROM circle_replies r
           JOIN users u ON u.id = r.author_id
           LEFT JOIN circle_members cm_au ON cm_au.circle_id = r.circle_id AND cm_au.user_id = r.author_id
           WHERE ${topFilter}
           ${replyOrderSql}
           LIMIT ? OFFSET ?`,
        )
        .all(...topFilterParams, ...orderBind, limit, offset);

      const allReplyIds = topRows.map((r) => r.id);
      const childrenByParent = new Map();
      const childrenCountByParent = new Map();

      for (const top of topRows) {
        const cnt = db
          .prepare("SELECT COUNT(*) AS c FROM circle_replies WHERE parent_id = ? AND status = 'published'")
          .get(top.id).c;
        childrenCountByParent.set(top.id, cnt);
        if (cnt > 0) {
          const kids = db
            .prepare(
              `SELECT r.*, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
                 u.avatar_url AS author_avatar_url, u.role AS author_role,
                 cm_au.role AS author_circle_role
               FROM circle_replies r
               JOIN users u ON u.id = r.author_id
               LEFT JOIN circle_members cm_au ON cm_au.circle_id = r.circle_id AND cm_au.user_id = r.author_id
               WHERE r.parent_id = ? AND r.status = 'published'
               ORDER BY r.created_at ASC
               LIMIT 3`,
            )
            .all(top.id);
          childrenByParent.set(top.id, kids);
          for (const k of kids) allReplyIds.push(k.id);
        } else {
          childrenByParent.set(top.id, []);
        }
      }

      const threadReact = getReactionsMap(db, 'thread', [threadRow.id], viewer?.id ?? null);
      const replyReact = getReactionsMap(db, 'reply', allReplyIds, viewer?.id ?? null);

      const mentionHandles = collectMentionHandlesFromHtml(threadRow.content_html);
      const replyAuthorIds = [];
      for (const top of topRows) {
        replyAuthorIds.push(top.author_id);
        if (top.status !== 'deleted') collectMentionHandlesFromHtml(top.body_html, mentionHandles);
        for (const k of childrenByParent.get(top.id) || []) {
          replyAuthorIds.push(k.author_id);
          if (k.status !== 'deleted') collectMentionHandlesFromHtml(k.body_html, mentionHandles);
        }
      }
      const mentionUsers = mentionHandles.size > 0 ? lookupMentionUsers(db, mentionHandles) : null;
      const widgetDetail = getThreadWidgetDetail(db, threadRow, viewer, { isMod });
      const debateStancesMap =
        threadRow.kind === 'debate' ? getDebateAuthorStancesMap(db, threadRow.id, replyAuthorIds) : null;

      const replyTipMap = new Map();
      if (allReplyIds.length > 0) {
        const tipRows = db
          .prepare(
            `SELECT ref_id, COUNT(*) AS count, COALESCE(SUM(ABS(delta)), 0) AS totalAmount
             FROM coin_ledger
             WHERE kind = 'tip_sent' AND ref_type = 'reply' AND ref_id IN (${allReplyIds.map(() => '?').join(',')})
             GROUP BY ref_id`,
          )
          .all(...allReplyIds);
        for (const tr of tipRows) {
          replyTipMap.set(tr.ref_id, { count: Number(tr.count || 0), totalAmount: Number(tr.totalAmount || 0) });
        }
      }

      const isUnlocked = Boolean(
        viewer &&
          (threadRow.author_id === viewer.id ||
            isMod ||
            db
              .prepare("SELECT 1 FROM coin_unlocks WHERE target_type = 'thread' AND target_id = ? AND user_id = ?")
              .get(threadRow.id, viewer.id)),
      );

      const replies = topRows.map((top) => {
        const kids = (childrenByParent.get(top.id) || []).map((k) =>
          formatReplyRow(k, {
            reactions: replyReact.countsMap.get(k.id),
            myReactions: replyReact.mineMap.get(k.id) || [],
            db,
            mentionUsers,
            debateStance: debateStancesMap ? debateStancesMap.get(k.author_id) || null : null,
            tipSummary: replyTipMap.get(k.id) || { count: 0, totalAmount: 0 },
          }),
        );
        return formatReplyRow(top, {
          reactions: replyReact.countsMap.get(top.id),
          myReactions: replyReact.mineMap.get(top.id) || [],
          children: kids,
          childrenCount: childrenCountByParent.get(top.id) || 0,
          db,
          mentionUsers,
          debateStance: debateStancesMap ? debateStancesMap.get(top.author_id) || null : null,
          tipSummary: replyTipMap.get(top.id) || { count: 0, totalAmount: 0 },
        });
      });

      const clearedNotifications =
        method === 'GET' && viewer
          ? markUserNotificationsRead(db, viewer.id, { threadId: threadRow.id }).marked
          : 0;

      const canInteract = Boolean(
        viewer &&
          circle.status === 'active' &&
          !threadRow.locked &&
          mem?.status !== 'muted' &&
          mem?.status !== 'banned' &&
          (mem?.status === 'active' || isSiteModerator(viewer) || canNonMemberInteract(circle)),
      );

      const pendingAiInvocations = queryPendingAiInvocations(db, {
        threadId: threadRow.id,
        viewerId: viewer?.id || null,
      });
      const secRow = circle.section_id
        ? db.prepare('SELECT id, slug, name FROM forum_sections WHERE id = ?').get(circle.section_id)
        : null;
      const isWatchingBoard = Boolean(
        viewer &&
          db.prepare('SELECT 1 FROM forum_board_watches WHERE circle_id = ? AND user_id = ?').get(circle.id, viewer.id),
      );
      const bookmarkCount = Number(
        db.prepare('SELECT COUNT(*) AS c FROM circle_thread_bookmarks WHERE thread_id = ?').get(threadRow.id)?.c || 0,
      );
      const watcherCount = Number(
        db
          .prepare("SELECT COUNT(*) AS c FROM circle_thread_watches WHERE thread_id = ? AND level = 'watching'")
          .get(threadRow.id)?.c || 0,
      );
      const viewerMeta = viewer ? getThreadViewerMetaMap(db, [threadRow], viewer.id) : null;
      const readState = viewer
        ? buildThreadReadState(threadRow, viewerMeta?.readsMap.get(threadRow.id))
        : undefined;
      const bookmarked = viewer ? Boolean(viewerMeta?.bookmarkedSet.has(threadRow.id)) : false;
      const watchLevel = viewer ? viewerMeta?.watchMap.get(threadRow.id) || 'normal' : 'normal';
      const watching = watchLevel === 'watching';
      const floorAnchors = getThreadFloorAnchors(db, {
        threadId: threadRow.id,
        onlyAuthor,
        authorId: threadRow.author_id,
      });
      const totalPages = Math.max(1, Math.ceil(totalTop / Math.max(1, pageSize)));

      send(200, {
        thread: formatThreadRow(threadRow, {
          reactions: threadReact.countsMap.get(threadRow.id),
          myReactions: threadReact.mineMap.get(threadRow.id) || [],
          db,
          mentionUsers,
          widgetDetail,
          isUnlocked,
          includeTips: true,
          readState,
          bookmarked,
          watching,
          watchLevel,
          bookmarkCount,
          watcherCount,
        }),
        circle: formatCircleRow(circle, mem, null, {
          isWatching: isWatchingBoard,
          sectionSlug: secRow?.slug || null,
          sectionName: secRow?.name || null,
        }),
        canReply: canInteract,
        canInteract,
        canModerate: isMod,
        canEdit: Boolean(
          viewer &&
            (isMod ||
              (threadRow.author_id === viewer.id &&
                !threadRow.locked &&
                canUserPostInBoard(circle, mem, viewer, isMod))),
        ),
        replies,
        pendingAiInvocations,
        totalReplies: totalTop,
        page,
        pageSize,
        totalPages,
        resolvedPage: page,
        locatedFloor,
        sort: replySort,
        onlyAuthor,
        floorAnchors,
        offset,
        limit,
        hasMore: offset + topRows.length < totalTop,
        clearedNotifications,
      });
      return true;
    }

    if (method === 'PATCH') {
      const user = auth.requireMember(req);
      const mem = getMembership(db, circle.id, user.id);
      assertCanViewCircle(circle, mem, user);
      const isMod = canModerateCircle(circle, mem, user);
      if (!isMod) {
        if (threadRow.author_id !== user.id) throw new ApiError(403, 'forbidden');
        assertCanWriteInCircle(circle, mem, user);
        if (threadRow.locked) throw new ApiError(403, 'thread_locked');
      }

      rateLimit(req, 'profile');
      const body = await readJsonBody(req, 65536);
      fields(
        body,
        ['title', 'contentMd', 'kind', 'tags', 'images', 'poll', 'resource', 'event', 'debate', 'bountyAdd'],
        [],
      );

      const { circles: cfg } = getCirclesConfig(db);
      const threadTypesCfg = normalizeThreadTypesConfig(cfg.threadTypes);
      const nextTitle = body.title !== undefined ? text(body.title, 160, { min: 2 }) : threadRow.title;
      const nextKind = body.kind !== undefined ? body.kind : threadRow.kind;
      if (!THREAD_KINDS.has(nextKind)) invalid();
      if (nextKind !== threadRow.kind && !threadTypesCfg.enabledKinds.includes(nextKind)) {
        throw new ApiError(403, 'thread_kind_disabled');
      }
      if (nextKind === 'announcement' && !isMod) throw new ApiError(403, 'announcement_forbidden');
      const existingBountyAmount = Number(threadRow.bounty_amount || 0);
      const existingBountyStatus = threadRow.bounty_status || 'none';
      const hasLockedOrSettledBounty =
        existingBountyAmount > 0 && (existingBountyStatus === 'open' || existingBountyStatus === 'awarded');
      if (hasLockedOrSettledBounty && nextKind !== 'question') {
        throw new ApiError(409, 'bounty_kind_locked');
      }
      const bountyAdd =
        body.bountyAdd !== undefined && body.bountyAdd !== null && body.bountyAdd !== ''
          ? Math.round(Number(body.bountyAdd))
          : 0;
      if (!Number.isFinite(bountyAdd) || bountyAdd < 0) invalid('invalid_bounty_amount');
      if (bountyAdd > 0) {
        if (nextKind !== 'question') throw new ApiError(400, 'bounty_question_only');
        if (threadRow.author_id !== user.id) throw new ApiError(403, 'forbidden');
        if (threadRow.accepted_reply_id || existingBountyStatus === 'awarded') {
          throw new ApiError(409, 'bounty_already_awarded');
        }
      }
      const isStructuredKind =
        nextKind === 'poll' || nextKind === 'resource' || nextKind === 'event' || nextKind === 'debate';
      const nextContentMd =
        body.contentMd !== undefined
          ? rawText(body.contentMd, 20000, { allowEmpty: isStructuredKind })
          : threadRow.content_md;
      const nextImages =
        body.images !== undefined ? normalizeImagesInput(body.images, 9) : parseJsonArray(threadRow.images_json);

      const widgetUpdate = prepareThreadWidgetUpdate(db, threadRow, nextKind, body, threadTypesCfg);

      const enabledWords = db.prepare('SELECT text, enabled FROM words WHERE enabled = 1').all();
      const matched = computeWordMatches([nextTitle, nextContentMd, ...widgetUpdate.filterTexts], enabledWords);
      if (matched.length > 0 && !isSiteAdmin(user) && cfg.wordFilterAction === 'block') {
        throw new ApiError(400, 'content_blocked', { matched });
      }

      const allUrls = [...nextImages.map((i) => i.url), ...extractUploadUrlsFromMarkdown(nextContentMd)];
      const mediaRows = verifyAndCollectMediaIds(db, {
        user,
        urls: allUrls,
        existingTargetType: 'thread',
        existingTargetId: threadRow.id,
      });

      const nextHtml = nextContentMd.trim() ? renderThreadMarkdown(nextContentMd) : '';
      const nowIso = new Date().toISOString();

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(
          `UPDATE circle_threads
           SET title = ?, content_md = ?, content_html = ?, kind = ?, images_json = ?, meta_json = ?, updated_at = ?
           WHERE id = ?`,
        ).run(
          nextTitle,
          nextContentMd,
          nextHtml,
          nextKind,
          JSON.stringify(nextImages),
          JSON.stringify(widgetUpdate.meta),
          nowIso,
          threadRow.id,
        );
        if (body.tags !== undefined) {
          syncThreadTags(db, threadRow.id, body.tags, nowIso);
        }
        if (widgetUpdate.cleanupKinds.length > 0) {
          cleanupThreadWidgetTables(db, threadRow.id, widgetUpdate.cleanupKinds);
        }
        if (widgetUpdate.syncPoll && widgetUpdate.pollOptions) {
          syncPollOptions(db, threadRow.id, widgetUpdate.pollOptions, nowIso);
        }
        syncTargetAttachments(db, {
          circleId: circle.id,
          targetType: 'thread',
          targetId: threadRow.id,
          mediaRows,
          uploaderId: user.id,
        });
        if (bountyAdd > 0) {
          if (existingBountyAmount === 0 && existingBountyStatus === 'none') {
            lockThreadBounty(db, {
              userId: user.id,
              threadId: threadRow.id,
              threadTitle: nextTitle,
              amount: bountyAdd,
            });
          } else {
            addThreadBounty(db, {
              userId: user.id,
              threadId: threadRow.id,
              addAmount: bountyAdd,
            });
          }
        }
        if (isMod && threadRow.author_id !== user.id) {
          writeCircleModLog(db, {
            circleId: circle.id,
            actorId: user.id,
            action: 'thread_edited',
            targetType: 'thread',
            targetId: threadRow.id,
          });
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const updated = db
        .prepare(
          `SELECT t.*, c.slug AS circle_slug, c.name AS circle_name,
             u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
             u.avatar_url AS author_avatar_url, u.role AS author_role
           FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id
           JOIN users u ON u.id = t.author_id
           WHERE t.id = ?`,
        )
        .get(threadRow.id);
      const widgetDetail = getThreadWidgetDetail(db, updated, user, { isMod });
      send(200, { thread: formatThreadRow(updated, { db, widgetDetail }) });
      return true;
    }

    if (method === 'DELETE') {
      const user = auth.requireMember(req);
      const mem = getMembership(db, circle.id, user.id);
      assertCanViewCircle(circle, mem, user);
      const isMod = canModerateCircle(circle, mem, user);
      if (!isMod) {
        if (threadRow.author_id !== user.id) throw new ApiError(403, 'forbidden');
        if (mem?.status === 'muted') throw new ApiError(403, 'circle_muted');
        if (mem?.status === 'banned') {
          throw new ApiError(circle.visibility === 'private' ? 404 : 403, circle.visibility === 'private' ? 'circle_not_found' : 'circle_banned');
        }
      }

      rateLimit(req, 'profile');
      const nowIso = new Date().toISOString();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare("UPDATE circle_threads SET status = 'deleted', updated_at = ? WHERE id = ?").run(
          nowIso,
          threadRow.id,
        );
        db.prepare("DELETE FROM circle_attachments WHERE target_type = 'thread' AND target_id = ?").run(threadRow.id);
        recomputeCircleCounts(db, circle.id);
        if (isMod && threadRow.author_id !== user.id) {
          writeCircleModLog(db, {
            circleId: circle.id,
            actorId: user.id,
            action: 'thread_deleted',
            targetType: 'thread',
            targetId: threadRow.id,
          });
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      clawbackByRef(db, notify, {
        refType: 'thread',
        refId: threadRow.id,
        reason: isMod && threadRow.author_id !== user.id ? '主题已被版务删除，关联山石奖励已自动回撤' : '删除主题，关联山石奖励已自动回撤',
        notifyUser: isMod && threadRow.author_id !== user.id,
        actorId: user.id,
      });
      refundThreadBounty(db, notify, { threadId: threadRow.id });
      if (isMod && threadRow.author_id && threadRow.author_id !== user.id) {
        dispatchCircleNotification(db, notify, {
          recipientId: threadRow.author_id,
          actorId: user.id,
          type: 'thread_moderated',
          circleId: circle.id,
          threadId: threadRow.id,
          title: `你的主题「${threadRow.title}」已被版务删除`,
          excerpt: `板块「${circle.name}」版务已删除该主题。`,
          linkUrl: `/f/${encodeURIComponent(circle.slug)}`,
          skipCircleVisibilityCheck: true,
        });
      }
      send(200, { ok: true });
      return true;
    }
  }

  // ── 13b. POST /api/threads/:id/read — Monotonic reading progress watermark ──
  const threadReadMatch = /^\/api\/threads\/([^/]+)\/read$/.exec(path);
  if (threadReadMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(threadReadMatch[1]);
    const threadRow = db.prepare('SELECT id, circle_id, last_floor_num, status FROM circle_threads WHERE id = ?').get(threadId);
    if (!threadRow || threadRow.status !== 'published') throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanReadThreads(circle, mem, user);

    const body = await readJsonBody(req, 2048);
    fields(body, ['lastReadFloor', 'lastReadReplyId'], []);
    const maxFloor = Math.max(1, Number(threadRow.last_floor_num || 1));
    const requestedFloor = Math.min(maxFloor, Math.max(1, Math.round(Number(body.lastReadFloor || 1) || 1)));
    const lastReadReplyId = typeof body.lastReadReplyId === 'string' && body.lastReadReplyId.trim()
      ? body.lastReadReplyId.trim().slice(0, 64)
      : null;
    const nowIso = new Date().toISOString();

    const prev = db
      .prepare('SELECT last_read_floor, last_read_reply_id FROM circle_thread_reads WHERE user_id = ? AND thread_id = ?')
      .get(user.id, threadId);
    const nextFloor = Math.max(Number(prev?.last_read_floor || 0), requestedFloor);
    const nextReplyId = nextFloor > Number(prev?.last_read_floor || 0) ? lastReadReplyId : prev?.last_read_reply_id || lastReadReplyId;
    db.prepare(
      `INSERT INTO circle_thread_reads (user_id, thread_id, last_read_floor, last_read_reply_id, last_read_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, thread_id) DO UPDATE SET
         last_read_floor = MAX(circle_thread_reads.last_read_floor, excluded.last_read_floor),
         last_read_reply_id = CASE WHEN excluded.last_read_floor >= circle_thread_reads.last_read_floor THEN COALESCE(excluded.last_read_reply_id, circle_thread_reads.last_read_reply_id) ELSE circle_thread_reads.last_read_reply_id END,
         last_read_at = excluded.last_read_at`,
    ).run(user.id, threadId, nextFloor, nextReplyId, nowIso);

    send(200, {
      ok: true,
      readState: buildThreadReadState(threadRow, { lastReadFloor: nextFloor, lastReadReplyId: nextReplyId, lastReadAt: nowIso }),
    });
    return true;
  }

  // ── 13c. POST /api/threads/:id/bookmark — Toggle thread bookmark ──
  const threadBookmarkMatch = /^\/api\/threads\/([^/]+)\/bookmark$/.exec(path);
  if (threadBookmarkMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(threadBookmarkMatch[1]);
    const threadRow = db.prepare('SELECT id, circle_id, status FROM circle_threads WHERE id = ?').get(threadId);
    if (!threadRow || threadRow.status !== 'published') throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanReadThreads(circle, mem, user);

    rateLimit(req, 'profile');
    const existing = db
      .prepare('SELECT 1 FROM circle_thread_bookmarks WHERE user_id = ? AND thread_id = ?')
      .get(user.id, threadId);
    let bookmarked = false;
    if (existing) {
      db.prepare('DELETE FROM circle_thread_bookmarks WHERE user_id = ? AND thread_id = ?').run(user.id, threadId);
      bookmarked = false;
    } else {
      db.prepare('INSERT OR IGNORE INTO circle_thread_bookmarks (user_id, thread_id, note, created_at) VALUES (?, ?, \'\', ?)').run(
        user.id,
        threadId,
        new Date().toISOString(),
      );
      bookmarked = true;
    }
    const bookmarkCount = Number(
      db.prepare('SELECT COUNT(*) AS c FROM circle_thread_bookmarks WHERE thread_id = ?').get(threadId)?.c || 0,
    );
    send(200, { ok: true, bookmarked, bookmarkCount });
    return true;
  }

  // ── 13d. POST /api/threads/:id/watch — Toggle or set thread watch level ──
  const threadWatchMatch = /^\/api\/threads\/([^/]+)\/watch$/.exec(path);
  if (threadWatchMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(threadWatchMatch[1]);
    const threadRow = db.prepare('SELECT id, circle_id, status FROM circle_threads WHERE id = ?').get(threadId);
    if (!threadRow || threadRow.status !== 'published') throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanReadThreads(circle, mem, user);

    rateLimit(req, 'profile');
    let rawBody = {};
    try {
      rawBody = await readJsonBody(req, 2048);
    } catch {
      rawBody = {};
    }
    const existing = db
      .prepare('SELECT level FROM circle_thread_watches WHERE user_id = ? AND thread_id = ?')
      .get(user.id, threadId);
    let nextLevel = existing?.level === 'watching' ? 'normal' : 'watching';
    if (rawBody && typeof rawBody.level === 'string' && ['watching', 'normal', 'muted'].includes(rawBody.level)) {
      nextLevel = rawBody.level;
    }
    db.prepare(
      `INSERT INTO circle_thread_watches (user_id, thread_id, level, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, thread_id) DO UPDATE SET level = excluded.level`,
    ).run(user.id, threadId, nextLevel, new Date().toISOString());
    const watcherCount = Number(
      db.prepare("SELECT COUNT(*) AS c FROM circle_thread_watches WHERE thread_id = ? AND level = 'watching'").get(threadId)?.c || 0,
    );
    send(200, { ok: true, watching: nextLevel === 'watching', watchLevel: nextLevel, watcherCount });
    return true;
  }

  // ── 14. POST /api/threads/:id/moderate (pin/global_pin/essence/lock/feature/hide/publish/delete/move) ──
  const threadModMatch = /^\/api\/threads\/([^/]+)\/moderate$/.exec(path);
  if (threadModMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(threadModMatch[1]);
    const threadRow = db.prepare('SELECT * FROM circle_threads WHERE id = ?').get(threadId);
    if (!threadRow) throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);
    if (!canModerateCircle(circle, mem, user)) throw new ApiError(403, 'forbidden');

    rateLimit(req, 'profile');
    const body = await readJsonBody(req, 4096);
    fields(body, ['action', 'targetCircleId', 'targetCircleSlug', 'reason'], ['action']);
    if (!MOD_ACTIONS.has(body.action)) invalid();
    if ((body.action === 'global_pin' || body.action === 'global_unpin') && !isSiteModerator(user)) {
      throw new ApiError(403, 'forbidden');
    }
    const reason = body.reason !== undefined ? text(body.reason, 300, { allowEmpty: true }) : '';
    const nowIso = new Date().toISOString();

    if (body.action === 'move') {
      if (!isSiteModerator(user)) throw new ApiError(403, 'forbidden');
      const targetCircle = body.targetCircleId
        ? db.prepare("SELECT * FROM circles WHERE id = ? AND status = 'active'").get(body.targetCircleId)
        : body.targetCircleSlug
          ? db.prepare("SELECT * FROM circles WHERE slug = ? AND status = 'active'").get(String(body.targetCircleSlug).toLowerCase())
          : null;
      if (!targetCircle) throw new ApiError(404, 'target_circle_not_found');
      if (targetCircle.id === circle.id) throw new ApiError(400, 'same_circle');

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('UPDATE circle_threads SET circle_id = ?, pinned = 0, updated_at = ? WHERE id = ?').run(
          targetCircle.id,
          nowIso,
          threadRow.id,
        );
        db.prepare('UPDATE circle_replies SET circle_id = ? WHERE thread_id = ?').run(
          targetCircle.id,
          threadRow.id,
        );
        db.prepare(
          `UPDATE circle_attachments SET circle_id = ?
           WHERE (target_type = 'thread' AND target_id = ?)
              OR (target_type = 'reply' AND target_id IN (SELECT id FROM circle_replies WHERE thread_id = ?))`,
        ).run(targetCircle.id, threadRow.id, threadRow.id);
        db.prepare('UPDATE user_notifications SET circle_id = ? WHERE thread_id = ?').run(
          targetCircle.id,
          threadRow.id,
        );
        recomputeCircleCounts(db, circle.id);
        recomputeCircleCounts(db, targetCircle.id);
        writeCircleModLog(db, {
          circleId: circle.id,
          actorId: user.id,
          action: 'thread_moved_out',
          targetType: 'thread',
          targetId: threadRow.id,
          reason,
          meta: { toCircleId: targetCircle.id, toCircleSlug: targetCircle.slug },
        });
        writeCircleModLog(db, {
          circleId: targetCircle.id,
          actorId: user.id,
          action: 'thread_moved_in',
          targetType: 'thread',
          targetId: threadRow.id,
          reason,
          meta: { fromCircleId: circle.id, fromCircleSlug: circle.slug },
        });
        writeAuditLog(db, {
          user,
          action: 'circle.thread_move',
          targetType: 'thread',
          targetId: threadRow.id,
          detail: { from: circle.slug, to: targetCircle.slug, reason },
          ip,
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_moved',
        circleId: targetCircle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」已迁移至「${targetCircle.name}」`,
        excerpt: reason || `版务已将该主题从板块「${circle.name}」迁移至板块「${targetCircle.name}」。`,
        linkUrl: `/t/${encodeURIComponent(threadRow.id)}`,
        skipCircleVisibilityCheck: true,
      });

      send(200, { ok: true, action: 'move', circleId: targetCircle.id, circleSlug: targetCircle.slug });
      return true;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      switch (body.action) {
        case 'pin':
          db.prepare('UPDATE circle_threads SET pinned = 1, updated_at = ? WHERE id = ?').run(nowIso, threadRow.id);
          break;
        case 'unpin':
          db.prepare('UPDATE circle_threads SET pinned = 0, updated_at = ? WHERE id = ?').run(nowIso, threadRow.id);
          break;
        case 'global_pin':
          db.prepare('UPDATE circle_threads SET global_pinned = 1, global_pinned_at = ?, updated_at = ? WHERE id = ?').run(
            nowIso,
            nowIso,
            threadRow.id,
          );
          break;
        case 'global_unpin':
          db.prepare('UPDATE circle_threads SET global_pinned = 0, global_pinned_at = NULL, updated_at = ? WHERE id = ?').run(
            nowIso,
            threadRow.id,
          );
          break;
        case 'lock':
          db.prepare('UPDATE circle_threads SET locked = 1, updated_at = ? WHERE id = ?').run(nowIso, threadRow.id);
          break;
        case 'unlock':
          db.prepare('UPDATE circle_threads SET locked = 0, updated_at = ? WHERE id = ?').run(nowIso, threadRow.id);
          break;
        case 'feature':
        case 'essence':
          db.prepare(
            'UPDATE circle_threads SET featured = 1, is_essence = 1, essence_at = ?, essence_by = ?, updated_at = ? WHERE id = ?',
          ).run(nowIso, user.id, nowIso, threadRow.id);
          break;
        case 'unfeature':
        case 'unessence':
          db.prepare(
            'UPDATE circle_threads SET featured = 0, is_essence = 0, essence_at = NULL, essence_by = NULL, updated_at = ? WHERE id = ?',
          ).run(nowIso, threadRow.id);
          break;
        case 'hide':
          db.prepare("UPDATE circle_threads SET status = 'hidden', updated_at = ? WHERE id = ?").run(nowIso, threadRow.id);
          recomputeCircleCounts(db, circle.id);
          break;
        case 'publish':
          db.prepare("UPDATE circle_threads SET status = 'published', updated_at = ? WHERE id = ?").run(nowIso, threadRow.id);
          recomputeCircleCounts(db, circle.id);
          break;
        case 'delete':
          db.prepare("UPDATE circle_threads SET status = 'deleted', updated_at = ? WHERE id = ?").run(nowIso, threadRow.id);
          db.prepare("DELETE FROM circle_attachments WHERE target_type = 'thread' AND target_id = ?").run(threadRow.id);
          recomputeCircleCounts(db, circle.id);
          break;
      }
      writeCircleModLog(db, {
        circleId: circle.id,
        actorId: user.id,
        action: `thread_${body.action}`,
        targetType: 'thread',
        targetId: threadRow.id,
        reason,
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const wasEssence = Boolean(threadRow.is_essence || threadRow.featured);
    const wasPinned = Boolean(threadRow.pinned);
    const wasGlobalPinned = Boolean(threadRow.global_pinned);
    const wasLocked = Boolean(threadRow.locked);
    const shortThreadUrl = `/t/${encodeURIComponent(threadRow.id)}`;
    if (body.action === 'pin' && !wasPinned) {
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_pinned',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」已被板块置顶`,
        excerpt: reason || `板块「${circle.name}」版务已将你的主题置顶展示。`,
        linkUrl: shortThreadUrl,
      });
    } else if (body.action === 'unpin' && wasPinned) {
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_pinned',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」已取消板块置顶`,
        excerpt: reason || `板块「${circle.name}」版务已取消该主题的置顶状态。`,
        linkUrl: shortThreadUrl,
      });
    } else if (body.action === 'global_pin' && !wasGlobalPinned) {
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_pinned',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」已被全站置顶`,
        excerpt: reason || '站务已将你的主题设为全站置顶推荐。',
        linkUrl: shortThreadUrl,
      });
    } else if (body.action === 'global_unpin' && wasGlobalPinned) {
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_pinned',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」已取消全站置顶`,
        excerpt: reason || '站务已取消该主题的全站置顶状态。',
        linkUrl: shortThreadUrl,
      });
    } else if (body.action === 'lock' && !wasLocked) {
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_locked',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」已被版务锁定`,
        excerpt: reason || `板块「${circle.name}」版务已锁定该主题，当前暂不允许新增回复。`,
        linkUrl: shortThreadUrl,
      });
    } else if (body.action === 'unlock' && wasLocked) {
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_locked',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」已解除锁定`,
        excerpt: reason || `板块「${circle.name}」版务已恢复该主题的回复讨论权限。`,
        linkUrl: shortThreadUrl,
      });
    } else if ((body.action === 'feature' || body.action === 'essence') && !wasEssence) {
      awardAction(db, notify, {
        userId: threadRow.author_id,
        kind: 'thread_featured',
        refType: 'thread',
        refId: threadRow.id,
        counterpartyId: user.id,
        circleId: circle.id,
        threadId: threadRow.id,
        idempotencyKey: `thread_featured:${threadRow.id}`,
        note: `主题《${threadRow.title.slice(0, 32)}》获评论坛精华`,
        linkUrl: shortThreadUrl,
      });
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_essence',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」被设为精华帖`,
        excerpt: reason || `板块「${circle.name}」版务将你的主题设为精华帖`,
        linkUrl: shortThreadUrl,
      });
    } else if ((body.action === 'unfeature' || body.action === 'unessence') && wasEssence) {
      clawbackByRef(db, notify, {
        refType: 'thread',
        refId: threadRow.id,
        kinds: ['thread_featured'],
        reason: '主题已取消精华，精华山石奖励自动回撤',
        actorId: user.id,
      });
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_moderated',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」已取消精华`,
        excerpt: reason || `板块「${circle.name}」版务取消了该主题的精华标识。`,
        linkUrl: shortThreadUrl,
      });
    } else if (body.action === 'publish' && threadRow.status !== 'published') {
      awardAction(db, notify, {
        userId: threadRow.author_id,
        kind: 'circle_thread',
        refType: 'thread',
        refId: threadRow.id,
        textLength: [...String(threadRow.content_md || '').trim()].length,
        circleId: circle.id,
        threadId: threadRow.id,
        note: `主题《${threadRow.title.slice(0, 32)}》审核通过发布`,
        linkUrl: shortThreadUrl,
      });
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_moderated',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的主题「${threadRow.title}」已审核通过并恢复公开`,
        excerpt: reason || `板块「${circle.name}」版务已通过并公开发布你的主题。`,
        linkUrl: shortThreadUrl,
      });
      const threadAuthor = db.prepare('SELECT * FROM users WHERE id = ?').get(threadRow.author_id);
      if (threadAuthor) {
        enqueueAiInvocation(db, {
          notify,
          encryptionSecret: config.encryptionSecret,
          scene: 'circle_thread',
          triggerUser: threadAuthor,
          circleId: circle.id,
          threadId: threadRow.id,
          sourceId: threadRow.id,
          sourceText: String(threadRow.content_md || ''),
          linkUrl: shortThreadUrl,
          uploadsDir: config.uploadsDir,
          fetchImpl: config.aiFetch || globalThis.fetch,
        });
      }
    } else if (body.action === 'hide' || body.action === 'delete') {
      clawbackByRef(db, notify, {
        refType: 'thread',
        refId: threadRow.id,
        reason: body.action === 'delete' ? '主题已被版务删除，关联山石奖励已自动回撤' : '主题已被版务隐藏，关联山石奖励已自动回撤',
        notifyUser: threadRow.author_id !== user.id,
        actorId: user.id,
      });
      refundThreadBounty(db, notify, {
        threadId: threadRow.id,
        reason: body.action === 'delete' ? '问答帖已被版务删除，未结算悬赏已退回' : '问答帖已被版务隐藏，未结算悬赏已退回',
      });
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_moderated',
        circleId: circle.id,
        threadId: threadRow.id,
        title:
          body.action === 'delete'
            ? `你的主题「${threadRow.title}」已被版务删除`
            : `你的主题「${threadRow.title}」已被版务隐藏`,
        excerpt: reason || `板块「${circle.name}」版务已对该主题执行${body.action === 'delete' ? '删除' : '隐藏'}处理。`,
        linkUrl: `/f/${encodeURIComponent(circle.slug)}`,
        skipCircleVisibilityCheck: true,
      });
    }

    send(200, { ok: true, action: body.action });
    return true;
  }

  // ── 15. POST /api/threads/:id/accept-reply ──
  const acceptMatch = /^\/api\/threads\/([^/]+)\/accept-reply$/.exec(path);
  if (acceptMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(acceptMatch[1]);
    const threadRow = db.prepare('SELECT * FROM circle_threads WHERE id = ?').get(threadId);
    if (!threadRow) throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);
    const isMod = canModerateCircle(circle, mem, user);
    if (!isMod) {
      if (threadRow.author_id !== user.id) throw new ApiError(403, 'forbidden');
      assertCanWriteInCircle(circle, mem, user);
    }
    if (threadRow.kind !== 'question') throw new ApiError(400, 'not_a_question_thread');

    rateLimit(req, 'profile');
    const body = await readJsonBody(req, 4096);
    fields(body, ['replyId'], ['replyId']);

    if (body.replyId === null || body.replyId === '') {
      db.prepare('UPDATE circle_threads SET accepted_reply_id = NULL, updated_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        threadRow.id,
      );
      send(200, { ok: true, acceptedReplyId: null });
      return true;
    }

    const reply = db
      .prepare("SELECT * FROM circle_replies WHERE id = ? AND thread_id = ? AND parent_id IS NULL AND status = 'published'")
      .get(String(body.replyId), threadRow.id);
    if (!reply) throw new ApiError(400, 'invalid_accepted_reply');

    db.prepare('UPDATE circle_threads SET accepted_reply_id = ?, updated_at = ? WHERE id = ?').run(
      reply.id,
      new Date().toISOString(),
      threadRow.id,
    );

    let qaCoinReward = null;
    let bountySettled = null;
    if (reply.author_id && reply.author_id !== threadRow.author_id) {
      qaCoinReward = awardAction(db, notify, {
        userId: reply.author_id,
        kind: 'qa_accepted',
        refType: 'thread',
        refId: threadRow.id,
        counterpartyId: user.id,
        circleId: circle.id,
        threadId: threadRow.id,
        replyId: reply.id,
        idempotencyKey: `qa_accepted:${threadRow.id}`,
        note: `在《${threadRow.title.slice(0, 32)}》的回复被采纳为最佳答案`,
        linkUrl: `/t/${encodeURIComponent(threadRow.id)}#reply-${encodeURIComponent(reply.id)}`,
      });
      bountySettled = awardThreadBounty(db, notify, {
        threadId: threadRow.id,
        winnerId: reply.author_id,
        replyId: reply.id,
        actorId: user.id,
      });
    }

    dispatchCircleNotification(db, notify, {
      recipientId: reply.author_id,
      actorId: user.id,
      type: 'thread_accepted',
      circleId: circle.id,
      threadId: threadRow.id,
      replyId: reply.id,
      title: `你在「${threadRow.title}」中的回复被采纳为最佳答案`,
      excerpt: reply.body_md.slice(0, 140),
      linkUrl: `/t/${encodeURIComponent(threadRow.id)}`,
    });

    send(200, {
      ok: true,
      acceptedReplyId: reply.id,
      ...(qaCoinReward?.awarded ? { qaCoinReward } : {}),
      ...(bountySettled?.awarded ? { bountySettled } : {}),
    });
    return true;
  }

  // ── 15f. Thread Economy Actions: bump / highlight / bounty/add / unlock ──
  const threadBumpMatch = /^\/api\/threads\/([^/]+)\/bump$/.exec(path);
  if (threadBumpMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(threadBumpMatch[1]);
    const input = await readJsonBody(req, 2048);
    fields(input, ['useVoucher', 'bypassCooldown'], []);
    const result = bumpThread(db, {
      userId: user.id,
      userRole: user.role,
      threadId,
      useVoucher: input.useVoucher !== false,
      bypassCooldown: Boolean(input.bypassCooldown),
    });
    const bumpedThread = db.prepare('SELECT id, circle_id, author_id, title FROM circle_threads WHERE id = ?').get(threadId);
    if (bumpedThread?.author_id && bumpedThread.author_id !== user.id) {
      dispatchCircleNotification(db, notify, {
        recipientId: bumpedThread.author_id,
        actorId: user.id,
        type: 'thread_boosted',
        circleId: bumpedThread.circle_id,
        threadId: bumpedThread.id,
        title: `${user.display_name || user.username} 为你的主题「${bumpedThread.title}」执行了擦亮顶帖`,
        excerpt: '你的主题活跃排序已刷新至板块前列。',
        linkUrl: `/t/${encodeURIComponent(bumpedThread.id)}`,
        skipEmail: true,
      });
    }
    send(200, result);
    return true;
  }

  const threadHighlightMatch = /^\/api\/threads\/([^/]+)\/highlight$/.exec(path);
  if (threadHighlightMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(threadHighlightMatch[1]);
    const input = await readJsonBody(req, 2048);
    fields(input, ['useVoucher', 'cardKey'], []);
    const result = highlightThread(db, {
      userId: user.id,
      userRole: user.role,
      threadId,
      useVoucher: input.useVoucher !== false,
      cardKey: typeof input.cardKey === 'string' ? input.cardKey.trim() : '',
    });
    const hlThread = db.prepare('SELECT id, circle_id, author_id, title FROM circle_threads WHERE id = ?').get(threadId);
    if (hlThread?.author_id && hlThread.author_id !== user.id) {
      const styleLabelZh =
        result.highlightStyle === 'emerald'
          ? '翡翠青岚高亮'
          : result.highlightStyle === 'gold'
            ? '鎏金尊耀高亮'
            : result.highlightStyle === 'aurora'
              ? '极光流彩高亮'
              : '朱砂高亮';
      dispatchCircleNotification(db, notify, {
        recipientId: hlThread.author_id,
        actorId: user.id,
        type: 'thread_boosted',
        circleId: hlThread.circle_id,
        threadId: hlThread.id,
        title: `${user.display_name || user.username} 为你的主题「${hlThread.title}」点亮了${styleLabelZh}`,
        excerpt: `高亮展示时长 +${result.durationHours || 24} 小时。`,
        linkUrl: `/t/${encodeURIComponent(hlThread.id)}`,
        skipEmail: true,
      });
    }
    send(200, result);
    return true;
  }

  const threadBountyAddMatch = /^\/api\/threads\/([^/]+)\/bounty\/add$/.exec(path);
  if (threadBountyAddMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(threadBountyAddMatch[1]);
    const input = await readJsonBody(req, 4096);
    fields(input, ['amount'], ['amount']);
    const result = addThreadBounty(db, { userId: user.id, threadId, addAmount: Number(input.amount) });
    send(200, result);
    return true;
  }

  const threadUnlockMatch = /^\/api\/threads\/([^/]+)\/unlock$/.exec(path);
  if (threadUnlockMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(threadUnlockMatch[1]);
    const input = await readJsonBody(req, 2048);
    fields(input, [], []);
    const result = unlockPaidResource(db, notify, { userId: user.id, userRole: user.role, threadId });
    send(200, result);
    return true;
  }

  // ── 15b. POST /api/threads/:id/poll/vote ──
  const pollVoteMatch = /^\/api\/threads\/([^/]+)\/poll\/vote$/.exec(path);
  if (pollVoteMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(pollVoteMatch[1]);
    const threadRow = db.prepare("SELECT * FROM circle_threads WHERE id = ? AND status = 'published'").get(threadId);
    if (!threadRow) throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanReactInCircle(circle, mem, user);
    const isMod = canModerateCircle(circle, mem, user);

    rateLimit(req, 'like');
    const body = await readJsonBody(req, 4096);
    fields(body, ['optionIds'], ['optionIds']);
    const poll = castPollVote(db, { threadRow, user, optionIds: body.optionIds, isMod });
    send(200, { ok: true, poll });
    return true;
  }

  // ── 15c. POST /api/threads/:id/poll/close ──
  const pollCloseMatch = /^\/api\/threads\/([^/]+)\/poll\/close$/.exec(path);
  if (pollCloseMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(pollCloseMatch[1]);
    const threadRow = db.prepare("SELECT * FROM circle_threads WHERE id = ? AND status = 'published'").get(threadId);
    if (!threadRow) throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);
    const isMod = canModerateCircle(circle, mem, user);

    rateLimit(req, 'profile');
    const poll = closePollEarly(db, { threadRow, user, isMod });
    if (isMod && threadRow.author_id !== user.id) {
      writeCircleModLog(db, {
        circleId: circle.id,
        actorId: user.id,
        action: 'poll_closed',
        targetType: 'thread',
        targetId: threadRow.id,
      });
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'thread_moderated',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `你的投票主题「${threadRow.title}」已被版务提前结束投票`,
        excerpt: `板块「${circle.name}」版务已提前截止该主题的投票统计。`,
        linkUrl: `/t/${encodeURIComponent(threadRow.id)}`,
      });
    }
    send(200, { ok: true, poll });
    return true;
  }

  // ── 15c-2. GET /api/threads/:id/event.ics (and /api/circles/threads/:id/event.ics) ──
  const eventIcsMatch = /^\/api\/(?:circles\/)?threads\/([^/]+)\/event\.ics$/.exec(path);
  if (eventIcsMatch && (method === 'GET' || method === 'HEAD')) {
    const threadId = decodeURIComponent(eventIcsMatch[1]).trim();
    const viewer = auth.currentMember(req);
    const th = db
      .prepare(
        `SELECT t.id, t.circle_id, t.title, t.kind, t.content_md, t.meta_json, t.status, t.created_at,
                c.slug AS board_slug, c.name AS board_name, c.visibility, c.status AS board_status
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         WHERE t.id = ? AND t.status = 'published' AND c.status != 'deleted'`,
      )
      .get(threadId);
    if (!th || th.kind !== 'event') throw new ApiError(404, 'not_found');
    const mem = viewer ? getMembership(db, th.circle_id, viewer.id) : null;
    assertCanReadThreads({ visibility: th.visibility, status: th.board_status }, mem, viewer);

    let meta = {};
    try {
      meta = JSON.parse(th.meta_json || '{}') || {};
    } catch {
      meta = {};
    }
    const ev = meta?.event;
    if (!ev?.startsAt) throw new ApiError(404, 'event_not_found');

    const toIcsUtc = (isoStr) => {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return null;
      return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    };
    const startDt = toIcsUtc(ev.startsAt);
    if (!startDt) throw new ApiError(400, 'invalid_event_time');
    const endDate = ev.endsAt ? new Date(ev.endsAt) : new Date(Date.parse(ev.startsAt) + 2 * 60 * 60 * 1000);
    const endDt = toIcsUtc(endDate.toISOString()) || startDt;
    const stampDt = toIcsUtc(new Date().toISOString());
    const escIcs = (s) =>
      String(s || '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');

    const baseUrl = String(config.siteUrl || 'https://example.com').replace(/\/+$/, '');
    const threadUrl = `${baseUrl}/t/${encodeURIComponent(th.id)}`;
    const plainDesc = String(th.content_md || '').replace(/[#>*_`~]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600);
    const icsLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Shanse//Shanse Community Forum//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:event-${th.id}@shanse.local`,
      `DTSTAMP:${stampDt}`,
      `DTSTART:${startDt}`,
      `DTEND:${endDt}`,
      `SUMMARY:${escIcs(th.title)}`,
      `DESCRIPTION:${escIcs(`${plainDesc}${ev.meetingUrl ? `\n${ev.meetingUrl}` : ''}\n${threadUrl}`)}`,
      ...(ev.location ? [`LOCATION:${escIcs(ev.location)}`] : []),
      `URL:${threadUrl}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ];
    const body = `${icsLines.join('\r\n')}\r\n`;
    const buf = Buffer.from(body, 'utf8');
    ctx.res.writeHead(200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Length': String(buf.length),
      'Content-Disposition': `attachment; filename="wwwss-event-${th.id.replace(/[^a-zA-Z0-9_-]/g, '')}.ics"`,
      'Cache-Control': 'public, max-age=120',
    });
    ctx.res.end(method === 'HEAD' ? undefined : buf);
    return true;
  }

  // ── 15d. POST /api/threads/:id/event/rsvp ──
  const eventRsvpMatch = /^\/api\/threads\/([^/]+)\/event\/rsvp$/.exec(path);
  if (eventRsvpMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(eventRsvpMatch[1]);
    const threadRow = db.prepare("SELECT * FROM circle_threads WHERE id = ? AND status = 'published'").get(threadId);
    if (!threadRow) throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanReactInCircle(circle, mem, user);

    rateLimit(req, 'like');
    const body = await readJsonBody(req, 4096);
    fields(body, ['status', 'note'], ['status']);
    const event = updateEventRsvp(db, { threadRow, user, status: body.status, note: body.note });
    if (body.status === 'going' && threadRow.author_id && threadRow.author_id !== user.id) {
      dispatchCircleNotification(db, notify, {
        recipientId: threadRow.author_id,
        actorId: user.id,
        type: 'event_rsvp',
        circleId: circle.id,
        threadId: threadRow.id,
        title: `${user.display_name || user.username} 报名参加了你的活动「${threadRow.title}」`,
        excerpt: typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 140) : '已确认参加活动（RSVP）。',
        linkUrl: `/t/${encodeURIComponent(threadRow.id)}`,
        skipEmail: true,
        dedupeWindowMs: 24 * 60 * 60 * 1000,
      });
    }
    send(200, { ok: true, event });
    return true;
  }

  // ── 15e. POST /api/threads/:id/debate/stance ──
  const debateStanceMatch = /^\/api\/threads\/([^/]+)\/debate\/stance$/.exec(path);
  if (debateStanceMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(debateStanceMatch[1]);
    const threadRow = db.prepare("SELECT * FROM circle_threads WHERE id = ? AND status = 'published'").get(threadId);
    if (!threadRow) throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanReactInCircle(circle, mem, user);

    rateLimit(req, 'like');
    const body = await readJsonBody(req, 4096);
    fields(body, ['side'], ['side']);
    const { circles: cfg } = getCirclesConfig(db);
    const debate = updateDebateStance(db, {
      threadRow,
      user,
      side: body.side,
      threadTypesCfg: normalizeThreadTypesConfig(cfg.threadTypes),
    });
    send(200, { ok: true, debate });
    return true;
  }

  // ── 16. POST /api/threads/:id/replies ──
  const threadReplyMatch = /^\/api\/threads\/([^/]+)\/replies$/.exec(path);
  if (threadReplyMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const threadId = decodeURIComponent(threadReplyMatch[1]);
    const threadRow = db.prepare('SELECT * FROM circle_threads WHERE id = ?').get(threadId);
    if (!threadRow || threadRow.status !== 'published') throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(threadRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanInteractInCircle(circle, mem, user);
    if (threadRow.locked) throw new ApiError(403, 'thread_locked');

    rateLimit(req, 'submit');
    const body = await readJsonBody(req, 32768);
    fields(body, ['bodyMd', 'replyToId', 'parentId', 'quoteReplyId', 'quoteFloorNum', 'images', 'requestId'], ['bodyMd']);

    const bodyMd = rawText(body.bodyMd, 8000);
    const images = normalizeImagesInput(body.images, 4);
    const requestId = body.requestId ? text(body.requestId, 80) : null;
    const quoteReplyId = typeof body.quoteReplyId === 'string' && body.quoteReplyId.trim()
      ? body.quoteReplyId.trim().slice(0, 64)
      : null;
    const quoteFloorNum =
      body.quoteFloorNum !== undefined && body.quoteFloorNum !== null && Number.isFinite(Number(body.quoteFloorNum))
        ? Math.max(1, Math.round(Number(body.quoteFloorNum)))
        : null;

    if (requestId) {
      const prev = db
        .prepare("SELECT target_id FROM circle_submissions WHERE request_id = ? AND user_id = ? AND action = 'reply'")
        .get(requestId, user.id);
      if (prev) {
        const existingReply = db
          .prepare(
            `SELECT r.*, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
               u.avatar_url AS author_avatar_url, u.role AS author_role
             FROM circle_replies r JOIN users u ON u.id = r.author_id WHERE r.id = ?`,
          )
          .get(prev.target_id);
        if (existingReply) {
          send(200, { reply: formatReplyRow(existingReply), duplicate: true });
          return true;
        }
      }
    }

    // 2-level flattening
    let parentId = null;
    let replyToId = null;
    let replyToName = '';
    let replyToAuthorId = null;
    const rawTarget = body.replyToId || body.parentId || null;
    if (rawTarget) {
      const targetReply = db
        .prepare(
          `SELECT r.*, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name
           FROM circle_replies r
           JOIN users u ON u.id = r.author_id
           WHERE r.id = ? AND r.thread_id = ? AND r.status = 'published'`,
        )
        .get(String(rawTarget), threadRow.id);
      if (!targetReply) throw new ApiError(400, 'invalid_reply_target');
      parentId = targetReply.parent_id || targetReply.id;
      replyToId = targetReply.id;
      replyToName = targetReply.author_display_name || targetReply.author_username;
      replyToAuthorId = targetReply.author_id;
    }

    const { circles: cfg } = getCirclesConfig(db);
    const enabledWords = db.prepare('SELECT text, enabled FROM words WHERE enabled = 1').all();
    const matched = computeWordMatches([bodyMd], enabledWords);
    let status = 'published';
    if (matched.length > 0 && !isSiteAdmin(user)) {
      if (cfg.wordFilterAction === 'review') {
        status = 'pending_review';
      } else {
        throw new ApiError(400, 'content_blocked', { matched });
      }
    }

    const mediaRows = verifyAndCollectMediaIds(db, { user, urls: images.map((i) => i.url) });
    const bodyHtml = renderReplyMarkdown(bodyMd);
    const id = randomUUID();
    const nowIso = new Date().toISOString();
    const payloadHash = sha256Hex(`${threadRow.id}:${parentId || ''}:${bodyMd}`);

    let floorNum = 0;
    let parentFloorNum = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!parentId) {
        const curFloor = Number(
          db.prepare('SELECT COALESCE(last_floor_num, 1) AS f FROM circle_threads WHERE id = ?').get(threadRow.id)?.f || 1,
        );
        floorNum = curFloor + 1;
      } else {
        parentFloorNum = Number(
          db.prepare('SELECT COALESCE(floor_num, 0) AS f FROM circle_replies WHERE id = ?').get(parentId)?.f || 0,
        );
      }
      db.prepare(
        `INSERT INTO circle_replies (
          id, thread_id, circle_id, author_id, parent_id, reply_to_id, reply_to_name,
          floor_num, quote_reply_id, quote_floor_num,
          body_md, body_html, images_json, status, reaction_count, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      ).run(
        id,
        threadRow.id,
        circle.id,
        user.id,
        parentId,
        replyToId,
        replyToName,
        floorNum,
        quoteReplyId,
        quoteFloorNum,
        bodyMd,
        bodyHtml,
        JSON.stringify(images),
        status,
        nowIso,
        nowIso,
      );
      if (floorNum > 0) {
        db.prepare('UPDATE circle_threads SET last_floor_num = MAX(COALESCE(last_floor_num, 1), ?) WHERE id = ?').run(
          floorNum,
          threadRow.id,
        );
      }
      // Auto-advance replier's read watermark & default-watch thread (never overriding explicit mute/normal)
      const watermarkFloor = floorNum > 0 ? floorNum : Math.max(1, parentFloorNum || Number(threadRow.last_floor_num || 1));
      db.prepare(
        `INSERT INTO circle_thread_reads (user_id, thread_id, last_read_floor, last_read_reply_id, last_read_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id, thread_id) DO UPDATE SET
           last_read_floor = MAX(circle_thread_reads.last_read_floor, excluded.last_read_floor),
           last_read_reply_id = excluded.last_read_reply_id,
           last_read_at = excluded.last_read_at`,
      ).run(user.id, threadRow.id, watermarkFloor, id, nowIso);
      db.prepare(
        "INSERT OR IGNORE INTO circle_thread_watches (user_id, thread_id, level, created_at) VALUES (?, ?, 'watching', ?)",
      ).run(user.id, threadRow.id, nowIso);
      syncTargetAttachments(db, {
        circleId: circle.id,
        targetType: 'reply',
        targetId: id,
        mediaRows,
        uploaderId: user.id,
      });
      if (requestId) {
        db.prepare(
          "INSERT OR IGNORE INTO circle_submissions (request_id, user_id, action, payload_hash, target_id, created_at) VALUES (?, ?, 'reply', ?, ?, ?)",
        ).run(requestId, user.id, payloadHash, id, nowIso);
      }
      if (status === 'published') {
        recomputeThreadReplyStats(db, threadRow.id);
        db.prepare('UPDATE circles SET last_activity_at = ? WHERE id = ?').run(nowIso, circle.id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    let coinReward = null;
    const anchorHash = floorNum > 0 ? `#floor-${floorNum}` : `#reply-${encodeURIComponent(id)}`;
    const replyShortLink = `/t/${encodeURIComponent(threadRow.id)}${anchorHash}`;
    if (status === 'published') {
      try {
        getSseHub(db).emitToThread(threadRow.id, 'new_reply', {
          threadId: threadRow.id,
          replyId: id,
          floorNum,
          authorId: user.id,
          authorName: user.display_name,
          createdAt: nowIso,
        });
      } catch {
        /* ignore SSE error */
      }
      const linkUrl = replyShortLink;
      coinReward = awardAction(db, notify, {
        userId: user.id,
        kind: 'circle_reply',
        refType: 'reply',
        refId: id,
        textLength: [...bodyMd.trim()].length,
        meta: { threadId: threadRow.id },
        circleId: circle.id,
        threadId: threadRow.id,
        replyId: id,
        note: `回复主题《${threadRow.title.slice(0, 32)}》`,
        linkUrl,
      });
      if (threadRow.author_id && threadRow.author_id !== user.id) {
        awardAction(db, notify, {
          userId: threadRow.author_id,
          kind: 'reply_received',
          refType: 'reply',
          refId: id,
          counterpartyId: user.id,
          meta: { threadId: threadRow.id },
          circleId: circle.id,
          threadId: threadRow.id,
          replyId: id,
          note: `主题《${threadRow.title.slice(0, 28)}》收到 @${user.username} 回复`,
          linkUrl,
        });
      }
      const notified = new Set([user.id]);
      if (replyToAuthorId && !notified.has(replyToAuthorId)) {
        notified.add(replyToAuthorId);
        dispatchCircleNotification(db, notify, {
          recipientId: replyToAuthorId,
          actorId: user.id,
          type: 'reply_reply',
          circleId: circle.id,
          threadId: threadRow.id,
          replyId: id,
          title: `${user.display_name || user.username} 回复了你在「${threadRow.title}」的评论`,
          excerpt: bodyMd.slice(0, 140),
          linkUrl,
        });
      }
      if (quoteReplyId) {
        const quotedRow = db
          .prepare('SELECT author_id FROM circle_replies WHERE id = ? AND thread_id = ?')
          .get(quoteReplyId, threadRow.id);
        if (quotedRow?.author_id && !notified.has(quotedRow.author_id)) {
          notified.add(quotedRow.author_id);
          dispatchCircleNotification(db, notify, {
            recipientId: quotedRow.author_id,
            actorId: user.id,
            type: 'reply_quoted',
            circleId: circle.id,
            threadId: threadRow.id,
            replyId: id,
            title: `${user.display_name || user.username} 引用了你在「${threadRow.title}」的发言`,
            excerpt: bodyMd.slice(0, 140),
            linkUrl,
          });
        }
      }
      if (threadRow.author_id && !notified.has(threadRow.author_id)) {
        notified.add(threadRow.author_id);
        dispatchCircleNotification(db, notify, {
          recipientId: threadRow.author_id,
          actorId: user.id,
          type: 'thread_reply',
          circleId: circle.id,
          threadId: threadRow.id,
          replyId: id,
          title: `${user.display_name || user.username} 回复了你的帖子「${threadRow.title}」`,
          excerpt: bodyMd.slice(0, 140),
          linkUrl,
        });
      }
      const mentions = extractMentions(bodyMd, 5);
      for (const handle of mentions) {
        if (handle.toLowerCase() === AI_HANDLE) continue;
        const mentioned = db
          .prepare("SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND status = 'active' AND COALESCE(is_ai, 0) = 0")
          .get(handle);
        if (mentioned && !notified.has(mentioned.id)) {
          notified.add(mentioned.id);
          dispatchCircleNotification(db, notify, {
            recipientId: mentioned.id,
            actorId: user.id,
            type: 'mention',
            circleId: circle.id,
            threadId: threadRow.id,
            replyId: id,
            title: `${user.display_name || user.username} 在「${threadRow.title}」中提到了你`,
            excerpt: bodyMd.slice(0, 140),
            linkUrl,
          });
        }
      }
      // Notify thread watchers who haven't been notified yet
      const watchers = db
        .prepare("SELECT user_id FROM circle_thread_watches WHERE thread_id = ? AND level = 'watching'")
        .all(threadRow.id);
      for (const w of watchers) {
        if (!w.user_id || notified.has(w.user_id)) continue;
        notified.add(w.user_id);
        dispatchCircleNotification(db, notify, {
          recipientId: w.user_id,
          actorId: user.id,
          type: 'thread_watch_reply',
          circleId: circle.id,
          threadId: threadRow.id,
          replyId: id,
          title: `${user.display_name || user.username} 在你关注的「${threadRow.title}」发表了新回复`,
          excerpt: bodyMd.slice(0, 140),
          linkUrl,
        });
      }
    } else if (status === 'pending_review') {
      notifyCircleModerators(db, notify, {
        circleId: circle.id,
        actorId: user.id,
        type: 'pending_review',
        threadId: threadRow.id,
        replyId: id,
        title: `主题「${threadRow.title}」有新回复待审核`,
        excerpt: bodyMd.slice(0, 140),
        linkUrl: `/f/${encodeURIComponent(circle.slug)}/mod`,
        includeSiteMods: true,
      });
    }

    const replyLinkUrl = replyShortLink;
    const aiTrigger =
      status === 'published'
        ? enqueueAiInvocation(db, {
            notify,
            encryptionSecret: config.encryptionSecret,
            scene: 'circle_reply',
            triggerUser: user,
            circleId: circle.id,
            threadId: threadRow.id,
            sourceId: id,
            sourceText: bodyMd,
            linkUrl: replyLinkUrl,
            uploadsDir: config.uploadsDir,
            fetchImpl: config.aiFetch || globalThis.fetch,
          })
        : null;

    const row = db
      .prepare(
        `SELECT r.*, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
           u.avatar_url AS author_avatar_url, u.role AS author_role
         FROM circle_replies r JOIN users u ON u.id = r.author_id WHERE r.id = ?`,
      )
      .get(id);

    const debateStance =
      threadRow.kind === 'debate'
        ? getDebateAuthorStancesMap(db, threadRow.id, [user.id]).get(user.id) || null
        : null;

    send(status === 'pending_review' ? 202 : 201, {
      reply: formatReplyRow(
        row,
        parentId ? { db, debateStance } : { children: [], childrenCount: 0, db, debateStance },
      ),
      pendingReview: status === 'pending_review',
      ...(coinReward?.awarded ? { coinReward } : {}),
      ...(aiTrigger ? { aiTrigger } : {}),
    });
    return true;
  }

  // ── 17. GET /api/replies/:id/children & DELETE /api/replies/:id ──
  const replyChildrenMatch = /^\/api\/replies\/([^/]+)\/children$/.exec(path);
  if (replyChildrenMatch && (method === 'GET' || method === 'HEAD')) {
    const replyId = decodeURIComponent(replyChildrenMatch[1]);
    const parent = db.prepare('SELECT * FROM circle_replies WHERE id = ?').get(replyId);
    if (!parent) throw new ApiError(404, 'reply_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(parent.circle_id);
    const parentThread = db.prepare('SELECT id, kind FROM circle_threads WHERE id = ?').get(parent.thread_id);
    const viewer = auth.currentMember(req);
    const mem = viewer && circle ? getMembership(db, circle.id, viewer.id) : null;
    assertCanReadThreads(circle, mem, viewer);

    const { offset, limit } = pageParams(url, 20, 50);
    const total = db
      .prepare("SELECT COUNT(*) AS c FROM circle_replies WHERE parent_id = ? AND status = 'published'")
      .get(replyId).c;
    const rows = db
      .prepare(
        `SELECT r.*, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
           u.avatar_url AS author_avatar_url, u.role AS author_role,
           cm_au.role AS author_circle_role
         FROM circle_replies r
         JOIN users u ON u.id = r.author_id
         LEFT JOIN circle_members cm_au ON cm_au.circle_id = r.circle_id AND cm_au.user_id = r.author_id
         WHERE r.parent_id = ? AND r.status = 'published'
         ORDER BY r.created_at ASC
         LIMIT ? OFFSET ?`,
      )
      .all(replyId, limit, offset);

    const { countsMap, mineMap } = getReactionsMap(
      db,
      'reply',
      rows.map((r) => r.id),
      viewer?.id ?? null,
    );

    const childMentionHandles = new Set();
    for (const r of rows) {
      if (r.status !== 'deleted') collectMentionHandlesFromHtml(r.body_html, childMentionHandles);
    }
    const childMentionUsers = childMentionHandles.size > 0 ? lookupMentionUsers(db, childMentionHandles) : null;
    const childDebateStances =
      parentThread?.kind === 'debate'
        ? getDebateAuthorStancesMap(
            db,
            parentThread.id,
            rows.map((r) => r.author_id),
          )
        : null;

    send(200, {
      replies: rows.map((r) =>
        formatReplyRow(r, {
          reactions: countsMap.get(r.id),
          myReactions: mineMap.get(r.id) || [],
          db,
          mentionUsers: childMentionUsers,
          debateStance: childDebateStances ? childDebateStances.get(r.author_id) || null : null,
        }),
      ),
      total,
      offset,
      limit,
      hasMore: offset + rows.length < total,
    });
    return true;
  }

  const replyDelMatch = /^\/api\/replies\/([^/]+)$/.exec(path);
  if (replyDelMatch && method === 'PATCH') {
    const user = auth.requireMember(req);
    const replyId = decodeURIComponent(replyDelMatch[1]);
    const reply = db.prepare('SELECT * FROM circle_replies WHERE id = ?').get(replyId);
    if (!reply || reply.status !== 'published') throw new ApiError(404, 'reply_not_found');
    const threadRow = db.prepare('SELECT * FROM circle_threads WHERE id = ?').get(reply.thread_id);
    if (!threadRow || threadRow.status !== 'published') throw new ApiError(404, 'thread_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(reply.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);

    const isMod = canModerateCircle(circle, mem, user);
    if (!isMod) {
      if (reply.author_id !== user.id) throw new ApiError(403, 'forbidden');
      if (threadRow.locked) throw new ApiError(403, 'thread_locked');
      if (circle.status !== 'active') throw new ApiError(403, 'circle_archived');
      if (mem?.status === 'muted') throw new ApiError(403, 'circle_muted');
      if (mem?.status === 'banned') {
        throw new ApiError(circle.visibility === 'private' ? 404 : 403, circle.visibility === 'private' ? 'circle_not_found' : 'circle_banned');
      }
    }

    rateLimit(req, 'profile');
    const body = await readJsonBody(req, 32768);
    fields(body, ['bodyMd', 'images'], ['bodyMd']);
    const nextBodyMd = rawText(body.bodyMd, 8000);
    const nextImages = body.images !== undefined ? normalizeImagesInput(body.images, 4) : parseJsonArray(reply.images_json);

    const { circles: cfg } = getCirclesConfig(db);
    const enabledWords = db.prepare('SELECT text, enabled FROM words WHERE enabled = 1').all();
    const matched = computeWordMatches([nextBodyMd], enabledWords);
    if (matched.length > 0 && !isSiteAdmin(user) && cfg.wordFilterAction === 'block') {
      throw new ApiError(400, 'content_blocked', { matched });
    }

    const mediaRows = verifyAndCollectMediaIds(db, {
      user,
      urls: [...nextImages.map((i) => i.url), ...extractUploadUrlsFromMarkdown(nextBodyMd)],
      existingTargetType: 'reply',
      existingTargetId: reply.id,
    });
    const nextBodyHtml = renderReplyMarkdown(nextBodyMd);
    const nowIso = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `UPDATE circle_replies
         SET body_md = ?, body_html = ?, images_json = ?,
             edited_at = ?, edit_count = COALESCE(edit_count, 0) + 1, updated_at = ?
         WHERE id = ?`,
      ).run(nextBodyMd, nextBodyHtml, JSON.stringify(nextImages), nowIso, nowIso, reply.id);
      syncTargetAttachments(db, {
        circleId: circle.id,
        targetType: 'reply',
        targetId: reply.id,
        mediaRows,
        uploaderId: user.id,
      });
      if (isMod && reply.author_id !== user.id) {
        writeCircleModLog(db, {
          circleId: circle.id,
          actorId: user.id,
          action: 'reply_edited',
          targetType: 'reply',
          targetId: reply.id,
        });
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    if (isMod && reply.author_id && reply.author_id !== user.id) {
      dispatchCircleNotification(db, notify, {
        recipientId: reply.author_id,
        actorId: user.id,
        type: 'reply_moderated',
        circleId: circle.id,
        threadId: threadRow.id,
        replyId: reply.id,
        title: `你在「${threadRow.title}」中的回复已被版务编辑修订`,
        excerpt: nextBodyMd.slice(0, 140),
        linkUrl: `/t/${encodeURIComponent(threadRow.id)}#reply-${encodeURIComponent(reply.id)}`,
      });
    }

    const updated = db
      .prepare(
        `SELECT r.*, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
           u.avatar_url AS author_avatar_url, u.role AS author_role,
           cm_au.role AS author_circle_role
         FROM circle_replies r
         JOIN users u ON u.id = r.author_id
         LEFT JOIN circle_members cm_au ON cm_au.circle_id = r.circle_id AND cm_au.user_id = r.author_id
         WHERE r.id = ?`,
      )
      .get(reply.id);
    const { countsMap, mineMap } = getReactionsMap(db, 'reply', [reply.id], user.id);
    send(200, {
      reply: formatReplyRow(updated, {
        reactions: countsMap.get(reply.id),
        myReactions: mineMap.get(reply.id) || [],
        db,
      }),
    });
    return true;
  }

  if (replyDelMatch && method === 'DELETE') {
    const user = auth.requireMember(req);
    const replyId = decodeURIComponent(replyDelMatch[1]);
    const reply = db.prepare('SELECT * FROM circle_replies WHERE id = ?').get(replyId);
    if (!reply) throw new ApiError(404, 'reply_not_found');
    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(reply.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanViewCircle(circle, mem, user);

    const isMod = canModerateCircle(circle, mem, user);
    if (!isMod) {
      if (reply.author_id !== user.id) throw new ApiError(403, 'forbidden');
      if (mem?.status === 'muted') throw new ApiError(403, 'circle_muted');
      if (mem?.status === 'banned') {
        throw new ApiError(circle.visibility === 'private' ? 404 : 403, circle.visibility === 'private' ? 'circle_not_found' : 'circle_banned');
      }
    }

    rateLimit(req, 'profile');
    const nowIso = new Date().toISOString();
    const hasPublishedChildren =
      !reply.parent_id &&
      db
        .prepare("SELECT COUNT(*) AS c FROM circle_replies WHERE parent_id = ? AND status = 'published'")
        .get(reply.id).c > 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      if (hasPublishedChildren) {
        db.prepare(
          "UPDATE circle_replies SET status = 'deleted', body_md = '', body_html = '', images_json = '[]', updated_at = ? WHERE id = ?",
        ).run(nowIso, reply.id);
      } else {
        db.prepare("UPDATE circle_replies SET status = 'deleted', updated_at = ? WHERE id = ?").run(
          nowIso,
          reply.id,
        );
      }
      db.prepare("DELETE FROM circle_attachments WHERE target_type = 'reply' AND target_id = ?").run(reply.id);
      db.prepare(
        'UPDATE circle_threads SET accepted_reply_id = NULL WHERE id = ? AND accepted_reply_id = ?',
      ).run(reply.thread_id, reply.id);
      recomputeThreadReplyStats(db, reply.thread_id);
      if (isMod && reply.author_id !== user.id) {
        writeCircleModLog(db, {
          circleId: circle.id,
          actorId: user.id,
          action: 'reply_deleted',
          targetType: 'reply',
          targetId: reply.id,
        });
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    clawbackByRef(db, notify, {
      refType: 'reply',
      refId: reply.id,
      reason: isMod && reply.author_id !== user.id ? '回复已被版务删除，关联山石奖励已自动回撤' : '删除回复，关联山石奖励已自动回撤',
      notifyUser: isMod && reply.author_id !== user.id,
      actorId: user.id,
    });
    if (isMod && reply.author_id && reply.author_id !== user.id) {
      const parentThread = db.prepare('SELECT title FROM circle_threads WHERE id = ?').get(reply.thread_id);
      dispatchCircleNotification(db, notify, {
        recipientId: reply.author_id,
        actorId: user.id,
        type: 'reply_moderated',
        circleId: circle.id,
        threadId: reply.thread_id,
        replyId: reply.id,
        title: `你在「${parentThread?.title || circle.name}」中的回复已被版务删除`,
        excerpt: String(reply.body_md || '').slice(0, 120),
        linkUrl: `/t/${encodeURIComponent(reply.thread_id)}`,
        skipCircleVisibilityCheck: true,
      });
    }

    send(200, { ok: true, skeletonPreserved: hasPublishedChildren });
    return true;
  }

  // ── 18. POST /api/threads/:id/react & /api/replies/:id/react ──
  const reactMatch = /^\/api\/(threads|replies)\/([^/]+)\/react$/.exec(path);
  if (reactMatch && method === 'POST') {
    const user = auth.requireMember(req);
    const targetType = reactMatch[1] === 'threads' ? 'thread' : 'reply';
    const targetId = decodeURIComponent(reactMatch[2]);

    const targetRow =
      targetType === 'thread'
        ? db.prepare("SELECT id, circle_id, author_id, title, status FROM circle_threads WHERE id = ? AND status = 'published'").get(targetId)
        : db.prepare("SELECT id, circle_id, thread_id, author_id, status FROM circle_replies WHERE id = ? AND status = 'published'").get(targetId);
    if (!targetRow) throw new ApiError(404, 'not_found');

    const circle = db.prepare('SELECT * FROM circles WHERE id = ?').get(targetRow.circle_id);
    const mem = circle ? getMembership(db, circle.id, user.id) : null;
    assertCanReactInCircle(circle, mem, user);

    rateLimit(req, 'like');
    const body = await readJsonBody(req, 2048);
    fields(body, ['kind'], ['kind']);
    if (!REACTION_KINDS.has(body.kind)) invalid();

    let active = false;
    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = db
        .prepare(
          'SELECT 1 FROM circle_reactions WHERE target_type = ? AND target_id = ? AND user_id = ? AND kind = ?',
        )
        .get(targetType, targetId, user.id, body.kind);
      if (existing) {
        db.prepare(
          'DELETE FROM circle_reactions WHERE target_type = ? AND target_id = ? AND user_id = ? AND kind = ?',
        ).run(targetType, targetId, user.id, body.kind);
        active = false;
      } else {
        db.prepare(
          'INSERT INTO circle_reactions (target_type, target_id, user_id, kind, created_at) VALUES (?, ?, ?, ?, ?)',
        ).run(targetType, targetId, user.id, body.kind, new Date().toISOString());
        active = true;
      }
      const total = db
        .prepare('SELECT COUNT(*) AS c FROM circle_reactions WHERE target_type = ? AND target_id = ?')
        .get(targetType, targetId).c;
      if (targetType === 'thread') {
        db.prepare('UPDATE circle_threads SET reaction_count = ? WHERE id = ?').run(total, targetId);
      } else {
        db.prepare('UPDATE circle_replies SET reaction_count = ? WHERE id = ?').run(total, targetId);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    if (targetRow.author_id && targetRow.author_id !== user.id) {
      const reactRefId = `${targetType}:${targetId}:${user.id}:${body.kind}`;
      if (active) {
        const reactLink =
          targetType === 'thread'
            ? `/t/${encodeURIComponent(targetId)}`
            : `/t/${encodeURIComponent(targetRow.thread_id)}#reply-${encodeURIComponent(targetId)}`;
        awardAction(db, notify, {
          userId: targetRow.author_id,
          kind: 'reaction_received',
          refType: 'reaction',
          refId: reactRefId,
          counterpartyId: user.id,
          idempotencyKey: `reaction_received:${reactRefId}`,
          note: `收到 @${user.username} 的社区点赞认可`,
          linkUrl: reactLink,
        });
        const REACTION_LABEL_ZH = { insight: '有启发', spoton: '很精准', useful: '很实用', cheers: '赞一个' };
        const reactLabel = REACTION_LABEL_ZH[body.kind] || '点赞';
        const reactThreadTitle =
          targetType === 'thread'
            ? targetRow.title
            : db.prepare('SELECT title FROM circle_threads WHERE id = ?').get(targetRow.thread_id)?.title || circle.name;
        dispatchCircleNotification(db, notify, {
          recipientId: targetRow.author_id,
          actorId: user.id,
          type: 'content_reaction',
          circleId: circle.id,
          threadId: targetType === 'thread' ? targetRow.id : targetRow.thread_id,
          replyId: targetType === 'reply' ? targetRow.id : null,
          title:
            targetType === 'thread'
              ? `${user.display_name || user.username} 赞了你的主题「${reactThreadTitle}」`
              : `${user.display_name || user.username} 赞了你在「${reactThreadTitle}」的回复`,
          excerpt: `表态：${reactLabel}`,
          linkUrl: reactLink,
          skipEmail: true,
          dedupeWindowMs: 24 * 60 * 60 * 1000,
        });
      } else {
        clawbackByRef(db, notify, {
          refType: 'reaction',
          refId: reactRefId,
          kinds: ['reaction_received'],
          reason: '对方取消点赞，山石奖励自动回撤',
        });
      }
    }

    const { countsMap, mineMap } = getReactionsMap(db, targetType, [targetId], user.id);
    const counts = countsMap.get(targetId) || { insight: 0, spoton: 0, useful: 0, cheers: 0 };
    const total = counts.insight + counts.spoton + counts.useful + counts.cheers;

    send(200, {
      ok: true,
      active,
      kind: body.kind,
      reactions: counts,
      total,
      myReactions: mineMap.get(targetId) || [],
    });
    return true;
  }

  return false;
}
