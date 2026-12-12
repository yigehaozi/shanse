import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashPassword, signCircleNotifyUnsubToken } from './auth.mjs';
import { createSiteServer } from './app.mjs';
import {
  performDailyCheckin,
  performMakeupCheckin,
  rollCheckinCritMultiplier,
  runWeeklyEconomyDigests,
  transferTip,
} from './economy.mjs';
import {
  DEFAULT_ECONOMY_LEVELS,
  DEFAULT_MEDALS,
  DEFAULT_SHOP_ITEMS,
  DEFAULT_WHEEL_SEGMENTS,
  MEDAL_AUTO_RULES,
  VALID_FRAME_KEYS,
  shiftBizDate,
  getBizDate,
} from './economy-config.mjs';
import { openDatabase } from './db.mjs';
import { computeHiLoOptions, evaluateBlackjackHand } from './economy-games.mjs';

const ORIGIN = 'http://127.0.0.1:5173';
const SITE_SECRET = 'economy-test-secret-0123456789abcdef';

async function startHarness() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-eco-test-'));
  const passwordHash = await hashPassword('AdminPass!2026');
  const sentEmails = [];
  const mailTransport = {
    async sendMail(msg) {
      sentEmails.push(msg);
      return { messageId: `mock-${sentEmails.length}` };
    },
  };
  const server = createSiteServer({
    dbPath: join(dir, 'test.sqlite'),
    uploadsDir: join(dir, 'uploads'),
    passwordHash,
    siteSecret: SITE_SECRET,
    siteUrl: 'https://example.com',
    allowedOrigins: [ORIGIN],
    disableBackgroundJobs: true,
    mailTransport,
    rateLimits: {
      login: [100, 60_000],
      register: [100, 60_000],
      submit: [200, 60_000],
      profile: [200, 60_000],
      like: [200, 60_000],
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const { db, notify } = server._internals;

  // Enable SMTP in settings so email queueing activates with mock transport
  const smtpRaw = db.prepare("SELECT value_json FROM site_settings WHERE key = 'smtp'").get();
  const smtpObj = smtpRaw ? JSON.parse(smtpRaw.value_json) : {};
  db.prepare("UPDATE site_settings SET value_json = ? WHERE key = 'smtp'").run(
    JSON.stringify({ ...smtpObj, enabled: true, host: 'smtp.mock.local', fromEmail: 'no-reply@Shanse' }),
  );
  // Disable geo block & PoW in economy-only test fixture so rapid member registrations stay deterministic
  const geoRaw = db.prepare("SELECT value_json FROM site_settings WHERE key = 'geoAccess'").get();
  if (geoRaw) {
    const geoObj = JSON.parse(geoRaw.value_json);
    db.prepare("UPDATE site_settings SET value_json = ? WHERE key = 'geoAccess'").run(
      JSON.stringify({ ...geoObj, enabled: false }),
    );
  }
  db.prepare(
    "INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('powCaptcha', ?, ?)",
  ).run(JSON.stringify({ enabled: false }), new Date().toISOString());
  // Enable auto-publish for comments & guestbook where desired (we also test pre_moderated explicitly)

  async function api(path, { method = 'GET', body, cookie = '', raw = false } = {}) {
    const headers = { Origin: ORIGIN };
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    const cookieStr = setCookies.map((c) => c.split(';')[0]).join('; ');
    if (raw) {
      const buf = Buffer.from(await res.arrayBuffer());
      return { status: res.status, text: buf.toString('utf8'), rawBuf: buf, headers: res.headers, cookie: cookieStr };
    }
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json, headers: res.headers, cookie: cookieStr };
  }

  async function loginAdmin() {
    const res = await api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'AdminPass!2026' },
    });
    assert.equal(res.status, 200);
    return res.cookie;
  }

  async function registerMember(username, email, inviteCode = '') {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username,
        displayName: username.toUpperCase(),
        email,
        password: 'MemberPass!2026',
        ...(inviteCode ? { inviteCode } : {}),
      },
    });
    assert.equal(res.status, 201, `register ${username} failed: ${JSON.stringify(res.json)}`);
    // Mark email verified for email notification tests
    db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      res.json.user.id,
    );
    return { user: res.json.user, cookie: res.cookie };
  }

  async function cleanup() {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }

  return { db, notify, api, loginAdmin, registerMember, sentEmails, cleanup };
}

test('1. Dynamic config & level ladder hot-reconfiguration (zero hardcoding)', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: alice, cookie: aliceCookie } = await h.registerMember('alice', 'alice@test.local');
    // Default register bonus is +50 SS
    assert.equal(alice.coinBalance, 50);

    // Hot-update economy config: custom currency name, check-in reward, and custom level ladder!
    const getCfg = await h.api('/api/admin/economy/settings', { cookie: adminCookie });
    assert.equal(getCfg.status, 200);
    const customCfg = structuredClone(getCfg.json.economy);
    customCfg.currencyNameZh = '灵石';
    customCfg.currencySymbol = 'LS';
    customCfg.rewards.checkinDay1_2 = 25;
    customCfg.sinks.bumpThreadCost = 18;
    customCfg.levels[1].nameZh = '青云';
    customCfg.levels[1].minEarned = 70;
    customCfg.levels[1].upgradeCost = 20;
    customCfg.levels[1].dailyCap = 150;
    customCfg.levels[1].bonusInviteQuota = 2;

    const putCfg = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { economy: customCfg },
    });
    assert.equal(putCfg.status, 200);
    assert.equal(putCfg.json.economy.currencySymbol, 'LS');
    assert.equal(putCfg.json.economy.levels[1].minEarned, 70);

    // Public bootstrap immediately reflects dynamic config
    const boot = await h.api('/api/blog/bootstrap');
    assert.equal(boot.status, 200);
    assert.equal(boot.json.settings.economy.currencyNameZh, '灵石');
    assert.equal(boot.json.settings.economy.rewards.checkinDay1_2, 25);

    // Alice checks in -> gets the NEW dynamic +25 LS (total 75, earned 75 >= 70!)
    const checkin = await h.api('/api/economy/checkin', { method: 'POST', cookie: aliceCookie, body: {} });
    assert.equal(checkin.status, 200);
    assert.equal(checkin.json.reward, 25);
    assert.equal(checkin.json.balanceAfter, 75);

    // Duplicate check-in today is blocked
    const dupCheckin = await h.api('/api/economy/checkin', { method: 'POST', cookie: aliceCookie, body: {} });
    assert.equal(dupCheckin.status, 409);
    assert.equal(dupCheckin.json.error, 'already_checked_in');

    // Alice ascends to custom LV.2 青云 (minEarned 70, upgradeCost 20, +2 invite quota!)
    const lvUp = await h.api('/api/economy/level-up', { method: 'POST', cookie: aliceCookie, body: {} });
    assert.equal(lvUp.status, 200);
    assert.equal(lvUp.json.toLevel, 2);
    assert.equal(lvUp.json.levelInfo.nameZh, '青云');
    assert.equal(lvUp.json.cost, 20);
    assert.equal(lvUp.json.balanceAfter, 55);
    assert.equal(lvUp.json.summary.dailyCap.limit, 150);
    assert.equal(lvUp.json.summary.benefits.inviteQuota, 7); // default 5 + 2 bonus!

    // Reset to defaults restores 山石 / SS cleanly
    const resetRes = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { reset: true },
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.json.economy.currencyNameZh, '山石');
    assert.equal(resetRes.json.economy.currencySymbol, 'SS');
  } finally {
    await h.cleanup();
  }
});

test('2. Full faucets, pending-approval awards, clawbacks, makeup check-in & invite bonus', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: inviter, cookie: inviterCookie } = await h.registerMember('inviter', 'inviter@test.local');

    // Inviter creates a member invite code
    const invCreate = await h.api('/api/auth/invites', {
      method: 'POST',
      cookie: inviterCookie,
      body: { maxUses: 1, note: 'eco invite' },
    });
    assert.equal(invCreate.status, 201);
    const inviteCode = invCreate.json.invite.code;

    // Invitee registers using code -> inviter gets +30 SS, invitee gets +50 register + +20 invitee = 70 SS
    const { user: bob, cookie: bobCookie } = await h.registerMember('bob', 'bob@test.local', inviteCode);
    assert.equal(bob.coinBalance, 70);
    const invSummary = await h.api('/api/economy/summary', { cookie: inviterCookie });
    assert.equal(invSummary.json.balance, 50 + 30);

    // Create a published blog post as admin
    const postRes = await h.api('/api/admin/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: { title: 'Shanshi Test Post', slug: 'shanshi-test-post', contentMd: 'Hello economy world!', status: 'published' },
    });
    assert.equal(postRes.status, 201);

    // Default commentModeration is pre_moderated: Bob submits a comment (pending -> 0 reward yet)
    const cmtRes = await h.api('/api/blog/posts/shanshi-test-post/comments', {
      method: 'POST',
      cookie: bobCookie,
      body: {
        body: '这是一条非常认真撰写的长评论，用来测试审核后补发山石。',
        seed: '11111111-1111-4111-8111-111111111111',
        requestId: '22222222-2222-4222-8222-222222222222',
      },
    });
    assert.equal(cmtRes.status, 201);
    assert.equal(cmtRes.json.status, 'pending');
    const cmtId = cmtRes.json.id;
    assert.equal((await h.api('/api/economy/summary', { cookie: bobCookie })).json.balance, 70);

    // Admin approves comment -> Bob receives +5 SS!
    const approveCmt = await h.api(`/api/admin/comments/${cmtId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'published' },
    });
    assert.equal(approveCmt.status, 200);
    assert.equal((await h.api('/api/economy/summary', { cookie: bobCookie })).json.balance, 75);

    // Admin deletes comment -> Bob's +5 SS is automatically clawed back to 70!
    const delCmt = await h.api(`/api/admin/comments/${cmtId}`, {
      method: 'DELETE',
      cookie: adminCookie,
      body: {},
    });
    assert.equal(delCmt.status, 200);
    assert.equal((await h.api('/api/economy/summary', { cookie: bobCookie })).json.balance, 70);

    // Guestbook: logged-in member post -> pending -> admin approve awards +5 SS -> delete claws back!
    const gbRes = await h.api('/api/guestbook/messages', {
      method: 'POST',
      cookie: bobCookie,
      body: {
        body: '在山色留言墙留下一个测试足迹！',
        seed: '33333333-3333-4333-8333-333333333333',
        requestId: '44444444-4444-4444-8444-444444444444',
      },
    });
    assert.equal(gbRes.status, 201);
    const gbId = gbRes.json.id;
    await h.api(`/api/guestbook/admin/messages/${gbId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'published' },
    });
    assert.equal((await h.api('/api/economy/summary', { cookie: bobCookie })).json.balance, 75);
    await h.api(`/api/guestbook/admin/messages/${gbId}`, {
      method: 'DELETE',
      cookie: adminCookie,
      body: {},
    });
    assert.equal((await h.api('/api/economy/summary', { cookie: bobCookie })).json.balance, 70);

    // Makeup check-in stone: simulate check-in 2 days ago, miss yesterday, rescue yesterday today!
    const todayBiz = getBizDate(new Date(), 'Asia/Shanghai');
    const twoDaysAgo = shiftBizDate(todayBiz, -2);
    h.db
      .prepare('INSERT INTO coin_checkins (user_id, checkin_date, streak_day, reward_amount, is_makeup, created_at) VALUES (?, ?, 2, 10, 0, ?)')
      .run(bob.id, twoDaysAgo, new Date().toISOString());
    const makeup = performMakeupCheckin(h.db, bob.id);
    assert.equal(makeup.ok, true);
    assert.equal(makeup.cost, 20);
    assert.equal(makeup.streakDay, 3); // bridged day-before-yesterday (2) -> yesterday (3)!
    assert.equal(makeup.reward, 15); // day 3 reward!
    // Check in today now -> streak continues to 4 (+15)!
    const todayCi = performDailyCheckin(h.db, bob.id);
    assert.equal(todayCi.streakDay, 4);
    assert.equal(todayCi.reward, 15);
  } finally {
    await h.cleanup();
  }
});

test('3. Four-dimensional sinks: tips, Q&A bounty, bump/highlight, resource unlock, seal/quotas/username & no level demotion', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: author, cookie: authorCookie } = await h.registerMember('creator', 'creator@test.local');
    const { user: reader, cookie: readerCookie } = await h.registerMember('reader', 'reader@test.local');

    // Admin grants coins so both can exercise all 4 sink dimensions
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: author.id, delta: 1000, reason: '测试初始资金' },
    });
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: reader.id, delta: 1000, reason: '测试读者资金' },
    });

    // Create a public circle
    const circleRes = await h.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'shanshi-lab', name: '山石工坊', visibility: 'public', joinMode: 'open', allowMemberThreads: true },
    });
    assert.equal(circleRes.status, 201);
    await h.api('/api/circles/shanshi-lab/join', { method: 'POST', cookie: authorCookie, body: {} });
    await h.api('/api/circles/shanshi-lab/join', { method: 'POST', cookie: readerCookie, body: {} });

    // A) Question thread with 50 SS bounty + add 30 SS bounty -> reader answers -> accepted -> wins 25 + 80 = 105 SS!
    const qThread = await h.api('/api/circles/shanshi-lab/threads', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        kind: 'question',
        title: '如何设计零硬编码的社区货币？',
        contentMd: '我想了解数据库事务约束与后台动态热配的最佳实践方案，长度足够二十字。',
        bountyAmount: 50,
      },
    });
    assert.equal(qThread.status, 201);
    assert.equal(qThread.json.thread.bountyAmount, 50);
    assert.equal(qThread.json.thread.bountyStatus, 'open');
    assert.equal(qThread.json.coinReward.delta, 10);

    const addB = await h.api(`/api/threads/${qThread.json.thread.id}/bounty/add`, {
      method: 'POST',
      cookie: authorCookie,
      body: { amount: 30 },
    });
    assert.equal(addB.status, 200);
    assert.equal(addB.json.bountyAmount, 80);

    const ansRes = await h.api(`/api/threads/${qThread.json.thread.id}/replies`, {
      method: 'POST',
      cookie: readerCookie,
      body: { bodyMd: '采用 SQLite BEGIN IMMEDIATE 原子事务 + site_settings 动态配置！' },
    });
    assert.equal(ansRes.status, 201);
    assert.equal(ansRes.json.coinReward.delta, 4);

    const readerBeforeAccept = (await h.api('/api/economy/summary', { cookie: readerCookie })).json.balance;
    const acceptRes = await h.api(`/api/threads/${qThread.json.thread.id}/accept-reply`, {
      method: 'POST',
      cookie: authorCookie,
      body: { replyId: ansRes.json.reply.id },
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.json.qaCoinReward.delta, 25);
    assert.equal(acceptRes.json.bountySettled.amount, 80);
    const readerAfterAccept = (await h.api('/api/economy/summary', { cookie: readerCookie })).json.balance;
    assert.equal(readerAfterAccept - readerBeforeAccept, 105);

    // B) Question thread deleted before accept -> bounty refunded without inflating earnedTotal!
    const q2 = await h.api('/api/circles/shanshi-lab/threads', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        kind: 'question',
        title: '临时悬赏帖删除退款验证',
        contentMd: '这是一个用于测试删除悬赏帖时全额原路退回山石且不虚增累计修为的主题。',
        bountyAmount: 40,
      },
    });
    assert.equal(q2.status, 201);
    const earnedBeforeDel = (await h.api('/api/economy/summary', { cookie: authorCookie })).json.earnedTotal;
    const balBeforeDel = (await h.api('/api/economy/summary', { cookie: authorCookie })).json.balance;
    const delQ2 = await h.api(`/api/threads/${q2.json.thread.id}`, { method: 'DELETE', cookie: authorCookie });
    assert.equal(delQ2.status, 200);
    const afterDel = (await h.api('/api/economy/summary', { cookie: authorCookie })).json;
    // +40 bounty refund - 10 thread reward clawback = +30 net balance; earnedTotal dropped by 10 (refund did NOT inflate earned!)
    assert.equal(afterDel.balance, balBeforeDel + 40 - 10);
    assert.equal(afterDel.earnedTotal, earnedBeforeDel - 10);

    // C) Paid Resource Thread Unlock (40 SS -> 90% = 36 SS creator, 4 SS burned, permanent unlock!)
    const rThread = await h.api('/api/circles/shanshi-lab/threads', {
      method: 'POST',
      cookie: authorCookie,
      body: {
        kind: 'resource',
        title: '瑞士工业设计系统完整源码包',
        contentMd: '公开简介部分：包含全套 0px 锐角设计令牌与手绘图标网格规范说明。',
        resource: { url: 'https://example.com/resources/kit', category: 'design', pricing: 'free' },
        unlockPrice: 40,
        lockedContentMd: 'SECRET_DOWNLOAD_TOKEN_2026_SHANSHI',
      },
    });
    assert.equal(rThread.status, 201);
    const rId = rThread.json.thread.id;

    // Reader cannot see locked content before unlocking
    const beforeUnlock = await h.api(`/api/threads/${rId}`, { cookie: readerCookie });
    assert.equal(beforeUnlock.json.thread.hasLockedContent, true);
    assert.equal(beforeUnlock.json.thread.isUnlocked, false);
    assert.equal(beforeUnlock.json.thread.lockedContentHtml, null);

    const authorBalBeforeUnlock = (await h.api('/api/economy/summary', { cookie: authorCookie })).json.balance;
    const unlockRes = await h.api(`/api/threads/${rId}/unlock`, { method: 'POST', cookie: readerCookie, body: {} });
    assert.equal(unlockRes.status, 200);
    assert.equal(unlockRes.json.pricePaid, 40);
    assert.equal(unlockRes.json.creatorShare, 36);
    assert.equal(unlockRes.json.burned, 4);
    assert.match(unlockRes.json.lockedContentHtml, /SECRET_DOWNLOAD_TOKEN_2026_SHANSHI/);
    assert.equal(
      (await h.api('/api/economy/summary', { cookie: authorCookie })).json.balance,
      authorBalBeforeUnlock + 36,
    );

    // Re-fetching thread shows permanently unlocked content without paying again
    const afterUnlock = await h.api(`/api/threads/${rId}`, { cookie: readerCookie });
    assert.equal(afterUnlock.json.thread.isUnlocked, true);
    assert.match(afterUnlock.json.thread.lockedContentHtml, /SECRET_DOWNLOAD_TOKEN_2026_SHANSHI/);

    // D) Bump thread (cooldown enforced) & 24h Highlight card & LV.3 5% discount!
    // Ascend author LV.1 -> LV.2 (25 SS) -> LV.3 (50 SS, 5% item discount!)
    assert.equal((await h.api('/api/economy/level-up', { method: 'POST', cookie: authorCookie, body: {} })).status, 200);
    assert.equal((await h.api('/api/economy/level-up', { method: 'POST', cookie: authorCookie, body: {} })).status, 200);

    const bumpRes = await h.api(`/api/threads/${rId}/bump`, { method: 'POST', cookie: authorCookie, body: {} });
    assert.equal(bumpRes.status, 200);
    assert.equal(bumpRes.json.discountPct, 5);
    assert.equal(bumpRes.json.cost, 14); // round(15 * 0.95) = 14!

    const bumpCooldown = await h.api(`/api/threads/${rId}/bump`, { method: 'POST', cookie: authorCookie, body: {} });
    assert.equal(bumpCooldown.status, 429);
    assert.equal(bumpCooldown.json.error, 'bump_cooldown');

    const hiRes = await h.api(`/api/threads/${rId}/highlight`, { method: 'POST', cookie: authorCookie, body: {} });
    assert.equal(hiRes.status, 200);
    assert.equal(hiRes.json.cost, 48); // round(50 * 0.95) = 48!

    // E) Tipping: blocks self-tip, transfers peer-to-peer, updates tips summary
    const selfTip = await h.api('/api/economy/tip', {
      method: 'POST',
      cookie: authorCookie,
      body: { targetType: 'thread', targetId: rId, amount: 10 },
    });
    assert.equal(selfTip.status, 400);
    assert.equal(selfTip.json.error, 'cannot_tip_self');

    const tipOk = await h.api('/api/economy/tip', {
      method: 'POST',
      cookie: readerCookie,
      body: { targetType: 'thread', targetId: rId, amount: 20, message: '干货满满！' },
    });
    assert.equal(tipOk.status, 200);
    assert.equal(tipOk.json.netReceived, 20);
    assert.equal(tipOk.json.targetStats.totalAmount, 20);

    // F) Utility Redemptions: custom seal (with word filter check), invite quota, circle quota, username change
    await h.api('/api/guestbook/admin/words', {
      method: 'POST',
      cookie: adminCookie,
      body: { text: '违禁词', enabled: true },
    });
    const badSeal = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: authorCookie,
      body: { kind: 'custom_seal', text: '违禁词印' },
    });
    assert.equal(badSeal.status, 400);
    assert.equal(badSeal.json.error, 'blocked_word');

    const goodSeal = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: authorCookie,
      body: { kind: 'custom_seal', text: '观山印' },
    });
    assert.equal(goodSeal.status, 200);
    assert.equal(goodSeal.json.cost, 80);
    assert.equal(goodSeal.json.customSeal, '观山印');

    const invRedeem = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: authorCookie,
      body: { kind: 'invite_quota' },
    });
    assert.equal(invRedeem.status, 200);
    assert.equal(invRedeem.json.inviteQuota, 6);

    // By default in Forum Mode, circle_quota is retired (disabled in shop) and creationPolicy is staff_only
    const cirRetired = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: authorCookie,
      body: { kind: 'circle_quota' },
    });
    assert.equal(cirRetired.status, 404);
    assert.equal(cirRetired.json.error, 'shop_item_not_found');

    // Re-enable circle_quota in shop -> staff_only still gates it with 403
    const market3 = await h.api('/api/admin/economy/market', { cookie: adminCookie });
    await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        economy: {
          shopItems: market3.json.economy.shopItems.map((i) =>
            i.key === 'circle_quota' ? { ...i, enabled: true } : i,
          ),
        },
      },
    });
    const cirBlocked = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: authorCookie,
      body: { kind: 'circle_quota' },
    });
    assert.equal(cirBlocked.status, 403);
    assert.equal(cirBlocked.json.error, 'circle_quota_policy_disabled');

    // Enable member circle creation -> circle_quota redeem succeeds
    const enableCircleCreate = await h.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { circles: { creationPolicy: 'verified_quota' } },
    });
    assert.equal(enableCircleCreate.status, 200);

    const cirRedeem = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: authorCookie,
      body: { kind: 'circle_quota' },
    });
    assert.equal(cirRedeem.status, 200);
    assert.equal(cirRedeem.json.circleQuota, 2);

    const renRes = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: authorCookie,
      body: { kind: 'change_username', username: 'shanshi_master' },
    });
    assert.equal(renRes.status, 200);
    assert.equal(renRes.json.username, 'shanshi_master');

    // Verify spending never demoted coin_level (still LV.3!)
    const finalSummary = await h.api('/api/economy/summary', { cookie: authorCookie });
    assert.equal(finalSummary.json.levelState.level, 3);
  } finally {
    await h.cleanup();
  }
});

