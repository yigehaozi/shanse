import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';

const ORIGIN = 'https://example.com';
const ADMIN_PASS = 'MemberInviteAdmin2026!';

async function bootTestServer() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-member-invite-'));
  const passwordHash = await hashPassword(ADMIN_PASS);
  const server = createSiteServer({
    dbPath: join(dir, 'site.sqlite'),
    uploadsDir: join(dir, 'uploads'),
    distDir: join(dir, 'dist'),
    siteUrl: ORIGIN,
    adminUsername: 'admin',
    passwordHash,
    allowedOrigins: [ORIGIN],
    production: false,
    disableBackgroundJobs: true,
    rateLimits: {
      login: [100, 60_000],
      register: [100, 60_000],
      profile: [200, 60_000],
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  server._internals.db
    .prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('powCaptcha', ?, ?)")
    .run(JSON.stringify({ enabled: false }), new Date().toISOString());
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function api(path, { method = 'GET', body, cookie = '', origin = ORIGIN } = {}) {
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
    return res.cookie;
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }

  return { server, db: server._internals.db, api, loginAdmin, close };
}

test('Member self-service invites: quota accounting, revocation refund, suspension guard, modes & SSR /i/:code', async () => {
  const env = await bootTestServer();
  try {
    const adminCookie = await env.loginAdmin();

    // 1. Register first member "alice" in open mode
    const regAlice = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'alice',
        displayName: 'Alice Host',
        email: 'alice@example.com',
        password: 'Password123!',
      },
    });
    assert.equal(regAlice.status, 201);
    const aliceCookie = regAlice.cookie;
    const aliceUid = regAlice.json.user.uid;
    assert.equal(aliceUid, 1002);

    // 2. Switch site to member_invite mode with default quota = 3, expireDays = 7
    const cfgRes = await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: {
        circles: {
          enabled: true,
          registrationMode: 'member_invite',
          defaultMemberInviteQuota: 3,
          memberInviteExpireDays: 7,
        },
      },
    });
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgRes.json.settings.circles.registrationMode, 'member_invite');
    assert.equal(cfgRes.json.settings.circles.defaultMemberInviteQuota, 3);

    // 3. Direct registration without invite code is blocked in member_invite mode
    const blockedNoCode = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'bob',
        displayName: 'Bob',
        email: 'bob@example.com',
        password: 'Password123!',
      },
    });
    assert.equal(blockedNoCode.status, 400);
    assert.equal(blockedNoCode.json.error, 'invite_required');

    // 4. Alice fetches her invites summary: total 3, remaining 3
    const initInv = await env.api('/api/auth/invites', { cookie: aliceCookie });
    assert.equal(initInv.status, 200);
    assert.equal(initInv.json.summary.totalQuota, 3);
    assert.equal(initInv.json.summary.remainingQuota, 3);
    assert.equal(initInv.json.summary.canCreate, true);

    // 5. Alice creates a 2-use invite link -> committed 2, remaining 1
    const createLink1 = await env.api('/api/auth/invites', {
      method: 'POST',
      cookie: aliceCookie,
      body: { maxUses: 2, expireDays: 7, note: '给设计群朋友' },
    });
    assert.equal(createLink1.status, 201);
    const code1 = createLink1.json.invite.code;
    assert.ok(code1.startsWith('INV-'));
    assert.equal(createLink1.json.invite.invitePath, `/i/${encodeURIComponent(code1)}`);
    assert.equal(createLink1.json.summary.committedSlots, 2);
    assert.equal(createLink1.json.summary.remainingQuota, 1);

    // 6. Attempting to create another 2-use link exceeds remaining quota (1) -> 403 invite_quota_exceeded
    const overQuota = await env.api('/api/auth/invites', {
      method: 'POST',
      cookie: aliceCookie,
      body: { maxUses: 2 },
    });
    assert.equal(overQuota.status, 403);
    assert.equal(overQuota.json.error, 'invite_quota_exceeded');

    // 7. Public preview API & SSR /i/:code show Alice's inviter card (no email leaked, noindex)
    const preview = await env.api(`/api/auth/invite-preview?code=${encodeURIComponent(code1)}`);
    assert.equal(preview.status, 200);
    assert.equal(preview.json.valid, true);
    assert.equal(preview.json.inviter.username, 'alice');
    assert.equal(preview.json.inviter.uid, aliceUid);
    assert.equal('email' in preview.json.inviter, false);
    assert.equal(preview.json.remainingUses, 2);

    const ssrShort = await env.api(`/i/${encodeURIComponent(code1)}`, { origin: null });
    assert.equal(ssrShort.status, 200);
    assert.ok(ssrShort.text.includes('Alice Host'));
    assert.ok(ssrShort.text.includes(`UID ${aliceUid}`));
    assert.ok(ssrShort.text.includes('noindex, nofollow'));

    // 8. Bob registers via Alice's invite code -> succeeds, invited_by recorded
    const regBob = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'bob',
        displayName: 'Bob Invited',
        email: 'bob@example.com',
        password: 'Password123!',
        inviteCode: code1,
      },
    });
    assert.equal(regBob.status, 201);
    assert.equal(regBob.json.user.uid, 1003);

    // 9. Alice revokes link1 (1 used, 1 unused) -> unused slot is refunded immediately!
    // Remaining goes from 1 -> 2 (total 3 - 1 permanently used = 2)
    const revLink1 = await env.api(`/api/auth/invites/${encodeURIComponent(createLink1.json.invite.id)}`, {
      method: 'DELETE',
      cookie: aliceCookie,
    });
    assert.equal(revLink1.status, 200);
    assert.equal(revLink1.json.summary.usedSlots, 1);
    assert.equal(revLink1.json.summary.committedSlots, 1);
    assert.equal(revLink1.json.summary.remainingQuota, 2);

    // Revoked link preview returns status='revoked'
    const revPreview = await env.api(`/api/auth/invite-preview?code=${encodeURIComponent(code1)}`);
    assert.equal(revPreview.json.valid, false);
    assert.equal(revPreview.json.status, 'revoked');

    // Alice's invites list shows Bob in invitees
    const aliceInvAfter = await env.api('/api/auth/invites', { cookie: aliceCookie });
    assert.equal(aliceInvAfter.json.invitees.length, 1);
    assert.equal(aliceInvAfter.json.invitees[0].username, 'bob');
    assert.equal(aliceInvAfter.json.invitees[0].uid, 1003);

    // 10. Admin checks members attribution & overrides Alice's inviteQuota to 10
    const adminMembers = await env.api('/api/admin/members', { cookie: adminCookie });
    assert.equal(adminMembers.status, 200);
    const bobRow = adminMembers.json.members.find((m) => m.username === 'bob');
    const aliceRow = adminMembers.json.members.find((m) => m.username === 'alice');
    assert.equal(bobRow.invitedBy.username, 'alice');
    assert.equal(bobRow.invitedBy.uid, aliceUid);
    assert.equal(aliceRow.invitedCount, 1);

    const bumpQuota = await env.api(`/api/admin/members/${encodeURIComponent(aliceRow.id)}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { inviteQuota: 10 },
    });
    assert.equal(bumpQuota.status, 200);
    assert.equal(bumpQuota.json.inviteQuota, 10);

    // 11. Alice creates link2; then switch to invite_only -> member link rejected with invite_admin_only!
    const createLink2 = await env.api('/api/auth/invites', {
      method: 'POST',
      cookie: aliceCookie,
      body: { maxUses: 1 },
    });
    assert.equal(createLink2.status, 201);
    const code2 = createLink2.json.invite.code;
    assert.equal(createLink2.json.summary.totalQuota, 10);

    await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { circles: { registrationMode: 'invite_only' } },
    });

    const regInAdminOnly = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'charlie',
        email: 'charlie@example.com',
        password: 'Password123!',
        inviteCode: code2,
      },
    });
    assert.equal(regInAdminOnly.status, 403);
    assert.equal(regInAdminOnly.json.error, 'invite_admin_only');

    // Admin code still works in both invite_only and member_invite
    const adminInvRes = await env.api('/api/admin/reg-invites', {
      method: 'POST',
      cookie: adminCookie,
      body: { maxUses: 2, note: '官方码' },
    });
    assert.equal(adminInvRes.status, 201);
    assert.equal(adminInvRes.json.invite.issuerScope, 'admin');

    // Admin filter by scope works cleanly
    const memberScopeList = await env.api('/api/admin/reg-invites?scope=member', { cookie: adminCookie });
    assert.equal(memberScopeList.status, 200);
    assert.ok(memberScopeList.json.invites.every((i) => i.issuerScope === 'member'));
    assert.equal(memberScopeList.json.invites.length, 2);

    // 12. Switch back to member_invite, suspend Alice -> her remaining code2 automatically invalidated!
    await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { circles: { registrationMode: 'member_invite' } },
    });
    await env.api(`/api/admin/members/${encodeURIComponent(aliceRow.id)}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'suspended' },
    });

    const previewSuspended = await env.api(`/api/auth/invite-preview?code=${encodeURIComponent(code2)}`);
    assert.equal(previewSuspended.json.valid, false);
    assert.equal(previewSuspended.json.status, 'inviter_unavailable');

    const regSuspended = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'charlie',
        email: 'charlie@example.com',
        password: 'Password123!',
        inviteCode: code2,
      },
    });
    assert.equal(regSuspended.status, 403);
    assert.equal(regSuspended.json.error, 'inviter_unavailable');

    // 13. Admin code still registers Charlie cleanly in member_invite mode
    const regCharlie = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'charlie',
        displayName: 'Charlie',
        email: 'charlie@example.com',
        password: 'Password123!',
        inviteCode: adminInvRes.json.invite.code,
      },
    });
    assert.equal(regCharlie.status, 201);
    assert.equal(regCharlie.json.user.uid, 1004);
  } finally {
    await env.close();
  }
});

