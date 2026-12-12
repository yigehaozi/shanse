// Dynamic configuration model & pure helpers for the 「山石 (Shanshi · SS)」 community economy.
// Every reward amount, sink price, cooldown, cap, burn/split rate, notification threshold,
// level ladder (levels[]), 84 shop items/frames (shopItems[]), and 127+ medals (medals[])
// is dynamically configurable in site_settings.economy.

import {
  BUILTIN_MEDAL_KEYS,
  DEFAULT_MEDALS,
  MEDAL_AUTO_RULE_MAP,
  MEDAL_AUTO_RULES,
  MEDAL_ICON_KEYS,
  VALID_MEDAL_AUTO_RULES,
  VALID_MEDAL_CATEGORIES,
  VALID_MEDAL_CHASSIS,
  VALID_MEDAL_ICON_KEYS,
  getMedalRuleOperator,
  isMedalRuleSatisfied,
} from './economy-catalog-medals.mjs';
import {
  BUILTIN_SHOP_ITEM_KEYS,
  COSMETIC_META_MAP,
  COSMETIC_SHOP_KINDS,
  DEFAULT_AVATAR_FRAMES,
  DEFAULT_CARD_THEMES,
  DEFAULT_COSMETIC_ITEMS,
  DEFAULT_FLOOR_STYLES,
  DEFAULT_FUNCTIONAL_ITEMS,
  DEFAULT_NAME_STYLES,
  DEFAULT_SEAL_STYLES,
  DEFAULT_SHOP_ITEMS,
  FRAME_META_MAP,
  HIGHLIGHT_CARD_META,
  STYLE_BUNDLE_DEFS,
  VALID_CARD_THEME_KEYS,
  VALID_FLOOR_STYLE_KEYS,
  VALID_FRAME_KEYS,
  VALID_HIGHLIGHT_STYLES,
  VALID_NAME_STYLE_KEYS,
  VALID_SEAL_STYLE_KEYS,
} from './economy-catalog-shop.mjs';

export {
  BUILTIN_MEDAL_KEYS,
  BUILTIN_SHOP_ITEM_KEYS,
  COSMETIC_META_MAP,
  COSMETIC_SHOP_KINDS,
  DEFAULT_AVATAR_FRAMES,
  DEFAULT_CARD_THEMES,
  DEFAULT_COSMETIC_ITEMS,
  DEFAULT_FLOOR_STYLES,
  DEFAULT_FUNCTIONAL_ITEMS,
  DEFAULT_MEDALS,
  DEFAULT_NAME_STYLES,
  DEFAULT_SEAL_STYLES,
  DEFAULT_SHOP_ITEMS,
  FRAME_META_MAP,
  HIGHLIGHT_CARD_META,
  MEDAL_AUTO_RULE_MAP,
  MEDAL_AUTO_RULES,
  MEDAL_ICON_KEYS,
  STYLE_BUNDLE_DEFS,
  VALID_CARD_THEME_KEYS,
  VALID_FLOOR_STYLE_KEYS,
  VALID_FRAME_KEYS,
  VALID_HIGHLIGHT_STYLES,
  VALID_NAME_STYLE_KEYS,
  VALID_SEAL_STYLE_KEYS,
  VALID_MEDAL_AUTO_RULES,
  VALID_MEDAL_CATEGORIES,
  VALID_MEDAL_CHASSIS,
  VALID_MEDAL_ICON_KEYS,
  getMedalRuleOperator,
  isMedalRuleSatisfied,
};

export const MAX_ECONOMY_LEVELS = 50;

export const LEGACY_7_LEVEL_NAMES_ZH = ['初石', '青岚', '松声', '云岫', '叠峰', '观澜', '山色'];

