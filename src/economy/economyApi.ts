import { useEffect, useState } from 'react'
import { toast, type ToastRewardPayload } from '../components/SwissToast'
import { ApiError } from '../guestbook/shared'

export type EconomyBadgeTone = 'stone' | 'mist' | 'pine' | 'ridge' | 'summit' | 'ink' | 'vermilion' | 'gold'

export interface EconomyLevelTier {
  level: number
  nameZh: string
  nameEn: string
  minEarned: number
  upgradeCost: number
  dailyCap: number
  itemDiscountPct: number
  tipMaxAmount: number
  bonusInviteQuota: number
  bonusCircleQuota: number
  freeMakeupsPerMonth: number
  waiveTipBurn: boolean
  customSealEligible: boolean
  badgeTone: EconomyBadgeTone
}

export type CosmeticSlot = 'name_style' | 'card_theme' | 'seal_style' | 'floor_style'

export interface ShopItemConfig {
  key: string
  kind: 'consumable' | 'frame' | 'name_style' | 'card_theme' | 'seal_style' | 'floor_style' | 'privilege'
  nameZh: string
  nameEn: string
  descZh: string
  descEn: string
  price: number
  monthlyLimit: number
  discountable: boolean
  enabled: boolean
  sortOrder: number
  shopGroup?: 'checkin' | 'forum' | 'arcade' | 'identity'
  frameSeries?: string
  cosmeticSeries?: string
  animated?: boolean
  exclusiveRule?: string
}

export interface MedalAutoRuleMeta {
  key: string
  operator: 'gte' | 'lte'
  labelZh: string
  labelEn: string
  unitZh: string
  unitEn: string
  defaultThreshold: number
}

export interface MedalConfig {
  key: string
  iconKey?: string
  chassis?: 'octagon' | 'shield' | 'diamond' | 'hexagon'
  category?: string
  code: string
  nameZh: string
  nameEn: string
  descZh: string
  descEn: string
  sourceType: 'achievement' | 'shop' | 'special'
  tier: 'stone' | 'ink' | 'vermilion' | 'gold'
  price: number
  maxSupply: number
  enabled: boolean
  autoRule: string
  autoThreshold: number
  sortOrder: number
}

export interface EquippedMedalItem {
  key: string
  iconKey?: string
  chassis?: 'octagon' | 'shield' | 'diamond' | 'hexagon'
  code: string
  nameZh: string
  nameEn: string
  tier: 'stone' | 'ink' | 'vermilion' | 'gold'
}

export interface PublicUserMedal extends EquippedMedalItem {
  descZh: string
  descEn: string
  sourceType: 'achievement' | 'shop' | 'special'
  equipped: boolean
  equipOrder: number
  acquiredAt: string
  note: string
}

export interface QuarryPrizeConfig {
  key: string
  labelZh: string
  labelEn: string
  kind: 'coins' | 'item' | 'medal'
  value: string
  fallbackCoins: number
  weight: number
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary'
}

export interface WheelSegmentConfig {
  key: string
  labelZh: string
  labelEn: string
  multiplier: number
  weight: number
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary'
  tone: 'paper' | 'stone' | 'muted' | 'ink' | 'vermilion' | 'gold'
}

export interface GamesConfig {
  enabled: boolean
  quarry: {
    enabled: boolean
    cost: number
    dailyMaxPlays: number
    pityThreshold: number
    prizes: QuarryPrizeConfig[]
  }
  codebreaker: {
    enabled: boolean
    cost: number
    dailyMaxPlays: number
    maxAttempts: number
    rewardStep1_3: number
    rewardStep4: number
    rewardStep5: number
    rewardStep6: number
  }
  mines: {
    enabled: boolean
    dailyMaxPlays: number
    betOptions: number[]
    mineOptions: number[]
    houseEdgePct: number
    maxPayoutMultiplier: number
  }
  wheel: {
    enabled: boolean
    dailyMaxPlays: number
    betOptions: number[]
    segments: WheelSegmentConfig[]
  }
  blackjack: {
    enabled: boolean
    dailyMaxPlays: number
    betOptions: number[]
    blackjackPayoutMultiplier: number
    allowDouble: boolean
  }
  hilo: {
    enabled: boolean
    dailyMaxPlays: number
    betOptions: number[]
    houseEdgePct: number
    maxPayoutMultiplier: number
    freeSkips: number
  }
}

export interface UidMarketConfig {
  enabled: boolean
  minLevel: number
  cooldownDays: number
  allowSelfPickGlobal: boolean
}

export interface EconomyConfig {
  enabled: boolean
  currencyNameZh: string
  currencyNameEn: string
  currencySymbol: string
  currencyUnitZh: string
  timezone: string
  rewards: {
    registerBonus: number
    checkinDay1_2: number
    checkinDay3_6: number
    checkinDay7: number
    postComment: number
    postCommentMinChars: number
    postCommentDailyMax: number
    postCommentPerPostMax: number
    circleThread: number
    circleThreadMinChars: number
    circleThreadDailyMax: number
    circleReply: number
    circleReplyMinChars: number
    circleReplyDailyMax: number
    circleReplyPerThreadMax: number
    replyReceived: number
    replyReceivedPerThreadCap: number
    reactionReceived: number
    reactionReceivedDailyCap: number
    qaAccepted: number
    threadFeatured: number
    guestbookPost: number
    guestbookWeeklyMax: number
    inviteInviter: number
    inviteInvitee: number
    defaultDailyEarnedCap: number
  }
  sinks: {
    tipEnabled: boolean
    tipPresets: number[]
    tipMin: number
    tipMaxDefault: number
    tipBurnRatePct: number
    bountyEnabled: boolean
    bountyPresets: number[]
    bountyMin: number
    bountyMax: number
    makeupCheckinCost: number
    makeupCheckinMonthlyMax: number
    bumpThreadCost: number
    bumpThreadCooldownHours: number
    highlightThreadCost: number
    highlightDurationHours: number
    customSealCost: number
    customSealRenameCost: number
    customSealMinChars: number
    customSealMaxChars: number
    redeemInviteQuotaCost: number
    redeemInviteQuotaMonthlyMax: number
    redeemCircleQuotaCost: number
    redeemCircleQuotaMonthlyMax: number
    changeUsernameCost: number
    changeUsernameCooldownDays: number
    resourceUnlockEnabled: boolean
    resourceUnlockMin: number
    resourceUnlockMax: number
    resourceUnlockCreatorSharePct: number
  }
  notifications: {
    emailInstantEnabled: boolean
    emailInstantMinAmount: number
    emailInstantCooldownMinutes: number
    emailWeeklyDigestEnabled: boolean
  }
  levels: EconomyLevelTier[]
  shopItems?: ShopItemConfig[]
  medals?: MedalConfig[]
  uidMarket?: UidMarketConfig
  onboarding?: {
    enabled: boolean
    graduationBonus: number
    rewards: Record<string, number>
  }
  games?: GamesConfig
}

