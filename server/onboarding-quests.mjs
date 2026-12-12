import { dispatchEconomyNotification } from './circles-notify.mjs';
import { addInventoryQtyTx, applyLedgerDelta, getEconomySettings, withEconomyTx } from './economy.mjs';
import {
  DEFAULT_ONBOARDING_CONFIG,
  DEFAULT_ONBOARDING_QUEST_KEYS,
  getBizDate,
  getMedalConfig,
  getShopItemConfig,
} from './economy-config.mjs';
import { grantMedalTx } from './economy-market.mjs';
import { ApiError } from './http-utils.mjs';

export const ONBOARDING_GRADUATION_KEY = '__graduation__';
export const ONBOARDING_MEDAL_KEY = 'm_onboarding_graduate';
export const ONBOARDING_FRAME_KEY = 'frame_novice_voyager';

export const DEFAULT_ONBOARDING_QUESTS = [
  { key: 'onb_profile', target: 1, defaultReward: 30, route: '/me?tab=profile', channel: 'profile' },
  { key: 'onb_checkin', target: 1, defaultReward: 30, route: '/me', channel: 'checkin' },
  { key: 'onb_blog_library', target: 1, defaultReward: 30, route: '/', channel: 'blog' },
  { key: 'onb_guestbook', target: 1, defaultReward: 30, route: '/guestbook', channel: 'guestbook' },
  { key: 'onb_forum_follow', target: 1, defaultReward: 30, route: '/forum', channel: 'follow' },
  { key: 'onb_forum_thread', target: 1, defaultReward: 30, route: '/forum/new', channel: 'forum' },
  { key: 'onb_shanshi_identity', target: 1, defaultReward: 30, route: '/shanshi?tab=medals', channel: 'shanshi' },
  { key: 'onb_arcade_play', target: 1, defaultReward: 30, route: '/arcade', channel: 'arcade' },
];

const QUEST_KEY_SET = new Set(DEFAULT_ONBOARDING_QUEST_KEYS);

function hasRow(db, sql, ...params) {
  try {
    return Boolean(db.prepare(sql).get(...params));
  } catch {
    return false;
  }
}

export function measureOnboardingProgress(db, userId) {
  if (!userId) {
    return Object.fromEntries(DEFAULT_ONBOARDING_QUEST_KEYS.map((k) => [k, 0]));
  }

  const user = db
    .prepare('SELECT avatar_url, bio FROM users WHERE id = ?')
    .get(userId);
  const profileDone =
    Boolean(user?.avatar_url && String(user.avatar_url).trim()) &&
    Boolean(user?.bio && String(user.bio).trim());

  const checkinDone =
    hasRow(db, 'SELECT 1 FROM coin_checkins WHERE user_id = ? LIMIT 1', userId) ||
    hasRow(
      db,
      "SELECT 1 FROM coin_ledger WHERE user_id = ? AND kind IN ('daily_checkin', 'makeup_checkin_reward') LIMIT 1",
      userId,
    );

  const blogLibraryDone =
    hasRow(db, 'SELECT 1 FROM user_post_bookmarks WHERE user_id = ? LIMIT 1', userId) ||
    hasRow(db, 'SELECT 1 FROM user_highlights WHERE user_id = ? LIMIT 1', userId) ||
    hasRow(
      db,
      "SELECT 1 FROM comments WHERE author_user_id = ? AND status IN ('published', 'pending') LIMIT 1",
      userId,
    );

  const guestbookDone = hasRow(
    db,
    "SELECT 1 FROM messages WHERE author_user_id = ? AND status IN ('published', 'pending') LIMIT 1",
    userId,
  );

  const forumFollowDone =
    hasRow(
      db,
      `SELECT 1 FROM forum_board_watches w
       JOIN circles c ON c.id = w.circle_id
       WHERE w.user_id = ? AND c.status = 'active' LIMIT 1`,
      userId,
    ) ||
    hasRow(
      db,
      `SELECT 1 FROM circle_members cm
       JOIN circles c ON c.id = cm.circle_id
       WHERE cm.user_id = ? AND cm.status = 'active' AND c.status = 'active' LIMIT 1`,
      userId,
    ) ||
    hasRow(db, 'SELECT 1 FROM user_follows WHERE follower_id = ? LIMIT 1', userId);

  const forumThreadDone = hasRow(
    db,
    "SELECT 1 FROM circle_threads WHERE author_id = ? AND status IN ('published', 'pending_review') LIMIT 1",
    userId,
  );

  const shanshiIdentityDone =
    hasRow(db, 'SELECT 1 FROM user_medals WHERE user_id = ? AND equipped = 1 LIMIT 1', userId) ||
    hasRow(db, 'SELECT 1 FROM user_inventory WHERE user_id = ? AND quantity > 0 LIMIT 1', userId) ||
    hasRow(
      db,
      `SELECT 1 FROM coin_ledger
       WHERE user_id = ?
         AND kind IN ('shop_purchase', 'frame_purchase', 'medal_purchase', 'uid_purchase', 'custom_seal')
       LIMIT 1`,
      userId,
    );

  const arcadePlayDone = hasRow(
    db,
    "SELECT 1 FROM economy_game_sessions WHERE user_id = ? AND status != 'active' LIMIT 1",
    userId,
  );

  return {
    onb_profile: profileDone ? 1 : 0,
    onb_checkin: checkinDone ? 1 : 0,
    onb_blog_library: blogLibraryDone ? 1 : 0,
    onb_guestbook: guestbookDone ? 1 : 0,
    onb_forum_follow: forumFollowDone ? 1 : 0,
    onb_forum_thread: forumThreadDone ? 1 : 0,
    onb_shanshi_identity: shanshiIdentityDone ? 1 : 0,
    onb_arcade_play: arcadePlayDone ? 1 : 0,
  };
}

