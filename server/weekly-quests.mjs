import { ApiError } from './http-utils.mjs';
import { applyLedgerDelta, getEconomySettings, getUserInventoryMap, withEconomyTx } from './economy.mjs';
import { getBizDate } from './economy-config.mjs';

export const DEFAULT_WEEKLY_QUESTS = [
  { key: 'weekly_checkin_5', target: 5, reward: 30 },
  { key: 'weekly_threads_1', target: 1, reward: 20 },
  { key: 'weekly_replies_3', target: 3, reward: 25 },
  { key: 'weekly_interact_2', target: 2, reward: 15 },
];

/**
 * Computes the ISO-8601 week key (`YYYY-Www`) and Monday 00:00 UTC boundary
 * anchored to the site economy timezone.
 */
export function getIsoWeekWindow(nowDate = new Date(), tz = 'Asia/Shanghai') {
  const bizDate = getBizDate(nowDate, tz); // YYYY-MM-DD
  const [y, m, d] = bizDate.split('-').map((v) => Number(v));
  const localUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dow = localUtc.getUTCDay() || 7; // Monday = 1 .. Sunday = 7
  const monday = new Date(localUtc.getTime() - (dow - 1) * 86400_000);
  const thursday = new Date(monday.getTime() + 3 * 86400_000);
  const weekYear = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(weekYear, 0, 4));
  const jan4Dow = jan4.getUTCDay() || 7;
  const firstMonday = new Date(jan4.getTime() - (jan4Dow - 1) * 86400_000);
  const weekNum = Math.floor((monday.getTime() - firstMonday.getTime()) / (7 * 86400_000)) + 1;
  const weekKey = `${weekYear}-W${String(weekNum).padStart(2, '0')}`;
  const mondayStr = monday.toISOString().slice(0, 10);
  // Shift Monday 00:00 back to UTC for Asia/Shanghai (+08:00), or UTC midnight fallback
  const weekStartIso =
    tz === 'Asia/Shanghai' ? new Date(`${mondayStr}T00:00:00+08:00`).toISOString() : `${mondayStr}T00:00:00.000Z`;
  return { weekKey, mondayBizDate: mondayStr, weekStartIso, bizDate };
}

function measureQuestProgress(db, userId, questKey, { mondayBizDate, weekStartIso }) {
  if (questKey === 'weekly_checkin_5') {
    const row = db
      .prepare(
        `SELECT COUNT(DISTINCT biz_date) AS c
         FROM coin_ledger
         WHERE user_id = ?
           AND kind IN ('daily_checkin', 'makeup_checkin_reward')
           AND biz_date >= ?`,
      )
      .get(userId, mondayBizDate);
    return Number(row?.c || 0);
  }
  if (questKey === 'weekly_threads_1') {
    const row = db
      .prepare(
        `SELECT COUNT(*) AS c
         FROM circle_threads
         WHERE author_id = ? AND status = 'published' AND created_at >= ?`,
      )
      .get(userId, weekStartIso);
    return Number(row?.c || 0);
  }
  if (questKey === 'weekly_replies_3') {
    const r1 = db
      .prepare(
        `SELECT COUNT(*) AS c
         FROM circle_replies
         WHERE author_id = ? AND status = 'published' AND created_at >= ?`,
      )
      .get(userId, weekStartIso);
    const r2 = db
      .prepare(
        `SELECT COUNT(*) AS c
         FROM comments
         WHERE author_user_id = ? AND status = 'published' AND created_at >= ?`,
      )
      .get(userId, weekStartIso);
    return Number(r1?.c || 0) + Number(r2?.c || 0);
  }
  if (questKey === 'weekly_interact_2') {
    const c1 = db
      .prepare('SELECT COUNT(*) AS c FROM circle_reactions WHERE user_id = ? AND created_at >= ?')
      .get(userId, weekStartIso);
    const c2 = db
      .prepare('SELECT COUNT(*) AS c FROM user_post_bookmarks WHERE user_id = ? AND saved_at >= ?')
      .get(userId, weekStartIso);
    const c3 = db
      .prepare('SELECT COUNT(*) AS c FROM user_highlights WHERE user_id = ? AND created_at >= ?')
      .get(userId, weekStartIso);
    const c4 = db
      .prepare("SELECT COUNT(*) AS c FROM coin_ledger WHERE user_id = ? AND kind = 'tip_sent' AND created_at >= ?")
      .get(userId, weekStartIso);
    return Number(c1?.c || 0) + Number(c2?.c || 0) + Number(c3?.c || 0) + Number(c4?.c || 0);
  }
  return 0;
}