export interface UserLevelState {
  level: number
  current: EconomyLevelTier
  next: EconomyLevelTier | null
  isMaxLevel: boolean
  earned: number
  balance: number
  eligibleForNext: boolean
  canUpgradeNow: boolean
  earnedNeededForNext: number
  balanceNeededForNext: number
  progressPct: number
  effectiveDailyCap: number
  effectiveTipMax: number
  itemDiscountPct: number
  freeMakeupsPerMonth: number
  waiveTipBurn: boolean
  customSealEligible: boolean
  discountedUpgradeCost?: number
  canUpgradeWithVoucher?: boolean
}

export interface CheckinDayItem {
  date: string
  isToday: boolean
  isYesterday: boolean
  checked: boolean
  isMakeup: boolean
  streakDay: number | null
  reward: number | null
}

export interface EconomySummary {
  enabled: boolean
  todayBizDate: string
  balance: number
  earnedTotal: number
  spentTotal: number
  levelState: UserLevelState
  dailyCap: {
    used: number
    limit: number
    bonusToday?: number
    remaining: number
  }
  activeBuffs?: {
    interactBoostUntil: string
    interactBoostActive: boolean
    weeklyQuestBoostActive: boolean
    weeklyQuestBoostWeek: string
    minesShieldCharges: number
  }
  checkin: {
    checkedInToday: boolean
    checkedInYesterday: boolean
    streak: number
    todayReward: number
    boostRemaining?: number
    critCharges?: number
    streakFreezeCharges?: number
    makeupVoucherCount?: number
    canMakeupYesterday: boolean
    makeupCost: number
    makeupBaseCost: number
    freeMakeupsRemaining: number
    makeupRemainingThisMonth: number
    usedMakeupsMonth: number
    totalMakeupsAllowed: number
    strip: CheckinDayItem[]
  }
  monthStats: {
    month: string
    income: number
    expense: number
    net: number
    count: number
  }
  pricing: {
    bumpThread: number
    bumpThreadBase: number
    highlightThread: number
    highlightThreadBase: number
    makeupCheckin: number
    makeupCheckinBase: number
    customSeal: number
    customSealFirst: number
    customSealRename: number
    redeemInviteQuota: number
    redeemCircleQuota: number
    changeUsername: number
    itemDiscountPct: number
  }
  benefits: {
    customSeal: string
    customSealEnabled: boolean
    customSealEligible: boolean
    inviteQuota: number
    inviteRedeemRemainingMonth: number | null
    circleQuota: number
    circleRedeemRemainingMonth: number | null
    username: string
    nextUsernameChangeAt: string | null
    avatarFrame?: string
    checkinBoostRemaining?: number
    checkinCritCharges?: number
    streakFreezeCharges?: number
    levelDiscountVoucherCount?: number
    shopCouponCount?: number
    bumpResetVoucherCount?: number
  }
  inventory?: Record<string, number>
  medalsSummary?: {
    ownedCount: number
    equipped: EquippedMedalItem[]
  }
  config: EconomyConfig
}

export interface ShopQuotaMeta {
  unlimited: boolean
  total: number | null
  used: number
  remaining: number | null
}

export interface ShopCatalogItem extends ShopItemConfig {
  effectivePrice: number
  discountPct: number
  ownedQty: number
  owned: boolean
  equipped: boolean
  usedThisMonth: number
  remainingThisMonth: number | null
  salesCount: number
  unavailableReason?:
    | 'circles_disabled'
    | 'circle_quota_policy_disabled'
    | 'invite_quota_policy_disabled'
    | 'quota_already_unlimited'
    | 'founding_frame_exclusive'
    | 'onboarding_frame_exclusive'
    | 'medal_slots_max_reached'
    | null
  quotaMeta?: ShopQuotaMeta | null
}

export interface ShopCatalogResponse {
  enabled: boolean
  discountPct: number
  avatarFrame: string
  nameStyle?: string
  cardTheme?: string
  sealStyle?: string
  floorStyle?: string
  medalSlots?: number
  aiQuotaBonusToday?: number
  customSeal: string
  customSealEnabled: boolean
  checkinBoostRemaining: number
  checkinCritCharges?: number
  streakFreezeCharges?: number
  interactBoostUntil?: string
  interactBoostActive?: boolean
  weeklyQuestBoostActive?: boolean
  minesShieldCharges?: number
  shopCouponCount?: number
  inventory: Record<string, number>
  items: ShopCatalogItem[]
}

export interface MedalCatalogItem extends MedalConfig {
  ruleOperator?: 'gte' | 'lte'
  currentValue?: number
  mintedCount: number
  soldOut: boolean
  owned: boolean
  equipped: boolean
  equipOrder: number
  acquiredAt: string | null
  acquiredSource: string | null
  acquiredNote: string
  progress: number
  canClaimAchievement: boolean
}

export interface MedalsCatalogResponse {
  enabled: boolean
  ownedCount: number
  maxEquippedSlots?: number
  equippedKeys: string[]
  medals: MedalCatalogItem[]
}

export interface UidMarketListing {
  id: string
  uid: number
  label: string
  note: string
  price: number
  digits: number
  source?: 'exact_listing' | 'rule_self_pick'
  ruleId?: string | null
  ruleKey?: string | null
  ruleName?: string
}

