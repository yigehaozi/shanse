import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';
import { setRawSetting } from './settings.mjs';

const ORIGIN = 'http://127.0.0.1:5173';
const ADMIN_PASS = 'AdminPass!2026#';
const ADMIN_HASH = await hashPassword(ADMIN_PASS);

async function createEnv() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-notif-test-'));
  const dbPath = join(dir, 'test.sqlite');
  const uploadsDir = join(dir, 'uploads');
  const server = createSiteServer({
    dbPath,
    uploadsDir,
    passwordHash: ADMIN_HASH,
    siteSecret: 'notif-coverage-secret-2026',
    allowedOrigins: [ORIGIN],
    disableBackgroundJobs: true,
    rateLimits: {
      login: [400, 60_000],
      register: [400, 60_000],
      upload: [400, 60_000],
      submit: [400, 60_000],
      profile: [400, 60_000],
      like: [400, 60_000],
    },
  });
  const { db, scheduler } = server._internals;
  setRawSetting(db, 'powCaptcha', { enabled: false, scopes: {} });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  async function api(path, { method = 'GET', cookie = '', body = undefined, headers = {} } = {}) {
    const reqHeaders = { origin: ORIGIN, ...headers };
    if (cookie) reqHeaders.cookie = cookie;
    let payload;
    if (body !== undefined) {
      reqHeaders['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${base}${path}`, { method, headers: reqHeaders, body: payload });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, json, text, cookie: cookieHeader };
  }

  async function loginAdmin() {
    const r = await api('/api/admin/login', { method: 'POST', body: { username: 'admin', password: ADMIN_PASS } });
    assert.equal(r.status, 200);
    const bridge = await api('/api/admin/profile/community-session', { method: 'POST', cookie: r.cookie, body: {} });
    assert.equal(bridge.status, 200);
    return { adminCookie: r.cookie, adminMemCookie: bridge.cookie };
  }

  async function registerMember(username, emailAddr, extra = {}) {
    const r = await api('/api/auth/register', {
      method: 'POST',
      body: {
        username,
        displayName: username.toUpperCase(),
        email: emailAddr,
        password: 'MemberPass!2026#',
        acceptLegal: true,
        ...extra,
      },
    });
    assert.ok(r.status === 201 || r.status === 202, `register ${username} got ${r.status}: ${r.text}`);
    const row = db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)').get(username);
    return { status: r.status, cookie: r.cookie, user: row, json: r.json };
  }

  function listNotifs(userId, type = null) {
    if (type) {
      return db
        .prepare('SELECT * FROM user_notifications WHERE recipient_id = ? AND type = ? ORDER BY created_at DESC, rowid DESC')
        .all(userId, type);
    }
    return db
      .prepare('SELECT * FROM user_notifications WHERE recipient_id = ? ORDER BY created_at DESC, rowid DESC')
      .all(userId);
  }

  async function cleanup() {
    scheduler?.stop?.();
    await new Promise((resolve) => server.close(resolve));
    try {
      db.close();
    } catch {
      /* already closed by server close hook */
    }
    rmSync(dir, { recursive: true, force: true });
  }

  return { db, api, loginAdmin, registerMember, listNotifs, cleanup };
}

