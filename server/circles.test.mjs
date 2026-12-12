import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword, signCircleNotifyUnsubToken } from './auth.mjs';
import { openDatabase } from './db.mjs';
import { renderThreadMarkdown } from './markdown.mjs';
import { countMediaReferences } from './media.mjs';
import { cleanupCommunityState } from './scheduler.mjs';
import { getSiteSettings, setRawSetting } from './settings.mjs';

const ORIGIN = 'http://127.0.0.1:5173';
const ADMIN_PASS = 'AdminPass!2026#';
const ADMIN_HASH = await hashPassword(ADMIN_PASS);

// Valid minimal 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000200000500010d0a2db40000000049454e44ae426082',
  'hex',
);

function createMultipart(filename, contentType, fileBuffer) {
  const boundary = '----wwwssTestBoundary7MA4YWxkTrZu0gW';
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
    'utf8',
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat([head, fileBuffer, tail]),
  };
}

async function createTestEnv(extraConfig = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-circles-test-'));
  const dbPath = join(dir, 'test.sqlite');
  const uploadsDir = join(dir, 'uploads');
  const sentEmails = [];
  const mailTransport = {
    async sendMail(mail) {
      sentEmails.push(mail);
      return { messageId: `mock-${sentEmails.length}` };
    },
  };
  const server = createSiteServer({
    dbPath,
    uploadsDir,
    passwordHash: ADMIN_HASH,
    siteSecret: 'test-site-secret-key-2026',
    allowedOrigins: [ORIGIN],
    disableBackgroundJobs: true,
    mailTransport,
    rateLimits: {
      login: [200, 60_000],
      register: [200, 60_000],
      upload: [200, 60_000],
      submit: [200, 60_000],
      profile: [200, 60_000],
      like: [200, 60_000],
    },
    ...extraConfig,
  });
  const { db, notify, scheduler } = server._internals;
  db.prepare(
    "INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('powCaptcha', ?, ?)",
  ).run(JSON.stringify({ enabled: false }), new Date().toISOString());

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function api(path, { method = 'GET', body, cookie, origin = ORIGIN, headers = {}, rawBody } = {}) {
    const reqHeaders = { ...headers };
    if (origin !== null) reqHeaders.Origin = origin;
    if (cookie) reqHeaders.Cookie = cookie;
    let payload;
    if (rawBody !== undefined) {
      payload = rawBody;
    } else if (body !== undefined) {
      reqHeaders['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: reqHeaders,
      body: payload,
    });
    const textBody = await res.text();
    let json = null;
    try {
      json = JSON.parse(textBody);
    } catch {
      /* non-json */
    }
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, json, text: textBody, headers: res.headers, setCookies, cookie: cookieHeader };
  }

  async function cleanup() {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }

  return { dir, dbPath, uploadsDir, server, db, notify, scheduler, baseUrl, api, sentEmails, cleanup };
}