export interface UidSelfPickRule {
  id: string
  ruleKey: string | null
  name: string
  pattern: string
  description: string
  tierLabel: string
  salePrice: number
}

export interface UidRulePoolResponse {
  items: UidMarketListing[]
  hasMore: boolean
  seed: number
}

export interface UidCatalogRuleFacet {
  id: string
  ruleKey: string | null
  name: string
  tierLabel: string
  salePrice: number
  count: number
}

export interface UidMarketCatalogSlice {
  items: UidMarketListing[]
  total: number
  totalAll: number
  offset: number
  limit: number
  hasMore: boolean
  facets: {
    all: number
    exact: number
    rules: UidCatalogRuleFacet[]
  }
}

export interface UidMarketQueryParams {
  category?: string
  digits?: 'all' | 'short' | '4' | 'long'
  q?: string
  noFour?: boolean
  priceBand?: 'all' | 'lte400' | '401_800' | 'gt800'
  affordableOnly?: boolean
  sort?: 'featured' | 'price_asc' | 'price_desc' | 'uid_asc' | 'digits_asc'
  offset?: number
  limit?: number
}

export interface UidMarketResponse {
  enabled: boolean
  config: UidMarketConfig
  listings: UidMarketListing[]
  ruleListings?: UidMarketListing[]
  rulePoolHasMore?: boolean
  selfPickRules: UidSelfPickRule[]
  catalog?: UidMarketCatalogSlice
  userState: {
    currentUid: number | null
    isVanityUid: boolean
    uidLabel: string
    balance: number
    level: number
    nextPurchaseAt: string | null
  } | null
}

export interface UidQuoteResponse {
  uid: number
  purchasable: boolean
  reason: string
  isVanityUid: boolean
  uidLabel: string
  note?: string
  ruleName?: string
  price: number
  mode: 'exact_listing' | 'rule_self_pick' | null
}

export interface CodebreakerSession {
  sessionId: string
  status: 'active' | 'won' | 'lost'
  betAmount: number
  payoutAmount: number
  maxAttempts: number
  attempts: Array<{ step: number; guess: string; bulls: number; cows: number }>
  secret: string | null
  createdAt: string
  finishedAt: string | null
}

export interface MinesSession {
  sessionId: string
  status: 'active' | 'won' | 'lost' | 'cashed_out'
  betAmount: number
  mineCount: number
  revealed: number[]
  defusedMines?: number[]
  shieldUsed?: boolean
  hitMine: number | null
  mines: number[] | null
  currentMultiplier: number
  nextMultiplier: number
  currentPayout: number
  payoutAmount: number
  createdAt: string
  finishedAt: string | null
}

export interface QuarryDrawResult {
  prizeKey: string
  labelZh: string
  labelEn: string
  kind: 'coins' | 'item' | 'medal'
  value: string
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary'
  coinsWon: number
  itemWon: string | null
  medalWon: string | null
  convertedToCoins: boolean
  isPityHit: boolean
}

export interface PlayingCard {
  rank?: string
  suit?: 'spades' | 'hearts' | 'diamonds' | 'clubs'
  rankValue?: number
  hidden?: boolean
  kind?: 'start' | 'win' | 'loss' | 'skip'
  direction?: 'high' | 'low'
  multiplier?: number
}

export interface WheelLeaderboardEntry {
  rank: number
  id: string
  username: string
  displayName: string
  avatarUrl: string
  avatarFrame: string
  nameStyle?: string
  uid: number | null
  isVanityUid: boolean
  uidLabel: string
  multiplier: number
  payoutAmount: number
  betAmount: number
  segmentKey: string
  labelZh: string
  labelEn: string
  createdAt: string
}

export interface RecentWheelSpin {
  id: string
  cost: number
  baseStake: number
  payout: number
  multiplier: number
  segmentKey: string
  labelZh: string
  labelEn: string
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary'
  usedTicket: boolean
  createdAt: string
}

export interface BlackjackSession {
  sessionId: string
  status: 'active' | 'won' | 'lost' | 'push'
  outcome: string | null
  betAmount: number
  payoutAmount: number
  doubled: boolean
  canDouble: boolean
  playerCards: PlayingCard[]
  dealerCards: PlayingCard[]
  playerScore: number
  playerSoft: boolean
  dealerScore: number
  dealerSoft: boolean
  blackjackPayoutMultiplier: number
  createdAt: string
  finishedAt: string | null
}

export interface HiLoOption {
  mode: 'strict_high' | 'strict_low' | 'same_only' | 'gte' | 'lte'
  winCount: number
  probabilityPct: number
  stepMultiplier: number
  nextMultiplier: number
}

export interface HiLoSession {
  sessionId: string
  status: 'active' | 'won' | 'lost' | 'cashed_out'
  betAmount: number
  payoutAmount: number
  currentCard: PlayingCard | null
  history: PlayingCard[]
  streak: number
  currentMultiplier: number
  currentPayout: number
  maxPayoutMultiplier: number
  freeSkipsLeft: number
  skipsUsed: number
  options: { high: HiLoOption; low: HiLoOption } | null
  lastResult: {
    direction: 'high' | 'low'
    won: boolean
    fromCard: PlayingCard
    toCard: PlayingCard
    stepMultiplier: number
    multiplier?: number
  } | null
  createdAt: string
  finishedAt: string | null
}

export interface ArcadeOverviewResponse {
  enabled: boolean
  config: GamesConfig
  userStats: {
    quarryToday: number
    quarryLimit: number
    quarryPityProgress: number
    quarryPityThreshold: number
    codebreakerToday: number
    codebreakerLimit: number
    codebreakerExtraAttempts?: number
    minesToday: number
    minesLimit: number
    minesShieldCharges?: number
    wheelToday: number
    wheelLimit: number
    wheelTickets: number
    blackjackToday: number
    blackjackLimit: number
    blackjackTickets?: number
    hiloToday: number
    hiloLimit: number
    hiloSkipCards: number
    totalPlays: number
    wins: number
    totalBet: number
    totalPayout: number
    netProfit: number
  } | null
  activeCodebreaker: CodebreakerSession | null
  activeMines: MinesSession | null
  activeBlackjack: BlackjackSession | null
  activeHiLo: HiLoSession | null
  recentQuarry: Array<{
    id: string
    cost: number
    payout: number
    prize: QuarryDrawResult
    createdAt: string
  }>
  recentWheel: RecentWheelSpin[]
  dailyWheelBoard: WheelLeaderboardEntry[]
  recentWinners: Array<{
    id: string
    gameType: 'quarry' | 'codebreaker' | 'mines' | 'wheel' | 'blackjack' | 'hilo'
    username: string
    displayName: string
    betAmount: number
    payoutAmount: number
    detail: string
    meta?: {
      segmentKey?: string
      labelZh?: string
      labelEn?: string
      multiplier?: number
      steps?: number
      revealedCount?: number
      outcome?: string
      streak?: number
    }
    createdAt: string
  }>
}