export const DEFAULT_ECONOMY_LEVELS = [
  // 一重 · 拾石入山 (LV.1–LV.5)
  {
    level: 1,
    nameZh: '初石',
    nameEn: 'Pebble',
    minEarned: 0,
    upgradeCost: 0,
    dailyCap: 100,
    itemDiscountPct: 0,
    tipMaxAmount: 500,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 0,
    waiveTipBurn: false,
    customSealEligible: false,
    badgeTone: 'stone',
  },
  {
    level: 2,
    nameZh: '青岚',
    nameEn: 'Mist',
    minEarned: 100,
    upgradeCost: 25,
    dailyCap: 110,
    itemDiscountPct: 0,
    tipMaxAmount: 500,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 0,
    waiveTipBurn: false,
    customSealEligible: true,
    badgeTone: 'stone',
  },
  {
    level: 3,
    nameZh: '松声',
    nameEn: 'Pine',
    minEarned: 260,
    upgradeCost: 50,
    dailyCap: 120,
    itemDiscountPct: 5,
    tipMaxAmount: 800,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 0,
    waiveTipBurn: false,
    customSealEligible: true,
    badgeTone: 'stone',
  },
  {
    level: 4,
    nameZh: '云岫',
    nameEn: 'Ridge',
    minEarned: 500,
    upgradeCost: 80,
    dailyCap: 130,
    itemDiscountPct: 5,
    tipMaxAmount: 1000,
    bonusInviteQuota: 1,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 0,
    waiveTipBurn: false,
    customSealEligible: true,
    badgeTone: 'stone',
  },
  {
    level: 5,
    nameZh: '叠峰',
    nameEn: 'Summit',
    minEarned: 850,
    upgradeCost: 120,
    dailyCap: 140,
    itemDiscountPct: 8,
    tipMaxAmount: 1200,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 0,
    waiveTipBurn: false,
    customSealEligible: true,
    badgeTone: 'stone',
  },
  // 二重 · 林泉行旅 (LV.6–LV.10)
  {
    level: 6,
    nameZh: '观澜',
    nameEn: 'Tide',
    minEarned: 1300,
    upgradeCost: 180,
    dailyCap: 150,
    itemDiscountPct: 8,
    tipMaxAmount: 1500,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 1,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'mist',
  },
  {
    level: 7,
    nameZh: '听泉',
    nameEn: 'Spring',
    minEarned: 1900,
    upgradeCost: 240,
    dailyCap: 160,
    itemDiscountPct: 10,
    tipMaxAmount: 1800,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 1,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'mist',
  },
  {
    level: 8,
    nameZh: '翠微',
    nameEn: 'Glade',
    minEarned: 2700,
    upgradeCost: 320,
    dailyCap: 170,
    itemDiscountPct: 10,
    tipMaxAmount: 2000,
    bonusInviteQuota: 1,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 1,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'mist',
  },
  {
    level: 9,
    nameZh: '竹影',
    nameEn: 'Bamboo',
    minEarned: 3700,
    upgradeCost: 420,
    dailyCap: 180,
    itemDiscountPct: 12,
    tipMaxAmount: 2500,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 1,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'mist',
  },
  {
    level: 10,
    nameZh: '溪月',
    nameEn: 'Brook',
    minEarned: 5000,
    upgradeCost: 550,
    dailyCap: 190,
    itemDiscountPct: 12,
    tipMaxAmount: 3000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 1,
    freeMakeupsPerMonth: 1,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'mist',
  },
  // 三重 · 烟霞问道 (LV.11–LV.15)
  {
    level: 11,
    nameZh: '烟霞',
    nameEn: 'Haze',
    minEarned: 6600,
    upgradeCost: 700,
    dailyCap: 205,
    itemDiscountPct: 15,
    tipMaxAmount: 3500,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 1,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ridge',
  },
  {
    level: 12,
    nameZh: '飞瀑',
    nameEn: 'Cascade',
    minEarned: 8600,
    upgradeCost: 900,
    dailyCap: 220,
    itemDiscountPct: 15,
    tipMaxAmount: 4000,
    bonusInviteQuota: 1,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 2,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ridge',
  },
  {
    level: 13,
    nameZh: '苍崖',
    nameEn: 'Cliff',
    minEarned: 11000,
    upgradeCost: 1150,
    dailyCap: 235,
    itemDiscountPct: 18,
    tipMaxAmount: 4500,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 2,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ridge',
  },
  {
    level: 14,
    nameZh: '霜林',
    nameEn: 'Frost',
    minEarned: 14000,
    upgradeCost: 1400,
    dailyCap: 250,
    itemDiscountPct: 18,
    tipMaxAmount: 5000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 2,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ridge',
  },
  {
    level: 15,
    nameZh: '晴雪',
    nameEn: 'Snow',
    minEarned: 18000,
    upgradeCost: 1800,
    dailyCap: 265,
    itemDiscountPct: 20,
    tipMaxAmount: 6000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 2,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ridge',
  },
  // 四重 · 凌霄望岳 (LV.16–LV.20)
  {
    level: 16,
    nameZh: '浮云',
    nameEn: 'Cloud',
    minEarned: 23000,
    upgradeCost: 2200,
    dailyCap: 280,
    itemDiscountPct: 20,
    tipMaxAmount: 7000,
    bonusInviteQuota: 1,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 2,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'summit',
  },
  {
    level: 17,
    nameZh: '鹤影',
    nameEn: 'Crane',
    minEarned: 29000,
    upgradeCost: 2700,
    dailyCap: 295,
    itemDiscountPct: 22,
    tipMaxAmount: 8000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 2,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'summit',
  },
  {
    level: 18,
    nameZh: '丹枫',
    nameEn: 'Maple',
    minEarned: 36000,
    upgradeCost: 3300,
    dailyCap: 310,
    itemDiscountPct: 22,
    tipMaxAmount: 9000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 3,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'summit',
  },
  {
    level: 19,
    nameZh: '霁虹',
    nameEn: 'Prism',
    minEarned: 45000,
    upgradeCost: 4000,
    dailyCap: 325,
    itemDiscountPct: 25,
    tipMaxAmount: 10000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 3,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'summit',
  },
  {
    level: 20,
    nameZh: '绝顶',
    nameEn: 'Apex',
    minEarned: 56000,
    upgradeCost: 4800,
    dailyCap: 340,
    itemDiscountPct: 25,
    tipMaxAmount: 12000,
    bonusInviteQuota: 2,
    bonusCircleQuota: 1,
    freeMakeupsPerMonth: 3,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'summit',
  },
  // 五重 · 观星御风 (LV.21–LV.25)
  {
    level: 21,
    nameZh: '沧溟',
    nameEn: 'Abyss',
    minEarned: 70000,
    upgradeCost: 5800,
    dailyCap: 360,
    itemDiscountPct: 28,
    tipMaxAmount: 15000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 3,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ink',
  },
  {
    level: 22,
    nameZh: '揽月',
    nameEn: 'Lunar',
    minEarned: 86000,
    upgradeCost: 7000,
    dailyCap: 380,
    itemDiscountPct: 28,
    tipMaxAmount: 18000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 3,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ink',
  },
  {
    level: 23,
    nameZh: '星河',
    nameEn: 'Astral',
    minEarned: 105000,
    upgradeCost: 8400,
    dailyCap: 400,
    itemDiscountPct: 30,
    tipMaxAmount: 20000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 3,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ink',
  },
  {
    level: 24,
    nameZh: '玄穹',
    nameEn: 'Zenith',
    minEarned: 128000,
    upgradeCost: 10000,
    dailyCap: 420,
    itemDiscountPct: 30,
    tipMaxAmount: 25000,
    bonusInviteQuota: 2,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 4,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ink',
  },
  {
    level: 25,
    nameZh: '昆仑',
    nameEn: 'Kunlun',
    minEarned: 155000,
    upgradeCost: 12000,
    dailyCap: 440,
    itemDiscountPct: 35,
    tipMaxAmount: 30000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 1,
    freeMakeupsPerMonth: 4,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'ink',
  },
  // 六重 · 至臻山色 (LV.26–LV.30)
  {
    level: 26,
    nameZh: '蓬莱',
    nameEn: 'Penglai',
    minEarned: 188000,
    upgradeCost: 14500,
    dailyCap: 460,
    itemDiscountPct: 35,
    tipMaxAmount: 35000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 4,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'vermilion',
  },
  {
    level: 27,
    nameZh: '鸿蒙',
    nameEn: 'Genesis',
    minEarned: 228000,
    upgradeCost: 17500,
    dailyCap: 480,
    itemDiscountPct: 40,
    tipMaxAmount: 40000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 4,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'vermilion',
  },
  {
    level: 28,
    nameZh: '乾坤',
    nameEn: 'Cosmos',
    minEarned: 275000,
    upgradeCost: 21000,
    dailyCap: 500,
    itemDiscountPct: 40,
    tipMaxAmount: 50000,
    bonusInviteQuota: 2,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 4,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'vermilion',
  },
  {
    level: 29,
    nameZh: '无极',
    nameEn: 'Infinity',
    minEarned: 330000,
    upgradeCost: 25000,
    dailyCap: 525,
    itemDiscountPct: 45,
    tipMaxAmount: 75000,
    bonusInviteQuota: 0,
    bonusCircleQuota: 0,
    freeMakeupsPerMonth: 5,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'gold',
  },
  {
    level: 30,
    nameZh: '山色',
    nameEn: 'Shanse',
    minEarned: 400000,
    upgradeCost: 30000,
    dailyCap: 550,
    itemDiscountPct: 50,
    tipMaxAmount: 100000,
    bonusInviteQuota: 3,
    bonusCircleQuota: 2,
    freeMakeupsPerMonth: 5,
    waiveTipBurn: true,
    customSealEligible: true,
    badgeTone: 'gold',
  },
];

export const VALID_BADGE_TONES = new Set(['stone', 'mist', 'pine', 'ridge', 'summit', 'ink', 'vermilion', 'gold']);
export const VALID_SHOP_ITEM_KINDS = new Set([
  'consumable',
  'frame',
  'name_style',
  'card_theme',
  'seal_style',
  'floor_style',
  'privilege',
]);
export const VALID_MEDAL_SOURCES = new Set(['achievement', 'shop', 'special']);
export const VALID_MEDAL_TIERS = new Set(['stone', 'ink', 'vermilion', 'gold']);