test('Multi-select composable registrationModes: hybrid approval+invite, open-only guard, dual-invite & empty closed', async () => {
  const env = await bootTestServer();
  try {
    const adminCookie = await env.loginAdmin();

    // Seed an active inviter (alice) and an admin code
    const regAlice = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'alice', displayName: 'Alice', email: 'alice@example.com', password: 'Password123!' },
    });
    assert.equal(regAlice.status, 201);
    const aliceCookie = regAlice.cookie;

    const adminCodeRes = await env.api('/api/admin/reg-invites', {
      method: 'POST',
      cookie: adminCookie,
      body: { maxUses: 5, note: 'hybrid-admin' },
    });
    assert.equal(adminCodeRes.status, 201);
    const adminCode = adminCodeRes.json.invite.code;

    // 1. Hybrid ['approval', 'member_invite']: codeless -> pending_approval, member link -> bypasses approval!
    const setHybrid1 = await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { circles: { registrationModes: ['approval', 'member_invite'] } },
    });
    assert.equal(setHybrid1.status, 200);
    assert.deepEqual(setHybrid1.json.settings.circles.registrationModes, ['approval', 'member_invite']);
    assert.equal(setHybrid1.json.settings.circles.registrationMode, 'approval');

    const aliceInv = await env.api('/api/auth/invites', {
      method: 'POST',
      cookie: aliceCookie,
      body: { maxUses: 3, note: 'bypass-approval' },
    });
    assert.equal(aliceInv.status, 201);
    const memberCode = aliceInv.json.invite.code;

    const strangerPending = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'stranger', email: 'stranger@example.com', password: 'Password123!' },
    });
    assert.equal(strangerPending.status, 202);
    assert.equal(strangerPending.json.pending, 'approval');

    const friendFastTrack = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'friend1', email: 'friend1@example.com', password: 'Password123!', inviteCode: memberCode },
    });
    assert.equal(friendFastTrack.status, 201);
    assert.equal(friendFastTrack.json.authenticated, true);

    // 2. Hybrid ['approval', 'invite_only']: admin code bypasses approval, member link rejected (invite_admin_only)
    await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { circles: { registrationModes: ['approval', 'invite_only'] } },
    });
    const rejectedMem = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'friend2', email: 'friend2@example.com', password: 'Password123!', inviteCode: memberCode },
    });
    assert.equal(rejectedMem.status, 403);
    assert.equal(rejectedMem.json.error, 'invite_admin_only');

    const adminFastTrack = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'friend2', email: 'friend2@example.com', password: 'Password123!', inviteCode: adminCode },
    });
    assert.equal(adminFastTrack.status, 201);
    assert.equal(adminFastTrack.json.authenticated, true);

    // 3. Pure ['open'] (member_invite explicitly unchecked): codeless works, member cannot create/use invite links
    await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { circles: { registrationModes: ['open'] } },
    });
    const createBlocked = await env.api('/api/auth/invites', {
      method: 'POST',
      cookie: aliceCookie,
      body: { maxUses: 1 },
    });
    assert.equal(createBlocked.status, 403);
    assert.equal(createBlocked.json.error, 'member_invites_disabled');

    const openNoCode = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'openuser', email: 'openuser@example.com', password: 'Password123!' },
    });
    assert.equal(openNoCode.status, 201);

    // 4. Dual invite ['invite_only', 'member_invite']: codeless blocked, both admin & member codes work
    await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { circles: { registrationModes: ['invite_only', 'member_invite'] } },
    });
    const dualBlocked = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'dualno', email: 'dualno@example.com', password: 'Password123!' },
    });
    assert.equal(dualBlocked.status, 400);
    assert.equal(dualBlocked.json.error, 'invite_required');

    const dualMember = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'dualmem', email: 'dualmem@example.com', password: 'Password123!', inviteCode: memberCode },
    });
    assert.equal(dualMember.status, 201);

    const dualAdmin = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'dualadm', email: 'dualadm@example.com', password: 'Password123!', inviteCode: adminCode },
    });
    assert.equal(dualAdmin.status, 201);

    // 5. Empty [] -> closed
    const setClosed = await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { circles: { registrationModes: [] } },
    });
    assert.equal(setClosed.status, 200);
    assert.deepEqual(setClosed.json.settings.circles.registrationModes, []);
    assert.equal(setClosed.json.settings.circles.registrationMode, 'closed');

    const closedReg = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'nobody', email: 'nobody@example.com', password: 'Password123!', inviteCode: adminCode },
    });
    assert.equal(closedReg.status, 403);
    assert.equal(closedReg.json.error, 'registration_closed');
  } finally {
    await env.close();
  }
});

