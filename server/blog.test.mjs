import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import { createSiteServer } from './app.mjs';
import { generateTotpToken, hashPassword } from './auth.mjs';
import { openDatabase } from './db.mjs';
import { getSiteSettings } from './settings.mjs';

const ORIGIN = 'http://127.0.0.1:5173';
const ADMIN_PASS = 'super-secure-admin-password-123';
const adminHash = await hashPassword(ADMIN_PASS);

// Minimal valid 1x1 PNG buffer (67 bytes)
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082',
  'hex',
);

async function makeFixture(t, extra = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'wwwss-blog-test-'));
  const dbPath = join(dir, 'site.sqlite');
  const uploadsDir = join(dir, 'uploads');
  const distDir = join(dir, 'dist');
  await writeFile(
    join(dir, 'index.html'),
    '<!doctype html><html><head><title>example.com</title><meta name="description" content="base" /><link rel="canonical" href="https://example.com/" /><meta property="og:type" content="website" /><meta property="og:url" content="https://example.com/" /><meta property="og:title" content="example.com" /><meta property="og:description" content="base" /><meta property="og:image" content="https://example.com/og-image.png" /><meta name="twitter:title" content="example.com" /><meta name="twitter:description" content="base" /><meta name="twitter:image" content="https://example.com/og-image.png" /></head><body><div id="root"></div></body></html>',
  );

  const sentMails = [];
  const sentWebhooks = [];
  const mailTransport = {
    async sendMail(msg) {
      sentMails.push(msg);
      return { messageId: randomUUID() };
    },
  };
  const fetchImpl = async (url, options) => {
    sentWebhooks.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return { ok: true, status: 200 };
  };

  const server = createSiteServer({
    dbPath,
    uploadsDir,
    distDir: dir,
    siteUrl: 'https://example.com',
    siteSecret: 'test-encryption-secret-32-bytes-ok',
    passwordHash: adminHash,
    allowedOrigins: [ORIGIN],
    disableBackgroundJobs: true,
    mailTransport,
    fetchImpl,
    ...extra,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((done, reject) => server.close((err) => (err ? reject(err) : done())));
    await rm(dir, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  async function api(path, { method = 'GET', json, cookie, origin = ORIGIN, headers = {}, body } = {}) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(origin ? { Origin: origin } : {}),
        ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      body: body ?? (json !== undefined ? JSON.stringify(json) : undefined),
    });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') || ct.includes('+json')
      ? await res.json()
      : ct.includes('text/') || ct.includes('xml')
        ? await res.text()
        : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data, cookie: res.headers.get('set-cookie'), headers: res.headers };
  }

  async function login(username = 'admin', password = ADMIN_PASS, totpCode = undefined) {
    const r = await api('/api/admin/login', {
      method: 'POST',
      json: { username, password, ...(totpCode ? { totpCode } : {}) },
    });
    return { res: r, cookie: r.cookie ? r.cookie.split(';')[0] : null };
  }

  return { api, login, server, sentMails, sentWebhooks, dbPath, dir, distDir };
}