export const DEFAULT_QUARRY_PRIZES = [
  {
    key: 'pebble_return',
    labelZh: '碎石回馈',
    labelEn: 'Pebble Return',
    kind: 'coins',
    value: '8',
    fallbackCoins: 8,
    weight: 38,
    rarity: 'common',
  },
  {
    key: 'quartz_return',
    labelZh: '润石原矿',
    labelEn: 'Quartz Return',
    kind: 'coins',
    value: '20',
    fallbackCoins: 20,
    weight: 28,
    rarity: 'common',
  },
  {
    key: 'bump_pass_drop',
    labelZh: '擦亮顶帖券 ×1',
    labelEn: 'Bump Pass ×1',
    kind: 'item',
    value: 'bump_pass',
    fallbackCoins: 15,
    weight: 12,
    rarity: 'uncommon',
  },
  {
    key: 'makeup_drop',
    labelZh: '断签补签卡 ×1',
    labelEn: 'Makeup Card ×1',
    kind: 'item',
    value: 'makeup_card',
    fallbackCoins: 20,
    weight: 8,
    rarity: 'uncommon',
  },
  {
    key: 'gold_vein',
    labelZh: '精石暴击',
    labelEn: 'Gold Vein',
    kind: 'coins',
    value: '60',
    fallbackCoins: 60,
    weight: 8,
    rarity: 'rare',
  },
  {
    key: 'highlight_drop',
    labelZh: '朱砂高亮卡 · 24h',
    labelEn: 'Vermilion Spotlight 24h',
    kind: 'item',
    value: 'highlight_card_24h',
    fallbackCoins: 50,
    weight: 4,
    rarity: 'rare',
  },
  {
    key: 'vermilion_jackpot',
    labelZh: '极品朱砂原石',
    labelEn: 'Vermilion Jackpot',
    kind: 'coins',
    value: '150',
    fallbackCoins: 150,
    weight: 1.5,
    rarity: 'legendary',
  },
  {
    key: 'medal_drop',
    labelZh: '稀有勋章 · 破译神算',
    labelEn: 'Rare Medal · Codebreaker',
    kind: 'medal',
    value: 'm_code_master',
    fallbackCoins: 120,
    weight: 0.5,
    rarity: 'legendary',
  },
];

export const DEFAULT_UID_MARKET_CONFIG = {
  enabled: true,
  minLevel: 1,
  cooldownDays: 7,
  allowSelfPickGlobal: true,
};

export const DEFAULT_WHEEL_SEGMENTS = [
  { key: 'w_jackpot', labelZh: '传说暴击 10×', labelEn: 'Legend 10×', multiplier: 10, weight: 0.3, rarity: 'legendary', tone: 'gold' },
  { key: 'w_zero_1', labelZh: '归零刻度', labelEn: 'Zero Tick', multiplier: 0, weight: 12, rarity: 'common', tone: 'muted' },
  { key: 'w_x2', labelZh: '双倍山石', labelEn: 'Double 2×', multiplier: 2, weight: 5.5, rarity: 'uncommon', tone: 'ink' },
  { key: 'w_half_1', labelZh: '半石回流', labelEn: 'Half 0.5×', multiplier: 0.5, weight: 18, rarity: 'common', tone: 'paper' },
  { key: 'w_x5', labelZh: '五倍朱砂', labelEn: 'Vermilion 5×', multiplier: 5, weight: 1.5, rarity: 'rare', tone: 'vermilion' },
  { key: 'w_even_1', labelZh: '原石返本', labelEn: 'Even 1×', multiplier: 1, weight: 18, rarity: 'common', tone: 'stone' },
  { key: 'w_x8', labelZh: '八倍叠峰', labelEn: 'Summit 8×', multiplier: 8, weight: 0.7, rarity: 'legendary', tone: 'gold' },
  { key: 'w_zero_2', labelZh: '空转指针', labelEn: 'Dry Spin', multiplier: 0, weight: 10, rarity: 'common', tone: 'muted' },
  { key: 'w_x15', labelZh: '顺风增益', labelEn: 'Tailwind 1.5×', multiplier: 1.5, weight: 12, rarity: 'uncommon', tone: 'ink' },
  { key: 'w_half_2', labelZh: '碎石微光', labelEn: 'Spark 0.5×', multiplier: 0.5, weight: 12, rarity: 'common', tone: 'paper' },
  { key: 'w_x3', labelZh: '三倍暴击', labelEn: 'Triple 3×', multiplier: 3, weight: 3.0, rarity: 'rare', tone: 'vermilion' },
  { key: 'w_even_2', labelZh: '稳石回本', labelEn: 'Steady 1×', multiplier: 1, weight: 7, rarity: 'common', tone: 'stone' },
];

export const DEFAULT_GAMES_CONFIG = {
  enabled: true,
  quarry: {
    enabled: true,
    cost: 20,
    dailyMaxPlays: 10,
    pityThreshold: 10,
    prizes: DEFAULT_QUARRY_PRIZES.map((p) => ({ ...p })),
  },
  codebreaker: {
    enabled: true,
    cost: 10,
    dailyMaxPlays: 5,
    maxAttempts: 6,
    rewardStep1_3: 35,
    rewardStep4: 22,
    rewardStep5: 15,
    rewardStep6: 10,
  },
  mines: {
    enabled: true,
    dailyMaxPlays: 10,
    betOptions: [10, 20, 50],
    mineOptions: [3, 5, 8],
    houseEdgePct: 5,
    maxPayoutMultiplier: 12,
  },
  wheel: {
    enabled: true,
    dailyMaxPlays: 15,
    betOptions: [10, 20, 50],
    segments: DEFAULT_WHEEL_SEGMENTS.map((s) => ({ ...s })),
  },
  blackjack: {
    enabled: true,
    dailyMaxPlays: 15,
    betOptions: [10, 20, 50],
    blackjackPayoutMultiplier: 2.3,
    allowDouble: true,
  },
  hilo: {
    enabled: true,
    dailyMaxPlays: 12,
    betOptions: [10, 20, 50],
    houseEdgePct: 5,
    maxPayoutMultiplier: 15,
    freeSkips: 2,
  },
};

export const DEFAULT_ONBOARDING_QUEST_KEYS = [
  'onb_profile',
  'onb_checkin',
  'onb_blog_library',
  'onb_guestbook',
  'onb_forum_follow',
  'onb_forum_thread',
  'onb_shanshi_identity',
  'onb_arcade_play',
];

export const DEFAULT_ONBOARDING_CONFIG = {
  enabled: true,
  graduationBonus: 60,
  rewards: {
    onb_profile: 30,
    onb_checkin: 30,
    onb_blog_library: 30,
    onb_guestbook: 30,
    onb_forum_follow: 30,
    onb_forum_thread: 30,
    onb_shanshi_identity: 30,
    onb_arcade_play: 30,
  },
};