test('4. Ledger filters, CSV export, L1 vs L2 notifications, 10-min email cooldown, weekly digest & HMAC unsubscribe', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: sender, cookie: senderCookie } = await h.registerMember('sender', 'sender@test.local');
    const { user: receiver, cookie: receiverCookie } = await h.registerMember('receiver', 'receiver@test.local');
    const { user: silentUser } = await h.registerMember('silent', 'silent@test.local');

    // Create a post authored by receiver so sender can tip it
    const p = await h.api('/api/admin/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: { title: 'Notice Test Article', slug: 'notice-test-article', contentMd: 'Body text here.', status: 'published' },
    });
    assert.equal(p.status, 201);
    h.db.prepare('UPDATE posts SET author_id = ? WHERE id = ?').run(receiver.id, p.json.post.id);

    // L1 event (daily check-in): should NOT create any inbox notification or send any email!
    await h.api('/api/economy/checkin', { method: 'POST', cookie: receiverCookie, body: {} });
    await h.notify.processDueJobs();
    const notifAfterL1 = await h.api('/api/notifications?group=economy', { cookie: receiverCookie });
    assert.equal(notifAfterL1.json.items.length, 0);
    assert.equal(h.sentEmails.length, 0);

    // L2 Tip below instant email threshold (5 SS < default 10 SS): writes inbox, skips email!
    const smallTip = await h.api('/api/economy/tip', {
      method: 'POST',
      cookie: senderCookie,
      body: { targetType: 'post', targetId: p.json.post.id, amount: 5, message: '小额致谢' },
    });
    assert.equal(smallTip.status, 200);
    await h.notify.processDueJobs();
    const notifAfterSmall = await h.api('/api/notifications?group=economy', { cookie: receiverCookie });
    assert.equal(notifAfterSmall.json.items.length, 1);
    assert.equal(notifAfterSmall.json.items[0].type, 'coin_tip');
    assert.equal(h.sentEmails.length, 0);

    // L2 High-value tip (15 SS >= 10 SS): writes inbox AND queues 1 instant email!
    const bigTip1 = await h.api('/api/economy/tip', {
      method: 'POST',
      cookie: senderCookie,
      body: { targetType: 'post', targetId: p.json.post.id, amount: 15, message: '大额赞赏 1' },
    });
    assert.equal(bigTip1.status, 200);
    await h.notify.processDueJobs();
    assert.equal(h.sentEmails.length, 1);
    assert.equal(h.sentEmails[0].to, 'receiver@test.local');

    // Second high-value tip within 10-min cooldown: writes inbox, SKIPS email (anti-spam)!
    const bigTip2 = await h.api('/api/economy/tip', {
      method: 'POST',
      cookie: senderCookie,
      body: { targetType: 'post', targetId: p.json.post.id, amount: 15, message: '大额赞赏 2' },
    });
    assert.equal(bigTip2.status, 200);
    await h.notify.processDueJobs();
    assert.equal(h.sentEmails.length, 1); // still 1 due to 10-min cooldown!

    // After 11 minutes, a third high-value tip DOES trigger email again!
    const elevenMinLater = new Date(Date.now() + 11 * 60 * 1000);
    transferTip(h.db, h.notify, {
      senderId: sender.id,
      targetType: 'post',
      targetId: p.json.post.id,
      amount: 10,
      message: '冷却后赞赏',
      nowDate: elevenMinLater,
    });
    await h.notify.processDueJobs();
    assert.equal(h.sentEmails.length, 2);

    // Ledger filtering & CSV export
    const ledgerIn = await h.api('/api/economy/ledger?period=month&flow=in&category=tip_bounty', {
      cookie: receiverCookie,
    });
    assert.equal(ledgerIn.status, 200);
    assert.equal(ledgerIn.json.items.length, 4);
    assert.equal(ledgerIn.json.summary.income, 5 + 15 + 15 + 10);

    const csvResEn = await h.api('/api/economy/ledger/export?period=all&lang=en', {
      cookie: receiverCookie,
      raw: true,
    });
    assert.equal(csvResEn.status, 200);
    assert.match(csvResEn.headers.get('content-type') || '', /text\/csv/i);
    assert.ok(csvResEn.text.startsWith('\uFEFFTime,Type,Description,Delta (SS),Balance (SS),Category,Counterparty,Source Link'));
    assert.match(csvResEn.text, /Tip Received/);
    assert.match(csvResEn.text, /Tips & Bounties/);
    assert.match(csvResEn.text, /https?:\/\/.+\/posts\/notice-test-article/);
    assert.doesNotMatch(csvResEn.text, /\btip_received\b/);

    const csvResZh = await h.api('/api/economy/ledger/export?period=all&lang=zh', {
      cookie: receiverCookie,
      raw: true,
    });
    assert.equal(csvResZh.status, 200);
    assert.ok(csvResZh.text.startsWith('\uFEFF时间,类型,事由与关联,变动 (SS),余额 (SS),业务分类,对手方,关联链接'));
    assert.match(csvResZh.text, /收到赠石/);
    assert.match(csvResZh.text, /打赏与悬赏/);

    const csvResJa = await h.api('/api/economy/ledger/export?period=all&lang=ja', {
      cookie: receiverCookie,
      raw: true,
    });
    assert.equal(csvResJa.status, 200);
    assert.ok(csvResJa.text.startsWith('\uFEFF日時,種別,事由・関連,変動 (SS),残高 (SS),カテゴリ,相手,関連リンク'));
    assert.match(csvResJa.text, /投げ銭受取/);

    const adminCsvZh = await h.api('/api/admin/economy/ledger/export?lang=zh', {
      cookie: adminCookie,
      raw: true,
    });
    assert.equal(adminCsvZh.status, 200);
    assert.ok(adminCsvZh.text.startsWith('\uFEFF时间,用户,类型,说明,变动 (SS),结余 (SS),业务分类,用户名,UID,关联链接'));
    assert.doesNotMatch(adminCsvZh.text, /\btip_received\b/);

    // Weekly digest: opt BOTH receiver and silentUser into emailEconomyDigest
    // Move silentUser's ledger entries older than 7 days so silentUser has 0 activity in past 7d
    h.db
      .prepare('UPDATE coin_ledger SET biz_date = ? WHERE user_id = ?')
      .run('2020-01-01', silentUser.id);
    // Put receiver's ledger entries on yesterday so they fall in the past-7-days digest window
    const yesterday = shiftBizDate(getBizDate(new Date(), 'Asia/Shanghai'), -1);
    h.db
      .prepare('UPDATE coin_ledger SET biz_date = ? WHERE user_id = ?')
      .run(yesterday, receiver.id);

    await h.api('/api/notifications/prefs', {
      method: 'PATCH',
      cookie: receiverCookie,
      body: { emailEconomyDigest: true },
    });
    h.db
      .prepare(
        `INSERT INTO user_notification_prefs (user_id, email_economy_digest, updated_at)
         VALUES (?, 1, ?)
         ON CONFLICT(user_id) DO UPDATE SET email_economy_digest = 1`,
      )
      .run(silentUser.id, new Date().toISOString());

    const digestRun = runWeeklyEconomyDigests(h.db, h.notify, { force: true });
    assert.equal(digestRun.sent, 1);
    assert.equal(digestRun.skippedEmpty, 1);
    await h.notify.processDueJobs();
    assert.equal(h.sentEmails.length, 3);
    assert.equal(h.sentEmails[2].to, 'receiver@test.local');
    assert.match(h.sentEmails[2].subject, /周报/);

    // Re-running digest in the same ISO week is idempotent (0 sent)
    const digestDup = runWeeklyEconomyDigests(h.db, h.notify, { force: true });
    assert.equal(digestDup.sent, 0);

    // One-click HMAC unsubscribe turns off BOTH email_economy_events AND email_economy_digest!
    const unsubToken = signCircleNotifyUnsubToken(receiver.id, SITE_SECRET);
    const unsubRes = await h.api('/api/notifications/unsubscribe', {
      method: 'POST',
      body: { token: unsubToken },
    });
    assert.equal(unsubRes.status, 200);
    const prefsRow = h.db
      .prepare('SELECT email_economy_events, email_economy_digest FROM user_notification_prefs WHERE user_id = ?')
      .get(receiver.id);
    assert.equal(prefsRow.email_economy_events, 0);
    assert.equal(prefsRow.email_economy_digest, 0);
  } finally {
    await h.cleanup();
  }
});

test('5. Ecosystem 2.0 Shop, Bag vouchers, 2x Check-in Boost & Avatar Frame Cosmetics', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: alice, cookie: aliceCookie } = await h.registerMember('alice_shop', 'aliceshop@test.local');

    // Grant balance for testing shop items
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: alice.id, delta: 1500, reason: '市集测试资金' },
    });

    // Fetch public/authed shop catalog (84 items: 34 functional + 50 avatar frames)
    const shop0 = await h.api('/api/economy/shop', { cookie: aliceCookie });
    assert.equal(shop0.status, 200);
    assert.equal(shop0.json.items.length, DEFAULT_SHOP_ITEMS.filter((i) => i.enabled !== false).length);

    // Buy consumables & permanent frame
    const buyBump = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'bump_pass', quantity: 1 },
    });
    assert.equal(buyBump.status, 200);
    assert.equal(buyBump.json.cost, 15);
    assert.equal(buyBump.json.newOwnedQty, 1);

    const buyHi72 = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'highlight_card_72h', quantity: 1 },
    });
    assert.equal(buyHi72.status, 200);
    assert.equal(buyHi72.json.cost, 120);

    const buyBoost = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'double_checkin_card', quantity: 1 },
    });
    assert.equal(buyBoost.status, 200);
    assert.equal(buyBoost.json.cost, 45);

    const buyMakeup = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'makeup_card', quantity: 1 },
    });
    assert.equal(buyMakeup.status, 200);

    const buyFrame = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'frame_caliper', quantity: 1 },
    });
    assert.equal(buyFrame.status, 200);
    assert.equal(buyFrame.json.cost, 280);

    // Duplicate permanent frame purchase is rejected
    const dupFrame = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'frame_caliper', quantity: 1 },
    });
    assert.equal(dupFrame.status, 409);
    assert.equal(dupFrame.json.error, 'item_already_owned');

    // Equip frame -> hydrated in /api/auth/me and public profile
    const equipRes = await h.api('/api/economy/bag/equip-frame', {
      method: 'POST',
      cookie: aliceCookie,
      body: { frameKey: 'frame_caliper' },
    });
    assert.equal(equipRes.status, 200);
    assert.equal(equipRes.json.avatarFrame, 'frame_caliper');

    const meRes = await h.api('/api/auth/session', { cookie: aliceCookie });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.user.avatarFrame, 'frame_caliper');

    const pubProfile = await h.api('/api/blog/users/alice_shop');
    assert.equal(pubProfile.status, 200);
    assert.equal(pubProfile.json.profile.member.avatarFrame, 'frame_caliper');

    // Activate double_checkin_card -> 3 days of 2x check-in!
    const useBoost = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'double_checkin_card' },
    });
    assert.equal(useBoost.status, 200);
    assert.equal(useBoost.json.checkinBoostRemaining, 3);

    // Perform daily check-in -> receives 2x Day-1 reward (20 SS instead of 10 SS) & boost drops to 2!
    const ci = await h.api('/api/economy/checkin', { method: 'POST', cookie: aliceCookie, body: {} });
    assert.equal(ci.status, 200);
    assert.equal(ci.json.reward, 20);
    assert.equal(ci.json.boosted, true);
    assert.equal(ci.json.summary.benefits.checkinBoostRemaining, 2);

    // Create circle & thread -> bump & 72h highlight consume bag vouchers (0 SS deducted!)
    await h.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'bag-lab', name: '行囊实验圈', visibility: 'public', joinMode: 'open', allowMemberThreads: true },
    });
    await h.api('/api/circles/bag-lab/join', { method: 'POST', cookie: aliceCookie, body: {} });
    const th = await h.api('/api/circles/bag-lab/threads', {
      method: 'POST',
      cookie: aliceCookie,
      body: {
        kind: 'discussion',
        title: '行囊道具券抵扣测试主题',
        contentMd: '用来验证行囊里的顶帖券和72小时加亮卡可以零山石消耗直接核销生效。',
      },
    });
    assert.equal(th.status, 201);
    const tid = th.json.thread.id;

    const balBeforeVoucher = (await h.api('/api/economy/summary', { cookie: aliceCookie })).json.balance;
    const bumpVoucher = await h.api(`/api/threads/${tid}/bump`, { method: 'POST', cookie: aliceCookie, body: {} });
    assert.equal(bumpVoucher.status, 200);
    assert.equal(bumpVoucher.json.usedVoucher, 'bump_pass');
    assert.equal(bumpVoucher.json.cost, 0);

    const hiVoucher = await h.api(`/api/threads/${tid}/highlight`, {
      method: 'POST',
      cookie: aliceCookie,
      body: { cardKey: 'highlight_card_72h' },
    });
    assert.equal(hiVoucher.status, 200);
    assert.equal(hiVoucher.json.usedVoucher, 'highlight_card_72h');
    assert.equal(hiVoucher.json.cost, 0);
    assert.equal(hiVoucher.json.durationHours, 72);
    assert.equal((await h.api('/api/economy/summary', { cookie: aliceCookie })).json.balance, balBeforeVoucher);

    // Makeup check-in uses held makeup_card voucher for 0 SS!
    const todayBiz = getBizDate(new Date(), 'Asia/Shanghai');
    const twoDaysAgo = shiftBizDate(todayBiz, -2);
    h.db
      .prepare('INSERT INTO coin_checkins (user_id, checkin_date, streak_day, reward_amount, is_makeup, created_at) VALUES (?, ?, 2, 10, 0, ?)')
      .run(alice.id, twoDaysAgo, new Date().toISOString());
    const makeup = performMakeupCheckin(h.db, alice.id);
    assert.equal(makeup.ok, true);
    assert.ok(makeup.usedVoucher);
    assert.equal(makeup.cost, 0);
  } finally {
    await h.cleanup();
  }
});

