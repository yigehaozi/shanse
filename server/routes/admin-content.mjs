import { randomUUID } from 'node:crypto';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { can, hashPassword, signPostPreviewToken } from '../auth.mjs';
import { dispatchCircleNotification, extractMentions } from '../circles-notify.mjs';
import { awardAction, clawbackByRef, getEconomySettings } from '../economy.mjs';
import { enqueueAiInvocation } from '../ai-service.mjs';
import { getBizDate, shiftBizDate } from '../economy-config.mjs';
import { compileWeeklyDigest, getWeeklyDigestConfig, saveWeeklyDigestConfig } from '../weekly-digest.mjs';
import {
  ApiError,
  COMMENT_STATUSES,
  PAGE_STATUSES,
  POST_STATUSES,
  SUPPORTED_POST_LANGS,
  computeWordMatches,
  email,
  escapeLike,
  fields,
  gravatarAvatarUrl,
  invalid,
  isoDateOptional,
  normalizeSlug,
  pageParams,
  rawText,
  readJsonBody,
  readRawBody,
  safeUrl,
  strictSlug,
  text,
  writeAuditLog,
} from '../http-utils.mjs';
import { computeReadingMetrics, deriveExcerpt, renderArticleMarkdown, renderCommentMarkdown } from '../markdown.mjs';
import {
  MAX_UPLOAD_BYTES,
  countMediaReferences,
  deleteStoredMedia,
  formatMediaRow,
  parseMultipart,
  saveUploadedImage,
} from '../media.mjs';
import { formatPostSummary, getPublishedCommentCounts, getTagsForPosts, publicAuthor } from '../queries.mjs';
import { syncAllFriendFeeds } from '../rss-aggregator.mjs';
import { getSiteSettings } from '../settings.mjs';
import { getWords } from './guestbook.mjs';

const BASE = '/api/admin';
const RESERVED_PAGE_SLUGS = new Set([
  'admin',
  'api',
  'posts',
  'notes',
  'circles',
  'c',
  'archive',
  'links',
  'categories',
  'tags',
  'series',
  'authors',
  'u',
  'guestbook',
  'domains',
  'observatory',
  'uploads',
  'rss.xml',
  'feed.json',
  'llms.txt',
  'sitemap.xml',
  'unsubscribe',
  'login',
  'register',
  'me',
  'notifications',
  'verify-email',
  'reset-password',
]);

const DOMAIN_SIGILS = new Set([
  'torus-link',
  'singularity',
  'lattice',
  'icosahedron',
  'star-prism',
  'helix',
  'gyro-rings',
  'torus-knot',
  'crystal',
]);
const DOMAIN_TIERS = new Set(['active', 'vault', 'inquire']);

function isPrivateOrReservedIp(ipStr) {
  const family = isIP(ipStr);
  if (family === 4) {
    const parts = ipStr.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    const low = ipStr.toLowerCase();
    if (low === '::' || low === '::1') return true;
    if (low.startsWith('fc') || low.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(low)) return true;
    if (low.startsWith('ff')) return true;
    if (low.startsWith('::ffff:')) {
      const v4 = low.slice(7);
      if (isIP(v4) === 4) return isPrivateOrReservedIp(v4);
    }
    return false;
  }
  return true;
}

async function assertPublicHttpUrl(rawUrl, { skipDnsLookup = false } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('invalid_url');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('invalid_protocol');
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('blocked_private_host');
  }
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error('blocked_private_ip');
    return parsed;
  }
  if (skipDnsLookup) return parsed;
  const addrs = await dnsLookup(host, { all: true });
  if (!addrs.length) throw new Error('dns_failed');
  for (const entry of addrs) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error('blocked_private_ip');
    }
  }
  return parsed;
}

