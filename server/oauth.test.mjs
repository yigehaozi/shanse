import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';
import { LEGAL_POLICY_VERSION } from './legal.mjs';
import { resolveOAuthCallbackUrl } from './oauth.mjs';

function makeJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function startOAuthHarness(fetchHandler) {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-oauth-test-'));
  const dbPath = join(dir, 'site.sqlite');
  const distDir = join(dir, 'dist');
  mkdirSync(distDir, { recursive: true });
  writeFileSync(
    join(distDir, 'index.html'),
    '<!doctype html><html lang="en"><head><title>Shanse</title></head><body><div id="root"></div></body></html>',
  );
  const passwordHash = await hashPassword('OAuthAdmin2026!');
  const server = createSiteServer({
    dbPath,
    distDir,
    passwordHash,
    cookieSecure: false,
    disableBackgroundJobs: true,
    siteUrl: 'https://example.com',
    allowedOrigins: ['https://example.com', 'http://127.0.0.1:5173'],
    fetchImpl: fetchHandler,
    rateLimits: {
      login: [100, 60_000],
      register: [100, 60_000],
      submit: [100, 60_000],
      like: [100, 60_000],
      profile: [100, 60_000],
    },
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  server._internals.db
    .prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('powCaptcha', ?, ?)")
    .run(JSON.stringify({ enabled: false }), new Date().toISOString());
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
    const cookiePairs = setCookies.map((c) => c.split(';')[0]);
    return {
      status: res.status,
      headers: res.headers,
      location: res.headers.get('location') || '',
      text,
      json,
      setCookies,
      cookie: cookiePairs.join('; '),
    };
  }

  function mergeCookies(...jarStrings) {
    const map = new Map();
    for (const s of jarStrings) {
      if (!s) continue;
      for (const part of s.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        const k = part.slice(0, idx).trim();
        const v = part.slice(idx + 1).trim();
        if (!v) map.delete(k);
        else map.set(k, v);
      }
    }
    return [...map.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  const adminLogin = await req('/api/admin/login', {
    method: 'POST',
    body: { username: 'admin', password: 'OAuthAdmin2026!' },
  });
  assert.equal(adminLogin.status, 200);

  return {
    server,
    db: server._internals.db,
    req,
    mergeCookies,
    adminCookie: adminLogin.cookie,
    async cleanup() {
      await new Promise((r) => server.close(r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('Admin OAuth settings encrypt client secrets, never leak plaintext, support connectivity test & public boolean exposure', async () => {
  const h = await startOAuthHarness(async (url) => {
    if (String(url).includes('api.github.com/meta')) return makeJsonResponse({ verifiable_password_authentication: true });
    if (String(url).includes('openid-configuration')) return makeJsonResponse({ issuer: 'https://accounts.google.com' });
    return makeJsonResponse({}, 404);
  });

  try {
    // Initially disabled in public session
    const s0 = await h.req('/api/auth/session');
    assert.deepEqual(s0.json.oauth, { github: false, google: false, allowAutoRegister: true });

    // Save GitHub & Google credentials via Admin PATCH
    const patch1 = await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: h.adminCookie,
      body: {
        oauth: {
          allowAutoRegister: true,
          autoLinkByVerifiedEmail: true,
          syncAvatarOnRegister: true,
          github: {
            enabled: true,
            clientId: 'Iv23liTestGithubId',
            clientSecret: 'gh_super_secret_value_123',
          },
          google: {
            enabled: true,
            clientId: '123456.apps.googleusercontent.com',
            clientSecret: 'goog_super_secret_value_456',
          },
        },
      },
    });
    assert.equal(patch1.status, 200);
    assert.equal(patch1.json.settings.oauth.github.hasClientSecret, true);
    assert.equal(patch1.json.settings.oauth.google.hasClientSecret, true);
    assert.equal('clientSecret' in patch1.json.settings.oauth.github, false);
    assert.equal('clientSecret' in patch1.json.settings.oauth.google, false);
    assert.ok(!patch1.text.includes('gh_super_secret_value_123'));
    assert.ok(!patch1.text.includes('goog_super_secret_value_456'));

    // Raw DB secret must be AES-GCM v1 encrypted
    const rawSecretRow = h.db
      .prepare("SELECT value_json FROM site_settings WHERE key = 'secret:oauth_github_client_secret'")
      .get();
    assert.ok(JSON.parse(rawSecretRow.value_json).startsWith('v1:'));

    // Public session only exposes booleans (never clientId or clientSecret)
    const s1 = await h.req('/api/auth/session');
    assert.deepEqual(s1.json.oauth, { github: true, google: true, allowAutoRegister: true });
    assert.ok(!s1.text.includes('Iv23liTestGithubId'));

    // Diagnostic test-oauth passes for both providers
    const testGh = await h.req('/api/admin/settings/test-oauth', {
      method: 'POST',
      cookie: h.adminCookie,
      body: { provider: 'github' },
    });
    assert.equal(testGh.status, 200);
    assert.equal(testGh.json.ok, true);
    assert.equal(testGh.json.upstreamReachable, true);

    const testGoogle = await h.req('/api/admin/settings/test-oauth', {
      method: 'POST',
      cookie: h.adminCookie,
      body: { provider: 'google' },
    });
    assert.equal(testGoogle.status, 200);
    assert.equal(testGoogle.json.ok, true);

    // Clear Google secret via clearClientSecret -> public google turns false
    const patch2 = await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: h.adminCookie,
      body: { oauth: { google: { clearClientSecret: true } } },
    });
    assert.equal(patch2.status, 200);
    assert.equal(patch2.json.settings.oauth.google.hasClientSecret, false);
    // GitHub secret preserved when omitted
    assert.equal(patch2.json.settings.oauth.github.hasClientSecret, true);

    const s2 = await h.req('/api/auth/session');
    assert.deepEqual(s2.json.oauth, { github: true, google: false, allowAutoRegister: true });
  } finally {
    await h.cleanup();
  }
});

test('GitHub OAuth 2.0 + PKCE new user 1-step registration, CSRF state guard, passwordless setup & unbind lockout protection', async () => {
  let capturedVerifier = '';
  const h = await startOAuthHarness(async (url, opts) => {
    const u = String(url);
    if (u === 'https://github.com/login/oauth/access_token') {
      const parsed = JSON.parse(String(opts.body || '{}'));
      capturedVerifier = parsed.code_verifier || '';
      return makeJsonResponse({ access_token: 'gho_mock_token_1', token_type: 'bearer' });
    }
    if (u === 'https://api.github.com/user') {
      return makeJsonResponse({
        id: 998877,
        login: 'OctoBuilder',
        name: 'Octo Builder',
        avatar_url: 'https://avatars.githubusercontent.com/u/998877?v=4',
      });
    }
    if (u === 'https://api.github.com/user/emails') {
      return makeJsonResponse([
        { email: 'unverified@example.com', primary: false, verified: false },
        { email: 'octo@example.com', primary: true, verified: true },
      ]);
    }
    return makeJsonResponse({}, 404);
  });

  try {
    await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: h.adminCookie,
      body: {
        oauth: {
          github: { enabled: true, clientId: 'Iv23liGhClient', clientSecret: 'gh_secret_123' },
        },
      },
    });

    // 1. Start OAuth with open-redirect attempt -> sanitized to '/'
    const startEvil = await h.req('/api/auth/oauth/github/start?returnTo=https://evil.example/steal');
    assert.equal(startEvil.status, 302);
    const ghUrl = new URL(startEvil.location);
    assert.equal(ghUrl.origin, 'https://github.com');
    assert.equal(ghUrl.searchParams.get('code_challenge_method'), 'S256');
    const state = ghUrl.searchParams.get('state');
    assert.ok(state && state.length >= 20);
    assert.ok(startEvil.setCookies.some((c) => c.includes('wwwss_oauth_tx=') && c.includes('SameSite=Lax')));

    // 2. Tampered state rejected (anti-CSRF)
    const badCb = await h.req(`/api/auth/oauth/github/callback?code=abc&state=wrong_state`, {
      cookie: startEvil.cookie,
    });
    assert.equal(badCb.status, 302);
    assert.equal(badCb.location, '/login?oauthError=oauth_state_invalid');

    // 3. Valid callback exchanges code + PKCE verifier -> redirects to /oauth/complete
    const goodCb = await h.req(`/api/auth/oauth/github/callback?code=gh_code_1&state=${encodeURIComponent(state)}`, {
      cookie: startEvil.cookie,
    });
    assert.equal(goodCb.status, 302);
    assert.equal(goodCb.location, '/oauth/complete');
    assert.ok(capturedVerifier.length >= 32, 'PKCE code_verifier must be transmitted');
    assert.ok(goodCb.setCookies.some((c) => c.includes('wwwss_oauth_pending=')));

    // 4. Inspect pending ticket
    const pendingRes = await h.req('/api/auth/oauth/pending', { cookie: goodCb.cookie });
    assert.equal(pendingRes.status, 200);
    assert.equal(pendingRes.json.pending.provider, 'github');
    assert.equal(pendingRes.json.pending.email, 'octo@example.com');
    assert.equal(pendingRes.json.pending.suggestedUsername, 'octobuilder');
    assert.equal(pendingRes.json.pending.returnTo, '/');

    // 5. Completing without acceptLegal fails
    const noLegal = await h.req('/api/auth/oauth/complete', {
      method: 'POST',
      cookie: goodCb.cookie,
      body: { username: 'octobuilder', displayName: 'Octo Builder' },
    });
    assert.equal(noLegal.status, 400);
    assert.equal(noLegal.json.error, 'legal_consent_required');

    // 6. Completing with acceptLegal succeeds, assigns UID, verified email & passwordless state
    const completeOk = await h.req('/api/auth/oauth/complete', {
      method: 'POST',
      cookie: goodCb.cookie,
      body: {
        username: 'octobuilder',
        displayName: 'Octo Builder',
        acceptLegal: true,
        legalVersion: LEGAL_POLICY_VERSION,
        useProviderAvatar: true,
      },
    });
    assert.equal(completeOk.status, 201);
    assert.equal(completeOk.json.authenticated, true);
    assert.equal(completeOk.json.user.username, 'octobuilder');
    assert.equal(completeOk.json.user.emailVerified, true);
    assert.equal(completeOk.json.user.hasPassword, false);
    assert.equal(completeOk.json.user.oauthProviders.length, 1);
    assert.equal(completeOk.json.user.oauthProviders[0].provider, 'github');

    const memberCookie = h.mergeCookies(completeOk.cookie);

    // 7. Unbinding the ONLY auth method (no password, no passkey, no other OAuth) is blocked!
    const blockedUnbind = await h.req('/api/auth/oauth/accounts/github', {
      method: 'DELETE',
      cookie: memberCookie,
    });
    assert.equal(blockedUnbind.status, 400);
    assert.equal(blockedUnbind.json.error, 'cannot_unbind_last_auth_method');

    // 8. Passwordless user sets first-time local password without currentPassword
    const setPw = await h.req('/api/auth/profile/password', {
      method: 'POST',
      cookie: memberCookie,
      body: { newPassword: 'NewLocalPassword9!' },
    });
    assert.equal(setPw.status, 200);

    // 9. Now unbinding GitHub succeeds
    const okUnbind = await h.req('/api/auth/oauth/accounts/github', {
      method: 'DELETE',
      cookie: memberCookie,
    });
    assert.equal(okUnbind.status, 200);

    // 10. Returning OAuth user who is already linked logs straight in without /oauth/complete
    // First re-bind via start?intent=bind
    const bindStart = await h.req('/api/auth/oauth/github/start?intent=bind', {
      cookie: memberCookie,
    });
    assert.equal(bindStart.status, 302);
    const bindState = new URL(bindStart.location).searchParams.get('state');
    // Note: callback simulates real cross-site redirect WITHOUT memberCookie (SameSite=Strict)!
    const bindCb = await h.req(
      `/api/auth/oauth/github/callback?code=gh_bind_2&state=${encodeURIComponent(bindState)}`,
      { cookie: bindStart.cookie },
    );
    assert.equal(bindCb.status, 302);
    assert.equal(bindCb.location, '/me?tab=security&oauthBound=github');

    // Now fresh login from logged-out browser logs right in!
    const reStart = await h.req('/api/auth/oauth/github/start?returnTo=/forum');
    const reState = new URL(reStart.location).searchParams.get('state');
    const reCb = await h.req(
      `/api/auth/oauth/github/callback?code=gh_login_3&state=${encodeURIComponent(reState)}`,
      { cookie: reStart.cookie },
    );
    assert.equal(reCb.status, 302);
    assert.equal(reCb.location, '/forum?oauthLogin=github');
    assert.ok(reCb.setCookies.some((c) => c.includes('wwwss_member_session=')));
  } finally {
    await h.cleanup();
  }
});

test('Google OAuth bilateral verified email auto-link vs pre-hijacking defense & staff protection', async () => {
  let mockSub = 'g-sub-100';
  let mockEmail = 'victim@example.com';
  const h = await startOAuthHarness(async (url) => {
    const u = String(url);
    if (u === 'https://oauth2.googleapis.com/token') {
      return makeJsonResponse({ access_token: 'ya29.mock_token' });
    }
    if (u === 'https://openidconnect.googleapis.com/v1/userinfo') {
      return makeJsonResponse({
        sub: mockSub,
        email: mockEmail,
        email_verified: true,
        name: 'Google Tester',
        picture: 'https://lh3.googleusercontent.com/a/mock-avatar',
      });
    }
    return makeJsonResponse({}, 404);
  });

  try {
    await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: h.adminCookie,
      body: {
        oauth: {
          autoLinkByVerifiedEmail: true,
          google: {
            enabled: true,
            clientId: '99999.apps.googleusercontent.com',
            clientSecret: 'goog_secret_999',
          },
        },
      },
    });

    // 1. Register a local user with UNVERIFIED email (email_verified_at IS NULL)
    const regUnverified = await h.req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'unverified_alice',
        email: 'victim@example.com',
        password: 'Password123!',
        acceptLegal: true,
      },
    });
    assert.equal(regUnverified.status, 201);

    const runGoogleCallback = async () => {
      const st = await h.req('/api/auth/oauth/google/start?returnTo=/me');
      const state = new URL(st.location).searchParams.get('state');
      return h.req(`/api/auth/oauth/google/callback?code=g_code&state=${encodeURIComponent(state)}`, {
        cookie: st.cookie,
      });
    };

    // 2. Google login with same email MUST NOT hijack unverified local account!
    const hijackBlocked = await runGoogleCallback();
    assert.equal(hijackBlocked.status, 302);
    assert.equal(hijackBlocked.location, '/login?oauthError=email_exists_bind_first');

    // 3. Once local user verifies their email, bilateral verified auto-link succeeds!
    h.db
      .prepare("UPDATE users SET email_verified_at = ? WHERE username = 'unverified_alice'")
      .run(new Date().toISOString());
    const autoLinked = await runGoogleCallback();
    assert.equal(autoLinked.status, 302);
    assert.equal(autoLinked.location, '/me?oauthLogin=google');
    assert.ok(autoLinked.setCookies.some((c) => c.includes('wwwss_member_session=')));

    // 4. Staff (admin) account with verified email MUST NOT auto-link silently (requires explicit bind)
    h.db
      .prepare("UPDATE users SET email = 'boss@example.com', email_verified_at = ? WHERE role = 'admin'")
      .run(new Date().toISOString());
    mockSub = 'g-sub-boss';
    mockEmail = 'boss@example.com';
    const staffBlocked = await runGoogleCallback();
    assert.equal(staffBlocked.status, 302);
    assert.equal(staffBlocked.location, '/login?oauthError=email_exists_bind_first');
  } finally {
    await h.cleanup();
  }
});