export const DEFAULT_ECONOMY_CONFIG = {
  enabled: true,
  currencyNameZh: '山石',
  currencyNameEn: 'Shanshi',
  currencySymbol: 'SS',
  currencyUnitZh: '枚',
  timezone: 'Asia/Shanghai',
  rewards: {
    registerBonus: 50,
    checkinDay1_2: 10,
    checkinDay3_6: 15,
    checkinDay7: 30,
    postComment: 5,
    postCommentMinChars: 8,
    postCommentDailyMax: 5,
    postCommentPerPostMax: 2,
    circleThread: 10,
    circleThreadMinChars: 20,
    circleThreadDailyMax: 3,
    circleReply: 4,
    circleReplyMinChars: 8,
    circleReplyDailyMax: 8,
    circleReplyPerThreadMax: 2,
    replyReceived: 2,
    replyReceivedPerThreadCap: 20,
    reactionReceived: 2,
    reactionReceivedDailyCap: 20,
    qaAccepted: 25,
    threadFeatured: 30,
    guestbookPost: 5,
    guestbookWeeklyMax: 1,
    inviteInviter: 30,
    inviteInvitee: 20,
    defaultDailyEarnedCap: 100,
  },
  sinks: {
    tipEnabled: true,
    tipPresets: [5, 10, 20, 50],
    tipMin: 1,
    tipMaxDefault: 500,
    tipBurnRatePct: 0,
    bountyEnabled: true,
    bountyPresets: [20, 50, 100, 200],
    bountyMin: 10,
    bountyMax: 5000,
    makeupCheckinCost: 20,
    makeupCheckinMonthlyMax: 2,
    bumpThreadCost: 15,
    bumpThreadCooldownHours: 24,
    highlightThreadCost: 50,
    highlightDurationHours: 24,
    customSealCost: 80,
    customSealRenameCost: 30,
    customSealMinChars: 2,
    customSealMaxChars: 6,
    redeemInviteQuotaCost: 100,
    redeemInviteQuotaMonthlyMax: 5,
    redeemCircleQuotaCost: 300,
    redeemCircleQuotaMonthlyMax: 2,
    changeUsernameCost: 150,
    changeUsernameCooldownDays: 30,
    resourceUnlockEnabled: true,
    resourceUnlockMin: 5,
    resourceUnlockMax: 100,
    resourceUnlockCreatorSharePct: 90,
  },
  notifications: {
    emailInstantEnabled: true,
    emailInstantMinAmount: 10,
    emailInstantCooldownMinutes: 10,
    emailWeeklyDigestEnabled: true,
  },
  levels: DEFAULT_ECONOMY_LEVELS.map((lvl) => ({ ...lvl })),
  shopItems: DEFAULT_SHOP_ITEMS.map((item) => ({ ...item })),
  medals: DEFAULT_MEDALS.map((m) => ({ ...m })),
  uidMarket: { ...DEFAULT_UID_MARKET_CONFIG },
  onboarding: {
    enabled: DEFAULT_ONBOARDING_CONFIG.enabled,
    graduationBonus: DEFAULT_ONBOARDING_CONFIG.graduationBonus,
    rewards: { ...DEFAULT_ONBOARDING_CONFIG.rewards },
  },
  games: {
    enabled: DEFAULT_GAMES_CONFIG.enabled,
    quarry: {
      ...DEFAULT_GAMES_CONFIG.quarry,
      prizes: DEFAULT_QUARRY_PRIZES.map((p) => ({ ...p })),
    },
    codebreaker: { ...DEFAULT_GAMES_CONFIG.codebreaker },
    mines: {
      ...DEFAULT_GAMES_CONFIG.mines,
      betOptions: [...DEFAULT_GAMES_CONFIG.mines.betOptions],
      mineOptions: [...DEFAULT_GAMES_CONFIG.mines.mineOptions],
    },
    wheel: {
      ...DEFAULT_GAMES_CONFIG.wheel,
      betOptions: [...DEFAULT_GAMES_CONFIG.wheel.betOptions],
      segments: DEFAULT_WHEEL_SEGMENTS.map((s) => ({ ...s })),
    },
    blackjack: {
      ...DEFAULT_GAMES_CONFIG.blackjack,
      betOptions: [...DEFAULT_GAMES_CONFIG.blackjack.betOptions],
    },
    hilo: {
      ...DEFAULT_GAMES_CONFIG.hilo,
      betOptions: [...DEFAULT_GAMES_CONFIG.hilo.betOptions],
    },
  },
};

function clampFloat(val, fallback, min, max) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.round(num * 100) / 100;
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

function clampInt(val, fallback, min, max) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.round(num);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

function clampString(val, fallback, maxLen = 32) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function normalizePresets(val, fallback, minVal, maxVal) {
  if (!Array.isArray(val)) return [...fallback];
  const nums = [
    ...new Set(
      val
        .map((x) => Math.round(Number(x)))
        .filter((x) => Number.isFinite(x) && x >= minVal && x <= maxVal),
    ),
  ]
    .sort((a, b) => a - b)
    .slice(0, 8);
  return nums.length > 0 ? nums : [...fallback];
}

function normalizeTimezone(tz) {
  if (typeof tz !== 'string' || !tz.trim()) return DEFAULT_ECONOMY_CONFIG.timezone;
  const candidate = tz.trim().slice(0, 64);
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return DEFAULT_ECONOMY_CONFIG.timezone;
  }
}

export function isLegacyDefault7Levels(rawLevels) {
  if (!Array.isArray(rawLevels) || rawLevels.length !== LEGACY_7_LEVEL_NAMES_ZH.length) return false;
  return rawLevels.every(
    (item, idx) => item && typeof item === 'object' && String(item.nameZh || '').trim() === LEGACY_7_LEVEL_NAMES_ZH[idx],
  );
}

export function normalizeEconomyLevels(rawLevels) {
  if (!Array.isArray(rawLevels) || rawLevels.length === 0) {
    return DEFAULT_ECONOMY_LEVELS.map((lvl) => ({ ...lvl }));
  }

  const cleaned = [];
  for (let i = 0; i < rawLevels.length && cleaned.length < MAX_ECONOMY_LEVELS; i++) {
    const item = rawLevels[i];
    if (!item || typeof item !== 'object') continue;
    const defFallback = DEFAULT_ECONOMY_LEVELS[Math.min(i, DEFAULT_ECONOMY_LEVELS.length - 1)];
    const tone =
      typeof item.badgeTone === 'string' && VALID_BADGE_TONES.has(item.badgeTone.trim())
        ? item.badgeTone.trim()
        : defFallback.badgeTone;
    cleaned.push({
      level: cleaned.length + 1,
      nameZh: clampString(item.nameZh, defFallback.nameZh, 20),
      nameEn: clampString(item.nameEn, defFallback.nameEn, 24),
      minEarned: clampInt(item.minEarned, defFallback.minEarned, 0, 10_000_000),
      upgradeCost: clampInt(item.upgradeCost, defFallback.upgradeCost, 0, 10_000_000),
      dailyCap: clampInt(item.dailyCap, defFallback.dailyCap, 10, 100_000),
      itemDiscountPct: clampInt(item.itemDiscountPct, defFallback.itemDiscountPct, 0, 90),
      tipMaxAmount: clampInt(item.tipMaxAmount, defFallback.tipMaxAmount, 1, 1_000_000),
      bonusInviteQuota: clampInt(item.bonusInviteQuota, defFallback.bonusInviteQuota, 0, 100),
      bonusCircleQuota: clampInt(item.bonusCircleQuota, defFallback.bonusCircleQuota, 0, 50),
      freeMakeupsPerMonth: clampInt(item.freeMakeupsPerMonth, defFallback.freeMakeupsPerMonth, 0, 31),
      waiveTipBurn: Boolean(item.waiveTipBurn),
      customSealEligible: Boolean(item.customSealEligible),
      badgeTone: tone,
    });
  }

  if (cleaned.length === 0) {
    return DEFAULT_ECONOMY_LEVELS.map((lvl) => ({ ...lvl }));
  }

  cleaned.sort((a, b) => a.minEarned - b.minEarned);
  cleaned[0].minEarned = 0;
  cleaned[0].upgradeCost = 0;
  for (let i = 0; i < cleaned.length; i++) {
    cleaned[i].level = i + 1;
    if (i > 0 && cleaned[i].minEarned < cleaned[i - 1].minEarned) {
      cleaned[i].minEarned = cleaned[i - 1].minEarned;
    }
  }
  return cleaned;
}

