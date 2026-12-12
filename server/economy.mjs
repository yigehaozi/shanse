import { randomInt, randomUUID } from 'node:crypto';
import { STAFF_ROLES } from './auth.mjs';
import { dispatchEconomyNotification } from './circles-notify.mjs';
import {
  HIGHLIGHT_CARD_META,
  computeDiscountedPrice,
  getBizDate,
  getCheckinRewardForStreak,
  getIsoWeekKey,
  getIsoWeekday,
  getPublicEconomyConfig,
  getShopItemConfig,
  normalizeEconomyConfig,
  resolveUserLevelState,
  shiftBizDate,
} from './economy-config.mjs';
import {
  escapeCsvCell,
  formatLedgerItemDisplay,
  getAdminLedgerCsvHeaders,
  getPersonalLedgerCsvHeaders,
} from './economy-i18n.mjs';
import {
  ApiError,
  PURE_DIGITS_RE,
  USERNAME_RE,
  computeWordMatches,
  escapeLike,
  gravatarAvatarUrl,
  writeAuditLog,
} from './http-utils.mjs';
import { getRegistrationPolicyFlags, getSiteSettings, setRawSetting } from './settings.mjs';

export const ECONOMY_CATEGORIES = new Set([
  'checkin_bonus',
  'content_interact',
  'tip_bounty',
  'resource_unlock',
  'upgrade_item',
  'market_shop',
  'medals',
  'uid_market',
  'arcade_game',
  'governance_adjust',
  'other',
]);

const KIND_TO_CATEGORY = {
  register_bonus: 'checkin_bonus',
  genesis_airdrop: 'checkin_bonus',
  daily_checkin: 'checkin_bonus',
  makeup_checkin_reward: 'checkin_bonus',
  invite_inviter: 'checkin_bonus',
  invite_invitee: 'checkin_bonus',
  weekly_quest: 'checkin_bonus',
  onboarding_quest: 'checkin_bonus',
  onboarding_complete: 'checkin_bonus',

  post_comment: 'content_interact',
  circle_thread: 'content_interact',
  circle_reply: 'content_interact',
  reply_received: 'content_interact',
  reaction_received: 'content_interact',
  qa_accepted: 'content_interact',
  thread_featured: 'content_interact',
  guestbook_post: 'content_interact',

  tip_sent: 'tip_bounty',
  tip_received: 'tip_bounty',
  bounty_lock: 'tip_bounty',
  bounty_add: 'tip_bounty',
  bounty_won: 'tip_bounty',
  bounty_refund: 'tip_bounty',

  resource_unlock_spend: 'resource_unlock',
  resource_unlock_earn: 'resource_unlock',

  level_up: 'upgrade_item',
  makeup_checkin_cost: 'upgrade_item',
  bump_thread: 'upgrade_item',
  highlight_thread: 'upgrade_item',
  custom_seal: 'upgrade_item',
  redeem_invite_quota: 'upgrade_item',
  redeem_circle_quota: 'upgrade_item',
  redeem_medal_slot: 'upgrade_item',
  change_username: 'upgrade_item',
  ai_invoke_cost: 'upgrade_item',
  ai_invoke_refund: 'upgrade_item',

  shop_purchase: 'market_shop',
  frame_purchase: 'market_shop',
  cosmetic_purchase: 'market_shop',
  style_bundle_refund: 'market_shop',
  medal_purchase: 'medals',
  uid_purchase: 'uid_market',

  game_quarry_bet: 'arcade_game',
  game_quarry_win: 'arcade_game',
  game_codebreaker_bet: 'arcade_game',
  game_codebreaker_win: 'arcade_game',
  game_mines_bet: 'arcade_game',
  game_mines_win: 'arcade_game',
  game_wheel_bet: 'arcade_game',
  game_wheel_win: 'arcade_game',
  game_blackjack_bet: 'arcade_game',
  game_blackjack_win: 'arcade_game',
  game_blackjack_push: 'arcade_game',
  game_hilo_bet: 'arcade_game',
  game_hilo_win: 'arcade_game',

  clawback: 'governance_adjust',
  admin_adjust: 'governance_adjust',
};

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'ai',
  'root',
  'system',
  'staff',
  'mod',
  'moderator',
  'owner',
  'www',
  'wwwss',
  'support',
  'security',
  'api',
  'assets',
  'uploads',
  'circles',
  'c',
  'shanshi',
  'market',
  'notes',
  'archive',
  'links',
  'series',
  'guestbook',
  'domains',
  'observatory',
  'authors',
  'u',
  'i',
  'login',
  'register',
  'me',
  'settings',
  'notifications',
  'verify-email',
  'reset-password',
  'unsubscribe',
  'null',
  'undefined',
]);

export function categoryForKind(kind) {
  return KIND_TO_CATEGORY[kind] || 'other';
}

export function getEconomySettings(db) {
  return normalizeEconomyConfig(getSiteSettings(db).economy);
}

export function saveEconomySettings(db, rawConfig) {
  const normalized = normalizeEconomyConfig(rawConfig);
  setRawSetting(db, 'economy', normalized, false);
  return normalized;
}

/**
 * Nested-safe SQLite atomic write transaction (BEGIN IMMEDIATE or SAVEPOINT when already in a tx).
 */
let achievementMedalHook = null;

export function registerAchievementMedalHook(fn) {
  achievementMedalHook = typeof fn === 'function' ? fn : null;
}

export function withEconomyTx(db, fn) {
  let savepoint = null;
  try {
    db.exec('BEGIN IMMEDIATE');
  } catch (err) {
    if (/within a transaction/i.test(String(err?.message || ''))) {
      savepoint = `eco_${randomUUID().replace(/-/g, '')}`;
      db.exec(`SAVEPOINT ${savepoint}`);
    } else {
      throw err;
    }
  }
  try {
    const result = fn();
    if (savepoint) {
      db.exec(`RELEASE SAVEPOINT ${savepoint}`);
    } else {
      db.exec('COMMIT');
    }
    return result;
  } catch (err) {
    try {
      if (savepoint) {
        db.exec(`ROLLBACK TO SAVEPOINT ${savepoint}`);
        db.exec(`RELEASE SAVEPOINT ${savepoint}`);
      } else {
        db.exec('ROLLBACK');
      }
    } catch {
      /* ignore rollback error */
    }
    throw err;
  }
}

function getEnabledWords(db) {
  return db.prepare('SELECT text, enabled FROM words WHERE enabled = 1').all();
}

function safeJsonParse(raw, fallback = {}) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Core low-level ledger writer. Must be called inside withEconomyTx().
 */
export function applyLedgerDelta(
  db,
  {
    userId,
    delta,
    kind,
    category = categoryForKind(kind),
    countsTowardDailyCap = false,
    bizDate,
    refType = '',
    refId = '',
    counterpartyId = null,
    note = '',
    meta = {},
    idempotencyKey = null,
    createdAt = new Date().toISOString(),
    allowClampToZero = false,
    countEarned = null,
    countSpent = null,
  },
) {
  const intDelta = Math.round(Number(delta || 0));
  if (!userId || intDelta === 0) {
    return { applied: false, reason: 'zero_delta', delta: 0, balanceAfter: 0 };
  }

  if (idempotencyKey) {
    const existing = db
      .prepare('SELECT id, delta, balance_after FROM coin_ledger WHERE idempotency_key = ?')
      .get(idempotencyKey);
    if (existing) {
      return {
        applied: false,
        duplicate: true,
        entryId: existing.id,
        delta: Number(existing.delta || 0),
        balanceAfter: Number(existing.balance_after || 0),
      };
    }
  }

  const user = db
    .prepare('SELECT id, status, coin_balance, coin_earned_total, coin_spent_total, coin_level FROM users WHERE id = ?')
    .get(userId);
  if (!user) {
    return { applied: false, reason: 'user_not_found', delta: 0, balanceAfter: 0 };
  }

  const curBalance = Number(user.coin_balance || 0);
  let effectiveDelta = intDelta;

  if (effectiveDelta < 0) {
    if (curBalance + effectiveDelta < 0) {
      if (allowClampToZero) {
        effectiveDelta = -curBalance;
      } else {
        throw new ApiError(400, 'insufficient_balance', {
          balance: curBalance,
          required: Math.abs(effectiveDelta),
        });
      }
    }
  }

  if (effectiveDelta === 0) {
    return { applied: false, reason: 'already_zero', delta: 0, balanceAfter: curBalance };
  }

  const nextBalance = curBalance + effectiveDelta;
  let earnedDelta = 0;
  let spentDelta = 0;

  if (effectiveDelta > 0) {
    const shouldCountEarned =
      countEarned !== null ? Boolean(countEarned) : kind !== 'bounty_refund' && kind !== 'clawback';
    if (shouldCountEarned) earnedDelta = effectiveDelta;
  } else {
    if (kind === 'clawback') {
      earnedDelta = -Math.min(Number(user.coin_earned_total || 0), Math.abs(effectiveDelta));
    } else {
      const shouldCountSpent = countSpent !== null ? Boolean(countSpent) : kind !== 'admin_adjust';
      if (shouldCountSpent) spentDelta = Math.abs(effectiveDelta);
    }
  }

  db.prepare(
    `UPDATE users
     SET coin_balance = ?,
         coin_earned_total = MAX(0, coin_earned_total + ?),
         coin_spent_total = MAX(0, coin_spent_total + ?)
     WHERE id = ?`,
  ).run(nextBalance, earnedDelta, spentDelta, userId);

  const entryId = randomUUID();
  db.prepare(
    `INSERT INTO coin_ledger (
      id, user_id, delta, balance_after, kind, category, counts_toward_daily_cap,
      biz_date, ref_type, ref_id, counterparty_id, note, meta_json, idempotency_key, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    entryId,
    userId,
    effectiveDelta,
    nextBalance,
    kind,
    category,
    countsTowardDailyCap ? 1 : 0,
    bizDate,
    String(refType || '').slice(0, 40),
    String(refId || '').slice(0, 128),
    counterpartyId || null,
    String(note || '').slice(0, 240),
    JSON.stringify(meta || {}),
    idempotencyKey || null,
    createdAt,
  );

  return {
    applied: true,
    duplicate: false,
    entryId,
    delta: effectiveDelta,
    balanceAfter: nextBalance,
  };
}

/**
 * Add quantity to user_inventory inside an active transaction.
 */
export function addInventoryQtyTx(db, userId, itemKey, qty = 1, nowIso = new Date().toISOString()) {
  const n = Math.max(1, Math.round(Number(qty || 1)));
  db.prepare(
    `INSERT INTO user_inventory (id, user_id, item_key, quantity, meta_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, '{}', ?, ?)
     ON CONFLICT(user_id, item_key) DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = excluded.updated_at`,
  ).run(randomUUID(), userId, itemKey, n, nowIso, nowIso);
  const row = db
    .prepare('SELECT quantity FROM user_inventory WHERE user_id = ? AND item_key = ?')
    .get(userId, itemKey);
  return Number(row?.quantity || 0);
}

/**
 * Consume quantity from user_inventory inside an active transaction. Returns true if consumed, false if insufficient.
 */
export function consumeInventoryQtyTx(db, userId, itemKey, qty = 1, nowIso = new Date().toISOString()) {
  const n = Math.max(1, Math.round(Number(qty || 1)));
  const res = db
    .prepare(
      `UPDATE user_inventory
       SET quantity = quantity - ?, updated_at = ?
       WHERE user_id = ? AND item_key = ? AND quantity >= ?`,
    )
    .run(n, nowIso, userId, itemKey, n);
  return Number(res.changes || 0) > 0;
}

export function getUserInventoryMap(db, userId) {
  const rows = db
    .prepare('SELECT item_key, quantity FROM user_inventory WHERE user_id = ? AND quantity > 0')
    .all(userId);
  const map = {};
  for (const r of rows) {
    map[r.item_key] = Number(r.quantity || 0);
  }
  return map;
}

function getTodayCappedEarned(db, userId, bizDate) {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(delta), 0) AS total
       FROM coin_ledger
       WHERE user_id = ? AND biz_date = ? AND delta > 0 AND counts_toward_daily_cap = 1`,
    )
    .get(userId, bizDate);
  return Number(row?.total || 0);
}

/**
 * Award coins for a community action (faucet).
 * Dynamically reads site_settings.economy so admin edits apply immediately.
 * Never throws on soft limit / disabled / duplicate — returns structured { awarded, delta, reason, balanceAfter }.
 */