function getEffectiveOnboardingCfg(ecoCfg) {
  const onb = ecoCfg?.onboarding || DEFAULT_ONBOARDING_CONFIG;
  return {
    enabled: ecoCfg?.enabled !== false && onb.enabled !== false,
    graduationBonus: Number(onb.graduationBonus ?? DEFAULT_ONBOARDING_CONFIG.graduationBonus),
    rewards: {
      ...DEFAULT_ONBOARDING_CONFIG.rewards,
      ...(onb.rewards && typeof onb.rewards === 'object' ? onb.rewards : {}),
    },
  };
}

export function getOnboardingQuestsStatus(db, userId, nowDate = new Date()) {
  const ecoCfg = getEconomySettings(db);
  const onbCfg = getEffectiveOnboardingCfg(ecoCfg);
  const progressMap = measureOnboardingProgress(db, userId);

  const claims = userId
    ? db
        .prepare('SELECT quest_key, reward, claimed_at FROM economy_onboarding_claims WHERE user_id = ?')
        .all(userId)
    : [];
  const claimMap = new Map(claims.map((r) => [r.quest_key, r]));

  const quests = DEFAULT_ONBOARDING_QUESTS.map((q) => {
    const rawProgress = Number(progressMap[q.key] || 0);
    const progress = Math.min(q.target, rawProgress);
    const claim = claimMap.get(q.key);
    const reward = Number(onbCfg.rewards[q.key] ?? q.defaultReward);
    return {
      key: q.key,
      channel: q.channel,
      route: q.route,
      progress,
      target: q.target,
      reward,
      completed: rawProgress >= q.target,
      claimed: Boolean(claim),
      claimedAt: claim?.claimed_at || null,
    };
  });

  const gradClaim = claimMap.get(ONBOARDING_GRADUATION_KEY) || null;
  const completedCount = quests.filter((q) => q.completed).length;
  const claimedCount = quests.filter((q) => q.claimed).length;
  const claimableQuests = quests.filter((q) => q.completed && !q.claimed);
  const claimableRewardSum = claimableQuests.reduce((acc, q) => acc + q.reward, 0);
  const stepRewardTotal = quests.reduce((acc, q) => acc + q.reward, 0);
  const allCompleted = completedCount === quests.length;

  const medalCfg = getMedalConfig(ecoCfg, ONBOARDING_MEDAL_KEY);
  const frameCfg = getShopItemConfig(ecoCfg, ONBOARDING_FRAME_KEY);

  return {
    enabled: onbCfg.enabled,
    currencySymbol: ecoCfg.currencySymbol || 'SS',
    quests,
    totalCount: quests.length,
    completedCount,
    claimedCount,
    claimableCount: claimableQuests.length,
    claimableRewardSum,
    stepRewardTotal,
    totalPossibleReward: stepRewardTotal + onbCfg.graduationBonus,
    graduation: {
      unlocked: allCompleted,
      claimed: Boolean(gradClaim),
      claimedAt: gradClaim?.claimed_at || null,
      bonusReward: onbCfg.graduationBonus,
      medal: medalCfg
        ? {
            key: medalCfg.key,
            code: medalCfg.code,
            nameZh: medalCfg.nameZh,
            nameEn: medalCfg.nameEn,
            tier: medalCfg.tier,
            chassis: medalCfg.chassis,
            iconKey: medalCfg.iconKey,
          }
        : {
            key: ONBOARDING_MEDAL_KEY,
            code: 'M-138',
            nameZh: '山色启程',
            nameEn: 'Shanse Voyager',
            tier: 'vermilion',
            chassis: 'shield',
            iconKey: 'r_voyager_compass',
          },
      frame: frameCfg
        ? {
            key: frameCfg.key,
            nameZh: frameCfg.nameZh,
            nameEn: frameCfg.nameEn,
            animated: Boolean(frameCfg.animated),
          }
        : {
            key: ONBOARDING_FRAME_KEY,
            nameZh: '初行山色 · 启程青岚',
            nameEn: 'Novice Voyager · Dawn Aura',
            animated: true,
          },
    },
    evaluatedAt: (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString(),
  };
}

export function claimOnboardingQuest(db, _notify, { userId, questKey, nowDate = new Date() }) {
  const cleanKey = String(questKey || '').trim();
  if (!QUEST_KEY_SET.has(cleanKey)) {
    throw new ApiError(400, 'invalid_quest_key');
  }

  const ecoCfg = getEconomySettings(db);
  const onbCfg = getEffectiveOnboardingCfg(ecoCfg);
  if (!onbCfg.enabled) throw new ApiError(403, 'onboarding_disabled');

  const user = db
    .prepare("SELECT id, status, coin_balance FROM users WHERE id = ? AND status = 'active'")
    .get(userId);
  if (!user) throw new ApiError(404, 'user_not_found');

  const progressMap = measureOnboardingProgress(db, userId);
  if (Number(progressMap[cleanKey] || 0) < 1) {
    throw new ApiError(400, 'quest_not_completed');
  }

  const reward = Number(onbCfg.rewards[cleanKey] ?? 30);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, ecoCfg.timezone);

  const txResult = withEconomyTx(db, () => {
    const exists = db
      .prepare('SELECT 1 FROM economy_onboarding_claims WHERE user_id = ? AND quest_key = ?')
      .get(userId, cleanKey);
    if (exists) {
      throw new ApiError(409, 'quest_already_claimed');
    }

    db.prepare(
      `INSERT INTO economy_onboarding_claims (user_id, quest_key, reward, claimed_at)
       VALUES (?, ?, ?, ?)`,
    ).run(userId, cleanKey, reward, nowIso);

    if (reward > 0) {
      return applyLedgerDelta(db, {
        userId,
        delta: reward,
        kind: 'onboarding_quest',
        category: 'checkin_bonus',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'onboarding_quest',
        refId: cleanKey,
        note: `新手启程任务奖励 (${cleanKey})`,
        meta: { linkUrl: '/shanshi?tab=quests', questKey: cleanKey },
        idempotencyKey: `onb:${userId}:${cleanKey}`,
        createdAt: nowIso,
      });
    }
    return { applied: true, delta: 0, balanceAfter: Number(user.coin_balance || 0) };
  });

  return {
    ok: true,
    questKey: cleanKey,
    reward,
    balanceAfter: txResult.balanceAfter,
    onboarding: getOnboardingQuestsStatus(db, userId, nowDate),
  };
}

