import { getBizDate, resolveUserLevelState } from './economy-config.mjs';
import { getEconomySettings } from './economy.mjs';
import { getEquippedMedalsMap } from './economy-market.mjs';

export const POST_POLICIES = new Set(['all_members', 'board_members', 'staff_only']);

export function isValidPostPolicy(value) {
  return typeof value === 'string' && POST_POLICIES.has(value);
}

export function resolveEffectivePostPolicy(circle) {
  if (!circle) return 'board_members';
  if (circle.post_policy && POST_POLICIES.has(circle.post_policy)) {
    if (!circle.allow_member_threads && circle.post_policy === 'all_members') {
      return 'staff_only';
    }
    return circle.post_policy;
  }
  if (!circle.allow_member_threads) return 'staff_only';
  return circle.visibility === 'public' ? 'all_members' : 'board_members';
}

export function canUserPostInBoard(circle, membership, user, isMod = false) {
  if (!user || !circle || circle.status !== 'active') return false;
  if (membership?.status === 'banned' || membership?.status === 'muted') return false;
  if (isMod) return true;
  const policy = resolveEffectivePostPolicy(circle);
  if (policy === 'staff_only' || !circle.allow_member_threads) return false;
  if (circle.visibility === 'private' || circle.visibility === 'restricted') {
    return membership?.status === 'active';
  }
  if (policy === 'board_members') {
    return membership?.status === 'active';
  }
  // Open public forum board: any signed-in non-banned, non-muted member can post directly
  return circle.visibility === 'public';
}

/**
 * Normalize free-form forum topic #tags (max 5 tags, 1..24 chars each).
 * Returns { displayTags: string[], entries: Array<{ tag: string, displayTag: string }> }
 */
export function normalizeThreadTags(rawInput, maxCount = 5) {
  let rawList = [];
  if (Array.isArray(rawInput)) {
    rawList = rawInput;
  } else if (typeof rawInput === 'string') {
    rawList = rawInput.split(/[,，\n]/g);
  }
  const seen = new Set();
  const entries = [];
  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const cleaned = item
      .trim()
      .replace(/^#+/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 24);
    if (!cleaned || cleaned.length < 1) continue;
    const norm = cleaned.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    entries.push({ tag: norm, displayTag: cleaned });
    if (entries.length >= maxCount) break;
  }
  return {
    displayTags: entries.map((e) => e.displayTag),
    entries,
  };
}

export function parseTagsJson(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => typeof t === 'string' && t.trim().length > 0)
      .map((t) => t.trim())
      .slice(0, 5);
  } catch {
    return [];
  }
}

export function syncThreadTags(db, threadId, rawTags, nowIso = new Date().toISOString()) {
  const { displayTags, entries } = normalizeThreadTags(rawTags, 5);
  db.prepare('DELETE FROM circle_thread_tags WHERE thread_id = ?').run(threadId);
  if (entries.length > 0) {
    const stmt = db.prepare(
      'INSERT OR IGNORE INTO circle_thread_tags (thread_id, tag, display_tag, created_at) VALUES (?, ?, ?, ?)',
    );
    for (const entry of entries) {
      stmt.run(threadId, entry.tag, entry.displayTag, nowIso);
    }
  }
  db.prepare('UPDATE circle_threads SET tags_json = ? WHERE id = ?').run(JSON.stringify(displayTags), threadId);
  return displayTags;
}

export function recomputeBoardWatcherCount(db, circleId) {
  const cnt = Number(
    db.prepare('SELECT COUNT(*) AS c FROM forum_board_watches WHERE circle_id = ?').get(circleId)?.c || 0,
  );
  db.prepare('UPDATE circles SET watcher_count = ? WHERE id = ?').run(cnt, circleId);
  return cnt;
}

/**
 * Fetch visible forum sections and board tree for sidebar / board switcher.
 */