test('6. Ecosystem 2.0 14 Medals: achievements, market forge, supply cap, 3-slot equip, admin grant/revoke & hydration', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: u1, cookie: u1Cookie } = await h.registerMember('medal_a', 'medala@test.local');
    const { user: u2, cookie: u2Cookie } = await h.registerMember('medal_b', 'medalb@test.local');

    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: u1.id, delta: 2000, reason: '勋章测试资金' },
    });
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: u2.id, delta: 2000, reason: '勋章限量测试资金' },
    });

    // Catalog returns all built-in medals
    const cat0 = await h.api('/api/economy/medals', { cookie: u1Cookie });
    assert.equal(cat0.status, 200);
    assert.equal(cat0.json.medals.length, DEFAULT_MEDALS.length);

    // Do a check-in so m_first_step achievement condition is met, then sync
    await h.api('/api/economy/checkin', { method: 'POST', cookie: u1Cookie, body: {} });
    const checkRes = await h.api('/api/economy/medals/check', { method: 'POST', cookie: u1Cookie, body: {} });
    assert.equal(checkRes.status, 200);
    const ownedKeysAfterCheck = checkRes.json.catalog.medals.filter((m) => m.owned).map((m) => m.key);
    assert.ok(ownedKeysAfterCheck.includes('m_first_step'), 'should auto-unlock m_first_step achievement');

    // Configure m_vermilion_seal maxSupply = 1 dynamically via admin settings!
    const cfg0 = await h.api('/api/admin/economy/settings', { cookie: adminCookie });
    const nextMedals = cfg0.json.economy.medals.map((m) =>
      m.key === 'm_vermilion_seal' ? { ...m, maxSupply: 1 } : m,
    );
    const saveCfg = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { medals: nextMedals },
    });
    assert.equal(saveCfg.status, 200);

    // u1 forges m_vermilion_seal (1/1)
    const buyM1 = await h.api('/api/economy/medals/buy', {
      method: 'POST',
      cookie: u1Cookie,
      body: { medalKey: 'm_vermilion_seal' },
    });
    assert.equal(buyM1.status, 200);
    assert.equal(buyM1.json.cost, 180);

    // u2 tries to forge m_vermilion_seal -> sold out!
    const buyM2 = await h.api('/api/economy/medals/buy', {
      method: 'POST',
      cookie: u2Cookie,
      body: { medalKey: 'm_vermilion_seal' },
    });
    assert.equal(buyM2.status, 409);
    assert.equal(buyM2.json.error, 'medal_sold_out');

    // u1 also forges m_obsidian_peaks
    const buyM3 = await h.api('/api/economy/medals/buy', {
      method: 'POST',
      cookie: u1Cookie,
      body: { medalKey: 'm_obsidian_peaks' },
    });
    assert.equal(buyM3.status, 200);

    // Admin grants special honor medal m_genesis_pillar to u1
    const grantRes = await h.api('/api/admin/economy/medals/grant', {
      method: 'POST',
      cookie: adminCookie,
      body: { target: 'medal_a', medalKey: 'm_genesis_pillar', note: '早期核心共建者' },
    });
    assert.equal(grantRes.status, 200);
    assert.equal(grantRes.json.medalKey, 'm_genesis_pillar');

    // Equip 4 medals -> capped strictly at 3 slots!
    const eq4 = await h.api('/api/economy/medals/equip', {
      method: 'POST',
      cookie: u1Cookie,
      body: { medalKeys: ['m_genesis_pillar', 'm_vermilion_seal', 'm_obsidian_peaks', 'm_first_step'] },
    });
    assert.equal(eq4.status, 200);
    assert.deepEqual(eq4.json.equippedKeys, ['m_genesis_pillar', 'm_vermilion_seal', 'm_obsidian_peaks']);

    // Verify public profile & admin members API hydrate equippedMedals & medalsCount!
    // u1 owns m_first_step, m_vermilion_seal, m_obsidian_peaks, m_genesis_pillar, plus auto-granted m_founding_100 & m_mountain_artisan
    const pub = await h.api('/api/blog/users/medal_a');
    assert.equal(pub.status, 200);
    assert.equal(pub.json.profile.member.equippedMedals.length, 3);
    const ownedKeys = pub.json.profile.medals.map((m) => m.key);
    assert.ok(ownedKeys.includes('m_first_step'));
    assert.ok(ownedKeys.includes('m_vermilion_seal'));
    assert.ok(ownedKeys.includes('m_obsidian_peaks'));
    assert.ok(ownedKeys.includes('m_genesis_pillar'));
    const countBeforeRevoke = pub.json.profile.medals.length;

    const adminMembers = await h.api('/api/admin/members?q=medal_a', { cookie: adminCookie });
    assert.equal(adminMembers.status, 200);
    const row = adminMembers.json.members.find((u) => u.username === 'medal_a');
    assert.ok(row);
    assert.equal(row.ownedMedalsCount, countBeforeRevoke);
    assert.equal(row.equippedMedals.length, 3);

    // Admin revokes m_genesis_pillar -> removed cleanly
    const revokeRes = await h.api('/api/admin/economy/medals/revoke', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: u1.id, medalKey: 'm_genesis_pillar' },
    });
    assert.equal(revokeRes.status, 200);
    const pubAfter = await h.api('/api/blog/users/medal_a');
    assert.equal(pubAfter.json.profile.medals.length, countBeforeRevoke - 1);
    assert.ok(!pubAfter.json.profile.medals.some((m) => m.key === 'm_genesis_pillar'));
    assert.equal(pubAfter.json.profile.member.equippedMedals.length, 2);
  } finally {
    await h.cleanup();
  }
});

test('7. Ecosystem 2.0 UID Vanity Market: vault pricing, self-pick rules, quote, atomic purchase & cooldown', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: buyer, cookie: buyerCookie } = await h.registerMember('uid_buyer', 'uidbuyer@test.local');

    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: buyer.id, delta: 2000, reason: '靓号测试资金' },
    });

    // Admin creates a new for-sale reservation UID 7777 at 280 SS
    const createResv = await h.api('/api/admin/uids/reservations', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        spec: '7777',
        label: '四连靓号',
        note: '四连测试',
        forSale: true,
        coinPrice: 280,
      },
    });
    assert.equal(createResv.status, 201);
    assert.ok(createResv.json.overview.reservations.some((r) => r.uidStart === 7777 && r.forSale && r.coinPrice === 280));

    // Public catalog includes seeded listings (2026 etc.), new 7777, AND live self-pick rule pools directly!
    const cat = await h.api('/api/economy/uids', { cookie: buyerCookie });
    assert.equal(cat.status, 200);
    assert.ok(cat.json.listings.some((x) => x.uid === 2026));
    assert.ok(cat.json.listings.some((x) => x.uid === 7777 && x.price === 280));
    assert.ok(cat.json.catalog && cat.json.catalog.totalAll > cat.json.listings.length);
    assert.ok(cat.json.catalog.items.some((x) => x.source === 'exact_listing'));
    assert.ok(cat.json.catalog.items.some((x) => x.source === 'rule_self_pick'));
    assert.ok(cat.json.catalog.facets.exact >= 2);
    assert.ok(cat.json.catalog.facets.rules.some((r) => r.count > 0));

    // Multi-dimensional filters: keyword + noFour + digits + price_asc + category
    const filtered = await h.api('/api/economy/uids?q=88&noFour=1&digits=4&sort=price_asc', { cookie: buyerCookie });
    assert.equal(filtered.status, 200);
    assert.ok(filtered.json.catalog.total > 0);
    assert.ok(filtered.json.catalog.items.every((x) => String(x.uid).includes('88') && !String(x.uid).includes('4') && x.digits === 4));
    for (let i = 1; i < filtered.json.catalog.items.length; i++) {
      assert.ok(filtered.json.catalog.items[i].price >= filtered.json.catalog.items[i - 1].price);
    }

    const exactOnly = await h.api('/api/economy/uids?category=exact', { cookie: buyerCookie });
    assert.equal(exactOnly.status, 200);
    assert.ok(exactOnly.json.catalog.items.every((x) => x.source === 'exact_listing'));

    const budgetOnly = await h.api('/api/economy/uids?priceBand=lte400&affordableOnly=1', { cookie: buyerCookie });
    assert.equal(budgetOnly.status, 200);
    assert.ok(budgetOnly.json.catalog.items.every((x) => x.price <= 400));

    // Quote exact reservation UID 7777 -> 280 SS
    const q7777 = await h.api('/api/economy/uids/quote?uid=7777');
    assert.equal(q7777.status, 200);
    assert.equal(q7777.json.purchasable, true);
    assert.equal(q7777.json.mode, 'exact_listing');
    assert.equal(q7777.json.price, 280);

    // Quote a self-pick AABB rule UID (e.g., 6688) -> rule_self_pick pricing!
    const qRule = await h.api('/api/economy/uids/quote?uid=6688');
    assert.equal(qRule.status, 200);
    assert.equal(qRule.json.purchasable, true);
    assert.equal(qRule.json.mode, 'rule_self_pick');
    assert.ok(qRule.json.price > 0);

    // Purchase UID 7777 atomically!
    const buyUid = await h.api('/api/economy/uids/buy', {
      method: 'POST',
      cookie: buyerCookie,
      body: { uid: 7777 },
    });
    assert.equal(buyUid.status, 200);
    assert.equal(buyUid.json.uid, 7777);
    assert.equal(buyUid.json.cost, 280);

    // Verify user UID updated & reservation marked sold/assigned
    const me = await h.api('/api/auth/session', { cookie: buyerCookie });
    assert.equal(me.json.user.uid, 7777);
    assert.equal(me.json.user.isVanityUid, true);

    // Immediate second UID purchase blocked by cooldown!
    const buyAgain = await h.api('/api/economy/uids/buy', {
      method: 'POST',
      cookie: buyerCookie,
      body: { uid: 2026 },
    });
    assert.equal(buyAgain.status, 429);
    assert.equal(buyAgain.json.error, 'uid_purchase_cooldown');
  } finally {
    await h.cleanup();
  }
});

test('8. Ecosystem 2.0 Shanshi Arcade (Quarry, Codebreaker, Mines anti-inflation) & Admin Business Endpoints', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: player, cookie: playerCookie } = await h.registerMember('arcade_pro', 'arcade@test.local');

    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: player.id, delta: 1000, reason: '游艺测试筹码' },
    });

    const earnedBeforeGames = (await h.api('/api/economy/summary', { cookie: playerCookie })).json.earnedTotal;

    // A) Quarry blind box draw + daily cap enforcement via dynamic config
    const cfgRes = await h.api('/api/admin/economy/settings', { cookie: adminCookie });
    const customGames = structuredClone(cfgRes.json.economy.games);
    customGames.quarry.dailyMaxPlays = 2;
    await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { games: customGames },
    });

    const draw1 = await h.api('/api/economy/games/quarry/draw', { method: 'POST', cookie: playerCookie, body: {} });
    assert.equal(draw1.status, 200);
    assert.equal(draw1.json.cost, 20);
    assert.ok(draw1.json.prize?.prizeKey);
    const draw2 = await h.api('/api/economy/games/quarry/draw', { method: 'POST', cookie: playerCookie, body: {} });
    assert.equal(draw2.status, 200);
    const draw3 = await h.api('/api/economy/games/quarry/draw', { method: 'POST', cookie: playerCookie, body: {} });
    assert.equal(draw3.status, 429);
    assert.equal(draw3.json.error, 'game_daily_limit_reached');

    // B) Codebreaker: secret hidden while active, invalid duplicate guess rejected, winning guess pays out without inflating earnedTotal
    const cbStart = await h.api('/api/economy/games/codebreaker/start', {
      method: 'POST',
      cookie: playerCookie,
      body: {},
    });
    assert.equal(cbStart.status, 200);
    assert.equal(cbStart.json.session.secret, null, 'secret must never leak while active');
    const cbId = cbStart.json.session.sessionId;

    const badGuess = await h.api('/api/economy/games/codebreaker/guess', {
      method: 'POST',
      cookie: playerCookie,
      body: { sessionId: cbId, guess: '1122' },
    });
    assert.equal(badGuess.status, 400);
    assert.equal(badGuess.json.error, 'invalid_code_guess');

    const cbRow = h.db.prepare('SELECT state_json FROM economy_game_sessions WHERE id = ?').get(cbId);
    const realSecret = JSON.parse(cbRow.state_json).secret;
    const winGuess = await h.api('/api/economy/games/codebreaker/guess', {
      method: 'POST',
      cookie: playerCookie,
      body: { sessionId: cbId, guess: realSecret },
    });
    assert.equal(winGuess.status, 200);
    assert.equal(winGuess.json.won, true);
    assert.equal(winGuess.json.payout, 35); // Step 1-3 reward
    assert.equal(winGuess.json.session.secret, realSecret);

    // C) Shanshi Mines: mines hidden while active, reveal 2 safe tiles, cash out for > bet, earnedTotal strictly unchanged!
    const mStart = await h.api('/api/economy/games/mines/start', {
      method: 'POST',
      cookie: playerCookie,
      body: { betAmount: 20, mineCount: 5 },
    });
    assert.equal(mStart.status, 200);
    assert.equal(mStart.json.session.mines, null, 'mines must never leak while active');
    const mId = mStart.json.session.sessionId;

    const mRow = h.db.prepare('SELECT state_json FROM economy_game_sessions WHERE id = ?').get(mId);
    const minesArr = JSON.parse(mRow.state_json).mines;
    const safeTiles = Array.from({ length: 25 }, (_, i) => i).filter((i) => !minesArr.includes(i));

    const r1 = await h.api('/api/economy/games/mines/reveal', {
      method: 'POST',
      cookie: playerCookie,
      body: { sessionId: mId, tileIndex: safeTiles[0] },
    });
    assert.equal(r1.status, 200);
    assert.equal(r1.json.hitMine, false);
    assert.ok(r1.json.session.currentMultiplier > 1);

    const r2 = await h.api('/api/economy/games/mines/reveal', {
      method: 'POST',
      cookie: playerCookie,
      body: { sessionId: mId, tileIndex: safeTiles[1] },
    });
    assert.equal(r2.status, 200);
    assert.ok(r2.json.session.currentMultiplier > r1.json.session.currentMultiplier);

    const cashout = await h.api('/api/economy/games/mines/cashout', {
      method: 'POST',
      cookie: playerCookie,
      body: { sessionId: mId },
    });
    assert.equal(cashout.status, 200);
    assert.ok(cashout.json.payout > 20);
    assert.equal(cashout.json.session.mines.length, 5);

    // Anti-inflation check: none of the arcade winnings inflated coin_earned_total!
    const earnedAfterGames = (await h.api('/api/economy/summary', { cookie: playerCookie })).json.earnedTotal;
    assert.equal(earnedAfterGames, earnedBeforeGames);

    // D) Modular Admin Business Endpoints: market, games, ledger CSV export & dashboard economy strip
    const admMarket = await h.api('/api/admin/economy/market', { cookie: adminCookie });
    assert.equal(admMarket.status, 200);
    assert.equal(admMarket.json.shopItems.length, DEFAULT_SHOP_ITEMS.length);
    assert.equal(admMarket.json.medals.length, DEFAULT_MEDALS.length);

    const admGames = await h.api('/api/admin/economy/games', { cookie: adminCookie });
    assert.equal(admGames.status, 200);
    assert.ok(admGames.json.totals.plays >= 4);
    assert.ok(admGames.json.byGame.quarry.plays >= 2);
    assert.ok(admGames.json.byGame.codebreaker.wins >= 1);
    assert.ok(admGames.json.byGame.mines.wins >= 1);

    const admCsv = await h.api('/api/admin/economy/ledger/export?category=arcade_game&lang=zh', {
      cookie: adminCookie,
      raw: true,
    });
    assert.equal(admCsv.status, 200);
    assert.ok(admCsv.text.startsWith('\uFEFF时间,用户,类型,说明,变动 (SS),结余 (SS),业务分类,用户名,UID,关联链接'));
    assert.match(admCsv.text, /密码破译奖励/);
    assert.doesNotMatch(admCsv.text, /\bgame_codebreaker_win\b/);

    const dash = await h.api('/api/admin/dashboard', { cookie: adminCookie });
    assert.equal(dash.status, 200);
    assert.ok(dash.json.economy);
    assert.equal(dash.json.economy.enabled, true);
    assert.ok(dash.json.economy.circulatingBalance > 0);
    assert.ok(dash.json.economy.gamesPlayed >= 4);
    assert.ok(dash.json.economy.uidsForSale >= 5);

    // E) Default topbar nav includes both Shanshi Market & Arcade entries after Market/Arcade split
    const boot = await h.api('/api/blog/bootstrap');
    assert.equal(boot.status, 200);
    assert.equal(boot.json.settings.navItems.some((i) => i.key === 'shanshi'), true);
    assert.equal(boot.json.settings.navItems.some((i) => i.key === 'arcade'), true);
  } finally {
    await h.cleanup();
  }
});

