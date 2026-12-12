import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';
import {
  DEFAULT_POW_CAPTCHA_SETTINGS,
  issuePowChallenge,
  redeemPowChallenge,
  solvePowChallengeSync,
  verifyAndConsumePowToken,
} from './pow.mjs';

async function startHarness() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-pow-test-'));
  const dbPath = join(dir, 'site.sqlite');
  const distDir = join(dir, 'dist');
  mkdirSync(distDir, { recursive: true });
  writeFileSync(join(distDir, 'index.html'), '<!doctype html><html><body><div id="root"></div></body></html>');

  const passwordHash = await hashPassword('PowAdmin2026!');
  const server = createSiteServer({
    dbPath,
    distDir,
    passwordHash,
    cookieSecure: false,
    disableBackgroundJobs: true,
    siteUrl: 'https://example.com',
    allowedOrigins: ['https://example.com'],
    rateLimits: {
      login: [100, 60_000],
      register: [100, 60_000],
      submit: [100, 60_000],
      like: [100, 60_000],
      profile: [100, 60_000],
      powChallenge: [100, 60_000],
      powRedeem: [100, 60_000],
    },
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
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
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* non-json */
    }
    const setCookies = res.headers.getSetCookie?.() || [];
    const nextCookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, headers: res.headers, text, json, cookie: nextCookie };
  }

  async function loginAdmin() {
    const res = await req('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'PowAdmin2026!' },
    });
    assert.equal(res.status, 200);
    return res.cookie;
  }

  async function solveForScope(scope, cookie = '') {
    const chRes = await req('/api/pow/challenge', {
      method: 'POST',
      cookie,
      body: { scope },
    });
    assert.equal(chRes.status, 200);
    assert.equal(chRes.json.required, true);
    assert.ok(chRes.json.challenge);
    const solutions = solvePowChallengeSync(chRes.json.challenge);
    const redRes = await req('/api/pow/redeem', {
      method: 'POST',
      cookie,
      body: { challenge: chRes.json.challenge, solutions },
    });
    assert.equal(redRes.status, 200);
    assert.ok(redRes.json.token);
    return { challenge: chRes.json.challenge, solutions, token: redRes.json.token };
  }

  return {
    server,
    db: server._internals.db,
    req,
    loginAdmin,
    solveForScope,
    async cleanup() {
      await new Promise((r) => server.close(r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('PoW cryptographic primitives: sign, solve, burn challenge, burn token, reject tamper/expiry/wrong-scope', async () => {
  const h = await startHarness();
  try {
    const secret = 'unit-test-pow-secret';
    const now = Date.now();
    const ch = issuePowChallenge({ secret, scope: 'register', difficulty: 'low', now });
    assert.equal(ch.count, 24);
    assert.equal(ch.bits, 14);

    // Tampered challenge signature rejected
    assert.throws(
      () =>
        redeemPowChallenge(h.db, {
          secret,
          challenge: { ...ch, bits: 8 },
          solutions: new Array(ch.count).fill(0),
          now,
        }),
      (err) => err.status === 400 && err.message === 'pow_invalid',
    );

    // Expired challenge rejected
    assert.throws(
      () =>
        redeemPowChallenge(h.db, {
          secret,
          challenge: ch,
          solutions: new Array(ch.count).fill(0),
          now: ch.exp + 1000,
        }),
      (err) => err.status === 400 && err.message === 'pow_expired',
    );

    // Valid solutions redeem cleanly
    const solutions = solvePowChallengeSync(ch);
    const redeemed = redeemPowChallenge(h.db, { secret, challenge: ch, solutions, now });
    assert.equal(redeemed.scope, 'register');
    assert.ok(redeemed.token.startsWith('v1.'));

    // Replaying same challenge is blocked atomically
    assert.throws(
      () => redeemPowChallenge(h.db, { secret, challenge: ch, solutions, now }),
      (err) => err.status === 400 && err.message === 'pow_replayed',
    );

    // Wrong scope token rejected without consuming
    assert.throws(
      () =>
        verifyAndConsumePowToken(h.db, {
          secret,
          token: redeemed.token,
          expectedScope: 'comment',
          now,
        }),
      (err) => err.status === 400 && err.message === 'pow_invalid',
    );

    // Expired token rejected
    assert.throws(
      () =>
        verifyAndConsumePowToken(h.db, {
          secret,
          token: redeemed.token,
          expectedScope: 'register',
          now: redeemed.expiresAt + 1000,
        }),
      (err) => err.status === 400 && err.message === 'pow_expired',
    );

    // First valid consumption succeeds, second attempt is blocked as replay
    const verified = verifyAndConsumePowToken(h.db, {
      secret,
      token: redeemed.token,
      expectedScope: 'register',
      now,
    });
    assert.equal(verified.scope, 'register');

    assert.throws(
      () =>
        verifyAndConsumePowToken(h.db, {
          secret,
          token: redeemed.token,
          expectedScope: 'register',
          now,
        }),
      (err) => err.status === 400 && err.message === 'pow_replayed',
    );
  } finally {
    await h.cleanup();
  }
});

test('Default config protects registration end-to-end and blocks missing/replayed tokens', async () => {
  const h = await startHarness();
  try {
    // Public bootstrap & auth session expose default powCaptcha settings
    const sess = await h.req('/api/auth/session');
    assert.equal(sess.status, 200);
    assert.deepEqual(sess.json.powCaptcha, DEFAULT_POW_CAPTCHA_SETTINGS);

    const boot = await h.req('/api/blog/bootstrap');
    assert.equal(boot.status, 200);
    assert.deepEqual(boot.json.settings.powCaptcha, DEFAULT_POW_CAPTCHA_SETTINGS);

    // Switch difficulty to 'low' so multi-endpoint tests execute fast while still exercising real SHA-256
    const adminCookie = await h.loginAdmin();
    const patchLow = await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { powCaptcha: { difficulty: 'low' } },
    });
    assert.equal(patchLow.status, 200);
    assert.equal(patchLow.json.settings.powCaptcha.difficulty, 'low');

    // Registration without powToken rejected with pow_required
    const missingRes = await h.req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'pow_user1',
        email: 'pow_user1@example.com',
        password: 'StrongPassword123!',
        acceptLegal: true,
      },
    });
    assert.equal(missingRes.status, 400);
    assert.equal(missingRes.json.error, 'pow_required');

    // Solve real PoW challenge and register successfully
    const { token } = await h.solveForScope('register');
    const okRes = await h.req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'pow_user1',
        email: 'pow_user1@example.com',
        password: 'StrongPassword123!',
        acceptLegal: true,
        powToken: token,
      },
    });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.json.authenticated, true);

    // Reusing the spent powToken for a second account fails with pow_replayed
    const replayRes = await h.req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'pow_user2',
        email: 'pow_user2@example.com',
        password: 'StrongPassword123!',
        acceptLegal: true,
        powToken: token,
      },
    });
    assert.equal(replayRes.status, 400);
    assert.equal(replayRes.json.error, 'pow_replayed');
  } finally {
    await h.cleanup();
  }
});