export function getForumSectionsTree(db, viewer = null, { isSiteMod = false } = {}) {
  const sectionRows = db
    .prepare(
      `SELECT id, slug, name, description, icon_key, accent_color, sort_order, is_collapsed_default
       FROM forum_sections
       ORDER BY sort_order ASC, created_at ASC`,
    )
    .all();

  const boardWhere = ["c.status = 'active'"];
  const boardParams = [];
  if (!viewer) {
    boardWhere.push("c.visibility IN ('public', 'restricted')");
  } else if (!isSiteMod) {
    boardWhere.push(
      `(c.visibility IN ('public', 'restricted') OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')))`,
    );
    boardWhere.push(
      `NOT EXISTS (SELECT 1 FROM circle_members cmb WHERE cmb.circle_id = c.id AND cmb.user_id = ? AND cmb.status = 'banned')`,
    );
    boardParams.push(viewer.id, viewer.id);
  }

  const boardRows = db
    .prepare(
      `SELECT c.*, s.slug AS section_slug, s.name AS section_name
       FROM circles c
       LEFT JOIN forum_sections s ON s.id = c.section_id
       WHERE ${boardWhere.join(' AND ')}
       ORDER BY COALESCE(s.sort_order, 9999) ASC, c.sort_order ASC, c.thread_count DESC, c.slug ASC`,
    )
    .all(...boardParams);

  const watchedSet = new Set();
  const membershipMap = new Map();
  if (viewer && boardRows.length > 0) {
    const watchRows = db
      .prepare('SELECT circle_id FROM forum_board_watches WHERE user_id = ?')
      .all(viewer.id);
    for (const r of watchRows) watchedSet.add(r.circle_id);

    const memRows = db
      .prepare('SELECT circle_id, role, status, muted_until, joined_at FROM circle_members WHERE user_id = ?')
      .all(viewer.id);
    for (const m of memRows) membershipMap.set(m.circle_id, m);
  }

  const boards = boardRows.map((row) => {
    const mem = membershipMap.get(row.id) || null;
    const isBoardMod = Boolean(
      viewer && (isSiteMod || (mem && mem.status === 'active' && (mem.role === 'owner' || mem.role === 'moderator'))),
    );
    const postPolicy = resolveEffectivePostPolicy(row);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      tagline: row.tagline || '',
      avatarUrl: row.avatar_url || '',
      visibility: row.visibility,
      joinMode: row.join_mode,
      sectionId: row.section_id || null,
      sectionSlug: row.section_slug || null,
      sectionName: row.section_name || null,
      sortOrder: Number(row.sort_order || 0),
      accentColor: row.accent_color || '',
      iconKey: row.icon_key || 'hash',
      postPolicy,
      threadCount: Number(row.thread_count || 0),
      memberCount: Number(row.member_count || 0),
      watcherCount: Number(row.watcher_count || 0),
      lastActivityAt: row.last_activity_at || null,
      isWatching: watchedSet.has(row.id),
      canPost: canUserPostInBoard(row, mem, viewer, isBoardMod),
      canModerate: isBoardMod,
    };
  });

  const boardsBySection = new Map();
  const uncategorized = [];
  for (const b of boards) {
    if (b.sectionId) {
      const list = boardsBySection.get(b.sectionId) || [];
      list.push(b);
      boardsBySection.set(b.sectionId, list);
    } else {
      uncategorized.push(b);
    }
  }

  const sections = sectionRows.map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    description: s.description || '',
    iconKey: s.icon_key || 'folder',
    accentColor: s.accent_color || '',
    sortOrder: Number(s.sort_order || 0),
    isCollapsedDefault: Boolean(s.is_collapsed_default),
    boards: boardsBySection.get(s.id) || [],
  }));

  if (uncategorized.length > 0) {
    sections.push({
      id: '__uncategorized__',
      slug: 'other',
      name: '其他板块',
      description: '',
      iconKey: 'folder',
      accentColor: '',
      sortOrder: 9999,
      isCollapsedDefault: false,
      boards: uncategorized,
    });
  }

  return {
    sections: sections.filter((s) => s.boards.length > 0 || isSiteMod),
    boards,
    watchedBoardIds: [...watchedSet],
  };
}

