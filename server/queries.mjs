import { createHash } from 'node:crypto';
import { POSITIVE_UID_RE, gravatarAvatarUrl, escapeLike } from './http-utils.mjs';
import {
  deriveExcerpt,
  hydrateMentionsBatch,
  hydrateMentionsInHtml,
  renderArticleMarkdown,
  renderCommentMarkdown,
} from './markdown.mjs';
import { getPublicSiteSettings, getSiteSettings, hasSecretSetting } from './settings.mjs';
import { AI_HANDLE, AI_USER_ID, DEFAULT_AI_SETTINGS } from './ai-config.mjs';
import { queryPendingAiInvocations } from './ai-service.mjs';
import { classifyUidVanity } from './uid.mjs';
import { getEconomySettings, getTargetTipSummary } from './economy.mjs';
import { getEquippedMedalsMap, getUserPublicMedals } from './economy-market.mjs';
import { getBizDate, resolveUserLevelState } from './economy-config.mjs';

function shortPassHash(input) {
  return createHash('sha256').update(String(input || '')).digest('hex').slice(0, 6).toUpperCase();
}

export function resolvePublicEconomyBadge(db, userId, row = null) {
  if (!db) {
    return {
      coinLevel: 1,
      coinLevelInfo: null,
      customSeal: '',
      coinEarnedTotal: 0,
      avatarFrame: '',
      nameStyle: '',
      cardTheme: '',
      sealStyle: '',
      floorStyle: '',
      equippedMedals: [],
    };
  }
  let level = row?.coin_level;
  let earned = row?.coin_earned_total;
  let seal = row?.custom_seal;
  let sealEnabled = row?.custom_seal_enabled;
  let avatarFrame = row?.avatar_frame;
  let nameStyle = row?.name_style;
  let cardTheme = row?.card_theme;
  let sealStyle = row?.seal_style;
  let floorStyle = row?.floor_style;
  if ((level === undefined || avatarFrame === undefined || nameStyle === undefined || floorStyle === undefined) && userId) {
    const u = db
      .prepare(
        'SELECT coin_level, coin_earned_total, custom_seal, custom_seal_enabled, avatar_frame, name_style, card_theme, seal_style, floor_style FROM users WHERE id = ?',
      )
      .get(userId);
    if (u) {
      level = u.coin_level;
      earned = u.coin_earned_total;
      seal = u.custom_seal;
      sealEnabled = u.custom_seal_enabled;
      avatarFrame = u.avatar_frame || '';
      nameStyle = u.name_style || '';
      cardTheme = u.card_theme || '';
      sealStyle = u.seal_style || '';
      floorStyle = u.floor_style || '';
    }
  }
  const ecoCfg = getEconomySettings(db);
  const lv = resolveUserLevelState(
    { coinLevel: Number(level ?? 1), coinEarnedTotal: Number(earned ?? 0), coinBalance: 0 },
    ecoCfg,
  );
  const equippedMedals = userId ? getEquippedMedalsMap(db, [userId]).get(userId) || [] : [];
  return {
    coinLevel: lv.level,
    coinLevelInfo: {
      level: lv.level,
      nameZh: lv.current.nameZh,
      nameEn: lv.current.nameEn,
      badgeTone: lv.current.badgeTone,
    },
    customSeal: sealEnabled && seal ? String(seal) : '',
    coinEarnedTotal: Number(earned ?? 0),
    avatarFrame: avatarFrame || '',
    nameStyle: nameStyle || '',
    cardTheme: cardTheme || '',
    sealStyle: sealStyle || '',
    floorStyle: floorStyle || '',
    equippedMedals,
  };
}

function queryPublicEconomySnapshot(db, user) {
  const ecoCfg = getEconomySettings(db);
  const earned = Math.max(0, Number(user?.coin_earned_total ?? 0));
  const lv = resolveUserLevelState(
    { coinLevel: Number(user?.coin_level ?? 1), coinEarnedTotal: earned, coinBalance: 0 },
    ecoCfg,
  );
  const medals = user?.id ? getUserPublicMedals(db, user.id) : [];
  const totalMedals = (ecoCfg.medals || []).filter((m) => m.enabled !== false).length || medals.length || 127;
  const arcadeRow = user?.id
    ? db
        .prepare(
          `SELECT COUNT(*) AS plays,
                  SUM(CASE WHEN status IN ('won', 'cashed_out') THEN 1 ELSE 0 END) AS wins
           FROM economy_game_sessions
           WHERE user_id = ? AND status != 'active'`,
        )
        .get(user.id)
    : null;
  const checkinRow = user?.id
    ? db
        .prepare(
          'SELECT COUNT(*) AS total_days, COALESCE(MAX(streak_day), 0) AS max_streak FROM coin_checkins WHERE user_id = ?',
        )
        .get(user.id)
    : null;

  return {
    medals,
    economy: {
      enabled: Boolean(ecoCfg.enabled),
      arcadeEnabled: Boolean(ecoCfg.enabled && ecoCfg.games?.enabled !== false),
      currencySymbol: ecoCfg.currencySymbol || 'SS',
      level: lv.level,
      maxLevel: ecoCfg.levels.length,
      current: {
        level: lv.current.level,
        nameZh: lv.current.nameZh,
        nameEn: lv.current.nameEn,
        badgeTone: lv.current.badgeTone,
        minEarned: lv.current.minEarned,
      },
      next: lv.next
        ? {
            level: lv.next.level,
            nameZh: lv.next.nameZh,
            nameEn: lv.next.nameEn,
            minEarned: lv.next.minEarned,
          }
        : null,
      isMaxLevel: lv.isMaxLevel,
      earnedTotal: earned,
      earnedNeededForNext: lv.earnedNeededForNext,
      progressPct: lv.progressPct,
      medalCount: medals.length,
      totalMedals,
      arcadePlays: Number(arcadeRow?.plays || 0),
      arcadeWins: Number(arcadeRow?.wins || 0),
      checkinDays: Number(checkinRow?.total_days || 0),
      maxStreak: Number(checkinRow?.max_streak || 0),
    },
  };
}

export function publicAuthor(row, db = null) {
  if (!row) return null;
  const rawUid = row.author_uid ?? row.uid ?? null;
  const uidMeta = db && rawUid != null ? classifyUidVanity(db, rawUid) : { uid: rawUid != null ? Number(rawUid) : null, isVanityUid: false, uidLabel: '' };
  const authorId = row.author_id ?? row.id;
  const eco = db ? resolvePublicEconomyBadge(db, authorId, row) : null;
  return {
    id: authorId,
    uid: uidMeta.uid,
    isVanityUid: uidMeta.isVanityUid,
    uidLabel: uidMeta.uidLabel,
    username: row.author_username ?? row.username,
    displayName: row.author_display_name ?? row.display_name,
    avatarUrl:
      row.author_avatar_url ||
      row.avatar_url ||
      gravatarAvatarUrl(row.author_email ?? row.email ?? '') ||
      null,
    bio: row.author_bio ?? row.bio ?? '',
    role: row.author_role ?? row.role ?? 'editor',
    ...(eco
      ? {
          coinLevel: eco.coinLevel,
          coinLevelInfo: eco.coinLevelInfo,
          customSeal: eco.customSeal,
          avatarFrame: eco.avatarFrame,
          nameStyle: eco.nameStyle,
          cardTheme: eco.cardTheme,
          sealStyle: eco.sealStyle,
          floorStyle: eco.floorStyle,
          equippedMedals: eco.equippedMedals,
        }
      : {}),
  };
}

export function getTagsForPosts(db, postIds) {
  const map = new Map();
  if (!postIds.length) return map;
  const placeholders = postIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT pt.post_id, t.id, t.slug, t.name
       FROM post_tags pt
       JOIN tags t ON t.id = pt.tag_id
       WHERE pt.post_id IN (${placeholders})
       ORDER BY t.name ASC`,
    )
    .all(...postIds);
  for (const row of rows) {
    if (!map.has(row.post_id)) map.set(row.post_id, []);
    map.get(row.post_id).push({ id: row.id, slug: row.slug, name: row.name });
  }
  return map;
}

export function getPublishedCommentCounts(db, postIds) {
  const map = new Map();
  if (!postIds.length) return map;
  const placeholders = postIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT post_id, COUNT(*) AS count
       FROM comments
       WHERE status = 'published' AND post_id IN (${placeholders})
       GROUP BY post_id`,
    )
    .all(...postIds);
  for (const row of rows) map.set(row.post_id, row.count);
  return map;
}

export function formatPostSummary(row, tags = [], commentCount = 0, { redactProtectedExcerpt = true, db = null } = {}) {
  const isProtected = Boolean(row.access_password_hash);
  const hint = row.password_hint || '';
  const safeExcerpt =
    isProtected && redactProtectedExcerpt
      ? hint
        ? `口令保护文章 · 提示：${hint}`
        : '本文受阅读口令保护，输入访问口令后解锁全文。'
      : row.excerpt;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: safeExcerpt,
    coverUrl: row.cover_url || null,
    lang: row.lang,
    status: row.status,
    pinned: Boolean(row.pinned),
    allowComments: Boolean(row.allow_comments),
    protected: isProtected,
    passwordHint: hint,
    wordCount: row.word_count,
    readingMinutes: row.reading_minutes,
    viewCount: row.view_count,
    likeCount: row.like_count,
    commentCount,
    publishedAt: row.published_at,
    scheduledAt: row.scheduled_at,
    newsletterSentAt: row.newsletter_sent_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    category: row.category_id
      ? { id: row.category_id, slug: row.category_slug, name: row.category_name }
      : null,
    seriesId: row.series_id || null,
    seriesOrder: row.series_order ?? 0,
    tags,
    author: publicAuthor(row, db),
  };
}