export type ArcadeGameKind = 'quarry' | 'codebreaker' | 'mines' | 'wheel' | 'blackjack' | 'hilo'
export type ArcadeLeaderboardGameFilter = 'all' | ArcadeGameKind
export type ArcadeLeaderboardPeriod = 'today' | 'week' | 'month' | 'all'
export type ArcadeLeaderboardMetric = 'net' | 'payout' | 'best' | 'plays'

export interface ArcadeLeaderboardUserIdentity {
  userId: string
  username: string
  displayName: string
  avatarUrl: string
  avatarFrame: string
  nameStyle?: string
  role: string
  uid: number | null
  isVanityUid: boolean
  uidLabel: string
  coinLevel: number
  coinLevelInfo: {
    level: number
    nameZh: string
    nameEn: string
    badgeTone: 'stone' | 'ink' | 'vermilion' | 'gold'
  }
}

export interface ArcadeLeaderboardEntry extends ArcadeLeaderboardUserIdentity {
  rank: number
  plays: number
  wins: number
  winRatePct: number
  totalBet: number
  totalPayout: number
  netProfit: number
  roiPct: number
  bestPayout: number
  bestMultiplier: number
  bestCodebreakerSteps: number
  bestHiLoStreak: number
  bestMinesRevealed: number
  bestGameType: ArcadeGameKind
  favoriteGame: ArcadeGameKind
  lastPlayedAt: string
}

export interface ArcadeLeaderboardMe extends Omit<ArcadeLeaderboardEntry, 'rank'> {
  ranked: boolean
  rank: number | null
  totalRanked: number
  inTopList: boolean
  gapToPrev: number
}

export interface ArcadeHallOfFameRecord {
  gameType: ArcadeGameKind
  sessionId: string | null
  player: ArcadeLeaderboardUserIdentity | null
  betAmount: number
  payoutAmount: number
  meta: {
    rarity?: string
    prizeKind?: string
    segmentKey?: string
    labelZh?: string
    labelEn?: string
    payoutAmount?: number
    multiplier?: number
    steps?: number
    revealedCount?: number
    streak?: number
    outcome?: string
  } | null
  createdAt: string
}

export interface ArcadeGameBreakdownItem {
  gameType: ArcadeGameKind
  plays: number
  wins: number
  winRatePct: number
  activePlayers: number
  totalBet: number
  totalPayout: number
  avgPayout: number
  sharePct: number
}

export interface ArcadeLeaderboardResponse {
  enabled: boolean
  filters: {
    game: ArcadeLeaderboardGameFilter
    period: ArcadeLeaderboardPeriod
    metric: ArcadeLeaderboardMetric
    limit: number
    bizDate: string
  }
  overview: {
    activePlayers: number
    totalPlays: number
    totalWins: number
    avgWinRatePct: number
    totalBet: number
    totalPayout: number
    netPayout: number
    topSinglePayout: number
    topSingleMultiplier: number
  }
  entries: ArcadeLeaderboardEntry[]
  me: ArcadeLeaderboardMe | null
  hallOfFame: ArcadeHallOfFameRecord[]
  gameBreakdown: ArcadeGameBreakdownItem[]
}

export interface CoinLedgerItem {
  id: string
  userId: string
  user?: {
    id: string
    uid: number | null
    username: string
    displayName: string
  }
  delta: number
  balanceAfter: number
  kind: string
  category: string
  bizDate: string
  refType: string
  refId: string
  refUrl: string | null
  note: string
  meta: Record<string, unknown>
  createdAt: string
  displayTime?: string
  displayKind?: string
  displayCategory?: string
  displayNote?: string
  counterparty: {
    uid: number | null
    username: string
    displayName: string
  } | null
}

export interface LedgerResponse {
  items: CoinLedgerItem[]
  total: number
  hasMore: boolean
  summary: {
    income: number
    expense: number
    net: number
    count: number
  }
}

export interface TipSummary {
  count: number
  totalAmount: number
  recent: Array<{
    id: string
    amount: number
    message: string
    createdAt: string
    sender: {
      uid: number | null
      username: string
      displayName: string
      avatarUrl: string
    } | null
  }>
}

export interface CoinRewardHint {
  awarded: boolean
  delta: number
  balanceAfter?: number
  currencyNameZh?: string
  currencySymbol?: string
}

// ── Lightweight Event Buses for Live Balance & Config Sync ──
const economyListeners = new Set<() => void>()
const configListeners = new Set<(cfg: EconomyConfig | null) => void>()
let cachedEconomyConfig: EconomyConfig | null = null

export function primeEconomyConfig(cfg?: EconomyConfig | null): void {
  if (!cfg) return
  cachedEconomyConfig = cfg
  for (const fn of configListeners) {
    try {
      fn(cfg)
    } catch {
      /* ignore */
    }
  }
}

export function useEconomyConfig(): EconomyConfig | null {
  const [cfg, setCfg] = useState<EconomyConfig | null>(cachedEconomyConfig)
  useEffect(() => {
    setCfg(cachedEconomyConfig)
    configListeners.add(setCfg)
    return () => {
      configListeners.delete(setCfg)
    }
  }, [])
  return cfg
}

export function subscribeEconomyChange(fn: () => void): () => void {
  economyListeners.add(fn)
  return () => {
    economyListeners.delete(fn)
  }
}