export function awardAction(
  db,
  notify,
  {
    userId,
    kind,
    refType = '',
    refId = '',
    counterpartyId = null,
    note = '',
    meta = {},
    idempotencyKey = null,
    textLength = null,
    linkUrl = '/me?tab=wallet',
    circleId = null,
    threadId = null,
    replyId = null,
    nowDate = new Date(),
  },
) {
  if (!userId || !kind) return { awarded: false, delta: 0, reason: 'invalid_args' };
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) return { awarded: false, delta: 0, reason: 'disabled' };

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);
  const idemKey = idempotencyKey || (refId ? `${kind}:${refType || 'ref'}:${refId}:${userId}` : null);

  let outcome = null;
  let milestonePayload = null;

  withEconomyTx(db, () => {
    const user = db
      .prepare(
        `SELECT id, username, display_name, status, coin_balance, coin_earned_total, coin_level,
                daily_cap_bonus_date, daily_cap_bonus_amount, interact_boost_until
         FROM users WHERE id = ? AND status = 'active'`,
      )
      .get(userId);
    if (!user) {
      outcome = { awarded: false, delta: 0, reason: 'user_inactive' };
      return;
    }

    if (idemKey) {
      const dup = db.prepare('SELECT id, delta, balance_after FROM coin_ledger WHERE idempotency_key = ?').get(idemKey);
      if (dup) {
        outcome = {
          awarded: false,
          duplicate: true,
          delta: 0,
          balanceAfter: Number(dup.balance_after || user.coin_balance || 0),
          reason: 'duplicate',
        };
        return;
      }
    }

    const r = cfg.rewards;
    const levelState = resolveUserLevelState(
      {
        coinLevel: user.coin_level,
        coinEarnedTotal: user.coin_earned_total,
        coinBalance: user.coin_balance,
      },
      cfg,
    );

    let baseAmount = 0;
    let countsTowardDailyCap = false;
    let defaultNote = note;

    switch (kind) {
      case 'register_bonus': {
        baseAmount = r.registerBonus;
        countsTowardDailyCap = false;
        defaultNote = defaultNote || '新会员激活欢迎礼';
        break;
      }
      case 'post_comment': {
        if (textLength !== null && Number(textLength) < r.postCommentMinChars) {
          outcome = { awarded: false, delta: 0, reason: 'too_short' };
          return;
        }
        if (r.postCommentDailyMax <= 0) {
          outcome = { awarded: false, delta: 0, reason: 'limit_reached' };
          return;
        }
        const dailyCnt = Number(
          db
            .prepare("SELECT COUNT(*) AS c FROM coin_ledger WHERE user_id = ? AND biz_date = ? AND kind = 'post_comment' AND delta > 0")
            .get(userId, bizDate)?.c || 0,
        );
        if (dailyCnt >= r.postCommentDailyMax) {
          outcome = { awarded: false, delta: 0, reason: 'daily_kind_limit' };
          return;
        }
        if (meta?.postId && r.postCommentPerPostMax > 0) {
          const perPostCnt = Number(
            db
              .prepare(
                `SELECT COUNT(*) AS c FROM coin_ledger
                 WHERE user_id = ? AND kind = 'post_comment' AND delta > 0
                   AND json_extract(meta_json, '$.postId') = ?`,
              )
              .get(userId, String(meta.postId))?.c || 0,
          );
          if (perPostCnt >= r.postCommentPerPostMax) {
            outcome = { awarded: false, delta: 0, reason: 'per_target_limit' };
            return;
          }
        }
        baseAmount = r.postComment;
        countsTowardDailyCap = true;
        defaultNote = defaultNote || '发表博客文章评论';
        break;
      }
      case 'circle_thread': {
        if (textLength !== null && Number(textLength) < r.circleThreadMinChars) {
          outcome = { awarded: false, delta: 0, reason: 'too_short' };
          return;
        }
        if (r.circleThreadDailyMax <= 0) {
          outcome = { awarded: false, delta: 0, reason: 'limit_reached' };
          return;
        }
        const dailyCnt = Number(
          db
            .prepare("SELECT COUNT(*) AS c FROM coin_ledger WHERE user_id = ? AND biz_date = ? AND kind = 'circle_thread' AND delta > 0")
            .get(userId, bizDate)?.c || 0,
        );
        if (dailyCnt >= r.circleThreadDailyMax) {
          outcome = { awarded: false, delta: 0, reason: 'daily_kind_limit' };
          return;
        }
        baseAmount = r.circleThread;
        countsTowardDailyCap = true;
        defaultNote = defaultNote || '发布论坛新主题';
        break;
      }
      case 'circle_reply': {
        if (textLength !== null && Number(textLength) < r.circleReplyMinChars) {
          outcome = { awarded: false, delta: 0, reason: 'too_short' };
          return;
        }
        if (r.circleReplyDailyMax <= 0) {
          outcome = { awarded: false, delta: 0, reason: 'limit_reached' };
          return;
        }
        const dailyCnt = Number(
          db
            .prepare("SELECT COUNT(*) AS c FROM coin_ledger WHERE user_id = ? AND biz_date = ? AND kind = 'circle_reply' AND delta > 0")
            .get(userId, bizDate)?.c || 0,
        );
        if (dailyCnt >= r.circleReplyDailyMax) {
          outcome = { awarded: false, delta: 0, reason: 'daily_kind_limit' };
          return;
        }
        if (meta?.threadId && r.circleReplyPerThreadMax > 0) {
          const perThreadCnt = Number(
            db
              .prepare(
                `SELECT COUNT(*) AS c FROM coin_ledger
                 WHERE user_id = ? AND kind = 'circle_reply' AND delta > 0
                   AND json_extract(meta_json, '$.threadId') = ?`,
              )
              .get(userId, String(meta.threadId))?.c || 0,
          );
          if (perThreadCnt >= r.circleReplyPerThreadMax) {
            outcome = { awarded: false, delta: 0, reason: 'per_target_limit' };
            return;
          }
        }
        baseAmount = r.circleReply;
        countsTowardDailyCap = true;
        defaultNote = defaultNote || '在论坛发表回复';
        break;
      }
      case 'reply_received': {
        if (r.replyReceived <= 0 || r.replyReceivedPerThreadCap <= 0) {
          outcome = { awarded: false, delta: 0, reason: 'disabled_reward' };
          return;
        }
        if (meta?.threadId) {
          const threadSum = Number(
            db
              .prepare(
                `SELECT COALESCE(SUM(delta), 0) AS s FROM coin_ledger
                 WHERE user_id = ? AND kind = 'reply_received' AND delta > 0
                   AND json_extract(meta_json, '$.threadId') = ?`,
              )
              .get(userId, String(meta.threadId))?.s || 0,
          );
          if (threadSum >= r.replyReceivedPerThreadCap) {
            outcome = { awarded: false, delta: 0, reason: 'per_target_limit' };
            return;
          }
          baseAmount = Math.min(r.replyReceived, r.replyReceivedPerThreadCap - threadSum);
        } else {
          baseAmount = r.replyReceived;
        }
        countsTowardDailyCap = true;
        defaultNote = defaultNote || '主题收到社区互动回复';
        break;
      }
      case 'reaction_received': {
        if (r.reactionReceived <= 0 || r.reactionReceivedDailyCap <= 0) {
          outcome = { awarded: false, delta: 0, reason: 'disabled_reward' };
          return;
        }
        const dailySum = Number(
          db
            .prepare(
              "SELECT COALESCE(SUM(delta), 0) AS s FROM coin_ledger WHERE user_id = ? AND biz_date = ? AND kind = 'reaction_received' AND delta > 0",
            )
            .get(userId, bizDate)?.s || 0,
        );
        if (dailySum >= r.reactionReceivedDailyCap) {
          outcome = { awarded: false, delta: 0, reason: 'daily_kind_limit' };
          return;
        }
        baseAmount = Math.min(r.reactionReceived, r.reactionReceivedDailyCap - dailySum);
        countsTowardDailyCap = true;
        defaultNote = defaultNote || '作品收获社区点赞认可';
        break;
      }
      case 'qa_accepted': {
        baseAmount = r.qaAccepted;
        countsTowardDailyCap = false;
        defaultNote = defaultNote || '问答回复被采纳为最佳答案';
        break;
      }
      case 'thread_featured': {
        baseAmount = r.threadFeatured;
        countsTowardDailyCap = false;
        defaultNote = defaultNote || '主题入选论坛精华';
        break;
      }
      case 'guestbook_post': {
        if (r.guestbookPost <= 0 || r.guestbookWeeklyMax <= 0) {
          outcome = { awarded: false, delta: 0, reason: 'disabled_reward' };
          return;
        }
        const weekKey = getIsoWeekKey(bizDate);
        const weeklyCnt = Number(
          db
            .prepare(
              `SELECT COUNT(*) AS c FROM coin_ledger
               WHERE user_id = ? AND kind = 'guestbook_post' AND delta > 0
                 AND json_extract(meta_json, '$.weekKey') = ?`,
            )
            .get(userId, weekKey)?.c || 0,
        );
        if (weeklyCnt >= r.guestbookWeeklyMax) {
          outcome = { awarded: false, delta: 0, reason: 'weekly_limit' };
          return;
        }
        meta = { ...meta, weekKey };
        baseAmount = r.guestbookPost;
        countsTowardDailyCap = true;
        defaultNote = defaultNote || '在访客留言墙留下足迹';
        break;
      }
      case 'invite_inviter': {
        baseAmount = r.inviteInviter;
        countsTowardDailyCap = false;
        defaultNote = defaultNote || '成功邀请好友注册并激活账号';
        break;
      }
      case 'invite_invitee': {
        baseAmount = r.inviteInvitee;
        countsTowardDailyCap = false;
        defaultNote = defaultNote || '通过好友邀请加入社区额外礼';
        break;
      }
      default: {
        outcome = { awarded: false, delta: 0, reason: 'unknown_kind' };
        return;
      }
    }

    if (baseAmount <= 0) {
      outcome = { awarded: false, delta: 0, reason: 'zero_reward' };
      return;
    }

    let interactBoosted = false;
    if (countsTowardDailyCap && user.interact_boost_until) {
      const boostEndMs = Date.parse(user.interact_boost_until);
      if (Number.isFinite(boostEndMs) && boostEndMs > Date.parse(nowIso)) {
        baseAmount = baseAmount * 2;
        interactBoosted = true;
        meta = { ...meta, interactBoosted: true };
        defaultNote = `${defaultNote}（墨韵双倍 ×2）`;
      }
    }

    let finalAmount = baseAmount;
    if (countsTowardDailyCap) {
      const usedToday = getTodayCappedEarned(db, userId, bizDate);
      const capBonus =
        user.daily_cap_bonus_date === bizDate ? Math.max(0, Number(user.daily_cap_bonus_amount || 0)) : 0;
      const effectiveCap = levelState.effectiveDailyCap + capBonus;
      const remaining = Math.max(0, effectiveCap - usedToday);
      if (remaining <= 0) {
        outcome = { awarded: false, delta: 0, reason: 'daily_cap_reached' };
        return;
      }
      finalAmount = Math.min(baseAmount, remaining);
    }

    const ledgerRes = applyLedgerDelta(db, {
      userId,
      delta: finalAmount,
      kind,
      countsTowardDailyCap,
      bizDate,
      refType,
      refId,
      counterpartyId,
      note: defaultNote,
      meta,
      idempotencyKey: idemKey,
      createdAt: nowIso,
    });

    if (!ledgerRes.applied) {
      outcome = { awarded: false, delta: 0, reason: ledgerRes.reason || 'not_applied', balanceAfter: ledgerRes.balanceAfter };
      return;
    }

    outcome = {
      awarded: true,
      delta: ledgerRes.delta,
      balanceAfter: ledgerRes.balanceAfter,
      entryId: ledgerRes.entryId,
      currencyNameZh: cfg.currencyNameZh,
      currencySymbol: cfg.currencySymbol,
    };

    // High-value milestone events write L2 inbox notifications
    if (['thread_featured', 'invite_inviter', 'invite_invitee', 'qa_accepted'].includes(kind)) {
      milestonePayload = {
        recipientId: userId,
        actorId: counterpartyId || null,
        type: 'coin_milestone',
        circleId,
        threadId,
        replyId,
        title: `${defaultNote}（+${ledgerRes.delta} ${cfg.currencyNameZh}）`,
        excerpt: `当前${cfg.currencyNameZh}余额：${ledgerRes.balanceAfter} ${cfg.currencySymbol}`,
        linkUrl,
        amount: ledgerRes.delta,
        balanceAfter: ledgerRes.balanceAfter,
        eligibleForEmail: false, // Milestone awards go to L2 inbox cleanly; tip/bounty/unlock/admin_adjust trigger instant email
        economyConfig: cfg,
        nowDate,
      };
    }
  });

  if (milestonePayload) {
    dispatchEconomyNotification(db, notify, milestonePayload);
  }
  if (achievementMedalHook && userId) {
    try {
      const isSilentBootstrapOrL1 =
        kind === 'register_bonus' ||
        kind === 'invitee_bonus' ||
        kind === 'daily_checkin' ||
        kind === 'streak_bonus' ||
        kind === 'circle_thread' ||
        kind === 'circle_reply' ||
        kind === 'reply_received' ||
        kind === 'reaction_received' ||
        kind === 'post_comment' ||
        kind === 'guestbook';
      achievementMedalHook(db, notify, userId, { nowDate, silent: isSilentBootstrapOrL1 });
    } catch {
      /* non-blocking */
    }
  }
  return outcome || { awarded: false, delta: 0, reason: 'noop' };
}

/**
 * Idempotent activation bonus helper: grants register_bonus + inviter/invitee rewards once when a member becomes active.
 */
export function awardActivationBonuses(db, notify, userRow) {
  if (!userRow?.id || userRow.status !== 'active') return { registerReward: null, inviterReward: null, inviteeReward: null };
  const registerReward = awardAction(db, notify, {
    userId: userRow.id,
    kind: 'register_bonus',
    refType: 'user',
    refId: userRow.id,
    idempotencyKey: `register_bonus:${userRow.id}`,
    note: '新会员激活欢迎礼',
  });
  let inviterReward = null;
  let inviteeReward = null;
  if (userRow.invited_by && userRow.invited_by !== userRow.id) {
    inviterReward = awardAction(db, notify, {
      userId: userRow.invited_by,
      kind: 'invite_inviter',
      refType: 'invite',
      refId: userRow.id,
      counterpartyId: userRow.id,
      idempotencyKey: `invite_inviter:${userRow.id}`,
      note: `成功邀请 @${userRow.username} 注册并激活`,
      linkUrl: userRow.uid ? `/u/${userRow.uid}` : '/me?tab=wallet',
    });
    inviteeReward = awardAction(db, notify, {
      userId: userRow.id,
      kind: 'invite_invitee',
      refType: 'invite',
      refId: userRow.id,
      counterpartyId: userRow.invited_by,
      idempotencyKey: `invite_invitee:${userRow.id}`,
      note: '受好友邀请加入社区额外礼',
      linkUrl: '/me?tab=wallet',
    });
  }
  return { registerReward, inviterReward, inviteeReward };
}

/**
 * Claw back previously awarded coins for deleted/hidden/un-featured/un-reacted content.
 * Clamps balance cleanly at 0 (never negative) and is strictly idempotent per original ledger entry.
 */
export function clawbackByRef(
  db,
  notify,
  {
    refType,
    refId,
    kinds = null,
    reason = '关联内容已删除或取消，奖励自动回撤',
    notifyUser = false,
    actorId = null,
    nowDate = new Date(),
  },
) {
  if (!refType || !refId) return { clawedBackTotal: 0, count: 0 };
  const cfg = getEconomySettings(db);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  const notificationsToSend = [];
  let clawedBackTotal = 0;
  let count = 0;

  withEconomyTx(db, () => {
    const kindList = Array.isArray(kinds) && kinds.length > 0 ? kinds : null;
    const rows = kindList
      ? db
          .prepare(
            `SELECT * FROM coin_ledger
             WHERE ref_type = ? AND ref_id = ? AND delta > 0 AND kind IN (${kindList.map(() => '?').join(', ')})`,
          )
          .all(String(refType), String(refId), ...kindList)
      : db
          .prepare(
            `SELECT * FROM coin_ledger
             WHERE ref_type = ? AND ref_id = ? AND delta > 0
               AND kind NOT IN ('bounty_refund', 'bounty_won', 'tip_received', 'resource_unlock_earn')`,
          )
          .all(String(refType), String(refId));

    for (const orig of rows) {
      const idemKey = `clawback:${orig.id}`;
      const res = applyLedgerDelta(db, {
        userId: orig.user_id,
        delta: -Math.abs(Number(orig.delta || 0)),
        kind: 'clawback',
        category: 'governance_adjust',
        countsTowardDailyCap: false,
        bizDate,
        refType: orig.ref_type,
        refId: orig.ref_id,
        counterpartyId: actorId || null,
        note: reason,
        meta: { originalEntryId: orig.id, originalKind: orig.kind, originalDelta: orig.delta },
        idempotencyKey: idemKey,
        createdAt: nowIso,
        allowClampToZero: true,
      });
      if (res.applied && res.delta < 0) {
        clawedBackTotal += Math.abs(res.delta);
        count += 1;
        if (notifyUser) {
          notificationsToSend.push({
            recipientId: orig.user_id,
            actorId: actorId || null,
            type: 'coin_admin_adjust',
            title: `${cfg.currencyNameZh}奖励回撤（${res.delta} ${cfg.currencyNameZh}）`,
            excerpt: reason,
            linkUrl: '/me?tab=wallet',
            amount: res.delta,
            balanceAfter: res.balanceAfter,
            eligibleForEmail: true,
            economyConfig: cfg,
            nowDate,
          });
        }
      }
    }
  });

  for (const n of notificationsToSend) {
    dispatchEconomyNotification(db, notify, n);
  }
  return { clawedBackTotal, count };
}

/**
 * Roll Check-in Crit Card multiplier using cryptographic randomness:
 *  - 35% miss (1x normal base reward)
 *  - 30% 2x | 20% 3x | 10% 5x | 4% 8x | 1% 10x (EV = 2.47x)
 */
export function rollCheckinCritMultiplier(rollInput = null) {
  const roll = Number.isInteger(rollInput) ? Math.max(0, Math.min(99, rollInput)) : randomInt(0, 100);
  if (roll < 35) return 1;
  if (roll < 65) return 2;
  if (roll < 85) return 3;
  if (roll < 95) return 5;
  if (roll < 99) return 8;
  return 10;
}

/**
 * Daily stepped check-in (supports Streak Freeze Shield, Check-in Crit Card & Dew Double Booster).
 */
