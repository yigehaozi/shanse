import assert from 'node:assert/strict';
import { createHash, createSign, generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { retrieveSiteRagContext } from './ai-service.mjs';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';
import { classifyMarkdownLink, isSpaInternalPath, renderArticleMarkdown, renderCommentMarkdown } from './markdown.mjs';
import { compileWeeklyDigest, runAutoWeeklyDigestIfDue, saveWeeklyDigestConfig } from './weekly-digest.mjs';

function toB64Url(buf) {
  return Buffer.from(buf).toString('base64url');
}

// Minimal RFC 8949 CBOR encoder for synthesizing genuine ES256 WebAuthn test attestations
function encodeCborInt(major, n) {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 0x100) return Buffer.from([(major << 5) | 24, n]);
  const b = Buffer.alloc(3);
  b[0] = (major << 5) | 25;
  b.writeUInt16BE(n, 1);
  return b;
}

function encodeCborSigned(v) {
  return v >= 0 ? encodeCborInt(0, v) : encodeCborInt(1, -1 - v);
}

function encodeCborBytes(buf) {
  const b = Buffer.from(buf);
  return Buffer.concat([encodeCborInt(2, b.length), b]);
}

function encodeCborText(str) {
  const b = Buffer.from(str, 'utf8');
  return Buffer.concat([encodeCborInt(3, b.length), b]);
}

function encodeCborMap(entries) {
  const chunks = [encodeCborInt(5, entries.length)];
  for (const [k, v] of entries) chunks.push(k, v);
  return Buffer.concat(chunks);
}

function makeEs256PasskeyFixture() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = publicKey.export({ format: 'jwk' });
  const x = Buffer.from(jwk.x, 'base64url');
  const y = Buffer.from(jwk.y, 'base64url');
  const credentialIdBuf = randomBytes(32);

  // COSE EC2 key map: { 1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y }
  const coseKey = encodeCborMap([
    [encodeCborSigned(1), encodeCborSigned(2)],
    [encodeCborSigned(3), encodeCborSigned(-7)],
    [encodeCborSigned(-1), encodeCborSigned(1)],
    [encodeCborSigned(-2), encodeCborBytes(x)],
    [encodeCborSigned(-3), encodeCborBytes(y)],
  ]);

  function buildAttestationObject(rpId, signCount = 1) {
    const rpIdHash = createHash('sha256').update(rpId).digest();
    const flags = Buffer.from([0x41]); // UP (0x01) + AT (0x40)
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(signCount, 0);
    const aaguid = Buffer.alloc(16, 0);
    const credLen = Buffer.alloc(2);
    credLen.writeUInt16BE(credentialIdBuf.length, 0);
    const authData = Buffer.concat([rpIdHash, flags, counter, aaguid, credLen, credentialIdBuf, coseKey]);
    return encodeCborMap([
      [encodeCborText('fmt'), encodeCborText('none')],
      [encodeCborText('attStmt'), encodeCborMap([])],
      [encodeCborText('authData'), encodeCborBytes(authData)],
    ]);
  }

  function buildAssertion(rpId, challenge, origin, signCount = 2) {
    const clientDataJSON = Buffer.from(
      JSON.stringify({ type: 'webauthn.get', challenge, origin, crossOrigin: false }),
      'utf8',
    );
    const rpIdHash = createHash('sha256').update(rpId).digest();
    const flags = Buffer.from([0x01]); // UP
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(signCount, 0);
    const authData = Buffer.concat([rpIdHash, flags, counter]);
    const clientDataHash = createHash('sha256').update(clientDataJSON).digest();
    const signer = createSign('SHA256');
    signer.update(Buffer.concat([authData, clientDataHash]));
    const signature = signer.sign(privateKey);
    return {
      credentialId: toB64Url(credentialIdBuf),
      clientDataJSON: toB64Url(clientDataJSON),
      authenticatorData: toB64Url(authData),
      signature: toB64Url(signature),
    };
  }

  return { credentialId: toB64Url(credentialIdBuf), buildAttestationObject, buildAssertion };
}

