import { randomInt, randomUUID } from 'node:crypto';
import { STAFF_ROLES } from './auth.mjs';
import { dispatchEconomyNotification } from './circles-notify.mjs';
import {
  BUILTIN_MEDAL_KEYS,
  COSMETIC_SHOP_KINDS,
  MEDAL_AUTO_RULES,
  MEDAL_ICON_KEYS,
  STYLE_BUNDLE_DEFS,
  VALID_CARD_THEME_KEYS,
  VALID_FLOOR_STYLE_KEYS,
  VALID_FRAME_KEYS,
  VALID_NAME_STYLE_KEYS,
  VALID_SEAL_STYLE_KEYS,
  computeDiscountedPrice,
  getBizDate,
  getIsoWeekKey,
  getMedalConfig,
  getMedalRuleOperator,
  getShopItemConfig,
  isMedalRuleSatisfied,
  resolveUserLevelState,
} from './economy-config.mjs';
import {
  addInventoryQtyTx,
  applyLedgerDelta,
  consumeInventoryQtyTx,
  getEconomySettings,
  getUserInventoryMap,
  performMakeupCheckin,
  registerAchievementMedalHook,
  withEconomyTx,
} from './economy.mjs';
import { ApiError, gravatarAvatarUrl, writeAuditLog } from './http-utils.mjs';
import { getRegistrationPolicyFlags, getSiteSettings } from './settings.mjs';
import {
  classifyUidVanity,
  evaluateUid,
  invalidateUidCache,
  matchBuiltinRule,
  matchUidTemplate,
  parsePositiveUid,
  sampleTemplateMatches,
  validateUidTemplate,
} from './uid.mjs';

/* ── 1. Shop & Bag (Inventory / Frames / Identity Cosmetics / Vouchers) ─────── */

const COSMETIC_SLOT_META = {
  name_style: {
    column: 'name_style',
    validSet: VALID_NAME_STYLE_KEYS,
    field: 'nameStyle',
    labelZh: '昵称配色',
  },
  card_theme: {
    column: 'card_theme',
    validSet: VALID_CARD_THEME_KEYS,
    field: 'cardTheme',
    labelZh: '名片皮肤',
  },
  seal_style: {
    column: 'seal_style',
    validSet: VALID_SEAL_STYLE_KEYS,
    field: 'sealStyle',
    labelZh: '方印材质',
  },
  floor_style: {
    column: 'floor_style',
    validSet: VALID_FLOOR_STYLE_KEYS,
    field: 'floorStyle',
    labelZh: '楼层边线',
  },
};

function getUserMedalSlotCap(db, userId) {
  if (!userId) return 3;
  const row = db.prepare('SELECT medal_slots FROM users WHERE id = ?').get(userId);
  return Math.max(3, Math.min(5, Number(row?.medal_slots ?? 3)));
}