test('M6 migration idempotency, foreign_key_check & navItems preservation', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-m6-test-'));
  const dbPath = join(dir, 'm6.sqlite');
  try {
    const first = openDatabase({ dbPath, passwordHash: ADMIN_HASH });
    const fk1 = first.db.prepare('PRAGMA foreign_key_check').all();
    assert.equal(fk1.length, 0);
    const mig = first.db.prepare('SELECT version FROM schema_migrations WHERE version = 6').get();
    assert.equal(mig.version, 6);
    const parsed = getSiteSettings(first.db);
    assert.equal(parsed.navModules.circles, true);
    assert.ok(parsed.navItems.some((i) => i.key === 'circles'));
    first.db.close();

    // Re-open database to verify idempotency
    const second = openDatabase({ dbPath, passwordHash: ADMIN_HASH });
    const fk2 = second.db.prepare('PRAGMA foreign_key_check').all();
    assert.equal(fk2.length, 0);
    second.db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Dual Cookie Scope isolation, CSRF Origin checks, guestbook hardening & token_version revocation', async () => {
  const env = await createTestEnv();
  try {
    // 1. Register regular member
    const reg = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'alice', displayName: 'Alice', email: 'alice@example.com', password: 'Password123!' },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.cookie.includes('wwwss_member_session='));
    const memberCookie = reg.cookie;

    // 2. Member cookie MUST NOT access admin endpoints or guestbook admin
    const adminPing = await env.api('/api/admin/session', { cookie: memberCookie });
    assert.equal(adminPing.json.authenticated, false);
    const adminSettings = await env.api('/api/admin/settings', { cookie: memberCookie });
    assert.equal(adminSettings.status, 401);
    const gbSess = await env.api('/api/guestbook/admin/session', { cookie: memberCookie });
    assert.equal(gbSess.json.authenticated, false);

    // 3. Member credentials MUST NOT log into legacy guestbook admin login or admin login
    const gbLogin = await env.api('/api/guestbook/admin/login', {
      method: 'POST',
      body: { username: 'alice', password: 'Password123!' },
    });
    assert.equal(gbLogin.status, 401);
    const adminLoginMember = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'alice', password: 'Password123!' },
    });
    assert.equal(adminLoginMember.status, 401);

    // 4. Admin login works and admin cookie CANNOT directly hit member auth/profile without community-session
    const adminLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    assert.equal(adminLogin.status, 200);
    assert.ok(adminLogin.cookie.includes('guestbook_session='));
    const adminCookie = adminLogin.cookie;

    const memberProfWithAdmin = await env.api('/api/auth/profile', { cookie: adminCookie });
    assert.equal(memberProfWithAdmin.status, 401);

    // 5. One-way bridge: admin mints community session
    const bridge = await env.api('/api/admin/profile/community-session', {
      method: 'POST',
      cookie: adminCookie,
    });
    assert.equal(bridge.status, 200);
    assert.ok(bridge.cookie.includes('wwwss_member_session='));
    const adminCommunityCookie = bridge.cookie;
    const adminMemberSess = await env.api('/api/auth/session', { cookie: adminCommunityCookie });
    assert.equal(adminMemberSess.json.authenticated, true);
    assert.equal(adminMemberSess.json.user.username, 'admin');

    // 6. Strict CSRF checks: missing Origin & forged prefix rejected across auth/circles/comments-with-cookie
    const noOrigin = await env.api('/api/auth/logout', { method: 'POST', cookie: memberCookie, origin: null });
    assert.equal(noOrigin.status, 403);
    assert.equal(noOrigin.json.error, 'origin_denied');

    const evilOrigin = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminCommunityCookie,
      origin: `${ORIGIN}.evil.com`,
      body: { slug: 'evil-test', name: 'Evil' },
    });
    assert.equal(evilOrigin.status, 403);
    assert.equal(evilOrigin.json.error, 'origin_denied');

    // Authenticated comment without Origin -> 403 origin_denied
    const postRow = env.db.prepare("SELECT slug FROM posts WHERE status = 'published' LIMIT 1").get();
    if (postRow) {
      const commentNoOrigin = await env.api(`/api/blog/posts/${postRow.slug}/comments`, {
        method: 'POST',
        cookie: memberCookie,
        origin: null,
        body: { name: 'Alice', content: 'Hi there!' },
      });
      assert.equal(commentNoOrigin.status, 403);
      assert.equal(commentNoOrigin.json.error, 'origin_denied');
    }

    // 7. token_version revocation on password change
    const pwChange = await env.api('/api/auth/profile/password', {
      method: 'POST',
      cookie: memberCookie,
      body: { currentPassword: 'Password123!', newPassword: 'NewPassword456!', revokeOthers: true },
    });
    assert.equal(pwChange.status, 200);
    // Old memberCookie was invalidated because token_version incremented (unless re-issued; note our implementation keeps current or revokes others - let's verify a 2nd session gets revoked!)
    const login2 = await env.api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'alice', password: 'NewPassword456!' },
    });
    assert.equal(login2.status, 200);
    const sessA = login2.cookie;
    const login3 = await env.api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'alice', password: 'NewPassword456!' },
    });
    const sessB = login3.cookie;
    // Admin suspends alice -> increments token_version & deletes sessions
    const aliceUser = env.db.prepare("SELECT id FROM users WHERE username = 'alice'").get();
    const suspend = await env.api(`/api/admin/members/${aliceUser.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'suspended' },
    });
    assert.equal(suspend.status, 200);
    const checkA = await env.api('/api/auth/profile', { cookie: sessA });
    const checkB = await env.api('/api/auth/profile', { cookie: sessB });
    assert.equal(checkA.status, 401);
    assert.equal(checkB.status, 401);
  } finally {
    await env.cleanup();
  }
});

test('Email verification loop, state guard, and admin/member lockout namespace isolation', async () => {
  const env = await createTestEnv();
  try {
    // Enable SMTP & requireEmailVerification in site_settings
    const siteCfg = getSiteSettings(env.db);
    setRawSetting(env.db, 'smtp', { ...siteCfg.smtp, enabled: true, host: 'smtp.test', port: 587, fromEmail: 'no-reply@Shanse' });
    setRawSetting(env.db, 'circles', { ...siteCfg.circles, requireEmailVerification: true });

    // Register bob -> 202 pending_verification
    const reg = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'bob', displayName: 'Bob', email: 'bob@example.com', password: 'BobPassword123!' },
    });
    assert.equal(reg.status, 202);
    assert.equal(reg.json.pending, 'verification');

    // Login before verification -> 403 email_not_verified with canResend: true
    const preLogin = await env.api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'bob', password: 'BobPassword123!' },
    });
    assert.equal(preLogin.status, 403);
    assert.equal(preLogin.json.error, 'email_not_verified');
    assert.equal(preLogin.json.canResend, true);

    // Unauthenticated resend returns generic 200 for unknown email too (anti-enumeration)
    const resendUnknown = await env.api('/api/auth/resend-verification', {
      method: 'POST',
      body: { email: 'nobody@example.com' },
    });
    assert.equal(resendUnknown.status, 200);
    assert.equal(resendUnknown.json.ok, true);

    // Extract raw token from queued notification_jobs
    await env.notify.processDueJobs();
    assert.ok(env.sentEmails.length >= 1);
    const tokenMatch = /token=([A-Za-z0-9_-]+)/.exec(env.sentEmails[0].text || env.sentEmails[0].html || '');
    assert.ok(tokenMatch, 'verification email should include token');
    const rawToken = tokenMatch[1];

    // Verify email -> pending_verification becomes active
    const verify = await env.api('/api/auth/verify-email', {
      method: 'POST',
      body: { token: rawToken },
    });
    assert.equal(verify.status, 200);
    assert.equal(verify.json.verified, true);

    // Verify guard: verify-email MUST NOT activate a disabled/suspended/pending_approval user
    const reg2 = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'charlie', displayName: 'Charlie', email: 'charlie@example.com', password: 'CharliePass123!' },
    });
    assert.equal(reg2.status, 202);
    await env.notify.processDueJobs();
    const charlieEmail = env.sentEmails[env.sentEmails.length - 1];
    const charlieToken = /token=([A-Za-z0-9_-]+)/.exec(charlieEmail.text || charlieEmail.html || '')[1];
    env.db.prepare("UPDATE users SET status = 'suspended' WHERE username = 'charlie'").run();
    const verifySuspended = await env.api('/api/auth/verify-email', {
      method: 'POST',
      body: { token: charlieToken },
    });
    assert.equal(verifySuspended.status, 403);
    assert.equal(verifySuspended.json.error, 'account_not_verifiable');

    // Lockout namespace isolation: hammer /api/auth/login with 'admin' 6 times -> member surface locked (423), admin surface still unlocked!
    for (let i = 0; i < 6; i++) {
      const attempt = await env.api('/api/auth/login', {
        method: 'POST',
        body: { identifier: 'admin', password: 'wrong-password-123' },
      });
      if (i < 5) assert.equal(attempt.status, 401);
      else assert.equal(attempt.status, 423);
    }
    // Admin login on /api/admin/login MUST still succeed!
    const adminLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.json.authenticated, true);
  } finally {
    await env.cleanup();
  }
});

test('3-Identity anti-impersonation (/authors/:username, /u/:handle & ?scope=visitor)', async () => {
  const env = await createTestEnv();
  try {
    // Register member 'maya'
    const reg = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'maya', displayName: 'Maya Lin', email: 'maya@example.com', password: 'MayaPassword123!' },
    });
    assert.equal(reg.status, 201);
    const mayaCookie = reg.cookie;

    // Anonymous guestbook message impersonating 'maya' (published directly to simulate public visitor trace)
    const gbMsg = await env.api('/api/guestbook/messages', {
      method: 'POST',
      body: {
        name: 'maya',
        email: '',
        body: 'Anonymous guestbook trace pretending to be maya',
        seed: '11111111-1111-4111-8111-111111111111',
        requestId: '22222222-2222-4222-8222-222222222222',
      },
    });
    assert.equal(gbMsg.status, 201);
    env.db.prepare("UPDATE messages SET status = 'published', published_at = created_at WHERE LOWER(name) = 'maya'").run();

    // /authors/maya MUST return 404 (strictly staff-only!)
    const authorRes = await env.api('/api/blog/authors/maya');
    assert.equal(authorRes.status, 404);

    // /authors/ShanseAdmin (display_name fallback removed!) MUST return 404
    const displayNameFallback = await env.api('/api/blog/authors/ShanseAdmin');
    assert.equal(displayNameFallback.status, 404);

    // /u/maya MUST return kind='member', MUST NOT include anonymous guestbook trace, and sets hasVisitorTraces=true
    const memberProfile = await env.api('/api/blog/users/maya');
    assert.equal(memberProfile.status, 200);
    assert.equal(memberProfile.json.profile.kind, 'member');
    assert.equal(memberProfile.json.profile.member.username, 'maya');
    assert.equal(memberProfile.json.profile.hasVisitorTraces, true);
    assert.equal(memberProfile.json.profile.traces, undefined);

    // /u/maya?scope=visitor MUST return kind='visitor' with the anonymous guestbook trace
    const visitorScope = await env.api('/api/blog/users/maya?scope=visitor');
    assert.equal(visitorScope.status, 200);
    assert.equal(visitorScope.json.profile.kind, 'visitor');
    assert.ok(visitorScope.json.profile.traces.some((t) => t.kind === 'guestbook'));

    // Authenticated member comment binds author_user_id and exposes authorKind='member'
    const postRow = env.db.prepare("SELECT slug FROM posts WHERE status = 'published' LIMIT 1").get();
    if (postRow) {
      const cmt = await env.api(`/api/blog/posts/${postRow.slug}/comments`, {
        method: 'POST',
        cookie: mayaCookie,
        body: { name: 'Maya Lin', content: 'Verified member comment!', requestId: 'req-cmt-maya-1' },
      });
      assert.equal(cmt.status, 201);
      const list = await env.api(`/api/blog/posts/${postRow.slug}/comments`);
      const found = list.json.comments.find((c) => c.contentMd === 'Verified member comment!');
      assert.ok(found);
      assert.equal(found.authorKind, 'member');
      assert.equal(found.authorUsername, 'maya');
    }
  } finally {
    await env.cleanup();
  }
});

test('Circles full lifecycle: visibility 404/403, muted/banned rules, mod hierarchy, move, soft-delete skeleton, IDOR, external img downgrade, orphan cleanup & notifications', async () => {
  const env = await createTestEnv();
  try {
    // 1. Admin login + community session
    const adminLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    const adminCookie = adminLogin.cookie;
    const bridge = await env.api('/api/admin/profile/community-session', { method: 'POST', cookie: adminCookie });
    const adminMemCookie = bridge.cookie;

    // Register userA & userB
    const regA = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'usera', displayName: 'User A', email: 'a@example.com', password: 'UserAPass123!' },
    });
    const regB = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'userb', displayName: 'User B', email: 'b@example.com', password: 'UserBPass123!' },
    });
    const cookieA = regA.cookie;
    const cookieB = regB.cookie;
    const userA = env.db.prepare("SELECT id FROM users WHERE username = 'usera'").get();
    const userB = env.db.prepare("SELECT id FROM users WHERE username = 'userb'").get();

    // 2. Reserved slug rejected on create
    const reserved = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'search', name: 'Search Collision' },
    });
    assert.equal(reserved.status, 400);
    assert.equal(reserved.json.error, 'reserved_circle_slug');

    // 3. Create public circle 'dev', second public circle 'design', and private circle 'secret-lab'
    const cDev = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'dev', name: 'Dev Lab', tagline: 'Engineering talk', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(cDev.status, 201);
    const cDesign = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'design', name: 'Swiss Design', tagline: 'Grid systems', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(cDesign.status, 201);
    const cPrivate = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: {
        slug: 'secret-lab',
        name: 'Secret Lab',
        tagline: 'Private research',
        visibility: 'private',
        joinMode: 'invite_only',
      },
    });
    assert.equal(cPrivate.status, 201);

    // 4. Last active owner cannot leave
    const ownerLeave = await env.api('/api/circles/dev/leave', { method: 'POST', cookie: adminMemCookie });
    assert.equal(ownerLeave.status, 409);
    assert.equal(ownerLeave.json.error, 'last_owner_cannot_leave');

    // 5. Private circle returns 404 to anonymous & non-member (API + SSR)
    const privAnon = await env.api('/api/circles/secret-lab');
    assert.equal(privAnon.status, 404);
    const privNonMem = await env.api('/api/circles/secret-lab', { cookie: cookieA });
    assert.equal(privNonMem.status, 404);
    const privSsr = await env.api('/c/secret-lab');
    assert.equal(privSsr.status, 404);
    assert.ok(privSsr.text.includes('noindex, nofollow'));
    assert.ok(!privSsr.text.includes('Secret Lab'));

    // 6. Invite userA to private circle & verify encrypted full code persists on GET
    const inv = await env.api('/api/circles/secret-lab/invites', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { maxUses: 5 },
    });
    assert.equal(inv.status, 201);
    const invList = await env.api('/api/circles/secret-lab/invites', { cookie: adminMemCookie });
    assert.equal(invList.status, 200);
    assert.equal(invList.json.invites[0].code, inv.json.invite.code);

    // Also verify admin registration invite full code persists on GET and reserved username returns username_reserved
    const regInv = await env.api('/api/admin/reg-invites', {
      method: 'POST',
      cookie: adminCookie,
      body: { maxUses: 3, note: 'Beta' },
    });
    assert.equal(regInv.status, 201);
    const regInvList = await env.api('/api/admin/reg-invites', { cookie: adminCookie });
    assert.equal(regInvList.status, 200);
    assert.equal(regInvList.json.invites[0].code, regInv.json.invite.code);
    const reservedReg = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'admin', email: 'other@example.com', password: 'Password!2026' },
    });
    assert.equal(reservedReg.status, 400);
    assert.equal(reservedReg.json.error, 'username_reserved');
    const joinPriv = await env.api('/api/circles/secret-lab/join', {
      method: 'POST',
      cookie: cookieA,
      body: { inviteCode: inv.json.invite.code },
    });
    assert.equal(joinPriv.status, 201);

    const privThread = await env.api('/api/circles/secret-lab/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Classified Quantum Blueprint',
        contentMd: 'Ping @userb about secret blueprint',
        kind: 'discussion',
      },
    });
    assert.equal(privThread.status, 201);

    // Private @mention MUST NOT notify non-member userB!
    const notifsB = await env.api('/api/notifications', { cookie: cookieB });
    assert.equal(notifsB.json.items.length, 0);

    // Search MUST NOT leak private thread to userB, but MUST return it to userA!
    const searchB = await env.api('/api/circles/search?q=Quantum', { cookie: cookieB });
    assert.equal(searchB.json.threads.length, 0);
    const searchA = await env.api('/api/circles/search?q=Quantum', { cookie: cookieA });
    assert.equal(searchA.json.threads.length, 1);

    // 7. Mute userA in secret-lab -> userA CAN still read, search & report, but CANNOT post/reply/react/upload!
    const muteA = await env.api(`/api/circles/secret-lab/members/${userA.id}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { status: 'muted', muteHours: 24, reason: 'cool down' },
    });
    assert.equal(muteA.status, 200);
    const readWhileMuted = await env.api('/api/circles/secret-lab/threads', { cookie: cookieA });
    assert.equal(readWhileMuted.status, 200);
    const searchWhileMuted = await env.api('/api/circles/search?q=Quantum', { cookie: cookieA });
    assert.equal(searchWhileMuted.json.threads.length, 1);
    const reportWhileMuted = await env.api('/api/circles/secret-lab/reports', {
      method: 'POST',
      cookie: cookieA,
      body: { targetType: 'thread', targetId: privThread.json.thread.id, reason: 'other', detail: 'checking' },
    });
    assert.equal(reportWhileMuted.status, 201);
    const postWhileMuted = await env.api('/api/circles/secret-lab/threads', {
      method: 'POST',
      cookie: cookieA,
      body: { title: 'Blocked', contentMd: 'Cannot post' },
    });
    assert.equal(postWhileMuted.status, 403);
    assert.equal(postWhileMuted.json.error, 'circle_muted');
    const reactWhileMuted = await env.api(`/api/threads/${privThread.json.thread.id}/react`, {
      method: 'POST',
      cookie: cookieA,
      body: { kind: 'insight' },
    });
    assert.equal(reactWhileMuted.status, 403);
    assert.equal(reactWhileMuted.json.error, 'circle_muted');

    // Ban userA from secret-lab -> MUST return 404 (not 403)
    const banA = await env.api(`/api/circles/secret-lab/members/${userA.id}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { status: 'banned', reason: 'violation' },
    });
    assert.equal(banA.status, 200);
    const bannedPrivRead = await env.api('/api/circles/secret-lab', { cookie: cookieA });
    assert.equal(bannedPrivRead.status, 404);

    // 8. Join public circle 'dev', test moderator hierarchy, uploads + IDOR, external img downgrade, 2-level reply skeleton & move
    await env.api('/api/circles/dev/join', { method: 'POST', cookie: cookieA });
    await env.api('/api/circles/dev/join', { method: 'POST', cookie: cookieB });
    // Promote userA to circle moderator
    const promoteA = await env.api(`/api/circles/dev/members/${userA.id}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { role: 'moderator' },
    });
    assert.equal(promoteA.status, 200);
    // Circle moderator userA CANNOT mute owner (admin)
    const adminUser = env.db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const modAttackOwner = await env.api(`/api/circles/dev/members/${adminUser.id}`, {
      method: 'PATCH',
      cookie: cookieA,
      body: { status: 'muted', muteHours: 1 },
    });
    assert.equal(modAttackOwner.status, 403);

    // Upload image as userA
    const mp = createMultipart('demo.png', 'image/png', TINY_PNG);
    const uploadA = await env.api('/api/circles/upload', {
      method: 'POST',
      cookie: cookieA,
      headers: { 'Content-Type': mp.contentType },
      rawBody: mp.body,
    });
    assert.equal(uploadA.status, 201);
    const mediaUrlA = uploadA.json.url;
    const mediaIdA = uploadA.json.mediaId;

    // SVG upload MUST be rejected
    const mpSvg = createMultipart('xss.svg', 'image/svg+xml', Buffer.from('<svg onload=alert(1)></svg>'));
    const uploadSvg = await env.api('/api/circles/upload', {
      method: 'POST',
      cookie: cookieA,
      headers: { 'Content-Type': mpSvg.contentType },
      rawBody: mpSvg.body,
    });
    assert.equal(uploadSvg.status, 400);

    // IDOR check: userB tries to attach userA's mediaUrlA -> 403 attachment_not_owned
    const idorThread = await env.api('/api/circles/dev/threads', {
      method: 'POST',
      cookie: cookieB,
      body: { title: 'Stolen Attachment', contentMd: 'Look at this', images: [mediaUrlA] },
    });
    assert.equal(idorThread.status, 403);
    assert.equal(idorThread.json.error, 'attachment_not_owned');

    // External image downgrade + article-grade Markdown parity check in renderThreadMarkdown
    const renderedMd = renderThreadMarkdown([
      '## Architecture Overview',
      '',
      'Local inline: ![ok](' + mediaUrlA + ')',
      '',
      '![Swiss Grid Blueprint](' + mediaUrlA + ')',
      '',
      '![External Tracker](https://evil.example/pixel.png)',
      '',
      '> [!NOTE]',
      '> Important engineering callout.',
      '',
      ':::details Implementation Details',
      '- [x] Task completed',
      ':::',
      '',
      '```ts title="grid.ts" {2}',
      'const cols = 12;',
      'const gap = 16;',
      '```',
      '',
      'Inline math $E = mc^2$ and footnote[^fn1].',
      '',
      '[^fn1]: Verified reference.',
      '',
      '<script>alert(1)</script>',
    ].join('\n'));
    assert.ok(renderedMd.includes(`<img src="${mediaUrlA}"`));
    assert.ok(!renderedMd.includes('<img src="https://evil.example/pixel.png"'));
    assert.ok(renderedMd.includes('https://evil.example/pixel.png'));
    assert.ok(renderedMd.includes('id="architecture-overview"'), 'heading anchors enabled for thread TOC');
    assert.ok(renderedMd.includes('<figure class="md-figure">') && renderedMd.includes('FIG.01'), 'first-party figure captions enabled');
    assert.ok(renderedMd.includes('md-callout-note'), 'callouts enabled');
    assert.ok(renderedMd.includes('<details class="md-details">'), 'details container enabled');
    assert.ok(renderedMd.includes('md-task-box'), 'task lists enabled');
    assert.ok(renderedMd.includes('data-title="grid.ts"') && renderedMd.includes('data-highlight="2"'), 'code fence title & highlight enabled');
    assert.ok(renderedMd.includes('md-math-inline'), 'math rendering enabled');
    assert.ok(renderedMd.includes('md-fn-ref') && renderedMd.includes('md-footnotes'), 'footnotes enabled');
    assert.ok(!renderedMd.includes('<script>alert(1)</script>'), 'raw HTML must remain disabled');

    // SSR studio routes (/c/:slug/new and /c/:slug/t/:id/edit): 200+noindex for public, 404+noindex for private
    const ssrNewPub = await env.api('/c/dev/new');
    assert.equal(ssrNewPub.status, 200);
    assert.ok(ssrNewPub.text.includes('noindex'));
    const ssrEditPub = await env.api('/c/dev/t/sample-id/edit');
    assert.equal(ssrEditPub.status, 200);
    assert.ok(ssrEditPub.text.includes('noindex'));
    const ssrNewPriv = await env.api('/c/secret-lab/new');
    assert.equal(ssrNewPriv.status, 404);
    assert.ok(ssrNewPriv.text.includes('noindex'));

    // Mention candidates endpoint: returns circle members on public circle, enforces 404 stealth on private circle
    const mcPub = await env.api('/api/circles/dev/mention-candidates?q=user', { cookie: cookieA });
    assert.equal(mcPub.status, 200);
    assert.ok(mcPub.json.candidates.some((c) => c.username === 'userb'));
    const mcPrivDenied = await env.api('/api/circles/secret-lab/mention-candidates?q=a', { cookie: cookieB });
    assert.equal(mcPrivDenied.status, 404);
    const mcPrivBanned = await env.api('/api/circles/secret-lab/mention-candidates', { cookie: cookieA });
    assert.equal(mcPrivBanned.status, 404);
    const mcPrivOwner = await env.api('/api/circles/secret-lab/mention-candidates', { cookie: adminMemCookie });
    assert.equal(mcPrivOwner.status, 200);
    assert.ok(mcPrivOwner.json.candidates.some((c) => c.username === 'admin'));
    assert.ok(!mcPrivOwner.json.candidates.some((c) => c.username === 'userb'), 'private circle must never leak non-members');

    // userA posts question thread with their own image
    const qThread = await env.api('/api/circles/dev/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'How to design Swiss grids?',
        contentMd: `See image ![grid](${mediaUrlA}) and ask @userb`,
        kind: 'question',
        images: [mediaUrlA],
      },
    });
    assert.equal(qThread.status, 201);
    const threadId = qThread.json.thread.id;
    assert.ok(countMediaReferences(env.db, mediaUrlA, mediaIdA) >= 1);

    // userB replies (level 1), then userA replies to userB (level 2), then userB replies to userA (auto-flattened to level 2)
    const r1 = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: cookieB,
      body: { bodyMd: 'Start with a strict 12-column grid!' },
    });
    assert.equal(r1.status, 201);
    const r2 = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: cookieA,
      body: { bodyMd: 'Great tip!', replyToId: r1.json.reply.id },
    });
    assert.equal(r2.status, 201);
    assert.equal(r2.json.reply.parentId, r1.json.reply.id);
    const r3 = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: cookieB,
      body: { bodyMd: 'Happy to help!', replyToId: r2.json.reply.id },
    });
    assert.equal(r3.status, 201);
    assert.equal(r3.json.reply.parentId, r1.json.reply.id, '3rd level must flatten to parentId');

    // Accept r1 as best answer
    const accept = await env.api(`/api/threads/${threadId}/accept-reply`, {
      method: 'POST',
      cookie: cookieA,
      body: { replyId: r1.json.reply.id },
    });
    assert.equal(accept.status, 200);
    assert.equal(accept.json.acceptedReplyId, r1.json.reply.id);

    // Delete parent r1 -> skeleton preserved, acceptedReplyId cleared, reply_count = 2
    const delR1 = await env.api(`/api/replies/${r1.json.reply.id}`, {
      method: 'DELETE',
      cookie: cookieB,
    });
    assert.equal(delR1.status, 200);
    assert.equal(delR1.json.skeletonPreserved, true);
    const afterDel = await env.api(`/api/threads/${threadId}`, { cookie: cookieA });
    assert.equal(afterDel.json.thread.acceptedReplyId, null);
    assert.equal(afterDel.json.thread.replyCount, 2);
    assert.equal(afterDel.json.replies[0].status, 'deleted');
    assert.equal(afterDel.json.replies[0].children.length, 2);

    // Cross-circle move from 'dev' -> 'design' by site admin
    const moveRes = await env.api(`/api/threads/${threadId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'move', targetCircleSlug: 'design', reason: 'Better fit' },
    });
    assert.equal(moveRes.status, 200);
    assert.equal(moveRes.json.circleSlug, 'design');
    const devAfter = await env.api('/api/circles/dev');
    const designAfter = await env.api('/api/circles/design');
    assert.equal(devAfter.json.circle.threadCount, 0);
    assert.equal(designAfter.json.circle.threadCount, 1);

    // 9. DELETE /api/admin/users/:id refuses 409 user_has_community_content for userA
    const delUserA = await env.api(`/api/admin/users/${userA.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
      body: {},
    });
    assert.equal(delUserA.status, 409);
    assert.equal(delUserA.json.error, 'user_has_community_content');

    // 10. Orphan upload cleanup (> 24h & 0 refs deleted; referenced upload preserved)
    const mpOrphan = createMultipart('orphan.png', 'image/png', TINY_PNG);
    const upOrphan = await env.api('/api/circles/upload', {
      method: 'POST',
      cookie: cookieB,
      headers: { 'Content-Type': mpOrphan.contentType },
      rawBody: mpOrphan.body,
    });
    assert.equal(upOrphan.status, 201);
    const orphanId = upOrphan.json.mediaId;
    const orphanRow = env.db.prepare('SELECT storage_key FROM media WHERE id = ?').get(orphanId);
    const oldTime = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    env.db.prepare('UPDATE media SET created_at = ? WHERE id IN (?, ?)').run(oldTime, orphanId, mediaIdA);

    cleanupCommunityState(env.db, env.uploadsDir);
    assert.equal(env.db.prepare('SELECT id FROM media WHERE id = ?').get(orphanId), undefined);
    assert.equal(existsSync(join(env.uploadsDir, orphanRow.storage_key)), false);
    assert.ok(env.db.prepare('SELECT id FROM media WHERE id = ?').get(mediaIdA), 'referenced media must survive');

    // 11. HMAC one-click notification email unsubscribe
    const unsubToken = signCircleNotifyUnsubToken(userB.id, 'test-site-secret-key-2026');
    const unsubRes = await env.api('/api/notifications/unsubscribe', {
      method: 'POST',
      body: { token: unsubToken },
    });
    assert.equal(unsubRes.status, 200);
    const prefsB = env.db.prepare('SELECT * FROM user_notification_prefs WHERE user_id = ?').get(userB.id);
    assert.equal(prefsB.email_replies, 0);
    assert.equal(prefsB.email_mentions, 0);
    assert.equal(prefsB.email_governance, 0);
  } finally {
    await env.cleanup();
  }
});