export function normalizeShopItems(rawItems) {
  const byKey = new Map();
  if (Array.isArray(rawItems)) {
    for (const item of rawItems) {
      if (!item || typeof item !== 'object' || typeof item.key !== 'string') continue;
      const key = item.key.trim();
      if (key) byKey.set(key, item);
    }
  }
  const result = DEFAULT_SHOP_ITEMS.map((def) => {
    const src = byKey.get(def.key) || {};
    const base = {
      key: def.key,
      kind: VALID_SHOP_ITEM_KINDS.has(src.kind) ? src.kind : def.kind,
      nameZh: clampString(src.nameZh, def.nameZh, 28),
      nameEn: clampString(src.nameEn, def.nameEn, 44),
      descZh: clampString(src.descZh, def.descZh, 160),
      descEn: clampString(src.descEn, def.descEn, 200),
      price: clampInt(src.price, def.price, 0, 1_000_000),
      monthlyLimit: clampInt(src.monthlyLimit, def.monthlyLimit, 0, 999),
      discountable: src.discountable !== undefined ? Boolean(src.discountable) : def.discountable,
      enabled: src.enabled !== undefined ? Boolean(src.enabled) : def.enabled,
      sortOrder: clampInt(src.sortOrder, def.sortOrder, 0, 9999),
    };
    if (def.kind === 'frame') {
      base.frameSeries = def.frameSeries || 'industrial';
      base.animated = Boolean(def.animated);
      base.exclusiveRule = def.exclusiveRule || '';
    } else if (COSMETIC_SHOP_KINDS.has(def.kind)) {
      base.cosmeticSeries = def.cosmeticSeries || 'solid';
      base.animated = Boolean(def.animated);
    } else if (def.shopGroup) {
      base.shopGroup = def.shopGroup;
    }
    return base;
  });
  result.sort((a, b) => a.sortOrder - b.sortOrder);
  return result;
}

const CUSTOM_MEDAL_KEY_RE = /^[a-z][a-z0-9_]{2,39}$/;

function normalizeAutoRule(rawRule, fallback = '') {
  const clean = typeof rawRule === 'string' ? rawRule.trim().slice(0, 32) : '';
  if (!clean) return rawRule === '' ? '' : VALID_MEDAL_AUTO_RULES.has(fallback) ? fallback : '';
  return VALID_MEDAL_AUTO_RULES.has(clean) ? clean : VALID_MEDAL_AUTO_RULES.has(fallback) ? fallback : '';
}

function normalizeIconKey(rawIcon, fallback = 'm_genesis_pillar') {
  const clean = typeof rawIcon === 'string' ? rawIcon.trim().slice(0, 40) : '';
  if (VALID_MEDAL_ICON_KEYS.has(clean)) return clean;
  if (VALID_MEDAL_ICON_KEYS.has(fallback)) return fallback;
  return 'm_genesis_pillar';
}

function normalizeChassis(rawChassis, fallback = 'octagon') {
  const clean = typeof rawChassis === 'string' ? rawChassis.trim().toLowerCase() : '';
  if (VALID_MEDAL_CHASSIS.has(clean)) return clean;
  return VALID_MEDAL_CHASSIS.has(fallback) ? fallback : 'octagon';
}

function normalizeMedalCategory(rawCat, fallback = 'community') {
  const clean = typeof rawCat === 'string' ? rawCat.trim().toLowerCase() : '';
  if (VALID_MEDAL_CATEGORIES.has(clean)) return clean;
  return VALID_MEDAL_CATEGORIES.has(fallback) ? fallback : 'community';
}

export function normalizeMedals(rawMedals) {
  const byKey = new Map();
  const customEntries = [];
  if (Array.isArray(rawMedals)) {
    for (const m of rawMedals) {
      if (!m || typeof m !== 'object' || typeof m.key !== 'string') continue;
      const key = m.key.trim().toLowerCase();
      if (!key) continue;
      if (!byKey.has(key)) {
        byKey.set(key, m);
        if (!BUILTIN_MEDAL_KEYS.has(key) && CUSTOM_MEDAL_KEY_RE.test(key)) {
          customEntries.push({ key, src: m });
        }
      }
    }
  }

  const result = DEFAULT_MEDALS.map((def) => {
    const src = byKey.get(def.key) || {};
    const sourceType = VALID_MEDAL_SOURCES.has(src.sourceType) ? src.sourceType : def.sourceType;
    const autoRule =
      sourceType === 'achievement'
        ? normalizeAutoRule(src.autoRule !== undefined ? src.autoRule : def.autoRule, def.autoRule)
        : '';
    return {
      key: def.key,
      iconKey: normalizeIconKey(src.iconKey, def.iconKey || def.key),
      chassis: normalizeChassis(src.chassis, def.chassis || 'octagon'),
      category: normalizeMedalCategory(src.category, def.category || 'community'),
      code: clampString(src.code, def.code, 12),
      nameZh: clampString(src.nameZh, def.nameZh, 24),
      nameEn: clampString(src.nameEn, def.nameEn, 40),
      descZh: clampString(src.descZh, def.descZh, 160),
      descEn: clampString(src.descEn, def.descEn, 200),
      sourceType,
      tier: VALID_MEDAL_TIERS.has(src.tier) ? src.tier : def.tier,
      price: sourceType === 'shop' ? clampInt(src.price, def.price, 0, 1_000_000) : 0,
      maxSupply: sourceType === 'shop' ? clampInt(src.maxSupply, def.maxSupply, 0, 100_000) : 0,
      enabled: src.enabled !== undefined ? Boolean(src.enabled) : def.enabled,
      autoRule,
      autoThreshold: sourceType === 'achievement' ? clampInt(src.autoThreshold, def.autoThreshold, 0, 1_000_000) : 0,
      sortOrder: clampInt(src.sortOrder, def.sortOrder, 0, 9999),
    };
  });

  const maxCustom = Math.max(0, 240 - result.length);
  for (let i = 0; i < Math.min(customEntries.length, maxCustom); i++) {
    const { key, src } = customEntries[i];
    const sourceType = VALID_MEDAL_SOURCES.has(src.sourceType) ? src.sourceType : 'achievement';
    const autoRule = sourceType === 'achievement' ? normalizeAutoRule(src.autoRule, '') : '';
    const defaultCode = `C-${String(i + 1).padStart(2, '0')}`;
    const nameZh = clampString(src.nameZh, key, 24);
    const nameEn = clampString(src.nameEn, nameZh, 40);
    result.push({
      key,
      iconKey: normalizeIconKey(src.iconKey, 'm_genesis_pillar'),
      chassis: normalizeChassis(src.chassis, 'octagon'),
      category: normalizeMedalCategory(
        src.category,
        sourceType === 'shop' ? 'shop' : sourceType === 'special' ? 'honor' : 'community',
      ),
      code: clampString(src.code, defaultCode, 12),
      nameZh,
      nameEn,
      descZh: clampString(src.descZh, '', 160),
      descEn: clampString(src.descEn, '', 200),
      sourceType,
      tier: VALID_MEDAL_TIERS.has(src.tier) ? src.tier : 'stone',
      price: sourceType === 'shop' ? clampInt(src.price, 100, 0, 1_000_000) : 0,
      maxSupply: sourceType === 'shop' ? clampInt(src.maxSupply, 0, 0, 100_000) : 0,
      enabled: src.enabled !== undefined ? Boolean(src.enabled) : true,
      autoRule,
      autoThreshold: sourceType === 'achievement' ? clampInt(src.autoThreshold, 1, 0, 1_000_000) : 0,
      sortOrder: clampInt(src.sortOrder, 200 + i * 10, 0, 9999),
    });
  }

  result.sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
  return result;
}

export function normalizeUidMarketConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const def = DEFAULT_UID_MARKET_CONFIG;
  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : def.enabled,
    minLevel: clampInt(src.minLevel, def.minLevel, 1, MAX_ECONOMY_LEVELS),
    cooldownDays: clampInt(src.cooldownDays, def.cooldownDays, 0, 365),
    allowSelfPickGlobal:
      src.allowSelfPickGlobal !== undefined ? Boolean(src.allowSelfPickGlobal) : def.allowSelfPickGlobal,
  };
}