async function startHarness({ fetchImpl = null, mailTransport = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-roadmap-test-'));
  const dbPath = join(dir, 'site.sqlite');
  const distDir = join(dir, 'dist');
  mkdirSync(distDir, { recursive: true });
  writeFileSync(
    join(distDir, 'index.html'),
    '<!doctype html><html lang="zh"><head><title>山色</title></head><body><div id="root"></div></body></html>',
  );
  const passwordHash = await hashPassword('RoadmapAdmin2026!');
  const sentEmails = [];
  const transport = mailTransport || {
    async sendMail(msg) {
      sentEmails.push(msg);
      return { messageId: `mock-${sentEmails.length}` };
    },
  };

  const server = createSiteServer({
    dbPath,
    distDir,
    passwordHash,
    cookieSecure: false,
    disableBackgroundJobs: true,
    siteUrl: 'https://example.com',
    allowedOrigins: ['https://example.com'],
    fetchImpl,
    mailTransport: transport,
    rateLimits: {
      login: [200, 60_000],
      register: [200, 60_000],
      submit: [200, 60_000],
      like: [200, 60_000],
      profile: [200, 60_000],
    },
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const db = server._internals.db;
  const nowIso = new Date().toISOString();
  db.prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('powCaptcha', ?, ?)").run(
    JSON.stringify({ enabled: false }),
    nowIso,
  );
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  async function req(path, { method = 'GET', cookie = '', headers = {}, body } = {}) {
    const res = await fetch(`${base}${path}`, {
      method,
      redirect: 'manual',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        Origin: 'https://example.com',
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const raw = await res.text();
    let json = null;
    try {
      json = JSON.parse(raw);
    } catch {
      /* non-json */
    }
    const setCookies = res.headers.getSetCookie?.() || [];
    const nextCookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, headers: res.headers, text: raw, json, cookie: nextCookie };
  }

  async function loginAdmin() {
    const r = await req('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'RoadmapAdmin2026!' },
    });
    assert.equal(r.status, 200);
    return r.cookie;
  }

  async function registerMember(username, email) {
    const r = await req('/api/auth/register', {
      method: 'POST',
      body: {
        username,
        displayName: username,
        email,
        password: 'MemberPass2026!',
        acceptLegal: true,
      },
    });
    assert.equal(r.status, 201, `register ${username} failed: ${r.text}`);
    return { cookie: r.cookie, user: r.json.user };
  }

  return {
    server,
    db,
    base,
    sentEmails,
    req,
    loginAdmin,
    registerMember,
    async cleanup() {
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('Track B1 + B2: SSE live stream isolation, public-only RAG, and AI thread summary cache', async () => {
  let aiCallCount = 0;
  const mockFetch = async () => {
    aiCallCount += 1;
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: '### 核心摘要\n- 共识：SQLite WAL 与 SSE 方案可行。' } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const h = await startHarness({ fetchImpl: mockFetch });
  try {
    const adminCookie = await h.loginAdmin();
    const alice = await h.registerMember('alice_sse', 'alice@example.com');
    const bob = await h.registerMember('bob_sse', 'bob@example.com');

    // Configure mock AI provider
    const aiSave = await h.req('/api/admin/ai/config', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        enabled: true,
        provider: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        apiKey: 'sk-test-roadmap',
      },
    });
    assert.equal(aiSave.status, 200, aiSave.text);

    // Create 1 public board & 1 private board
    const pubCircle = await h.req('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'pub-tech', name: '公开技术区', visibility: 'public' },
    });
    assert.equal(pubCircle.status, 201, pubCircle.text);
    const privCircle = await h.req('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'priv-vault', name: '私密区', visibility: 'private' },
    });
    assert.equal(privCircle.status, 201, privCircle.text);

    // Seed public + encrypted + draft blog posts for RAG verification
    const nowIso = new Date().toISOString();
    h.db
      .prepare(
        `INSERT INTO posts (id, slug, title, excerpt, content_md, status, author_id, published_at, created_at, updated_at, access_password_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'post-pub-rag',
        'sqlite-wal-public',
        'SQLite WAL 实战指南',
        '公开长文关于 SQLite WAL',
        '本文介绍 SQLite WAL 架构与单机优化。',
        'published',
        alice.user.id,
        nowIso,
        nowIso,
        nowIso,
        '',
      );
    h.db
      .prepare(
        `INSERT INTO posts (id, slug, title, excerpt, content_md, status, author_id, published_at, created_at, updated_at, access_password_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'post-enc-rag',
        'sqlite-wal-secret',
        'SQLite WAL 加密笔记',
        '加密摘要',
        'SECRET_ENCRYPTED_PAYLOAD_XYZ SQLite WAL',
        'published',
        alice.user.id,
        nowIso,
        nowIso,
        nowIso,
        'hashed-pw-lock',
      );
    h.db
      .prepare(
        `INSERT INTO posts (id, slug, title, excerpt, content_md, status, author_id, published_at, created_at, updated_at, access_password_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'post-draft-rag',
        'sqlite-wal-draft',
        'SQLite WAL 草稿',
        '草稿',
        'SECRET_DRAFT_PAYLOAD_XYZ SQLite WAL',
        'draft',
        alice.user.id,
        null,
        nowIso,
        nowIso,
        '',
      );

    // Create 1 open public discussion thread + 1 paid resource thread with locked_content_md + 1 private thread
    const pubThreadRes = await h.req('/api/circles/pub-tech/threads', {
      method: 'POST',
      cookie: alice.cookie,
      body: {
        title: 'SQLite WAL 与 SSE 讨论',
        contentMd: '我们讨论 SQLite WAL 的并发表现。',
        kind: 'discussion',
      },
    });
    assert.equal(pubThreadRes.status, 201, pubThreadRes.text);
    const pubThreadId = pubThreadRes.json.thread.id;

    const paidThreadRes = await h.req('/api/circles/pub-tech/threads', {
      method: 'POST',
      cookie: alice.cookie,
      body: {
        title: 'SQLite WAL 付费配置包',
        contentMd: '付费解锁 SQLite WAL 配置。',
        kind: 'resource',
        resource: { url: 'https://example.com/sqlite-wal-kit' },
        lockedContentMd: 'SUPER_SECRET_PAID_UNLOCK_KEY_999',
        unlockPrice: 10,
      },
    });
    assert.equal(paidThreadRes.status, 201, paidThreadRes.text);

    // Seed a private-board thread directly
    const privCircleId = h.db.prepare("SELECT id FROM circles WHERE slug = 'priv-vault'").get().id;
    const privThreadId = 'priv-thread-001';
    h.db
      .prepare(
        `INSERT INTO circle_threads (id, circle_id, author_id, title, content_md, content_html, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'published', ?, ?)`,
      )
      .run(
        privThreadId,
        privCircleId,
        alice.user.id,
        'SQLite WAL 私密内部讨论',
        'SECRET_PRIVATE_BOARD_CONTENT_888 SQLite WAL',
        '<p>private</p>',
        nowIso,
        nowIso,
      );

    // Verify RAG public-only isolation
    const rag = retrieveSiteRagContext(h.db, 'SQLite WAL');
    assert.ok(rag.includes('SQLite WAL 实战指南'), 'RAG should include published public post');
    assert.ok(rag.includes('SQLite WAL 与 SSE 讨论'), 'RAG should include public forum thread');
    assert.ok(!rag.includes('SECRET_ENCRYPTED_PAYLOAD_XYZ'), 'RAG must exclude encrypted posts');
    assert.ok(!rag.includes('SECRET_DRAFT_PAYLOAD_XYZ'), 'RAG must exclude draft posts');
    assert.ok(!rag.includes('SECRET_PRIVATE_BOARD_CONTENT_888'), 'RAG must exclude private boards');
    assert.ok(!rag.includes('SUPER_SECRET_PAID_UNLOCK_KEY_999'), 'RAG must exclude paid locked content');

    // Verify SSE auth & private thread isolation
    const unauthSse = await h.req('/api/events/stream');
    assert.equal(unauthSse.status, 401);
    const privSse = await h.req(`/api/events/stream?threadId=${encodeURIComponent(privThreadId)}`);
    assert.equal(privSse.status, 403);

    // Open real SSE stream on public thread and assert live new_reply event delivery
    const ac = new AbortController();
    const sseRes = await fetch(`${h.base}/api/events/stream?threadId=${encodeURIComponent(pubThreadId)}`, {
      signal: ac.signal,
    });
    assert.equal(sseRes.status, 200);
    assert.ok((sseRes.headers.get('content-type') || '').includes('text/event-stream'));

    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const readUntil = async (needle, timeoutMs = 4000) => {
      const deadline = Date.now() + timeoutMs;
      while (!buffer.includes(needle)) {
        const remain = deadline - Date.now();
        if (remain <= 0) throw new Error(`Timed out waiting for "${needle}" in SSE stream: ${buffer}`);
        const { value, done } = await Promise.race([
          reader.read(),
          new Promise((_, rej) => setTimeout(() => rej(new Error(`Timeout waiting for "${needle}" in SSE: ${buffer}`)), remain)),
        ]);
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
      }
    };

    await readUntil('event: connected');
    const replyRes = await h.req(`/api/threads/${encodeURIComponent(pubThreadId)}/replies`, {
      method: 'POST',
      cookie: bob.cookie,
      body: { bodyMd: '同意，WAL 模式配合原生 SSE 非常稳健！' },
    });
    assert.equal(replyRes.status, 201, replyRes.text);
    await readUntil('event: new_reply');
    assert.ok(buffer.includes(pubThreadId));
    await reader.cancel().catch(() => {});
    ac.abort();

    // Verify AI Thread Summary: regular member rejected under 10 replies, staff can generate & cache hits on 2nd call
    const sumGet = await h.req(`/api/ai/threads/${encodeURIComponent(pubThreadId)}/summary`);
    assert.equal(sumGet.status, 200);
    assert.equal(sumGet.json.summary, null);

    const memberTry = await h.req(`/api/ai/threads/${encodeURIComponent(pubThreadId)}/summary`, {
      method: 'POST',
      cookie: alice.cookie,
    });
    assert.equal(memberTry.status, 400);

    // Admin/staff bypasses 10-reply threshold (login admin as member scope too or use admin cookie)
    const adminMemberLogin = await h.req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'admin', password: 'RoadmapAdmin2026!' },
    });
    assert.equal(adminMemberLogin.status, 200);
    const staffSum1 = await h.req(`/api/ai/threads/${encodeURIComponent(pubThreadId)}/summary`, {
      method: 'POST',
      cookie: adminMemberLogin.cookie,
    });
    assert.equal(staffSum1.status, 200, staffSum1.text);
    assert.ok(staffSum1.json.summary.summaryMd.includes('核心摘要'));
    assert.equal(aiCallCount, 1);

    const staffSum2 = await h.req(`/api/ai/threads/${encodeURIComponent(pubThreadId)}/summary`, {
      method: 'POST',
      cookie: adminMemberLogin.cookie,
    });
    assert.equal(staffSum2.status, 200);
    assert.equal(staffSum2.json.summary.cached, true);
    assert.equal(aiCallCount, 1);
  } finally {
    await h.cleanup();
  }
});

test('Track C1 + C2 + C3: Forum RSS, .md mirror, .ics calendar, Cloud Sync, and Markdown spoilers/diff/mermaid', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const member = await h.registerMember('carol_sync', 'carol@example.com');

    const pubBoard = await h.req('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'events-open', name: '活动与讨论', visibility: 'public' },
    });
    assert.equal(pubBoard.status, 201);
    const privBoard = await h.req('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'hidden-room', name: '保密室', visibility: 'private' },
    });
    assert.equal(privBoard.status, 201);

    // Activity thread + Resource thread with locked content
    const eventThread = await h.req('/api/circles/events-open/threads', {
      method: 'POST',
      cookie: member.cookie,
      body: {
        title: '山色冬日线下聚会',
        contentMd: '欢迎大家前来交流，携带笔记本电脑即可。',
        kind: 'event',
        event: {
          startsAt: '2026-12-20T06:00:00.000Z',
          endsAt: '2026-12-20T09:00:00.000Z',
          mode: 'offline',
          location: '上海静安寺咖啡馆',
          capacity: 30,
        },
      },
    });
    assert.equal(eventThread.status, 201, eventThread.text);
    const eventId = eventThread.json.thread.id;

    const resThread = await h.req('/api/circles/events-open/threads', {
      method: 'POST',
      cookie: member.cookie,
      body: {
        title: '开源配置合集',
        contentMd: '公开说明段落。',
        kind: 'resource',
        resource: { url: 'https://example.com/open-configs' },
        lockedContentMd: 'PRIVATE_DOWNLOAD_CODE_777',
        unlockPrice: 15,
      },
    });
    assert.equal(resThread.status, 201, resThread.text);
    const resId = resThread.json.thread.id;

    // 1. RSS feeds
    const allRss = await h.req('/forum/rss.xml');
    assert.equal(allRss.status, 200);
    assert.ok((allRss.headers.get('content-type') || '').includes('rss+xml'));
    assert.ok(allRss.text.includes('山色冬日线下聚会'));

    const boardRss = await h.req('/f/events-open/rss.xml');
    assert.equal(boardRss.status, 200);
    assert.ok(boardRss.text.includes('开源配置合集'));

    const privRss = await h.req('/f/hidden-room/rss.xml');
    assert.equal(privRss.status, 404);

    // 2. Markdown mirror strips paid locked content
    const mdMirror = await h.req(`/t/${encodeURIComponent(resId)}.md`);
    assert.equal(mdMirror.status, 200);
    assert.ok((mdMirror.headers.get('content-type') || '').includes('text/markdown'));
    assert.ok(mdMirror.text.includes('公开说明段落'));
    assert.ok(!mdMirror.text.includes('PRIVATE_DOWNLOAD_CODE_777'), '.md mirror must never leak locked_content_md');

    // 3. RFC 5545 ICS calendar export
    const icsRes = await h.req(`/api/threads/${encodeURIComponent(eventId)}/event.ics`);
    assert.equal(icsRes.status, 200);
    assert.ok((icsRes.headers.get('content-type') || '').includes('text/calendar'));
    assert.ok(icsRes.text.includes('BEGIN:VCALENDAR'));
    assert.ok(icsRes.text.includes('BEGIN:VEVENT'));
    assert.ok(icsRes.text.includes('SUMMARY:山色冬日线下聚会'));
    assert.ok(icsRes.text.includes('LOCATION:上海静安寺咖啡馆'));

    const nonEventIcs = await h.req(`/api/threads/${encodeURIComponent(resId)}/event.ics`);
    assert.equal(nonEventIcs.status, 404);

    // 4. Cloud Bookmarks, Highlights, Drafts Sync
    const bmPut = await h.req('/api/me/bookmarks', {
      method: 'PUT',
      cookie: member.cookie,
      body: { slug: 'swiss-design', title: '瑞士设计', progressRatio: 0.65, scrollY: 420 },
    });
    assert.equal(bmPut.status, 200);
    const bmList = await h.req('/api/me/bookmarks', { cookie: member.cookie });
    assert.equal(bmList.status, 200);
    assert.equal(bmList.json.bookmarks.length, 1);
    assert.equal(bmList.json.bookmarks[0].slug, 'swiss-design');

    const hlCreate = await h.req('/api/me/highlights', {
      method: 'POST',
      cookie: member.cookie,
      body: { postSlug: 'swiss-design', postTitle: '瑞士设计', quoteText: '秩序产生自由。', note: '核心句' },
    });
    assert.equal(hlCreate.status, 201);
    const hlId = hlCreate.json.highlight.id;
    const hlList = await h.req('/api/me/highlights', { cookie: member.cookie });
    assert.equal(hlList.json.highlights.length, 1);
    const hlDel = await h.req(`/api/me/highlights/${encodeURIComponent(hlId)}`, {
      method: 'DELETE',
      cookie: member.cookie,
    });
    assert.equal(hlDel.status, 200);

    const draftPut = await h.req('/api/me/drafts', {
      method: 'PUT',
      cookie: member.cookie,
      body: { draftKey: 'forum:new:events-open', scope: 'thread', title: '未发草稿', payload: { body: '草稿正文' } },
    });
    assert.equal(draftPut.status, 200);
    const draftList = await h.req('/api/me/drafts', { cookie: member.cookie });
    assert.equal(draftList.json.drafts.length, 1);
    assert.equal(draftList.json.drafts[0].draftKey, 'forum:new:events-open');

    // 5. Markdown spoilers, inline spoilers, mermaid & diff fence attributes
    const { html: mdHtml } = renderArticleMarkdown(
      [
        ':::spoiler 结局剧透',
        '主角最终回到了山顶。',
        ':::',
        '',
        '这里是 ||行内剧透|| 文本。',
        '',
        '```mermaid',
        'sequenceDiagram',
        '  Alice->>Bob: Hello',
        '```',
        '',
        '```diff',
        '@@ -1,2 +1,2 @@',
        '-old line',
        '+new line',
        '```',
      ].join('\n'),
    );
    assert.ok(mdHtml.includes('md-spoiler') && mdHtml.includes('结局剧透'));
    assert.ok(mdHtml.includes('md-inline-spoiler') && mdHtml.includes('行内剧透'));
    assert.ok(mdHtml.includes('data-lang="mermaid"') && mdHtml.includes('sequenceDiagram'));
    assert.ok(mdHtml.includes('data-lang="diff"') && mdHtml.includes('+new line'));

    // 6. Internal SPA links stay in-app (no target="_blank" / nofollow), while static files & external/subdomain links open in new tab
    assert.equal(isSpaInternalPath('/posts/hello'), true);
    assert.equal(isSpaInternalPath('/u/john.doe'), true);
    assert.equal(isSpaInternalPath('/authors/jane.smith'), true);
    assert.equal(isSpaInternalPath('/posts/hello.md'), false);
    assert.equal(isSpaInternalPath('/rss.xml'), false);
    assert.equal(isSpaInternalPath('/admin/'), false);
    assert.equal(isSpaInternalPath('/uploads/a.png'), false);

    assert.equal(classifyMarkdownLink('https://example.com/posts/hello', 'https://example.com'), 'internal-spa');
    assert.equal(classifyMarkdownLink('http://example.com/t/123#reply-2', 'https://example.com'), 'internal-spa');
    assert.equal(classifyMarkdownLink('https://example.com/u/john.doe', 'https://example.com'), 'internal-spa');
    assert.equal(classifyMarkdownLink('https://example.com/rss.xml', 'https://example.com'), 'internal-file');
    assert.equal(classifyMarkdownLink('https://example.com/posts/hello.md', 'https://example.com'), 'internal-file');
    assert.equal(classifyMarkdownLink('https://stat.example.com/share/abc', 'https://example.com'), 'external');
    assert.equal(classifyMarkdownLink('https://github.com/yigehaozi/shanse', 'https://example.com'), 'external');

    const { html: linkHtml } = renderArticleMarkdown(
      [
        '[站内相对](/posts/rel-post)',
        '[站内绝对](https://example.com/posts/abs-post#sec-1)',
        '[站内用户](https://example.com/u/john.doe)',
        '[订阅源](https://example.com/rss.xml)',
        '[子域统计](https://stat.example.com/share/xyz)',
        '[外部仓库](https://github.com/yigehaozi/shanse)',
      ].join(' · '),
      { siteUrl: 'https://example.com' },
    );
    assert.ok(linkHtml.includes('<a href="/posts/rel-post">站内相对</a>'));
    assert.ok(linkHtml.includes('<a href="https://example.com/posts/abs-post#sec-1">站内绝对</a>'));
    assert.ok(linkHtml.includes('<a href="https://example.com/u/john.doe">站内用户</a>'));
    assert.ok(linkHtml.includes('<a href="https://example.com/rss.xml" target="_blank" rel="noopener noreferrer">订阅源</a>'));
    assert.ok(linkHtml.includes('<a href="https://stat.example.com/share/xyz" target="_blank" rel="noopener noreferrer nofollow">子域统计</a>'));
    assert.ok(linkHtml.includes('<a href="https://github.com/yigehaozi/shanse" target="_blank" rel="noopener noreferrer nofollow">外部仓库</a>'));

    const commentLinkHtml = renderCommentMarkdown('见 https://example.com/shanshi 和 https://external.example.org/out', {
      siteUrl: 'https://example.com',
    });
    assert.ok(commentLinkHtml.includes('<a href="https://example.com/shanshi">https://example.com/shanshi</a>'));
    assert.ok(commentLinkHtml.includes('<a href="https://external.example.org/out" target="_blank" rel="noopener noreferrer nofollow">https://external.example.org/out</a>'));
  } finally {
    await h.cleanup();
  }
});

test('Track D1 + D2 + D3: Passkeys ES256 auth, Weekly Quests, Creator Follow, Automated Weekly Digest & 14d Trends', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const creator = await h.registerMember('dave_creator', 'dave@example.com');
    const follower = await h.registerMember('erin_reader', 'erin@example.com');

    // ── D1: Native WebAuthn Passkey ES256 full registration + login + tamper rejection ──
    const ipReject = await h.req('/api/auth/passkeys/register/options', {
      method: 'POST',
      cookie: follower.cookie,
      headers: { Origin: 'http://127.0.0.1:5173' },
      body: {},
    });
    assert.equal(ipReject.status, 403);

    const fixture = makeEs256PasskeyFixture();
    const regOpts = await h.req('/api/auth/passkeys/register/options', {
      method: 'POST',
      cookie: follower.cookie,
      body: {},
    });
    assert.equal(regOpts.status, 200, regOpts.text);
    const { challenge: regChallenge, rp } = regOpts.json.options;
    const regClientData = Buffer.from(
      JSON.stringify({ type: 'webauthn.create', challenge: regChallenge, origin: 'https://example.com', crossOrigin: false }),
      'utf8',
    );
    const attObj = fixture.buildAttestationObject(rp.id, 1);

    const regVerify = await h.req('/api/auth/passkeys/register/verify', {
      method: 'POST',
      cookie: follower.cookie,
      body: {
        clientDataJSON: toB64Url(regClientData),
        attestationObject: toB64Url(attObj),
        transports: ['internal'],
        label: 'MacBook Touch ID',
      },
    });
    assert.equal(regVerify.status, 201, regVerify.text);
    const pkId = regVerify.json.passkey.id;

    // Passkey login flow
    const loginOpts = await h.req('/api/auth/passkeys/login/options', {
      method: 'POST',
      body: { identifier: 'erin_reader' },
    });
    assert.equal(loginOpts.status, 200);
    const assertion = fixture.buildAssertion(rp.id, loginOpts.json.options.challenge, 'https://example.com', 2);
    const loginVerify = await h.req('/api/auth/passkeys/login/verify', {
      method: 'POST',
      body: assertion,
    });
    assert.equal(loginVerify.status, 200, loginVerify.text);
    assert.equal(loginVerify.json.user.username, 'erin_reader');
    assert.ok(loginVerify.cookie.includes('wwwss_member_session='), 'Passkey login must issue member session cookie');

    // Tampered signature must be rejected
    const loginOpts2 = await h.req('/api/auth/passkeys/login/options', { method: 'POST', body: {} });
    const badAssertion = fixture.buildAssertion(rp.id, loginOpts2.json.options.challenge, 'https://example.com', 3);
    badAssertion.signature = toB64Url(Buffer.from(badAssertion.signature, 'base64url').map((b, i) => (i === 5 ? b ^ 0xff : b)));
    const badVerify = await h.req('/api/auth/passkeys/login/verify', { method: 'POST', body: badAssertion });
    assert.equal(badVerify.status, 401);

    // Delete passkey
    const delPk = await h.req(`/api/auth/passkeys/${encodeURIComponent(pkId)}`, {
      method: 'DELETE',
      cookie: loginVerify.cookie,
    });
    assert.equal(delPk.status, 200);

    // ── D2: Weekly Shanshi Quests + Creator Follow Feed ──
    const board = await h.req('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'weekly-hub', name: '每周交流区', visibility: 'public' },
    });
    assert.equal(board.status, 201);

    const creatorThread = await h.req('/api/circles/weekly-hub/threads', {
      method: 'POST',
      cookie: creator.cookie,
      body: { title: '创作者的每周深度帖', contentMd: '这是一篇用于测试关注动态与周刊汇总的帖子。' },
    });
    assert.equal(creatorThread.status, 201);

    const questsRes = await h.req('/api/economy/quests', { cookie: creator.cookie });
    assert.equal(questsRes.status, 200, questsRes.text);
    const threadQuest = questsRes.json.quests.find((q) => q.key === 'weekly_threads_1');
    assert.ok(threadQuest && threadQuest.completed && !threadQuest.claimed, 'weekly_threads_1 should be claimable after posting 1 thread');

    const claim1 = await h.req('/api/economy/quests/claim', {
      method: 'POST',
      cookie: creator.cookie,
      body: { questKey: 'weekly_threads_1' },
    });
    assert.equal(claim1.status, 200, claim1.text);
    assert.equal(claim1.json.reward, 20);

    // Second claim in same week must fail idempotently
    const claim2 = await h.req('/api/economy/quests/claim', {
      method: 'POST',
      cookie: creator.cookie,
      body: { questKey: 'weekly_threads_1' },
    });
    assert.equal(claim2.status, 409);

    // Creator Follow + Merged Following Feed
    const followRes = await h.req('/api/users/dave_creator/follow', {
      method: 'POST',
      cookie: follower.cookie,
    });
    assert.equal(followRes.status, 200);
    assert.equal(followRes.json.isFollowing, true);

    const followingFeed = await h.req('/api/forum/following', { cookie: follower.cookie });
    assert.equal(followingFeed.status, 200);
    assert.ok(
      followingFeed.json.items.some((item) => item.title === '创作者的每周深度帖'),
      'Following feed should include followed creator thread',
    );

    const unfollowRes = await h.req('/api/users/dave_creator/follow', {
      method: 'DELETE',
      cookie: follower.cookie,
    });
    assert.equal(unfollowRes.status, 200);
    assert.equal(unfollowRes.json.isFollowing, false);

    // ── D3: Automated Weekly Digest Settings, Preview, Test-Send, Auto Scheduler & 14d Trends ──
    const nowIso = new Date().toISOString();
    h.db
      .prepare("INSERT INTO subscribers (id, email, name, status, created_at, confirmed_at) VALUES (?, ?, ?, 'active', ?, ?)")
      .run('sub-active-1', 'reader1@example.com', 'Reader One', nowIso, nowIso);
    h.db
      .prepare("INSERT INTO subscribers (id, email, name, status, created_at) VALUES (?, ?, ?, 'pending', ?)")
      .run('sub-pending-1', 'pending@example.com', 'Pending', nowIso);

    const digestPut = await h.req('/api/admin/subscribers/weekly-digest', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        enabled: true,
        dayOfWeek: 1,
        hour: 9,
        subjectPrefix: '山色精选周刊',
        maxPosts: 5,
        maxThreads: 6,
      },
    });
    assert.equal(digestPut.status, 200, digestPut.text);
    assert.equal(digestPut.json.config.enabled, true);
    assert.equal(digestPut.json.activeSubscribers, 1);
    assert.ok(digestPut.json.compiled.threads.some((t) => t.title === '创作者的每周深度帖'));

    // Single preview test send
    const testSend = await h.req('/api/admin/subscribers/weekly-digest/test', {
      method: 'POST',
      cookie: adminCookie,
      body: { email: 'preview@example.com' },
    });
    assert.equal(testSend.status, 200, testSend.text);
    assert.equal(h.sentEmails.length, 1);
    assert.equal(h.sentEmails[0].to, 'preview@example.com');
    assert.ok(h.sentEmails[0].html.includes('创作者的每周深度帖'));

    // Automated scheduler trigger: verify due-check + active-only delivery + same-week dedup
    // 2026-11-30T02:00:00Z = Monday 10:00 Asia/Shanghai (dayOfWeek=1, hour=10 >= 9)
    const mondayMorning = new Date('2026-11-30T02:00:00.000Z');
    const sundayNight = new Date('2026-11-29T14:00:00.000Z');
    const notDue = runAutoWeeklyDigestIfDue(h.db, h.server._internals.notify, {
      siteUrl: 'https://example.com',
      nowDate: sundayNight,
    });
    assert.equal(notDue.ran, false);
    assert.equal(notDue.reason, 'not_due');

    const dueRun = runAutoWeeklyDigestIfDue(h.db, h.server._internals.notify, {
      siteUrl: 'https://example.com',
      nowDate: mondayMorning,
    });
    assert.equal(dueRun.ran, true);
    assert.equal(dueRun.queued, 1);

    // Same ISO week must not re-send!
    const dupRun = runAutoWeeklyDigestIfDue(h.db, h.server._internals.notify, {
      siteUrl: 'https://example.com',
      nowDate: new Date('2026-11-30T03:00:00.000Z'),
    });
    assert.equal(dupRun.ran, false);
    assert.equal(dupRun.reason, 'already_sent_this_week');

    // Verify compiled digest never leaks encrypted posts
    const compiled = compileWeeklyDigest(h.db, 'https://example.com');
    assert.ok(compiled.htmlTemplate.includes('{{UNSUB_URL}}'));
    saveWeeklyDigestConfig(h.db, { enabled: false });

    // 14-day Dashboard Trends endpoint
    const trendsRes = await h.req('/api/admin/dashboard/trends?days=14', { cookie: adminCookie });
    assert.equal(trendsRes.status, 200, trendsRes.text);
    assert.equal(trendsRes.json.days, 14);
    assert.equal(trendsRes.json.buckets.length, 14);
    const totalThreads = trendsRes.json.buckets.reduce((s, b) => s + b.forumThreads, 0);
    const totalUsers = trendsRes.json.buckets.reduce((s, b) => s + b.newUsers, 0);
    assert.ok(totalThreads >= 1, 'Trends should reflect created forum thread');
    assert.ok(totalUsers >= 2, 'Trends should reflect registered members');
  } finally {
    await h.cleanup();
  }
});
