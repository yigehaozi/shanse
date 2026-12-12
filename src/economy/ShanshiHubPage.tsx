import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { SiteFooter } from '../blog/SiteFooter'
import type { BlogBootstrap } from '../blog/types'
import { SwissDialog } from '../components/SwissDialogs'
import { UidBadge } from '../components/UidBadge'
import {
  ArcadeGridIcon,
  ArrowUpRightIcon,
  BagSatchelIcon,
  BlackjackCardIcon,
  BumpUpIcon,
  CheckIcon,
  CipherLockIcon,
  CirclesQuadIcon,
  CloseIcon,
  CouponTagIcon,
  CritBoltIcon,
  DewBoostIcon,
  FloorSpineIcon,
  FortuneWheelIcon,
  FrameCornerIcon,
  FreezeShieldIcon,
  HiLoScaleIcon,
  IdCardThemeIcon,
  InkBoostIcon,
  LedgerIcon,
  LinkChainIcon,
  MarketStoreIcon,
  MedalRibbonIcon,
  MinePickIcon,
  MineShieldIcon,
  PaletteSwatchIcon,
  QuestFlagIcon,
  RefreshIcon,
  ResourceBoxIcon,
  SealFinishIcon,
  SealStampIcon,
  SearchIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
  UserIcon,
  VanityDiamondIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { GuestbookAvatar } from '../guestbook/shared'
import { Link, navigate } from '../router'
import { getBrandDisplayName } from '../utils/constants'
import {
  getEconomyCopy,
  getShanshiHubCopy,
  resolveEconomyError,
} from '../utils/i18n-economy'
import { localizeShopItem } from '../utils/i18n-shanshi-catalog'
import { getShanshiMarketCopy } from '../utils/i18n-shanshi-hub'
import { getOnboardingCopy } from '../utils/i18n-onboarding'
import { SHOP_EXPANSION_UI, type FrameSubFilterKey } from '../utils/i18n-shop-catalog'
import {
  getCosmeticSlotLabel,
  getCosmeticsUiCopy,
  type CosmeticSubFilterKey,
} from '../utils/i18n-cosmetics'
import {
  computeHoursRemaining,
  getUtilityItemsCopy,
  type ConsumableSubFilterKey,
} from '../utils/i18n-utility-items'
import type { Language } from '../utils/languages'
import '../blog/blog.css'
import { CoinLevelBadge, CustomSealBadge } from './CoinLevelBadge'
import { BagUnboxDialog, type BagUnboxReveal } from './BagUnboxDialog'
import { EquippedMedalsRow, FramedAvatar } from './MedalBadge'
import {
  CosmeticPreviewStage,
  getCardThemeClass,
  resolveSealTone,
  StyledUserName,
} from './UserCosmetics'
import { ShanshiMedalsPanel } from './ShanshiMedalsPanel'
import { ShanshiQuestsPanel } from './ShanshiQuestsPanel'
import { ShanshiUidMarketPanel } from './ShanshiUidMarketPanel'
import { getSocialQuestsCopy } from '../utils/i18n-social'
import {
  activateBagItemApi,
  buyShopItemApi,
  emitEconomyToast,
  equipAvatarFrameApi,
  equipCosmeticApi,
  fetchEconomySummary,
  fetchShopCatalog,
  redeemBenefitApi,
  subscribeEconomyChange,
  useEconomyConfig,
  type CosmeticSlot,
  type EconomySummary,
  type ShopCatalogItem,
  type ShopCatalogResponse,
} from './economyApi'
import './economy.css'

export type ShanshiHubTab = 'shop' | 'quests' | 'medals' | 'uids' | 'bag'

const VALID_ARCADE_GAME_PARAMS = new Set([
  'quarry',
  'codebreaker',
  'mines',
  'wheel',
  'blackjack',
  'hilo',
])

function resolveTabFromRoute(tabParam?: string, search?: string): ShanshiHubTab {
  const fromQuery = new URLSearchParams(search || '').get('tab') || ''
  const raw = (tabParam || fromQuery || 'shop').toLowerCase()
  if (raw === 'quests' || raw === 'medals' || raw === 'uids' || raw === 'bag' || raw === 'shop') {
    return raw
  }
  return 'shop'
}

type ShopFilterKey = 'all' | 'consumable' | 'cosmetic' | 'frame' | 'privilege'

function isCosmeticKind(kind: ShopCatalogItem['kind']): kind is CosmeticSlot {
  return (
    kind === 'name_style' ||
    kind === 'card_theme' ||
    kind === 'seal_style' ||
    kind === 'floor_style'
  )
}

function resolveShopFilterFromRoute(search?: string): ShopFilterKey {
  const raw = (new URLSearchParams(search || '').get('filter') || '').toLowerCase()
  if (raw === 'consumable' || raw === 'cosmetic' || raw === 'frame' || raw === 'privilege' || raw === 'all') {
    return raw
  }
  if (raw === 'name_style' || raw === 'card_theme' || raw === 'seal_style' || raw === 'floor_style') {
    return 'cosmetic'
  }
  return 'all'
}

function resolveCosmeticSubFromRoute(search?: string): CosmeticSubFilterKey {
  const raw = (new URLSearchParams(search || '').get('filter') || '').toLowerCase()
  if (raw === 'name_style' || raw === 'card_theme' || raw === 'seal_style' || raw === 'floor_style') {
    return raw
  }
  return 'all'
}

function ShopItemGlyph({ itemKey, size = 16 }: { itemKey: string; size?: number }) {
  if (itemKey.startsWith('frame_') && itemKey !== 'frame_mystery_box') return <FrameCornerIcon size={size} />
  if (itemKey === 'name_style_box' || itemKey === 'card_theme_box' || itemKey === 'seal_style_box' || itemKey === 'floor_style_box' || itemKey.startsWith('bundle_')) {
    return <ResourceBoxIcon size={size} />
  }
  if (itemKey.startsWith('name_')) return <PaletteSwatchIcon size={size} />
  if (itemKey.startsWith('card_')) return <IdCardThemeIcon size={size} />
  if (itemKey.startsWith('floor_')) return <FloorSpineIcon size={size} />
  if (itemKey.startsWith('seal_') && itemKey !== 'seal_voucher' && itemKey !== 'seal_voucher_pack_3') {
    return <SealFinishIcon size={size} />
  }
  switch (itemKey) {
    case 'bump_pass':
    case 'bump_pack_5':
    case 'bump_pack_10':
      return <BumpUpIcon size={size} />
    case 'highlight_card_24h':
    case 'highlight_card_72h':
    case 'highlight_card_7d':
    case 'highlight_emerald_48h':
    case 'highlight_gold_72h':
    case 'highlight_aurora_72h':
    case 'highlight_pack_3':
    case 'creator_promo_kit':
      return <SparkHighlightIcon size={size} />
    case 'ai_free_pass':
    case 'ai_free_pack_5':
    case 'ai_quota_boost':
      return <InkBoostIcon size={size} />
    case 'tip_fee_waiver':
      return <FreezeShieldIcon size={size} />
    case 'medal_slot_plus_1':
      return <MedalRibbonIcon size={size} />
    case 'makeup_card':
    case 'makeup_pack_3':
    case 'checkin_shield_pass':
      return <CheckIcon size={size} />
    case 'checkin_crit_card':
    case 'checkin_crit_pack_3':
      return <CritBoltIcon size={size} />
    case 'streak_freeze_card':
      return <FreezeShieldIcon size={size} />
    case 'interact_boost_card':
      return <InkBoostIcon size={size} />
    case 'quest_bonus_card':
      return <QuestFlagIcon size={size} />
    case 'level_discount_card':
    case 'shop_coupon_20':
      return <CouponTagIcon size={size} />
    case 'bump_cd_reset':
      return <RefreshIcon size={size} />
    case 'mines_shield_card':
    case 'mines_shield_pack_3':
      return <MineShieldIcon size={size} />
    case 'blackjack_free_ticket':
    case 'blackjack_pack_5':
      return <BlackjackCardIcon size={size} />
    case 'double_checkin_card':
    case 'double_checkin_7d':
    case 'double_checkin_14d':
    case 'daily_cap_boost_50':
    case 'daily_cap_boost_150':
      return <DewBoostIcon size={size} />
    case 'seal_voucher':
    case 'seal_voucher_pack_3':
    case 'custom_seal':
      return <SealStampIcon size={size} />
    case 'quarry_free_ticket':
    case 'quarry_pack_5':
    case 'quarry_pity_boost':
      return <MinePickIcon size={size} />
    case 'wheel_free_ticket':
    case 'wheel_pack_5':
      return <FortuneWheelIcon size={size} />
    case 'hilo_skip_card':
    case 'hilo_pack_5':
      return <HiLoScaleIcon size={size} />
    case 'codebreaker_ticket':
    case 'codebreaker_hint_card':
      return <CipherLockIcon size={size} />
    case 'arcade_limit_pass':
    case 'arcade_starter_kit':
      return <ArcadeGridIcon size={size} />
    case 'mystery_shanshi_pouch':
    case 'frame_mystery_box':
    case 'style_mystery_box':
      return <ResourceBoxIcon size={size} />
    case 'username_cd_reset':
    case 'uid_cd_reset':
      return <RefreshIcon size={size} />
    case 'invite_quota':
    case 'invite_quota_pack_3':
      return <LinkChainIcon size={size} />
    case 'circle_quota':
      return <CirclesQuadIcon size={size} />
    case 'change_username':
      return <UserIcon size={size} />
    default:
      return <ShanshiCoinIcon size={size} />
  }
}

type BagActionKind =
  | 'makeup'
  | 'boost'
  | 'unpack'
  | 'open_box'
  | 'reset'
  | 'seal'
  | 'wallet_link'
  | 'shop_link'
  | 'arcade_link'
  | 'circle_link'

function getBagActionKind(itemKey: string): BagActionKind {
  if (itemKey === 'makeup_card') return 'makeup'
  if (itemKey === 'seal_voucher') return 'seal'
  if (itemKey === 'level_discount_card') return 'wallet_link'
  if (itemKey === 'shop_coupon_20') return 'shop_link'
  if (
    itemKey === 'checkin_crit_card' ||
    itemKey === 'streak_freeze_card' ||
    itemKey === 'interact_boost_card' ||
    itemKey === 'quest_bonus_card' ||
    itemKey === 'mines_shield_card' ||
    itemKey === 'ai_quota_boost' ||
    itemKey === 'double_checkin_card' ||
    itemKey === 'double_checkin_7d' ||
    itemKey === 'double_checkin_14d' ||
    itemKey === 'daily_cap_boost_50' ||
    itemKey === 'daily_cap_boost_150' ||
    itemKey === 'quarry_pity_boost' ||
    itemKey === 'codebreaker_hint_card' ||
    itemKey === 'arcade_limit_pass'
  ) {
    return 'boost'
  }
  if (
    itemKey === 'checkin_crit_pack_3' ||
    itemKey === 'makeup_pack_3' ||
    itemKey === 'checkin_shield_pass' ||
    itemKey === 'bump_pack_5' ||
    itemKey === 'bump_pack_10' ||
    itemKey === 'highlight_pack_3' ||
    itemKey === 'ai_free_pack_5' ||
    itemKey === 'creator_promo_kit' ||
    itemKey === 'quarry_pack_5' ||
    itemKey === 'wheel_pack_5' ||
    itemKey === 'hilo_pack_5' ||
    itemKey === 'blackjack_pack_5' ||
    itemKey === 'mines_shield_pack_3' ||
    itemKey === 'arcade_starter_kit' ||
    itemKey === 'seal_voucher_pack_3' ||
    itemKey.startsWith('bundle_')
  ) {
    return 'unpack'
  }
  if (
    itemKey === 'mystery_shanshi_pouch' ||
    itemKey === 'frame_mystery_box' ||
    itemKey === 'style_mystery_box' ||
    itemKey === 'name_style_box' ||
    itemKey === 'card_theme_box' ||
    itemKey === 'seal_style_box' ||
    itemKey === 'floor_style_box'
  ) {
    return 'open_box'
  }
  if (itemKey === 'username_cd_reset' || itemKey === 'uid_cd_reset') {
    return 'reset'
  }
  if (
    itemKey === 'quarry_free_ticket' ||
    itemKey === 'codebreaker_ticket' ||
    itemKey === 'wheel_free_ticket' ||
    itemKey === 'hilo_skip_card' ||
    itemKey === 'blackjack_free_ticket'
  ) {
    return 'arcade_link'
  }
  return 'circle_link'
}

interface ShanshiHubPageProps {
  language: Language
  bootstrap?: BlogBootstrap | null
  initialTab?: string
  search?: string
  onCopyEmail?: () => void
  onCopyWechat?: () => void
}

export function ShanshiHubPage({
  language,
  bootstrap = null,
  initialTab,
  search,
  onCopyEmail = () => {},
  onCopyWechat = () => {},
}: ShanshiHubPageProps) {
  const copy = useMemo(() => getEconomyCopy(language), [language])
  const onbCopy = useMemo(() => getOnboardingCopy(language), [language])
  const hubCopy = useMemo(() => getShanshiHubCopy(language), [language])
  const marketCopy = useMemo(() => getShanshiMarketCopy(language), [language])
  const shopExtra = useMemo(() => SHOP_EXPANSION_UI[language] || SHOP_EXPANSION_UI.en, [language])
  const utilCopy = useMemo(() => getUtilityItemsCopy(language), [language])
  const cosCopy = useMemo(() => getCosmeticsUiCopy(language), [language])
  const shopCopy = marketCopy.shop
  const bagCopy = marketCopy.bag
  const ecoCfg = useEconomyConfig()
  const { user, openAuthModal, refreshSession } = useAuth()

  useEffect(() => {
    document.title = `${hubCopy.hubTitle} · ${getBrandDisplayName(bootstrap?.settings.siteTitle, language)}`
  }, [hubCopy.hubTitle, bootstrap?.settings.siteTitle, language])

  // Seamlessly redirect legacy /shanshi?tab=arcade (& optional game=) to standalone /arcade
  useEffect(() => {
    const qs = new URLSearchParams(search || '')
    const rawTab = (initialTab || qs.get('tab') || '').toLowerCase()
    if (rawTab === 'arcade') {
      const game = (qs.get('game') || '').toLowerCase()
      navigate(VALID_ARCADE_GAME_PARAMS.has(game) ? `/arcade/${game}` : '/arcade', { replace: true })
    }
  }, [initialTab, search])

  const activeTab = resolveTabFromRoute(initialTab, search)
  const [shopData, setShopData] = useState<ShopCatalogResponse | null>(null)
  const [summary, setSummary] = useState<EconomySummary | null>(null)
  const [shopFilter, setShopFilter] = useState<ShopFilterKey>(() =>
    resolveShopFilterFromRoute(search),
  )
  const SHOP_PAGE_SIZE = 18
  const BAG_PAGE_SIZE = 12

  const [shopSearch, setShopSearch] = useState('')
  const [consumableSubFilter, setConsumableSubFilter] = useState<ConsumableSubFilterKey>('all')
  const [cosmeticSubFilter, setCosmeticSubFilter] = useState<CosmeticSubFilterKey>(() =>
    resolveCosmeticSubFromRoute(search),
  )
  const [frameSubFilter, setFrameSubFilter] = useState<FrameSubFilterKey>('all')
  const [bagCosmeticFilter, setBagCosmeticFilter] = useState<CosmeticSubFilterKey>('owned')
  const [bagFrameFilter, setBagFrameFilter] = useState<FrameSubFilterKey>('owned')
  const [shopLimit, setShopLimit] = useState(SHOP_PAGE_SIZE)
  const [bagItemLimit, setBagItemLimit] = useState(BAG_PAGE_SIZE)
  const [bagCosmeticLimit, setBagCosmeticLimit] = useState(BAG_PAGE_SIZE)
  const [bagFrameLimit, setBagFrameLimit] = useState(BAG_PAGE_SIZE)
  const [busyKey, setBusyKey] = useState('')

  useEffect(() => {
    setShopLimit(SHOP_PAGE_SIZE)
  }, [shopFilter, consumableSubFilter, cosmeticSubFilter, frameSubFilter, shopSearch])

  useEffect(() => {
    setBagCosmeticLimit(BAG_PAGE_SIZE)
  }, [bagCosmeticFilter])

  useEffect(() => {
    setBagFrameLimit(BAG_PAGE_SIZE)
  }, [bagFrameFilter])

  useEffect(() => {
    const nextFilter = new URLSearchParams(search || '').get('filter')
    if (nextFilter) {
      setShopFilter(resolveShopFilterFromRoute(search))
      const sub = resolveCosmeticSubFromRoute(search)
      if (sub !== 'all') setCosmeticSubFilter(sub)
    }
  }, [search])

  // Privilege redemption modal (Custom Seal or Username Rename)
  const [privilegeModal, setPrivilegeModal] = useState<'custom_seal' | 'change_username' | null>(null)
  const [sealInput, setSealInput] = useState('')
  const [usernameInput, setUsernameInput] = useState('')

  // Bag Pack Unpacking & Mystery Box Reveal Modal
  const [unboxReveal, setUnboxReveal] = useState<BagUnboxReveal | null>(null)
  const unboxSeqRef = useRef(0)

  const loadShopAndSummary = useCallback(async () => {
    try {
      const [sRes, sumRes] = await Promise.all([
        fetchShopCatalog(),
        user ? fetchEconomySummary().catch(() => null) : Promise.resolve(null),
      ])
      setShopData(sRes)
      if (sumRes) {
        setSummary(sumRes)
        setSealInput(prev => (prev ? prev : sumRes.benefits.customSeal || ''))
      }
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'load_failed'))
    }
  }, [language, user])

  useEffect(() => {
    void loadShopAndSummary()
    return subscribeEconomyChange(() => void loadShopAndSummary())
  }, [loadShopAndSummary])

  const symbol = summary?.config.currencySymbol || ecoCfg?.currencySymbol || 'SS'
  const bagItemsCount = useMemo(() => {
    if (!shopData?.inventory) return Number(user?.inventoryCount || 0)
    return Object.values(shopData.inventory).reduce((acc, n) => acc + Number(n || 0), 0)
  }, [shopData, user?.inventoryCount])

  function switchTab(next: ShanshiHubTab) {
    navigate(next === 'shop' ? '/shanshi' : `/shanshi?tab=${next}`, { replace: false })
  }

  async function handleBuyShopItem(item: ShopCatalogItem, useCoupon = false) {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (item.key === 'custom_seal') {
      setSealInput(summary?.benefits.customSeal || shopData?.customSeal || '')
      setPrivilegeModal('custom_seal')
      return
    }
    if (item.key === 'change_username') {
      setUsernameInput('')
      setPrivilegeModal('change_username')
      return
    }
    const loc = localizeShopItem(language, item)
    if (
      item.key === 'invite_quota' ||
      item.key === 'invite_quota_pack_3' ||
      item.key === 'circle_quota' ||
      item.key === 'medal_slot_plus_1'
    ) {
      setBusyKey(item.key)
      try {
        const res = await redeemBenefitApi({ kind: item.key })
        if (res.shop) setShopData(res.shop)
        setSummary(res.summary)
        emitEconomyToast(
          item.key === 'medal_slot_plus_1'
            ? cosCopy.toastMedalSlotUpgraded(Number(res.medalSlots || 4))
            : shopCopy.toastRedeemed(loc.name),
          'accent',
        )
        await refreshSession()
        if (!res.shop) await loadShopAndSummary()
      } catch (err) {
        toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
      } finally {
        setBusyKey('')
      }
      return
    }

    setBusyKey(useCoupon ? `coupon:${item.key}` : item.key)
    try {
      const res = await buyShopItemApi(item.key, 1, { useCoupon })
      setShopData(res.shop)
      setSummary(res.summary)
      emitEconomyToast(
        res.couponUsed && Number(res.couponSaved || 0) > 0
          ? utilCopy.toastBoughtWithCoupon(loc.name, Number(res.couponSaved), symbol)
          : item.kind === 'frame'
            ? shopCopy.toastPurchasedFrame(loc.name)
            : shopCopy.toastAddedBag(loc.name),
        'accent',
      )
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusyKey('')
    }
  }

  async function handlePrivilegeSubmit() {
    if (!privilegeModal || !user) return
    setBusyKey(privilegeModal)
    try {
      if (privilegeModal === 'custom_seal') {
        const res = await redeemBenefitApi({ kind: 'custom_seal', text: sealInput.trim() })
        setSummary(res.summary)
        emitEconomyToast(
          res.usedVoucher ? shopCopy.toastSealVoucherUsed : copy.redeemSuccess,
          'accent',
        )
      } else {
        const res = await redeemBenefitApi({ kind: 'change_username', username: usernameInput.trim() })
        setSummary(res.summary)
        emitEconomyToast(copy.redeemSuccess, 'accent')
      }
      setPrivilegeModal(null)
      await refreshSession()
      await loadShopAndSummary()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusyKey('')
    }
  }

  async function handleActivateBagItem(item: ShopCatalogItem) {
    if (!user) return
    const itemKey = item.key
    setBusyKey(`use:${itemKey}`)
    try {
      const res = await activateBagItemApi(itemKey)
      setShopData(res.shop)
      setSummary(res.summary)
      const loc = localizeShopItem(language, item)
      const isBundleUnpack = Boolean(res.unpacked && res.unpacked.length > 0)
      const isStyleBundle = itemKey.startsWith('bundle_') || Array.isArray(res.unlockedCosmetics)
      const isOrePouch = itemKey === 'mystery_shanshi_pouch'
      const isFrameBox = itemKey === 'frame_mystery_box'
      const isStyleBox =
        itemKey === 'style_mystery_box' ||
        itemKey === 'name_style_box' ||
        itemKey === 'card_theme_box' ||
        itemKey === 'seal_style_box' ||
        itemKey === 'floor_style_box'

      if (isBundleUnpack || isStyleBundle || isOrePouch || isFrameBox || isStyleBox) {
        unboxSeqRef.current += 1
        setBusyKey('')
        setUnboxReveal({
          seq: unboxSeqRef.current,
          kind: isStyleBundle
            ? 'style_bundle'
            : isBundleUnpack
              ? 'unpack'
              : isOrePouch
                ? 'ore_pouch'
                : isFrameBox
                  ? 'frame_box'
                  : 'style_box',
          sourceItem: item,
          unpacked: res.unpacked,
          addedBoostDays: res.addedBoostDays,
          coinsWon: res.coinsWon,
          refundCoins: res.refundCoins,
          duplicateKeys: res.duplicateKeys,
          bonusItem: res.bonusItem,
          unlockedFrame: res.unlockedFrame,
          unlockedCosmetic: res.unlockedCosmetic,
          unlockedCosmetics: res.unlockedCosmetics,
          newlyGrantedMedals: res.newlyGrantedMedals,
        })
        void refreshSession()
        return
      }

      let msg = shopCopy.toastMakeupUsed
      if (itemKey === 'checkin_crit_card') {
        msg = utilCopy.toastCritActivated(Number(res.checkinCritCharges || 1))
      } else if (itemKey === 'streak_freeze_card') {
        msg = utilCopy.toastFreezeActivated(Number(res.streakFreezeCharges || 1))
      } else if (itemKey === 'interact_boost_card') {
        msg = utilCopy.toastInkActivated(computeHoursRemaining(res.interactBoostUntil) || 24)
      } else if (itemKey === 'quest_bonus_card') {
        msg = utilCopy.toastWeeklyBoostActivated(res.weeklyQuestBoostWeek || '')
      } else if (itemKey === 'mines_shield_card') {
        msg = utilCopy.toastMinesShieldActivated(Number(res.minesShieldCharges || 1))
      } else if (itemKey === 'ai_quota_boost') {
        msg = cosCopy.toastAiQuotaBoost(Number(res.aiQuotaBonusToday || 3))
      } else if (itemKey === 'double_checkin_card') {
        msg = shopCopy.toastDewActivated
      } else if (itemKey === 'double_checkin_7d') {
        msg = shopExtra.toastDewActivatedN(7)
      } else if (itemKey === 'double_checkin_14d') {
        msg = shopExtra.toastDewActivatedN(14)
      } else if (itemKey === 'daily_cap_boost_50' || itemKey === 'daily_cap_boost_150') {
        msg = shopExtra.toastCapBoosted(
          Number(res.dailyCapBonusAdded || (itemKey === 'daily_cap_boost_150' ? 150 : 50)),
          Number(res.dailyCapBonusToday || 0),
        )
      } else if (itemKey === 'arcade_limit_pass') {
        msg = shopExtra.toastArcadeBoosted(5, Number(res.arcadeLimitBonusToday || 5))
      } else if (itemKey === 'quarry_pity_boost') {
        msg = shopExtra.toastQuarryPity(3, Number(res.quarryPityBonus || 3))
      } else if (itemKey === 'codebreaker_hint_card') {
        msg = shopExtra.toastCodebreakerBoost(2, Number(res.codebreakerExtraAttempts || 2))
      } else if (res.cooldownCleared) {
        msg = shopExtra.toastCooldownCleared(loc.name)
      }
      emitEconomyToast(msg, 'accent')
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusyKey('')
    }
  }

  async function handleEquipFrame(frameKey: string) {
    if (!user) return
    setBusyKey(`frame:${frameKey || 'none'}`)
    try {
      const res = await equipAvatarFrameApi(frameKey)
      setShopData(res.shop)
      setSummary(res.summary)
      emitEconomyToast(
        frameKey ? shopCopy.toastFrameEquipped : shopCopy.toastFrameRemoved,
        'neutral',
      )
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusyKey('')
    }
  }

  async function handleEquipCosmetic(slot: CosmeticSlot, itemKey: string, itemName = '') {
    if (!user) return
    setBusyKey(`cosmetic:${slot}:${itemKey || 'none'}`)
    try {
      const res = await equipCosmeticApi(slot, itemKey)
      setShopData(res.shop)
      setSummary(res.summary)
      const slotLabel = getCosmeticSlotLabel(slot, language)
      emitEconomyToast(
        itemKey
          ? cosCopy.toastCosmeticEquipped(slotLabel, itemName || itemKey)
          : cosCopy.toastCosmeticUnequipped(slotLabel),
        'neutral',
      )
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusyKey('')
    }
  }

  const shopCounts = useMemo(() => {
    const items = (shopData?.items || []).filter(i => i.key !== 'circle_quota')
    let consumable = 0
    let consumableCheckin = 0
    let consumableForum = 0
    let consumableArcade = 0
    let consumableIdentity = 0
    let cosmetic = 0
    let cosmeticName = 0
    let cosmeticCard = 0
    let cosmeticSeal = 0
    let cosmeticFloor = 0
    let cosmeticAnimated = 0
    let cosmeticOwned = 0
    let frame = 0
    let privilege = 0
    let frameAnimated = 0
    let frameStatic = 0
    let frameOwned = 0
    for (const i of items) {
      if (i.kind === 'consumable') {
        consumable += 1
        const grp = i.shopGroup || 'identity'
        if (grp === 'checkin') consumableCheckin += 1
        else if (grp === 'forum') consumableForum += 1
        else if (grp === 'arcade') consumableArcade += 1
        else consumableIdentity += 1
      } else if (isCosmeticKind(i.kind)) {
        cosmetic += 1
        if (i.kind === 'name_style') cosmeticName += 1
        else if (i.kind === 'card_theme') cosmeticCard += 1
        else if (i.kind === 'seal_style') cosmeticSeal += 1
        else if (i.kind === 'floor_style') cosmeticFloor += 1
        if (i.animated) cosmeticAnimated += 1
        if (i.owned) cosmeticOwned += 1
      } else if (i.kind === 'privilege') privilege += 1
      else if (i.kind === 'frame') {
        frame += 1
        if (i.animated) frameAnimated += 1
        else frameStatic += 1
        if (i.owned) frameOwned += 1
      }
    }
    return {
      total: items.length,
      consumable,
      consumableCheckin,
      consumableForum,
      consumableArcade,
      consumableIdentity,
      cosmetic,
      cosmeticName,
      cosmeticCard,
      cosmeticSeal,
      cosmeticFloor,
      cosmeticAnimated,
      cosmeticOwned,
      frame,
      privilege,
      frameAnimated,
      frameStatic,
      frameOwned,
    }
  }, [shopData])

  const filteredShopItems = useMemo(() => {
    const items = shopData?.items || []
    const q = shopSearch.trim().toLowerCase()
    return items.filter(i => {
      // Retired in Open Forum Mode: boards are centrally managed by site staff
      if (i.key === 'circle_quota') return false
      if (shopFilter === 'cosmetic') {
        if (!isCosmeticKind(i.kind)) return false
        if (cosmeticSubFilter === 'name_style' && i.kind !== 'name_style') return false
        if (cosmeticSubFilter === 'card_theme' && i.kind !== 'card_theme') return false
        if (cosmeticSubFilter === 'seal_style' && i.kind !== 'seal_style') return false
        if (cosmeticSubFilter === 'floor_style' && i.kind !== 'floor_style') return false
        if (cosmeticSubFilter === 'animated' && !i.animated) return false
        if (cosmeticSubFilter === 'owned' && !i.owned) return false
      } else if (shopFilter !== 'all' && i.kind !== shopFilter) {
        return false
      }
      if (shopFilter === 'consumable' && consumableSubFilter !== 'all') {
        if ((i.shopGroup || 'identity') !== consumableSubFilter) return false
      }
      if (shopFilter === 'frame') {
        if (frameSubFilter === 'animated' && !i.animated) return false
        if (frameSubFilter === 'static' && i.animated) return false
        if (
          frameSubFilter === 'founding' &&
          i.exclusiveRule !== 'founding_member' &&
          i.exclusiveRule !== 'onboarding_graduate' &&
          i.frameSeries !== 'founding'
        ) {
          return false
        }
        if (frameSubFilter === 'owned' && !i.owned) return false
      }
      if (q) {
        const loc = localizeShopItem(language, i)
        const seriesLbl = i.frameSeries ? shopExtra.seriesLabels[i.frameSeries] || i.frameSeries : ''
        const slotLbl = isCosmeticKind(i.kind) ? getCosmeticSlotLabel(i.kind, language) : ''
        const hay = `${i.key} ${i.nameZh} ${i.nameEn} ${loc.name} ${loc.desc} ${seriesLbl} ${slotLbl}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [
    shopData,
    shopFilter,
    consumableSubFilter,
    cosmeticSubFilter,
    frameSubFilter,
    shopSearch,
    language,
    shopExtra.seriesLabels,
  ])

  const pagedShopItems = useMemo(
    () => filteredShopItems.slice(0, shopLimit),
    [filteredShopItems, shopLimit],
  )
  const hasMoreShopItems = pagedShopItems.length < filteredShopItems.length

  const bagConsumables = useMemo(() => {
    const inv = shopData?.inventory || {}
    return (shopData?.items || [])
      .filter(i => i.kind === 'consumable')
      .slice()
      .sort((a, b) => Number(inv[b.key] || 0) - Number(inv[a.key] || 0))
  }, [shopData])

  const pagedBagConsumables = useMemo(
    () => bagConsumables.slice(0, bagItemLimit),
    [bagConsumables, bagItemLimit],
  )
  const hasMoreBagConsumables = pagedBagConsumables.length < bagConsumables.length

  const bagCosmetics = useMemo(() => {
    const list = (shopData?.items || []).filter(i => isCosmeticKind(i.kind))
    const filtered = list.filter(c => {
      if (bagCosmeticFilter === 'owned') return c.owned
      if (bagCosmeticFilter === 'name_style') return c.kind === 'name_style'
      if (bagCosmeticFilter === 'card_theme') return c.kind === 'card_theme'
      if (bagCosmeticFilter === 'seal_style') return c.kind === 'seal_style'
      if (bagCosmeticFilter === 'floor_style') return c.kind === 'floor_style'
      if (bagCosmeticFilter === 'animated') return Boolean(c.animated)
      return true
    })
    return filtered.slice().sort((a, b) => Number(b.equipped) - Number(a.equipped) || Number(b.owned) - Number(a.owned))
  }, [shopData, bagCosmeticFilter])

  const pagedBagCosmetics = useMemo(
    () => bagCosmetics.slice(0, bagCosmeticLimit),
    [bagCosmetics, bagCosmeticLimit],
  )
  const hasMoreBagCosmetics = pagedBagCosmetics.length < bagCosmetics.length

  const bagFrames = useMemo(() => {
    const frames = (shopData?.items || []).filter(i => i.kind === 'frame')
    const filtered = frames.filter(f => {
      if (bagFrameFilter === 'owned') return f.owned
      if (bagFrameFilter === 'animated') return Boolean(f.animated)
      if (bagFrameFilter === 'static') return !f.animated
      if (bagFrameFilter === 'founding') {
        return (
          f.exclusiveRule === 'founding_member' ||
          f.exclusiveRule === 'onboarding_graduate' ||
          f.frameSeries === 'founding'
        )
      }
      return true
    })
    return filtered.slice().sort((a, b) => Number(b.equipped) - Number(a.equipped) || Number(b.owned) - Number(a.owned))
  }, [shopData, bagFrameFilter])

  const pagedBagFrames = useMemo(
    () => bagFrames.slice(0, bagFrameLimit),
    [bagFrames, bagFrameLimit],
  )
  const hasMoreBagFrames = pagedBagFrames.length < bagFrames.length

  return (
    <main id="main-content" className="bl-page eco-hub-shell">
      <div className="bl-container">
        <div className="eco-hub-page">
        {/* Swiss Masthead Header */}
        <header className="eco-hub-masthead">
          <div className="eco-hub-masthead-copy">
            <h1 className="eco-hub-title">
              <ShanshiCoinIcon size={22} />
              <span>{hubCopy.hubTitle}</span>
            </h1>
            <p className="eco-hub-subtitle">{hubCopy.hubSubtitle}</p>
          </div>

          <div className="eco-hub-masthead-right">
            {user ? (
              <div className="eco-hub-wallet-card">
                <div className="eco-hub-wallet-head">
                  <div className="eco-hub-wallet-bal eco-num">
                    <ShanshiCoinIcon size={16} />
                    <strong className="eco-hub-wallet-val">
                      {(summary?.balance ?? user.coinBalance ?? 0).toLocaleString()}
                    </strong>
                    <span className="eco-hub-wallet-sym">{symbol}</span>
                  </div>
                  <div className="eco-hub-wallet-meta">
                    <CoinLevelBadge
                      level={summary?.levelState.level ?? user.coinLevel ?? 1}
                      levelInfo={summary?.levelState.current ?? user.coinLevelInfo}
                      lang={language}
                      showTitle
                    />
                    {(shopData?.discountPct ?? 0) > 0 && (
                      <span className="eco-hub-disc-pill eco-num">
                        {shopCopy.discountPill(shopData?.discountPct ?? 0)}
                      </span>
                    )}
                  </div>
                </div>
                <Link to="/me?tab=wallet" className="eco-hub-wallet-link">
                  <span className="eco-hub-wallet-link-label">
                    <LedgerIcon size={13} />
                    <span>{hubCopy.walletLink}</span>
                  </span>
                  <ArrowUpRightIcon size={12} className="eco-hub-wallet-link-arrow" />
                </Link>
              </div>
            ) : (
              <button
                type="button"
                className="eco-btn eco-btn-accent eco-hub-login-btn"
                onClick={() => openAuthModal('login')}
              >
                <ShanshiCoinIcon size={14} />
                <span>{hubCopy.loginToAct}</span>
              </button>
            )}
          </div>
        </header>

        {/* 4-Tab Equal-Height Horizontal Navigation Strip (Pure Market) */}
        <nav className="eco-hub-tabs" role="tablist" aria-label={hubCopy.hubTitle}>
          {(
            [
              { id: 'shop', label: hubCopy.tabShop, icon: <MarketStoreIcon size={13} /> },
              { id: 'quests', label: getSocialQuestsCopy(language).questsTab, icon: <QuestFlagIcon size={13} /> },
              { id: 'medals', label: hubCopy.tabMedals, icon: <MedalRibbonIcon size={13} /> },
              { id: 'uids', label: hubCopy.tabUids, icon: <VanityDiamondIcon size={13} /> },
              {
                id: 'bag',
                label: user ? `${hubCopy.tabBag} (${bagItemsCount})` : hubCopy.tabBag,
                icon: <BagSatchelIcon size={13} />,
              },
            ] as const
          ).map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`eco-hub-tab-btn${activeTab === t.id ? ' is-active' : ''}`}
              onClick={() => switchTab(t.id)}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        <div className="eco-hub-body">
        {/* TAB 1: ITEM SHOP */}
        {activeTab === 'shop' && (
          <div className="eco-hub-section">
            <div className="eco-hub-toolbar eco-hub-toolbar-search">
              <div className="eco-seg-group" role="tablist">
                {(
                  [
                    { id: 'all', label: `${shopCopy.filterAll} (${shopCounts.total})` },
                    { id: 'consumable', label: `${shopCopy.filterConsumable} (${shopCounts.consumable})` },
                    { id: 'cosmetic', label: `${cosCopy.shopFilterLabel} (${shopCounts.cosmetic})` },
                    { id: 'frame', label: `${shopCopy.filterFrame} (${shopCounts.frame})` },
                    { id: 'privilege', label: `${shopCopy.filterPrivilege} (${shopCounts.privilege})` },
                  ] as const
                ).map(f => (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={shopFilter === f.id}
                    className={`eco-seg-btn${shopFilter === f.id ? ' is-active' : ''}`}
                    onClick={() => setShopFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="eco-hub-search-wrap">
                <div className="eco-hub-search">
                  <SearchIcon size={13} className="eco-hub-search-ico" />
                  <input
                    type="text"
                    role="searchbox"
                    value={shopSearch}
                    onChange={e => setShopSearch(e.target.value)}
                    placeholder={shopExtra.searchPlaceholder}
                    aria-label={shopExtra.searchPlaceholder}
                    className="eco-hub-search-input"
                  />
                  {shopSearch && (
                    <button
                      type="button"
                      className="eco-hub-search-clear"
                      onClick={() => setShopSearch('')}
                      aria-label={shopExtra.clearFilters}
                    >
                      <CloseIcon size={11} />
                    </button>
                  )}
                </div>
                {user && (
                  <button
                    type="button"
                    className="eco-btn eco-btn-sm eco-btn-toolbar-eq"
                    onClick={() => switchTab('bag')}
                  >
                    <BagSatchelIcon size={13} />
                    <span>{hubCopy.myBagCount(bagItemsCount)}</span>
                  </button>
                )}
              </div>
            </div>

            {shopFilter === 'consumable' && (
              <div className="eco-cat-strip" role="tablist" aria-label={shopCopy.filterConsumable}>
                {(
                  [
                    { id: 'all', label: utilCopy.subAll(shopCounts.consumable) },
                    { id: 'checkin', label: utilCopy.subCheckin(shopCounts.consumableCheckin) },
                    { id: 'forum', label: utilCopy.subForum(shopCounts.consumableForum) },
                    { id: 'arcade', label: utilCopy.subArcade(shopCounts.consumableArcade) },
                    { id: 'identity', label: utilCopy.subIdentity(shopCounts.consumableIdentity) },
                  ] as Array<{ id: ConsumableSubFilterKey; label: string }>
                ).map(sub => (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={consumableSubFilter === sub.id}
                    className={`eco-cat-pill${consumableSubFilter === sub.id ? ' is-active' : ''}`}
                    onClick={() => setConsumableSubFilter(sub.id)}
                  >
                    <span>{sub.label}</span>
                  </button>
                ))}
              </div>
            )}

            {shopFilter === 'cosmetic' && (
              <div className="eco-cat-strip" role="tablist" aria-label={cosCopy.shopFilterLabel}>
                {(
                  [
                    { id: 'all', label: cosCopy.subAll(shopCounts.cosmetic) },
                    { id: 'name_style', label: cosCopy.subNameStyle(shopCounts.cosmeticName) },
                    { id: 'card_theme', label: cosCopy.subCardTheme(shopCounts.cosmeticCard) },
                    { id: 'seal_style', label: cosCopy.subSealStyle(shopCounts.cosmeticSeal) },
                    { id: 'floor_style', label: cosCopy.subFloorStyle(shopCounts.cosmeticFloor) },
                    { id: 'animated', label: cosCopy.subAnimated(shopCounts.cosmeticAnimated) },
                    ...(user
                      ? [{ id: 'owned' as const, label: cosCopy.subOwned(shopCounts.cosmeticOwned) }]
                      : []),
                  ] as Array<{ id: CosmeticSubFilterKey; label: string }>
                ).map(sub => (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={cosmeticSubFilter === sub.id}
                    className={`eco-cat-pill${cosmeticSubFilter === sub.id ? ' is-active' : ''}`}
                    onClick={() => setCosmeticSubFilter(sub.id)}
                  >
                    <span>{sub.label}</span>
                  </button>
                ))}
              </div>
            )}

            {shopFilter === 'frame' && (
              <div className="eco-cat-strip" role="tablist" aria-label={shopCopy.filterFrame}>
                {(
                  [
                    { id: 'all', label: shopExtra.frameSubAll(shopCounts.frame) },
                    { id: 'animated', label: shopExtra.frameSubAnimated(shopCounts.frameAnimated) },
                    { id: 'static', label: shopExtra.frameSubStatic(shopCounts.frameStatic) },
                    { id: 'founding', label: shopExtra.frameSubFounding },
                    ...(user
                      ? [{ id: 'owned' as const, label: shopExtra.frameSubOwned(shopCounts.frameOwned) }]
                      : []),
                  ] as Array<{ id: FrameSubFilterKey; label: string }>
                ).map(sub => (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={frameSubFilter === sub.id}
                    className={`eco-cat-pill${frameSubFilter === sub.id ? ' is-active' : ''}`}
                    onClick={() => setFrameSubFilter(sub.id)}
                  >
                    <span>{sub.label}</span>
                  </button>
                ))}
              </div>
            )}

            {filteredShopItems.length === 0 ? (
              <div className="eco-panel eco-empty">
                <p>{shopExtra.emptyMatch}</p>
                <button
                  type="button"
                  className="eco-btn eco-btn-sm"
                  style={{ marginTop: 10 }}
                  onClick={() => {
                    setShopFilter('all')
                    setConsumableSubFilter('all')
                    setCosmeticSubFilter('all')
                    setFrameSubFilter('all')
                    setShopSearch('')
                  }}
                >
                  {shopExtra.clearFilters}
                </button>
              </div>
            ) : (
            <>
            <div className="eco-shop-grid">
              {pagedShopItems.map(item => {
                const loc = localizeShopItem(language, item)
                const hasDiscount = item.discountPct > 0 && item.effectivePrice < item.price
                const isSealOwned = item.key === 'custom_seal' && Boolean(summary?.benefits.customSeal || shopData?.customSeal)
                const sealVoucherQty = Number(shopData?.inventory?.seal_voucher || 0)
                const displayPrice =
                  item.key === 'custom_seal' && isSealOwned
                    ? sealVoucherQty > 0
                      ? 0
                      : summary?.pricing.customSealRename ?? item.effectivePrice
                    : item.effectivePrice
                const showConsumableOwned = item.kind === 'consumable' && Number(item.ownedQty || 0) > 0
                const isCosmetic = isCosmeticKind(item.kind)
                const showPermanentOwned = (item.kind === 'frame' || isCosmetic) && Boolean(item.owned)
                const isFoundingFrame = item.exclusiveRule === 'founding_member'
                const isOnboardingFrame = item.exclusiveRule === 'onboarding_graduate'
                const isExclusiveFrame = isFoundingFrame || isOnboardingFrame
                const quotaMeta = item.quotaMeta || null
                const unavailableReason = item.unavailableReason || null
                const isQuotaPrivilege =
                  item.key === 'circle_quota' ||
                  item.key === 'invite_quota' ||
                  item.key === 'invite_quota_pack_3'
                const quotaActionPath =
                  item.key === 'circle_quota'
                    ? '/forum'
                    : item.key === 'invite_quota' || item.key === 'invite_quota_pack_3'
                      ? '/me?tab=invites'
                      : null
                const showQuotaShortcut =
                  Boolean(user && isQuotaPrivilege && quotaActionPath && quotaMeta) &&
                  (!unavailableReason || unavailableReason === 'quota_already_unlimited') &&
                  (quotaMeta!.unlimited || Number(quotaMeta!.remaining || 0) > 0)
                const shopCouponCount = Number(shopData?.shopCouponCount ?? shopData?.inventory?.shop_coupon_20 ?? 0)
                const couponSavedPreview =
                  shopCouponCount > 0 &&
                  item.discountable &&
                  item.key !== 'shop_coupon_20' &&
                  item.kind !== 'privilege' &&
                  !isExclusiveFrame &&
                  !unavailableReason &&
                  !((item.kind === 'frame' || isCosmetic) && item.owned) &&
                  displayPrice >= 150
                    ? Math.min(150, Math.floor(displayPrice * 0.2))
                    : 0
                const couponFinalPrice = couponSavedPreview > 0 ? Math.max(1, displayPrice - couponSavedPreview) : 0
                const sampleUserName = user?.displayName || user?.username || cosCopy.sampleUserName
                const sampleUserSeal = summary?.benefits.customSeal || shopData?.customSeal || cosCopy.sampleSealText

                return (
                  <article
                    key={item.key}
                    className={`eco-market-card${item.equipped ? ' is-equipped' : ''}${isCosmetic ? ' is-cosmetic-card' : ''}${isFoundingFrame ? ' is-founding-card' : ''}${isOnboardingFrame ? ' is-onboarding-card' : ''}${unavailableReason && !isExclusiveFrame ? ' is-unavailable' : ''}`}
                  >
                    <div className="eco-market-card-head">
                      {item.kind === 'frame' ? (
                        <FramedAvatar frame={item.key}>
                          <GuestbookAvatar seed={user?.id || 'shanse'} avatarUrl={user?.avatarUrl} size={36} />
                        </FramedAvatar>
                      ) : (
                        <span className="eco-market-ico-box">
                          <ShopItemGlyph itemKey={item.key} size={18} />
                        </span>
                      )}
                      <div className="eco-market-card-titles">
                        <h3 className="eco-market-name">{loc.name}</h3>
                        <div className="eco-market-card-badges">
                          {isCosmetic && (
                            <span className="eco-meta-tag is-slot">
                              {getCosmeticSlotLabel(item.kind, language)}
                            </span>
                          )}
                          {(item.kind === 'frame' || isCosmetic) && (
                            <span
                              className={`eco-meta-tag${item.animated ? ' is-animated' : ' is-static'}`}
                            >
                              {item.animated ? shopExtra.badgeAnimated : shopExtra.badgeStatic}
                            </span>
                          )}
                          {isFoundingFrame && (
                            <span className="eco-meta-tag is-founding">
                              {shopExtra.badgeFoundingExclusive}
                            </span>
                          )}
                          {isOnboardingFrame && (
                            <span className="eco-meta-tag is-onboarding">
                              {onbCopy.exclusiveBadge}
                            </span>
                          )}
                          {showConsumableOwned && (
                            <span className="eco-owned-pill eco-num">
                              {shopCopy.ownedQty(item.ownedQty)}
                            </span>
                          )}
                          {showPermanentOwned && (
                            <span className="eco-owned-pill">
                              <CheckIcon size={10} />
                              <span>{item.equipped ? shopCopy.equippedBadge : shopCopy.ownedBadge}</span>
                            </span>
                          )}
                          {quotaMeta && (
                            <span className="eco-owned-pill eco-num">
                              {item.key === 'medal_slot_plus_1'
                                ? `${Number(quotaMeta.total ?? 3)} / 5`
                                : quotaMeta.unlimited
                                  ? shopCopy.quotaUnlimitedBadge
                                  : shopCopy.quotaStatus(
                                      Number(quotaMeta.remaining ?? 0),
                                      Number(quotaMeta.total ?? 0),
                                    )}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isCosmetic && (
                      <CosmeticPreviewStage
                        kind={item.kind as CosmeticSlot}
                        itemKey={item.key}
                        sampleName={sampleUserName}
                        sampleHandle={user?.username || 'shanse'}
                        sampleSeal={sampleUserSeal}
                        avatarSeed={user?.id || 'shanse'}
                        avatarUrl={user?.avatarUrl}
                        avatarFrame={shopData?.avatarFrame || user?.avatarFrame}
                      />
                    )}

                    <p className="eco-market-desc">{loc.desc}</p>

                    {item.kind === 'seal_style' && user && !shopData?.customSeal && !summary?.benefits.customSeal && (
                      <div className="eco-seal-forge-hint">
                        <span>{cosCopy.forgeSealHint}</span>
                        <button
                          type="button"
                          className="eco-seal-forge-link"
                          onClick={() => {
                            setSealInput('')
                            setPrivilegeModal('custom_seal')
                          }}
                        >
                          {cosCopy.forgeSealCta}
                        </button>
                      </div>
                    )}

                    {unavailableReason && !isExclusiveFrame && (
                      <div className="eco-market-status-note">
                        {resolveEconomyError(language, unavailableReason)}
                      </div>
                    )}

                    <div className="eco-market-card-foot">
                      <div className="eco-market-price-box eco-num">
                        {isFoundingFrame ? (
                          <strong className="eco-price-tag is-founding-price">
                            <MedalRibbonIcon size={12} />
                            <span>{shopExtra.badgeFoundingExclusive}</span>
                          </strong>
                        ) : isOnboardingFrame ? (
                          <strong className="eco-price-tag is-onboarding-price">
                            <SparkHighlightIcon size={12} />
                            <span>{onbCopy.exclusiveBadge}</span>
                          </strong>
                        ) : (
                          <>
                            {hasDiscount && (
                              <span className="eco-price-strike">{item.price}</span>
                            )}
                            <strong className="eco-price-tag">
                              <ShanshiCoinIcon size={12} />
                              <span>
                                {displayPrice === 0 && item.key === 'custom_seal' && isSealOwned
                                  ? shopCopy.freeWithVoucher
                                  : `${displayPrice} ${symbol}`}
                              </span>
                            </strong>
                            {item.remainingThisMonth !== null && (
                              <span className="eco-muted-line">
                                {shopCopy.leftPerMonth(item.remainingThisMonth)}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <div className="eco-market-card-actions">
                        {showQuotaShortcut && quotaActionPath && (
                          <Link to={quotaActionPath} className="eco-btn eco-btn-sm">
                            <span>
                              {item.key === 'circle_quota'
                                ? shopCopy.goToCirclesBtn
                                : shopCopy.goToInvitesBtn}
                            </span>
                            <ArrowUpRightIcon size={11} />
                          </Link>
                        )}
                        {couponSavedPreview > 0 && (
                          <button
                            type="button"
                            className="eco-btn eco-btn-sm eco-btn-coupon"
                            disabled={
                              busyKey === `coupon:${item.key}` ||
                              busyKey === item.key ||
                              (item.remainingThisMonth !== null && item.remainingThisMonth <= 0)
                            }
                            onClick={() => void handleBuyShopItem(item, true)}
                          >
                            <CouponTagIcon size={11} />
                            <span>
                              {busyKey === `coupon:${item.key}`
                                ? copy.saving
                                : utilCopy.buyWithCouponBtn(couponFinalPrice, symbol)}
                            </span>
                          </button>
                        )}
                        {item.kind === 'frame' && item.owned ? (
                          <button
                            type="button"
                            className={`eco-btn eco-btn-sm${item.equipped ? '' : ' eco-btn-accent'}`}
                            disabled={busyKey === `frame:${item.equipped ? 'none' : item.key}`}
                            onClick={() => void handleEquipFrame(item.equipped ? '' : item.key)}
                          >
                            {item.equipped ? shopCopy.removeFrameBtn : shopCopy.equipFrameBtn}
                          </button>
                        ) : isCosmetic && item.owned ? (
                          <button
                            type="button"
                            className={`eco-btn eco-btn-sm${item.equipped ? '' : ' eco-btn-accent'}`}
                            disabled={busyKey === `cosmetic:${item.kind}:${item.equipped ? 'none' : item.key}`}
                            onClick={() =>
                              void handleEquipCosmetic(item.kind as CosmeticSlot, item.equipped ? '' : item.key, loc.name)
                            }
                          >
                            {item.equipped ? cosCopy.bagUnequipBtn : cosCopy.bagEquipBtn}
                          </button>
                        ) : isOnboardingFrame ? (
                          <button
                            type="button"
                            className="eco-btn eco-btn-sm eco-btn-accent"
                            onClick={() => switchTab('quests')}
                          >
                            <span>{onbCopy.exclusiveGotoBtn}</span>
                            <ArrowUpRightIcon size={11} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="eco-btn eco-btn-sm eco-btn-accent"
                            disabled={
                              Boolean(unavailableReason) ||
                              busyKey === item.key ||
                              (item.remainingThisMonth !== null && item.remainingThisMonth <= 0)
                            }
                            onClick={() => void handleBuyShopItem(item)}
                          >
                            {busyKey === item.key
                              ? copy.saving
                              : unavailableReason === 'founding_frame_exclusive'
                                ? shopExtra.foundingExclusiveBtn
                                : unavailableReason === 'quota_already_unlimited'
                                  ? shopCopy.unlimitedBtn
                                  : unavailableReason
                                    ? shopCopy.policyClosedBtn
                                    : item.key === 'custom_seal' && isSealOwned
                                      ? shopCopy.recarveBtn
                                      : item.kind === 'privilege'
                                        ? shopCopy.redeemBtn
                                        : shopCopy.buyBtn}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
            {hasMoreShopItems && (
              <div className="eco-load-more">
                <button
                  type="button"
                  className="eco-btn"
                  onClick={() => setShopLimit(n => n + SHOP_PAGE_SIZE)}
                >
                  {shopCopy.loadMoreBtn(pagedShopItems.length, filteredShopItems.length)}
                </button>
              </div>
            )}
            </>
            )}
          </div>
        )}

        {/* TAB 2: MEDALS GALLERY */}
        {activeTab === 'quests' && <ShanshiQuestsPanel language={language} />}
        {activeTab === 'medals' && <ShanshiMedalsPanel language={language} />}

        {/* TAB 3: UID VANITY MARKET */}
        {activeTab === 'uids' && <ShanshiUidMarketPanel language={language} />}

        {/* TAB 4: MY BAG & COSMETICS */}
        {activeTab === 'bag' && (
          <div className="eco-hub-section">
            {!user ? (
              <div className="eco-panel">
                <div className="eco-empty">
                  <p>{hubCopy.loginToAct}</p>
                  <button
                    type="button"
                    className="eco-btn eco-btn-accent"
                    style={{ marginTop: 12 }}
                    onClick={() => openAuthModal('login')}
                  >
                    {bagCopy.loginBtn}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* 1. Identity Cosmetics Live Preview */}
                <section
                  className={`eco-panel eco-loadout-panel${getCardThemeClass(shopData?.cardTheme || user.cardTheme) ? ` ${getCardThemeClass(shopData?.cardTheme || user.cardTheme)}` : ''}`}
                >
                  <div className="eco-panel-head">
                    <div>
                      <h3 className="eco-sub-title">{bagCopy.loadoutTitle}</h3>
                    </div>
                    <div className="eco-btn-row">
                      <button type="button" className="eco-btn eco-btn-sm" onClick={() => switchTab('medals')}>
                        <MedalRibbonIcon size={12} />
                        <span>{bagCopy.manageMedalsBtn}</span>
                      </button>
                    </div>
                  </div>
                  <div className="eco-loadout-preview">
                    <FramedAvatar frame={shopData?.avatarFrame || user.avatarFrame}>
                      <GuestbookAvatar seed={user.id} avatarUrl={user.avatarUrl} size={56} />
                    </FramedAvatar>
                    <div className="eco-loadout-meta">
                      <div className="eco-loadout-name-row">
                        <StyledUserName
                          name={user.displayName}
                          nameStyle={shopData?.nameStyle || user.nameStyle}
                          as="strong"
                        />
                        {user.uid ? (
                          <UidBadge
                            uid={user.uid}
                            isVanity={user.isVanityUid}
                            label={user.uidLabel}
                            language={language}
                          />
                        ) : null}
                        <CoinLevelBadge
                          level={summary?.levelState.level ?? user.coinLevel ?? 1}
                          levelInfo={summary?.levelState.current ?? user.coinLevelInfo}
                          lang={language}
                        />
                        {(summary?.benefits.customSeal || user.customSeal) &&
                          (summary?.benefits.customSealEnabled ?? user.customSealEnabled) && (
                            <CustomSealBadge
                              seal={summary?.benefits.customSeal || user.customSeal || ''}
                              tone={resolveSealTone(shopData?.sealStyle || user.sealStyle)}
                            />
                          )}
                        <EquippedMedalsRow
                          medals={summary?.medalsSummary?.equipped || user.equippedMedals}
                          language={language}
                          size="sm"
                        />
                      </div>
                      <div className="eco-muted-line eco-num">
                        @{user.username}
                      </div>
                      {((shopData?.checkinCritCharges ?? 0) > 0 ||
                        (shopData?.checkinBoostRemaining ?? 0) > 0 ||
                        (shopData?.streakFreezeCharges ?? 0) > 0 ||
                        shopData?.interactBoostActive ||
                        shopData?.weeklyQuestBoostActive ||
                        (shopData?.minesShieldCharges ?? 0) > 0 ||
                        (shopData?.aiQuotaBonusToday ?? 0) > 0) && (
                        <div className="eco-active-buffs-strip" aria-label={utilCopy.activeBuffsHeading}>
                          {(shopData?.checkinCritCharges ?? 0) > 0 && (
                            <span className="eco-inline-boost-pill is-crit eco-num">
                              <CritBoltIcon size={11} />
                              <span>{utilCopy.buffCritReady(shopData?.checkinCritCharges ?? 0)}</span>
                            </span>
                          )}
                          {(shopData?.checkinBoostRemaining ?? 0) > 0 && (
                            <span className="eco-inline-boost-pill eco-num">
                              <DewBoostIcon size={11} />
                              <span>{bagCopy.dewBoostStatus(shopData?.checkinBoostRemaining ?? 0)}</span>
                            </span>
                          )}
                          {(shopData?.streakFreezeCharges ?? 0) > 0 && (
                            <span className="eco-inline-boost-pill is-shield eco-num">
                              <FreezeShieldIcon size={11} />
                              <span>{utilCopy.buffFreezeReady(shopData?.streakFreezeCharges ?? 0)}</span>
                            </span>
                          )}
                          {shopData?.interactBoostActive && (
                            <span className="eco-inline-boost-pill is-ink eco-num">
                              <InkBoostIcon size={11} />
                              <span>{utilCopy.buffInkActive(computeHoursRemaining(shopData.interactBoostUntil))}</span>
                            </span>
                          )}
                          {shopData?.weeklyQuestBoostActive && (
                            <span className="eco-inline-boost-pill is-quest eco-num">
                              <QuestFlagIcon size={11} />
                              <span>{utilCopy.buffWeeklyActive}</span>
                            </span>
                          )}
                          {(shopData?.minesShieldCharges ?? 0) > 0 && (
                            <span className="eco-inline-boost-pill is-shield eco-num">
                              <MineShieldIcon size={11} />
                              <span>{utilCopy.buffMinesShield(shopData?.minesShieldCharges ?? 0)}</span>
                            </span>
                          )}
                          {(shopData?.aiQuotaBonusToday ?? 0) > 0 && (
                            <span className="eco-inline-boost-pill is-ink eco-num">
                              <InkBoostIcon size={11} />
                              <span>@AI +{shopData?.aiQuotaBonusToday ?? 0}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* 2. Consumable Vouchers Stock */}
                <section className="eco-panel">
                  <div className="eco-panel-head">
                    <div>
                      <h3 className="eco-sub-title">
                        <BagSatchelIcon size={15} />
                        <span>{bagCopy.vouchersTitle}</span>
                      </h3>
                      <p className="eco-muted-line">{bagCopy.vouchersDesc}</p>
                    </div>
                    <button type="button" className="eco-btn eco-btn-sm" onClick={() => switchTab('shop')}>
                      {bagCopy.buyMoreBtn}
                    </button>
                  </div>
                  <div className="eco-bag-grid">
                    {pagedBagConsumables.map(item => {
                      const loc = localizeShopItem(language, item)
                      const qty = Number(shopData?.inventory?.[item.key] || 0)
                      const actionKind = getBagActionKind(item.key)
                      const canDirectActivate =
                        qty > 0 &&
                        (actionKind === 'makeup' ||
                          actionKind === 'boost' ||
                          actionKind === 'unpack' ||
                          actionKind === 'open_box' ||
                          actionKind === 'reset')
                      const directBtnLabel =
                        actionKind === 'unpack'
                          ? shopExtra.activateUnpackBtn
                          : actionKind === 'open_box'
                            ? shopExtra.activateOpenBoxBtn
                            : actionKind === 'boost'
                              ? shopExtra.activateBoostBtn
                              : actionKind === 'reset'
                                ? shopExtra.activateResetBtn
                                : bagCopy.activateNowBtn

                      return (
                        <div key={item.key} className={`eco-bag-card${qty > 0 ? ' has-stock' : ''}`}>
                          <div className="eco-bag-card-head">
                            <span className="eco-market-ico-box">
                              <ShopItemGlyph itemKey={item.key} size={16} />
                            </span>
                            <div>
                              <strong>{loc.name}</strong>
                              <div className="eco-num eco-muted-line">{bagCopy.qtyLabel(qty)}</div>
                            </div>
                          </div>
                          <p className="eco-muted-line">{loc.desc}</p>
                          <div className="eco-bag-card-foot">
                            {canDirectActivate ? (
                              <button
                                type="button"
                                className="eco-btn eco-btn-sm eco-btn-accent"
                                disabled={busyKey === `use:${item.key}`}
                                onClick={() => void handleActivateBagItem(item)}
                              >
                                {busyKey === `use:${item.key}` ? copy.saving : directBtnLabel}
                              </button>
                            ) : actionKind === 'seal' && qty > 0 ? (
                              <button
                                type="button"
                                className="eco-btn eco-btn-sm eco-btn-accent"
                                onClick={() => setPrivilegeModal('custom_seal')}
                              >
                                {bagCopy.recarveWithVoucherBtn}
                              </button>
                            ) : actionKind === 'wallet_link' && qty > 0 ? (
                              <Link to="/me?tab=wallet" className="eco-btn eco-btn-sm eco-btn-accent">
                                <span>{hubCopy.walletLink}</span>
                                <ArrowUpRightIcon size={11} />
                              </Link>
                            ) : actionKind === 'shop_link' && qty > 0 ? (
                              <button
                                type="button"
                                className="eco-btn eco-btn-sm eco-btn-accent"
                                onClick={() => switchTab('shop')}
                              >
                                <span>{hubCopy.tabShop}</span>
                                <ArrowUpRightIcon size={11} />
                              </button>
                            ) : actionKind === 'arcade_link' && qty > 0 ? (
                              <button
                                type="button"
                                className="eco-btn eco-btn-sm eco-btn-accent"
                                onClick={() => {
                                  const targetGame =
                                    item.key === 'wheel_free_ticket'
                                      ? 'wheel'
                                      : item.key === 'hilo_skip_card'
                                        ? 'hilo'
                                        : item.key === 'codebreaker_ticket'
                                          ? 'codebreaker'
                                          : item.key === 'blackjack_free_ticket'
                                            ? 'blackjack'
                                            : 'quarry'
                                  navigate(`/arcade/${targetGame}`)
                                }}
                              >
                                <span>{hubCopy.tabArcade}</span>
                                <ArrowUpRightIcon size={11} />
                              </button>
                            ) : qty > 0 ? (
                              <Link to="/forum" className="eco-btn eco-btn-sm">
                                <span>{bagCopy.useInCirclesBtn}</span>
                                <ArrowUpRightIcon size={11} />
                              </Link>
                            ) : (
                              <button
                                type="button"
                                className="eco-btn eco-btn-sm"
                                onClick={() => void handleBuyShopItem(item)}
                              >
                                {bagCopy.buyWithPriceBtn(item.effectivePrice, symbol)}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  {hasMoreBagConsumables && (
                    <div className="eco-load-more">
                      <button
                        type="button"
                        className="eco-btn"
                        onClick={() => setBagItemLimit(n => n + BAG_PAGE_SIZE)}
                      >
                        {bagCopy.loadMoreBtn(pagedBagConsumables.length, bagConsumables.length)}
                      </button>
                    </div>
                  )}
                </section>

                {/* 2.5 Identity Style Wardrobe (Nickname Colors, Card Themes & Seal Finishes) */}
                <section className="eco-panel">
                  <div className="eco-panel-head">
                    <div>
                      <h3 className="eco-sub-title">
                        <PaletteSwatchIcon size={15} />
                        <span>{cosCopy.bagWardrobeTitle}</span>
                      </h3>
                      <p className="eco-muted-line">{cosCopy.bagWardrobeSub}</p>
                    </div>
                    {(shopData?.nameStyle || shopData?.cardTheme || shopData?.sealStyle || shopData?.floorStyle) && (
                      <div className="eco-btn-row eco-bag-wardrobe-actions">
                        {shopData?.nameStyle && (
                          <button
                            type="button"
                            className="eco-btn eco-btn-sm"
                            disabled={busyKey === 'cosmetic:name_style:none'}
                            onClick={() => void handleEquipCosmetic('name_style', '')}
                          >
                            {cosCopy.bagUnequipBtn} · {cosCopy.slotNameStyle}
                          </button>
                        )}
                        {shopData?.cardTheme && (
                          <button
                            type="button"
                            className="eco-btn eco-btn-sm"
                            disabled={busyKey === 'cosmetic:card_theme:none'}
                            onClick={() => void handleEquipCosmetic('card_theme', '')}
                          >
                            {cosCopy.bagUnequipBtn} · {cosCopy.slotCardTheme}
                          </button>
                        )}
                        {shopData?.sealStyle && (
                          <button
                            type="button"
                            className="eco-btn eco-btn-sm"
                            disabled={busyKey === 'cosmetic:seal_style:none'}
                            onClick={() => void handleEquipCosmetic('seal_style', '')}
                          >
                            {cosCopy.bagUnequipBtn} · {cosCopy.slotSealStyle}
                          </button>
                        )}
                        {shopData?.floorStyle && (
                          <button
                            type="button"
                            className="eco-btn eco-btn-sm"
                            disabled={busyKey === 'cosmetic:floor_style:none'}
                            onClick={() => void handleEquipCosmetic('floor_style', '')}
                          >
                            {cosCopy.bagUnequipBtn} · {cosCopy.slotFloorStyle}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="eco-cat-strip" style={{ marginBottom: 14 }} role="tablist">
                    {(
                      [
                        { id: 'owned', label: cosCopy.subOwned(shopCounts.cosmeticOwned) },
                        { id: 'all', label: cosCopy.subAll(shopCounts.cosmetic) },
                        { id: 'name_style', label: cosCopy.subNameStyle(shopCounts.cosmeticName) },
                        { id: 'card_theme', label: cosCopy.subCardTheme(shopCounts.cosmeticCard) },
                        { id: 'seal_style', label: cosCopy.subSealStyle(shopCounts.cosmeticSeal) },
                        { id: 'floor_style', label: cosCopy.subFloorStyle(shopCounts.cosmeticFloor) },
                        { id: 'animated', label: cosCopy.subAnimated(shopCounts.cosmeticAnimated) },
                      ] as Array<{ id: CosmeticSubFilterKey; label: string }>
                    ).map(sub => (
                      <button
                        key={sub.id}
                        type="button"
                        role="tab"
                        aria-selected={bagCosmeticFilter === sub.id}
                        className={`eco-cat-pill${bagCosmeticFilter === sub.id ? ' is-active' : ''}`}
                        onClick={() => setBagCosmeticFilter(sub.id)}
                      >
                        <span>{sub.label}</span>
                      </button>
                    ))}
                  </div>

                  {bagCosmetics.length === 0 ? (
                    <div className="eco-empty">
                      <p>{cosCopy.bagWardrobeEmpty}</p>
                      <button
                        type="button"
                        className="eco-btn eco-btn-sm"
                        style={{ marginTop: 10 }}
                        onClick={() => setBagCosmeticFilter('all')}
                      >
                        {cosCopy.subAll(shopCounts.cosmetic)}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="eco-bag-grid">
                        {pagedBagCosmetics.map(item => {
                          const loc = localizeShopItem(language, item)
                          const slot = item.kind as CosmeticSlot
                          return (
                            <div
                              key={item.key}
                              className={`eco-bag-card is-cosmetic-bag-card${item.equipped ? ' is-equipped' : ''}`}
                            >
                              <div className="eco-bag-cosmetic-head">
                                <strong>{loc.name}</strong>
                                <div className="eco-market-card-badges">
                                  <span className="eco-meta-tag is-slot">
                                    {getCosmeticSlotLabel(slot, language)}
                                  </span>
                                  <span className={`eco-meta-tag${item.animated ? ' is-animated' : ' is-static'}`}>
                                    {item.animated ? shopExtra.badgeAnimated : shopExtra.badgeStatic}
                                  </span>
                                </div>
                              </div>
                              <CosmeticPreviewStage
                                kind={slot}
                                itemKey={item.key}
                                sampleName={user.displayName || user.username}
                                sampleHandle={user.username}
                                sampleSeal={summary?.benefits.customSeal || shopData?.customSeal || cosCopy.sampleSealText}
                                avatarSeed={user.id}
                                avatarUrl={user.avatarUrl}
                                avatarFrame={shopData?.avatarFrame || user.avatarFrame}
                              />
                              <div className="eco-bag-card-foot">
                                {item.owned ? (
                                  <button
                                    type="button"
                                    className={`eco-btn eco-btn-sm${item.equipped ? '' : ' eco-btn-accent'}`}
                                    disabled={busyKey === `cosmetic:${slot}:${item.equipped ? 'none' : item.key}`}
                                    onClick={() =>
                                      void handleEquipCosmetic(slot, item.equipped ? '' : item.key, loc.name)
                                    }
                                  >
                                    {item.equipped ? cosCopy.bagUnequipBtn : cosCopy.bagEquipBtn}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="eco-btn eco-btn-sm"
                                    onClick={() => void handleBuyShopItem(item)}
                                  >
                                    {bagCopy.buyWithPriceBtn(item.effectivePrice, symbol)}
                                  </button>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                      {hasMoreBagCosmetics && (
                        <div className="eco-load-more">
                          <button
                            type="button"
                            className="eco-btn"
                            onClick={() => setBagCosmeticLimit(n => n + BAG_PAGE_SIZE)}
                          >
                            {bagCopy.loadMoreBtn(pagedBagCosmetics.length, bagCosmetics.length)}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </section>

                {/* 3. Avatar Industrial & Animated Frames (50 Styles) */}
                <section className="eco-panel">
                  <div className="eco-panel-head">
                    <div>
                      <h3 className="eco-sub-title">
                        <FrameCornerIcon size={15} />
                        <span>{bagCopy.framesTitle}</span>
                      </h3>
                      <p className="eco-muted-line">{bagCopy.framesDesc}</p>
                    </div>
                    {shopData?.avatarFrame && (
                      <button
                        type="button"
                        className="eco-btn eco-btn-sm"
                        disabled={busyKey === 'frame:none'}
                        onClick={() => void handleEquipFrame('')}
                      >
                        {bagCopy.removeCurrentFrameBtn}
                      </button>
                    )}
                  </div>

                  <div className="eco-cat-strip" style={{ marginBottom: 14 }} role="tablist">
                    {(
                      [
                        { id: 'owned', label: shopExtra.frameSubOwned(shopCounts.frameOwned) },
                        { id: 'all', label: shopExtra.frameSubAll(shopCounts.frame) },
                        { id: 'animated', label: shopExtra.frameSubAnimated(shopCounts.frameAnimated) },
                        { id: 'static', label: shopExtra.frameSubStatic(shopCounts.frameStatic) },
                        { id: 'founding', label: shopExtra.frameSubFounding },
                      ] as Array<{ id: FrameSubFilterKey; label: string }>
                    ).map(sub => (
                      <button
                        key={sub.id}
                        type="button"
                        role="tab"
                        aria-selected={bagFrameFilter === sub.id}
                        className={`eco-cat-pill${bagFrameFilter === sub.id ? ' is-active' : ''}`}
                        onClick={() => setBagFrameFilter(sub.id)}
                      >
                        <span>{sub.label}</span>
                      </button>
                    ))}
                  </div>

                  {bagFrames.length === 0 ? (
                    <div className="eco-empty">
                      <p>{shopExtra.emptyMatch}</p>
                      <button
                        type="button"
                        className="eco-btn eco-btn-sm"
                        style={{ marginTop: 10 }}
                        onClick={() => setBagFrameFilter('all')}
                      >
                        {shopExtra.frameSubAll(shopCounts.frame)}
                      </button>
                    </div>
                  ) : (
                  <>
                  <div className="eco-bag-grid">
                    {pagedBagFrames.map(frame => {
                      const loc = localizeShopItem(language, frame)
                      const isFoundingFrame = frame.exclusiveRule === 'founding_member'
                      const isOnboardingFrame = frame.exclusiveRule === 'onboarding_graduate'
                      return (
                        <div key={frame.key} className={`eco-bag-card${frame.equipped ? ' is-equipped' : ''}${isFoundingFrame ? ' is-founding-card' : ''}${isOnboardingFrame ? ' is-onboarding-card' : ''}`}>
                          <div className="eco-bag-card-head">
                            <FramedAvatar frame={frame.key}>
                              <GuestbookAvatar seed={user.id} avatarUrl={user.avatarUrl} size={40} />
                            </FramedAvatar>
                            <div style={{ minWidth: 0 }}>
                              <strong>{loc.name}</strong>
                              <div className="eco-market-card-badges" style={{ marginTop: 4 }}>
                                <span className={`eco-meta-tag${frame.animated ? ' is-animated' : ' is-static'}`}>
                                  {frame.animated ? shopExtra.badgeAnimated : shopExtra.badgeStatic}
                                </span>
                                {isFoundingFrame && (
                                  <span className="eco-meta-tag is-founding">
                                    {shopExtra.badgeFoundingExclusive}
                                  </span>
                                )}
                                {isOnboardingFrame && (
                                  <span className="eco-meta-tag is-onboarding">
                                    {onbCopy.exclusiveBadge}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="eco-bag-card-foot">
                            {frame.owned ? (
                              <button
                                type="button"
                                className={`eco-btn eco-btn-sm${frame.equipped ? '' : ' eco-btn-accent'}`}
                                disabled={busyKey === `frame:${frame.equipped ? 'none' : frame.key}`}
                                onClick={() => void handleEquipFrame(frame.equipped ? '' : frame.key)}
                              >
                                {frame.equipped ? shopCopy.removeFrameBtn : bagCopy.equipThisFrameBtn}
                              </button>
                            ) : isFoundingFrame ? (
                              <button type="button" className="eco-btn eco-btn-sm" disabled>
                                {shopExtra.foundingExclusiveBtn}
                              </button>
                            ) : isOnboardingFrame ? (
                              <button
                                type="button"
                                className="eco-btn eco-btn-sm eco-btn-accent"
                                onClick={() => switchTab('quests')}
                              >
                                <span>{onbCopy.exclusiveGotoBtn}</span>
                                <ArrowUpRightIcon size={11} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="eco-btn eco-btn-sm"
                                onClick={() => void handleBuyShopItem(frame)}
                              >
                                {bagCopy.buyWithPriceBtn(frame.effectivePrice, symbol)}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  {hasMoreBagFrames && (
                    <div className="eco-load-more">
                      <button
                        type="button"
                        className="eco-btn"
                        onClick={() => setBagFrameLimit(n => n + BAG_PAGE_SIZE)}
                      >
                        {bagCopy.loadMoreBtn(pagedBagFrames.length, bagFrames.length)}
                      </button>
                    </div>
                  )}
                  </>
                  )}
                </section>

                {/* 4. Personal Swiss Seal Control */}
                <section className="eco-panel">
                  <div className="eco-panel-head">
                    <div>
                      <h3 className="eco-sub-title">
                        <SealStampIcon size={15} />
                        <span>{bagCopy.sealTitle}</span>
                      </h3>
                      <p className="eco-muted-line">
                        {summary?.benefits.customSeal
                          ? bagCopy.sealCurrent(summary.benefits.customSeal)
                          : bagCopy.sealEmpty}
                      </p>
                    </div>
                    <div className="eco-btn-row">
                      {summary?.benefits.customSeal && (
                        <button
                          type="button"
                          className="eco-btn eco-btn-sm"
                          disabled={busyKey === 'toggle_seal'}
                          onClick={async () => {
                            setBusyKey('toggle_seal')
                            try {
                              const res = await redeemBenefitApi({
                                kind: 'toggle_seal',
                                enabled: !summary.benefits.customSealEnabled,
                              })
                              setSummary(res.summary)
                              await refreshSession()
                            } finally {
                              setBusyKey('')
                            }
                          }}
                        >
                          {summary.benefits.customSealEnabled ? copy.sealToggleShow : copy.sealToggleHide}
                        </button>
                      )}
                      <button
                        type="button"
                        className="eco-btn eco-btn-sm eco-btn-accent"
                        onClick={() => setPrivilegeModal('custom_seal')}
                      >
                        {summary?.benefits.customSeal ? bagCopy.recarveSealBtn : bagCopy.forgeSealBtn}
                      </button>
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>
        )}

        </div>

        {/* Privilege Modal: Custom Seal or Username Rename */}
        <SwissDialog
          open={Boolean(privilegeModal)}
          title={
            privilegeModal === 'custom_seal'
              ? shopCopy.modalTitleSeal
              : shopCopy.modalTitleUsername
          }
          onClose={() => !busyKey && setPrivilegeModal(null)}
        >
          {privilegeModal === 'custom_seal' && (
            <div className="auth-dialog-body eco-dialog-form">
              <p className="eco-muted-line eco-dialog-desc">
                {copy.sealDesc(
                  summary?.config.sinks.customSealMinChars ?? 2,
                  summary?.config.sinks.customSealMaxChars ?? 6,
                )}
              </p>
              <input
                type="text"
                className="eco-input"
                maxLength={summary?.config.sinks.customSealMaxChars ?? 6}
                value={sealInput}
                onChange={e => setSealInput(e.target.value)}
                placeholder={copy.sealPlaceholder}
              />
              {summary?.benefits.customSeal && Number(shopData?.inventory?.seal_voucher || 0) > 0 && (
                <p className="eco-pos eco-dialog-note">
                  {shopCopy.sealVoucherDetected(Number(shopData?.inventory?.seal_voucher || 0))}
                </p>
              )}
              <div className="eco-dialog-actions">
                <button type="button" className="eco-btn" onClick={() => setPrivilegeModal(null)}>
                  {copy.cancel}
                </button>
                <button
                  type="button"
                  className="eco-btn eco-btn-accent"
                  disabled={!sealInput.trim() || Boolean(busyKey)}
                  onClick={() => void handlePrivilegeSubmit()}
                >
                  {busyKey ? copy.saving : copy.confirm}
                </button>
              </div>
            </div>
          )}

          {privilegeModal === 'change_username' && (
            <div className="auth-dialog-body eco-dialog-form">
              <p className="eco-muted-line eco-dialog-desc">
                {copy.renameUserDesc(summary?.config.sinks.changeUsernameCooldownDays ?? 30)}
              </p>
              <input
                type="text"
                className="eco-input"
                maxLength={24}
                value={usernameInput}
                onChange={e => setUsernameInput(e.target.value)}
                placeholder={copy.renameUserPlaceholder}
              />
              <div className="eco-dialog-actions">
                <button type="button" className="eco-btn" onClick={() => setPrivilegeModal(null)}>
                  {copy.cancel}
                </button>
                <button
                  type="button"
                  className="eco-btn eco-btn-accent"
                  disabled={!usernameInput.trim() || Boolean(busyKey)}
                  onClick={() => void handlePrivilegeSubmit()}
                >
                  {busyKey ? copy.saving : copy.redeemBtn(summary?.pricing.changeUsername ?? 150, symbol)}
                </button>
              </div>
            </div>
          )}
        </SwissDialog>

        {user && (
          <BagUnboxDialog
            reveal={unboxReveal}
            language={language}
            user={user}
            currencySymbol={symbol}
            shopItems={shopData?.items || []}
            remainingQty={
              unboxReveal ? Number(shopData?.inventory?.[unboxReveal.sourceItem.key] || 0) : 0
            }
            equippedFrameKey={shopData?.avatarFrame || ''}
            equippedCosmetics={{
              nameStyle: shopData?.nameStyle || '',
              cardTheme: shopData?.cardTheme || '',
              sealStyle: shopData?.sealStyle || '',
              floorStyle: shopData?.floorStyle || '',
            }}
            busyKey={busyKey}
            renderItemGlyph={(key, size) => <ShopItemGlyph itemKey={key} size={size} />}
            onEquipFrame={(frameKey) => void handleEquipFrame(frameKey)}
            onEquipCosmetic={(slot, itemKey) => {
              const target = (shopData?.items || []).find((i) => i.key === itemKey)
              const name = target ? localizeShopItem(language, target).name : itemKey
              void handleEquipCosmetic(slot, itemKey, name)
            }}
            onOpenAnother={(srcItem) => void handleActivateBagItem(srcItem)}
            onClose={() => setUnboxReveal(null)}
          />
        )}
        </div>
        <SiteFooter
          language={language}
          bootstrap={bootstrap}
          onCopyEmail={onCopyEmail}
          onCopyWechat={onCopyWechat}
        />
      </div>
    </main>
  )
}