export function normalizeOnboardingConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const def = DEFAULT_ONBOARDING_CONFIG;
  const rawRewards = src.rewards && typeof src.rewards === 'object' ? src.rewards : {};
  const rewards = {};
  for (const key of DEFAULT_ONBOARDING_QUEST_KEYS) {
    rewards[key] = clampInt(rawRewards[key], def.rewards[key], 0, 500);
  }
  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : def.enabled,
    graduationBonus: clampInt(src.graduationBonus, def.graduationBonus, 0, 2000),
    rewards,
  };
}

export function normalizeGamesConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const q = src.quarry && typeof src.quarry === 'object' ? src.quarry : {};
  const cb = src.codebreaker && typeof src.codebreaker === 'object' ? src.codebreaker : {};
  const m = src.mines && typeof src.mines === 'object' ? src.mines : {};
  const w = src.wheel && typeof src.wheel === 'object' ? src.wheel : {};
  const bj = src.blackjack && typeof src.blackjack === 'object' ? src.blackjack : {};
  const hl = src.hilo && typeof src.hilo === 'object' ? src.hilo : {};

  const defQ = DEFAULT_GAMES_CONFIG.quarry;
  const defCb = DEFAULT_GAMES_CONFIG.codebreaker;
  const defM = DEFAULT_GAMES_CONFIG.mines;
  const defW = DEFAULT_GAMES_CONFIG.wheel;
  const defBj = DEFAULT_GAMES_CONFIG.blackjack;
  const defHl = DEFAULT_GAMES_CONFIG.hilo;

  const validKinds = new Set(['coins', 'item', 'medal']);
  const validRarities = new Set(['common', 'uncommon', 'rare', 'legendary']);
  const validTones = new Set(['paper', 'stone', 'muted', 'ink', 'vermilion', 'gold']);
  let prizes = [];
  if (Array.isArray(q.prizes) && q.prizes.length > 0) {
    for (let i = 0; i < q.prizes.length && prizes.length < 16; i++) {
      const p = q.prizes[i];
      if (!p || typeof p !== 'object') continue;
      const defP = DEFAULT_QUARRY_PRIZES[Math.min(i, DEFAULT_QUARRY_PRIZES.length - 1)];
      const kind = validKinds.has(p.kind) ? p.kind : defP.kind;
      const weight = clampFloat(p.weight, defP.weight, 0, 1000);
      prizes.push({
        key: clampString(p.key, `${defP.key}_${i}`, 36),
        labelZh: clampString(p.labelZh, defP.labelZh, 32),
        labelEn: clampString(p.labelEn, defP.labelEn, 40),
        kind,
        value: clampString(String(p.value ?? defP.value), defP.value, 48),
        fallbackCoins: clampInt(p.fallbackCoins, defP.fallbackCoins, 0, 100_000),
        weight,
        rarity: validRarities.has(p.rarity) ? p.rarity : defP.rarity,
      });
    }
  }
  if (prizes.length === 0 || prizes.every((p) => p.weight <= 0)) {
    prizes = DEFAULT_QUARRY_PRIZES.map((p) => ({ ...p }));
  }

  let segments = [];
  if (Array.isArray(w.segments) && w.segments.length >= 6) {
    for (let i = 0; i < w.segments.length && segments.length < 16; i++) {
      const seg = w.segments[i];
      if (!seg || typeof seg !== 'object') continue;
      const defS = DEFAULT_WHEEL_SEGMENTS[i % DEFAULT_WHEEL_SEGMENTS.length];
      segments.push({
        key: clampString(seg.key, `${defS.key}_${i}`, 32),
        labelZh: clampString(seg.labelZh, defS.labelZh, 24),
        labelEn: clampString(seg.labelEn, defS.labelEn, 32),
        multiplier: clampFloat(seg.multiplier, defS.multiplier, 0, 100),
        weight: clampFloat(seg.weight, defS.weight, 0, 1000),
        rarity: validRarities.has(seg.rarity) ? seg.rarity : defS.rarity,
        tone: validTones.has(seg.tone) ? seg.tone : defS.tone,
      });
    }
  }
  if (segments.length < 6 || segments.every((s) => s.weight <= 0)) {
    segments = DEFAULT_WHEEL_SEGMENTS.map((s) => ({ ...s }));
  }

  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_GAMES_CONFIG.enabled,
    quarry: {
      enabled: q.enabled !== undefined ? Boolean(q.enabled) : defQ.enabled,
      cost: clampInt(q.cost, defQ.cost, 1, 100_000),
      dailyMaxPlays: clampInt(q.dailyMaxPlays, defQ.dailyMaxPlays, 1, 200),
      pityThreshold: clampInt(q.pityThreshold, defQ.pityThreshold, 2, 100),
      prizes,
    },
    codebreaker: {
      enabled: cb.enabled !== undefined ? Boolean(cb.enabled) : defCb.enabled,
      cost: clampInt(cb.cost, defCb.cost, 1, 100_000),
      dailyMaxPlays: clampInt(cb.dailyMaxPlays, defCb.dailyMaxPlays, 1, 100),
      maxAttempts: clampInt(cb.maxAttempts, defCb.maxAttempts, 4, 10),
      rewardStep1_3: clampInt(cb.rewardStep1_3, defCb.rewardStep1_3, 0, 100_000),
      rewardStep4: clampInt(cb.rewardStep4, defCb.rewardStep4, 0, 100_000),
      rewardStep5: clampInt(cb.rewardStep5, defCb.rewardStep5, 0, 100_000),
      rewardStep6: clampInt(cb.rewardStep6, defCb.rewardStep6, 0, 100_000),
    },
    mines: {
      enabled: m.enabled !== undefined ? Boolean(m.enabled) : defM.enabled,
      dailyMaxPlays: clampInt(m.dailyMaxPlays, defM.dailyMaxPlays, 1, 200),
      betOptions: normalizePresets(m.betOptions, defM.betOptions, 1, 100_000),
      mineOptions: normalizePresets(m.mineOptions, defM.mineOptions, 1, 20),
      houseEdgePct: clampInt(m.houseEdgePct, defM.houseEdgePct, 0, 35),
      maxPayoutMultiplier: clampFloat(m.maxPayoutMultiplier, defM.maxPayoutMultiplier, 1.5, 100),
    },
    wheel: {
      enabled: w.enabled !== undefined ? Boolean(w.enabled) : defW.enabled,
      dailyMaxPlays: clampInt(w.dailyMaxPlays, defW.dailyMaxPlays, 1, 200),
      betOptions: normalizePresets(w.betOptions, defW.betOptions, 1, 100_000),
      segments,
    },
    blackjack: {
      enabled: bj.enabled !== undefined ? Boolean(bj.enabled) : defBj.enabled,
      dailyMaxPlays: clampInt(bj.dailyMaxPlays, defBj.dailyMaxPlays, 1, 200),
      betOptions: normalizePresets(bj.betOptions, defBj.betOptions, 1, 100_000),
      blackjackPayoutMultiplier: clampFloat(bj.blackjackPayoutMultiplier, defBj.blackjackPayoutMultiplier, 2.0, 2.5),
      allowDouble: bj.allowDouble !== undefined ? Boolean(bj.allowDouble) : defBj.allowDouble,
    },
    hilo: {
      enabled: hl.enabled !== undefined ? Boolean(hl.enabled) : defHl.enabled,
      dailyMaxPlays: clampInt(hl.dailyMaxPlays, defHl.dailyMaxPlays, 1, 200),
      betOptions: normalizePresets(hl.betOptions, defHl.betOptions, 1, 100_000),
      houseEdgePct: clampInt(hl.houseEdgePct, defHl.houseEdgePct, 0, 35),
      maxPayoutMultiplier: clampFloat(hl.maxPayoutMultiplier, defHl.maxPayoutMultiplier, 1.5, 100),
      freeSkips: clampInt(hl.freeSkips, defHl.freeSkips, 0, 5),
    },
  };
}