test('RBAC permissions, multi-user authorship, 2FA TOTP + recovery codes, and session management', async (t) => {
  const { api, login } = await makeFixture(t);
  const { cookie: adminCookie } = await login();
  assert.ok(adminCookie);

  // Create editor & moderator users
  const editorRes = await api('/api/admin/users', {
    method: 'POST',
    cookie: adminCookie,
    json: { username: 'alice', displayName: 'Alice Editor', role: 'editor', password: 'alice-password-123' },
  });
  assert.equal(editorRes.status, 201);
  const modRes = await api('/api/admin/users', {
    method: 'POST',
    cookie: adminCookie,
    json: { username: 'bob', displayName: 'Bob Mod', role: 'moderator', password: 'bob-password-123' },
  });
  assert.equal(modRes.status, 201);

  const { cookie: aliceCookie } = await login('alice', 'alice-password-123');
  const { cookie: bobCookie } = await login('bob', 'bob-password-123');

  // Admin creates a post; editor creates her own post; moderator cannot create post
  const adminPost = await api('/api/admin/posts', {
    method: 'POST',
    cookie: adminCookie,
    json: { title: 'Admin Architecture Note', contentMd: '# Hello\n\nAdmin body', status: 'published' },
  });
  assert.equal(adminPost.status, 201);

  const alicePost = await api('/api/admin/posts', {
    method: 'POST',
    cookie: aliceCookie,
    json: { title: 'Alice Essay', contentMd: '## Writing\n\nAlice body', status: 'published' },
  });
  assert.equal(alicePost.status, 201);

  assert.equal(
    (
      await api('/api/admin/posts', {
        method: 'POST',
        cookie: bobCookie,
        json: { title: 'Blocked', contentMd: 'No perms' },
      })
    ).status,
    403,
  );

  // Editor cannot edit admin's post, cannot access settings or users, cannot moderate guestbook
  assert.equal(
    (
      await api(`/api/admin/posts/${adminPost.data.post.id}`, {
        method: 'PATCH',
        cookie: aliceCookie,
        json: { title: 'Hijack' },
      })
    ).status,
    403,
  );
  assert.equal((await api('/api/admin/settings', { cookie: aliceCookie })).status, 403);
  assert.equal((await api('/api/admin/users', { cookie: aliceCookie })).status, 403);
  assert.equal((await api('/api/guestbook/admin/messages', { cookie: aliceCookie })).status, 403);

  // Moderator CAN moderate guestbook and comments, CANNOT view settings or media library
  assert.equal((await api('/api/guestbook/admin/messages', { cookie: bobCookie })).status, 200);
  assert.equal((await api('/api/admin/comments', { cookie: bobCookie })).status, 200);
  assert.equal((await api('/api/admin/settings', { cookie: bobCookie })).status, 403);
  assert.equal((await api('/api/admin/media', { cookie: bobCookie })).status, 403);

  // Moderator CAN upload & clear their own profile avatar; disguised SVG is rejected
  const avBoundary = '----wwwssAvatarBoundary';
  const buildAvatarBody = (filename, buf) =>
    Buffer.concat([
      Buffer.from(
        `--${avBoundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      buf,
      Buffer.from(`\r\n--${avBoundary}--\r\n`),
    ]);
  const badAvatar = await api('/api/admin/profile/avatar', {
    method: 'POST',
    cookie: bobCookie,
    headers: { 'Content-Type': `multipart/form-data; boundary=${avBoundary}` },
    body: buildAvatarBody('xss.png', Buffer.from('<svg onload=alert(1)></svg>')),
  });
  assert.equal(badAvatar.status, 400);
  assert.equal(badAvatar.data.error, 'unsupported_media_type');

  const goodAvatar = await api('/api/admin/profile/avatar', {
    method: 'POST',
    cookie: bobCookie,
    headers: { 'Content-Type': `multipart/form-data; boundary=${avBoundary}` },
    body: buildAvatarBody('bob.png', TINY_PNG),
  });
  assert.equal(goodAvatar.status, 200);
  assert.match(goodAvatar.data.media.url, /^\/uploads\/\d{4}\/\d{2}\/.+\.png$/);
  assert.equal(goodAvatar.data.user.customAvatarUrl, goodAvatar.data.media.url);
  assert.equal(goodAvatar.data.user.avatarUrl, goodAvatar.data.media.url);
  assert.equal(goodAvatar.data.media.refCount, 1);

  const clearedAvatar = await api('/api/admin/profile', {
    method: 'PATCH',
    cookie: bobCookie,
    json: { avatarUrl: '' },
  });
  assert.equal(clearedAvatar.status, 200);
  assert.equal(clearedAvatar.data.user.customAvatarUrl, '');

  // Super admin CAN assign & clear another user's avatarUrl via PATCH /api/admin/users/:id
  const adminPatchAvatar = await api(`/api/admin/users/${editorRes.data.user.id}`, {
    method: 'PATCH',
    cookie: adminCookie,
    json: { avatarUrl: goodAvatar.data.media.url },
  });
  assert.equal(adminPatchAvatar.status, 200);
  assert.equal(adminPatchAvatar.data.user.customAvatarUrl, goodAvatar.data.media.url);
  assert.equal(adminPatchAvatar.data.user.avatarUrl, goodAvatar.data.media.url);

  // Setup & enable TOTP 2FA on Alice
  const setup2fa = await api('/api/admin/profile/2fa/setup', { method: 'POST', cookie: aliceCookie, json: {} });
  assert.equal(setup2fa.status, 200);
  assert.match(setup2fa.data.otpauthUrl, /^otpauth:\/\/totp\//);
  const validCode = generateTotpToken(setup2fa.data.secret);
  const enable2fa = await api('/api/admin/profile/2fa/enable', {
    method: 'POST',
    cookie: aliceCookie,
    json: { code: validCode },
  });
  assert.equal(enable2fa.status, 200);
  assert.equal(enable2fa.data.recoveryCodes.length, 8);

  // Login without TOTP now asks for totpRequired
  const step1 = await login('alice', 'alice-password-123');
  assert.equal(step1.res.data.totpRequired, true);
  assert.equal(step1.cookie, null);

  // Login with recovery code succeeds and consumes it
  const recovery = enable2fa.data.recoveryCodes[0];
  const step2 = await login('alice', 'alice-password-123', recovery);
  assert.equal(step2.res.data.authenticated, true);
  assert.ok(step2.cookie);
  const reuse = await login('alice', 'alice-password-123', recovery);
  assert.equal(reuse.res.status, 401);

  // Sessions list shows active sessions & revoke others works
  const sessions = await api('/api/admin/profile/sessions', { cookie: step2.cookie });
  assert.ok(sessions.data.sessions.length >= 2);
  await api('/api/admin/profile/sessions/others', { method: 'DELETE', cookie: step2.cookie, json: {} });
  assert.equal((await api('/api/admin/profile', { cookie: aliceCookie })).status, 401);
  assert.equal((await api('/api/admin/profile', { cookie: step2.cookie })).status, 200);
});

test('posts lifecycle, scheduled auto-publishing, revisions rollback, CJK + FTS search, views & likes', async (t) => {
  const { api, login, server } = await makeFixture(t);
  const { cookie } = await login();

  const cat = await api('/api/admin/categories', {
    method: 'POST',
    cookie,
    json: { name: 'Engineering', slug: 'engineering', description: 'Systems & architecture' },
  });
  assert.equal(cat.status, 201);

  const created = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: '瑞士工业风博客架构笔记',
      slug: 'swiss-blog-architecture',
      contentMd: '# 架构设计\n\n## 数据库\n\n使用 SQLite WAL 与 FTS5。[^1]\n\n> [!NOTE]\n> 保持极简。\n\n[^1]: 原生内置。',
      categoryId: cat.data.category.id,
      tags: ['SQLite', 'Architecture'],
      status: 'published',
      pinned: true,
      lang: 'zh',
    },
  });
  assert.equal(created.status, 201);
  const postId = created.data.post.id;

  // Edit post & verify revision snapshot + rollback
  const edited = await api(`/api/admin/posts/${postId}`, {
    method: 'PATCH',
    cookie,
    json: { title: '瑞士工业风博客架构 v2', contentMd: '## 第二版\n\n更新后的内容。', revisionSummary: 'v2 edit' },
  });
  assert.equal(edited.status, 200);
  const revs = await api(`/api/admin/posts/${postId}/revisions`, { cookie });
  assert.equal(revs.data.revisions.length, 2);
  const firstRev = revs.data.revisions[1];
  const restored = await api(`/api/admin/posts/${postId}/revisions/${firstRev.id}/restore`, {
    method: 'POST',
    cookie,
    json: {},
  });
  assert.equal(restored.status, 200);
  assert.equal(restored.data.post.title, '瑞士工业风博客架构笔记');

  // Scheduled post auto-publishes when due
  const pastIso = new Date(Date.now() - 5000).toISOString();
  const sched = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: 'Scheduled Post',
      slug: 'scheduled-post',
      contentMd: 'Auto publish content',
      status: 'scheduled',
      scheduledAt: pastIso,
    },
  });
  assert.equal(sched.status, 201);
  assert.equal((await api('/api/blog/posts/scheduled-post')).status, 404);
  server._internals.scheduler.tick();
  assert.equal((await api('/api/blog/posts/scheduled-post')).status, 200);

  // CJK search + English FTS search
  const cjkSearch = await api('/api/blog/posts?q=%E7%91%9E%E5%A3%AB');
  assert.equal(cjkSearch.data.posts.length, 1);
  assert.equal(cjkSearch.data.posts[0].slug, 'swiss-blog-architecture');
  const enSearch = await api('/api/blog/posts?q=Auto');
  assert.equal(enSearch.data.posts.length, 1);

  // Detail includes rendered TOC, footnotes, callouts; view dedupes; like toggles
  const detail = await api('/api/blog/posts/swiss-blog-architecture');
  assert.equal(detail.status, 200);
  assert.ok(detail.data.post.toc.some((item) => item.text === '数据库'));
  assert.ok(detail.data.post.contentHtml.includes('md-callout-note'));
  assert.ok(detail.data.post.contentHtml.includes('md-footnotes'));

  const v1 = await api('/api/blog/posts/swiss-blog-architecture/view', { method: 'POST', json: {} });
  const v2 = await api('/api/blog/posts/swiss-blog-architecture/view', { method: 'POST', json: {} });
  assert.equal(v1.data.viewCount, 1);
  assert.equal(v2.data.viewCount, 1);

  const l1 = await api('/api/blog/posts/swiss-blog-architecture/like', { method: 'POST', json: {} });
  assert.deepEqual(l1.data, { liked: true, likeCount: 1 });
  const l2 = await api('/api/blog/posts/swiss-blog-architecture/like', { method: 'POST', json: {} });
  assert.deepEqual(l2.data, { liked: false, likeCount: 0 });
});

test('nested comments, moderation strategy toggle, official reply, SMTP/Webhook queue & unsubscribe', async (t) => {
  const { api, login, server, sentMails, sentWebhooks } = await makeFixture(t);
  const { cookie } = await login();

  await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: { title: 'Comments Test', slug: 'comments-test', contentMd: 'Discuss below', status: 'published' },
  });

  // Enable SMTP + Webhook + auto_publish moderation with sensitive word hold
  await api('/api/guestbook/admin/words', { method: 'POST', cookie, json: { text: 'spamword' } });
  const setRes = await api('/api/admin/settings', {
    method: 'PATCH',
    cookie,
    json: {
      commentModeration: 'auto_publish',
      smtp: {
        enabled: true,
        host: 'smtp.example.test',
        port: 465,
        secure: true,
        user: 'bot@example.com',
        password: 'smtp-secret-value',
        fromName: 'example.com',
        fromEmail: 'bot@example.com',
        notifyAdminEmail: 'owner@example.com',
        notifyOnComment: true,
        notifyVisitorReply: true,
      },
      webhook: {
        enabled: true,
        preset: 'generic',
        url: 'https://hooks.example.test/wwwss',
        secret: 'wh-hmac-secret',
        notifyOnComment: true,
      },
    },
  });
  assert.equal(setRes.status, 200);
  // Secrets are never returned in plaintext
  assert.equal(JSON.stringify(setRes.data).includes('smtp-secret-value'), false);
  assert.equal(JSON.stringify(setRes.data).includes('wh-hmac-secret'), false);
  assert.equal(setRes.data.settings.smtp.hasPassword, true);
  assert.equal(setRes.data.settings.webhook.hasUrl, true);

  // Clean comment auto-publishes; sensitive-word comment is held pending; honeypot silently dropped
  const c1 = await api('/api/blog/posts/comments-test/comments', {
    method: 'POST',
    json: {
      name: 'Reader A',
      email: 'reader@example.test',
      body: 'Great **architecture**!',
      seed: randomUUID(),
      requestId: randomUUID(),
      notifyReplies: true,
    },
  });
  assert.equal(c1.status, 201);
  assert.equal(c1.data.status, 'published');

  const cSpam = await api('/api/blog/posts/comments-test/comments', {
    method: 'POST',
    json: {
      name: 'Spammer',
      body: 'Contains spamword inside',
      seed: randomUUID(),
      requestId: randomUUID(),
    },
  });
  assert.equal(cSpam.status, 201);
  assert.equal(cSpam.data.status, 'pending');

  const cBot = await api('/api/blog/posts/comments-test/comments', {
    method: 'POST',
    json: {
      name: 'Bot',
      body: 'Buy now',
      hp: 'filled-by-bot',
      seed: randomUUID(),
      requestId: randomUUID(),
    },
  });
  assert.equal(cBot.status, 201);

  // Admin replies officially to Reader A -> triggers reply email with unsubscribe token
  const reply = await api(`/api/admin/comments/${c1.data.id}/reply`, {
    method: 'POST',
    cookie,
    json: { body: 'Thanks for reading!' },
  });
  assert.equal(reply.status, 201);
  assert.equal(reply.data.comment.isAdminReply, true);

  // Flush notification queue
  await server._internals.notify.processDueJobs();
  assert.ok(sentMails.some((m) => m.to === 'owner@example.com'));
  const visitorMail = sentMails.find((m) => m.to === 'reader@example.test');
  assert.ok(visitorMail);
  assert.ok(sentWebhooks.length >= 1);
  assert.match(sentWebhooks[0].headers['X-WWWSS-Signature'], /^sha256=[a-f0-9]{64}$/);

  // Extract unsubscribe token and verify one-click unsubscribe works
  const tokenMatch = /\/unsubscribe\?token=([^\s"<]+)/.exec(visitorMail.text);
  assert.ok(tokenMatch);
  const unsub = await api('/api/blog/unsubscribe', {
    method: 'POST',
    json: { token: decodeURIComponent(tokenMatch[1]) },
  });
  assert.equal(unsub.status, 200);
  assert.equal(unsub.data.unsubscribed, true);

  // Public comment tree has 1 root + 1 official nested reply, zero raw email leaked
  const tree = await api('/api/blog/posts/comments-test/comments');
  assert.equal(tree.data.total, 2);
  assert.equal(tree.data.comments.length, 1);
  assert.equal(tree.data.comments[0].replies.length, 1);
  assert.equal(tree.data.comments[0].replies[0].isAdminReply, true);
  assert.equal(tree.data.comments[0].replies[0].staffUsername, 'admin');
  assert.equal(JSON.stringify(tree.data).includes('reader@example.test'), false);

  // Author & Visitor digital card profile endpoints work and never expose raw email or pending comments
  const authorCard = await api('/api/blog/authors/admin');
  assert.equal(authorCard.status, 200);
  assert.equal(authorCard.data.profile.kind, 'author');
  assert.ok(authorCard.data.profile.stats.postCount >= 1);
  assert.ok(authorCard.data.profile.stats.replyCount >= 1);

  const visitorCard = await api('/api/blog/users/Reader%20A');
  assert.equal(visitorCard.status, 200);
  assert.equal(visitorCard.data.profile.kind, 'visitor');
  assert.equal(visitorCard.data.profile.stats.commentCount, 1);
  assert.equal(visitorCard.data.profile.stats.totalTraces, 1);
  assert.equal(JSON.stringify(visitorCard.data).includes('reader@example.test'), false);

  const pendingVisitorCard = await api('/api/blog/users/Spammer');
  assert.equal(pendingVisitorCard.status, 404);
});

test('media magic-byte upload, Markdown ZIP export/import, SQLite hot backup, and dynamic SSR/RSS/Sitemap', async (t) => {
  const { api, login } = await makeFixture(t);
  const { cookie } = await login();

  // 1. Valid PNG upload succeeds; disguised SVG fails magic-byte check
  const boundary = '----wwwssTestBoundary';
  const buildMultipart = (filename, contentBuf, alt = 'diagram') =>
    Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="alt"\r\n\r\n${alt}\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      contentBuf,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

  const goodUp = await api('/api/admin/media', {
    method: 'POST',
    cookie,
    headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    body: buildMultipart('hero.png', TINY_PNG),
  });
  assert.equal(goodUp.status, 201);
  assert.equal(goodUp.data.media.mimeType, 'image/png');
  assert.equal(goodUp.data.media.width, 1);

  const servedImg = await api(goodUp.data.media.url, { origin: null });
  assert.equal(servedImg.status, 200);
  assert.equal(servedImg.headers.get('x-content-type-options'), 'nosniff');
  assert.match(servedImg.headers.get('content-security-policy'), /default-src 'none'/);

  const badUp = await api('/api/admin/media', {
    method: 'POST',
    cookie,
    headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    body: buildMultipart('xss.png', Buffer.from('<svg onload=alert(1)></svg>')),
  });
  assert.equal(badUp.status, 400);
  assert.equal(badUp.data.error, 'unsupported_media_type');

  // 2. Create a post referencing the media, then verify refCount, SSR, RSS, Sitemap
  await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: 'SSR & Feed Check',
      slug: 'ssr-feed-check',
      excerpt: 'Testing dynamic meta injection.',
      coverUrl: goodUp.data.media.url,
      contentMd: `![hero](${goodUp.data.media.url})\n\nBody text for RSS.`,
      status: 'published',
    },
  });

  const mediaList = await api('/api/admin/media', { cookie });
  assert.equal(mediaList.data.media[0].refCount, 1);

  const ssrHtml = await api('/posts/ssr-feed-check', { origin: null });
  assert.equal(ssrHtml.status, 200);
  assert.ok(ssrHtml.data.includes('<title>SSR &amp; Feed Check · 山色</title>'));
  assert.ok(ssrHtml.data.includes(`og:image" content="https://example.com${goodUp.data.media.url}"`));
  assert.ok(ssrHtml.data.includes('"@type":"BlogPosting"'));
  assert.ok(ssrHtml.data.includes('window.__WWWSS_INITIAL__='));

  const rss = await api('/rss.xml', { origin: null });
  assert.equal(rss.status, 200);
  assert.ok(rss.data.includes('<rss version="2.0"'));
  assert.ok(rss.data.includes('SSR &amp; Feed Check'));

  const sitemap = await api('/sitemap.xml', { origin: null });
  assert.equal(sitemap.status, 200);
  assert.ok(sitemap.data.includes('https://example.com/posts/ssr-feed-check'));

  // 3. Export Markdown ZIP and re-import dryRun + actual import
  const exported = await api('/api/admin/export/markdown', { cookie });
  assert.equal(exported.status, 200);
  const unzipped = unzipSync(new Uint8Array(exported.data));
  assert.ok(unzipped['posts/ssr-feed-check.md']);
  assert.ok(strFromU8(unzipped['posts/ssr-feed-check.md']).includes('title: "SSR & Feed Check"'));

  const importZip = Buffer.from(
    zipSync({
      'imported-note.md': strToU8(
        '---\ntitle: "Imported Essay"\nslug: "imported-essay"\nstatus: "published"\ntags: ["Imported"]\n---\n\nHello from ZIP!',
      ),
    }),
  );
  const imported = await api('/api/admin/import/markdown', {
    method: 'POST',
    cookie,
    headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    body: buildMultipart('bundle.zip', importZip),
  });
  assert.equal(imported.status, 200);
  assert.equal(imported.data.results[0].action, 'created');
  assert.equal((await api('/api/blog/posts/imported-essay')).status, 200);

  // 4. SQLite hot backup via VACUUM INTO returns valid standalone SQLite database
  const backup = await api('/api/admin/backup/sqlite', { cookie });
  assert.equal(backup.status, 200);
  assert.equal(backup.data.subarray(0, 15).toString('ascii'), 'SQLite format 3');
  const tmpBackup = join(tmpdir(), `verify-backup-${randomUUID()}.sqlite`);
  t.after(() => rm(tmpBackup, { force: true }));
  await writeFile(tmpBackup, backup.data);
  const verifyDb = new DatabaseSync(tmpBackup);
  const count = verifyDb.prepare('SELECT COUNT(*) AS c FROM posts').get().c;
  verifyDb.close();
  assert.equal(count, 2);
});

test('friend links directory, self-service applications, moderation & custom navigation order', async (t) => {
  const { api, login } = await makeFixture(t);
  const { cookie } = await login();

  // 1. Visitor submits a friend link application (plus honeypot drop + duplicate check)
  const apply = await api('/api/blog/links/apply', {
    method: 'POST',
    json: {
      name: 'Swiss Notes',
      url: 'https://notes.example.dev',
      logoUrl: 'https://notes.example.dev/logo.png',
      description: 'Essays on Swiss typography and minimal web systems.',
      category: '设计与视觉',
      rssUrl: 'https://notes.example.dev/rss.xml',
      contactEmail: 'owner@notes.example.dev',
      note: 'Already linked example.com!',
    },
  });
  assert.equal(apply.status, 201);
  assert.equal(apply.data.status, 'pending');

  // Duplicate URL rejected
  const dup = await api('/api/blog/links/apply', {
    method: 'POST',
    json: { name: 'Dup', url: 'https://notes.example.dev/', description: 'Duplicate attempt' },
  });
  assert.equal(dup.status, 409);

  // Honeypot silently dropped without creating a row
  const bot = await api('/api/blog/links/apply', {
    method: 'POST',
    json: { name: 'Bot', url: 'https://bot.example.test', description: 'Spam', hp: 'filled' },
  });
  assert.equal(bot.status, 201);

  // Public directory does not show pending links yet
  const pubBefore = await api('/api/blog/links');
  assert.equal(pubBefore.status, 200);
  assert.equal(pubBefore.data.links.length, 0);

  // Admin reviews & approves; private fields stay stripped publicly
  const adminList = await api('/api/admin/links?status=pending', { cookie });
  assert.equal(adminList.status, 200);
  assert.equal(adminList.data.links.length, 1);
  assert.equal(adminList.data.links[0].contactEmail, 'owner@notes.example.dev');
  const linkId = adminList.data.links[0].id;

  const approve = await api(`/api/admin/links/${linkId}`, {
    method: 'PATCH',
    cookie,
    json: { status: 'approved', featured: true, sortOrder: 5 },
  });
  assert.equal(approve.status, 200);
  assert.equal(approve.data.link.status, 'approved');
  assert.equal(approve.data.link.featured, true);

  const pubAfter = await api('/api/blog/links');
  assert.equal(pubAfter.data.links.length, 1);
  assert.equal(pubAfter.data.links[0].name, 'Swiss Notes');
  assert.equal('contactEmail' in pubAfter.data.links[0], false);
  assert.equal('note' in pubAfter.data.links[0], false);

  // 2. Admin updates friendLinks guidelines & disables self-service applications
  const cfg = await api('/api/admin/settings', {
    method: 'PATCH',
    cookie,
    json: {
      friendLinks: {
        enabled: true,
        allowApplications: false,
        pageTitle: '数字邻里',
        pageSubtitle: '精选独立友站',
        guidelinesMd: '### 申请规则\n\n- 仅收录独立域名站点',
        mySiteInfo: { name: 'legacy.example', url: 'https://example.com', logoUrl: '/logo.svg', description: 'Test', rssUrl: '/rss.xml' },
        categories: ['工程与架构', '设计与视觉'],
      },
      navItems: [
        { id: 'blog', kind: 'builtin', key: 'blog', to: '/', label: '', enabled: true, external: false },
        { id: 'links', kind: 'builtin', key: 'links', to: '/links', label: '友邻', enabled: true, external: false },
        { id: 'archive', kind: 'builtin', key: 'archive', to: '/archive', label: '', enabled: false, external: false },
        { id: 'custom-gh', kind: 'custom', key: '', to: 'https://github.com/example', label: 'GitHub', enabled: true, external: true },
      ],
    },
  });
  assert.equal(cfg.status, 200);
  assert.equal(cfg.data.settings.navItems[1].key, 'links');
  assert.equal(cfg.data.settings.navItems[1].label, '友邻');
  assert.equal(cfg.data.settings.navModules.archive, false);

  // Closed applications return 403
  const closedApply = await api('/api/blog/links/apply', {
    method: 'POST',
    json: { name: 'Another', url: 'https://another.example.dev', description: 'Try while closed' },
  });
  assert.equal(closedApply.status, 403);

  // Dynamic SSR for /links renders title & approved link
  const ssrLinks = await api('/links');
  assert.equal(ssrLinks.status, 200);
  assert.ok(ssrLinks.data.includes('数字邻里'));
  assert.ok(ssrLinks.data.includes('Swiss Notes'));

  // 3. Multi-announcement management (active + future scheduled filtered out)
  const a1 = await api('/api/admin/announcements', {
    method: 'POST',
    cookie,
    json: { title: '版本发布', content: '多公告管理已上线', linkUrl: '/links', linkLabel: '查看', level: 'accent', pinned: true },
  });
  assert.equal(a1.status, 201);
  const aFuture = await api('/api/admin/announcements', {
    method: 'POST',
    cookie,
    json: { title: '预告', content: '下月维护通知', level: 'warning', startsAt: new Date(Date.now() + 86400_000).toISOString() },
  });
  assert.equal(aFuture.status, 201);
  const pubAnn = await api('/api/blog/announcements');
  assert.equal(pubAnn.status, 200);
  assert.equal(pubAnn.data.announcements.length, 1);
  assert.equal(pubAnn.data.announcements[0].title, '版本发布');

  // Feed sort parameter validation
  const pop = await api('/api/blog/posts?sort=popular');
  assert.equal(pop.status, 200);
});

test('series collections, signed 24h draft preview links, JSON Feed / llms.txt / .md endpoints, footnotes & SSRF guard', async (t) => {
  const { api, login } = await makeFixture(t);
  const { cookie } = await login();

  // 1. Create a Series and attach two ordered chapters + one unpublished draft
  const sRes = await api('/api/admin/series', {
    method: 'POST',
    cookie,
    json: {
      title: 'SQLite 架构连载',
      slug: 'sqlite-series',
      description: '从零深入单机 SQLite 高并发读写架构',
    },
  });
  assert.equal(sRes.status, 201);
  const seriesId = sRes.data.series.id;

  const p2 = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: '第二章：FTS5 全文检索',
      slug: 'sqlite-ch2',
      contentMd: '正文带有脚注引用[^fn1]，代码块内不触发：\n\n```txt\n[^fn1]\n```\n\n[^fn1]: SQLite FTS5 官方文档说明。',
      status: 'published',
      seriesId,
      seriesOrder: 2,
    },
  });
  assert.equal(p2.status, 201);

  const p1 = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: '第一章：WAL 日志原理',
      slug: 'sqlite-ch1',
      contentMd: '第一章正文内容。',
      status: 'published',
      seriesId,
      seriesOrder: 1,
    },
  });
  assert.equal(p1.status, 201);

  const pDraft = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: '第三章（未公开草稿）',
      slug: 'sqlite-ch3-draft',
      contentMd: '机密草稿内容。',
      status: 'draft',
      seriesId,
      seriesOrder: 3,
    },
  });
  assert.equal(pDraft.status, 201);

  // Public Series detail orders ch1 -> ch2 and hides unpublished ch3
  const pubSeries = await api('/api/blog/series/sqlite-series');
  assert.equal(pubSeries.status, 200);
  assert.equal(pubSeries.data.series.stats.postCount, 2);
  assert.equal(pubSeries.data.series.posts[0].slug, 'sqlite-ch1');
  assert.equal(pubSeries.data.series.posts[1].slug, 'sqlite-ch2');

  // Public Post detail includes series bundle & rendered footnote markup (without corrupting code block)
  const ch2Detail = await api('/api/blog/posts/sqlite-ch2');
  assert.equal(ch2Detail.status, 200);
  assert.equal(ch2Detail.data.post.series.currentIndex, 2);
  assert.equal(ch2Detail.data.post.series.totalCount, 2);
  assert.ok(ch2Detail.data.post.contentHtml.includes('class="md-fn-ref"'));
  assert.ok(ch2Detail.data.post.contentHtml.includes('SQLite FTS5 官方文档说明'));
  assert.ok(ch2Detail.data.post.contentHtml.includes('>[^fn1]\n</code>'));

  // 2. Signed 24h Draft Preview Token works without auth, rejects tampered token, and sets noindex on SSR
  const noPreview = await api('/api/blog/posts/sqlite-ch3-draft');
  assert.equal(noPreview.status, 404);

  const badPreview = await api('/api/blog/posts/sqlite-ch3-draft?preview=tampered.token');
  assert.equal(badPreview.status, 404);

  const tokRes = await api(`/api/admin/posts/${pDraft.data.post.id}/preview-token`, {
    method: 'POST',
    cookie,
  });
  assert.equal(tokRes.status, 200);
  assert.ok(tokRes.data.token);

  const validPreview = await api(`/api/blog/posts/sqlite-ch3-draft?preview=${encodeURIComponent(tokRes.data.token)}`);
  assert.equal(validPreview.status, 200);
  assert.equal(validPreview.data.post.isPreview, true);
  assert.equal(validPreview.data.post.title, '第三章（未公开草稿）');

  const ssrPreview = await api(`/posts/sqlite-ch3-draft?preview=${encodeURIComponent(tokRes.data.token)}`);
  assert.equal(ssrPreview.status, 200);
  assert.ok(ssrPreview.data.includes('noindex, nofollow'));

  // 3. Open syndication endpoints (/feed.json, /llms.txt, /posts/:slug.md, /sitemap.xml) never leak drafts
  const jf = await api('/feed.json');
  assert.equal(jf.status, 200);
  const feedObj = typeof jf.data === 'string' ? JSON.parse(jf.data) : jf.data;
  assert.equal(feedObj.version, 'https://jsonfeed.org/version/1.1');
  assert.ok(feedObj.items.some((i) => i.url.endsWith('/posts/sqlite-ch1')));
  assert.equal(feedObj.items.some((i) => i.url.endsWith('/posts/sqlite-ch3-draft')), false);

  const llms = await api('/llms.txt');
  assert.equal(llms.status, 200);
  assert.ok(String(llms.data).includes('/posts/sqlite-ch1.md'));
  assert.equal(String(llms.data).includes('sqlite-ch3-draft'), false);

  const rawMd = await api('/posts/sqlite-ch1.md');
  assert.equal(rawMd.status, 200);
  assert.ok(String(rawMd.data).includes('第一章正文内容。'));

  const draftMd = await api('/posts/sqlite-ch3-draft.md');
  assert.equal(draftMd.status, 404);

  const sitemap = await api('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.ok(String(sitemap.data).includes('/authors/admin'));
  assert.ok(String(sitemap.data).includes('/series/sqlite-series'));

  // 4. Friend Links Health Patrol strictly blocks loopback/private/link-local SSRF targets
  for (const forbiddenUrl of [
    'http://127.0.0.1:8788/api/health',
    'http://localhost:8788/',
    'http://192.168.1.1/',
    'http://10.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
  ]) {
    const ssrfRes = await api('/api/admin/links/health-check', {
      method: 'POST',
      cookie,
      json: { url: forbiddenUrl },
    });
    assert.equal(ssrfRes.status, 400, `Expected SSRF block for ${forbiddenUrl}`);
  }

  // Batch health patrol must gracefully mark NXDOMAIN links unreachable without crashing the whole batch
  const deadLink = await api('/api/admin/links', {
    method: 'POST',
    cookie,
    json: {
      name: 'Dead DNS Friend',
      url: 'https://nonexistent-friend.invalid/',
      status: 'approved',
    },
  });
  assert.equal(deadLink.status, 201);
  const deadBatch = await api('/api/admin/links/health-check', {
    method: 'POST',
    cookie,
    json: { ids: [deadLink.data.link.id] },
  });
  assert.equal(deadBatch.status, 200);
  assert.equal(deadBatch.data.results.length, 1);
  assert.equal(deadBatch.data.results[0].healthStatus, 'unreachable');
  assert.equal(deadBatch.data.results[0].healthCode, 0);
});