test('Fine-grained invite limits: per-user expiry override, maxUsesPerLink, maxActiveLinks & admin reg-invite expireDays', async () => {
  const env = await bootTestServer();
  try {
    const adminCookie = await env.loginAdmin();

    // Seed member Alice
    const regAlice = await env.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'alice_fg', displayName: 'Alice FG', email: 'alice_fg@example.com', password: 'Password123!' },
    });
    assert.equal(regAlice.status, 201);
    const aliceCookie = regAlice.cookie;
    const aliceId = regAlice.json.user.id;

    // 1. Configure tight site caps: quota=10, expireDays=7, maxUsesPerLink=2, maxActiveLinks=2
    const setRes = await env.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: {
        circles: {
          registrationModes: ['member_invite'],
          defaultMemberInviteQuota: 10,
          memberInviteExpireDays: 7,
          memberInviteMaxUsesPerLink: 2,
          memberInviteMaxActiveLinks: 2,
        },
      },
    });
    assert.equal(setRes.status, 200);
    assert.equal(setRes.json.settings.circles.memberInviteMaxUsesPerLink, 2);
    assert.equal(setRes.json.settings.circles.memberInviteMaxActiveLinks, 2);

    // 2. Exceeding maxUsesPerLink=2 is rejected with 400 invite_max_uses_per_link_exceeded
    const overPerLink = await env.api('/api/auth/invites', {
      method: 'POST',
      cookie: aliceCookie,
      body: { maxUses: 3 },
    });
    assert.equal(overPerLink.status, 400);
    assert.equal(overPerLink.json.error, 'invite_max_uses_per_link_exceeded');

    // 3. Per-member expiry override = 0 (allow never-expiring) -> creates link with expiresAt=null
    const patchNever = await env.api(`/api/admin/members/${encodeURIComponent(aliceId)}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { inviteExpireDays: 0 },
    });
    assert.equal(patchNever.status, 200);
    assert.equal(patchNever.json.inviteExpireDays, 0);

    const invNever = await env.api('/api/auth/invites', {
      method: 'POST',
      cookie: aliceCookie,
      body: { maxUses: 1, expireDays: 0, note: 'vip-never' },
    });
    assert.equal(invNever.status, 201);
    assert.equal(invNever.json.invite.expiresAt, null);

    // 4. Per-member expiry override = 30 days -> requesting 0 (never) is clamped to 30 days
    await env.api(`/api/admin/members/${encodeURIComponent(aliceId)}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { inviteExpireDays: 30 },
    });
    const inv30 = await env.api('/api/auth/invites', {
      method: 'POST',
      cookie: aliceCookie,
      body: { maxUses: 1, expireDays: 0, note: 'vip-30' },
    });
    assert.equal(inv30.status, 201);
    assert.ok(inv30.json.invite.expiresAt);
    const diffDays = (Date.parse(inv30.json.invite.expiresAt) - Date.now()) / (24 * 60 * 60 * 1000);
    assert.ok(diffDays > 28 && diffDays <= 30.5, `Expected ~30 days, got ${diffDays}`);

    // 5. Third concurrent active link blocked by memberInviteMaxActiveLinks=2
    const invThird = await env.api('/api/auth/invites', {
      method: 'POST',
      cookie: aliceCookie,
      body: { maxUses: 1 },
    });
    assert.equal(invThird.status, 403);
    assert.equal(invThird.json.error, 'invite_active_limit');

    // 6. Reset per-member expiry override to null -> inherits global 7 days
    const patchReset = await env.api(`/api/admin/members/${encodeURIComponent(aliceId)}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { inviteExpireDays: null },
    });
    assert.equal(patchReset.status, 200);
    assert.equal(patchReset.json.inviteExpireDays, null);

    const summaryRes = await env.api('/api/auth/invites', { cookie: aliceCookie });
    assert.equal(summaryRes.json.summary.defaultExpireDays, 7);
    assert.equal(summaryRes.json.summary.customExpireDays, null);
    assert.equal(summaryRes.json.summary.maxUsesPerLink, 2);
    assert.equal(summaryRes.json.summary.maxActiveLinks, 2);

    // 7. Admin reg-invite supports convenient expireDays=14
    const admInv = await env.api('/api/admin/reg-invites', {
      method: 'POST',
      cookie: adminCookie,
      body: { maxUses: 5, expireDays: 14, note: 'admin-14d' },
    });
    assert.equal(admInv.status, 201);
    assert.ok(admInv.json.invite.expiresAt);
    const admDiff = (Date.parse(admInv.json.invite.expiresAt) - Date.now()) / (24 * 60 * 60 * 1000);
    assert.ok(admDiff > 13 && admDiff <= 14.5);
  } finally {
    await env.close();
  }
});
