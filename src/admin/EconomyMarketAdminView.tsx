import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '../guestbook/shared'
import {
  FloorSpineIcon,
  FrameCornerIcon,
  MarketStoreIcon,
  MedalRibbonIcon,
  PaletteSwatchIcon,
  PlusIcon,
  RefreshIcon,
  SlidersIcon,
  SparkHighlightIcon,
  TrashIcon,
} from '../components/SwissIcons'
import { SwissPagination } from '../components/SwissPagination'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { FramedAvatar, getMedalTierLabel, MedalEmblem } from '../economy/MedalBadge'
import { CosmeticPreviewStage, resolveSealTone, StyledUserName } from '../economy/UserCosmetics'
import { CustomSealBadge } from '../economy/CoinLevelBadge'
import {
  MEDAL_CHASSIS_OPTIONS,
  MEDAL_ICON_OPTIONS,
  type MedalChassis,
  type MedalTier,
} from '../economy/MedalIcons'
import type { EconomyConfig, MedalAutoRuleMeta, MedalConfig, ShopItemConfig } from '../economy/economyApi'
import { GuestbookAvatar } from '../guestbook/shared'
import { MEDAL_CATEGORY_LABELS, type MedalCategoryKey } from '../utils/i18n-medals-catalog'
import { adminApi } from './adminApi'
import { AdminModal } from './AdminModal'
import { AdminSubTabs } from './AdminSubTabs'

export type EconomyMarketSubTab = 'items' | 'medals'

interface MarketAdminMedalRow extends MedalConfig {
  isBuiltin?: boolean
  ruleOperator?: 'gte' | 'lte'
  holdersCount: number
  equippedCount: number
}

interface MarketAdminData {
  shopItems: Array<ShopItemConfig & { orders: number; totalSpent: number }>
  medals: MarketAdminMedalRow[]
  autoRules?: MedalAutoRuleMeta[]
  iconKeys?: string[]
  recentMedalGrants: Array<{
    id: string
    userId: string
    uid: number | null
    username: string
    displayName: string
    medalKey: string
    source: string
    note: string
    equipped: boolean
    acquiredAt: string
  }>
  economy: EconomyConfig
}

const FALLBACK_AUTO_RULES: MedalAutoRuleMeta[] = [
  { key: 'early_registrar_rank', operator: 'lte', labelZh: '创始注册顺位（前 N 名注册激活）', labelEn: 'Founding Rank', unitZh: '名内', unitEn: 'rank', defaultThreshold: 100 },
  { key: 'checkins_total', operator: 'gte', labelZh: '累计签到天数', labelEn: 'Total Check-ins', unitZh: '天', unitEn: 'days', defaultThreshold: 1 },
  { key: 'checkin_streak', operator: 'gte', labelZh: '最高连续签到天数', labelEn: 'Check-in Streak', unitZh: '天', unitEn: 'days', defaultThreshold: 7 },
  { key: 'threads_count', operator: 'gte', labelZh: '论坛发表主题数', labelEn: 'Forum Topics', unitZh: '篇', unitEn: 'topics', defaultThreshold: 1 },
  { key: 'featured_threads', operator: 'gte', labelZh: '获评精华主题数', labelEn: 'Featured Threads', unitZh: '篇', unitEn: 'featured', defaultThreshold: 1 },
  { key: 'replies_and_comments', operator: 'gte', labelZh: '累计论坛回复与文章评论数', labelEn: 'Replies & Comments', unitZh: '条', unitEn: 'posts', defaultThreshold: 10 },
  { key: 'qa_accepted', operator: 'gte', labelZh: '问答最佳答案采纳数', labelEn: 'Accepted Q&A', unitZh: '次', unitEn: 'accepted', defaultThreshold: 1 },
  { key: 'guestbook_posts', operator: 'gte', labelZh: '公共留言墙发布条数', labelEn: 'Guestbook Entries', unitZh: '条', unitEn: 'notes', defaultThreshold: 1 },
  { key: 'tips_sent_sum', operator: 'gte', labelZh: '累计打赏赠出山石数', labelEn: 'Tips Sent', unitZh: 'SS', unitEn: 'SS', defaultThreshold: 50 },
  { key: 'tips_received_sum', operator: 'gte', labelZh: '累计收到创作打赏山石数', labelEn: 'Tips Received', unitZh: 'SS', unitEn: 'SS', defaultThreshold: 100 },
  { key: 'invited_users', operator: 'gte', labelZh: '成功邀请并激活好友数', labelEn: 'Invited Users', unitZh: '人', unitEn: 'members', defaultThreshold: 1 },
  { key: 'boards_posted', operator: 'gte', labelZh: '发帖覆盖的活跃板块数', labelEn: 'Boards Posted In', unitZh: '个', unitEn: 'boards', defaultThreshold: 3 },
  { key: 'circles_created', operator: 'gte', labelZh: '创建并活跃的板块数', labelEn: 'Boards Founded', unitZh: '个', unitEn: 'boards', defaultThreshold: 1 },
  { key: 'coin_earned_total', operator: 'gte', labelZh: '累计获取山石总量', labelEn: 'Lifetime Shanshi', unitZh: 'SS', unitEn: 'SS', defaultThreshold: 1000 },
  { key: 'coin_level', operator: 'gte', labelZh: '达到山石成长境界等级', labelEn: 'Growth Level', unitZh: '级', unitEn: 'LV', defaultThreshold: 5 },
  { key: 'has_vanity_uid', operator: 'gte', labelZh: '持有稀有/靓号 UID', labelEn: 'Vanity UID', unitZh: '个', unitEn: 'UID', defaultThreshold: 1 },
  { key: 'codebreaker_wins', operator: 'gte', labelZh: '密码破译累计胜场', labelEn: 'Codebreaker Wins', unitZh: '局', unitEn: 'wins', defaultThreshold: 3 },
  { key: 'arcade_plays', operator: 'gte', labelZh: '山石游艺累计完成局数', labelEn: 'Arcade Plays', unitZh: '局', unitEn: 'plays', defaultThreshold: 20 },
  { key: 'medals_owned', operator: 'gte', labelZh: '累计持有勋章总数', labelEn: 'Medals Collected', unitZh: '枚', unitEn: 'medals', defaultThreshold: 5 },
]

const CUSTOM_KEY_RE = /^[a-z][a-z0-9_]{2,39}$/