function getMediaDimsForMarkdown(db, markdown) {
  const map = new Map();
  if (!markdown || !markdown.includes('/uploads/')) return map;
  const urls = Array.from(
    new Set(Array.from(String(markdown).matchAll(/(\/uploads\/[A-Za-z0-9._/-]+)/g), (m) => m[1])),
  );
  if (!urls.length) return map;
  const placeholders = urls.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT url, width, height FROM media WHERE url IN (${placeholders})`)
    .all(...urls);
  for (const r of rows) {
    if (r.width && r.height) map.set(r.url, { width: r.width, height: r.height });
  }
  return map;
}

const POST_BASE_SELECT = `
  SELECT p.*,
    c.slug AS category_slug, c.name AS category_name,
    u.uid AS author_uid,
    u.username AS author_username, u.display_name AS author_display_name,
    u.email AS author_email, u.avatar_url AS author_avatar_url,
    u.bio AS author_bio, u.role AS author_role
  FROM posts p
  LEFT JOIN categories c ON c.id = p.category_id
  JOIN users u ON u.id = p.author_id
`;

function buildSearchCondition(q, params) {
  const trimmed = String(q || '').trim();
  if (!trimmed) return '';
  const hasCjk = /[\u3000-\u9FFF\uAC00-\uD7AF]/.test(trimmed);
  const like = `%${escapeLike(trimmed)}%`;
  if (hasCjk) {
    params.push(like, like, like, like);
    return "(p.title LIKE ? ESCAPE '\\' OR p.slug LIKE ? ESCAPE '\\' OR (p.access_password_hash = '' AND (p.excerpt LIKE ? ESCAPE '\\' OR p.content_md LIKE ? ESCAPE '\\')))";
  }
  const tokens = trimmed
    .replace(/["'*():^]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  if (!tokens.length) return '';
  const ftsQuery = tokens.map((tok) => `"${tok}"*`).join(' AND ');
  params.push(ftsQuery, like, like);
  return "((p.access_password_hash = '' AND p.rowid IN (SELECT rowid FROM posts_fts WHERE posts_fts MATCH ?)) OR p.title LIKE ? ESCAPE '\\' OR p.slug LIKE ? ESCAPE '\\')";
}

export function queryPublicPosts(
  db,
  { page = 1, limit = 10, category = '', tag = '', lang = '', author = '', q = '', sort = 'latest' } = {},
) {
  const safePage = Math.max(1, Math.min(1000, Number(page) || 1));
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 10));
  const offset = (safePage - 1) * safeLimit;
  const orderSql =
    sort === 'popular'
      ? 'ORDER BY p.view_count DESC, p.like_count DESC, p.published_at DESC'
      : sort === 'liked'
        ? 'ORDER BY p.like_count DESC, p.view_count DESC, p.published_at DESC'
        : 'ORDER BY p.pinned DESC, p.published_at DESC, p.created_at DESC';

  const where = ["p.status = 'published'"];
  const params = [];

  if (category) {
    where.push('c.slug = ?');
    params.push(category.trim().toLowerCase());
  }
  if (tag) {
    where.push(
      'EXISTS (SELECT 1 FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = p.id AND t.slug = ?)',
    );
    params.push(tag.trim().toLowerCase());
  }
  if (lang) {
    where.push('p.lang = ?');
    params.push(lang.trim());
  }
  if (author) {
    where.push('u.username = ?');
    params.push(author.trim().toLowerCase());
  }
  const searchCond = buildSearchCondition(q, params);
  if (searchCond) where.push(searchCond);

  const whereSql = where.join(' AND ');
  const total = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM posts p
       LEFT JOIN categories c ON c.id = p.category_id
       JOIN users u ON u.id = p.author_id
       WHERE ${whereSql}`,
    )
    .get(...params).count;

  const rows = db
    .prepare(
      `${POST_BASE_SELECT}
       WHERE ${whereSql}
       ${orderSql}
       LIMIT ? OFFSET ?`,
    )
    .all(...params, safeLimit, offset);

  const ids = rows.map((r) => r.id);
  const tagMap = getTagsForPosts(db, ids);
  const commentMap = getPublishedCommentCounts(db, ids);

  return {
    posts: rows.map((row) => formatPostSummary(row, tagMap.get(row.id) || [], commentMap.get(row.id) || 0, { db })),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    hasMore: offset + rows.length < total,
  };
}

export function queryPostReactions(db, postId, visitorHash = null) {
  const counts = { insight: 0, spoton: 0, useful: 0, cheers: 0 };
  const rows = db
    .prepare('SELECT kind, COUNT(*) AS c FROM post_reactions WHERE post_id = ? GROUP BY kind')
    .all(postId);
  for (const r of rows) {
    if (r.kind in counts) counts[r.kind] = r.c;
  }
  const mine = visitorHash
    ? db
        .prepare('SELECT kind FROM post_reactions WHERE post_id = ? AND visitor_hash = ?')
        .all(postId, visitorHash)
        .map((r) => r.kind)
    : [];
  return { counts, viewer: mine, mine };
}

export function queryPublicPostBySlug(
  db,
  slug,
  { visitorHash = null, includeDraft = false, unlocked = false } = {},
) {
  const row = db
    .prepare(
      `${POST_BASE_SELECT}
       WHERE p.slug = ? ${includeDraft ? '' : "AND p.status = 'published'"}`,
    )
    .get(slug);
  if (!row) return null;

  const tagMap = getTagsForPosts(db, [row.id]);
  const commentMap = getPublishedCommentCounts(db, [row.id]);
  const isProtected = Boolean(row.access_password_hash);
  const isLocked = isProtected && !unlocked && !includeDraft;
  const reactions = queryPostReactions(db, row.id, visitorHash);

  const pubTime = row.published_at || row.created_at;
  const prevRow = db
    .prepare(
      `SELECT slug, title, published_at FROM posts
       WHERE status = 'published' AND id != ? AND COALESCE(published_at, created_at) < ?
       ORDER BY COALESCE(published_at, created_at) DESC LIMIT 1`,
    )
    .get(row.id, pubTime);
  const nextRow = db
    .prepare(
      `SELECT slug, title, published_at FROM posts
       WHERE status = 'published' AND id != ? AND COALESCE(published_at, created_at) > ?
       ORDER BY COALESCE(published_at, created_at) ASC LIMIT 1`,
    )
    .get(row.id, pubTime);

  const liked = visitorHash
    ? Boolean(
        db
          .prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND visitor_hash = ?')
          .get(row.id, visitorHash),
      )
    : false;

  if (isLocked) {
    return {
      ...formatPostSummary(row, tagMap.get(row.id) || [], commentMap.get(row.id) || 0, { db }),
      locked: true,
      contentMd: '',
      contentHtml: '',
      toc: [],
      seoTitle: row.seo_title || row.title,
      seoDescription: row.password_hint
        ? `口令保护文章 · 提示：${row.password_hint}`
        : '本文受阅读口令保护。',
      liked,
      reactions,
      series: null,
      prevPost: prevRow ? { slug: prevRow.slug, title: prevRow.title, publishedAt: prevRow.published_at } : null,
      nextPost: nextRow ? { slug: nextRow.slug, title: nextRow.title, publishedAt: nextRow.published_at } : null,
      relatedPosts: [],
    };
  }

  const mediaDims = getMediaDimsForMarkdown(db, row.content_md);
  const rendered = renderArticleMarkdown(row.content_md, { mediaDims });

  let series = null;
  if (row.series_id) {
    const sRow = db
      .prepare("SELECT * FROM series WHERE id = ? AND status = 'published'")
      .get(row.series_id);
    if (sRow) {
      const chapters = db
        .prepare(
          `SELECT id, slug, title, series_order, reading_minutes, published_at, created_at
           FROM posts
           WHERE series_id = ? AND (status = 'published' OR id = ?)
           ORDER BY series_order ASC, COALESCE(published_at, created_at) ASC`,
        )
        .all(sRow.id, row.id);
      const curIdx = chapters.findIndex((c) => c.id === row.id);
      if (chapters.length > 0 && curIdx !== -1) {
        series = {
          id: sRow.id,
          slug: sRow.slug,
          title: sRow.title,
          description: sRow.description || '',
          currentIndex: curIdx + 1,
          totalCount: chapters.length,
          chapters: chapters.map((c) => ({
            id: c.id,
            slug: c.slug,
            title: c.title,
            seriesOrder: c.series_order,
            readingMinutes: c.reading_minutes,
            publishedAt: c.published_at || c.created_at,
          })),
        };
      }
    }
  }

  const relatedRows = db
    .prepare(
      `SELECT p.id, p.slug, p.title, p.excerpt, p.cover_url, p.reading_minutes, p.published_at, p.created_at,
              p.access_password_hash, p.password_hint,
              c.slug AS category_slug, c.name AS category_name,
              (
                (SELECT COUNT(*) FROM post_tags pt1
                 JOIN post_tags pt2 ON pt1.tag_id = pt2.tag_id
                 WHERE pt1.post_id = p.id AND pt2.post_id = ?) * 3
                + CASE WHEN p.category_id IS NOT NULL AND p.category_id = ? THEN 2 ELSE 0 END
              ) AS relevance
       FROM posts p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.status = 'published' AND p.id != ?
       ORDER BY relevance DESC, COALESCE(p.published_at, p.created_at) DESC
       LIMIT 3`,
    )
    .all(row.id, row.category_id || '', row.id);

  return {
    ...formatPostSummary(row, tagMap.get(row.id) || [], commentMap.get(row.id) || 0, {
      redactProtectedExcerpt: false,
      db,
    }),
    locked: false,
    tipSummary: getTargetTipSummary(db, 'post', row.id),
    contentMd: row.content_md,
    contentHtml: hydrateMentionsInHtml(db, rendered.html),
    toc: rendered.toc,
    seoTitle: row.seo_title || row.title,
    seoDescription: row.seo_description || row.excerpt,
    liked,
    reactions,
    series,
    prevPost: prevRow ? { slug: prevRow.slug, title: prevRow.title, publishedAt: prevRow.published_at } : null,
    nextPost: nextRow ? { slug: nextRow.slug, title: nextRow.title, publishedAt: nextRow.published_at } : null,
    relatedPosts: relatedRows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      excerpt: r.access_password_hash
        ? r.password_hint
          ? `口令保护文章 · 提示：${r.password_hint}`
          : '本文受阅读口令保护，输入访问口令后解锁全文。'
        : r.excerpt,
      coverUrl: r.cover_url || null,
      readingMinutes: r.reading_minutes,
      publishedAt: r.published_at || r.created_at,
      category: r.category_slug ? { slug: r.category_slug, name: r.category_name } : null,
    })),
  };
}

export function queryPublicComments(db, postId, viewerId = null) {
  const rows = db
    .prepare(
      `SELECT c.*, u.uid AS user_uid, u.role AS user_role, u.username AS user_username,
              u.avatar_url AS user_avatar_url, u.avatar_frame AS user_avatar_frame,
              u.name_style AS user_name_style, u.seal_style AS user_seal_style,
              u.floor_style AS user_floor_style,
              COALESCE(u.is_ai, 0) AS user_is_ai
       FROM comments c
       LEFT JOIN users u ON u.id = c.author_user_id
       WHERE c.post_id = ? AND c.status = 'published'
       ORDER BY c.created_at ASC, c.id ASC`,
    )
    .all(postId);

  const roots = [];
  const byId = new Map();
  const hydratedBodies = hydrateMentionsBatch(
    db,
    rows.map((row) => renderCommentMarkdown(row.body)),
  );

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const isAi = Boolean(row.user_is_ai);
    const isStaff =
      !isAi &&
      (Boolean(row.is_admin_reply) ||
        Boolean(row.user_role && ['admin', 'editor', 'moderator'].includes(row.user_role)));
    const isMember = !isAi && !isStaff && Boolean(row.author_user_id && row.user_role === 'member');
    const authorKind = isAi ? 'ai' : isStaff ? 'staff' : isMember ? 'member' : 'visitor';
    const uidMeta = isStaff || isMember ? classifyUidVanity(db, row.user_uid) : { uid: null, isVanityUid: false, uidLabel: '' };
    const item = {
      id: row.id,
      postId: row.post_id,
      parentId: row.parent_id,
      replyToId: row.reply_to_id,
      replyToName: row.reply_to_name || null,
      replyToAuthorKind: null,
      replyToAuthorUsername: null,
      isAdminReply: isStaff,
      isAiReply: isAi,
      aiModel: row.ai_model || '',
      authorKind,
      authorUsername: isAi ? 'ai' : isStaff || isMember ? row.user_username || (isStaff ? 'admin' : null) : null,
      authorUid: uidMeta.uid,
      authorIsVanityUid: uidMeta.isVanityUid,
      staffRole: isStaff ? row.user_role || 'admin' : null,
      staffUsername: isStaff ? row.user_username || 'admin' : null,
      name: row.name,
      website: row.website || null,
      body: row.body,
      bodyHtml: hydratedBodies[i],
      seed: row.seed,
      avatarUrl: isAi ? '' : row.user_avatar_url || gravatarAvatarUrl(row.email),
      avatarFrame: isAi ? '' : row.user_avatar_frame || '',
      nameStyle: isAi ? '' : row.user_name_style || '',
      sealStyle: isAi ? '' : row.user_seal_style || '',
      floorStyle: isAi ? '' : row.user_floor_style || '',
      createdAt: row.created_at,
      publishedAt: row.published_at,
      replies: [],
    };
    byId.set(item.id, item);
  }

  for (const item of byId.values()) {
    if (item.replyToId && byId.has(item.replyToId)) {
      const target = byId.get(item.replyToId);
      item.replyToAuthorKind = target.authorKind;
      item.replyToAuthorUsername = target.authorUsername;
    }
    if (item.parentId && byId.has(item.parentId)) {
      byId.get(item.parentId).replies.push(item);
    } else {
      roots.push(item);
    }
  }

  const pendingAiInvocations = queryPendingAiInvocations(db, { postId, viewerId });
  return { total: rows.length, comments: roots, pendingAiInvocations };
}