export function performDailyCheckin(db, userId, { nowDate = new Date(), critRoll = null } = {}) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const today = getBizDate(nowIso, cfg.timezone);
  const yesterday = shiftBizDate(today, -1);
  const dayBefore = shiftBizDate(today, -2);

  return withEconomyTx(db, () => {
    const user = db
      .prepare(
        `SELECT id, status, coin_balance, checkin_streak, last_checkin_date,
                checkin_boost_remaining, checkin_crit_charges, streak_freeze_charges
         FROM users WHERE id = ? AND status = 'active'`,
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const existing = db
      .prepare('SELECT checkin_date FROM coin_checkins WHERE user_id = ? AND checkin_date = ?')
      .get(userId, today);
    if (existing) {
      throw new ApiError(409, 'already_checked_in');
    }

    const yesterdayRow = db
      .prepare('SELECT streak_day FROM coin_checkins WHERE user_id = ? AND checkin_date = ?')
      .get(userId, yesterday);
    const freezeBefore = Math.max(0, Number(user.streak_freeze_charges || 0));
    let streakFrozen = false;
    let nextStreak = 1;
    if (yesterdayRow) {
      nextStreak = Number(yesterdayRow.streak_day || 0) + 1;
    } else if (freezeBefore > 0) {
      const dayBeforeRow = db
        .prepare('SELECT streak_day FROM coin_checkins WHERE user_id = ? AND checkin_date = ?')
        .get(userId, dayBefore);
      if (dayBeforeRow) {
        streakFrozen = true;
        nextStreak = Number(dayBeforeRow.streak_day || 0) + 1;
      }
    }

    const baseReward = getCheckinRewardForStreak(nextStreak, cfg);
    const boostRemaining = Math.max(0, Number(user.checkin_boost_remaining || 0));
    const critChargesBefore = Math.max(0, Number(user.checkin_crit_charges || 0));

    let critAttempted = false;
    let critMultiplier = 1;
    let critMissed = false;
    let boosted = false;
    let reward = baseReward;

    if (critChargesBefore > 0 && baseReward > 0) {
      critAttempted = true;
      critMultiplier = rollCheckinCritMultiplier(critRoll);
      if (critMultiplier >= 2) {
        // Crit hit: apply crit multiplier and preserve Dew Double days for future check-ins
        reward = baseReward * critMultiplier;
      } else {
        // Crit missed (1x): fall back cleanly to Dew Double if active
        critMissed = true;
        if (boostRemaining > 0) {
          boosted = true;
          reward = baseReward * 2;
        }
      }
    } else if (boostRemaining > 0 && baseReward > 0) {
      boosted = true;
      reward = baseReward * 2;
    }

    const boostRemainingAfter = boosted ? Math.max(0, boostRemaining - 1) : boostRemaining;
    const critChargesAfter = critAttempted ? Math.max(0, critChargesBefore - 1) : critChargesBefore;
    const streakFreezeRemainingAfter = streakFrozen ? Math.max(0, freezeBefore - 1) : freezeBefore;

    db.prepare(
      `INSERT INTO coin_checkins (user_id, checkin_date, streak_day, reward_amount, is_makeup, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
    ).run(userId, today, nextStreak, reward, nowIso);

    db.prepare(
      `UPDATE users
       SET checkin_streak = ?,
           last_checkin_date = ?,
           checkin_boost_remaining = ?,
           checkin_crit_charges = ?,
           streak_freeze_charges = ?
       WHERE id = ?`,
    ).run(nextStreak, today, boostRemainingAfter, critChargesAfter, streakFreezeRemainingAfter, userId);

    const noteParts = [`连续第 ${nextStreak} 天`];
    if (streakFrozen) noteParts.push('连签冻结盾守护');
    if (critAttempted && critMultiplier >= 2) {
      noteParts.push(`签到暴击 ×${critMultiplier}`);
    } else if (critAttempted && critMissed) {
      noteParts.push(boosted ? '暴击未触发 · 朝露双倍保底 ×2' : '暴击未触发');
    } else if (boosted) {
      noteParts.push('朝露双倍符 ×2');
    }

    let balanceAfter = Number(user.coin_balance || 0);
    if (reward > 0) {
      const ledgerRes = applyLedgerDelta(db, {
        userId,
        delta: reward,
        kind: 'daily_checkin',
        category: 'checkin_bonus',
        countsTowardDailyCap: false,
        bizDate: today,
        refType: 'checkin',
        refId: today,
        note: `每日签到（${noteParts.join(' · ')}）`,
        meta: {
          checkinDate: today,
          streakDay: nextStreak,
          boosted,
          baseReward,
          critAttempted,
          critMultiplier,
          critMissed,
          streakFrozen,
        },
        idempotencyKey: `daily_checkin:${userId}:${today}`,
        createdAt: nowIso,
      });
      balanceAfter = ledgerRes.balanceAfter;
    }

    return {
      ok: true,
      checkinDate: today,
      streakDay: nextStreak,
      baseReward,
      reward,
      boosted,
      boostRemainingAfter,
      critAttempted,
      critMultiplier,
      critMissed,
      critChargesAfter,
      streakFrozen,
      streakFreezeRemainingAfter,
      balanceAfter,
      currencyNameZh: cfg.currencyNameZh,
      currencySymbol: cfg.currencySymbol,
    };
  });
}

/**
 * Makeup check-in stone (补签石): rescue yesterday's missed check-in.
 * Respects level's freeMakeupsPerMonth first, then paid makeupCheckinMonthlyMax with level itemDiscountPct.
 */
export function performMakeupCheckin(db, userId, { nowDate = new Date() } = {}) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const today = getBizDate(nowIso, cfg.timezone);
  const yesterday = shiftBizDate(today, -1);
  const dayBefore = shiftBizDate(today, -2);
  const monthPrefix = `${today.slice(0, 7)}-%`;

  return withEconomyTx(db, () => {
    const user = db
      .prepare(
        "SELECT id, status, coin_balance, coin_earned_total, coin_level, checkin_streak, last_checkin_date FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const yesterdayExists = db
      .prepare('SELECT 1 FROM coin_checkins WHERE user_id = ? AND checkin_date = ?')
      .get(userId, yesterday);
    if (yesterdayExists) {
      throw new ApiError(409, 'yesterday_already_checked_in');
    }

    const levelState = resolveUserLevelState(
      { coinLevel: user.coin_level, coinEarnedTotal: user.coin_earned_total, coinBalance: user.coin_balance },
      cfg,
    );

    const usedMakeupsMonth = Number(
      db
        .prepare(
          'SELECT COUNT(*) AS c FROM coin_checkins WHERE user_id = ? AND is_makeup = 1 AND checkin_date LIKE ?',
        )
        .get(userId, monthPrefix)?.c || 0,
    );
    const freeQuota = levelState.freeMakeupsPerMonth;
    const paidQuota = cfg.sinks.makeupCheckinMonthlyMax;
    const totalQuota = freeQuota + paidQuota;

    if (usedMakeupsMonth >= totalQuota) {
      throw new ApiError(400, 'makeup_monthly_limit_reached', {
        used: usedMakeupsMonth,
        limit: totalQuota,
      });
    }

    const isFreePerk = usedMakeupsMonth < freeQuota;
    let usedVoucher = null;
    let cost = 0;
    if (!isFreePerk) {
      if (consumeInventoryQtyTx(db, userId, 'makeup_card', 1, nowIso)) {
        usedVoucher = 'makeup_card';
        cost = 0;
      } else {
        cost = computeDiscountedPrice(cfg.sinks.makeupCheckinCost, levelState.itemDiscountPct);
      }
    }

    let balanceAfter = Number(user.coin_balance || 0);
    if (cost > 0) {
      const spendRes = applyLedgerDelta(db, {
        userId,
        delta: -cost,
        kind: 'makeup_checkin_cost',
        category: 'upgrade_item',
        countsTowardDailyCap: false,
        bizDate: today,
        refType: 'checkin',
        refId: yesterday,
        note: `消耗补签石补救 ${yesterday} 签到`,
        meta: { targetDate: yesterday, discountPct: levelState.itemDiscountPct },
        idempotencyKey: `makeup_cost:${userId}:${yesterday}`,
        createdAt: nowIso,
      });
      balanceAfter = spendRes.balanceAfter;
    }

    const prevRow = db
      .prepare('SELECT streak_day FROM coin_checkins WHERE user_id = ? AND checkin_date = ?')
      .get(userId, dayBefore);
    const yesterdayStreak = prevRow ? Number(prevRow.streak_day || 0) + 1 : 1;
    const yesterdayReward = getCheckinRewardForStreak(yesterdayStreak, cfg);

    db.prepare(
      `INSERT INTO coin_checkins (user_id, checkin_date, streak_day, reward_amount, is_makeup, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
    ).run(userId, yesterday, yesterdayStreak, yesterdayReward, nowIso);

    if (yesterdayReward > 0) {
      const rewardRes = applyLedgerDelta(db, {
        userId,
        delta: yesterdayReward,
        kind: 'makeup_checkin_reward',
        category: 'checkin_bonus',
        countsTowardDailyCap: false,
        bizDate: today,
        refType: 'checkin',
        refId: yesterday,
        note: `补签成功（${yesterday} · 连续第 ${yesterdayStreak} 天）`,
        meta: { targetDate: yesterday, streakDay: yesterdayStreak, isFreePerk },
        idempotencyKey: `makeup_reward:${userId}:${yesterday}`,
        createdAt: nowIso,
      });
      balanceAfter = rewardRes.balanceAfter;
    }

    // Reconcile current streak if user already checked in today
    const todayRow = db
      .prepare('SELECT streak_day FROM coin_checkins WHERE user_id = ? AND checkin_date = ?')
      .get(userId, today);
    if (todayRow) {
      const bridgedStreak = yesterdayStreak + 1;
      db.prepare('UPDATE coin_checkins SET streak_day = ? WHERE user_id = ? AND checkin_date = ?').run(
        bridgedStreak,
        userId,
        today,
      );
      db.prepare('UPDATE users SET checkin_streak = ?, last_checkin_date = ? WHERE id = ?').run(
        bridgedStreak,
        today,
        userId,
      );
    } else {
      db.prepare('UPDATE users SET checkin_streak = ?, last_checkin_date = ? WHERE id = ?').run(
        yesterdayStreak,
        yesterday,
        userId,
      );
    }

    return {
      ok: true,
      targetDate: yesterday,
      streakDay: todayRow ? yesterdayStreak + 1 : yesterdayStreak,
      cost,
      usedVoucher,
      isFreePerk,
      reward: yesterdayReward,
      balanceAfter,
    };
  });
}

/**
 * Active spend-to-ascend leveling (耗石铸印晋阶).
 * Reads minEarned, upgradeCost, and permanent bonuses strictly from dynamic site_settings.economy.levels.
 */
export function upgradeCoinLevel(db, notify, userId, { useDiscountVoucher = false, nowDate = new Date() } = {}) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');

  const siteSettings = getSiteSettings(db);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  let result = null;
  let milestoneNotif = null;

  withEconomyTx(db, () => {
    const user = db
      .prepare(
        "SELECT id, username, status, coin_balance, coin_earned_total, coin_level, invite_quota, circle_quota FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const state = resolveUserLevelState(
      {
        coinLevel: user.coin_level,
        coinEarnedTotal: user.coin_earned_total,
        coinBalance: user.coin_balance,
      },
      cfg,
    );

    if (state.isMaxLevel || !state.next) {
      throw new ApiError(400, 'already_max_level');
    }
    if (!state.eligibleForNext) {
      throw new ApiError(400, 'insufficient_earned_total', {
        required: state.next.minEarned,
        current: state.earned,
      });
    }

    const baseCost = Number(state.next.upgradeCost || 0);
    let effectiveCost = baseCost;
    let usedVoucher = null;
    let savedAmount = 0;

    if (useDiscountVoucher && baseCost > 0) {
      effectiveCost = Math.max(1, Math.round(baseCost * 0.85));
      savedAmount = Math.max(0, baseCost - effectiveCost);
    }

    if (Number(user.coin_balance || 0) < effectiveCost) {
      throw new ApiError(400, 'insufficient_balance', {
        required: effectiveCost,
        balance: Number(user.coin_balance || 0),
      });
    }

    if (useDiscountVoucher && baseCost > 0) {
      if (!consumeInventoryQtyTx(db, userId, 'level_discount_card', 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      usedVoucher = 'level_discount_card';
    }

    let balanceAfter = Number(user.coin_balance || 0);
    if (effectiveCost > 0) {
      const spend = applyLedgerDelta(db, {
        userId,
        delta: -effectiveCost,
        kind: 'level_up',
        category: 'upgrade_item',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'level',
        refId: `lv${state.next.level}`,
        note: usedVoucher
          ? `耗石铸印晋阶至 LV.${state.next.level} ${state.next.nameZh}（85折券省 ${savedAmount} ${cfg.currencySymbol}）`
          : `耗石铸印晋阶至 LV.${state.next.level} ${state.next.nameZh}`,
        meta: {
          fromLevel: state.level,
          toLevel: state.next.level,
          titleZh: state.next.nameZh,
          titleEn: state.next.nameEn,
          usedVoucher,
          baseCost,
          savedAmount,
        },
        idempotencyKey: `level_up:${userId}:lv${state.next.level}`,
        createdAt: nowIso,
      });
      balanceAfter = spend.balanceAfter;
    }

    db.prepare('UPDATE users SET coin_level = ? WHERE id = ?').run(state.next.level, userId);

    // Apply one-time permanent quota bonuses configured on the target level
    const defaultInvite = Number(siteSettings.circles?.defaultMemberInviteQuota ?? 5);
    const defaultCircle = Number(siteSettings.circles?.defaultCircleQuota ?? 1);
    if (state.next.bonusInviteQuota > 0) {
      db.prepare('UPDATE users SET invite_quota = COALESCE(invite_quota, ?) + ? WHERE id = ?').run(
        defaultInvite,
        state.next.bonusInviteQuota,
        userId,
      );
    }
    if (state.next.bonusCircleQuota > 0) {
      db.prepare('UPDATE users SET circle_quota = COALESCE(circle_quota, ?) + ? WHERE id = ?').run(
        defaultCircle,
        state.next.bonusCircleQuota,
        userId,
      );
    }

    result = {
      ok: true,
      fromLevel: state.level,
      toLevel: state.next.level,
      levelInfo: state.next,
      cost: effectiveCost,
      baseCost,
      usedVoucher,
      savedAmount,
      balanceAfter,
      bonusInviteQuota: state.next.bonusInviteQuota,
      bonusCircleQuota: state.next.bonusCircleQuota,
    };

    milestoneNotif = {
      recipientId: userId,
      actorId: null,
      type: 'coin_milestone',
      title: `恭喜晋阶至 LV.${state.next.level}「${state.next.nameZh}」`,
      excerpt: `消耗 ${effectiveCost} ${cfg.currencyNameZh} 完成铸印晋阶，当前日互动上限 ${state.next.dailyCap} ${cfg.currencySymbol}。`,
      linkUrl: '/me?tab=wallet',
      amount: -effectiveCost,
      balanceAfter,
      eligibleForEmail: false,
      economyConfig: cfg,
      nowDate,
    };
  });

  if (milestoneNotif) {
    dispatchEconomyNotification(db, notify, milestoneNotif);
  }
  if (achievementMedalHook && userId) {
    try {
      achievementMedalHook(db, notify, userId, { nowDate });
    } catch {
      /* non-blocking */
    }
  }
  return result;
}

/**
 * Peer-to-peer Tipping (赠山石) on blog posts, circle threads, or circle replies.
 */
export function transferTip(
  db,
  notify,
  { senderId, targetType, targetId, amount, message = '', nowDate = new Date() },
) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.sinks.tipEnabled) throw new ApiError(403, 'tip_disabled');
  if (!['post', 'thread', 'reply'].includes(targetType) || !targetId) {
    throw new ApiError(400, 'invalid_tip_target');
  }

  const tipAmount = Math.round(Number(amount || 0));
  if (!Number.isFinite(tipAmount) || tipAmount < cfg.sinks.tipMin) {
    throw new ApiError(400, 'invalid_tip_amount', { min: cfg.sinks.tipMin });
  }

  const cleanMsg = String(message || '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 120);

  if (cleanMsg) {
    const matched = computeWordMatches([cleanMsg], getEnabledWords(db));
    if (matched.length > 0) {
      throw new ApiError(400, 'blocked_word', { words: matched });
    }
  }

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  let result = null;
  let recipientNotif = null;

  withEconomyTx(db, () => {
    const sender = db
      .prepare(
        "SELECT id, username, display_name, status, coin_balance, coin_earned_total, coin_level FROM users WHERE id = ? AND status = 'active'",
      )
      .get(senderId);
    if (!sender) throw new ApiError(404, 'user_not_found');

    const senderLevel = resolveUserLevelState(
      {
        coinLevel: sender.coin_level,
        coinEarnedTotal: sender.coin_earned_total,
        coinBalance: sender.coin_balance,
      },
      cfg,
    );
    if (tipAmount > senderLevel.effectiveTipMax) {
      throw new ApiError(400, 'tip_exceeds_max', { max: senderLevel.effectiveTipMax });
    }

    // Resolve target entity & recipient
    let recipientId = null;
    let targetTitle = '';
    let linkUrl = '/me?tab=wallet';
    let circleId = null;
    let threadId = null;
    let replyId = null;

    if (targetType === 'post') {
      const post = db
        .prepare("SELECT id, slug, title, author_id FROM posts WHERE id = ? AND status = 'published'")
        .get(targetId);
      if (!post) throw new ApiError(404, 'target_not_found');
      recipientId = post.author_id;
      if (!recipientId) {
        const fallbackAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1").get();
        recipientId = fallbackAdmin?.id || null;
      }
      targetTitle = post.title;
      linkUrl = `/posts/${encodeURIComponent(post.slug)}`;
    } else if (targetType === 'thread') {
      const thread = db
        .prepare(
          `SELECT t.id, t.title, t.author_id, t.circle_id, c.slug AS circle_slug
           FROM circle_threads t JOIN circles c ON c.id = t.circle_id
           WHERE t.id = ? AND t.status = 'published'`,
        )
        .get(targetId);
      if (!thread) throw new ApiError(404, 'target_not_found');
      recipientId = thread.author_id;
      targetTitle = thread.title;
      circleId = thread.circle_id;
      threadId = thread.id;
      linkUrl = `/c/${encodeURIComponent(thread.circle_slug)}/t/${encodeURIComponent(thread.id)}`;
    } else if (targetType === 'reply') {
      const reply = db
        .prepare(
          `SELECT r.id, r.author_id, r.thread_id, r.circle_id, t.title AS thread_title, c.slug AS circle_slug
           FROM circle_replies r
           JOIN circle_threads t ON t.id = r.thread_id
           JOIN circles c ON c.id = r.circle_id
           WHERE r.id = ? AND r.status = 'published'`,
        )
        .get(targetId);
      if (!reply) throw new ApiError(404, 'target_not_found');
      recipientId = reply.author_id;
      targetTitle = reply.thread_title;
      circleId = reply.circle_id;
      threadId = reply.thread_id;
      replyId = reply.id;
      linkUrl = `/c/${encodeURIComponent(reply.circle_slug)}/t/${encodeURIComponent(reply.thread_id)}#reply-${encodeURIComponent(reply.id)}`;
    }

    if (!recipientId) throw new ApiError(404, 'recipient_not_found');
    if (recipientId === senderId) throw new ApiError(400, 'cannot_tip_self');

    const recipient = db
      .prepare("SELECT id, username, display_name, status FROM users WHERE id = ? AND status = 'active'")
      .get(recipientId);
    if (!recipient) throw new ApiError(404, 'recipient_not_found');

    const baseBurnRatePct = senderLevel.waiveTipBurn ? 0 : cfg.sinks.tipBurnRatePct;
    const rawBurned = baseBurnRatePct > 0 ? Math.floor((tipAmount * baseBurnRatePct) / 100) : 0;
    let usedTipWaiver = false;
    let burned = rawBurned;
    if (rawBurned > 0 && consumeInventoryQtyTx(db, senderId, 'tip_fee_waiver', 1, nowIso)) {
      usedTipWaiver = true;
      burned = 0;
    }
    const netReceived = Math.max(1, tipAmount - burned);
    const txId = randomUUID();

    const debit = applyLedgerDelta(db, {
      userId: senderId,
      delta: -tipAmount,
      kind: 'tip_sent',
      category: 'tip_bounty',
      countsTowardDailyCap: false,
      bizDate,
      refType: targetType,
      refId: targetId,
      counterpartyId: recipientId,
      note: cleanMsg
        ? `赠予 @${recipient.username}（《${targetTitle.slice(0, 32)}》）：${cleanMsg}`
        : `赠予 @${recipient.username}（《${targetTitle.slice(0, 36)}》）`,
      meta: { txId, targetType, targetId, targetTitle, message: cleanMsg, burned, netReceived, usedTipWaiver, linkUrl },
      idempotencyKey: `tip_sent:${txId}`,
      createdAt: nowIso,
    });

    const credit = applyLedgerDelta(db, {
      userId: recipientId,
      delta: netReceived,
      kind: 'tip_received',
      category: 'tip_bounty',
      countsTowardDailyCap: false,
      bizDate,
      refType: targetType,
      refId: targetId,
      counterpartyId: senderId,
      note: cleanMsg
        ? `收到 @${sender.username} 赠石（《${targetTitle.slice(0, 32)}》）：${cleanMsg}`
        : `收到 @${sender.username} 赠石（《${targetTitle.slice(0, 36)}》）`,
      meta: { txId, targetType, targetId, targetTitle, message: cleanMsg, gross: tipAmount, burned, usedTipWaiver, linkUrl },
      idempotencyKey: `tip_received:${txId}`,
      createdAt: nowIso,
    });

    const stats = getTargetTipSummary(db, targetType, targetId);

    result = {
      ok: true,
      txId,
      recipientId,
      amount: tipAmount,
      burned,
      usedTipWaiver,
      netReceived,
      senderBalanceAfter: debit.balanceAfter,
      targetStats: stats,
    };

    const senderLabel = sender.display_name || `@${sender.username}`;
    recipientNotif = {
      recipientId,
      actorId: senderId,
      type: 'coin_tip',
      circleId,
      threadId,
      replyId,
      title: `${senderLabel} 赠予了你 +${netReceived} ${cfg.currencyNameZh}`,
      excerpt: cleanMsg
        ? `在《${targetTitle}》附言：「${cleanMsg}」`
        : `致谢你在《${targetTitle}》的精彩分享`,
      linkUrl,
      amount: netReceived,
      balanceAfter: credit.balanceAfter,
      eligibleForEmail: true,
      economyConfig: cfg,
      nowDate,
    };
  });

  if (recipientNotif) {
    dispatchEconomyNotification(db, notify, recipientNotif);
  }
  return result;
}

export function getTargetTipSummary(db, targetType, targetId) {
  const agg = db
    .prepare(
      `SELECT COUNT(*) AS count, COALESCE(SUM(ABS(delta)), 0) AS totalAmount
       FROM coin_ledger
       WHERE kind = 'tip_sent' AND ref_type = ? AND ref_id = ?`,
    )
    .get(targetType, targetId);

  const recentRows = db
    .prepare(
      `SELECT l.id, ABS(l.delta) AS amount, l.meta_json, l.created_at,
              u.uid, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.name_style, u.email
       FROM coin_ledger l
       LEFT JOIN users u ON u.id = l.user_id
       WHERE l.kind = 'tip_sent' AND l.ref_type = ? AND l.ref_id = ?
       ORDER BY l.created_at DESC
       LIMIT 12`,
    )
    .all(targetType, targetId);

  return {
    count: Number(agg?.count || 0),
    totalAmount: Number(agg?.totalAmount || 0),
    recent: recentRows.map((r) => {
      const meta = safeJsonParse(r.meta_json, {});
      return {
        id: r.id,
        amount: Number(r.amount || 0),
        message: typeof meta.message === 'string' ? meta.message : '',
        createdAt: r.created_at,
        sender: r.username
          ? {
              uid: r.uid ?? null,
              username: r.username,
              displayName: r.display_name || r.username,
              avatarUrl: r.avatar_url || gravatarAvatarUrl(r.email) || '',
              avatarFrame: r.avatar_frame || '',
              nameStyle: r.name_style || '',
            }
          : null,
      };
    }),
  };
}

/**
 * Lock Q&A bounty at thread creation time (inside caller's or own transaction).
 */
export function lockThreadBounty(db, { userId, threadId, threadTitle = '', amount, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.sinks.bountyEnabled) throw new ApiError(403, 'bounty_disabled');
  const bounty = Math.round(Number(amount || 0));
  if (!Number.isFinite(bounty) || bounty < cfg.sinks.bountyMin || bounty > cfg.sinks.bountyMax) {
    throw new ApiError(400, 'invalid_bounty_amount', { min: cfg.sinks.bountyMin, max: cfg.sinks.bountyMax });
  }
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const res = applyLedgerDelta(db, {
      userId,
      delta: -bounty,
      kind: 'bounty_lock',
      category: 'tip_bounty',
      countsTowardDailyCap: false,
      bizDate,
      refType: 'thread',
      refId: threadId,
      note: `发布问答悬赏冻结（《${String(threadTitle).slice(0, 36)}》）`,
      meta: { threadId, bounty },
      idempotencyKey: `bounty_lock:${threadId}`,
      createdAt: nowIso,
    });
    db.prepare("UPDATE circle_threads SET bounty_amount = ?, bounty_status = 'open' WHERE id = ?").run(
      bounty,
      threadId,
    );
    return { bountyAmount: bounty, balanceAfter: res.balanceAfter };
  });
}