test('UID Market live rule pool surfaces enabled self-pick rules, supports digits/ruleId/seed shuffle & excludes exact listings', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();

    // Enable triple_digit rule with self-pick price 400 SS
    const tripleRow = h.db.prepare("SELECT id FROM uid_rules WHERE rule_key = 'triple_digit'").get();
    assert.ok(tripleRow?.id);
    const enableRes = await h.api(`/api/admin/uids/rules/${tripleRow.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { enabled: true, allowSelfPick: true, salePrice: 400 },
    });
    assert.equal(enableRes.status, 200);

    // 1. Catalog includes both curated listings AND ruleListings
    const catalog = await h.api('/api/economy/uids');
    assert.equal(catalog.status, 200);
    assert.ok(Array.isArray(catalog.json.ruleListings));
    assert.ok(catalog.json.ruleListings.length >= 6);
    assert.equal(catalog.json.rulePoolHasMore, true);

    const exactUidSet = new Set(catalog.json.listings.map((item) => item.uid));
    for (const item of catalog.json.ruleListings) {
      assert.equal(item.source, 'rule_self_pick');
      assert.equal(exactUidSet.has(item.uid), false, 'Rule pool must never duplicate curated exact listings');
      // Every item must agree 100% with live quote endpoint
      const q = await h.api(`/api/economy/uids/quote?uid=${item.uid}`);
      assert.equal(q.status, 200);
      assert.equal(q.json.purchasable, true);
      assert.equal(q.json.price, item.price);
    }

    // 2. Pool filtered by triple_digit ruleId + digits=short returns 3-digit 400 SS numbers
    const poolTriple = await h.api(`/api/economy/uids/pool?ruleId=${tripleRow.id}&digits=short&seed=0&limit=12`);
    assert.equal(poolTriple.status, 200);
    assert.equal(poolTriple.json.items.length, 12);
    assert.equal(poolTriple.json.hasMore, true);
    for (const item of poolTriple.json.items) {
      assert.equal(item.digits, 3);
      assert.equal(item.price, 400);
      assert.equal(item.ruleId, tripleRow.id);
    }

    // 3. Shuffle with seed=1 returns a different batch of valid 3-digit numbers
    const poolTripleShuffled = await h.api(`/api/economy/uids/pool?ruleId=${tripleRow.id}&digits=short&seed=1&limit=12`);
    assert.equal(poolTripleShuffled.status, 200);
    assert.equal(poolTripleShuffled.json.items.length, 12);
    const ids0 = poolTriple.json.items.map((x) => x.uid).join(',');
    const ids1 = poolTripleShuffled.json.items.map((x) => x.uid).join(',');
    assert.notEqual(ids0, ids1);
  } finally {
    await h.cleanup();
  }
});

test('10. Expanded 27 Medals: Founding Top-N auto-grant, dynamic threshold/custom medals, sync-all & new task rules', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();

    // 1. Admin dynamically adjusts m_founding_100 autoThreshold to 2 (admin is #1, next member is #2, third member is #3!)
    const market0 = await h.api('/api/admin/economy/market', { cookie: adminCookie });
    assert.equal(market0.status, 200);
    assert.equal(market0.json.medals.length, DEFAULT_MEDALS.length);
    assert.ok(Array.isArray(market0.json.autoRules) && market0.json.autoRules.length >= 18);
    assert.ok(Array.isArray(market0.json.iconKeys) && market0.json.iconKeys.length >= 27);

    const narrowedMedals = market0.json.economy.medals.map((m) =>
      m.key === 'm_founding_100' ? { ...m, autoThreshold: 2 } : m,
    );
    const saveNarrow = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { medals: narrowedMedals },
    });
    assert.equal(saveNarrow.status, 200);

    // 2. Register member #2 -> automatically receives m_founding_100 upon activation!
    const { user: u2, cookie: u2Cookie } = await h.registerMember('pioneer_two', 'p2@test.local');
    const cat2 = await h.api('/api/economy/medals', { cookie: u2Cookie });
    assert.equal(cat2.status, 200);
    const foundingForU2 = cat2.json.medals.find((m) => m.key === 'm_founding_100');
    assert.ok(foundingForU2);
    assert.equal(foundingForU2.owned, true, '2nd active user should auto-receive m_founding_100 when threshold=2');
    assert.equal(foundingForU2.ruleOperator, 'lte');
    assert.equal(foundingForU2.currentValue, 2);

    // 3. Register member #3 -> rank #3 > threshold 2 -> must NOT receive m_founding_100!
    const { user: u3, cookie: u3Cookie } = await h.registerMember('pioneer_three', 'p3@test.local');
    const cat3Before = await h.api('/api/economy/medals', { cookie: u3Cookie });
    const foundingForU3Before = cat3Before.json.medals.find((m) => m.key === 'm_founding_100');
    assert.equal(foundingForU3Before.owned, false, '3rd active user must NOT receive m_founding_100 when threshold=2');
    assert.equal(foundingForU3Before.canClaimAchievement, false);
    assert.equal(foundingForU3Before.currentValue, 3);

    // 4. Admin raises m_founding_100 threshold to 5 AND creates a brand-new custom medal (m_custom_collector: medals_owned >= 2)
    const customMedal = {
      key: 'm_custom_collector',
      iconKey: 'm_summit_ascendant',
      code: 'C-01',
      nameZh: '勋章典藏家',
      nameEn: 'Medal Archivist',
      descZh: '累计拥有 2 枚以上勋章自动解锁的自定义测试勋章。',
      descEn: 'Custom medal auto-unlocked after collecting 2+ medals.',
      sourceType: 'achievement',
      tier: 'gold',
      price: 0,
      maxSupply: 0,
      enabled: true,
      autoRule: 'medals_owned',
      autoThreshold: 2,
      sortOrder: 155,
    };
    const expandedMedals = narrowedMedals
      .map((m) => (m.key === 'm_founding_100' ? { ...m, autoThreshold: 5 } : m))
      .concat([customMedal]);
    const saveExpanded = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { medals: expandedMedals },
    });
    assert.equal(saveExpanded.status, 200);
    assert.equal(saveExpanded.json.economy.medals.length, DEFAULT_MEDALS.length + 1);

    // Give u2 a check-in so u2 has 2 medals (m_founding_100 + m_first_step) -> eligible for custom medals_owned >= 2!
    await h.api('/api/economy/checkin', { method: 'POST', cookie: u2Cookie, body: {} });

    // 5. Admin triggers one-click site-wide retroactive rule sync!
    const syncRes = await h.api('/api/admin/economy/medals/sync-all', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.json.ok, true);
    assert.ok(syncRes.json.scannedUsers >= 3);
    assert.ok(syncRes.json.grantedByMedal.m_founding_100 >= 2, 'admin (#1) and u3 (#3) retroactively granted m_founding_100');

    // Verify u3 now owns m_founding_100!
    const cat3After = await h.api('/api/economy/medals', { cookie: u3Cookie });
    assert.equal(cat3After.json.medals.find((m) => m.key === 'm_founding_100').owned, true);

    // Verify u2 owns custom medal m_custom_collector AND after equipping it, its iconKey hydrates onto public profile!
    const equipCustom = await h.api('/api/economy/medals/equip', {
      method: 'POST',
      cookie: u2Cookie,
      body: { medalKeys: ['m_founding_100', 'm_custom_collector'] },
    });
    assert.equal(equipCustom.status, 200);
    const pubU2 = await h.api('/api/blog/users/pioneer_two');
    assert.equal(pubU2.status, 200);
    const customPublic = pubU2.json.profile.medals.find((m) => m.key === 'm_custom_collector');
    assert.ok(customPublic, 'u2 should auto-unlock admin-created custom medals_owned medal');
    assert.equal(customPublic.iconKey, 'm_summit_ascendant');
    const equippedCustom = pubU2.json.profile.member.equippedMedals.find((m) => m.key === 'm_custom_collector');
    assert.ok(equippedCustom);
    assert.equal(equippedCustom.iconKey, 'm_summit_ascendant');

    // 6. Test new task rules: guestbook post approved -> m_guestbook_footprint & vanity UID purchase -> m_vanity_holder
    const gbRes = await h.api('/api/guestbook/messages', {
      method: 'POST',
      cookie: u3Cookie,
      body: {
        body: '留下第一条正式留言足迹！',
        seed: '55555555-5555-4555-8555-555555555555',
        requestId: '66666666-6666-4666-8666-666666666666',
      },
    });
    assert.equal(gbRes.status, 201);
    const approveGb = await h.api(`/api/guestbook/admin/messages/${gbRes.json.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'published' },
    });
    assert.equal(approveGb.status, 200);
    const cat3AfterGb = await h.api('/api/economy/medals', { cookie: u3Cookie });
    assert.equal(
      cat3AfterGb.json.medals.find((m) => m.key === 'm_guestbook_footprint').owned,
      true,
      'publishing a guestbook entry should auto-grant m_guestbook_footprint',
    );

    // Give u3 funds and buy reserved vanity UID 2026 -> should auto-grant m_vanity_holder!
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: u3.id, delta: 2000, reason: '靓号勋章测试资金' },
    });
    const buyUidRes = await h.api('/api/economy/uids/buy', {
      method: 'POST',
      cookie: u3Cookie,
      body: { uid: 2026 },
    });
    assert.equal(buyUidRes.status, 200);
    const cat3AfterUid = await h.api('/api/economy/medals', { cookie: u3Cookie });
    assert.equal(
      cat3AfterUid.json.medals.find((m) => m.key === 'm_vanity_holder').owned,
      true,
      'purchasing a vanity UID should auto-grant m_vanity_holder',
    );

    // 7. Admin deletes custom medal -> cleanly removed while built-ins remain intact
    const removeCustom = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { medals: narrowedMedals },
    });
    assert.equal(removeCustom.status, 200);
    assert.equal(removeCustom.json.economy.medals.length, DEFAULT_MEDALS.length);
    assert.ok(!removeCustom.json.economy.medals.some((m) => m.key === 'm_custom_collector'));
  } finally {
    await h.cleanup();
  }
});

test('11. Circle quota & Invite quota end-to-end closed loops, policy guards, and unlimited monthlyLimit=0', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: builder, cookie: builderCookie } = await h.registerMember('builder_loop', 'builder@test.local');
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: builder.id, delta: 3000, reason: '建圈与邀请券闭环测试资金' },
    });

    // ── A. Circle Quota Closed Loop ──────────────────────────────────────────
    // 1) By default in Forum Mode, circle_quota is retired (hidden from shop & returns 404)
    const shopDefault = await h.api('/api/economy/shop', { cookie: builderCookie });
    assert.equal(shopDefault.status, 200);
    assert.equal(
      shopDefault.json.items.find((i) => i.key === 'circle_quota'),
      undefined,
      'retired circle_quota must be hidden from default shop catalog',
    );
    const retiredAttempt = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: builderCookie,
      body: { kind: 'circle_quota' },
    });
    assert.equal(retiredAttempt.status, 404);
    assert.equal(retiredAttempt.json.error, 'shop_item_not_found');

    // Re-enable circle_quota explicitly to test staff_only guard + opt-in voucher loop
    const initMarket = await h.api('/api/admin/economy/market', { cookie: adminCookie });
    await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        economy: {
          shopItems: initMarket.json.economy.shopItems.map((i) =>
            i.key === 'circle_quota' ? { ...i, enabled: true } : i,
          ),
        },
      },
    });

    // Under default creationPolicy='staff_only', member MUST be blocked from wasting coins on circle_quota
    const shopStaffOnly = await h.api('/api/economy/shop', { cookie: builderCookie });
    assert.equal(shopStaffOnly.status, 200);
    const circleItemStaff = shopStaffOnly.json.items.find((i) => i.key === 'circle_quota');
    assert.equal(circleItemStaff.unavailableReason, 'circle_quota_policy_disabled');

    const balBeforeBlockedCircle = (await h.api('/api/economy/summary', { cookie: builderCookie })).json.balance;
    const blockedCircleRedeem = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: builderCookie,
      body: { kind: 'circle_quota' },
    });
    assert.equal(blockedCircleRedeem.status, 403);
    assert.equal(blockedCircleRedeem.json.error, 'circle_quota_policy_disabled');
    assert.equal(
      (await h.api('/api/economy/summary', { cookie: builderCookie })).json.balance,
      balBeforeBlockedCircle,
      'blocked circle_quota redemption must never deduct coins',
    );

    // 2) Switch to pure voucher mode: creationPolicy='verified_quota' + defaultCircleQuota=0
    const patchCircleVoucher = await h.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: {
        circles: {
          enabled: true,
          creationPolicy: 'verified_quota',
          defaultCircleQuota: 0,
        },
      },
    });
    assert.equal(patchCircleVoucher.status, 200);

    // Fresh member registers with 0 free circle quota
    const { user: zeroBuilder, cookie: zeroCookie } = await h.registerMember('zero_builder', 'zero@test.local');
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: zeroBuilder.id, delta: 2000, reason: '纯凭建圈券测试资金' },
    });

    const dirBefore = await h.api('/api/circles', { cookie: zeroCookie });
    assert.equal(dirBefore.status, 200);
    assert.equal(dirBefore.json.canCreate, false);
    assert.equal(dirBefore.json.canCreateReason, 'quota_exhausted');
    assert.equal(dirBefore.json.circleQuota, 0);
    assert.equal(dirBefore.json.canRedeemCircleQuota, true);

    const createBlocked = await h.api('/api/circles', {
      method: 'POST',
      cookie: zeroCookie,
      body: { slug: 'voucher-club', name: '券建圈子测试' },
    });
    assert.equal(createBlocked.status, 403);
    assert.equal(createBlocked.json.error, 'circle_quota_exceeded');

    // Mint community member session for admin so we can test staff-role redemption guard on member API
    const bridgeRes = await h.api('/api/admin/profile/community-session', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    assert.equal(bridgeRes.status, 200);
    const adminMemberCookie = bridgeRes.cookie;

    // Admin (staff role) is blocked from wasting coins on circle_quota
    const adminCircleAttempt = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: adminMemberCookie,
      body: { kind: 'circle_quota' },
    });
    assert.equal(adminCircleAttempt.status, 400);
    assert.equal(adminCircleAttempt.json.error, 'quota_already_unlimited');

    // Zero-quota member redeems circle_quota (+1) -> immediately unlocked to create circle!
    const redeemCircleOk = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: zeroCookie,
      body: { kind: 'circle_quota' },
    });
    assert.equal(redeemCircleOk.status, 200);
    assert.equal(redeemCircleOk.json.circleQuota, 1);
    assert.equal(redeemCircleOk.json.cost, 300);

    const dirAfter = await h.api('/api/circles', { cookie: zeroCookie });
    assert.equal(dirAfter.json.canCreate, true);
    assert.equal(dirAfter.json.canCreateReason, 'ok');
    assert.equal(dirAfter.json.circleQuota, 1);

    const createOk = await h.api('/api/circles', {
      method: 'POST',
      cookie: zeroCookie,
      body: { slug: 'voucher-club', name: '凭建圈券创建的圈子' },
    });
    assert.equal(createOk.status, 201);
    assert.equal(createOk.json.circle.status, 'active');

    // 3) Shop disabled check & monthlyLimit=0 (unlimited per month) synchronization check
    const curMarket = await h.api('/api/admin/economy/market', { cookie: adminCookie });
    const itemsDisabled = curMarket.json.economy.shopItems.map((i) =>
      i.key === 'circle_quota' ? { ...i, enabled: false } : i,
    );
    await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { economy: { shopItems: itemsDisabled } },
    });
    const disabledAttempt = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: zeroCookie,
      body: { kind: 'circle_quota' },
    });
    assert.equal(disabledAttempt.status, 404);
    assert.equal(disabledAttempt.json.error, 'shop_item_not_found');

    // Re-enable circle_quota with monthlyLimit = 0 (unlimited) -> must sync to sinks and allow >2 redemptions
    const itemsUnlimited = curMarket.json.economy.shopItems.map((i) =>
      i.key === 'circle_quota' ? { ...i, enabled: true, monthlyLimit: 0 } : i,
    );
    const updUnlimited = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { economy: { shopItems: itemsUnlimited } },
    });
    assert.equal(updUnlimited.status, 200);
    assert.equal(updUnlimited.json.economy.sinks.redeemCircleQuotaMonthlyMax, 0);

    for (let k = 0; k < 3; k++) {
      const r = await h.api('/api/economy/redeem', {
        method: 'POST',
        cookie: zeroCookie,
        body: { kind: 'circle_quota' },
      });
      assert.equal(r.status, 200, `unlimited monthlyLimit=0 redemption #${k + 1} should succeed`);
    }

    // ── B. Invite Quota Closed Loop ──────────────────────────────────────────
    // 1) Disable member_invite channel -> member MUST be blocked from wasting coins on invite_quota
    const disableMemberInv = await h.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { circles: { registrationModes: ['open'] } },
    });
    assert.equal(disableMemberInv.status, 200);

    const shopInvClosed = await h.api('/api/economy/shop', { cookie: builderCookie });
    const invItemClosed = shopInvClosed.json.items.find((i) => i.key === 'invite_quota');
    assert.equal(invItemClosed.unavailableReason, 'invite_quota_policy_disabled');

    const blockedInvRedeem = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: builderCookie,
      body: { kind: 'invite_quota' },
    });
    assert.equal(blockedInvRedeem.status, 403);
    assert.equal(blockedInvRedeem.json.error, 'invite_quota_policy_disabled');

    // 2) Enable member_invite with defaultMemberInviteQuota = 0 (pure invite voucher mode)
    const pureInvMode = await h.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: {
        circles: {
          registrationModes: ['invite_only', 'member_invite'],
          defaultMemberInviteQuota: 0,
        },
      },
    });
    assert.equal(pureInvMode.status, 200);

    // Admin cannot waste coins on invite_quota (already unlimited)
    const adminInvAttempt = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: adminMemberCookie,
      body: { kind: 'invite_quota' },
    });
    assert.equal(adminInvAttempt.status, 400);
    assert.equal(adminInvAttempt.json.error, 'quota_already_unlimited');

    // Builder has 0 invite quota -> cannot create invite link
    const invBefore = await h.api('/api/auth/invites', { cookie: builderCookie });
    assert.equal(invBefore.status, 200);
    assert.equal(invBefore.json.summary.totalQuota, 0);
    assert.equal(invBefore.json.summary.remainingQuota, 0);
    assert.equal(invBefore.json.summary.canCreate, false);

    const createInvBlocked = await h.api('/api/auth/invites', {
      method: 'POST',
      cookie: builderCookie,
      body: { maxUses: 1 },
    });
    assert.equal(createInvBlocked.status, 403);
    assert.equal(createInvBlocked.json.error, 'invite_quota_exceeded');

    // Redeem invite_quota (+1) -> totalQuota becomes 1, remaining becomes 1
    const redeemInvOk = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: builderCookie,
      body: { kind: 'invite_quota' },
    });
    assert.equal(redeemInvOk.status, 200);
    assert.equal(redeemInvOk.json.inviteQuota, 1);

    // Create invite link -> revoke refunds quota -> recreate link -> friend registers & both earn rewards!
    const link1 = await h.api('/api/auth/invites', {
      method: 'POST',
      cookie: builderCookie,
      body: { maxUses: 1, note: '第一次生成' },
    });
    assert.equal(link1.status, 201);
    assert.equal(link1.json.summary.remainingQuota, 0);

    const revoke1 = await h.api(`/api/auth/invites/${link1.json.invite.id}`, {
      method: 'DELETE',
      cookie: builderCookie,
    });
    assert.equal(revoke1.status, 200);
    assert.equal(revoke1.json.summary.remainingQuota, 1, 'revoking unused invite link must refund quota');

    const link2 = await h.api('/api/auth/invites', {
      method: 'POST',
      cookie: builderCookie,
      body: { maxUses: 1, note: '正式邀友' },
    });
    assert.equal(link2.status, 201);
    const inviterBalBefore = (await h.api('/api/economy/summary', { cookie: builderCookie })).json.balance;

    // Friend registers via member invite code in invite-only mode -> immediately active & rewards granted!
    const regFriend = await h.api('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true,
        username: 'invited_friend',
        displayName: '受邀好友',
        email: 'friend@test.local',
        password: 'Password123!',
        inviteCode: link2.json.invite.code,
      },
    });
    assert.equal(regFriend.status, 201);
    assert.equal(regFriend.json.authenticated, true);
    const friendCookie = regFriend.cookie;

    // Inviter receives +inviteInviter, Invitee receives registerBonus + inviteInvitee
    const inviterSummaryAfter = await h.api('/api/economy/summary', { cookie: builderCookie });
    const rewardsCfg = inviterSummaryAfter.json.config.rewards;
    assert.equal(inviterSummaryAfter.json.balance, inviterBalBefore + rewardsCfg.inviteInviter);

    const friendSummaryAfter = await h.api('/api/economy/summary', { cookie: friendCookie });
    assert.equal(friendSummaryAfter.json.balance, rewardsCfg.registerBonus + rewardsCfg.inviteInvitee);

    const invAfter = await h.api('/api/auth/invites', { cookie: builderCookie });
    assert.equal(invAfter.json.summary.invitedCount, 1);
    assert.equal(invAfter.json.summary.usedSlots, 1);
    assert.equal(invAfter.json.summary.remainingQuota, 0);
  } finally {
    await h.cleanup();
  }
});

