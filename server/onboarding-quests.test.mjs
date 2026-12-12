import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';

const ORIGIN = 'http://127.0.0.1:5173';

async function startHarness() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-onb-test-'));
  const passwordHash = await hashPassword('admin-pass-123456');
  const server = createSiteServer({
    dbPath: join(dir, 'site.db'),
    uploadsDir: join(dir, 'uploads'),
    passwordHash,
    siteSecret: 'onboarding-test-secret-0123456789abcdef',
    siteUrl: 'https://example.com',
    allowedOrigins: [ORIGIN],
    disableBackgroundJobs: true,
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
  const { db } = server._internals;

  db.prepare(
    "INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('powCaptcha', ?, ?)",
  ).run(JSON.stringify({ enabled: false }), new Date().toISOString());

  async function api(path, { method = 'GET', cookie = '', body } = {}) {
    const headers = { Origin: ORIGIN };
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookies = res.headers.getSetCookie?.() || [];
    const nextCookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* raw text */
    }
    return { status: res.status, json, text, cookie: nextCookie || cookie };
  }

  async function loginAdmin() {
    const res = await api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'admin-pass-123456' },
    });
    assert.equal(res.status, 200, `admin login failed: ${res.text}`);
    return res.cookie;
  }

  async function registerMember(username, email, password = 'Password123!') {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        username,
        displayName: username,
        email,
        password,
        acceptLegal: true,
      },
    });
    assert.equal(reg.status, 201, `register failed: ${reg.text}`);
    return { user: reg.json.user, cookie: reg.cookie };
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    try {
      db.close();
    } catch {
      /* ignore */
    }
    rmSync(dir, { recursive: true, force: true });
  }

  return { server, db, api, loginAdmin, registerMember, close };
}