/**
 * Add extra bounty to an open question thread.
 */
export function addThreadBounty(db, { userId, threadId, addAmount, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.sinks.bountyEnabled) throw new ApiError(403, 'bounty_disabled');
  const add = Math.round(Number(addAmount || 0));
  if (!Number.isFinite(add) || add < cfg.sinks.bountyMin) {
    throw new ApiError(400, 'invalid_bounty_amount', { min: cfg.sinks.bountyMin, max: cfg.sinks.bountyMax });
  }
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const thread = db
      .prepare("SELECT id, author_id, kind, title, status, bounty_amount, bounty_status, accepted_reply_id FROM circle_threads WHERE id = ?")
      .get(threadId);
    if (!thread || thread.status !== 'published') throw new ApiError(404, 'thread_not_found');
    if (thread.kind !== 'question') throw new ApiError(400, 'bounty_question_only');
    if (thread.author_id !== userId) throw new ApiError(403, 'forbidden');
    if (thread.accepted_reply_id || thread.bounty_status === 'awarded') {
      throw new ApiError(409, 'bounty_already_awarded');
    }
    const nextTotal = Number(thread.bounty_amount || 0) + add;
    if (nextTotal > cfg.sinks.bountyMax) {
      throw new ApiError(400, 'bounty_exceeds_max', { max: cfg.sinks.bountyMax, current: thread.bounty_amount });
    }

    const res = applyLedgerDelta(db, {
      userId,
      delta: -add,
      kind: 'bounty_add',
      category: 'tip_bounty',
      countsTowardDailyCap: false,
      bizDate,
      refType: 'thread',
      refId: threadId,
      note: `追加问答悬赏（《${String(thread.title).slice(0, 36)}》）`,
      meta: { threadId, addAmount: add, totalBounty: nextTotal },
      idempotencyKey: `bounty_add:${threadId}:${randomUUID()}`,
      createdAt: nowIso,
    });
    db.prepare("UPDATE circle_threads SET bounty_amount = ?, bounty_status = 'open', updated_at = ? WHERE id = ?").run(
      nextTotal,
      nowIso,
      threadId,
    );
    return {
      ok: true,
      added: add,
      bountyAmount: nextTotal,
      balanceAfter: res.balanceAfter,
    };
  });
}

/**
 * Settle an open Q&A bounty to the accepted answer author (strictly idempotent per thread).
 */
export function awardThreadBounty(db, notify, { threadId, winnerId, replyId, actorId = null, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  let settled = { awarded: false, amount: 0 };
  let notifPayload = null;

  withEconomyTx(db, () => {
    const thread = db
      .prepare(
        `SELECT t.id, t.title, t.circle_id, t.author_id, t.bounty_amount, t.bounty_status, c.slug AS circle_slug
         FROM circle_threads t JOIN circles c ON c.id = t.circle_id
         WHERE t.id = ?`,
      )
      .get(threadId);
    if (!thread || thread.bounty_status !== 'open' || Number(thread.bounty_amount || 0) <= 0) {
      return;
    }
    if (!winnerId || winnerId === thread.author_id) {
      return;
    }

    const amount = Number(thread.bounty_amount);
    const credit = applyLedgerDelta(db, {
      userId: winnerId,
      delta: amount,
      kind: 'bounty_won',
      category: 'tip_bounty',
      countsTowardDailyCap: false,
      bizDate,
      refType: 'thread',
      refId: threadId,
      counterpartyId: thread.author_id,
      note: `回答获选最佳答案，赢得问答悬赏（《${thread.title.slice(0, 34)}》）`,
      meta: { threadId, replyId, bountyAmount: amount },
      idempotencyKey: `bounty_won:${threadId}`,
      createdAt: nowIso,
    });

    if (credit.applied) {
      db.prepare("UPDATE circle_threads SET bounty_status = 'awarded', bounty_winner_id = ? WHERE id = ?").run(
        winnerId,
        threadId,
      );
      settled = { awarded: true, amount, balanceAfter: credit.balanceAfter };
      notifPayload = {
        recipientId: winnerId,
        actorId: actorId || thread.author_id,
        type: 'coin_bounty',
        circleId: thread.circle_id,
        threadId: thread.id,
        replyId,
        title: `赢得问答悬赏 +${amount} ${cfg.currencyNameZh}`,
        excerpt: `你在《${thread.title}》的解答被采纳为最佳答案，悬赏已全额入账。`,
        linkUrl: `/c/${encodeURIComponent(thread.circle_slug)}/t/${encodeURIComponent(thread.id)}#reply-${encodeURIComponent(replyId)}`,
        amount,
        balanceAfter: credit.balanceAfter,
        eligibleForEmail: true,
        forceEmailThresholdBypass: true,
        economyConfig: cfg,
        nowDate,
      };
    }
  });

  if (notifPayload) {
    dispatchEconomyNotification(db, notify, notifPayload);
  }
  return settled;
}

/**
 * Refund open Q&A bounty back to the thread author when a thread is deleted or hidden.
 */
export function refundThreadBounty(db, notify, { threadId, reason = '问答帖已删除，悬赏自动原路退回', nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  let refunded = { refunded: false, amount: 0 };
  let notifPayload = null;

  withEconomyTx(db, () => {
    const thread = db
      .prepare('SELECT id, title, circle_id, author_id, bounty_amount, bounty_status FROM circle_threads WHERE id = ?')
      .get(threadId);
    if (!thread || thread.bounty_status !== 'open' || Number(thread.bounty_amount || 0) <= 0) {
      return;
    }

    const amount = Number(thread.bounty_amount);
    const credit = applyLedgerDelta(db, {
      userId: thread.author_id,
      delta: amount,
      kind: 'bounty_refund',
      category: 'tip_bounty',
      countsTowardDailyCap: false,
      countEarned: false,
      bizDate,
      refType: 'thread',
      refId: threadId,
      note: `${reason}（《${thread.title.slice(0, 32)}》）`,
      meta: { threadId, refundedAmount: amount },
      idempotencyKey: `bounty_refund:${threadId}`,
      createdAt: nowIso,
    });

    if (credit.applied) {
      db.prepare("UPDATE circle_threads SET bounty_status = 'refunded' WHERE id = ?").run(threadId);
      refunded = { refunded: true, amount, balanceAfter: credit.balanceAfter };
      notifPayload = {
        recipientId: thread.author_id,
        actorId: null,
        type: 'coin_bounty',
        circleId: thread.circle_id,
        threadId: thread.id,
        title: `问答悬赏已退回 +${amount} ${cfg.currencyNameZh}`,
        excerpt: `${reason}（《${thread.title}》）`,
        linkUrl: '/me?tab=wallet',
        amount,
        balanceAfter: credit.balanceAfter,
        eligibleForEmail: false,
        economyConfig: cfg,
        nowDate,
      };
    }
  });

  if (notifPayload) {
    dispatchEconomyNotification(db, notify, notifPayload);
  }
  return refunded;
}

/**
 * Bump Thread (擦亮顶帖): refreshes thread's active timestamp with per-thread cooldown & level discount.
 */
export function bumpThread(
  db,
  { userId, userRole = 'member', threadId, useVoucher = true, bypassCooldown = false, nowDate = new Date() },
) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const nowMs = Date.parse(nowIso);
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const thread = db
      .prepare("SELECT id, author_id, title, status, last_bumped_at FROM circle_threads WHERE id = ?")
      .get(threadId);
    if (!thread || thread.status !== 'published') throw new ApiError(404, 'thread_not_found');
    const isStaff = ['admin', 'moderator'].includes(userRole);
    if (thread.author_id !== userId && !isStaff) throw new ApiError(403, 'forbidden');

    const cooldownMs = Math.max(1, cfg.sinks.bumpThreadCooldownHours) * 3600 * 1000;
    const minResetGapMs = 10 * 60 * 1000;
    let usedCooldownReset = false;
    if (thread.last_bumped_at) {
      const lastMs = Date.parse(thread.last_bumped_at);
      if (Number.isFinite(lastMs) && nowMs - lastMs < cooldownMs) {
        if (!bypassCooldown) {
          throw new ApiError(429, 'bump_cooldown', {
            nextAvailableAt: new Date(lastMs + cooldownMs).toISOString(),
          });
        }
        if (nowMs - lastMs < minResetGapMs) {
          throw new ApiError(429, 'bump_reset_too_soon', {
            nextAvailableAt: new Date(lastMs + minResetGapMs).toISOString(),
          });
        }
        if (!consumeInventoryQtyTx(db, userId, 'bump_cd_reset', 1, nowIso)) {
          throw new ApiError(400, 'voucher_not_owned');
        }
        usedCooldownReset = true;
      }
    }

    const user = db
      .prepare('SELECT id, coin_balance, coin_earned_total, coin_level FROM users WHERE id = ?')
      .get(userId);
    const levelState = resolveUserLevelState(
      { coinLevel: user.coin_level, coinEarnedTotal: user.coin_earned_total, coinBalance: user.coin_balance },
      cfg,
    );
    let usedVoucher = null;
    let cost = 0;
    if (useVoucher && consumeInventoryQtyTx(db, userId, 'bump_pass', 1, nowIso)) {
      usedVoucher = 'bump_pass';
    } else {
      cost = computeDiscountedPrice(cfg.sinks.bumpThreadCost, levelState.itemDiscountPct);
    }

    let balanceAfter = Number(user.coin_balance || 0);
    if (cost > 0) {
      const spend = applyLedgerDelta(db, {
        userId,
        delta: -cost,
        kind: 'bump_thread',
        category: 'upgrade_item',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'thread',
        refId: threadId,
        note: `擦亮顶帖（《${thread.title.slice(0, 36)}》）`,
        meta: { threadId, baseCost: cfg.sinks.bumpThreadCost, discountPct: levelState.itemDiscountPct, usedCooldownReset },
        idempotencyKey: `bump:${threadId}:${Math.floor(nowMs / 1000)}:${randomUUID().slice(0, 6)}`,
        createdAt: nowIso,
      });
      balanceAfter = spend.balanceAfter;
    }

    db.prepare('UPDATE circle_threads SET last_bumped_at = ?, last_reply_at = ?, updated_at = ? WHERE id = ?').run(
      nowIso,
      nowIso,
      nowIso,
      threadId,
    );

    return {
      ok: true,
      cost,
      usedVoucher,
      usedCooldownReset,
      discountPct: levelState.itemDiscountPct,
      lastBumpedAt: nowIso,
      balanceAfter,
    };
  });
}