export function notifyEconomyChanged(): void {
  for (const fn of economyListeners) {
    try {
      fn()
    } catch {
      /* ignore listener error */
    }
  }
}

/**
 * Bridge economy feedback directly into the single global SwissToast Top-Layer stack.
 */
export function emitEconomyToast(message: string, tone: 'accent' | 'neutral' | 'danger' = 'accent'): void {
  if (tone === 'danger') {
    toast.error(message)
  } else if (tone === 'neutral') {
    toast.info(message)
  } else {
    toast.success(message)
  }
}

/**
 * Emit a high-visibility Swiss Industrial reward toast with a handcrafted vector emblem
 * (ShanshiCoinIcon / MedalRibbonIcon / VanityDiamondIcon / SparkHighlightIcon) and prominent delta badge.
 */
export function emitRewardToast(payload: ToastRewardPayload): void {
  toast.reward(payload)
}

async function ecoReq<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiError(data?.error || `http_${res.status}`, res.status)
  }
  return data as T
}

export function fetchEconomySummary(): Promise<EconomySummary> {
  return ecoReq<EconomySummary>("/api/economy/summary")
}

export async function performDailyCheckinApi() {
  const res = await ecoReq<{
    ok: boolean
    checkinDate: string
    streakDay: number
    baseReward?: number
    reward: number
    boosted?: boolean
    boostRemainingAfter?: number
    critAttempted?: boolean
    critMultiplier?: number
    critMissed?: boolean
    critChargesAfter?: number
    streakFrozen?: boolean
    streakFreezeRemainingAfter?: number
    balanceAfter: number
    newlyGrantedMedals?: MedalConfig[]
    summary: EconomySummary
  }>("/api/economy/checkin", {
    method: "POST",
    body: "{}",
  })
  notifyEconomyChanged()
  return res
}

export async function performMakeupCheckinApi() {
  const res = await ecoReq<{
    ok: boolean
    targetDate: string
    streakDay: number
    cost: number
    usedVoucher?: string | null
    isFreePerk: boolean
    reward: number
    balanceAfter: number
    newlyGrantedMedals?: MedalConfig[]
    summary: EconomySummary
  }>("/api/economy/checkin/makeup", {
    method: "POST",
    body: "{}",
  })
  notifyEconomyChanged()
  return res
}

export async function upgradeCoinLevelApi(options: { useDiscountVoucher?: boolean } = {}) {
  const res = await ecoReq<{
    ok: boolean
    fromLevel: number
    toLevel: number
    levelInfo: EconomyLevelTier
    cost: number
    baseCost?: number
    usedVoucher?: string | null
    savedAmount?: number
    balanceAfter: number
    summary: EconomySummary
  }>("/api/economy/level-up", {
    method: "POST",
    body: JSON.stringify(options.useDiscountVoucher ? { useDiscountVoucher: true } : {}),
  })
  notifyEconomyChanged()
  return res
}

export function fetchEconomyLedger(params: {
  period?: "month" | "30d" | "7d" | "all"
  flow?: "all" | "in" | "out"
  category?: string
  lang?: string
  limit?: number
  offset?: number
} = {}): Promise<LedgerResponse> {
  const qs = new URLSearchParams()
  if (params.period) qs.set("period", params.period)
  if (params.flow) qs.set("flow", params.flow)
  if (params.category) qs.set("category", params.category)
  if (params.lang) qs.set("lang", params.lang)
  if (params.limit) qs.set("limit", String(params.limit))
  if (params.offset) qs.set("offset", String(params.offset))
  return ecoReq<LedgerResponse>(`/api/economy/ledger?${qs.toString()}`)
}

export function getLedgerExportUrl(params: {
  period?: "month" | "30d" | "7d" | "all"
  flow?: "all" | "in" | "out"
  category?: string
  lang?: string
} = {}): string {
  const qs = new URLSearchParams()
  if (params.period) qs.set("period", params.period)
  if (params.flow) qs.set("flow", params.flow)
  if (params.category) qs.set("category", params.category)
  if (params.lang) qs.set("lang", params.lang)
  return `/api/economy/ledger/export?${qs.toString()}`
}

export function fetchTargetTips(targetType: "post" | "thread" | "reply", targetId: string): Promise<TipSummary> {
  const qs = new URLSearchParams({ targetType, targetId })
  return ecoReq<TipSummary>(`/api/economy/tips?${qs.toString()}`)
}

export async function sendTipApi(payload: {
  targetType: "post" | "thread" | "reply"
  targetId: string
  amount: number
  message?: string
}) {
  const res = await ecoReq<{
    ok: boolean
    txId: string
    amount: number
    burned: number
    usedTipWaiver?: boolean
    netReceived: number
    senderBalanceAfter: number
    targetStats: TipSummary
    newlyGrantedMedals?: MedalConfig[]
  }>("/api/economy/tip", {
    method: "POST",
    body: JSON.stringify(payload),
  })
  notifyEconomyChanged()
  return res
}

export async function redeemBenefitApi(payload: {
  kind:
    | "invite_quota"
    | "invite_quota_pack_3"
    | "circle_quota"
    | "medal_slot_plus_1"
    | "custom_seal"
    | "toggle_seal"
    | "change_username"
  text?: string
  enabled?: boolean
  username?: string
}) {
  const res = await ecoReq<{
    ok: boolean
    kind: string
    cost: number
    usedVoucher?: string | null
    balanceAfter: number
    medalSlots?: number
    maxMedalSlots?: number
    shop?: ShopCatalogResponse
    summary: EconomySummary
    [key: string]: unknown
  }>("/api/economy/redeem", {
    method: "POST",
    body: JSON.stringify(payload),
  })
  notifyEconomyChanged()
  return res
}

export async function bumpThreadApi(
  threadId: string,
  useVoucher = true,
  options: { bypassCooldown?: boolean } = {},
) {
  const res = await ecoReq<{
    ok: boolean
    cost: number
    usedVoucher?: string | null
    usedCooldownReset?: boolean
    discountPct: number
    lastBumpedAt: string
    balanceAfter: number
  }>(`/api/threads/${encodeURIComponent(threadId)}/bump`, {
    method: "POST",
    body: JSON.stringify({
      useVoucher,
      ...(options.bypassCooldown ? { bypassCooldown: true } : {}),
    }),
  })
  notifyEconomyChanged()
  return res
}

