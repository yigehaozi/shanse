import { randomUUID } from 'node:crypto';
import { resolve4, resolve6, resolveCname, resolveNs } from 'node:dns/promises';
import { enqueueAiInvocation } from '../ai-service.mjs';
import { dispatchCircleNotification, extractMentions } from '../circles-notify.mjs';
import { awardAction } from '../economy.mjs';
import {
  STAFF_ROLES,
  sha256Hex,
  signPostUnlockToken,
  verifyPassword,
  verifyPostPreviewToken,
  verifyPostUnlockToken,
  verifySubscriberToken,
  verifyUnsubscribeToken,
} from '../auth.mjs';
import {
  ApiError,
  UUID_RE,
  computeWordMatches,
  email,
  fields,
  invalid,
  readJsonBody,
  safeUrl,
  text,
} from '../http-utils.mjs';
import {
  queryArchive,
  queryAuthorProfile,
  queryBootstrap,
  queryNavPreview,
  queryPostReactions,
  queryPublicAnnouncements,
  queryPublicComments,
  queryPublicDomains,
  queryPublicFriendLinks,
  queryPublicPageBySlug,
  queryPublicPostBySlug,
  queryPublicPosts,
  queryPublicPulseNotes,
  queryPublicSeriesBySlug,
  queryPublicSeriesList,
  queryTaxonomy,
  queryVisitorProfile,
} from '../queries.mjs';
import {
  evaluateRequestGeo,
  generateTicketNo,
  signGeoAppealToken,
  verifyGeoAppealToken,
} from '../geo.mjs';
import { getSiteSettings } from '../settings.mjs';
import { requirePowIfEnabled } from '../pow.mjs';
import { getWords } from './guestbook.mjs';

const BASE = '/api/blog';
const dnsCache = new Map();
const DNS_TTL_MS = 5 * 60 * 1000;
const REACTION_KINDS = new Set(['insight', 'spoton', 'useful', 'cheers']);