test('12. Edit Q&A thread supports setting initial bounty, adding extra bounty & locks kind switch', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const adminMemberLogin = await h.api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'admin', password: 'AdminPass!2026' },
    });
    assert.equal(adminMemberLogin.status, 200);
    const adminMemberCookie = adminMemberLogin.cookie;
    const { user: asker, cookie: askerCookie } = await h.registerMember('bounty_editor', 'bounty-edit@test.local');
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: asker.id, delta: 500, reason: '编辑悬赏测试资金' },
    });

    const circleRes = await h.api('/api/circles', {
      method: 'POST',
      cookie: adminMemberCookie,
      body: { slug: 'qa-edit-lab', name: '问答编辑测试圈', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(circleRes.status, 201);
    await h.api('/api/circles/qa-edit-lab/join', { method: 'POST', cookie: askerCookie, body: {} });

    // Create a plain discussion thread (0 bounty)
    const createRes = await h.api('/api/circles/qa-edit-lab/threads', {
      method: 'POST',
      cookie: askerCookie,
      body: { title: '先发普通讨论再改悬赏问答', kind: 'discussion', contentMd: '初始内容正文。' },
    });
    assert.equal(createRes.status, 201);
    const threadId = createRes.json.thread.id;
    assert.equal(createRes.json.thread.bountyAmount, 0);

    const balBefore = (await h.api('/api/economy/summary', { cookie: askerCookie })).json.balance;

    // 1) Edit thread: switch kind to 'question' + set initial 30 SS bounty atomically
    const edit1 = await h.api(`/api/threads/${threadId}`, {
      method: 'PATCH',
      cookie: askerCookie,
      body: { title: '已改为悬赏问答', kind: 'question', contentMd: '补充复现步骤。', bountyAdd: 30 },
    });
    assert.equal(edit1.status, 200);
    assert.equal(edit1.json.thread.kind, 'question');
    assert.equal(edit1.json.thread.bountyAmount, 30);
    assert.equal(edit1.json.thread.bountyStatus, 'open');
    assert.equal((await h.api('/api/economy/summary', { cookie: askerCookie })).json.balance, balBefore - 30);

    // 2) Edit thread again: add +20 SS extra bounty atomically -> total 50 SS
    const edit2 = await h.api(`/api/threads/${threadId}`, {
      method: 'PATCH',
      cookie: askerCookie,
      body: { title: '已追加至 50 SS', kind: 'question', contentMd: '补充更多日志。', bountyAdd: 20 },
    });
    assert.equal(edit2.status, 200);
    assert.equal(edit2.json.thread.bountyAmount, 50);
    assert.equal(edit2.json.thread.bountyStatus, 'open');
    assert.equal((await h.api('/api/economy/summary', { cookie: askerCookie })).json.balance, balBefore - 50);

    // 3) Attempting to switch kind away from 'question' while bounty is open -> 409 bounty_kind_locked
    const badKind = await h.api(`/api/threads/${threadId}`, {
      method: 'PATCH',
      cookie: askerCookie,
      body: { kind: 'discussion' },
    });
    assert.equal(badKind.status, 409);
    assert.equal(badKind.json.error, 'bounty_kind_locked');

    // 4) Moderator editing another user's thread cannot debit bountyAdd -> 403 forbidden
    const modBountyAttempt = await h.api(`/api/threads/${threadId}`, {
      method: 'PATCH',
      cookie: adminMemberCookie,
      body: { title: '版主协助改标题', kind: 'question', bountyAdd: 20 },
    });
    assert.equal(modBountyAttempt.status, 403);

    // Moderator CAN still edit title/content without bountyAdd
    const modEditOk = await h.api(`/api/threads/${threadId}`, {
      method: 'PATCH',
      cookie: adminMemberCookie,
      body: { title: '版主协助修正标题', kind: 'question' },
    });
    assert.equal(modEditOk.status, 200);
    assert.equal(modEditOk.json.thread.bountyAmount, 50);
  } finally {
    await h.cleanup();
  }
});

test('13. Grand Expansion: 127 Medals (42 Rules), 50 Avatar Frames (Founding Exclusive Animated), 34 Functional Items & Admin Frame Grant', async () => {
  const h = await startHarness();
  try {
    // 1. Verify catalog counts
    assert.equal(DEFAULT_ECONOMY_LEVELS.length, 30);
    assert.equal(DEFAULT_MEDALS.length, 139);
    assert.equal(DEFAULT_SHOP_ITEMS.length, 209);
    assert.equal(VALID_FRAME_KEYS.size, 51);
    assert.equal(MEDAL_AUTO_RULES.length, 48);

    const adminCookie = await h.loginAdmin();
    // Enable member invite channel so invite_quota_pack_3 is testable
    await h.api('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { authInviteEnabled: true },
    });

    // Register founding pioneer (#2 -> automatically receives m_founding_100 + animated frame_founding_member!)
    const { user: pioneer, cookie: pioneerCookie } = await h.registerMember('genesis_one', 'genesis1@test.local');
    const pShop = await h.api('/api/economy/shop', { cookie: pioneerCookie });
    assert.equal(pShop.status, 200);
    assert.equal(pShop.json.avatarFrame, 'frame_founding_member');
    const foundingFrameItem = pShop.json.items.find((i) => i.key === 'frame_founding_member');
    assert.equal(foundingFrameItem.owned, true);
    assert.equal(foundingFrameItem.equipped, true);
    assert.equal(foundingFrameItem.animated, true);

    // Narrow m_founding_100 threshold to 2 so user #3 is NOT a founding member
    const curEco = (await h.api('/api/admin/economy/settings', { cookie: adminCookie })).json.economy;
    const tightMedals = curEco.medals.map((m) => (m.key === 'm_founding_100' ? { ...m, autoThreshold: 2 } : m));
    const saveTight = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { medals: tightMedals },
    });
    assert.equal(saveTight.status, 200);

    const { user: lateUser, cookie: lateCookie } = await h.registerMember('late_member', 'late@test.local');
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: lateUser.id, delta: 3000, reason: '扩展道具测试基金' },
    });

    // Non-founder CANNOT buy frame_founding_member -> 403 founding_frame_exclusive
    const blockedBuy = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: lateCookie,
      body: { itemKey: 'frame_founding_member' },
    });
    assert.equal(blockedBuy.status, 403);
    assert.equal(blockedBuy.json.error, 'founding_frame_exclusive');

    // Admin CAN grant frame_founding_member explicitly to lateUser
    const adminGrant = await h.api('/api/admin/economy/frames/grant', {
      method: 'POST',
      cookie: adminCookie,
      body: { target: 'late_member', frameKey: 'frame_founding_member', note: '特邀纪念赠予' },
    });
    assert.equal(adminGrant.status, 200);
    assert.equal(adminGrant.json.frameKey, 'frame_founding_member');

    // Test real functional items end-to-end
    // A) Daily cap booster +50 SS
    const capBefore = (await h.api('/api/economy/summary', { cookie: lateCookie })).json.dailyCap.limit;
    await h.api('/api/economy/shop/buy', { method: 'POST', cookie: lateCookie, body: { itemKey: 'daily_cap_boost_50' } });
    const useCap = await h.api('/api/economy/bag/use', { method: 'POST', cookie: lateCookie, body: { itemKey: 'daily_cap_boost_50' } });
    assert.equal(useCap.status, 200);
    assert.equal(useCap.json.summary.dailyCap.limit, capBefore + 50);

    // B) Bundle unpacking (creator_promo_kit -> 3 bump_pass + 1 highlight_card_24h)
    await h.api('/api/economy/shop/buy', { method: 'POST', cookie: lateCookie, body: { itemKey: 'creator_promo_kit' } });
    const useKit = await h.api('/api/economy/bag/use', { method: 'POST', cookie: lateCookie, body: { itemKey: 'creator_promo_kit' } });
    assert.equal(useKit.status, 200);
    assert.equal(useKit.json.shop.inventory.bump_pass, 3);
    assert.equal(useKit.json.shop.inventory.highlight_card_24h, 1);

    // C) Quarry free ticket (0 SS draw) + pity boost (+3)
    await h.api('/api/economy/shop/buy', { method: 'POST', cookie: lateCookie, body: { itemKey: 'quarry_free_ticket' } });
    await h.api('/api/economy/shop/buy', { method: 'POST', cookie: lateCookie, body: { itemKey: 'quarry_pity_boost' } });
    const usePity = await h.api('/api/economy/bag/use', { method: 'POST', cookie: lateCookie, body: { itemKey: 'quarry_pity_boost' } });
    assert.equal(usePity.status, 200);
    assert.equal(usePity.json.quarryPityBonus, 3);
    const drawFree = await h.api('/api/economy/games/quarry/draw', { method: 'POST', cookie: lateCookie, body: {} });
    assert.equal(drawFree.status, 200);
    assert.equal(drawFree.json.cost, 0);
    assert.equal(drawFree.json.usedTicket, true);

    // D) Codebreaker ticket (0 SS) + +2 extra attempts card + Arcade limit +5 pass
    const limitBefore = (await h.api('/api/economy/games', { cookie: lateCookie })).json.userStats.quarryLimit;
    await h.api('/api/economy/shop/buy', { method: 'POST', cookie: lateCookie, body: { itemKey: 'arcade_limit_pass' } });
    const useArcLim = await h.api('/api/economy/bag/use', { method: 'POST', cookie: lateCookie, body: { itemKey: 'arcade_limit_pass' } });
    assert.equal(useArcLim.status, 200);
    const limitAfter = (await h.api('/api/economy/games', { cookie: lateCookie })).json.userStats.quarryLimit;
    assert.equal(limitAfter, limitBefore + 5);

    await h.api('/api/economy/shop/buy', { method: 'POST', cookie: lateCookie, body: { itemKey: 'codebreaker_ticket' } });
    await h.api('/api/economy/shop/buy', { method: 'POST', cookie: lateCookie, body: { itemKey: 'codebreaker_hint_card' } });
    await h.api('/api/economy/bag/use', { method: 'POST', cookie: lateCookie, body: { itemKey: 'codebreaker_hint_card' } });
    const cbStart = await h.api('/api/economy/games/codebreaker/start', { method: 'POST', cookie: lateCookie, body: {} });
    assert.equal(cbStart.status, 200);
    assert.equal(cbStart.json.usedTicket, true);
    assert.equal(cbStart.json.session.maxAttempts, 8);

    // E) Mystery Shanshi Ore Pouch (25-180 SS) & Mystery Avatar Frame Box (unlocks random unowned frame)
    await h.api('/api/economy/shop/buy', { method: 'POST', cookie: lateCookie, body: { itemKey: 'mystery_shanshi_pouch' } });
    const usePouch = await h.api('/api/economy/bag/use', { method: 'POST', cookie: lateCookie, body: { itemKey: 'mystery_shanshi_pouch' } });
    assert.equal(usePouch.status, 200);
    assert.ok(usePouch.json.coinsWon >= 25 && usePouch.json.coinsWon <= 180);

    await h.api('/api/economy/shop/buy', { method: 'POST', cookie: lateCookie, body: { itemKey: 'frame_mystery_box' } });
    const useFrameBox = await h.api('/api/economy/bag/use', { method: 'POST', cookie: lateCookie, body: { itemKey: 'frame_mystery_box' } });
    assert.equal(useFrameBox.status, 200);
    assert.ok(useFrameBox.json.unlockedFrame && VALID_FRAME_KEYS.has(useFrameBox.json.unlockedFrame.key));

    // F) Invite Quota +3 Bundle
    const invBefore = (await h.api('/api/economy/summary', { cookie: lateCookie })).json.benefits.inviteQuota;
    const inv3 = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: lateCookie,
      body: { kind: 'invite_quota_pack_3' },
    });
    assert.equal(inv3.status, 200);
    assert.equal(inv3.json.summary.benefits.inviteQuota, invBefore + 3);

    // G) Verify new medals auto-unlocked (m_quarry_1, m_frames_1, m_spent_500)
    const lateMedals = (await h.api('/api/economy/medals', { cookie: lateCookie })).json.medals;
    assert.equal(lateMedals.find((m) => m.key === 'm_quarry_1').owned, true);
    assert.equal(lateMedals.find((m) => m.key === 'm_frames_1').owned, true);
    assert.equal(lateMedals.find((m) => m.key === 'm_spent_500').owned, true);
  } finally {
    await h.cleanup();
  }
});

