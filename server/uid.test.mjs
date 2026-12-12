import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';
import {
  matchBuiltinRule,
  matchUidTemplate,
  parseReservationSpec,
  sampleTemplateMatches,
  validateUidTemplate,
} from './uid.mjs';

const ORIGIN = 'http://127.0.0.1:5173';
const ADMIN_PASS = 'AdminPass!2026#';
const ADMIN_HASH = await hashPassword(ADMIN_PASS);

async function createTestEnv() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-uid-test-'));
  const server = createSiteServer({
    dbPath: join(dir, 'test.sqlite'),
    uploadsDir: join(dir, 'uploads'),
    passwordHash: ADMIN_HASH,
    siteSecret: 'test-uid-secret-2026',
    allowedOrigins: [ORIGIN],
    disableBackgroundJobs: true,
    rateLimits: {
      login: [200, 60_000],
      register: [200, 60_000],
      upload: [200, 60_000],
      submit: [200, 60_000],
      profile: [200, 60_000],
      like: [200, 60_000],
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  server._internals.db
    .prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('powCaptcha', ?, ?)")
    .run(JSON.stringify({ enabled: false }), new Date().toISOString());
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function api(path, { method = 'GET', body, cookie, origin = ORIGIN } = {}) {
    const headers = {};
    if (origin !== null) headers.Origin = origin;
    if (cookie) headers.Cookie = cookie;
    let payload;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}${path}`, { method, headers, body: payload });
    const setCookies = res.headers.getSetCookie?.() || [];
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
    const textBody = await res.text();
    let json = null;
    try {
      json = JSON.parse(textBody);
    } catch {
      json = null;
    }
    return { status: res.status, json, text: textBody, cookie: cookieHeader };
  }

  async function loginAdmin() {
    const res = await api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.authenticated, true);
    return res.cookie;
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }

  return { server, db: server._internals.db, api, loginAdmin, close };
}

test('UID pattern engine: built-in rules and human-readable letter templates', () => {
  // Built-in rules
  assert.equal(matchBuiltinRule('7', 'len:1'), true);
  assert.equal(matchBuiltinRule('88', 'len:2'), true);
  assert.equal(matchBuiltinRule('520', 'len:3'), true);
  assert.equal(matchBuiltinRule('88888', 'all_same'), true);
  assert.equal(matchBuiltinRule('111222', 'aaabbb'), true);
  assert.equal(matchBuiltinRule('888666', 'aaabbb'), true);
  assert.equal(matchBuiltinRule('111111', 'aaabbb'), false); // handled by all_same
  assert.equal(matchBuiltinRule('1122', 'aabb_multi'), true);
  assert.equal(matchBuiltinRule('112233', 'aabb_multi'), true);
  assert.equal(matchBuiltinRule('1212', 'abab_multi'), true);
  assert.equal(matchBuiltinRule('123123', 'abab_multi'), true);
  assert.equal(matchBuiltinRule('1221', 'palindrome'), true);
  assert.equal(matchBuiltinRule('12321', 'palindrome'), true);
  assert.equal(matchBuiltinRule('1234', 'seq_any'), true);
  assert.equal(matchBuiltinRule('98765', 'seq_any'), true);
  assert.equal(matchBuiltinRule('1000', 'round_zero'), true);
  assert.equal(matchBuiltinRule('80000', 'round_zero'), true);
  assert.equal(matchBuiltinRule('1001', 'round_zero'), false);
  assert.equal(matchBuiltinRule('1888', 'tail_repeat_3'), true);

  // Custom letter templates
  assert.equal(matchUidTemplate('88888', 'AAAAA'), true);
  assert.equal(matchUidTemplate('88887', 'AAAAA'), false);
  assert.equal(matchUidTemplate('111222', 'AAABBB'), true);
  assert.equal(matchUidTemplate('111111', 'AAABBB'), false); // A != B enforced
  assert.equal(matchUidTemplate('1212', 'ABAB'), true);
  assert.equal(matchUidTemplate('20888', '*888'), true);
  assert.equal(matchUidTemplate('131499', '1314*'), true);
  assert.equal(matchUidTemplate('75209', '*520*'), true);
  assert.equal(matchUidTemplate('1666', '*AAA'), true);

  // Degenerate catch-all templates rejected
  assert.equal(validateUidTemplate('*').valid, false);
  assert.equal(validateUidTemplate('A*').valid, false);
  assert.equal(validateUidTemplate('*?').valid, false);
  assert.equal(validateUidTemplate('A*B').valid, false);
  assert.equal(validateUidTemplate('AAABBB').valid, true);
  assert.ok(sampleTemplateMatches('AAABBB', 4).length >= 3);

  // Batch spec parser
  const parsed = parseReservationSpec('1, 88, 520, 100-199, #1314');
  assert.equal(parsed.length, 5);
  assert.deepEqual(parsed[3], { kind: 'range', uidStart: 100, uidEnd: 199 });
  assert.deepEqual(parsed[4], { kind: 'exact', uidStart: 1314, uidEnd: 1314 });
});

test('Registration auto-increments UID, skips vanity & fixed reservations, blocks numeric usernames, and supports UID login + /u/:uid', async () => {
  const env = await createTestEnv();
  try {
    const adminCookie = await env.loginAdmin();

    // Founder admin has UID #1 and is classified as vanity
    const adminSess = await env.api('/api/admin/session', { cookie: adminCookie });
    assert.equal(adminSess.json.user.uid, 1);
    assert.equal(adminSess.json.user.isVanityUid, true);

    // Pure numeric username must be rejected
    const badNum = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: '8888', email: 'num@example.com', password: 'Password123!' },
    });
    assert.equal(badNum.status, 400);
    assert.equal(badNum.json.error, 'username_numeric_not_allowed');

    // Reserve 1002 explicitly before registering so normal users skip 1000 (round_zero), 1001 (palindrome!), and 1002 (fixed)
    const addRes = await env.api('/api/admin/uids/reservations', {
      method: 'POST',
      cookie: adminCookie,
      body: { spec: '1002, 1004-1005', label: '测试预留' },
    });
    assert.equal(addRes.status, 201);

    // 1000 hits round_zero; 1001 hits palindrome (1001 reversed is 1001!); 1002 is fixed reserved -> first normal user gets 1003!
    const reg1 = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'alice', displayName: 'Alice', email: 'alice@example.com', password: 'Password123!' },
    });
    assert.equal(reg1.status, 201);
    assert.equal(reg1.json.user.uid, 1003);
    assert.equal(reg1.json.user.isVanityUid, false);

    // Next user skips 1004-1005 range reservation -> gets 1006!
    const reg2 = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'bob', displayName: 'Bob', email: 'bob@example.com', password: 'Password123!' },
    });
    assert.equal(reg2.status, 201);
    assert.equal(reg2.json.user.uid, 1006);

    // Login directly via numeric UID (and #UID)
    const loginUid = await env.api('/api/auth/login', {
      method: 'POST',
      body: { identifier: '1003', password: 'Password123!' },
    });
    assert.equal(loginUid.status, 200);
    assert.equal(loginUid.json.authenticated, true);
    assert.equal(loginUid.json.user.username, 'alice');
    assert.equal(loginUid.json.user.uid, 1003);

    const loginHashUid = await env.api('/api/auth/login', {
      method: 'POST',
      body: { identifier: '#1006', password: 'Password123!' },
    });
    assert.equal(loginHashUid.status, 200);
    assert.equal(loginHashUid.json.user.username, 'bob');

    // Direct profile lookup by /api/blog/users/:uid for both staff (#1) and member (#1003)
    const founderProfile = await env.api('/api/blog/users/1');
    assert.equal(founderProfile.status, 200);
    assert.equal(founderProfile.json.profile.kind, 'author');
    assert.equal(founderProfile.json.profile.author.uid, 1);
    assert.equal(founderProfile.json.profile.author.isVanityUid, true);
    assert.equal(founderProfile.json.profile.serial, 'STAFF // UID 1');

    const aliceProfile = await env.api('/api/blog/users/1003');
    assert.equal(aliceProfile.status, 200);
    assert.equal(aliceProfile.json.profile.kind, 'member');
    assert.equal(aliceProfile.json.profile.member.uid, 1003);
    assert.equal(aliceProfile.json.profile.serial, 'MEMBER // UID 1003');

    // SSR /u/1 and /u/1003 render HTTP 200 with UID title
    const ssrFounder = await env.api('/u/1', { origin: null });
    assert.equal(ssrFounder.status, 200);
    assert.ok(ssrFounder.text.includes('UID 1'));

    const ssrAlice = await env.api('/u/1003', { origin: null });
    assert.equal(ssrAlice.status, 200);
    assert.ok(ssrAlice.text.includes('UID 1003'));

    // Admin assigns vanity UID #888 to Alice
    const assignRes = await env.api('/api/admin/uids/assign', {
      method: 'POST',
      cookie: adminCookie,
      body: { uid: 888, username: 'alice' },
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.json.user.uid, 888);
    assert.equal(assignRes.json.user.isVanityUid, true);

    // Duplicate assignment to Bob must fail with 409 uid_taken
    const conflictRes = await env.api('/api/admin/uids/assign', {
      method: 'POST',
      cookie: adminCookie,
      body: { uid: 888, username: 'bob' },
    });
    assert.equal(conflictRes.status, 409);
    assert.equal(conflictRes.json.error, 'uid_taken');

    // /u/888 now resolves to Alice with vanity badge
    const aliceVanity = await env.api('/api/blog/users/888');
    assert.equal(aliceVanity.status, 200);
    assert.equal(aliceVanity.json.profile.member.username, 'alice');
    assert.equal(aliceVanity.json.profile.member.uid, 888);
    assert.equal(aliceVanity.json.profile.member.isVanityUid, true);

    // Admin adds custom template rule '*77' and tests check + skipping
    const ruleRes = await env.api('/api/admin/uids/rules', {
      method: 'POST',
      cookie: adminCookie,
      body: { name: '双7尾号', pattern: '*77', tierLabel: '双7尾' },
    });
    assert.equal(ruleRes.status, 201);
    const check1077 = await env.api('/api/admin/uids/check', {
      method: 'POST',
      cookie: adminCookie,
      body: { uid: 1077 },
    });
    assert.equal(check1077.status, 200);
    assert.equal(check1077.json.result.reservedForAuto, true);
    assert.equal(check1077.json.result.isVanityUid, true);

    // One-click release of 1077 (penetrates '*77' pattern rule via release override!)
    const releaseRes = await env.api('/api/admin/uids/release', {
      method: 'POST',
      cookie: adminCookie,
      body: { uid: 1077 },
    });
    assert.equal(releaseRes.status, 200);
    assert.equal(releaseRes.json.addedReleaseOverride, true);
    assert.equal(releaseRes.json.evaluation.availableForAuto, true);

    // Jump cursor to 1077 and verify next registrant receives the released 1077!
    const cfgRes = await env.api('/api/admin/uids/config', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { nextUid: 1077 },
    });
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgRes.json.config.nextAvailablePreview[0], 1077);

    const reg3 = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'charlie', email: 'charlie@example.com', password: 'Password123!' },
    });
    assert.equal(reg3.status, 201);
    assert.equal(reg3.json.user.uid, 1077);

    // Admin members search by UID
    const searchMember = await env.api('/api/admin/members?q=888', { cookie: adminCookie });
    assert.equal(searchMember.status, 200);
    assert.equal(searchMember.json.members.length, 1);
    assert.equal(searchMember.json.members[0].username, 'alice');
    assert.equal(searchMember.json.members[0].uid, 888);

    // Admin staff creation with explicit UID and auto UID
    const staffExplicit = await env.api('/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        username: 'editor_one',
        displayName: 'Editor One',
        role: 'editor',
        password: 'Password123!',
        uid: 7,
      },
    });
    assert.equal(staffExplicit.status, 201);
    assert.equal(staffExplicit.json.user.uid, 7);
    assert.equal(staffExplicit.json.user.isVanityUid, true);

    const staffAuto = await env.api('/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        username: 'mod_two',
        displayName: 'Mod Two',
        role: 'moderator',
        password: 'Password123!',
      },
    });
    assert.equal(staffAuto.status, 201);
    assert.ok(staffAuto.json.user.uid > 1077);
  } finally {
    await env.close();
  }
});