/**
 * Batch-fetch up to 5 active participants per thread (OP first + recent distinct repliers) in 1 query.
 */
export function getThreadParticipantsMap(db, threadRows) {
  const result = new Map();
  if (!Array.isArray(threadRows) || threadRows.length === 0) return result;

  const threadIds = threadRows.map((r) => r.id);
  const placeholders = threadIds.map(() => '?').join(',');

  // Seed with thread authors (always participant #1)
  const authorIds = [...new Set(threadRows.map((r) => r.author_id).filter(Boolean))];
  const authorMetaMap = new Map();
  if (authorIds.length > 0) {
    const aRows = db
      .prepare(
        `SELECT id, uid, username, display_name, avatar_url, avatar_frame, COALESCE(is_ai, 0) AS is_ai
         FROM users WHERE id IN (${authorIds.map(() => '?').join(',')})`,
      )
      .all(...authorIds);
    for (const u of aRows) {
      authorMetaMap.set(u.id, {
        id: u.id,
        uid: u.uid != null ? Number(u.uid) : null,
        username: u.username,
        displayName: u.display_name || u.username,
        avatarUrl: u.avatar_url || '',
        avatarFrame: u.avatar_frame || '',
        isAi: Boolean(u.is_ai),
        role: 'op',
      });
    }
  }

  for (const t of threadRows) {
    const op = authorMetaMap.get(t.author_id);
    result.set(t.id, op ? [op] : []);
  }

  // Recent distinct repliers per thread
  const replyParticipants = db
    .prepare(
      `SELECT r.thread_id, u.id, u.uid, u.username, u.display_name, u.avatar_url, u.avatar_frame,
              COALESCE(u.is_ai, 0) AS is_ai, MAX(r.created_at) AS last_at
       FROM circle_replies r
       JOIN users u ON u.id = r.author_id
       WHERE r.thread_id IN (${placeholders}) AND r.status = 'published'
       GROUP BY r.thread_id, u.id
       ORDER BY r.thread_id ASC, last_at DESC`,
    )
    .all(...threadIds);

  for (const rp of replyParticipants) {
    const list = result.get(rp.thread_id);
    if (!list || list.length >= 5) continue;
    if (list.some((p) => p.id === rp.id)) continue;
    list.push({
      id: rp.id,
      uid: rp.uid != null ? Number(rp.uid) : null,
      username: rp.username,
      displayName: rp.display_name || rp.username,
      avatarUrl: rp.avatar_url || '',
      avatarFrame: rp.avatar_frame || '',
      isAi: Boolean(rp.is_ai),
      role: 'replier',
    });
  }

  return result;
}

/**
 * Batch-fetch viewer's read progress, bookmarks, and watch states for a list of threads.
 */
export function getThreadViewerMetaMap(db, threadRows, userId) {
  const readsMap = new Map();
  const bookmarkedSet = new Set();
  const watchMap = new Map();
  if (!userId || !Array.isArray(threadRows) || threadRows.length === 0) {
    return { readsMap, bookmarkedSet, watchMap };
  }
  const threadIds = threadRows.map((r) => r.id);
  const placeholders = threadIds.map(() => '?').join(',');

  const readRows = db
    .prepare(
      `SELECT thread_id, last_read_floor, last_read_reply_id, last_read_at
       FROM circle_thread_reads
       WHERE user_id = ? AND thread_id IN (${placeholders})`,
    )
    .all(userId, ...threadIds);
  for (const r of readRows) {
    readsMap.set(r.thread_id, {
      lastReadFloor: Number(r.last_read_floor || 1),
      lastReadReplyId: r.last_read_reply_id || null,
      lastReadAt: r.last_read_at,
    });
  }

  const bmRows = db
    .prepare(
      `SELECT thread_id FROM circle_thread_bookmarks WHERE user_id = ? AND thread_id IN (${placeholders})`,
    )
    .all(userId, ...threadIds);
  for (const b of bmRows) bookmarkedSet.add(b.thread_id);

  const wRows = db
    .prepare(
      `SELECT thread_id, level FROM circle_thread_watches WHERE user_id = ? AND thread_id IN (${placeholders})`,
    )
    .all(userId, ...threadIds);
  for (const w of wRows) watchMap.set(w.thread_id, w.level);

  return { readsMap, bookmarkedSet, watchMap };
}