test('14. Arcade 2.0: Swiss Fortune Wheel (RTP 94.1% + Top-10 Board + Vouchers), Swiss Blackjack, Hi-Lo Cascade, Medals & 3-Language CSV Parity', async () => {
  // 0. Pure math checks: Wheel default RTP == 94.1%, Hi-Lo A/K/7 boundary rules, Blackjack soft/hard hand evaluation
  const totalW = DEFAULT_WHEEL_SEGMENTS.reduce((s, x) => s + x.weight, 0);
  const wheelRtp = DEFAULT_WHEEL_SEGMENTS.reduce((s, x) => s + (x.weight / totalW) * x.multiplier, 0);
  assert.equal(Math.round(wheelRtp * 1000) / 10, 94.1);

  const aceOpts = computeHiLoOptions(1, 5);
  assert.equal(aceOpts.high.mode, 'strict_high');
  assert.equal(aceOpts.high.winCount, 12);
  assert.equal(aceOpts.low.mode, 'same_only');
  assert.equal(aceOpts.low.winCount, 1);

  const kingOpts = computeHiLoOptions(13, 5);
  assert.equal(kingOpts.high.mode, 'same_only');
  assert.equal(kingOpts.low.mode, 'strict_low');
  assert.equal(kingOpts.low.winCount, 12);

  const midOpts = computeHiLoOptions(7, 5);
  assert.equal(midOpts.high.mode, 'gte');
  assert.equal(midOpts.high.winCount, 7);
  assert.equal(midOpts.low.mode, 'lte');
  assert.equal(midOpts.low.winCount, 7);

  assert.deepEqual(
    evaluateBlackjackHand([
      { rank: 'A', suit: 'spades', rankValue: 1 },
      { rank: 'K', suit: 'hearts', rankValue: 13 },
    ]),
    { total: 21, soft: true, isBlackjack: true, isBust: false },
  );
  assert.deepEqual(
    evaluateBlackjackHand([
      { rank: 'A', suit: 'spades', rankValue: 1 },
      { rank: '9', suit: 'clubs', rankValue: 9 },
      { rank: '5', suit: 'diamonds', rankValue: 5 },
    ]),
    { total: 15, soft: false, isBlackjack: false, isBust: false },
  );

  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: playerA, cookie: cookieA } = await h.registerMember('arcade_alpha', 'alpha@test.local');
    const { user: playerB, cookie: cookieB } = await h.registerMember('arcade_beta', 'beta@test.local');

    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: playerA.id, delta: 2000, reason: '游艺2.0测试资金A' },
    });
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: playerB.id, delta: 2000, reason: '游艺2.0测试资金B' },
    });

    // 1. Wheel vouchers: buy wheel_pack_5 -> unpack in bag -> get 5x wheel_free_ticket
    const buyPack = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: cookieA,
      body: { itemKey: 'wheel_pack_5' },
    });
    assert.equal(buyPack.status, 200);
    const unpackPack = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: cookieA,
      body: { itemKey: 'wheel_pack_5' },
    });
    assert.equal(unpackPack.status, 200);
    assert.equal(unpackPack.json.inventory.wheel_free_ticket, 5);

    // 2. Configure deterministic high-multiplier wheel for leaderboard + big-win medal verification
    const curEco = (await h.api('/api/admin/economy/settings', { cookie: adminCookie })).json.economy;
    const hotWheelSegments = curEco.games.wheel.segments.map((s) =>
      s.key === 'w_x5' ? { ...s, weight: 100 } : { ...s, weight: 0 },
    );
    const saveHotWheel = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        economy: {
          games: {
            ...curEco.games,
            wheel: { ...curEco.games.wheel, dailyMaxPlays: 4, segments: hotWheelSegments },
          },
        },
      },
    });
    assert.equal(saveHotWheel.status, 200);

    // Base-stake (10 SS) spin consumes free ticket -> cost 0, payout 50 (10 * 5x)
    const spin1 = await h.api('/api/economy/games/wheel/spin', {
      method: 'POST',
      cookie: cookieA,
      body: { betAmount: 10 },
    });
    assert.equal(spin1.status, 200);
    assert.equal(spin1.json.usedTicket, true);
    assert.equal(spin1.json.cost, 0);
    assert.equal(spin1.json.payout, 50);
    assert.equal(spin1.json.segment.key, 'w_x5');
    assert.equal(spin1.json.arcade.userStats.wheelTickets, 4);

    // Higher-stake (50 SS) spin does NOT consume ticket -> cost 50, payout 250
    const spin2 = await h.api('/api/economy/games/wheel/spin', {
      method: 'POST',
      cookie: cookieA,
      body: { betAmount: 50 },
    });
    assert.equal(spin2.status, 200);
    assert.equal(spin2.json.usedTicket, false);
    assert.equal(spin2.json.cost, 50);
    assert.equal(spin2.json.payout, 250);
    assert.equal(spin2.json.arcade.userStats.wheelTickets, 4);

    // 2 more spins -> triggers 3x big-wins medal (m_wheel_jackpot) and reaches dailyMaxPlays=4
    const spin3 = await h.api('/api/economy/games/wheel/spin', {
      method: 'POST',
      cookie: cookieA,
      body: { betAmount: 10 },
    });
    assert.equal(spin3.status, 200);
    const spin4 = await h.api('/api/economy/games/wheel/spin', {
      method: 'POST',
      cookie: cookieA,
      body: { betAmount: 10 },
    });
    assert.equal(spin4.status, 200);

    // 5th spin -> 429 daily limit reached
    const spinLimit = await h.api('/api/economy/games/wheel/spin', {
      method: 'POST',
      cookie: cookieA,
      body: { betAmount: 10 },
    });
    assert.equal(spinLimit.status, 429);
    assert.equal(spinLimit.json.error, 'game_daily_limit_reached');

    // Player B spins with 20 SS (payout 100) -> check Today's TOP 10 Leaderboard dedup & ordering (A=250 ahead of B=100)
    const spinB = await h.api('/api/economy/games/wheel/spin', {
      method: 'POST',
      cookie: cookieB,
      body: { betAmount: 20 },
    });
    assert.equal(spinB.status, 200);
    const board = spinB.json.arcade.dailyWheelBoard;
    assert.equal(board.length, 2);
    assert.equal(board[0].username, 'arcade_alpha');
    assert.equal(board[0].payoutAmount, 250);
    assert.equal(board[1].username, 'arcade_beta');
    assert.equal(board[1].payoutAmount, 100);

    // Verify wheel medals auto-unlocked for Player A
    const medalsA = (await h.api('/api/economy/medals', { cookie: cookieA })).json.medals;
    assert.equal(medalsA.find((m) => m.key === 'm_wheel_spin_1').owned, true);
    assert.equal(medalsA.find((m) => m.key === 'm_wheel_jackpot').owned, true);

    // 3. Swiss Blackjack: hole card redaction while active, stand/double settlement & 409 duplicate guard
    let bjFinished = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const bjStart = await h.api('/api/economy/games/blackjack/start', {
        method: 'POST',
        cookie: cookieA,
        body: { betAmount: 20 },
      });
      assert.equal(bjStart.status, 200);
      const sess = bjStart.json.session;
      if (sess.status === 'active') {
        assert.equal(sess.dealerCards.length, 2);
        assert.equal(sess.dealerCards[1].hidden, true);
        assert.equal(sess.dealerCards[1].rank, undefined);
        assert.equal(sess.canDouble, true);

        const bjAct = await h.api('/api/economy/games/blackjack/action', {
          method: 'POST',
          cookie: cookieA,
          body: { sessionId: sess.sessionId, action: attempt === 0 ? 'double' : 'stand' },
        });
        assert.equal(bjAct.status, 200);
        assert.notEqual(bjAct.json.session.status, 'active');
        assert.ok(bjAct.json.session.dealerCards.every((c) => !c.hidden));

        // Duplicate action on finished session -> 409
        const bjDup = await h.api('/api/economy/games/blackjack/action', {
          method: 'POST',
          cookie: cookieA,
          body: { sessionId: sess.sessionId, action: 'stand' },
        });
        assert.equal(bjDup.status, 409);
        assert.equal(bjDup.json.error, 'game_already_finished');
        bjFinished = bjAct.json.session;
        break;
      } else {
        bjFinished = sess;
      }
    }
    assert.ok(bjFinished);

    // 4. Hi-Lo Cascade: start -> guess_at_least_once guard -> free skips -> hilo_skip_card bag consumption -> no_skips_left
    const buySkip = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: cookieA,
      body: { itemKey: 'hilo_skip_card' },
    });
    assert.equal(buySkip.status, 200);

    const hlStart = await h.api('/api/economy/games/hilo/start', {
      method: 'POST',
      cookie: cookieA,
      body: { betAmount: 20 },
    });
    assert.equal(hlStart.status, 200);
    const hlId = hlStart.json.session.sessionId;
    assert.equal(hlStart.json.session.freeSkipsLeft, 2);
    assert.ok(hlStart.json.session.options.high && hlStart.json.session.options.low);

    // Cashout before guessing -> 400 guess_at_least_once
    const earlyCash = await h.api('/api/economy/games/hilo/cashout', {
      method: 'POST',
      cookie: cookieA,
      body: { sessionId: hlId },
    });
    assert.equal(earlyCash.status, 400);
    assert.equal(earlyCash.json.error, 'guess_at_least_once');

    // Use 2 free skips + 1 bag hilo_skip_card
    const sk1 = await h.api('/api/economy/games/hilo/skip', { method: 'POST', cookie: cookieA, body: { sessionId: hlId } });
    assert.equal(sk1.status, 200);
    assert.equal(sk1.json.usedSkipCard, false);
    assert.equal(sk1.json.session.freeSkipsLeft, 1);

    const sk2 = await h.api('/api/economy/games/hilo/skip', { method: 'POST', cookie: cookieA, body: { sessionId: hlId } });
    assert.equal(sk2.status, 200);
    assert.equal(sk2.json.usedSkipCard, false);
    assert.equal(sk2.json.session.freeSkipsLeft, 0);

    const sk3 = await h.api('/api/economy/games/hilo/skip', { method: 'POST', cookie: cookieA, body: { sessionId: hlId } });
    assert.equal(sk3.status, 200);
    assert.equal(sk3.json.usedSkipCard, true);
    assert.equal(sk3.json.arcade.userStats.hiloSkipCards, 0);

    const sk4 = await h.api('/api/economy/games/hilo/skip', { method: 'POST', cookie: cookieA, body: { sessionId: hlId } });
    assert.equal(sk4.status, 400);
    assert.equal(sk4.json.error, 'no_skips_left');

    // Play Hi-Lo until we hit a winning step & cash out (pick higher-probability side each time)
    let cashedOut = false;
    let activeHl = sk3.json.session;
    for (let round = 0; round < 8 && !cashedOut; round++) {
      if (!activeHl || activeHl.status !== 'active') {
        const nextSt = await h.api('/api/economy/games/hilo/start', {
          method: 'POST',
          cookie: cookieA,
          body: { betAmount: 10 },
        });
        assert.equal(nextSt.status, 200);
        activeHl = nextSt.json.session;
      }
      const dir =
        activeHl.options.high.probabilityPct >= activeHl.options.low.probabilityPct ? 'high' : 'low';
      const gRes = await h.api('/api/economy/games/hilo/guess', {
        method: 'POST',
        cookie: cookieA,
        body: { sessionId: activeHl.sessionId, direction: dir },
      });
      assert.equal(gRes.status, 200);
      activeHl = gRes.json.session;
      if (gRes.json.won && activeHl.status === 'active') {
        const cashRes = await h.api('/api/economy/games/hilo/cashout', {
          method: 'POST',
          cookie: cookieA,
          body: { sessionId: activeHl.sessionId },
        });
        assert.equal(cashRes.status, 200);
        assert.ok(cashRes.json.payout > 0);
        assert.equal(cashRes.json.session.status, 'cashed_out');
        cashedOut = true;
      } else if (gRes.json.autoCashedOut) {
        cashedOut = true;
      }
    }
    assert.equal(cashedOut, true);

    // Verify m_hilo_win_1 auto-unlocked
    const medalsAfterHl = (await h.api('/api/economy/medals', { cookie: cookieA })).json.medals;
    assert.equal(medalsAfterHl.find((m) => m.key === 'm_hilo_win_1').owned, true);

    // 5. Admin 6-Game Dashboard KPIs
    const adminGames = await h.api('/api/admin/economy/games', { cookie: adminCookie });
    assert.equal(adminGames.status, 200);
    assert.ok(adminGames.json.byGame.wheel.plays >= 5);
    assert.ok(adminGames.json.byGame.blackjack.plays >= 1);
    assert.ok(adminGames.json.byGame.hilo.plays >= 1);

    // 6. 3-Language (zh / ja / de) WYSIWYG CSV Export Parity — zero raw kind keys
    for (const [lang, expectedTokens] of [
      ['zh', ['大转盘派奖', '高低牌链提石']],
      ['ja', ['ルーレット獲得', 'ハイロー精算']],
      ['de', ['Glücksrad: Gewinn', 'Hi-Lo: Auszahlung']],
    ]) {
      const csvRes = await h.api(`/api/economy/ledger/export?lang=${lang}`, {
        cookie: cookieA,
        raw: true,
      });
      assert.equal(csvRes.status, 200);
      const csvText = csvRes.text;
      assert.ok(csvText.startsWith('\uFEFF'), `CSV (${lang}) should include UTF-8 BOM`);
      assert.ok(!csvText.includes('game_wheel_win'), `CSV (${lang}) must not leak raw kind key`);
      assert.ok(!csvText.includes('game_hilo_win'), `CSV (${lang}) must not leak raw kind key`);
      for (const tok of expectedTokens) {
        assert.ok(csvText.includes(tok), `CSV (${lang}) should contain localized token "${tok}"`);
      }
    }

    // 7. Multi-Dimensional Arcade Leaderboard API (GET /api/economy/games/leaderboard)
    const lbAll = await h.api('/api/economy/games/leaderboard?game=all&period=all&metric=payout', {
      cookie: cookieA,
    });
    assert.equal(lbAll.status, 200);
    assert.equal(lbAll.json.enabled, true);
    assert.ok(lbAll.json.overview.totalPlays >= 7);
    assert.ok(lbAll.json.overview.activePlayers >= 2);
    assert.ok(lbAll.json.entries.length >= 2);
    assert.equal(lbAll.json.entries[0].rank, 1);
    assert.ok(lbAll.json.entries[0].totalPayout >= lbAll.json.entries[1].totalPayout);
    assert.equal(lbAll.json.hallOfFame.length, 6);
    assert.equal(lbAll.json.gameBreakdown.length, 6);
    assert.ok(lbAll.json.hallOfFame.find((r) => r.gameType === 'wheel').player);
    assert.ok(lbAll.json.hallOfFame.find((r) => r.gameType === 'hilo').player);
    assert.equal(lbAll.json.me.ranked, true);
    assert.equal(lbAll.json.me.username, 'arcade_alpha');
    assert.ok(lbAll.json.me.rank >= 1);

    // Filter by single game + plays metric + anonymous guest access (publicly readable)
    const lbWheelAnon = await h.api('/api/economy/games/leaderboard?game=wheel&period=today&metric=plays');
    assert.equal(lbWheelAnon.status, 200);
    assert.equal(lbWheelAnon.json.filters.game, 'wheel');
    assert.equal(lbWheelAnon.json.filters.period, 'today');
    assert.equal(lbWheelAnon.json.filters.metric, 'plays');
    assert.equal(lbWheelAnon.json.me, null);
    assert.ok(lbWheelAnon.json.entries.length >= 2);
    assert.equal(lbWheelAnon.json.entries[0].username, 'arcade_alpha');
  } finally {
    await h.cleanup();
  }
});

test('15. 30-Level Growth Ladder: full LV.1->LV.30 ascension, milestone medals, 10-lang CSV titles & legacy 7-level Migration 19', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: climber, cookie: climberCookie } = await h.registerMember('peak_climber', 'climber@test.local');

    // Verify 30 levels are monotonic and end at LV.30 山色 (Shanse · gold · 50% discount)
    const cfgRes = await h.api('/api/admin/economy/settings', { cookie: adminCookie });
    assert.equal(cfgRes.status, 200);
    const levels = cfgRes.json.economy.levels;
    assert.equal(levels.length, 30);
    assert.equal(levels[0].nameZh, '初石');
    assert.equal(levels[29].level, 30);
    assert.equal(levels[29].nameZh, '山色');
    assert.equal(levels[29].nameEn, 'Shanse');
    assert.equal(levels[29].badgeTone, 'gold');
    assert.equal(levels[29].itemDiscountPct, 50);
    for (let i = 1; i < levels.length; i++) {
      assert.ok(levels[i].minEarned > levels[i - 1].minEarned, `LV.${i + 1} minEarned must increase`);
      assert.ok(levels[i].dailyCap > levels[i - 1].dailyCap, `LV.${i + 1} dailyCap must increase`);
    }

    // Grant sufficient Shanshi to climb all the way from LV.1 to LV.30
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: climber.id, delta: 600000, reason: '三十境满级压测资金' },
    });

    for (let target = 2; target <= 30; target++) {
      const up = await h.api('/api/economy/level-up', { method: 'POST', cookie: climberCookie, body: {} });
      assert.equal(up.status, 200, `ascension to LV.${target} failed: ${JSON.stringify(up.json)}`);
      assert.equal(up.json.toLevel, target);
    }

    // Attempting to ascend beyond LV.30 returns already_max_level
    const beyond = await h.api('/api/economy/level-up', { method: 'POST', cookie: climberCookie, body: {} });
    assert.equal(beyond.status, 400);
    assert.equal(beyond.json.error, 'already_max_level');

    // Verify LV.30 state & auto-awarded milestone medals (LV.7 / LV.10 / LV.15 / LV.20 / LV.25 / LV.30)
    const sum30 = await h.api('/api/economy/summary', { cookie: climberCookie });
    assert.equal(sum30.status, 200);
    assert.equal(sum30.json.levelState.level, 30);
    assert.equal(sum30.json.levelState.isMaxLevel, true);
    assert.equal(sum30.json.levelState.itemDiscountPct, 50);
    assert.equal(sum30.json.levelState.freeMakeupsPerMonth, 5);
    assert.equal(sum30.json.levelState.waiveTipBurn, true);

    const medalsRes = await h.api('/api/economy/medals', { cookie: climberCookie });
    for (const key of ['m_level_2', 'm_level_7', 'm_level_10', 'm_level_15', 'm_level_20', 'm_level_25', 'm_level_30']) {
      assert.equal(
        medalsRes.json.medals.find((m) => m.key === key)?.owned,
        true,
        `expected milestone medal ${key} to be owned at LV.30`,
      );
    }

    // Verify localized LV.29/LV.30 titles in ledger CSV exports (zh-TW / en / ru / de)
    for (const [lang, expectedTokens] of [
      ['zh-TW', ['LV.29 無極', 'LV.30 山色']],
      ['en', ['LV.29 Infinity', 'LV.30 Shanse']],
      ['ru', ['LV.29 Вечность', 'LV.30 Шаньсэ']],
      ['de', ['LV.29 Unendlich', 'LV.30 Shanse']],
    ]) {
      const csv = await h.api(`/api/economy/ledger/export?period=all&lang=${lang}`, {
        cookie: climberCookie,
        raw: true,
      });
      assert.equal(csv.status, 200);
      for (const tok of expectedTokens) {
        assert.ok(csv.text.includes(tok), `CSV (${lang}) missing localized level title "${tok}"`);
      }
    }

    // Verify admin can save >20 levels (e.g. 31 levels) without being truncated at old 20-level cap
    const custom31 = structuredClone(cfgRes.json.economy);
    custom31.levels.push({
      ...custom31.levels[29],
      level: 31,
      nameZh: '太虚',
      nameEn: 'Void',
      minEarned: 500000,
      upgradeCost: 40000,
    });
    const save31 = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { economy: custom31 },
    });
    assert.equal(save31.status, 200);
    assert.equal(save31.json.economy.levels.length, 31);

    // Verify Migration 19 seamlessly upgrades unmodified legacy 7-level DB settings while preserving custom rewards
    const migDir = mkdtempSync(join(tmpdir(), 'wwwss-mig19-'));
    try {
      const dbPath = join(migDir, 'mig19.sqlite');
      const pwHash = await hashPassword('AdminPass!2026');
      const { db: db1 } = openDatabase({ dbPath, passwordHash: pwHash });
      const curRow = db1.prepare("SELECT value_json FROM site_settings WHERE key = 'economy'").get();
      const legacyObj = JSON.parse(curRow.value_json);
      legacyObj.rewards.registerBonus = 88;
      legacyObj.levels = [
        { level: 1, nameZh: '初石', nameEn: 'Pebble', minEarned: 0, upgradeCost: 0, dailyCap: 100, itemDiscountPct: 0, tipMaxAmount: 500, bonusInviteQuota: 0, bonusCircleQuota: 0, freeMakeupsPerMonth: 0, waiveTipBurn: false, customSealEligible: false, badgeTone: 'stone' },
        { level: 2, nameZh: '青岚', nameEn: 'Mist', minEarned: 100, upgradeCost: 30, dailyCap: 120, itemDiscountPct: 0, tipMaxAmount: 500, bonusInviteQuota: 0, bonusCircleQuota: 0, freeMakeupsPerMonth: 0, waiveTipBurn: false, customSealEligible: true, badgeTone: 'mist' },
        { level: 3, nameZh: '松声', nameEn: 'Pine', minEarned: 300, upgradeCost: 80, dailyCap: 120, itemDiscountPct: 20, tipMaxAmount: 1000, bonusInviteQuota: 0, bonusCircleQuota: 0, freeMakeupsPerMonth: 0, waiveTipBurn: false, customSealEligible: true, badgeTone: 'pine' },
        { level: 4, nameZh: '云岫', nameEn: 'Ridge', minEarned: 800, upgradeCost: 200, dailyCap: 130, itemDiscountPct: 20, tipMaxAmount: 1000, bonusInviteQuota: 1, bonusCircleQuota: 0, freeMakeupsPerMonth: 0, waiveTipBurn: false, customSealEligible: true, badgeTone: 'ridge' },
        { level: 5, nameZh: '叠峰', nameEn: 'Summit', minEarned: 2000, upgradeCost: 500, dailyCap: 140, itemDiscountPct: 25, tipMaxAmount: 1500, bonusInviteQuota: 0, bonusCircleQuota: 1, freeMakeupsPerMonth: 1, waiveTipBurn: false, customSealEligible: true, badgeTone: 'summit' },
        { level: 6, nameZh: '观澜', nameEn: 'Tide', minEarned: 5000, upgradeCost: 1200, dailyCap: 150, itemDiscountPct: 25, tipMaxAmount: 2000, bonusInviteQuota: 1, bonusCircleQuota: 0, freeMakeupsPerMonth: 1, waiveTipBurn: true, customSealEligible: true, badgeTone: 'ink' },
        { level: 7, nameZh: '山色', nameEn: 'Shanse', minEarned: 12000, upgradeCost: 3000, dailyCap: 160, itemDiscountPct: 30, tipMaxAmount: 5000, bonusInviteQuota: 2, bonusCircleQuota: 1, freeMakeupsPerMonth: 2, waiveTipBurn: true, customSealEligible: true, badgeTone: 'vermilion' },
      ];
      db1.prepare("UPDATE site_settings SET value_json = ? WHERE key = 'economy'").run(JSON.stringify(legacyObj));
      db1.prepare('DELETE FROM schema_migrations WHERE version = 19').run();
      db1.close();

      const { db: db2 } = openDatabase({ dbPath, passwordHash: pwHash });
      const upgraded = JSON.parse(db2.prepare("SELECT value_json FROM site_settings WHERE key = 'economy'").get().value_json);
      assert.equal(upgraded.levels.length, 30);
      assert.equal(upgraded.levels[29].nameZh, '山色');
      assert.equal(upgraded.rewards.registerBonus, 88); // Custom admin reward preserved!
      db2.close();
    } finally {
      rmSync(migDir, { recursive: true, force: true });
    }
  } finally {
    await h.cleanup();
  }
});