async function probeExternalFriendLink(rawUrl, { fetchImpl = null } = {}) {
  const start = Date.now();
  const doFetch = fetchImpl || fetch;
  let currentUrl = rawUrl;
  for (let hop = 0; hop < 4; hop++) {
    let parsed;
    try {
      parsed = await assertPublicHttpUrl(currentUrl, { skipDnsLookup: Boolean(fetchImpl) });
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
      const reason =
        code === 'ENOTFOUND' || code === 'EAI_AGAIN'
          ? 'dns_failed'
          : err instanceof Error
            ? err.message
            : 'unreachable';
      return {
        healthStatus: 'unreachable',
        healthCode: 0,
        healthLatencyMs: Date.now() - start,
        error: reason,
      };
    }
    const tryReq = async (method) =>
      doFetch(parsed.href, {
        method,
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent': 'Shanse-link-checker/1.0 (+https://example.com/links)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
    let res;
    try {
      res = await tryReq('HEAD');
      if (res.status >= 400) {
        await res.body?.cancel?.().catch(() => {});
        res = await tryReq('GET');
      }
    } catch (err) {
      return {
        healthStatus: 'unreachable',
        healthCode: 0,
        healthLatencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'timeout',
      };
    }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      await res.body?.cancel?.().catch(() => {});
      if (!loc) break;
      try {
        currentUrl = new URL(loc, parsed.href).href;
      } catch {
        break;
      }
      continue;
    }
    await res.body?.cancel?.().catch(() => {});
    const latency = Date.now() - start;
    const ok = res.status >= 200 && res.status < 400;
    return {
      healthStatus: ok ? 'healthy' : 'unhealthy',
      healthCode: res.status,
      healthLatencyMs: latency,
    };
  }
  return {
    healthStatus: 'unhealthy',
    healthCode: 310,
    healthLatencyMs: Date.now() - start,
  };
}

function syncPostTags(db, postId, tagNamesOrSlugs = []) {
  db.prepare('DELETE FROM post_tags WHERE post_id = ?').run(postId);
  if (!Array.isArray(tagNamesOrSlugs) || !tagNamesOrSlugs.length) return;
  const now = new Date().toISOString();
  const seen = new Set();
  for (const raw of tagNamesOrSlugs.slice(0, 20)) {
    const name = String(raw || '').trim().slice(0, 40);
    if (!name) continue;
    const slug = normalizeSlug(name, 'tag');
    if (seen.has(slug)) continue;
    seen.add(slug);
    let tag = db.prepare('SELECT id FROM tags WHERE slug = ? OR lower(name) = ?').get(slug, name.toLowerCase());
    if (!tag) {
      const id = randomUUID();
      db.prepare('INSERT INTO tags (id, slug, name, created_at) VALUES (?, ?, ?, ?)').run(id, slug, name, now);
      tag = { id };
    }
    db.prepare('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)').run(postId, tag.id);
  }
}

function createRevision(db, post, editorId, summary = '') {
  db.prepare(
    `INSERT INTO post_revisions (id, post_id, editor_id, title, excerpt, content_md, cover_url, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    post.id,
    editorId ?? null,
    post.title,
    post.excerpt,
    post.content_md,
    post.cover_url,
    String(summary || '').slice(0, 160),
    new Date().toISOString(),
  );
  // Keep latest 50 revisions per post
  db.prepare(
    `DELETE FROM post_revisions WHERE post_id = ? AND id NOT IN (
       SELECT id FROM post_revisions WHERE post_id = ? ORDER BY created_at DESC LIMIT 50
     )`,
  ).run(post.id, post.id);
}

function getHydratedPost(db, id) {
  const row = db
    .prepare(
      `SELECT p.*, c.slug AS category_slug, c.name AS category_name,
              u.username AS author_username, u.display_name AS author_display_name,
              u.email AS author_email, u.avatar_url AS author_avatar_url,
              u.bio AS author_bio, u.role AS author_role
       FROM posts p
       LEFT JOIN categories c ON c.id = p.category_id
       JOIN users u ON u.id = p.author_id
       WHERE p.id = ?`,
    )
    .get(id);
  if (!row) return null;
  const tagMap = getTagsForPosts(db, [row.id]);
  const commentMap = getPublishedCommentCounts(db, [row.id]);
  return {
    ...formatPostSummary(row, tagMap.get(row.id) || [], commentMap.get(row.id) || 0, {
      redactProtectedExcerpt: false,
      db,
    }),
    contentMd: row.content_md,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    hasAccessPassword: Boolean(row.access_password_hash),
    passwordHint: row.password_hint || '',
  };
}

function formatAdminComment(row, currentWords) {
  return {
    id: row.id,
    postId: row.post_id,
    postSlug: row.post_slug,
    postTitle: row.post_title,
    parentId: row.parent_id,
    replyToId: row.reply_to_id,
    replyToName: row.reply_to_name || null,
    isAdminReply: Boolean(row.is_admin_reply),
    staffRole: row.staff_role || null,
    name: row.name,
    email: row.email,
    website: row.website,
    body: row.body,
    bodyHtml: renderCommentMarkdown(row.body),
    seed: row.seed,
    avatarUrl: row.staff_avatar_url || gravatarAvatarUrl(row.email),
    avatarFrame: row.staff_avatar_frame || '',
    status: row.status,
    notifyReplies: Boolean(row.notify_replies),
    unsubscribed: Boolean(row.unsubscribed),
    matches: computeWordMatches([row.name, row.body, row.website], currentWords),
    createdAt: row.created_at,
    publishedAt: row.published_at,
  };
}

export async function handleAdminContentRoutes(ctx) {
  const { req, url, path, method, db, config, send, auth, notify, ip } = ctx;
  if (!path.startsWith(`${BASE}/`)) return false;

  // ── 1. Dashboard Overview ─────────────────────────────────────────────────
  if (method === 'GET' && path === `${BASE}/dashboard`) {
    const user = auth.requirePermission(req, 'dashboard:view');
    const nowIso = new Date().toISOString();
    const postCounts = { draft: 0, scheduled: 0, published: 0, archived: 0, total: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM posts GROUP BY status').all()) {
      postCounts[r.status] = r.c;
      postCounts.total += r.c;
    }
    const commentCounts = { pending: 0, published: 0, rejected: 0, total: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM comments GROUP BY status').all()) {
      commentCounts[r.status] = r.c;
      commentCounts.total += r.c;
    }
    const guestbookCounts = { pending: 0, published: 0, rejected: 0, total: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM messages GROUP BY status').all()) {
      guestbookCounts[r.status] = r.c;
      guestbookCounts.total += r.c;
    }
    const linkCounts = { pending: 0, approved: 0, rejected: 0, total: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM friend_links GROUP BY status').all()) {
      linkCounts[r.status] = r.c;
      linkCounts.total += r.c;
    }
    const pageCounts = { draft: 0, published: 0, total: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM pages GROUP BY status').all()) {
      pageCounts[r.status] = r.c;
      pageCounts.total += r.c;
    }
    const annRow = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN enabled = 1
                          AND (starts_at IS NULL OR starts_at = '' OR starts_at <= ?)
                          AND (ends_at IS NULL OR ends_at = '' OR ends_at >= ?)
                         THEN 1 ELSE 0 END) AS active
         FROM announcements`,
      )
      .get(nowIso, nowIso);
    const totals = db
      .prepare(
        `SELECT COALESCE(SUM(view_count), 0) AS views,
                COALESCE(SUM(like_count), 0) AS likes,
                COALESCE(SUM(CASE WHEN status = 'published' THEN word_count ELSE 0 END), 0) AS words
         FROM posts`,
      )
      .get();
    const mediaCount = db.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(size_bytes), 0) AS bytes FROM media').get();
    const failedNotifications = db
      .prepare("SELECT COUNT(*) AS c FROM notification_jobs WHERE status = 'failed'")
      .get().c;

    const topPostRows = db
      .prepare(
        `SELECT p.id, p.slug, p.title, p.status, p.lang, p.pinned, p.reading_minutes,
                p.view_count, p.like_count, p.published_at, c.name AS category_name
         FROM posts p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.status = 'published'
         ORDER BY p.view_count DESC, p.like_count DESC
         LIMIT 6`,
      )
      .all();
    const commentCountMap = getPublishedCommentCounts(
      db,
      topPostRows.map((r) => r.id),
    );
    const topPosts = topPostRows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      categoryName: r.category_name || '',
      lang: r.lang || 'zh',
      pinned: Boolean(r.pinned),
      readingMinutes: r.reading_minutes || 1,
      viewCount: r.view_count,
      likeCount: r.like_count,
      commentCount: commentCountMap.get(r.id) || 0,
      publishedAt: r.published_at,
    }));

    const categories = db
      .prepare(
        `SELECT c.id, c.slug, c.name, COUNT(p.id) AS count
         FROM categories c
         LEFT JOIN posts p ON p.category_id = c.id AND p.status = 'published'
         GROUP BY c.id
         ORDER BY count DESC, c.sort_order ASC, c.name ASC`,
      )
      .all()
      .map((r) => ({ id: r.id, slug: r.slug, name: r.name, count: r.count }));

    const langs = db
      .prepare(
        `SELECT lang, COUNT(*) AS count
         FROM posts
         WHERE status = 'published'
         GROUP BY lang
         ORDER BY count DESC, lang ASC`,
      )
      .all()
      .map((r) => ({ lang: r.lang || 'zh', count: r.count }));

    const scheduledPosts = db
      .prepare(
        `SELECT id, slug, title, scheduled_at
         FROM posts
         WHERE status = 'scheduled'
         ORDER BY scheduled_at ASC
         LIMIT 4`,
      )
      .all()
      .map((r) => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        scheduledAt: r.scheduled_at,
      }));

    const recentCommentRows = db
      .prepare(
        `SELECT c.id, c.name, c.email, c.body, c.seed, c.status, c.is_admin_reply, c.created_at,
                p.title AS post_title, p.slug AS post_slug,
                u.avatar_url AS user_avatar_url, u.avatar_frame AS user_avatar_frame
         FROM comments c
         JOIN posts p ON p.id = c.post_id
         LEFT JOIN users u ON u.id = c.author_user_id
         ORDER BY c.created_at DESC
         LIMIT 6`,
      )
      .all()
      .map((r) => ({
        kind: 'comment',
        id: r.id,
        name: r.name,
        body: r.body,
        seed: r.seed,
        avatarUrl: r.user_avatar_url || gravatarAvatarUrl(r.email, 64),
        avatarFrame: r.user_avatar_frame || '',
        status: r.status,
        isAdminReply: Boolean(r.is_admin_reply),
        postTitle: r.post_title,
        postSlug: r.post_slug,
        createdAt: r.created_at,
      }));

    const recentGuestbookRows = db
      .prepare(
        `SELECT m.id, m.name, m.email, m.body, m.seed, m.status, m.created_at,
                u.avatar_url AS user_avatar_url, u.avatar_frame AS user_avatar_frame
         FROM messages m
         LEFT JOIN users u ON u.id = m.author_user_id
         ORDER BY m.created_at DESC
         LIMIT 6`,
      )
      .all()
      .map((r) => ({
        kind: 'guestbook',
        id: r.id,
        name: r.name,
        body: r.body,
        seed: r.seed,
        avatarUrl: r.user_avatar_url || gravatarAvatarUrl(r.email, 64),
        avatarFrame: r.user_avatar_frame || '',
        status: r.status,
        isAdminReply: false,
        postTitle: '',
        postSlug: '',
        createdAt: r.created_at,
      }));

    const recentInteractions = [...recentCommentRows, ...recentGuestbookRows]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 6);

    const settings = getSiteSettings(db);
    const activeUsers = db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active'").get().c;
    const activeStaff = db
      .prepare("SELECT COUNT(*) AS c FROM users WHERE role IN ('admin', 'editor', 'moderator') AND status = 'active'")
      .get().c;
    const activeMembers = db
      .prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'member' AND status = 'active'")
      .get().c;
    const activeWords = db.prepare('SELECT COUNT(*) AS c FROM words WHERE enabled = 1').get().c;
    const noteCounts = { draft: 0, published: 0, total: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM pulse_notes GROUP BY status').all()) {
      noteCounts[r.status] = r.c;
      noteCounts.total += r.c;
    }
    const subscriberCounts = { pending: 0, active: 0, unsubscribed: 0, total: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM subscribers GROUP BY status').all()) {
      subscriberCounts[r.status] = r.c;
      subscriberCounts.total += r.c;
    }
    const domainInquiryCounts = { pending: 0, contacted: 0, archived: 0, total: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM domain_inquiries GROUP BY status').all()) {
      domainInquiryCounts[r.status] = r.c;
      domainInquiryCounts.total += r.c;
    }

    let circleCounts = { pendingCircles: 0, openReports: 0 };
    try {
      const pendingCircles =
        db.prepare("SELECT COUNT(*) AS c FROM circles WHERE status = 'pending_approval'").get()?.c || 0;
      const openReports =
        db.prepare("SELECT COUNT(*) AS c FROM circle_reports WHERE status = 'open'").get()?.c || 0;
      circleCounts = { pendingCircles, openReports };
    } catch {
      /* ignore if circles tables absent */
    }

    const pendingApprovalMembers =
      db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'member' AND status = 'pending_approval'").get()?.c ||
      0;

    let pendingGeoAppeals = 0;
    try {
      pendingGeoAppeals =
        db.prepare("SELECT COUNT(*) AS c FROM geo_appeals WHERE status = 'pending'").get()?.c || 0;
    } catch {
      /* ignore if geo_appeals table absent */
    }

    const recentAudit = can(user, 'audit:read')
      ? db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 8').all().map((r) => ({
          id: r.id,
          username: r.username,
          action: r.action,
          targetType: r.target_type,
          targetId: r.target_id,
          createdAt: r.created_at,
        }))
      : [];

    const ecoCfg = getEconomySettings(db);
    const ecoToday = getBizDate(nowIso, ecoCfg.timezone);
    const ecoTotals = db
      .prepare('SELECT COALESCE(SUM(coin_balance), 0) AS bal, SUM(CASE WHEN coin_balance > 0 THEN 1 ELSE 0 END) AS holders FROM users')
      .get();
    const ecoTodayRow = db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS minted,
                COALESCE(SUM(CASE WHEN delta < 0 THEN ABS(delta) ELSE 0 END), 0) AS spent
         FROM coin_ledger WHERE biz_date = ?`,
      )
      .get(ecoToday);
    const ecoCheckinsToday = Number(
      db.prepare('SELECT COUNT(*) AS c FROM coin_checkins WHERE checkin_date = ?').get(ecoToday)?.c || 0,
    );
    const ecoMedalsOwned = Number(db.prepare('SELECT COUNT(*) AS c FROM user_medals').get()?.c || 0);
    const ecoGamesPlayed = Number(db.prepare('SELECT COUNT(*) AS c FROM economy_game_sessions').get()?.c || 0);
    const ecoUidsForSale = Number(
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM uid_reservations r
           WHERE r.enabled = 1 AND r.action = 'reserve' AND r.kind = 'exact' AND r.for_sale = 1 AND r.coin_price > 0
             AND NOT EXISTS (SELECT 1 FROM users u WHERE u.uid = r.uid_start)`,
        )
        .get()?.c || 0,
    );

    send(200, {
      posts: postCounts,
      notes: noteCounts,
      subscribers: subscriberCounts,
      domainInquiries: domainInquiryCounts,
      circles: circleCounts,
      members: { pendingApproval: pendingApprovalMembers },
      economy: {
        enabled: ecoCfg.enabled,
        currencySymbol: ecoCfg.currencySymbol,
        circulatingBalance: Number(ecoTotals?.bal || 0),
        holdersCount: Number(ecoTotals?.holders || 0),
        todayMinted: Number(ecoTodayRow?.minted || 0),
        todaySpent: Number(ecoTodayRow?.spent || 0),
        checkinsToday: ecoCheckinsToday,
        medalsOwned: ecoMedalsOwned,
        uidsForSale: ecoUidsForSale,
        gamesPlayed: ecoGamesPlayed,
      },
      geoAppeals: { pending: pendingGeoAppeals },
      comments: commentCounts,
      guestbook: guestbookCounts,
      links: linkCounts,
      pages: pageCounts,
      announcements: { active: annRow?.active || 0, total: annRow?.total || 0 },
      views: totals.views,
      likes: totals.likes,
      words: totals.words,
      media: { count: mediaCount.c, bytes: mediaCount.bytes },
      failedNotifications,
      topPosts,
      categories,
      langs,
      scheduledPosts,
      recentInteractions,
      system: {
        smtpEnabled: Boolean(settings.smtp?.enabled),
        webhookEnabled: Boolean(settings.webhook?.enabled),
        webhookPreset: settings.webhook?.preset || 'generic',
        commentModeration: settings.commentModeration || 'pre_moderated',
        guestbookModeration: settings.guestbookModeration || 'pre_moderated',
        totpEnabled: Boolean(user.totp_enabled),
        activeUsers,
        activeStaff,
        activeMembers,
        activeWords,
        serverTime: nowIso,
      },
      recentAudit,
    });
    return true;
  }

  // ── 1b. Dashboard 14-Day Community & Economy Trends ───────────────────────
  if (method === 'GET' && path === `${BASE}/dashboard/trends`) {
    auth.requirePermission(req, 'dashboard:view');
    const rawDays = Math.round(Number(url.searchParams.get('days') || 14));
    const days = Number.isFinite(rawDays) ? Math.min(30, Math.max(7, rawDays)) : 14;
    const ecoCfg = getEconomySettings(db);
    const tz = ecoCfg.timezone || 'Asia/Shanghai';
    const todayBizDate = getBizDate(new Date(), tz);
    const startDate = shiftBizDate(todayBizDate, -(days - 1));
    const cutoffIso = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000).toISOString();

    const bucketsMap = new Map();
    const dates = [];
    for (let i = 0; i < days; i += 1) {
      const d = shiftBizDate(startDate, i);
      dates.push(d);
      bucketsMap.set(d, {
        date: d,
        newUsers: 0,
        forumThreads: 0,
        forumReplies: 0,
        shanshiMinted: 0,
        shanshiBurned: 0,
        arcadeNet: 0,
      });
    }

    for (const row of db.prepare('SELECT created_at FROM users WHERE created_at >= ? AND COALESCE(is_ai, 0) = 0').all(cutoffIso)) {
      const b = bucketsMap.get(getBizDate(row.created_at, tz));
      if (b) b.newUsers += 1;
    }
    for (const row of db.prepare("SELECT created_at FROM circle_threads WHERE status = 'published' AND created_at >= ?").all(cutoffIso)) {
      const b = bucketsMap.get(getBizDate(row.created_at, tz));
      if (b) b.forumThreads += 1;
    }
    for (const row of db.prepare("SELECT created_at FROM circle_replies WHERE status = 'published' AND created_at >= ?").all(cutoffIso)) {
      const b = bucketsMap.get(getBizDate(row.created_at, tz));
      if (b) b.forumReplies += 1;
    }
    for (const row of db
      .prepare(
        `SELECT biz_date,
                COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS minted,
                COALESCE(SUM(CASE WHEN delta < 0 THEN ABS(delta) ELSE 0 END), 0) AS burned
         FROM coin_ledger
         WHERE biz_date >= ? AND biz_date <= ?
         GROUP BY biz_date`,
      )
      .all(startDate, todayBizDate)) {
      const b = bucketsMap.get(row.biz_date);
      if (b) {
        b.shanshiMinted = Number(row.minted || 0);
        b.shanshiBurned = Number(row.burned || 0);
      }
    }
    for (const row of db
      .prepare(
        `SELECT biz_date,
                COALESCE(SUM(bet_amount - payout_amount), 0) AS net_sink
         FROM economy_game_sessions
         WHERE biz_date >= ? AND biz_date <= ?
         GROUP BY biz_date`,
      )
      .all(startDate, todayBizDate)) {
      const b = bucketsMap.get(row.biz_date);
      if (b) b.arcadeNet = Number(row.net_sink || 0);
    }

    send(200, {
      days,
      todayBizDate,
      currencySymbol: ecoCfg.currencySymbol || 'SS',
      buckets: dates.map((d) => bucketsMap.get(d)),
    });
    return true;
  }

  // ── 2. Posts CRUD + Revisions + Rollback ──────────────────────────────────
  if (method === 'GET' && path === `${BASE}/posts`) {
    auth.requirePermission(req, 'posts:read');
    const { offset, limit } = pageParams(url, 20);
    const status = url.searchParams.get('status') ?? 'all';
    const q = url.searchParams.get('q')?.trim() ?? '';
    const category = url.searchParams.get('category')?.trim() ?? '';
    const author = url.searchParams.get('author')?.trim() ?? '';
    if (![...POST_STATUSES, 'all'].includes(status)) invalid();

    const where = ['1 = 1'];
    const params = [];
    if (status !== 'all') {
      where.push('p.status = ?');
      params.push(status);
    }
    if (category) {
      where.push('c.slug = ?');
      params.push(category);
    }
    if (author) {
      where.push('u.username = ?');
      params.push(author);
    }
    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push("(p.title LIKE ? ESCAPE '\\' OR p.slug LIKE ? ESCAPE '\\' OR p.excerpt LIKE ? ESCAPE '\\')");
      params.push(like, like, like);
    }

    const whereSql = where.join(' AND ');
    const rows = db
      .prepare(
        `SELECT p.*, c.slug AS category_slug, c.name AS category_name,
                u.username AS author_username, u.display_name AS author_display_name,
                u.email AS author_email, u.avatar_url AS author_avatar_url,
                u.bio AS author_bio, u.role AS author_role
         FROM posts p
         LEFT JOIN categories c ON c.id = p.category_id
         JOIN users u ON u.id = p.author_id
         WHERE ${whereSql}
         ORDER BY p.pinned DESC, p.updated_at DESC, p.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit + 1, offset);

    const ids = rows.slice(0, limit).map((r) => r.id);
    const tagMap = getTagsForPosts(db, ids);
    const commentMap = getPublishedCommentCounts(db, ids);
    const counts = { draft: 0, scheduled: 0, published: 0, archived: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM posts GROUP BY status').all()) {
      counts[r.status] = r.c;
    }

    send(200, {
      posts: rows.slice(0, limit).map((r) =>
        formatPostSummary(r, tagMap.get(r.id) || [], commentMap.get(r.id) || 0, { redactProtectedExcerpt: false, db }),
      ),
      counts,
      hasMore: rows.length > limit,
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/posts`) {
    const user = auth.requirePermission(req, 'posts:create');
    const input = await readJsonBody(req, 512 * 1024);
    fields(
      input,
      [
        'title',
        'slug',
        'excerpt',
        'contentMd',
        'coverUrl',
        'lang',
        'status',
        'pinned',
        'allowComments',
        'categoryId',
        'seriesId',
        'seriesOrder',
        'tags',
        'seoTitle',
        'seoDescription',
        'accessPassword',
        'passwordHint',
        'scheduledAt',
        'publishedAt',
        'revisionSummary',
      ],
      ['title', 'contentMd'],
    );

    const title = text(input.title, 200);
    const contentMd = rawText(input.contentMd, 300_000);
    const slug = input.slug ? strictSlug(input.slug) : normalizeSlug(title, 'post');
    const dup = db.prepare('SELECT id FROM posts WHERE slug = ?').get(slug);
    if (dup) throw new ApiError(409, 'slug_exists');

    const status = input.status ?? 'draft';
    if (!POST_STATUSES.includes(status)) invalid();
    const lang = input.lang ?? 'zh';
    if (!SUPPORTED_POST_LANGS.includes(lang)) invalid();

    const excerpt = input.excerpt ? text(input.excerpt, 600, { allowEmpty: true }) : deriveExcerpt(contentMd);
    const coverUrl = safeUrl(input.coverUrl ?? '', { allowRelative: true, max: 512 });
    const seoTitle = text(input.seoTitle ?? '', 200, { allowEmpty: true });
    const seoDescription = text(input.seoDescription ?? '', 400, { allowEmpty: true });
    const pinned = Boolean(input.pinned);
    const allowComments = input.allowComments !== false;
    const categoryId = input.categoryId ? String(input.categoryId) : null;
    if (categoryId && !db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId)) invalid();
    const seriesId = input.seriesId ? String(input.seriesId) : null;
    if (seriesId && !db.prepare('SELECT id FROM series WHERE id = ?').get(seriesId)) invalid();
    const seriesOrder = Number.isFinite(Number(input.seriesOrder)) ? Math.trunc(Number(input.seriesOrder)) : 0;

    const rawPass = typeof input.accessPassword === 'string' ? input.accessPassword.trim().slice(0, 120) : '';
    const accessPasswordHash = rawPass ? await hashPassword(rawPass) : '';
    const passwordHint = text(input.passwordHint ?? '', 120, { allowEmpty: true });

    const scheduledAt = isoDateOptional(input.scheduledAt);
    if (status === 'scheduled' && !scheduledAt) invalid('scheduled_at_required');

    const now = new Date().toISOString();
    const publishedAt = status === 'published' ? isoDateOptional(input.publishedAt) || now : null;
    const { wordCount, readingMinutes } = computeReadingMetrics(contentMd);
    const id = randomUUID();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO posts (
          id, slug, title, excerpt, content_md, cover_url, lang, status, pinned, allow_comments,
          author_id, category_id, series_id, series_order, word_count, reading_minutes, seo_title, seo_description,
          access_password_hash, password_hint,
          published_at, scheduled_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        slug,
        title,
        excerpt,
        contentMd,
        coverUrl,
        lang,
        status,
        pinned ? 1 : 0,
        allowComments ? 1 : 0,
        user.id,
        categoryId,
        seriesId,
        seriesOrder,
        wordCount,
        readingMinutes,
        seoTitle,
        seoDescription,
        accessPasswordHash,
        passwordHint,
        publishedAt,
        status === 'scheduled' ? scheduledAt : null,
        now,
        now,
      );
      syncPostTags(db, id, input.tags || []);
      const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
      createRevision(db, row, user.id, input.revisionSummary || 'Initial version');
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    writeAuditLog(db, { user, action: 'post.create', targetType: 'post', targetId: id, detail: { slug, status }, ip });
    send(201, { post: getHydratedPost(db, id) });
    return true;
  }

  // Batch post status update or deletion (/api/admin/posts/batch)
  if (method === 'POST' && path === `${BASE}/posts/batch`) {
    const user = auth.requirePermission(req, 'posts:manage_own');
    const input = await readJsonBody(req, 32768);
    fields(input, ['ids', 'action']);
    if (!Array.isArray(input.ids) || input.ids.length === 0 || input.ids.length > 50) invalid('invalid_ids');
    const action = String(input.action || '');
    if (!['publish', 'draft', 'archive', 'delete'].includes(action)) invalid('invalid_action');
    const uniqueIds = [...new Set(input.ids.map((v) => String(v || '').trim()).filter(Boolean))];
    if (uniqueIds.length === 0) invalid('invalid_ids');

    const rows = db
      .prepare(`SELECT id, author_id, slug, status, published_at FROM posts WHERE id IN (${uniqueIds.map(() => '?').join(',')})`)
      .all(...uniqueIds);
    for (const row of rows) {
      if (row.author_id !== user.id && !can(user, 'posts:manage_all')) {
        throw new ApiError(403, 'forbidden');
      }
    }

    const now = new Date().toISOString();
    const targetIds = rows.map((r) => r.id);
    if (targetIds.length > 0) {
      db.exec('BEGIN IMMEDIATE');
      try {
        if (action === 'delete') {
          const delStmt = db.prepare('DELETE FROM posts WHERE id = ?');
          for (const tid of targetIds) delStmt.run(tid);
        } else {
          const nextStatus = action === 'publish' ? 'published' : action === 'archive' ? 'archived' : 'draft';
          const updStmt = db.prepare(
            `UPDATE posts
             SET status = ?,
                 published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE published_at END,
                 scheduled_at = NULL,
                 updated_at = ?
             WHERE id = ?`,
          );
          for (const tid of targetIds) updStmt.run(nextStatus, nextStatus, now, now, tid);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }

    writeAuditLog(db, {
      user,
      action: 'post.batch',
      targetType: 'post',
      targetId: targetIds[0] || 'batch',
      detail: { action, count: targetIds.length, ids: targetIds },
      ip,
    });
    send(200, { affected: targetIds.length, action });
    return true;
  }

  // Duplicate post into a new draft (/api/admin/posts/:id/duplicate)
  const postDuplicateMatch = /^\/api\/admin\/posts\/([^/]+)\/duplicate$/.exec(path);
  if (method === 'POST' && postDuplicateMatch) {
    const user = auth.requirePermission(req, 'posts:create');
    const sourceId = decodeURIComponent(postDuplicateMatch[1]);
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    const orig = db.prepare('SELECT * FROM posts WHERE id = ?').get(sourceId);
    if (!orig) throw new ApiError(404, 'not_found');

    const baseSlug = `${orig.slug}-copy`.slice(0, 110);
    let nextSlug = baseSlug;
    let suffix = 2;
    while (db.prepare('SELECT id FROM posts WHERE slug = ?').get(nextSlug)) {
      nextSlug = `${baseSlug.slice(0, 102)}-${suffix++}`;
      if (suffix > 50) {
        nextSlug = `${baseSlug.slice(0, 100)}-${randomUUID().slice(0, 6)}`;
        break;
      }
    }

    const nextId = randomUUID();
    const nextTitle = `${orig.title}（副本）`.slice(0, 200);
    const now = new Date().toISOString();
    const { wordCount, readingMinutes } = computeReadingMetrics(orig.content_md);
    const origTags = db
      .prepare('SELECT tag_id FROM post_tags WHERE post_id = ?')
      .all(orig.id)
      .map((r) => r.tag_id);

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO posts (
          id, slug, title, excerpt, content_md, cover_url, lang, status, pinned, allow_comments,
          author_id, category_id, series_id, series_order, word_count, reading_minutes, seo_title, seo_description,
          access_password_hash, password_hint,
          published_at, scheduled_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', NULL, NULL, ?, ?)`,
      ).run(
        nextId,
        nextSlug,
        nextTitle,
        orig.excerpt,
        orig.content_md,
        orig.cover_url,
        orig.lang,
        orig.allow_comments,
        user.id,
        orig.category_id,
        orig.series_id ?? null,
        orig.series_order ?? 0,
        wordCount,
        readingMinutes,
        orig.seo_title,
        orig.seo_description,
        now,
        now,
      );
      const tagInsert = db.prepare('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)');
      for (const tagId of origTags) tagInsert.run(nextId, tagId);
      const cloned = db.prepare('SELECT * FROM posts WHERE id = ?').get(nextId);
      createRevision(db, cloned, user.id, `Duplicated from /posts/${orig.slug}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    writeAuditLog(db, {
      user,
      action: 'post.duplicate',
      targetType: 'post',
      targetId: nextId,
      detail: { sourceId: orig.id, slug: nextSlug },
      ip,
    });
    send(201, { post: getHydratedPost(db, nextId) });
    return true;
  }

  const postItemMatch = /^\/api\/admin\/posts\/([^/]+)$/.exec(path);
  if (postItemMatch) {
    const id = decodeURIComponent(postItemMatch[1]);
    if (method === 'GET') {
      auth.requirePermission(req, 'posts:read');
      const post = getHydratedPost(db, id);
      if (!post) throw new ApiError(404, 'not_found');
      send(200, { post });
      return true;
    }

    const user = auth.requirePermission(req, 'posts:manage_own');
    const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
    if (!existing) throw new ApiError(404, 'not_found');
    if (existing.author_id !== user.id && !can(user, 'posts:manage_all')) {
      throw new ApiError(403, 'forbidden');
    }

    if (method === 'DELETE') {
      const input = await readJsonBody(req, 4096);
      fields(input, []);
      db.prepare('DELETE FROM posts WHERE id = ?').run(id);
      writeAuditLog(db, {
        user,
        action: 'post.delete',
        targetType: 'post',
        targetId: id,
        detail: { slug: existing.slug, title: existing.title },
        ip,
      });
      send(200, { deleted: true });
      return true;
    }

    if (method === 'PATCH') {
      const input = await readJsonBody(req, 512 * 1024);
      fields(
        input,
        [
          'title',
          'slug',
          'excerpt',
          'contentMd',
          'coverUrl',
          'lang',
          'status',
          'pinned',
          'allowComments',
          'categoryId',
          'seriesId',
          'seriesOrder',
          'tags',
          'seoTitle',
          'seoDescription',
          'accessPassword',
          'clearAccessPassword',
          'passwordHint',
          'scheduledAt',
          'publishedAt',
          'revisionSummary',
          'saveRevision',
        ],
        [],
      );

      const title = 'title' in input ? text(input.title, 200) : existing.title;
      const contentMd = 'contentMd' in input ? rawText(input.contentMd, 300_000) : existing.content_md;
      const slug = 'slug' in input ? strictSlug(input.slug) : existing.slug;
      if (slug !== existing.slug) {
        const dup = db.prepare('SELECT id FROM posts WHERE slug = ? AND id != ?').get(slug, id);
        if (dup) throw new ApiError(409, 'slug_exists');
      }
      const status = 'status' in input ? input.status : existing.status;
      if (!POST_STATUSES.includes(status)) invalid();
      const lang = 'lang' in input ? input.lang : existing.lang;
      if (!SUPPORTED_POST_LANGS.includes(lang)) invalid();

      const excerpt =
        'excerpt' in input
          ? text(input.excerpt, 600, { allowEmpty: true }) || deriveExcerpt(contentMd)
          : existing.excerpt;
      const coverUrl =
        'coverUrl' in input ? safeUrl(input.coverUrl ?? '', { allowRelative: true, max: 512 }) : existing.cover_url;
      const seoTitle = 'seoTitle' in input ? text(input.seoTitle ?? '', 200, { allowEmpty: true }) : existing.seo_title;
      const seoDescription =
        'seoDescription' in input
          ? text(input.seoDescription ?? '', 400, { allowEmpty: true })
          : existing.seo_description;
      const pinned = 'pinned' in input ? Boolean(input.pinned) : Boolean(existing.pinned);
      const allowComments = 'allowComments' in input ? Boolean(input.allowComments) : Boolean(existing.allow_comments);
      const categoryId =
        'categoryId' in input ? (input.categoryId ? String(input.categoryId) : null) : existing.category_id;
      if (categoryId && !db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId)) invalid();
      const seriesId =
        'seriesId' in input ? (input.seriesId ? String(input.seriesId) : null) : existing.series_id ?? null;
      if (seriesId && !db.prepare('SELECT id FROM series WHERE id = ?').get(seriesId)) invalid();
      const seriesOrder =
        'seriesOrder' in input && Number.isFinite(Number(input.seriesOrder))
          ? Math.trunc(Number(input.seriesOrder))
          : existing.series_order ?? 0;

      let accessPasswordHash = existing.access_password_hash || '';
      if (input.clearAccessPassword) {
        accessPasswordHash = '';
      } else if ('accessPassword' in input && typeof input.accessPassword === 'string' && input.accessPassword.trim()) {
        accessPasswordHash = await hashPassword(input.accessPassword.trim().slice(0, 120));
      }
      const passwordHint =
        'passwordHint' in input
          ? text(input.passwordHint ?? '', 120, { allowEmpty: true })
          : existing.password_hint || '';

      const scheduledAt = 'scheduledAt' in input ? isoDateOptional(input.scheduledAt) : existing.scheduled_at;
      if (status === 'scheduled' && !scheduledAt) invalid('scheduled_at_required');

      const now = new Date().toISOString();
      let publishedAt = 'publishedAt' in input ? isoDateOptional(input.publishedAt) : existing.published_at;
      if (status === 'published' && !publishedAt) publishedAt = now;

      const { wordCount, readingMinutes } = computeReadingMetrics(contentMd);
      const contentChanged =
        title !== existing.title || contentMd !== existing.content_md || coverUrl !== existing.cover_url;

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(
          `UPDATE posts SET
            slug = ?, title = ?, excerpt = ?, content_md = ?, cover_url = ?, lang = ?,
            status = ?, pinned = ?, allow_comments = ?, category_id = ?, series_id = ?, series_order = ?,
            word_count = ?, reading_minutes = ?, seo_title = ?, seo_description = ?,
            access_password_hash = ?, password_hint = ?,
            published_at = ?, scheduled_at = ?, updated_at = ?
           WHERE id = ?`,
        ).run(
          slug,
          title,
          excerpt,
          contentMd,
          coverUrl,
          lang,
          status,
          pinned ? 1 : 0,
          allowComments ? 1 : 0,
          categoryId,
          seriesId,
          seriesOrder,
          wordCount,
          readingMinutes,
          seoTitle,
          seoDescription,
          accessPasswordHash,
          passwordHint,
          publishedAt,
          status === 'scheduled' ? scheduledAt : null,
          now,
          id,
        );
        if ('tags' in input) syncPostTags(db, id, input.tags || []);
        if (input.saveRevision !== false && (contentChanged || input.revisionSummary)) {
          const updated = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
          createRevision(db, updated, user.id, input.revisionSummary || '');
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }

      writeAuditLog(db, { user, action: 'post.update', targetType: 'post', targetId: id, detail: { slug, status }, ip });
      send(200, { post: getHydratedPost(db, id) });
      return true;
    }
  }

  // Broadcast published post to active newsletter subscribers
  const postBroadcastMatch = /^\/api\/admin\/posts\/([^/]+)\/broadcast$/.exec(path);
  if (method === 'POST' && postBroadcastMatch) {
    const user = auth.requirePermission(req, 'subscribers:manage');
    const postId = decodeURIComponent(postBroadcastMatch[1]);
    const input = await readJsonBody(req, 4096);
    fields(input, ['force'], []);
    const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
    if (!existing) throw new ApiError(404, 'not_found');
    if (existing.status !== 'published') throw new ApiError(400, 'post_not_published');
    if (existing.access_password_hash) throw new ApiError(400, 'protected_post_cannot_broadcast');
    if (existing.newsletter_sent_at && !input.force) {
      throw new ApiError(409, 'already_broadcasted');
    }

    const subscribers = db
      .prepare("SELECT * FROM subscribers WHERE status = 'active' ORDER BY created_at ASC")
      .all();
    const queued = notify.broadcastPostNewsletter?.({ post: existing, subscribers }) ?? 0;
    const now = new Date().toISOString();
    db.prepare('UPDATE posts SET newsletter_sent_at = ? WHERE id = ?').run(now, postId);
    writeAuditLog(db, {
      user,
      action: 'post.broadcast_newsletter',
      targetType: 'post',
      targetId: postId,
      detail: { slug: existing.slug, queued },
      ip,
    });
    send(200, { queued, activeSubscribers: subscribers.length, newsletterSentAt: now });
    return true;
  }

  // Revisions list
  const postRevMatch = /^\/api\/admin\/posts\/([^/]+)\/revisions$/.exec(path);
  if (method === 'GET' && postRevMatch) {
    auth.requirePermission(req, 'posts:read');
    const postId = decodeURIComponent(postRevMatch[1]);
    const rows = db
      .prepare(
        `SELECT r.*, u.username AS editor_username, u.display_name AS editor_name
         FROM post_revisions r
         LEFT JOIN users u ON u.id = r.editor_id
         WHERE r.post_id = ?
         ORDER BY r.created_at DESC`,
      )
      .all(postId);
    send(200, {
      revisions: rows.map((r) => ({
        id: r.id,
        postId: r.post_id,
        title: r.title,
        excerpt: r.excerpt,
        contentMd: r.content_md,
        coverUrl: r.cover_url,
        summary: r.summary,
        editorUsername: r.editor_username || 'system',
        editorName: r.editor_name || 'System',
        createdAt: r.created_at,
      })),
    });
    return true;
  }

  // Restore revision
  const restoreRevMatch = /^\/api\/admin\/posts\/([^/]+)\/revisions\/([^/]+)\/restore$/.exec(path);
  if (method === 'POST' && restoreRevMatch) {
    const user = auth.requirePermission(req, 'posts:manage_own');
    const postId = decodeURIComponent(restoreRevMatch[1]);
    const revId = decodeURIComponent(restoreRevMatch[2]);
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
    if (!existing) throw new ApiError(404, 'not_found');
    if (existing.author_id !== user.id && !can(user, 'posts:manage_all')) throw new ApiError(403, 'forbidden');
    const rev = db
      .prepare('SELECT * FROM post_revisions WHERE id = ? AND post_id = ?')
      .get(revId, postId);
    if (!rev) throw new ApiError(404, 'not_found');

    const { wordCount, readingMinutes } = computeReadingMetrics(rev.content_md);
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `UPDATE posts SET title = ?, excerpt = ?, content_md = ?, cover_url = ?,
         word_count = ?, reading_minutes = ?, updated_at = ? WHERE id = ?`,
      ).run(rev.title, rev.excerpt, rev.content_md, rev.cover_url, wordCount, readingMinutes, now, postId);
      const updated = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
      createRevision(db, updated, user.id, `Restored from ${rev.created_at}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    writeAuditLog(db, {
      user,
      action: 'post.revision_restore',
      targetType: 'post',
      targetId: postId,
      detail: { revId },
      ip,
    });
    send(200, { post: getHydratedPost(db, postId) });
    return true;
  }

  // ── 2b. Signed 24h Draft Preview Token (/api/admin/posts/:id/preview-token) ─
  const previewTokenMatch = /^\/api\/admin\/posts\/([^/]+)\/preview-token$/.exec(path);
  if (method === 'POST' && previewTokenMatch) {
    auth.requirePermission(req, 'posts:read');
    const postId = decodeURIComponent(previewTokenMatch[1]);
    const row = db.prepare('SELECT id, slug, status FROM posts WHERE id = ?').get(postId);
    if (!row) throw new ApiError(404, 'not_found');
    const ttlMs = 24 * 60 * 60 * 1000;
    const token = signPostPreviewToken(row.id, config.encryptionSecret, ttlMs);
    send(200, {
      token,
      expiresAt: new Date(Date.now() + ttlMs).toISOString(),
      previewPath: `/posts/${encodeURIComponent(row.slug)}?preview=${encodeURIComponent(token)}`,
    });
    return true;
  }

  // ── 2c. Series / Collections CRUD (/api/admin/series) ─────────────────────
  if (path === `${BASE}/series` || /^\/api\/admin\/series\/[^/]+$/.test(path)) {
    const seriesMatch = /^\/api\/admin\/series\/([^/]+)$/.exec(path);
    const formatSeries = (r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      description: r.description || '',
      coverUrl: r.cover_url || '',
      status: r.status || 'published',
      sortOrder: r.sort_order ?? 0,
      postCount: r.post_count ?? 0,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    });

    if (method === 'GET' && !seriesMatch) {
      auth.requirePermission(req, 'taxonomy:read');
      const rows = db
        .prepare(
          `SELECT s.*,
                  (SELECT COUNT(*) FROM posts p WHERE p.series_id = s.id) AS post_count
           FROM series s
           ORDER BY s.sort_order ASC, s.created_at DESC`,
        )
        .all();
      send(200, { series: rows.map(formatSeries) });
      return true;
    }

    if (method === 'POST' && !seriesMatch) {
      const user = auth.requirePermission(req, 'taxonomy:manage');
      const input = await readJsonBody(req, 16384);
      fields(input, ['title', 'slug', 'description', 'coverUrl', 'status', 'sortOrder'], ['title']);
      const title = text(input.title, 120);
      const slug = input.slug ? strictSlug(input.slug) : normalizeSlug(title, 'series');
      if (db.prepare('SELECT id FROM series WHERE slug = ?').get(slug)) {
        throw new ApiError(409, 'slug_exists');
      }
      const status = input.status ?? 'published';
      if (!['draft', 'published'].includes(status)) invalid();
      const description = text(input.description ?? '', 500, { allowEmpty: true });
      const coverUrl = safeUrl(input.coverUrl ?? '', { allowRelative: true, max: 512 });
      const sortOrder = Number.isFinite(Number(input.sortOrder)) ? Math.trunc(Number(input.sortOrder)) : 0;
      const id = randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO series (id, slug, title, description, cover_url, status, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, slug, title, description, coverUrl, status, sortOrder, now, now);
      writeAuditLog(db, { user, action: 'series.create', targetType: 'series', targetId: id, detail: { slug, title }, ip });
      const row = db
        .prepare('SELECT s.*, 0 AS post_count FROM series s WHERE s.id = ?')
        .get(id);
      send(201, { series: formatSeries(row) });
      return true;
    }

    if (seriesMatch) {
      const user = auth.requirePermission(req, 'taxonomy:manage');
      const id = decodeURIComponent(seriesMatch[1]);
      const existing = db.prepare('SELECT * FROM series WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');

      if (method === 'PATCH') {
        const input = await readJsonBody(req, 16384);
        fields(input, ['title', 'slug', 'description', 'coverUrl', 'status', 'sortOrder'], []);
        const title = 'title' in input ? text(input.title, 120) : existing.title;
        const slug = 'slug' in input && input.slug ? strictSlug(input.slug) : existing.slug;
        if (slug !== existing.slug && db.prepare('SELECT id FROM series WHERE slug = ? AND id != ?').get(slug, id)) {
          throw new ApiError(409, 'slug_exists');
        }
        const status = 'status' in input ? input.status : existing.status;
        if (!['draft', 'published'].includes(status)) invalid();
        const description =
          'description' in input ? text(input.description ?? '', 500, { allowEmpty: true }) : existing.description;
        const coverUrl =
          'coverUrl' in input ? safeUrl(input.coverUrl ?? '', { allowRelative: true, max: 512 }) : existing.cover_url;
        const sortOrder =
          'sortOrder' in input && Number.isFinite(Number(input.sortOrder))
            ? Math.trunc(Number(input.sortOrder))
            : existing.sort_order;
        const now = new Date().toISOString();
        db.prepare(
          `UPDATE series SET slug = ?, title = ?, description = ?, cover_url = ?, status = ?, sort_order = ?, updated_at = ?
           WHERE id = ?`,
        ).run(slug, title, description, coverUrl, status, sortOrder, now, id);
        writeAuditLog(db, { user, action: 'series.update', targetType: 'series', targetId: id, detail: { slug, title }, ip });
        const row = db
          .prepare(
            `SELECT s.*, (SELECT COUNT(*) FROM posts p WHERE p.series_id = s.id) AS post_count
             FROM series s WHERE s.id = ?`,
          )
          .get(id);
        send(200, { series: formatSeries(row) });
        return true;
      }

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM series WHERE id = ?').run(id);
        writeAuditLog(db, { user, action: 'series.delete', targetType: 'series', targetId: id, detail: { title: existing.title }, ip });
        send(200, { deleted: true });
        return true;
      }
    }
  }

  // ── 3. Standalone Pages CRUD (Admin only) ─────────────────────────────────
  if (path === `${BASE}/pages` || /^\/api\/admin\/pages\/[^/]+$/.test(path)) {
    const user = auth.requirePermission(req, 'pages:manage');
    const pageMatch = /^\/api\/admin\/pages\/([^/]+)$/.exec(path);

    if (method === 'GET' && !pageMatch) {
      const rows = db.prepare('SELECT * FROM pages ORDER BY nav_order ASC, updated_at DESC').all();
      send(200, {
        pages: rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          contentMd: r.content_md,
          status: r.status,
          showInNav: Boolean(r.show_in_nav),
          navOrder: r.nav_order,
          allowComments: Boolean(r.allow_comments),
          seoDescription: r.seo_description,
          publishedAt: r.published_at,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        })),
      });
      return true;
    }

    if (method === 'POST' && !pageMatch) {
      const input = await readJsonBody(req, 512 * 1024);
      fields(
        input,
        ['slug', 'title', 'contentMd', 'status', 'showInNav', 'navOrder', 'allowComments', 'seoDescription'],
        ['slug', 'title', 'contentMd'],
      );
      const slug = strictSlug(input.slug);
      if (RESERVED_PAGE_SLUGS.has(slug)) invalid('reserved_slug');
      if (db.prepare('SELECT id FROM pages WHERE slug = ?').get(slug)) throw new ApiError(409, 'slug_exists');
      const status = input.status ?? 'draft';
      if (!PAGE_STATUSES.includes(status)) invalid();
      const now = new Date().toISOString();
      const id = randomUUID();
      db.prepare(
        `INSERT INTO pages (
          id, slug, title, content_md, status, show_in_nav, nav_order, allow_comments,
          author_id, seo_description, published_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        slug,
        text(input.title, 160),
        rawText(input.contentMd, 300_000),
        status,
        input.showInNav ? 1 : 0,
        Number(input.navOrder || 0) || 0,
        input.allowComments ? 1 : 0,
        user.id,
        text(input.seoDescription ?? '', 400, { allowEmpty: true }),
        status === 'published' ? now : null,
        now,
        now,
      );
      writeAuditLog(db, { user, action: 'page.create', targetType: 'page', targetId: id, detail: { slug }, ip });
      const row = db.prepare('SELECT * FROM pages WHERE id = ?').get(id);
      send(201, {
        page: {
          id: row.id,
          slug: row.slug,
          title: row.title,
          contentMd: row.content_md,
          status: row.status,
          showInNav: Boolean(row.show_in_nav),
          navOrder: row.nav_order,
          allowComments: Boolean(row.allow_comments),
          seoDescription: row.seo_description,
          publishedAt: row.published_at,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        },
      });
      return true;
    }

    if (pageMatch) {
      const id = decodeURIComponent(pageMatch[1]);
      const existing = db.prepare('SELECT * FROM pages WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM pages WHERE id = ?').run(id);
        writeAuditLog(db, { user, action: 'page.delete', targetType: 'page', targetId: id, ip });
        send(200, { deleted: true });
        return true;
      }

      if (method === 'PATCH') {
        const input = await readJsonBody(req, 512 * 1024);
        fields(
          input,
          ['slug', 'title', 'contentMd', 'status', 'showInNav', 'navOrder', 'allowComments', 'seoDescription'],
          [],
        );
        const slug = 'slug' in input ? strictSlug(input.slug) : existing.slug;
        if (RESERVED_PAGE_SLUGS.has(slug)) invalid('reserved_slug');
        if (slug !== existing.slug && db.prepare('SELECT id FROM pages WHERE slug = ? AND id != ?').get(slug, id)) {
          throw new ApiError(409, 'slug_exists');
        }
        const status = 'status' in input ? input.status : existing.status;
        if (!PAGE_STATUSES.includes(status)) invalid();
        const now = new Date().toISOString();
        const publishedAt = status === 'published' ? existing.published_at || now : null;
        db.prepare(
          `UPDATE pages SET slug = ?, title = ?, content_md = ?, status = ?, show_in_nav = ?,
           nav_order = ?, allow_comments = ?, seo_description = ?, published_at = ?, updated_at = ?
           WHERE id = ?`,
        ).run(
          slug,
          'title' in input ? text(input.title, 160) : existing.title,
          'contentMd' in input ? rawText(input.contentMd, 300_000) : existing.content_md,
          status,
          'showInNav' in input ? (input.showInNav ? 1 : 0) : existing.show_in_nav,
          'navOrder' in input ? Number(input.navOrder || 0) || 0 : existing.nav_order,
          'allowComments' in input ? (input.allowComments ? 1 : 0) : existing.allow_comments,
          'seoDescription' in input ? text(input.seoDescription ?? '', 400, { allowEmpty: true }) : existing.seo_description,
          publishedAt,
          now,
          id,
        );
        writeAuditLog(db, { user, action: 'page.update', targetType: 'page', targetId: id, detail: { slug, status }, ip });
        const row = db.prepare('SELECT * FROM pages WHERE id = ?').get(id);
        send(200, {
          page: {
            id: row.id,
            slug: row.slug,
            title: row.title,
            contentMd: row.content_md,
            status: row.status,
            showInNav: Boolean(row.show_in_nav),
            navOrder: row.nav_order,
            allowComments: Boolean(row.allow_comments),
            seoDescription: row.seo_description,
            publishedAt: row.published_at,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          },
        });
        return true;
      }
    }
  }

  // ── 4. Categories & Tags CRUD ─────────────────────────────────────────────
  if (path === `${BASE}/categories` || /^\/api\/admin\/categories\/[^/]+$/.test(path)) {
    const catMatch = /^\/api\/admin\/categories\/([^/]+)$/.exec(path);
    if (method === 'GET' && !catMatch) {
      auth.requirePermission(req, 'taxonomy:read');
      const rows = db
        .prepare(
          `SELECT c.*, COUNT(p.id) AS post_count
           FROM categories c LEFT JOIN posts p ON p.category_id = c.id
           GROUP BY c.id ORDER BY c.sort_order ASC, c.name ASC`,
        )
        .all();
      send(200, {
        categories: rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          name: r.name,
          description: r.description,
          sortOrder: r.sort_order,
          postCount: r.post_count,
        })),
      });
      return true;
    }

    const user = auth.requirePermission(req, 'taxonomy:manage');
    if (method === 'POST' && !catMatch) {
      const input = await readJsonBody(req, 16384);
      fields(input, ['name', 'slug', 'description', 'sortOrder'], ['name']);
      const name = text(input.name, 64);
      const slug = input.slug ? strictSlug(input.slug) : normalizeSlug(name, 'cat');
      if (db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug)) throw new ApiError(409, 'conflict');
      const now = new Date().toISOString();
      const id = randomUUID();
      db.prepare(
        'INSERT INTO categories (id, slug, name, description, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(id, slug, name, text(input.description ?? '', 300, { allowEmpty: true }), Number(input.sortOrder || 0) || 0, now, now);
      writeAuditLog(db, { user, action: 'category.create', targetType: 'category', targetId: id, detail: { slug }, ip });
      send(201, {
        category: { id, slug, name, description: input.description || '', sortOrder: Number(input.sortOrder || 0) || 0, postCount: 0 },
      });
      return true;
    }

    if (catMatch) {
      const id = decodeURIComponent(catMatch[1]);
      const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');
      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM categories WHERE id = ?').run(id);
        writeAuditLog(db, { user, action: 'category.delete', targetType: 'category', targetId: id, ip });
        send(200, { deleted: true });
        return true;
      }
      if (method === 'PATCH') {
        const input = await readJsonBody(req, 16384);
        fields(input, ['name', 'slug', 'description', 'sortOrder'], []);
        const name = 'name' in input ? text(input.name, 64) : existing.name;
        const slug = 'slug' in input ? strictSlug(input.slug) : existing.slug;
        if (slug !== existing.slug && db.prepare('SELECT id FROM categories WHERE slug = ? AND id != ?').get(slug, id)) {
          throw new ApiError(409, 'conflict');
        }
        const description =
          'description' in input ? text(input.description ?? '', 300, { allowEmpty: true }) : existing.description;
        const sortOrder = 'sortOrder' in input ? Number(input.sortOrder || 0) || 0 : existing.sort_order;
        db.prepare(
          'UPDATE categories SET slug = ?, name = ?, description = ?, sort_order = ?, updated_at = ? WHERE id = ?',
        ).run(slug, name, description, sortOrder, new Date().toISOString(), id);
        send(200, { category: { id, slug, name, description, sortOrder } });
        return true;
      }
    }
  }

  if (path === `${BASE}/tags` || path === `${BASE}/tags/merge` || /^\/api\/admin\/tags\/[^/]+$/.test(path)) {
    if (method === 'GET' && path === `${BASE}/tags`) {
      auth.requirePermission(req, 'taxonomy:read');
      const rows = db
        .prepare(
          `SELECT t.*, COUNT(pt.post_id) AS post_count
           FROM tags t LEFT JOIN post_tags pt ON pt.tag_id = t.id
           GROUP BY t.id ORDER BY post_count DESC, t.name ASC`,
        )
        .all();
      send(200, { tags: rows.map((r) => ({ id: r.id, slug: r.slug, name: r.name, postCount: r.post_count })) });
      return true;
    }

    if (method === 'POST' && path === `${BASE}/tags`) {
      const user = auth.requirePermission(req, 'taxonomy:create_tag');
      const input = await readJsonBody(req, 8192);
      fields(input, ['name', 'slug'], ['name']);
      const name = text(input.name, 40);
      const slug = input.slug ? strictSlug(input.slug) : normalizeSlug(name, 'tag');
      if (db.prepare('SELECT id FROM tags WHERE slug = ?').get(slug)) throw new ApiError(409, 'conflict');
      const id = randomUUID();
      db.prepare('INSERT INTO tags (id, slug, name, created_at) VALUES (?, ?, ?, ?)').run(
        id,
        slug,
        name,
        new Date().toISOString(),
      );
      writeAuditLog(db, { user, action: 'tag.create', targetType: 'tag', targetId: id, detail: { slug }, ip });
      send(201, { tag: { id, slug, name, postCount: 0 } });
      return true;
    }

    if (method === 'POST' && path === `${BASE}/tags/merge`) {
      const user = auth.requirePermission(req, 'taxonomy:manage');
      const input = await readJsonBody(req, 8192);
      fields(input, ['sourceId', 'targetId']);
      if (input.sourceId === input.targetId) invalid();
      const src = db.prepare('SELECT * FROM tags WHERE id = ?').get(String(input.sourceId));
      const dst = db.prepare('SELECT * FROM tags WHERE id = ?').get(String(input.targetId));
      if (!src || !dst) throw new ApiError(404, 'not_found');
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT OR IGNORE INTO post_tags (post_id, tag_id) SELECT post_id, ? FROM post_tags WHERE tag_id = ?').run(
          dst.id,
          src.id,
        );
        db.prepare('DELETE FROM tags WHERE id = ?').run(src.id);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      writeAuditLog(db, {
        user,
        action: 'tag.merge',
        targetType: 'tag',
        targetId: dst.id,
        detail: { from: src.slug, to: dst.slug },
        ip,
      });
      send(200, { merged: true });
      return true;
    }

    const tagMatch = /^\/api\/admin\/tags\/([^/]+)$/.exec(path);
    if (tagMatch) {
      const user = auth.requirePermission(req, 'taxonomy:manage');
      const id = decodeURIComponent(tagMatch[1]);
      const existing = db.prepare('SELECT * FROM tags WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');
      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM tags WHERE id = ?').run(id);
        writeAuditLog(db, { user, action: 'tag.delete', targetType: 'tag', targetId: id, ip });
        send(200, { deleted: true });
        return true;
      }
      if (method === 'PATCH') {
        const input = await readJsonBody(req, 8192);
        fields(input, ['name', 'slug'], []);
        const name = 'name' in input ? text(input.name, 40) : existing.name;
        const slug = 'slug' in input ? strictSlug(input.slug) : existing.slug;
        if (slug !== existing.slug && db.prepare('SELECT id FROM tags WHERE slug = ? AND id != ?').get(slug, id)) {
          throw new ApiError(409, 'conflict');
        }
        db.prepare('UPDATE tags SET slug = ?, name = ? WHERE id = ?').run(slug, name, id);
        send(200, { tag: { id, slug, name } });
        return true;
      }
    }
  }

  // ── 5. Blog Comments Moderation & Official Reply ──────────────────────────
  if (method === 'GET' && path === `${BASE}/comments`) {
    auth.requirePermission(req, 'comments:read');
    const { offset, limit } = pageParams(url, 30);
    const status = url.searchParams.get('status') ?? 'pending';
    const q = url.searchParams.get('q')?.trim() ?? '';
    const postId = url.searchParams.get('postId')?.trim() ?? '';
    if (![...COMMENT_STATUSES, 'all'].includes(status)) invalid();

    const where = ['1 = 1'];
    const params = [];
    if (status !== 'all') {
      where.push('c.status = ?');
      params.push(status);
    }
    if (postId) {
      where.push('c.post_id = ?');
      params.push(postId);
    }
    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push("(c.name LIKE ? ESCAPE '\\' OR c.body LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\' OR p.title LIKE ? ESCAPE '\\')");
      params.push(like, like, like, like);
    }

    const rows = db
      .prepare(
        `SELECT c.*, p.slug AS post_slug, p.title AS post_title,
                u.role AS staff_role, u.avatar_url AS staff_avatar_url, u.avatar_frame AS staff_avatar_frame
         FROM comments c
         JOIN posts p ON p.id = c.post_id
         LEFT JOIN users u ON u.id = c.author_user_id
         WHERE ${where.join(' AND ')}
         ORDER BY c.created_at DESC, c.id DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit + 1, offset);

    const counts = { pending: 0, published: 0, rejected: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM comments GROUP BY status').all()) {
      counts[r.status] = r.c;
    }
    const words = getWords(db);
    send(200, {
      comments: rows.slice(0, limit).map((r) => formatAdminComment(r, words)),
      counts,
      hasMore: rows.length > limit,
    });
    return true;
  }

  // Batch comment moderation / deletion (/api/admin/comments/batch)
  if (method === 'POST' && path === `${BASE}/comments/batch`) {
    const user = auth.requirePermission(req, 'comments:moderate');
    const input = await readJsonBody(req, 32768);
    fields(input, ['ids', 'action']);
    if (!Array.isArray(input.ids) || input.ids.length === 0 || input.ids.length > 100) invalid('invalid_ids');
    const action = String(input.action || '');
    if (!['publish', 'reject', 'delete'].includes(action)) invalid('invalid_action');
    const uniqueIds = [...new Set(input.ids.map((v) => String(v || '').trim()).filter(Boolean))];
    if (uniqueIds.length === 0) invalid('invalid_ids');

    const rows = db
      .prepare(
        `SELECT c.id, c.post_id, c.author_user_id, c.body, c.status, p.slug AS post_slug, p.title AS post_title
         FROM comments c JOIN posts p ON p.id = c.post_id
         WHERE c.id IN (${uniqueIds.map(() => '?').join(',')})`,
      )
      .all(...uniqueIds);
    const targetIds = rows.map((r) => r.id);
    const now = new Date().toISOString();

    if (targetIds.length > 0) {
      db.exec('BEGIN IMMEDIATE');
      try {
        if (action === 'delete') {
          const delStmt = db.prepare('DELETE FROM comments WHERE id = ?');
          for (const tid of targetIds) delStmt.run(tid);
        } else {
          const nextStatus = action === 'publish' ? 'published' : 'rejected';
          const updStmt = db.prepare(
            `UPDATE comments
             SET status = ?,
                 published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE NULL END
             WHERE id = ?`,
          );
          for (const tid of targetIds) updStmt.run(nextStatus, nextStatus, now, tid);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }

      if (action === 'publish') {
        for (const r of rows) {
          if (r.status !== 'published' && r.author_user_id) {
            awardAction(db, notify, {
              userId: r.author_user_id,
              kind: 'post_comment',
              refType: 'comment',
              refId: r.id,
              textLength: [...String(r.body || '').trim()].length,
              meta: { postId: r.post_id, postSlug: r.post_slug },
              note: `在文章《${String(r.post_title || '').slice(0, 36)}》的评论审核通过`,
              linkUrl: `/posts/${encodeURIComponent(r.post_slug)}#comment-${encodeURIComponent(r.id)}`,
            });
          }
        }
      } else {
        for (const r of rows) {
          clawbackByRef(db, notify, {
            refType: 'comment',
            refId: r.id,
            reason: action === 'delete' ? '评论已删除，山石奖励自动回撤' : '评论未通过审核，山石奖励自动回撤',
            actorId: user.id,
          });
        }
      }
    }

    writeAuditLog(db, {
      user,
      action: 'comment.batch',
      targetType: 'comment',
      targetId: targetIds[0] || 'batch',
      detail: { action, count: targetIds.length },
      ip,
    });
    send(200, { affected: targetIds.length, action });
    return true;
  }

  const replyMatch = /^\/api\/admin\/comments\/([^/]+)\/reply$/.exec(path);
  if (method === 'POST' && replyMatch) {
    const user = auth.requirePermission(req, 'comments:reply');
    const targetId = decodeURIComponent(replyMatch[1]);
    const target = db.prepare('SELECT * FROM comments WHERE id = ?').get(targetId);
    if (!target) throw new ApiError(404, 'not_found');
    if (target.status === 'rejected' || (target.status !== 'published' && !can(user, 'comments:moderate'))) {
      throw new ApiError(409, 'comment_not_published');
    }
    const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(target.post_id);
    if (!post) throw new ApiError(404, 'not_found');

    const input = await readJsonBody(req, 16384);
    fields(input, ['body']);
    const bodyText = text(input.body, 2000);
    const rootParentId = target.parent_id || target.id;
    const now = new Date().toISOString();
    const id = randomUUID();

    db.exec('BEGIN IMMEDIATE');
    try {
      // Auto-publish parent if moderator/admin replies to a pending comment
      if (target.status === 'pending' && can(user, 'comments:moderate')) {
        db.prepare("UPDATE comments SET status = 'published', published_at = COALESCE(published_at, ?) WHERE id = ?").run(
          now,
          target.id,
        );
      }
      db.prepare(
        `INSERT INTO comments (
          id, post_id, parent_id, reply_to_id, reply_to_name, author_user_id, is_admin_reply,
          name, email, website, body, seed, status, notify_replies, unsubscribed, created_at, published_at
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, '', ?, ?, 'published', 0, 0, ?, ?)`,
      ).run(
        id,
        post.id,
        rootParentId,
        target.id,
        target.name,
        user.id,
        user.display_name || user.username,
        user.email || '',
        bodyText,
        user.id,
        now,
        now,
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    const saved = db
      .prepare(
        `SELECT c.*, p.slug AS post_slug, p.title AS post_title,
                u.role AS staff_role, u.avatar_url AS staff_avatar_url, u.avatar_frame AS staff_avatar_frame
         FROM comments c JOIN posts p ON p.id = c.post_id LEFT JOIN users u ON u.id = c.author_user_id
         WHERE c.id = ?`,
      )
      .get(id);
    notify.notifyNewComment({ post, comment: saved, parentComment: target });
    if (target.author_user_id && target.author_user_id !== user.id) {
      dispatchCircleNotification(db, notify, {
        recipientId: target.author_user_id,
        actorId: user.id,
        type: 'post_comment_reply',
        title: `${user.display_name || user.username} 回复了你在文章《${post.title}》的评论`,
        excerpt: bodyText.slice(0, 140),
        linkUrl: `/posts/${encodeURIComponent(post.slug)}#comment-${encodeURIComponent(id)}`,
        skipEmail: true,
      });
    }
    writeAuditLog(db, {
      user,
      action: 'comment.official_reply',
      targetType: 'comment',
      targetId: id,
      detail: { postId: post.id, replyTo: target.id },
      ip,
    });
    send(201, { comment: formatAdminComment(saved, getWords(db)) });
    return true;
  }

  const commentItemMatch = /^\/api\/admin\/comments\/([^/]+)$/.exec(path);
  if (commentItemMatch && ['PATCH', 'DELETE'].includes(method)) {
    const user = auth.requirePermission(req, 'comments:moderate');
    const id = decodeURIComponent(commentItemMatch[1]);
    const existing = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
    if (!existing) throw new ApiError(404, 'not_found');
    const input = await readJsonBody(req, 16384);

    if (method === 'DELETE') {
      fields(input, []);
      db.prepare('DELETE FROM comments WHERE id = ?').run(id);
      clawbackByRef(db, notify, {
        refType: 'comment',
        refId: id,
        reason: '评论已删除，山石奖励自动回撤',
        actorId: user.id,
      });
      writeAuditLog(db, { user, action: 'comment.delete', targetType: 'comment', targetId: id, ip });
      send(200, { deleted: true });
      return true;
    }

    fields(input, ['status', 'name', 'body'], []);
    const wasPublished = existing.status === 'published';
    if ('status' in input) {
      if (!COMMENT_STATUSES.includes(input.status)) invalid();
      const publishedAt = input.status === 'published' ? existing.published_at || new Date().toISOString() : null;
      db.prepare('UPDATE comments SET status = ?, published_at = ? WHERE id = ?').run(input.status, publishedAt, id);
      writeAuditLog(db, {
        user,
        action: `comment.${input.status}`,
        targetType: 'comment',
        targetId: id,
        ip,
      });

      // Award comment coins when transitioning to published, or clawback on reject/unpublish
      if (!wasPublished && input.status === 'published') {
        const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(existing.post_id);
        if (existing.author_user_id && post) {
          const approvedLink = `/posts/${encodeURIComponent(post.slug)}#comment-${encodeURIComponent(id)}`;
          awardAction(db, notify, {
            userId: existing.author_user_id,
            kind: 'post_comment',
            refType: 'comment',
            refId: id,
            textLength: [...String(existing.body || '').trim()].length,
            meta: { postId: post.id, postSlug: post.slug },
            note: `在文章《${post.title.slice(0, 36)}》的评论审核通过`,
            linkUrl: approvedLink,
          });
          dispatchCircleNotification(db, notify, {
            recipientId: existing.author_user_id,
            actorId: user.id,
            type: 'comment_approved',
            title: `你在文章《${post.title}》的评论已审核通过`,
            excerpt: String(existing.body || '').slice(0, 140),
            linkUrl: approvedLink,
            skipEmail: true,
          });
          const authorUser = db.prepare('SELECT * FROM users WHERE id = ?').get(existing.author_user_id);
          if (authorUser) {
            enqueueAiInvocation(db, {
              notify,
              encryptionSecret: config.encryptionSecret,
              scene: 'post_comment',
              triggerUser: authorUser,
              postId: post.id,
              sourceId: id,
              sourceText: existing.body,
              linkUrl: approvedLink,
              uploadsDir: config.uploadsDir,
              fetchImpl: config.aiFetch || globalThis.fetch,
            });
          }
        }
        // If newly approved reply, trigger visitor reply notification + in-app reply/mention notifications
        if (post) {
          const approvedLink = `/posts/${encodeURIComponent(post.slug)}#comment-${encodeURIComponent(id)}`;
          const notifiedApproved = new Set(existing.author_user_id ? [existing.author_user_id] : []);
          if (existing.reply_to_id) {
            const parent = db.prepare('SELECT * FROM comments WHERE id = ?').get(existing.reply_to_id);
            const updatedRow = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
            if (parent) {
              notify.notifyNewComment({ post, comment: updatedRow, parentComment: parent });
              if (parent.author_user_id && !notifiedApproved.has(parent.author_user_id)) {
                notifiedApproved.add(parent.author_user_id);
                dispatchCircleNotification(db, notify, {
                  recipientId: parent.author_user_id,
                  actorId: existing.author_user_id || null,
                  type: 'post_comment_reply',
                  title: `${existing.name} 回复了你在文章《${post.title}》的评论`,
                  excerpt: String(existing.body || '').slice(0, 140),
                  linkUrl: approvedLink,
                  skipEmail: true,
                });
              }
            }
          }
          for (const handle of extractMentions(existing.body, 5)) {
            if (handle.toLowerCase() === 'ai') continue;
            const mentioned = db
              .prepare("SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND status = 'active' AND COALESCE(is_ai, 0) = 0")
              .get(handle);
            if (mentioned && !notifiedApproved.has(mentioned.id)) {
              notifiedApproved.add(mentioned.id);
              dispatchCircleNotification(db, notify, {
                recipientId: mentioned.id,
                actorId: existing.author_user_id || null,
                type: 'mention',
                title: `${existing.name} 在文章《${post.title}》评论中提到了你`,
                excerpt: String(existing.body || '').slice(0, 140),
                linkUrl: approvedLink,
              });
            }
          }
        }
      } else if (wasPublished && input.status !== 'published') {
        clawbackByRef(db, notify, {
          refType: 'comment',
          refId: id,
          reason: '评论已退回/隐藏，山石奖励自动回撤',
          actorId: user.id,
        });
      }
    } else {
      fields(input, ['name', 'body']);
      db.prepare('UPDATE comments SET name = ?, body = ? WHERE id = ?').run(
        text(input.name, 32),
        text(input.body, 2000),
        id,
      );
      writeAuditLog(db, { user, action: 'comment.edit', targetType: 'comment', targetId: id, ip });
    }

    const updated = db
      .prepare(
        `SELECT c.*, p.slug AS post_slug, p.title AS post_title,
                u.role AS staff_role, u.avatar_url AS staff_avatar_url, u.avatar_frame AS staff_avatar_frame
         FROM comments c JOIN posts p ON p.id = c.post_id LEFT JOIN users u ON u.id = c.author_user_id
         WHERE c.id = ?`,
      )
      .get(id);
    send(200, { comment: formatAdminComment(updated, getWords(db)) });
    return true;
  }

  // ── 6. Media Library Upload & Management ──────────────────────────────────
  if (method === 'POST' && path === `${BASE}/media/cleanup-unused`) {
    const user = auth.requirePermission(req, 'media:manage_own');
    const input = await readJsonBody(req, 4096);
    fields(input, ['dryRun'], []);
    const allRows = can(user, 'media:manage_all')
      ? db.prepare('SELECT * FROM media ORDER BY created_at ASC').all()
      : db.prepare('SELECT * FROM media WHERE uploader_id = ? ORDER BY created_at ASC').all(user.id);

    const unused = allRows.filter((row) => countMediaReferences(db, row.url) === 0);
    const freedBytes = unused.reduce((sum, row) => sum + (Number(row.size_bytes) || 0), 0);

    if (input.dryRun) {
      send(200, { dryRun: true, count: unused.length, freedBytes });
      return true;
    }

    if (unused.length > 0) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const delStmt = db.prepare('DELETE FROM media WHERE id = ?');
        for (const row of unused) delStmt.run(row.id);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      for (const row of unused) {
        deleteStoredMedia(config.uploadsDir, row.storage_key);
      }
    }

    writeAuditLog(db, {
      user,
      action: 'media.cleanup_unused',
      targetType: 'media',
      targetId: 'cleanup',
      detail: { deleted: unused.length, freedBytes },
      ip,
    });
    send(200, { deleted: unused.length, freedBytes });
    return true;
  }

  if (path === `${BASE}/media` || /^\/api\/admin\/media\/[^/]+$/.test(path)) {
    const mediaMatch = /^\/api\/admin\/media\/([^/]+)$/.exec(path);

    if (method === 'GET' && !mediaMatch) {
      const user = auth.requirePermission(req, 'media:read');
      const { offset, limit } = pageParams(url, 24);
      const q = url.searchParams.get('q')?.trim() ?? '';
      const mineOnly = !can(user, 'media:manage_all');
      const where = ['1 = 1'];
      const params = [];
      if (mineOnly) {
        where.push('uploader_id = ?');
        params.push(user.id);
      }
      if (q) {
        const like = `%${escapeLike(q)}%`;
        where.push("(filename LIKE ? ESCAPE '\\' OR alt LIKE ? ESCAPE '\\')");
        params.push(like, like);
      }
      const rows = db
        .prepare(`SELECT * FROM media WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...params, limit + 1, offset);
      send(200, {
        media: rows.slice(0, limit).map((r) => formatMediaRow(r, db)),
        hasMore: rows.length > limit,
      });
      return true;
    }

    if (method === 'POST' && !mediaMatch) {
      const user = auth.requirePermission(req, 'media:upload');
      const contentType = req.headers['content-type'] || '';
      if (!/^multipart\/form-data/i.test(contentType)) throw new ApiError(415, 'invalid_input');
      const raw = await readRawBody(req, MAX_UPLOAD_BYTES + 65536);
      const { fields: formFields, files } = parseMultipart(raw, contentType);
      const file = files[0];
      if (!file) throw new ApiError(400, 'invalid_file');
      const saved = saveUploadedImage({
        uploadsDir: config.uploadsDir,
        buffer: file.buffer,
        originalFilename: file.filename,
        alt: formFields.alt || '',
        uploaderId: user.id,
        db,
      });
      writeAuditLog(db, {
        user,
        action: 'media.upload',
        targetType: 'media',
        targetId: saved.id,
        detail: { filename: saved.filename, sizeBytes: saved.size_bytes },
        ip,
      });
      send(201, { media: formatMediaRow(saved, db) });
      return true;
    }

    if (mediaMatch) {
      const user = auth.requirePermission(req, 'media:manage_own');
      const id = decodeURIComponent(mediaMatch[1]);
      const existing = db.prepare('SELECT * FROM media WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');
      if (existing.uploader_id !== user.id && !can(user, 'media:manage_all')) {
        throw new ApiError(403, 'forbidden');
      }

      if (method === 'PATCH') {
        const input = await readJsonBody(req, 8192);
        fields(input, ['alt']);
        const alt = text(input.alt ?? '', 240, { allowEmpty: true });
        db.prepare('UPDATE media SET alt = ? WHERE id = ?').run(alt, id);
        send(200, { media: formatMediaRow(db.prepare('SELECT * FROM media WHERE id = ?').get(id), db) });
        return true;
      }

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM media WHERE id = ?').run(id);
        deleteStoredMedia(config.uploadsDir, existing.storage_key);
        writeAuditLog(db, {
          user,
          action: 'media.delete',
          targetType: 'media',
          targetId: id,
          detail: { storageKey: existing.storage_key },
          ip,
        });
        send(200, { deleted: true });
        return true;
      }
    }
  }

  // ── 7. Friend Links Directory & Application Moderation ────────────────────
  if (method === 'POST' && path === `${BASE}/links/health-check`) {
    const user = auth.requirePermission(req, 'links:manage');
    const input = await readJsonBody(req, 16384);
    fields(input, ['ids', 'url'], []);

    // Optional single-URL dry-run check (used in tests or modal preview)
    if (input.url) {
      const checkUrl = safeUrl(input.url, { allowRelative: false, max: 300 });
      if (!checkUrl) invalid('invalid_url');
      try {
        await assertPublicHttpUrl(checkUrl, { skipDnsLookup: Boolean(config.fetchImpl) });
      } catch (err) {
        throw new ApiError(400, err instanceof Error ? err.message : 'blocked_url');
      }
      const probe = await probeExternalFriendLink(checkUrl, { fetchImpl: config.fetchImpl });
      send(200, { result: probe });
      return true;
    }

    const ids = Array.isArray(input.ids) ? input.ids.map(String).slice(0, 60) : null;
    const targets = ids?.length
      ? db
          .prepare(`SELECT id, url FROM friend_links WHERE id IN (${ids.map(() => '?').join(',')})`)
          .all(...ids)
      : db.prepare("SELECT id, url FROM friend_links WHERE status = 'approved' ORDER BY sort_order ASC LIMIT 60").all();

    const now = new Date().toISOString();
    const results = [];
    const concurrency = 4;
    for (let i = 0; i < targets.length; i += concurrency) {
      const batch = targets.slice(i, i + concurrency);
      const batchRes = await Promise.all(
        batch.map(async (item) => {
          const probe = await probeExternalFriendLink(item.url, { fetchImpl: config.fetchImpl });
          db.prepare(
            `UPDATE friend_links
             SET health_status = ?, health_code = ?, health_latency_ms = ?, health_checked_at = ?
             WHERE id = ?`,
          ).run(probe.healthStatus, probe.healthCode, probe.healthLatencyMs, now, item.id);
          return { id: item.id, ...probe, healthCheckedAt: now };
        }),
      );
      results.push(...batchRes);
    }
    writeAuditLog(db, {
      user,
      action: 'links.health_check',
      targetType: 'friend_link',
      targetId: 'batch',
      detail: { checked: results.length },
      ip,
    });
    send(200, { results });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/links/sync-feeds`) {
    const user = auth.requirePermission(req, 'links:manage');
    const input = await readJsonBody(req, 4096);
    fields(input, [], []);
    const res = await syncAllFriendFeeds(db, { fetchImpl: config.fetchImpl });
    writeAuditLog(db, {
      user,
      action: 'links.sync_feeds',
      targetType: 'friend_link',
      targetId: 'batch',
      detail: res,
      ip,
    });
    send(200, res);
    return true;
  }

  if (path === `${BASE}/links` || /^\/api\/admin\/links\/[^/]+$/.test(path)) {
    const linkMatch = /^\/api\/admin\/links\/([^/]+)$/.exec(path);
    const formatLink = (r) => ({
      id: r.id,
      name: r.name,
      url: r.url,
      logoUrl: r.logo_url || '',
      description: r.description || '',
      category: r.category || '',
      rssUrl: r.rss_url || '',
      contactEmail: r.contact_email || '',
      note: r.note || '',
      status: r.status,
      sortOrder: r.sort_order,
      featured: Boolean(r.featured),
      healthStatus: r.health_status || '',
      healthCode: r.health_code ?? null,
      healthLatencyMs: r.health_latency_ms ?? null,
      healthCheckedAt: r.health_checked_at ?? null,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      approvedAt: r.approved_at,
    });

    if (method === 'GET' && !linkMatch) {
      auth.requirePermission(req, 'links:read');
      const status = url.searchParams.get('status') ?? 'all';
      if (!['all', 'pending', 'approved', 'rejected'].includes(status)) invalid();
      const q = (url.searchParams.get('q') ?? '').trim();
      const where = [];
      const params = [];
      if (status !== 'all') {
        where.push('status = ?');
        params.push(status);
      }
      if (q) {
        const like = `%${escapeLike(q)}%`;
        where.push("(name LIKE ? ESCAPE '\\' OR url LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\' OR contact_email LIKE ? ESCAPE '\\')");
        params.push(like, like, like, like, like);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const rows = db
        .prepare(
          `SELECT * FROM friend_links ${whereSql}
           ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
                    featured DESC, sort_order ASC, created_at DESC`,
        )
        .all(...params);
      const counts = { pending: 0, approved: 0, rejected: 0, total: 0 };
      for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM friend_links GROUP BY status').all()) {
        counts[r.status] = r.c;
        counts.total += r.c;
      }
      send(200, { links: rows.map(formatLink), counts });
      return true;
    }

    if (method === 'POST' && !linkMatch) {
      const user = auth.requirePermission(req, 'links:manage');
      const input = await readJsonBody(req, 16384);
      fields(
        input,
        ['name', 'url', 'logoUrl', 'description', 'category', 'rssUrl', 'contactEmail', 'note', 'status', 'sortOrder', 'featured'],
        ['name', 'url'],
      );
      const name = text(input.name, 60);
      const siteUrl = safeUrl(input.url, { allowRelative: false, max: 300 });
      if (!siteUrl) invalid('invalid_url');
      const logoUrl = input.logoUrl ? safeUrl(input.logoUrl, { allowRelative: true, max: 400 }) : '';
      const description = text(input.description ?? '', 200, { allowEmpty: true });
      const category = text(input.category ?? '', 40, { allowEmpty: true });
      const rssUrl = input.rssUrl ? safeUrl(input.rssUrl, { allowRelative: false, max: 300 }) : '';
      const contactEmail = email(input.contactEmail ?? '');
      const note = text(input.note ?? '', 400, { allowEmpty: true });
      const status = input.status ?? 'approved';
      if (!['pending', 'approved', 'rejected'].includes(status)) invalid();
      const sortOrder = Number.isFinite(Number(input.sortOrder)) ? Math.trunc(Number(input.sortOrder)) : 10;
      const featured = input.featured ? 1 : 0;

      const id = randomUUID();
      const now = new Date().toISOString();
      const approvedAt = status === 'approved' ? now : null;
      db.prepare(
        `INSERT INTO friend_links (
          id, name, url, logo_url, description, category, rss_url, contact_email, note,
          status, sort_order, featured, ip_hash, created_at, updated_at, approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)`,
      ).run(id, name, siteUrl, logoUrl, description, category, rssUrl, contactEmail, note, status, sortOrder, featured, now, now, approvedAt);
      writeAuditLog(db, {
        user,
        action: 'link.create',
        targetType: 'friend_link',
        targetId: id,
        detail: { name, url: siteUrl, status },
        ip,
      });
      send(201, { link: formatLink(db.prepare('SELECT * FROM friend_links WHERE id = ?').get(id)) });
      return true;
    }

    if (linkMatch) {
      const user = auth.requirePermission(req, 'links:manage');
      const id = decodeURIComponent(linkMatch[1]);
      const existing = db.prepare('SELECT * FROM friend_links WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');

      if (method === 'PATCH') {
        const input = await readJsonBody(req, 16384);
        fields(
          input,
          ['name', 'url', 'logoUrl', 'description', 'category', 'rssUrl', 'contactEmail', 'note', 'status', 'sortOrder', 'featured'],
          [],
        );
        const name = 'name' in input ? text(input.name, 60) : existing.name;
        const siteUrl = 'url' in input ? safeUrl(input.url, { allowRelative: false, max: 300 }) : existing.url;
        if (!siteUrl) invalid('invalid_url');
        const logoUrl =
          'logoUrl' in input ? (input.logoUrl ? safeUrl(input.logoUrl, { allowRelative: true, max: 400 }) : '') : existing.logo_url;
        const description =
          'description' in input ? text(input.description ?? '', 200, { allowEmpty: true }) : existing.description;
        const category = 'category' in input ? text(input.category ?? '', 40, { allowEmpty: true }) : existing.category;
        const rssUrl =
          'rssUrl' in input ? (input.rssUrl ? safeUrl(input.rssUrl, { allowRelative: false, max: 300 }) : '') : existing.rss_url;
        const contactEmail = 'contactEmail' in input ? email(input.contactEmail ?? '') : existing.contact_email;
        const note = 'note' in input ? text(input.note ?? '', 400, { allowEmpty: true }) : existing.note;
        const status = 'status' in input ? input.status : existing.status;
        if (!['pending', 'approved', 'rejected'].includes(status)) invalid();
        const sortOrder =
          'sortOrder' in input && Number.isFinite(Number(input.sortOrder))
            ? Math.trunc(Number(input.sortOrder))
            : existing.sort_order;
        const featured = 'featured' in input ? (input.featured ? 1 : 0) : existing.featured;
        const now = new Date().toISOString();
        const approvedAt = status === 'approved' ? existing.approved_at || now : existing.approved_at;

        db.prepare(
          `UPDATE friend_links
           SET name = ?, url = ?, logo_url = ?, description = ?, category = ?, rss_url = ?,
               contact_email = ?, note = ?, status = ?, sort_order = ?, featured = ?, updated_at = ?, approved_at = ?
           WHERE id = ?`,
        ).run(name, siteUrl, logoUrl, description, category, rssUrl, contactEmail, note, status, sortOrder, featured, now, approvedAt, id);
        writeAuditLog(db, {
          user,
          action: 'link.update',
          targetType: 'friend_link',
          targetId: id,
          detail: { name, status, featured: Boolean(featured) },
          ip,
        });
        send(200, { link: formatLink(db.prepare('SELECT * FROM friend_links WHERE id = ?').get(id)) });
        return true;
      }

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM friend_links WHERE id = ?').run(id);
        writeAuditLog(db, {
          user,
          action: 'link.delete',
          targetType: 'friend_link',
          targetId: id,
          detail: { name: existing.name, url: existing.url },
          ip,
        });
        send(200, { deleted: true });
        return true;
      }
    }
  }

  // ── 8. Multi-Announcement Management (with scheduling, levels & order) ────
  if (path === `${BASE}/announcements` || /^\/api\/admin\/announcements\/[^/]+$/.test(path)) {
    const annMatch = /^\/api\/admin\/announcements\/([^/]+)$/.exec(path);
    const formatAnnouncement = (r) => ({
      id: r.id,
      title: r.title || '',
      content: r.content,
      linkUrl: r.link_url || '',
      linkLabel: r.link_label || '',
      level: r.level || 'accent',
      pinned: Boolean(r.pinned),
      enabled: Boolean(r.enabled),
      dismissible: Boolean(r.dismissible),
      startsAt: r.starts_at || null,
      endsAt: r.ends_at || null,
      sortOrder: r.sort_order,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    });

    if (method === 'GET' && !annMatch) {
      auth.requirePermission(req, 'announcements:read');
      const rows = db
        .prepare('SELECT * FROM announcements ORDER BY pinned DESC, sort_order ASC, created_at DESC')
        .all();
      send(200, { announcements: rows.map(formatAnnouncement) });
      return true;
    }

    if (method === 'POST' && !annMatch) {
      const user = auth.requirePermission(req, 'announcements:manage');
      const input = await readJsonBody(req, 16384);
      fields(
        input,
        ['title', 'content', 'linkUrl', 'linkLabel', 'level', 'pinned', 'enabled', 'dismissible', 'startsAt', 'endsAt', 'sortOrder'],
        ['content'],
      );
      const title = text(input.title ?? '', 40, { allowEmpty: true });
      const content = text(input.content, 400);
      const linkUrl = input.linkUrl ? safeUrl(input.linkUrl, { allowRelative: true, max: 300 }) : '';
      const linkLabel = text(input.linkLabel ?? '', 40, { allowEmpty: true });
      const level = input.level ?? 'accent';
      if (!['accent', 'info', 'warning'].includes(level)) invalid();
      const pinned = input.pinned ? 1 : 0;
      const enabled = input.enabled === false ? 0 : 1;
      const dismissible = input.dismissible === false ? 0 : 1;
      const startsAt = isoDateOptional(input.startsAt ?? null);
      const endsAt = isoDateOptional(input.endsAt ?? null);
      const sortOrder = Number.isFinite(Number(input.sortOrder)) ? Math.trunc(Number(input.sortOrder)) : 10;

      const id = randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO announcements (
          id, title, content, link_url, link_label, level, pinned, enabled, dismissible,
          starts_at, ends_at, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, title, content, linkUrl, linkLabel, level, pinned, enabled, dismissible, startsAt, endsAt, sortOrder, now, now);
      writeAuditLog(db, {
        user,
        action: 'announcement.create',
        targetType: 'announcement',
        targetId: id,
        detail: { title, level, enabled: Boolean(enabled) },
        ip,
      });
      send(201, { announcement: formatAnnouncement(db.prepare('SELECT * FROM announcements WHERE id = ?').get(id)) });
      return true;
    }

    if (annMatch) {
      const user = auth.requirePermission(req, 'announcements:manage');
      const id = decodeURIComponent(annMatch[1]);
      const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');

      if (method === 'PATCH') {
        const input = await readJsonBody(req, 16384);
        fields(
          input,
          ['title', 'content', 'linkUrl', 'linkLabel', 'level', 'pinned', 'enabled', 'dismissible', 'startsAt', 'endsAt', 'sortOrder'],
          [],
        );
        const title = 'title' in input ? text(input.title ?? '', 40, { allowEmpty: true }) : existing.title;
        const content = 'content' in input ? text(input.content, 400) : existing.content;
        const linkUrl =
          'linkUrl' in input ? (input.linkUrl ? safeUrl(input.linkUrl, { allowRelative: true, max: 300 }) : '') : existing.link_url;
        const linkLabel =
          'linkLabel' in input ? text(input.linkLabel ?? '', 40, { allowEmpty: true }) : existing.link_label;
        const level = 'level' in input ? input.level : existing.level;
        if (!['accent', 'info', 'warning'].includes(level)) invalid();
        const pinned = 'pinned' in input ? (input.pinned ? 1 : 0) : existing.pinned;
        const enabled = 'enabled' in input ? (input.enabled ? 1 : 0) : existing.enabled;
        const dismissible = 'dismissible' in input ? (input.dismissible ? 1 : 0) : existing.dismissible;
        const startsAt = 'startsAt' in input ? isoDateOptional(input.startsAt ?? null) : existing.starts_at;
        const endsAt = 'endsAt' in input ? isoDateOptional(input.endsAt ?? null) : existing.ends_at;
        const sortOrder =
          'sortOrder' in input && Number.isFinite(Number(input.sortOrder))
            ? Math.trunc(Number(input.sortOrder))
            : existing.sort_order;
        const now = new Date().toISOString();

        db.prepare(
          `UPDATE announcements
           SET title = ?, content = ?, link_url = ?, link_label = ?, level = ?, pinned = ?,
               enabled = ?, dismissible = ?, starts_at = ?, ends_at = ?, sort_order = ?, updated_at = ?
           WHERE id = ?`,
        ).run(title, content, linkUrl, linkLabel, level, pinned, enabled, dismissible, startsAt, endsAt, sortOrder, now, id);
        writeAuditLog(db, {
          user,
          action: 'announcement.update',
          targetType: 'announcement',
          targetId: id,
          detail: { title, enabled: Boolean(enabled), level },
          ip,
        });
        send(200, { announcement: formatAnnouncement(db.prepare('SELECT * FROM announcements WHERE id = ?').get(id)) });
        return true;
      }

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
        writeAuditLog(db, {
          user,
          action: 'announcement.delete',
          targetType: 'announcement',
          targetId: id,
          detail: { title: existing.title },
          ip,
        });
        send(200, { deleted: true });
        return true;
      }
    }
  }

  // ── 9. Pulse Micro-Notes CRUD & 1-Click Convert to Post Draft ─────────────
  const noteToPostMatch = /^\/api\/admin\/notes\/([^/]+)\/to-post$/.exec(path);
  if (method === 'POST' && noteToPostMatch) {
    auth.requirePermission(req, 'pulse:read');
    const user = auth.requirePermission(req, 'posts:create');
    const noteId = decodeURIComponent(noteToPostMatch[1]);
    const input = await readJsonBody(req, 4096);
    fields(input, [], []);
    const note = db.prepare('SELECT * FROM pulse_notes WHERE id = ?').get(noteId);
    if (!note) throw new ApiError(404, 'not_found');

    let images = [];
    let noteTags = [];
    try {
      images = JSON.parse(note.images_json || '[]');
    } catch {
      images = [];
    }
    try {
      noteTags = JSON.parse(note.tags_json || '[]');
    } catch {
      noteTags = [];
    }

    const firstLine = String(note.content_md || '')
      .split(/\r?\n/)
      .map((l) => l.replace(/^[#*>\-\s`]+/, '').trim())
      .find(Boolean) || '';
    const derivedTitle = (firstLine.slice(0, 72) || '脉冲扩写手记').trim();
    const baseSlug = normalizeSlug(derivedTitle, 'pulse');
    let slug = baseSlug;
    if (db.prepare('SELECT id FROM posts WHERE slug = ?').get(slug)) {
      slug = `${baseSlug}-${randomUUID().slice(0, 6)}`;
    }

    const imgMarkdown = Array.isArray(images) && images.length > 0
      ? `\n\n${images.map((u, i) => `![脉冲配图 ${i + 1}](${u})`).join('\n\n')}`
      : '';
    const contentMd = `${note.content_md}${imgMarkdown}`;
    const excerpt = deriveExcerpt(contentMd);
    const { wordCount, readingMinutes } = computeReadingMetrics(contentMd);
    const postId = randomUUID();
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO posts (
          id, slug, title, excerpt, content_md, cover_url, lang, status, pinned, allow_comments,
          author_id, category_id, word_count, reading_minutes, seo_title, seo_description,
          published_at, scheduled_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'zh', 'draft', 0, 1, ?, NULL, ?, ?, '', '', NULL, NULL, ?, ?)`,
      ).run(
        postId,
        slug,
        derivedTitle,
        excerpt,
        contentMd,
        Array.isArray(images) && images[0] ? String(images[0]) : '',
        user.id,
        wordCount,
        readingMinutes,
        now,
        now,
      );
      syncPostTags(db, postId, Array.isArray(noteTags) ? noteTags : []);
      const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
      createRevision(db, row, user.id, `Converted from pulse note ${noteId}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    writeAuditLog(db, {
      user,
      action: 'pulse.convert_to_post',
      targetType: 'post',
      targetId: postId,
      detail: { noteId, slug },
      ip,
    });
    send(201, { post: getHydratedPost(db, postId) });
    return true;
  }

  if (path === `${BASE}/notes` || /^\/api\/admin\/notes\/[^/]+$/.test(path)) {
    const noteMatch = /^\/api\/admin\/notes\/([^/]+)$/.exec(path);
    const sanitizeImages = (arr) => {
      if (!Array.isArray(arr)) return [];
      const out = [];
      for (const item of arr.slice(0, 4)) {
        const u = safeUrl(String(item || ''), { allowRelative: true, max: 500 });
        if (u) out.push(u);
      }
      return out;
    };
    const sanitizeNoteTags = (arr, mdForInline = '') => {
      const merged = [];
      const seen = new Set();
      const pushTag = (raw) => {
        const clean = String(raw || '').replace(/^#+/, '').trim().slice(0, 28);
        if (!clean) return;
        const low = clean.toLowerCase();
        if (seen.has(low) || merged.length >= 8) return;
        seen.add(low);
        merged.push(clean);
      };
      if (Array.isArray(arr)) {
        for (const t of arr) pushTag(t);
      }
      if (mdForInline) {
        const strippedCode = String(mdForInline).replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ');
        for (const m of strippedCode.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]{1,28})/gu)) {
          pushTag(m[1]);
        }
      }
      return merged;
    };
    const formatNote = (r) => {
      let images = [];
      let tags = [];
      try {
        images = JSON.parse(r.images_json || '[]');
      } catch {
        images = [];
      }
      try {
        tags = JSON.parse(r.tags_json || '[]');
      } catch {
        tags = [];
      }
      return {
        id: r.id,
        contentMd: r.content_md,
        contentHtml: renderArticleMarkdown(r.content_md).html,
        images: Array.isArray(images) ? images : [],
        tags: Array.isArray(tags) ? tags : [],
        pinned: Boolean(r.pinned),
        likeCount: r.like_count || 0,
        status: r.status,
        author: r.author_id ? publicAuthor(r, db) : null,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    };

    if (method === 'GET' && !noteMatch) {
      auth.requirePermission(req, 'pulse:read');
      const status = url.searchParams.get('status') ?? 'all';
      if (!['all', 'published', 'draft'].includes(status)) invalid();
      const q = (url.searchParams.get('q') ?? '').trim();
      const where = ['1 = 1'];
      const params = [];
      if (status !== 'all') {
        where.push('pn.status = ?');
        params.push(status);
      }
      if (q) {
        const like = `%${escapeLike(q)}%`;
        where.push("(pn.content_md LIKE ? ESCAPE '\\' OR pn.tags_json LIKE ? ESCAPE '\\')");
        params.push(like, like);
      }
      const rows = db
        .prepare(
          `SELECT pn.*, u.username AS author_username, u.display_name AS author_display_name,
                  u.email AS author_email, u.avatar_url AS author_avatar_url, u.bio AS author_bio, u.role AS author_role
           FROM pulse_notes pn
           LEFT JOIN users u ON u.id = pn.author_id
           WHERE ${where.join(' AND ')}
           ORDER BY pn.pinned DESC, pn.created_at DESC
           LIMIT 100`,
        )
        .all(...params);
      const counts = { published: 0, draft: 0, total: 0 };
      for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM pulse_notes GROUP BY status').all()) {
        counts[r.status] = r.c;
        counts.total += r.c;
      }
      send(200, { notes: rows.map(formatNote), counts });
      return true;
    }

    if (method === 'POST' && !noteMatch) {
      const user = auth.requirePermission(req, 'pulse:manage');
      const input = await readJsonBody(req, 65536);
      fields(input, ['contentMd', 'images', 'tags', 'pinned', 'status'], ['contentMd']);
      const contentMd = rawText(input.contentMd, 8000).trim();
      if (!contentMd) invalid('content_required');
      const images = sanitizeImages(input.images);
      const tags = sanitizeNoteTags(input.tags, contentMd);
      const pinned = input.pinned ? 1 : 0;
      const status = input.status ?? 'published';
      if (!['draft', 'published'].includes(status)) invalid();
      const id = randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO pulse_notes (id, content_md, images_json, tags_json, pinned, like_count, author_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      ).run(id, contentMd, JSON.stringify(images), JSON.stringify(tags), pinned, user.id, status, now, now);
      writeAuditLog(db, {
        user,
        action: 'pulse.create',
        targetType: 'pulse_note',
        targetId: id,
        detail: { status, images: images.length, tags },
        ip,
      });
      const saved = db
        .prepare(
          `SELECT pn.*, u.username AS author_username, u.display_name AS author_display_name,
                  u.email AS author_email, u.avatar_url AS author_avatar_url, u.bio AS author_bio, u.role AS author_role
           FROM pulse_notes pn LEFT JOIN users u ON u.id = pn.author_id WHERE pn.id = ?`,
        )
        .get(id);
      send(201, { note: formatNote(saved) });
      return true;
    }

    if (noteMatch) {
      const user = auth.requirePermission(req, 'pulse:manage');
      const id = decodeURIComponent(noteMatch[1]);
      const existing = db.prepare('SELECT * FROM pulse_notes WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');

      if (method === 'PATCH') {
        const input = await readJsonBody(req, 65536);
        fields(input, ['contentMd', 'images', 'tags', 'pinned', 'status'], []);
        const contentMd =
          'contentMd' in input ? rawText(input.contentMd, 8000).trim() : existing.content_md;
        if (!contentMd) invalid('content_required');
        const imagesJson =
          'images' in input ? JSON.stringify(sanitizeImages(input.images)) : existing.images_json;
        const tagsJson =
          'tags' in input ? JSON.stringify(sanitizeNoteTags(input.tags, '')) : existing.tags_json;
        const pinned = 'pinned' in input ? (input.pinned ? 1 : 0) : existing.pinned;
        const status = 'status' in input ? input.status : existing.status;
        if (!['draft', 'published'].includes(status)) invalid();
        const now = new Date().toISOString();
        db.prepare(
          `UPDATE pulse_notes SET content_md = ?, images_json = ?, tags_json = ?, pinned = ?, status = ?, updated_at = ?
           WHERE id = ?`,
        ).run(contentMd, imagesJson, tagsJson, pinned, status, now, id);
        writeAuditLog(db, { user, action: 'pulse.update', targetType: 'pulse_note', targetId: id, detail: { status }, ip });
        const saved = db
          .prepare(
            `SELECT pn.*, u.username AS author_username, u.display_name AS author_display_name,
                    u.email AS author_email, u.avatar_url AS author_avatar_url, u.bio AS author_bio, u.role AS author_role
             FROM pulse_notes pn LEFT JOIN users u ON u.id = pn.author_id WHERE pn.id = ?`,
          )
          .get(id);
        send(200, { note: formatNote(saved) });
        return true;
      }

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM pulse_notes WHERE id = ?').run(id);
        writeAuditLog(db, { user, action: 'pulse.delete', targetType: 'pulse_note', targetId: id, ip });
        send(200, { deleted: true });
        return true;
      }
    }
  }

  // ── 10. Domains Collection & Buyer Inquiries Admin ────────────────────────
  if (path === `${BASE}/domains` || /^\/api\/admin\/domains\/[^/]+$/.test(path)) {
    const domMatch = /^\/api\/admin\/domains\/([^/]+)$/.exec(path);
    const formatDomain = (r, inquiryCount = 0) => ({
      id: r.id,
      domain: r.domain,
      stem: r.stem,
      tld: r.tld,
      href: r.href,
      sigil: r.sigil || 'torus-link',
      tierStatus: r.tier_status || 'vault',
      tagZh: r.tag_zh || '',
      tagEn: r.tag_en || '',
      noteZh: r.note_zh || '',
      noteEn: r.note_en || '',
      registryInfo: r.registry_info || '',
      allowInquiry: Boolean(r.allow_inquiry),
      priceHint: r.price_hint || '',
      sortOrder: r.sort_order,
      enabled: Boolean(r.enabled),
      inquiryCount,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    });

    if (method === 'GET' && !domMatch) {
      auth.requirePermission(req, 'domains:read');
      const rows = db.prepare('SELECT * FROM domains ORDER BY sort_order ASC, created_at ASC').all();
      const inqMap = new Map();
      for (const ir of db.prepare('SELECT domain_id, COUNT(*) AS c FROM domain_inquiries WHERE domain_id IS NOT NULL GROUP BY domain_id').all()) {
        inqMap.set(ir.domain_id, ir.c);
      }
      send(200, { domains: rows.map((r) => formatDomain(r, inqMap.get(r.id) || 0)) });
      return true;
    }

    if (method === 'POST' && !domMatch) {
      const user = auth.requirePermission(req, 'domains:manage');
      const input = await readJsonBody(req, 32768);
      fields(
        input,
        [
          'domain',
          'stem',
          'tld',
          'href',
          'sigil',
          'tierStatus',
          'tagZh',
          'tagEn',
          'noteZh',
          'noteEn',
          'registryInfo',
          'allowInquiry',
          'priceHint',
          'sortOrder',
          'enabled',
        ],
        ['domain'],
      );
      const cleanDomain = text(input.domain, 80).toUpperCase().replace(/^HTTPS?:\/\//, '').replace(/\/.*$/, '');
      if (!cleanDomain.includes('.')) invalid('invalid_domain');
      if (db.prepare('SELECT id FROM domains WHERE UPPER(domain) = ?').get(cleanDomain)) {
        throw new ApiError(409, 'domain_exists');
      }
      const dotIdx = cleanDomain.lastIndexOf('.');
      const stem = input.stem ? text(input.stem, 60).toUpperCase() : cleanDomain.slice(0, dotIdx);
      const tld = input.tld ? text(input.tld, 24).toUpperCase() : cleanDomain.slice(dotIdx);
      const href = input.href
        ? safeUrl(input.href, { allowRelative: false, max: 300 })
        : `https://${cleanDomain.toLowerCase()}`;
      if (!href) invalid('invalid_url');
      const sigil = input.sigil ?? 'torus-link';
      if (!DOMAIN_SIGILS.has(sigil)) invalid('invalid_sigil');
      const tierStatus = input.tierStatus ?? 'vault';
      if (!DOMAIN_TIERS.has(tierStatus)) invalid('invalid_tier');

      const id = randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO domains (
          id, domain, stem, tld, href, sigil, tier_status, tag_zh, tag_en, note_zh, note_en,
          registry_info, allow_inquiry, price_hint, sort_order, enabled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        cleanDomain,
        stem,
        tld.startsWith('.') ? tld : `.${tld}`,
        href,
        sigil,
        tierStatus,
        text(input.tagZh ?? '', 40, { allowEmpty: true }),
        text(input.tagEn ?? '', 40, { allowEmpty: true }),
        text(input.noteZh ?? '', 240, { allowEmpty: true }),
        text(input.noteEn ?? '', 240, { allowEmpty: true }),
        text(input.registryInfo ?? '', 120, { allowEmpty: true }),
        tierStatus === 'vault' ? 0 : input.allowInquiry === false ? 0 : 1,
        text(input.priceHint ?? '', 60, { allowEmpty: true }),
        Number.isFinite(Number(input.sortOrder)) ? Math.trunc(Number(input.sortOrder)) : 10,
        input.enabled === false ? 0 : 1,
        now,
        now,
      );
      writeAuditLog(db, { user, action: 'domain.create', targetType: 'domain', targetId: id, detail: { domain: cleanDomain }, ip });
      send(201, { domain: formatDomain(db.prepare('SELECT * FROM domains WHERE id = ?').get(id)) });
      return true;
    }

    if (domMatch) {
      const user = auth.requirePermission(req, 'domains:manage');
      const id = decodeURIComponent(domMatch[1]);
      const existing = db.prepare('SELECT * FROM domains WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');

      if (method === 'PATCH') {
        const input = await readJsonBody(req, 32768);
        fields(
          input,
          [
            'domain',
            'stem',
            'tld',
            'href',
            'sigil',
            'tierStatus',
            'tagZh',
            'tagEn',
            'noteZh',
            'noteEn',
            'registryInfo',
            'allowInquiry',
            'priceHint',
            'sortOrder',
            'enabled',
          ],
          [],
        );
        const cleanDomain =
          'domain' in input
            ? text(input.domain, 80).toUpperCase().replace(/^HTTPS?:\/\//, '').replace(/\/.*$/, '')
            : existing.domain;
        if (!cleanDomain.includes('.')) invalid('invalid_domain');
        if (
          cleanDomain !== existing.domain &&
          db.prepare('SELECT id FROM domains WHERE UPPER(domain) = ? AND id != ?').get(cleanDomain, id)
        ) {
          throw new ApiError(409, 'domain_exists');
        }
        const dotIdx = cleanDomain.lastIndexOf('.');
        const stem =
          'stem' in input && input.stem
            ? text(input.stem, 60).toUpperCase()
            : cleanDomain !== existing.domain
              ? cleanDomain.slice(0, dotIdx)
              : existing.stem;
        const rawTld =
          'tld' in input && input.tld
            ? text(input.tld, 24).toUpperCase()
            : cleanDomain !== existing.domain
              ? cleanDomain.slice(dotIdx)
              : existing.tld;
        const tld = rawTld.startsWith('.') ? rawTld : `.${rawTld}`;
        const href =
          'href' in input ? safeUrl(input.href, { allowRelative: false, max: 300 }) : existing.href;
        if (!href) invalid('invalid_url');
        const sigil = 'sigil' in input ? input.sigil : existing.sigil;
        if (!DOMAIN_SIGILS.has(sigil)) invalid('invalid_sigil');
        const tierStatus = 'tierStatus' in input ? input.tierStatus : existing.tier_status;
        if (!DOMAIN_TIERS.has(tierStatus)) invalid('invalid_tier');
        const now = new Date().toISOString();

        db.prepare(
          `UPDATE domains SET
            domain = ?, stem = ?, tld = ?, href = ?, sigil = ?, tier_status = ?,
            tag_zh = ?, tag_en = ?, note_zh = ?, note_en = ?, registry_info = ?,
            allow_inquiry = ?, price_hint = ?, sort_order = ?, enabled = ?, updated_at = ?
           WHERE id = ?`,
        ).run(
          cleanDomain,
          stem,
          tld,
          href,
          sigil,
          tierStatus,
          'tagZh' in input ? text(input.tagZh ?? '', 40, { allowEmpty: true }) : existing.tag_zh,
          'tagEn' in input ? text(input.tagEn ?? '', 40, { allowEmpty: true }) : existing.tag_en,
          'noteZh' in input ? text(input.noteZh ?? '', 240, { allowEmpty: true }) : existing.note_zh,
          'noteEn' in input ? text(input.noteEn ?? '', 240, { allowEmpty: true }) : existing.note_en,
          'registryInfo' in input ? text(input.registryInfo ?? '', 120, { allowEmpty: true }) : existing.registry_info,
          tierStatus === 'vault'
            ? 0
            : 'allowInquiry' in input
              ? input.allowInquiry
                ? 1
                : 0
              : existing.allow_inquiry,
          'priceHint' in input ? text(input.priceHint ?? '', 60, { allowEmpty: true }) : existing.price_hint,
          'sortOrder' in input && Number.isFinite(Number(input.sortOrder))
            ? Math.trunc(Number(input.sortOrder))
            : existing.sort_order,
          'enabled' in input ? (input.enabled ? 1 : 0) : existing.enabled,
          now,
          id,
        );
        writeAuditLog(db, { user, action: 'domain.update', targetType: 'domain', targetId: id, detail: { domain: cleanDomain }, ip });
        send(200, { domain: formatDomain(db.prepare('SELECT * FROM domains WHERE id = ?').get(id)) });
        return true;
      }

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM domains WHERE id = ?').run(id);
        writeAuditLog(db, { user, action: 'domain.delete', targetType: 'domain', targetId: id, detail: { domain: existing.domain }, ip });
        send(200, { deleted: true });
        return true;
      }
    }
  }

  if (path === `${BASE}/domain-inquiries` || /^\/api\/admin\/domain-inquiries\/[^/]+$/.test(path)) {
    const inqMatch = /^\/api\/admin\/domain-inquiries\/([^/]+)$/.exec(path);
    const formatInquiry = (r) => ({
      id: r.id,
      domainId: r.domain_id,
      domainName: r.domain_name,
      buyerName: r.buyer_name,
      buyerEmail: r.buyer_email,
      budget: r.budget || '',
      message: r.message,
      status: r.status,
      createdAt: r.created_at,
    });

    if (method === 'GET' && !inqMatch) {
      auth.requirePermission(req, 'domains:read');
      const status = url.searchParams.get('status') ?? 'all';
      if (!['all', 'pending', 'contacted', 'archived'].includes(status)) invalid();
      const rows =
        status === 'all'
          ? db.prepare('SELECT * FROM domain_inquiries ORDER BY created_at DESC LIMIT 200').all()
          : db.prepare('SELECT * FROM domain_inquiries WHERE status = ? ORDER BY created_at DESC LIMIT 200').all(status);
      const counts = { pending: 0, contacted: 0, archived: 0, total: 0 };
      for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM domain_inquiries GROUP BY status').all()) {
        counts[r.status] = r.c;
        counts.total += r.c;
      }
      send(200, { inquiries: rows.map(formatInquiry), counts });
      return true;
    }

    if (inqMatch) {
      const user = auth.requirePermission(req, 'domains:manage');
      const id = decodeURIComponent(inqMatch[1]);
      const existing = db.prepare('SELECT * FROM domain_inquiries WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');

      if (method === 'PATCH') {
        const input = await readJsonBody(req, 8192);
        fields(input, ['status'], ['status']);
        if (!['pending', 'contacted', 'archived'].includes(input.status)) invalid();
        db.prepare('UPDATE domain_inquiries SET status = ? WHERE id = ?').run(input.status, id);
        writeAuditLog(db, {
          user,
          action: 'domain_inquiry.update',
          targetType: 'domain_inquiry',
          targetId: id,
          detail: { status: input.status, domain: existing.domain_name },
          ip,
        });
        send(200, { inquiry: formatInquiry(db.prepare('SELECT * FROM domain_inquiries WHERE id = ?').get(id)) });
        return true;
      }

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM domain_inquiries WHERE id = ?').run(id);
        writeAuditLog(db, { user, action: 'domain_inquiry.delete', targetType: 'domain_inquiry', targetId: id, ip });
        send(200, { deleted: true });
        return true;
      }
    }
  }

  // ── 10b. Automated Weekly Digest Settings & Preview ───────────────────────
  if (path === `${BASE}/subscribers/weekly-digest`) {
    const user = auth.requirePermission(req, 'subscribers:manage');
    const settings = getSiteSettings(db);
    const activeSubscribers = Number(
      db.prepare("SELECT COUNT(*) AS c FROM subscribers WHERE status = 'active'").get()?.c || 0,
    );

    if (method === 'GET') {
      const cfg = getWeeklyDigestConfig(db);
      const compiled = compileWeeklyDigest(db, config.siteUrl, cfg);
      send(200, {
        config: cfg,
        compiled: {
          weekKey: compiled.weekKey,
          periodLabel: compiled.periodLabel,
          subject: compiled.subject,
          posts: compiled.posts,
          threads: compiled.threads,
          totalItems: compiled.totalItems,
        },
        activeSubscribers,
        smtpEnabled: Boolean(settings.smtp?.enabled),
      });
      return true;
    }

    if (method === 'PUT') {
      const input = await readJsonBody(req, 8192);
      fields(input, ['enabled', 'dayOfWeek', 'hour', 'subjectPrefix', 'maxPosts', 'maxThreads'], []);
      const patch = {};
      if ('enabled' in input) patch.enabled = Boolean(input.enabled);
      if ('dayOfWeek' in input) {
        const d = Math.round(Number(input.dayOfWeek));
        if (!Number.isFinite(d) || d < 1 || d > 7) invalid();
        patch.dayOfWeek = d;
      }
      if ('hour' in input) {
        const h = Math.round(Number(input.hour));
        if (!Number.isFinite(h) || h < 0 || h > 23) invalid();
        patch.hour = h;
      }
      if ('subjectPrefix' in input) {
        patch.subjectPrefix = text(input.subjectPrefix, 48, { allowEmpty: false });
      }
      if ('maxPosts' in input) {
        const mp = Math.round(Number(input.maxPosts));
        if (!Number.isFinite(mp) || mp < 1 || mp > 15) invalid();
        patch.maxPosts = mp;
      }
      if ('maxThreads' in input) {
        const mt = Math.round(Number(input.maxThreads));
        if (!Number.isFinite(mt) || mt < 1 || mt > 20) invalid();
        patch.maxThreads = mt;
      }
      const next = saveWeeklyDigestConfig(db, patch);
      const compiled = compileWeeklyDigest(db, config.siteUrl, next);
      writeAuditLog(db, {
        user,
        action: 'weekly_digest.update',
        targetType: 'settings',
        targetId: 'weeklyDigest',
        detail: {
          enabled: next.enabled,
          dayOfWeek: next.dayOfWeek,
          hour: next.hour,
          maxPosts: next.maxPosts,
          maxThreads: next.maxThreads,
        },
        ip,
      });
      send(200, {
        config: next,
        compiled: {
          weekKey: compiled.weekKey,
          periodLabel: compiled.periodLabel,
          subject: compiled.subject,
          posts: compiled.posts,
          threads: compiled.threads,
          totalItems: compiled.totalItems,
        },
        activeSubscribers,
        smtpEnabled: Boolean(settings.smtp?.enabled),
      });
      return true;
    }
  }

  if (method === 'POST' && path === `${BASE}/subscribers/weekly-digest/test`) {
    const user = auth.requirePermission(req, 'subscribers:manage');
    const input = await readJsonBody(req, 4096);
    fields(input, ['email'], ['email']);
    const toEmail = email(input.email);
    const cfg = getWeeklyDigestConfig(db);
    const compiled = compileWeeklyDigest(db, config.siteUrl, cfg);
    try {
      await notify.sendWeeklyDigestTestEmail({ toEmail, compiled });
    } catch (err) {
      throw new ApiError(400, 'smtp_delivery_failed', err?.message || 'SMTP delivery failed');
    }
    writeAuditLog(db, {
      user,
      action: 'weekly_digest.test',
      targetType: 'subscriber',
      targetId: toEmail,
      detail: { weekKey: compiled.weekKey, totalItems: compiled.totalItems },
      ip,
    });
    send(200, { sent: true, toEmail, subject: compiled.subject, totalItems: compiled.totalItems });
    return true;
  }

  // ── 11. Newsletter Subscribers Admin ──────────────────────────────────────
  if (path === `${BASE}/subscribers` || /^\/api\/admin\/subscribers\/[^/]+$/.test(path)) {
    const user = auth.requirePermission(req, 'subscribers:manage');
    const subMatch = /^\/api\/admin\/subscribers\/([^/]+)$/.exec(path);
    const formatSubscriber = (r) => ({
      id: r.id,
      email: r.email,
      name: r.name || '',
      status: r.status,
      createdAt: r.created_at,
      confirmedAt: r.confirmed_at || null,
      unsubscribedAt: r.unsubscribed_at || null,
    });

    if (method === 'GET' && !subMatch) {
      const status = url.searchParams.get('status') ?? 'all';
      if (!['all', 'active', 'pending', 'unsubscribed'].includes(status)) invalid();
      const q = (url.searchParams.get('q') ?? '').trim();
      const where = ['1 = 1'];
      const params = [];
      if (status !== 'all') {
        where.push('status = ?');
        params.push(status);
      }
      if (q) {
        const like = `%${escapeLike(q)}%`;
        where.push("(email LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')");
        params.push(like, like);
      }
      const rows = db
        .prepare(`SELECT * FROM subscribers WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 500`)
        .all(...params);
      const counts = { active: 0, pending: 0, unsubscribed: 0, total: 0 };
      for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM subscribers GROUP BY status').all()) {
        counts[r.status] = r.c;
        counts.total += r.c;
      }
      send(200, { subscribers: rows.map(formatSubscriber), counts });
      return true;
    }

    if (subMatch) {
      const id = decodeURIComponent(subMatch[1]);
      const existing = db.prepare('SELECT * FROM subscribers WHERE id = ?').get(id);
      if (!existing) throw new ApiError(404, 'not_found');

      if (method === 'PATCH') {
        const input = await readJsonBody(req, 8192);
        fields(input, ['status', 'name'], []);
        const status = 'status' in input ? input.status : existing.status;
        if (!['active', 'pending', 'unsubscribed'].includes(status)) invalid();
        const name = 'name' in input ? text(input.name ?? '', 48, { allowEmpty: true }) : existing.name;
        const now = new Date().toISOString();
        const confirmedAt = status === 'active' ? existing.confirmed_at || now : existing.confirmed_at;
        const unsubscribedAt = status === 'unsubscribed' ? now : null;
        db.prepare(
          'UPDATE subscribers SET status = ?, name = ?, confirmed_at = ?, unsubscribed_at = ? WHERE id = ?',
        ).run(status, name, confirmedAt, unsubscribedAt, id);
        writeAuditLog(db, {
          user,
          action: 'subscriber.update',
          targetType: 'subscriber',
          targetId: id,
          detail: { email: existing.email, status },
          ip,
        });
        send(200, { subscriber: formatSubscriber(db.prepare('SELECT * FROM subscribers WHERE id = ?').get(id)) });
        return true;
      }

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        db.prepare('DELETE FROM subscribers WHERE id = ?').run(id);
        writeAuditLog(db, { user, action: 'subscriber.delete', targetType: 'subscriber', targetId: id, ip });
        send(200, { deleted: true });
        return true;
      }
    }
  }

  return false;
}