export type HighlightCardKey =
  | "highlight_card_24h"
  | "highlight_card_72h"
  | "highlight_card_7d"
  | "highlight_emerald_48h"
  | "highlight_gold_72h"
  | "highlight_aurora_72h"

export async function highlightThreadApi(
  threadId: string,
  options: { useVoucher?: boolean; cardKey?: HighlightCardKey | "" } = {},
) {
  const res = await ecoReq<{
    ok: boolean
    cost: number
    usedVoucher?: string | null
    durationHours?: number
    highlightStyle?: "vermilion" | "emerald" | "gold" | "aurora"
    discountPct: number
    highlightedUntil: string
    balanceAfter: number
  }>(`/api/threads/${encodeURIComponent(threadId)}/highlight`, {
    method: "POST",
    body: JSON.stringify({
      useVoucher: options.useVoucher !== false,
      ...(options.cardKey ? { cardKey: options.cardKey } : {}),
    }),
  })
  notifyEconomyChanged()
  return res
}

export async function addThreadBountyApi(threadId: string, amount: number) {
  const res = await ecoReq<{
    ok: boolean
    added: number
    bountyAmount: number
    balanceAfter: number
  }>(`/api/threads/${encodeURIComponent(threadId)}/bounty/add`, {
    method: "POST",
    body: JSON.stringify({ amount }),
  })
  notifyEconomyChanged()
  return res
}

export async function unlockThreadResourceApi(threadId: string) {
  const res = await ecoReq<{
    ok: boolean
    alreadyUnlocked: boolean
    pricePaid: number
    balanceAfter: number
    lockedContentMd: string
    lockedContentHtml: string
  }>(`/api/threads/${encodeURIComponent(threadId)}/unlock`, {
    method: "POST",
    body: "{}",
  })
  notifyEconomyChanged()
  return res
}

/* ── Shanshi Hub 2.0 APIs: Shop, Bag, Medals, UID Market & Arcade ── */

export function fetchShopCatalog(): Promise<ShopCatalogResponse> {
  return ecoReq<ShopCatalogResponse>("/api/economy/shop")
}

export async function buyShopItemApi(
  itemKey: string,
  quantity = 1,
  options: { useCoupon?: boolean } = {},
) {
  const res = await ecoReq<{
    ok: boolean
    itemKey: string
    itemNameZh: string
    kind: string
    quantity: number
    newOwnedQty: number
    cost: number
    subtotalCost?: number
    couponUsed?: string | null
    couponSaved?: number
    balanceAfter: number
    avatarFrame: string
    nameStyle?: string
    cardTheme?: string
    sealStyle?: string
    shop: ShopCatalogResponse
    summary: EconomySummary
  }>("/api/economy/shop/buy", {
    method: "POST",
    body: JSON.stringify({
      itemKey,
      quantity,
      ...(options.useCoupon ? { useCoupon: true } : {}),
    }),
  })
  notifyEconomyChanged()
  return res
}

export async function activateBagItemApi(itemKey: string) {
  const res = await ecoReq<{
    ok: boolean
    itemKey: string
    checkinBoostRemaining?: number
    checkinCritCharges?: number
    streakFreezeCharges?: number
    interactBoostUntil?: string
    weeklyQuestBoostWeek?: string
    minesShieldCharges?: number
    dailyCapBonusAdded?: number
    dailyCapBonusToday?: number
    arcadeLimitBonusToday?: number
    quarryPityBonus?: number
    codebreakerExtraAttempts?: number
    unpacked?: Array<{ key: string; qty: number }>
    addedBoostDays?: number
    cooldownCleared?: string | boolean
    coinsWon?: number
    bonusItem?: string | null
    aiQuotaBonusAdded?: number
    aiQuotaBonusToday?: number
    unlockedFrame?: { key: string; nameZh: string; nameEn: string; animated: boolean } | null
    unlockedCosmetic?: {
      key: string
      kind: CosmeticSlot
      nameZh: string
      nameEn: string
      animated: boolean
    } | null
    unlockedCosmetics?: Array<{
      key: string
      kind: CosmeticSlot
      nameZh: string
      nameEn: string
      animated: boolean
    }>
    duplicateKeys?: string[]
    refundCoins?: number
    newlyGrantedMedals?: MedalConfig[]
    shop: ShopCatalogResponse
    summary: EconomySummary
  }>("/api/economy/bag/use", {
    method: "POST",
    body: JSON.stringify({ itemKey }),
  })
  notifyEconomyChanged()
  return res
}

export async function equipAvatarFrameApi(frameKey: string) {
  const res = await ecoReq<{
    ok: boolean
    avatarFrame: string
    shop: ShopCatalogResponse
    summary: EconomySummary
  }>("/api/economy/bag/equip-frame", {
    method: "POST",
    body: JSON.stringify({ frameKey }),
  })
  notifyEconomyChanged()
  return res
}

export async function equipCosmeticApi(slot: CosmeticSlot, itemKey: string) {
  const res = await ecoReq<{
    ok: boolean
    slot: CosmeticSlot
    itemKey: string
    nameStyle: string
    cardTheme: string
    sealStyle: string
    floorStyle?: string
    shop: ShopCatalogResponse
    summary: EconomySummary
  }>("/api/economy/bag/equip-cosmetic", {
    method: "POST",
    body: JSON.stringify({ slot, itemKey }),
  })
  notifyEconomyChanged()
  return res
}

export function fetchMedalsCatalog(): Promise<MedalsCatalogResponse> {
  return ecoReq<MedalsCatalogResponse>("/api/economy/medals")
}

export async function checkAchievementMedalsApi() {
  const res = await ecoReq<{
    ok: boolean
    newlyGranted: MedalConfig[]
    catalog: MedalsCatalogResponse
  }>("/api/economy/medals/check", {
    method: "POST",
    body: "{}",
  })
  notifyEconomyChanged()
  return res
}

