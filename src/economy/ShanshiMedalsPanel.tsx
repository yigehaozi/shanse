import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import {
  ArrowUpRightIcon,
  CheckIcon,
  CloseIcon,
  MedalRibbonIcon,
  RefreshIcon,
  SearchIcon,
  ShanshiCoinIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { Link } from '../router'
import { resolveEconomyError } from '../utils/i18n-economy'
import { getOnboardingCopy } from '../utils/i18n-onboarding'
import {
  MEDAL_CATEGORY_LABELS,
  MEDALS_FILTER_UI,
  type MedalCategoryKey,
} from '../utils/i18n-medals-catalog'
import { localizeMedal } from '../utils/i18n-shanshi-catalog'
import { getShanshiMarketCopy } from '../utils/i18n-shanshi-hub'
import { getCosmeticsUiCopy } from '../utils/i18n-cosmetics'
import type { Language } from '../utils/languages'
import { getMedalTierLabel, MedalEmblem } from './MedalBadge'
import {
  checkAchievementMedalsApi,
  emitEconomyToast,
  emitRewardToast,
  equipMedalsApi,
  fetchMedalsCatalog,
  purchaseMedalApi,
  subscribeEconomyChange,
  useEconomyConfig,
  type MedalCatalogItem,
  type MedalsCatalogResponse,
} from './economyApi'

const CATEGORY_ORDER: MedalCategoryKey[] = [
  'all',
  'founding',
  'checkin',
  'creation',
  'community',
  'reputation',
  'economy',
  'arcade',
  'collection',
  'shop',
  'honor',
]

interface ShanshiMedalsPanelProps {
  language: Language
}

const MEDALS_PAGE_SIZE = 18

export function ShanshiMedalsPanel({ language }: ShanshiMedalsPanelProps) {
  const mCopy = useMemo(() => getShanshiMarketCopy(language).medals, [language])
  const onbCopy = useMemo(() => getOnboardingCopy(language), [language])
  const filterUi = useMemo(() => MEDALS_FILTER_UI[language] || MEDALS_FILTER_UI.en, [language])
  const catLabels = useMemo(
    () => MEDAL_CATEGORY_LABELS[language] || MEDAL_CATEGORY_LABELS.en,
    [language],
  )
  const { user, openAuthModal, refreshSession } = useAuth()
  const ecoCfg = useEconomyConfig()
  const symbol = ecoCfg?.currencySymbol || 'SS'

  const [data, setData] = useState<MedalsCatalogResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<
    'all' | 'achievement' | 'shop' | 'special' | 'claimable' | 'owned'
  >('all')
  const [category, setCategory] = useState<MedalCategoryKey>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [medalLimit, setMedalLimit] = useState(MEDALS_PAGE_SIZE)
  const [busyKey, setBusyKey] = useState('')

  useEffect(() => {
    setMedalLimit(MEDALS_PAGE_SIZE)
  }, [filter, category, searchQuery])

  const load = useCallback(async () => {
    try {
      const res = await fetchMedalsCatalog()
      setData(res)
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'load_failed'))
    } finally {
      setLoading(false)
    }
  }, [language])

  useEffect(() => {
    void load()
    return subscribeEconomyChange(() => void load())
  }, [load, user?.id])

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 }
    for (const m of data?.medals || []) {
      counts.all += 1
      const c = m.category || (m.sourceType === 'shop' ? 'shop' : m.sourceType === 'special' ? 'honor' : 'community')
      counts[c] = (counts[c] || 0) + 1
    }
    return counts
  }, [data])

  const filtered = useMemo(() => {
    const list = data?.medals || []
    const q = searchQuery.trim().toLowerCase()
    return list.filter(m => {
      if (filter === 'owned' && !m.owned) return false
      if (filter === 'claimable' && !m.canClaimAchievement) return false
      if (
        (filter === 'achievement' || filter === 'shop' || filter === 'special') &&
        m.sourceType !== filter
      ) {
        return false
      }
      if (category !== 'all') {
        const mCat = m.category || (m.sourceType === 'shop' ? 'shop' : m.sourceType === 'special' ? 'honor' : 'community')
        if (mCat !== category) return false
      }
      if (q) {
        const loc = localizeMedal(language, m)
        const hay = `${m.code} ${m.key} ${m.nameZh} ${m.nameEn} ${loc.name} ${loc.desc}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [data, filter, category, searchQuery, language])

  const pagedMedals = useMemo(
    () => filtered.slice(0, medalLimit),
    [filtered, medalLimit],
  )
  const hasMoreMedals = pagedMedals.length < filtered.length

  const equippedList = useMemo(() => {
    const map = new Map((data?.medals || []).map(m => [m.key, m]))
    return (data?.equippedKeys || []).map(k => map.get(k)).filter(Boolean) as MedalCatalogItem[]
  }, [data])

  const claimableCount = useMemo(
    () => (data?.medals || []).filter(m => m.canClaimAchievement).length,
    [data],
  )

  async function handleCheckAchievements() {
    if (!user) {
      openAuthModal('login')
      return
    }
    setBusyKey('check')
    try {
      const res = await checkAchievementMedalsApi()
      setData(res.catalog)
      if (res.newlyGranted.length > 0) {
        const names = res.newlyGranted.map(m => localizeMedal(language, m).name).join(', ')
        const firstMedal = localizeMedal(language, res.newlyGranted[0]).name
        emitRewardToast({
          message: mCopy.toastUnlocked(names),
          badge: res.newlyGranted.length === 1 ? firstMedal : `+${res.newlyGranted.length}`,
          icon: 'medal',
        })
        await refreshSession()
      } else {
        emitEconomyToast(mCopy.toastNoNew, 'neutral')
      }
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusyKey('')
    }
  }

  async function handleBuy(medal: MedalCatalogItem) {
    if (!user) {
      openAuthModal('login')
      return
    }
    setBusyKey(`buy:${medal.key}`)
    try {
      const res = await purchaseMedalApi(medal.key)
      setData(res.catalog)
      const loc = localizeMedal(language, medal)
      emitRewardToast({
        message: mCopy.toastForged(loc.name),
        badge: loc.name,
        icon: 'medal',
      })
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusyKey('')
    }
  }

  const maxSlots = Math.max(3, Math.min(5, data?.maxEquippedSlots || 3))
  const cosCopy = getCosmeticsUiCopy(language)

  async function handleToggleEquip(medal: MedalCatalogItem) {
    if (!user || !data) return
    const cur = [...data.equippedKeys]
    let next: string[]
    if (cur.includes(medal.key)) {
      next = cur.filter(k => k !== medal.key)
    } else if (cur.length >= maxSlots) {
      next = [...cur.slice(1), medal.key]
    } else {
      next = [...cur, medal.key]
    }
    setBusyKey(`equip:${medal.key}`)
    try {
      const res = await equipMedalsApi(next)
      setData(res.catalog)
      const loc = localizeMedal(language, medal)
      emitEconomyToast(
        cur.includes(medal.key) ? mCopy.toastUnequipped(loc.name) : mCopy.toastEquipped(loc.name),
        'neutral',
      )
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusyKey('')
    }
  }

  if (loading && !data) {
    return <div className="eco-loading">{mCopy.loading}</div>
  }

  const totalCount = data?.medals.length || 0
  const ownedCount = data?.ownedCount || 0

  return (
    <div className="eco-hub-section">
      {/* Equipped Dynamic-Slot Preview Bar (3 -> 5 slots) */}
      <section className="eco-panel eco-medal-showcase">
        <div className="eco-panel-head">
          <div>
            <h3 className="eco-sub-title">
              <MedalRibbonIcon size={15} />
              <span>
                {mCopy.showcaseTitle(equippedList.length, ownedCount, totalCount)}
                {maxSlots > 3 ? ` · ${cosCopy.medalSlotLabel(equippedList.length, maxSlots)}` : ''}
              </span>
            </h3>
          </div>
          <div className="eco-btn-row">
            {user && maxSlots < 5 && (
              <Link to="/shanshi?tab=shop&filter=privilege" className="eco-btn eco-btn-sm">
                <span>{cosCopy.medalSlotUpgradeLink}</span>
                <ArrowUpRightIcon size={11} />
              </Link>
            )}
            <button
              type="button"
              className="eco-btn eco-btn-sm eco-btn-accent"
              disabled={busyKey === 'check'}
              onClick={() => void handleCheckAchievements()}
            >
              <RefreshIcon size={12} />
              <span>
                {claimableCount > 0 ? `${mCopy.syncBtn} (${claimableCount})` : mCopy.syncBtn}
              </span>
            </button>
          </div>
        </div>

        <div className={`eco-equip-slots has-${maxSlots}-slots`}>
          {Array.from({ length: maxSlots }, (_, idx) => idx).map(idx => {
            const m = equippedList[idx]
            const loc = m ? localizeMedal(language, m) : null
            return (
              <div key={idx} className={`eco-equip-slot${m ? ' is-filled' : ''}`}>
                <span className="eco-equip-slot-idx eco-num">0{idx + 1}</span>
                {m && loc ? (
                  <>
                    <MedalEmblem
                      medalKey={m.key}
                      iconKey={m.iconKey}
                      chassis={m.chassis}
                      tier={m.tier}
                      size={38}
                    />
                    <div className="eco-equip-slot-meta">
                      <strong>{loc.name}</strong>
                      <span className="eco-num">{m.code}</span>
                    </div>
                    <button
                      type="button"
                      className="eco-btn eco-btn-sm eco-equip-slot-remove"
                      disabled={busyKey === `equip:${m.key}`}
                      aria-label={mCopy.removeSlotBtn}
                      title={mCopy.removeSlotBtn}
                      onClick={() => void handleToggleEquip(m)}
                    >
                      <span className="eco-equip-slot-remove-lbl">{mCopy.removeSlotBtn}</span>
                      <CloseIcon size={10} className="eco-equip-slot-remove-ico" />
                    </button>
                  </>
                ) : (
                  <span className="eco-muted-line">{mCopy.emptySlot}</span>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* Primary Filter & Search Toolbar (Strict 34px Equal Height) */}
      <div className="eco-hub-toolbar eco-hub-toolbar-search">
        <div className="eco-seg-group" role="tablist">
          {(
            [
              { id: 'all', label: mCopy.filterAll(totalCount) },
              { id: 'achievement', label: mCopy.filterAchievement },
              { id: 'shop', label: mCopy.filterShop },
              { id: 'special', label: mCopy.filterSpecial },
              ...(claimableCount > 0
                ? [{ id: 'claimable' as const, label: filterUi.filterClaimable(claimableCount) }]
                : []),
              ...(user ? [{ id: 'owned' as const, label: mCopy.filterOwned(ownedCount) }] : []),
            ] as Array<{
              id: 'all' | 'achievement' | 'shop' | 'special' | 'claimable' | 'owned'
              label: string
            }>
          ).map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              className={`eco-seg-btn${filter === item.id ? ' is-active' : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="eco-hub-search-wrap">
          <div className="eco-hub-search">
            <SearchIcon size={13} className="eco-hub-search-ico" />
            <input
              type="text"
              role="searchbox"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={filterUi.searchPlaceholder}
              aria-label={filterUi.searchPlaceholder}
              className="eco-hub-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                className="eco-hub-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label={filterUi.clearFilters}
              >
                <CloseIcon size={11} />
              </button>
            )}
          </div>
          <span className="eco-hub-count-pill eco-num">
            {filterUi.resultCount(filtered.length, totalCount)}
          </span>
        </div>
      </div>

      {/* Category Horizontal Strip (overflow-y: hidden, equal 28px pills) */}
      <div className="eco-cat-strip" role="tablist" aria-label={catLabels.all}>
        {CATEGORY_ORDER.filter(c => c === 'all' || (categoryCounts[c] || 0) > 0).map(catKey => (
          <button
            key={catKey}
            type="button"
            role="tab"
            aria-selected={category === catKey}
            className={`eco-cat-pill${category === catKey ? ' is-active' : ''}`}
            onClick={() => setCategory(catKey)}
          >
            <span>{catLabels[catKey]}</span>
            <span className="eco-cat-pill-num eco-num">{categoryCounts[catKey] || 0}</span>
          </button>
        ))}
      </div>

      {/* Sculpted 3D Swiss Medallions Grid */}
      {filtered.length === 0 ? (
        <div className="eco-panel eco-empty">
          <p>{filterUi.emptyMatch}</p>
          <button
            type="button"
            className="eco-btn eco-btn-sm"
            style={{ marginTop: 10 }}
            onClick={() => {
              setFilter('all')
              setCategory('all')
              setSearchQuery('')
            }}
          >
            {filterUi.clearFilters}
          </button>
        </div>
      ) : (
        <>
        <div className="eco-medal-grid">
          {pagedMedals.map(medal => {
            const loc = localizeMedal(language, medal)
            const tierLabel = getMedalTierLabel(medal.tier, language)
            const isRankRule = medal.ruleOperator === 'lte'
            const curVal = Number(medal.currentValue || 0)
            const rankQualified = isRankRule && curVal > 0 && curVal <= medal.autoThreshold
            const rankMissed = isRankRule && curVal > medal.autoThreshold
            const pct =
              medal.autoThreshold > 0
                ? Math.min(100, Math.round((medal.progress / medal.autoThreshold) * 100))
                : 0

            return (
              <article
                key={medal.key}
                className={`eco-medal-card is-tier-${medal.tier}${medal.owned ? ' is-owned' : ''}${medal.equipped ? ' is-equipped' : ''}${medal.canClaimAchievement ? ' is-claimable' : ''}`}
              >
                <div className="eco-medal-card-head">
                  <MedalEmblem
                    medalKey={medal.key}
                    iconKey={medal.iconKey}
                    chassis={medal.chassis}
                    tier={medal.tier}
                    size={60}
                    locked={!medal.owned}
                  />
                  <div className="eco-medal-card-titles">
                    <div className="eco-medal-card-meta-row">
                      <span className="eco-medal-code eco-num">{medal.code}</span>
                      <span className={`eco-medal-tier-tag is-tier-${medal.tier}`}>
                        {tierLabel}
                      </span>
                      {medal.owned && (
                        <span className="eco-owned-pill">
                          <CheckIcon size={10} />
                          <span>{medal.equipped ? mCopy.badgeEquipped : mCopy.badgeOwned}</span>
                        </span>
                      )}
                    </div>
                    <h4 className="eco-medal-name">{loc.name}</h4>
                    {loc.subName && <div className="eco-medal-sub">{loc.subName}</div>}
                  </div>
                </div>

                <p className="eco-medal-desc">{loc.desc}</p>

                {/* Progress / Rank / Supply bar */}
                {medal.sourceType === 'achievement' && medal.autoThreshold > 0 && !medal.owned && (
                  isRankRule ? (
                    <div
                      className={`eco-medal-rank-bar eco-num${rankQualified ? ' is-qualified' : rankMissed ? ' is-missed' : ''}`}
                    >
                      <span>
                        {rankQualified
                          ? mCopy.rankQualified(curVal, medal.autoThreshold)
                          : rankMissed
                            ? mCopy.rankMissed(curVal, medal.autoThreshold)
                            : mCopy.rankExclusive(medal.autoThreshold)}
                      </span>
                    </div>
                  ) : (
                    <div className="eco-medal-progress">
                      <div className="eco-cap-bar">
                        <div className="eco-cap-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="eco-num eco-muted-line">
                        {medal.progress} / {medal.autoThreshold}
                      </span>
                    </div>
                  )
                )}

                {medal.sourceType === 'shop' && (
                  <div className="eco-medal-supply eco-num">
                    <span>
                      {medal.maxSupply > 0
                        ? mCopy.supplyLimited(medal.mintedCount, medal.maxSupply)
                        : mCopy.supplyOpen(medal.mintedCount)}
                    </span>
                    <strong className="eco-price-tag">
                      <ShanshiCoinIcon size={12} />
                      <span>
                        {medal.price} {symbol}
                      </span>
                    </strong>
                  </div>
                )}

                <div className="eco-medal-card-foot">
                  <span className="eco-medal-holders eco-num">
                    {mCopy.mintedHolders(medal.mintedCount)}
                  </span>
                  {medal.owned ? (
                    <button
                      type="button"
                      className={`eco-btn eco-btn-sm${medal.equipped ? '' : ' eco-btn-accent'}`}
                      disabled={busyKey === `equip:${medal.key}`}
                      onClick={() => void handleToggleEquip(medal)}
                    >
                      {medal.equipped ? mCopy.unequipBtn : mCopy.equipBtn}
                    </button>
                  ) : medal.sourceType === 'shop' ? (
                    <button
                      type="button"
                      className="eco-btn eco-btn-sm eco-btn-accent"
                      disabled={medal.soldOut || busyKey === `buy:${medal.key}`}
                      onClick={() => void handleBuy(medal)}
                    >
                      <ShanshiCoinIcon size={12} />
                      <span>
                        {medal.soldOut ? mCopy.soldOutBtn : mCopy.forgeBtn(medal.price, symbol)}
                      </span>
                    </button>
                  ) : medal.canClaimAchievement ? (
                    <button
                      type="button"
                      className="eco-btn eco-btn-sm eco-btn-accent"
                      disabled={busyKey === 'check'}
                      onClick={() => void handleCheckAchievements()}
                    >
                      <CheckIcon size={12} />
                      <span>{mCopy.claimBtn}</span>
                    </button>
                  ) : medal.autoRule === 'onboarding_completed' ? (
                    <Link to="/shanshi?tab=quests" className="eco-btn eco-btn-sm eco-btn-accent">
                      <span>{onbCopy.exclusiveGotoBtn}</span>
                      <ArrowUpRightIcon size={11} />
                    </Link>
                  ) : (
                    <span className="eco-muted-line">
                      {medal.sourceType === 'special'
                        ? mCopy.hintSpecial
                        : isRankRule
                          ? mCopy.hintRankClosed(medal.autoThreshold)
                          : mCopy.hintActivity}
                    </span>
                  )}
                </div>
              </article>
            )
          })}
        </div>
        {hasMoreMedals && (
          <div className="eco-load-more">
            <button
              type="button"
              className="eco-btn"
              onClick={() => setMedalLimit(n => n + MEDALS_PAGE_SIZE)}
            >
              {mCopy.loadMoreBtn(pagedMedals.length, filtered.length)}
            </button>
          </div>
        )}
        </>
      )}
    </div>
  )
}