test('pulse notes, dynamic domains + inquiries, RSS blogroll aggregator, newsletter double opt-in & password-protected posts', async (t) => {
  const mockedFeeds = new Map([
    [
      'https://rss-friend.example.dev/rss.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
       <rss version="2.0"><channel><title>RSS Friend</title>
         <item>
           <title>Swiss Grid Architecture</title>
           <link>https://rss-friend.example.dev/posts/swiss-grid</link>
           <description><![CDATA[<p>Clean 0px corners &amp; hairlines.</p>]]></description>
           <pubDate>Tue, 24 Nov 2026 08:00:00 GMT</pubDate>
         </item>
       </channel></rss>`,
    ],
    [
      'https://atom-friend.example.dev/atom.xml',
      `<?xml version="1.0" encoding="utf-8"?>
       <feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Friend</title>
         <entry>
           <id>tag:atom-friend,2026:1</id>
           <title>Zero Dependency Node SQLite</title>
           <link rel="alternate" href="https://atom-friend.example.dev/sqlite" />
           <summary>Built-in node:sqlite WAL benchmarks.</summary>
           <published>2026-11-24T09:30:00Z</published>
         </entry>
       </feed>`,
    ],
  ]);

  let ssrfAttempted = false;
  const { api, login, server, sentMails } = await makeFixture(t, {
    fetchImpl: async (url, init = {}) => {
      if (String(url).includes('127.0.0.1') || String(url).includes('192.168.')) {
        ssrfAttempted = true;
      }
      if (String(url) === 'https://rss-friend.example.dev/' && init.method === 'HEAD') {
        return { ok: false, status: 404, headers: new Headers(), async text() { return ''; } };
      }
      if (String(url) === 'https://rss-friend.example.dev/' && init.method === 'GET') {
        return { ok: true, status: 200, headers: new Headers(), async text() { return '<html>ok</html>'; } };
      }
      const xml = mockedFeeds.get(String(url));
      if (xml) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          async text() {
            return xml;
          },
        };
      }
      return { ok: true, status: 200, headers: new Headers(), async text() { return ''; } };
    },
  });
  const { cookie } = await login();

  // Enable SMTP so newsletter & domain inquiry emails enqueue
  await api('/api/admin/settings', {
    method: 'PATCH',
    cookie,
    json: {
      newsletterEnabled: true,
      smtp: {
        enabled: true,
        host: 'smtp.example.test',
        port: 465,
        secure: true,
        user: 'bot@example.com',
        password: 'smtp-secret-value',
        fromName: 'example.com',
        fromEmail: 'bot@example.com',
        notifyAdminEmail: 'owner@example.com',
      },
    },
  });

  // ── Feature 1: Pulse Micro-Notes CRUD, Hashtag Extraction, Idempotent Like & Convert-to-Post ──
  const noteRes = await api('/api/admin/notes', {
    method: 'POST',
    cookie,
    json: {
      contentMd: '新收入一枚双字符短域名 `88.ss`！ #域名藏品 #折腾',
      images: ['/uploads/sample-1.webp', '/uploads/sample-2.webp'],
      tags: ['收藏'],
      pinned: true,
      status: 'published',
    },
  });
  assert.equal(noteRes.status, 201);
  const noteId = noteRes.data.note.id;
  assert.deepEqual(noteRes.data.note.tags, ['收藏', '域名藏品', '折腾']);

  const pubNotes = await api('/api/blog/notes?tag=%E5%9F%9F%E5%90%8D%E8%97%8F%E5%93%81');
  assert.equal(pubNotes.status, 200);
  assert.equal(pubNotes.data.total, 1);
  assert.equal(pubNotes.data.notes[0].images.length, 2);

  const like1 = await api(`/api/blog/notes/${noteId}/like`, { method: 'POST' });
  assert.equal(like1.status, 200);
  assert.equal(like1.data.liked, true);
  assert.equal(like1.data.likeCount, 1);

  const converted = await api(`/api/admin/notes/${noteId}/to-post`, { method: 'POST', cookie, json: {} });
  assert.equal(converted.status, 201);
  assert.equal(converted.data.post.status, 'draft');
  assert.ok(converted.data.post.contentMd.includes('/uploads/sample-1.webp'));

  // ── Feature 2: Dynamic Domains Seed, CRUD, Live DNS Endpoint & Inquiry Closed-Loop ──
  const pubDomains0 = await api('/api/blog/domains');
  assert.equal(pubDomains0.status, 200);
  assert.equal(pubDomains0.data.domains.length, 9);
  const vaultDom = pubDomains0.data.domains.find((d) => d.tierStatus === 'vault');
  assert.ok(vaultDom, 'Seeded domains must include a vault specimen');
  assert.equal(vaultDom.allowInquiry, false, 'Vault non-sale domain must expose allowInquiry: false');
  const vaultInqReject = await api('/api/blog/domains/inquire', {
    method: 'POST',
    json: {
      domainId: vaultDom.id,
      name: 'Blocked Buyer',
      email: 'blocked@example.test',
      message: 'Should be rejected for vault domain.',
    },
  });
  assert.equal(vaultInqReject.status, 403);
  assert.equal(vaultInqReject.data.error, 'inquiry_closed');

  const newDom = await api('/api/admin/domains', {
    method: 'POST',
    cookie,
    json: {
      domain: '88.ss',
      sigil: 'crystal',
      tierStatus: 'inquire',
      tagZh: '双数吉韵',
      tagEn: 'Double Eight',
      noteZh: '对称双数字藏品。',
      allowInquiry: true,
      priceHint: '$10,000 USD',
      sortOrder: 0,
    },
  });
  assert.equal(newDom.status, 201);
  assert.equal(newDom.data.domain.domain, '88.SS');
  assert.equal(newDom.data.domain.stem, '88');
  assert.equal(newDom.data.domain.tld, '.SS');

  const dnsRes = await api('/api/blog/domains/88.SS/dns');
  assert.equal(dnsRes.status, 200);
  assert.equal(dnsRes.data.domain, '88.SS');
  assert.ok(Array.isArray(dnsRes.data.records.A));

  const inqRes = await api('/api/blog/domains/inquire', {
    method: 'POST',
    json: {
      domainId: newDom.data.domain.id,
      name: 'Domain Buyer',
      email: 'buyer@example.test',
      budget: '$12,000 USD',
      message: 'Interested in acquiring 88.SS via Escrow.com.',
    },
  });
  assert.equal(inqRes.status, 201);

  const adminInq = await api('/api/admin/domain-inquiries', { cookie });
  assert.equal(adminInq.status, 200);
  assert.equal(adminInq.data.counts.pending, 1);

  const patchedInq = await api(`/api/admin/domain-inquiries/${adminInq.data.inquiries[0].id}`, {
    method: 'PATCH',
    cookie,
    json: { status: 'contacted' },
  });
  assert.equal(patchedInq.status, 200);
  assert.equal(patchedInq.data.inquiry.status, 'contacted');

  // ── Feature 3: Blogroll RSS / Atom Aggregator + Private-IP SSRF Protection ──
  await api('/api/admin/links', {
    method: 'POST',
    cookie,
    json: {
      name: 'RSS Friend',
      url: 'https://rss-friend.example.dev',
      rssUrl: 'https://rss-friend.example.dev/rss.xml',
      status: 'approved',
    },
  });
  await api('/api/admin/links', {
    method: 'POST',
    cookie,
    json: {
      name: 'Atom Friend',
      url: 'https://atom-friend.example.dev',
      rssUrl: 'https://atom-friend.example.dev/atom.xml',
      status: 'approved',
    },
  });
  await api('/api/admin/links', {
    method: 'POST',
    cookie,
    json: {
      name: 'Evil SSRF Feed',
      url: 'https://evil.example.dev',
      rssUrl: 'http://127.0.0.1:8788/api/health',
      status: 'approved',
    },
  });

  const syncRes = await api('/api/admin/links/sync-feeds', { method: 'POST', cookie, json: {} });
  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.data.syncedLinks, 2);
  assert.equal(syncRes.data.failedLinks, 1);
  assert.equal(syncRes.data.failures[0].name, 'Evil SSRF Feed');
  assert.equal(syncRes.data.failures[0].reason, 'blocked_private_ip');
  assert.equal(ssrfAttempted, false, 'SSRF private IP RSS URL must be blocked before fetch');

  // Batch health patrol retries GET when HEAD returns 404
  const healthRes = await api('/api/admin/links/health-check', { method: 'POST', cookie, json: {} });
  assert.equal(healthRes.status, 200);
  const rssHealth = healthRes.data.results.find((r) => r.healthCode === 200);
  assert.ok(rssHealth && rssHealth.healthStatus === 'healthy', 'HEAD 404 should fall back to GET 200');

  const pubLinks = await api('/api/blog/links');
  assert.equal(pubLinks.status, 200);
  assert.equal(pubLinks.data.feedItems.length, 2);
  assert.equal(pubLinks.data.feedItems[0].title, 'Zero Dependency Node SQLite');
  assert.equal(pubLinks.data.feedItems[1].title, 'Swiss Grid Architecture');

  // ── Feature 4: Newsletter Double Opt-in, Broadcast Guard & 1-Click Unsubscribe ──
  const sub1 = await api('/api/blog/subscribe', {
    method: 'POST',
    json: { email: 'active-reader@example.test', name: 'Active Reader' },
  });
  assert.equal(sub1.status, 201);
  assert.equal(sub1.data.status, 'pending_confirmation');

  const sub2 = await api('/api/blog/subscribe', {
    method: 'POST',
    json: { email: 'unconfirmed@example.test', name: 'Pending Reader' },
  });
  assert.equal(sub2.status, 201);

  await server._internals.notify.processDueJobs();
  const confirmMail = sentMails.find((m) => m.to === 'active-reader@example.test');
  assert.ok(confirmMail, 'Expected confirmation email for sub1');
  const confirmMatch = /sub_confirm=([^\s"<&]+)/.exec(confirmMail.text);
  assert.ok(confirmMatch);

  // Confirm ONLY sub1
  const confRes = await api('/api/blog/subscribe/confirm', {
    method: 'POST',
    json: { token: decodeURIComponent(confirmMatch[1]) },
  });
  assert.equal(confRes.status, 200);
  assert.equal(confRes.data.confirmed, true);

  const pubPost = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: '瑞士工业设计年鉴',
      slug: 'swiss-yearbook-2026',
      contentMd: '年度设计总结正文。',
      status: 'published',
    },
  });
  assert.equal(pubPost.status, 201);

  sentMails.length = 0;
  const bc1 = await api(`/api/admin/posts/${pubPost.data.post.id}/broadcast`, {
    method: 'POST',
    cookie,
    json: {},
  });
  assert.equal(bc1.status, 200);
  assert.equal(bc1.data.queued, 1, 'Only confirmed active subscribers should receive broadcast');

  // Anti-duplicate guard rejects accidental second broadcast unless force=true
  const bcDup = await api(`/api/admin/posts/${pubPost.data.post.id}/broadcast`, {
    method: 'POST',
    cookie,
    json: {},
  });
  assert.equal(bcDup.status, 409);

  await server._internals.notify.processDueJobs();
  assert.equal(sentMails.length, 1);
  assert.equal(sentMails[0].to, 'active-reader@example.test');
  const nlUnsubMatch = /sub_unsub=([^\s"<&]+)/.exec(sentMails[0].text);
  assert.ok(nlUnsubMatch);

  const nlUnsub = await api('/api/blog/subscribe/unsubscribe', {
    method: 'POST',
    json: { token: decodeURIComponent(nlUnsubMatch[1]) },
  });
  assert.equal(nlUnsub.status, 200);
  assert.equal(nlUnsub.data.unsubscribed, true);

  // ── Feature 5: Passcode-Protected Posts (Zero Leak + Unlock), 4-Way Reactions & Archive Heatmap ──
  const secretMarker = 'ULTRA_CONFIDENTIAL_VAULT_PAYLOAD_991';
  const lockedCreate = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: '私密架构复盘手记',
      slug: 'vault-post',
      excerpt: `导语含机密 ${secretMarker}`,
      contentMd: `正文核心机密：${secretMarker}`,
      status: 'published',
      accessPassword: 'ss-8888',
      passwordHint: '四位对称数字',
    },
  });
  assert.equal(lockedCreate.status, 201);
  assert.equal(lockedCreate.data.post.hasAccessPassword, true);

  // Zero leak across feed, search, post detail API, SSR HTML, RSS, JSON Feed, llms.txt & .md
  const feedList = await api('/api/blog/posts');
  assert.equal(JSON.stringify(feedList.data).includes(secretMarker), false);

  const blindSearch = await api(`/api/blog/posts?q=${encodeURIComponent(secretMarker)}`);
  assert.equal(blindSearch.data.total, 0, 'Protected post body must not be searchable by anonymous users');

  const lockedDetail = await api('/api/blog/posts/vault-post');
  assert.equal(lockedDetail.status, 200);
  assert.equal(lockedDetail.data.post.locked, true);
  assert.equal(lockedDetail.data.post.contentMd, '');
  assert.equal(lockedDetail.data.post.contentHtml, '');
  assert.equal(lockedDetail.data.post.passwordHint, '四位对称数字');

  const lockedSsr = await api('/posts/vault-post');
  assert.equal(String(lockedSsr.data).includes(secretMarker), false);

  for (const feedEndpoint of ['/rss.xml', '/feed.json', '/llms.txt']) {
    const r = await api(feedEndpoint);
    assert.equal(JSON.stringify(r.data).includes('vault-post'), false, `${feedEndpoint} must exclude protected posts`);
  }
  const lockedMd = await api('/posts/vault-post.md');
  assert.equal(lockedMd.status, 404);

  // Wrong password rejected; right password unlocks and returns stateless X-Post-Unlock token
  const wrongUnlock = await api('/api/blog/posts/vault-post/unlock', {
    method: 'POST',
    json: { password: 'wrong' },
  });
  assert.equal(wrongUnlock.status, 403);

  const rightUnlock = await api('/api/blog/posts/vault-post/unlock', {
    method: 'POST',
    json: { password: 'ss-8888' },
  });
  assert.equal(rightUnlock.status, 200);
  assert.equal(rightUnlock.data.post.locked, false);
  assert.ok(rightUnlock.data.post.contentHtml.includes(secretMarker));

  const unlockedGet = await api('/api/blog/posts/vault-post', {
    headers: { 'X-Post-Unlock': rightUnlock.data.unlockToken },
  });
  assert.equal(unlockedGet.status, 200);
  assert.equal(unlockedGet.data.post.locked, false);
  assert.ok(unlockedGet.data.post.contentHtml.includes(secretMarker));

  // 4-Way Geometric Reactions & Archive Contribution Heatmap
  const react1 = await api('/api/blog/posts/swiss-yearbook-2026/react', {
    method: 'POST',
    json: { kind: 'insight' },
  });
  assert.equal(react1.status, 200);
  assert.equal(react1.data.reactions.counts.insight, 1);
  assert.deepEqual(react1.data.reactions.viewer, ['insight']);

  const arch = await api('/api/blog/archive');
  assert.equal(arch.status, 200);
  assert.ok(arch.data.totalNotes >= 1);
  assert.ok(Object.keys(arch.data.activityByDay).length >= 1);
});

test('configurable analytics SSR injection, encrypted Umami API sync & failure cache preservation', async (t) => {
  let mockUmamiFail = false;
  let lastAuthHeader = '';

  const fetchImpl = async (targetUrl, opts = {}) => {
    lastAuthHeader = String(opts?.headers?.Authorization || opts?.headers?.['x-umami-api-key'] || '');
    if (mockUmamiFail) {
      return { ok: false, status: 503, async json() { return { error: 'down' }; } };
    }
    const u = new URL(targetUrl);
    if (u.pathname.endsWith('/stats')) {
      return { ok: true, status: 200, async json() { return { visitors: 1284, pageviews: 4200 }; } };
    }
    if (u.pathname.endsWith('/metrics')) {
      return {
        ok: true,
        status: 200,
        async json() { return [{ x: 'CN', y: 2100 }, { x: 'JP', y: 1200 }, { x: 'US', y: 900 }]; },
      };
    }
    if (u.pathname.endsWith('/active')) {
      return { ok: true, status: 200, async json() { return { visitors: 7 }; } };
    }
    if (u.pathname.endsWith('/breakdown')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return [
            { country: 'CN', views: 2100 },
            { country: 'JP', views: 1200 },
            { country: 'US', views: 900 },
          ];
        },
      };
    }
    return { ok: false, status: 404, async json() { return {}; } };
  };

  const { api, login } = await makeFixture(t, { fetchImpl });
  const { cookie } = await login();

  // 1. Default SSR HTML does not inject external analytics until configured by admin
  const html0 = await api('/');
  assert.equal(html0.status, 200);
  assert.ok(!String(html0.data).includes('data-website-id='));

  // 2. Reject invalid javascript: URL in analytics settings
  const badUrl = await api('/api/admin/settings', {
    method: 'PATCH',
    cookie,
    json: { analytics: { scriptUrl: 'javascript:alert(1)' } },
  });
  assert.equal(badUrl.status, 400);

  // 3. Customize analytics tracker: disable recorder, set domains & custom script, enable Umami API mode
  const patched = await api('/api/admin/settings', {
    method: 'PATCH',
    cookie,
    json: {
      analytics: {
        enabled: true,
        provider: 'umami',
        scriptUrl: 'https://analytics.example.org/umami.js',
        websiteId: 'site-uuid-9999',
        recorderEnabled: false,
        domains: 'example.com,blog.example.com',
        customHeadHtml: '<script defer src="https://static.cloudflareinsights.com/beacon.min.js"></script>',
        respectAdminIgnore: false,
        statsMode: 'umami_api',
        umamiApiBase: 'http://127.0.0.1:3300',
        apiToken: 'super-secret-umami-token-xyz',
        syncIntervalSeconds: 60,
      },
    },
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.settings.analytics.hasApiToken, true);
  assert.equal(JSON.stringify(patched.data).includes('super-secret-umami-token-xyz'), false);

  // Public bootstrap must never leak API base, token, or customHeadHtml
  const boot = await api('/api/blog/bootstrap');
  assert.equal(boot.status, 200);
  assert.equal(boot.data.settings.analytics.statsMode, 'umami_api');
  assert.equal(JSON.stringify(boot.data).includes('super-secret-umami-token-xyz'), false);
  assert.equal(JSON.stringify(boot.data).includes('127.0.0.1:3300'), false);

  // Next SSR page immediately reflects updated tracker tags without recorder.js
  const html1 = await api('/');
  assert.ok(String(html1.data).includes('src="https://analytics.example.org/umami.js"'));
  assert.ok(String(html1.data).includes('data-website-id="site-uuid-9999"'));
  assert.ok(String(html1.data).includes('data-domains="example.com,blog.example.com"'));
  assert.ok(String(html1.data).includes('cloudflareinsights.com/beacon.min.js'));
  assert.equal(String(html1.data).includes('recorder.js'), false);

  // 4. Test & sync Umami API directly -> populates cache & /api/blog/stats serves live metrics
  const syncRes = await api('/api/admin/settings/test-analytics', {
    method: 'POST',
    cookie,
    json: {},
  });
  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.data.ok, true);
  assert.equal(syncRes.data.stats.visitors, 1284);
  assert.equal(syncRes.data.stats.pageviews, 4200);
  assert.equal(syncRes.data.stats.countries, 3);
  assert.equal(lastAuthHeader, 'Bearer super-secret-umami-token-xyz');

  const pubStats = await api('/api/blog/stats');
  assert.equal(pubStats.status, 200);
  assert.equal(pubStats.data.source, 'umami_api');
  assert.equal(pubStats.data.visitors, 1284);
  assert.equal(pubStats.data.pageviews, 4200);
  assert.equal(pubStats.data.countryViews[0].code, 'CN');

  // 5. Upstream Umami outage returns 502 on manual test, but preserves cached snapshot for /api/blog/stats
  mockUmamiFail = true;
  const failSync = await api('/api/admin/settings/test-analytics', {
    method: 'POST',
    cookie,
    json: {},
  });
  assert.equal(failSync.status, 502);
  assert.equal(failSync.data.error, 'analytics_failed');

  const preserved = await api('/api/blog/stats');
  assert.equal(preserved.status, 200);
  assert.equal(preserved.data.visitors, 1284, 'Cached stats must survive transient Umami failure');

  // 6. Disabling analytics removes all tracker scripts; switching back to static_json returns fallback
  await api('/api/admin/settings', {
    method: 'PATCH',
    cookie,
    json: { analytics: { enabled: false, statsMode: 'static_json' } },
  });
  const htmlOff = await api('/');
  assert.equal(String(htmlOff.data).includes('analytics.example.org'), false);
  assert.equal(String(htmlOff.data).includes('cloudflareinsights.com'), false);

  const staticFallback = await api('/api/blog/stats');
  assert.equal(staticFallback.status, 200);
  assert.equal(staticFallback.data.source, 'static_json');
  assert.equal(staticFallback.data.fallback, true);
});

test('enhanced markdown (code title/highlight, figures, math), /series directory, OPML 2.0 & ETag 304', async (t) => {
  const { api, login } = await makeFixture(t);
  const { cookie } = await login();

  const mdSample = [
    'Price ranges from $100 to $200, while `$x^2$` stays code, and energy is $E = mc^2$.',
    '',
    '$$',
    '\\frac{a+b}{c} = \\sqrt{x^2 + 1}',
    '$$',
    '',
    '```ts title="server/app.mjs" {2,4-5}',
    'const a = 1;',
    'const b = 2;',
    'const c = 3;',
    'const d = 4;',
    'const e = 5;',
    '```',
    '',
    '![Swiss Grid Layout Specification](/uploads/2026/11/grid.png)',
    '',
    '![IMG_9981.JPG](/uploads/2026/11/raw.jpg)',
  ].join('\n');

  const sPub = await api('/api/admin/series', {
    method: 'POST',
    cookie,
    json: { title: '工程架构专栏', slug: 'arch-series', description: '全栈零依赖设计', status: 'published' },
  });
  assert.equal(sPub.status, 201);

  const sDraft = await api('/api/admin/series', {
    method: 'POST',
    cookie,
    json: { title: '草稿专栏', slug: 'draft-series', status: 'draft' },
  });
  assert.equal(sDraft.status, 201);

  const created = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: 'Markdown 管道增强验收',
      slug: 'md-pipeline-upgrade',
      contentMd: mdSample,
      status: 'published',
      seriesId: sPub.data.series.id,
      seriesOrder: 1,
    },
  });
  assert.equal(created.status, 201);

  const detail = await api('/api/blog/posts/md-pipeline-upgrade');
  assert.equal(detail.status, 200);
  const html = detail.data.post.contentHtml;
  assert.ok(html.includes('data-title="server/app.mjs"'), 'Code fence title attr rendered');
  assert.ok(html.includes('data-highlight="2,4-5"'), 'Code fence highlight attr rendered');
  assert.ok(html.includes('class="md-figure"'), 'Meaningful alt wraps into figure');
  assert.ok(html.includes('FIG.01'), 'Figure sequential badge rendered');
  assert.ok(html.includes('Swiss Grid Layout Specification'), 'Figure caption rendered');
  assert.equal(html.includes('FIG.02'), false, 'Camera filename alt IMG_9981.JPG must not become caption');
  assert.ok(html.includes('class="md-math-inline"'), 'Inline math rendered');
  assert.ok(html.includes('class="md-math-block"'), 'Block math rendered');
  assert.ok(html.includes('class="md-math-frac"'), 'Fraction math rendered');
  assert.ok(html.includes('class="md-math-sqrt"'), 'Square root math rendered');
  assert.ok(html.includes('$100 to $200'), 'Currency amounts must not be parsed as math');
  assert.ok(html.includes('<code>$x^2$</code>'), 'Inline code must not be parsed as math');

  // /api/blog/series & /series SSR & sitemap/llms.txt
  const seriesRes = await api('/api/blog/series');
  assert.equal(seriesRes.status, 200);
  assert.equal(seriesRes.data.totalSeries, 1);
  assert.equal(seriesRes.data.totalChapters, 1);
  assert.equal(seriesRes.data.series[0].slug, 'arch-series');
  assert.equal(seriesRes.data.series[0].firstPostSlug, 'md-pipeline-upgrade');

  const etagSeries = seriesRes.headers.get('etag');
  assert.ok(etagSeries && etagSeries.startsWith('W/"'), 'Series API returns weak ETag');
  const series304 = await api('/api/blog/series', { headers: { 'If-None-Match': etagSeries } });
  assert.equal(series304.status, 304);

  const ssrSeries = await api('/series');
  assert.equal(ssrSeries.status, 200);
  assert.ok(String(ssrSeries.data).includes('工程架构专栏'));

  const sitemap = await api('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.ok(String(sitemap.data).includes('https://example.com/series</loc>'));

  const llms = await api('/llms.txt');
  assert.equal(llms.status, 200);
  assert.ok(String(llms.data).includes('https://example.com/series'));
  assert.ok(String(llms.data).includes('https://example.com/links.opml'));

  // Friend Links OPML 2.0 export (only approved links with rssUrl) + ETag 304
  await api('/api/admin/links', {
    method: 'POST',
    cookie,
    json: {
      name: 'Alpha Dev',
      url: 'https://alpha.example.dev',
      description: 'Systems blog',
      category: '工程与架构',
      rssUrl: 'https://alpha.example.dev/rss.xml',
      status: 'approved',
    },
  });
  await api('/api/admin/links', {
    method: 'POST',
    cookie,
    json: {
      name: 'No RSS Site',
      url: 'https://norss.example.dev',
      description: 'No feed',
      category: '工程与架构',
      status: 'approved',
    },
  });
  await api('/api/admin/links', {
    method: 'POST',
    cookie,
    json: {
      name: 'Pending Blog',
      url: 'https://pending.example.dev',
      description: 'Pending review',
      category: '工程与架构',
      rssUrl: 'https://pending.example.dev/rss.xml',
      status: 'pending',
    },
  });

  const opml = await api('/links.opml');
  assert.equal(opml.status, 200);
  assert.ok(String(opml.data).includes('<opml version="2.0">'));
  assert.ok(String(opml.data).includes('xmlUrl="https://alpha.example.dev/rss.xml"'));
  assert.equal(String(opml.data).includes('norss.example.dev'), false);
  assert.equal(String(opml.data).includes('pending.example.dev'), false);

  const opmlEtag = opml.headers.get('etag');
  assert.ok(opmlEtag);
  const opml304 = await api('/links.opml', { headers: { 'If-None-Match': opmlEtag } });
  assert.equal(opml304.status, 304);

  // ETag refreshes automatically when underlying data mutates
  const posts1 = await api('/api/blog/posts');
  const postsEtag1 = posts1.headers.get('etag');
  assert.ok(postsEtag1);
  const posts304 = await api('/api/blog/posts', { headers: { 'If-None-Match': postsEtag1 } });
  assert.equal(posts304.status, 304);

  await api(`/api/admin/posts/${created.data.post.id}`, {
    method: 'PATCH',
    cookie,
    json: { title: 'Markdown 管道增强验收 v2' },
  });
  const posts2 = await api('/api/blog/posts', { headers: { 'If-None-Match': postsEtag1 } });
  assert.equal(posts2.status, 200);
  assert.notEqual(posts2.headers.get('etag'), postsEtag1);
});