export function getShopCatalogForUser(db, userId = null, { nowDate = new Date() } = {}) {
  const cfg = getEconomySettings(db);
  const siteSettings = getSiteSettings(db);
  const circleCfg = siteSettings.circles || {};
  const regFlags = getRegistrationPolicyFlags(circleCfg);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const today = getBizDate(nowIso, cfg.timezone);
  const monthPrefix = `${today.slice(0, 7)}-%`;

  let discountPct = 0;
  let inventoryMap = {};
  let avatarFrame = '';
  let nameStyle = '';
  let cardTheme = '';
  let sealStyle = '';
  let floorStyle = '';
  let medalSlots = 3;
  let aiQuotaBonusToday = 0;
  let customSeal = '';
  let customSealEnabled = false;
  let checkinBoostRemaining = 0;
  let checkinCritCharges = 0;
  let streakFreezeCharges = 0;
  let interactBoostUntil = '';
  let interactBoostActive = false;
  let weeklyQuestBoostActive = false;
  let minesShieldCharges = 0;
  let viewerRole = null;
  let inviteQuotaMeta = null;
  let circleQuotaMeta = null;
  const monthUsage = new Map();
  const currentIsoWeek = getIsoWeekKey(today);

  if (userId) {
    const user = db
      .prepare(
        `SELECT role, coin_balance, coin_earned_total, coin_level, avatar_frame,
                name_style, card_theme, seal_style, floor_style, medal_slots,
                ai_quota_bonus_date, ai_quota_bonus_amount, custom_seal,
                custom_seal_enabled, checkin_boost_remaining, checkin_crit_charges, streak_freeze_charges,
                interact_boost_until, weekly_quest_boost_week, mines_shield_charges,
                invite_quota, circle_quota
         FROM users WHERE id = ?`,
      )
      .get(userId);
    if (user) {
      const lv = resolveUserLevelState(
        { coinLevel: user.coin_level, coinEarnedTotal: user.coin_earned_total, coinBalance: user.coin_balance },
        cfg,
      );
      viewerRole = user.role;
      discountPct = lv.itemDiscountPct;
      avatarFrame = user.avatar_frame || '';
      nameStyle = user.name_style || '';
      cardTheme = user.card_theme || '';
      sealStyle = user.seal_style || '';
      floorStyle = user.floor_style || '';
      medalSlots = Math.max(3, Math.min(5, Number(user.medal_slots ?? 3)));
      aiQuotaBonusToday =
        user.ai_quota_bonus_date === today ? Math.max(0, Number(user.ai_quota_bonus_amount || 0)) : 0;
      customSeal = user.custom_seal || '';
      customSealEnabled = Boolean(user.custom_seal_enabled);
      checkinBoostRemaining = Math.max(0, Number(user.checkin_boost_remaining || 0));
      checkinCritCharges = Math.max(0, Number(user.checkin_crit_charges || 0));
      streakFreezeCharges = Math.max(0, Number(user.streak_freeze_charges || 0));
      const rawInteractUntil = String(user.interact_boost_until || '');
      const interactMs = rawInteractUntil ? Date.parse(rawInteractUntil) : 0;
      interactBoostActive = Number.isFinite(interactMs) && interactMs > Date.parse(nowIso);
      interactBoostUntil = interactBoostActive ? rawInteractUntil : '';
      weeklyQuestBoostActive = Boolean(user.weekly_quest_boost_week && user.weekly_quest_boost_week === currentIsoWeek);
      minesShieldCharges = Math.max(0, Number(user.mines_shield_charges || 0));

      const isInviteUnlimited = user.role === 'admin';
      const defaultInviteQuota = Number.isInteger(circleCfg.defaultMemberInviteQuota)
        ? circleCfg.defaultMemberInviteQuota
        : 5;
      const totalInviteQuota = isInviteUnlimited
        ? null
        : user.invite_quota !== null && user.invite_quota !== undefined
          ? Number(user.invite_quota)
          : defaultInviteQuota;
      const scopeFilter = isInviteUnlimited ? '' : " AND issuer_scope = 'member'";
      const invAgg = db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) THEN max_uses ELSE uses_count END), 0) AS committed
           FROM auth_reg_invites WHERE created_by = ?${scopeFilter}`,
        )
        .get(nowIso, userId);
      const committedInvites = Number(invAgg?.committed || 0);
      inviteQuotaMeta = {
        unlimited: isInviteUnlimited,
        total: totalInviteQuota,
        used: committedInvites,
        remaining: isInviteUnlimited ? null : Math.max(0, totalInviteQuota - committedInvites),
      };

      const isCircleUnlimited = STAFF_ROLES.includes(user.role);
      const defaultCircleQuota = Number.isInteger(circleCfg.defaultCircleQuota)
        ? circleCfg.defaultCircleQuota
        : 1;
      const totalCircleQuota = isCircleUnlimited
        ? null
        : user.circle_quota !== null && user.circle_quota !== undefined
          ? Number(user.circle_quota)
          : defaultCircleQuota;
      const ownedCircles = Number(
        db
          .prepare("SELECT COUNT(*) AS c FROM circles WHERE creator_id = ? AND status != 'archived'")
          .get(userId)?.c || 0,
      );
      circleQuotaMeta = {
        unlimited: isCircleUnlimited,
        total: totalCircleQuota,
        used: ownedCircles,
        remaining: isCircleUnlimited ? null : Math.max(0, totalCircleQuota - ownedCircles),
      };
    }
    inventoryMap = getUserInventoryMap(db, userId);

    const monthRows = db
      .prepare(
        `SELECT ref_id, COUNT(*) AS cnt, COALESCE(SUM(CAST(json_extract(meta_json, '$.quantity') AS INTEGER)), COUNT(*)) AS qty
         FROM coin_ledger
         WHERE user_id = ? AND kind IN ('shop_purchase', 'redeem_invite_quota', 'redeem_circle_quota') AND biz_date LIKE ?
         GROUP BY ref_id`,
      )
      .all(userId, monthPrefix);
    for (const r of monthRows) {
      monthUsage.set(r.ref_id, Number(r.qty || r.cnt || 0));
    }
  }

  // Sales count per item for popularity context
  const salesRows = db
    .prepare(
      `SELECT ref_id, COUNT(*) AS salesCount
       FROM coin_ledger
       WHERE kind IN ('shop_purchase', 'frame_purchase', 'cosmetic_purchase', 'custom_seal', 'redeem_invite_quota', 'redeem_circle_quota', 'redeem_medal_slot', 'change_username')
       GROUP BY ref_id`,
    )
    .all();
  const salesMap = new Map(salesRows.map((r) => [r.ref_id, Number(r.salesCount || 0)]));

  const items = cfg.shopItems
    .filter((item) => item.enabled)
    .map((item) => {
      const effectivePrice = item.discountable ? computeDiscountedPrice(item.price, discountPct) : item.price;
      const ownedQty = Number(inventoryMap[item.key] || 0);
      const usedThisMonth = Number(monthUsage.get(item.key) || 0);

      let unavailableReason = null;
      let quotaMeta = null;
      if (item.key === 'invite_quota' || item.key === 'invite_quota_pack_3') {
        quotaMeta = inviteQuotaMeta;
        if (regFlags.isClosed || !regFlags.allowsMemberInvite) {
          unavailableReason = 'invite_quota_policy_disabled';
        } else if (viewerRole === 'admin') {
          unavailableReason = 'quota_already_unlimited';
        }
      } else if (item.key === 'circle_quota') {
        quotaMeta = circleQuotaMeta;
        if (circleCfg.enabled === false) {
          unavailableReason = 'circles_disabled';
        } else if ((circleCfg.creationPolicy || 'staff_only') === 'staff_only') {
          unavailableReason = 'circle_quota_policy_disabled';
        } else if (viewerRole && STAFF_ROLES.includes(viewerRole)) {
          unavailableReason = 'quota_already_unlimited';
        }
      } else if (item.key === 'medal_slot_plus_1') {
        quotaMeta = {
          unlimited: false,
          total: medalSlots,
          used: medalSlots,
          remaining: Math.max(0, 5 - medalSlots),
        };
        if (medalSlots >= 5) {
          unavailableReason = 'medal_slots_max_reached';
        }
      } else if (item.kind === 'frame' && item.exclusiveRule && ownedQty <= 0) {
        unavailableReason =
          item.exclusiveRule === 'onboarding_graduate'
            ? 'onboarding_frame_exclusive'
            : 'founding_frame_exclusive';
      }

      const isPermanentCosmetic = item.kind === 'frame' || COSMETIC_SHOP_KINDS.has(item.kind);
      const isEquipped =
        item.kind === 'frame'
          ? avatarFrame === item.key
          : item.kind === 'name_style'
            ? nameStyle === item.key
            : item.kind === 'card_theme'
              ? cardTheme === item.key
              : item.kind === 'seal_style'
                ? sealStyle === item.key
                : item.kind === 'floor_style'
                  ? floorStyle === item.key
                  : false;

      return {
        ...item,
        effectivePrice,
        discountPct: item.discountable ? discountPct : 0,
        ownedQty,
        owned: isPermanentCosmetic
          ? ownedQty > 0
          : item.key === 'custom_seal'
            ? Boolean(customSeal)
            : item.key === 'medal_slot_plus_1'
              ? medalSlots >= 5
              : ownedQty > 0,
        equipped: isEquipped,
        usedThisMonth,
        remainingThisMonth: item.monthlyLimit > 0 ? Math.max(0, item.monthlyLimit - usedThisMonth) : null,
        salesCount: salesMap.get(item.key) || 0,
        unavailableReason,
        quotaMeta,
      };
    });

  return {
    enabled: cfg.enabled,
    discountPct,
    avatarFrame,
    nameStyle,
    cardTheme,
    sealStyle,
    floorStyle,
    medalSlots,
    aiQuotaBonusToday,
    customSeal,
    customSealEnabled,
    checkinBoostRemaining,
    checkinCritCharges,
    streakFreezeCharges,
    interactBoostUntil,
    interactBoostActive,
    weeklyQuestBoostActive,
    minesShieldCharges,
    shopCouponCount: Number(inventoryMap.shop_coupon_20 || 0),
    inventory: inventoryMap,
    items,
  };
}

export function buyShopItem(db, { userId, itemKey, quantity = 1, useCoupon = false, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');

  const item = getShopItemConfig(cfg, itemKey);
  if (!item || !item.enabled) throw new ApiError(404, 'shop_item_not_found');
  if (item.kind === 'privilege') {
    throw new ApiError(400, 'use_redeem_endpoint');
  }
  if (item.kind === 'frame' && item.exclusiveRule) {
    throw new ApiError(
      403,
      item.exclusiveRule === 'onboarding_graduate'
        ? 'onboarding_frame_exclusive'
        : 'founding_frame_exclusive',
    );
  }

  const isCosmetic = COSMETIC_SHOP_KINDS.has(item.kind);
  const isPermanentSingle = item.kind === 'frame' || isCosmetic;
  const qty = isPermanentSingle ? 1 : Math.max(1, Math.min(10, Math.round(Number(quantity || 1))));
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);
  const monthPrefix = `${bizDate.slice(0, 7)}-%`;

  return withEconomyTx(db, () => {
    const user = db
      .prepare(
        "SELECT id, status, coin_balance, coin_earned_total, coin_level, avatar_frame, name_style, card_theme, seal_style, floor_style FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    if (isPermanentSingle) {
      const existing = db
        .prepare('SELECT quantity FROM user_inventory WHERE user_id = ? AND item_key = ?')
        .get(userId, item.key);
      if (Number(existing?.quantity || 0) > 0) {
        throw new ApiError(409, 'item_already_owned');
      }
    }

    if (item.monthlyLimit > 0) {
      const row = db
        .prepare(
          `SELECT COALESCE(SUM(CAST(json_extract(meta_json, '$.quantity') AS INTEGER)), 0) AS qty
           FROM coin_ledger
           WHERE user_id = ? AND kind = 'shop_purchase' AND ref_id = ? AND biz_date LIKE ?`,
        )
        .get(userId, item.key, monthPrefix);
      const used = Number(row?.qty || 0);
      if (used + qty > item.monthlyLimit) {
        throw new ApiError(400, 'monthly_limit_reached', {
          used,
          limit: item.monthlyLimit,
        });
      }
    }

    const levelState = resolveUserLevelState(
      { coinLevel: user.coin_level, coinEarnedTotal: user.coin_earned_total, coinBalance: user.coin_balance },
      cfg,
    );
    const unitPrice = item.discountable
      ? computeDiscountedPrice(item.price, levelState.itemDiscountPct)
      : item.price;
    const subtotalCost = unitPrice * qty;
    let totalCost = subtotalCost;
    let couponUsed = null;
    let couponSaved = 0;

    if (useCoupon) {
      if (!item.discountable || item.key === 'shop_coupon_20' || subtotalCost <= 1) {
        throw new ApiError(400, 'coupon_not_applicable');
      }
      if (!consumeInventoryQtyTx(db, userId, 'shop_coupon_20', 1, nowIso)) {
        throw new ApiError(400, 'coupon_not_owned');
      }
      couponSaved = Math.min(150, Math.floor(subtotalCost * 0.2));
      totalCost = Math.max(1, subtotalCost - couponSaved);
      couponUsed = 'shop_coupon_20';
    }

    let balanceAfter = Number(user.coin_balance || 0);
    if (totalCost > 0) {
      const slotMeta = COSMETIC_SLOT_META[item.kind];
      const baseNote =
        item.kind === 'frame'
          ? `购置永久头像标框「${item.nameZh}」`
          : slotMeta
            ? `购置永久${slotMeta.labelZh}「${item.nameZh}」`
            : `山石市集购入「${item.nameZh}」×${qty}`;
      const spend = applyLedgerDelta(db, {
        userId,
        delta: -totalCost,
        kind: item.kind === 'frame' ? 'frame_purchase' : isCosmetic ? 'cosmetic_purchase' : 'shop_purchase',
        category: 'market_shop',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'shop_item',
        refId: item.key,
        note: couponUsed ? `${baseNote}（市集八折券省 ${couponSaved} ${cfg.currencySymbol}）` : baseNote,
        meta: {
          itemKey: item.key,
          itemKind: item.kind,
          quantity: qty,
          unitPrice,
          basePrice: item.price,
          discountPct: item.discountable ? levelState.itemDiscountPct : 0,
          couponUsed,
          couponSaved,
        },
        idempotencyKey: `shop:${userId}:${item.key}:${randomUUID()}`,
        createdAt: nowIso,
      });
      balanceAfter = spend.balanceAfter;
    }

    const newQty = addInventoryQtyTx(db, userId, item.key, qty, nowIso);
    let equippedFrame = user.avatar_frame || '';
    let equippedNameStyle = user.name_style || '';
    let equippedCardTheme = user.card_theme || '';
    let equippedSealStyle = user.seal_style || '';
    let equippedFloorStyle = user.floor_style || '';
    if (item.kind === 'frame' && !equippedFrame && VALID_FRAME_KEYS.has(item.key)) {
      db.prepare('UPDATE users SET avatar_frame = ?, updated_at = ? WHERE id = ?').run(item.key, nowIso, userId);
      equippedFrame = item.key;
    } else if (item.kind === 'name_style' && !equippedNameStyle && VALID_NAME_STYLE_KEYS.has(item.key)) {
      db.prepare('UPDATE users SET name_style = ?, updated_at = ? WHERE id = ?').run(item.key, nowIso, userId);
      equippedNameStyle = item.key;
    } else if (item.kind === 'card_theme' && !equippedCardTheme && VALID_CARD_THEME_KEYS.has(item.key)) {
      db.prepare('UPDATE users SET card_theme = ?, updated_at = ? WHERE id = ?').run(item.key, nowIso, userId);
      equippedCardTheme = item.key;
    } else if (item.kind === 'seal_style' && !equippedSealStyle && VALID_SEAL_STYLE_KEYS.has(item.key)) {
      db.prepare('UPDATE users SET seal_style = ?, updated_at = ? WHERE id = ?').run(item.key, nowIso, userId);
      equippedSealStyle = item.key;
    } else if (item.kind === 'floor_style' && !equippedFloorStyle && VALID_FLOOR_STYLE_KEYS.has(item.key)) {
      db.prepare('UPDATE users SET floor_style = ?, updated_at = ? WHERE id = ?').run(item.key, nowIso, userId);
      equippedFloorStyle = item.key;
    }

    return {
      ok: true,
      itemKey: item.key,
      itemNameZh: item.nameZh,
      kind: item.kind,
      quantity: qty,
      newOwnedQty: newQty,
      cost: totalCost,
      subtotalCost,
      couponUsed,
      couponSaved,
      balanceAfter,
      avatarFrame: equippedFrame,
      nameStyle: equippedNameStyle,
      cardTheme: equippedCardTheme,
      sealStyle: equippedSealStyle,
      floorStyle: equippedFloorStyle,
    };
  });
}

export function activateBagItem(db, { userId, itemKey, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  if (itemKey === 'makeup_card') {
    const inv = getUserInventoryMap(db, userId);
    if (Number(inv.makeup_card || 0) <= 0) {
      throw new ApiError(400, 'voucher_not_owned');
    }
    const res = performMakeupCheckin(db, userId, { nowDate });
    return { ok: true, itemKey, result: res };
  }

  // 1. Check-in Double Boosters (3d / 7d / 14d)
  const CHECKIN_BOOST_DAYS = {
    double_checkin_card: 3,
    double_checkin_7d: 7,
    double_checkin_14d: 14,
  };
  if (CHECKIN_BOOST_DAYS[itemKey]) {
    const addDays = CHECKIN_BOOST_DAYS[itemKey];
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      db.prepare(
        'UPDATE users SET checkin_boost_remaining = checkin_boost_remaining + ?, updated_at = ? WHERE id = ?',
      ).run(addDays, nowIso, userId);
      const u = db.prepare('SELECT checkin_boost_remaining FROM users WHERE id = ?').get(userId);
      return {
        ok: true,
        itemKey,
        addedBoostDays: addDays,
        checkinBoostRemaining: Number(u?.checkin_boost_remaining || 0),
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 1b. Check-in Crit Card (+1 random crit charge, stack cap 10)
  if (itemKey === 'checkin_crit_card') {
    return withEconomyTx(db, () => {
      const cur = db.prepare('SELECT checkin_crit_charges FROM users WHERE id = ?').get(userId);
      const current = Math.max(0, Number(cur?.checkin_crit_charges || 0));
      if (current >= 10) {
        throw new ApiError(400, 'buff_stack_limit_reached', { limit: 10 });
      }
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const next = current + 1;
      db.prepare('UPDATE users SET checkin_crit_charges = ?, updated_at = ? WHERE id = ?').run(next, nowIso, userId);
      return {
        ok: true,
        itemKey,
        checkinCritCharges: next,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 1c. Streak Freeze Shield (+1 auto-protect charge, stack cap 7)
  if (itemKey === 'streak_freeze_card') {
    return withEconomyTx(db, () => {
      const cur = db.prepare('SELECT streak_freeze_charges FROM users WHERE id = ?').get(userId);
      const current = Math.max(0, Number(cur?.streak_freeze_charges || 0));
      if (current >= 7) {
        throw new ApiError(400, 'buff_stack_limit_reached', { limit: 7 });
      }
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const next = current + 1;
      db.prepare('UPDATE users SET streak_freeze_charges = ?, updated_at = ? WHERE id = ?').run(next, nowIso, userId);
      return {
        ok: true,
        itemKey,
        streakFreezeCharges: next,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 1d. 24h Interaction Double Earnings Booster (stack cap 7 days from now)
  if (itemKey === 'interact_boost_card') {
    return withEconomyTx(db, () => {
      const cur = db.prepare('SELECT interact_boost_until FROM users WHERE id = ?').get(userId);
      const nowMs = Date.parse(nowIso);
      const curMs = cur?.interact_boost_until ? Date.parse(cur.interact_boost_until) : 0;
      const baseMs = Number.isFinite(curMs) && curMs > nowMs ? curMs : nowMs;
      const maxEndMs = nowMs + 7 * 24 * 3600 * 1000;
      if (baseMs >= nowMs + 6.5 * 24 * 3600 * 1000) {
        throw new ApiError(400, 'buff_stack_limit_reached', { limitHours: 168 });
      }
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const nextUntil = new Date(Math.min(maxEndMs, baseMs + 24 * 3600 * 1000)).toISOString();
      db.prepare('UPDATE users SET interact_boost_until = ?, updated_at = ? WHERE id = ?').run(
        nextUntil,
        nowIso,
        userId,
      );
      return {
        ok: true,
        itemKey,
        interactBoostUntil: nextUntil,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 1e. Weekly Quest 1.5x Boost Card (binds to current ISO week)
  if (itemKey === 'quest_bonus_card') {
    const weekKey = getIsoWeekKey(bizDate);
    return withEconomyTx(db, () => {
      const cur = db.prepare('SELECT weekly_quest_boost_week FROM users WHERE id = ?').get(userId);
      if (cur?.weekly_quest_boost_week === weekKey) {
        throw new ApiError(400, 'weekly_quest_boost_already_active');
      }
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      db.prepare('UPDATE users SET weekly_quest_boost_week = ?, updated_at = ? WHERE id = ?').run(
        weekKey,
        nowIso,
        userId,
      );
      return {
        ok: true,
        itemKey,
        weeklyQuestBoostWeek: weekKey,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 2. Daily Earning Cap Boosters (+50 SS / +150 SS today)
  const DAILY_CAP_BOOST = {
    daily_cap_boost_50: 50,
    daily_cap_boost_150: 150,
  };
  if (DAILY_CAP_BOOST[itemKey]) {
    const addCap = DAILY_CAP_BOOST[itemKey];
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const cur = db
        .prepare('SELECT daily_cap_bonus_date, daily_cap_bonus_amount FROM users WHERE id = ?')
        .get(userId);
      const nextBonus =
        (cur?.daily_cap_bonus_date === bizDate ? Math.max(0, Number(cur.daily_cap_bonus_amount || 0)) : 0) + addCap;
      db.prepare(
        'UPDATE users SET daily_cap_bonus_date = ?, daily_cap_bonus_amount = ?, updated_at = ? WHERE id = ?',
      ).run(bizDate, nextBonus, nowIso, userId);
      return {
        ok: true,
        itemKey,
        dailyCapBonusAdded: addCap,
        dailyCapBonusToday: nextBonus,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 3. Bundle Packs & Kits (unpacks vouchers + optional boost charges)
  const BUNDLE_PACKS = {
    checkin_crit_pack_3: { items: [{ key: 'checkin_crit_card', qty: 3 }] },
    makeup_pack_3: { items: [{ key: 'makeup_card', qty: 3 }] },
    bump_pack_5: { items: [{ key: 'bump_pass', qty: 5 }] },
    bump_pack_10: { items: [{ key: 'bump_pass', qty: 10 }] },
    highlight_pack_3: { items: [{ key: 'highlight_card_24h', qty: 3 }] },
    ai_free_pack_5: { items: [{ key: 'ai_free_pass', qty: 5 }] },
    quarry_pack_5: { items: [{ key: 'quarry_free_ticket', qty: 5 }] },
    wheel_pack_5: { items: [{ key: 'wheel_free_ticket', qty: 5 }] },
    hilo_pack_5: { items: [{ key: 'hilo_skip_card', qty: 5 }] },
    blackjack_pack_5: { items: [{ key: 'blackjack_free_ticket', qty: 5 }] },
    mines_shield_pack_3: { items: [{ key: 'mines_shield_card', qty: 3 }] },
    seal_voucher_pack_3: { items: [{ key: 'seal_voucher', qty: 3 }] },
    checkin_shield_pass: { items: [{ key: 'makeup_card', qty: 2 }], checkinBoost: 3 },
    creator_promo_kit: { items: [{ key: 'bump_pass', qty: 3 }, { key: 'highlight_card_24h', qty: 1 }] },
    arcade_starter_kit: {
      items: [
        { key: 'quarry_free_ticket', qty: 2 },
        { key: 'codebreaker_ticket', qty: 2 },
        { key: 'arcade_limit_pass', qty: 1 },
      ],
    },
  };
  if (BUNDLE_PACKS[itemKey]) {
    const pack = BUNDLE_PACKS[itemKey];
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      for (const entry of pack.items) {
        addInventoryQtyTx(db, userId, entry.key, entry.qty, nowIso);
      }
      if (pack.checkinBoost) {
        db.prepare(
          'UPDATE users SET checkin_boost_remaining = checkin_boost_remaining + ?, updated_at = ? WHERE id = ?',
        ).run(pack.checkinBoost, nowIso, userId);
      }
      return {
        ok: true,
        itemKey,
        unpacked: pack.items,
        addedBoostDays: pack.checkinBoost || 0,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 4. Arcade Boosters
  if (itemKey === 'quarry_pity_boost') {
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      db.prepare('UPDATE users SET quarry_pity_bonus = quarry_pity_bonus + 3, updated_at = ? WHERE id = ?').run(
        nowIso,
        userId,
      );
      const u = db.prepare('SELECT quarry_pity_bonus FROM users WHERE id = ?').get(userId);
      return {
        ok: true,
        itemKey,
        quarryPityBonus: Number(u?.quarry_pity_bonus || 0),
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  if (itemKey === 'codebreaker_hint_card') {
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      db.prepare(
        'UPDATE users SET codebreaker_extra_attempts = MIN(4, codebreaker_extra_attempts + 2), updated_at = ? WHERE id = ?',
      ).run(nowIso, userId);
      const u = db.prepare('SELECT codebreaker_extra_attempts FROM users WHERE id = ?').get(userId);
      return {
        ok: true,
        itemKey,
        codebreakerExtraAttempts: Number(u?.codebreaker_extra_attempts || 0),
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  if (itemKey === 'arcade_limit_pass') {
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const cur = db
        .prepare('SELECT arcade_limit_bonus_date, arcade_limit_bonus_amount FROM users WHERE id = ?')
        .get(userId);
      const nextBonus =
        (cur?.arcade_limit_bonus_date === bizDate ? Math.max(0, Number(cur.arcade_limit_bonus_amount || 0)) : 0) + 5;
      db.prepare(
        'UPDATE users SET arcade_limit_bonus_date = ?, arcade_limit_bonus_amount = ?, updated_at = ? WHERE id = ?',
      ).run(bizDate, nextBonus, nowIso, userId);
      return {
        ok: true,
        itemKey,
        arcadeLimitBonusToday: nextBonus,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  if (itemKey === 'mines_shield_card') {
    return withEconomyTx(db, () => {
      const cur = db.prepare('SELECT mines_shield_charges FROM users WHERE id = ?').get(userId);
      const current = Math.max(0, Number(cur?.mines_shield_charges || 0));
      if (current >= 5) {
        throw new ApiError(400, 'buff_stack_limit_reached', { limit: 5 });
      }
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const next = current + 1;
      db.prepare('UPDATE users SET mines_shield_charges = ?, updated_at = ? WHERE id = ?').run(next, nowIso, userId);
      return {
        ok: true,
        itemKey,
        minesShieldCharges: next,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 5. Cooldown Reset Cards
  if (itemKey === 'username_cd_reset') {
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      db.prepare("UPDATE users SET last_username_change_at = '', updated_at = ? WHERE id = ?").run(nowIso, userId);
      return {
        ok: true,
        itemKey,
        cooldownCleared: 'username',
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  if (itemKey === 'uid_cd_reset') {
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      db.prepare('UPDATE users SET last_uid_purchase_at = NULL, updated_at = ? WHERE id = ?').run(nowIso, userId);
      return {
        ok: true,
        itemKey,
        cooldownCleared: 'uid',
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 6. Mystery Shanshi Ore Pouch (random 25-180 SS + 25% chance bonus ticket)
  if (itemKey === 'mystery_shanshi_pouch') {
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const roll = randomInt(0, 100);
      let coinsWon = 40;
      if (roll < 35) coinsWon = randomInt(25, 55);
      else if (roll < 75) coinsWon = randomInt(55, 95);
      else if (roll < 94) coinsWon = randomInt(95, 140);
      else coinsWon = randomInt(145, 181);

      let bonusItem = null;
      if (randomInt(0, 100) < 25) {
        const pool = ['bump_pass', 'quarry_free_ticket', 'makeup_card'];
        bonusItem = pool[randomInt(0, pool.length)];
        addInventoryQtyTx(db, userId, bonusItem, 1, nowIso);
      }

      const credit = applyLedgerDelta(db, {
        userId,
        delta: coinsWon,
        kind: 'game_quarry_win',
        category: 'market_shop',
        countsTowardDailyCap: false,
        countEarned: false,
        bizDate,
        refType: 'shop_item',
        refId: itemKey,
        note: `开启山石原矿盲袋获得 +${coinsWon} ${cfg.currencySymbol}`,
        meta: { itemKey, coinsWon, bonusItem },
        idempotencyKey: `pouch:${userId}:${randomUUID()}`,
        createdAt: nowIso,
      });

      return {
        ok: true,
        itemKey,
        coinsWon,
        bonusItem,
        balanceAfter: credit.balanceAfter,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 7. Mystery Avatar Frame Box (guaranteed unowned purchasable frame; 200 SS refund if all owned)
  if (itemKey === 'frame_mystery_box') {
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const inv = getUserInventoryMap(db, userId);
      const candidates = cfg.shopItems.filter(
        (i) => i.kind === 'frame' && i.enabled && !i.exclusiveRule && Number(inv[i.key] || 0) <= 0,
      );
      if (candidates.length === 0) {
        const refund = applyLedgerDelta(db, {
          userId,
          delta: 200,
          kind: 'game_quarry_win',
          category: 'market_shop',
          countsTowardDailyCap: false,
          countEarned: false,
          bizDate,
          refType: 'shop_item',
          refId: itemKey,
          note: '头像框已全收集 · 盲盒自动折算返还 +200 SS',
          meta: { itemKey, refundCoins: 200 },
          idempotencyKey: `framebox_refund:${userId}:${randomUUID()}`,
          createdAt: nowIso,
        });
        return {
          ok: true,
          itemKey,
          unlockedFrame: null,
          coinsWon: 200,
          balanceAfter: refund.balanceAfter,
          inventory: getUserInventoryMap(db, userId),
        };
      }
      const picked = candidates[randomInt(0, candidates.length)];
      addInventoryQtyTx(db, userId, picked.key, 1, nowIso);
      const user = db.prepare('SELECT avatar_frame FROM users WHERE id = ?').get(userId);
      if (!user?.avatar_frame && VALID_FRAME_KEYS.has(picked.key)) {
        db.prepare('UPDATE users SET avatar_frame = ?, updated_at = ? WHERE id = ?').run(picked.key, nowIso, userId);
      }
      return {
        ok: true,
        itemKey,
        unlockedFrame: { key: picked.key, nameZh: picked.nameZh, nameEn: picked.nameEn, animated: Boolean(picked.animated) },
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 7b. @AI Daily Quota Boost (+3 calls today + clear active cooldown)
  if (itemKey === 'ai_quota_boost') {
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const cur = db
        .prepare('SELECT ai_quota_bonus_date, ai_quota_bonus_amount FROM users WHERE id = ?')
        .get(userId);
      const nextBonus =
        (cur?.ai_quota_bonus_date === bizDate ? Math.max(0, Number(cur.ai_quota_bonus_amount || 0)) : 0) + 3;
      db.prepare(
        'UPDATE users SET ai_quota_bonus_date = ?, ai_quota_bonus_amount = ?, ai_cooldown_cleared_at = ?, updated_at = ? WHERE id = ?',
      ).run(bizDate, nextBonus, nowIso, nowIso, userId);
      return {
        ok: true,
        itemKey,
        aiQuotaBonusAdded: 3,
        aiQuotaBonusToday: nextBonus,
        cooldownCleared: true,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 8. Style Mystery Boxes (full pool + 4 single-slot targeted boxes; auto-refund if complete)
  const COSMETIC_BOX_CFG = {
    style_mystery_box: {
      kinds: null,
      refundCoins: 160,
      note: '风尚装扮已全收集 · 盲盒自动折算返还 +160 SS',
    },
    name_style_box: {
      kinds: new Set(['name_style']),
      refundCoins: 150,
      note: '昵称配色已全收集 · 定向盲盒自动折算返还 +150 SS',
    },
    card_theme_box: {
      kinds: new Set(['card_theme']),
      refundCoins: 210,
      note: '名片皮肤已全收集 · 定向盲盒自动折算返还 +210 SS',
    },
    seal_style_box: {
      kinds: new Set(['seal_style']),
      refundCoins: 95,
      note: '方印材质已全收集 · 定向盲盒自动折算返还 +95 SS',
    },
    floor_style_box: {
      kinds: new Set(['floor_style']),
      refundCoins: 160,
      note: '楼层边线已全收集 · 定向盲盒自动折算返还 +160 SS',
    },
  };
  if (COSMETIC_BOX_CFG[itemKey]) {
    const boxCfg = COSMETIC_BOX_CFG[itemKey];
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const inv = getUserInventoryMap(db, userId);
      const candidates = cfg.shopItems.filter(
        (i) =>
          COSMETIC_SHOP_KINDS.has(i.kind) &&
          (!boxCfg.kinds || boxCfg.kinds.has(i.kind)) &&
          i.enabled &&
          Number(inv[i.key] || 0) <= 0,
      );
      if (candidates.length === 0) {
        const refund = applyLedgerDelta(db, {
          userId,
          delta: boxCfg.refundCoins,
          kind: 'game_quarry_win',
          category: 'market_shop',
          countsTowardDailyCap: false,
          countEarned: false,
          bizDate,
          refType: 'shop_item',
          refId: itemKey,
          note: boxCfg.note,
          meta: { itemKey, refundCoins: boxCfg.refundCoins },
          idempotencyKey: `stylebox_refund:${itemKey}:${userId}:${randomUUID()}`,
          createdAt: nowIso,
        });
        return {
          ok: true,
          itemKey,
          unlockedCosmetic: null,
          coinsWon: boxCfg.refundCoins,
          balanceAfter: refund.balanceAfter,
          inventory: getUserInventoryMap(db, userId),
        };
      }
      const picked = candidates[randomInt(0, candidates.length)];
      addInventoryQtyTx(db, userId, picked.key, 1, nowIso);
      const slotMeta = COSMETIC_SLOT_META[picked.kind];
      if (slotMeta && slotMeta.validSet.has(picked.key)) {
        const user = db.prepare(`SELECT ${slotMeta.column} AS cur FROM users WHERE id = ?`).get(userId);
        if (!user?.cur) {
          db.prepare(`UPDATE users SET ${slotMeta.column} = ?, updated_at = ? WHERE id = ?`).run(
            picked.key,
            nowIso,
            userId,
          );
        }
      }
      return {
        ok: true,
        itemKey,
        unlockedCosmetic: {
          key: picked.key,
          kind: picked.kind,
          nameZh: picked.nameZh,
          nameEn: picked.nameEn,
          animated: Boolean(picked.animated),
        },
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  // 9. Curated 4-Piece Cosmetic Theme Bundles (50% auto-refund on already-owned pieces)
  if (STYLE_BUNDLE_DEFS[itemKey]) {
    const bundleDef = STYLE_BUNDLE_DEFS[itemKey];
    const bundleItemCfg = getShopItemConfig(cfg, itemKey);
    return withEconomyTx(db, () => {
      if (!consumeInventoryQtyTx(db, userId, itemKey, 1, nowIso)) {
        throw new ApiError(400, 'voucher_not_owned');
      }
      const inv = getUserInventoryMap(db, userId);
      const unlockedCosmetics = [];
      const duplicateKeys = [];
      let refundCoins = 0;

      for (const pieceKey of bundleDef.items) {
        const pieceCfg = getShopItemConfig(cfg, pieceKey);
        if (!pieceCfg || !COSMETIC_SHOP_KINDS.has(pieceCfg.kind)) continue;
        if (Number(inv[pieceKey] || 0) > 0) {
          duplicateKeys.push(pieceKey);
          refundCoins += Math.floor(Math.max(0, Number(pieceCfg.price || 0)) * 0.5);
          continue;
        }
        addInventoryQtyTx(db, userId, pieceKey, 1, nowIso);
        inv[pieceKey] = 1;
        unlockedCosmetics.push({
          key: pieceCfg.key,
          kind: pieceCfg.kind,
          nameZh: pieceCfg.nameZh,
          nameEn: pieceCfg.nameEn,
          animated: Boolean(pieceCfg.animated),
        });
        const slotMeta = COSMETIC_SLOT_META[pieceCfg.kind];
        if (slotMeta && slotMeta.validSet.has(pieceCfg.key)) {
          const uCur = db.prepare(`SELECT ${slotMeta.column} AS cur FROM users WHERE id = ?`).get(userId);
          if (!uCur?.cur) {
            db.prepare(`UPDATE users SET ${slotMeta.column} = ?, updated_at = ? WHERE id = ?`).run(
              pieceCfg.key,
              nowIso,
              userId,
            );
          }
        }
      }

      let balanceAfter = Number(db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId)?.coin_balance || 0);
      if (refundCoins > 0) {
        const refund = applyLedgerDelta(db, {
          userId,
          delta: refundCoins,
          kind: 'style_bundle_refund',
          category: 'market_shop',
          countsTowardDailyCap: false,
          countEarned: false,
          bizDate,
          refType: 'shop_item',
          refId: itemKey,
          note: `拆封「${bundleItemCfg?.nameZh || itemKey}」· ${duplicateKeys.length} 件已拥有装扮自动折算返还 +${refundCoins} SS`,
          meta: { itemKey, duplicateKeys, refundCoins },
          idempotencyKey: `style_bundle_refund:${itemKey}:${userId}:${randomUUID()}`,
          createdAt: nowIso,
        });
        balanceAfter = refund.balanceAfter;
      }

      return {
        ok: true,
        itemKey,
        unlockedCosmetics,
        duplicateKeys,
        refundCoins,
        coinsWon: refundCoins,
        balanceAfter,
        inventory: getUserInventoryMap(db, userId),
      };
    });
  }

  throw new ApiError(400, 'item_not_activatable_in_bag');
}

export function equipAvatarFrame(db, { userId, frameKey = '', nowDate = new Date() }) {
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const clean = String(frameKey || '').trim();
  if (clean && !VALID_FRAME_KEYS.has(clean)) {
    throw new ApiError(400, 'invalid_avatar_frame');
  }
  return withEconomyTx(db, () => {
    if (clean) {
      const row = db
        .prepare('SELECT quantity FROM user_inventory WHERE user_id = ? AND item_key = ?')
        .get(userId, clean);
      if (Number(row?.quantity || 0) <= 0) {
        throw new ApiError(403, 'frame_not_owned');
      }
    }
    db.prepare('UPDATE users SET avatar_frame = ?, updated_at = ? WHERE id = ?').run(clean, nowIso, userId);
    return { ok: true, avatarFrame: clean };
  });
}

export function equipUserCosmetic(db, { userId, slot, itemKey = '', nowDate = new Date() }) {
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const cleanSlot = String(slot || '').trim();
  const slotMeta = COSMETIC_SLOT_META[cleanSlot];
  if (!slotMeta) {
    throw new ApiError(400, 'invalid_cosmetic_slot');
  }
  const cleanKey = String(itemKey || '').trim();
  if (cleanKey && !slotMeta.validSet.has(cleanKey)) {
    throw new ApiError(400, 'invalid_cosmetic_key');
  }
  return withEconomyTx(db, () => {
    if (cleanKey) {
      const row = db
        .prepare('SELECT quantity FROM user_inventory WHERE user_id = ? AND item_key = ?')
        .get(userId, cleanKey);
      if (Number(row?.quantity || 0) <= 0) {
        throw new ApiError(403, 'cosmetic_not_owned');
      }
    }
    db.prepare(`UPDATE users SET ${slotMeta.column} = ?, updated_at = ? WHERE id = ?`).run(cleanKey, nowIso, userId);
    const updated = db
      .prepare('SELECT name_style, card_theme, seal_style, floor_style FROM users WHERE id = ?')
      .get(userId);
    return {
      ok: true,
      slot: cleanSlot,
      itemKey: cleanKey,
      nameStyle: updated?.name_style || '',
      cardTheme: updated?.card_theme || '',
      sealStyle: updated?.seal_style || '',
      floorStyle: updated?.floor_style || '',
    };
  });
}

/* ── 2. Medals System (Sculpted Dimensional Swiss Medals & Dynamic Rule Engine) ─ */

export function computeUserAchievementMetrics(db, userId) {
  const userRow = db
    .prepare(
      `SELECT rowid AS rid, id, uid, status, created_at, avatar_url, bio,
              coin_earned_total, coin_spent_total, coin_level, custom_seal, totp_enabled
       FROM users WHERE id = ?`,
    )
    .get(userId);

  let earlyRegistrarRank = 0;
  let accountAgeDays = 0;
  if (userRow && userRow.status === 'active') {
    earlyRegistrarRank = Number(
      db
        .prepare(
          `SELECT COUNT(*) AS r
           FROM users
           WHERE status = 'active'
             AND COALESCE(is_ai, 0) = 0
             AND (created_at < ? OR (created_at = ? AND rowid <= ?))`,
        )
        .get(userRow.created_at, userRow.created_at, userRow.rid)?.r || 0,
    );
    const createdMs = Date.parse(userRow.created_at || '');
    if (Number.isFinite(createdMs)) {
      accountAgeDays = Math.max(0, Math.floor((Date.now() - createdMs) / 86400000));
    }
  }

  const checkinsTotal = Number(
    db.prepare('SELECT COUNT(*) AS c FROM coin_checkins WHERE user_id = ?').get(userId)?.c || 0,
  );
  const maxStreak = Number(
    db.prepare('SELECT COALESCE(MAX(streak_day), 0) AS m FROM coin_checkins WHERE user_id = ?').get(userId)?.m || 0,
  );
  const threadsRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN featured = 1 THEN 1 ELSE 0 END) AS featured,
              SUM(CASE WHEN kind = 'showcase' THEN 1 ELSE 0 END) AS showcases,
              SUM(CASE WHEN kind = 'resource' THEN 1 ELSE 0 END) AS resources,
              SUM(CASE WHEN kind = 'question' THEN 1 ELSE 0 END) AS questions,
              SUM(CASE WHEN kind = 'poll' THEN 1 ELSE 0 END) AS polls,
              COALESCE(SUM(reaction_count), 0) AS threadReactions
       FROM circle_threads WHERE author_id = ? AND status = 'published'`,
    )
    .get(userId);
  const replyRow = db
    .prepare(
      `SELECT COUNT(*) AS c, COALESCE(SUM(reaction_count), 0) AS replyReactions
       FROM circle_replies WHERE author_id = ? AND status = 'published'`,
    )
    .get(userId);
  const circleReplies = Number(replyRow?.c || 0);
  const blogComments = Number(
    db
      .prepare("SELECT COUNT(*) AS c FROM comments WHERE author_user_id = ? AND status = 'published'")
      .get(userId)?.c || 0,
  );
  const qaAccepted = Number(
    db
      .prepare(
        `SELECT COUNT(*) AS c
         FROM coin_ledger WHERE user_id = ? AND kind = 'qa_accepted' AND delta > 0`,
      )
      .get(userId)?.c || 0,
  );
  const guestbookPosts = Number(
    db
      .prepare("SELECT COUNT(*) AS c FROM messages WHERE author_user_id = ? AND status = 'published'")
      .get(userId)?.c || 0,
  );
  const tipsSentRow = db
    .prepare(
      `SELECT COUNT(*) AS c, COALESCE(SUM(ABS(delta)), 0) AS s
       FROM coin_ledger WHERE user_id = ? AND kind = 'tip_sent'`,
    )
    .get(userId);
  const tipsSentSum = Number(tipsSentRow?.s || 0);
  const tipsSentCount = Number(tipsSentRow?.c || 0);
  const tipsReceivedSum = Number(
    db
      .prepare(
        `SELECT COALESCE(SUM(delta), 0) AS s
         FROM coin_ledger WHERE user_id = ? AND kind = 'tip_received' AND delta > 0`,
      )
      .get(userId)?.s || 0,
  );
  const invitedUsers = Number(
    db.prepare("SELECT COUNT(*) AS c FROM users WHERE invited_by = ? AND status = 'active'").get(userId)?.c || 0,
  );
  const circlesCreated = Number(
    db.prepare("SELECT COUNT(*) AS c FROM circles WHERE creator_id = ? AND status = 'active'").get(userId)?.c || 0,
  );
  const circlesJoined = Number(
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM circles c
         WHERE c.status = 'active'
           AND (
             EXISTS (SELECT 1 FROM forum_board_watches w WHERE w.circle_id = c.id AND w.user_id = ?)
             OR EXISTS (SELECT 1 FROM circle_members cm WHERE cm.circle_id = c.id AND cm.user_id = ? AND cm.status = 'active')
           )`,
      )
      .get(userId, userId)?.c || 0,
  );
  const boardsPosted = Number(
    db
      .prepare(
        `SELECT COUNT(DISTINCT t.circle_id) AS c
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         WHERE t.author_id = ? AND t.status = 'active' AND c.status = 'active'`,
      )
      .get(userId)?.c || 0,
  );
  const reactionsGiven = Number(
    db.prepare('SELECT COUNT(*) AS c FROM circle_reactions WHERE user_id = ?').get(userId)?.c || 0,
  );
  const pollsVoted = Number(
    db.prepare('SELECT COUNT(DISTINCT thread_id) AS c FROM circle_poll_votes WHERE user_id = ?').get(userId)?.c || 0,
  );
  const debatesJoined = Number(
    db.prepare('SELECT COUNT(*) AS c FROM circle_debate_stances WHERE user_id = ?').get(userId)?.c || 0,
  );
  const eventsRsvped = Number(
    db.prepare('SELECT COUNT(*) AS c FROM circle_event_rsvps WHERE user_id = ?').get(userId)?.c || 0,
  );
  const bountiesWon = Number(
    db
      .prepare("SELECT COUNT(*) AS c FROM circle_threads WHERE bounty_winner_id = ? AND bounty_status = 'awarded'")
      .get(userId)?.c || 0,
  );
  const resourceUnlocksBought = Number(
    db.prepare('SELECT COUNT(*) AS c FROM coin_unlocks WHERE user_id = ?').get(userId)?.c || 0,
  );
  const resourceUnlocksSold = Number(
    db.prepare('SELECT COUNT(*) AS c FROM coin_unlocks WHERE creator_id = ?').get(userId)?.c || 0,
  );
  const gameAgg = db
    .prepare(
      `SELECT COUNT(*) AS arcadePlays,
              SUM(CASE WHEN game_type = 'quarry' THEN 1 ELSE 0 END) AS quarryPlays,
              SUM(CASE WHEN game_type = 'codebreaker' AND status = 'won' THEN 1 ELSE 0 END) AS codebreakerWins,
              SUM(CASE WHEN game_type = 'mines' AND status IN ('won', 'cashed_out') THEN 1 ELSE 0 END) AS minesWins,
              SUM(CASE WHEN game_type = 'wheel' THEN 1 ELSE 0 END) AS wheelPlays,
              SUM(CASE WHEN game_type = 'wheel' AND COALESCE(CAST(json_extract(state_json, '$.multiplier') AS REAL), 0) >= 3 THEN 1 ELSE 0 END) AS wheelBigWins,
              SUM(CASE WHEN game_type = 'blackjack' AND status = 'won' THEN 1 ELSE 0 END) AS blackjackWins,
              SUM(CASE WHEN game_type = 'hilo' AND status IN ('won', 'cashed_out') THEN 1 ELSE 0 END) AS hiloWins
       FROM economy_game_sessions
       WHERE user_id = ? AND status != 'active'`,
    )
    .get(userId);
  const framesOwned = Number(
    db
      .prepare("SELECT COUNT(*) AS c FROM user_inventory WHERE user_id = ? AND item_key LIKE 'frame_%' AND quantity > 0")
      .get(userId)?.c || 0,
  );
  const medalsOwned = Number(
    db.prepare('SELECT COUNT(*) AS c FROM user_medals WHERE user_id = ?').get(userId)?.c || 0,
  );
  const hasVanityUid = userRow?.uid ? (classifyUidVanity(db, userRow.uid).isVanityUid ? 1 : 0) : 0;
  const profileCompleted =
    Boolean(userRow?.avatar_url && userRow.avatar_url.trim()) && Boolean(userRow?.bio && userRow.bio.trim()) ? 1 : 0;
  let onboardingCompleted = 0;
  try {
    onboardingCompleted = db
      .prepare("SELECT 1 FROM economy_onboarding_claims WHERE user_id = ? AND quest_key = '__graduation__'")
      .get(userId)
      ? 1
      : 0;
  } catch {
    onboardingCompleted = 0;
  }

  const totalThreads = Number(threadsRow?.total || 0);
  const featuredThreads = Number(threadsRow?.featured || 0);

  return {
    early_registrar_rank: earlyRegistrarRank,
    onboarding_completed: onboardingCompleted,
    account_age_days: accountAgeDays,
    profile_completed: profileCompleted,
    has_totp_2fa: userRow?.totp_enabled ? 1 : 0,
    has_custom_seal: userRow?.custom_seal && userRow.custom_seal.trim() ? 1 : 0,
    has_vanity_uid: hasVanityUid,
    checkins_total: checkinsTotal,
    checkin_streak: maxStreak,
    circles_joined: circlesJoined,
    boards_posted: boardsPosted,
    circles_created: circlesCreated,
    threads_count: featuredThreads > 0 ? Math.max(5, totalThreads) : totalThreads,
    featured_threads: featuredThreads,
    showcases_posted: Number(threadsRow?.showcases || 0),
    resources_shared: Number(threadsRow?.resources || 0),
    questions_asked: Number(threadsRow?.questions || 0),
    polls_created: Number(threadsRow?.polls || 0),
    replies_and_comments: circleReplies + blogComments,
    circle_replies: circleReplies,
    blog_comments: blogComments,
    guestbook_posts: guestbookPosts,
    polls_voted: pollsVoted,
    debates_joined: debatesJoined,
    events_rsvped: eventsRsvped,
    reactions_given: reactionsGiven,
    reactions_received: Number(threadsRow?.threadReactions || 0) + Number(replyRow?.replyReactions || 0),
    qa_accepted: qaAccepted,
    bounties_won: bountiesWon,
    invited_users: invitedUsers,
    resource_unlocks_bought: resourceUnlocksBought,
    resource_unlocks_sold: resourceUnlocksSold,
    coin_level: Number(userRow?.coin_level || 1),
    coin_earned_total: Number(userRow?.coin_earned_total || 0),
    coin_spent_total: Number(userRow?.coin_spent_total || 0),
    tips_sent_sum: tipsSentSum,
    tips_sent_count: tipsSentCount,
    tips_received_sum: tipsReceivedSum,
    arcade_plays: Number(gameAgg?.arcadePlays || 0),
    quarry_plays: Number(gameAgg?.quarryPlays || 0),
    codebreaker_wins: Number(gameAgg?.codebreakerWins || 0),
    mines_wins: Number(gameAgg?.minesWins || 0),
    wheel_plays: Number(gameAgg?.wheelPlays || 0),
    wheel_big_wins: Number(gameAgg?.wheelBigWins || 0),
    blackjack_wins: Number(gameAgg?.blackjackWins || 0),
    hilo_wins: Number(gameAgg?.hiloWins || 0),
    frames_owned: framesOwned,
    medals_owned: medalsOwned,
  };
}

/**
 * Grant a medal idempotently inside a tx; auto-equips if user currently has < 3 equipped medals.
 */
export function grantMedalTx(db, { userId, medalKey, source = 'achievement', grantedBy = null, note = '', nowIso = new Date().toISOString() }) {
  const existing = db
    .prepare('SELECT id FROM user_medals WHERE user_id = ? AND medal_key = ?')
    .get(userId, medalKey);
  if (existing) return { granted: false, alreadyOwned: true };

  const eqCount = Number(
    db.prepare('SELECT COUNT(*) AS c FROM user_medals WHERE user_id = ? AND equipped = 1').get(userId)?.c || 0,
  );
  const slotCap = getUserMedalSlotCap(db, userId);
  const autoEquip = eqCount < slotCap ? 1 : 0;
  const equipOrder = autoEquip ? eqCount + 1 : 0;

  db.prepare(
    `INSERT OR IGNORE INTO user_medals (id, user_id, medal_key, source, granted_by, note, equipped, equip_order, acquired_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(randomUUID(), userId, medalKey, source, grantedBy || null, String(note || '').slice(0, 160), autoEquip, equipOrder, nowIso);
  return { granted: true, alreadyOwned: false, autoEquipped: Boolean(autoEquip) };
}

/**
 * Check all enabled achievement medals and grant newly qualified ones.
 */
export function checkAndGrantAchievementMedals(
  db,
  notify,
  userId,
  { nowDate = new Date(), silent = false, includeFounding = false } = {},
) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !userId) return { newlyGranted: [] };
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const metrics = computeUserAchievementMetrics(db, userId);

  const newlyGranted = [];
  withEconomyTx(db, () => {
    const ownedSet = new Set(
      db
        .prepare('SELECT medal_key FROM user_medals WHERE user_id = ?')
        .all(userId)
        .map((r) => r.medal_key),
    );
    metrics.medals_owned = ownedSet.size;

    const primaryMedals = [];
    const metaMedals = [];
    for (const medal of cfg.medals) {
      if (!medal.enabled || medal.sourceType !== 'achievement' || !medal.autoRule || medal.autoThreshold <= 0) {
        continue;
      }
      if (ownedSet.has(medal.key)) continue;
      if (medal.autoRule === 'medals_owned' || medal.autoRule === 'frames_owned') metaMedals.push(medal);
      else primaryMedals.push(medal);
    }

    const evaluateList = (list) => {
      for (const medal of list) {
        if (ownedSet.has(medal.key)) continue;
        const val = Number(metrics[medal.autoRule] || 0);
        if (isMedalRuleSatisfied(medal.autoRule, val, medal.autoThreshold)) {
          const note =
            medal.autoRule === 'early_registrar_rank'
              ? `山色第 #${val} 位创始注册用户自动颁授`
              : `达成条件自动解锁（${medal.nameZh}）`;
          const res = grantMedalTx(db, {
            userId,
            medalKey: medal.key,
            source: 'achievement',
            note,
            nowIso,
          });
          if (res.granted) {
            ownedSet.add(medal.key);
            metrics.medals_owned = ownedSet.size;
            newlyGranted.push(medal);
          }
        }
      }
    };

    evaluateList(primaryMedals);

    // Auto-grant exclusive animated Founding Member avatar frame whenever m_founding_100 is unlocked!
    if (ownedSet.has('m_founding_100')) {
      const hasFoundingFrame = db
        .prepare("SELECT quantity FROM user_inventory WHERE user_id = ? AND item_key = 'frame_founding_member'")
        .get(userId);
      if (Number(hasFoundingFrame?.quantity || 0) <= 0) {
        addInventoryQtyTx(db, userId, 'frame_founding_member', 1, nowIso);
        metrics.frames_owned = Number(metrics.frames_owned || 0) + 1;
        const uFrame = db.prepare('SELECT avatar_frame FROM users WHERE id = ?').get(userId);
        if (!uFrame?.avatar_frame) {
          db.prepare("UPDATE users SET avatar_frame = 'frame_founding_member', updated_at = ? WHERE id = ?").run(
            nowIso,
            userId,
          );
        }
      }
    }

    if (metaMedals.length > 0) {
      evaluateList(metaMedals);
    }
  });

  // Coalesce multi-medal unlocks into a single crisp inbox notification (and honor silent mode for signup/L1 actions)
  const notifyList = newlyGranted.filter((m) => includeFounding || m.autoRule !== 'early_registrar_rank');
  if (notify && !silent && notifyList.length > 0) {
    try {
      const first = notifyList[0];
      const title =
        notifyList.length === 1
          ? `解锁新勋章 · ${first.nameZh} (${first.code})`
          : `解锁 ${notifyList.length} 枚新勋章 · ${notifyList.slice(0, 3).map((m) => m.nameZh).join('、')}${notifyList.length > 3 ? '等' : ''}`;
      const excerpt =
        notifyList.length === 1
          ? first.descZh
          : `已自动收入勋章馆：${notifyList.map((m) => `${m.nameZh}(${m.code})`).join(' · ')}`;
      dispatchEconomyNotification(db, notify, {
        recipientId: userId,
        type: 'coin_milestone',
        title,
        excerpt,
        linkUrl: '/shanshi?tab=medals',
        amount: 0,
      });
    } catch {
      /* non-blocking */
    }
  }

  return { newlyGranted, metrics };
}