export async function handleBlogRoutes(ctx) {
  const { req, url, path, method, db, config, send, sendJsonCacheable, rateLimit, auth, notify, analytics, ip, viewDedupe } = ctx;
  const sendCached = sendJsonCacheable ?? send;
  if (!path.startsWith(`${BASE}/`)) return false;

  const visitorHash = sha256Hex(`${config.encryptionSecret}:v1:${ip}:${req.headers['user-agent'] || ''}`);

  const assertPostUnlocked = (postRow) => {
    if (!postRow?.access_password_hash) return;
    const unlockHeader = String(req.headers['x-post-unlock'] || '');
    if (
      unlockHeader &&
      verifyPostUnlockToken(unlockHeader, postRow.id, postRow.access_password_hash, config.encryptionSecret)
    ) {
      return;
    }
    const staff = auth?.currentUser(req, 'admin') || auth?.currentUser(req, 'member') || null;
    if (staff && STAFF_ROLES.includes(staff.role)) return;
    throw new ApiError(403, 'post_locked');
  };

  // 1. Bootstrap (settings + nav pages + taxonomy)
  if (method === 'GET' && path === `${BASE}/bootstrap`) {
    sendCached(200, queryBootstrap(db, { siteUrl: config.siteUrl }));
    return true;
  }

  // 1a. Topbar Hover Preview Snapshot (public ETag-cached for anonymous; private viewer-aware for signed-in users)
  if (method === 'GET' && path === `${BASE}/nav-preview`) {
    const viewer =
      (auth?.currentMember ? auth.currentMember(req) : null) ||
      (auth?.currentUser ? auth.currentUser(req, 'admin') : null);
    if (viewer) {
      send(200, queryNavPreview(db, viewer));
    } else {
      sendCached(200, queryNavPreview(db, null));
    }
    return true;
  }

  // 1a-geo. Regional Access Diagnostics & Misjudgment Appeal (always whitelisted past 403 gate)
  if (method === 'GET' && path === `${BASE}/geo/status`) {
    const reqPath = (url.searchParams.get('path') || '/').slice(0, 240);
    const result = await evaluateRequestGeo({
      req,
      url,
      path: reqPath,
      ip,
      db,
      auth,
      config,
      fetchImpl: config.geoFetchImpl ?? config.fetchImpl ?? globalThis.fetch,
      forceEnrich: true,
    });
    const appealToken = signGeoAppealToken(result.geo, reqPath, config.encryptionSecret);
    send(200, {
      blocked: result.blocked,
      shadowBlocked: result.shadowBlocked,
      mode: result.mode,
      reason: result.reason,
      geo: result.geo,
      appealToken,
      customNoticeZh: result.geoSettings?.customNoticeZh || '',
      customNoticeEn: result.geoSettings?.customNoticeEn || '',
      contactEmail: result.geoSettings?.contactEmail || '',
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/geo/appeal`) {
    rateLimit(req, 'geoAppeal');
    const input = await readJsonBody(req, 16384);
    fields(
      input,
      ['category', 'email', 'message', 'website', 'appealToken', 'requestPath'],
      ['message'],
    );
    // Honeypot trap: silently accept bot submissions without writing to DB
    if (typeof input.website === 'string' && input.website.trim().length > 0) {
      send(201, { ticketNo: generateTicketNo(), createdAt: new Date().toISOString() });
      return true;
    }
    const category = input.category ?? 'false_positive';
    if (!['false_positive', 'proxy_exit', 'whitelist_request', 'other'].includes(category)) {
      invalid('invalid_category');
    }
    const contactMail = input.email ? email(input.email) : '';
    const message = text(input.message, 1000, { min: 5 });
    const reqPath = text(input.requestPath ?? '/', 240, { allowEmpty: true }) || '/';

    const verified = input.appealToken
      ? verifyGeoAppealToken(input.appealToken, ip, config.encryptionSecret)
      : null;

    let geoSnap;
    if (verified) {
      geoSnap = {
        ip: verified.ip || ip,
        countryCode: verified.cc || '',
        countryName: verified.cn || '',
        regionName: verified.rg || '',
        city: verified.ct || '',
        isp: verified.isp || '',
        asn: verified.asn || '',
        cfRay: verified.ray || '',
        source: verified.src || 'token',
        path: verified.path || reqPath,
      };
    } else {
      const evaluated = await evaluateRequestGeo({
        req,
        url,
        path: reqPath,
        ip,
        db,
        auth,
        config,
        fetchImpl: config.geoFetchImpl ?? config.fetchImpl ?? globalThis.fetch,
        forceEnrich: true,
      });
      geoSnap = evaluated.geo;
    }

    const id = randomUUID();
    const ticketNo = generateTicketNo();
    const now = new Date().toISOString();
    const ua = String(req.headers['user-agent'] || '').slice(0, 300);

    db.prepare(
      `INSERT INTO geo_appeals (
        id, ticket_no, ip, country_code, country_name, region_name, city, isp, asn,
        cf_ray, detection_source, request_path, user_agent, category, email, message, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    ).run(
      id,
      ticketNo,
      geoSnap.ip || ip,
      geoSnap.countryCode || '',
      geoSnap.countryName || '',
      geoSnap.regionName || '',
      geoSnap.city || '',
      geoSnap.isp || '',
      geoSnap.asn || '',
      geoSnap.cfRay || '',
      geoSnap.source || '',
      geoSnap.path || reqPath,
      ua,
      category,
      contactMail,
      message,
      now,
    );

    const saved = db.prepare('SELECT * FROM geo_appeals WHERE id = ?').get(id);
    if (notify?.notifyGeoAppeal && saved) {
      notify.notifyGeoAppeal({ appeal: saved });
    }
    send(201, { ticketNo, createdAt: now });
    return true;
  }

  // 1b. Public Observatory Stats (serves cached Umami API payload when statsMode === 'umami_api')
  if (method === 'GET' && path === `${BASE}/stats`) {
    const cfg = getSiteSettings(db).analytics;
    if (!cfg || cfg.statsMode !== 'umami_api' || !analytics) {
      send(200, { source: 'static_json', fallback: true });
      return true;
    }
    let stats = analytics.getCachedStats();
    if (!stats) {
      try {
        const res = await analytics.syncNow();
        stats = res.stats;
      } catch {
        send(503, { error: 'stats_unavailable', source: 'umami_api', fallback: true });
        return true;
      }
    }
    send(200, { source: 'umami_api', ...stats });
    return true;
  }

  // 2. Taxonomy
  if (method === 'GET' && path === `${BASE}/taxonomy`) {
    sendCached(200, queryTaxonomy(db));
    return true;
  }

  // 3. Archive
  if (method === 'GET' && path === `${BASE}/archive`) {
    sendCached(200, queryArchive(db));
    return true;
  }

  // 4. Paginated posts list with search, filters & sort
  if (method === 'GET' && path === `${BASE}/posts`) {
    const page = url.searchParams.get('page') ?? '1';
    const limit = url.searchParams.get('limit') ?? String(getSiteSettings(db).postsPerPage || 10);
    const sort = url.searchParams.get('sort') ?? 'latest';
    if (!/^\d+$/.test(page) || !/^\d+$/.test(limit)) invalid();
    if (!['latest', 'popular', 'liked'].includes(sort)) invalid();
    const result = queryPublicPosts(db, {
      page: Number(page),
      limit: Number(limit),
      category: url.searchParams.get('category') ?? '',
      tag: url.searchParams.get('tag') ?? '',
      lang: url.searchParams.get('lang') ?? '',
      author: url.searchParams.get('author') ?? '',
      q: url.searchParams.get('q') ?? '',
      sort,
    });
    sendCached(200, result);
    return true;
  }

  // 4b. Public active announcements
  if (method === 'GET' && path === `${BASE}/announcements`) {
    sendCached(200, { announcements: queryPublicAnnouncements(db) });
    return true;
  }

  // 4c. Public Author Profile Dossier (/api/blog/authors/:username)
  const authorProfileMatch = /^\/api\/blog\/authors\/([^/]+)$/.exec(path);
  if (method === 'GET' && authorProfileMatch) {
    const username = decodeURIComponent(authorProfileMatch[1]);
    const profile = queryAuthorProfile(db, username);
    if (!profile) throw new ApiError(404, 'not_found');
    sendCached(200, { profile });
    return true;
  }

  // 4d. Public Visitor / Community Identity Card (/api/blog/users/:name)
  const visitorProfileMatch = /^\/api\/blog\/users\/([^/]+)$/.exec(path);
  if (method === 'GET' && visitorProfileMatch) {
    const name = decodeURIComponent(visitorProfileMatch[1]);
    const scope = url.searchParams.get('scope') === 'visitor' ? 'visitor' : 'auto';
    const profile = queryVisitorProfile(db, name, { scope });
    if (!profile) throw new ApiError(404, 'not_found');
    sendCached(200, { profile });
    return true;
  }

  // 4e-0. Public Series Directory (/api/blog/series)
  if (method === 'GET' && path === `${BASE}/series`) {
    sendCached(200, queryPublicSeriesList(db));
    return true;
  }

  // 4e. Public Series / Collection Detail (/api/blog/series/:slug)
  const seriesMatch = /^\/api\/blog\/series\/([^/]+)$/.exec(path);
  if (method === 'GET' && seriesMatch) {
    const slug = decodeURIComponent(seriesMatch[1]);
    const series = queryPublicSeriesBySlug(db, slug);
    if (!series) throw new ApiError(404, 'not_found');
    sendCached(200, { series });
    return true;
  }

  // 5. Post detail by slug (supports signed ?preview=<token> and X-Post-Unlock header)
  const postDetailMatch = /^\/api\/blog\/posts\/([^/]+)$/.exec(path);
  if (method === 'GET' && postDetailMatch) {
    const slug = decodeURIComponent(postDetailMatch[1]);
    const previewToken = url.searchParams.get('preview') || '';
    const unlockHeader = String(req.headers['x-post-unlock'] || '');
    const targetRow = db
      .prepare('SELECT id, access_password_hash FROM posts WHERE slug = ?')
      .get(slug);

    let includeDraft = false;
    if (previewToken) {
      if (targetRow && verifyPostPreviewToken(previewToken, targetRow.id, config.encryptionSecret)) {
        includeDraft = true;
      } else {
        throw new ApiError(404, 'not_found');
      }
    }

    let unlocked = false;
    if (targetRow?.access_password_hash && unlockHeader) {
      unlocked = verifyPostUnlockToken(
        unlockHeader,
        targetRow.id,
        targetRow.access_password_hash,
        config.encryptionSecret,
      );
    }

    const post = queryPublicPostBySlug(db, slug, { visitorHash, includeDraft, unlocked });
    if (!post) throw new ApiError(404, 'not_found');
    if (includeDraft && post.status !== 'published') {
      post.isPreview = true;
    }
    send(200, { post });
    return true;
  }

  // 5b. Unlock password-protected post
  const postUnlockMatch = /^\/api\/blog\/posts\/([^/]+)\/unlock$/.exec(path);
  if (method === 'POST' && postUnlockMatch) {
    rateLimit(req, 'login');
    const slug = decodeURIComponent(postUnlockMatch[1]);
    const input = await readJsonBody(req, 4096);
    fields(input, ['password']);
    const row = db
      .prepare("SELECT id, access_password_hash FROM posts WHERE slug = ? AND status = 'published'")
      .get(slug);
    if (!row || !row.access_password_hash) throw new ApiError(404, 'not_found');
    const ok = await verifyPassword(String(input.password || ''), row.access_password_hash);
    if (!ok) throw new ApiError(403, 'wrong_password');
    const unlockToken = signPostUnlockToken(row.id, row.access_password_hash, config.encryptionSecret);
    const post = queryPublicPostBySlug(db, slug, { visitorHash, unlocked: true });
    send(200, { unlockToken, post });
    return true;
  }

  // 5c. Toggle 4-way Swiss geometric reaction on post
  const postReactMatch = /^\/api\/blog\/posts\/([^/]+)\/react$/.exec(path);
  if (method === 'POST' && postReactMatch) {
    rateLimit(req, 'like');
    const slug = decodeURIComponent(postReactMatch[1]);
    const input = await readJsonBody(req, 4096);
    fields(input, ['kind']);
    const kind = String(input.kind || '');
    if (!REACTION_KINDS.has(kind)) invalid('invalid_reaction');
    const post = db
      .prepare("SELECT id, access_password_hash FROM posts WHERE slug = ? AND status = 'published'")
      .get(slug);
    if (!post) throw new ApiError(404, 'not_found');
    assertPostUnlocked(post);

    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = db
        .prepare('SELECT 1 FROM post_reactions WHERE post_id = ? AND kind = ? AND visitor_hash = ?')
        .get(post.id, kind, visitorHash);
      if (existing) {
        db.prepare('DELETE FROM post_reactions WHERE post_id = ? AND kind = ? AND visitor_hash = ?').run(
          post.id,
          kind,
          visitorHash,
        );
      } else {
        db.prepare('INSERT INTO post_reactions (post_id, kind, visitor_hash, created_at) VALUES (?, ?, ?, ?)').run(
          post.id,
          kind,
          visitorHash,
          new Date().toISOString(),
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    send(200, { reactions: queryPostReactions(db, post.id, visitorHash) });
    return true;
  }

  // 6. Increment post view (deduped per visitor for 30 minutes)
  const postViewMatch = /^\/api\/blog\/posts\/([^/]+)\/view$/.exec(path);
  if (method === 'POST' && postViewMatch) {
    const slug = decodeURIComponent(postViewMatch[1]);
    const post = db.prepare("SELECT id, view_count FROM posts WHERE slug = ? AND status = 'published'").get(slug);
    if (!post) throw new ApiError(404, 'not_found');
    const dedupeKey = `${post.id}:${visitorHash}`;
    const now = Date.now();
    const until = viewDedupe.get(dedupeKey) || 0;
    let viewCount = post.view_count;
    if (now >= until) {
      if (viewDedupe.size > 20000) viewDedupe.clear();
      viewDedupe.set(dedupeKey, now + 30 * 60 * 1000);
      db.prepare('UPDATE posts SET view_count = view_count + 1 WHERE id = ?').run(post.id);
      viewCount += 1;
    }
    send(200, { viewCount });
    return true;
  }

  // 7. Toggle post like (idempotent per visitor hash)
  const postLikeMatch = /^\/api\/blog\/posts\/([^/]+)\/like$/.exec(path);
  if (method === 'POST' && postLikeMatch) {
    rateLimit(req, 'like');
    const slug = decodeURIComponent(postLikeMatch[1]);
    const post = db
      .prepare("SELECT id, like_count, access_password_hash FROM posts WHERE slug = ? AND status = 'published'")
      .get(slug);
    if (!post) throw new ApiError(404, 'not_found');
    assertPostUnlocked(post);

    let liked = false;
    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = db
        .prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND visitor_hash = ?')
        .get(post.id, visitorHash);
      if (existing) {
        db.prepare('DELETE FROM post_likes WHERE post_id = ? AND visitor_hash = ?').run(post.id, visitorHash);
        liked = false;
      } else {
        db.prepare('INSERT INTO post_likes (post_id, visitor_hash, created_at) VALUES (?, ?, ?)').run(
          post.id,
          visitorHash,
          new Date().toISOString(),
        );
        liked = true;
      }
      const count = db.prepare('SELECT COUNT(*) AS count FROM post_likes WHERE post_id = ?').get(post.id).count;
      db.prepare('UPDATE posts SET like_count = ? WHERE id = ?').run(count, post.id);
      db.exec('COMMIT');
      send(200, { liked, likeCount: count });
      return true;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // 8. List comments for post
  const postCommentsMatch = /^\/api\/blog\/posts\/([^/]+)\/comments$/.exec(path);
  if (method === 'GET' && postCommentsMatch) {
    const slug = decodeURIComponent(postCommentsMatch[1]);
    const post = db
      .prepare("SELECT id, allow_comments, access_password_hash FROM posts WHERE slug = ? AND status = 'published'")
      .get(slug);
    if (!post) throw new ApiError(404, 'not_found');
    assertPostUnlocked(post);
    const viewer = auth.currentMember(req) || auth.currentUser(req, 'admin');
    const data = queryPublicComments(db, post.id, viewer?.id || null);
    send(200, { ...data, allowComments: Boolean(post.allow_comments) });
    return true;
  }

  // 9. Create comment or 2-level nested reply
  if (method === 'POST' && postCommentsMatch) {
    const slug = decodeURIComponent(postCommentsMatch[1]);
    const post = db
      .prepare("SELECT id, slug, title, allow_comments, access_password_hash FROM posts WHERE slug = ? AND status = 'published'")
      .get(slug);
    if (!post) throw new ApiError(404, 'not_found');
    assertPostUnlocked(post);
    if (!post.allow_comments) throw new ApiError(403, 'comments_closed');

    const authedUser = auth?.currentUser(req, 'member') || auth?.currentUser(req, 'admin') || null;
    const isStaffAuthor = Boolean(authedUser && STAFF_ROLES.includes(authedUser.role));

    const input = await readJsonBody(req, 16384);
    fields(
      input,
      ['name', 'email', 'website', 'body', 'seed', 'requestId', 'parentId', 'replyToId', 'notifyReplies', 'powToken', 'hp'],
      authedUser ? ['body', 'seed', 'requestId'] : ['name', 'body', 'seed', 'requestId'],
    );

    // Honeypot anti-bot field: silently pretend accepted without persisting
    if (typeof input.hp === 'string' && input.hp.trim() !== '') {
      send(201, { id: randomUUID(), status: 'pending' });
      return true;
    }

    const fallbackAuthedName = authedUser
      ? [...String(authedUser.display_name || authedUser.username || '').trim()].slice(0, 32).join('')
      : '';
    const name = fallbackAuthedName ? text(fallbackAuthedName, 32) : text(input.name, 32);
    const content = text(input.body, 2000);
    const rawAddress = email(input.email ?? '');
    const address = rawAddress || (authedUser?.email ? email(authedUser.email) : '');
    const website = safeUrl(input.website ?? '', { allowRelative: false, max: 256 });
    const notifyReplies = Boolean(input.notifyReplies && address);

    if (
      typeof input.seed !== 'string' ||
      !UUID_RE.test(input.seed) ||
      typeof input.requestId !== 'string' ||
      !UUID_RE.test(input.requestId)
    ) {
      invalid();
    }

    let rootParentId = null;
    let replyToId = null;
    let replyToName = '';
    let targetComment = null;

    if (input.replyToId || input.parentId) {
      const targetId = String(input.replyToId || input.parentId);
      targetComment = db
        .prepare("SELECT * FROM comments WHERE id = ? AND post_id = ? AND status = 'published'")
        .get(targetId, post.id);
      if (!targetComment) throw new ApiError(404, 'parent_not_found');
      // Enforce strict 2-level visual nesting: flatten replies to replies under the root parent while keeping @replyToName
      rootParentId = targetComment.parent_id || targetComment.id;
      replyToId = targetComment.id;
      replyToName = targetComment.name;
    }

    const payloadHash = sha256Hex(
      JSON.stringify([post.id, rootParentId, replyToId, name, address, website, content, input.seed]),
    );
    const prior = db.prepare('SELECT * FROM comment_submissions WHERE request_id = ?').get(input.requestId);
    if (prior) {
      if (prior.payload_hash !== payloadHash) throw new ApiError(409, 'conflict');
      const existing = db.prepare('SELECT id, status FROM comments WHERE id = ?').get(prior.comment_id);
      send(201, { id: prior.comment_id, status: existing?.status ?? 'pending' });
      return true;
    }

    rateLimit(req, 'submit');

    const settings = getSiteSettings(db);
    requirePowIfEnabled(db, {
      settings,
      secret: config.encryptionSecret,
      scope: 'comment',
      token: input.powToken,
      authedUser,
    });
    const matches = computeWordMatches([name, content, website], getWords(db));
    const initialStatus =
      isStaffAuthor || (settings.commentModeration === 'auto_publish' && matches.length === 0)
        ? 'published'
        : 'pending';
    const now = new Date().toISOString();
    const publishedAt = initialStatus === 'published' ? now : null;
    const id = randomUUID();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO comments (
          id, post_id, parent_id, reply_to_id, reply_to_name, author_user_id, is_admin_reply,
          name, email, website, body, seed, status, notify_replies, unsubscribed, created_at, published_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      ).run(
        id,
        post.id,
        rootParentId,
        replyToId,
        replyToName,
        authedUser ? authedUser.id : null,
        isStaffAuthor ? 1 : 0,
        name,
        address,
        website,
        content,
        input.seed,
        initialStatus,
        notifyReplies ? 1 : 0,
        now,
        publishedAt,
      );
      db.prepare('INSERT INTO comment_submissions (request_id, payload_hash, comment_id) VALUES (?, ?, ?)').run(
        input.requestId,
        payloadHash,
        id,
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    const saved = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
    notify.notifyNewComment({ post, comment: saved, parentComment: targetComment });
    const commentLink = `/posts/${encodeURIComponent(post.slug)}#comment-${encodeURIComponent(id)}`;
    if (initialStatus === 'published') {
      const notifiedBlogUsers = new Set(authedUser?.id ? [authedUser.id] : []);
      if (targetComment?.author_user_id && !notifiedBlogUsers.has(targetComment.author_user_id)) {
        notifiedBlogUsers.add(targetComment.author_user_id);
        dispatchCircleNotification(db, notify, {
          recipientId: targetComment.author_user_id,
          actorId: authedUser?.id || null,
          type: 'post_comment_reply',
          title: `${name} 回复了你在文章《${post.title}》的评论`,
          excerpt: content.slice(0, 140),
          linkUrl: commentLink,
          skipEmail: true,
        });
      }
      const commentMentions = extractMentions(content, 5);
      for (const handle of commentMentions) {
        if (handle.toLowerCase() === 'ai') continue;
        const mentioned = db
          .prepare("SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND status = 'active' AND COALESCE(is_ai, 0) = 0")
          .get(handle);
        if (mentioned && !notifiedBlogUsers.has(mentioned.id)) {
          notifiedBlogUsers.add(mentioned.id);
          dispatchCircleNotification(db, notify, {
            recipientId: mentioned.id,
            actorId: authedUser?.id || null,
            type: 'mention',
            title: `${name} 在文章《${post.title}》评论中提到了你`,
            excerpt: content.slice(0, 140),
            linkUrl: commentLink,
          });
        }
      }
    }
    let coinReward = null;
    let aiTrigger = null;
    if (initialStatus === 'published' && authedUser?.id) {
      coinReward = awardAction(db, notify, {
        userId: authedUser.id,
        kind: 'post_comment',
        refType: 'comment',
        refId: id,
        textLength: [...content.trim()].length,
        meta: { postId: post.id, postSlug: post.slug },
        note: `在文章《${post.title.slice(0, 36)}》发表评论`,
        linkUrl: `/posts/${encodeURIComponent(post.slug)}#comment-${encodeURIComponent(id)}`,
      });
    }
    if (initialStatus === 'published') {
      aiTrigger = enqueueAiInvocation(db, {
        notify,
        encryptionSecret: config.encryptionSecret,
        scene: 'post_comment',
        triggerUser: authedUser,
        postId: post.id,
        sourceId: id,
        sourceText: content,
        linkUrl: `/posts/${encodeURIComponent(post.slug)}#comment-${encodeURIComponent(id)}`,
        uploadsDir: config.uploadsDir,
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

  // 10. Friend Links public directory & self-service application
  if (method === 'GET' && path === `${BASE}/links`) {
    sendCached(200, queryPublicFriendLinks(db));
    return true;
  }

  if (method === 'POST' && path === `${BASE}/links/apply`) {
    rateLimit(req, 'submit');
    const settings = getSiteSettings(db);
    if (!settings.friendLinks?.enabled || !settings.friendLinks?.allowApplications) {
      throw new ApiError(403, 'applications_closed');
    }
    const input = await readJsonBody(req, 16384);
    fields(
      input,
      ['name', 'url', 'logoUrl', 'description', 'category', 'rssUrl', 'contactEmail', 'note', 'powToken', 'hp'],
      ['name', 'url', 'description'],
    );
    // Silent honeypot drop for bots
    if (typeof input.hp === 'string' && input.hp.trim().length > 0) {
      send(201, { submitted: true, status: 'pending' });
      return true;
    }
    requirePowIfEnabled(db, {
      settings,
      secret: config.encryptionSecret,
      scope: 'friend_link',
      token: input.powToken,
    });

    const name = text(input.name, 60);
    const siteUrl = safeUrl(input.url, { allowRelative: false, max: 300 });
    if (!siteUrl) invalid('invalid_url');
    const logoUrl = input.logoUrl ? safeUrl(input.logoUrl, { allowRelative: true, max: 400 }) : '';
    const description = text(input.description, 200);
    const category = text(input.category ?? '', 40, { allowEmpty: true });
    const rssUrl = input.rssUrl ? safeUrl(input.rssUrl, { allowRelative: false, max: 300 }) : '';
    const contactEmail = email(input.contactEmail ?? '');
    const note = text(input.note ?? '', 400, { allowEmpty: true });

    const normalizedUrl = siteUrl.replace(/\/+$/, '').toLowerCase();
    const dup = db
      .prepare(
        `SELECT id FROM friend_links
         WHERE status IN ('pending', 'approved') AND lower(rtrim(url, '/')) = ?`,
      )
      .get(normalizedUrl);
    if (dup) throw new ApiError(409, 'duplicate_url');

    const id = randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO friend_links (
        id, name, url, logo_url, description, category, rss_url, contact_email, note,
        status, sort_order, featured, ip_hash, created_at, updated_at, approved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 100, 0, ?, ?, ?, NULL)`,
    ).run(id, name, siteUrl, logoUrl, description, category, rssUrl, contactEmail, note, visitorHash, now, now);

    const saved = db.prepare('SELECT * FROM friend_links WHERE id = ?').get(id);
    notify.notifyNewFriendLink?.({ link: saved });
    send(201, { id, submitted: true, status: 'pending' });
    return true;
  }

  // 11. Public standalone page by slug
  const pageMatch = /^\/api\/blog\/pages\/([^/]+)$/.exec(path);
  if (method === 'GET' && pageMatch) {
    const slug = decodeURIComponent(pageMatch[1]);
    const page = queryPublicPageBySlug(db, slug);
    if (!page) throw new ApiError(404, 'not_found');
    sendCached(200, { page });
    return true;
  }

  // 11. Unsubscribe from comment reply email notifications
  if (method === 'POST' && path === `${BASE}/unsubscribe`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['token']);
    const commentId = verifyUnsubscribeToken(input.token, config.encryptionSecret);
    if (!commentId) throw new ApiError(400, 'invalid_token');
    const row = db.prepare('SELECT id FROM comments WHERE id = ?').get(commentId);
    if (!row) throw new ApiError(404, 'not_found');
    db.prepare('UPDATE comments SET unsubscribed = 1, notify_replies = 0 WHERE id = ?').run(commentId);
    send(200, { unsubscribed: true });
    return true;
  }

  // 12. Public Pulse Micro-Notes Stream & Like
  if (method === 'GET' && path === `${BASE}/notes`) {
    const page = Number(url.searchParams.get('page') || '1') || 1;
    const limit = Number(url.searchParams.get('limit') || '20') || 20;
    const tag = url.searchParams.get('tag') || '';
    send(200, queryPublicPulseNotes(db, { page, limit, tag, visitorHash }));
    return true;
  }

  const noteLikeMatch = /^\/api\/blog\/notes\/([^/]+)\/like$/.exec(path);
  if (method === 'POST' && noteLikeMatch) {
    rateLimit(req, 'like');
    const id = decodeURIComponent(noteLikeMatch[1]);
    const note = db.prepare("SELECT id FROM pulse_notes WHERE id = ? AND status = 'published'").get(id);
    if (!note) throw new ApiError(404, 'not_found');

    let liked = false;
    let likeCount = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      const exists = db
        .prepare('SELECT 1 FROM pulse_likes WHERE note_id = ? AND visitor_hash = ?')
        .get(id, visitorHash);
      if (exists) {
        db.prepare('DELETE FROM pulse_likes WHERE note_id = ? AND visitor_hash = ?').run(id, visitorHash);
        liked = false;
      } else {
        db.prepare('INSERT INTO pulse_likes (note_id, visitor_hash, created_at) VALUES (?, ?, ?)').run(
          id,
          visitorHash,
          new Date().toISOString(),
        );
        liked = true;
      }
      likeCount = db.prepare('SELECT COUNT(*) AS c FROM pulse_likes WHERE note_id = ?').get(id).c;
      db.prepare('UPDATE pulse_notes SET like_count = ? WHERE id = ?').run(likeCount, id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    send(200, { liked, likeCount });
    return true;
  }

  // 13. Public Domain Collection, Live DNS Telemetry & Inquiry Submission
  if (method === 'GET' && path === `${BASE}/domains`) {
    send(200, { domains: queryPublicDomains(db) });
    return true;
  }

  const domainDnsMatch = /^\/api\/blog\/domains\/([^/]+)\/dns$/.exec(path);
  if (method === 'GET' && domainDnsMatch) {
    rateLimit(req, 'profile');
    const rawDomain = decodeURIComponent(domainDnsMatch[1]).trim().toUpperCase();
    const record = db
      .prepare('SELECT domain FROM domains WHERE UPPER(domain) = ? AND enabled = 1')
      .get(rawDomain);
    if (!record) throw new ApiError(404, 'not_found');

    const host = record.domain.toLowerCase();
    const now = Date.now();
    const cached = dnsCache.get(host);
    if (cached && cached.exp > now) {
      send(200, cached.data);
      return true;
    }

    const started = Date.now();
    const withTimeout = (p) =>
      Promise.race([
        p,
        new Promise((_, rej) => setTimeout(() => rej(new Error('dns_timeout')), 3500)),
      ]).catch(() => []);

    const [a, aaaa, cname, ns] = await Promise.all([
      withTimeout(resolve4(host)),
      withTimeout(resolve6(host)),
      withTimeout(resolveCname(host)),
      withTimeout(resolveNs(host)),
    ]);

    const payload = {
      domain: record.domain,
      queriedAt: new Date().toISOString(),
      latencyMs: Date.now() - started,
      records: {
        A: Array.isArray(a) ? a.slice(0, 8) : [],
        AAAA: Array.isArray(aaaa) ? aaaa.slice(0, 8) : [],
        CNAME: Array.isArray(cname) ? cname.slice(0, 4) : [],
        NS: Array.isArray(ns) ? ns.slice(0, 6) : [],
      },
    };
    if (dnsCache.size > 200) dnsCache.clear();
    dnsCache.set(host, { exp: now + DNS_TTL_MS, data: payload });
    send(200, payload);
    return true;
  }

  if (method === 'POST' && path === `${BASE}/domains/inquire`) {
    rateLimit(req, 'submit');
    const input = await readJsonBody(req, 16384);
    fields(input, ['domainId', 'name', 'email', 'budget', 'message', 'powToken', 'hp'], ['domainId', 'name', 'email', 'message']);
    if (typeof input.hp === 'string' && input.hp.trim()) {
      send(201, { submitted: true });
      return true;
    }
    const settings = getSiteSettings(db);
    requirePowIfEnabled(db, {
      settings,
      secret: config.encryptionSecret,
      scope: 'domain_inquiry',
      token: input.powToken,
    });
    const target = db
      .prepare('SELECT id, domain, tier_status, allow_inquiry FROM domains WHERE id = ? AND enabled = 1')
      .get(String(input.domainId || ''));
    if (!target) throw new ApiError(404, 'not_found');
    if (target.tier_status === 'vault' || !target.allow_inquiry) throw new ApiError(403, 'inquiry_closed');

    const buyerName = text(input.name, 60);
    const buyerEmail = email(input.email);
    if (!buyerEmail) invalid('invalid_email');
    const budget = text(input.budget ?? '', 80, { allowEmpty: true });
    const msg = text(input.message, 1200);
    const id = randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO domain_inquiries (id, domain_id, domain_name, buyer_name, buyer_email, budget, message, status, ip_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    ).run(id, target.id, target.domain, buyerName, buyerEmail, budget, msg, visitorHash, now);

    const saved = db.prepare('SELECT * FROM domain_inquiries WHERE id = ?').get(id);
    notify.notifyDomainInquiry?.({ inquiry: saved });
    send(201, { id, submitted: true });
    return true;
  }

  // 14. Newsletter Subscription (Double Opt-in + 1-click Unsubscribe)
  if (method === 'POST' && path === `${BASE}/subscribe`) {
    rateLimit(req, 'submit');
    const settings = getSiteSettings(db);
    if (settings.newsletterEnabled === false) throw new ApiError(403, 'newsletter_disabled');
    const input = await readJsonBody(req, 8192);
    fields(input, ['email', 'name', 'hp'], ['email']);
    if (typeof input.hp === 'string' && input.hp.trim()) {
      send(200, { status: 'pending_confirmation' });
      return true;
    }
    const addr = email(input.email).toLowerCase();
    if (!addr) invalid('invalid_email');
    const subName = text(input.name ?? '', 48, { allowEmpty: true });
    const now = new Date().toISOString();

    let existing = db.prepare('SELECT * FROM subscribers WHERE email = ?').get(addr);
    if (existing?.status === 'active') {
      send(200, { status: 'already_active' });
      return true;
    }
    if (existing) {
      db.prepare("UPDATE subscribers SET name = COALESCE(NULLIF(?, ''), name), status = 'pending', unsubscribed_at = NULL WHERE id = ?").run(
        subName,
        existing.id,
      );
      existing = db.prepare('SELECT * FROM subscribers WHERE id = ?').get(existing.id);
    } else {
      const id = randomUUID();
      db.prepare(
        "INSERT INTO subscribers (id, email, name, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
      ).run(id, addr, subName, now);
      existing = db.prepare('SELECT * FROM subscribers WHERE id = ?').get(id);
    }

    notify.sendSubscriberConfirmEmail?.({ subscriber: existing });
    send(201, { status: 'pending_confirmation' });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/subscribe/confirm`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['token']);
    const sid = verifySubscriberToken(input.token, 'confirm', config.encryptionSecret);
    if (!sid) throw new ApiError(400, 'invalid_token');
    const row = db.prepare('SELECT * FROM subscribers WHERE id = ?').get(sid);
    if (!row) throw new ApiError(404, 'not_found');
    const now = new Date().toISOString();
    db.prepare(
      "UPDATE subscribers SET status = 'active', confirmed_at = COALESCE(confirmed_at, ?), unsubscribed_at = NULL WHERE id = ?",
    ).run(now, sid);
    send(200, { confirmed: true, email: row.email });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/subscribe/unsubscribe`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['token']);
    const sid = verifySubscriberToken(input.token, 'unsub', config.encryptionSecret);
    if (!sid) throw new ApiError(400, 'invalid_token');
    const row = db.prepare('SELECT * FROM subscribers WHERE id = ?').get(sid);
    if (!row) throw new ApiError(404, 'not_found');
    const now = new Date().toISOString();
    db.prepare("UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ? WHERE id = ?").run(now, sid);
    send(200, { unsubscribed: true, email: row.email });
    return true;
  }

  throw new ApiError(404, 'not_found');
}