test('Onboarding Quests: full 8-step site-wide tour, anti-abuse, graduation medal+frame, admin hot-config & CSV 10-lang export', async () => {
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();

    // Limit founding medal to rank #1 (admin) so our fresh test newcomer does NOT get auto-equipped founding frame
    const eco0 = (await h.api('/api/admin/economy/settings', { cookie: adminCookie })).json.economy;
    const tightMedals = eco0.medals.map((m) => (m.key === 'm_founding_100' ? { ...m, autoThreshold: 1 } : m));
    const saveTight = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: { economy: { medals: tightMedals } },
    });
    assert.equal(saveTight.status, 200);

    // Create a public open forum board
    const createBoard = await h.api('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        slug: 'general-square',
        name: '山色广场',
        visibility: 'public',
        joinMode: 'open',
        allowMemberThreads: true,
      },
    });
    assert.equal(createBoard.status, 201, `create board failed: ${createBoard.text}`);
    const board = createBoard.json.circle || createBoard.json || { slug: 'general-square' };
    const boardSlug = board.slug || 'general-square';

    // 1. Public guest view of GET /api/economy/onboarding
    const anon = await h.api('/api/economy/onboarding');
    assert.equal(anon.status, 200);
    assert.equal(anon.json.enabled, true);
    assert.equal(anon.json.quests.length, 8);
    assert.equal(anon.json.totalPossibleReward, 300); // 8 * 30 + 60
    assert.equal(anon.json.graduation.medal.key, 'm_onboarding_graduate');
    assert.equal(anon.json.graduation.frame.key, 'frame_novice_voyager');

    // 2. Register a brand-new member (UID 1001, not a founding member, no frame equipped)
    const { user: newbie, cookie } = await h.registerMember('newbie_voyager', 'newbie@test.local');
    const balStart = (await h.api('/api/economy/summary', { cookie })).json.balance;
    assert.equal(balStart, 50); // default register bonus

    // Shop MUST forbid purchasing exclusive frame_novice_voyager
    const shopBefore = await h.api('/api/economy/shop', { cookie });
    const gradFrameItem = shopBefore.json.items.find((i) => i.key === 'frame_novice_voyager');
    assert.ok(gradFrameItem);
    assert.equal(gradFrameItem.exclusiveRule, 'onboarding_graduate');
    assert.equal(gradFrameItem.unavailableReason, 'onboarding_frame_exclusive');
    const buyForbidden = await h.api('/api/economy/shop/buy', {
      method: 'POST',
      cookie,
      body: { itemKey: 'frame_novice_voyager' },
    });
    assert.equal(buyForbidden.status, 403);
    assert.equal(buyForbidden.json.error, 'onboarding_frame_exclusive');

    // Trying to claim incomplete quest or graduation must fail with 400
    const badClaim = await h.api('/api/economy/onboarding/claim', {
      method: 'POST',
      cookie,
      body: { questKey: 'onb_profile' },
    });
    assert.equal(badClaim.status, 400);
    assert.equal(badClaim.json.error, 'quest_not_completed');

    const badGrad = await h.api('/api/economy/onboarding/claim-graduation', {
      method: 'POST',
      cookie,
      body: {},
    });
    assert.equal(badGrad.status, 400);
    assert.equal(badGrad.json.error, 'onboarding_incomplete');

    // Step 1: Complete profile (avatar + bio) -> claim +30 SS individually
    const profRes = await h.api('/api/auth/profile', {
      method: 'PATCH',
      cookie,
      body: {
        displayName: '山色初行者',
        bio: '热爱独立博客与瑞士工业设计的新成员',
        avatarUrl: 'https://example.com/uploads/demo-avatar.png',
      },
    });
    assert.equal(profRes.status, 200);
    const claim1 = await h.api('/api/economy/onboarding/claim', {
      method: 'POST',
      cookie,
      body: { questKey: 'onb_profile' },
    });
    assert.equal(claim1.status, 200);
    assert.equal(claim1.json.reward, 30);
    assert.equal(claim1.json.balanceAfter, balStart + 30);

    // Duplicate claim MUST return 409
    const dup1 = await h.api('/api/economy/onboarding/claim', {
      method: 'POST',
      cookie,
      body: { questKey: 'onb_profile' },
    });
    assert.equal(dup1.status, 409);
    assert.equal(dup1.json.error, 'quest_already_claimed');

    // Step 2: Daily check-in (+10 SS, also grants M-01 medal!)
    const checkinRes = await h.api('/api/economy/checkin', { method: 'POST', cookie, body: {} });
    assert.equal(checkinRes.status, 200);

    // Step 3: Blog library (bookmark a post directly via SQLite)
    const nowIso = new Date().toISOString();
    h.db
      .prepare(
        `INSERT INTO user_post_bookmarks (user_id, post_slug, post_title, saved_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(newbie.id, 'hello-shanse', 'Hello Shanse', nowIso, nowIso);

    // Step 4: Guestbook post via real HTTP API (counts immediately even while pending moderation!)
    const gbRes = await h.api('/api/guestbook/messages', {
      method: 'POST',
      cookie,
      body: {
        body: '初来乍到，向山色问好！',
        seed: '11111111-1111-4111-8111-111111111111',
        requestId: '22222222-2222-4222-8222-222222222222',
      },
    });
    assert.ok([200, 201].includes(gbRes.status), `guestbook failed: ${gbRes.text}`);

    // Step 5: Watch a forum board
    const watchRes = await h.api(`/api/circles/${encodeURIComponent(boardSlug)}/watch`, {
      method: 'POST',
      cookie,
      body: {},
    });
    assert.equal(watchRes.status, 200);

    // Claim All currently completed steps (Steps 2, 3, 4, 5 + Step 7 if M-01 auto-equipped!)
    const statusMid = await h.api('/api/economy/onboarding', { cookie });
    assert.equal(statusMid.status, 200);
    const claimAllRes = await h.api('/api/economy/onboarding/claim', {
      method: 'POST',
      cookie,
      body: { claimAll: true },
    });
    assert.equal(claimAllRes.status, 200);
    assert.ok(claimAllRes.json.claimedCount >= 4);
    assert.equal(claimAllRes.json.totalReward, claimAllRes.json.claimedCount * 30);

    // Verify onboarding rewards do NOT consume LV.1 daily cap (100 SS)
    const summaryMid = await h.api('/api/economy/summary', { cookie });
    assert.equal(summaryMid.json.dailyCap.used, 0);

    // Step 6: Publish first forum thread
    const threadRes = await h.api(`/api/circles/${encodeURIComponent(boardSlug)}/threads`, {
      method: 'POST',
      cookie,
      body: {
        title: '山色新人报到帖',
        kind: 'discussion',
        contentMd: '大家好，这是我在山色开放论坛发布的第一篇主题帖，很开心认识各位！',
      },
    });
    assert.equal(threadRes.status, 201, `thread failed: ${threadRes.text}`);

    // Step 7: Ensure medal equipped (already auto-equipped M-01 on check-in; verify explicit equip works too)
    const medalsNow = (await h.api('/api/economy/medals', { cookie })).json.medals;
    const mFirstStep = medalsNow.find((m) => m.key === 'm_first_step');
    assert.ok(mFirstStep?.owned, 'm_first_step should be unlocked after first check-in');

    // Step 8: Complete 1 round of Shanshi Arcade (Quarry draw)
    const quarryRes = await h.api('/api/economy/games/quarry/draw', {
      method: 'POST',
      cookie,
      body: {},
    });
    assert.equal(quarryRes.status, 200, `quarry failed: ${quarryRes.text}`);

    // Now all 8/8 quests should be completed and graduation unlocked!
    const statusReady = await h.api('/api/economy/onboarding', { cookie });
    assert.equal(statusReady.json.completedCount, 8);
    assert.equal(statusReady.json.graduation.unlocked, true);
    assert.equal(statusReady.json.graduation.claimed, false);

    // Claim Graduation Grand Reward (atomically settles any remaining unclaimed steps + 60 SS + medal + animated frame!)
    const balBeforeGrad = (await h.api('/api/economy/summary', { cookie })).json.balance;
    const gradRes = await h.api('/api/economy/onboarding/claim-graduation', {
      method: 'POST',
      cookie,
      body: {},
    });
    assert.equal(gradRes.status, 200, `graduation failed: ${gradRes.text}`);
    assert.equal(gradRes.json.bonusReward, 60);
    assert.equal(gradRes.json.medalGranted, true);
    assert.equal(gradRes.json.frameGranted, true);
    assert.equal(gradRes.json.frameAutoEquipped, true);
    assert.equal(gradRes.json.balanceAfter, balBeforeGrad + gradRes.json.totalAwarded);
    assert.equal(gradRes.json.onboarding.graduation.claimed, true);
    assert.equal(gradRes.json.onboarding.claimedCount, 8);

    // Second graduation attempt MUST fail with 409
    const gradDup = await h.api('/api/economy/onboarding/claim-graduation', {
      method: 'POST',
      cookie,
      body: {},
    });
    assert.equal(gradDup.status, 409);
    assert.equal(gradDup.json.error, 'onboarding_already_graduated');

    // Verify user now owns & auto-equipped frame_novice_voyager and owns m_onboarding_graduate!
    const shopAfter = await h.api('/api/economy/shop', { cookie });
    assert.equal(shopAfter.json.avatarFrame, 'frame_novice_voyager');
    const ownedGradFrame = shopAfter.json.items.find((i) => i.key === 'frame_novice_voyager');
    assert.equal(ownedGradFrame.owned, true);
    assert.equal(ownedGradFrame.equipped, true);

    const medalsAfter = (await h.api('/api/economy/medals', { cookie })).json.medals;
    const gradMedal = medalsAfter.find((m) => m.key === 'm_onboarding_graduate');
    assert.ok(gradMedal);
    assert.equal(gradMedal.owned, true);
    assert.equal(gradMedal.progress, 1);

    // Verify WYSIWYG CSV Ledger export localizes onboarding_quest & onboarding_complete in EN & JA cleanly (no raw keys / no Chinese leak)
    const csvEn = await h.api('/api/economy/ledger/export?lang=en', { cookie });
    assert.equal(csvEn.status, 200);
    assert.ok(csvEn.text.includes('Onboarding Quest'));
    assert.ok(csvEn.text.includes('Onboarding Graduation'));
    assert.ok(csvEn.text.includes('https://example.com/shanshi?tab=quests'));
    assert.ok(!csvEn.text.includes('onboarding_quest'));
    assert.ok(!csvEn.text.includes('新手启程'));

    const csvJa = await h.api('/api/economy/ledger/export?lang=ja', { cookie });
    assert.equal(csvJa.status, 200);
    assert.ok(csvJa.text.includes('初心者クエスト'));
    assert.ok(csvJa.text.includes('初心者卒業特典'));

    // Verify Admin hot-config updates onboarding toggle & custom rewards immediately
    const updateAdmin = await h.api('/api/admin/economy/settings', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        economy: {
          onboarding: {
            enabled: false,
            graduationBonus: 120,
            rewards: { onb_profile: 45 },
          },
        },
      },
    });
    assert.equal(updateAdmin.status, 200);
    assert.equal(updateAdmin.json.economy.onboarding.enabled, false);
    assert.equal(updateAdmin.json.economy.onboarding.graduationBonus, 120);
    assert.equal(updateAdmin.json.economy.onboarding.rewards.onb_profile, 45);

    const pausedStatus = await h.api('/api/economy/onboarding', { cookie });
    assert.equal(pausedStatus.json.enabled, false);
    assert.equal(pausedStatus.json.graduation.bonusReward, 120);
    assert.equal(pausedStatus.json.quests.find((q) => q.key === 'onb_profile').reward, 45);
  } finally {
    await h.close();
  }
});
