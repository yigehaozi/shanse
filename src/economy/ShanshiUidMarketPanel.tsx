import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { RoleBadge } from '../components/RoleBadge'
import { SwissDialog } from '../components/SwissDialogs'
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  RefreshIcon,
  SearchIcon,
  ShanshiCoinIcon,
  VanityDiamondIcon,
} from '../components/SwissIcons'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { UidBadge } from '../components/UidBadge'
import { GuestbookAvatar } from '../guestbook/shared'
import { getEconomyCopy, resolveEconomyError } from '../utils/i18n-economy'
import { localizeUidRuleLabel, localizeUidRuleName } from '../utils/i18n-shanshi-catalog'
import { getShanshiMarketCopy } from '../utils/i18n-shanshi-hub'
import type { Language } from '../utils/languages'
import { FramedAvatar } from './MedalBadge'
import {
  emitRewardToast,
  fetchUidMarket,
  purchaseMarketUidApi,
  subscribeEconomyChange,
  useEconomyConfig,
  type UidMarketListing,
  type UidMarketQueryParams,
  type UidMarketResponse,
} from './economyApi'

interface ShanshiUidMarketPanelProps {
  language: Language
}

const PAGE_SIZE = 24

export function ShanshiUidMarketPanel({ language }: ShanshiUidMarketPanelProps) {
  const ecoCopy = useMemo(() => getEconomyCopy(language), [language])
  const uCopy = useMemo(() => getShanshiMarketCopy(language).uids, [language])
  const { user, openAuthModal, refreshSession } = useAuth()
  const ecoCfg = useEconomyConfig()
  const symbol = ecoCfg?.currencySymbol || 'SS'

  // Multi-dimensional filters
  const [category, setCategory] = useState<string>('all')
  const [digits, setDigits] = useState<'all' | 'short' | '4' | 'long'>('all')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [noFour, setNoFour] = useState(false)
  const [priceBand, setPriceBand] = useState<'all' | 'lte400' | '401_800' | 'gt800'>('all')
  const [affordableOnly, setAffordableOnly] = useState(false)
  const [sort, setSort] = useState<'featured' | 'price_asc' | 'price_desc' | 'uid_asc' | 'digits_asc'>('featured')

  // Market & paginated items state
  const [market, setMarket] = useState<UidMarketResponse | null>(null)
  const [items, setItems] = useState<UidMarketListing[]>([])
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  // Purchase confirmation modal
  const [confirmTarget, setConfirmTarget] = useState<{
    uid: number
    label: string
    ruleKey?: string | null
    price: number
  } | null>(null)
  const [buying, setBuying] = useState(false)

  const reqSeqRef = useRef(0)

  // Debounce keyword input for smooth real-time filtering
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim())
    }, 200)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Clear affordableOnly when logged out
  useEffect(() => {
    if (!user && affordableOnly) {
      setAffordableOnly(false)
    }
  }, [user, affordableOnly])

  const queryParams = useMemo<UidMarketQueryParams>(
    () => ({
      category,
      digits,
      q: debouncedQuery,
      noFour,
      priceBand,
      affordableOnly: Boolean(user && affordableOnly),
      sort,
      limit: PAGE_SIZE,
    }),
    [category, digits, debouncedQuery, noFour, priceBand, affordableOnly, user, sort],
  )

  const loadCatalog = useCallback(
    async (offset = 0, append = false) => {
      const seq = ++reqSeqRef.current
      if (append) setLoadingMore(true)
      else setFetching(true)
      try {
        const res = await fetchUidMarket({ ...queryParams, offset })
        if (seq !== reqSeqRef.current) return
        setMarket(res)
        const nextItems = res.catalog?.items ?? res.listings ?? []
        setItems(prev => (append ? [...prev, ...nextItems] : nextItems))
      } catch (err) {
        if (seq !== reqSeqRef.current) return
        toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'load_failed'))
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false)
          setFetching(false)
          setLoadingMore(false)
        }
      }
    },
    [language, queryParams],
  )

  useEffect(() => {
    void loadCatalog(0, false)
  }, [loadCatalog, user?.id])

  useEffect(() => {
    return subscribeEconomyChange(() => {
      void loadCatalog(0, false)
    })
  }, [loadCatalog])

  const hasActiveFilters =
    category !== 'all' ||
    digits !== 'all' ||
    Boolean(debouncedQuery) ||
    noFour ||
    priceBand !== 'all' ||
    affordableOnly ||
    sort !== 'featured'

  function resetAllFilters() {
    setCategory('all')
    setDigits('all')
    setSearchInput('')
    setDebouncedQuery('')
    setNoFour(false)
    setPriceBand('all')
    setAffordableOnly(false)
    setSort('featured')
  }

  async function executeBuy() {
    if (!confirmTarget) return
    if (!user) {
      openAuthModal('login')
      return
    }
    setBuying(true)
    try {
      const res = await purchaseMarketUidApi(confirmTarget.uid)
      setConfirmTarget(null)
      emitRewardToast({
        message: uCopy.toastActivated(res.uid),
        badge: `UID ${res.uid}`,
        icon: 'uid',
      })
      await refreshSession()
      await loadCatalog(0, false)
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
      setConfirmTarget(null)
    } finally {
      setBuying(false)
    }
  }

  if (loading && !market) {
    return <div className="eco-loading">{uCopy.loading}</div>
  }

  if (!market || !market.enabled) {
    return (
      <div className="eco-panel">
        <div className="eco-empty">{uCopy.closed}</div>
      </div>
    )
  }

  const userState = market.userState
  const catalog = market.catalog
  const totalAll = catalog?.totalAll ?? market.listings.length
  const totalMatched = catalog?.total ?? items.length
  const hasMore = Boolean(catalog?.hasMore)
  const facets = catalog?.facets ?? {
    all: totalMatched,
    exact: market.listings.length,
    rules: market.selfPickRules.map(r => ({
      id: r.id,
      ruleKey: r.ruleKey,
      name: r.name,
      tierLabel: r.tierLabel,
      salePrice: r.salePrice,
      count: 0,
    })),
  }

  const priceOptions = [
    { value: 'all', label: uCopy.priceAny },
    { value: 'lte400', label: `≤ 400 ${symbol}` },
    { value: '401_800', label: `401–800 ${symbol}` },
    { value: 'gt800', label: `> 800 ${symbol}` },
  ]

  const sortOptions = [
    { value: 'featured', label: uCopy.sortFeatured },
    { value: 'price_asc', label: uCopy.sortPriceAsc },
    { value: 'price_desc', label: uCopy.sortPriceDesc },
    { value: 'uid_asc', label: uCopy.sortUidAsc },
    { value: 'digits_asc', label: uCopy.sortDigitsAsc },
  ]

  return (
    <div className="eco-hub-section">
      {/* Unified Direct Vanity UID Shelf + Multi-Dimensional Filters */}
      <section className="eco-panel">
        <div className="eco-panel-head">
          <div>
            <h3 className="eco-sub-title">
              <VanityDiamondIcon size={15} />
              <span>{uCopy.title(totalAll)}</span>
            </h3>
            <p className="eco-muted-line">{uCopy.subtitle}</p>
          </div>

          {userState && (
            <div className="eco-uid-head-status">
              <div className="eco-uid-current-pill">
                <span className="eco-muted-line">{uCopy.currentLabel}</span>
                <UidBadge
                  uid={userState.currentUid}
                  isVanity={userState.isVanityUid}
                  label={userState.uidLabel}
                  language={language}
                  size="sm"
                />
              </div>
              {userState.nextPurchaseAt && (
                <span className="eco-uid-cooldown-tag eco-num">
                  {uCopy.cooldownUntil(userState.nextPurchaseAt.slice(0, 16).replace('T', ' '))}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Filter Row 1: Vanity Pattern & Source Category Strip */}
        <div className="eco-uid-cat-strip" role="tablist" aria-label={uCopy.catAriaLabel}>
          <button
            type="button"
            role="tab"
            aria-selected={category === 'all'}
            className={`eco-uid-cat-chip${category === 'all' ? ' is-active' : ''}`}
            onClick={() => setCategory('all')}
          >
            <span>{uCopy.catAll}</span>
            <span className="eco-uid-cat-count eco-num">{facets.all.toLocaleString()}</span>
          </button>

          {(facets.exact > 0 || market.listings.length > 0) && (
            <button
              type="button"
              role="tab"
              aria-selected={category === 'exact'}
              className={`eco-uid-cat-chip is-curated${category === 'exact' ? ' is-active' : ''}`}
              onClick={() => setCategory('exact')}
            >
              <span>{uCopy.catCurated}</span>
              <span className="eco-uid-cat-count eco-num">{facets.exact.toLocaleString()}</span>
            </button>
          )}

          {facets.rules.map(rule => {
            const catKey = `rule:${rule.id}`
            const locTier = localizeUidRuleLabel(language, rule.tierLabel, rule.ruleKey)
            const locRuleName = localizeUidRuleName(language, rule.name, rule.ruleKey)
            return (
              <button
                key={rule.id}
                type="button"
                role="tab"
                aria-selected={category === catKey}
                className={`eco-uid-cat-chip${category === catKey ? ' is-active' : ''}`}
                onClick={() => setCategory(catKey)}
                title={locRuleName}
              >
                <span>{locTier}</span>
                <span className="eco-uid-cat-price eco-num">
                  {rule.salePrice} {symbol}
                </span>
                <span className="eco-uid-cat-count eco-num">{rule.count.toLocaleString()}</span>
              </button>
            )
          })}
        </div>

        {/* Filter Row 2: Search + Digit Length + Price Band + Sort + Quick Toggles (Strict 34px Same-Row Parity) */}
        <div className="eco-uid-filter-bar">
          <div className="eco-uid-search-box">
            <SearchIcon size={13} />
            <input
              type="text"
              className="eco-uid-search-input eco-num"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder={uCopy.searchPlaceholder}
              aria-label={uCopy.searchAriaLabel}
            />
            {searchInput && (
              <button
                type="button"
                className="eco-uid-search-clear"
                onClick={() => {
                  setSearchInput('')
                  setDebouncedQuery('')
                }}
                aria-label={uCopy.clearSearchAria}
              >
                <CloseIcon size={11} />
              </button>
            )}
          </div>

          <div className="eco-seg-group" role="group" aria-label={uCopy.digitsAriaLabel}>
            {(
              [
                { id: 'all', label: uCopy.digitsAll },
                { id: 'short', label: uCopy.digitsShort },
                { id: '4', label: uCopy.digits4 },
                { id: 'long', label: uCopy.digitsLong },
              ] as const
            ).map(f => (
              <button
                key={f.id}
                type="button"
                className={`eco-seg-btn${digits === f.id ? ' is-active' : ''}`}
                onClick={() => setDigits(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="eco-uid-select-wrap">
            <SwissSelect
              size="sm"
              value={priceBand}
              options={priceOptions}
              onChange={val => setPriceBand(val as typeof priceBand)}
              ariaLabel={uCopy.priceAriaLabel}
            />
          </div>

          <div className="eco-uid-select-wrap">
            <SwissSelect
              size="sm"
              value={sort}
              options={sortOptions}
              onChange={val => setSort(val as typeof sort)}
              ariaLabel={uCopy.sortAriaLabel}
            />
          </div>

          <button
            type="button"
            className={`eco-uid-toggle-btn${noFour ? ' is-active' : ''}`}
            aria-pressed={noFour}
            onClick={() => setNoFour(v => !v)}
          >
            {noFour && <CheckIcon size={11} />}
            <span>{uCopy.toggleNoFour}</span>
          </button>

          {userState && (
            <button
              type="button"
              className={`eco-uid-toggle-btn${affordableOnly ? ' is-active' : ''}`}
              aria-pressed={affordableOnly}
              onClick={() => setAffordableOnly(v => !v)}
            >
              {affordableOnly && <CheckIcon size={11} />}
              <span>{uCopy.toggleAffordable}</span>
            </button>
          )}

          {hasActiveFilters && (
            <button type="button" className="eco-btn eco-btn-sm" onClick={resetAllFilters}>
              <RefreshIcon size={12} />
              <span>{uCopy.resetBtn}</span>
            </button>
          )}
        </div>

        {/* Active Match Summary */}
        <div className="eco-uid-result-meta eco-num">
          <span>{uCopy.matchSummary(totalMatched, items.length)}</span>
          {fetching && <span className="eco-muted">{uCopy.syncing}</span>}
        </div>

        {items.length === 0 ? (
          <div className="eco-empty">
            <p style={{ margin: 0 }}>{uCopy.emptyFiltered}</p>
            {hasActiveFilters && (
              <button
                type="button"
                className="eco-btn eco-btn-sm"
                style={{ marginTop: 12 }}
                onClick={resetAllFilters}
              >
                <RefreshIcon size={12} />
                <span>{uCopy.clearAllFiltersBtn}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className={`eco-uid-grid${fetching ? ' is-refreshing' : ''}`}>
              {items.map((item: UidMarketListing) => {
                const isCurated = item.source === 'exact_listing'
                const locLabel = localizeUidRuleLabel(language, item.label, item.ruleKey)
                const locNote = item.note ? localizeUidRuleName(language, item.note, item.ruleKey) : ''
                return (
                  <article key={item.id} className={`eco-uid-card${isCurated ? ' is-curated' : ''}`}>
                    <div className="eco-uid-card-head">
                      <div className="eco-uid-specimen-id">
                        <span className="eco-uid-specimen-ico" aria-hidden="true">
                          <VanityDiamondIcon size={14} />
                        </span>
                        <strong className="eco-uid-specimen-num eco-num">{item.uid}</strong>
                        <span className="eco-uid-specimen-tier">{locLabel}</span>
                      </div>
                      <div className="eco-uid-card-badges">
                        <span className={`eco-uid-src-pill${isCurated ? ' is-curated' : ''}`}>
                          {isCurated ? uCopy.badgeCurated : uCopy.badgeRule}
                        </span>
                        <span className="eco-kind-tag eco-num">{item.digits}D</span>
                      </div>
                    </div>

                    <div className="eco-uid-card-stage">
                      <div className="eco-uid-stage-head">{uCopy.previewHeading}</div>
                      <div className="eco-uid-live-ident">
                        <span className="eco-uid-live-ava">
                          <FramedAvatar frame={user?.avatarFrame}>
                            <GuestbookAvatar
                              seed={user?.id || 'shanse'}
                              avatarUrl={user?.avatarUrl}
                              size={30}
                            />
                          </FramedAvatar>
                        </span>
                        <div className="eco-uid-live-meta">
                          <div className="eco-uid-live-row">
                            <strong className="eco-uid-live-name">
                              {user?.displayName || user?.username || 'Shanse'}
                            </strong>
                            {user?.role ? <RoleBadge role={user.role} language={language} compact /> : null}
                            <UidBadge
                              uid={item.uid}
                              isVanity
                              label={locLabel}
                              language={language}
                              showLabel={false}
                              size="sm"
                            />
                          </div>
                          <div className="eco-uid-live-sub eco-num">
                            <span>@{user?.username || 'member'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="eco-uid-live-url">/u/{item.uid}</span>
                          </div>
                        </div>
                      </div>
                      {locNote && (
                        <p className="eco-uid-card-note" title={locNote}>
                          {locNote}
                        </p>
                      )}
                    </div>

                    <div className="eco-uid-card-foot">
                      <strong className="eco-price-tag eco-num">
                        <ShanshiCoinIcon size={13} />
                        <span>
                          {item.price.toLocaleString()} {symbol}
                        </span>
                      </strong>
                      <button
                        type="button"
                        className="eco-btn eco-btn-sm eco-btn-accent"
                        onClick={() => {
                          if (!user) {
                            openAuthModal('login')
                            return
                          }
                          setConfirmTarget({
                            uid: item.uid,
                            label: locLabel,
                            ruleKey: item.ruleKey,
                            price: item.price,
                          })
                        }}
                      >
                        {uCopy.purchaseBtn}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>

            {hasMore && (
              <div className="eco-load-more">
                <button
                  type="button"
                  className="eco-btn"
                  disabled={loadingMore}
                  onClick={() => void loadCatalog(items.length, true)}
                >
                  {loadingMore
                    ? uCopy.loadingMore
                    : uCopy.loadMoreBtn(items.length, totalMatched)}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <SwissDialog
        open={Boolean(confirmTarget)}
        title={uCopy.confirmTitle}
        className="eco-confirm-dialog"
        onClose={() => !buying && setConfirmTarget(null)}
      >
        {confirmTarget && (
          <div className="auth-dialog-body eco-confirm-uid-box">
            <div className="eco-confirm-uid-diff">
              <div className="eco-confirm-uid-col">
                <span className="eco-confirm-uid-label">{uCopy.confirmCurrentUid}</span>
                <div>
                  <UidBadge
                    uid={userState?.currentUid}
                    isVanity={userState?.isVanityUid}
                    language={language}
                  />
                </div>
              </div>
              <span className="eco-confirm-arrow" aria-hidden="true">
                <ArrowRightIcon size={14} />
              </span>
              <div className="eco-confirm-uid-col is-target">
                <span className="eco-confirm-uid-label">{uCopy.confirmNewUid}</span>
                <div>
                  <UidBadge uid={confirmTarget.uid} isVanity label={confirmTarget.label} language={language} showLabel />
                </div>
              </div>
            </div>
            <div className="eco-confirm-live-preview">
              <span className="eco-uid-preview-caption">{uCopy.confirmPreviewCaption}</span>
              <div className="eco-uid-live-ident">
                <span className="eco-uid-live-ava">
                  <FramedAvatar frame={user?.avatarFrame}>
                    <GuestbookAvatar seed={user?.id || 'shanse'} avatarUrl={user?.avatarUrl} size={32} />
                  </FramedAvatar>
                </span>
                <div className="eco-uid-live-meta">
                  <div className="eco-uid-live-row">
                    <strong className="eco-uid-live-name">
                      {user?.displayName || user?.username || 'Shanse'}
                    </strong>
                    {user?.role ? <RoleBadge role={user.role} language={language} compact /> : null}
                    <UidBadge
                      uid={confirmTarget.uid}
                      isVanity
                      label={confirmTarget.label}
                      language={language}
                      size="sm"
                    />
                  </div>
                  <div className="eco-uid-live-sub eco-num">
                    <span>@{user?.username || 'member'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="eco-uid-live-url">/u/{confirmTarget.uid}</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="eco-confirm-cost-row">
              <span>{uCopy.confirmCostLabel}</span>
              <strong className="eco-num eco-neg">
                −{confirmTarget.price.toLocaleString()} {symbol}
              </strong>
            </div>
            <p className="eco-muted-line eco-dialog-desc">{uCopy.confirmDesc}</p>
            <div className="eco-dialog-actions">
              <button
                type="button"
                className="eco-btn"
                disabled={buying}
                onClick={() => setConfirmTarget(null)}
              >
                {ecoCopy.cancel}
              </button>
              <button
                type="button"
                className="eco-btn eco-btn-accent"
                disabled={buying}
                onClick={() => void executeBuy()}
              >
                <ShanshiCoinIcon size={13} />
                <span>{buying ? uCopy.switching : uCopy.confirmPurchaseBtn}</span>
              </button>
            </div>
          </div>
        )}
      </SwissDialog>
    </div>
  )
}