registerAchievementMedalHook(checkAndGrantAchievementMedals);

export function getMedalsCatalogForUser(db, userId = null) {
  const cfg = getEconomySettings(db);
  const supplyRows = db
    .prepare('SELECT medal_key, COUNT(*) AS minted FROM user_medals GROUP BY medal_key')
    .all();
  const supplyMap = new Map(supplyRows.map((r) => [r.medal_key, Number(r.minted || 0)]));

  const ownedMap = new Map();
  let metrics = {};
  if (userId) {
    const rows = db
      .prepare('SELECT medal_key, source, note, equipped, equip_order, acquired_at FROM user_medals WHERE user_id = ?')
      .all(userId);
    for (const r of rows) ownedMap.set(r.medal_key, r);
    metrics = computeUserAchievementMetrics(db, userId);
  }

  const medals = cfg.medals
    .filter((m) => m.enabled || ownedMap.has(m.key))
    .map((m) => {
      const own = ownedMap.get(m.key) || null;
      const mintedCount = supplyMap.get(m.key) || 0;
      const ruleOperator = m.autoRule ? getMedalRuleOperator(m.autoRule) : 'gte';
      const currentValue = m.autoRule ? Number(metrics[m.autoRule] || 0) : 0;
      const satisfied = isMedalRuleSatisfied(m.autoRule, currentValue, m.autoThreshold);
      const progress =
        m.autoThreshold > 0
          ? ruleOperator === 'lte'
            ? satisfied
              ? m.autoThreshold
              : 0
            : Math.min(m.autoThreshold, currentValue)
          : 0;
      return {
        ...m,
        iconKey: m.iconKey || m.key,
        chassis: m.chassis || 'octagon',
        category: m.category || 'community',
        ruleOperator,
        currentValue,
        mintedCount,
        soldOut: m.maxSupply > 0 && mintedCount >= m.maxSupply,
        owned: Boolean(own),
        equipped: Boolean(own?.equipped),
        equipOrder: own ? Number(own.equip_order || 0) : 0,
        acquiredAt: own?.acquired_at || null,
        acquiredSource: own?.source || null,
        acquiredNote: own?.note || '',
        progress,
        canClaimAchievement:
          !own &&
          Boolean(userId) &&
          m.enabled &&
          m.sourceType === 'achievement' &&
          m.autoThreshold > 0 &&
          satisfied,
      };
    });

  return {
    enabled: cfg.enabled,
    ownedCount: ownedMap.size,
    maxEquippedSlots: userId ? getUserMedalSlotCap(db, userId) : 3,
    equippedKeys: medals
      .filter((m) => m.equipped)
      .sort((a, b) => a.equipOrder - b.equipOrder)
      .map((m) => m.key),
    medals,
  };
}