test('Authenticated blog comments & guestbook reuse signed-in identity and enforce CSRF', async () => {
  const env = await createTestEnv();
  try {
    // 1. Register a member with displayName + email
    const reg = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'commenter',
        displayName: 'Signed Commenter',
        email: 'commenter@example.com',
        password: 'Password123!',
      },
    });
    assert.equal(reg.status, 201);
    const memberCookie = reg.cookie;
    const memberId = reg.json.user.id;

    // 2. Create a published post so we can comment on it
    const adminLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.cookie;
    const postCreate = await env.api('/api/admin/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Identity Reuse Test Post',
        slug: 'identity-reuse-post',
        contentMd: 'Hello world from test post.',
        status: 'published',
        allowComments: true,
      },
    });
    assert.equal(postCreate.status, 201);

    // 3. Member submits a blog comment WITHOUT manually supplying name/email
    const commentRes = await env.api('/api/blog/posts/identity-reuse-post/comments', {
      method: 'POST',
      cookie: memberCookie,
      body: {
        body: 'Replying automatically with my logged-in profile!',
        seed: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        notifyReplies: true,
      },
    });
    assert.equal(commentRes.status, 201);
    const savedComment = env.db.prepare('SELECT * FROM comments WHERE id = ?').get(commentRes.json.id);
    assert.equal(savedComment.author_user_id, memberId);
    assert.equal(savedComment.name, 'Signed Commenter');
    assert.equal(savedComment.email, 'commenter@example.com');
    assert.equal(savedComment.notify_replies, 1);

    // 4. Staff (admin via community session) submits guestbook message without name/email -> auto-published
    const bridge = await env.api('/api/admin/profile/community-session', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    assert.equal(bridge.status, 200);
    const adminMemberCookie = bridge.cookie;

    const gbRes = await env.api('/api/guestbook/messages', {
      method: 'POST',
      cookie: adminMemberCookie,
      body: {
        body: 'Staff guestbook note using signed-in identity.',
        seed: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        requestId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      },
    });
    assert.equal(gbRes.status, 201);
    assert.equal(gbRes.json.status, 'published');
    const savedMsg = env.db.prepare('SELECT * FROM messages WHERE id = ?').get(gbRes.json.id);
    assert.equal(savedMsg.status, 'published');
    assert.ok(savedMsg.name.length > 0);

    // 5. Authenticated guestbook POST without Origin is blocked by CSRF guard
    const gbNoOrigin = await env.api('/api/guestbook/messages', {
      method: 'POST',
      cookie: memberCookie,
      origin: null,
      body: {
        body: 'Should be blocked by CSRF',
        seed: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        requestId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
      },
    });
    assert.equal(gbNoOrigin.status, 403);
    assert.equal(gbNoOrigin.json.error, 'origin_denied');
  } finally {
    await env.cleanup();
  }
});

