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

async function createForumEnv() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-forum-test-'));
  const dbPath = join(dir, 'test.sqlite');
  const uploadsDir = join(dir, 'uploads');
  const server = createSiteServer({
    dbPath,
    uploadsDir,
    passwordHash: ADMIN_HASH,
    siteSecret: 'forum-test-secret-2026',
    allowedOrigins: [ORIGIN],
    disableBackgroundJobs: true,
    rateLimits: {
      login: [300, 60_000],
      register: [300, 60_000],
      upload: [300, 60_000],
      submit: [300, 60_000],
      profile: [300, 60_000],
    },
  });
  const { db, scheduler } = server._internals;
  setRawSetting(db, 'powCaptcha', { enabled: false, scopes: {} });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  async function api(path, { method = 'GET', cookie = '', body = undefined, headers = {} } = {}) {
    const reqHeaders = {
      origin: ORIGIN,
      ...headers,
    };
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
    return { status: res.status, json, text, cookie: cookieHeader, headers: res.headers };
  }

  async function loginAdmin() {
    const r = await api('/api/admin/login', { method: 'POST', body: { username: 'admin', password: ADMIN_PASS } });
    assert.equal(r.status, 200);
    const m = await api('/api/auth/login', { method: 'POST', body: { identifier: 'admin', password: ADMIN_PASS } });
    assert.equal(m.status, 200);
    return { adminCookie: r.cookie, memberCookie: m.cookie };
  }

  async function registerMember(username, password = 'MemberPass!2026#') {
    const r = await api('/api/auth/register', {
      method: 'POST',
      body: {
        username,
        displayName: username,
        email: `${username}@example.com`,
        password,
        acceptLegal: true,
      },
    });
    assert.equal(r.status, 201, `register ${username} failed: ${r.text}`);
    return { user: r.json.user, cookie: r.cookie };
  }

  return {
    base,
    db,
    api,
    loginAdmin,
    registerMember,
    async close() {
      scheduler?.stop?.();
      await new Promise((resolve) => server.close(resolve));
      try {
        db.close();
      } catch {
        // already closed by server close handler
      }
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('Forum Mode: sections CRUD, open direct posting, #tags, immutable floors, locateFloor, edit, read progress, bookmark, watch, global pin & essence, /me/forum & SSR', async () => {
  const env = await createForumEnv();
  try {
    const { adminCookie, memberCookie: adminMemCookie } = await env.loginAdmin();
    const alice = await env.registerMember('alice_forum');
    const bob = await env.registerMember('bob_forum');
    const carol = await env.registerMember('carol_forum');

    // 1. Default 3 sections seeded by M23 + Admin CRUD on sections
    const sec0 = await env.api('/api/admin/forum/sections', { cookie: adminCookie });
    assert.equal(sec0.status, 200);
    assert.ok(sec0.json.sections.length >= 3);

    const newSec = await env.api('/api/admin/forum/sections', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'hardware-lab', name: '硬件与网络', description: '路由、NAS 与家庭实验室', sortOrder: 5, accentColor: '#0284C7' },
    });
    assert.equal(newSec.status, 201);
    const secId = newSec.json.section.id;

    // 2. Admin creates an open public forum board & a staff_only official board
    const boardOpen = await env.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        slug: 'homelab',
        name: '家庭实验室',
        tagline: '自由讨论硬件与折腾心得',
        visibility: 'public',
        sectionId: secId,
        sortOrder: 1,
        accentColor: '#0284C7',
        postPolicy: 'all_members',
      },
    });
    assert.equal(boardOpen.status, 201);

    const boardNotice = await env.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        slug: 'forum-news',
        name: '站务公告',
        tagline: '仅版主与管理员可发帖',
        visibility: 'public',
        sectionId: secId,
        sortOrder: 2,
        postPolicy: 'staff_only',
      },
    });
    assert.equal(boardNotice.status, 201);

    // 3. Open Forum Model: Alice posts directly in homelab WITHOUT joining first!
    const detailBefore = await env.api('/api/forum/boards/homelab', { cookie: alice.cookie });
    assert.equal(detailBefore.status, 200);
    assert.equal(detailBefore.json.canPost, true);
    assert.equal(detailBefore.json.circle.postPolicy, 'all_members');
    assert.equal(detailBefore.json.circle.sectionSlug, 'hardware-lab');

    // Alice blocked from posting on staff_only board
    const staffOnlyBlocked = await env.api('/api/forum/boards/forum-news/threads', {
      method: 'POST',
      cookie: alice.cookie,
      body: { title: 'Trying to post in notice board', contentMd: 'Should be rejected' },
    });
    assert.equal(staffOnlyBlocked.status, 403);
    assert.equal(staffOnlyBlocked.json.error, 'posting_restricted');

    // Alice creates thread with 6 tags -> normalized & capped at 5
    const t1Res = await env.api('/api/forum/boards/homelab/threads', {
      method: 'POST',
      cookie: alice.cookie,
      body: {
        title: 'PVE 虚拟化与 ZFS 缓存调优实战',
        contentMd: '分享一套低功耗小主机的存储与网络折腾经验。',
        tags: ['#PVE', 'ZFS', 'pve', 'HomeLab', 'Linux', 'Docker', 'ExtraIgnored'],
      },
    });
    assert.equal(t1Res.status, 201);
    const threadId = t1Res.json.thread.id;
    assert.deepEqual(t1Res.json.thread.tags, ['PVE', 'ZFS', 'HomeLab', 'Linux', 'Docker']);
    assert.equal(t1Res.json.thread.lastFloorNum, 1);

    // Lightweight board watch toggle
    const watchBoard = await env.api('/api/forum/boards/homelab/watch', { method: 'POST', cookie: bob.cookie });
    assert.equal(watchBoard.status, 200);
    assert.equal(watchBoard.json.isWatching, true);
    assert.ok(watchBoard.json.watcherCount >= 1);

    // 4. Bob watches & bookmarks the thread, then multiple replies test immutable floor_num
    const bmRes = await env.api(`/api/threads/${threadId}/bookmark`, { method: 'POST', cookie: bob.cookie });
    assert.equal(bmRes.status, 200);
    assert.equal(bmRes.json.bookmarked, true);
    assert.equal(bmRes.json.bookmarkCount, 1);

    const wRes = await env.api(`/api/threads/${threadId}/watch`, { method: 'POST', cookie: bob.cookie });
    assert.equal(wRes.status, 200);
    assert.equal(wRes.json.watching, true);

    // Bob marks read at floor #1 BEFORE new replies arrive
    const read1 = await env.api(`/api/threads/${threadId}/read`, {
      method: 'POST',
      cookie: bob.cookie,
      body: { lastReadFloor: 1 },
    });
    assert.equal(read1.status, 200);
    assert.equal(read1.json.readState.unreadCount, 0);

    // Carol posts floor #2, Alice posts floor #3 (OP), Carol posts floor #4 quoting floor #2
    const r2 = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: carol.cookie,
      body: { bodyMd: '二楼占座，ARC 内存上限你设了多少？' },
    });
    assert.equal(r2.status, 201);
    assert.equal(r2.json.reply.floorNum, 2);

    const r3 = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: alice.cookie,
      body: { bodyMd: '楼主补充：32G 内存下我把 ARC 限制在 8G。' },
    });
    assert.equal(r3.status, 201);
    assert.equal(r3.json.reply.floorNum, 3);

    const r4 = await env.api(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: carol.cookie,
      body: {
        bodyMd: '> 引用 #2\n> 追问一下 SSD 磨损情况。',
        quoteReplyId: r2.json.reply.id,
        quoteFloorNum: 2,
      },
    });
    assert.equal(r4.status, 201);
    assert.equal(r4.json.reply.floorNum, 4);
    assert.equal(r4.json.reply.quoteFloorNum, 2);

    // 5. Bob received thread_watch_reply notification & sees unreadCount = 3 (firstUnreadFloor = 2) in lobby!
    const bobNotifs = await env.api('/api/notifications?limit=20', { cookie: bob.cookie });
    assert.equal(bobNotifs.status, 200);
    assert.ok((bobNotifs.json.items || bobNotifs.json.notifications || []).some((n) => n.type === 'thread_watch_reply' && n.threadId === threadId));

    const lobbyForBob = await env.api('/api/forum/lobby?tag=pve&page=1&pageSize=10', { cookie: bob.cookie });
    assert.equal(lobbyForBob.status, 200);
    assert.equal(lobbyForBob.json.total, 1);
    assert.equal(lobbyForBob.json.page, 1);
    assert.ok(lobbyForBob.json.telemetry.todayThreads >= 1);
    assert.ok(lobbyForBob.json.hotTags.some((t) => t.tag === 'pve'));
    assert.ok(lobbyForBob.json.sections.some((s) => s.slug === 'hardware-lab'));
    const lobbyItem = lobbyForBob.json.threads[0];
    assert.equal(lobbyItem.readState.unreadCount, 3);
    assert.equal(lobbyItem.readState.firstUnreadFloor, 2);
    assert.equal(lobbyItem.bookmarked, true);
    assert.equal(lobbyItem.watching, true);
    assert.ok(lobbyItem.participants.length >= 2);

    // 6. Thread floor sort (desc), OP-only filter, and locateFloor elevator jump
    const descView = await env.api(`/api/threads/${threadId}?sort=desc&page=1&pageSize=2`, { cookie: bob.cookie });
    assert.equal(descView.status, 200);
    assert.deepEqual(descView.json.replies.map((r) => r.floorNum), [4, 3]);
    assert.equal(descView.json.totalPages, 2);
    assert.equal(descView.json.floorAnchors.length, 3);

    const opOnlyView = await env.api(`/api/threads/${threadId}?onlyAuthor=1`, { cookie: bob.cookie });
    assert.equal(opOnlyView.status, 200);
    assert.deepEqual(opOnlyView.json.replies.map((r) => r.floorNum), [3]);

    const locateRes = await env.api(`/api/threads/${threadId}?sort=asc&pageSize=2&locateFloor=4`, { cookie: bob.cookie });
    assert.equal(locateRes.status, 200);
    assert.equal(locateRes.json.resolvedPage, 2);
    assert.equal(locateRes.json.locatedFloor, 4);
    assert.deepEqual(locateRes.json.replies.map((r) => r.floorNum), [4]);

    // 7. Reply editing (author allowed, non-author 403)
    const editForbidden = await env.api(`/api/replies/${r2.json.reply.id}`, {
      method: 'PATCH',
      cookie: bob.cookie,
      body: { bodyMd: 'Hacked edit' },
    });
    assert.equal(editForbidden.status, 403);

    const editOk = await env.api(`/api/replies/${r2.json.reply.id}`, {
      method: 'PATCH',
      cookie: carol.cookie,
      body: { bodyMd: '二楼占座（已补充）：ARC 内存上限你设了多少？' },
    });
    assert.equal(editOk.status, 200);
    assert.equal(editOk.json.reply.editCount, 1);
    assert.ok(editOk.json.reply.editedAt);

    // 8. Global Pin & Essence moderation
    const globalPinForbidden = await env.api(`/api/threads/${threadId}/moderate`, {
      method: 'POST',
      cookie: alice.cookie,
      body: { action: 'global_pin' },
    });
    assert.equal(globalPinForbidden.status, 403);

    const globalPinOk = await env.api(`/api/threads/${threadId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'global_pin' },
    });
    assert.equal(globalPinOk.status, 200);

    const essenceOk = await env.api(`/api/threads/${threadId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'essence', reason: '硬核实战干货' },
    });
    assert.equal(essenceOk.status, 200);

    const essenceFeed = await env.api('/api/forum/lobby?filter=essence');
    assert.equal(essenceFeed.status, 200);
    assert.equal(essenceFeed.json.threads.length, 1);
    assert.equal(essenceFeed.json.threads[0].globalPinned, true);
    assert.equal(essenceFeed.json.threads[0].isEssence, true);

    // 8b. Cross-board global pin visibility, ordering, filter isolation & restricted board security
    const noticeThreadRes = await env.api('/api/forum/boards/forum-news/threads', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { title: '站务板块本版置顶说明', contentMd: '本版置顶应排在全站置顶下方。' },
    });
    assert.equal(noticeThreadRes.status, 201);
    const noticeThreadId = noticeThreadRes.json.thread.id;
    const localPinRes = await env.api(`/api/threads/${noticeThreadId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'pin' },
    });
    assert.equal(localPinRes.status, 200);

    // Other public board sees homelab's global pin FIRST, above its own local pin
    const otherBoardGuest = await env.api('/api/forum/boards/forum-news/threads');
    assert.equal(otherBoardGuest.status, 200);
    assert.equal(otherBoardGuest.json.total, 2);
    assert.equal(otherBoardGuest.json.threads[0].id, threadId);
    assert.equal(otherBoardGuest.json.threads[0].globalPinned, true);
    assert.equal(otherBoardGuest.json.threads[0].circleSlug, 'homelab');
    assert.equal(otherBoardGuest.json.threads[1].id, noticeThreadId);
    assert.equal(otherBoardGuest.json.threads[1].pinned, true);

    // Scoped lobby filtered by another board also includes global pin at top
    const lobbyByOtherBoard = await env.api('/api/forum/lobby?circle=forum-news');
    assert.equal(lobbyByOtherBoard.status, 200);
    assert.equal(lobbyByOtherBoard.json.threads[0].id, threadId);
    assert.equal(lobbyByOtherBoard.json.threads[1].id, noticeThreadId);

    // Board-specific filters (essence / search) must NOT be polluted by unrelated cross-board global pins
    const otherBoardEssence = await env.api('/api/forum/boards/forum-news/threads?filter=essence');
    assert.equal(otherBoardEssence.status, 200);
    assert.equal(otherBoardEssence.json.threads.length, 0);

    // Restricted board global pin MUST NOT leak to guests or non-members on public boards
    const boardRestricted = await env.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        slug: 'vip-lounge',
        name: '私密内测区',
        tagline: '仅授权成员可见',
        visibility: 'restricted',
        joinMode: 'approval',
      },
    });
    assert.equal(boardRestricted.status, 201);
    const vipThreadRes = await env.api('/api/forum/boards/vip-lounge/threads', {
      method: 'POST',
      cookie: adminMemCookie,
      body: { title: '私密板块内部全站置顶', contentMd: '不应泄露给未加入的公开板块访客。' },
    });
    assert.equal(vipThreadRes.status, 201);
    const vipThreadId = vipThreadRes.json.thread.id;
    const vipGlobalPin = await env.api(`/api/threads/${vipThreadId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'global_pin' },
    });
    assert.equal(vipGlobalPin.status, 200);

    const otherBoardForBob = await env.api('/api/forum/boards/forum-news/threads', { cookie: bob.cookie });
    assert.equal(otherBoardForBob.status, 200);
    assert.equal(otherBoardForBob.json.threads.some((t) => t.id === vipThreadId), false);
    assert.equal(otherBoardForBob.json.threads[0].id, threadId);

    const otherBoardForAdmin = await env.api('/api/forum/boards/forum-news/threads', { cookie: adminMemCookie });
    assert.equal(otherBoardForAdmin.status, 200);
    assert.equal(otherBoardForAdmin.json.threads.some((t) => t.id === vipThreadId), true);

    const ssrOtherBoard = await env.api('/f/forum-news');
    assert.equal(ssrOtherBoard.status, 200);
    assert.ok(ssrOtherBoard.text.includes(`/t/${threadId}`));
    assert.equal(ssrOtherBoard.text.includes(`/t/${vipThreadId}`), false);

    // Cleanup restricted global pin so later counts stay clean
    const vipUnpin = await env.api(`/api/threads/${vipThreadId}/moderate`, {
      method: 'POST',
      cookie: adminMemCookie,
      body: { action: 'global_unpin' },
    });
    assert.equal(vipUnpin.status, 200);
    const otherBoardAfterUnpin = await env.api('/api/forum/boards/forum-news/threads', { cookie: adminMemCookie });
    assert.equal(otherBoardAfterUnpin.json.threads.some((t) => t.id === vipThreadId), false);

    // 9. /api/me/forum 5-tab aggregation
    const meBookmarks = await env.api('/api/me/forum?tab=bookmarks', { cookie: bob.cookie });
    assert.equal(meBookmarks.status, 200);
    assert.equal(meBookmarks.json.counts.bookmarks, 1);
    assert.equal(meBookmarks.json.counts.watches, 1);
    assert.equal(meBookmarks.json.counts.boards, 1);
    assert.equal(meBookmarks.json.items.length, 1);

    const meReplies = await env.api('/api/me/forum?tab=replies', { cookie: carol.cookie });
    assert.equal(meReplies.status, 200);
    assert.equal(meReplies.json.counts.replies, 2);

    // 10. Deleting a section never deletes boards or threads
    const delSec = await env.api(`/api/admin/forum/sections/${secId}`, { method: 'DELETE', cookie: adminCookie });
    assert.equal(delSec.status, 200);
    const boardStillThere = await env.api('/api/forum/boards/homelab');
    assert.equal(boardStillThere.status, 200);
    assert.equal(boardStillThere.json.circle.sectionId, null);

    // 11. Short SSR routes (/forum, /forum/tag/pve, /f/homelab, /t/:id) + legacy compatibility & sitemap
    const ssrForum = await env.api('/forum');
    assert.equal(ssrForum.status, 200);
    assert.ok(ssrForum.text.includes('/forum'));

    const ssrLegacy = await env.api('/circles');
    assert.equal(ssrLegacy.status, 200);
    assert.ok(ssrLegacy.text.includes('rel="canonical" href="') && ssrLegacy.text.includes('/forum"'));

    const ssrBoard = await env.api('/f/homelab');
    assert.equal(ssrBoard.status, 200);
    assert.ok(ssrBoard.text.includes('家庭实验室'));

    const ssrThread = await env.api(`/t/${threadId}`);
    assert.equal(ssrThread.status, 200);
    assert.ok(ssrThread.text.includes('DiscussionForumPosting'));
    assert.ok(ssrThread.text.includes(`/t/${threadId}`));

    const ssrLegacyThread = await env.api(`/c/homelab/t/${threadId}`);
    assert.equal(ssrLegacyThread.status, 200);
    assert.ok(ssrLegacyThread.text.includes(`/t/${threadId}`));

    const sitemap = await env.api('/sitemap.xml');
    assert.equal(sitemap.status, 200);
    assert.ok(sitemap.text.includes('/forum</loc>'));
    assert.ok(sitemap.text.includes('/f/homelab</loc>'));
    assert.ok(sitemap.text.includes(`/t/${threadId}</loc>`));
    assert.ok(sitemap.text.includes('/forum/tag/pve</loc>'));
  } finally {
    await env.close();
  }
});