test('resolveOAuthCallbackUrl preserves local Vite proxy Referer origin while strictly enforcing allowedOrigins in production', () => {
  const devCfg = {
    production: false,
    siteUrl: 'https://example.com',
    allowedOrigins: new Set(['https://example.com', 'http://127.0.0.1:5173']),
  };
  // Simulates Vite dev proxy sending Host: 127.0.0.1:8788 while browser navigated from 127.0.0.1:5173
  const devCb = resolveOAuthCallbackUrl({
    provider: 'google',
    req: {
      headers: {
        host: '127.0.0.1:8788',
        referer: 'http://127.0.0.1:5173/me?tab=security',
      },
    },
    config: devCfg,
    oauthCfg: {},
  });
  assert.equal(devCb, 'http://127.0.0.1:5173/api/auth/oauth/google/callback');

  // Production strictly blocks spoofed external Referer / Host and stays on siteUrl
  const prodCfg = {
    production: true,
    siteUrl: 'https://example.com',
    allowedOrigins: new Set(['https://example.com']),
  };
  const prodCb = resolveOAuthCallbackUrl({
    provider: 'github',
    req: {
      headers: {
        host: 'evil.example',
        referer: 'https://evil.example/login',
      },
    },
    config: prodCfg,
    oauthCfg: {},
  });
  assert.equal(prodCb, 'https://example.com/api/auth/oauth/github/callback');
});