export function buildThreadReadState(threadRow, readEntry) {
  const lastFloorNum = Math.max(1, Number(threadRow.last_floor_num || 1));
  if (!readEntry) {
    return {
      hasRead: false,
      lastReadFloor: 0,
      unreadCount: 0,
      firstUnreadFloor: null,
      lastReadAt: null,
    };
  }
  const lastReadFloor = Math.max(1, Number(readEntry.lastReadFloor || 1));
  const unreadCount = Math.max(0, lastFloorNum - lastReadFloor);
  return {
    hasRead: true,
    lastReadFloor,
    unreadCount,
    firstUnreadFloor: unreadCount > 0 ? Math.min(lastFloorNum, lastReadFloor + 1) : null,
    lastReadAt: readEntry.lastReadAt || null,
  };
}

/**
 * Compute forum-wide live telemetry, hot #tags, and 30-day active contributors.
 */
export function getForumTelemetry(db, viewer = null, { isSiteMod = false } = {}) {
  const ecoCfg = getEconomySettings(db);
  const tz = ecoCfg?.timezone || 'Asia/Shanghai';
  const now = new Date();
  const todayBiz = getBizDate(now.toISOString(), tz);
  const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayBiz = getBizDate(yesterdayDate.toISOString(), tz);
  // Rough UTC boundary window (safe +/- 14h for fast SQLite index scan, then exact bizDate grouping in JS for today/yesterday)
  const since48hIso = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();
  const since30dIso = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  // Build visible circles condition
  const visWhere = ["c.status = 'active'"];
  const visParams = [];
  if (!viewer) {
    visWhere.push("c.visibility = 'public'");
  } else if (!isSiteMod) {
    visWhere.push(
      `(c.visibility = 'public' OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')))`,
    );
    visWhere.push(
      `NOT EXISTS (SELECT 1 FROM circle_members cmb WHERE cmb.circle_id = c.id AND cmb.user_id = ? AND cmb.status = 'banned')`,
    );
    visParams.push(viewer.id, viewer.id);
  }
  const visSql = visWhere.join(' AND ');

  const recentThreads = db
    .prepare(
      `SELECT t.created_at
       FROM circle_threads t
       JOIN circles c ON c.id = t.circle_id
       WHERE t.status = 'published' AND t.created_at >= ? AND ${visSql}`,
    )
    .all(since48hIso, ...visParams);

  let todayThreads = 0;
  let yesterdayThreads = 0;
  for (const r of recentThreads) {
    const bd = getBizDate(r.created_at, tz);
    if (bd === todayBiz) todayThreads += 1;
    else if (bd === yesterdayBiz) yesterdayThreads += 1;
  }

  const recentReplies = db
    .prepare(
      `SELECT r.created_at
       FROM circle_replies r
       JOIN circle_threads t ON t.id = r.thread_id
       JOIN circles c ON c.id = t.circle_id
       WHERE r.status = 'published' AND t.status = 'published' AND r.created_at >= ? AND ${visSql}`,
    )
    .all(since48hIso, ...visParams);
  let todayReplies = 0;
  for (const r of recentReplies) {
    if (getBizDate(r.created_at, tz) === todayBiz) todayReplies += 1;
  }

  const totalThreads = Number(
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM circle_threads t JOIN circles c ON c.id = t.circle_id WHERE t.status = 'published' AND ${visSql}`,
      )
      .get(...visParams)?.c || 0,
  );
  const totalReplies = Number(
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM circle_replies r JOIN circle_threads t ON t.id = r.thread_id JOIN circles c ON c.id = t.circle_id WHERE r.status = 'published' AND t.status = 'published' AND ${visSql}`,
      )
      .get(...visParams)?.c || 0,
  );
  const totalBoards = Number(
    db.prepare(`SELECT COUNT(*) AS c FROM circles c WHERE ${visSql}`).get(...visParams)?.c || 0,
  );
  const totalMembers = Number(
    db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND COALESCE(is_ai, 0) = 0").get()?.c || 0,
  );

  // Hot tags (top 16 across visible threads)
  const hotTags = db
    .prepare(
      `SELECT tt.tag, MIN(tt.display_tag) AS display_tag, COUNT(*) AS cnt
       FROM circle_thread_tags tt
       JOIN circle_threads t ON t.id = tt.thread_id
       JOIN circles c ON c.id = t.circle_id
       WHERE t.status = 'published' AND ${visSql}
       GROUP BY tt.tag
       ORDER BY cnt DESC, MAX(tt.created_at) DESC
       LIMIT 16`,
    )
    .all(...visParams)
    .map((r) => ({
      tag: r.tag,
      displayTag: r.display_tag || r.tag,
      count: Number(r.cnt || 0),
    }));

  // 30-day active contributors (threads * 3 + replies * 1)
  const activeRows = db
    .prepare(
      `SELECT u.id, u.uid, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.role,
              u.coin_earned_total, u.coin_level, u.custom_seal, u.custom_seal_enabled,
              COALESCE(th.tc, 0) AS thread_count,
              COALESCE(rp.rc, 0) AS reply_count,
              (COALESCE(th.tc, 0) * 3 + COALESCE(rp.rc, 0)) AS score
       FROM users u
       LEFT JOIN (
         SELECT t.author_id, COUNT(*) AS tc
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         WHERE t.status = 'published' AND t.created_at >= ? AND ${visSql}
         GROUP BY t.author_id
       ) th ON th.author_id = u.id
       LEFT JOIN (
         SELECT r.author_id, COUNT(*) AS rc
         FROM circle_replies r
         JOIN circle_threads t ON t.id = r.thread_id
         JOIN circles c ON c.id = t.circle_id
         WHERE r.status = 'published' AND t.status = 'published' AND r.created_at >= ? AND ${visSql}
         GROUP BY r.author_id
       ) rp ON rp.author_id = u.id
       WHERE u.status = 'active' AND COALESCE(u.is_ai, 0) = 0
         AND (COALESCE(th.tc, 0) > 0 OR COALESCE(rp.rc, 0) > 0)
       ORDER BY score DESC, thread_count DESC, reply_count DESC
       LIMIT 6`,
    )
    .all(since30dIso, ...visParams, since30dIso, ...visParams);

  const medalsMap = activeRows.length > 0 ? getEquippedMedalsMap(db, activeRows.map((u) => u.id)) : new Map();
  const activeMembers = activeRows.map((u) => {
    const lv = resolveUserLevelState(
      {
        coinLevel: Number(u.coin_level || 1),
        coinEarnedTotal: Number(u.coin_earned_total || 0),
      },
      ecoCfg,
    );
    return {
      id: u.id,
      uid: u.uid != null ? Number(u.uid) : null,
      username: u.username,
      displayName: u.display_name || u.username,
      avatarUrl: u.avatar_url || '',
      avatarFrame: u.avatar_frame || '',
      role: u.role,
      level: lv.level,
      levelTitle: lv.current?.nameZh || `LV.${lv.level}`,
      levelTitleEn: lv.current?.nameEn || `LV.${lv.level}`,
      levelTone: lv.current?.badgeTone || 'stone',
      customSeal: u.custom_seal_enabled && u.custom_seal ? u.custom_seal : '',
      equippedMedals: medalsMap.get(u.id) || [],
      threadCount: Number(u.thread_count || 0),
      replyCount: Number(u.reply_count || 0),
      score: Number(u.score || 0),
    };
  });

  return {
    telemetry: {
      todayThreads,
      yesterdayThreads,
      todayReplies,
      totalThreads,
      totalReplies,
      totalBoards,
      totalMembers,
    },
    hotTags,
    activeMembers,
  };
}