export function normalizeEconomyConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const r = src.rewards && typeof src.rewards === 'object' ? src.rewards : {};
  const s = src.sinks && typeof src.sinks === 'object' ? src.sinks : {};
  const n = src.notifications && typeof src.notifications === 'object' ? src.notifications : {};

  const defR = DEFAULT_ECONOMY_CONFIG.rewards;
  const defS = DEFAULT_ECONOMY_CONFIG.sinks;
  const defN = DEFAULT_ECONOMY_CONFIG.notifications;

  const tipMin = clampInt(s.tipMin, defS.tipMin, 1, 10000);
  const tipMaxDefault = Math.max(tipMin, clampInt(s.tipMaxDefault, defS.tipMaxDefault, tipMin, 1_000_000));
  const bountyMin = clampInt(s.bountyMin, defS.bountyMin, 1, 100_000);
  const bountyMax = Math.max(bountyMin, clampInt(s.bountyMax, defS.bountyMax, bountyMin, 1_000_000));
  const resourceUnlockMin = clampInt(s.resourceUnlockMin, defS.resourceUnlockMin, 1, 100_000);
  const resourceUnlockMax = Math.max(
    resourceUnlockMin,
    clampInt(s.resourceUnlockMax, defS.resourceUnlockMax, resourceUnlockMin, 1_000_000),
  );
  const customSealMinChars = clampInt(s.customSealMinChars, defS.customSealMinChars, 1, 12);
  const customSealMaxChars = Math.max(
    customSealMinChars,
    clampInt(s.customSealMaxChars, defS.customSealMaxChars, customSealMinChars, 16),
  );

  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_ECONOMY_CONFIG.enabled,
    currencyNameZh: clampString(src.currencyNameZh, DEFAULT_ECONOMY_CONFIG.currencyNameZh, 16),
    currencyNameEn: clampString(src.currencyNameEn, DEFAULT_ECONOMY_CONFIG.currencyNameEn, 24),
    currencySymbol: clampString(src.currencySymbol, DEFAULT_ECONOMY_CONFIG.currencySymbol, 8).toUpperCase(),
    currencyUnitZh: clampString(src.currencyUnitZh, DEFAULT_ECONOMY_CONFIG.currencyUnitZh, 6),
    timezone: normalizeTimezone(src.timezone),
    rewards: {
      registerBonus: clampInt(r.registerBonus, defR.registerBonus, 0, 100_000),
      checkinDay1_2: clampInt(r.checkinDay1_2, defR.checkinDay1_2, 0, 10_000),
      checkinDay3_6: clampInt(r.checkinDay3_6, defR.checkinDay3_6, 0, 10_000),
      checkinDay7: clampInt(r.checkinDay7, defR.checkinDay7, 0, 50_000),
      postComment: clampInt(r.postComment, defR.postComment, 0, 10_000),
      postCommentMinChars: clampInt(r.postCommentMinChars, defR.postCommentMinChars, 0, 500),
      postCommentDailyMax: clampInt(r.postCommentDailyMax, defR.postCommentDailyMax, 0, 100),
      postCommentPerPostMax: clampInt(r.postCommentPerPostMax, defR.postCommentPerPostMax, 0, 50),
      circleThread: clampInt(r.circleThread, defR.circleThread, 0, 10_000),
      circleThreadMinChars: clampInt(r.circleThreadMinChars, defR.circleThreadMinChars, 0, 1000),
      circleThreadDailyMax: clampInt(r.circleThreadDailyMax, defR.circleThreadDailyMax, 0, 100),
      circleReply: clampInt(r.circleReply, defR.circleReply, 0, 10_000),
      circleReplyMinChars: clampInt(r.circleReplyMinChars, defR.circleReplyMinChars, 0, 500),
      circleReplyDailyMax: clampInt(r.circleReplyDailyMax, defR.circleReplyDailyMax, 0, 200),
      circleReplyPerThreadMax: clampInt(r.circleReplyPerThreadMax, defR.circleReplyPerThreadMax, 0, 50),
      replyReceived: clampInt(r.replyReceived, defR.replyReceived, 0, 5_000),
      replyReceivedPerThreadCap: clampInt(r.replyReceivedPerThreadCap, defR.replyReceivedPerThreadCap, 0, 100_000),
      reactionReceived: clampInt(r.reactionReceived, defR.reactionReceived, 0, 5_000),
      reactionReceivedDailyCap: clampInt(r.reactionReceivedDailyCap, defR.reactionReceivedDailyCap, 0, 100_000),
      qaAccepted: clampInt(r.qaAccepted, defR.qaAccepted, 0, 50_000),
      threadFeatured: clampInt(r.threadFeatured, defR.threadFeatured, 0, 50_000),
      guestbookPost: clampInt(r.guestbookPost, defR.guestbookPost, 0, 10_000),
      guestbookWeeklyMax: clampInt(r.guestbookWeeklyMax, defR.guestbookWeeklyMax, 0, 50),
      inviteInviter: clampInt(r.inviteInviter, defR.inviteInviter, 0, 50_000),
      inviteInvitee: clampInt(r.inviteInvitee, defR.inviteInvitee, 0, 50_000),
      defaultDailyEarnedCap: clampInt(r.defaultDailyEarnedCap, defR.defaultDailyEarnedCap, 10, 100_000),
    },
    sinks: {
      tipEnabled: s.tipEnabled !== undefined ? Boolean(s.tipEnabled) : defS.tipEnabled,
      tipPresets: normalizePresets(s.tipPresets, defS.tipPresets, tipMin, tipMaxDefault),
      tipMin,
      tipMaxDefault,
      tipBurnRatePct: clampInt(s.tipBurnRatePct, defS.tipBurnRatePct, 0, 50),
      bountyEnabled: s.bountyEnabled !== undefined ? Boolean(s.bountyEnabled) : defS.bountyEnabled,
      bountyPresets: normalizePresets(s.bountyPresets, defS.bountyPresets, bountyMin, bountyMax),
      bountyMin,
      bountyMax,
      makeupCheckinCost: clampInt(s.makeupCheckinCost, defS.makeupCheckinCost, 0, 100_000),
      makeupCheckinMonthlyMax: clampInt(s.makeupCheckinMonthlyMax, defS.makeupCheckinMonthlyMax, 0, 31),
      bumpThreadCost: clampInt(s.bumpThreadCost, defS.bumpThreadCost, 0, 100_000),
      bumpThreadCooldownHours: clampInt(s.bumpThreadCooldownHours, defS.bumpThreadCooldownHours, 1, 720),
      highlightThreadCost: clampInt(s.highlightThreadCost, defS.highlightThreadCost, 0, 100_000),
      highlightDurationHours: clampInt(s.highlightDurationHours, defS.highlightDurationHours, 1, 720),
      customSealCost: clampInt(s.customSealCost, defS.customSealCost, 0, 100_000),
      customSealRenameCost: clampInt(s.customSealRenameCost, defS.customSealRenameCost, 0, 100_000),
      customSealMinChars,
      customSealMaxChars,
      redeemInviteQuotaCost: clampInt(s.redeemInviteQuotaCost, defS.redeemInviteQuotaCost, 0, 100_000),
      redeemInviteQuotaMonthlyMax: clampInt(s.redeemInviteQuotaMonthlyMax, defS.redeemInviteQuotaMonthlyMax, 0, 100),
      redeemCircleQuotaCost: clampInt(s.redeemCircleQuotaCost, defS.redeemCircleQuotaCost, 0, 100_000),
      redeemCircleQuotaMonthlyMax: clampInt(s.redeemCircleQuotaMonthlyMax, defS.redeemCircleQuotaMonthlyMax, 0, 50),
      changeUsernameCost: clampInt(s.changeUsernameCost, defS.changeUsernameCost, 0, 100_000),
      changeUsernameCooldownDays: clampInt(s.changeUsernameCooldownDays, defS.changeUsernameCooldownDays, 0, 3650),
      resourceUnlockEnabled:
        s.resourceUnlockEnabled !== undefined ? Boolean(s.resourceUnlockEnabled) : defS.resourceUnlockEnabled,
      resourceUnlockMin,
      resourceUnlockMax,
      resourceUnlockCreatorSharePct: clampInt(
        s.resourceUnlockCreatorSharePct,
        defS.resourceUnlockCreatorSharePct,
        0,
        100,
      ),
    },
    notifications: {
      emailInstantEnabled:
        n.emailInstantEnabled !== undefined ? Boolean(n.emailInstantEnabled) : defN.emailInstantEnabled,
      emailInstantMinAmount: clampInt(n.emailInstantMinAmount, defN.emailInstantMinAmount, 1, 100_000),
      emailInstantCooldownMinutes: clampInt(
        n.emailInstantCooldownMinutes,
        defN.emailInstantCooldownMinutes,
        0,
        1440,
      ),
      emailWeeklyDigestEnabled:
        n.emailWeeklyDigestEnabled !== undefined ? Boolean(n.emailWeeklyDigestEnabled) : defN.emailWeeklyDigestEnabled,
    },
    levels: normalizeEconomyLevels(src.levels),
    shopItems: normalizeShopItems(src.shopItems),
    medals: normalizeMedals(src.medals),
    uidMarket: normalizeUidMarketConfig(src.uidMarket),
    onboarding: normalizeOnboardingConfig(src.onboarding),
    games: normalizeGamesConfig(src.games),
  };
}