test('P0 Forum moderation notifications: move, pin/unpin, global_pin, lock/unlock, unessence, hide/publish/delete, reply mod, report hide, pending_review & circle_restored', async () => {
  const env = await createEnv();
  try {
    const { adminCookie, adminMemCookie } = await env.loginAdmin();
    const author = await env.registerMember('author1', 'author1@test.local');
    const reporter = await env.registerMember('reporter1', 'reporter1@test.local');
    const adminRow = env.db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();

    // Ensure two public boards exist
    const b1 = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'board-alpha', name: '技术交流区', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(b1.status, 201);
    const b2 = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'board-beta', name: '资源分享区', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(b2.status, 201);
    const boardBId = b2.json.circle.id;

    // Author posts a thread in board-alpha
    const th = await env.api('/api/circles/board-alpha/threads', {
      method: 'POST',
      cookie: author.cookie,
      body: { title: 'SQLite WAL 迁移实录', contentMd: '这是一篇用来测试通知覆盖率的帖子正文。', kind: 'discussion' },
    });
    assert.equal(th.status, 201);
    const threadId = th.json.thread.id;

    // 1. Move thread to board-beta -> author gets thread_moved pointing to target board
    const mv = await env.api(`/api/threads/${threadId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'move', targetCircleSlug: 'board-beta', reason: '内容更契合资源分享区' },
    });
    assert.equal(mv.status, 200);
    const movedNotifs = env.listNotifs(author.user.id, 'thread_moved');
    assert.equal(movedNotifs.length, 1);
    assert.equal(movedNotifs[0].circle_id, boardBId);
    assert.equal(movedNotifs[0].thread_id, threadId);
    assert.equal(movedNotifs[0].link_url, `/t/${threadId}`);
    assert.ok(movedNotifs[0].title.includes('资源分享区'));
    assert.ok(movedNotifs[0].excerpt.includes('内容更契合资源分享区'));

    // 2. Pin, Unpin, Global Pin, Global Unpin -> 4 thread_pinned notifications (duplicate pin skipped)
    for (const action of ['pin', 'pin', 'unpin', 'global_pin', 'global_unpin']) {
      const r = await env.api(`/api/threads/${threadId}/moderate`, {
        method: 'POST',
        cookie: adminMemCookie,
        body: { action },
      });
      assert.equal(r.status, 200);
    }
    const pinnedNotifs = env.listNotifs(author.user.id, 'thread_pinned');
    assert.equal(pinnedNotifs.length, 4);

    // 3. Lock & Unlock -> 2 thread_locked notifications
    for (const action of ['lock', 'unlock']) {
      const r = await env.api(`/api/threads/${threadId}/moderate`, {
        method: 'POST',
        cookie: adminMemCookie,
        body: { action, reason: '维护讨论秩序' },
      });
      assert.equal(r.status, 200);
    }
    assert.equal(env.listNotifs(author.user.id, 'thread_locked').length, 2);

    // 4. Essence -> Unessence -> Hide -> Publish (restore)
    await env.api(`/api/threads/${threadId}/moderate`, { method: 'POST', cookie: adminMemCookie, body: { action: 'essence' } });
    await env.api(`/api/threads/${threadId}/moderate`, { method: 'POST', cookie: adminMemCookie, body: { action: 'unessence', reason: '调整推荐' } });
    await env.api(`/api/threads/${threadId}/moderate`, { method: 'POST', cookie: adminMemCookie, body: { action: 'hide', reason: '暂存审查' } });
    await env.api(`/api/threads/${threadId}/moderate`, { method: 'POST', cookie: adminMemCookie, body: { action: 'publish', reason: '复审通过' } });
    assert.equal(env.listNotifs(author.user.id, 'thread_essence').length, 1);
    assert.equal(env.listNotifs(author.user.id, 'thread_moderated').length, 3);

    // 5. Mod edits and deletes another member's reply -> 2 reply_moderated notifications
    const rep = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: author.cookie,
      body: { bodyMd: '作者补充说明' },
    });
    assert.equal(rep.status, 201);
    const replyId = rep.json.reply.id;
    const modEdit = await env.api(`/api/replies/${replyId}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { bodyMd: '作者补充说明（已脱敏）' },
    });
    assert.equal(modEdit.status, 200);
    const modDel = await env.api(`/api/replies/${replyId}`, {
      method: 'DELETE',
      cookie: adminMemCookie,
    });
    assert.equal(modDel.status, 200);
    assert.equal(env.listNotifs(author.user.id, 'reply_moderated').length, 2);

    // 6. Admin resolves report with contentAction='hide' -> notifies BOTH reporter (report_resolved) AND author (thread_moderated)
    const repSubmit = await env.api('/api/circles/board-beta/reports', {
      method: 'POST',
      cookie: reporter.cookie,
      body: { targetType: 'thread', targetId: threadId, reason: 'offtopic', detail: '偏题' },
    });
    assert.equal(repSubmit.status, 201);
    const reportId = repSubmit.json.reportId;
    const resolveRes = await env.api(`/api/admin/circles/reports/${reportId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'resolved', contentAction: 'hide', resolutionNote: '核实后暂隐藏' },
    });
    assert.equal(resolveRes.status, 200);
    assert.equal(env.listNotifs(reporter.user.id, 'report_resolved').length, 1);
    assert.equal(env.listNotifs(author.user.id, 'thread_moderated').length, 4);

    // 7. Member mute -> unmute (circle_restored) & localized role change (no raw 'moderator')
    await env.api('/api/circles/board-beta/join', { method: 'POST', cookie: author.cookie, body: {} });
    await env.api(`/api/circles/board-beta/members/${author.user.id}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { status: 'muted', muteHours: 12, reason: '冷静期' },
    });
    await env.api(`/api/circles/board-beta/members/${author.user.id}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { status: 'active', reason: '已提前解禁' },
    });
    await env.api(`/api/circles/board-beta/members/${author.user.id}`, {
      method: 'PATCH',
      cookie: adminMemCookie,
      body: { role: 'moderator' },
    });
    assert.equal(env.listNotifs(author.user.id, 'circle_restored').length, 1);
    const roleNotifs = env.listNotifs(author.user.id, 'circle_role_changed');
    assert.equal(roleNotifs.length, 1);
    assert.ok(roleNotifs[0].title.includes('版主'));
    assert.ok(!roleNotifs[0].title.includes('moderator'));

    // 8. Word filter review mode -> pending_review notifies moderators/admin
    env.db.prepare('INSERT INTO words (id, text, normalized, enabled) VALUES (?, ?, ?, 1)').run(
      'w-review-test',
      'forbidden-trigger-xyz',
      'forbidden-trigger-xyz',
    );
    const circlesCfgRow = env.db.prepare("SELECT value_json FROM site_settings WHERE key = 'circles'").get();
    const curCirclesCfg = circlesCfgRow ? JSON.parse(circlesCfgRow.value_json) : {};
    setRawSetting(env.db, 'circles', { ...curCirclesCfg, wordFilterAction: 'review' });
    const pendingTh = await env.api('/api/circles/board-alpha/threads', {
      method: 'POST',
      cookie: reporter.cookie,
      body: { title: '触发待审测试', contentMd: '包含 forbidden-trigger-xyz 的内容', kind: 'discussion' },
    });
    assert.equal(pendingTh.status, 202);
    assert.ok(env.listNotifs(adminRow.id, 'pending_review').length >= 1);
  } finally {
    await env.cleanup();
  }
});

test('P1 + B1 + P2 notifications: quote, boost, blog comments, economy-market fix, UID/invite, reaction 24h dedupe, board watch & security_alert', async () => {
  const env = await createEnv();
  try {
    const { adminCookie, adminMemCookie } = await env.loginAdmin();
    const alice = await env.registerMember('alice1', 'alice1@test.local');
    const bob = await env.registerMember('bob1', 'bob1@test.local');
    const carol = await env.registerMember('carol1', 'carol1@test.local');

    // Create a board & have bob enable new-thread alerts while carol keeps default watch (notifyNewThread=false)
    const brd = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { slug: 'notif-board', name: '通知实验室', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(brd.status, 201);

    const bobWatch = await env.api('/api/forum/boards/notif-board/watch', {
      method: 'POST',
      cookie: bob.cookie,
      body: { notifyNewThread: true },
    });
    assert.equal(bobWatch.status, 200);
    assert.equal(bobWatch.json.isWatching, true);
    assert.equal(bobWatch.json.notifyNewThread, true);

    const carolWatch = await env.api('/api/forum/boards/notif-board/watch', {
      method: 'POST',
      cookie: carol.cookie,
      body: {},
    });
    assert.equal(carolWatch.status, 200);
    assert.equal(carolWatch.json.isWatching, true);
    assert.equal(carolWatch.json.notifyNewThread, false);

    // 1. Alice posts an event thread -> ONLY bob receives board_watch_thread!
    const evThread = await env.api('/api/circles/notif-board/threads', {
      method: 'POST',
      cookie: alice.cookie,
      body: {
        title: '周末架构线下沙龙',
        contentMd: '欢迎大家报名参加。',
        kind: 'event',
        event: {
          startsAt: new Date(Date.now() + 86400_000).toISOString(),
          mode: 'online',
          location: '线上会议',
        },
      },
    });
    assert.equal(evThread.status, 201);
    const threadId = evThread.json.thread.id;
    assert.equal(env.listNotifs(bob.user.id, 'board_watch_thread').length, 1);
    assert.equal(env.listNotifs(carol.user.id, 'board_watch_thread').length, 0);

    // 2. Bob RSVPs 'going' -> Alice receives event_rsvp (toggling within 24h dedupes!)
    const rsvp1 = await env.api(`/api/threads/${threadId}/event/rsvp`, {
      method: 'POST',
      cookie: bob.cookie,
      body: { status: 'going', note: '准时参加' },
    });
    assert.equal(rsvp1.status, 200);
    await env.api(`/api/threads/${threadId}/event/rsvp`, { method: 'POST', cookie: bob.cookie, body: { status: 'not_going' } });
    await env.api(`/api/threads/${threadId}/event/rsvp`, { method: 'POST', cookie: bob.cookie, body: { status: 'going' } });
    assert.equal(env.listNotifs(alice.user.id, 'event_rsvp').length, 1);

    // 3. Reaction + 24h anti-spam dedupe
    const react1 = await env.api(`/api/threads/${threadId}/react`, {
      method: 'POST',
      cookie: bob.cookie,
      body: { kind: 'insight' },
    });
    assert.equal(react1.status, 200);
    await env.api(`/api/threads/${threadId}/react`, { method: 'POST', cookie: bob.cookie, body: { kind: 'insight' } });
    await env.api(`/api/threads/${threadId}/react`, { method: 'POST', cookie: bob.cookie, body: { kind: 'insight' } });
    assert.equal(env.listNotifs(alice.user.id, 'content_reaction').length, 1);

    // 4. Reply quoting another floor (top-level reply with quoteReplyId) -> quoted floor author receives reply_quoted
    const bobReply = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: bob.cookie,
      body: { bodyMd: '二楼核心观点' },
    });
    assert.equal(bobReply.status, 201);
    const carolQuote = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: carol.cookie,
      body: { bodyMd: '> 二楼核心观点\n\n非常赞同！', quoteReplyId: bobReply.json.reply.id, quoteFloorNum: 2 },
    });
    assert.equal(carolQuote.status, 201);
    assert.equal(env.listNotifs(bob.user.id, 'reply_quoted').length, 1);

    // 5. Admin boosts (bump & highlight) Alice's thread -> Alice receives 2 thread_boosted notifications
    // Give admin coins so bump/highlight succeed cleanly
    env.db.prepare("UPDATE users SET coin_balance = 10000 WHERE role = 'admin'").run();
    const bumpRes = await env.api(`/api/threads/${threadId}/bump`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { useVoucher: false },
    });
    assert.equal(bumpRes.status, 200);
    const hlRes = await env.api(`/api/threads/${threadId}/highlight`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { useVoucher: false },
    });
    assert.equal(hlRes.status, 200);
    assert.equal(env.listNotifs(alice.user.id, 'thread_boosted').length, 2);

    // 6. B1 fix: Admin grants medal, revokes medal, grants avatar frame, assigns UID -> all persist in user_notifications!
    const grantMedal = await env.api('/api/admin/economy/medals/grant', {
      method: 'POST',
      cookie: adminCookie,
      body: { target: 'alice1', medalKey: 'm_featured_beacon', note: '特邀贡献' },
    });
    assert.equal(grantMedal.status, 200);
    const grantFrame = await env.api('/api/admin/economy/frames/grant', {
      method: 'POST',
      cookie: adminCookie,
      body: { target: 'alice1', frameKey: 'frame_vermilion', note: '特别馈赠' },
    });
    assert.equal(grantFrame.status, 200);
    const revokeMedal = await env.api('/api/admin/economy/medals/revoke', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: alice.user.id, medalKey: 'm_featured_beacon' },
    });
    assert.equal(revokeMedal.status, 200);
    const assignUid = await env.api('/api/admin/uids/assign', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: alice.user.id, uid: 88888 },
    });
    assert.equal(assignUid.status, 200);

    const aliceMilestones = env.listNotifs(alice.user.id, 'coin_milestone');
    assert.ok(aliceMilestones.some((n) => n.title.includes('获授荣誉勋章')), 'medal grant notification must persist');
    assert.ok(aliceMilestones.some((n) => n.title.includes('获赠典藏头像框')), 'frame grant notification must persist');
    const aliceAdjust = env.listNotifs(alice.user.id, 'coin_admin_adjust');
    assert.ok(aliceAdjust.some((n) => n.title.includes('撤回')), 'medal revoke notification must persist');
    const aliceAccount = env.listNotifs(alice.user.id, 'account_notice');
    assert.ok(aliceAccount.some((n) => n.title.includes('88888')), 'UID assign notification must persist');

    // 7. Blog comment in-app reply, @mention & moderation approval notifications
    setRawSetting(env.db, 'commentModeration', 'auto_publish');
    const postRes = await env.api('/api/admin/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: { title: '通知联动测试文章', slug: 'notif-blog-post', contentMd: '文章正文', status: 'published', allowComments: true },
    });
    assert.equal(postRes.status, 201);
    const c1 = await env.api('/api/blog/posts/notif-blog-post/comments', {
      method: 'POST',
      cookie: alice.cookie,
      body: { name: 'ALICE1', body: '这是一条文章评论', seed: '11111111-1111-4111-8111-111111111111', requestId: '22222222-2222-4222-8222-222222222222' },
    });
    assert.equal(c1.status, 201);
    const c2 = await env.api('/api/blog/posts/notif-blog-post/comments', {
      method: 'POST',
      cookie: bob.cookie,
      body: {
        name: 'BOB1',
        body: '回复你的评论，顺便 @carol1 来看看',
        replyToId: c1.json.id,
        seed: '33333333-3333-4333-8333-333333333333',
        requestId: '44444444-4444-4444-8444-444444444444',
      },
    });
    assert.equal(c2.status, 201);
    assert.equal(env.listNotifs(alice.user.id, 'post_comment_reply').length, 1);
    assert.equal(env.listNotifs(carol.user.id, 'mention').length, 1);

    // Pending blog comment approved -> comment_approved
    setRawSetting(env.db, 'commentModeration', 'pre_moderated');
    const c3 = await env.api('/api/blog/posts/notif-blog-post/comments', {
      method: 'POST',
      cookie: carol.cookie,
      body: { name: 'CAROL1', body: '待审评论测试', seed: '55555555-5555-4555-8555-555555555555', requestId: '66666666-6666-4666-8666-666666666666' },
    });
    assert.equal(c3.status, 201);
    assert.equal(c3.json.status, 'pending');
    const appr = await env.api(`/api/admin/comments/${c3.json.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'published' },
    });
    assert.equal(appr.status, 200);
    assert.equal(env.listNotifs(carol.user.id, 'comment_approved').length, 1);

    // 8. Invite redeemed & Security alert (password change)
    env.db.prepare('UPDATE users SET invite_quota = 5 WHERE id = ?').run(alice.user.id);
    const inv = await env.api('/api/auth/invites', { method: 'POST', cookie: alice.cookie, body: { note: '邀请好友' } });
    assert.equal(inv.status, 201);
    const dave = await env.registerMember('dave1', 'dave1@test.local', { inviteCode: inv.json.invite.code });
    assert.equal(dave.status, 201);
    assert.equal(env.listNotifs(alice.user.id, 'invite_redeemed').length, 1);

    const pwdChange = await env.api('/api/auth/profile/password', {
      method: 'POST',
      cookie: dave.cookie,
      body: { currentPassword: 'MemberPass!2026#', newPassword: 'NewMemberPass!2026#', revokeOthers: false },
    });
    assert.equal(pwdChange.status, 200);
    assert.equal(env.listNotifs(dave.user.id, 'security_alert').length, 1);
  } finally {
    await env.cleanup();
  }
});