test('14. Website-Wide 10 New Utility Items: Probabilistic Check-in Crit, Streak Freeze, 24h Ink 2x, Weekly 1.5x, Level/Shop Coupons, Bump Reset & Mines/Blackjack Props', async () => {
  // Pure probability table sanity check for Check-in Crit Card
  assert.equal(rollCheckinCritMultiplier(0), 1);
  assert.equal(rollCheckinCritMultiplier(34), 1);
  assert.equal(rollCheckinCritMultiplier(35), 2);
  assert.equal(rollCheckinCritMultiplier(64), 2);
  assert.equal(rollCheckinCritMultiplier(65), 3);
  assert.equal(rollCheckinCritMultiplier(84), 3);
  assert.equal(rollCheckinCritMultiplier(85), 5);
  assert.equal(rollCheckinCritMultiplier(94), 5);
  assert.equal(rollCheckinCritMultiplier(95), 8);
  assert.equal(rollCheckinCritMultiplier(98), 8);
  assert.equal(rollCheckinCritMultiplier(99), 10);

  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: u, cookie: uCookie } = await h.registerMember('utility_hero', 'utilhero@test.local');

    // Fund user generously for full E2E utility tests
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: u.id, delta: 3000, reason: '十款新道具全量测试资金' },
    });

    // 1. Verify all 10 new items exist in /api/economy/shop with shopGroup metadata
    const shop0 = await h.api('/api/economy/shop', { cookie: uCookie });
    assert.equal(shop0.status, 200);
    const byKey = new Map(shop0.json.items.map((i) => [i.key, i]));
    for (const k of [
      'checkin_crit_card',
      'checkin_crit_pack_3',
      'streak_freeze_card',
      'interact_boost_card',
      'bump_cd_reset',
      'quest_bonus_card',
      'level_discount_card',
      'shop_coupon_20',
      'mines_shield_card',
      'blackjack_free_ticket',
    ]) {
      assert.ok(byKey.has(k), `missing new shop item ${k}`);
      assert.ok(byKey.get(k).shopGroup, `missing shopGroup on ${k}`);
    }

    // 2. Check-in Crit Pack x3 unpack + Crit Card activation + Dew Double coexistence
    const buyPack = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'checkin_crit_pack_3', quantity: 1 },
    });
    assert.equal(buyPack.status, 200);
    assert.equal(buyPack.json.cost, 75);
    const unpackRes = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'checkin_crit_pack_3' },
    });
    assert.equal(unpackRes.status, 200);
    assert.equal(unpackRes.json.inventory.checkin_crit_card, 3);

    // Activate 2 crit charges + 1 Dew Double card (3 days)
    await h.api('/api/economy/bag/use', { method: 'POST', cookie: uCookie, body: { itemKey: 'checkin_crit_card' } });
    const actCrit2 = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'checkin_crit_card' },
    });
    assert.equal(actCrit2.status, 200);
    assert.equal(actCrit2.json.checkinCritCharges, 2);

    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'double_checkin_card', quantity: 1 },
    });
    await h.api('/api/economy/bag/use', { method: 'POST', cookie: uCookie, body: { itemKey: 'double_checkin_card' } });

    // Day 1: Crit HIT (roll=90 => 5x) -> 10 * 5 = 50 SS, AND Dew Double stays at 3 (not wasted!)
    const day1Date = new Date('2026-11-10T04:00:00Z');
    const ciHit = performDailyCheckin(h.db, u.id, { nowDate: day1Date, critRoll: 90 });
    assert.equal(ciHit.critAttempted, true);
    assert.equal(ciHit.critMultiplier, 5);
    assert.equal(ciHit.critMissed, false);
    assert.equal(ciHit.boosted, false);
    assert.equal(ciHit.reward, 50);
    assert.equal(ciHit.boostRemainingAfter, 3, 'Dew Double days must be preserved when Crit hits');
    assert.equal(ciHit.critChargesAfter, 1);

    // Day 2: Crit MISS (roll=10 => 1x) -> falls back to active Dew Double (2x => 20 SS) & Dew drops 3 -> 2
    const day2Date = new Date('2026-11-11T04:00:00Z');
    const ciMissDew = performDailyCheckin(h.db, u.id, { nowDate: day2Date, critRoll: 10 });
    assert.equal(ciMissDew.critAttempted, true);
    assert.equal(ciMissDew.critMultiplier, 1);
    assert.equal(ciMissDew.critMissed, true);
    assert.equal(ciMissDew.boosted, true);
    assert.equal(ciMissDew.reward, 20);
    assert.equal(ciMissDew.boostRemainingAfter, 2);
    assert.equal(ciMissDew.critChargesAfter, 0);

    // Clear Dew Double, activate last Crit Card -> Day 3 Crit MISS with no Dew => plain base 1x (15 SS for streak day 3)
    h.db.prepare('UPDATE users SET checkin_boost_remaining = 0 WHERE id = ?').run(u.id);
    await h.api('/api/economy/bag/use', { method: 'POST', cookie: uCookie, body: { itemKey: 'checkin_crit_card' } });
    const day3Date = new Date('2026-11-12T04:00:00Z');
    const ciMissPlain = performDailyCheckin(h.db, u.id, { nowDate: day3Date, critRoll: 0 });
    assert.equal(ciMissPlain.critAttempted, true);
    assert.equal(ciMissPlain.critMultiplier, 1);
    assert.equal(ciMissPlain.critMissed, true);
    assert.equal(ciMissPlain.boosted, false);
    assert.equal(ciMissPlain.reward, 15);

    // 3. Streak Freeze Shield: skip Day 4 (Nov 13), check in on Day 5 (Nov 14) -> streak seamlessly bridges 3 -> 4!
    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'streak_freeze_card', quantity: 2 },
    });
    await h.api('/api/economy/bag/use', { method: 'POST', cookie: uCookie, body: { itemKey: 'streak_freeze_card' } });
    await h.api('/api/economy/bag/use', { method: 'POST', cookie: uCookie, body: { itemKey: 'streak_freeze_card' } });

    const day5Date = new Date('2026-11-14T04:00:00Z');
    const ciFreeze = performDailyCheckin(h.db, u.id, { nowDate: day5Date });
    assert.equal(ciFreeze.streakFrozen, true);
    assert.equal(ciFreeze.streakDay, 4);
    assert.equal(ciFreeze.streakFreezeRemainingAfter, 1);

    // Multi-day gap (skip Nov 15 & Nov 16, check in Nov 17) must NOT waste the remaining freeze shield!
    const day8Date = new Date('2026-11-17T04:00:00Z');
    const ciNoWaste = performDailyCheckin(h.db, u.id, { nowDate: day8Date });
    assert.equal(ciNoWaste.streakFrozen, false);
    assert.equal(ciNoWaste.streakDay, 1);
    assert.equal(ciNoWaste.streakFreezeRemainingAfter, 1);

    // 4. 24h Ink Double Earnings (interact_boost_card) doubles forum thread reward (10 -> 20 SS)
    await h.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'util-lab', name: '道具实验室', visibility: 'public', joinMode: 'open', allowMemberThreads: true },
    });
    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'interact_boost_card', quantity: 1 },
    });
    const actInk = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'interact_boost_card' },
    });
    assert.equal(actInk.status, 200);
    assert.ok(actInk.json.interactBoostUntil);

    const balBeforeThread = (await h.api('/api/economy/summary', { cookie: uCookie })).json.balance;
    const thRes = await h.api('/api/circles/util-lab/threads', {
      method: 'POST',
      cookie: uCookie,
      body: {
        kind: 'discussion',
        title: '创作双倍墨韵符与顶帖重置实测主题',
        contentMd: '验证激活创作双倍墨韵符后发布论坛主题可以获得双倍基础山石奖励，并测试顶帖冷却重置卡。',
      },
    });
    assert.equal(thRes.status, 201);
    const tid = thRes.json.thread.id;
    const balAfterThread = (await h.api('/api/economy/summary', { cookie: uCookie })).json.balance;
    assert.equal(balAfterThread - balBeforeThread, 20, 'Thread reward should be doubled from 10 to 20 SS');

    // 5. Weekly Quest 1.5x Boost Card (quest_bonus_card): weekly_threads_1 (20 -> 30 SS) + duplicate week rejected
    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'quest_bonus_card', quantity: 2 },
    });
    const actWq1 = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'quest_bonus_card' },
    });
    assert.equal(actWq1.status, 200);
    assert.ok(actWq1.json.weeklyQuestBoostWeek);

    const actWqDup = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'quest_bonus_card' },
    });
    assert.equal(actWqDup.status, 400);
    assert.equal(actWqDup.json.error, 'weekly_quest_boost_already_active');

    const wqClaim = await h.api('/api/economy/quests/claim', {
      method: 'POST',
      cookie: uCookie,
      body: { questKey: 'weekly_threads_1' },
    });
    assert.equal(wqClaim.status, 200);
    assert.equal(wqClaim.json.boosted, true);
    assert.equal(wqClaim.json.baseReward, 20);
    assert.equal(wqClaim.json.reward, 30);

    // 6. Bump Cooldown Reset Card (bump_cd_reset): 10-min safety guard + cooldown bypass
    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'bump_cd_reset', quantity: 1 },
    });
    const b1 = await h.api(`/api/threads/${tid}/bump`, { method: 'POST', cookie: uCookie, body: {} });
    assert.equal(b1.status, 200);

    // Immediate bypass (<10 min) blocked safely
    const bTooSoon = await h.api(`/api/threads/${tid}/bump`, {
      method: 'POST',
      cookie: uCookie,
      body: { bypassCooldown: true },
    });
    assert.equal(bTooSoon.status, 429);
    assert.equal(bTooSoon.json.error, 'bump_reset_too_soon');

    // Backdate last_bumped_at by 1 hour (still inside 24h cooldown, past 10m guard) -> bypass succeeds!
    const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
    h.db.prepare('UPDATE circle_threads SET last_bumped_at = ? WHERE id = ?').run(oneHourAgo, tid);
    const bNormalBlocked = await h.api(`/api/threads/${tid}/bump`, { method: 'POST', cookie: uCookie, body: {} });
    assert.equal(bNormalBlocked.status, 429);
    assert.equal(bNormalBlocked.json.error, 'bump_cooldown');

    const bReset = await h.api(`/api/threads/${tid}/bump`, {
      method: 'POST',
      cookie: uCookie,
      body: { bypassCooldown: true },
    });
    assert.equal(bReset.status, 200);
    assert.equal(bReset.json.usedCooldownReset, true);

    // 7. Market 20% Off Coupon (shop_coupon_20): extra 20% off frame_genesis_aura (680 -> 544 SS, saved 136 SS)
    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'shop_coupon_20', quantity: 2 },
    });
    const selfCouponErr = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'shop_coupon_20', quantity: 1, useCoupon: true },
    });
    assert.equal(selfCouponErr.status, 400);
    assert.equal(selfCouponErr.json.error, 'coupon_not_applicable');

    const buyWithCoupon = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'frame_genesis_aura', quantity: 1, useCoupon: true },
    });
    assert.equal(buyWithCoupon.status, 200);
    assert.equal(buyWithCoupon.json.couponUsed, 'shop_coupon_20');
    assert.equal(buyWithCoupon.json.couponSaved, 136);
    assert.equal(buyWithCoupon.json.cost, 544);

    // 8. Ascension 15% Off Voucher (level_discount_card): LV.1 -> LV.2 (25 SS -> 21 SS, saved 4 SS)
    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'level_discount_card', quantity: 1 },
    });
    // Ensure earned_total >= 100 for LV.2 eligibility
    h.db.prepare('UPDATE users SET coin_earned_total = MAX(coin_earned_total, 200) WHERE id = ?').run(u.id);
    const lvUp = await h.api('/api/economy/level-up', {
      method: 'POST',
      cookie: uCookie,
      body: { useDiscountVoucher: true },
    });
    assert.equal(lvUp.status, 200);
    assert.equal(lvUp.json.toLevel, 2);
    assert.equal(lvUp.json.usedVoucher, 'level_discount_card');
    assert.equal(lvUp.json.cost, 21);
    assert.equal(lvUp.json.savedAmount, 4);

    // 9. Mines Safety Shield (mines_shield_card): absorbs 1st mine hit & keeps game alive, 2nd mine hit detonates
    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'mines_shield_card', quantity: 2 },
    });
    await h.api('/api/economy/bag/use', { method: 'POST', cookie: uCookie, body: { itemKey: 'mines_shield_card' } });
    await h.api('/api/economy/bag/use', { method: 'POST', cookie: uCookie, body: { itemKey: 'mines_shield_card' } });

    const mStart = await h.api('/api/economy/games/mines/start', {
      method: 'POST',
      cookie: uCookie,
      body: { betAmount: 10, mineCount: 5 },
    });
    assert.equal(mStart.status, 200);
    const mId = mStart.json.session.sessionId;
    const mines = JSON.parse(h.db.prepare('SELECT state_json FROM economy_game_sessions WHERE id = ?').get(mId).state_json).mines;

    // Hit 1st mine -> shield triggers, tile defused, game stays active!
    const mShield = await h.api('/api/economy/games/mines/reveal', {
      method: 'POST',
      cookie: uCookie,
      body: { sessionId: mId, tileIndex: mines[0] },
    });
    assert.equal(mShield.status, 200);
    assert.equal(mShield.json.hitMine, false);
    assert.equal(mShield.json.shieldTriggered, true);
    assert.equal(mShield.json.session.status, 'active');
    assert.ok(mShield.json.session.defusedMines.includes(mines[0]));
    assert.equal(mShield.json.minesShieldRemaining, 1);

    // Hit 2nd mine in same run -> max 1 shield per run, so game ends as lost (2nd shield charge preserved!)
    const mBoom = await h.api('/api/economy/games/mines/reveal', {
      method: 'POST',
      cookie: uCookie,
      body: { sessionId: mId, tileIndex: mines[1] },
    });
    assert.equal(mBoom.status, 200);
    assert.equal(mBoom.json.hitMine, true);
    assert.equal(mBoom.json.session.status, 'lost');
    const shieldLeftRow = h.db.prepare('SELECT mines_shield_charges FROM users WHERE id = ?').get(u.id);
    assert.equal(Number(shieldLeftRow.mines_shield_charges), 1);

    // 10. Blackjack Free Entry Chip (blackjack_free_ticket): base stake 10 SS starts for 0 SS
    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: uCookie,
      body: { itemKey: 'blackjack_free_ticket', quantity: 1 },
    });
    const balBeforeBj = (await h.api('/api/economy/summary', { cookie: uCookie })).json.balance;
    const bjStart = await h.api('/api/economy/games/blackjack/start', {
      method: 'POST',
      cookie: uCookie,
      body: { betAmount: 10 },
    });
    assert.equal(bjStart.status, 200);
    assert.equal(bjStart.json.usedTicket, true);
    assert.ok(bjStart.json.balanceAfter >= balBeforeBj, 'Free ticket must not deduct bet from balance');

    // 11. Multi-language CSV export includes localized Crit / Freeze / Ink / Weekly / Coupon / Level Voucher notes
    const csvEn = await h.api('/api/economy/ledger/export?period=all&lang=en', { cookie: uCookie, raw: true });
    assert.equal(csvEn.status, 200);
    assert.match(csvEn.text, /Check-in Crit ×5/);
    assert.match(csvEn.text, /Crit Missed/);
    assert.match(csvEn.text, /Streak Freeze Shield/);
    assert.match(csvEn.text, /2× Ink Boost/);
    assert.match(csvEn.text, /1\.5× Weekly Boost/);
    assert.match(csvEn.text, /20% Coupon saved 136 SS/);
    assert.match(csvEn.text, /15% Voucher saved 4 SS/);
  } finally {
    await h.cleanup();
  }
});