test('Security & logic audit regressions: staff/member isolation, email uniqueness, locked post comments, circle notify & orphan replies', async () => {
  const env = await createTestEnv();
  try {
    // Login as admin
    const adminLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.cookie;
    const adminId = adminLogin.json.user.id;

    // 1. Register community member 'reguser'
    const reg = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'reguser',
        displayName: 'Community Member',
        email: 'reguser@example.com',
        password: 'Password123!',
      },
    });
    assert.equal(reg.status, 201);
    const memberCookie = reg.cookie;
    const memberId = reg.json.user.id;

    // GET /api/admin/users MUST strictly return staff only (zero role='member' leakage)
    const staffList = await env.api('/api/admin/users', { cookie: adminCookie });
    assert.equal(staffList.status, 200);
    assert.ok(staffList.json.users.every((u) => ['admin', 'editor', 'moderator'].includes(u.role)));
    assert.ok(!staffList.json.users.some((u) => u.id === memberId));

    // POST /api/admin/users rejects role='member' and rejects duplicate email
    const badRole = await env.api('/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: { username: 'fakemem', displayName: 'Fake', role: 'member', password: 'Password123!' },
    });
    assert.equal(badRole.status, 400);

    const dupEmailStaff = await env.api('/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        username: 'eddup',
        displayName: 'Editor Dup',
        email: 'reguser@example.com',
        role: 'editor',
        password: 'Password123!',
      },
    });
    assert.equal(dupEmailStaff.status, 409);
    assert.equal(dupEmailStaff.json.error, 'email_taken');

    // PATCH /api/admin/profile rejects taking another user's email
    const dupProfileEmail = await env.api('/api/admin/profile', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { email: 'reguser@example.com' },
    });
    assert.equal(dupProfileEmail.status, 409);
    assert.equal(dupProfileEmail.json.error, 'email_taken');

    // PATCH /api/admin/users/:memberId rejected with use_members_endpoint
    const patchMemberViaStaff = await env.api(`/api/admin/users/${memberId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { role: 'admin' },
    });
    assert.equal(patchMemberViaStaff.status, 400);
    assert.equal(patchMemberViaStaff.json.error, 'use_members_endpoint');

    // Create an editor and a second admin to verify cannot_disable_self and role-change session revocation
    const edCreate = await env.api('/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        username: 'edstaff',
        displayName: 'Editor Staff',
        email: 'edstaff@example.com',
        role: 'editor',
        password: 'Password123!',
      },
    });
    assert.equal(edCreate.status, 201);
    const edId = edCreate.json.user.id;

    const admin2Create = await env.api('/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        username: 'admin2',
        displayName: 'Second Admin',
        role: 'admin',
        password: 'Password123!',
      },
    });
    assert.equal(admin2Create.status, 201);

    // Admin CANNOT disable themselves even when another admin exists
    const disableSelf = await env.api(`/api/admin/users/${adminId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'disabled' },
    });
    assert.equal(disableSelf.status, 409);
    assert.equal(disableSelf.json.error, 'cannot_disable_self');

    // Role change on staff immediately invalidates their existing admin sessions
    const edLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'edstaff', password: 'Password123!' },
    });
    assert.equal(edLogin.status, 200);
    const edCookie = edLogin.cookie;
    const roleChange = await env.api(`/api/admin/users/${edId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { role: 'moderator' },
    });
    assert.equal(roleChange.status, 200);
    const edSessAfter = await env.api('/api/admin/session', { cookie: edCookie });
    assert.equal(edSessAfter.json.authenticated, false);

    // Moving active member back to pending_approval immediately revokes member session
    const movePending = await env.api(`/api/admin/members/${memberId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'pending_approval' },
    });
    assert.equal(movePending.status, 200);
    const memSessAfter = await env.api('/api/auth/session', { cookie: memberCookie });
    assert.equal(memSessAfter.json.authenticated, false);
    // Restore member to active and re-login for remaining checks
    await env.api(`/api/admin/members/${memberId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'active' },
    });
    const memberReLogin = await env.api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'reguser', password: 'Password123!' },
    });
    const activeMemberCookie = memberReLogin.cookie;

    // 2. Password-protected post blocks comments/likes/reactions until unlocked & never leaks on public profiles
    const secretPost = await env.api('/api/admin/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Secret Vault Article',
        slug: 'secret-vault-article',
        contentMd: 'Top secret body.',
        status: 'published',
        allowComments: true,
        accessPassword: 'VaultPass!99',
      },
    });
    assert.equal(secretPost.status, 201);

    assert.equal((await env.api('/api/blog/posts/secret-vault-article/comments')).status, 403);
    assert.equal(
      (
        await env.api('/api/blog/posts/secret-vault-article/comments', {
          method: 'POST',
          cookie: activeMemberCookie,
          body: {
            body: 'Should not post without unlock',
            seed: '12121212-1212-4121-8121-121212121212',
            requestId: '13131313-1313-4131-8131-131313131313',
          },
        })
      ).status,
      403,
    );
    assert.equal(
      (await env.api('/api/blog/posts/secret-vault-article/like', { method: 'POST' })).status,
      403,
    );

    // Unlock and submit a published comment as member
    const unlock = await env.api('/api/blog/posts/secret-vault-article/unlock', {
      method: 'POST',
      body: { password: 'VaultPass!99' },
    });
    assert.equal(unlock.status, 200);
    const unlockTok = unlock.json.unlockToken;

    const postUnlockedComment = await env.api('/api/blog/posts/secret-vault-article/comments', {
      method: 'POST',
      cookie: activeMemberCookie,
      headers: { 'X-Post-Unlock': unlockTok },
      body: {
        body: 'Secret discussion inside unlocked vault!',
        seed: '14141414-1414-4141-8141-141414141414',
        requestId: '15151515-1515-4151-8151-151515151515',
      },
    });
    assert.equal(postUnlockedComment.status, 201);
    if (postUnlockedComment.json.status !== 'published') {
      await env.api(`/api/admin/comments/${postUnlockedComment.json.id}`, {
        method: 'PATCH',
        cookie: adminCookie,
        body: { status: 'published' },
      });
    }
    const unlockedComments = await env.api('/api/blog/posts/secret-vault-article/comments', {
      headers: { 'X-Post-Unlock': unlockTok },
    });
    assert.equal(unlockedComments.status, 200);
    assert.equal(unlockedComments.json.total, 1);

    // Public member profile MUST NOT leak comments from password-protected posts
    const pubMemProfile = await env.api('/api/blog/users/reguser');
    assert.equal(pubMemProfile.status, 200);
    assert.equal(pubMemProfile.json.profile.comments.length, 0);
    assert.equal(pubMemProfile.json.profile.stats.commentCount, 0);

    // 3. Editor (without comments:moderate) cannot reply to a pending comment to create an orphan published reply
    await env.api(`/api/admin/users/${edId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { role: 'editor' },
    });
    const edReLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'edstaff', password: 'Password123!' },
    });
    const edFreshCookie = edReLogin.cookie;
    const pubPost = await env.api('/api/admin/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Pending Comment Guard Post',
        slug: 'pending-comment-guard',
        contentMd: 'Normal post.',
        status: 'published',
        allowComments: true,
      },
    });
    assert.equal(pubPost.status, 201);
    const pendingGuestComment = await env.api('/api/blog/posts/pending-comment-guard/comments', {
      method: 'POST',
      body: {
        name: 'Waiting Guest',
        body: 'Pending moderation comment',
        seed: '16161616-1616-4161-8161-161616161616',
        requestId: '17171717-1717-4171-8171-171717171717',
      },
    });
    assert.equal(pendingGuestComment.status, 201);
    assert.equal(pendingGuestComment.json.status, 'pending');
    const orphanReplyAttempt = await env.api(`/api/admin/comments/${pendingGuestComment.json.id}/reply`, {
      method: 'POST',
      cookie: edFreshCookie,
      body: { body: 'Editor attempting orphan reply' },
    });
    assert.equal(orphanReplyAttempt.status, 409);
    assert.equal(orphanReplyAttempt.json.error, 'comment_not_published');

    // 4. Circle notifications: private circle NEVER notifies non-member editor; public circle NEVER notifies banned user
    const bridgeAdmin = await env.api('/api/admin/profile/community-session', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    const adminMemCookie = bridgeAdmin.cookie;
    const privCircle = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'vault-circle', name: 'Vault Circle', visibility: 'private', joinMode: 'invite_only' },
    });
    assert.equal(privCircle.status, 201);
    const privThread = await env.api('/api/circles/vault-circle/threads', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { title: 'Private Secret Plan', kind: 'discussion', contentMd: 'Hello @edstaff and @reguser' },
    });
    assert.equal(privThread.status, 201);
    const edNotifs = env.db
      .prepare("SELECT COUNT(*) AS c FROM user_notifications WHERE recipient_id = ? AND type = 'mention'")
      .get(edId).c;
    assert.equal(edNotifs, 0, 'Non-member editor MUST NOT receive private circle mention notification');

    const pubCircle = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'open-plaza', name: 'Open Plaza', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(pubCircle.status, 201);
    await env.api('/api/circles/open-plaza/join', { method: 'POST', cookie: activeMemberCookie, body: {} });
    await env.api(`/api/circles/open-plaza/members/${memberId}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { status: 'banned', reason: 'test ban' },
    });
    const countBeforeMention = env.db
      .prepare("SELECT COUNT(*) AS c FROM user_notifications WHERE recipient_id = ? AND type = 'mention'")
      .get(memberId).c;
    await env.api('/api/circles/open-plaza/threads', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { title: 'Public Mention Test', kind: 'discussion', contentMd: 'Ping @reguser after ban' },
    });
    const countAfterMention = env.db
      .prepare("SELECT COUNT(*) AS c FROM user_notifications WHERE recipient_id = ? AND type = 'mention'")
      .get(memberId).c;
    assert.equal(countAfterMention, countBeforeMention, 'Banned member MUST NOT receive circle mention notification');
  } finally {
    await env.cleanup();
  }
});

test('Live DB-verified @mention hydration styles real active users and leaves unknown/code/email tokens intact', async () => {
  const env = await createTestEnv();
  try {
    const adminLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.cookie;

    // Register an active member kai_zhang and a disabled user ghost_off
    const regKai = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'kai_zhang',
        displayName: 'Kai Zhang',
        email: 'kai@example.com',
        password: 'Password123!',
      },
    });
    assert.equal(regKai.status, 201);

    const regOff = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'ghost_off',
        displayName: 'Ghost Off',
        email: 'ghost@example.com',
        password: 'Password123!',
      },
    });
    assert.equal(regOff.status, 201);
    env.db.prepare("UPDATE users SET status = 'disabled' WHERE username = 'ghost_off'").run();

    // Bridge community session & create public circle + thread with tricky mention cases
    const bridge = await env.api('/api/admin/profile/community-session', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    const adminMemCookie = bridge.cookie;

    await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'mentions', name: 'Mention Lab', visibility: 'public', joinMode: 'open' },
    });

    const bodyMd = [
      '请@kai_zhang 核对清单，抄送（@admin）。',
      '不存在的 @nobody_here 和停用账号 @ghost_off 与注解 @Override 必须保持纯文本。',
      '行内代码 `@kai_zhang`、邮箱 hi@kai_zhang.com、以及 [外链 @kai_zhang](https://example.com) 均不转换。',
      '```txt',
      '@kai_zhang @admin',
      '```',
    ].join('\n\n');

    const createdThread = await env.api('/api/circles/mentions/threads', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { title: '提及渲染边界测试', kind: 'discussion', contentMd: bodyMd },
    });
    assert.equal(createdThread.status, 201);
    const threadId = createdThread.json.thread.id;

    // Also add a reply mentioning @kai_zhang and @nobody_here
    const createdReply = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { bodyMd: '回复:@kai_zhang 收到，忽略 @nobody_here' },
    });
    assert.equal(createdReply.status, 201);

    const threadDetail = await env.api(`/api/threads/${threadId}`, { cookie: adminMemCookie });
    assert.equal(threadDetail.status, 200);
    const thHtml = threadDetail.json.thread.contentHtml;
    const repHtml = threadDetail.json.replies[0].bodyHtml;

    // Resolved real active users get distinct classes, links & hover-card data attributes
    assert.match(
      thHtml,
      /<a href="\/u\/kai_zhang" class="md-mention md-mention-member" data-mention-handle="kai_zhang" data-mention-kind="member" data-mention-name="Kai Zhang"/,
    );
    assert.match(
      thHtml,
      /<a href="\/authors\/admin" class="md-mention md-mention-author" data-mention-handle="admin" data-mention-kind="author"/,
    );
    // Unresolved, disabled, and annotation tokens stay plain text (no md-mention wrapper)
    assert.ok(!thHtml.includes('data-mention-handle="nobody_here"'));
    assert.ok(!thHtml.includes('data-mention-handle="ghost_off"'));
    assert.ok(!thHtml.includes('data-mention-handle="override"'));
    assert.ok(thHtml.includes('@nobody_here'));
    assert.ok(thHtml.includes('@ghost_off'));
    assert.ok(thHtml.includes('@Override'));
    // Inline code, fenced code, email, and link text remain untouched
    assert.ok(thHtml.includes('<code>@kai_zhang</code>'));
    assert.ok(!thHtml.includes('hi<a href="/u/kai_zhang"'));
    assert.ok(thHtml.includes('外链 @kai_zhang</a>'));
    assert.ok(thHtml.includes('@kai_zhang @admin'));
    assert.equal((thHtml.match(/data-mention-handle="kai_zhang"/g) || []).length, 1);
    assert.equal((thHtml.match(/data-mention-handle="admin"/g) || []).length, 1);

    // Reply body also hydrates cleanly (including CJK colon prefix without space)
    assert.ok(repHtml.includes('data-mention-handle="kai_zhang"'));
    assert.ok(!repHtml.includes('data-mention-handle="nobody_here"'));

    // Blog post + blog comment also hydrate @mentions cleanly
    const postCreate = await env.api('/api/admin/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: '文章正文提及测试',
        slug: 'mention-post-test',
        contentMd: '感谢 @kai_zhang 与 @admin 的评审，未知的 @not_a_user 保持原文。',
        status: 'published',
        allowComments: true,
      },
    });
    assert.equal(postCreate.status, 201);
    const postGet = await env.api('/api/blog/posts/mention-post-test');
    assert.equal(postGet.status, 200);
    assert.ok(postGet.json.post.contentHtml.includes('data-mention-handle="kai_zhang"'));
    assert.ok(postGet.json.post.contentHtml.includes('data-mention-handle="admin"'));
    assert.ok(!postGet.json.post.contentHtml.includes('data-mention-handle="not_a_user"'));

    const commentPost = await env.api('/api/blog/posts/mention-post-test/comments', {
      method: 'POST',
      cookie: adminMemCookie,
      body: {
        body: '评论里艾特 @kai_zhang 与 @fake_handle',
        seed: '22222222-2222-4222-8222-222222222222',
        requestId: '11111111-1111-4111-8111-111111111111',
      },
    });
    assert.equal(commentPost.status, 201);
    const commentsGet = await env.api('/api/blog/posts/mention-post-test/comments');
    assert.equal(commentsGet.status, 200);
    const cHtml = commentsGet.json.comments[0].bodyHtml;
    assert.ok(cHtml.includes('data-mention-handle="kai_zhang"'));
    assert.ok(!cHtml.includes('data-mention-handle="fake_handle"'));
  } finally {
    await env.cleanup();
  }
});