export function queryTaxonomy(db) {
  const categories = db
    .prepare(
      `SELECT c.id, c.slug, c.name, c.description, c.sort_order,
              COUNT(p.id) AS post_count
       FROM categories c
       LEFT JOIN posts p ON p.category_id = c.id AND p.status = 'published'
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`,
    )
    .all()
    .map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      sortOrder: r.sort_order,
      postCount: r.post_count,
    }));

  const tags = db
    .prepare(
      `SELECT t.id, t.slug, t.name, COUNT(p.id) AS post_count
       FROM tags t
       JOIN post_tags pt ON pt.tag_id = t.id
       JOIN posts p ON p.id = pt.post_id AND p.status = 'published'
       GROUP BY t.id
       HAVING COUNT(p.id) > 0
       ORDER BY post_count DESC, t.name ASC`,
    )
    .all()
    .map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      postCount: r.post_count,
    }));

  const langs = db
    .prepare(
      `SELECT lang, COUNT(*) AS post_count
       FROM posts WHERE status = 'published'
       GROUP BY lang ORDER BY post_count DESC`,
    )
    .all()
    .map((r) => ({ lang: r.lang, postCount: r.post_count }));

  let authors = db
    .prepare(
      `SELECT u.id, u.uid, u.username, u.display_name, u.email, u.avatar_url, u.bio, u.role,
              COUNT(p.id) AS post_count
       FROM users u
       JOIN posts p ON p.author_id = u.id AND p.status = 'published'
       GROUP BY u.id
       ORDER BY post_count DESC, u.username ASC`,
    )
    .all()
    .map((r) => ({ ...publicAuthor(r, db), postCount: r.post_count }));

  if (authors.length === 0) {
    const founder = db
      .prepare(
        `SELECT id, uid, username, display_name, email, avatar_url, bio, role
         FROM users
         WHERE role = 'admin' AND status = 'active'
         ORDER BY COALESCE(uid, 999999999) ASC, created_at ASC
         LIMIT 1`,
      )
      .get();
    if (founder) {
      authors = [{ ...publicAuthor(founder, db), postCount: 0 }];
    }
  }

  return { categories, tags, langs, authors };
}

export function queryPublicNavPages(db) {
  return db
    .prepare(
      `SELECT id, slug, title, nav_order
       FROM pages
       WHERE status = 'published' AND show_in_nav = 1
       ORDER BY nav_order ASC, title ASC`,
    )
    .all()
    .map((r) => ({ id: r.id, slug: r.slug, title: r.title, navOrder: r.nav_order }));
}

export function queryPublicPageBySlug(db, slug) {
  const row = db
    .prepare("SELECT * FROM pages WHERE slug = ? AND status = 'published'")
    .get(slug.trim().toLowerCase());
  if (!row) return null;
  const rendered = renderArticleMarkdown(row.content_md);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    contentMd: row.content_md,
    contentHtml: hydrateMentionsInHtml(db, rendered.html),
    toc: rendered.toc,
    showInNav: Boolean(row.show_in_nav),
    navOrder: row.nav_order,
    allowComments: Boolean(row.allow_comments),
    seoDescription: row.seo_description || '',
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  };
}

export function queryArchive(db) {
  const rows = db
    .prepare(
      `SELECT p.id, p.slug, p.title, p.lang, p.pinned, p.reading_minutes, p.published_at, p.created_at,
              c.slug AS category_slug, c.name AS category_name,
              u.id AS author_id, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
              u.email AS author_email, u.avatar_url AS author_avatar_url, u.bio AS author_bio, u.role AS author_role
       FROM posts p
       LEFT JOIN categories c ON c.id = p.category_id
       JOIN users u ON u.id = p.author_id
       WHERE p.status = 'published'
       ORDER BY COALESCE(p.published_at, p.created_at) DESC`,
    )
    .all();

  const groups = [];
  const byYear = new Map();
  for (const r of rows) {
    const dateStr = r.published_at || r.created_at;
    const year = String(dateStr).slice(0, 4) || '0000';
    if (!byYear.has(year)) {
      const bucket = { year, posts: [] };
      byYear.set(year, bucket);
      groups.push(bucket);
    }
    byYear.get(year).posts.push({
      id: r.id,
      slug: r.slug,
      title: r.title,
      lang: r.lang,
      pinned: Boolean(r.pinned),
      readingMinutes: r.reading_minutes,
      publishedAt: dateStr,
      category: r.category_slug ? { slug: r.category_slug, name: r.category_name } : null,
      author: publicAuthor(r, db),
    });
  }

  // Daily contribution heatmap counts across published posts + pulse notes (last 400 days)
  const activityByDay = {};
  const cutoffIso = new Date(Date.now() - 400 * 86400_000).toISOString();
  for (const r of rows) {
    const d = String(r.published_at || r.created_at || '').slice(0, 10);
    if (d && d >= cutoffIso.slice(0, 10)) {
      activityByDay[d] = (activityByDay[d] || 0) + 1;
    }
  }
  const pulseDates = db
    .prepare("SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS c FROM pulse_notes WHERE status = 'published' AND created_at >= ? GROUP BY day")
    .all(cutoffIso);
  let totalNotes = 0;
  for (const pd of pulseDates) {
    if (pd.day) {
      activityByDay[pd.day] = (activityByDay[pd.day] || 0) + pd.c;
      totalNotes += pd.c;
    }
  }

  const taxonomy = queryTaxonomy(db);
  return {
    totalPosts: rows.length,
    totalNotes,
    activityByDay,
    years: groups,
    categories: taxonomy.categories,
    tags: taxonomy.tags,
  };
}

export function queryPublicFriendLinks(db) {
  const settings = getPublicSiteSettings(db);
  const fl = settings.friendLinks || {};
  const rows = db
    .prepare(
      `SELECT id, name, url, logo_url, description, category, rss_url, featured, sort_order, approved_at, created_at
       FROM friend_links
       WHERE status = 'approved'
       ORDER BY featured DESC, sort_order ASC, COALESCE(approved_at, created_at) DESC`,
    )
    .all();

  const feedRows = db
    .prepare(
      `SELECT fi.id, fi.link_id, fi.title, fi.url, fi.summary, fi.published_at,
              fl.name AS site_name, fl.url AS site_url, fl.logo_url AS site_logo_url
       FROM friend_feed_items fi
       JOIN friend_links fl ON fl.id = fi.link_id
       WHERE fl.status = 'approved'
       ORDER BY fi.published_at DESC
       LIMIT 36`,
    )
    .all();

  const guidelinesRendered = renderArticleMarkdown(fl.guidelinesMd || '');
  return {
    links: rows.map((r) => ({
      id: r.id,
      name: r.name,
      url: r.url,
      logoUrl: r.logo_url || '',
      description: r.description || '',
      category: r.category || '',
      rssUrl: r.rss_url || '',
      featured: Boolean(r.featured),
      sortOrder: r.sort_order,
      approvedAt: r.approved_at || r.created_at,
    })),
    feedItems: feedRows.map((f) => ({
      id: f.id,
      linkId: f.link_id,
      siteName: f.site_name,
      siteUrl: f.site_url,
      siteLogoUrl: f.site_logo_url || '',
      title: f.title,
      url: f.url,
      summary: f.summary || '',
      publishedAt: f.published_at,
    })),
    settings: {
      enabled: Boolean(fl.enabled ?? true),
      allowApplications: Boolean(fl.allowApplications ?? true),
      pageTitle: fl.pageTitle || '友情链接',
      pageSubtitle: fl.pageSubtitle || '',
      guidelinesMd: fl.guidelinesMd || '',
      guidelinesHtml: guidelinesRendered.html,
      mySiteInfo: fl.mySiteInfo || {},
      categories: Array.isArray(fl.categories) ? fl.categories : [],
    },
  };
}

export function queryPublicAnnouncements(db) {
  const now = new Date().toISOString();
  const rows = db
    .prepare(
      `SELECT id, title, content, link_url, link_label, level, pinned, dismissible, starts_at, ends_at, sort_order, created_at
       FROM announcements
       WHERE enabled = 1
         AND (starts_at IS NULL OR starts_at = '' OR starts_at <= ?)
         AND (ends_at IS NULL OR ends_at = '' OR ends_at >= ?)
       ORDER BY pinned DESC, sort_order ASC, created_at DESC`,
    )
    .all(now, now);

  return rows.map((r) => ({
    id: r.id,
    title: r.title || '',
    content: r.content,
    linkUrl: r.link_url || '',
    linkLabel: r.link_label || '',
    level: r.level || 'accent',
    pinned: Boolean(r.pinned),
    dismissible: Boolean(r.dismissible),
    createdAt: r.created_at,
  }));
}

export function queryBootstrap(db, opts = {}) {
  const postCount = db.prepare("SELECT COUNT(*) AS c FROM posts WHERE status = 'published'").get().c;
  const noteCount = db.prepare("SELECT COUNT(*) AS c FROM pulse_notes WHERE status = 'published'").get().c;
  const linkCount = db.prepare("SELECT COUNT(*) AS c FROM friend_links WHERE status = 'approved'").get().c;
  const guestbookCount = db.prepare("SELECT COUNT(*) AS c FROM messages WHERE status = 'published'").get().c;
  const latestPulseRows = db
    .prepare(
      `SELECT id, content_md, images_json, tags_json, pinned, like_count, created_at
       FROM pulse_notes
       WHERE status = 'published'
       ORDER BY pinned DESC, created_at DESC
       LIMIT 2`,
    )
    .all();

  const latestPulseHtml = hydrateMentionsBatch(
    db,
    latestPulseRows.map((r) => renderCommentMarkdown(r.content_md)),
  );

  const settings = getPublicSiteSettings(db);
  const configuredSiteUrl = String(opts?.siteUrl || '').trim().replace(/\/+$/, '');
  const fallbackMySiteUrl = String(settings.friendLinks?.mySiteInfo?.url || '').trim().replace(/\/+$/, '');
  settings.siteUrl = configuredSiteUrl || fallbackMySiteUrl || 'https://example.com';

  return {
    settings,
    navPages: queryPublicNavPages(db),
    taxonomy: queryTaxonomy(db),
    announcements: queryPublicAnnouncements(db),
    latestPulse: latestPulseRows.map((r, i) => ({
      id: r.id,
      contentMd: r.content_md,
      contentHtml: latestPulseHtml[i],
      images: safeParseJsonArray(r.images_json),
      tags: safeParseJsonArray(r.tags_json),
      pinned: Boolean(r.pinned),
      likeCount: r.like_count,
      createdAt: r.created_at,
    })),
    stats: {
      posts: postCount,
      notes: noteCount,
      links: linkCount,
      guestbook: guestbookCount,
    },
  };
}

function safeParseJsonArray(raw) {
  try {
    const val = JSON.parse(raw || '[]');
    return Array.isArray(val) ? val : [];
  } catch {
    return [];
  }
}