/**
 * Vermilion Highlight Card (朱砂高亮卡): attaches/extends vermilion border highlight on a thread.
 * Supports redeeming inventory highlight_card_72h / highlight_card_24h vouchers or direct SS spend.
 */
export function highlightThread(
  db,
  { userId, userRole = 'member', threadId, useVoucher = true, cardKey = '', nowDate = new Date() },
) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const nowMs = Date.parse(nowIso);
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const thread = db
      .prepare('SELECT id, author_id, title, status, highlighted_until FROM circle_threads WHERE id = ?')
      .get(threadId);
    if (!thread || thread.status !== 'published') throw new ApiError(404, 'thread_not_found');
    const isStaff = ['admin', 'moderator'].includes(userRole);
    if (thread.author_id !== userId && !isStaff) throw new ApiError(403, 'forbidden');

    const user = db
      .prepare('SELECT id, coin_balance, coin_earned_total, coin_level FROM users WHERE id = ?')
      .get(userId);
    const levelState = resolveUserLevelState(
      { coinLevel: user.coin_level, coinEarnedTotal: user.coin_earned_total, coinBalance: user.coin_balance },
      cfg,
    );

    let usedVoucher = null;
    let durationHours = cfg.sinks.highlightDurationHours;
    let highlightStyle = 'vermilion';
    let cost = 0;

    const autoCardOrder = [
      'highlight_card_24h',
      'highlight_emerald_48h',
      'highlight_card_72h',
      'highlight_gold_72h',
      'highlight_aurora_72h',
      'highlight_card_7d',
    ];

    if (useVoucher) {
      if (cardKey && HIGHLIGHT_CARD_META[cardKey]) {
        if (!consumeInventoryQtyTx(db, userId, cardKey, 1, nowIso)) {
          throw new ApiError(400, 'voucher_not_owned');
        }
        const meta = HIGHLIGHT_CARD_META[cardKey];
        usedVoucher = cardKey;
        durationHours = cardKey === 'highlight_card_24h' ? cfg.sinks.highlightDurationHours : meta.hours;
        highlightStyle = meta.style;
      } else if (!cardKey) {
        let matched = null;
        for (const key of autoCardOrder) {
          if (consumeInventoryQtyTx(db, userId, key, 1, nowIso)) {
            matched = key;
            break;
          }
        }
        if (matched) {
          const meta = HIGHLIGHT_CARD_META[matched];
          usedVoucher = matched;
          durationHours = matched === 'highlight_card_24h' ? cfg.sinks.highlightDurationHours : meta.hours;
          highlightStyle = meta.style;
        } else {
          cost = computeDiscountedPrice(cfg.sinks.highlightThreadCost, levelState.itemDiscountPct);
        }
      } else {
        throw new ApiError(400, 'invalid_highlight_card');
      }
    } else {
      cost = computeDiscountedPrice(cfg.sinks.highlightThreadCost, levelState.itemDiscountPct);
    }

    let balanceAfter = Number(user.coin_balance || 0);
    if (cost > 0) {
      const spend = applyLedgerDelta(db, {
        userId,
        delta: -cost,
        kind: 'highlight_thread',
        category: 'upgrade_item',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'thread',
        refId: threadId,
        note: `使用朱砂高亮卡 ${durationHours}h（《${thread.title.slice(0, 32)}》）`,
        meta: {
          threadId,
          durationHours,
          highlightStyle,
          baseCost: cfg.sinks.highlightThreadCost,
          discountPct: levelState.itemDiscountPct,
        },
        idempotencyKey: `highlight:${threadId}:${randomUUID()}`,
        createdAt: nowIso,
      });
      balanceAfter = spend.balanceAfter;
    }

    const currentExpMs = thread.highlighted_until ? Date.parse(thread.highlighted_until) : 0;
    const baseMs = Number.isFinite(currentExpMs) && currentExpMs > nowMs ? currentExpMs : nowMs;
    const nextUntil = new Date(baseMs + durationHours * 3600 * 1000).toISOString();

    db.prepare('UPDATE circle_threads SET highlighted_until = ?, highlight_style = ?, updated_at = ? WHERE id = ?').run(
      nextUntil,
      highlightStyle,
      nowIso,
      threadId,
    );

    return {
      ok: true,
      cost,
      usedVoucher,
      durationHours,
      highlightStyle,
      discountPct: levelState.itemDiscountPct,
      highlightedUntil: nextUntil,
      balanceAfter,
    };
  });
}

/**
 * Paid Resource Thread Unlock (资源帖山石解锁): permanent unlock via coin_unlocks,
 * dynamically splits creatorSharePct to creator and burns remainder.
 */