test('Notifications auto-clear on thread/circle/mod view & moderation resolution, plus delete/clearRead & admin failed job cleanup', async () => {
  const env = await createTestEnv();
  try {
    const adminLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.cookie;
    const bridge = await env.api('/api/admin/profile/community-session', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    const adminMemCookie = bridge.cookie;

    // Register two active members: modA (circle owner) and userB (member)
    const regA = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'mod_alpha', displayName: 'Mod Alpha', email: 'mod.alpha@example.com', password: 'StrongPassword#123' },
    });
    assert.equal(regA.status, 201);
    const cookieA = regA.cookie;
    const userAId = regA.json.user.id;

    const regB = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'member_beta', displayName: 'Member Beta', email: 'member.beta@example.com', password: 'StrongPassword#123' },
    });
    assert.equal(regB.status, 201);
    const cookieB = regB.cookie;

    // Admin creates an approval-mode circle and sets modA as moderator
    const circleRes = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'notify-lab', name: 'Notify Lab', visibility: 'public', joinMode: 'approval' },
    });
    assert.equal(circleRes.status, 201);
    const circleId = circleRes.json.circle.id;
    // Clear any bootstrap achievement medal notifications before asserting join-request inbox counts
    await env.api('/api/notifications/read', { method: 'POST', cookie: adminMemCookie, body: { all: true } });

    // Add modA directly as moderator via admin join/approve flow
    const reqA = await env.api('/api/circles/notify-lab/join', {
      method: 'POST',
      cookie: cookieA,
      body: { message: 'Join as mod' },
    });
    assert.equal(reqA.status, 202);
    // Admin gets new_join_request notification with ?tab=requests link
    const adminNotifs1 = await env.api('/api/notifications', { cookie: adminMemCookie });
    assert.equal(adminNotifs1.json.unreadCount, 1);
    assert.equal(adminNotifs1.json.unreadByCircle[circleId], 1);
    assert.ok(adminNotifs1.json.items[0].linkUrl.includes('?tab=requests'));

    // Viewing circle home page does NOT prematurely clear moderator new_join_request alert
    const circleViewBefore = await env.api('/api/circles/notify-lab', { cookie: adminMemCookie });
    assert.equal(circleViewBefore.status, 200);
    assert.equal(circleViewBefore.json.modPending.requests, 1);
    const unreadStill1 = await env.api('/api/notifications/unread-count', { cookie: adminMemCookie });
    assert.equal(unreadStill1.json.unreadCount, 1);

    // Viewing /requests queue auto-clears admin's new_join_request notification
    const reqList = await env.api('/api/circles/notify-lab/requests?status=pending', { cookie: adminMemCookie });
    assert.equal(reqList.status, 200);
    assert.equal(reqList.json.clearedNotifications, 1);
    const unreadAfterQueue = await env.api('/api/notifications/unread-count', { cookie: adminMemCookie });
    assert.equal(unreadAfterQueue.json.unreadCount, 0);

    // Approve modA and promote to moderator -> modA gets join_approved + circle_role_changed
    const approveA = await env.api(`/api/circles/notify-lab/requests/${reqA.json.requestId}/approve`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: {},
    });
    assert.equal(approveA.status, 200);
    const promoteA = await env.api(`/api/circles/notify-lab/members/${userAId}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { role: 'moderator' },
    });
    assert.equal(promoteA.status, 200);
    const unreadA1 = await env.api('/api/notifications/unread-count', { cookie: cookieA });
    assert.equal(unreadA1.json.unreadCount, 2);
    assert.equal(unreadA1.json.unreadByCircle[circleId], 2);

    // modA opens the circle page -> circle-level join_approved & circle_role_changed auto-clear!
    const viewCircleA = await env.api('/api/circles/notify-lab', { cookie: cookieA });
    assert.equal(viewCircleA.status, 200);
    assert.equal(viewCircleA.json.clearedNotifications, 2);
    const unreadA2 = await env.api('/api/notifications/unread-count', { cookie: cookieA });
    assert.equal(unreadA2.json.unreadCount, 0);

    // userB applies to join -> both admin and modA get new_join_request; admin approves -> BOTH moderators' stale alerts clear!
    const reqB = await env.api('/api/circles/notify-lab/join', {
      method: 'POST',
      cookie: cookieB,
      body: { message: 'Please approve beta' },
    });
    assert.equal(reqB.status, 202);
    assert.equal((await env.api('/api/notifications/unread-count', { cookie: cookieA })).json.unreadCount, 1);
    assert.equal((await env.api('/api/notifications/unread-count', { cookie: adminMemCookie })).json.unreadCount, 1);

    const approveB = await env.api(`/api/circles/notify-lab/requests/${reqB.json.requestId}/approve`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: {},
    });
    assert.equal(approveB.status, 200);
    // Queue is now empty -> both admin AND modA have their stale new_join_request cleared
    assert.equal((await env.api('/api/notifications/unread-count', { cookie: adminMemCookie })).json.unreadCount, 0);
    assert.equal((await env.api('/api/notifications/unread-count', { cookie: cookieA })).json.unreadCount, 0);

    // modA posts a thread, userB replies twice (thread_reply + mention) -> modA views the thread -> all thread notifications clear!
    const thRes = await env.api('/api/circles/notify-lab/threads', {
      method: 'POST',
      cookie: cookieA,
      body: { title: 'Notification Thread', contentMd: 'Testing thread auto-read', kind: 'discussion' },
    });
    assert.equal(thRes.status, 201);
    const threadId = thRes.json.thread.id;

    const rep1 = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: cookieB,
      body: { bodyMd: 'First reply to @mod_alpha' },
    });
    assert.equal(rep1.status, 201);
    const rep2 = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: cookieB,
      body: { bodyMd: 'Second reply!' },
    });
    assert.equal(rep2.status, 201);
    const unreadABeforeThread = await env.api('/api/notifications/unread-count', { cookie: cookieA });
    assert.equal(unreadABeforeThread.json.unreadCount, 2);

    // Viewing circle page does NOT clear thread reply notifications
    await env.api('/api/circles/notify-lab', { cookie: cookieA });
    assert.equal((await env.api('/api/notifications/unread-count', { cookie: cookieA })).json.unreadCount, 2);

    // Viewing the thread itself auto-clears ALL unread notifications for that thread
    const threadView = await env.api(`/api/threads/${threadId}`, { cookie: cookieA });
    assert.equal(threadView.status, 200);
    assert.equal(threadView.json.clearedNotifications, 2);
    assert.equal((await env.api('/api/notifications/unread-count', { cookie: cookieA })).json.unreadCount, 0);

    // userB reports the thread -> both admin & modA get new_report (?tab=reports); admin resolves in /admin -> clears both!
    const repSubmit = await env.api('/api/circles/notify-lab/reports', {
      method: 'POST',
      cookie: cookieB,
      body: { targetType: 'thread', targetId: threadId, reason: 'offtopic', detail: 'Check this' },
    });
    assert.equal(repSubmit.status, 201);
    const modANotifs = await env.api('/api/notifications?unread=1', { cookie: cookieA });
    assert.equal(modANotifs.json.unreadCount, 1);
    assert.ok(modANotifs.json.items[0].linkUrl.includes('?tab=reports'));

    const adminResolve = await env.api(`/api/admin/circles/reports/${repSubmit.json.reportId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'resolved', resolutionNote: 'Handled' },
    });
    assert.equal(adminResolve.status, 200);
    assert.equal((await env.api('/api/notifications/unread-count', { cookie: cookieA })).json.unreadCount, 0);
    assert.equal((await env.api('/api/notifications/unread-count', { cookie: adminMemCookie })).json.unreadCount, 0);

    // Clear read notifications via DELETE /api/notifications
    const listBeforeClear = await env.api('/api/notifications', { cookie: cookieA });
    assert.ok(listBeforeClear.json.items.length > 0);
    const firstId = listBeforeClear.json.items[0].id;
    const delOne = await env.api(`/api/notifications/${firstId}`, { method: 'DELETE', cookie: cookieA });
    assert.equal(delOne.status, 200);
    assert.equal(delOne.json.deleted, 1);

    const clearRead = await env.api('/api/notifications', {
      method: 'DELETE',
      cookie: cookieA,
      body: { clearRead: true },
    });
    assert.equal(clearRead.status, 200);
    assert.equal(clearRead.json.totalCount, 0);

    // Admin failed notification job dismissal & bulk clear
    env.db
      .prepare(
        `INSERT INTO notification_jobs (id, channel, event_type, recipient, subject, payload_json, status, attempts, max_attempts, last_error, next_retry_at, created_at)
         VALUES ('job-fail-1', 'email', 'test', 'a@b.com', 's1', '{}', 'failed', 4, 4, 'tls err', 0, ?),
                ('job-fail-2', 'email', 'test', 'a@b.com', 's2', '{}', 'failed', 4, 4, 'tls err', 0, ?)`,
      )
      .run(new Date().toISOString(), new Date().toISOString());
    const delJob1 = await env.api('/api/admin/notifications/job-fail-1', { method: 'DELETE', cookie: adminCookie });
    assert.equal(delJob1.status, 200);
    assert.equal(delJob1.json.deleted, 1);
    const clearFailed = await env.api('/api/admin/notifications/clear-failed', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    assert.equal(clearFailed.status, 200);
    assert.equal(clearFailed.json.deleted, 1);
    const dashAfter = await env.api('/api/admin/dashboard', { cookie: adminCookie });
    assert.equal(dashAfter.json.failedNotifications, 0);
  } finally {
    await env.cleanup();
  }
});