test('Admin configurable multi-scope enforcement & signed-in member bypass across all 6 scopes', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();

    // Invalid difficulty & scope are rejected by admin PATCH
    const badDiff = await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { powCaptcha: { difficulty: 'extreme' } },
    });
    assert.equal(badDiff.status, 400);
    assert.equal(badDiff.json.error, 'invalid_pow_difficulty');

    const badScope = await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { powCaptcha: { scopes: { unknown_scope: true } } },
    });
    assert.equal(badScope.status, 400);
    assert.equal(badScope.json.error, 'invalid_pow_scope');

    // Enable ALL 6 scopes on 'low' difficulty with bypassSignedIn = true
    const enableAll = await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: {
        powCaptcha: {
          enabled: true,
          difficulty: 'low',
          bypassSignedIn: true,
          scopes: {
            register: true,
            forgot_password: true,
            comment: true,
            guestbook: true,
            friend_link: true,
            domain_inquiry: true,
          },
        },
      },
    });
    assert.equal(enableAll.status, 200);
    assert.equal(enableAll.json.settings.powCaptcha.scopes.guestbook, true);
    assert.equal(enableAll.json.settings.powCaptcha.scopes.friend_link, true);

    // 1. forgot_password requires PoW
    const fpMiss = await h.req('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'someone@example.com' },
    });
    assert.equal(fpMiss.status, 400);
    assert.equal(fpMiss.json.error, 'pow_required');

    const fpSolved = await h.solveForScope('forgot_password');
    const fpOk = await h.req('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'someone@example.com', powToken: fpSolved.token },
    });
    assert.equal(fpOk.status, 200);

    // 2. guestbook: anonymous guest requires PoW, while signed-in member bypasses when bypassSignedIn = true
    const gbMiss = await h.req('/api/guestbook/messages', {
      method: 'POST',
      body: {
        name: 'GuestBob',
        body: 'Hello from anonymous guest!',
        seed: '11111111-1111-4111-8111-111111111111',
        requestId: '22222222-2222-4222-8222-222222222222',
      },
    });
    assert.equal(gbMiss.status, 400);
    assert.equal(gbMiss.json.error, 'pow_required');

    const gbSolved = await h.solveForScope('guestbook');
    const gbOk = await h.req('/api/guestbook/messages', {
      method: 'POST',
      body: {
        name: 'GuestBob',
        body: 'Hello with valid PoW!',
        seed: '11111111-1111-4111-8111-111111111111',
        requestId: '33333333-3333-4333-8333-333333333333',
        powToken: gbSolved.token,
      },
    });
    assert.equal(gbOk.status, 201);

    // Register a member to test signed-in bypass on guestbook & comment
    const regSolved = await h.solveForScope('register');
    const regMember = await h.req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'member_bypass',
        email: 'member_bypass@example.com',
        password: 'StrongPassword123!',
        acceptLegal: true,
        powToken: regSolved.token,
      },
    });
    assert.equal(regMember.status, 201);
    const memberCookie = regMember.cookie;

    // Challenge endpoint reports required=false for signed-in member on guestbook
    const chMemberGb = await h.req('/api/pow/challenge', {
      method: 'POST',
      cookie: memberCookie,
      body: { scope: 'guestbook' },
    });
    assert.equal(chMemberGb.status, 200);
    assert.equal(chMemberGb.json.required, false);

    // Signed-in member posts guestbook without powToken
    const gbMemberOk = await h.req('/api/guestbook/messages', {
      method: 'POST',
      cookie: memberCookie,
      body: {
        name: 'member_bypass',
        body: 'Signed-in member trace without PoW!',
        seed: '44444444-4444-4444-8444-444444444444',
        requestId: '55555555-5555-4555-8555-555555555555',
      },
    });
    assert.equal(gbMemberOk.status, 201);

    // 3. friend_link requires PoW
    const flMiss = await h.req('/api/blog/links/apply', {
      method: 'POST',
      body: {
        name: 'Indie Blog',
        url: 'https://indie.example.org',
        description: 'A thoughtful engineering journal.',
      },
    });
    assert.equal(flMiss.status, 400);
    assert.equal(flMiss.json.error, 'pow_required');

    const flSolved = await h.solveForScope('friend_link');
    const flOk = await h.req('/api/blog/links/apply', {
      method: 'POST',
      body: {
        name: 'Indie Blog',
        url: 'https://indie.example.org',
        description: 'A thoughtful engineering journal.',
        powToken: flSolved.token,
      },
    });
    assert.equal(flOk.status, 201);

    // 4. comment requires PoW for anonymous guests
    const postRes = await h.req('/api/admin/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'PoW Comment Test Post',
        slug: 'pow-comment-post',
        contentMd: 'Hello world',
        status: 'published',
        allowComments: true,
      },
    });
    assert.equal(postRes.status, 201);

    const cmMiss = await h.req('/api/blog/posts/pow-comment-post/comments', {
      method: 'POST',
      body: {
        name: 'AnonCommenter',
        body: 'Trying without PoW',
        seed: '66666666-6666-4666-8666-666666666666',
        requestId: '77777777-7777-4777-8777-777777777777',
      },
    });
    assert.equal(cmMiss.status, 400);
    assert.equal(cmMiss.json.error, 'pow_required');

    const cmSolved = await h.solveForScope('comment');
    const cmOk = await h.req('/api/blog/posts/pow-comment-post/comments', {
      method: 'POST',
      body: {
        name: 'AnonCommenter',
        body: 'Valid comment with PoW!',
        seed: '66666666-6666-4666-8666-666666666666',
        requestId: '88888888-8888-4888-8888-888888888888',
        powToken: cmSolved.token,
      },
    });
    assert.equal(cmOk.status, 201);

    // 5. domain_inquiry requires PoW
    const doms = await h.req('/api/blog/domains');
    const inquireDomain = doms.json.domains.find((d) => d.allowInquiry);
    assert.ok(inquireDomain, 'Expected at least one seeded inquirable domain');

    const inqMiss = await h.req('/api/blog/domains/inquire', {
      method: 'POST',
      body: {
        domainId: inquireDomain.id,
        name: 'Collector',
        email: 'collector@example.com',
        message: 'Interested in acquiring this domain.',
      },
    });
    assert.equal(inqMiss.status, 400);
    assert.equal(inqMiss.json.error, 'pow_required');

    const inqSolved = await h.solveForScope('domain_inquiry');
    const inqOk = await h.req('/api/blog/domains/inquire', {
      method: 'POST',
      body: {
        domainId: inquireDomain.id,
        name: 'Collector',
        email: 'collector@example.com',
        message: 'Interested in acquiring this domain.',
        powToken: inqSolved.token,
      },
    });
    assert.equal(inqOk.status, 201);

    // Turning master switch off cleanly allows requests without PoW
    const disableAll = await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { powCaptcha: { enabled: false } },
    });
    assert.equal(disableAll.status, 200);
    const chOff = await h.req('/api/pow/challenge', {
      method: 'POST',
      body: { scope: 'register' },
    });
    assert.equal(chOff.status, 200);
    assert.equal(chOff.json.required, false);
  } finally {
    await h.cleanup();
  }
});

test('User-facing verification copy across all 10 languages stays free of internal PoW/hashing jargon', () => {
  const uiPath = resolve(import.meta.dirname, '..', 'src/components/powUiI18n.ts');
  const src = readFileSync(uiPath, 'utf8');
  const copyBlock = src.slice(src.indexOf('const COPY:'), src.indexOf('export function getPowUiCopy'));
  assert.ok(copyBlock.length > 500, 'Expected full 10-language COPY block');
  assert.ok(
    !/\bPoW\b|Proof-of-Work|SHA-256|Web Worker|算力|工作量证明|工作量證明|작업 증명|ローカル計算|Preuve de travail|Prova de trabalho|Prueba de trabajo/i.test(
      copyBlock,
    ),
    'powUiI18n.ts user-facing strings must not expose internal PoW/hashing implementation terminology',
  );
});
