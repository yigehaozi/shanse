import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../router'
import {
  ArrowUpRightIcon,
  CheckIcon,
  CouponTagIcon,
  CritBoltIcon,
  DewBoostIcon,
  DownloadIcon,
  FreezeShieldIcon,
  InkBoostIcon,
  LedgerIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
} from '../components/SwissIcons'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import type { Language } from '../utils/languages'
import {
  formatCurrencyName,
  formatLevelTitle,
  getEconomyCopy,
  getShanshiHubCopy,
  resolveEconomyError,
} from '../utils/i18n-economy'
import { computeHoursRemaining, getUtilityItemsCopy } from '../utils/i18n-utility-items'
import { CoinLevelBadge } from './CoinLevelBadge'
import {
  emitRewardToast,
  fetchEconomyLedger,
  fetchEconomySummary,
  getLedgerExportUrl,
  performDailyCheckinApi,
  performMakeupCheckinApi,
  subscribeEconomyChange,
  upgradeCoinLevelApi,
  type CoinLedgerItem,
  type EconomySummary,
} from './economyApi'
import './economy.css'

interface EconomyWalletTabProps {
  lang: Language
  onBalanceUpdated?: () => void
  embeddedInAccount?: boolean
}

export function EconomyWalletTab({
  lang,
  onBalanceUpdated,
  embeddedInAccount = false,
}: EconomyWalletTabProps) {
  const copy = useMemo(() => getEconomyCopy(lang), [lang])
  const hubCopy = useMemo(() => getShanshiHubCopy(lang), [lang])
  const utilCopy = useMemo(() => getUtilityItemsCopy(lang), [lang])
  const [useLevelVoucher, setUseLevelVoucher] = useState(false)
  const levelVoucherInitRef = useRef(false)

  const [summary, setSummary] = useState<EconomySummary | null>(null)
  const [loadingSummary, setLoadingSummary] = useState(true)
  const [summaryError, setSummaryError] = useState('')

  const [period, setPeriod] = useState<'month' | '30d' | 'all'>('month')
  const [flow, setFlow] = useState<'all' | 'in' | 'out'>('all')
  const [category, setCategory] = useState<string>('all')
  const [ledgerItems, setLedgerItems] = useState<CoinLedgerItem[]>([])
  const [ledgerStats, setLedgerStats] = useState<{ income: number; expense: number; net: number; count: number }>({
    income: 0,
    expense: 0,
    net: 0,
    count: 0,
  })
  const [hasMore, setHasMore] = useState(false)
  const [loadingLedger, setLoadingLedger] = useState(false)

  const [busyAction, setBusyAction] = useState('')
  const [showLadder, setShowLadder] = useState(false)
  const ladderWrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!showLadder) return
    const wrap = ladderWrapRef.current
    if (!wrap) return
    const currentRow = wrap.querySelector<HTMLElement>('tr.is-current-row')
    if (!currentRow) return
    const targetTop = Math.max(0, currentRow.offsetTop - Math.round(wrap.clientHeight / 2) + Math.round(currentRow.clientHeight / 2))
    wrap.scrollTop = targetTop
  }, [showLadder, summary?.levelState.level])

  const loadSummary = useCallback(async () => {
    try {
      const data = await fetchEconomySummary()
      setSummary(data)
      setSummaryError('')
    } catch (err: unknown) {
      setSummaryError(resolveEconomyError(lang, err instanceof Error ? err.message : 'load_failed'))
    } finally {
      setLoadingSummary(false)
    }
  }, [lang])

  const loadLedger = useCallback(
    async (offset = 0, append = false) => {
      setLoadingLedger(true)
      try {
        const res = await fetchEconomyLedger({ period, flow, category, lang, limit: 20, offset })
        setLedgerItems(prev => (append ? [...prev, ...res.items] : res.items))
        setLedgerStats(res.summary)
        setHasMore(res.hasMore)
      } catch {
        /* non-fatal */
      } finally {
        setLoadingLedger(false)
      }
    },
    [period, flow, category, lang],
  )

  useEffect(() => {
    void loadSummary()
    return subscribeEconomyChange(() => {
      void loadSummary()
    })
  }, [loadSummary])

  useEffect(() => {
    void loadLedger(0, false)
  }, [loadLedger])

  async function runAction(key: string, fn: () => Promise<void>) {
    if (busyAction) return
    setBusyAction(key)
    try {
      await fn()
      onBalanceUpdated?.()
      await loadLedger(0, false)
    } catch (err: unknown) {
      const code = err instanceof Error ? err.message : 'action_failed'
      toast.error(resolveEconomyError(lang, code))
    } finally {
      setBusyAction('')
    }
  }

  if (loadingSummary && !summary) {
    return <div className="eco-loading">{copy.saving}</div>
  }

  if (summaryError || !summary) {
    return (
      <section className="eco-panel">
        <div className="eco-empty">
          <p style={{ margin: 0 }}>{summaryError || copy.walletLoadFailed}</p>
          <button
            type="button"
            className="eco-btn eco-btn-sm eco-btn-accent"
            style={{ marginTop: 12 }}
            onClick={() => {
              setLoadingSummary(true)
              void loadSummary()
            }}
          >
            {copy.retry}
          </button>
        </div>
      </section>
    )
  }

  const cfg = summary.config
  const symbol = cfg.currencySymbol || 'SS'
  const currencyName = formatCurrencyName(lang, cfg)
  const lv = summary.levelState
  const nextTitle = lv.next ? formatLevelTitle(lang, lv.next) : ''
  const makeupVoucherCount = Number(summary.checkin.makeupVoucherCount || 0)
  const boostRemaining = Number(summary.checkin.boostRemaining || 0)
  const critCharges = Number(summary.checkin.critCharges || 0)
  const streakFreezeCharges = Number(summary.checkin.streakFreezeCharges || 0)
  const inkBoostActive = Boolean(summary.activeBuffs?.interactBoostActive)
  const inkBoostHours = computeHoursRemaining(summary.activeBuffs?.interactBoostUntil)
  const levelVoucherCount = Number(summary.benefits.levelDiscountVoucherCount || summary.inventory?.level_discount_card || 0)
  const baseUpgradeCost = Number(lv.next?.upgradeCost || 0)
  const discountedUpgradeCost = Number(
    lv.discountedUpgradeCost ?? (baseUpgradeCost > 0 ? Math.max(1, Math.round(baseUpgradeCost * 0.85)) : 0),
  )
  const levelVoucherSaved = Math.max(0, baseUpgradeCost - discountedUpgradeCost)
  const effectiveUseLevelVoucher = levelVoucherCount > 0 && baseUpgradeCost > 0 && useLevelVoucher
  const displayedUpgradeCost = effectiveUseLevelVoucher ? discountedUpgradeCost : baseUpgradeCost
  const canUpgradeEffective = effectiveUseLevelVoucher
    ? Boolean(lv.canUpgradeWithVoucher ?? (lv.eligibleForNext && summary.balance >= discountedUpgradeCost))
    : lv.canUpgradeNow

  if (!levelVoucherInitRef.current && levelVoucherCount > 0 && baseUpgradeCost > 0) {
    levelVoucherInitRef.current = true
    if (levelVoucherSaved >= 90) {
      setUseLevelVoucher(true)
    }
  }

  const categoryOptions = [
    { value: 'all', label: copy.ledgerCatAll },
    { value: 'checkin_bonus', label: copy.ledgerCatCheckin },
    { value: 'content_interact', label: copy.ledgerCatContent },
    { value: 'tip_bounty', label: copy.ledgerCatTipBounty },
    { value: 'resource_unlock', label: copy.ledgerCatUnlock },
    { value: 'upgrade_item', label: copy.ledgerCatUpgrade },
    { value: 'market_shop', label: hubCopy.catMarketShop },
    { value: 'medals', label: hubCopy.catMedals },
    { value: 'uid_market', label: hubCopy.catUidMarket },
    { value: 'arcade_game', label: hubCopy.catArcade },
    { value: 'governance_adjust', label: copy.ledgerCatGov },
  ]

  return (
    <div className="eco-wallet">
      {/* 1. Hero Asset & Monthly Balance Summary */}
      <section className="eco-panel eco-hero-panel">
        {!embeddedInAccount && (
          <div className="eco-panel-head">
            <h2 className="eco-panel-title">
              <ShanshiCoinIcon size={17} />
              <span>{copy.walletTitle}</span>
            </h2>
          </div>
        )}

        <div className="eco-kpi-grid">
          <div className="eco-kpi-card is-primary">
            <span className="eco-kpi-label">{copy.balanceLabel}</span>
            <strong className="eco-kpi-val eco-num">
              {summary.balance.toLocaleString()}
              <span className="eco-kpi-sym">{symbol}</span>
            </strong>
          </div>
          <div className="eco-kpi-card">
            <span className="eco-kpi-label">{copy.earnedTotalLabel}</span>
            <strong className="eco-kpi-val eco-num">
              {summary.earnedTotal.toLocaleString()}
              <span className="eco-kpi-sym">{symbol}</span>
            </strong>
          </div>
          <div className="eco-kpi-card">
            <span className="eco-kpi-label">{copy.spentTotalLabel}</span>
            <strong className="eco-kpi-val eco-num">
              {summary.spentTotal.toLocaleString()}
              <span className="eco-kpi-sym">{symbol}</span>
            </strong>
          </div>
          <div className="eco-kpi-card">
            <span className="eco-kpi-label">
              {copy.dailyCapLabel} ({summary.dailyCap.used}/{summary.dailyCap.limit})
            </span>
            {inkBoostActive && (
              <span className="eco-inline-boost-pill is-ink eco-num" style={{ marginTop: 4 }}>
                <InkBoostIcon size={11} />
                <span>{utilCopy.buffInkActive(inkBoostHours)}</span>
              </span>
            )}
            <div className="eco-cap-bar">
              <div
                className="eco-cap-fill"
                style={{
                  width: `${Math.min(100, Math.round((summary.dailyCap.used / Math.max(1, summary.dailyCap.limit)) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="eco-month-strip">
          <div className="eco-month-item">
            <span>{copy.monthIncomeLabel}</span>
            <strong className="eco-num eco-pos">+{summary.monthStats.income.toLocaleString()}</strong>
          </div>
          <div className="eco-month-item">
            <span>{copy.monthExpenseLabel}</span>
            <strong className="eco-num eco-neg">-{summary.monthStats.expense.toLocaleString()}</strong>
          </div>
          <div className="eco-month-item">
            <span>{copy.monthNetLabel}</span>
            <strong className={`eco-num ${summary.monthStats.net >= 0 ? 'eco-pos' : 'eco-neg'}`}>
              {summary.monthStats.net >= 0 ? `+${summary.monthStats.net.toLocaleString()}` : summary.monthStats.net.toLocaleString()}{' '}
              {symbol}
            </strong>
          </div>
        </div>
      </section>

      {/* 2. Active Spend-to-Ascend Level Progress */}
      <section className="eco-panel eco-level-panel">
        <div className="eco-panel-head">
          <div>
            <div className="eco-level-heading">
              <CoinLevelBadge level={lv.level} levelInfo={lv.current} lang={lang} showTitle />
              <span className="eco-muted-line">
                {copy.levelPerksSummary(lv.effectiveDailyCap, lv.itemDiscountPct, lv.effectiveTipMax)}
              </span>
            </div>
          </div>
          <div className="eco-level-actions">
            {!lv.isMaxLevel && lv.next && levelVoucherCount > 0 && baseUpgradeCost > 0 && (
              <button
                type="button"
                aria-pressed={effectiveUseLevelVoucher}
                title={levelVoucherSaved < 90 ? utilCopy.levelVoucherNotWorthHint(levelVoucherSaved, symbol) : undefined}
                className={`eco-btn eco-voucher-toggle${effectiveUseLevelVoucher ? ' is-selected' : ''}`}
                onClick={() => setUseLevelVoucher(v => !v)}
              >
                <CouponTagIcon size={13} />
                <span>{utilCopy.useLevelVoucherLabel(levelVoucherSaved, symbol, levelVoucherCount)}</span>
              </button>
            )}
            {!lv.isMaxLevel && lv.next && (
              <button
                type="button"
                className="eco-btn eco-btn-accent"
                disabled={!canUpgradeEffective || busyAction === 'level-up'}
                onClick={() =>
                  runAction('level-up', async () => {
                    const res = await upgradeCoinLevelApi({ useDiscountVoucher: effectiveUseLevelVoucher })
                    setSummary(res.summary)
                    if (res.usedVoucher) setUseLevelVoucher(false)
                    const nextLabel = formatLevelTitle(lang, res.levelInfo)
                    emitRewardToast({
                      message:
                        res.usedVoucher && Number(res.savedAmount || 0) > 0
                          ? utilCopy.levelUpWithVoucherToast(res.toLevel, nextLabel, Number(res.savedAmount), symbol)
                          : copy.levelUpSuccess(res.toLevel, nextLabel),
                      badge: `LV.${res.toLevel} ${nextLabel}`,
                      icon: 'level',
                    })
                  })
                }
              >
                <SparkHighlightIcon size={13} />
                <span>
                  {busyAction === 'level-up'
                    ? copy.saving
                    : copy.levelUpgradeBtn(displayedUpgradeCost, symbol)}
                </span>
              </button>
            )}
            <button
              type="button"
              className="eco-btn"
              onClick={() => setShowLadder(v => !v)}
            >
              LV.1–LV.{cfg.levels.length}
            </button>
          </div>
        </div>

        <div className="eco-level-bar-wrap">
          <div className="eco-level-bar">
            <div className="eco-level-fill" style={{ width: `${lv.progressPct}%` }} />
          </div>
          <div className="eco-level-meta">
            <span className="eco-num">
              {lv.isMaxLevel
                ? copy.levelMaxLabel
                : `${lv.earned.toLocaleString()} / ${lv.next?.minEarned.toLocaleString()} ${symbol} (${lv.progressPct}%)`}
            </span>
            <span className="eco-muted-line">
              {lv.isMaxLevel
                ? ''
                : lv.canUpgradeNow
                  ? copy.levelUpgradeReady
                  : !lv.eligibleForNext
                    ? copy.levelNeedEarned(lv.earnedNeededForNext, currencyName)
                    : copy.levelNeedBalance(lv.balanceNeededForNext, currencyName)}
              {nextTitle && !lv.isMaxLevel ? ` · LV.${lv.next?.level} ${nextTitle}` : ''}
            </span>
          </div>
        </div>

        {showLadder && (
          <div className="eco-ladder-table-wrap" ref={ladderWrapRef}>
            <table className="eco-table eco-ladder-table">
              <thead>
                <tr>
                  <th>LV · {copy.ladderColTitle}</th>
                  <th className="eco-right">{copy.ladderColMinEarned}</th>
                  <th className="eco-right">{copy.ladderColCost}</th>
                  <th className="eco-right">{copy.ladderColDailyCap}</th>
                  <th className="eco-right">{copy.ladderColItemDisc}</th>
                  <th className="eco-right">{copy.ladderColMaxTip}</th>
                </tr>
              </thead>
              <tbody>
                {cfg.levels.map(tier => (
                  <tr key={tier.level} className={tier.level === lv.level ? 'is-current-row' : ''}>
                    <td className="eco-ladder-badge-cell eco-nowrap">
                      <CoinLevelBadge level={tier.level} levelInfo={tier} lang={lang} showTitle />
                    </td>
                    <td className="eco-right eco-num">{tier.minEarned.toLocaleString()}</td>
                    <td className="eco-right eco-num">{tier.upgradeCost.toLocaleString()}</td>
                    <td className="eco-right eco-num">{tier.dailyCap}</td>
                    <td className="eco-right eco-num">
                      {tier.itemDiscountPct > 0 ? `-${tier.itemDiscountPct}%` : '—'}
                    </td>
                    <td className="eco-right eco-num">{tier.tipMaxAmount.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. 7-Day Check-in Track + Makeup Stone */}
      <section className="eco-panel">
        <div className="eco-panel-head">
          <div>
            <h3 className="eco-sub-title">{copy.checkinTitle}</h3>
            <p className="eco-muted-line">
              {copy.checkinStreak(summary.checkin.streak)} ·{' '}
              {copy.makeupRemaining(summary.checkin.makeupRemainingThisMonth, summary.checkin.totalMakeupsAllowed)}
              {critCharges > 0 && (
                <span className="eco-inline-boost-pill is-crit eco-num">
                  <CritBoltIcon size={11} />
                  <span>{utilCopy.buffCritReady(critCharges)}</span>
                </span>
              )}
              {boostRemaining > 0 && (
                <span className="eco-inline-boost-pill eco-num">
                  <DewBoostIcon size={11} />
                  <span>{copy.dewBoostActive(boostRemaining)}</span>
                </span>
              )}
              {streakFreezeCharges > 0 && (
                <span className="eco-inline-boost-pill is-shield eco-num">
                  <FreezeShieldIcon size={11} />
                  <span>{utilCopy.buffFreezeReady(streakFreezeCharges)}</span>
                </span>
              )}
            </p>
          </div>
          <div className="eco-btn-row">
            {summary.checkin.canMakeupYesterday && (
              <button
                type="button"
                className="eco-btn"
                disabled={busyAction === 'makeup'}
                onClick={() =>
                  runAction('makeup', async () => {
                    const res = await performMakeupCheckinApi()
                    setSummary(res.summary)
                    emitRewardToast({
                      message: copy.makeupToastTitle(res.targetDate),
                      delta: res.reward,
                      unit: currencyName,
                      icon: 'coin',
                    })
                  })
                }
              >
                <span>
                  {busyAction === 'makeup'
                    ? copy.saving
                    : makeupVoucherCount > 0 && summary.checkin.freeMakeupsRemaining === 0
                      ? copy.useMakeupCardBtn(makeupVoucherCount)
                      : copy.makeupBtn(
                          summary.checkin.makeupCost,
                          symbol,
                          summary.checkin.freeMakeupsRemaining > 0,
                        )}
                </span>
              </button>
            )}
            <button
              type="button"
              className={`eco-btn${summary.checkin.checkedInToday ? '' : ' eco-btn-accent'}`}
              disabled={summary.checkin.checkedInToday || busyAction === 'checkin'}
              onClick={() =>
                runAction('checkin', async () => {
                  const res = await performDailyCheckinApi()
                  setSummary(res.summary)
                  const baseMeta =
                    res.critAttempted && Number(res.critMultiplier || 1) >= 2
                      ? utilCopy.checkinCritHitMeta(res.streakDay, Number(res.critMultiplier))
                      : res.critAttempted && res.critMissed
                        ? utilCopy.checkinCritMissMeta(res.streakDay, Boolean(res.boosted))
                        : res.boosted
                          ? `${copy.checkinStreak(res.streakDay)} · 2×`
                          : copy.checkinStreak(res.streakDay)
                  emitRewardToast({
                    message: copy.checkinToastTitle,
                    delta: res.reward,
                    unit: currencyName,
                    meta: res.streakFrozen ? `${baseMeta} · ${utilCopy.checkinFrozenTag}` : baseMeta,
                    icon: 'coin',
                  })
                })
              }
            >
              {summary.checkin.checkedInToday ? <CheckIcon size={13} /> : <ShanshiCoinIcon size={13} />}
              <span>
                {summary.checkin.checkedInToday
                  ? copy.checkinDone
                  : busyAction === 'checkin'
                    ? copy.saving
                    : copy.checkinBtn(
                        boostRemaining > 0 ? summary.checkin.todayReward * 2 : summary.checkin.todayReward,
                        symbol,
                      )}
              </span>
            </button>
          </div>
        </div>

        <div className="eco-checkin-strip">
          {summary.checkin.strip.map(day => (
            <div
              key={day.date}
              className={`eco-checkin-day${day.checked ? ' is-checked' : ''}${day.isToday ? ' is-today' : ''}${day.isMakeup ? ' is-makeup' : ''}`}
            >
              <span className="eco-checkin-date eco-num">{day.date.slice(5)}</span>
              <span className="eco-checkin-mark">
                {day.checked ? <CheckIcon size={12} /> : <span className="eco-dot-empty" />}
              </span>
              <span className="eco-checkin-val eco-num">
                {day.reward
                  ? `+${day.reward}`
                  : day.isToday
                    ? `+${boostRemaining > 0 ? summary.checkin.todayReward * 2 : summary.checkin.todayReward}`
                    : '—'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Filterable Personal Transaction Ledger + CSV Export */}
      <section className="eco-panel">
        <div className="eco-panel-head">
          <div>
            <h3 className="eco-sub-title">
              <LedgerIcon size={15} />
              <span>{copy.ledgerTitle}</span>
            </h3>
            <p className="eco-muted-line eco-num">
              +{ledgerStats.income.toLocaleString()} / -{ledgerStats.expense.toLocaleString()} ({ledgerStats.count})
            </p>
          </div>
          <a
            href={getLedgerExportUrl({ period, flow, category, lang })}
            className="eco-btn eco-btn-sm"
            download
          >
            <DownloadIcon size={13} />
            <span>{copy.ledgerExportCsv}</span>
          </a>
        </div>

        <div className="eco-ledger-toolbar">
          <div className="eco-seg-group" role="group">
            {(['month', '30d', 'all'] as const).map(p => (
              <button
                key={p}
                type="button"
                className={`eco-seg-btn${period === p ? ' is-active' : ''}`}
                onClick={() => setPeriod(p)}
              >
                {p === 'month' ? copy.ledgerPeriodMonth : p === '30d' ? copy.ledgerPeriod30d : copy.ledgerPeriodAll}
              </button>
            ))}
          </div>

          <div className="eco-seg-group" role="group">
            {(['all', 'in', 'out'] as const).map(f => (
              <button
                key={f}
                type="button"
                className={`eco-seg-btn${flow === f ? ' is-active' : ''}`}
                onClick={() => setFlow(f)}
              >
                {f === 'all' ? copy.ledgerFlowAll : f === 'in' ? copy.ledgerFlowIn : copy.ledgerFlowOut}
              </button>
            ))}
          </div>

          <div className="eco-toolbar-select">
            <SwissSelect
              size="sm"
              value={category}
              options={categoryOptions}
              onChange={setCategory}
              ariaLabel={copy.ledgerCatAll}
            />
          </div>
        </div>

        {ledgerItems.length === 0 ? (
          <div className="eco-empty">{loadingLedger ? copy.saving : copy.ledgerEmpty}</div>
        ) : (
          <>
            <div className="eco-ledger-table-wrap">
              <table className="eco-table eco-ledger-table">
                <thead>
                  <tr>
                    <th>{copy.ledgerColTime}</th>
                    <th>{copy.ledgerColType}</th>
                    <th>{copy.ledgerColNote}</th>
                    <th className="eco-right">{copy.ledgerColDelta}</th>
                    <th className="eco-right">{copy.ledgerColBalance}</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerItems.map(item => (
                    <tr key={item.id}>
                      <td className="eco-num eco-nowrap">
                        {item.displayTime || item.createdAt.slice(0, 16).replace('T', ' ')}
                      </td>
                      <td>
                        <span className="eco-kind-tag">
                          {item.displayKind || copy.kindLabels[item.kind] || item.kind}
                        </span>
                      </td>
                      <td className="eco-ledger-note-cell">
                        <div className="eco-ledger-note-inner">
                          <span>{item.displayNote || item.note || copy.kindLabels[item.kind] || item.kind}</span>
                          {item.refUrl && (
                            <Link to={item.refUrl} className="eco-source-link">
                              <span>{copy.ledgerViewSource}</span>
                              <ArrowUpRightIcon size={11} />
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className={`eco-right eco-num eco-bold ${item.delta >= 0 ? 'eco-pos' : 'eco-neg'}`}>
                        {item.delta >= 0 ? `+${item.delta}` : item.delta} {symbol}
                      </td>
                      <td className="eco-right eco-num">{item.balanceAfter.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile compact bill cards */}
            <div className="eco-ledger-cards">
              {ledgerItems.map(item => (
                <div key={item.id} className="eco-ledger-card">
                  <div className="eco-ledger-card-top">
                    <span className="eco-kind-tag">
                      {item.displayKind || copy.kindLabels[item.kind] || item.kind}
                    </span>
                    <strong className={`eco-num ${item.delta >= 0 ? 'eco-pos' : 'eco-neg'}`}>
                      {item.delta >= 0 ? `+${item.delta}` : item.delta} {symbol}
                    </strong>
                  </div>
                  <div className="eco-ledger-card-note">
                    {item.displayNote || item.note || copy.kindLabels[item.kind] || item.kind}
                  </div>
                  <div className="eco-ledger-card-foot">
                    <span className="eco-num">
                      {item.displayTime || item.createdAt.slice(0, 16).replace('T', ' ')}
                    </span>
                    <span className="eco-num">
                      {copy.ledgerColBalance}: {item.balanceAfter.toLocaleString()}
                    </span>
                    {item.refUrl && (
                      <Link to={item.refUrl} className="eco-source-link">
                        <span>{copy.ledgerViewSource}</span>
                        <ArrowUpRightIcon size={11} />
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {hasMore && (
              <div className="eco-load-more">
                <button
                  type="button"
                  className="eco-btn"
                  disabled={loadingLedger}
                  onClick={() => void loadLedger(ledgerItems.length, true)}
                >
                  {loadingLedger ? copy.saving : copy.ledgerLoadMore}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