test('Structured thread types (poll, resource, event, debate): full flows, redaction, edit lock, capacity & permissions', async () => {
  const env = await createTestEnv();
  try {
    const adminLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.cookie;
    const bridge = await env.api('/api/admin/profile/community-session', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    const adminMemCookie = bridge.cookie;

    const regA = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'voter_alpha',
        displayName: 'Alpha Voter',
        email: 'voter.alpha@example.com',
        password: 'StrongPassword#123',
      },
    });
    assert.equal(regA.status, 201);
    const cookieA = regA.cookie;

    const regB = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'voter_beta',
        displayName: 'Beta Voter',
        email: 'voter.beta@example.com',
        password: 'StrongPassword#123',
      },
    });
    assert.equal(regB.status, 201);
    const cookieB = regB.cookie;

    const regMuted = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'muted_gamma',
        displayName: 'Gamma Muted',
        email: 'muted.gamma@example.com',
        password: 'StrongPassword#123',
      },
    });
    assert.equal(regMuted.status, 201);
    const cookieMuted = regMuted.cookie;
    const userMuted = regMuted.json.user;

    // Enable blocked word for widget text filter verification
    const wordRes = await env.api('/api/guestbook/admin/words', {
      method: 'POST',
      cookie: adminCookie,
      body: { text: 'badwidgetword' },
    });
    assert.equal(wordRes.status, 201);

    // Create public circle + private circle
    const pubCircle = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: {
        slug: 'widgets-hub',
        name: 'Widgets Hub',
        visibility: 'public',
        joinMode: 'open',
      },
    });
    assert.equal(pubCircle.status, 201);

    const privCircle = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: {
        slug: 'widgets-secret',
        name: 'Widgets Secret',
        visibility: 'private',
        joinMode: 'invite_only',
      },
    });
    assert.equal(privCircle.status, 201);

    await env.api('/api/circles/widgets-hub/join', { method: 'POST', cookie: cookieA, body: {} });
    await env.api('/api/circles/widgets-hub/join', { method: 'POST', cookie: cookieB, body: {} });
    await env.api('/api/circles/widgets-hub/join', { method: 'POST', cookie: cookieMuted, body: {} });

    // Mute userMuted in widgets-hub
    const muteRes = await env.api(`/api/circles/widgets-hub/members/${userMuted.id}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { status: 'muted', muteHours: 24, reason: 'spam' },
    });
    assert.equal(muteRes.status, 200);

    // ── 0. Verify Migration 11 integrity & FTS5 on existing threads ──
    const legacyThread = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: { title: 'Legacy FTS Check', contentMd: 'UniqueFtsTokenAlpha', kind: 'discussion' },
    });
    assert.equal(legacyThread.status, 201);
    assert.deepEqual(env.db.prepare('PRAGMA foreign_key_check').all(), []);
    const ftsHit = await env.api('/api/circles/search?q=UniqueFtsTokenAlpha');
    assert.equal(ftsHit.status, 200);
    assert.equal(ftsHit.json.threads.length, 1);

    // ── 1. POLL: create, word filter, redaction, multi-choice, change vote, edit protection, early close & lock ──
    const blockedPoll = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Clean Title Poll',
        contentMd: '',
        kind: 'poll',
        poll: { options: ['Good Option', 'Has badwidgetword inside'] },
      },
    });
    assert.equal(blockedPoll.status, 400);
    assert.equal(blockedPoll.json.error, 'content_blocked');

    const pollCreate = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Weekly Meetup Theme',
        contentMd: 'Pick up to 2 topics for Friday.',
        kind: 'poll',
        poll: {
          options: ['Swiss Grid Design', 'SQLite Internals', 'Edge Caching'],
          multiSelect: true,
          maxChoices: 2,
          allowChangeVote: true,
          hideResultsBeforeVote: true,
          anonymous: false,
        },
      },
    });
    assert.equal(pollCreate.status, 201);
    const pollThreadId = pollCreate.json.thread.id;
    const pollOpts = pollCreate.json.thread.poll.options;
    assert.equal(pollOpts.length, 3);
    // Author sees live results even when hideResultsBeforeVote is true
    assert.equal(pollCreate.json.thread.poll.resultsHidden, false);

    // Guest & non-voter B MUST see redacted results (voteCount === null, percent === null)
    const guestPollView = await env.api(`/api/threads/${pollThreadId}`);
    assert.equal(guestPollView.status, 200);
    assert.equal(guestPollView.json.thread.poll.resultsHidden, true);
    assert.equal(guestPollView.json.thread.poll.totalVotes, null);
    assert.ok(guestPollView.json.thread.poll.options.every((o) => o.voteCount === null && o.percent === null));

    const bBeforeVote = await env.api(`/api/threads/${pollThreadId}`, { cookie: cookieB });
    assert.equal(bBeforeVote.json.thread.poll.resultsHidden, true);
    assert.equal(bBeforeVote.json.thread.poll.options[0].voteCount, null);

    // Muted member cannot vote
    const mutedVote = await env.api(`/api/threads/${pollThreadId}/poll/vote`, {
      method: 'POST',
      cookie: cookieMuted,
      body: { optionIds: [pollOpts[0].id] },
    });
    assert.equal(mutedVote.status, 403);
    assert.equal(mutedVote.json.error, 'circle_muted');

    // Exceeding maxChoices (3 > 2) rejected
    const tooManyChoices = await env.api(`/api/threads/${pollThreadId}/poll/vote`, {
      method: 'POST',
      cookie: cookieB,
      body: { optionIds: [pollOpts[0].id, pollOpts[1].id, pollOpts[2].id] },
    });
    assert.equal(tooManyChoices.status, 400);
    assert.equal(tooManyChoices.json.error, 'poll_max_choices_exceeded');

    // User B casts 2 votes -> results immediately unredacted & voter list visible
    const bVote = await env.api(`/api/threads/${pollThreadId}/poll/vote`, {
      method: 'POST',
      cookie: cookieB,
      body: { optionIds: [pollOpts[0].id, pollOpts[1].id] },
    });
    assert.equal(bVote.status, 200);
    assert.equal(bVote.json.poll.resultsHidden, false);
    assert.equal(bVote.json.poll.totalVoters, 1);
    assert.equal(bVote.json.poll.totalVotes, 2);
    assert.equal(bVote.json.poll.recentVoters.length, 1);
    assert.equal(bVote.json.poll.recentVoters[0].username, 'voter_beta');

    // User B changes vote (allowChangeVote: true)
    const bChangeVote = await env.api(`/api/threads/${pollThreadId}/poll/vote`, {
      method: 'POST',
      cookie: cookieB,
      body: { optionIds: [pollOpts[0].id] },
    });
    assert.equal(bChangeVote.status, 200);
    assert.equal(bChangeVote.json.poll.totalVotes, 1);
    assert.deepEqual(bChangeVote.json.poll.myOptionIds, [pollOpts[0].id]);

    // Edit protection after votes exist:
    // 1) Changing kind away from poll -> 409
    const badKindEdit = await env.api(`/api/threads/${pollThreadId}`, {
      method: 'PATCH',
      cookie: cookieA,
      body: { kind: 'discussion' },
    });
    assert.equal(badKindEdit.status, 409);
    assert.equal(badKindEdit.json.error, 'poll_locked_after_votes');

    // 2) Flipping multiSelect -> 409
    const badRuleEdit = await env.api(`/api/threads/${pollThreadId}`, {
      method: 'PATCH',
      cookie: cookieA,
      body: {
        poll: {
          options: pollOpts.map((o) => ({ id: o.id, label: o.label })),
          multiSelect: false,
          maxChoices: 1,
        },
      },
    });
    assert.equal(badRuleEdit.status, 409);
    assert.equal(badRuleEdit.json.error, 'poll_structure_locked');

    // 3) Deleting voted option 0 -> 409
    const badOptDelete = await env.api(`/api/threads/${pollThreadId}`, {
      method: 'PATCH',
      cookie: cookieA,
      body: {
        poll: {
          options: [
            { id: pollOpts[1].id, label: pollOpts[1].label },
            { id: pollOpts[2].id, label: pollOpts[2].label },
          ],
          multiSelect: true,
          maxChoices: 2,
          allowChangeVote: true,
          hideResultsBeforeVote: true,
          anonymous: false,
        },
      },
    });
    assert.equal(badOptDelete.status, 409);
    assert.equal(badOptDelete.json.error, 'poll_option_locked_after_votes');

    // 4) Adding a 4th option & updating title while preserving voted option -> 200
    const safePollEdit = await env.api(`/api/threads/${pollThreadId}`, {
      method: 'PATCH',
      cookie: cookieA,
      body: {
        title: 'Weekly Meetup Theme (Updated)',
        poll: {
          options: [...pollOpts.map((o) => ({ id: o.id, label: o.label })), { label: 'SVG Architecture' }],
          multiSelect: true,
          maxChoices: 2,
          allowChangeVote: true,
          hideResultsBeforeVote: true,
          anonymous: false,
        },
      },
    });
    assert.equal(safePollEdit.status, 200);
    assert.equal(safePollEdit.json.thread.poll.options.length, 4);
    assert.equal(safePollEdit.json.thread.poll.options[0].voteCount, 1);

    // Non-author non-mod cannot close poll
    const bClose = await env.api(`/api/threads/${pollThreadId}/poll/close`, {
      method: 'POST',
      cookie: cookieB,
      body: {},
    });
    assert.equal(bClose.status, 403);

    // Author closes poll early -> results become public to guests & further votes blocked
    const aClose = await env.api(`/api/threads/${pollThreadId}/poll/close`, {
      method: 'POST',
      cookie: cookieA,
      body: {},
    });
    assert.equal(aClose.status, 200);
    assert.equal(aClose.json.poll.isClosed, true);

    const guestAfterClose = await env.api(`/api/threads/${pollThreadId}`);
    assert.equal(guestAfterClose.json.thread.poll.resultsHidden, false);
    assert.equal(guestAfterClose.json.thread.poll.options[0].voteCount, 1);

    const voteAfterClose = await env.api(`/api/threads/${pollThreadId}/poll/vote`, {
      method: 'POST',
      cookie: cookieA,
      body: { optionIds: [pollOpts[1].id] },
    });
    assert.equal(voteAfterClose.status, 409);
    assert.equal(voteAfterClose.json.error, 'poll_closed');

    // Single-choice, anonymous, no-change poll
    const anonPoll = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Anonymous Final Vote',
        contentMd: '',
        kind: 'poll',
        poll: {
          options: ['Yes', 'No'],
          multiSelect: false,
          allowChangeVote: false,
          anonymous: true,
        },
      },
    });
    assert.equal(anonPoll.status, 201);
    const anonId = anonPoll.json.thread.id;
    const anonOpts = anonPoll.json.thread.poll.options;
    const multiOnSingle = await env.api(`/api/threads/${anonId}/poll/vote`, {
      method: 'POST',
      cookie: cookieB,
      body: { optionIds: [anonOpts[0].id, anonOpts[1].id] },
    });
    assert.equal(multiOnSingle.status, 400);
    assert.equal(multiOnSingle.json.error, 'poll_single_choice_only');

    const firstFinal = await env.api(`/api/threads/${anonId}/poll/vote`, {
      method: 'POST',
      cookie: cookieB,
      body: { optionIds: [anonOpts[0].id] },
    });
    assert.equal(firstFinal.status, 200);
    assert.deepEqual(firstFinal.json.poll.recentVoters, []);

    const secondFinal = await env.api(`/api/threads/${anonId}/poll/vote`, {
      method: 'POST',
      cookie: cookieB,
      body: { optionIds: [anonOpts[1].id] },
    });
    assert.equal(secondFinal.status, 409);
    assert.equal(secondFinal.json.error, 'poll_change_not_allowed');

    // Lock thread -> blocks voting even on open poll
    await env.api(`/api/threads/${anonId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'lock' },
    });
    const voteLocked = await env.api(`/api/threads/${anonId}/poll/vote`, {
      method: 'POST',
      cookie: cookieA,
      body: { optionIds: [anonOpts[0].id] },
    });
    assert.equal(voteLocked.status, 403);
    assert.equal(voteLocked.json.error, 'thread_locked');

    // ── 2. RESOURCE: safeUrl guard & structured persistence ──
    const xssRes = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Bad URL Resource',
        contentMd: '',
        kind: 'resource',
        resource: { url: 'javascript:alert(1)', category: 'tool', pricing: 'free' },
      },
    });
    assert.equal(xssRes.status, 400);

    const goodRes = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Shanse Swiss Icon Spec',
        contentMd: 'Clean geometric vector kit.',
        kind: 'resource',
        resource: {
          url: 'https://www.github.com/shanse/swiss-kit',
          category: 'opensource',
          pricing: 'opensource',
          platform: 'Web / Figma',
          version: 'v1.2.0',
        },
      },
    });
    assert.equal(goodRes.status, 201);
    assert.equal(goodRes.json.thread.resource.host, 'github.com');
    assert.equal(goodRes.json.thread.resource.version, 'v1.2.0');

    // ── 3. EVENT: schedule validation, atomic capacity guard, interested fallback & cancel ──
    const futureStart = new Date(Date.now() + 7 * 86400_000).toISOString();
    const futureEnd = new Date(Date.now() + 7 * 86400_000 + 7200_000).toISOString();
    const badEventOrder = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Bad Event Dates',
        contentMd: '',
        kind: 'event',
        event: { startsAt: futureEnd, endsAt: futureStart, mode: 'online' },
      },
    });
    assert.equal(badEventOrder.status, 400);
    assert.equal(badEventOrder.json.error, 'event_ends_before_start');

    const evRes = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Tokyo Typography Walk',
        contentMd: 'Meet outside Shibuya Loft.',
        kind: 'event',
        event: {
          startsAt: futureStart,
          endsAt: futureEnd,
          mode: 'hybrid',
          location: 'Tokyo Shibuya Studio',
          meetingUrl: 'https://meet.example.com/shanse',
          capacity: 1,
        },
      },
    });
    assert.equal(evRes.status, 201);
    const eventId = evRes.json.thread.id;

    // User A RSVPs going -> fills capacity 1/1
    const rsvpA = await env.api(`/api/threads/${eventId}/event/rsvp`, {
      method: 'POST',
      cookie: cookieA,
      body: { status: 'going' },
    });
    assert.equal(rsvpA.status, 200);
    assert.equal(rsvpA.json.event.goingCount, 1);
    assert.equal(rsvpA.json.event.isFull, true);
    assert.equal(rsvpA.json.event.spotsLeft, 0);

    // User B cannot RSVP going when full -> 409 event_full
    const rsvpBFull = await env.api(`/api/threads/${eventId}/event/rsvp`, {
      method: 'POST',
      cookie: cookieB,
      body: { status: 'going' },
    });
    assert.equal(rsvpBFull.status, 409);
    assert.equal(rsvpBFull.json.error, 'event_full');

    // User B can still mark interested
    const rsvpBInt = await env.api(`/api/threads/${eventId}/event/rsvp`, {
      method: 'POST',
      cookie: cookieB,
      body: { status: 'interested' },
    });
    assert.equal(rsvpBInt.status, 200);
    assert.equal(rsvpBInt.json.event.interestedCount, 1);

    // User A cancels -> User B can now take the slot
    const cancelA = await env.api(`/api/threads/${eventId}/event/rsvp`, {
      method: 'POST',
      cookie: cookieA,
      body: { status: 'cancel' },
    });
    assert.equal(cancelA.status, 200);
    assert.equal(cancelA.json.event.goingCount, 0);
    assert.equal(cancelA.json.event.isFull, false);

    const rsvpBGo = await env.api(`/api/threads/${eventId}/event/rsvp`, {
      method: 'POST',
      cookie: cookieB,
      body: { status: 'going' },
    });
    assert.equal(rsvpBGo.status, 200);
    assert.equal(rsvpBGo.json.event.goingCount, 1);
    assert.equal(rsvpBGo.json.event.attendees.length, 1);

    // Muted member blocked from RSVP
    const rsvpMuted = await env.api(`/api/threads/${eventId}/event/rsvp`, {
      method: 'POST',
      cookie: cookieMuted,
      body: { status: 'interested' },
    });
    assert.equal(rsvpMuted.status, 403);
    assert.equal(rsvpMuted.json.error, 'circle_muted');

    // ── 4. DEBATE: stances, tug-of-war ratio & reply author.debateStance attribution ──
    const debRes = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Local-First vs Cloud-Native Notes',
        contentMd: 'Where should personal knowledge live?',
        kind: 'debate',
        debate: {
          proLabel: 'Local-First SQLite',
          conLabel: 'Cloud-Native Sync',
          proSummary: 'Full ownership and offline speed.',
          conSummary: 'Zero-config multi-device access.',
        },
      },
    });
    assert.equal(debRes.status, 201);
    const debateId = debRes.json.thread.id;

    const stA = await env.api(`/api/threads/${debateId}/debate/stance`, {
      method: 'POST',
      cookie: cookieA,
      body: { side: 'pro' },
    });
    assert.equal(stA.status, 200);
    assert.equal(stA.json.debate.proCount, 1);
    assert.equal(stA.json.debate.proPercent, 100);

    const stB = await env.api(`/api/threads/${debateId}/debate/stance`, {
      method: 'POST',
      cookie: cookieB,
      body: { side: 'con' },
    });
    assert.equal(stB.status, 200);
    assert.equal(stB.json.debate.proPercent, 50);
    assert.equal(stB.json.debate.conPercent, 50);

    // Replies carry author.debateStance
    const debReplyA = await env.api(`/api/threads/${debateId}/replies`, {
      method: 'POST',
      cookie: cookieA,
      body: { bodyMd: 'Local files survive decades.' },
    });
    assert.equal(debReplyA.status, 201);
    assert.equal(debReplyA.json.reply.author.debateStance, 'pro');

    const debChildB = await env.api(`/api/threads/${debateId}/replies`, {
      method: 'POST',
      cookie: cookieB,
      body: { bodyMd: 'Cloud collaboration wins.', replyToId: debReplyA.json.reply.id },
    });
    assert.equal(debChildB.status, 201);
    assert.equal(debChildB.json.reply.author.debateStance, 'con');

    const debDetail = await env.api(`/api/threads/${debateId}`, { cookie: cookieA });
    assert.equal(debDetail.status, 200);
    assert.equal(debDetail.json.replies[0].author.debateStance, 'pro');
    assert.equal(debDetail.json.replies[0].children[0].author.debateStance, 'con');

    // Clear stance
    const stAClear = await env.api(`/api/threads/${debateId}/debate/stance`, {
      method: 'POST',
      cookie: cookieA,
      body: { side: 'clear' },
    });
    assert.equal(stAClear.status, 200);
    assert.equal(stAClear.json.debate.myStance, null);
    assert.equal(stAClear.json.debate.proCount, 0);
    assert.equal(stAClear.json.debate.conPercent, 100);

    // ── 5. Private circle isolation on widget interactions ──
    const privPoll = await env.api('/api/circles/widgets-secret/threads', {
      method: 'POST',
      cookie: adminMemCookie,
      body: {
        title: 'Secret Roadmap Poll',
        contentMd: '',
        kind: 'poll',
        poll: { options: ['Alpha', 'Beta'] },
      },
    });
    assert.equal(privPoll.status, 201);
    const privPollId = privPoll.json.thread.id;
    const privOptId = privPoll.json.thread.poll.options[0].id;

    // Non-member B gets 404 on private circle poll vote
    const unauthPrivVote = await env.api(`/api/threads/${privPollId}/poll/vote`, {
      method: 'POST',
      cookie: cookieB,
      body: { optionIds: [privOptId] },
    });
    assert.equal(unauthPrivVote.status, 404);

    // ── 6. Feed kind filtering & batch widgetSummary projection ──
    const lobbyPolls = await env.api('/api/circles/lobby?kind=poll', { cookie: cookieB });
    assert.equal(lobbyPolls.status, 200);
    assert.ok(lobbyPolls.json.threads.length >= 2);
    assert.ok(lobbyPolls.json.threads.every((th) => th.kind === 'poll' && th.widgetSummary?.kind === 'poll'));

    const circleDebates = await env.api('/api/circles/widgets-hub/threads?kind=debate', { cookie: cookieB });
    assert.equal(circleDebates.status, 200);
    assert.equal(circleDebates.json.threads.length, 1);
    assert.equal(circleDebates.json.threads[0].widgetSummary.kind, 'debate');
    assert.equal(circleDebates.json.threads[0].widgetSummary.myStance, 'con');

    // ── 7. Admin configurable threadTypes settings (custom categories/pricings/modes, kind toggle, neutral toggle) ──
    const adminSettings0 = await env.api('/api/admin/settings', { cookie: adminCookie });
    assert.equal(adminSettings0.status, 200);
    const curCirclesCfg = adminSettings0.json.settings.circles;
    const patchCfg = await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: {
        circles: {
          ...curCirclesCfg,
          threadTypes: {
            enabledKinds: ['discussion', 'question', 'resource', 'event', 'debate'], // 'poll' disabled
            poll: {
              maxOptions: 6,
              defaultAllowChangeVote: false,
              defaultHideResultsBeforeVote: true,
              defaultAnonymous: false,
              allowAnonymousOption: false,
            },
            resource: {
              categories: [
                { key: 'ai_agent', labelZh: 'AI 工具', labelEn: 'AI Agent' },
                { key: 'opensource', labelZh: '开源项目', labelEn: 'Open Source' },
              ],
              pricings: [
                { key: 'one_time', labelZh: '买断制', labelEn: 'One-Time', tone: 'accent' },
                { key: 'opensource', labelZh: '开源免费', labelEn: 'Open Source', tone: 'ok' },
              ],
              platformPresets: ['Web', 'macOS', 'Docker'],
              showPlatform: true,
              showVersion: false,
            },
            event: {
              modes: [
                { key: 'livestream', labelZh: '线上直播', labelEn: 'Livestream', requireLocation: false },
                { key: 'salon', labelZh: '城市沙龙', labelEn: 'City Salon', requireLocation: true },
              ],
              maxCapacity: 200,
              defaultCapacity: 30,
              showMeetingUrl: true,
            },
            debate: {
              defaultProLabel: '支持',
              defaultConLabel: '反对',
              allowNeutral: false,
              showSummaries: true,
            },
          },
        },
      },
    });
    assert.equal(patchCfg.status, 200);

    const publicTypes = await env.api('/api/circles/thread-types');
    assert.equal(publicTypes.status, 200);
    assert.ok(!publicTypes.json.threadTypes.enabledKinds.includes('poll'));
    assert.equal(publicTypes.json.threadTypes.resource.categories[0].key, 'ai_agent');

    // Disabled kind ('poll') blocked on creation
    const disabledPollCreate = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: { title: 'Blocked Poll', contentMd: '', kind: 'poll', poll: { options: ['A', 'B'] } },
    });
    assert.equal(disabledPollCreate.status, 403);
    assert.equal(disabledPollCreate.json.error, 'thread_kind_disabled');

    // Custom resource category + pricing accepted, version stripped when showVersion=false
    const customRes = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'Custom Configured Resource',
        contentMd: '',
        kind: 'resource',
        resource: {
          url: 'https://example.com/ai-tool',
          category: 'ai_agent',
          pricing: 'one_time',
          platform: 'macOS / Docker',
          version: 'v9.9.9',
        },
      },
    });
    assert.equal(customRes.status, 201);
    assert.equal(customRes.json.thread.resource.category, 'ai_agent');
    assert.equal(customRes.json.thread.resource.pricing, 'one_time');
    assert.equal(customRes.json.thread.resource.version, '');

    // Custom event mode 'salon' enforces requireLocation=true
    const customEventNoLoc = await env.api('/api/circles/widgets-hub/threads', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: 'City Salon Missing Venue',
        contentMd: '',
        kind: 'event',
        event: { startsAt: futureStart, mode: 'salon', location: '' },
      },
    });
    assert.equal(customEventNoLoc.status, 400);
    assert.equal(customEventNoLoc.json.error, 'event_location_required');

    // Disabled debate neutral stance rejected
    const neutralDisabled = await env.api(`/api/threads/${debateId}/debate/stance`, {
      method: 'POST',
      cookie: cookieA,
      body: { side: 'neutral' },
    });
    assert.equal(neutralDisabled.status, 400);
    assert.equal(neutralDisabled.json.error, 'debate_neutral_disabled');
  } finally {
    await env.cleanup();
  }
});