export function queryAuthorProfile(db, rawUsername) {
  const key = String(rawUsername || '').trim();
  if (!key) return null;
  // Strictly staff roles only (admin/editor/moderator); supports exact username or numeric UID lookup
  const user = POSITIVE_UID_RE.test(key)
    ? db
        .prepare(
          `SELECT * FROM users
           WHERE uid = ?
             AND status = 'active'
             AND role IN ('admin', 'editor', 'moderator')
           LIMIT 1`,
        )
        .get(Number(key)) ||
      db
        .prepare(
          `SELECT * FROM users
           WHERE LOWER(username) = LOWER(?)
             AND status = 'active'
             AND role IN ('admin', 'editor', 'moderator')
           LIMIT 1`,
        )
        .get(key)
    : db
        .prepare(
          `SELECT * FROM users
           WHERE LOWER(username) = LOWER(?)
             AND status = 'active'
             AND role IN ('admin', 'editor', 'moderator')
           LIMIT 1`,
        )
        .get(key);
  if (!user) return null;

  const settings = getPublicSiteSettings(db);
  const agg = db
    .prepare(
      `SELECT COUNT(*) AS post_count,
              COALESCE(SUM(word_count), 0) AS total_words,
              COALESCE(SUM(view_count), 0) AS total_views,
              COALESCE(SUM(like_count), 0) AS total_likes,
              MIN(COALESCE(published_at, created_at)) AS first_post_at,
              MAX(COALESCE(published_at, created_at)) AS last_post_at
       FROM posts
       WHERE author_id = ? AND status = 'published'`,
    )
    .get(user.id);

  const replyCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM comments c
       JOIN posts p ON p.id = c.post_id AND p.status = 'published'
         AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
       WHERE c.status = 'published'
         AND (c.author_user_id = ? OR (c.is_admin_reply = 1 AND LOWER(c.name) = LOWER(?)))`,
    )
    .get(user.id, user.display_name).c;

  const circleThreadCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM circle_threads t
       JOIN circles c ON c.id = t.circle_id AND c.visibility = 'public' AND c.status = 'active'
       WHERE t.author_id = ? AND t.status = 'published'`,
    )
    .get(user.id).c;

  const circleReplyCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM circle_replies r
       JOIN circles c ON c.id = r.circle_id AND c.visibility = 'public' AND c.status = 'active'
       WHERE r.author_id = ? AND r.status = 'published'`,
    )
    .get(user.id).c;

  const topCategories = db
    .prepare(
      `SELECT c.id, c.slug, c.name, COUNT(p.id) AS count
       FROM categories c
       JOIN posts p ON p.category_id = c.id AND p.author_id = ? AND p.status = 'published'
       GROUP BY c.id
       ORDER BY count DESC, c.sort_order ASC
       LIMIT 5`,
    )
    .all(user.id)
    .map((r) => ({ id: r.id, slug: r.slug, name: r.name, count: r.count }));

  const topTags = db
    .prepare(
      `SELECT t.id, t.slug, t.name, COUNT(p.id) AS count
       FROM tags t
       JOIN post_tags pt ON pt.tag_id = t.id
       JOIN posts p ON p.id = pt.post_id AND p.author_id = ? AND p.status = 'published'
       GROUP BY t.id
       ORDER BY count DESC, t.name ASC
       LIMIT 10`,
    )
    .all(user.id)
    .map((r) => ({ id: r.id, slug: r.slug, name: r.name, count: r.count }));

  const postsFeed = queryPublicPosts(db, { author: user.username, page: 1, limit: 30 });

  const rawRecentReplies = db
    .prepare(
      `SELECT c.id, c.body, c.reply_to_name, c.created_at, p.slug AS post_slug, p.title AS post_title
       FROM comments c
       JOIN posts p ON p.id = c.post_id AND p.status = 'published'
         AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
       WHERE c.status = 'published'
         AND (c.author_user_id = ? OR (c.is_admin_reply = 1 AND LOWER(c.name) = LOWER(?)))
       ORDER BY c.created_at DESC
       LIMIT 10`,
    )
    .all(user.id, user.display_name);
  const recentReplyHtmls = hydrateMentionsBatch(
    db,
    rawRecentReplies.map((r) => renderCommentMarkdown(r.body)),
  );
  const recentReplies = rawRecentReplies.map((r, i) => ({
    id: r.id,
    body: r.body,
    bodyHtml: recentReplyHtmls[i],
    replyToName: r.reply_to_name || null,
    createdAt: r.created_at,
    postSlug: r.post_slug,
    postTitle: r.post_title,
  }));

  const parseTagsJson = (raw) => {
    try {
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string' && v.trim()).slice(0, 5) : [];
    } catch {
      return [];
    }
  };

  const circleCount = Number(
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM circles c
         WHERE c.visibility = 'public' AND c.status = 'active'
           AND (
             EXISTS (SELECT 1 FROM forum_board_watches w WHERE w.circle_id = c.id AND w.user_id = ?)
             OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted'))
           )`,
      )
      .get(user.id, user.id)?.c || 0,
  );

  const publicCircles = db
    .prepare(
      `SELECT c.id, c.slug, c.name, c.tagline, c.avatar_url, c.accent_color,
              c.member_count, c.watcher_count, c.thread_count,
              fs.slug AS section_slug, fs.name AS section_name,
              COALESCE(cm.role, 'watcher') AS role,
              COALESCE(w.created_at, cm.joined_at, c.created_at) AS joined_at
       FROM circles c
       LEFT JOIN forum_sections fs ON fs.id = c.section_id
       LEFT JOIN forum_board_watches w ON w.circle_id = c.id AND w.user_id = ?
       LEFT JOIN circle_members cm ON cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')
       WHERE c.visibility = 'public' AND c.status = 'active'
         AND (w.user_id IS NOT NULL OR cm.user_id IS NOT NULL)
       ORDER BY CASE COALESCE(cm.role, 'watcher') WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END ASC,
                COALESCE(w.created_at, cm.joined_at, c.created_at) DESC
       LIMIT 24`,
    )
    .all(user.id, user.id)
    .map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      tagline: r.tagline,
      avatarUrl: r.avatar_url || '',
      accentColor: r.accent_color || '',
      sectionSlug: r.section_slug || '',
      sectionName: r.section_name || '',
      memberCount: Number(r.member_count || 0),
      watcherCount: Number(r.watcher_count || r.member_count || 0),
      threadCount: Number(r.thread_count || 0),
      role: r.role,
      joinedAt: r.joined_at,
    }));

  const authorThreads = db
    .prepare(
      `SELECT t.id, t.kind, t.title, t.reply_count, t.view_count, t.reaction_count,
              t.global_pinned, t.pinned, t.is_essence, t.featured, t.tags_json, t.created_at,
              c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color
       FROM circle_threads t
       JOIN circles c ON c.id = t.circle_id AND c.visibility = 'public' AND c.status = 'active'
       WHERE t.author_id = ? AND t.status = 'published'
       ORDER BY t.created_at DESC
       LIMIT 20`,
    )
    .all(user.id)
    .map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      replyCount: Number(r.reply_count || 0),
      viewCount: Number(r.view_count || 0),
      reactionCount: Number(r.reaction_count || 0),
      globalPinned: Boolean(r.global_pinned),
      pinned: Boolean(r.pinned),
      isEssence: Boolean(r.is_essence || r.featured),
      tags: parseTagsJson(r.tags_json),
      circleSlug: r.circle_slug,
      circleName: r.circle_name,
      circleAccentColor: r.circle_accent_color || '',
      createdAt: r.created_at,
    }));

  const rawAuthorCircleReplies = db
    .prepare(
      `SELECT r.id, r.floor_num, r.body_md, r.body_html, r.created_at,
              t.id AS thread_id, t.title AS thread_title,
              c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color
       FROM circle_replies r
       JOIN circle_threads t ON t.id = r.thread_id AND t.status = 'published'
       JOIN circles c ON c.id = r.circle_id AND c.visibility = 'public' AND c.status = 'active'
       WHERE r.author_id = ? AND r.status = 'published'
       ORDER BY r.created_at DESC
       LIMIT 20`,
    )
    .all(user.id);
  const authorCircleReplyHtmls = hydrateMentionsBatch(
    db,
    rawAuthorCircleReplies.map((r) => r.body_html),
  );
  const circleReplies = rawAuthorCircleReplies.map((r, i) => ({
    id: r.id,
    floorNum: Number(r.floor_num || 0),
    body: r.body_md,
    bodyHtml: authorCircleReplyHtmls[i],
    threadId: r.thread_id,
    threadTitle: r.thread_title,
    circleSlug: r.circle_slug,
    circleName: r.circle_name,
    circleAccentColor: r.circle_accent_color || '',
    createdAt: r.created_at,
  }));

  const authorObj = publicAuthor(user, db);
  const ecoSnap = queryPublicEconomySnapshot(db, user);
  const serial =
    authorObj?.uid != null ? `STAFF // UID ${authorObj.uid}` : `STAFF // #${shortPassHash(user.id)}`;
  return {
    kind: 'author',
    serial,
    profileUrl: `/authors/${encodeURIComponent(user.username)}`,
    author: {
      ...authorObj,
      bio: user.bio || settings.defaultAuthorBio || '',
      joinedAt: user.created_at,
    },
    medals: ecoSnap.medals,
    economy: ecoSnap.economy,
    stats: {
      postCount: agg.post_count || 0,
      totalWords: agg.total_words || 0,
      totalViews: agg.total_views || 0,
      totalLikes: agg.total_likes || 0,
      replyCount: replyCount || 0,
      circleCount: circleCount || 0,
      circleThreadCount: circleThreadCount || 0,
      circleReplyCount: circleReplyCount || 0,
      firstPostAt: agg.first_post_at || user.created_at,
      lastPostAt: agg.last_post_at || user.updated_at,
    },
    topCategories,
    topTags,
    posts: postsFeed.posts,
    recentReplies,
    circleReplies,
    joinedCircles: publicCircles,
    threads: authorThreads,
  };
}