export function getWeeklyQuestsStatus(db, userId, nowDate = new Date()) {
  const ecoCfg = getEconomySettings(db);
  const win = getIsoWeekWindow(nowDate, ecoCfg.timezone);
  const claims = userId
    ? db
        .prepare('SELECT quest_key, reward, claimed_at FROM economy_weekly_quest_claims WHERE user_id = ? AND week_key = ?')
        .all(userId, win.weekKey)
    : [];
  const claimMap = new Map(claims.map((r) => [r.quest_key, r]));

  let boostActive = false;
  let boostVoucherCount = 0;
  if (userId) {
    const uRow = db.prepare('SELECT weekly_quest_boost_week FROM users WHERE id = ?').get(userId);
    boostActive = Boolean(uRow?.weekly_quest_boost_week && uRow.weekly_quest_boost_week === win.weekKey);
    const inv = getUserInventoryMap(db, userId);
    boostVoucherCount = Math.max(0, Number(inv.quest_bonus_card || 0));
  }
  const boostMultiplier = boostActive ? 1.5 : 1;

  const quests = DEFAULT_WEEKLY_QUESTS.map((q) => {
    const rawProgress = userId ? measureQuestProgress(db, userId, q.key, win) : 0;
    const progress = Math.min(q.target, rawProgress);
    const claim = claimMap.get(q.key);
    const effectiveReward = claim
      ? Number(claim.reward || q.reward)
      : boostActive
        ? Math.ceil(q.reward * 1.5)
        : q.reward;
    return {
      key: q.key,
      progress,
      target: q.target,
      baseReward: q.reward,
      reward: effectiveReward,
      completed: rawProgress >= q.target,
      claimed: Boolean(claim),
      claimedAt: claim?.claimed_at || null,
    };
  });

  return {
    weekKey: win.weekKey,
    weekStart: win.weekStartIso,
    currencySymbol: ecoCfg.currencySymbol || 'SS',
    boostActive,
    boostMultiplier,
    boostVoucherCount,
    quests,
    totalReward: quests.reduce((acc, q) => acc + q.reward, 0),
    claimedCount: quests.filter((q) => q.claimed).length,
    claimableCount: quests.filter((q) => q.completed && !q.claimed).length,
  };
}

export function claimWeeklyQuest(db, _notify, { userId, questKey, nowDate = new Date() }) {
  const spec = DEFAULT_WEEKLY_QUESTS.find((q) => q.key === questKey);
  if (!spec) throw new ApiError(400, 'invalid_quest_key');

  const ecoCfg = getEconomySettings(db);
  if (ecoCfg.enabled === false) throw new ApiError(403, 'economy_disabled');

  const win = getIsoWeekWindow(nowDate, ecoCfg.timezone);
  const rawProgress = measureQuestProgress(db, userId, spec.key, win);
  if (rawProgress < spec.target) {
    throw new ApiError(400, 'quest_not_completed');
  }

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const txResult = withEconomyTx(db, () => {
    const exists = db
      .prepare('SELECT 1 FROM economy_weekly_quest_claims WHERE user_id = ? AND week_key = ? AND quest_key = ?')
      .get(userId, win.weekKey, spec.key);
    if (exists) {
      throw new ApiError(409, 'quest_already_claimed');
    }

    const uRow = db.prepare('SELECT weekly_quest_boost_week FROM users WHERE id = ?').get(userId);
    const boosted = Boolean(uRow?.weekly_quest_boost_week && uRow.weekly_quest_boost_week === win.weekKey);
    const finalReward = boosted ? Math.ceil(spec.reward * 1.5) : spec.reward;

    db.prepare(
      `INSERT INTO economy_weekly_quest_claims (user_id, week_key, quest_key, reward, claimed_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(userId, win.weekKey, spec.key, finalReward, nowIso);

    const ledger = applyLedgerDelta(db, {
      userId,
      delta: finalReward,
      kind: 'weekly_quest',
      category: 'earn',
      countsTowardDailyCap: false,
      bizDate: win.bizDate,
      refType: 'weekly_quest',
      refId: `${win.weekKey}:${spec.key}`,
      note: boosted
        ? `每周任务挑战奖励 (${win.weekKey} · ${spec.key} · 增幅 ×1.5)`
        : `每周任务挑战奖励 (${win.weekKey} · ${spec.key})`,
      meta: { questKey: spec.key, weekKey: win.weekKey, baseReward: spec.reward, weeklyBoosted: boosted },
      idempotencyKey: `wq:${userId}:${win.weekKey}:${spec.key}`,
      createdAt: nowIso,
    });
    return { ledger, boosted, finalReward };
  });

  return {
    ok: true,
    questKey: spec.key,
    weekKey: win.weekKey,
    baseReward: spec.reward,
    reward: txResult.finalReward,
    boosted: txResult.boosted,
    balanceAfter: txResult.ledger.balanceAfter,
    quests: getWeeklyQuestsStatus(db, userId, nowDate),
  };
}
