import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { STAFF_ROLES, can, sha256Hex, validPasswordHash } from './auth.mjs';
import { openDatabase } from './db.mjs';
import { configureGeoDataDir, evaluateRequestGeo, signGeoAppealToken } from './geo.mjs';
import { renderGeoBlockedHtml } from './geo-html.mjs';
import { detectRequestLanguage } from './lang.mjs';
import { ApiError, clientIp } from './http-utils.mjs';
import { createAnalyticsService } from './analytics.mjs';
import { serveUploadFile } from './media.mjs';
import { createNotificationService } from './notify.mjs';
import { createScheduler } from './scheduler.mjs';
import { getSiteSettings } from './settings.mjs';
import { createSsrService } from './ssr.mjs';
import { handleAuthRoutes } from './routes/auth.mjs';
import { handlePowRoutes } from './routes/pow.mjs';
import { handleCircleRoutes } from './routes/circles.mjs';
import { handleEconomyRoutes } from './routes/economy.mjs';
import { closeSseHub } from './sse-hub.mjs';
import { handleNotificationRoutes } from './routes/notifications.mjs';
import { handleSyncRoutes } from './routes/sync.mjs';
import { handleSocialRoutes } from './routes/social.mjs';
import { handleGuestbookRoutes } from './routes/guestbook.mjs';
import { handleBlogRoutes } from './routes/blog.mjs';
import { handleAdminAuthRoutes } from './routes/admin-auth.mjs';
import { handleAdminContentRoutes } from './routes/admin-content.mjs';
import { handleAdminCircleRoutes } from './routes/admin-circles.mjs';
import { handleAdminEconomyRoutes } from './routes/admin-economy.mjs';
import { handleAdminGeoRoutes } from './routes/admin-geo.mjs';
import { handleAdminSystemRoutes } from './routes/admin-system.mjs';
import { handleAdminUidRoutes } from './routes/admin-uids.mjs';
import { handleAiRoutes } from './routes/ai.mjs';
import { recoverStaleAiInvocations } from './ai-service.mjs';