export function queryAiAssistantActivities(db, { scene = 'all', page = 1, limit = 8 } = {}) {
  const settings = getSiteSettings(db);
  const aiCfg = settings.ai || DEFAULT_AI_SETTINGS;
  const safeScene = ['all', 'circle', 'comment', 'guestbook'].includes(scene) ? scene : 'all';
  const safeLimit = Math.min(24, Math.max(1, Math.floor(Number(limit) || 8)));
  const safePage = Math.max(1, Math.floor(Number(page) || 1));

  const circleSql = `
    SELECT 'circle' AS scene,
           r.id AS raw_id,
           r.created_at AS sort_at,
           t.title AS target_title,
           c.name AS circle_name,
           c.slug AS circle_slug,
           t.id AS thread_id,
           '' AS post_slug,
           '' AS reply_to_name,
           r.body_md AS body_md,
           r.body_html AS body_html,
           COALESCE(r.ai_model, '') AS ai_model
    FROM circle_replies r
    JOIN circle_threads t ON t.id = r.thread_id AND t.status = 'published'
    JOIN circles c ON c.id = r.circle_id AND c.visibility = 'public' AND c.status = 'active'
    WHERE r.author_id = ? AND r.status = 'published'
  `;

  const commentSql = `
    SELECT 'comment' AS scene,
           c.id AS raw_id,
           c.created_at AS sort_at,
           p.title AS target_title,
           '' AS circle_name,
           '' AS circle_slug,
           '' AS thread_id,
           p.slug AS post_slug,
           COALESCE(c.reply_to_name, '') AS reply_to_name,
           c.body AS body_md,
           '' AS body_html,
           COALESCE(c.ai_model, '') AS ai_model
    FROM comments c
    JOIN posts p ON p.id = c.post_id AND p.status = 'published'
      AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
    WHERE c.author_user_id = ? AND c.status = 'published'
  `;

  const guestbookSql = `
    SELECT 'guestbook' AS scene,
           m.id AS raw_id,
           COALESCE(NULLIF(m.ai_replied_at, ''), m.created_at) AS sort_at,
           m.name AS target_title,
           '' AS circle_name,
           '' AS circle_slug,
           '' AS thread_id,
           '' AS post_slug,
           m.name AS reply_to_name,
           COALESCE(m.ai_reply_md, '') AS body_md,
           m.ai_reply_html AS body_html,
           COALESCE(m.ai_reply_model, '') AS ai_model
    FROM messages m
    WHERE m.status = 'published' AND m.ai_reply_html != ''
  `;

  const parts = [];
  const params = [];
  if (safeScene === 'all' || safeScene === 'circle') {
    parts.push(circleSql);
    params.push(AI_USER_ID);
  }
  if (safeScene === 'all' || safeScene === 'comment') {
    parts.push(commentSql);
    params.push(AI_USER_ID);
  }
  if (safeScene === 'all' || safeScene === 'guestbook') {
    parts.push(guestbookSql);
  }

  const unionSql = parts.join('\nUNION ALL\n');
  const total = Number(db.prepare(`SELECT COUNT(*) AS c FROM (${unionSql}) AS ai_acts`).get(...params)?.c || 0);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const clampedPage = Math.min(safePage, totalPages);
  const offset = (clampedPage - 1) * safeLimit;

  const rows = db
    .prepare(`SELECT * FROM (${unionSql}) AS ai_acts ORDER BY sort_at DESC LIMIT ? OFFSET ?`)
    .all(...params, safeLimit, offset);

  const renderedHtmls = rows.map((r) =>
    r.scene === 'comment' ? renderCommentMarkdown(r.body_md) : r.body_html || renderCommentMarkdown(r.body_md),
  );
  const hydratedHtmls = hydrateMentionsBatch(db, renderedHtmls);

  const items = rows.map((r, i) => {
    const base = {
      id: `${r.scene}:${r.raw_id}`,
      scene: r.scene,
      targetTitle: r.target_title,
      excerpt: deriveExcerpt(r.body_md || '', 180),
      bodyHtml: hydratedHtmls[i],
      model: aiCfg.showModelBadge ? r.ai_model || '' : '',
      createdAt: r.sort_at,
    };
    if (r.scene === 'circle') {
      return {
        ...base,
        circleName: r.circle_name,
        circleSlug: r.circle_slug,
        linkUrl: `/t/${encodeURIComponent(r.thread_id)}#reply-${encodeURIComponent(r.raw_id)}`,
      };
    }
    if (r.scene === 'comment') {
      return {
        ...base,
        replyToName: r.reply_to_name || null,
        linkUrl: `/posts/${encodeURIComponent(r.post_slug)}#comment-${encodeURIComponent(r.raw_id)}`,
      };
    }
    return {
      ...base,
      replyToName: r.reply_to_name || null,
      linkUrl: `/guestbook#gb-${encodeURIComponent(r.raw_id)}`,
    };
  });

  return {
    items,
    scene: safeScene,
    page: clampedPage,
    limit: safeLimit,
    total,
    totalPages,
    hasMore: clampedPage < totalPages,
  };
}