export function EconomyMarketAdminView({
  activeSubTab = 'items',
  onSubTabChange,
}: {
  activeSubTab?: EconomyMarketSubTab
  onSubTabChange?: (next: EconomyMarketSubTab) => void
}) {
  const [subTab, setSubTab] = useState<EconomyMarketSubTab>(activeSubTab)
  const [data, setData] = useState<MarketAdminData | null>(null)
  const [itemsDraft, setItemsDraft] = useState<ShopItemConfig[]>([])
  const [medalsDraft, setMedalsDraft] = useState<MedalConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [syncingAll, setSyncingAll] = useState(false)

  // Search, filter & pagination states for 84 shop items and 127 medals
  const ADMIN_PAGE_SIZE = 20
  const [itemSearch, setItemSearch] = useState('')
  const [itemKindFilter, setItemKindFilter] = useState<
    | 'all'
    | 'consumable'
    | 'name_style'
    | 'card_theme'
    | 'seal_style'
    | 'floor_style'
    | 'frame_anim'
    | 'frame_static'
    | 'privilege'
  >('all')
  const [itemPage, setItemPage] = useState(1)
  const [medalSearch, setMedalSearch] = useState('')
  const [medalSourceFilter, setMedalSourceFilter] = useState<'all' | 'achievement' | 'shop' | 'special'>('all')
  const [medalCatFilter, setMedalCatFilter] = useState<MedalCategoryKey>('all')
  const [medalPage, setMedalPage] = useState(1)
  const itemsSectionRef = useRef<HTMLDivElement | null>(null)
  const medalsSectionRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setItemPage(1)
  }, [itemSearch, itemKindFilter])

  useEffect(() => {
    setMedalPage(1)
  }, [medalSearch, medalSourceFilter, medalCatFilter])

  // Manual medal grant modal
  const [grantOpen, setGrantOpen] = useState(false)
  const [grantTarget, setGrantTarget] = useState('')
  const [grantMedalKey, setGrantMedalKey] = useState('m_genesis_pillar')
  const [grantNote, setGrantNote] = useState('')
  const [granting, setGranting] = useState(false)

  // Manual avatar frame grant modal
  const [frameGrantOpen, setFrameGrantOpen] = useState(false)
  const [frameGrantTarget, setFrameGrantTarget] = useState('')
  const [frameGrantKey, setFrameGrantKey] = useState('frame_founding_member')
  const [frameGrantNote, setFrameGrantNote] = useState('')
  const [frameGranting, setFrameGranting] = useState(false)

  // Manual identity style cosmetic grant modal
  const [cosmeticGrantOpen, setCosmeticGrantOpen] = useState(false)
  const [cosmeticGrantTarget, setCosmeticGrantTarget] = useState('')
  const [cosmeticGrantKey, setCosmeticGrantKey] = useState('name_aurora_flow')
  const [cosmeticGrantNote, setCosmeticGrantNote] = useState('')
  const [cosmeticGranting, setCosmeticGranting] = useState(false)

  // Full Create / Edit Medal modal
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorMode, setEditorMode] = useState<'create' | 'edit'>('create')
  const [editorDraft, setEditorDraft] = useState<MedalConfig | null>(null)

  useEffect(() => {
    setSubTab(activeSubTab)
  }, [activeSubTab])

  function switchTab(next: EconomyMarketSubTab) {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminApi<MarketAdminData>('/economy/market')
      setData(res)
      setItemsDraft(res.economy.shopItems || [])
      setMedalsDraft(res.economy.medals || [])
    } catch {
      toast.error('加载道具市集与勋章数据失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const autoRules = useMemo(
    () => (data?.autoRules && data.autoRules.length > 0 ? data.autoRules : FALLBACK_AUTO_RULES),
    [data?.autoRules],
  )
  const autoRuleMap = useMemo(() => new Map(autoRules.map(r => [r.key, r])), [autoRules])

  function patchItem(key: string, patch: Partial<ShopItemConfig>) {
    setItemsDraft(prev => prev.map(i => (i.key === key ? { ...i, ...patch } : i)))
  }

  function patchMedal(key: string, patch: Partial<MedalConfig>) {
    setMedalsDraft(prev => prev.map(m => (m.key === key ? { ...m, ...patch } : m)))
  }

  async function saveItems() {
    setSaving(true)
    try {
      await adminApi('/economy/settings', {
        method: 'PUT',
        body: JSON.stringify({ economy: { shopItems: itemsDraft } }),
      })
      toast.success('道具市集货架与售价已热更新，前台实时生效')
      void load()
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存道具配置失败')
    } finally {
      setSaving(false)
    }
  }

  async function persistMedalsList(nextList: MedalConfig[], successMsg: string) {
    setSaving(true)
    try {
      await adminApi('/economy/settings', {
        method: 'PUT',
        body: JSON.stringify({ economy: { medals: nextList } }),
      })
      toast.success(successMsg)
      await load()
      return true
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存勋章配置失败')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function saveMedals() {
    await persistMedalsList(medalsDraft, '勋章体系定价、限量与动态规则已保存生效')
  }

  function openCreateMedal() {
    const nextNum = medalsDraft.length
    const defaultCode = `C-${String(nextNum + 1).padStart(2, '0')}`
    setEditorMode('create')
    setEditorDraft({
      key: `m_custom_${Date.now().toString(36).slice(-4)}`,
      iconKey: 'm_founding_100',
      chassis: 'octagon',
      category: 'community',
      code: defaultCode,
      nameZh: '',
      nameEn: '',
      descZh: '',
      descEn: '',
      sourceType: 'achievement',
      tier: 'gold',
      price: 0,
      maxSupply: 0,
      enabled: true,
      autoRule: 'checkins_total',
      autoThreshold: 10,
      sortOrder: 150 + medalsDraft.length * 5,
    })
    setEditorOpen(true)
  }

  function openEditMedal(medal: MedalConfig) {
    setEditorMode('edit')
    setEditorDraft({
      ...medal,
      iconKey: medal.iconKey || medal.key,
      chassis: medal.chassis || 'octagon',
      category: medal.category || 'community',
    })
    setEditorOpen(true)
  }

  async function submitMedalEditor() {
    if (!editorDraft) return
    const cleanKey = editorDraft.key.trim().toLowerCase()
    if (!CUSTOM_KEY_RE.test(cleanKey)) {
      toast.error('勋章标识 Key 需以小写字母开头，由 3–40 位小写字母、数字或下划线组成')
      return
    }
    if (!editorDraft.nameZh.trim()) {
      toast.error('请填写勋章中文名称')
      return
    }
    if (editorMode === 'create' && medalsDraft.some(m => m.key === cleanKey)) {
      toast.error(`勋章标识 ${cleanKey} 已存在，请更换唯一标识`)
      return
    }
    if (editorDraft.sourceType === 'achievement' && !editorDraft.autoRule) {
      toast.error('成就任务型勋章必须选择一项自动判定规则')
      return
    }
    if (editorDraft.sourceType === 'achievement' && Number(editorDraft.autoThreshold || 0) <= 0) {
      toast.error('请为成就规则设置大于 0 的达成门槛数值')
      return
    }

    const normalizedItem: MedalConfig = {
      ...editorDraft,
      key: cleanKey,
      iconKey: editorDraft.iconKey || 'm_genesis_pillar',
      chassis: editorDraft.chassis || 'octagon',
      category: editorDraft.category || 'community',
      code: editorDraft.code.trim() || 'C-01',
      nameZh: editorDraft.nameZh.trim(),
      nameEn: editorDraft.nameEn.trim() || editorDraft.nameZh.trim(),
      descZh: editorDraft.descZh.trim(),
      descEn: editorDraft.descEn.trim() || editorDraft.descZh.trim(),
      price: editorDraft.sourceType === 'shop' ? Math.max(0, Math.round(Number(editorDraft.price || 0))) : 0,
      maxSupply: editorDraft.sourceType === 'shop' ? Math.max(0, Math.round(Number(editorDraft.maxSupply || 0))) : 0,
      autoRule: editorDraft.sourceType === 'achievement' ? editorDraft.autoRule : '',
      autoThreshold:
        editorDraft.sourceType === 'achievement'
          ? Math.max(1, Math.round(Number(editorDraft.autoThreshold || 1)))
          : 0,
      sortOrder: Math.max(0, Math.round(Number(editorDraft.sortOrder || 100))),
    }

    const nextList =
      editorMode === 'create'
        ? [...medalsDraft, normalizedItem]
        : medalsDraft.map(m => (m.key === normalizedItem.key ? normalizedItem : m))

    const ok = await persistMedalsList(
      nextList,
      editorMode === 'create'
        ? `已新增自定义勋章「${normalizedItem.nameZh}」，可点击「全站按规则补发」立即生效`
        : `已更新勋章「${normalizedItem.nameZh}」的立体徽记与规则配置`,
    )
    if (ok) {
      setEditorOpen(false)
      setEditorDraft(null)
    }
  }

  async function handleDeleteCustomMedal(medal: MedalConfig) {
    const nextList = medalsDraft.filter(m => m.key !== medal.key)
    await persistMedalsList(nextList, `已删除自定义勋章「${medal.nameZh}」`)
  }

  async function handleSyncAllMedals() {
    setSyncingAll(true)
    try {
      const res = await adminApi<{
        ok: boolean
        scannedUsers: number
        affectedUsers: number
        grantedTotal: number
      }>('/economy/medals/sync-all', {
        method: 'POST',
        body: JSON.stringify({}),
      })
      if (res.grantedTotal > 0) {
        toast.success(
          `全站扫描 ${res.scannedUsers} 位活跃用户，共为 ${res.affectedUsers} 人补发 ${res.grantedTotal} 枚达标勋章`,
        )
      } else {
        toast.info(`已扫描 ${res.scannedUsers} 位活跃用户，所有符合规则的成员均已发放`)
      }
      await load()
    } catch (err) {
      toast.error(err instanceof ApiError ? `全站补发失败：${err.code}` : '全站按规则补发失败')
    } finally {
      setSyncingAll(false)
    }
  }

  async function submitGrantMedal() {
    if (!grantTarget.trim() || !grantMedalKey) {
      toast.error('请输入目标用户名或数字 UID，并选择勋章')
      return
    }
    setGranting(true)
    try {
      await adminApi('/economy/medals/grant', {
        method: 'POST',
        body: JSON.stringify({
          target: grantTarget.trim(),
          medalKey: grantMedalKey,
          note: grantNote.trim() || '站长特别颁授',
        }),
      })
      toast.success('已成功颁授荣誉勋章并通知用户')
      setGrantOpen(false)
      setGrantTarget('')
      setGrantNote('')
      void load()
    } catch (err) {
      toast.error(err instanceof ApiError ? `颁授失败：${err.code}` : '颁授失败')
    } finally {
      setGranting(false)
    }
  }

  async function submitGrantFrame() {
    if (!frameGrantTarget.trim() || !frameGrantKey) {
      toast.error('请输入目标用户名或数字 UID，并选择头像框')
      return
    }
    setFrameGranting(true)
    try {
      await adminApi('/economy/frames/grant', {
        method: 'POST',
        body: JSON.stringify({
          target: frameGrantTarget.trim(),
          frameKey: frameGrantKey,
          note: frameGrantNote.trim() || '站长特别赠予',
        }),
      })
      toast.success('已成功颁授永久头像框并通知用户')
      setFrameGrantOpen(false)
      setFrameGrantTarget('')
      setFrameGrantNote('')
      void load()
    } catch (err) {
      toast.error(err instanceof ApiError ? `颁授失败：${err.code}` : '颁授头像框失败')
    } finally {
      setFrameGranting(false)
    }
  }

  async function submitGrantCosmetic() {
    if (!cosmeticGrantTarget.trim() || !cosmeticGrantKey) {
      toast.error('请输入目标用户名或数字 UID，并选择风尚装扮')
      return
    }
    setCosmeticGranting(true)
    try {
      await adminApi('/economy/cosmetics/grant', {
        method: 'POST',
        body: JSON.stringify({
          target: cosmeticGrantTarget.trim(),
          itemKey: cosmeticGrantKey,
          note: cosmeticGrantNote.trim() || '站长特别赠予',
        }),
      })
      toast.success('已成功颁授永久风尚装扮并通知用户')
      setCosmeticGrantOpen(false)
      setCosmeticGrantTarget('')
      setCosmeticGrantNote('')
      void load()
    } catch (err) {
      toast.error(err instanceof ApiError ? `颁授失败：${err.code}` : '颁授风尚装扮失败')
    } finally {
      setCosmeticGranting(false)
    }
  }

  async function handleRevokeMedal(userId: string, medalKey: string) {
    try {
      await adminApi('/economy/medals/revoke', {
        method: 'POST',
        body: JSON.stringify({ userId, medalKey }),
      })
      toast.success('已收回该用户的此枚勋章')
      void load()
    } catch (err) {
      toast.error(err instanceof ApiError ? `收回失败：${err.code}` : '收回失败')
    }
  }

  const symbol = data?.economy.currencySymbol || 'SS'
  const itemSalesMap = new Map((data?.shopItems || []).map(i => [i.key, i]))
  const medalStatsMap = new Map((data?.medals || []).map(m => [m.key, m]))
  const medalNameMap = new Map(medalsDraft.map(m => [m.key, `${m.code} ${m.nameZh}`]))
  const selectedRuleMeta = editorDraft?.autoRule ? autoRuleMap.get(editorDraft.autoRule) : null

  const frameItems = useMemo(() => itemsDraft.filter(i => i.kind === 'frame'), [itemsDraft])
  const cosmeticItems = useMemo(
    () =>
      itemsDraft.filter(
        i =>
          i.kind === 'name_style' ||
          i.kind === 'card_theme' ||
          i.kind === 'seal_style' ||
          i.kind === 'floor_style',
      ),
    [itemsDraft],
  )

  const filteredItemsDraft = useMemo(() => {
    const q = itemSearch.trim().toLowerCase()
    return itemsDraft.filter(item => {
      if (itemKindFilter === 'consumable' && item.kind !== 'consumable') return false
      if (itemKindFilter === 'name_style' && item.kind !== 'name_style') return false
      if (itemKindFilter === 'card_theme' && item.kind !== 'card_theme') return false
      if (itemKindFilter === 'seal_style' && item.kind !== 'seal_style') return false
      if (itemKindFilter === 'floor_style' && item.kind !== 'floor_style') return false
      if (itemKindFilter === 'privilege' && item.kind !== 'privilege') return false
      if (itemKindFilter === 'frame_anim' && (item.kind !== 'frame' || !item.animated)) return false
      if (itemKindFilter === 'frame_static' && (item.kind !== 'frame' || item.animated)) return false
      if (q) {
        const hay = `${item.key} ${item.nameZh} ${item.nameEn} ${item.descZh}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [itemsDraft, itemSearch, itemKindFilter])

  const safeItemPage = Math.max(1, Math.min(itemPage, Math.max(1, Math.ceil(filteredItemsDraft.length / ADMIN_PAGE_SIZE))))
  const pagedItemsDraft = useMemo(
    () => filteredItemsDraft.slice((safeItemPage - 1) * ADMIN_PAGE_SIZE, safeItemPage * ADMIN_PAGE_SIZE),
    [filteredItemsDraft, safeItemPage],
  )

  const filteredMedalsDraft = useMemo(() => {
    const q = medalSearch.trim().toLowerCase()
    return medalsDraft.filter(m => {
      if (medalSourceFilter !== 'all' && m.sourceType !== medalSourceFilter) return false
      if (medalCatFilter !== 'all' && (m.category || 'community') !== medalCatFilter) return false
      if (q) {
        const hay = `${m.code} ${m.key} ${m.nameZh} ${m.nameEn} ${m.descZh}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [medalsDraft, medalSearch, medalSourceFilter, medalCatFilter])

  const safeMedalPage = Math.max(1, Math.min(medalPage, Math.max(1, Math.ceil(filteredMedalsDraft.length / ADMIN_PAGE_SIZE))))
  const pagedMedalsDraft = useMemo(
    () => filteredMedalsDraft.slice((safeMedalPage - 1) * ADMIN_PAGE_SIZE, safeMedalPage * ADMIN_PAGE_SIZE),
    [filteredMedalsDraft, safeMedalPage],
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="ac-panel">
        <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {subTab === 'items' ? <MarketStoreIcon size={15} /> : <MedalRibbonIcon size={15} />}
            <h2>道具市集货架与立体勋章体系</h2>
          </div>
          <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="ac-btn" onClick={() => void load()} disabled={loading}>
              <RefreshIcon size={12} /> 刷新
            </button>
            {subTab === 'items' && (
              <>
                <button type="button" className="ac-btn" onClick={() => setCosmeticGrantOpen(true)}>
                  <PaletteSwatchIcon size={12} /> 颁授风尚装扮
                </button>
                <button type="button" className="ac-btn" onClick={() => setFrameGrantOpen(true)}>
                  <FrameCornerIcon size={12} /> 颁授头像框
                </button>
              </>
            )}
            {subTab === 'medals' && (
              <>
                <button type="button" className="ac-btn" onClick={openCreateMedal}>
                  <PlusIcon size={12} /> 新增勋章
                </button>
                <button
                  type="button"
                  className="ac-btn"
                  disabled={syncingAll}
                  onClick={() => void handleSyncAllMedals()}
                >
                  <SparkHighlightIcon size={12} /> {syncingAll ? '补发中…' : '全站按规则补发'}
                </button>
                <button type="button" className="ac-btn" onClick={() => setGrantOpen(true)}>
                  <MedalRibbonIcon size={12} /> 手动颁授
                </button>
              </>
            )}
            <button
              type="button"
              className="ac-btn ac-btn-primary"
              disabled={saving}
              onClick={() => void (subTab === 'items' ? saveItems() : saveMedals())}
            >
              {saving ? '保存中…' : subTab === 'items' ? '保存货架定价' : '保存勋章规则'}
            </button>
          </div>
        </div>

        <AdminSubTabs
          active={subTab}
          onChange={switchTab}
          ariaLabel="市集管理分区"
          items={[
            { id: 'items', label: `道具与装扮货架 (${itemsDraft.length})` },
            { id: 'medals', label: `立体瑞士勋章 (${medalsDraft.length})` },
          ]}
        />

        {/* SUBTAB 1: SHOP ITEMS */}
        {subTab === 'items' && (
          <div ref={itemsSectionRef} style={{ marginTop: 14 }}>
            <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--muted)' }}>
              对应前台独立页面 <code>/shanshi</code>「道具工坊」与「我的行囊」，涵盖实用道具/权益、51 款静/动态头像框及 31 款风尚装扮（昵称配色、名片皮肤、方印材质）。修改售价与限购后立即热同步。
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <input
                type="search"
                className="ac-input"
                style={{ width: 220, maxWidth: '100%', height: 34, minHeight: 34 }}
                value={itemSearch}
                onChange={e => setItemSearch(e.target.value)}
                placeholder="搜索道具 / 装扮 / 头像框名称或 Key…"
              />
              <div style={{ width: 185 }}>
                <SwissSelect
                  size="sm"
                  value={itemKindFilter}
                  onChange={v => setItemKindFilter(v as typeof itemKindFilter)}
                  ariaLabel="按类型筛选"
                  options={[
                    { value: 'all', label: `全部商品 (${itemsDraft.length})` },
                    { value: 'consumable', label: `实用道具 (${itemsDraft.filter(i => i.kind === 'consumable').length})` },
                    { value: 'name_style', label: `昵称配色 (${itemsDraft.filter(i => i.kind === 'name_style').length})` },
                    { value: 'card_theme', label: `名片皮肤 (${itemsDraft.filter(i => i.kind === 'card_theme').length})` },
                    { value: 'seal_style', label: `方印材质 (${itemsDraft.filter(i => i.kind === 'seal_style').length})` },
                    { value: 'floor_style', label: `楼层边线 (${itemsDraft.filter(i => i.kind === 'floor_style').length})` },
                    { value: 'frame_anim', label: `动态头像框 (${itemsDraft.filter(i => i.kind === 'frame' && i.animated).length})` },
                    { value: 'frame_static', label: `静态头像框 (${itemsDraft.filter(i => i.kind === 'frame' && !i.animated).length})` },
                    { value: 'privilege', label: `账号权益 (${itemsDraft.filter(i => i.kind === 'privilege').length})` },
                  ]}
                />
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--muted)' }}>
                显示 {filteredItemsDraft.length} / {itemsDraft.length}
              </span>
            </div>
            <div className="ac-table-wrap">
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>道具 / 头像框</th>
                    <th>类别与属性</th>
                    <th>定价 ({symbol})</th>
                    <th>月限购(0不限)</th>
                    <th>享境界折扣</th>
                    <th>上架</th>
                    <th style={{ textAlign: 'right' }}>历史销量 / 消耗</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedItemsDraft.map(item => {
                    const st = itemSalesMap.get(item.key)
                    return (
                      <tr key={item.key}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {item.kind === 'frame' && (
                              <FramedAvatar frame={item.key} size="sm">
                                <GuestbookAvatar seed={item.key} size={28} />
                              </FramedAvatar>
                            )}
                            {item.kind === 'name_style' && (
                              <StyledUserName name="山色" nameStyle={item.key} />
                            )}
                            {item.kind === 'seal_style' && (
                              <CustomSealBadge seal="山色" tone={resolveSealTone(item.key)} compact />
                            )}
                            {item.kind === 'floor_style' && (
                              <span
                                className={`eco-floor-style eco-fs-${item.key}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: 28,
                                  height: 28,
                                  border: '1px solid var(--line-strong)',
                                  borderRadius: 'var(--radius-badge)',
                                  background: 'var(--bg-elevated)',
                                  paddingLeft: 4,
                                  flexShrink: 0,
                                }}
                                aria-hidden="true"
                              >
                                <FloorSpineIcon size={13} />
                              </span>
                            )}
                            <div>
                              <input
                                className="ac-input"
                                style={{ width: 162 }}
                                value={item.nameZh}
                                onChange={e => patchItem(item.key, { nameZh: e.target.value })}
                              />
                              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)', marginTop: 3 }}>
                                {item.key}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                            <span className="ac-badge ac-badge-muted">
                              {item.kind === 'consumable'
                                ? '入囊道具券'
                                : item.kind === 'frame'
                                  ? '头像标框'
                                  : item.kind === 'name_style'
                                    ? '昵称配色'
                                    : item.kind === 'card_theme'
                                      ? '名片皮肤'
                                      : item.kind === 'seal_style'
                                        ? '方印材质'
                                        : item.kind === 'floor_style'
                                          ? '楼层边线'
                                          : '账号权益'}
                            </span>
                            {(item.kind === 'frame' ||
                              item.kind === 'name_style' ||
                              item.kind === 'card_theme' ||
                              item.kind === 'seal_style' ||
                              item.kind === 'floor_style') &&
                              item.animated && (
                                <span className="ac-badge ac-badge-accent">动态</span>
                              )}
                            {item.exclusiveRule === 'founding_member' && (
                              <span className="ac-badge ac-badge-accent">创始专属</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            className="ac-input"
                            style={{ width: 88 }}
                            value={item.price}
                            onChange={e => patchItem(item.key, { price: Number(e.target.value) })}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            className="ac-input"
                            style={{ width: 80 }}
                            value={item.monthlyLimit}
                            onChange={e => patchItem(item.key, { monthlyLimit: Number(e.target.value) })}
                          />
                        </td>
                        <td>
                          <input
                            type="checkbox"
                            checked={item.discountable}
                            onChange={e => patchItem(item.key, { discountable: e.target.checked })}
                          />
                        </td>
                        <td>
                          <input
                            type="checkbox"
                            checked={item.enabled}
                            onChange={e => patchItem(item.key, { enabled: e.target.checked })}
                          />
                        </td>
                        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                          {st?.orders ?? 0} 笔 / {(st?.totalSpent ?? 0).toLocaleString()} {symbol}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <SwissPagination
              page={safeItemPage}
              pageSize={ADMIN_PAGE_SIZE}
              totalItems={filteredItemsDraft.length}
              onPageChange={setItemPage}
              language="zh"
              scrollTargetRef={itemsSectionRef}
            />
          </div>
        )}

        {/* SUBTAB 2: MEDALS */}
        {subTab === 'medals' && (
          <div ref={medalsSectionRef} style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 14 }}>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--muted)', lineHeight: 1.6 }}>
              支持动态编辑全部 {medalsDraft.length} 枚内置与自定义勋章的名称、四形态底托（八角/盾形/菱形/六角）、立体金属材质（石纹/墨印/朱砂/鎏金）、40 款图标浮雕与 42 项动态任务规则（如调整「创始用户」前 N 名限额）。修改后点击「全站按规则补发」即可为历史已达标成员自动追授。
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <input
                type="search"
                className="ac-input"
                style={{ width: 220, maxWidth: '100%', height: 34, minHeight: 34 }}
                value={medalSearch}
                onChange={e => setMedalSearch(e.target.value)}
                placeholder="搜索勋章名称、编号或 Key…"
              />
              <div style={{ width: 140 }}>
                <SwissSelect
                  size="sm"
                  value={medalSourceFilter}
                  onChange={v => setMedalSourceFilter(v as typeof medalSourceFilter)}
                  ariaLabel="按方式筛选"
                  options={[
                    { value: 'all', label: '全部来源' },
                    { value: 'achievement', label: '成就任务' },
                    { value: 'shop', label: '市集铸造' },
                    { value: 'special', label: '站长特授' },
                  ]}
                />
              </div>
              <div style={{ width: 150 }}>
                <SwissSelect
                  size="sm"
                  value={medalCatFilter}
                  onChange={v => setMedalCatFilter(v as MedalCategoryKey)}
                  ariaLabel="按分类筛选"
                  options={Object.entries(MEDAL_CATEGORY_LABELS.zh).map(([k, label]) => ({
                    value: k,
                    label,
                  }))}
                />
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--muted)' }}>
                显示 {filteredMedalsDraft.length} / {medalsDraft.length} 枚
              </span>
            </div>
            <div className="ac-table-wrap">
              <table className="ac-table" style={{ fontSize: '0.82rem' }}>
                <thead>
                  <tr>
                    <th style={{ whiteSpace: 'nowrap' }}>立体徽记</th>
                    <th>中 / 英文名</th>
                    <th style={{ whiteSpace: 'nowrap' }}>方式 / 触发规则</th>
                    <th style={{ whiteSpace: 'nowrap' }}>售价 ({symbol})</th>
                    <th style={{ whiteSpace: 'nowrap' }}>限量</th>
                    <th style={{ whiteSpace: 'nowrap' }}>规则门槛</th>
                    <th style={{ whiteSpace: 'nowrap' }}>启用</th>
                    <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>持有/佩戴</th>
                    <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>配置</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedMedalsDraft.map(m => {
                    const st = medalStatsMap.get(m.key)
                    const ruleMeta = m.autoRule ? autoRuleMap.get(m.autoRule) : null
                    const isCustom = st ? !st.isBuiltin : !m.key.startsWith('m_')
                    return (
                      <tr key={m.key}>
                        <td style={{ padding: '8px 8px', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            <MedalEmblem medalKey={m.key} iconKey={m.iconKey} chassis={m.chassis} tier={m.tier} size={34} />
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                {m.code}
                              </span>
                              <span style={{ fontSize: '0.68rem', color: 'var(--muted)' }}>
                                {getMedalTierLabel(m.tier, 'zh')}{isCustom ? ' · 自定义' : ''}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: '8px 8px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <input
                              className="ac-input"
                              style={{ width: 132, fontSize: '0.78rem', padding: '0 7px' }}
                              value={m.nameZh}
                              onChange={e => patchMedal(m.key, { nameZh: e.target.value })}
                            />
                            <input
                              className="ac-input"
                              style={{ width: 132, fontSize: '0.74rem', padding: '0 7px', color: 'var(--muted)' }}
                              value={m.nameEn}
                              onChange={e => patchMedal(m.key, { nameEn: e.target.value })}
                            />
                          </div>
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                            <span className={`ac-badge${m.sourceType === 'shop' ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                              {m.sourceType === 'achievement' ? '成就任务' : m.sourceType === 'shop' ? '市集铸造' : '站长特授'}
                            </span>
                            {m.sourceType === 'achievement' && ruleMeta && (
                              <span style={{ fontSize: '0.7rem', color: 'var(--muted)', maxWidth: 168, lineHeight: 1.3 }}>
                                {ruleMeta.labelZh}
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          <input
                            type="number"
                            min={0}
                            className="ac-input"
                            style={{ width: 66, height: 30, minHeight: 30, padding: '0 6px' }}
                            disabled={m.sourceType !== 'shop'}
                            value={m.price}
                            onChange={e => patchMedal(m.key, { price: Number(e.target.value) })}
                          />
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          <input
                            type="number"
                            min={0}
                            className="ac-input"
                            style={{ width: 60, height: 30, minHeight: 30, padding: '0 6px' }}
                            disabled={m.sourceType !== 'shop'}
                            value={m.maxSupply}
                            onChange={e => patchMedal(m.key, { maxSupply: Number(e.target.value) })}
                          />
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <input
                              type="number"
                              min={0}
                              className="ac-input"
                              style={{ width: 64, height: 30, minHeight: 30, padding: '0 6px' }}
                              disabled={m.sourceType !== 'achievement'}
                              value={m.autoThreshold}
                              onChange={e => patchMedal(m.key, { autoThreshold: Number(e.target.value) })}
                            />
                            {m.sourceType === 'achievement' && ruleMeta && (
                              <span style={{ fontSize: '0.7rem', color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                                {ruleMeta.unitZh}
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={m.enabled}
                            onChange={e => patchMedal(m.key, { enabled: e.target.checked })}
                          />
                        </td>
                        <td style={{ padding: '8px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                          {st?.holdersCount ?? 0} / {st?.equippedCount ?? 0}
                        </td>
                        <td style={{ padding: '8px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div className="ac-actions" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                            <button
                              type="button"
                              className="ac-btn"
                              style={{ height: 30, minHeight: 30, padding: '0 9px' }}
                              onClick={() => openEditMedal(m)}
                            >
                              <SlidersIcon size={11} /> 配置
                            </button>
                            {isCustom && (
                              <button
                                type="button"
                                className="ac-btn ac-btn-danger"
                                style={{ height: 30, minHeight: 30, padding: '0 8px' }}
                                disabled={saving}
                                onClick={() => void handleDeleteCustomMedal(m)}
                              >
                                <TrashIcon size={11} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <SwissPagination
              page={safeMedalPage}
              pageSize={ADMIN_PAGE_SIZE}
              totalItems={filteredMedalsDraft.length}
              onPageChange={setMedalPage}
              language="zh"
              scrollTargetRef={medalsSectionRef}
            />

            {/* Recent Medal Grants */}
            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.9rem' }}>近期获授与铸造勋章记录</h3>
              <div className="ac-table-wrap">
                <table className="ac-table">
                  <thead>
                    <tr>
                      <th>时间</th>
                      <th>成员</th>
                      <th>勋章</th>
                      <th>来源</th>
                      <th>说明</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.recentMedalGrants || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: 18, color: 'var(--muted)' }}>
                          暂无勋章获授记录
                        </td>
                      </tr>
                    ) : (
                      (data?.recentMedalGrants || []).map(g => (
                        <tr key={g.id}>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>
                            {g.acquiredAt.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td>
                            <strong>{g.displayName}</strong>{' '}
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                              @{g.username}
                            </span>
                          </td>
                          <td>{medalNameMap.get(g.medalKey) || g.medalKey}</td>
                          <td>
                            <span className="ac-badge ac-badge-muted">{g.source}</span>
                          </td>
                          <td>{g.note || '—'}</td>
                          <td>
                            <button
                              type="button"
                              className="ac-btn ac-btn-danger"
                              onClick={() => void handleRevokeMedal(g.userId, g.medalKey)}
                            >
                              <TrashIcon size={11} /> 收回
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Dynamic Create / Edit Medal Modal */}
      <AdminModal
        open={editorOpen && Boolean(editorDraft)}
        title={editorMode === 'create' ? '新增自定义立体勋章与任务规则' : `配置勋章 · ${editorDraft?.nameZh || ''}`}
        onClose={() => !saving && setEditorOpen(false)}
        width="min(720px, 95vw)"
      >
        {editorDraft && (
          <>
            <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Live 3D Preview Strip */}
              <div className="ac-medal-preview-strip">
                <MedalEmblem
                  medalKey={editorDraft.key}
                  iconKey={editorDraft.iconKey}
                  chassis={editorDraft.chassis}
                  tier={editorDraft.tier}
                  size={56}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                    <span className="ac-badge ac-badge-muted">{editorDraft.code || 'C-01'}</span>
                    <span className="ac-badge ac-badge-accent">{getMedalTierLabel(editorDraft.tier, 'zh')}</span>
                    <span className="ac-badge ac-badge-muted">
                      {editorDraft.sourceType === 'achievement'
                        ? '成就任务'
                        : editorDraft.sourceType === 'shop'
                          ? '市集铸造'
                          : '站长特授'}
                    </span>
                  </div>
                  <strong style={{ display: 'block', fontSize: '0.96rem' }}>
                    {editorDraft.nameZh || '未命名勋章'}
                  </strong>
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 2 }}>
                    {editorDraft.descZh || '在此下方填写勋章达成说明与展示文案'}
                  </div>
                </div>
              </div>

              <div className="ac-medal-form-grid-3">
                <div className="ac-field">
                  <label>唯一标识 Key</label>
                  <input
                    className="ac-input"
                    value={editorDraft.key}
                    disabled={editorMode === 'edit'}
                    onChange={e => setEditorDraft({ ...editorDraft, key: e.target.value })}
                    placeholder="例如：m_pioneer_2026"
                  />
                </div>
                <div className="ac-field">
                  <label>展示编号 Code</label>
                  <input
                    className="ac-input"
                    value={editorDraft.code}
                    onChange={e => setEditorDraft({ ...editorDraft, code: e.target.value })}
                    placeholder="例如：M-27"
                  />
                </div>
                <div className="ac-field">
                  <label>排序权重（越小越靠前）</label>
                  <input
                    type="number"
                    min={0}
                    className="ac-input"
                    value={editorDraft.sortOrder}
                    onChange={e => setEditorDraft({ ...editorDraft, sortOrder: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="ac-medal-form-grid">
                <div className="ac-field">
                  <label>中文名称</label>
                  <input
                    className="ac-input"
                    value={editorDraft.nameZh}
                    onChange={e => setEditorDraft({ ...editorDraft, nameZh: e.target.value })}
                    placeholder="例如：创始用户 / 社区铁粉"
                  />
                </div>
                <div className="ac-field">
                  <label>英文名称</label>
                  <input
                    className="ac-input"
                    value={editorDraft.nameEn}
                    onChange={e => setEditorDraft({ ...editorDraft, nameEn: e.target.value })}
                    placeholder="例如：Founding Member"
                  />
                </div>
              </div>

              <div className="ac-medal-form-grid">
                <div className="ac-field">
                  <label>中文描述</label>
                  <input
                    className="ac-input"
                    value={editorDraft.descZh}
                    onChange={e => setEditorDraft({ ...editorDraft, descZh: e.target.value })}
                    placeholder="说明达成条件或收藏寓意"
                  />
                </div>
                <div className="ac-field">
                  <label>英文描述</label>
                  <input
                    className="ac-input"
                    value={editorDraft.descEn}
                    onChange={e => setEditorDraft({ ...editorDraft, descEn: e.target.value })}
                    placeholder="Describe unlock criteria or collectible meaning"
                  />
                </div>
              </div>

              <div className="ac-medal-form-grid">
                <div className="ac-field">
                  <label>底托建筑形态（4 款立体切面）</label>
                  <SwissSelect
                    size="sm"
                    value={editorDraft.chassis || 'octagon'}
                    onChange={v => setEditorDraft({ ...editorDraft, chassis: v as MedalChassis })}
                    ariaLabel="底托建筑形态"
                    options={MEDAL_CHASSIS_OPTIONS.map(c => ({
                      value: c.key,
                      label: `${c.labelZh} (${c.labelEn})`,
                    }))}
                  />
                </div>
                <div className="ac-field">
                  <label>图鉴归属分类</label>
                  <SwissSelect
                    size="sm"
                    value={editorDraft.category || 'community'}
                    onChange={v => setEditorDraft({ ...editorDraft, category: v })}
                    ariaLabel="图鉴归属分类"
                    options={Object.entries(MEDAL_CATEGORY_LABELS.zh)
                      .filter(([k]) => k !== 'all')
                      .map(([k, label]) => ({ value: k, label }))}
                  />
                </div>
              </div>

              <div className="ac-medal-form-grid">
                <div className="ac-field">
                  <label>金属浮雕材质档位</label>
                  <SwissSelect
                    size="sm"
                    value={editorDraft.tier}
                    onChange={v => setEditorDraft({ ...editorDraft, tier: v as MedalTier })}
                    ariaLabel="金属浮雕材质档位"
                    options={[
                      { value: 'stone', label: '石纹 · 建筑青灰浮雕' },
                      { value: 'ink', label: '墨印 · 枪灰曜石机械' },
                      { value: 'vermilion', label: '朱砂 · 朱漆钛金典藏' },
                      { value: 'gold', label: '鎏金 · 24K 切面金章' },
                    ]}
                  />
                </div>
                <div className="ac-field">
                  <label>获取方式</label>
                  <SwissSelect
                    size="sm"
                    value={editorDraft.sourceType}
                    onChange={v => {
                      const nextSource = v as MedalConfig['sourceType']
                      setEditorDraft({
                        ...editorDraft,
                        sourceType: nextSource,
                        autoRule:
                          nextSource === 'achievement'
                            ? editorDraft.autoRule || 'checkins_total'
                            : '',
                        autoThreshold:
                          nextSource === 'achievement'
                            ? Math.max(1, editorDraft.autoThreshold || 1)
                            : 0,
                      })
                    }}
                    ariaLabel="获取方式"
                    options={[
                      { value: 'achievement', label: '成就任务（满足条件自动发放）' },
                      { value: 'shop', label: '市集铸造（消耗山石铸造）' },
                      { value: 'special', label: '荣誉特授（仅站长手动颁授）' },
                    ]}
                  />
                </div>
              </div>

              {editorDraft.sourceType === 'achievement' && (
                <div className="ac-medal-form-grid">
                  <div className="ac-field">
                    <label>自动判定任务规则</label>
                    <SwissSelect
                      size="sm"
                      value={editorDraft.autoRule}
                      onChange={v => {
                        const meta = autoRuleMap.get(v)
                        setEditorDraft({
                          ...editorDraft,
                          autoRule: v,
                          autoThreshold:
                            editorMode === 'create' && meta
                              ? meta.defaultThreshold
                              : editorDraft.autoThreshold || meta?.defaultThreshold || 1,
                        })
                      }}
                      ariaLabel="自动判定任务规则"
                      options={autoRules.map(r => ({
                        value: r.key,
                        label: r.labelZh,
                      }))}
                    />
                  </div>
                  <div className="ac-field">
                    <label>
                      达成门槛值{selectedRuleMeta ? `（单位：${selectedRuleMeta.unitZh}）` : ''}
                    </label>
                    <input
                      type="number"
                      min={1}
                      className="ac-input"
                      value={editorDraft.autoThreshold}
                      onChange={e => setEditorDraft({ ...editorDraft, autoThreshold: Number(e.target.value) })}
                    />
                  </div>
                </div>
              )}

              {editorDraft.sourceType === 'shop' && (
                <div className="ac-medal-form-grid">
                  <div className="ac-field">
                    <label>铸造售价 ({symbol})</label>
                    <input
                      type="number"
                      min={0}
                      className="ac-input"
                      value={editorDraft.price}
                      onChange={e => setEditorDraft({ ...editorDraft, price: Number(e.target.value) })}
                    />
                  </div>
                  <div className="ac-field">
                    <label>全站铸造限量（0 表示不限量）</label>
                    <input
                      type="number"
                      min={0}
                      className="ac-input"
                      value={editorDraft.maxSupply}
                      onChange={e => setEditorDraft({ ...editorDraft, maxSupply: Number(e.target.value) })}
                    />
                  </div>
                </div>
              )}

              {/* Visual 3D Sculpture Icon Picker */}
              <div className="ac-field">
                <label>选择立体勋章浮雕图样（共 {MEDAL_ICON_OPTIONS.length} 款，实时匹配材质配色）</label>
                <div className="ac-medal-icon-grid" role="radiogroup" aria-label="立体勋章浮雕图样">
                  {MEDAL_ICON_OPTIONS.map(opt => {
                    const active = (editorDraft.iconKey || editorDraft.key) === opt.key
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`ac-medal-icon-btn${active ? ' is-active' : ''}`}
                        onClick={() => setEditorDraft({ ...editorDraft, iconKey: opt.key })}
                        title={`${opt.labelZh} (${opt.labelEn})`}
                      >
                        <MedalEmblem
                          medalKey={opt.key}
                          iconKey={opt.key}
                          chassis={editorDraft.chassis}
                          tier={editorDraft.tier}
                          size={38}
                        />
                        <span>{opt.labelZh}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
            <div className="ac-modal-foot">
              <button
                type="button"
                className="ac-btn"
                disabled={saving}
                onClick={() => setEditorOpen(false)}
              >
                取消
              </button>
              <button
                type="button"
                className="ac-btn ac-btn-primary"
                disabled={saving}
                onClick={() => void submitMedalEditor()}
              >
                {saving ? '保存中…' : editorMode === 'create' ? '创建并生效' : '保存勋章配置'}
              </button>
            </div>
          </>
        )}
      </AdminModal>

      {/* Manual Grant Medal Modal */}
      <AdminModal
        open={grantOpen}
        title="向社区成员颁授荣誉勋章"
        onClose={() => !granting && setGrantOpen(false)}
        width="min(480px, 94vw)"
      >
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ac-field">
            <label>目标用户名或数字 UID</label>
            <input
              className="ac-input"
              value={grantTarget}
              onChange={e => setGrantTarget(e.target.value)}
              placeholder="例如：alice 或 1001"
            />
          </div>
          <div className="ac-field">
            <label>选择颁授勋章</label>
            <SwissSelect
              size="sm"
              value={grantMedalKey}
              onChange={setGrantMedalKey}
              ariaLabel="选择勋章"
              options={medalsDraft.map(m => ({
                value: m.key,
                label: `${m.code} · ${m.nameZh} (${m.nameEn})`,
              }))}
            />
          </div>
          <div className="ac-field">
            <label>颁授寄语（选填，将写入通知）</label>
            <input
              className="ac-input"
              value={grantNote}
              onChange={e => setGrantNote(e.target.value)}
              placeholder="例如：感谢长期贡献高质量技术分享"
            />
          </div>
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" disabled={granting} onClick={() => setGrantOpen(false)}>
            取消
          </button>
          <button type="button" className="ac-btn ac-btn-primary" disabled={granting} onClick={() => void submitGrantMedal()}>
            {granting ? '颁授中…' : '确认颁授'}
          </button>
        </div>
      </AdminModal>
      {/* Manual Grant Avatar Frame Modal */}
      <AdminModal
        open={frameGrantOpen}
        title="向社区成员颁授永久头像框"
        onClose={() => !frameGranting && setFrameGrantOpen(false)}
        width="min(480px, 94vw)"
      >
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 'var(--radius-control)', background: 'var(--bg-elevated)' }}>
            <FramedAvatar frame={frameGrantKey}>
              <GuestbookAvatar seed={frameGrantTarget || 'shanse'} size={44} />
            </FramedAvatar>
            <div style={{ minWidth: 0 }}>
              <strong style={{ display: 'block', fontSize: '0.9rem' }}>
                {frameItems.find(f => f.key === frameGrantKey)?.nameZh || frameGrantKey}
              </strong>
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                {frameItems.find(f => f.key === frameGrantKey)?.animated ? '动态特效头像框 · 永久拥有' : '静态精雕头像框 · 永久拥有'}
              </span>
            </div>
          </div>
          <div className="ac-field">
            <label>目标用户名或数字 UID</label>
            <input
              className="ac-input"
              value={frameGrantTarget}
              onChange={e => setFrameGrantTarget(e.target.value)}
              placeholder="例如：alice 或 1001"
            />
          </div>
          <div className="ac-field">
            <label>选择头像框（含创世会员动态框等 50 款）</label>
            <SwissSelect
              size="sm"
              value={frameGrantKey}
              onChange={setFrameGrantKey}
              ariaLabel="选择头像框"
              options={frameItems.map(f => ({
                value: f.key,
                label: `${f.nameZh}${f.animated ? ' [动态]' : ''}${f.exclusiveRule === 'founding_member' ? ' [创始专属]' : ''}`,
              }))}
            />
          </div>
          <div className="ac-field">
            <label>赠予寄语（选填，将写入站内通知）</label>
            <input
              className="ac-input"
              value={frameGrantNote}
              onChange={e => setFrameGrantNote(e.target.value)}
              placeholder="例如：致谢创世早期共建支持"
            />
          </div>
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" disabled={frameGranting} onClick={() => setFrameGrantOpen(false)}>
            取消
          </button>
          <button type="button" className="ac-btn ac-btn-primary" disabled={frameGranting} onClick={() => void submitGrantFrame()}>
            {frameGranting ? '颁授中…' : '确认颁授头像框'}
          </button>
        </div>
      </AdminModal>

      {/* Manual Grant Identity Style Cosmetic Modal */}
      <AdminModal
        open={cosmeticGrantOpen}
        title="向社区成员颁授永久风尚装扮"
        onClose={() => !cosmeticGranting && setCosmeticGrantOpen(false)}
        width="min(480px, 94vw)"
      >
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {(() => {
            const picked = cosmeticItems.find(c => c.key === cosmeticGrantKey)
            if (!picked) return null
            return (
              <CosmeticPreviewStage
                kind={picked.kind as 'name_style' | 'card_theme' | 'seal_style' | 'floor_style'}
                itemKey={picked.key}
                sampleName={cosmeticGrantTarget.trim() || '山色旅人'}
                sampleHandle={cosmeticGrantTarget.trim().replace(/^@/, '') || 'shanse'}
                sampleSeal="山色"
              />
            )
          })()}
          <div className="ac-field">
            <label>目标用户名或数字 UID</label>
            <input
              className="ac-input"
              value={cosmeticGrantTarget}
              onChange={e => setCosmeticGrantTarget(e.target.value)}
              placeholder="例如：alice 或 1001"
            />
          </div>
          <div className="ac-field">
            <label>选择风尚装扮（昵称 / 名片 / 方印 / 楼层边线 · 共 {cosmeticItems.length} 款）</label>
            <SwissSelect
              size="sm"
              value={cosmeticGrantKey}
              onChange={setCosmeticGrantKey}
              ariaLabel="选择风尚装扮"
              options={cosmeticItems.map(c => ({
                value: c.key,
                label: `${c.kind === 'name_style' ? '[昵称]' : c.kind === 'card_theme' ? '[名片]' : c.kind === 'floor_style' ? '[边线]' : '[方印]'} ${c.nameZh}${c.animated ? ' · 动态' : ''}`,
              }))}
            />
          </div>
          <div className="ac-field">
            <label>赠予寄语（选填，将写入站内通知）</label>
            <input
              className="ac-input"
              value={cosmeticGrantNote}
              onChange={e => setCosmeticGrantNote(e.target.value)}
              placeholder="例如：感谢社区优质内容贡献"
            />
          </div>
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" disabled={cosmeticGranting} onClick={() => setCosmeticGrantOpen(false)}>
            取消
          </button>
          <button type="button" className="ac-btn ac-btn-primary" disabled={cosmeticGranting} onClick={() => void submitGrantCosmetic()}>
            {cosmeticGranting ? '颁授中…' : '确认颁授装扮'}
          </button>
        </div>
      </AdminModal>
    </div>
  )
}