test('Granular user notification subcategory preferences: validation, selective opt-out & security_alert immunity', async () => {
  const env = await createEnv();
  try {
    const { adminCookie, adminMemCookie } = await env.loginAdmin();
    const alice = await env.registerMember('gran_alice', 'gran_alice@test.local');
    const bob = await env.registerMember('gran_bob', 'gran_bob@test.local');

    // Create two boards for move & reaction tests
    const b1 = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { name: '粒度甲', slug: 'gran-a', tagline: '测试甲', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(b1.status, 201);
    const b2 = await env.api('/api/circles', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { name: '粒度乙', slug: 'gran-b', tagline: '测试乙', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(b2.status, 201);
    const boardBId = b2.json.circle.id;

    // 1. Profile returns empty disabledTypes by default
    const prof0 = await env.api('/api/auth/profile', { cookie: alice.cookie });
    assert.equal(prof0.status, 200);
    assert.deepEqual(prof0.json.prefs.disabledTypes, []);

    // 2. Invalid subkey is rejected with 400
    const badPatch = await env.api('/api/notifications/prefs', {
      method: 'PATCH',
      cookie: alice.cookie,
      body: { disabledTypes: ['nonexistent_key'] },
    });
    assert.equal(badPatch.status, 400);

    // 3. Opt out of reactions, thread_lifecycle, and economy_honors while keeping parent toggles ON
    const patch1 = await env.api('/api/notifications/prefs', {
      method: 'PATCH',
      cookie: alice.cookie,
      body: { disabledTypes: ['reactions', 'thread_lifecycle', 'economy_honors'] },
    });
    assert.equal(patch1.status, 200);
    assert.deepEqual(patch1.json.prefs.disabledTypes, ['reactions', 'thread_lifecycle', 'economy_honors']);

    // Alice publishes a thread
    const th = await env.api('/api/circles/gran-a/threads', {
      method: 'POST',
      cookie: alice.cookie,
      body: { title: '细粒度开关验证帖', contentMd: '测试正文内容', kind: 'discussion' },
    });
    assert.equal(th.status, 201);
    const threadId = th.json.thread.id;

    // Bob reacts -> muted by `reactions` opt-out
    const reactRes = await env.api(`/api/threads/${threadId}/react`, {
      method: 'POST',
      cookie: bob.cookie,
      body: { kind: 'insight' },
    });
    assert.equal(reactRes.status, 200);
    assert.equal(env.listNotifs(alice.user.id, 'content_reaction').length, 0);

    // Bob replies -> still delivered because `forum_replies` is enabled
    const repRes = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: bob.cookie,
      body: { bodyMd: '这是正常回复，应继续收到' },
    });
    assert.equal(repRes.status, 201);
    assert.equal(env.listNotifs(alice.user.id, 'thread_reply').length, 1);

    // Admin moves thread -> muted by `thread_lifecycle` opt-out
    const moveRes = await env.api(`/api/threads/${threadId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'move', targetCircleId: boardBId },
    });
    assert.equal(moveRes.status, 200);
    assert.equal(env.listNotifs(alice.user.id, 'thread_moved').length, 0);

    // Admin assigns UID -> still delivered because `account_invites` is enabled
    const uidRes = await env.api('/api/admin/uids/assign', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: alice.user.id, uid: 77777 },
    });
    assert.equal(uidRes.status, 200);
    assert.equal(env.listNotifs(alice.user.id, 'account_notice').length, 1);

    // Admin grants medal -> muted by `economy_honors` opt-out
    const medalRes = await env.api('/api/admin/economy/medals/grant', {
      method: 'POST',
      cookie: adminCookie,
      body: { target: 'gran_alice', medalKey: 'm_featured_beacon', note: '应被静音' },
    });
    assert.equal(medalRes.status, 200);
    assert.equal(env.listNotifs(alice.user.id, 'coin_milestone').length, 0);

    // Admin boosts thread -> still delivered because `thread_boosts` is enabled
    env.db.prepare("UPDATE users SET coin_balance = 10000 WHERE role = 'admin'").run();
    const bumpRes = await env.api(`/api/threads/${threadId}/bump`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { useVoucher: false },
    });
    assert.equal(bumpRes.status, 200);
    assert.equal(env.listNotifs(alice.user.id, 'thread_boosted').length, 1);

    // Even with all governance turned OFF, security_alert is still delivered in-app
    const muteGov = await env.api('/api/notifications/prefs', {
      method: 'PATCH',
      cookie: alice.cookie,
      body: { inappGovernance: false },
    });
    assert.equal(muteGov.status, 200);
    const pwdRes = await env.api('/api/auth/profile/password', {
      method: 'POST',
      cookie: alice.cookie,
      body: { currentPassword: 'MemberPass!2026#', newPassword: 'NewMemberPass!2026#', revokeOthers: false },
    });
    assert.equal(pwdRes.status, 200);
    assert.equal(env.listNotifs(alice.user.id, 'security_alert').length, 1);

    // 4. Re-enable `thread_lifecycle` & `inappGovernance` -> pin now delivers
    const reenable = await env.api('/api/notifications/prefs', {
      method: 'PATCH',
      cookie: alice.cookie,
      body: { inappGovernance: true, disabledTypes: [] },
    });
    assert.equal(reenable.status, 200);
    assert.deepEqual(reenable.json.prefs.disabledTypes, []);

    const pinRes = await env.api(`/api/threads/${threadId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'pin' },
    });
    assert.equal(pinRes.status, 200);
    assert.equal(env.listNotifs(alice.user.id, 'thread_pinned').length, 1);
  } finally {
    await env.cleanup();
  }
});