export function claimAllOnboardingQuests(db, _notify, { userId, nowDate = new Date() }) {
  const ecoCfg = getEconomySettings(db);
  const onbCfg = getEffectiveOnboardingCfg(ecoCfg);
  if (!onbCfg.enabled) throw new ApiError(403, 'onboarding_disabled');

  const user = db
    .prepare("SELECT id, status, coin_balance FROM users WHERE id = ? AND status = 'active'")
    .get(userId);
  if (!user) throw new ApiError(404, 'user_not_found');

  const progressMap = measureOnboardingProgress(db, userId);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, ecoCfg.timezone);

  const txResult = withEconomyTx(db, () => {
    const existing = new Set(
      db
        .prepare('SELECT quest_key FROM economy_onboarding_claims WHERE user_id = ?')
        .all(userId)
        .map((r) => r.quest_key),
    );

    const claimedKeys = [];
    let totalReward = 0;
    let balanceAfter = Number(user.coin_balance || 0);

    for (const q of DEFAULT_ONBOARDING_QUESTS) {
      if (existing.has(q.key)) continue;
      if (Number(progressMap[q.key] || 0) < q.target) continue;

      const reward = Number(onbCfg.rewards[q.key] ?? q.defaultReward);
      db.prepare(
        `INSERT INTO economy_onboarding_claims (user_id, quest_key, reward, claimed_at)
         VALUES (?, ?, ?, ?)`,
      ).run(userId, q.key, reward, nowIso);

      if (reward > 0) {
        const ledger = applyLedgerDelta(db, {
          userId,
          delta: reward,
          kind: 'onboarding_quest',
          category: 'checkin_bonus',
          countsTowardDailyCap: false,
          bizDate,
          refType: 'onboarding_quest',
          refId: q.key,
          note: `新手启程任务奖励 (${q.key})`,
          meta: { linkUrl: '/shanshi?tab=quests', questKey: q.key },
          idempotencyKey: `onb:${userId}:${q.key}`,
          createdAt: nowIso,
        });
        balanceAfter = ledger.balanceAfter;
      }
      claimedKeys.push(q.key);
      totalReward += reward;
    }

    if (claimedKeys.length === 0) {
      throw new ApiError(400, 'no_claimable_quests');
    }

    return { claimedKeys, totalReward, balanceAfter };
  });

  return {
    ok: true,
    claimedKeys: txResult.claimedKeys,
    claimedCount: txResult.claimedKeys.length,
    totalReward: txResult.totalReward,
    balanceAfter: txResult.balanceAfter,
    onboarding: getOnboardingQuestsStatus(db, userId, nowDate),
  };
}