test('M11 migration from existing M10 database preserves thread rowids, replies, FTS5 search & foreign keys', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-m11-'));
  const dbPath = join(dir, 'blog.sqlite');
  try {
    // 1. Open fresh DB, then simulate an existing M10 DB containing a thread + reply + old 4-kind CHECK
    let { db } = openDatabase({ dbPath, passwordHash: ADMIN_HASH });
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec(`
      DELETE FROM schema_migrations WHERE version = 11;
      DROP TABLE IF EXISTS circle_poll_votes;
      DROP TABLE IF EXISTS circle_poll_options;
      DROP TABLE IF EXISTS circle_event_rsvps;
      DROP TABLE IF EXISTS circle_debate_stances;
      DROP TRIGGER IF EXISTS circle_threads_fts_ai;
      DROP TRIGGER IF EXISTS circle_threads_fts_ad;
      DROP TRIGGER IF EXISTS circle_threads_fts_au;
      DROP TABLE circle_threads;
      CREATE TABLE circle_threads (
        id TEXT PRIMARY KEY,
        circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
        author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind TEXT NOT NULL DEFAULT 'discussion'
          CHECK(kind IN ('discussion', 'question', 'showcase', 'announcement')),
        title TEXT NOT NULL,
        content_md TEXT NOT NULL,
        content_html TEXT NOT NULL,
        images_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'published'
          CHECK(status IN ('published', 'pending_review', 'hidden', 'deleted')),
        pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
        locked INTEGER NOT NULL DEFAULT 0 CHECK(locked IN (0, 1)),
        featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0, 1)),
        accepted_reply_id TEXT,
        reply_count INTEGER NOT NULL DEFAULT 0,
        reaction_count INTEGER NOT NULL DEFAULT 0,
        view_count INTEGER NOT NULL DEFAULT 0,
        last_reply_at TEXT,
        last_reply_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (id, username, display_name, email, password_hash, role, status, created_at, updated_at)
       VALUES ('u-m10', 'm10user', 'M10 User', 'm10@example.com', 'hash', 'member', 'active', ?, ?)`,
    ).run(now, now);
    db.prepare(
      `INSERT INTO circles (id, slug, name, visibility, join_mode, status, created_at, updated_at)
       VALUES ('c-m10', 'm10-circle', 'M10 Circle', 'public', 'open', 'active', ?, ?)`,
    ).run(now, now);
    db.prepare(
      `INSERT INTO circle_threads (rowid, id, circle_id, author_id, kind, title, content_md, content_html, created_at, updated_at)
       VALUES (42, 't-m10', 'c-m10', 'u-m10', 'discussion', 'Legacy M10 Thread', 'PreserveRowidToken', '<p>PreserveRowidToken</p>', ?, ?)`,
    ).run(now, now);
    db.prepare(
      `INSERT INTO circle_replies (id, thread_id, circle_id, author_id, body_md, body_html, created_at, updated_at)
       VALUES ('r-m10', 't-m10', 'c-m10', 'u-m10', 'Legacy reply', '<p>Legacy reply</p>', ?, ?)`,
    ).run(now, now);
    db.exec('PRAGMA foreign_keys = ON');
    db.close();

    // 2. Reopen DB -> triggers Migration 11 automatically
    db = openDatabase({ dbPath, passwordHash: ADMIN_HASH }).db;
    const migrated = db.prepare("SELECT rowid, id, kind, meta_json FROM circle_threads WHERE id = 't-m10'").get();
    assert.equal(migrated.rowid, 42);
    assert.equal(migrated.meta_json, '{}');

    const replyStillThere = db.prepare("SELECT id FROM circle_replies WHERE id = 'r-m10'").get();
    assert.equal(replyStillThere?.id, 'r-m10');

    const ftsRow = db
      .prepare("SELECT rowid FROM circle_threads_fts WHERE circle_threads_fts MATCH 'PreserveRowidToken'")
      .get();
    assert.equal(ftsRow?.rowid, 42);

    // Inserting a new 'poll' thread now succeeds under the expanded CHECK constraint
    db.prepare(
      `INSERT INTO circle_threads (id, circle_id, author_id, kind, title, content_md, content_html, meta_json, created_at, updated_at)
       VALUES ('t-m11-poll', 'c-m10', 'u-m10', 'poll', 'New Poll', '', '', '{}', ?, ?)`,
    ).run(now, now);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Public circle allowNonMemberInteract toggle: notice-circle replies without joining, toggle gating, restricted/private isolation & non-member sanctions', async () => {
  const env = await createTestEnv();
  try {
    const adminLogin = await env.api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    const adminCookie = adminLogin.cookie;
    const bridge = await env.api('/api/admin/profile/community-session', { method: 'POST', cookie: adminCookie });
    const adminMemCookie = bridge.cookie;

    // Register two regular members who do NOT join the notice circle
    const regGuest = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'citizen_a', displayName: 'Citizen A', email: 'citizena@example.com', password: 'Password123!' },
    });
    const guestCookie = regGuest.cookie;
    const guestUser = env.db.prepare("SELECT id FROM users WHERE username = 'citizen_a'").get();

    const regOther = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'citizen_b', displayName: 'Citizen B', email: 'citizenb@example.com', password: 'Password123!' },
    });
    const otherCookie = regOther.cookie;
    const otherUser = env.db.prepare("SELECT id FROM users WHERE username = 'citizen_b'").get();

    // 1. Admin creates a public official-notice circle: invite_only join, no member threads, allowNonMemberInteract = true
    const noticeCircle = await env.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        slug: 'civic-notices',
        name: '公务通知',
        tagline: '官方通知，免加入即可直接回复与表态',
        visibility: 'public',
        joinMode: 'invite_only',
        allowMemberThreads: false,
        allowNonMemberInteract: true,
      },
    });
    assert.equal(noticeCircle.status, 201);

    // Admin publishes an announcement + poll thread inside civic-notices
    const noticeThread = await env.api('/api/circles/civic-notices/threads', {
      method: 'POST',
      cookie: adminMemCookie,
      body: {
        kind: 'poll',
        title: '关于 2026 年度社区治理规则修订的公开征求意见',
        contentMd: '欢迎全体已登录成员直接在下方回复意见与参与投票，无需加入本圈子。',
        poll: {
          options: ['赞成修订草案', '建议进一步细化'],
          maxChoices: 1,
        },
      },
    });
    assert.equal(noticeThread.status, 201);
    const threadId = noticeThread.json.thread.id;
    const pollOptionId = noticeThread.json.thread.poll.options[0].id;

    // 2. Non-member citizen_a CANNOT start a new thread on staff_only notice board (allowMemberThreads=false), CAN view, CAN reply, CAN react, CAN vote!
    const nonMemberPost = await env.api('/api/circles/civic-notices/threads', {
      method: 'POST',
      cookie: guestCookie,
      body: { title: 'Unauthorized thread', contentMd: 'Should be blocked' },
    });
    assert.equal(nonMemberPost.status, 403);
    assert.equal(nonMemberPost.json.error, 'posting_restricted');

    const threadViewOpen = await env.api(`/api/threads/${threadId}`, { cookie: guestCookie });
    assert.equal(threadViewOpen.status, 200);
    assert.equal(threadViewOpen.json.circle.allowNonMemberInteract, true);
    assert.equal(threadViewOpen.json.circle.membership, null);
    assert.equal(threadViewOpen.json.canReply, true);
    assert.equal(threadViewOpen.json.canInteract, true);

    const nonMemberReply = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: guestCookie,
      body: { bodyMd: '收到通知，支持新版治理规则！' },
    });
    assert.equal(nonMemberReply.status, 201);
    const replyId = nonMemberReply.json.reply.id;

    const nonMemberReact = await env.api(`/api/threads/${threadId}/react`, {
      method: 'POST',
      cookie: guestCookie,
      body: { kind: 'useful' },
    });
    assert.equal(nonMemberReact.status, 200);
    assert.equal(nonMemberReact.json.active, true);

    const nonMemberVote = await env.api(`/api/threads/${threadId}/poll/vote`, {
      method: 'POST',
      cookie: guestCookie,
      body: { optionIds: [pollOptionId] },
    });
    assert.equal(nonMemberVote.status, 200);

    // Non-member can delete their own reply cleanly
    const delOwn = await env.api(`/api/replies/${replyId}`, {
      method: 'DELETE',
      cookie: guestCookie,
    });
    assert.equal(delOwn.status, 200);

    // 3. Moderator can mute/ban an abusive non-member who interacted in the open public circle
    const muteNonMember = await env.api(`/api/circles/civic-notices/members/${otherUser.id}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { status: 'muted', muteHours: 12, reason: '广告刷屏' },
    });
    assert.equal(muteNonMember.status, 200);

    const mutedReplyAttempt = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: otherCookie,
      body: { bodyMd: 'Still trying to spam' },
    });
    assert.equal(mutedReplyAttempt.status, 403);
    assert.equal(mutedReplyAttempt.json.error, 'circle_muted');

    const banNonMember = await env.api(`/api/circles/civic-notices/members/${otherUser.id}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { status: 'banned', reason: '屡次违规' },
    });
    assert.equal(banNonMember.status, 200);

    const bannedReplyAttempt = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: otherCookie,
      body: { bodyMd: 'Banned user reply' },
    });
    assert.equal(bannedReplyAttempt.status, 403);
    assert.equal(bannedReplyAttempt.json.error, 'circle_banned');

    // 4. Turning OFF allowNonMemberInteract immediately requires membership for replies, reactions, and polls
    const disableOpenInteract = await env.api(`/api/admin/circles/${noticeCircle.json.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { allowNonMemberInteract: false },
    });
    assert.equal(disableOpenInteract.status, 200);

    const threadViewClosed = await env.api(`/api/threads/${threadId}`, { cookie: guestCookie });
    assert.equal(threadViewClosed.status, 200);
    assert.equal(threadViewClosed.json.circle.allowNonMemberInteract, false);
    assert.equal(threadViewClosed.json.canReply, false);
    assert.equal(threadViewClosed.json.canInteract, false);

    const blockedReply = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: guestCookie,
      body: { bodyMd: 'Should require membership now' },
    });
    assert.equal(blockedReply.status, 403);
    assert.equal(blockedReply.json.error, 'circle_members_only');

    const blockedReact = await env.api(`/api/threads/${threadId}/react`, {
      method: 'POST',
      cookie: guestCookie,
      body: { kind: 'insight' },
    });
    assert.equal(blockedReact.status, 403);
    assert.equal(blockedReact.json.error, 'circle_members_only');

    // 5. Restricted circle with allowNonMemberInteract=true MUST STILL enforce member-only read & reply
    const restrictedCircle = await env.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        slug: 'internal-only',
        name: '内部受限圈',
        visibility: 'restricted',
        joinMode: 'approval',
        allowNonMemberInteract: true,
      },
    });
    assert.equal(restrictedCircle.status, 201);
    const rThread = await env.api('/api/circles/internal-only/threads', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { title: 'Internal Brief', contentMd: 'Members only' },
    });
    assert.equal(rThread.status, 201);

    const nonMemberRestrictedReply = await env.api(`/api/threads/${rThread.json.thread.id}/replies`, {
      method: 'POST',
      cookie: guestCookie,
      body: { bodyMd: 'Cannot bypass restricted circle' },
    });
    assert.equal(nonMemberRestrictedReply.status, 403);
    assert.equal(nonMemberRestrictedReply.json.error, 'circle_members_only');
    assert.ok(guestUser?.id);
  } finally {
    await env.cleanup();
  }
});