export function purchaseMedal(db, notify, { userId, medalKey, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');

  const medal = getMedalConfig(cfg, medalKey);
  if (!medal || !medal.enabled) throw new ApiError(404, 'medal_not_found');
  if (medal.sourceType !== 'shop') throw new ApiError(400, 'medal_not_for_sale');

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  const result = withEconomyTx(db, () => {
    const user = db
      .prepare("SELECT id, coin_balance FROM users WHERE id = ? AND status = 'active'")
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const owned = db
      .prepare('SELECT id FROM user_medals WHERE user_id = ? AND medal_key = ?')
      .get(userId, medal.key);
    if (owned) throw new ApiError(409, 'medal_already_owned');

    if (medal.maxSupply > 0) {
      const minted = Number(
        db.prepare('SELECT COUNT(*) AS c FROM user_medals WHERE medal_key = ?').get(medal.key)?.c || 0,
      );
      if (minted >= medal.maxSupply) {
        throw new ApiError(409, 'medal_sold_out');
      }
    }

    let balanceAfter = Number(user.coin_balance || 0);
    if (medal.price > 0) {
      const spend = applyLedgerDelta(db, {
        userId,
        delta: -medal.price,
        kind: 'medal_purchase',
        category: 'medals',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'medal',
        refId: medal.key,
        note: `铸造山石典藏勋章「${medal.nameZh} (${medal.code})」`,
        meta: { medalKey: medal.key, code: medal.code, price: medal.price },
        idempotencyKey: `medal_buy:${userId}:${medal.key}`,
        createdAt: nowIso,
      });
      balanceAfter = spend.balanceAfter;
    }

    const grant = grantMedalTx(db, {
      userId,
      medalKey: medal.key,
      source: 'shop',
      note: '山石市集铸造',
      nowIso,
    });

    return {
      ok: true,
      medalKey: medal.key,
      medalNameZh: medal.nameZh,
      cost: medal.price,
      balanceAfter,
      autoEquipped: grant.autoEquipped,
    };
  });

  if (notify) {
    try {
      dispatchEconomyNotification(db, notify, {
        recipientId: userId,
        type: 'coin_milestone',
        title: `铸造典藏勋章 · ${medal.nameZh} (${medal.code})`,
        excerpt: `消耗 ${medal.price} ${cfg.currencyNameZh} 成功铸造勋章，可随时在勋章馆调整佩戴展示。`,
        linkUrl: '/shanshi?tab=medals',
        amount: 0,
      });
    } catch {
      /* non-blocking */
    }
  }

  return result;
}

export function equipMedals(db, { userId, medalKeys = [] }) {
  if (!Array.isArray(medalKeys)) throw new ApiError(400, 'invalid_medals_list');
  const slotCap = getUserMedalSlotCap(db, userId);
  const unique = [...new Set(medalKeys.map((k) => String(k || '').trim()).filter(Boolean))].slice(0, slotCap);

  return withEconomyTx(db, () => {
    const ownedRows = db.prepare('SELECT medal_key FROM user_medals WHERE user_id = ?').all(userId);
    const ownedSet = new Set(ownedRows.map((r) => r.medal_key));
    for (const k of unique) {
      if (!ownedSet.has(k)) throw new ApiError(403, 'medal_not_owned');
    }
    db.prepare('UPDATE user_medals SET equipped = 0, equip_order = 0 WHERE user_id = ?').run(userId);
    const setStmt = db.prepare(
      'UPDATE user_medals SET equipped = 1, equip_order = ? WHERE user_id = ? AND medal_key = ?',
    );
    unique.forEach((k, idx) => {
      setStmt.run(idx + 1, userId, k);
    });
    return { ok: true, equippedKeys: unique, maxEquippedSlots: slotCap };
  });
}

export function getEquippedMedalsMap(db, userIds = []) {
  const cleanIds = [...new Set(userIds.filter(Boolean))];
  const map = new Map();
  if (!cleanIds.length) return map;
  const cfg = getEconomySettings(db);
  const cfgMap = new Map(cfg.medals.map((m) => [m.key, m]));

  const placeholders = cleanIds.map(() => '?').join(',');
  const slotRows = db
    .prepare(`SELECT id, medal_slots FROM users WHERE id IN (${placeholders})`)
    .all(...cleanIds);
  const slotMap = new Map(slotRows.map((r) => [r.id, Math.max(3, Math.min(5, Number(r.medal_slots ?? 3)))]));

  const rows = db
    .prepare(
      `SELECT user_id, medal_key, equip_order
       FROM user_medals
       WHERE user_id IN (${placeholders}) AND equipped = 1
       ORDER BY equip_order ASC, acquired_at ASC`,
    )
    .all(...cleanIds);

  for (const r of rows) {
    const m = cfgMap.get(r.medal_key);
    if (!m) continue;
    const list = map.get(r.user_id) || [];
    const cap = slotMap.get(r.user_id) || 3;
    if (list.length < cap) {
      list.push({
        key: m.key,
        iconKey: m.iconKey || m.key,
        chassis: m.chassis || 'octagon',
        code: m.code,
        nameZh: m.nameZh,
        nameEn: m.nameEn,
        tier: m.tier,
      });
      map.set(r.user_id, list);
    }
  }
  return map;
}

export function getUserPublicMedals(db, userId) {
  const cfg = getEconomySettings(db);
  const cfgMap = new Map(cfg.medals.map((m) => [m.key, m]));
  const rows = db
    .prepare(
      `SELECT medal_key, source, note, equipped, equip_order, acquired_at
       FROM user_medals
       WHERE user_id = ?
       ORDER BY equipped DESC, equip_order ASC, acquired_at DESC`,
    )
    .all(userId);
  return rows
    .map((r) => {
      const m = cfgMap.get(r.medal_key);
      if (!m) return null;
      return {
        key: m.key,
        iconKey: m.iconKey || m.key,
        chassis: m.chassis || 'octagon',
        code: m.code,
        nameZh: m.nameZh,
        nameEn: m.nameEn,
        descZh: m.descZh,
        descEn: m.descEn,
        tier: m.tier,
        sourceType: m.sourceType,
        equipped: Boolean(r.equipped),
        equipOrder: Number(r.equip_order || 0),
        acquiredAt: r.acquired_at,
        note: r.note || '',
      };
    })
    .filter(Boolean);
}

export function adminGrantMedal(db, notify, { actor, targetQuery, medalKey, note = '', ip = '' }) {
  const cfg = getEconomySettings(db);
  const medal = getMedalConfig(cfg, medalKey);
  if (!medal) throw new ApiError(404, 'medal_not_found');

  const rawQ = String(targetQuery || '').trim().replace(/^@/, '');
  if (!rawQ) throw new ApiError(400, 'target_required');

  const numUid = /^[1-9]\d{0,11}$/.test(rawQ) ? Number(rawQ) : null;
  const user = numUid
    ? db.prepare('SELECT id, uid, username, display_name FROM users WHERE uid = ? OR id = ? LIMIT 1').get(numUid, rawQ)
    : db
        .prepare('SELECT id, uid, username, display_name FROM users WHERE LOWER(username) = LOWER(?) OR id = ? LIMIT 1')
        .get(rawQ, rawQ);
  if (!user) throw new ApiError(404, 'user_not_found');

  const nowIso = new Date().toISOString();
  const grantRes = withEconomyTx(db, () =>
    grantMedalTx(db, {
      userId: user.id,
      medalKey: medal.key,
      source: 'admin',
      grantedBy: actor.id,
      note: String(note || '站长特别颁授').slice(0, 160),
      nowIso,
    }),
  );

  if (!grantRes.granted) {
    throw new ApiError(409, 'medal_already_owned');
  }

  writeAuditLog(db, {
    user: actor,
    action: 'economy.medal_grant',
    targetType: 'user',
    targetId: user.id,
    detail: { username: user.username, medalKey: medal.key, note },
    ip,
  });

  if (notify) {
    try {
      dispatchEconomyNotification(db, notify, {
        recipientId: user.id,
        actorId: actor.id,
        type: 'coin_milestone',
        title: `获授荣誉勋章 · ${medal.nameZh} (${medal.code})`,
        excerpt: note ? `站长向你颁授勋章：${note}` : `站长向你颁授了「${medal.nameZh}」荣誉勋章。`,
        linkUrl: '/shanshi?tab=medals',
        amount: 0,
      });
    } catch {
      /* non-blocking */
    }
  }

  return {
    ok: true,
    user: { id: user.id, uid: user.uid, username: user.username, displayName: user.display_name || user.username },
    medalKey: medal.key,
  };
}

export function adminGrantAvatarFrame(db, notify, { actor, targetQuery, frameKey, note = '', ip = '' }) {
  const cfg = getEconomySettings(db);
  const cleanKey = String(frameKey || '').trim();
  if (!VALID_FRAME_KEYS.has(cleanKey)) throw new ApiError(400, 'invalid_avatar_frame');
  const frameItem = getShopItemConfig(cfg, cleanKey);
  if (!frameItem || frameItem.kind !== 'frame') throw new ApiError(404, 'shop_item_not_found');

  const rawQ = String(targetQuery || '').trim().replace(/^@/, '');
  if (!rawQ) throw new ApiError(400, 'target_required');

  const numUid = /^[1-9]\d{0,11}$/.test(rawQ) ? Number(rawQ) : null;
  const user = numUid
    ? db.prepare('SELECT id, uid, username, display_name, avatar_frame FROM users WHERE uid = ? OR id = ? LIMIT 1').get(numUid, rawQ)
    : db
        .prepare('SELECT id, uid, username, display_name, avatar_frame FROM users WHERE LOWER(username) = LOWER(?) OR id = ? LIMIT 1')
        .get(rawQ, rawQ);
  if (!user) throw new ApiError(404, 'user_not_found');

  const nowIso = new Date().toISOString();
  withEconomyTx(db, () => {
    const existing = db
      .prepare('SELECT quantity FROM user_inventory WHERE user_id = ? AND item_key = ?')
      .get(user.id, cleanKey);
    if (Number(existing?.quantity || 0) > 0) {
      throw new ApiError(409, 'item_already_owned');
    }
    addInventoryQtyTx(db, user.id, cleanKey, 1, nowIso);
    if (!user.avatar_frame) {
      db.prepare('UPDATE users SET avatar_frame = ?, updated_at = ? WHERE id = ?').run(cleanKey, nowIso, user.id);
    }
  });

  writeAuditLog(db, {
    user: actor,
    action: 'economy.frame_grant',
    targetType: 'user',
    targetId: user.id,
    detail: { username: user.username, frameKey: cleanKey, note },
    ip,
  });

  if (notify) {
    try {
      dispatchEconomyNotification(db, notify, {
        recipientId: user.id,
        actorId: actor.id,
        type: 'coin_milestone',
        title: `获赠典藏头像框 · ${frameItem.nameZh}`,
        excerpt: note ? `站长向你赠予头像框：${note}` : `站长向你赠予「${frameItem.nameZh}」永久头像框，可随时在我的行囊切换佩戴。`,
        linkUrl: '/shanshi?tab=bag',
        amount: 0,
      });
    } catch {
      /* non-blocking */
    }
  }

  return {
    ok: true,
    user: { id: user.id, uid: user.uid, username: user.username, displayName: user.display_name || user.username },
    frameKey: cleanKey,
  };
}

export function adminGrantCosmetic(db, notify, { actor, targetQuery, itemKey, note = '', ip = '' }) {
  const cfg = getEconomySettings(db);
  const cleanKey = String(itemKey || '').trim();
  const item = getShopItemConfig(cfg, cleanKey);
  if (!item || !COSMETIC_SHOP_KINDS.has(item.kind)) {
    throw new ApiError(400, 'invalid_cosmetic_key');
  }
  const slotMeta = COSMETIC_SLOT_META[item.kind];
  if (!slotMeta || !slotMeta.validSet.has(cleanKey)) {
    throw new ApiError(400, 'invalid_cosmetic_key');
  }

  const rawQ = String(targetQuery || '').trim().replace(/^@/, '');
  if (!rawQ) throw new ApiError(400, 'target_required');

  const numUid = /^[1-9]\d{0,11}$/.test(rawQ) ? Number(rawQ) : null;
  const user = numUid
    ? db
        .prepare(
          `SELECT id, uid, username, display_name, ${slotMeta.column} AS cur_style FROM users WHERE uid = ? OR id = ? LIMIT 1`,
        )
        .get(numUid, rawQ)
    : db
        .prepare(
          `SELECT id, uid, username, display_name, ${slotMeta.column} AS cur_style FROM users WHERE LOWER(username) = LOWER(?) OR id = ? LIMIT 1`,
        )
        .get(rawQ, rawQ);
  if (!user) throw new ApiError(404, 'user_not_found');

  const nowIso = new Date().toISOString();
  withEconomyTx(db, () => {
    const existing = db
      .prepare('SELECT quantity FROM user_inventory WHERE user_id = ? AND item_key = ?')
      .get(user.id, cleanKey);
    if (Number(existing?.quantity || 0) > 0) {
      throw new ApiError(409, 'item_already_owned');
    }
    addInventoryQtyTx(db, user.id, cleanKey, 1, nowIso);
    if (!user.cur_style) {
      db.prepare(`UPDATE users SET ${slotMeta.column} = ?, updated_at = ? WHERE id = ?`).run(
        cleanKey,
        nowIso,
        user.id,
      );
    }
  });

  writeAuditLog(db, {
    user: actor,
    action: 'economy.cosmetic_grant',
    targetType: 'user',
    targetId: user.id,
    detail: { username: user.username, itemKey: cleanKey, kind: item.kind, note },
    ip,
  });

  if (notify) {
    try {
      dispatchEconomyNotification(db, notify, {
        recipientId: user.id,
        actorId: actor.id,
        type: 'coin_milestone',
        title: `获赠永久${slotMeta.labelZh} · ${item.nameZh}`,
        excerpt: note
          ? `站长向你赠予${slotMeta.labelZh}：${note}`
          : `站长向你赠予永久${slotMeta.labelZh}「${item.nameZh}」，可随时在我的行囊装扮衣橱切换佩戴。`,
        linkUrl: '/shanshi?tab=bag',
        amount: 0,
      });
    } catch {
      /* non-blocking */
    }
  }

  return {
    ok: true,
    user: { id: user.id, uid: user.uid, username: user.username, displayName: user.display_name || user.username },
    itemKey: cleanKey,
    kind: item.kind,
  };
}

export function adminRevokeMedal(db, notify, { actor, userId, medalKey, ip = '' }) {
  const cfg = getEconomySettings(db);
  const medal = getMedalConfig(cfg, medalKey);
  const res = db.prepare('DELETE FROM user_medals WHERE user_id = ? AND medal_key = ?').run(userId, medalKey);
  if (Number(res.changes || 0) === 0) throw new ApiError(404, 'medal_not_owned');
  writeAuditLog(db, {
    user: actor,
    action: 'economy.medal_revoke',
    targetType: 'user',
    targetId: userId,
    detail: { medalKey },
    ip,
  });
  if (notify) {
    try {
      const medalLabel = medal ? `${medal.nameZh} (${medal.code})` : medalKey;
      dispatchEconomyNotification(db, notify, {
        recipientId: userId,
        actorId: actor?.id || null,
        type: 'coin_admin_adjust',
        title: `荣誉勋章已撤回 · ${medalLabel}`,
        excerpt: `管理员已撤回你的「${medal ? medal.nameZh : medalKey}」荣誉勋章展示资格。`,
        linkUrl: '/shanshi?tab=medals',
        amount: 0,
      });
    } catch {
      /* non-blocking */
    }
  }
  return { ok: true };
}

/**
 * Retroactively evaluate all enabled achievement medals across every active user
 * (including Founding Member Top-N & any newly created admin dynamic rule medals).
 */
export function adminSyncAllAchievementMedals(db, notify, { actor, ip = '' }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled) throw new ApiError(403, 'economy_disabled');

  const activeUsers = db
    .prepare("SELECT id FROM users WHERE status = 'active' AND COALESCE(is_ai, 0) = 0 ORDER BY created_at ASC, rowid ASC")
    .all();

  const grantedByMedal = {};
  let grantedTotal = 0;
  let affectedUsers = 0;
  const nowDate = new Date();

  for (const u of activeUsers) {
    const res = checkAndGrantAchievementMedals(db, notify, u.id, { nowDate, includeFounding: true });
    if (res.newlyGranted.length > 0) {
      affectedUsers += 1;
      for (const m of res.newlyGranted) {
        grantedTotal += 1;
        grantedByMedal[m.key] = (grantedByMedal[m.key] || 0) + 1;
      }
    }
  }

  writeAuditLog(db, {
    user: actor,
    action: 'economy.medal_sync_all',
    targetType: 'settings',
    targetId: 'economy.medals',
    detail: { scannedUsers: activeUsers.length, affectedUsers, grantedTotal, grantedByMedal },
    ip,
  });

  return {
    ok: true,
    scannedUsers: activeUsers.length,
    affectedUsers,
    grantedTotal,
    grantedByMedal,
  };
}