test('Identity Style Cosmetics (16 name styles, 8 card themes, 7 seal finishes, Style Mystery Box, equip & admin grant)', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { cookie: aliceCookie, user: alice } = await h.registerMember('cosmetic_hero', 'cosmetic@test.local');

    // Fund member generously for testing all 3 slots, coupon stacking & mystery box
    const adjRes = await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: alice.id, delta: 6000, reason: '风尚装扮全链路测试资金' },
    });
    assert.equal(adjRes.status, 200);

    // 1. Buy a nickname style -> auto-equips into empty name_style slot & prevents duplicate buy
    const buyName = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'name_vermilion' },
    });
    assert.equal(buyName.status, 200);
    assert.equal(buyName.json.nameStyle, 'name_vermilion');
    assert.equal(buyName.json.shop.nameStyle, 'name_vermilion');

    const dupBuy = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'name_vermilion' },
    });
    assert.equal(dupBuy.status, 409);
    assert.equal(dupBuy.json.error, 'item_already_owned');

    // 2. Buy a card theme & seal finish with coupon stacking on animated name style
    await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'shop_coupon_20', quantity: 1 },
    });
    const buyAuroraCoupon = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'name_aurora_flow', useCoupon: true },
    });
    assert.equal(buyAuroraCoupon.status, 200);
    assert.equal(buyAuroraCoupon.json.couponUsed, 'shop_coupon_20');
    assert.ok(buyAuroraCoupon.json.couponSaved > 0);
    // Existing name_vermilion stays equipped when slot was already filled
    assert.equal(buyAuroraCoupon.json.nameStyle, 'name_vermilion');

    const buyCard = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'card_blueprint' },
    });
    assert.equal(buyCard.status, 200);
    assert.equal(buyCard.json.cardTheme, 'card_blueprint');

    const buySeal = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'seal_gilded_sheen' },
    });
    assert.equal(buySeal.status, 200);
    assert.equal(buySeal.json.sealStyle, 'seal_gilded_sheen');

    // 3. Equip / unequip endpoint validation & switching
    const badSlot = await h.api('/api/economy/bag/equip-cosmetic', {
      method: 'POST',
      cookie: aliceCookie,
      body: { slot: 'invalid_slot', itemKey: 'name_vermilion' },
    });
    assert.equal(badSlot.status, 400);

    const unownedEquip = await h.api('/api/economy/bag/equip-cosmetic', {
      method: 'POST',
      cookie: aliceCookie,
      body: { slot: 'name_style', itemKey: 'name_cobalt' },
    });
    assert.equal(unownedEquip.status, 403);
    assert.equal(unownedEquip.json.error, 'cosmetic_not_owned');

    const switchName = await h.api('/api/economy/bag/equip-cosmetic', {
      method: 'POST',
      cookie: aliceCookie,
      body: { slot: 'name_style', itemKey: 'name_aurora_flow' },
    });
    assert.equal(switchName.status, 200);
    assert.equal(switchName.json.nameStyle, 'name_aurora_flow');

    // 4. Verify propagation to /api/auth/session & /api/blog/users/:handle public profile
    const meRes = await h.api('/api/auth/session', { cookie: aliceCookie });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.user.nameStyle, 'name_aurora_flow');
    assert.equal(meRes.json.user.cardTheme, 'card_blueprint');
    assert.equal(meRes.json.user.sealStyle, 'seal_gilded_sheen');

    const pubProfile = await h.api(`/api/blog/users/${encodeURIComponent(alice.username)}`);
    assert.equal(pubProfile.status, 200);
    assert.equal(pubProfile.json.profile.member.nameStyle, 'name_aurora_flow');
    assert.equal(pubProfile.json.profile.member.cardTheme, 'card_blueprint');
    assert.equal(pubProfile.json.profile.member.sealStyle, 'seal_gilded_sheen');

    // 5. Style Mystery Box: unlocks 1 unowned cosmetic; when all 31 owned -> refunds 160 SS
    const buyBox = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'style_mystery_box', quantity: 2 },
    });
    assert.equal(buyBox.status, 200);

    const openBox1 = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'style_mystery_box' },
    });
    assert.equal(openBox1.status, 200);
    assert.ok(openBox1.json.unlockedCosmetic?.key, 'First style mystery box must unlock an unowned cosmetic');

    // Grant all remaining cosmetics directly into inventory to verify 160 SS complete-collection refund
    const nowIso = new Date().toISOString();
    const allCosmetics = DEFAULT_SHOP_ITEMS.filter((i) =>
      ['name_style', 'card_theme', 'seal_style', 'floor_style'].includes(i.kind),
    );
    assert.equal(allCosmetics.length, 92);
    for (const c of allCosmetics) {
      h.db
        .prepare(
          `INSERT INTO user_inventory (id, user_id, item_key, quantity, meta_json, created_at, updated_at)
           VALUES (?, ?, ?, 1, '{}', ?, ?)
           ON CONFLICT(user_id, item_key) DO NOTHING`,
        )
        .run(`test-cos-${c.key}`, alice.id, c.key, nowIso, nowIso);
    }

    const balBeforeRefund = (await h.api('/api/economy/summary', { cookie: aliceCookie })).json.balance;
    const openBoxRefund = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'style_mystery_box' },
    });
    assert.equal(openBoxRefund.status, 200);
    assert.equal(openBoxRefund.json.unlockedCosmetic, null);
    assert.equal(openBoxRefund.json.coinsWon, 160);
    assert.equal(openBoxRefund.json.balanceAfter, balBeforeRefund + 160);

    // 6. Admin grant cosmetic to a fresh member + unequip verification
    const { cookie: bobCookie, user: bob } = await h.registerMember('cosmetic_bob', 'bob-cos@test.local');
    const admGrant = await h.api('/api/admin/economy/cosmetics/grant', {
      method: 'POST',
      cookie: adminCookie,
      body: { target: bob.username, itemKey: 'card_aurora_veil', note: 'VIP 皮肤赠礼' },
    });
    assert.equal(admGrant.status, 200);
    assert.equal(admGrant.json.itemKey, 'card_aurora_veil');

    const bobMe = await h.api('/api/auth/session', { cookie: bobCookie });
    assert.equal(bobMe.json.user.cardTheme, 'card_aurora_veil');

    const clearCard = await h.api('/api/economy/bag/equip-cosmetic', {
      method: 'POST',
      cookie: bobCookie,
      body: { slot: 'card_theme', itemKey: '' },
    });
    assert.equal(clearCard.status, 200);
    assert.equal(clearCard.json.cardTheme, '');

    // 7. Localized English CSV export includes Style Cosmetic kind label
    const csvEn = await h.api('/api/economy/ledger/export?period=all&lang=en', { cookie: aliceCookie, raw: true });
    assert.equal(csvEn.status, 200);
    assert.match(csvEn.text, /Style Cosmetic/);
  } finally {
    await h.cleanup();
  }
});

test('16. Market 2.0 Grand Expansion: 92 Cosmetics (floor_style), Targeted Boxes, 4-Piece Bundles w/ 50% Refund, Multi-Color Highlights, Medal Slots 3->5, Tip Waiver & Packs', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const { user: alice, cookie: aliceCookie } = await h.registerMember('market2_alice', 'm2alice@test.local');
    const { user: bob, cookie: bobCookie } = await h.registerMember('market2_bob', 'm2bob@test.local');

    // Fund alice generously for full E2E checks
    const fund = await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: alice.id, delta: 20000, reason: 'Market 2.0 test funding' },
    });
    assert.equal(fund.status, 200);

    // 1. Verify exact 92-cosmetic breakdown across 4 slots
    const shopRes = await h.api('/api/economy/shop', { cookie: aliceCookie });
    assert.equal(shopRes.status, 200);
    const byKind = (k) => shopRes.json.items.filter((i) => i.kind === k);
    assert.equal(byKind('name_style').length, 36);
    assert.equal(byKind('card_theme').length, 24);
    assert.equal(byKind('seal_style').length, 20);
    assert.equal(byKind('floor_style').length, 12);
    assert.equal(shopRes.json.medalSlots, 3);

    // 2. Buy & equip floor_style + verify hydration across session, public profile & forum thread
    const buyFloor = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: aliceCookie,
      body: { itemKey: 'floor_aurora_ribbon' },
    });
    assert.equal(buyFloor.status, 200);
    assert.equal(buyFloor.json.shop.floorStyle, 'floor_aurora_ribbon');

    const sessionRes = await h.api('/api/auth/session', { cookie: aliceCookie });
    assert.equal(sessionRes.json.user.floorStyle, 'floor_aurora_ribbon');
    assert.equal(sessionRes.json.user.medalSlots, 3);

    const profileRes = await h.api(`/api/blog/users/${alice.username}`);
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.json.profile.member.floorStyle, 'floor_aurora_ribbon');

    // 3. Medal Showcase Slot Expansion: 3 -> 4 -> 5, then blocked at max 5
    const up4 = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: aliceCookie,
      body: { kind: 'medal_slot_plus_1' },
    });
    assert.equal(up4.status, 200);
    assert.equal(up4.json.medalSlots, 4);
    assert.equal(up4.json.shop.medalSlots, 4);

    const up5 = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: aliceCookie,
      body: { kind: 'medal_slot_plus_1' },
    });
    assert.equal(up5.status, 200);
    assert.equal(up5.json.medalSlots, 5);

    const up6 = await h.api('/api/economy/redeem', {
      method: 'POST',
      cookie: aliceCookie,
      body: { kind: 'medal_slot_plus_1' },
    });
    assert.equal(up6.status, 400);
    assert.equal(up6.json.error, 'medal_slots_max_reached');

    // Grant 5 medals & equip all 5 simultaneously
    const sampleMedals = DEFAULT_MEDALS.slice(0, 5).map((m) => m.key);
    for (const mk of sampleMedals) {
      await h.api('/api/admin/economy/medals/grant', {
        method: 'POST',
        cookie: adminCookie,
        body: { target: alice.username, medalKey: mk, note: '5-slot test' },
      });
    }
    const eq5 = await h.api('/api/economy/medals/equip', {
      method: 'POST',
      cookie: aliceCookie,
      body: { medalKeys: sampleMedals },
    });
    assert.equal(eq5.status, 200);
    assert.equal(eq5.json.maxEquippedSlots, 5);
    assert.equal(eq5.json.equippedKeys.length, 5);

    const profWith5 = await h.api(`/api/blog/users/${alice.username}`);
    assert.equal(profWith5.json.profile.member.equippedMedals.length, 5);

    // 4. Targeted Cosmetic Boxes unlock ONLY their targeted slot
    for (const [boxKey, expectedKind] of [
      ['name_style_box', 'name_style'],
      ['card_theme_box', 'card_theme'],
      ['seal_style_box', 'seal_style'],
      ['floor_style_box', 'floor_style'],
    ]) {
      const b = await h.api('/api/economy/shop/buy', {
        method: 'POST',
        cookie: aliceCookie,
        body: { itemKey: boxKey },
      });
      assert.equal(b.status, 200, `${boxKey} buy failed`);
      const u = await h.api('/api/economy/bag/use', {
        method: 'POST',
        cookie: aliceCookie,
        body: { itemKey: boxKey },
      });
      assert.equal(u.status, 200, `${boxKey} open failed`);
      assert.equal(u.json.unlockedCosmetic?.kind, expectedKind);
    }

    // 5. 4-Piece Theme Bundle w/ 50% SS duplicate auto-refund
    // Ensure bob owns ONLY name_celadon (140 SS -> 50% refund = 70 SS) before opening bundle_shanse_celadon
    await h.api('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: bob.id, delta: 2000, reason: 'Bundle refund test' },
    });
    const buyPiece = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: bobCookie,
      body: { itemKey: 'name_celadon' },
    });
    assert.equal(buyPiece.status, 200);
    const buyBundle = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: bobCookie,
      body: { itemKey: 'bundle_shanse_celadon' },
    });
    assert.equal(buyBundle.status, 200);
    const balBeforeBundle = (await h.api('/api/economy/summary', { cookie: bobCookie })).json.balance;
    const openBundle = await h.api('/api/economy/bag/use', {
      method: 'POST',
      cookie: bobCookie,
      body: { itemKey: 'bundle_shanse_celadon' },
    });
    assert.equal(openBundle.status, 200);
    assert.equal(openBundle.json.unlockedCosmetics.length, 3);
    assert.deepEqual(openBundle.json.duplicateKeys, ['name_celadon']);
    assert.equal(openBundle.json.refundCoins, 70);
    assert.equal(openBundle.json.balanceAfter, balBeforeBundle + 70);

    // 6. Multi-color Forum Thread Highlight Cards (Emerald 48h, Gold 72h, Aurora 72h) + floorStyle on thread/reply
    const mkCircle = await h.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'market2-lab', name: '市集测试版', descriptionMd: '测试', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(mkCircle.status, 201);
    await h.api('/api/circles/market2-lab/join', { method: 'POST', cookie: aliceCookie });
    const thRes = await h.api('/api/circles/market2-lab/threads', {
      method: 'POST',
      cookie: aliceCookie,
      body: { title: '多色高亮与楼层边线测试', kind: 'discussion', contentMd: '测试正文内容。' },
    });
    assert.equal(thRes.status, 201);
    const threadId = thRes.json.thread.id;
    assert.equal(thRes.json.thread.author.floorStyle, 'floor_aurora_ribbon');

    for (const [cardKey, expectedStyle, expectedHours] of [
      ['highlight_emerald_48h', 'emerald', 48],
      ['highlight_gold_72h', 'gold', 72],
      ['highlight_aurora_72h', 'aurora', 72],
    ]) {
      const bc = await h.api('/api/economy/shop/buy', {
        method: 'POST',
        cookie: aliceCookie,
        body: { itemKey: cardKey },
      });
      assert.equal(bc.status, 200);
      const hl = await h.api(`/api/threads/${threadId}/highlight`, {
        method: 'POST',
        cookie: aliceCookie,
        body: { useVoucher: true, cardKey },
      });
      assert.equal(hl.status, 200);
      assert.equal(hl.json.usedVoucher, cardKey);
      assert.equal(hl.json.highlightStyle, expectedStyle);
      assert.equal(hl.json.durationHours, expectedHours);

      const getTh = await h.api(`/api/threads/${threadId}`, { cookie: aliceCookie });
      assert.equal(getTh.json.thread.isHighlighted, true);
      assert.equal(getTh.json.thread.highlightStyle, expectedStyle);
    }

    // 7. Zero-Burn Tip Shield (tip_fee_waiver): configure 10% burn rate, verify auto-waiver gives recipient 100% SS
    const curEcoCfg = (await h.api('/api/admin/economy/settings', { cookie: adminCookie })).json.economy;
    const setBurn = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { sinks: { ...curEcoCfg.sinks, tipBurnRatePct: 10 } },
    });
    assert.equal(setBurn.status, 200);
    const buyWaiver = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie: bobCookie,
      body: { itemKey: 'tip_fee_waiver' },
    });
    assert.equal(buyWaiver.status, 200);
    const aliceBalBeforeTip = (await h.api('/api/economy/summary', { cookie: aliceCookie })).json.balance;
    const tipRes = await h.api('/api/economy/tip', {
      method: 'POST',
      cookie: bobCookie,
      body: { targetType: 'thread', targetId: threadId, amount: 100, message: '100%全额打赏测试' },
    });
    assert.equal(tipRes.status, 200);
    assert.equal(tipRes.json.usedTipWaiver, true);
    assert.equal(tipRes.json.burned, 0);
    assert.equal(tipRes.json.netReceived, 100);
    const aliceBalAfterTip = (await h.api('/api/economy/summary', { cookie: aliceCookie })).json.balance;
    assert.equal(aliceBalAfterTip, aliceBalBeforeTip + 100);

    // 8. New Arcade & AI Packs unpack cleanly
    for (const [packKey, innerKey, qty] of [
      ['ai_free_pack_5', 'ai_free_pass', 5],
      ['hilo_pack_5', 'hilo_skip_card', 5],
      ['blackjack_pack_5', 'blackjack_free_ticket', 5],
      ['mines_shield_pack_3', 'mines_shield_card', 3],
    ]) {
      const bp = await h.api('/api/economy/shop/buy', {
        method: 'POST',
        cookie: aliceCookie,
        body: { itemKey: packKey },
      });
      assert.equal(bp.status, 200, `${packKey} buy failed`);
      const up = await h.api('/api/economy/bag/use', {
        method: 'POST',
        cookie: aliceCookie,
        body: { itemKey: packKey },
      });
      assert.equal(up.status, 200, `${packKey} unpack failed`);
      assert.ok(Number(up.json.inventory[innerKey] || 0) >= qty);
    }

    // 9. Admin grant floor_style + 10-language CSV includes Medal Slot Upgrade & Set Duplicate Refund
    const admFloor = await h.api('/api/admin/economy/cosmetics/grant', {
      method: 'POST',
      cookie: adminCookie,
      body: { target: bob.username, itemKey: 'floor_prism_flux', note: '全息边线赠礼' },
    });
    assert.equal(admFloor.status, 200);
    const csvAlice = await h.api('/api/economy/ledger/export?period=all&lang=en', { cookie: aliceCookie, raw: true });
    assert.equal(csvAlice.status, 200);
    assert.match(csvAlice.text, /Medal Slot Upgrade/);
    const csvBob = await h.api('/api/economy/ledger/export?period=all&lang=en', { cookie: bobCookie, raw: true });
    assert.equal(csvBob.status, 200);
    assert.match(csvBob.text, /Set Duplicate Refund/);
  } finally {
    await h.cleanup();
  }
});