export async function purchaseMedalApi(medalKey: string) {
  const res = await ecoReq<{
    ok: boolean
    medalKey: string
    medalNameZh: string
    cost: number
    balanceAfter: number
    catalog: MedalsCatalogResponse
    summary: EconomySummary
  }>("/api/economy/medals/buy", {
    method: "POST",
    body: JSON.stringify({ medalKey }),
  })
  notifyEconomyChanged()
  return res
}

export async function equipMedalsApi(medalKeys: string[]) {
  const res = await ecoReq<{
    ok: boolean
    equippedKeys: string[]
    catalog: MedalsCatalogResponse
  }>("/api/economy/medals/equip", {
    method: "POST",
    body: JSON.stringify({ medalKeys }),
  })
  notifyEconomyChanged()
  return res
}

export function fetchUidMarket(params: UidMarketQueryParams = {}): Promise<UidMarketResponse> {
  const qs = new URLSearchParams()
  if (params.category && params.category !== 'all') qs.set('category', params.category)
  if (params.digits && params.digits !== 'all') qs.set('digits', params.digits)
  if (params.q && params.q.trim()) qs.set('q', params.q.trim())
  if (params.noFour) qs.set('noFour', '1')
  if (params.priceBand && params.priceBand !== 'all') qs.set('priceBand', params.priceBand)
  if (params.affordableOnly) qs.set('affordableOnly', '1')
  if (params.sort && params.sort !== 'featured') qs.set('sort', params.sort)
  if (params.offset && params.offset > 0) qs.set('offset', String(params.offset))
  if (params.limit) qs.set('limit', String(params.limit))
  const suffix = qs.toString()
  return ecoReq<UidMarketResponse>(suffix ? `/api/economy/uids?${suffix}` : '/api/economy/uids')
}

export function fetchUidRulePoolApi(params: {
  ruleId?: string
  digits?: 'all' | 'short' | '4' | 'long'
  seed?: number
  limit?: number
} = {}): Promise<UidRulePoolResponse> {
  const qs = new URLSearchParams()
  if (params.ruleId) qs.set('ruleId', params.ruleId)
  if (params.digits && params.digits !== 'all') qs.set('digits', params.digits)
  if (params.seed) qs.set('seed', String(params.seed))
  if (params.limit) qs.set('limit', String(params.limit))
  const q = qs.toString()
  return ecoReq<UidRulePoolResponse>(`/api/economy/uids/pool${q ? `?${q}` : ''}`)
}

export function quoteCustomUidApi(uid: string | number): Promise<UidQuoteResponse> {
  return ecoReq<UidQuoteResponse>(`/api/economy/uids/quote?uid=${encodeURIComponent(String(uid))}`)
}

export async function purchaseMarketUidApi(uid: number) {
  const res = await ecoReq<{
    ok: boolean
    previousUid: number | null
    uid: number
    uidLabel: string
    cost: number
    balanceAfter: number
    market: UidMarketResponse
    summary: EconomySummary
  }>("/api/economy/uids/buy", {
    method: "POST",
    body: JSON.stringify({ uid }),
  })
  notifyEconomyChanged()
  return res
}

export function fetchArcadeOverview(): Promise<ArcadeOverviewResponse> {
  return ecoReq<ArcadeOverviewResponse>("/api/economy/games")
}

export function fetchArcadeLeaderboard(params: {
  game?: ArcadeLeaderboardGameFilter
  period?: ArcadeLeaderboardPeriod
  metric?: ArcadeLeaderboardMetric
  limit?: number
} = {}): Promise<ArcadeLeaderboardResponse> {
  const qs = new URLSearchParams()
  if (params.game && params.game !== 'all') qs.set('game', params.game)
  if (params.period && params.period !== 'all') qs.set('period', params.period)
  if (params.metric && params.metric !== 'net') qs.set('metric', params.metric)
  if (params.limit && params.limit !== 30) qs.set('limit', String(params.limit))
  const suffix = qs.toString()
  return ecoReq<ArcadeLeaderboardResponse>(
    suffix ? `/api/economy/games/leaderboard?${suffix}` : '/api/economy/games/leaderboard',
  )
}

export async function playQuarryDrawApi() {
  const res = await ecoReq<{
    ok: boolean
    sessionId: string
    cost: number
    balanceAfter: number
    prize: QuarryDrawResult
    todayUsed: number
    dailyLimit: number
    pityProgress: number
    pityThreshold: number
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/quarry/draw", {
    method: "POST",
    body: "{}",
  })
  notifyEconomyChanged()
  return res
}

export async function startCodebreakerApi() {
  const res = await ecoReq<{
    ok: boolean
    resumed: boolean
    balanceAfter: number
    session: CodebreakerSession
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/codebreaker/start", {
    method: "POST",
    body: "{}",
  })
  notifyEconomyChanged()
  return res
}

export async function guessCodebreakerApi(sessionId: string, guess: string) {
  const res = await ecoReq<{
    ok: boolean
    won: boolean
    payout: number
    balanceAfter: number
    session: CodebreakerSession
    newlyGrantedMedals?: MedalConfig[]
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/codebreaker/guess", {
    method: "POST",
    body: JSON.stringify({ sessionId, guess }),
  })
  notifyEconomyChanged()
  return res
}

export async function startMinesGameApi(betAmount: number, mineCount: number) {
  const res = await ecoReq<{
    ok: boolean
    resumed: boolean
    balanceAfter: number
    session: MinesSession
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/mines/start", {
    method: "POST",
    body: JSON.stringify({ betAmount, mineCount }),
  })
  notifyEconomyChanged()
  return res
}

export async function revealMinesTileApi(sessionId: string, tileIndex: number) {
  const res = await ecoReq<{
    ok: boolean
    hitMine: boolean
    shieldTriggered?: boolean
    defusedMine?: number
    minesShieldRemaining?: number
    autoCashedOut?: boolean
    payout: number
    balanceAfter: number
    session: MinesSession
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/mines/reveal", {
    method: "POST",
    body: JSON.stringify({ sessionId, tileIndex }),
  })
  notifyEconomyChanged()
  return res
}