export function getAdminMarketOverview(db) {
  const cfg = getEconomySettings(db);
  const itemSales = db
    .prepare(
      `SELECT ref_id AS itemKey, COUNT(*) AS orders,
              COALESCE(SUM(ABS(delta)), 0) AS totalSpent
       FROM coin_ledger
       WHERE kind IN ('shop_purchase', 'frame_purchase', 'cosmetic_purchase', 'custom_seal', 'redeem_invite_quota', 'redeem_circle_quota', 'change_username')
       GROUP BY ref_id`,
    )
    .all();
  const itemSalesMap = new Map(itemSales.map((r) => [r.itemKey, r]));

  const medalStats = db
    .prepare(
      `SELECT medal_key AS medalKey, COUNT(*) AS holders,
              SUM(CASE WHEN equipped = 1 THEN 1 ELSE 0 END) AS equippedCount
       FROM user_medals
       GROUP BY medal_key`,
    )
    .all();
  const medalStatsMap = new Map(medalStats.map((r) => [r.medalKey, r]));

  const recentMedalGrants = db
    .prepare(
      `SELECT um.id, um.user_id, um.medal_key, um.source, um.note, um.equipped, um.acquired_at,
              u.uid, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.email
       FROM user_medals um
       JOIN users u ON u.id = um.user_id
       ORDER BY um.acquired_at DESC
       LIMIT 30`,
    )
    .all();

  return {
    shopItems: cfg.shopItems.map((i) => {
      const st = itemSalesMap.get(i.key);
      return {
        ...i,
        orders: Number(st?.orders || 0),
        totalSpent: Number(st?.totalSpent || 0),
      };
    }),
    medals: cfg.medals.map((m) => {
      const st = medalStatsMap.get(m.key);
      return {
        ...m,
        iconKey: m.iconKey || m.key,
        chassis: m.chassis || 'octagon',
        category: m.category || 'community',
        isBuiltin: BUILTIN_MEDAL_KEYS.has(m.key),
        ruleOperator: m.autoRule ? getMedalRuleOperator(m.autoRule) : 'gte',
        holdersCount: Number(st?.holders || 0),
        equippedCount: Number(st?.equippedCount || 0),
      };
    }),
    autoRules: MEDAL_AUTO_RULES,
    iconKeys: MEDAL_ICON_KEYS,
    recentMedalGrants: recentMedalGrants.map((r) => ({
      id: r.id,
      userId: r.user_id,
      uid: r.uid ?? null,
      username: r.username,
      displayName: r.display_name || r.username,
      avatarUrl: r.avatar_url || gravatarAvatarUrl(r.email) || '',
      avatarFrame: r.avatar_frame || '',
      medalKey: r.medal_key,
      source: r.source,
      note: r.note || '',
      equipped: Boolean(r.equipped),
      acquiredAt: r.acquired_at,
    })),
  };
}