/**
 * Resolve exact 1-based page number for a target floor_num under active sort + onlyAuthor filters.
 */
export function resolveReplyFloorLocation(
  db,
  { threadId, locateFloor, sort = 'asc', onlyAuthor = false, authorId = null, acceptedReplyId = '', pageSize = 20 },
) {
  const target = Math.max(1, Math.round(Number(locateFloor || 0)));
  if (target <= 1) {
    return { page: 1, offset: 0, targetFloor: 1, found: true };
  }

  const whereParts = [
    "r.thread_id = ? AND r.parent_id IS NULL AND (r.status = 'published' OR (r.status = 'deleted' AND EXISTS (SELECT 1 FROM circle_replies c WHERE c.parent_id = r.id AND c.status = 'published')))",
  ];
  const params = [threadId];
  if (onlyAuthor && authorId) {
    whereParts.push('r.author_id = ?');
    params.push(authorId);
  }

  const orderClause = buildReplyOrderClause(sort, acceptedReplyId);
  const orderParams = sort === 'top' || (sort === 'asc' && acceptedReplyId) ? [acceptedReplyId || ''] : [];

  const rows = db
    .prepare(`SELECT r.id, r.floor_num FROM circle_replies r WHERE ${whereParts.join(' AND ')} ${orderClause}`)
    .all(...params, ...orderParams);

  let idx = rows.findIndex((r) => Number(r.floor_num) === target);
  if (idx === -1 && rows.length > 0) {
    // If exact floor was deleted or filtered out, jump to nearest floor >= target (or last)
    idx = rows.findIndex((r) => Number(r.floor_num) >= target);
    if (idx === -1) idx = rows.length - 1;
  }
  if (idx < 0) {
    return { page: 1, offset: 0, targetFloor: target, found: false };
  }
  const page = Math.floor(idx / pageSize) + 1;
  return {
    page,
    offset: (page - 1) * pageSize,
    targetFloor: Number(rows[idx].floor_num || target),
    found: Number(rows[idx].floor_num) === target,
  };
}