export function claimOnboardingGraduation(db, notify, { userId, nowDate = new Date() }) {
  const ecoCfg = getEconomySettings(db);
  const onbCfg = getEffectiveOnboardingCfg(ecoCfg);
  if (!onbCfg.enabled) throw new ApiError(403, 'onboarding_disabled');

  const user = db
    .prepare("SELECT id, status, coin_balance, avatar_frame FROM users WHERE id = ? AND status = 'active'")
    .get(userId);
  if (!user) throw new ApiError(404, 'user_not_found');

  const progressMap = measureOnboardingProgress(db, userId);
  for (const q of DEFAULT_ONBOARDING_QUESTS) {
    if (Number(progressMap[q.key] || 0) < q.target) {
      throw new ApiError(400, 'onboarding_incomplete');
    }
  }

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, ecoCfg.timezone);

  const txResult = withEconomyTx(db, () => {
    const existingRows = db
      .prepare('SELECT quest_key FROM economy_onboarding_claims WHERE user_id = ?')
      .all(userId);
    const existing = new Set(existingRows.map((r) => r.quest_key));

    if (existing.has(ONBOARDING_GRADUATION_KEY)) {
      throw new ApiError(409, 'onboarding_already_graduated');
    }

    let balanceAfter = Number(user.coin_balance || 0);
    let stepRewardsTotal = 0;
    const autoClaimedKeys = [];

    // Settle any completed-but-unclaimed steps atomically so users never miss step rewards on graduation
    for (const q of DEFAULT_ONBOARDING_QUESTS) {
      if (existing.has(q.key)) continue;
      const stepReward = Number(onbCfg.rewards[q.key] ?? q.defaultReward);
      db.prepare(
        `INSERT INTO economy_onboarding_claims (user_id, quest_key, reward, claimed_at)
         VALUES (?, ?, ?, ?)`,
      ).run(userId, q.key, stepReward, nowIso);
      if (stepReward > 0) {
        const stepLedger = applyLedgerDelta(db, {
          userId,
          delta: stepReward,
          kind: 'onboarding_quest',
          category: 'checkin_bonus',
          countsTowardDailyCap: false,
          bizDate,
          refType: 'onboarding_quest',
          refId: q.key,
          note: `新手启程任务奖励 (${q.key})`,
          meta: { linkUrl: '/shanshi?tab=quests', questKey: q.key },
          idempotencyKey: `onb:${userId}:${q.key}`,
          createdAt: nowIso,
        });
        balanceAfter = stepLedger.balanceAfter;
      }
      stepRewardsTotal += stepReward;
      autoClaimedKeys.push(q.key);
    }

    const bonusReward = onbCfg.graduationBonus;
    db.prepare(
      `INSERT INTO economy_onboarding_claims (user_id, quest_key, reward, claimed_at)
       VALUES (?, ?, ?, ?)`,
    ).run(userId, ONBOARDING_GRADUATION_KEY, bonusReward, nowIso);

    if (bonusReward > 0) {
      const gradLedger = applyLedgerDelta(db, {
        userId,
        delta: bonusReward,
        kind: 'onboarding_complete',
        category: 'checkin_bonus',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'onboarding_complete',
        refId: ONBOARDING_GRADUATION_KEY,
        note: '完成全站新手启程任务 · 毕业大礼',
        meta: { linkUrl: '/shanshi?tab=quests' },
        idempotencyKey: `onb:${userId}:${ONBOARDING_GRADUATION_KEY}`,
        createdAt: nowIso,
      });
      balanceAfter = gradLedger.balanceAfter;
    }

    // 1. Grant exclusive 3D graduation medal (auto-equips if equipped medals < 3)
    const medalRes = grantMedalTx(db, {
      userId,
      medalKey: ONBOARDING_MEDAL_KEY,
      source: 'achievement',
      note: '完成全站新手启程任务毕业颁授',
      nowIso,
    });

    // 2. Grant exclusive animated graduation avatar frame (idempotent; auto-equips if none equipped)
    const hasFrame = db
      .prepare('SELECT quantity FROM user_inventory WHERE user_id = ? AND item_key = ?')
      .get(userId, ONBOARDING_FRAME_KEY);
    let frameGranted = false;
    if (Number(hasFrame?.quantity || 0) <= 0) {
      addInventoryQtyTx(db, userId, ONBOARDING_FRAME_KEY, 1, nowIso);
      frameGranted = true;
    }
    let frameAutoEquipped = false;
    if (!user.avatar_frame) {
      db.prepare('UPDATE users SET avatar_frame = ?, updated_at = ? WHERE id = ?').run(
        ONBOARDING_FRAME_KEY,
        nowIso,
        userId,
      );
      frameAutoEquipped = true;
    }

    return {
      bonusReward,
      stepRewardsTotal,
      totalAwarded: stepRewardsTotal + bonusReward,
      autoClaimedKeys,
      balanceAfter,
      medalGranted: Boolean(medalRes.granted),
      medalAutoEquipped: Boolean(medalRes.autoEquipped),
      frameGranted,
      frameAutoEquipped,
    };
  });

  if (notify) {
    try {
      const sym = ecoCfg.currencySymbol || 'SS';
      dispatchEconomyNotification(db, notify, {
        recipientId: userId,
        type: 'coin_milestone',
        title: `恭喜完成全站新手启程任务 · 获赠「山色启程」勋章与专属动态头像框`,
        excerpt: `毕业大礼已发放：+${txResult.totalAwarded} ${sym}、专属 3D 勋章「山色启程 (M-138)」及动态头像框「初行山色 · 启程青岚」。`,
        linkUrl: '/shanshi?tab=quests',
        amount: txResult.totalAwarded,
      });
    } catch {
      /* non-blocking */
    }
  }

  return {
    ok: true,
    ...txResult,
    onboarding: getOnboardingQuestsStatus(db, userId, nowDate),
  };
}