/* ── 3. UID Vanity Market (Deeply Integrated with Existing UID Vault) ─────── */

export function quoteCustomUid(db, rawUid) {
  const cfg = getEconomySettings(db);
  const uid = parsePositiveUid(rawUid);
  if (!uid) throw new ApiError(400, 'invalid_uid');

  const evalRes = evaluateUid(db, uid);
  if (evalRes.holder) {
    return {
      uid,
      purchasable: false,
      reason: 'uid_taken',
      isVanityUid: evalRes.isVanityUid,
      uidLabel: evalRes.uidLabel,
      price: 0,
      mode: null,
    };
  }

  // 1. Check exact reservation listing
  const exactRow = db
    .prepare(
      `SELECT id, label, note, for_sale, coin_price
       FROM uid_reservations
       WHERE enabled = 1 AND action = 'reserve' AND kind = 'exact' AND uid_start = ? AND uid_end = ?
       LIMIT 1`,
    )
    .get(uid, uid);

  if (exactRow) {
    if (Number(exactRow.for_sale) === 1 && Number(exactRow.coin_price) > 0) {
      return {
        uid,
        purchasable: true,
        reason: 'ok',
        isVanityUid: true,
        uidLabel: exactRow.label || evalRes.uidLabel || '精选靓号',
        note: exactRow.note || '',
        price: Number(exactRow.coin_price),
        mode: 'exact_listing',
        reservationId: exactRow.id,
      };
    }
    return {
      uid,
      purchasable: false,
      reason: 'uid_reserved_not_for_sale',
      isVanityUid: true,
      uidLabel: exactRow.label || evalRes.uidLabel || '保留靓号',
      price: 0,
      mode: null,
    };
  }

  // 2. If inside a protected reserved range (e.g., 1-99) without explicit release, forbid self-pick
  if (evalRes.matchedReservation && evalRes.matchedReservation.kind === 'range' && !evalRes.releasedOverride) {
    return {
      uid,
      purchasable: false,
      reason: 'uid_reserved_range',
      isVanityUid: true,
      uidLabel: evalRes.matchedReservation.label || '保留号段',
      price: 0,
      mode: null,
    };
  }

  // 3. Check matched rules for self-pick pricing
  if (cfg.uidMarket.allowSelfPickGlobal && evalRes.matchedRules && evalRes.matchedRules.length > 0) {
    const ids = evalRes.matchedRules.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(',');
    const ruleRows = db
      .prepare(
        `SELECT id, name, tier_label, allow_self_pick, sale_price
         FROM uid_rules
         WHERE id IN (${placeholders}) AND enabled = 1`,
      )
      .all(...ids);

    const sellable = ruleRows.filter((r) => Number(r.allow_self_pick) === 1 && Number(r.sale_price) > 0);
    if (sellable.length > 0) {
      sellable.sort((a, b) => Number(b.sale_price) - Number(a.sale_price));
      const best = sellable[0];
      return {
        uid,
        purchasable: true,
        reason: 'ok',
        isVanityUid: true,
        uidLabel: best.tier_label || best.name || '定制靓号',
        ruleName: best.name,
        price: Number(best.sale_price),
        mode: 'rule_self_pick',
        ruleId: best.id,
      };
    }

    return {
      uid,
      purchasable: false,
      reason: 'uid_rule_not_for_sale',
      isVanityUid: true,
      uidLabel: evalRes.uidLabel || '规则靓号',
      price: 0,
      mode: null,
    };
  }

  return {
    uid,
    purchasable: false,
    reason: 'uid_not_vanity',
    isVanityUid: false,
    uidLabel: '',
    price: 0,
    mode: null,
  };
}