export function getShopItemConfig(config, itemKey) {
  const cfg = normalizeEconomyConfig(config);
  return cfg.shopItems.find((i) => i.key === itemKey) || null;
}

export function getMedalConfig(config, medalKey) {
  const cfg = normalizeEconomyConfig(config);
  return cfg.medals.find((m) => m.key === medalKey) || null;
}

export function getPublicEconomyConfig(config) {
  const cfg = normalizeEconomyConfig(config);
  return {
    enabled: cfg.enabled,
    currencyNameZh: cfg.currencyNameZh,
    currencyNameEn: cfg.currencyNameEn,
    currencySymbol: cfg.currencySymbol,
    currencyUnitZh: cfg.currencyUnitZh,
    timezone: cfg.timezone,
    rewards: { ...cfg.rewards },
    sinks: {
      ...cfg.sinks,
      tipPresets: [...cfg.sinks.tipPresets],
      bountyPresets: [...cfg.sinks.bountyPresets],
    },
    notifications: { ...cfg.notifications },
    levels: cfg.levels.map((lvl) => ({ ...lvl })),
    shopItems: cfg.shopItems.map((i) => ({ ...i })),
    medals: cfg.medals.map((m) => ({ ...m })),
    uidMarket: { ...cfg.uidMarket },
    onboarding: {
      enabled: cfg.onboarding.enabled,
      graduationBonus: cfg.onboarding.graduationBonus,
      rewards: { ...cfg.onboarding.rewards },
    },
    games: {
      enabled: cfg.games.enabled,
      quarry: {
        ...cfg.games.quarry,
        prizes: cfg.games.quarry.prizes.map((p) => ({ ...p })),
      },
      codebreaker: { ...cfg.games.codebreaker },
      mines: {
        ...cfg.games.mines,
        betOptions: [...cfg.games.mines.betOptions],
        mineOptions: [...cfg.games.mines.mineOptions],
      },
      wheel: {
        ...cfg.games.wheel,
        betOptions: [...cfg.games.wheel.betOptions],
        segments: cfg.games.wheel.segments.map((s) => ({ ...s })),
      },
      blackjack: {
        ...cfg.games.blackjack,
        betOptions: [...cfg.games.blackjack.betOptions],
      },
      hilo: {
        ...cfg.games.hilo,
        betOptions: [...cfg.games.hilo.betOptions],
      },
    },
  };
}

export function resolveUserLevelState({ coinLevel = 1, coinEarnedTotal = 0, coinBalance = 0 }, config) {
  const cfg = normalizeEconomyConfig(config);
  const levels = cfg.levels;
  const numericLevel = Math.max(1, Math.min(Number(coinLevel || 1), levels.length));
  const current = levels.find((l) => l.level === numericLevel) || levels[0];
  const next = levels.find((l) => l.level === current.level + 1) || null;

  const earned = Math.max(0, Number(coinEarnedTotal || 0));
  const balance = Math.max(0, Number(coinBalance || 0));
  const eligibleForNext = Boolean(next && earned >= next.minEarned);
  const canUpgradeNow = Boolean(eligibleForNext && balance >= next.upgradeCost);
  const progressPct = next
    ? Math.max(
        0,
        Math.min(
          100,
          next.minEarned <= current.minEarned
            ? 100
            : Math.round(((earned - current.minEarned) / (next.minEarned - current.minEarned)) * 100),
        ),
      )
    : 100;

  return {
    level: current.level,
    current,
    next,
    isMaxLevel: !next,
    earned,
    balance,
    eligibleForNext,
    canUpgradeNow,
    earnedNeededForNext: next ? Math.max(0, next.minEarned - earned) : 0,
    balanceNeededForNext: next ? Math.max(0, next.upgradeCost - balance) : 0,
    progressPct,
    effectiveDailyCap: Math.max(cfg.rewards.defaultDailyEarnedCap, current.dailyCap),
    effectiveTipMax: Math.max(cfg.sinks.tipMaxDefault, current.tipMaxAmount),
    itemDiscountPct: current.itemDiscountPct,
    freeMakeupsPerMonth: current.freeMakeupsPerMonth,
    waiveTipBurn: Boolean(current.waiveTipBurn),
    customSealEligible: Boolean(current.customSealEligible),
  };
}

export function computeDiscountedPrice(basePrice, discountPct = 0) {
  const price = Math.max(0, Math.round(Number(basePrice || 0)));
  if (price === 0) return 0;
  const pct = Math.max(0, Math.min(90, Math.round(Number(discountPct || 0))));
  if (pct === 0) return price;
  return Math.max(1, Math.round((price * (100 - pct)) / 100));
}

export function getBizDate(dateInput = new Date(), timezone = 'Asia/Shanghai') {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const safeTz = normalizeTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value || '1970';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${day}`;
}

export function shiftBizDate(bizDateStr, deltaDays) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(bizDateStr || ''));
  if (!m) return getBizDate();
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(deltaDays || 0));
  const d = new Date(utc);
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const da = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${da}`;
}

export function getIsoWeekKey(bizDateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(bizDateStr || ''));
  if (!m) return '1970-W01';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getIsoWeekday(bizDateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(bizDateStr || ''));
  if (!m) return 1;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCDay() || 7;
}

export function getCheckinRewardForStreak(streakDay, config) {
  const cfg = normalizeEconomyConfig(config);
  const cycleDay = ((Math.max(1, Math.round(Number(streakDay || 1))) - 1) % 7) + 1;
  if (cycleDay >= 7) return cfg.rewards.checkinDay7;
  if (cycleDay >= 3) return cfg.rewards.checkinDay3_6;
  return cfg.rewards.checkinDay1_2;
}