export function buildReplyOrderClause(sort = 'asc', acceptedReplyId = '') {
  if (sort === 'desc') {
    return 'ORDER BY r.floor_num DESC, r.created_at DESC';
  }
  if (sort === 'top') {
    return 'ORDER BY CASE WHEN r.id = ? THEN 0 ELSE 1 END, r.reaction_count DESC, r.floor_num ASC';
  }
  // default 'asc': accepted reply pinned first (if any), then chronological by floor_num
  return acceptedReplyId
    ? 'ORDER BY CASE WHEN r.id = ? THEN 0 ELSE 1 END, r.floor_num ASC, r.created_at ASC'
    : 'ORDER BY r.floor_num ASC, r.created_at ASC';
}

export function getThreadFloorAnchors(db, { threadId, onlyAuthor = false, authorId = null }) {
  const whereParts = [
    "r.thread_id = ? AND r.parent_id IS NULL AND (r.status = 'published' OR (r.status = 'deleted' AND EXISTS (SELECT 1 FROM circle_replies c WHERE c.parent_id = r.id AND c.status = 'published')))",
  ];
  const params = [threadId];
  if (onlyAuthor && authorId) {
    whereParts.push('r.author_id = ?');
    params.push(authorId);
  }
  const rows = db
    .prepare(
      `SELECT r.floor_num, r.created_at
       FROM circle_replies r
       WHERE ${whereParts.join(' AND ')}
       ORDER BY r.floor_num ASC`,
    )
    .all(...params);
  return rows.map((r) => ({
    floorNum: Number(r.floor_num || 0),
    createdAt: r.created_at,
  }));
}