test('admin batch posts, duplicate post, batch comments, media unused cleanup & RBAC', async (t) => {
  const { api, login } = await makeFixture(t);
  const { cookie } = await login();

  // Create editor user to verify RBAC on batch operations
  const edCreate = await api('/api/admin/users', {
    method: 'POST',
    cookie,
    json: { username: 'batch_editor', displayName: 'Editor', password: 'editor-password-123', role: 'editor' },
  });
  assert.equal(edCreate.status, 201);
  const { cookie: editorCookie } = await login('batch_editor', 'editor-password-123');

  // Create 2 admin draft posts (1 with password lock + tags)
  const p1 = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: '原版架构文档',
      slug: 'orig-arch',
      contentMd: '原始正文内容。',
      status: 'draft',
      tags: ['SQLite', 'Swiss'],
      accessPassword: 'secret-lock-pass',
      passwordHint: 'hint',
    },
  });
  assert.equal(p1.status, 201);

  const p2 = await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: {
      title: '第二篇草稿',
      slug: 'second-draft',
      contentMd: '第二篇内容。',
      status: 'draft',
    },
  });
  assert.equal(p2.status, 201);

  // Duplicate post -> creates draft clone with （副本）, unique slug, copied tags, cleared password
  const dup = await api(`/api/admin/posts/${p1.data.post.id}/duplicate`, {
    method: 'POST',
    cookie,
    json: {},
  });
  assert.equal(dup.status, 201);
  assert.equal(dup.data.post.status, 'draft');
  assert.equal(dup.data.post.slug, 'orig-arch-copy');
  assert.ok(dup.data.post.title.endsWith('（副本）'));
  assert.equal(dup.data.post.hasAccessPassword, false);
  assert.equal(dup.data.post.tags.length, 2);

  // Editor cannot batch-modify admin's posts -> 403
  const forbiddenBatch = await api('/api/admin/posts/batch', {
    method: 'POST',
    cookie: editorCookie,
    json: { ids: [p1.data.post.id], action: 'publish' },
  });
  assert.equal(forbiddenBatch.status, 403);

  // Admin batch publish -> archive -> delete
  const pubBatch = await api('/api/admin/posts/batch', {
    method: 'POST',
    cookie,
    json: { ids: [p1.data.post.id, p2.data.post.id], action: 'publish' },
  });
  assert.equal(pubBatch.status, 200);
  assert.equal(pubBatch.data.affected, 2);

  const archBatch = await api('/api/admin/posts/batch', {
    method: 'POST',
    cookie,
    json: { ids: [p2.data.post.id], action: 'archive' },
  });
  assert.equal(archBatch.status, 200);
  const checkP2 = await api(`/api/admin/posts/${p2.data.post.id}`, { cookie });
  assert.equal(checkP2.data.post.status, 'archived');

  const delBatch = await api('/api/admin/posts/batch', {
    method: 'POST',
    cookie,
    json: { ids: [dup.data.post.id], action: 'delete' },
  });
  assert.equal(delBatch.status, 200);
  const checkDup = await api(`/api/admin/posts/${dup.data.post.id}`, { cookie });
  assert.equal(checkDup.status, 404);

  // Batch comments moderation & deletion (orig-arch is password-protected, so unlock first)
  const lockedComments = await api('/api/blog/posts/orig-arch/comments');
  assert.equal(lockedComments.status, 403);
  const unlockOrig = await api('/api/blog/posts/orig-arch/unlock', {
    method: 'POST',
    json: { password: 'secret-lock-pass' },
  });
  assert.equal(unlockOrig.status, 200);
  const unlockHeaders = { 'X-Post-Unlock': unlockOrig.data.unlockToken };

  const c1 = await api('/api/blog/posts/orig-arch/comments', {
    method: 'POST',
    headers: unlockHeaders,
    json: { name: 'ReaderA', body: '第一条评论', seed: randomUUID(), requestId: randomUUID() },
  });
  const c2 = await api('/api/blog/posts/orig-arch/comments', {
    method: 'POST',
    headers: unlockHeaders,
    json: { name: 'ReaderB', body: '第二条评论', seed: randomUUID(), requestId: randomUUID() },
  });
  assert.equal(c1.status, 201);
  assert.equal(c2.status, 201);

  const cBatchPub = await api('/api/admin/comments/batch', {
    method: 'POST',
    cookie,
    json: { ids: [c1.data.id, c2.data.id], action: 'publish' },
  });
  assert.equal(cBatchPub.status, 200);
  assert.equal(cBatchPub.data.affected, 2);

  const cBatchDel = await api('/api/admin/comments/batch', {
    method: 'POST',
    cookie,
    json: { ids: [c2.data.id], action: 'delete' },
  });
  assert.equal(cBatchDel.status, 200);
  const pubComments = await api('/api/blog/posts/orig-arch/comments', { headers: unlockHeaders });
  assert.equal(pubComments.data.total, 1);

  // Media unused cleanup: preserves referenced image, removes unreferenced image
  const uploadPng = async (filename) => {
    const boundary = '----wwwssTestBoundary777';
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      TINY_PNG,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    return api('/api/admin/media', {
      method: 'POST',
      cookie,
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
      body,
    });
  };

  const imgUsed = await uploadPng('used.png');
  const imgOrphan = await uploadPng('orphan.png');
  assert.equal(imgUsed.status, 201);
  assert.equal(imgOrphan.status, 201);

  await api(`/api/admin/posts/${p1.data.post.id}`, {
    method: 'PATCH',
    cookie,
    json: { coverUrl: imgUsed.data.media.url, saveRevision: false },
  });

  const dryCleanup = await api('/api/admin/media/cleanup-unused', {
    method: 'POST',
    cookie,
    json: { dryRun: true },
  });
  assert.equal(dryCleanup.status, 200);
  assert.equal(dryCleanup.data.count, 1);
  assert.equal(dryCleanup.data.freedBytes, TINY_PNG.length);

  const realCleanup = await api('/api/admin/media/cleanup-unused', {
    method: 'POST',
    cookie,
    json: {},
  });
  assert.equal(realCleanup.status, 200);
  assert.equal(realCleanup.data.deleted, 1);

  const mediaAfter = await api('/api/admin/media', { cookie });
  assert.equal(mediaAfter.data.media.length, 1);
  assert.equal(mediaAfter.data.media[0].id, imgUsed.data.media.id);
});