function seededShuffle(items, seed = 0) {
  const arr = items.slice();
  if (arr.length <= 1) return arr;
  let s = ((Number(seed) || 0) * 2654435761 + 1013904223) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function matchesDigitFilter(uid, digitsFilter) {
  if (!digitsFilter || digitsFilter === 'all') return true;
  const len = String(uid).length;
  if (digitsFilter === 'short') return len <= 3;
  if (digitsFilter === '4') return len === 4;
  if (digitsFilter === 'long') return len >= 5;
  return true;
}

/**
 * Build candidate UIDs for a single enabled self-pick rule (builtin or custom template).
 * Every candidate is later strictly verified by `quoteCustomUid(db, uid)` so taken/reserved/
 * exact-listed UIDs are never exposed as rule self-pick items.
 */
function buildCandidatesForRule(rule, seed = 0) {
  const out = [];
  const seen = new Set();
  const push = (n) => {
    const uid = parsePositiveUid(n);
    if (!uid || seen.has(uid)) return;
    seen.add(uid);
    out.push(uid);
  };

  if (rule.kind === 'builtin') {
    switch (rule.pattern) {
      case 'len:1':
        for (let i = 1; i <= 9; i++) push(i);
        break;
      case 'len:2':
        for (let i = 10; i <= 99; i++) push(i);
        break;
      case 'len:3': {
        // Put memorable / auspicious 3-digit numbers first on seed 0, then all 100..999
        const featured = [
          100, 101, 108, 110, 111, 118, 123, 128, 168, 188, 199,
          200, 202, 222, 233, 256, 288, 300, 333, 365, 369, 388,
          404, 444, 500, 512, 518, 555, 588, 600, 618, 668, 688,
          700, 707, 777, 789, 800, 808, 818, 868, 886, 899, 900, 918, 968, 988, 998, 999,
        ];
        const rest = [];
        for (let i = 100; i <= 999; i++) {
          if (!featured.includes(i)) rest.push(i);
        }
        const ordered =
          seed === 0
            ? [...featured, ...seededShuffle(rest, 7)]
            : seededShuffle([...featured, ...rest], seed + 31);
        for (const n of ordered) push(n);
        return out;
      }
      case 'all_same': {
        const digits = [8, 6, 9, 1, 2, 3, 5, 7, 4];
        for (const len of [3, 4, 5, 6, 2]) {
          for (const d of digits) push(Number(String(d).repeat(len)));
        }
        break;
      }
      case 'aaabbb': {
        const digits = [8, 6, 9, 1, 2, 3, 5, 7, 0, 4];
        for (const a of digits) {
          if (a === 0) continue;
          for (const b of digits) {
            if (b === a) continue;
            push(Number(`${String(a).repeat(3)}${String(b).repeat(3)}`));
          }
        }
        break;
      }
      case 'aabb_multi': {
        const digits = [8, 6, 9, 1, 2, 3, 5, 7, 0, 4];
        for (const a of digits) {
          if (a === 0) continue;
          for (const b of digits) {
            if (b === a) continue;
            push(Number(`${a}${a}${b}${b}`));
          }
        }
        // Add 6-digit AABBCC selections for 5+ digit filter
        const triples = [
          [1, 2, 3], [6, 8, 9], [8, 8, 6], [2, 3, 4], [5, 6, 8], [1, 6, 8], [9, 8, 6],
          [3, 6, 9], [1, 8, 9], [2, 6, 8], [6, 6, 8], [7, 8, 9], [5, 2, 0], [8, 6, 0],
        ];
        for (const [a, b, c] of triples) {
          if (new Set([a, b, c]).size >= 2) push(Number(`${a}${a}${b}${b}${c}${c}`));
        }
        break;
      }
      case 'abab_multi': {
        const digits = [8, 6, 9, 1, 2, 3, 5, 7, 0, 4];
        for (const a of digits) {
          if (a === 0) continue;
          for (const b of digits) {
            if (b === a) continue;
            push(Number(`${a}${b}${a}${b}`));
          }
        }
        // Add 6-digit ABCABC selections for 5+ digit filter
        const chunks = [
          '123', '688', '868', '520', '168', '233', '369', '789', '808', '918', '618', '518',
          '108', '202', '321', '987', '654', '886',
        ];
        for (const ch of chunks) push(Number(`${ch}${ch}`));
        break;
      }
      case 'palindrome': {
        const digits = [8, 6, 9, 1, 2, 3, 5, 7, 0, 4];
        for (const a of digits) {
          if (a === 0) continue;
          for (const b of digits) {
            if (b === a) continue;
            push(Number(`${a}${b}${b}${a}`));
          }
        }
        // Add 5-digit ABCBA selections for 5+ digit filter
        const five = [
          12321, 68086, 86068, 52025, 16861, 88088, 98089, 10801, 23432, 36963,
          61816, 81818, 91819, 13531, 25852, 78987, 96369, 80808,
        ];
        for (const n of five) push(n);
        break;
      }
      case 'seq_any': {
        for (const len of [4, 5, 6]) {
          for (let start = 1; start + len - 1 <= 9; start++) {
            let s = '';
            for (let k = 0; k < len; k++) s += String(start + k);
            push(Number(s));
          }
          for (let start = 9; start - len + 1 >= 0; start--) {
            let s = '';
            for (let k = 0; k < len; k++) s += String(start - k);
            push(Number(s));
          }
        }
        break;
      }
      case 'round_zero': {
        for (const zeros of [3, 4, 5]) {
          for (const d of [8, 6, 9, 1, 2, 3, 5, 7, 4]) {
            push(Number(`${d}${'0'.repeat(zeros)}`));
          }
        }
        break;
      }
      case 'tail_repeat_3': {
        const heads = [1, 2, 3, 5, 6, 7, 8, 9, 4];
        const tails = [8, 6, 9, 1, 2, 3, 5, 7, 0, 4];
        for (const t of tails) {
          for (const h of heads) {
            if (h === t) continue;
            push(Number(`${h}${t}${t}${t}`));
          }
        }
        for (const prefix of [10, 12, 16, 18, 20, 28, 36, 52, 66, 88, 99]) {
          for (const t of [8, 6, 9, 1]) push(Number(`${prefix}${t}${t}${t}`));
        }
        break;
      }
      default:
        break;
    }
  } else {
    // Custom template rule: expand diverse concrete matches
    for (const s of sampleTemplateMatches(rule.pattern, 12)) push(s);
    const parsed = validateUidTemplate(rule.pattern);
    if (parsed.valid) {
      const { hasLead, hasTrail, core } = parsed;
      const vars = Array.from(new Set([...core].filter((c) => c >= 'A' && c <= 'Z')));
      const baseDigits = ['8', '6', '9', '1', '2', '3', '5', '7', '0', '4'];
      for (let attempt = 0; attempt < 96 && out.length < 48; attempt++) {
        const pool = seededShuffle(baseDigits, attempt + seed * 17 + 13);
        const map = new Map();
        const used = new Set();
        let ok = true;
        for (const ch of vars) {
          const nonZero = !hasLead && core[0] === ch;
          const pick = pool.find((d) => !used.has(d) && (!nonZero || d !== '0'));
          if (!pick) {
            ok = false;
            break;
          }
          map.set(ch, pick);
          used.add(pick);
        }
        if (!ok) continue;
        let built = '';
        for (let i = 0; i < core.length; i++) {
          const ch = core[i];
          if (ch === '?') built += pool[(i + attempt) % pool.length];
          else if (ch >= '0' && ch <= '9') built += ch;
          else built += map.get(ch);
        }
        if (hasLead) built = `${(attempt % 9) + 1}${built}`;
        if (hasTrail) built = `${built}${(attempt * 3 + 1) % 10}`;
        if (/^0/.test(built)) continue;
        if (matchUidTemplate(built, rule.pattern)) push(Number(built));
      }
    }
  }

  return seed === 0 ? out : seededShuffle(out, seed + 17);
}

/**
 * Live verified pool of purchasable self-pick rule UIDs for the UID Vault shelf.
 */
export function getUidRulePool(
  db,
  { ruleId = '', digits = 'all', seed = 0, limit = 18 } = {},
) {
  const cfg = getEconomySettings(db);
  const safeLimit = Math.max(1, Math.min(36, Math.floor(Number(limit) || 18)));
  const safeSeed = Math.max(0, Math.floor(Number(seed) || 0));
  if (!cfg.enabled || !cfg.uidMarket.enabled || !cfg.uidMarket.allowSelfPickGlobal) {
    return { items: [], hasMore: false, seed: safeSeed };
  }

  const rules = db
    .prepare(
      `SELECT id, rule_key, name, kind, pattern, description, tier_label, sale_price
       FROM uid_rules
       WHERE enabled = 1 AND allow_self_pick = 1 AND sale_price > 0
       ORDER BY sale_price ASC, sort_order ASC`,
    )
    .all();

  const targetRules = ruleId ? rules.filter((r) => r.id === ruleId) : rules;
  if (targetRules.length === 0) {
    return { items: [], hasMore: false, seed: safeSeed };
  }

  const queues = targetRules.map((rule) => ({
    rule,
    candidates: buildCandidatesForRule(rule, safeSeed).filter((uid) => matchesDigitFilter(uid, digits)),
    cursor: 0,
  }));

  const items = [];
  const seenUids = new Set();
  let extraAvailable = false;
  const maxTotalChecks = 1200;
  let checks = 0;

  while (items.length < safeLimit + 1 && checks < maxTotalChecks) {
    let progressed = false;
    for (const q of queues) {
      while (q.cursor < q.candidates.length && checks < maxTotalChecks) {
        const uid = q.candidates[q.cursor++];
        checks++;
        if (seenUids.has(uid)) continue;
        const quote = quoteCustomUid(db, uid);
        if (!quote.purchasable || quote.mode !== 'rule_self_pick') continue;
        // When filtering by a specific rule, only include UIDs priced by that rule to avoid price mismatch
        if (ruleId && quote.ruleId !== ruleId) continue;
        seenUids.add(uid);
        if (items.length < safeLimit) {
          items.push({
            id: `rule:${quote.ruleId || q.rule.id}:${uid}`,
            uid,
            label: quote.uidLabel || q.rule.tier_label || '定制靓号',
            note: quote.ruleName || q.rule.name || '',
            price: Number(quote.price),
            digits: String(uid).length,
            source: 'rule_self_pick',
            ruleId: quote.ruleId || q.rule.id,
            ruleName: quote.ruleName || q.rule.name,
          });
        } else {
          extraAvailable = true;
        }
        progressed = true;
        break;
      }
      if (items.length >= safeLimit && extraAvailable) break;
    }
    if (!progressed) break;
  }

  return {
    items,
    hasMore: extraAvailable,
    seed: safeSeed,
  };
}

function matchRuleFast(uidStr, rule) {
  return rule.kind === 'builtin'
    ? matchBuiltinRule(uidStr, rule.pattern)
    : matchUidTemplate(uidStr, rule.pattern);
}

function matchesPriceBand(price, priceBand) {
  if (!priceBand || priceBand === 'all') return true;
  if (priceBand === 'lte400') return price <= 400;
  if (priceBand === '401_800') return price > 400 && price <= 800;
  if (priceBand === 'gt800') return price > 800;
  return true;
}

/**
 * Build the complete live-verified catalog of all currently purchasable vanity UIDs:
 * both curated exact listings (`uid_reservations` with `for_sale = 1`) and every
 * enabled self-pick rule pool (`uid_rules` with `allow_self_pick = 1`), evaluated
 * strictly with the same precedence rules as `quoteCustomUid`.
 */
function buildFullSellableUidCatalog(db, cfg, { seed = 0, exactQueryUid = null } = {}) {
  const takenUids = new Set(
    db
      .prepare('SELECT uid FROM users WHERE uid IS NOT NULL')
      .all()
      .map((r) => Number(r.uid)),
  );

  const allResv = db
    .prepare(
      `SELECT id, action, kind, uid_start, uid_end, label, note, for_sale, coin_price
       FROM uid_reservations
       WHERE enabled = 1
       ORDER BY coin_price ASC, uid_start ASC`,
    )
    .all();

  const reserves = allResv.filter((r) => r.action === 'reserve');
  const releases = allResv.filter((r) => r.action === 'release');
  const rangeReserves = reserves.filter((r) => r.kind === 'range');

  const exactReserveMap = new Map();
  for (const r of reserves) {
    if (r.kind === 'exact' && r.uid_start === r.uid_end && !exactReserveMap.has(Number(r.uid_start))) {
      exactReserveMap.set(Number(r.uid_start), r);
    }
  }

  const allEnabledRules = db
    .prepare(
      `SELECT id, rule_key, name, kind, pattern, description, tier_label, allow_self_pick, sale_price, sort_order
       FROM uid_rules
       WHERE enabled = 1
       ORDER BY sort_order ASC, created_at ASC`,
    )
    .all();

  const sellableRules = cfg.uidMarket.allowSelfPickGlobal
    ? allEnabledRules
        .filter((r) => Number(r.allow_self_pick) === 1 && Number(r.sale_price) > 0)
        .sort((a, b) => Number(a.sale_price) - Number(b.sale_price) || Number(a.sort_order) - Number(b.sort_order))
    : [];

  const exactItems = [];
  const seenUids = new Set();

  // 1. Station curated exact listings (`uid_reservations` for_sale = 1)
  for (const r of reserves) {
    if (r.kind !== 'exact' || r.uid_start !== r.uid_end) continue;
    if (Number(r.for_sale) !== 1 || Number(r.coin_price) <= 0) continue;
    const uid = Number(r.uid_start);
    if (takenUids.has(uid) || seenUids.has(uid)) continue;
    seenUids.add(uid);
    const meta = classifyUidVanity(db, uid);
    exactItems.push({
      id: r.id,
      uid,
      label: r.label || meta.uidLabel || '精选靓号',
      note: r.note || '',
      price: Number(r.coin_price),
      digits: String(uid).length,
      source: 'exact_listing',
      ruleId: null,
      ruleKey: null,
      ruleName: '',
    });
  }

  // 2. All active sellable rule pools (`uid_rules` allow_self_pick = 1)
  const ruleBuckets = new Map(sellableRules.map((r) => [r.id, []]));

  const evaluateAndAttachRuleCandidate = (uid) => {
    if (!uid || seenUids.has(uid) || takenUids.has(uid)) return;
    if (exactReserveMap.has(uid)) return;
    const inRange = rangeReserves.some((rr) => uid >= rr.uid_start && uid <= rr.uid_end);
    if (inRange && !releases.some((rel) => uid >= rel.uid_start && uid <= rel.uid_end)) return;

    const uidStr = String(uid);
    const matchedSellable = [];
    for (const rule of allEnabledRules) {
      if (Number(rule.allow_self_pick) !== 1 || Number(rule.sale_price) <= 0) continue;
      if (matchRuleFast(uidStr, rule)) matchedSellable.push(rule);
    }
    if (!matchedSellable.length) return;
    matchedSellable.sort((a, b) => Number(b.sale_price) - Number(a.sale_price));
    const best = matchedSellable[0];
    seenUids.add(uid);
    const bucket = ruleBuckets.get(best.id);
    if (!bucket) return;
    bucket.push({
      id: `rule:${best.id}:${uid}`,
      uid,
      label: best.tier_label || best.name || '定制靓号',
      note: best.name || best.description || '',
      price: Number(best.sale_price),
      digits: uidStr.length,
      source: 'rule_self_pick',
      ruleId: best.id,
      ruleKey: best.rule_key || null,
      ruleName: best.name || '',
    });
  };

  if (cfg.enabled && cfg.uidMarket.enabled && cfg.uidMarket.allowSelfPickGlobal) {
    for (const rule of sellableRules) {
      const candidates = buildCandidatesForRule(rule, seed);
      for (const uid of candidates) {
        evaluateAndAttachRuleCandidate(uid);
      }
    }

    // If user typed a specific valid positive UID matching a sellable rule outside default candidates, surface it seamlessly
    if (exactQueryUid && !seenUids.has(exactQueryUid)) {
      evaluateAndAttachRuleCandidate(exactQueryUid);
    }
  }

  // 3. Interleave rule buckets round-robin so default "featured" browse showcases all active patterns evenly
  const interleavedRuleItems = [];
  const activeBuckets = sellableRules.map((r) => ruleBuckets.get(r.id) || []).filter((arr) => arr.length > 0);
  const cursors = activeBuckets.map(() => 0);
  let remaining = activeBuckets.reduce((acc, arr) => acc + arr.length, 0);
  while (remaining > 0) {
    for (let i = 0; i < activeBuckets.length; i++) {
      if (cursors[i] < activeBuckets[i].length) {
        interleavedRuleItems.push(activeBuckets[i][cursors[i]++]);
        remaining--;
      }
    }
  }

  const allItems = [...exactItems, ...interleavedRuleItems];
  const selfPickRules = sellableRules.map((r) => ({
    id: r.id,
    ruleKey: r.rule_key || null,
    name: r.name,
    pattern: r.pattern,
    description: r.description || '',
    tierLabel: r.tier_label || '靓号',
    salePrice: Number(r.sale_price),
  }));

  return {
    exactItems,
    interleavedRuleItems,
    allItems,
    selfPickRules,
  };
}

export function getUidMarketCatalog(
  db,
  userId = null,
  {
    nowDate = new Date(),
    seed = 0,
    category = 'all',
    digits = 'all',
    q = '',
    noFour = false,
    priceBand = 'all',
    affordableOnly = false,
    sort = 'featured',
    offset = 0,
    limit = 24,
  } = {},
) {
  const cfg = getEconomySettings(db);
  const nowMs = (nowDate instanceof Date ? nowDate : new Date(nowDate)).getTime();
  const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));
  const safeLimit = Math.max(1, Math.min(60, Math.floor(Number(limit) || 24)));
  const cleanQ = String(q || '').trim().slice(0, 24);
  const qLower = cleanQ.toLowerCase();
  const qDigits = cleanQ.replace(/^#/, '');
  const exactQueryUid = /^[1-9]\d{0,11}$/.test(qDigits) ? parsePositiveUid(qDigits) : null;

  let userState = null;
  if (userId) {
    const u = db
      .prepare('SELECT id, uid, coin_balance, coin_level, last_uid_purchase_at FROM users WHERE id = ?')
      .get(userId);
    if (u) {
      const uidMeta = classifyUidVanity(db, u.uid);
      let nextPurchaseAt = null;
      if (u.last_uid_purchase_at && cfg.uidMarket.cooldownDays > 0) {
        const availMs = Date.parse(u.last_uid_purchase_at) + cfg.uidMarket.cooldownDays * 24 * 3600 * 1000;
        if (Number.isFinite(availMs) && availMs > nowMs) {
          nextPurchaseAt = new Date(availMs).toISOString();
        }
      }
      userState = {
        currentUid: uidMeta.uid,
        isVanityUid: uidMeta.isVanityUid,
        uidLabel: uidMeta.uidLabel,
        balance: Number(u.coin_balance || 0),
        level: Number(u.coin_level || 1),
        nextPurchaseAt,
      };
    }
  }

  const { exactItems, interleavedRuleItems, allItems, selfPickRules } =
    cfg.enabled && cfg.uidMarket.enabled
      ? buildFullSellableUidCatalog(db, cfg, { seed, exactQueryUid })
      : { exactItems: [], interleavedRuleItems: [], allItems: [], selfPickRules: [] };

  // Apply non-category filters first so category facets reflect live counts under active constraints
  const preCategoryItems = allItems.filter((item) => {
    if (!matchesDigitFilter(item.uid, digits)) return false;
    if (noFour && String(item.uid).includes('4')) return false;
    if (!matchesPriceBand(item.price, priceBand)) return false;
    if (affordableOnly && userState && item.price > userState.balance) return false;
    if (cleanQ) {
      const uidStr = String(item.uid);
      const hitUid = qDigits ? uidStr.includes(qDigits) : false;
      const hitLabel = item.label.toLowerCase().includes(qLower);
      const hitNote = item.note.toLowerCase().includes(qLower);
      if (!hitUid && !hitLabel && !hitNote) return false;
    }
    return true;
  });

  // Compute live category facets
  let exactFacetCount = 0;
  const ruleFacetCounts = new Map(selfPickRules.map((r) => [r.id, 0]));
  for (const item of preCategoryItems) {
    if (item.source === 'exact_listing') {
      exactFacetCount++;
    } else if (item.ruleId && ruleFacetCounts.has(item.ruleId)) {
      ruleFacetCounts.set(item.ruleId, (ruleFacetCounts.get(item.ruleId) || 0) + 1);
    }
  }

  // Apply category filter
  let filteredItems = preCategoryItems;
  if (category === 'exact') {
    filteredItems = preCategoryItems.filter((i) => i.source === 'exact_listing');
  } else if (typeof category === 'string' && category.startsWith('rule:')) {
    const targetRuleId = category.slice(5);
    filteredItems = preCategoryItems.filter((i) => i.source === 'rule_self_pick' && i.ruleId === targetRuleId);
  }

  // Promote exact numeric search hit to top when present
  const sortedItems = filteredItems.slice();
  if (sort === 'price_asc') {
    sortedItems.sort((a, b) => a.price - b.price || a.uid - b.uid);
  } else if (sort === 'price_desc') {
    sortedItems.sort((a, b) => b.price - a.price || a.uid - b.uid);
  } else if (sort === 'uid_asc') {
    sortedItems.sort((a, b) => a.uid - b.uid);
  } else if (sort === 'digits_asc') {
    sortedItems.sort((a, b) => a.digits - b.digits || a.price - b.price || a.uid - b.uid);
  }

  if (exactQueryUid) {
    const idx = sortedItems.findIndex((i) => i.uid === exactQueryUid);
    if (idx > 0) {
      const [hit] = sortedItems.splice(idx, 1);
      sortedItems.unshift(hit);
    }
  }

  const pagedItems = sortedItems.slice(safeOffset, safeOffset + safeLimit);

  return {
    enabled: cfg.enabled && cfg.uidMarket.enabled,
    config: cfg.uidMarket,
    listings: exactItems,
    ruleListings: interleavedRuleItems.slice(0, 18),
    rulePoolHasMore: interleavedRuleItems.length > 18,
    selfPickRules,
    userState,
    catalog: {
      items: pagedItems,
      total: sortedItems.length,
      totalAll: allItems.length,
      offset: safeOffset,
      limit: safeLimit,
      hasMore: safeOffset + pagedItems.length < sortedItems.length,
      facets: {
        all: preCategoryItems.length,
        exact: exactFacetCount,
        rules: selfPickRules.map((r) => ({
          id: r.id,
          ruleKey: r.ruleKey,
          name: r.name,
          tierLabel: r.tierLabel,
          salePrice: r.salePrice,
          count: ruleFacetCounts.get(r.id) || 0,
        })),
      },
    },
  };
}