export async function cashoutMinesGameApi(sessionId: string) {
  const res = await ecoReq<{
    ok: boolean
    payout: number
    multiplier: number
    balanceAfter: number
    session: MinesSession
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/mines/cashout", {
    method: "POST",
    body: JSON.stringify({ sessionId }),
  })
  notifyEconomyChanged()
  return res
}

export async function spinWheelGameApi(betAmount?: number, useTicket = true) {
  const res = await ecoReq<{
    ok: boolean
    sessionId: string
    segmentIndex: number
    segment: WheelSegmentConfig
    cost: number
    baseStake: number
    usedTicket: boolean
    payout: number
    balanceAfter: number
    todayUsed: number
    dailyLimit: number
    newlyGrantedMedals?: MedalConfig[]
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/wheel/spin", {
    method: "POST",
    body: JSON.stringify({ betAmount, useTicket }),
  })
  notifyEconomyChanged()
  return res
}

export async function startBlackjackGameApi(betAmount: number) {
  const res = await ecoReq<{
    ok: boolean
    resumed: boolean
    usedTicket?: boolean
    payout?: number
    balanceAfter: number
    session: BlackjackSession
    newlyGrantedMedals?: MedalConfig[]
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/blackjack/start", {
    method: "POST",
    body: JSON.stringify({ betAmount }),
  })
  notifyEconomyChanged()
  return res
}

export async function actBlackjackGameApi(sessionId: string, action: 'hit' | 'stand' | 'double') {
  const res = await ecoReq<{
    ok: boolean
    payout: number
    balanceAfter: number
    session: BlackjackSession
    newlyGrantedMedals?: MedalConfig[]
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/blackjack/action", {
    method: "POST",
    body: JSON.stringify({ sessionId, action }),
  })
  notifyEconomyChanged()
  return res
}

export async function startHiLoGameApi(betAmount: number) {
  const res = await ecoReq<{
    ok: boolean
    resumed: boolean
    balanceAfter: number
    session: HiLoSession
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/hilo/start", {
    method: "POST",
    body: JSON.stringify({ betAmount }),
  })
  notifyEconomyChanged()
  return res
}

export async function guessHiLoGameApi(sessionId: string, direction: 'high' | 'low') {
  const res = await ecoReq<{
    ok: boolean
    won: boolean
    autoCashedOut?: boolean
    payout: number
    balanceAfter: number
    session: HiLoSession
    newlyGrantedMedals?: MedalConfig[]
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/hilo/guess", {
    method: "POST",
    body: JSON.stringify({ sessionId, direction }),
  })
  notifyEconomyChanged()
  return res
}

export async function skipHiLoCardApi(sessionId: string) {
  const res = await ecoReq<{
    ok: boolean
    usedSkipCard: boolean
    balanceAfter: number
    session: HiLoSession
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/hilo/skip", {
    method: "POST",
    body: JSON.stringify({ sessionId }),
  })
  notifyEconomyChanged()
  return res
}

export async function cashoutHiLoGameApi(sessionId: string) {
  const res = await ecoReq<{
    ok: boolean
    payout: number
    multiplier: number
    balanceAfter: number
    session: HiLoSession
    newlyGrantedMedals?: MedalConfig[]
    arcade: ArcadeOverviewResponse
  }>("/api/economy/games/hilo/cashout", {
    method: "POST",
    body: JSON.stringify({ sessionId }),
  })
  notifyEconomyChanged()
  return res
}

export interface OnboardingQuestItem {
  key: string
  channel: string
  route: string
  progress: number
  target: number
  reward: number
  completed: boolean
  claimed: boolean
  claimedAt: string | null
}

export interface OnboardingQuestsPayload {
  enabled: boolean
  currencySymbol: string
  quests: OnboardingQuestItem[]
  totalCount: number
  completedCount: number
  claimedCount: number
  claimableCount: number
  claimableRewardSum: number
  stepRewardTotal: number
  totalPossibleReward: number
  graduation: {
    unlocked: boolean
    claimed: boolean
    claimedAt: string | null
    bonusReward: number
    medal: {
      key: string
      code: string
      nameZh: string
      nameEn: string
      tier: 'stone' | 'ink' | 'vermilion' | 'gold'
      chassis: 'octagon' | 'shield' | 'diamond' | 'hexagon'
      iconKey: string
    }
    frame: {
      key: string
      nameZh: string
      nameEn: string
      animated: boolean
    }
  }
  evaluatedAt: string
}

export async function fetchOnboardingQuests(signal?: AbortSignal): Promise<OnboardingQuestsPayload> {
  return ecoReq<OnboardingQuestsPayload>('/api/economy/onboarding', { signal })
}

export async function claimOnboardingQuestApi(questKey: string) {
  const res = await ecoReq<{
    ok: boolean
    questKey: string
    reward: number
    balanceAfter: number
    newlyGrantedMedals?: MedalConfig[]
    onboarding: OnboardingQuestsPayload
  }>('/api/economy/onboarding/claim', {
    method: 'POST',
    body: JSON.stringify({ questKey }),
  })
  notifyEconomyChanged()
  return res
}

export async function claimAllOnboardingQuestsApi() {
  const res = await ecoReq<{
    ok: boolean
    claimedKeys: string[]
    claimedCount: number
    totalReward: number
    balanceAfter: number
    newlyGrantedMedals?: MedalConfig[]
    onboarding: OnboardingQuestsPayload
  }>('/api/economy/onboarding/claim', {
    method: 'POST',
    body: JSON.stringify({ claimAll: true }),
  })
  notifyEconomyChanged()
  return res
}

export async function claimOnboardingGraduationApi() {
  const res = await ecoReq<{
    ok: boolean
    bonusReward: number
    stepRewardsTotal: number
    totalAwarded: number
    autoClaimedKeys: string[]
    balanceAfter: number
    medalGranted: boolean
    medalAutoEquipped: boolean
    frameGranted: boolean
    frameAutoEquipped: boolean
    newlyGrantedMedals?: MedalConfig[]
    onboarding: OnboardingQuestsPayload
  }>('/api/economy/onboarding/claim-graduation', {
    method: 'POST',
    body: JSON.stringify({}),
  })
  notifyEconomyChanged()
  return res
}