test('topbar nav-preview returns public-only summaries with ETag caching and hides drafts/private circles', async (t) => {
  const { api, login, server } = await makeFixture(t);
  const { cookie } = await login();

  await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: { title: 'Public Design Spec', slug: 'pub-spec', contentMd: 'Public content', status: 'published' },
  });
  await api('/api/admin/posts', {
    method: 'POST',
    cookie,
    json: { title: 'Secret Draft Plan', slug: 'secret-draft', contentMd: 'Hidden draft', status: 'draft' },
  });

  // Insert one public circle and one private circle directly into SQLite to verify strict public-only filter
  const db = server._internals.db;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO circles (id, slug, name, visibility, status, thread_count, member_count, created_at, updated_at)
     VALUES ('c-pub-1', 'public-lab', 'Public Lab', 'public', 'active', 2, 5, ?, ?),
            ('c-priv-1', 'hidden-vault', 'Hidden Vault', 'private', 'active', 9, 3, ?, ?)`,
  ).run(now, now, now, now);

  const res1 = await api('/api/blog/nav-preview');
  assert.equal(res1.status, 200);
  const etag = res1.headers.get('etag');
  assert.ok(etag, 'nav-preview should emit an ETag header');

  assert.ok(res1.data.blog.latestPosts.some((p) => p.slug === 'pub-spec'));
  assert.equal(
    res1.data.blog.latestPosts.some((p) => p.slug === 'secret-draft'),
    false,
    'draft posts must never leak in nav-preview',
  );
  assert.ok(res1.data.circles.topCircles.some((c) => c.slug === 'public-lab'));
  assert.equal(
    res1.data.circles.topCircles.some((c) => c.slug === 'hidden-vault'),
    false,
    'private circles must never leak in nav-preview',
  );
  assert.ok(res1.data.domains && typeof res1.data.domains.totalDomains === 'number');
  assert.ok(res1.data.pages && typeof res1.data.pages === 'object');

  const res304 = await api('/api/blog/nav-preview', { headers: { 'If-None-Match': etag } });
  assert.equal(res304.status, 304);

  // Authenticated admin viewer sees private circles and receives non-cacheable no-store response
  const resAdmin = await api('/api/blog/nav-preview', { cookie });
  assert.equal(resAdmin.status, 200);
  assert.ok(
    String(resAdmin.headers.get('cache-control') || '').includes('no-store'),
    'authenticated nav-preview must be marked Cache-Control: no-store',
  );
  assert.ok(
    resAdmin.data.circles.topCircles.some((c) => c.slug === 'hidden-vault'),
    'signed-in admin viewer should see private circles in nav-preview',
  );

  // Dashboard returns circles & pending-approval member counters for reorganized admin sidebar badges
  db.prepare(
    `INSERT INTO circles (id, slug, name, visibility, status, created_at, updated_at)
     VALUES ('c-pend-1', 'pending-club', 'Pending Club', 'public', 'pending_approval', ?, ?)`,
  ).run(now, now);
  db.prepare(
    `INSERT INTO users (id, uid, username, display_name, email, password_hash, role, status, created_at, updated_at)
     VALUES ('u-pend-1', 9001, 'pending_member', 'Pending Member', 'p@example.test', 'x', 'member', 'pending_approval', ?, ?)`,
  ).run(now, now);
  const dash = await api('/api/admin/dashboard', { cookie });
  assert.equal(dash.status, 200);
  assert.equal(dash.data.circles.pendingCircles, 1);
  assert.equal(dash.data.circles.openReports, 0);
  assert.equal(dash.data.members.pendingApproval, 1);
});

test('Shanse brand defaults and idempotent migration from legacy example.com preserve custom overrides', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'wwwss-brand-mig-'));
  t.after(async () => rm(dir, { recursive: true, force: true }));
  const dbPath = join(dir, 'brand.sqlite');

  // 1. Fresh DB initializes with 山色 defaults
  const { db: db1 } = openDatabase({ dbPath, adminUsername: 'admin', passwordHash: adminHash });
  const fresh = getSiteSettings(db1);
  assert.equal(fresh.siteTitle, '山色');
  assert.equal(fresh.siteSubtitle, '山色有无中 · 独立写作、社区论坛与全球足迹');
  assert.equal(fresh.friendLinks.mySiteInfo.name, '山色');
  assert.equal(fresh.smtp.fromName, '山色');

  // 2. Simulate legacy example.com defaults -> reopen must smoothly upgrade to 山色
  const now = new Date().toISOString();
  const upd = db1.prepare('UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = ?');
  upd.run(JSON.stringify('legacy.example'), now, 'siteTitle');
  upd.run(JSON.stringify('Notes, architecture, domains & traces across the wire.'), now, 'siteSubtitle');
  upd.run(
    JSON.stringify({ ...fresh.friendLinks, mySiteInfo: { ...fresh.friendLinks.mySiteInfo, name: 'legacy.example', description: '工程架构、设计系统、稀有域名与全球访客足迹。' } }),
    now,
    'friendLinks',
  );
  upd.run(JSON.stringify({ ...fresh.smtp, fromName: 'LEGACY.EXAMPLE' }), now, 'smtp');
  db1.close();

  const { db: db2 } = openDatabase({ dbPath, adminUsername: 'admin', passwordHash: adminHash });
  const migrated = getSiteSettings(db2);
  assert.equal(migrated.siteTitle, '山色');
  assert.equal(migrated.siteSubtitle, '山色有无中 · 独立写作、社区论坛与全球足迹');
  assert.equal(migrated.friendLinks.mySiteInfo.name, '山色');
  assert.equal(migrated.friendLinks.mySiteInfo.description, '山色有无中 · 独立写作、社区论坛与全球足迹');
  assert.equal(migrated.smtp.fromName, '山色');

  // 3. Custom admin edits must NEVER be overwritten on subsequent restarts
  db2.prepare('UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = ?').run(
    JSON.stringify('Custom Studio'),
    now,
    'siteTitle',
  );
  db2.close();

  const { db: db3 } = openDatabase({ dbPath, adminUsername: 'admin', passwordHash: adminHash });
  assert.equal(getSiteSettings(db3).siteTitle, 'Custom Studio');
  db3.close();
});