export function purchaseMarketUid(db, notify, { userId, targetUid, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.uidMarket.enabled) throw new ApiError(403, 'uid_market_disabled');

  const uid = parsePositiveUid(targetUid);
  if (!uid) throw new ApiError(400, 'invalid_uid');

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const nowMs = Date.parse(nowIso);
  const bizDate = getBizDate(nowIso, cfg.timezone);

  const result = withEconomyTx(db, () => {
    const user = db
      .prepare(
        "SELECT id, uid, username, display_name, coin_balance, coin_level, last_uid_purchase_at FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');
    if (Number(user.uid) === uid) throw new ApiError(400, 'uid_already_yours');

    if (Number(user.coin_level || 1) < cfg.uidMarket.minLevel) {
      throw new ApiError(403, 'level_required_for_uid_market', {
        requiredLevel: cfg.uidMarket.minLevel,
        currentLevel: Number(user.coin_level || 1),
      });
    }

    if (user.last_uid_purchase_at && cfg.uidMarket.cooldownDays > 0) {
      const availMs = Date.parse(user.last_uid_purchase_at) + cfg.uidMarket.cooldownDays * 24 * 3600 * 1000;
      if (Number.isFinite(availMs) && availMs > nowMs) {
        throw new ApiError(429, 'uid_purchase_cooldown', {
          nextAvailableAt: new Date(availMs).toISOString(),
        });
      }
    }

    const quote = quoteCustomUid(db, uid);
    if (!quote.purchasable) {
      throw new ApiError(409, quote.reason || 'uid_not_purchasable');
    }

    // Re-check holder inside write tx
    const taken = db.prepare('SELECT id FROM users WHERE uid = ? LIMIT 1').get(uid);
    if (taken) throw new ApiError(409, 'uid_taken');

    const spend = applyLedgerDelta(db, {
      userId,
      delta: -quote.price,
      kind: 'uid_purchase',
      category: 'uid_market',
      countsTowardDailyCap: false,
      bizDate,
      refType: 'uid',
      refId: String(uid),
      note: `山石靓号阁购得 UID ${uid}（${quote.uidLabel || '靓号'}，原 UID ${user.uid ?? '无'}）`,
      meta: {
        previousUid: user.uid ?? null,
        newUid: uid,
        mode: quote.mode,
        label: quote.uidLabel || '',
      },
      idempotencyKey: `uid_buy:${userId}:${uid}:${randomUUID()}`,
      createdAt: nowIso,
    });

    db.prepare('UPDATE users SET uid = ?, last_uid_purchase_at = ?, updated_at = ? WHERE id = ?').run(
      uid,
      nowIso,
      nowIso,
      userId,
    );

    if (quote.mode === 'exact_listing' && quote.reservationId) {
      db.prepare('UPDATE uid_reservations SET sold_at = ?, sold_to = ?, updated_at = ? WHERE id = ?').run(
        nowIso,
        userId,
        nowIso,
        quote.reservationId,
      );
    }

    return {
      ok: true,
      previousUid: user.uid ?? null,
      uid,
      uidLabel: quote.uidLabel,
      cost: quote.price,
      balanceAfter: spend.balanceAfter,
    };
  });

  invalidateUidCache(db);

  if (notify) {
    try {
      dispatchEconomyNotification(db, notify, {
        recipientId: userId,
        type: 'coin_milestone',
        title: `成功启用新靓号 · UID ${uid}`,
        excerpt: `消耗 ${result.cost} ${cfg.currencyNameZh} 购得专属靓号 UID ${uid}，全站数字名片已即时生效。`,
        linkUrl: '/me',
        amount: 0,
      });
    } catch {
      /* non-blocking */
    }
  }

  return result;
}