export function unlockPaidResource(db, notify, { userId, userRole = 'member', threadId, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.sinks.resourceUnlockEnabled) throw new ApiError(403, 'resource_unlock_disabled');

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  let result = null;
  let creatorNotif = null;

  withEconomyTx(db, () => {
    const thread = db
      .prepare(
        `SELECT t.id, t.title, t.author_id, t.circle_id, t.status, t.unlock_price,
                t.locked_content_md, t.locked_content_html, c.slug AS circle_slug
         FROM circle_threads t JOIN circles c ON c.id = t.circle_id
         WHERE t.id = ?`,
      )
      .get(threadId);
    if (!thread || thread.status !== 'published') throw new ApiError(404, 'thread_not_found');
    const price = Number(thread.unlock_price || 0);
    if (price <= 0 || !thread.locked_content_md) {
      throw new ApiError(400, 'thread_not_locked');
    }

    const isStaff = ['admin', 'moderator'].includes(userRole);
    const existing = db
      .prepare("SELECT created_at FROM coin_unlocks WHERE target_type = 'thread' AND target_id = ? AND user_id = ?")
      .get(threadId, userId);

    if (thread.author_id === userId || isStaff || existing) {
      const user = db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId);
      result = {
        ok: true,
        alreadyUnlocked: true,
        pricePaid: 0,
        balanceAfter: Number(user?.coin_balance || 0),
        lockedContentMd: thread.locked_content_md,
        lockedContentHtml: thread.locked_content_html,
      };
      return;
    }

    const buyer = db
      .prepare("SELECT id, username, display_name, status, coin_balance FROM users WHERE id = ? AND status = 'active'")
      .get(userId);
    if (!buyer) throw new ApiError(404, 'user_not_found');

    const creatorShare = Math.round((price * cfg.sinks.resourceUnlockCreatorSharePct) / 100);
    const burned = Math.max(0, price - creatorShare);

    const spend = applyLedgerDelta(db, {
      userId,
      delta: -price,
      kind: 'resource_unlock_spend',
      category: 'resource_unlock',
      countsTowardDailyCap: false,
      bizDate,
      refType: 'thread',
      refId: threadId,
      counterpartyId: thread.author_id,
      note: `解锁资源帖隐藏内容（《${thread.title.slice(0, 34)}》）`,
      meta: { threadId, price, creatorShare, burned },
      idempotencyKey: `unlock_spend:thread:${threadId}:${userId}`,
      createdAt: nowIso,
    });

    db.prepare(
      `INSERT OR IGNORE INTO coin_unlocks (
        target_type, target_id, user_id, price_paid, creator_id, creator_share, burned_amount, created_at
      ) VALUES ('thread', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(threadId, userId, price, thread.author_id, creatorShare, burned, nowIso);

    if (creatorShare > 0) {
      const earn = applyLedgerDelta(db, {
        userId: thread.author_id,
        delta: creatorShare,
        kind: 'resource_unlock_earn',
        category: 'resource_unlock',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'thread',
        refId: threadId,
        counterpartyId: userId,
        note: `@${buyer.username} 解锁了你的资源帖（《${thread.title.slice(0, 32)}》）`,
        meta: { threadId, buyerId: userId, price, creatorShare, burned },
        idempotencyKey: `unlock_earn:thread:${threadId}:${userId}`,
        createdAt: nowIso,
      });

      if (earn.applied) {
        const buyerLabel = buyer.display_name || `@${buyer.username}`;
        creatorNotif = {
          recipientId: thread.author_id,
          actorId: userId,
          type: 'coin_unlock',
          circleId: thread.circle_id,
          threadId: thread.id,
          title: `${buyerLabel} 解锁了你的资源帖（+${creatorShare} ${cfg.currencyNameZh}）`,
          excerpt: `《${thread.title}》读者支付 ${price} ${cfg.currencySymbol}，创作者分成 ${creatorShare} ${cfg.currencySymbol} 已入账。`,
          linkUrl: `/c/${encodeURIComponent(thread.circle_slug)}/t/${encodeURIComponent(thread.id)}`,
          amount: creatorShare,
          balanceAfter: earn.balanceAfter,
          eligibleForEmail: true,
          economyConfig: cfg,
          nowDate,
        };
      }
    }

    result = {
      ok: true,
      alreadyUnlocked: false,
      pricePaid: price,
      creatorShare,
      burned,
      balanceAfter: spend.balanceAfter,
      lockedContentMd: thread.locked_content_md,
      lockedContentHtml: thread.locked_content_html,
    };
  });

  if (creatorNotif) {
    dispatchEconomyNotification(db, notify, creatorNotif);
  }
  return result;
}

/**
 * Redeem utility benefits:
 *  - invite_quota: +1 member registration invite quota (monthly limit)
 *  - circle_quota: +1 circle creation quota (monthly limit)
 *  - custom_seal: buy or rename custom 2..6 char seal (word-filtered)
 *  - toggle_seal: free toggle of custom_seal_enabled
 *  - change_username: change login username with cooldown & uniqueness check
 */
export function redeemBenefit(db, { userId, kind, payload = {}, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');
  const siteSettings = getSiteSettings(db);

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const nowMs = Date.parse(nowIso);
  const bizDate = getBizDate(nowIso, cfg.timezone);
  const monthPrefix = `${bizDate.slice(0, 7)}-%`;

  return withEconomyTx(db, () => {
    const user = db
      .prepare(
        `SELECT id, username, role, status, coin_balance, coin_earned_total, coin_level,
                custom_seal, custom_seal_enabled, invite_quota, circle_quota, medal_slots, last_username_change_at
         FROM users WHERE id = ? AND status = 'active'`,
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const levelState = resolveUserLevelState(
      { coinLevel: user.coin_level, coinEarnedTotal: user.coin_earned_total, coinBalance: user.coin_balance },
      cfg,
    );

    if (kind === 'invite_quota' || kind === 'invite_quota_pack_3') {
      const addCount = kind === 'invite_quota_pack_3' ? 3 : 1;
      const shopItem = getShopItemConfig(cfg, kind);
      if (!shopItem || !shopItem.enabled) {
        throw new ApiError(404, 'shop_item_not_found');
      }
      const regFlags = getRegistrationPolicyFlags(siteSettings.circles || {});
      if (regFlags.isClosed || !regFlags.allowsMemberInvite) {
        throw new ApiError(403, 'invite_quota_policy_disabled');
      }
      if (user.role === 'admin') {
        throw new ApiError(400, 'quota_already_unlimited');
      }
      const usedThisMonth = Number(
        db
          .prepare(
            "SELECT COUNT(*) AS c FROM coin_ledger WHERE user_id = ? AND kind = 'redeem_invite_quota' AND ref_id = ? AND biz_date LIKE ?",
          )
          .get(userId, kind, monthPrefix)?.c || 0,
      );
      const monthlyLimit = Math.max(
        0,
        Number(shopItem.monthlyLimit ?? (kind === 'invite_quota' ? cfg.sinks.redeemInviteQuotaMonthlyMax : 2) ?? 0),
      );
      if (monthlyLimit > 0 && usedThisMonth >= monthlyLimit) {
        throw new ApiError(400, 'monthly_limit_reached', {
          used: usedThisMonth,
          limit: monthlyLimit,
        });
      }
      const baseCost = Number(shopItem.price ?? cfg.sinks.redeemInviteQuotaCost * addCount);
      const cost = shopItem.discountable
        ? computeDiscountedPrice(baseCost, levelState.itemDiscountPct)
        : baseCost;
      let balanceAfter = Number(user.coin_balance || 0);
      if (cost > 0) {
        const spend = applyLedgerDelta(db, {
          userId,
          delta: -cost,
          kind: 'redeem_invite_quota',
          category: 'upgrade_item',
          countsTowardDailyCap: false,
          bizDate,
          refType: 'benefit',
          refId: kind,
          note: `兑换 +${addCount} 个社区注册邀请名额`,
          meta: { monthCount: usedThisMonth + 1, addCount },
          idempotencyKey: `redeem_invite:${kind}:${userId}:${randomUUID()}`,
          createdAt: nowIso,
        });
        balanceAfter = spend.balanceAfter;
      }
      const defaultInvite = Number(siteSettings.circles?.defaultMemberInviteQuota ?? 5);
      const nextQuota =
        (user.invite_quota !== null && user.invite_quota !== undefined ? Number(user.invite_quota) : defaultInvite) +
        addCount;
      db.prepare('UPDATE users SET invite_quota = ? WHERE id = ?').run(nextQuota, userId);
      return { ok: true, kind, cost, balanceAfter, inviteQuota: nextQuota, added: addCount };
    }

    if (kind === 'circle_quota') {
      const shopItem = getShopItemConfig(cfg, 'circle_quota');
      if (!shopItem || !shopItem.enabled) {
        throw new ApiError(404, 'shop_item_not_found');
      }
      const circleCfg = siteSettings.circles || {};
      if (circleCfg.enabled === false) {
        throw new ApiError(403, 'circles_disabled');
      }
      if ((circleCfg.creationPolicy || 'staff_only') === 'staff_only') {
        throw new ApiError(403, 'circle_quota_policy_disabled');
      }
      if (STAFF_ROLES.includes(user.role)) {
        throw new ApiError(400, 'quota_already_unlimited');
      }
      const usedThisMonth = Number(
        db
          .prepare(
            "SELECT COUNT(*) AS c FROM coin_ledger WHERE user_id = ? AND kind = 'redeem_circle_quota' AND biz_date LIKE ?",
          )
          .get(userId, monthPrefix)?.c || 0,
      );
      const monthlyLimit = Math.max(0, Number(shopItem.monthlyLimit ?? cfg.sinks.redeemCircleQuotaMonthlyMax ?? 0));
      if (monthlyLimit > 0 && usedThisMonth >= monthlyLimit) {
        throw new ApiError(400, 'monthly_limit_reached', {
          used: usedThisMonth,
          limit: monthlyLimit,
        });
      }
      const baseCost = Number(shopItem.price ?? cfg.sinks.redeemCircleQuotaCost);
      const cost = shopItem.discountable
        ? computeDiscountedPrice(baseCost, levelState.itemDiscountPct)
        : baseCost;
      let balanceAfter = Number(user.coin_balance || 0);
      if (cost > 0) {
        const spend = applyLedgerDelta(db, {
          userId,
          delta: -cost,
          kind: 'redeem_circle_quota',
          category: 'upgrade_item',
          countsTowardDailyCap: false,
          bizDate,
          refType: 'benefit',
          refId: 'circle_quota',
          note: '兑换 +1 个建版额度',
          meta: { monthCount: usedThisMonth + 1 },
          idempotencyKey: `redeem_circle:${userId}:${randomUUID()}`,
          createdAt: nowIso,
        });
        balanceAfter = spend.balanceAfter;
      }
      const defaultCircle = Number(circleCfg.defaultCircleQuota ?? 1);
      const nextQuota = (user.circle_quota !== null && user.circle_quota !== undefined ? Number(user.circle_quota) : defaultCircle) + 1;
      db.prepare('UPDATE users SET circle_quota = ? WHERE id = ?').run(nextQuota, userId);
      return { ok: true, kind, cost, balanceAfter, circleQuota: nextQuota };
    }

    if (kind === 'medal_slot_plus_1') {
      const shopItem = getShopItemConfig(cfg, 'medal_slot_plus_1');
      if (!shopItem || !shopItem.enabled) {
        throw new ApiError(404, 'shop_item_not_found');
      }
      const currentSlots = Math.max(3, Math.min(5, Number(user.medal_slots ?? 3)));
      if (currentSlots >= 5) {
        throw new ApiError(400, 'medal_slots_max_reached', { current: currentSlots, max: 5 });
      }
      const baseCost = Math.max(0, Number(shopItem.price ?? 280));
      const cost = shopItem.discountable
        ? computeDiscountedPrice(baseCost, levelState.itemDiscountPct)
        : baseCost;
      let balanceAfter = Number(user.coin_balance || 0);
      const nextSlots = currentSlots + 1;
      if (cost > 0) {
        const spend = applyLedgerDelta(db, {
          userId,
          delta: -cost,
          kind: 'redeem_medal_slot',
          category: 'upgrade_item',
          countsTowardDailyCap: false,
          bizDate,
          refType: 'benefit',
          refId: 'medal_slot_plus_1',
          note: `永久扩容 3D 勋章展示槽位（${currentSlots} → ${nextSlots} 枚）`,
          meta: { previousSlots: currentSlots, nextSlots },
          idempotencyKey: `redeem_medal_slot:${userId}:${nextSlots}:${randomUUID()}`,
          createdAt: nowIso,
        });
        balanceAfter = spend.balanceAfter;
      }
      db.prepare('UPDATE users SET medal_slots = ?, updated_at = ? WHERE id = ?').run(nextSlots, nowIso, userId);
      return {
        ok: true,
        kind,
        cost,
        balanceAfter,
        medalSlots: nextSlots,
        maxMedalSlots: 5,
      };
    }

    if (kind === 'toggle_seal') {
      if (!user.custom_seal) throw new ApiError(400, 'no_custom_seal');
      const nextEnabled = payload.enabled !== undefined ? (payload.enabled ? 1 : 0) : user.custom_seal_enabled ? 0 : 1;
      db.prepare('UPDATE users SET custom_seal_enabled = ? WHERE id = ?').run(nextEnabled, userId);
      return {
        ok: true,
        kind,
        cost: 0,
        balanceAfter: Number(user.coin_balance || 0),
        customSeal: user.custom_seal,
        customSealEnabled: Boolean(nextEnabled),
      };
    }

    if (kind === 'custom_seal') {
      const hasExistingSeal = Boolean(user.custom_seal && user.custom_seal.trim());
      if (!hasExistingSeal && !levelState.customSealEligible) {
        const firstEligible = cfg.levels.find((l) => l.customSealEligible);
        throw new ApiError(403, 'level_required_for_seal', {
          requiredLevel: firstEligible?.level || 2,
          currentLevel: levelState.level,
        });
      }
      const rawText = String(payload.text || '')
        .replace(/[\r\n\t]+/g, '')
        .trim();
      const charCount = [...rawText].length;
      if (charCount < cfg.sinks.customSealMinChars || charCount > cfg.sinks.customSealMaxChars) {
        throw new ApiError(400, 'invalid_seal_length', {
          min: cfg.sinks.customSealMinChars,
          max: cfg.sinks.customSealMaxChars,
        });
      }
      if (rawText === user.custom_seal) {
        throw new ApiError(400, 'seal_unchanged');
      }
      const matched = computeWordMatches([rawText], getEnabledWords(db));
      if (matched.length > 0) {
        throw new ApiError(400, 'blocked_word', { words: matched });
      }
      let usedVoucher = null;
      let cost = hasExistingSeal ? cfg.sinks.customSealRenameCost : cfg.sinks.customSealCost;
      if (hasExistingSeal && consumeInventoryQtyTx(db, userId, 'seal_voucher', 1, nowIso)) {
        usedVoucher = 'seal_voucher';
        cost = 0;
      }
      let balanceAfter = Number(user.coin_balance || 0);
      if (cost > 0) {
        const spend = applyLedgerDelta(db, {
          userId,
          delta: -cost,
          kind: 'custom_seal',
          category: 'upgrade_item',
          countsTowardDailyCap: false,
          bizDate,
          refType: 'benefit',
          refId: 'custom_seal',
          note: hasExistingSeal ? `更改自定义个人印章为「${rawText}」` : `铸造自定义个人印章「${rawText}」`,
          meta: { previous: user.custom_seal || '', next: rawText, isRename: hasExistingSeal },
          idempotencyKey: `custom_seal:${userId}:${randomUUID()}`,
          createdAt: nowIso,
        });
        balanceAfter = spend.balanceAfter;
      }
      db.prepare('UPDATE users SET custom_seal = ?, custom_seal_enabled = 1 WHERE id = ?').run(rawText, userId);
      return {
        ok: true,
        kind,
        cost,
        usedVoucher,
        balanceAfter,
        customSeal: rawText,
        customSealEnabled: true,
      };
    }

    if (kind === 'change_username') {
      const nextUsername = String(payload.username || '').trim().toLowerCase();
      if (!USERNAME_RE.test(nextUsername) || PURE_DIGITS_RE.test(nextUsername)) {
        throw new ApiError(400, 'invalid_username');
      }
      if (RESERVED_USERNAMES.has(nextUsername)) {
        throw new ApiError(400, 'username_reserved');
      }
      if (nextUsername === user.username) {
        throw new ApiError(400, 'username_unchanged');
      }
      const cooldownDays = cfg.sinks.changeUsernameCooldownDays;
      if (cooldownDays > 0 && user.last_username_change_at) {
        const lastMs = Date.parse(user.last_username_change_at);
        const cooldownMs = cooldownDays * 24 * 3600 * 1000;
        if (Number.isFinite(lastMs) && nowMs - lastMs < cooldownMs) {
          throw new ApiError(429, 'username_change_cooldown', {
            nextAvailableAt: new Date(lastMs + cooldownMs).toISOString(),
          });
        }
      }
      const conflict = db
        .prepare('SELECT id FROM users WHERE LOWER(username) = ? AND id != ?')
        .get(nextUsername, userId);
      if (conflict) {
        throw new ApiError(409, 'username_taken');
      }
      const cost = cfg.sinks.changeUsernameCost;
      let balanceAfter = Number(user.coin_balance || 0);
      if (cost > 0) {
        const spend = applyLedgerDelta(db, {
          userId,
          delta: -cost,
          kind: 'change_username',
          category: 'upgrade_item',
          countsTowardDailyCap: false,
          bizDate,
          refType: 'benefit',
          refId: 'change_username',
          note: `修改登录用户名 @${user.username} → @${nextUsername}`,
          meta: { previous: user.username, next: nextUsername },
          idempotencyKey: `change_username:${userId}:${randomUUID()}`,
          createdAt: nowIso,
        });
        balanceAfter = spend.balanceAfter;
      }
      db.prepare('UPDATE users SET username = ?, last_username_change_at = ?, updated_at = ? WHERE id = ?').run(
        nextUsername,
        nowIso,
        nowIso,
        userId,
      );
      return {
        ok: true,
        kind,
        cost,
        balanceAfter,
        previousUsername: user.username,
        username: nextUsername,
      };
    }

    throw new ApiError(400, 'unknown_redeem_kind');
  });
}

/**
 * Admin manual balance adjustment (audited + L2 inbox & high-value email notification).
 */
export function adminAdjustBalance(
  db,
  notify,
  { adminUser, targetUserId, delta, reason, ip = '', nowDate = new Date() },
) {
  const cfg = getEconomySettings(db);
  const intDelta = Math.round(Number(delta || 0));
  if (!Number.isFinite(intDelta) || intDelta === 0 || Math.abs(intDelta) > 1_000_000) {
    throw new ApiError(400, 'invalid_adjust_delta');
  }
  const cleanReason = String(reason || '').trim().slice(0, 200);
  if (cleanReason.length < 2) {
    throw new ApiError(400, 'reason_required');
  }

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  let result = null;
  let notifPayload = null;

  withEconomyTx(db, () => {
    const target = db
      .prepare('SELECT id, username, display_name, status, coin_balance FROM users WHERE id = ?')
      .get(targetUserId);
    if (!target) throw new ApiError(404, 'user_not_found');

    const res = applyLedgerDelta(db, {
      userId: targetUserId,
      delta: intDelta,
      kind: 'admin_adjust',
      category: 'governance_adjust',
      countsTowardDailyCap: false,
      bizDate,
      refType: 'admin',
      refId: adminUser?.id || 'system',
      counterpartyId: adminUser?.id || null,
      note: cleanReason,
      meta: { adminUsername: adminUser?.username || 'admin' },
      idempotencyKey: `admin_adjust:${targetUserId}:${randomUUID()}`,
      createdAt: nowIso,
      countEarned: intDelta > 0,
      countSpent: false,
    });

    writeAuditLog(db, {
      user: adminUser,
      action: 'economy.admin_adjust',
      targetType: 'user',
      targetId: targetUserId,
      detail: {
        targetUsername: target.username,
        delta: res.delta,
        balanceAfter: res.balanceAfter,
        reason: cleanReason,
      },
      ip,
    });

    result = {
      ok: true,
      entryId: res.entryId,
      delta: res.delta,
      balanceAfter: res.balanceAfter,
      targetUser: {
        id: target.id,
        username: target.username,
        displayName: target.display_name || target.username,
      },
    };

    const signStr = res.delta > 0 ? `+${res.delta}` : `${res.delta}`;
    notifPayload = {
      recipientId: targetUserId,
      actorId: adminUser?.id || null,
      type: 'coin_admin_adjust',
      title: `站长${cfg.currencyNameZh}调账（${signStr} ${cfg.currencyNameZh}）`,
      excerpt: `原因：${cleanReason}`,
      linkUrl: '/me?tab=wallet',
      amount: res.delta,
      balanceAfter: res.balanceAfter,
      eligibleForEmail: true,
      forceEmailThresholdBypass: true,
      economyConfig: cfg,
      nowDate,
    };
  });

  if (notifPayload) {
    dispatchEconomyNotification(db, notify, notifPayload);
  }
  return result;
}

/**
 * Full personal economy wallet summary for AccountPage / Topbar / Wallet UI.
 * Exposes all live dynamic config prices, level ladder, perks, 7-day check-in strip, and period aggregates.
 */
export function getUserEconomySummary(db, userId, { nowDate = new Date() } = {}) {
  const cfg = getEconomySettings(db);
  const siteSettings = getSiteSettings(db);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const today = getBizDate(nowIso, cfg.timezone);
  const yesterday = shiftBizDate(today, -1);
  const monthPrefix = `${today.slice(0, 7)}-%`;

  const user = db
    .prepare(
      `SELECT id, uid, username, display_name, coin_balance, coin_earned_total, coin_spent_total,
              coin_level, checkin_streak, last_checkin_date, custom_seal, custom_seal_enabled,
              invite_quota, circle_quota, medal_slots, last_username_change_at, avatar_frame, checkin_boost_remaining,
              checkin_crit_charges, streak_freeze_charges, interact_boost_until, weekly_quest_boost_week,
              mines_shield_charges, ai_quota_bonus_date, ai_quota_bonus_amount,
              daily_cap_bonus_date, daily_cap_bonus_amount, arcade_limit_bonus_date, arcade_limit_bonus_amount,
              quarry_pity_bonus, codebreaker_extra_attempts
       FROM users WHERE id = ?`,
    )
    .get(userId);
  if (!user) throw new ApiError(404, 'user_not_found');

  const levelState = resolveUserLevelState(
    {
      coinLevel: user.coin_level,
      coinEarnedTotal: user.coin_earned_total,
      coinBalance: user.coin_balance,
    },
    cfg,
  );

  const todayCappedEarned = getTodayCappedEarned(db, userId, today);

  // Check-in strip (last 7 business days including today)
  const sevenDaysStart = shiftBizDate(today, -6);
  const recentCheckins = db
    .prepare(
      `SELECT checkin_date, streak_day, reward_amount, is_makeup
       FROM coin_checkins
       WHERE user_id = ? AND checkin_date >= ? AND checkin_date <= ?`,
    )
    .all(userId, sevenDaysStart, today);
  const checkinMap = new Map(recentCheckins.map((r) => [r.checkin_date, r]));

  const checkedInToday = checkinMap.has(today);
  const checkedInYesterday = checkinMap.has(yesterday);
  const usedMakeupsMonth = Number(
    db
      .prepare('SELECT COUNT(*) AS c FROM coin_checkins WHERE user_id = ? AND is_makeup = 1 AND checkin_date LIKE ?')
      .get(userId, monthPrefix)?.c || 0,
  );
  const freeMakeupsTotal = levelState.freeMakeupsPerMonth;
  const paidMakeupsTotal = cfg.sinks.makeupCheckinMonthlyMax;
  const totalMakeupsAllowed = freeMakeupsTotal + paidMakeupsTotal;
  const freeMakeupsRemaining = Math.max(0, freeMakeupsTotal - usedMakeupsMonth);
  const makeupRemainingThisMonth = Math.max(0, totalMakeupsAllowed - usedMakeupsMonth);
  const nextMakeupCost =
    freeMakeupsRemaining > 0
      ? 0
      : computeDiscountedPrice(cfg.sinks.makeupCheckinCost, levelState.itemDiscountPct);

  // Active streak display: if neither today nor yesterday checked in, effective live streak is 0 (until makeup or new checkin)
  const effectiveStreak =
    checkedInToday || checkedInYesterday ? Number(user.checkin_streak || 0) : 0;
  const nextCheckinStreak = checkedInToday ? effectiveStreak : effectiveStreak + 1;
  const todayCheckinReward = getCheckinRewardForStreak(nextCheckinStreak, cfg);

  const checkinStrip = [];
  for (let i = -6; i <= 0; i++) {
    const d = shiftBizDate(today, i);
    const rec = checkinMap.get(d);
    checkinStrip.push({
      date: d,
      isToday: i === 0,
      isYesterday: i === -1,
      checked: Boolean(rec),
      isMakeup: Boolean(rec?.is_makeup),
      streakDay: rec ? Number(rec.streak_day) : null,
      reward: rec ? Number(rec.reward_amount) : null,
    });
  }

  // Monthly income / expense / net summary
  const monthAgg = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS income,
              COALESCE(SUM(CASE WHEN delta < 0 THEN ABS(delta) ELSE 0 END), 0) AS expense,
              COUNT(*) AS count
       FROM coin_ledger
       WHERE user_id = ? AND biz_date LIKE ?`,
    )
    .get(userId, monthPrefix);

  const usedInviteRedeemMonth = Number(
    db
      .prepare("SELECT COUNT(*) AS c FROM coin_ledger WHERE user_id = ? AND kind = 'redeem_invite_quota' AND biz_date LIKE ?")
      .get(userId, monthPrefix)?.c || 0,
  );
  const usedCircleRedeemMonth = Number(
    db
      .prepare("SELECT COUNT(*) AS c FROM coin_ledger WHERE user_id = ? AND kind = 'redeem_circle_quota' AND biz_date LIKE ?")
      .get(userId, monthPrefix)?.c || 0,
  );

  let nextUsernameChangeAt = null;
  if (user.last_username_change_at && cfg.sinks.changeUsernameCooldownDays > 0) {
    const lastMs = Date.parse(user.last_username_change_at);
    const availMs = lastMs + cfg.sinks.changeUsernameCooldownDays * 24 * 3600 * 1000;
    if (Number.isFinite(availMs) && availMs > Date.parse(nowIso)) {
      nextUsernameChangeAt = new Date(availMs).toISOString();
    }
  }

  const defaultInviteQuota = Number(siteSettings.circles?.defaultMemberInviteQuota ?? 5);
  const defaultCircleQuota = Number(siteSettings.circles?.defaultCircleQuota ?? 1);
  const inventoryMap = getUserInventoryMap(db, userId);
  const medalRows = db
    .prepare('SELECT medal_key, equipped, equip_order FROM user_medals WHERE user_id = ? ORDER BY equipped DESC, equip_order ASC')
    .all(userId);
  const medalCfgMap = new Map(cfg.medals.map((m) => [m.key, m]));
  const equippedMedals = medalRows
    .filter((r) => Boolean(r.equipped) && medalCfgMap.has(r.medal_key))
    .slice(0, 3)
    .map((r) => {
      const m = medalCfgMap.get(r.medal_key);
      return {
        key: m.key,
        iconKey: m.iconKey || m.key,
        chassis: m.chassis || 'octagon',
        code: m.code,
        nameZh: m.nameZh,
        nameEn: m.nameEn,
        tier: m.tier,
      };
    });

  const dailyCapBonus =
    user.daily_cap_bonus_date === today ? Math.max(0, Number(user.daily_cap_bonus_amount || 0)) : 0;
  const effectiveDailyCapWithBonus = levelState.effectiveDailyCap + dailyCapBonus;
  const interactBoostUntil = String(user.interact_boost_until || '');
  const interactBoostMs = interactBoostUntil ? Date.parse(interactBoostUntil) : 0;
  const interactBoostActive = Number.isFinite(interactBoostMs) && interactBoostMs > Date.parse(nowIso);
  const currentIsoWeek = getIsoWeekKey(today);
  const weeklyQuestBoostActive = Boolean(user.weekly_quest_boost_week && user.weekly_quest_boost_week === currentIsoWeek);
  const levelDiscountVoucherCount = Number(inventoryMap.level_discount_card || 0);
  const discountedUpgradeCost = levelState.next
    ? levelState.next.upgradeCost > 0
      ? Math.max(1, Math.round(levelState.next.upgradeCost * 0.85))
      : 0
    : 0;

  return {
    enabled: cfg.enabled,
    todayBizDate: today,
    balance: Number(user.coin_balance || 0),
    earnedTotal: Number(user.coin_earned_total || 0),
    spentTotal: Number(user.coin_spent_total || 0),
    levelState: {
      ...levelState,
      discountedUpgradeCost,
      canUpgradeWithVoucher: Boolean(
        levelState.eligibleForNext &&
          levelState.next &&
          levelDiscountVoucherCount > 0 &&
          Number(user.coin_balance || 0) >= discountedUpgradeCost,
      ),
    },
    dailyCap: {
      used: todayCappedEarned,
      limit: effectiveDailyCapWithBonus,
      bonusToday: dailyCapBonus,
      remaining: Math.max(0, effectiveDailyCapWithBonus - todayCappedEarned),
    },
    activeBuffs: {
      interactBoostUntil: interactBoostActive ? interactBoostUntil : '',
      interactBoostActive,
      weeklyQuestBoostActive,
      weeklyQuestBoostWeek: currentIsoWeek,
      minesShieldCharges: Math.max(0, Number(user.mines_shield_charges || 0)),
      aiQuotaBonusToday:
        user.ai_quota_bonus_date === today ? Math.max(0, Number(user.ai_quota_bonus_amount || 0)) : 0,
    },
    checkin: {
      checkedInToday,
      checkedInYesterday,
      streak: effectiveStreak,
      todayReward: todayCheckinReward,
      boostRemaining: Math.max(0, Number(user.checkin_boost_remaining || 0)),
      critCharges: Math.max(0, Number(user.checkin_crit_charges || 0)),
      streakFreezeCharges: Math.max(0, Number(user.streak_freeze_charges || 0)),
      makeupVoucherCount: Number(inventoryMap.makeup_card || 0),
      canMakeupYesterday: !checkedInYesterday && makeupRemainingThisMonth > 0,
      makeupCost: nextMakeupCost,
      makeupBaseCost: cfg.sinks.makeupCheckinCost,
      freeMakeupsRemaining,
      makeupRemainingThisMonth,
      usedMakeupsMonth,
      totalMakeupsAllowed,
      strip: checkinStrip,
    },
    monthStats: {
      month: today.slice(0, 7),
      income: Number(monthAgg?.income || 0),
      expense: Number(monthAgg?.expense || 0),
      net: Number(monthAgg?.income || 0) - Number(monthAgg?.expense || 0),
      count: Number(monthAgg?.count || 0),
    },
    pricing: {
      bumpThread: computeDiscountedPrice(cfg.sinks.bumpThreadCost, levelState.itemDiscountPct),
      bumpThreadBase: cfg.sinks.bumpThreadCost,
      highlightThread: computeDiscountedPrice(cfg.sinks.highlightThreadCost, levelState.itemDiscountPct),
      highlightThreadBase: cfg.sinks.highlightThreadCost,
      makeupCheckin: nextMakeupCost,
      makeupCheckinBase: cfg.sinks.makeupCheckinCost,
      customSeal: user.custom_seal ? cfg.sinks.customSealRenameCost : cfg.sinks.customSealCost,
      customSealFirst: cfg.sinks.customSealCost,
      customSealRename: cfg.sinks.customSealRenameCost,
      redeemInviteQuota: (() => {
        const si = getShopItemConfig(cfg, 'invite_quota');
        const base = Number(si?.price ?? cfg.sinks.redeemInviteQuotaCost);
        return si?.discountable ? computeDiscountedPrice(base, levelState.itemDiscountPct) : base;
      })(),
      redeemCircleQuota: (() => {
        const si = getShopItemConfig(cfg, 'circle_quota');
        const base = Number(si?.price ?? cfg.sinks.redeemCircleQuotaCost);
        return si?.discountable ? computeDiscountedPrice(base, levelState.itemDiscountPct) : base;
      })(),
      changeUsername: cfg.sinks.changeUsernameCost,
      itemDiscountPct: levelState.itemDiscountPct,
    },
    benefits: {
      customSeal: user.custom_seal || '',
      customSealEnabled: Boolean(user.custom_seal_enabled),
      customSealEligible: levelState.customSealEligible,
      medalSlots: Math.max(3, Math.min(5, Number(user.medal_slots ?? 3))),
      inviteQuota:
        user.invite_quota !== null && user.invite_quota !== undefined ? Number(user.invite_quota) : defaultInviteQuota,
      inviteRedeemRemainingMonth: (() => {
        const lim = Math.max(0, Number(getShopItemConfig(cfg, 'invite_quota')?.monthlyLimit ?? cfg.sinks.redeemInviteQuotaMonthlyMax ?? 0));
        return lim > 0 ? Math.max(0, lim - usedInviteRedeemMonth) : null;
      })(),
      circleQuota:
        user.circle_quota !== null && user.circle_quota !== undefined ? Number(user.circle_quota) : defaultCircleQuota,
      circleRedeemRemainingMonth: (() => {
        const lim = Math.max(0, Number(getShopItemConfig(cfg, 'circle_quota')?.monthlyLimit ?? cfg.sinks.redeemCircleQuotaMonthlyMax ?? 0));
        return lim > 0 ? Math.max(0, lim - usedCircleRedeemMonth) : null;
      })(),
      username: user.username,
      nextUsernameChangeAt,
      avatarFrame: user.avatar_frame || '',
      checkinBoostRemaining: Math.max(0, Number(user.checkin_boost_remaining || 0)),
      checkinCritCharges: Math.max(0, Number(user.checkin_crit_charges || 0)),
      streakFreezeCharges: Math.max(0, Number(user.streak_freeze_charges || 0)),
      levelDiscountVoucherCount,
      shopCouponCount: Number(inventoryMap.shop_coupon_20 || 0),
      bumpResetVoucherCount: Number(inventoryMap.bump_cd_reset || 0),
    },
    inventory: inventoryMap,
    medalsSummary: {
      ownedCount: medalRows.length,
      equipped: equippedMedals,
    },
    config: getPublicEconomyConfig(cfg),
  };
}

function buildPeriodClause(period, todayBizDate) {
  if (period === 'month') {
    return { sql: 'l.biz_date LIKE ?', params: [`${todayBizDate.slice(0, 7)}-%`] };
  }
  if (period === '30d') {
    return { sql: 'l.biz_date >= ?', params: [shiftBizDate(todayBizDate, -29)] };
  }
  if (period === '7d') {
    return { sql: 'l.biz_date >= ?', params: [shiftBizDate(todayBizDate, -6)] };
  }
  return { sql: '1 = 1', params: [] };
}

function enrichLedgerRows(db, rows) {
  if (!rows.length) return [];

  // Batch-resolve target URLs for posts, threads, replies, comments cleanly
  const postIds = new Set();
  const threadIds = new Set();
  const replyIds = new Set();

  for (const r of rows) {
    const meta = safeJsonParse(r.meta_json, {});
    if (meta.linkUrl) continue;
    if (r.ref_type === 'post' && r.ref_id) postIds.add(r.ref_id);
    else if (r.ref_type === 'thread' && r.ref_id) threadIds.add(r.ref_id);
    else if (r.ref_type === 'reply' && r.ref_id) replyIds.add(r.ref_id);
    else if (r.ref_type === 'comment' && meta.postId) postIds.add(String(meta.postId));
  }

  const postMap = new Map();
  if (postIds.size > 0) {
    const ids = [...postIds];
    const pRows = db
      .prepare(`SELECT id, slug, title FROM posts WHERE id IN (${ids.map(() => '?').join(', ')})`)
      .all(...ids);
    for (const p of pRows) postMap.set(p.id, p);
  }

  const threadMap = new Map();
  if (threadIds.size > 0) {
    const ids = [...threadIds];
    const tRows = db
      .prepare(
        `SELECT t.id, t.title, c.slug AS circle_slug
         FROM circle_threads t JOIN circles c ON c.id = t.circle_id
         WHERE t.id IN (${ids.map(() => '?').join(', ')})`,
      )
      .all(...ids);
    for (const t of tRows) threadMap.set(t.id, t);
  }

  const replyMap = new Map();
  if (replyIds.size > 0) {
    const ids = [...replyIds];
    const rRows = db
      .prepare(
        `SELECT r.id, r.thread_id, t.title AS thread_title, c.slug AS circle_slug
         FROM circle_replies r
         JOIN circle_threads t ON t.id = r.thread_id
         JOIN circles c ON c.id = r.circle_id
         WHERE r.id IN (${ids.map(() => '?').join(', ')})`,
      )
      .all(...ids);
    for (const rep of rRows) replyMap.set(rep.id, rep);
  }

  return rows.map((r) => {
    const meta = safeJsonParse(r.meta_json, {});
    let refUrl = typeof meta.linkUrl === 'string' && meta.linkUrl ? meta.linkUrl : '';
    if (!refUrl) {
      if (r.ref_type === 'post' && postMap.has(r.ref_id)) {
        refUrl = `/posts/${encodeURIComponent(postMap.get(r.ref_id).slug)}`;
      } else if (r.ref_type === 'comment' && meta.postId && postMap.has(String(meta.postId))) {
        refUrl = `/posts/${encodeURIComponent(postMap.get(String(meta.postId)).slug)}#comment-${encodeURIComponent(r.ref_id)}`;
      } else if (r.ref_type === 'thread' && threadMap.has(r.ref_id)) {
        const t = threadMap.get(r.ref_id);
        refUrl = `/c/${encodeURIComponent(t.circle_slug)}/t/${encodeURIComponent(t.id)}`;
      } else if (r.ref_type === 'reply' && replyMap.has(r.ref_id)) {
        const rep = replyMap.get(r.ref_id);
        refUrl = `/c/${encodeURIComponent(rep.circle_slug)}/t/${encodeURIComponent(rep.thread_id)}#reply-${encodeURIComponent(rep.id)}`;
      } else if (r.ref_type === 'guestbook') {
        refUrl = '/guestbook';
      } else if (r.counterparty_uid) {
        refUrl = `/u/${r.counterparty_uid}`;
      }
    }

    return {
      id: r.id,
      userId: r.user_id,
      user: r.user_username
        ? {
            id: r.user_id,
            uid: r.user_uid ?? null,
            username: r.user_username,
            displayName: r.user_display_name || r.user_username,
          }
        : undefined,
      delta: Number(r.delta || 0),
      balanceAfter: Number(r.balance_after || 0),
      kind: r.kind,
      category: r.category,
      bizDate: r.biz_date,
      refType: r.ref_type,
      refId: r.ref_id,
      refUrl: refUrl || null,
      note: r.note,
      meta,
      createdAt: r.created_at,
      counterparty: r.counterparty_username
        ? {
            uid: r.counterparty_uid ?? null,
            username: r.counterparty_username,
            displayName: r.counterparty_display_name || r.counterparty_username,
          }
        : null,
    };
  });
}

/**
 * Paginated user ledger with period / flow / category filters + period summary.
 */
export function queryUserLedger(
  db,
  userId,
  {
    period = 'month',
    flow = 'all',
    category = 'all',
    limit = 25,
    offset = 0,
    lang = 'en',
    siteUrl = 'https://example.com',
    nowDate = new Date(),
  } = {},
) {
  const cfg = getEconomySettings(db);
  const today = getBizDate(nowDate, cfg.timezone);
  const conds = ['l.user_id = ?'];
  const params = [userId];

  const p = buildPeriodClause(period, today);
  conds.push(p.sql);
  params.push(...p.params);

  if (flow === 'in') conds.push('l.delta > 0');
  else if (flow === 'out') conds.push('l.delta < 0');

  if (category && category !== 'all' && ECONOMY_CATEGORIES.has(category)) {
    conds.push('l.category = ?');
    params.push(category);
  }

  const whereSql = conds.join(' AND ');
  const safeLimit = Math.max(1, Math.min(100, Number(limit || 25)));
  const safeOffset = Math.max(0, Number(offset || 0));

  const rows = db
    .prepare(
      `SELECT l.*,
              cp.uid AS counterparty_uid, cp.username AS counterparty_username, cp.display_name AS counterparty_display_name
       FROM coin_ledger l
       LEFT JOIN users cp ON cp.id = l.counterparty_id
       WHERE ${whereSql}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, safeLimit + 1, safeOffset);

  const hasMore = rows.length > safeLimit;
  const slice = rows.slice(0, safeLimit);

  const summary = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN l.delta > 0 THEN l.delta ELSE 0 END), 0) AS income,
              COALESCE(SUM(CASE WHEN l.delta < 0 THEN ABS(l.delta) ELSE 0 END), 0) AS expense
       FROM coin_ledger l
       WHERE ${whereSql}`,
    )
    .get(...params);

  const income = Number(summary?.income || 0);
  const expense = Number(summary?.expense || 0);
  const displayOpts = {
    lang,
    timezone: cfg.timezone,
    symbol: cfg.currencySymbol || 'SS',
    siteUrl,
  };

  return {
    items: enrichLedgerRows(db, slice).map((item) => {
      const disp = formatLedgerItemDisplay(item, displayOpts);
      return {
        ...item,
        displayTime: disp.displayTime,
        displayKind: disp.displayKind,
        displayCategory: disp.displayCategory,
        displayNote: disp.displayNote,
      };
    }),
    total: Number(summary?.total || 0),
    hasMore,
    summary: {
      income,
      expense,
      net: income - expense,
      count: Number(summary?.total || 0),
    },
  };
}

/**
 * Export user's filtered coin ledger as UTF-8 BOM CSV (max 5000 rows),
 * localized across all 10 site languages and aligned with the webpage table view.
 */
export function exportUserLedgerCsv(
  db,
  userId,
  {
    period = 'all',
    flow = 'all',
    category = 'all',
    lang = 'en',
    siteUrl = 'https://example.com',
    nowDate = new Date(),
  } = {},
) {
  const cfg = getEconomySettings(db);
  const today = getBizDate(nowDate, cfg.timezone);
  const conds = ['l.user_id = ?'];
  const params = [userId];

  const p = buildPeriodClause(period, today);
  conds.push(p.sql);
  params.push(...p.params);
  if (flow === 'in') conds.push('l.delta > 0');
  else if (flow === 'out') conds.push('l.delta < 0');
  if (category && category !== 'all' && ECONOMY_CATEGORIES.has(category)) {
    conds.push('l.category = ?');
    params.push(category);
  }

  const rows = db
    .prepare(
      `SELECT l.*,
              cp.uid AS counterparty_uid, cp.username AS counterparty_username, cp.display_name AS counterparty_display_name
       FROM coin_ledger l
       LEFT JOIN users cp ON cp.id = l.counterparty_id
       WHERE ${conds.join(' AND ')}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT 5000`,
    )
    .all(...params);

  const symbol = cfg.currencySymbol || 'SS';
  const displayOpts = { lang, timezone: cfg.timezone, symbol, siteUrl };
  const enriched = enrichLedgerRows(db, rows);
  const header = getPersonalLedgerCsvHeaders(lang, symbol);
  const lines = [header.map((h) => escapeCsvCell(h)).join(',')];
  for (const item of enriched) {
    const disp = formatLedgerItemDisplay(item, displayOpts);
    lines.push(
      [
        escapeCsvCell(disp.displayTime),
        escapeCsvCell(disp.displayKind),
        escapeCsvCell(disp.displayNote),
        escapeCsvCell(item.delta, { numeric: true }),
        escapeCsvCell(item.balanceAfter, { numeric: true }),
        escapeCsvCell(disp.displayCategory),
        escapeCsvCell(disp.counterpartyLabel),
        escapeCsvCell(disp.absRefUrl),
      ].join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/**
 * Admin global economy overview: circulation, 14d inflow/outflow trend, top holders & kind breakdown.
 */
export function getAdminEconomyOverview(db, { nowDate = new Date() } = {}) {
  const cfg = getEconomySettings(db);
  const today = getBizDate(nowDate, cfg.timezone);
  const start14d = shiftBizDate(today, -13);
  const start7d = shiftBizDate(today, -6);

  const userTotals = db
    .prepare(
      `SELECT COALESCE(SUM(coin_balance), 0) AS totalBalance,
              COALESCE(SUM(coin_earned_total), 0) AS totalEarned,
              COALESCE(SUM(coin_spent_total), 0) AS totalSpent,
              SUM(CASE WHEN coin_balance > 0 THEN 1 ELSE 0 END) AS holdersCount
       FROM users
       WHERE COALESCE(is_ai, 0) = 0`,
    )
    .get();

  const todayStats = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS minted,
              COALESCE(SUM(CASE WHEN delta < 0 THEN ABS(delta) ELSE 0 END), 0) AS spent,
              COUNT(*) AS txCount
       FROM coin_ledger WHERE biz_date = ?`,
    )
    .get(today);

  const checkinsToday = Number(
    db.prepare('SELECT COUNT(*) AS c FROM coin_checkins WHERE checkin_date = ?').get(today)?.c || 0,
  );
  const activeUsers7d = Number(
    db.prepare('SELECT COUNT(DISTINCT user_id) AS c FROM coin_ledger WHERE biz_date >= ?').get(start7d)?.c || 0,
  );

  const trendRows = db
    .prepare(
      `SELECT biz_date,
              COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS inflow,
              COALESCE(SUM(CASE WHEN delta < 0 THEN ABS(delta) ELSE 0 END), 0) AS outflow,
              COUNT(*) AS txCount
       FROM coin_ledger
       WHERE biz_date >= ? AND biz_date <= ?
       GROUP BY biz_date
       ORDER BY biz_date ASC`,
    )
    .all(start14d, today);
  const trendMap = new Map(trendRows.map((r) => [r.biz_date, r]));
  const trend14d = [];
  for (let i = -13; i <= 0; i++) {
    const d = shiftBizDate(today, i);
    const row = trendMap.get(d);
    trend14d.push({
      date: d,
      inflow: Number(row?.inflow || 0),
      outflow: Number(row?.outflow || 0),
      txCount: Number(row?.txCount || 0),
    });
  }

  const kindBreakdown = db
    .prepare(
      `SELECT kind, category, COUNT(*) AS count,
              COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS totalIn,
              COALESCE(SUM(CASE WHEN delta < 0 THEN ABS(delta) ELSE 0 END), 0) AS totalOut
       FROM coin_ledger
       WHERE biz_date >= ?
       GROUP BY kind, category
       ORDER BY (totalIn + totalOut) DESC`,
    )
    .all(shiftBizDate(today, -29));

  const topUsers = db
    .prepare(
      `SELECT id, uid, username, display_name, avatar_url, avatar_frame, email,
              coin_balance, coin_earned_total, coin_spent_total, coin_level, custom_seal, custom_seal_enabled
       FROM users
       WHERE status = 'active' AND COALESCE(is_ai, 0) = 0
       ORDER BY coin_balance DESC, coin_earned_total DESC
       LIMIT 15`,
    )
    .all();

  const levelDist = db
    .prepare(
      `SELECT coin_level AS level, COUNT(*) AS count
       FROM users WHERE status = 'active' AND COALESCE(is_ai, 0) = 0
       GROUP BY coin_level ORDER BY coin_level ASC`,
    )
    .all();

  const channelAgg = db
    .prepare(
      `SELECT category,
              COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS totalIn,
              COALESCE(SUM(CASE WHEN delta < 0 THEN ABS(delta) ELSE 0 END), 0) AS totalOut,
              COUNT(*) AS txCount
       FROM coin_ledger
       GROUP BY category`,
    )
    .all();

  const ecosystemStats = {
    medalsOwnedTotal: Number(db.prepare('SELECT COUNT(*) AS c FROM user_medals').get()?.c || 0),
    inventoryItemsTotal: Number(db.prepare('SELECT COALESCE(SUM(quantity), 0) AS c FROM user_inventory').get()?.c || 0),
    uidsForSaleCount: Number(
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM uid_reservations r
           WHERE r.enabled = 1 AND r.action = 'reserve' AND r.kind = 'exact' AND r.for_sale = 1 AND r.coin_price > 0
             AND NOT EXISTS (SELECT 1 FROM users u WHERE u.uid = r.uid_start)`,
        )
        .get()?.c || 0,
    ),
    uidsSoldCount: Number(
      db.prepare("SELECT COUNT(*) AS c FROM coin_ledger WHERE kind = 'uid_purchase'").get()?.c || 0,
    ),
    gamesPlayedTotal: Number(db.prepare('SELECT COUNT(*) AS c FROM economy_game_sessions').get()?.c || 0),
    gamesTotalBet: Number(
      db.prepare('SELECT COALESCE(SUM(bet_amount), 0) AS c FROM economy_game_sessions').get()?.c || 0,
    ),
    gamesTotalPayout: Number(
      db.prepare('SELECT COALESCE(SUM(payout_amount), 0) AS c FROM economy_game_sessions').get()?.c || 0,
    ),
  };

  return {
    enabled: cfg.enabled,
    todayBizDate: today,
    totals: {
      circulatingBalance: Number(userTotals?.totalBalance || 0),
      totalEarnedAllTime: Number(userTotals?.totalEarned || 0),
      totalSpentAllTime: Number(userTotals?.totalSpent || 0),
      holdersCount: Number(userTotals?.holdersCount || 0),
      todayMinted: Number(todayStats?.minted || 0),
      todaySpent: Number(todayStats?.spent || 0),
      todayTxCount: Number(todayStats?.txCount || 0),
      checkinsToday,
      activeUsers7d,
    },
    ecosystemStats,
    channelBreakdown: channelAgg.map((c) => ({
      category: c.category,
      totalIn: Number(c.totalIn || 0),
      totalOut: Number(c.totalOut || 0),
      txCount: Number(c.txCount || 0),
    })),
    trend14d,
    kindBreakdown: kindBreakdown.map((k) => ({
      kind: k.kind,
      category: k.category,
      count: Number(k.count || 0),
      totalIn: Number(k.totalIn || 0),
      totalOut: Number(k.totalOut || 0),
    })),
    levelDistribution: levelDist.map((l) => ({ level: Number(l.level || 1), count: Number(l.count || 0) })),
    topUsers: topUsers.map((u) => {
      const lv = resolveUserLevelState(
        { coinLevel: u.coin_level, coinEarnedTotal: u.coin_earned_total, coinBalance: u.coin_balance },
        cfg,
      );
      return {
        id: u.id,
        uid: u.uid ?? null,
        username: u.username,
        displayName: u.display_name || u.username,
        avatarUrl: u.avatar_url || gravatarAvatarUrl(u.email) || '',
        avatarFrame: u.avatar_frame || '',
        balance: Number(u.coin_balance || 0),
        earnedTotal: Number(u.coin_earned_total || 0),
        spentTotal: Number(u.coin_spent_total || 0),
        level: lv.level,
        levelNameZh: lv.current.nameZh,
        levelNameEn: lv.current.nameEn,
        levelBadgeTone: lv.current.badgeTone,
        customSeal: u.custom_seal_enabled && u.custom_seal ? u.custom_seal : '',
      };
    }),
    config: cfg,
  };
}

/**
 * Admin global ledger search & audit.
 */
export function queryAdminLedger(
  db,
  {
    q = '',
    kind = 'all',
    category = 'all',
    flow = 'all',
    userId = '',
    limit = 30,
    offset = 0,
    maxLimit = 100,
    lang = 'zh',
    siteUrl = 'https://example.com',
  } = {},
) {
  const cfg = getEconomySettings(db);
  const conds = ['1 = 1'];
  const params = [];

  if (userId && userId.trim()) {
    conds.push('l.user_id = ?');
    params.push(userId.trim());
  }
  if (kind && kind !== 'all') {
    conds.push('l.kind = ?');
    params.push(kind);
  }
  if (category && category !== 'all' && ECONOMY_CATEGORIES.has(category)) {
    conds.push('l.category = ?');
    params.push(category);
  }
  if (flow === 'in') conds.push('l.delta > 0');
  else if (flow === 'out') conds.push('l.delta < 0');

  if (q && q.trim()) {
    const like = `%${escapeLike(q.trim())}%`;
    conds.push(
      "(u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\' OR CAST(u.uid AS TEXT) = ? OR l.note LIKE ? ESCAPE '\\' OR l.ref_id LIKE ? ESCAPE '\\')",
    );
    params.push(like, like, q.trim(), like, like);
  }

  const whereSql = conds.join(' AND ');
  const cap = Math.max(1, Math.min(5000, Number(maxLimit || 100)));
  const safeLimit = Math.max(1, Math.min(cap, Number(limit || 30)));
  const safeOffset = Math.max(0, Number(offset || 0));

  const rows = db
    .prepare(
      `SELECT l.*,
              u.uid AS user_uid, u.username AS user_username, u.display_name AS user_display_name,
              cp.uid AS counterparty_uid, cp.username AS counterparty_username, cp.display_name AS counterparty_display_name
       FROM coin_ledger l
       LEFT JOIN users u ON u.id = l.user_id
       LEFT JOIN users cp ON cp.id = l.counterparty_id
       WHERE ${whereSql}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, safeLimit + 1, safeOffset);

  const hasMore = rows.length > safeLimit;
  const total = Number(
    db
      .prepare(`SELECT COUNT(*) AS c FROM coin_ledger l LEFT JOIN users u ON u.id = l.user_id WHERE ${whereSql}`)
      .get(...params)?.c || 0,
  );

  const displayOpts = {
    lang,
    timezone: cfg.timezone,
    symbol: cfg.currencySymbol || 'SS',
    siteUrl,
  };

  return {
    items: enrichLedgerRows(db, rows.slice(0, safeLimit)).map((item) => {
      const disp = formatLedgerItemDisplay(item, displayOpts);
      return {
        ...item,
        displayTime: disp.displayTime,
        displayKind: disp.displayKind,
        displayCategory: disp.displayCategory,
        displayNote: disp.displayNote,
      };
    }),
    total,
    hasMore,
  };
}

/**
 * Admin global ledger CSV export (up to 5000 rows), localized across all 10 site languages.
 */
export function exportAdminLedgerCsv(
  db,
  { q = '', kind = 'all', category = 'all', flow = 'all', userId = '', lang = 'zh', siteUrl = 'https://example.com' } = {},
) {
  const cfg = getEconomySettings(db);
  const symbol = cfg.currencySymbol || 'SS';
  const data = queryAdminLedger(db, {
    q,
    kind,
    category,
    flow,
    userId,
    limit: 5000,
    offset: 0,
    maxLimit: 5000,
    lang,
    siteUrl,
  });
  const displayOpts = { lang, timezone: cfg.timezone, symbol, siteUrl };
  const header = getAdminLedgerCsvHeaders(lang, symbol);
  const lines = [header.map((h) => escapeCsvCell(h)).join(',')];
  for (const item of data.items || []) {
    const disp = formatLedgerItemDisplay(item, displayOpts);
    const userDisplay = item.user
      ? `${item.user.displayName || item.user.username}${item.user.uid ? ` (#${item.user.uid})` : ''}`
      : item.userId.slice(0, 8);
    lines.push(
      [
        escapeCsvCell(disp.displayTime),
        escapeCsvCell(userDisplay),
        escapeCsvCell(disp.displayKind),
        escapeCsvCell(disp.displayNote),
        escapeCsvCell(item.delta, { numeric: true }),
        escapeCsvCell(item.balanceAfter, { numeric: true }),
        escapeCsvCell(disp.displayCategory),
        escapeCsvCell(item.user?.username || ''),
        item.user?.uid !== null && item.user?.uid !== undefined
          ? escapeCsvCell(item.user.uid, { numeric: true })
          : '',
        escapeCsvCell(disp.absRefUrl),
      ].join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/**
 * Weekly Monday economy digest email runner.
 * Only sends to verified users who opted into email_economy_digest = 1 AND had > 0 transactions in the past 7 days.
 */
export function runWeeklyEconomyDigests(db, notify, { force = false, nowDate = new Date() } = {}) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.notifications.emailWeeklyDigestEnabled) {
    return { sent: 0, skippedEmpty: 0, reason: 'disabled' };
  }
  if (!notify?.sendEconomyWeeklyDigestEmail) {
    return { sent: 0, skippedEmpty: 0, reason: 'no_notify' };
  }

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const today = getBizDate(nowIso, cfg.timezone);
  if (!force && getIsoWeekday(today) !== 1) {
    return { sent: 0, skippedEmpty: 0, reason: 'not_monday' };
  }

  const currentWeekKey = getIsoWeekKey(today);
  const startDate = shiftBizDate(today, -7);
  const endDate = shiftBizDate(today, -1);
  const weekLabel = `${startDate} ~ ${endDate}`;

  const candidates = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.email, u.email_verified_at,
              u.coin_balance, u.coin_earned_total, u.coin_level
       FROM users u
       JOIN user_notification_prefs p ON p.user_id = u.id
       WHERE u.status = 'active'
         AND COALESCE(u.is_ai, 0) = 0
         AND u.email != ''
         AND u.email_verified_at IS NOT NULL
         AND p.email_economy_digest = 1
         AND COALESCE(p.last_economy_digest_week, '') != ?`,
    )
    .all(currentWeekKey);

  let sent = 0;
  let skippedEmpty = 0;

  const aggStmt = db.prepare(
    `SELECT COUNT(*) AS txCount,
            COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS income,
            COALESCE(SUM(CASE WHEN delta < 0 THEN ABS(delta) ELSE 0 END), 0) AS expense
     FROM coin_ledger
     WHERE user_id = ? AND biz_date >= ? AND biz_date <= ?`,
  );
  const markWeekStmt = db.prepare(
    'UPDATE user_notification_prefs SET last_economy_digest_week = ?, updated_at = ? WHERE user_id = ?',
  );

  for (const u of candidates) {
    const agg = aggStmt.get(u.id, startDate, endDate);
    const txCount = Number(agg?.txCount || 0);
    if (txCount === 0) {
      skippedEmpty += 1;
      markWeekStmt.run(currentWeekKey, nowIso, u.id);
      continue;
    }

    const income = Number(agg?.income || 0);
    const expense = Number(agg?.expense || 0);
    const net = income - expense;
    const lv = resolveUserLevelState(
      { coinLevel: u.coin_level, coinEarnedTotal: u.coin_earned_total, coinBalance: u.coin_balance },
      cfg,
    );
    const nextProgressText = lv.next
      ? lv.eligibleForNext
        ? `已达晋阶 LV.${lv.next.level} ${lv.next.nameZh} 修为门槛，可前往钱包铸印晋阶`
        : `距 LV.${lv.next.level} ${lv.next.nameZh} 还差 ${lv.earnedNeededForNext} 累计${cfg.currencyNameZh}`
      : '已臻至最高境界';

    const ok = notify.sendEconomyWeeklyDigestEmail({
      recipient: u,
      weekLabel,
      income,
      expense,
      net,
      txCount,
      balance: Number(u.coin_balance || 0),
      levelLabel: `LV.${lv.level} ${lv.current.nameZh}`,
      nextProgressText,
      currencyNameZh: cfg.currencyNameZh,
      currencySymbol: cfg.currencySymbol,
    });
    if (ok) {
      sent += 1;
      markWeekStmt.run(currentWeekKey, nowIso, u.id);
    }
  }

  return { sent, skippedEmpty, weekKey: currentWeekKey };
}