export function queryAiAssistantProfile(db) {
  const settings = getSiteSettings(db);
  const aiCfg = settings.ai || DEFAULT_AI_SETTINGS;
  const ecoCfg = getEconomySettings(db);
  const hasKey = hasSecretSetting(db, 'aiApiKey');
  const online = Boolean(aiCfg.enabled && hasKey && aiCfg.model && aiCfg.baseUrl);
  const aiUser = db
    .prepare('SELECT id, username, display_name, bio, created_at FROM users WHERE id = ? OR is_ai = 1 LIMIT 1')
    .get(AI_USER_ID);

  const displayName = aiCfg.displayName || aiUser?.display_name || DEFAULT_AI_SETTINGS.displayName;
  const bio = aiCfg.bio || aiUser?.bio || DEFAULT_AI_SETTINGS.bio;
  const joinedAt = aiUser?.created_at || new Date().toISOString();

  const tz = ecoCfg?.timezone || 'Asia/Shanghai';
  const todayBiz = getBizDate(new Date(), tz);
  const todayStartIso = (() => {
    try {
      const d = new Date(`${todayBiz}T00:00:00+08:00`);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    } catch {
      /* fallback */
    }
    const n = new Date();
    return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())).toISOString();
  })();
  const monthAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  // Public-only counts across all 3 scenes (strictly excludes private circles, password posts, hidden items)
  const circleReplyCount = Number(
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM circle_replies r
         JOIN circle_threads t ON t.id = r.thread_id AND t.status = 'published'
         JOIN circles c ON c.id = r.circle_id AND c.visibility = 'public' AND c.status = 'active'
         WHERE r.author_id = ? AND r.status = 'published'`,
      )
      .get(AI_USER_ID)?.c || 0,
  );
  const activeCirclesCount = Number(
    db
      .prepare(
        `SELECT COUNT(DISTINCT r.circle_id) AS c FROM circle_replies r
         JOIN circle_threads t ON t.id = r.thread_id AND t.status = 'published'
         JOIN circles c ON c.id = r.circle_id AND c.visibility = 'public' AND c.status = 'active'
         WHERE r.author_id = ? AND r.status = 'published'`,
      )
      .get(AI_USER_ID)?.c || 0,
  );
  const commentReplyCount = Number(
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM comments c
         JOIN posts p ON p.id = c.post_id AND p.status = 'published'
           AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
         WHERE c.author_user_id = ? AND c.status = 'published'`,
      )
      .get(AI_USER_ID)?.c || 0,
  );
  const guestbookReplyCount = Number(
    db
      .prepare("SELECT COUNT(*) AS c FROM messages WHERE status = 'published' AND ai_reply_html != ''")
      .get()?.c || 0,
  );

  const todayCompleted = Number(
    db
      .prepare("SELECT COUNT(*) AS c FROM ai_invocations WHERE status = 'completed' AND created_at >= ?")
      .get(todayStartIso)?.c || 0,
  );
  const healthRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
              COALESCE(AVG(CASE WHEN status = 'completed' AND latency_ms > 0 THEN latency_ms END), 0) AS avg_latency
       FROM ai_invocations
       WHERE created_at >= ? AND status IN ('completed', 'failed')`,
    )
    .get(monthAgoIso);
  const healthTotal = Number(healthRow?.total || 0);
  const healthCompleted = Number(healthRow?.completed || 0);

  // Paginated first slice of recent public AI activities across Circles, Article Comments & Guestbook
  const firstPage = queryAiAssistantActivities(db, { scene: 'all', page: 1, limit: 8 });

  return {
    kind: 'ai',
    serial: 'AI-00',
    profileUrl: `/u/${AI_HANDLE}`,
    ai: {
      id: AI_USER_ID,
      username: AI_HANDLE,
      displayName,
      bio,
      online,
      model: aiCfg.showModelBadge ? aiCfg.model : '',
      showModelBadge: Boolean(aiCfg.showModelBadge),
      joinedAt,
      scenes: {
        circles: online && Boolean(aiCfg.scenes?.circles),
        comments: online && Boolean(aiCfg.scenes?.comments),
        guestbook: online && Boolean(aiCfg.scenes?.guestbook),
      },
      policy: {
        coinCost: Number(aiCfg.access?.coinCost ?? 1),
        currencySymbol: ecoCfg?.currencySymbol || 'SS',
        cooldownSeconds: Number(aiCfg.access?.cooldownSeconds ?? 30),
        dailyUserLimit: Number(aiCfg.access?.dailyUserLimit ?? 10),
        minLevel: Number(aiCfg.access?.minLevel ?? 1),
        maxHistoryTurns: Number(aiCfg.maxHistoryTurns ?? 8),
        staffExempt: Boolean(aiCfg.access?.staffExempt),
      },
    },
    stats: {
      totalReplies: circleReplyCount + commentReplyCount + guestbookReplyCount,
      todayReplies: todayCompleted,
      circleReplies: circleReplyCount,
      commentReplies: commentReplyCount,
      guestbookReplies: guestbookReplyCount,
      activeCircles: activeCirclesCount,
      avgLatencyMs: Math.round(Number(healthRow?.avg_latency || 0)),
      successRate: healthTotal > 0 ? Math.round((healthCompleted / healthTotal) * 100) : 100,
    },
    recentActivities: firstPage.items,
    activitiesPagination: {
      scene: firstPage.scene,
      page: firstPage.page,
      limit: firstPage.limit,
      total: firstPage.total,
      totalPages: firstPage.totalPages,
    },
  };
}

export function queryVisitorProfile(db, rawName, { scope = 'auto' } = {}) {
  const key = String(rawName || '').trim();
  if (!key || key.length > 64) return null;

  // Step 0: Dedicated AI Community Employee Dossier (/u/ai)
  if (scope !== 'visitor' && key.toLowerCase() === AI_HANDLE) {
    return queryAiAssistantProfile(db);
  }

  // Step 1: Registered member / staff resolution (supports numeric UID /u/888 or username /u/alice unless ?scope=visitor)
  if (scope !== 'visitor') {
    const regUser = POSITIVE_UID_RE.test(key)
      ? db.prepare("SELECT * FROM users WHERE uid = ? AND status = 'active' LIMIT 1").get(Number(key)) ||
        db.prepare("SELECT * FROM users WHERE LOWER(username) = LOWER(?) AND status = 'active' LIMIT 1").get(key)
      : db
          .prepare("SELECT * FROM users WHERE LOWER(username) = LOWER(?) AND status = 'active' LIMIT 1")
          .get(key);
    if (regUser) {
      if (regUser.is_ai || regUser.id === AI_USER_ID) {
        return queryAiAssistantProfile(db);
      }
      if (['admin', 'editor', 'moderator'].includes(regUser.role)) {
        return queryAuthorProfile(db, regUser.username);
      }

      const parseMemberTagsJson = (raw) => {
        try {
          const parsed = JSON.parse(raw || '[]');
          return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string' && v.trim()).slice(0, 5) : [];
        } catch {
          return [];
        }
      };

      // Member profile: strictly aggregate author_user_id = regUser.id & public boards ONLY
      const publicCircles = db
        .prepare(
          `SELECT c.id, c.slug, c.name, c.tagline, c.avatar_url, c.accent_color,
                  c.member_count, c.watcher_count, c.thread_count,
                  fs.slug AS section_slug, fs.name AS section_name,
                  COALESCE(cm.role, 'watcher') AS role,
                  COALESCE(w.created_at, cm.joined_at, c.created_at) AS joined_at
           FROM circles c
           LEFT JOIN forum_sections fs ON fs.id = c.section_id
           LEFT JOIN forum_board_watches w ON w.circle_id = c.id AND w.user_id = ?
           LEFT JOIN circle_members cm ON cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')
           WHERE c.visibility = 'public' AND c.status = 'active'
             AND (w.user_id IS NOT NULL OR cm.user_id IS NOT NULL)
           ORDER BY CASE COALESCE(cm.role, 'watcher') WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END ASC,
                    COALESCE(w.created_at, cm.joined_at, c.created_at) DESC
           LIMIT 24`,
        )
        .all(regUser.id, regUser.id)
        .map((r) => ({
          id: r.id,
          slug: r.slug,
          name: r.name,
          tagline: r.tagline,
          avatarUrl: r.avatar_url || '',
          accentColor: r.accent_color || '',
          sectionSlug: r.section_slug || '',
          sectionName: r.section_name || '',
          memberCount: Number(r.member_count || 0),
          watcherCount: Number(r.watcher_count || r.member_count || 0),
          threadCount: Number(r.thread_count || 0),
          role: r.role,
          joinedAt: r.joined_at,
        }));

      const threadRows = db
        .prepare(
          `SELECT t.id, t.kind, t.title, t.reply_count, t.view_count, t.reaction_count,
                  t.global_pinned, t.pinned, t.is_essence, t.featured, t.tags_json, t.created_at,
                  c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color
           FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id AND c.visibility = 'public' AND c.status = 'active'
           WHERE t.author_id = ? AND t.status = 'published'
           ORDER BY t.created_at DESC
           LIMIT 20`,
        )
        .all(regUser.id)
        .map((r) => ({
          id: r.id,
          kind: r.kind,
          title: r.title,
          replyCount: Number(r.reply_count || 0),
          viewCount: Number(r.view_count || 0),
          reactionCount: Number(r.reaction_count || 0),
          globalPinned: Boolean(r.global_pinned),
          pinned: Boolean(r.pinned),
          isEssence: Boolean(r.is_essence || r.featured),
          tags: parseMemberTagsJson(r.tags_json),
          circleSlug: r.circle_slug,
          circleName: r.circle_name,
          circleAccentColor: r.circle_accent_color || '',
          createdAt: r.created_at,
        }));

      const rawReplyRows = db
        .prepare(
          `SELECT r.id, r.floor_num, r.body_md, r.body_html, r.created_at,
                  t.id AS thread_id, t.title AS thread_title,
                  c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color
           FROM circle_replies r
           JOIN circle_threads t ON t.id = r.thread_id AND t.status = 'published'
           JOIN circles c ON c.id = r.circle_id AND c.visibility = 'public' AND c.status = 'active'
           WHERE r.author_id = ? AND r.status = 'published'
           ORDER BY r.created_at DESC
           LIMIT 20`,
        )
        .all(regUser.id);
      const replyRowHtmls = hydrateMentionsBatch(
        db,
        rawReplyRows.map((r) => r.body_html),
      );
      const replyRows = rawReplyRows.map((r, i) => ({
        id: r.id,
        floorNum: Number(r.floor_num || 0),
        body: r.body_md,
        bodyHtml: replyRowHtmls[i],
        threadId: r.thread_id,
        threadTitle: r.thread_title,
        circleSlug: r.circle_slug,
        circleName: r.circle_name,
        circleAccentColor: r.circle_accent_color || '',
        createdAt: r.created_at,
      }));

      const rawMemberComments = db
        .prepare(
          `SELECT c.id, c.body, c.reply_to_name, c.created_at, p.slug AS post_slug, p.title AS post_title
           FROM comments c
           JOIN posts p ON p.id = c.post_id AND p.status = 'published'
             AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
           WHERE c.author_user_id = ? AND c.status = 'published'
           ORDER BY c.created_at DESC
           LIMIT 20`,
        )
        .all(regUser.id);
      const memberCommentHtmls = hydrateMentionsBatch(
        db,
        rawMemberComments.map((r) => renderCommentMarkdown(r.body)),
      );
      const memberComments = rawMemberComments.map((r, i) => ({
        kind: 'comment',
        id: r.id,
        body: r.body,
        bodyHtml: memberCommentHtmls[i],
        replyToName: r.reply_to_name || null,
        postSlug: r.post_slug,
        postTitle: r.post_title,
        createdAt: r.created_at,
      }));

      const threadCount = db
        .prepare(
          `SELECT COUNT(*) AS c FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id AND c.visibility = 'public' AND c.status = 'active'
           WHERE t.author_id = ? AND t.status = 'published'`,
        )
        .get(regUser.id).c;
      const circleReplyCount = db
        .prepare(
          `SELECT COUNT(*) AS c FROM circle_replies r
           JOIN circles c ON c.id = r.circle_id AND c.visibility = 'public' AND c.status = 'active'
           WHERE r.author_id = ? AND r.status = 'published'`,
        )
        .get(regUser.id).c;
      const blogCommentCount = db
        .prepare(
          `SELECT COUNT(*) AS c FROM comments c
           JOIN posts p ON p.id = c.post_id AND p.status = 'published'
             AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
           WHERE c.author_user_id = ? AND c.status = 'published'`,
        )
        .get(regUser.id).c;
      const hasVisitorTraces = Boolean(
        db
          .prepare(
            `SELECT 1 FROM comments c
             JOIN posts p ON p.id = c.post_id AND p.status = 'published'
               AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
             WHERE c.status = 'published' AND c.author_user_id IS NULL AND c.is_admin_reply = 0 AND LOWER(c.name) = LOWER(?)
             LIMIT 1`,
          )
          .get(regUser.username) ||
          db.prepare("SELECT 1 FROM messages WHERE status = 'published' AND LOWER(name) = LOWER(?) LIMIT 1").get(regUser.username),
      );

      const memberUidMeta = classifyUidVanity(db, regUser.uid);
      const memberEco = resolvePublicEconomyBadge(db, regUser.id, regUser);
      const ecoSnap = queryPublicEconomySnapshot(db, regUser);
      const memberCircleCount = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS c FROM circles c
             WHERE c.visibility = 'public' AND c.status = 'active'
               AND (
                 EXISTS (SELECT 1 FROM forum_board_watches w WHERE w.circle_id = c.id AND w.user_id = ?)
                 OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted'))
               )`,
          )
          .get(regUser.id, regUser.id)?.c || 0,
      );
      return {
        kind: 'member',
        serial:
          memberUidMeta.uid != null
            ? `MEMBER // UID ${memberUidMeta.uid}`
            : `MEMBER // #${shortPassHash(regUser.id)}`,
        profileUrl: `/u/${encodeURIComponent(regUser.username)}`,
        member: {
          id: regUser.id,
          uid: memberUidMeta.uid,
          isVanityUid: memberUidMeta.isVanityUid,
          uidLabel: memberUidMeta.uidLabel,
          username: regUser.username,
          displayName: regUser.display_name,
          avatarUrl: regUser.avatar_url || gravatarAvatarUrl(regUser.email) || null,
          bio: regUser.bio || '',
          role: 'member',
          joinedAt: regUser.created_at,
          emailVerified: Boolean(regUser.email_verified_at),
          coinLevel: memberEco.coinLevel,
          coinLevelInfo: memberEco.coinLevelInfo,
          customSeal: memberEco.customSeal,
          coinEarnedTotal: memberEco.coinEarnedTotal,
          avatarFrame: memberEco.avatarFrame,
          nameStyle: memberEco.nameStyle,
          cardTheme: memberEco.cardTheme,
          sealStyle: memberEco.sealStyle,
          floorStyle: memberEco.floorStyle,
          equippedMedals: memberEco.equippedMedals,
        },
        medals: ecoSnap.medals,
        economy: ecoSnap.economy,
        stats: {
          circleCount: memberCircleCount || publicCircles.length,
          threadCount,
          replyCount: circleReplyCount,
          commentCount: blogCommentCount,
        },
        joinedCircles: publicCircles,
        threads: threadRows,
        replies: replyRows,
        comments: memberComments,
        hasVisitorTraces,
      };
    }
  }

  // Step 2: Anonymous visitor traces ONLY (author_user_id IS NULL on comments + guestbook messages)
  const commentRows = db
    .prepare(
      `SELECT c.id, c.name, c.email, c.website, c.body, c.seed, c.reply_to_name, c.created_at,
              p.id AS post_id, p.slug AS post_slug, p.title AS post_title
       FROM comments c
       JOIN posts p ON p.id = c.post_id AND p.status = 'published'
         AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
       WHERE c.status = 'published' AND c.author_user_id IS NULL AND c.is_admin_reply = 0 AND LOWER(c.name) = LOWER(?)
       ORDER BY c.created_at DESC
       LIMIT 40`,
    )
    .all(key);

  const gbRows = db
    .prepare(
      `SELECT id, name, email, body, seed, created_at
       FROM messages
       WHERE status = 'published' AND LOWER(name) = LOWER(?)
       ORDER BY created_at DESC
       LIMIT 40`,
    )
    .all(key);

  if (commentRows.length === 0 && gbRows.length === 0) {
    return null;
  }

  const commentCount = db
    .prepare(
      `SELECT COUNT(*) AS c
       FROM comments c
       JOIN posts p ON p.id = c.post_id AND p.status = 'published'
         AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
       WHERE c.status = 'published' AND c.author_user_id IS NULL AND c.is_admin_reply = 0 AND LOWER(c.name) = LOWER(?)`,
    )
    .get(key).c;

  const discussedPostsCount = db
    .prepare(
      `SELECT COUNT(DISTINCT c.post_id) AS c
       FROM comments c
       JOIN posts p ON p.id = c.post_id AND p.status = 'published'
         AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
       WHERE c.status = 'published' AND c.author_user_id IS NULL AND c.is_admin_reply = 0 AND LOWER(c.name) = LOWER(?)`,
    )
    .get(key).c;

  const guestbookCount = db
    .prepare("SELECT COUNT(*) AS c FROM messages WHERE status = 'published' AND LOWER(name) = LOWER(?)")
    .get(key).c;

  // Pick freshest identity attributes from combined chronological stream (NEVER expose raw email!)
  const combinedRaw = [
    ...commentRows.map((r) => ({
      name: r.name,
      email: r.email,
      website: r.website || '',
      seed: r.seed,
      createdAt: r.created_at,
    })),
    ...gbRows.map((r) => ({
      name: r.name,
      email: r.email,
      website: '',
      seed: r.seed,
      createdAt: r.created_at,
    })),
  ].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const displayName = combinedRaw[0]?.name || key;
  const seed = combinedRaw[0]?.seed || key;
  const emailSource = combinedRaw.find((r) => r.email && r.email.trim())?.email || '';
  const avatarUrl = gravatarAvatarUrl(emailSource) || null;
  const website = combinedRaw.find((r) => r.website && r.website.trim())?.website || null;
  const lastSeenAt = combinedRaw[0]?.createdAt || new Date().toISOString();
  const firstSeenAt = combinedRaw[combinedRaw.length - 1]?.createdAt || lastSeenAt;

  const commentTraceHtmls = hydrateMentionsBatch(
    db,
    commentRows.map((r) => renderCommentMarkdown(r.body)),
  );
  const traces = [
    ...commentRows.map((r, i) => ({
      kind: 'comment',
      id: r.id,
      body: r.body,
      bodyHtml: commentTraceHtmls[i],
      replyToName: r.reply_to_name || null,
      postSlug: r.post_slug,
      postTitle: r.post_title,
      createdAt: r.created_at,
    })),
    ...gbRows.map((r) => ({
      kind: 'guestbook',
      id: r.id,
      body: r.body,
      bodyHtml: '',
      replyToName: null,
      postSlug: '',
      postTitle: '',
      createdAt: r.created_at,
    })),
  ]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 36);

  return {
    kind: 'visitor',
    serial: `VISITOR // #${shortPassHash(displayName.toLowerCase())}`,
    profileUrl: `/u/${encodeURIComponent(displayName)}`,
    visitor: {
      displayName,
      seed,
      avatarUrl,
      website,
      firstSeenAt,
      lastSeenAt,
    },
    stats: {
      totalTraces: commentCount + guestbookCount,
      commentCount,
      guestbookCount,
      discussedPostsCount,
    },
    traces,
  };
}

export function queryPublicSeriesList(db) {
  const sRows = db
    .prepare("SELECT * FROM series WHERE status = 'published' ORDER BY sort_order ASC, updated_at DESC")
    .all();

  const items = [];
  let totalChapters = 0;
  let totalMinutes = 0;

  for (const sRow of sRows) {
    const postRows = db
      .prepare(
        `SELECT slug, title, word_count, reading_minutes, view_count, published_at, updated_at
         FROM posts
         WHERE series_id = ? AND status = 'published'
         ORDER BY series_order ASC, COALESCE(published_at, created_at) ASC`,
      )
      .all(sRow.id);

    let words = 0;
    let minutes = 0;
    let views = 0;
    for (const r of postRows) {
      words += r.word_count || 0;
      minutes += r.reading_minutes || 0;
      views += r.view_count || 0;
    }

    totalChapters += postRows.length;
    totalMinutes += minutes;

    items.push({
      id: sRow.id,
      slug: sRow.slug,
      title: sRow.title,
      description: sRow.description || '',
      coverUrl: sRow.cover_url || null,
      updatedAt: sRow.updated_at,
      firstPostSlug: postRows[0]?.slug || null,
      firstPostTitle: postRows[0]?.title || null,
      stats: {
        postCount: postRows.length,
        totalWords: words,
        totalMinutes: minutes,
        totalViews: views,
      },
    });
  }

  return {
    series: items,
    totalSeries: items.length,
    totalChapters,
    totalMinutes,
  };
}