const ADMIN_COOKIE_NAME = 'guestbook_session';
const MEMBER_COOKIE_NAME = 'wwwss_member_session';
const ADMIN_SESSION_MS = 24 * 60 * 60 * 1000;
const MEMBER_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export function createSiteServer(config = {}) {
  if (!validPasswordHash(config.passwordHash)) {
    throw new Error('A valid scrypt admin password hash is required.');
  }
  const allowedOrigins = new Set(
    config.allowedOrigins ?? ['https://example.com', 'http://127.0.0.1:5173', 'http://localhost:5173'],
  );
  if (
    !allowedOrigins.size ||
    [...allowedOrigins].some((origin) => !/^https?:\/\//.test(origin) || new URL(origin).origin !== origin)
  ) {
    throw new Error('Allowed origins must be exact HTTP(S) origins.');
  }

  const encryptionSecret = config.siteSecret || config.passwordHash;
  const siteUrl = config.siteUrl || 'https://example.com';
  const uploadsDir = resolve(config.uploadsDir ?? 'data/uploads');
  const distDir = resolve(config.distDir ?? 'dist');
  const dbPathResolved = resolve(config.dbPath ?? 'data/guestbook.sqlite');
  const geoDataDir = resolve(config.geoDataDir ?? resolve(dirname(dbPathResolved), 'geoip'));
  configureGeoDataDir(geoDataDir);

  const { db } = openDatabase(config);

  const limits = new Map();
  const rateRules = {
    login: [8, 15 * 60 * 1000],
    register: [5, 60 * 60 * 1000],
    upload: [15, 10 * 60 * 1000],
    submit: [10, 60 * 60 * 1000],
    geoAppeal: [5, 60 * 60 * 1000],
    powChallenge: [30, 10 * 60 * 1000],
    powRedeem: [30, 10 * 60 * 1000],
    profile: [20, 60 * 1000],
    like: [60, 60 * 1000],
    ...config.rateLimits,
  };
  const viewDedupe = new Map();

  function rateLimit(req, action) {
    const ip = clientIp(req, Boolean(config.trustLoopbackProxy));
    const now = Date.now();
    for (const [key, item] of limits) {
      if (item.until <= now) limits.delete(key);
    }
    const key = `${action}:${ip}`;
    const [max, windowMs] = rateRules[action];
    const item = limits.get(key) ?? { count: 0, until: now + windowMs };
    if (item.count >= max || (!limits.has(key) && limits.size >= 10000)) {
      throw new ApiError(429, 'rate_limited');
    }
    item.count++;
    limits.set(key, item);
  }

  function cookieNameForScope(scope = 'admin') {
    return scope === 'member' ? MEMBER_COOKIE_NAME : ADMIN_COOKIE_NAME;
  }

  function extractTokenHash(req, scope = 'admin') {
    const name = cookieNameForScope(scope);
    const value = (req.headers.cookie || '')
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${name}=`))
      ?.slice(name.length + 1);
    return value && /^[a-f0-9]{64}$/.test(value) ? sha256Hex(value) : null;
  }

  function buildSessionCookie(value, maxAge, scope = 'admin') {
    const name = cookieNameForScope(scope);
    return `${name}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${config.production ? '; Secure' : ''}`;
  }

  function appendSetCookie(res, cookieStr) {
    const existing = res.getHeader('Set-Cookie');
    if (!existing) {
      res.setHeader('Set-Cookie', cookieStr);
    } else if (Array.isArray(existing)) {
      res.setHeader('Set-Cookie', [...existing, cookieStr]);
    } else {
      res.setHeader('Set-Cookie', [String(existing), cookieStr]);
    }
  }

  const auth = {
    currentTokenHash(req, scope = 'admin') {
      return extractTokenHash(req, scope);
    },
    currentUser(req, scope = 'admin') {
      const hash = extractTokenHash(req, scope);
      if (!hash) return null;
      const now = Date.now();
      const row = db
        .prepare(
          `SELECT u.*, s.token_hash, s.scope AS session_scope, s.token_version AS session_token_version
           FROM sessions s
           LEFT JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = ? AND s.scope = ? AND s.expires_at > ?`,
        )
        .get(hash, scope, now);
      if (!row) return null;
      // Fallback for any pre-migration admin session row without user_id (strictly admin scope)
      const user = row.id
        ? row
        : scope === 'admin'
          ? db.prepare("SELECT * FROM users WHERE role = 'admin' AND status = 'active' ORDER BY created_at ASC LIMIT 1").get()
          : null;
      if (!user || user.status !== 'active') return null;
      if (row.id && Number(row.session_token_version ?? 1) !== Number(user.token_version ?? 1)) {
        return null;
      }
      if (scope === 'admin' && !STAFF_ROLES.includes(user.role)) {
        return null;
      }
      db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').run(
        new Date(now).toISOString(),
        hash,
      );
      return user;
    },
    currentMember(req) {
      return this.currentUser(req, 'member');
    },
    requireAuth(req, scope = 'admin') {
      const user = this.currentUser(req, scope);
      if (!user) throw new ApiError(401, 'unauthorized');
      return user;
    },
    requireMember(req) {
      return this.requireAuth(req, 'member');
    },
    requirePermission(req, permission) {
      const user = this.requireAuth(req, 'admin');
      if (!can(user, permission)) throw new ApiError(403, 'forbidden');
      return user;
    },
    createSession(req, res, user, rawToken, scope = 'admin') {
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      const ip = clientIp(req, Boolean(config.trustLoopbackProxy));
      const ua = String(req.headers['user-agent'] || '').slice(0, 240);
      const ttl = scope === 'member' ? MEMBER_SESSION_MS : ADMIN_SESSION_MS;
      const version = Number(user.token_version ?? 1);
      db.prepare('DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?').run(
        now,
        extractTokenHash(req, scope) || '',
      );
      db.prepare(
        `INSERT INTO sessions (token_hash, expires_at, id, user_id, ip, user_agent, created_at, last_seen_at, scope, token_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(sha256Hex(rawToken), now + ttl, randomUUID(), user.id, ip, ua, nowIso, nowIso, scope, version);
      appendSetCookie(res, buildSessionCookie(rawToken, ttl / 1000, scope));
    },
    destroyCurrentSession(req, res, scope = 'admin') {
      const hash = extractTokenHash(req, scope);
      if (hash) db.prepare('DELETE FROM sessions WHERE token_hash = ? AND scope = ?').run(hash, scope);
      appendSetCookie(res, buildSessionCookie('', 0, scope));
    },
  };

  const analytics = createAnalyticsService({
    db,
    encryptionSecret,
    fetchImpl: config.fetchImpl ?? null,
  });
  const notify = createNotificationService({
    db,
    siteUrl,
    encryptionSecret,
    mailTransport: config.mailTransport ?? null,
    fetchImpl: config.fetchImpl ?? null,
  });
  const scheduler = createScheduler(db, {
    analytics,
    notify,
    uploadsDir,
    geoDataDir,
    geoSyncFetchImpl: config.geoSyncFetchImpl ?? config.fetchImpl ?? null,
    siteUrl,
  });
  const ssr = createSsrService({ db, distDir, siteUrl, encryptionSecret });

  recoverStaleAiInvocations(db, notify);

  if (!config.disableBackgroundJobs) {
    notify.start();
    scheduler.start();
  }

  const runtimeConfig = {
    ...config,
    allowedOrigins,
    encryptionSecret,
    siteUrl,
    uploadsDir,
    distDir,
    geoDataDir,
  };

  const server = createServer(async (req, res) => {
    const computeWeakEtag = (buf) => `W/"${createHash('sha1').update(buf).digest('hex').slice(0, 16)}"`;
    const matchesIfNoneMatch = (etag) => {
      const header = String(req.headers['if-none-match'] || '').trim();
      if (!header) return false;
      if (header === '*') return true;
      const cleanTarget = etag.replace(/^W\//i, '');
      return header
        .split(',')
        .map((part) => part.trim().replace(/^W\//i, ''))
        .some((part) => part === cleanTarget);
    };

    const sendCacheable = ({ body, contentType, cacheControl, headOnly = false, extraHeaders = {} }) => {
      if (res.headersSent) return;
      const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
      const etag = computeWeakEtag(buf);
      if (matchesIfNoneMatch(etag)) {
        res.writeHead(304, {
          ETag: etag,
          'Cache-Control': cacheControl,
          'X-Content-Type-Options': 'nosniff',
          ...extraHeaders,
        });
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': String(buf.length),
        ETag: etag,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
        ...extraHeaders,
      });
      res.end(headOnly ? undefined : buf);
    };

    const send = (status, value) => {
      if (res.headersSent) return;
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify(value));
    };

    const sendJsonCacheable = (status, value, cacheControl = 'no-cache') => {
      if (status !== 200 || (req.method !== 'GET' && req.method !== 'HEAD')) {
        send(status, value);
        return;
      }
      sendCacheable({
        body: JSON.stringify(value),
        contentType: 'application/json; charset=utf-8',
        cacheControl,
        headOnly: req.method === 'HEAD',
      });
    };

    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const path = url.pathname;
      const method = req.method || 'GET';
      const ip = clientIp(req, Boolean(config.trustLoopbackProxy));

      const isRead = method === 'GET' || method === 'HEAD';
      const headOnly = method === 'HEAD';

      // 1. Static uploaded media delivery (/uploads/YYYY/MM/<uuid>.<ext>)
      if (isRead && path.startsWith('/uploads/')) {
        serveUploadFile(uploadsDir, path.slice('/uploads/'.length), res, headOnly);
        return;
      }

      // 1.5 Lightweight production health check (always exempt from geo gate)
      if (isRead && path === '/api/health') {
        const payload = JSON.stringify({ ok: true, uptime: Math.round(process.uptime()) });
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': String(Buffer.byteLength(payload)),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(headOnly ? undefined : payload);
        return;
      }

      // 1.8 Regional Access Gate (blocks Mainland CN by default; HK/MO/TW & overseas exempt)
      const geoCheck = await evaluateRequestGeo({
        req,
        url,
        path,
        ip,
        db,
        auth,
        config: runtimeConfig,
        fetchImpl: config.geoFetchImpl ?? config.fetchImpl ?? globalThis.fetch,
      });
      if (geoCheck.shadowBlocked) {
        res.setHeader('X-WWWSS-Geo-Shadow', geoCheck.geo.countryCode || 'CN');
      }
      if (geoCheck.blocked) {
        const appealToken = signGeoAppealToken(geoCheck.geo, path, encryptionSecret);
        const siteSettings = getSiteSettings(db);
        const geoCfg = geoCheck.geoSettings || siteSettings.geoAccess || {};
        if (path.startsWith('/api/')) {
          const payload = JSON.stringify({
            error: 'geo_blocked',
            geo: geoCheck.geo,
            appealToken,
            customNoticeZh: geoCfg.customNoticeZh || '',
            customNoticeEn: geoCfg.customNoticeEn || '',
            contactEmail: geoCfg.contactEmail || '',
          });
          res.writeHead(403, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': String(Buffer.byteLength(payload)),
            'Cache-Control': 'private, no-store, no-cache',
            Vary: 'CF-IPCountry',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(headOnly ? undefined : payload);
          return;
        }
        const initialLang = detectRequestLanguage(req, {
          fallback: 'en',
          countryCode: geoCheck.geo?.countryCode || '',
        });
        const html = renderGeoBlockedHtml({
          siteTitle: siteSettings.siteTitle || '山色',
          geo: geoCheck.geo,
          appealToken,
          customNoticeZh: geoCfg.customNoticeZh || '',
          customNoticeEn: geoCfg.customNoticeEn || '',
          contactEmail: geoCfg.contactEmail || '',
          initialLang,
        });
        const buf = Buffer.from(html, 'utf8');
        res.writeHead(403, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': String(buf.length),
          'Cache-Control': 'private, no-store, no-cache',
          Vary: 'CF-IPCountry, Accept-Language, Cookie',
          'X-Robots-Tag': 'noindex, nofollow',
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'SAMEORIGIN',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
        });
        res.end(headOnly ? undefined : buf);
        return;
      }

      // 2. Dynamic RSS, Sitemap, JSON Feed, OPML & llms.txt (ETag + 304)
      if (isRead && path === '/rss.xml') {
        sendCacheable({
          body: ssr.renderRssXml(),
          contentType: 'application/rss+xml; charset=utf-8',
          cacheControl: 'public, max-age=120, must-revalidate',
          headOnly,
        });
        return;
      }

      if (isRead && path === '/forum/rss.xml') {
        sendCacheable({
          body: ssr.renderForumRssXml(),
          contentType: 'application/rss+xml; charset=utf-8',
          cacheControl: 'public, max-age=120, must-revalidate',
          headOnly,
        });
        return;
      }

      const boardRssMatch = /^\/(?:f|c)\/([^/]+)\/rss\.xml$/.exec(path);
      if (isRead && boardRssMatch) {
        const xml = ssr.renderForumRssXml(decodeURIComponent(boardRssMatch[1]));
        if (!xml) throw new ApiError(404, 'not_found');
        sendCacheable({
          body: xml,
          contentType: 'application/rss+xml; charset=utf-8',
          cacheControl: 'public, max-age=120, must-revalidate',
          headOnly,
        });
        return;
      }

      const threadMdMatch = /^\/t\/([^/]+)\.md$/.exec(path);
      if (isRead && threadMdMatch) {
        const md = ssr.renderThreadMarkdown(decodeURIComponent(threadMdMatch[1]));
        if (!md) throw new ApiError(404, 'not_found');
        sendCacheable({
          body: md,
          contentType: 'text/markdown; charset=utf-8',
          cacheControl: 'public, max-age=120, must-revalidate',
          headOnly,
        });
        return;
      }

      if (isRead && path === '/sitemap.xml') {
        sendCacheable({
          body: ssr.renderSitemapXml(),
          contentType: 'application/xml; charset=utf-8',
          cacheControl: 'public, max-age=300, must-revalidate',
          headOnly,
        });
        return;
      }

      if (isRead && path === '/feed.json') {
        sendCacheable({
          body: ssr.renderJsonFeed(),
          contentType: 'application/feed+json; charset=utf-8',
          cacheControl: 'public, max-age=120, must-revalidate',
          headOnly,
        });
        return;
      }

      if (isRead && path === '/links.opml') {
        sendCacheable({
          body: ssr.renderFriendLinksOpml(),
          contentType: 'text/x-opml; charset=utf-8',
          cacheControl: 'public, max-age=300, must-revalidate',
          headOnly,
          extraHeaders: {
            'Content-Disposition': 'inline; filename="www-ss-blogroll.opml"',
          },
        });
        return;
      }

      if (isRead && path === '/llms.txt') {
        sendCacheable({
          body: ssr.renderLlmsTxt(),
          contentType: 'text/plain; charset=utf-8',
          cacheControl: 'public, max-age=300, must-revalidate',
          headOnly,
        });
        return;
      }

      const rawMdMatch = /^\/posts\/([^/]+)\.md$/.exec(path);
      if (isRead && rawMdMatch) {
        const md = ssr.renderPostMarkdown(decodeURIComponent(rawMdMatch[1]));
        if (!md) throw new ApiError(404, 'not_found');
        sendCacheable({
          body: md,
          contentType: 'text/markdown; charset=utf-8',
          cacheControl: 'public, max-age=120, must-revalidate',
          headOnly,
        });
        return;
      }

      // 3. API Routes
      if (path.startsWith('/api/')) {
        // Strict CSRF Origin whitelist for all admin, auth, community & authenticated comment mutations
        const hasSessionCookie =
          Boolean(extractTokenHash(req, 'admin')) || Boolean(extractTokenHash(req, 'member'));
        const isProtectedMutation =
          ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method) &&
          (path.startsWith('/api/admin/') ||
            path.startsWith('/api/guestbook/admin/') ||
            path.startsWith('/api/auth/') ||
            path.startsWith('/api/ai/') ||
            path === '/api/circles' ||
            path.startsWith('/api/circles/') ||
            path === '/api/forum' ||
            path.startsWith('/api/forum/') ||
            path === '/api/me/forum' ||
            path.startsWith('/api/me/') ||
            path.startsWith('/api/users/') ||
            path.startsWith('/api/threads/') ||
            path.startsWith('/api/replies/') ||
            path === '/api/economy' ||
            path.startsWith('/api/economy/') ||
            path === '/api/notifications' ||
            path.startsWith('/api/notifications/') ||
            (hasSessionCookie &&
              (/^\/api\/blog\/posts\/[^/]+\/comments$/.test(path) || path === '/api/guestbook/messages')));
        if (isProtectedMutation && !allowedOrigins.has(req.headers.origin)) {
          throw new ApiError(403, 'origin_denied');
        }

        const ctx = {
          req,
          res,
          url,
          path,
          method,
          db,
          config: runtimeConfig,
          send,
          sendJsonCacheable,
          rateLimit,
          auth,
          notify,
          analytics,
          scheduler,
          ip,
          viewDedupe,
        };

        if (await handlePowRoutes(ctx)) return;
        if (await handleAiRoutes(ctx)) return;
        if (await handleAuthRoutes(ctx)) return;
        if (await handleCircleRoutes(ctx)) return;
        if (await handleEconomyRoutes(ctx)) return;
        if (await handleNotificationRoutes(ctx)) return;
        if (await handleSyncRoutes(ctx)) return;
        if (await handleSocialRoutes(ctx)) return;
        if (await handleGuestbookRoutes(ctx)) return;
        if (await handleBlogRoutes(ctx)) return;
        if (await handleAdminAuthRoutes(ctx)) return;
        if (await handleAdminCircleRoutes(ctx)) return;
        if (await handleAdminEconomyRoutes(ctx)) return;
        if (await handleAdminGeoRoutes(ctx)) return;
        if (await handleAdminUidRoutes(ctx)) return;
        if (await handleAdminContentRoutes(ctx)) return;
        if (await handleAdminSystemRoutes(ctx)) return;
        throw new ApiError(404, 'not_found');
      }

      // 4. Dynamic SEO HTML Meta + semantic injection for frontend blog routes
      if (
        isRead &&
        !path.startsWith('/admin') &&
        (!path.includes('.') || path.startsWith('/u/') || path.startsWith('/authors/'))
      ) {
        const rendered = ssr.renderHtmlPage(path, url.searchParams, req);
        if (rendered.redirect) {
          res.writeHead(rendered.status || 302, {
            Location: rendered.redirect,
            'Cache-Control': 'no-cache',
          });
          res.end();
          return;
        }
        const { status, html } = rendered;
        res.writeHead(status, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': String(Buffer.byteLength(html)),
          'Cache-Control': 'no-cache',
          Vary: 'CF-IPCountry, Accept-Language, Cookie',
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'SAMEORIGIN',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
        });
        res.end(headOnly ? undefined : html);
        return;
      }

      throw new ApiError(404, 'not_found');
    } catch (error) {
      if (!res.headersSent) {
        const status = error instanceof ApiError ? error.status : 500;
        const payload = {
          error: error instanceof ApiError ? error.message : 'storage_error',
          ...(error instanceof ApiError && error.extra ? error.extra : {}),
        };
        send(status, payload);
      } else {
        res.end();
      }
    }
  });

  server.requestTimeout = 30000;
  server.headersTimeout = 10000;
  server.on('close', () => {
    closeSseHub(db);
    notify.stop();
    scheduler.stop();
    db.close();
  });

  // Expose internal handles for deterministic testing
  server._internals = { db, notify, analytics, scheduler, ssr };
  return server;
}

/** Backward-compatible export preserving server/app.test.mjs verbatim */
export function createGuestbookServer(config = {}) {
  return createSiteServer({
    rateLimits: { login: [5, 15 * 60 * 1000], ...config.rateLimits },
    ...config,
  });
}