export function queryPublicSeriesBySlug(db, rawSlug) {
  const slug = String(rawSlug || '').trim().toLowerCase();
  if (!slug) return null;
  const sRow = db
    .prepare("SELECT * FROM series WHERE lower(slug) = ? AND status = 'published'")
    .get(slug);
  if (!sRow) return null;

  const rows = db
    .prepare(
      `${POST_BASE_SELECT}
       WHERE p.series_id = ? AND p.status = 'published'
       ORDER BY p.series_order ASC, COALESCE(p.published_at, p.created_at) ASC`,
    )
    .all(sRow.id);

  const ids = rows.map((r) => r.id);
  const tagMap = getTagsForPosts(db, ids);
  const commentMap = getPublishedCommentCounts(db, ids);

  let totalWords = 0;
  let totalMinutes = 0;
  let totalViews = 0;
  for (const r of rows) {
    totalWords += r.word_count || 0;
    totalMinutes += r.reading_minutes || 0;
    totalViews += r.view_count || 0;
  }

  return {
    id: sRow.id,
    slug: sRow.slug,
    title: sRow.title,
    description: sRow.description || '',
    coverUrl: sRow.cover_url || null,
    updatedAt: sRow.updated_at,
    stats: {
      postCount: rows.length,
      totalWords,
      totalMinutes,
      totalViews,
    },
    posts: rows.map((row) => ({
      ...formatPostSummary(row, tagMap.get(row.id) || [], commentMap.get(row.id) || 0, { db }),
      seriesOrder: row.series_order ?? 0,
    })),
  };
}

export function queryPublicPulseNotes(db, { page = 1, limit = 20, tag = '', visitorHash = null } = {}) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const safePage = Math.max(1, Number(page) || 1);
  const offset = (safePage - 1) * safeLimit;
  const cleanTag = String(tag || '').trim().toLowerCase();

  const allPublished = db
    .prepare(
      `SELECT pn.*,
              u.id AS author_id, u.uid AS author_uid, u.username AS author_username, u.display_name AS author_display_name,
              u.email AS author_email, u.avatar_url AS author_avatar_url, u.bio AS author_bio, u.role AS author_role
       FROM pulse_notes pn
       LEFT JOIN users u ON u.id = pn.author_id
       WHERE pn.status = 'published'
       ORDER BY pn.pinned DESC, pn.created_at DESC`,
    )
    .all();

  const tagCounts = new Map();
  const filtered = [];
  for (const r of allPublished) {
    const tags = safeParseJsonArray(r.tags_json).map(String);
    for (const tg of tags) {
      tagCounts.set(tg, (tagCounts.get(tg) || 0) + 1);
    }
    if (!cleanTag || tags.some((tg) => tg.toLowerCase() === cleanTag)) {
      filtered.push({ row: r, tags });
    }
  }

  const slice = filtered.slice(offset, offset + safeLimit);
  const likedSet = new Set();
  if (visitorHash && slice.length > 0) {
    const ids = slice.map((s) => s.row.id);
    const likedRows = db
      .prepare(
        `SELECT note_id FROM pulse_likes WHERE visitor_hash = ? AND note_id IN (${ids.map(() => '?').join(',')})`,
      )
      .all(visitorHash, ...ids);
    for (const lr of likedRows) likedSet.add(lr.note_id);
  }

  const pulseHtmls = hydrateMentionsBatch(
    db,
    slice.map(({ row }) => renderArticleMarkdown(row.content_md).html),
  );
  const notes = slice.map(({ row, tags }, i) => ({
    id: row.id,
    contentMd: row.content_md,
    contentHtml: pulseHtmls[i],
    images: safeParseJsonArray(row.images_json).map(String),
    tags,
    pinned: Boolean(row.pinned),
    likeCount: row.like_count || 0,
    liked: likedSet.has(row.id),
    author: row.author_id ? publicAuthor(row, db) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const sortedTags = Array.from(tagCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 24);

  return {
    notes,
    tags: sortedTags,
    total: filtered.length,
    page: safePage,
    limit: safeLimit,
    hasMore: offset + slice.length < filtered.length,
  };
}

export function queryPublicDomains(db) {
  const rows = db
    .prepare('SELECT * FROM domains WHERE enabled = 1 ORDER BY sort_order ASC, created_at ASC')
    .all();
  return rows.map((r, idx) => ({
    id: r.id,
    index: String(idx + 1).padStart(2, '0'),
    domain: r.domain,
    stem: r.stem,
    tld: r.tld,
    href: r.href,
    sigil: r.sigil || 'torus-link',
    tierStatus: r.tier_status || 'vault',
    tagZh: r.tag_zh || '',
    tagEn: r.tag_en || r.tag_zh || '',
    noteZh: r.note_zh || '',
    noteEn: r.note_en || r.note_zh || '',
    registryInfo: r.registry_info || '',
    allowInquiry: r.tier_status === 'vault' ? false : Boolean(r.allow_inquiry),
    priceHint: r.price_hint || '',
    sortOrder: r.sort_order,
  }));
}

/**
 * Lightweight aggregated snapshot powering topbar hover preview cards.
 * Anonymous requests strictly return ONLY public/published/approved records.
 * Signed-in members/staff additionally see circles they have read access to (served with private Cache-Control).
 */
export function queryNavPreview(db, viewer = null) {
  const totalPosts = Number(
    db.prepare("SELECT COUNT(*) AS c FROM posts WHERE status = 'published'").get()?.c || 0,
  );
  const totalCategories = Number(db.prepare('SELECT COUNT(*) AS c FROM categories').get()?.c || 0);
  const totalSeries = Number(
    db.prepare("SELECT COUNT(*) AS c FROM series WHERE status = 'published'").get()?.c || 0,
  );

  const latestPosts = db
    .prepare(
      `SELECT p.slug, p.title, p.excerpt, p.cover_url, p.reading_minutes, p.published_at, p.access_password_hash,
              c.name AS category_name
       FROM posts p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.status = 'published'
       ORDER BY p.pinned DESC, p.published_at DESC, p.created_at DESC
       LIMIT 3`,
    )
    .all()
    .map((r) => ({
      slug: r.slug,
      title: r.title,
      excerpt: r.access_password_hash ? '' : String(r.excerpt || '').slice(0, 96),
      coverUrl: r.cover_url || null,
      categoryName: r.category_name || '',
      readingMinutes: Number(r.reading_minutes || 1),
      publishedAt: r.published_at || null,
      protected: Boolean(r.access_password_hash),
    }));

  const topCategories = db
    .prepare(
      `SELECT c.slug, c.name, COUNT(p.id) AS post_count
       FROM categories c
       JOIN posts p ON p.category_id = c.id AND p.status = 'published'
       GROUP BY c.id
       ORDER BY post_count DESC, c.sort_order ASC
       LIMIT 5`,
    )
    .all()
    .map((r) => ({
      slug: r.slug,
      name: r.name,
      postCount: Number(r.post_count || 0),
    }));

  // Archive years + top series
  const years = db
    .prepare(
      `SELECT substr(COALESCE(published_at, created_at), 1, 4) AS yr, COUNT(*) AS c
       FROM posts
       WHERE status = 'published'
       GROUP BY yr
       ORDER BY yr DESC
       LIMIT 5`,
    )
    .all()
    .filter((r) => /^\d{4}$/.test(String(r.yr || '')))
    .map((r) => ({ year: String(r.yr), count: Number(r.c || 0) }));

  const topSeries = db
    .prepare(
      `SELECT s.slug, s.title, COUNT(p.id) AS post_count
       FROM series s
       LEFT JOIN posts p ON p.series_id = s.id AND p.status = 'published'
       WHERE s.status = 'published'
       GROUP BY s.id
       HAVING post_count > 0
       ORDER BY s.sort_order ASC, s.updated_at DESC
       LIMIT 2`,
    )
    .all()
    .map((r) => ({
      slug: r.slug,
      title: r.title,
      postCount: Number(r.post_count || 0),
    }));

  // Circles + active threads (strictly public for anonymous; viewer-visible for signed-in member/staff)
  let circles = { totalCircles: 0, totalThreads: 0, totalMembers: 0, topCircles: [], hotThreads: [] };
  try {
    const isStaff = Boolean(viewer && ['admin', 'editor', 'moderator'].includes(viewer.role));
    const visSql = !viewer
      ? "c.visibility = 'public'"
      : isStaff
        ? '1=1'
        : "(c.visibility = 'public' OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status IN ('active', 'muted')))";
    const visParams = viewer && !isStaff ? [viewer.id] : [];

    const cStats = db
      .prepare(
        `SELECT COUNT(*) AS c, COALESCE(SUM(thread_count), 0) AS t, COALESCE(SUM(member_count), 0) AS m
         FROM circles c
         WHERE c.status = 'active' AND ${visSql}`,
      )
      .get(...visParams);
    const topCircles = db
      .prepare(
        `SELECT c.slug, c.name, c.tagline, c.avatar_url, c.thread_count, c.member_count
         FROM circles c
         WHERE c.status = 'active' AND ${visSql}
         ORDER BY c.thread_count DESC, c.member_count DESC, c.last_activity_at DESC
         LIMIT 3`,
      )
      .all(...visParams)
      .map((r) => ({
        slug: r.slug,
        name: r.name,
        tagline: String(r.tagline || '').slice(0, 64),
        avatarUrl: r.avatar_url || '',
        threadCount: Number(r.thread_count || 0),
        memberCount: Number(r.member_count || 0),
      }));
    const hotThreads = db
      .prepare(
        `SELECT t.id, t.title, t.kind, t.reply_count, c.slug AS circle_slug, c.name AS circle_name
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         WHERE c.status = 'active' AND ${visSql} AND t.status = 'published'
         ORDER BY COALESCE(t.last_reply_at, t.created_at) DESC
         LIMIT 3`,
      )
      .all(...visParams)
      .map((r) => ({
        id: r.id,
        title: r.title,
        kind: r.kind || 'discussion',
        circleSlug: r.circle_slug,
        circleName: r.circle_name,
        replyCount: Number(r.reply_count || 0),
      }));
    circles = {
      totalCircles: Number(cStats?.c || 0),
      totalThreads: Number(cStats?.t || 0),
      totalMembers: Number(cStats?.m || 0),
      topCircles,
      hotThreads,
    };
  } catch {
    /* ignore if circles tables absent in minimal schema */
  }

  // Pulse notes
  const totalNotes = Number(
    db.prepare("SELECT COUNT(*) AS c FROM pulse_notes WHERE status = 'published'").get()?.c || 0,
  );
  const latestNotes = db
    .prepare(
      `SELECT id, content_md, images_json, tags_json, like_count, created_at
       FROM pulse_notes
       WHERE status = 'published'
       ORDER BY pinned DESC, created_at DESC
       LIMIT 3`,
    )
    .all()
    .map((r) => ({
      id: r.id,
      excerpt: deriveExcerpt(r.content_md, 88) || r.content_md.slice(0, 88).trim(),
      tags: safeParseJsonArray(r.tags_json).slice(0, 2).map(String),
      likeCount: Number(r.like_count || 0),
      imageCount: safeParseJsonArray(r.images_json).length,
      createdAt: r.created_at,
    }));

  // Approved friend links + latest neighbor RSS feed item
  const linkStats = db
    .prepare(
      `SELECT COUNT(*) AS c,
              SUM(CASE WHEN rss_url IS NOT NULL AND TRIM(rss_url) != '' THEN 1 ELSE 0 END) AS rss
       FROM friend_links
       WHERE status = 'approved'`,
    )
    .get();
  const featuredLinks = db
    .prepare(
      `SELECT name, url, logo_url, description
       FROM friend_links
       WHERE status = 'approved'
       ORDER BY featured DESC, sort_order ASC, created_at DESC
       LIMIT 4`,
    )
    .all()
    .map((r) => ({
      name: r.name,
      url: r.url,
      logoUrl: r.logo_url || '',
      description: String(r.description || '').slice(0, 56),
    }));
  let latestFeedItems = [];
  try {
    latestFeedItems = db
      .prepare(
        `SELECT ffi.title, ffi.url, fl.name AS site_name
         FROM friend_feed_items ffi
         JOIN friend_links fl ON fl.id = ffi.link_id
         WHERE fl.status = 'approved'
         ORDER BY ffi.published_at DESC
         LIMIT 2`,
      )
      .all()
      .map((r) => ({ title: r.title, url: r.url, siteName: r.site_name }));
  } catch {
    /* ignore if table absent */
  }

  // Published guestbook messages
  const totalMessages = Number(
    db.prepare("SELECT COUNT(*) AS c FROM messages WHERE status = 'published'").get()?.c || 0,
  );
  const latestMessages = db
    .prepare(
      `SELECT m.id, m.name, m.body, m.seed, m.email, COALESCE(m.published_at, m.created_at) AS created_at,
              u.avatar_url AS user_avatar_url, u.avatar_frame AS user_avatar_frame,
              u.name_style AS user_name_style
       FROM messages m
       LEFT JOIN users u ON u.id = m.author_user_id
       WHERE m.status = 'published'
       ORDER BY m.published_at DESC, m.created_at DESC
       LIMIT 3`,
    )
    .all()
    .map((r) => ({
      id: r.id,
      name: r.name,
      seed: r.seed || r.name,
      avatarUrl: r.user_avatar_url || gravatarAvatarUrl(r.email) || null,
      avatarFrame: r.user_avatar_frame || '',
      nameStyle: r.user_name_style || '',
      body: String(r.body || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      createdAt: r.created_at,
    }));

  // Enabled domains
  const domainRows = db
    .prepare(
      'SELECT domain, tier_status, tag_zh, tag_en, note_zh, note_en, price_hint FROM domains WHERE enabled = 1 ORDER BY sort_order ASC, created_at ASC',
    )
    .all();
  const domains = {
    totalDomains: domainRows.length,
    inquireCount: domainRows.filter((d) => d.tier_status === 'inquire').length,
    items: domainRows.slice(0, 4).map((d) => ({
      domain: d.domain,
      tierStatus: d.tier_status || 'vault',
      tagZh: d.tag_zh || '',
      tagEn: d.tag_en || d.tag_zh || '',
      noteZh: String(d.note_zh || '').slice(0, 40),
      noteEn: String(d.note_en || d.note_zh || '').slice(0, 40),
      priceHint: d.price_hint || '',
    })),
  };

  // Published custom pages (e.g. /about)
  const pages = {};
  const pageRows = db
    .prepare(
      `SELECT slug, title, seo_description, content_md, updated_at
       FROM pages
       WHERE status = 'published'
       ORDER BY nav_order ASC, created_at ASC
       LIMIT 24`,
    )
    .all();
  for (const r of pageRows) {
    pages[r.slug] = {
      slug: r.slug,
      title: r.title,
      excerpt: (r.seo_description && r.seo_description.trim()) || deriveExcerpt(r.content_md, 130),
      updatedAt: r.updated_at,
    };
  }

  // Shanshi Market & Arcade live preview slices (gracefully omitted if economy tables absent)
  let shanshi = null;
  let arcade = null;
  try {
    const ecoCfg = getEconomySettings(db);
    const currencySymbol = ecoCfg.currencySymbol || 'SS';
    const shopItems = Array.isArray(ecoCfg.shopItems) ? ecoCfg.shopItems.filter((it) => it && it.enabled !== false) : [];
    const medals = Array.isArray(ecoCfg.medals) ? ecoCfg.medals.filter((m) => m && m.enabled !== false) : [];
    const getShopCat = (it) => {
      const raw = it.kind || it.category;
      return raw === 'frame' || raw === 'privilege' ? raw : 'consumable';
    };
    const consumableCount = shopItems.filter((it) => getShopCat(it) === 'consumable').length;
    const frameCount = shopItems.filter((it) => getShopCat(it) === 'frame').length;
    const privilegeCount = shopItems.filter((it) => getShopCat(it) === 'privilege').length;

    let uidRuleCount = 0;
    try {
      uidRuleCount = Number(db.prepare('SELECT COUNT(*) AS c FROM uid_rules WHERE enabled = 1').get()?.c || 0);
    } catch {
      uidRuleCount = 0;
    }

    // Pick up to 3 balanced featured items: 1 signature consumable + 1 signature frame + 1 utility/privilege
    const pickedKeys = new Set();
    const featuredRaw = [];
    const tryPick = (pred) => {
      const hit = shopItems.find((it) => !pickedKeys.has(it.key) && pred(it));
      if (hit) {
        pickedKeys.add(hit.key);
        featuredRaw.push(hit);
      }
    };
    tryPick((it) => it.key === 'highlight_card_24h');
    tryPick((it) => getShopCat(it) === 'consumable');
    tryPick((it) => it.key === 'frame_cinnabar_lacquer' || it.key === 'frame_vermilion_pulse' || it.key === 'frame_sovereign_crown');
    tryPick((it) => getShopCat(it) === 'frame');
    tryPick((it) => it.key === 'bump_pass');
    tryPick((it) => getShopCat(it) === 'privilege');
    for (const it of shopItems) {
      if (featuredRaw.length >= 3) break;
      if (!pickedKeys.has(it.key)) {
        pickedKeys.add(it.key);
        featuredRaw.push(it);
      }
    }

    shanshi = {
      enabled: Boolean(ecoCfg.enabled),
      currencySymbol,
      totalItems: shopItems.length,
      consumableCount,
      frameCount,
      privilegeCount,
      totalMedals: medals.length,
      uidMarketEnabled: Boolean(ecoCfg.uidMarket?.enabled !== false),
      uidRuleCount,
      featuredItems: featuredRaw.slice(0, 3).map((it) => ({
        key: it.key,
        nameZh: it.nameZh || it.key,
        nameEn: it.nameEn || it.nameZh || it.key,
        descZh: it.descZh || '',
        descEn: it.descEn || it.descZh || '',
        category: getShopCat(it),
        price: Math.max(0, Number(it.price || 0)),
      })),
    };

    const gCfg = ecoCfg.games || {};
    const minOpt = (arr, fallback) => {
      const nums = Array.isArray(arr) ? arr.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0) : [];
      return nums.length > 0 ? Math.min(...nums) : fallback;
    };
    const wheelSegs = Array.isArray(gCfg.wheel?.segments) ? gCfg.wheel.segments : [];
    const maxWheelMult = wheelSegs.reduce((acc, s) => Math.max(acc, Number(s?.multiplier || 0)), 0) || 10;
    const games = [
      {
        id: 'quarry',
        enabled: Boolean(gCfg.quarry?.enabled !== false),
        minCost: Math.max(0, Number(gCfg.quarry?.cost ?? 20)),
        variableBet: false,
        highlightKind: 'pity',
        highlightVal: Math.max(1, Number(gCfg.quarry?.pityThreshold ?? 10)),
      },
      {
        id: 'codebreaker',
        enabled: Boolean(gCfg.codebreaker?.enabled !== false),
        minCost: Math.max(0, Number(gCfg.codebreaker?.cost ?? 10)),
        variableBet: false,
        highlightKind: 'reward',
        highlightVal: Math.max(0, Number(gCfg.codebreaker?.rewardStep1_3 ?? 35)),
      },
      {
        id: 'mines',
        enabled: Boolean(gCfg.mines?.enabled !== false),
        minCost: minOpt(gCfg.mines?.betOptions, 10),
        variableBet: true,
        highlightKind: 'mult',
        highlightVal: Number(gCfg.mines?.maxPayoutMultiplier ?? 12),
      },
      {
        id: 'wheel',
        enabled: Boolean(gCfg.wheel?.enabled !== false),
        minCost: minOpt(gCfg.wheel?.betOptions, 10),
        variableBet: true,
        highlightKind: 'mult',
        highlightVal: maxWheelMult,
      },
      {
        id: 'blackjack',
        enabled: Boolean(gCfg.blackjack?.enabled !== false),
        minCost: minOpt(gCfg.blackjack?.betOptions, 10),
        variableBet: true,
        highlightKind: 'mult',
        highlightVal: Number(gCfg.blackjack?.blackjackPayoutMultiplier ?? 2.3),
      },
      {
        id: 'hilo',
        enabled: Boolean(gCfg.hilo?.enabled !== false),
        minCost: minOpt(gCfg.hilo?.betOptions, 10),
        variableBet: true,
        highlightKind: 'mult',
        highlightVal: Number(gCfg.hilo?.maxPayoutMultiplier ?? 15),
      },
    ];

    let totalPlays = 0;
    let recentWins = [];
    try {
      totalPlays = Number(db.prepare('SELECT COUNT(*) AS c FROM economy_game_sessions').get()?.c || 0);
      const rawWins = db
        .prepare(
          `SELECT g.id, g.game_type, g.payout_amount, g.created_at,
                  u.username, u.display_name
           FROM economy_game_sessions g
           JOIN users u ON u.id = g.user_id
           WHERE g.status IN ('won', 'cashed_out')
             AND g.payout_amount > 0
             AND (
               (g.game_type = 'quarry' AND (json_extract(g.state_json, '$.rarity') IN ('rare', 'legendary') OR g.payout_amount >= 50))
               OR (g.game_type = 'codebreaker' AND g.payout_amount > 0)
               OR (g.game_type = 'mines' AND g.payout_amount >= g.bet_amount * 1.5)
               OR (g.game_type = 'wheel' AND COALESCE(CAST(json_extract(g.state_json, '$.multiplier') AS REAL), 0) >= 2)
               OR (g.game_type = 'blackjack' AND g.payout_amount >= g.bet_amount * 2)
               OR (g.game_type = 'hilo' AND g.payout_amount >= g.bet_amount * 1.5)
             )
           ORDER BY g.created_at DESC
           LIMIT 16`,
        )
        .all()
        .map((r) => ({
          id: r.id,
          gameType: r.game_type,
          playerName: r.display_name || r.username || 'Member',
          payout: Math.max(0, Number(r.payout_amount || 0)),
          createdAt: r.created_at,
        }));
      // Prefer game variety across the 3 featured ticker slots, falling back chronologically
      const seenTypes = new Set();
      const picked = [];
      for (const w of rawWins) {
        if (picked.length >= 3) break;
        if (!seenTypes.has(w.gameType)) {
          seenTypes.add(w.gameType);
          picked.push(w);
        }
      }
      for (const w of rawWins) {
        if (picked.length >= 3) break;
        if (!picked.some((p) => p.id === w.id)) picked.push(w);
      }
      recentWins = picked;
    } catch {
      /* ignore if economy_game_sessions absent */
    }

    arcade = {
      enabled: Boolean(ecoCfg.enabled && gCfg.enabled !== false),
      currencySymbol,
      totalPlays,
      games,
      recentWins,
    };
  } catch {
    /* ignore if economy tables absent */
  }

  return {
    blog: { totalPosts, totalCategories, totalSeries, latestPosts, topCategories },
    circles,
    shanshi,
    arcade,
    notes: { totalNotes, latestNotes },
    archive: { totalPosts, years, topSeries },
    links: {
      totalLinks: Number(linkStats?.c || 0),
      rssCount: Number(linkStats?.rss || 0),
      featuredLinks,
      latestFeedItems,
    },
    guestbook: { totalMessages, latestMessages },
    domains,
    pages,
  };
}
