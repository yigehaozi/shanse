import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthContext'
import {
  ArcadeGridIcon,
  ArrowUpRightIcon,
  CipherLockIcon,
  FortuneWheelIcon,
  HiLoScaleIcon,
  MedalRibbonIcon,
  MinePickIcon,
  PlayingCardIcon,
  RefreshIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
  UserIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { UidBadge } from '../components/UidBadge'
import { GuestbookAvatar } from '../guestbook/shared'
import { Link } from '../router'
import { resolveEconomyError } from '../utils/i18n-economy'
import { getShanshiArcadeCopy } from '../utils/i18n-shanshi-arcade'
import { getShanshiArcadeV2Copy, localizeWheelSegmentLabel } from '../utils/i18n-shanshi-arcade-v2'
import { localizeQuarryPrize } from '../utils/i18n-shanshi-catalog'
import type { Language } from '../utils/languages'
import { DrawerBoardIcon } from './ArcadeArtwork'
import { getArcadeLeaderboardCopy } from './arcadeLeaderboardI18n'
import { playArcadeClick } from './arcadeSound'
import { CoinLevelBadge } from './CoinLevelBadge'
import { StyledUserName } from './UserCosmetics'
import {
  fetchArcadeLeaderboard,
  subscribeEconomyChange,
  type ArcadeGameKind,
  type ArcadeHallOfFameRecord,
  type ArcadeLeaderboardEntry,
  type ArcadeLeaderboardGameFilter,
  type ArcadeLeaderboardMetric,
  type ArcadeLeaderboardPeriod,
  type ArcadeLeaderboardResponse,
} from './economyApi'
import { FramedAvatar } from './MedalBadge'

interface ArcadeLeaderboardViewProps {
  language: Language
  symbol: string
  onPlayGame: (game: ArcadeGameKind) => void
}

/** 100% Hand-drawn Swiss geometric crown emblem for #1 Champion podium */
function RankCrownGlyph({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <polygon
        points="2,12 2.8,5 6,8.2 8,3.2 10,8.2 13.2,5 14,12"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      <line x1="2" y1="13.5" x2="14" y2="13.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

export function ArcadeLeaderboardView({
  language,
  symbol,
  onPlayGame,
}: ArcadeLeaderboardViewProps) {
  const { user, openAuthModal } = useAuth()
  const aCopy = useMemo(() => getShanshiArcadeCopy(language), [language])
  const v2 = useMemo(() => getShanshiArcadeV2Copy(language), [language])
  const lb = useMemo(() => getArcadeLeaderboardCopy(language), [language])

  const [gameFilter, setGameFilter] = useState<ArcadeLeaderboardGameFilter>('all')
  const [period, setPeriod] = useState<ArcadeLeaderboardPeriod>('all')
  const [metric, setMetric] = useState<ArcadeLeaderboardMetric>('net')
  const [data, setData] = useState<ArcadeLeaderboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')

  const gameMeta = useMemo<
    Record<ArcadeGameKind, { label: string; icon: ReactNode }>
  >(
    () => ({
      quarry: { label: aCopy.tabQuarry, icon: <MinePickIcon size={13} /> },
      codebreaker: { label: aCopy.tabCodebreaker, icon: <CipherLockIcon size={13} /> },
      mines: { label: aCopy.tabMines, icon: <ArcadeGridIcon size={13} /> },
      wheel: { label: v2.tabWheel, icon: <FortuneWheelIcon size={13} /> },
      blackjack: { label: v2.tabBlackjack, icon: <PlayingCardIcon size={13} /> },
      hilo: { label: v2.tabHilo, icon: <HiLoScaleIcon size={13} /> },
    }),
    [aCopy.tabQuarry, aCopy.tabCodebreaker, aCopy.tabMines, v2.tabWheel, v2.tabBlackjack, v2.tabHilo],
  )

  const loadBoard = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) {
        setRefreshing(true)
      } else {
        setLoading(prev => prev || !data)
        setRefreshing(true)
      }
      try {
        const res = await fetchArcadeLeaderboard({
          game: gameFilter,
          period,
          metric,
          limit: 30,
        })
        setData(res)
        setLoadError('')
      } catch (err) {
        const msg = resolveEconomyError(language, err instanceof Error ? err.message : 'load_failed')
        setLoadError(msg)
        if (data) toast.error(msg)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameFilter, period, metric, language, user?.id],
  )

  useEffect(() => {
    void loadBoard()
    return subscribeEconomyChange(() => void loadBoard({ silent: true }))
  }, [loadBoard])

  const formatSigned = (val: number) => (val > 0 ? `+${val.toLocaleString()}` : val.toLocaleString())

  const formatPrimaryMetric = (e: ArcadeLeaderboardEntry) => {
    if (metric === 'payout') return `${e.totalPayout.toLocaleString()} ${symbol}`
    if (metric === 'best') return `+${e.bestPayout.toLocaleString()} ${symbol}`
    if (metric === 'plays') return lb.playsUnit(e.plays)
    return `${formatSigned(e.netProfit)} ${symbol}`
  }

  const formatPrimaryTone = (e: ArcadeLeaderboardEntry) => {
    if (metric === 'net') return e.netProfit > 0 ? 'is-pos' : e.netProfit < 0 ? 'is-neg' : ''
    if (metric === 'payout' || metric === 'best') return 'is-gold'
    return 'is-accent'
  }

  const formatHofHighlight = (rec: ArcadeHallOfFameRecord): string => {
    const m = rec.meta
    if (!rec.player || !m) return lb.hofNoRecord
    if (rec.gameType === 'quarry') {
      const localized =
        m.labelZh || m.labelEn
          ? localizeQuarryPrize(language, { labelZh: m.labelZh || '', labelEn: m.labelEn || '' })
          : ''
      return lb.hofQuarryBest(localized)
    }
    if (rec.gameType === 'codebreaker' && m.steps) {
      return lb.hofCodebreakerSteps(m.steps)
    }
    if (rec.gameType === 'mines') {
      return lb.hofMinesMult(Number(m.multiplier || 1), Number(m.revealedCount || 0))
    }
    if (rec.gameType === 'wheel') {
      const seg =
        m.segmentKey || m.labelZh || m.labelEn
          ? localizeWheelSegmentLabel(language, {
              key: m.segmentKey || '',
              labelZh: m.labelZh || '',
              labelEn: m.labelEn || '',
            })
          : ''
      return lb.hofWheelMult(Number(m.multiplier || 1), seg)
    }
    if (rec.gameType === 'blackjack') {
      return m.outcome === 'blackjack' ? lb.hofBlackjackNat : lb.hofBlackjackWin
    }
    if (rec.gameType === 'hilo') {
      return lb.hofHiLoStreak(Number(m.streak || 0), Number(m.multiplier || 1))
    }
    return `+${rec.payoutAmount.toLocaleString()} ${symbol}`
  }

  const formatEntryBestSub = (e: ArcadeLeaderboardEntry): string => {
    if (gameFilter === 'codebreaker' && e.bestCodebreakerSteps > 0) {
      return lb.hofCodebreakerSteps(e.bestCodebreakerSteps)
    }
    if (gameFilter === 'hilo' && e.bestHiLoStreak > 0) {
      return lb.hofHiLoStreak(e.bestHiLoStreak, e.bestMultiplier || 1)
    }
    if (gameFilter === 'mines' && e.bestMinesRevealed > 0) {
      return lb.hofMinesMult(e.bestMultiplier || 1, e.bestMinesRevealed)
    }
    if (e.bestMultiplier >= 1.5) {
      return `${e.bestMultiplier}×`
    }
    return gameMeta[e.bestGameType]?.label || ''
  }

  const gameOptions: Array<{ id: ArcadeLeaderboardGameFilter; label: string; icon: ReactNode }> = [
    { id: 'all', label: lb.allGames, icon: <DrawerBoardIcon size={13} /> },
    { id: 'quarry', ...gameMeta.quarry },
    { id: 'codebreaker', ...gameMeta.codebreaker },
    { id: 'mines', ...gameMeta.mines },
    { id: 'wheel', ...gameMeta.wheel },
    { id: 'blackjack', ...gameMeta.blackjack },
    { id: 'hilo', ...gameMeta.hilo },
  ]

  const metricOptions: Array<{ id: ArcadeLeaderboardMetric; label: string }> = [
    { id: 'net', label: lb.metricNet },
    { id: 'payout', label: lb.metricPayout },
    { id: 'best', label: lb.metricBest },
    { id: 'plays', label: lb.metricPlays },
  ]

  const periodOptions: Array<{ id: ArcadeLeaderboardPeriod; label: string }> = [
    { id: 'today', label: lb.periodToday },
    { id: 'week', label: lb.periodWeek },
    { id: 'month', label: lb.periodMonth },
    { id: 'all', label: lb.periodAll },
  ]

  if (loading && !data) {
    return (
      <section className="eco-panel arc-lb-shell">
        <div className="eco-loading">{lb.loading}</div>
      </section>
    )
  }

  if (!data && loadError) {
    return (
      <section className="eco-panel arc-lb-shell">
        <div className="eco-empty">
          <p style={{ margin: 0 }}>{loadError || lb.loadFailed}</p>
          <button
            type="button"
            className="eco-btn eco-btn-sm eco-btn-accent"
            style={{ marginTop: 12 }}
            onClick={() => void loadBoard()}
          >
            {lb.retry}
          </button>
        </div>
      </section>
    )
  }

  const board = data!
  const entries = board.entries || []
  const topThree = entries.slice(0, 3)
  // Classic Podium visual ordering on desktop: 2nd | 1st (elevated center) | 3rd
  const podiumOrder: ArcadeLeaderboardEntry[] =
    topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree
  const targetPlayGame: ArcadeGameKind = gameFilter === 'all' ? 'quarry' : gameFilter

  return (
    <div className="arc-lb-page">
      {/* 1. Header & Multi-Dimensional Filter Console */}
      <section className="eco-panel arc-lb-controls-panel">
        <div className="arc-lb-header-row">
          <div className="arc-lb-title-group">
            <h2 className="arc-lb-heading">
              <DrawerBoardIcon size={17} />
              <span>{lb.pageTitle}</span>
            </h2>
            <p className="eco-muted-line arc-lb-subtitle">{lb.pageSubtitle}</p>
          </div>

          <div className="arc-lb-period-actions">
            <div className="eco-seg-group arc-lb-period-seg" role="tablist" aria-label={lb.periodAll}>
              {periodOptions.map(p => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={period === p.id}
                  className={`eco-seg-btn${period === p.id ? ' is-active' : ''}`}
                  onClick={() => {
                    playArcadeClick()
                    setPeriod(p.id)
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`eco-btn eco-btn-sm eco-icon-btn arc-lb-refresh-btn${refreshing ? ' is-spinning' : ''}`}
              onClick={() => {
                playArcadeClick()
                void loadBoard({ silent: true })
              }}
              aria-label={lb.refresh}
              title={lb.refresh}
            >
              <RefreshIcon size={13} />
            </button>
          </div>
        </div>

        {/* Game Scope Horizontal Strip + 4-Metric Selector Row */}
        <div className="arc-lb-filter-rows">
          <div className="arc-lb-game-strip" role="tablist" aria-label={lb.allGames}>
            {gameOptions.map(g => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={gameFilter === g.id}
                className={`arc-lb-game-chip${gameFilter === g.id ? ' is-active' : ''}`}
                onClick={() => {
                  playArcadeClick()
                  setGameFilter(g.id)
                }}
              >
                {g.icon}
                <span>{g.label}</span>
              </button>
            ))}
          </div>

          <div className="eco-seg-group arc-lb-metric-seg" role="tablist" aria-label={lb.metricNet}>
            {metricOptions.map(m => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={metric === m.id}
                className={`eco-seg-btn${metric === m.id ? ' is-active' : ''}`}
                onClick={() => {
                  playArcadeClick()
                  setMetric(m.id)
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Global Overview 4-KPI Telemetry Strip */}
      <section className="arc-lb-kpi-grid" aria-label={lb.pageTitle}>
        <div className="eco-panel arc-lb-kpi-card">
          <div className="arc-lb-kpi-head">
            <span className="arc-lb-kpi-label">{lb.kpiPlayers}</span>
            <UserIcon size={14} className="arc-lb-kpi-ico" />
          </div>
          <strong className="arc-lb-kpi-val eco-num">{board.overview.activePlayers.toLocaleString()}</strong>
          <span className="arc-lb-kpi-sub eco-num">{lb.kpiAvgWinRate(board.overview.avgWinRatePct)}</span>
        </div>

        <div className="eco-panel arc-lb-kpi-card">
          <div className="arc-lb-kpi-head">
            <span className="arc-lb-kpi-label">{lb.kpiPlays}</span>
            <ArcadeGridIcon size={14} className="arc-lb-kpi-ico" />
          </div>
          <strong className="arc-lb-kpi-val eco-num">{board.overview.totalPlays.toLocaleString()}</strong>
          <span className="arc-lb-kpi-sub">
            {gameFilter === 'all' ? lb.allGames : gameMeta[gameFilter].label}
          </span>
        </div>

        <div className="eco-panel arc-lb-kpi-card">
          <div className="arc-lb-kpi-head">
            <span className="arc-lb-kpi-label">{lb.kpiPayout}</span>
            <ShanshiCoinIcon size={14} className="arc-lb-kpi-ico is-accent" />
          </div>
          <strong className="arc-lb-kpi-val eco-num">
            {board.overview.totalPayout.toLocaleString()} <small>{symbol}</small>
          </strong>
          <span className="arc-lb-kpi-sub eco-num">
            {lb.statBetPayout}: {board.overview.totalBet.toLocaleString()} {symbol}
          </span>
        </div>

        <div className="eco-panel arc-lb-kpi-card is-highlight">
          <div className="arc-lb-kpi-head">
            <span className="arc-lb-kpi-label">{lb.kpiTopHit}</span>
            <SparkHighlightIcon size={14} className="arc-lb-kpi-ico is-gold" />
          </div>
          <strong className="arc-lb-kpi-val is-gold eco-num">
            +{board.overview.topSinglePayout.toLocaleString()} <small>{symbol}</small>
          </strong>
          <span className="arc-lb-kpi-sub eco-num">
            {board.overview.topSingleMultiplier > 0
              ? `${board.overview.topSingleMultiplier}×`
              : `${board.filters.bizDate}`}
          </span>
        </div>
      </section>

      {/* 3. Top 3 Glory Podium */}
      {entries.length > 0 && (
        <section
          className={`arc-lb-podium${podiumOrder.length === 1 ? ' is-single' : podiumOrder.length === 2 ? ' is-pair' : ''}`}
          aria-label={lb.podiumFirst}
        >
          {podiumOrder.map(entry => {
            const tier = entry.rank === 1 ? 'gold' : entry.rank === 2 ? 'silver' : 'bronze'
            const tierTitle =
              entry.rank === 1 ? lb.podiumFirst : entry.rank === 2 ? lb.podiumSecond : lb.podiumThird
            const isViewer = Boolean(user && user.id === entry.userId)
            const favMeta = gameMeta[entry.favoriteGame] || gameMeta.quarry
            return (
              <article
                key={entry.userId}
                className={`eco-panel arc-lb-podium-card is-rank-${entry.rank} is-tier-${tier}${isViewer ? ' is-viewer' : ''}`}
              >
                <div className="arc-lb-podium-top">
                  <span className={`arc-lb-rank-medal is-tier-${tier} eco-num`}>
                    {entry.rank === 1 ? <RankCrownGlyph size={13} /> : <MedalRibbonIcon size={13} />}
                    <span>{tierTitle}</span>
                  </span>
                  <span className="arc-lb-podium-num eco-num">#{String(entry.rank).padStart(2, '0')}</span>
                </div>

                <div className="arc-lb-podium-identity">
                  <Link to={`/u/${encodeURIComponent(entry.username)}`} className="arc-lb-avatar-link">
                    <FramedAvatar frame={entry.avatarFrame} size="md">
                      <GuestbookAvatar seed={entry.username} avatarUrl={entry.avatarUrl} size={48} />
                    </FramedAvatar>
                  </Link>
                  <div className="arc-lb-podium-who">
                    <div className="arc-lb-name-line">
                      <Link to={`/u/${encodeURIComponent(entry.username)}`} className="arc-lb-player-link">
                        <StyledUserName name={entry.displayName} nameStyle={entry.nameStyle} />
                      </Link>
                      {isViewer && <span className="eco-kind-tag is-accent">{lb.meBadge}</span>}
                    </div>
                    <div className="arc-lb-badges-row">
                      {entry.uid && (
                        <UidBadge
                          uid={entry.uid}
                          isVanity={entry.isVanityUid}
                          label={entry.uidLabel}
                          language={language}
                          size="sm"
                        />
                      )}
                      <CoinLevelBadge
                        level={entry.coinLevel}
                        levelInfo={entry.coinLevelInfo}
                        lang={language}
                        showTitle
                      />
                    </div>
                  </div>
                </div>

                <div className={`arc-lb-podium-hero eco-num ${formatPrimaryTone(entry)}`}>
                  <strong>{formatPrimaryMetric(entry)}</strong>
                  <span className="arc-lb-podium-roi">
                    {lb.statRoi} {entry.roiPct}%
                  </span>
                </div>

                <div className="arc-lb-podium-stats eco-num">
                  <div className="arc-lb-mini-stat">
                    <span>{lb.statWinRate}</span>
                    <strong>{entry.winRatePct}%</strong>
                  </div>
                  <div className="arc-lb-mini-stat">
                    <span>{lb.statPlays}</span>
                    <strong>{entry.plays}</strong>
                  </div>
                  <div className="arc-lb-mini-stat">
                    <span>{gameFilter === 'all' ? lb.statFav : lb.statBest}</span>
                    <strong>
                      {gameFilter === 'all' ? favMeta.label : `+${entry.bestPayout.toLocaleString()} ${symbol}`}
                    </strong>
                  </div>
                </div>
              </article>
            )
          })}
        </section>
      )}

      {/* 4. My Current Standing Banner */}
      <section className="eco-panel arc-lb-me-bar" aria-label={lb.meTitle}>
        {user && board.me ? (
          <>
            <div className="arc-lb-me-left">
              <div className={`arc-lb-me-rank-box eco-num${board.me.ranked ? ' is-ranked' : ''}`}>
                <span>{lb.meTitle}</span>
                <strong>{board.me.ranked && board.me.rank ? `#${board.me.rank}` : '—'}</strong>
              </div>
              <div className="arc-lb-me-profile">
                <FramedAvatar frame={board.me.avatarFrame} size="sm">
                  <GuestbookAvatar seed={board.me.username} avatarUrl={board.me.avatarUrl} size={34} />
                </FramedAvatar>
                <div className="arc-lb-me-copy">
                  <div className="arc-lb-name-line">
                    <StyledUserName name={board.me.displayName} nameStyle={board.me.nameStyle} as="strong" />
                    <span className="eco-kind-tag eco-num">
                      {board.me.ranked && board.me.rank
                        ? lb.meRankOf(board.me.rank, board.me.totalRanked)
                        : lb.meUnranked}
                    </span>
                  </div>
                  <span className="arc-lb-me-gap">
                    {board.me.ranked && board.me.rank === 1
                      ? lb.meTopCrown
                      : board.me.gapToPrev > 0
                        ? metric === 'payout'
                          ? lb.meGapPayout(board.me.gapToPrev, symbol)
                          : metric === 'best'
                            ? lb.meGapBest(board.me.gapToPrev, symbol)
                            : metric === 'plays'
                              ? lb.meGapPlays(board.me.gapToPrev)
                              : lb.meGapNet(board.me.gapToPrev, symbol)
                        : lb.emptySub}
                  </span>
                </div>
              </div>
            </div>

            <div className="arc-lb-me-right">
              <div className="arc-lb-me-metrics eco-num">
                <div>
                  <span>{lb.colNet}</span>
                  <strong className={board.me.netProfit >= 0 ? 'eco-pos' : 'eco-neg'}>
                    {formatSigned(board.me.netProfit)} {symbol}
                  </strong>
                </div>
                <div>
                  <span>{lb.statWinRate}</span>
                  <strong>{board.me.winRatePct}%</strong>
                </div>
                <div>
                  <span>{lb.statPlays}</span>
                  <strong>{board.me.plays}</strong>
                </div>
                <div>
                  <span>{lb.statBest}</span>
                  <strong>+{board.me.bestPayout.toLocaleString()} {symbol}</strong>
                </div>
              </div>
              <button
                type="button"
                className="eco-btn eco-btn-sm eco-btn-accent arc-lb-me-cta"
                onClick={() => onPlayGame(targetPlayGame)}
              >
                <span>{lb.meChallengeBtn}</span>
                <ArrowUpRightIcon size={12} />
              </button>
            </div>
          </>
        ) : (
          <div className="arc-lb-me-guest">
            <div className="arc-lb-me-guest-copy">
              <MedalRibbonIcon size={16} />
              <span>{lb.meLoginPrompt}</span>
            </div>
            <button
              type="button"
              className="eco-btn eco-btn-sm eco-btn-accent"
              onClick={() => openAuthModal('login')}
            >
              {lb.meLoginBtn}
            </button>
          </div>
        )}
      </section>

      {/* 5. Full Detailed Top 30 Standings Table */}
      <section className="eco-panel arc-lb-table-panel">
        <div className="arc-lb-section-head">
          <div className="arc-lb-section-title">
            <DrawerBoardIcon size={15} />
            <h3>{lb.tableHeading}</h3>
            {entries.length > 0 && (
              <span className="eco-kind-tag eco-num">{lb.tableCount(entries.length)}</span>
            )}
          </div>
          <span className="eco-muted-line eco-num">
            {gameFilter === 'all' ? lb.allGames : gameMeta[gameFilter].label} ·{' '}
            {periodOptions.find(p => p.id === period)?.label} ·{' '}
            {metricOptions.find(m => m.id === metric)?.label}
          </span>
        </div>

        {entries.length === 0 ? (
          <div className="arc-lb-empty">
            <MedalRibbonIcon size={24} />
            <strong>{lb.emptyTitle}</strong>
            <p>{lb.emptySub}</p>
            <button
              type="button"
              className="eco-btn eco-btn-sm eco-btn-accent"
              onClick={() => onPlayGame(targetPlayGame)}
            >
              <span>{lb.playNow}</span>
              <ArrowUpRightIcon size={12} />
            </button>
          </div>
        ) : (
          <div className="arc-lb-table-wrap">
            <table className="arc-lb-table">
              <thead>
                <tr>
                  <th className="is-col-rank">{lb.colRank}</th>
                  <th className="is-col-player">{lb.colPlayer}</th>
                  <th className={`is-num${metric === 'net' ? ' is-sorted' : ''}`}>{lb.colNet}</th>
                  <th className={`is-num${metric === 'payout' ? ' is-sorted' : ''}`}>{lb.colPayoutBet}</th>
                  <th className={`is-num${metric === 'plays' ? ' is-sorted' : ''}`}>{lb.colPlaysWin}</th>
                  <th className={`is-num${metric === 'best' ? ' is-sorted' : ''}`}>{lb.colBest}</th>
                  <th className="is-col-fav">{lb.colFav}</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(entry => {
                  const isViewer = Boolean(user && user.id === entry.userId)
                  const fav = gameMeta[entry.favoriteGame] || gameMeta.quarry
                  const bestSub = formatEntryBestSub(entry)
                  return (
                    <tr
                      key={entry.userId}
                      className={`arc-lb-row${entry.rank <= 3 ? ` is-top-${entry.rank}` : ''}${
                        isViewer ? ' is-viewer' : ''
                      }`}
                    >
                      <td className="is-col-rank" data-label={lb.colRank}>
                        <span
                          className={`arc-lb-rank-chip eco-num${
                            entry.rank <= 3 ? ` is-top-${entry.rank}` : ''
                          }`}
                        >
                          {String(entry.rank).padStart(2, '0')}
                        </span>
                      </td>

                      <td className="is-col-player" data-label={lb.colPlayer}>
                        <div className="arc-lb-player-cell">
                          <Link to={`/u/${encodeURIComponent(entry.username)}`} className="arc-lb-avatar-link">
                            <FramedAvatar frame={entry.avatarFrame} size="xs">
                              <GuestbookAvatar seed={entry.username} avatarUrl={entry.avatarUrl} size={28} />
                            </FramedAvatar>
                          </Link>
                          <div className="arc-lb-player-meta">
                            <div className="arc-lb-name-line">
                              <Link to={`/u/${encodeURIComponent(entry.username)}`} className="arc-lb-player-link">
                                <StyledUserName name={entry.displayName} nameStyle={entry.nameStyle} />
                              </Link>
                              {isViewer && <span className="eco-kind-tag is-accent">{lb.meBadge}</span>}
                            </div>
                            <div className="arc-lb-badges-row">
                              {entry.uid && (
                                <UidBadge
                                  uid={entry.uid}
                                  isVanity={entry.isVanityUid}
                                  label={entry.uidLabel}
                                  language={language}
                                  size="sm"
                                />
                              )}
                              <CoinLevelBadge
                                level={entry.coinLevel}
                                levelInfo={entry.coinLevelInfo}
                                lang={language}
                              />
                            </div>
                          </div>
                        </div>
                      </td>

                      <td
                        className={`is-num eco-num${metric === 'net' ? ' is-sorted' : ''}`}
                        data-label={lb.colNet}
                      >
                        <strong className={entry.netProfit > 0 ? 'eco-pos' : entry.netProfit < 0 ? 'eco-neg' : ''}>
                          {formatSigned(entry.netProfit)} {symbol}
                        </strong>
                        <span className="arc-lb-cell-sub">
                          {lb.statRoi} {entry.roiPct}%
                        </span>
                      </td>

                      <td
                        className={`is-num eco-num${metric === 'payout' ? ' is-sorted' : ''}`}
                        data-label={lb.colPayoutBet}
                      >
                        <strong>
                          {entry.totalPayout.toLocaleString()} {symbol}
                        </strong>
                        <span className="arc-lb-cell-sub">
                          /{' '}
                          {entry.totalBet.toLocaleString()} {symbol}
                        </span>
                      </td>

                      <td
                        className={`is-num eco-num${metric === 'plays' ? ' is-sorted' : ''}`}
                        data-label={lb.colPlaysWin}
                      >
                        <div className="arc-lb-winrate-cell">
                          <strong>
                            {entry.plays} · {entry.winRatePct}%
                          </strong>
                          <span className="arc-lb-win-bar" aria-hidden="true">
                            <i style={{ width: `${Math.min(100, Math.max(4, entry.winRatePct))}%` }} />
                          </span>
                        </div>
                      </td>

                      <td
                        className={`is-num eco-num${metric === 'best' ? ' is-sorted' : ''}`}
                        data-label={lb.colBest}
                      >
                        <strong className="arc-lb-best-val">
                          +{entry.bestPayout.toLocaleString()} {symbol}
                        </strong>
                        {bestSub && <span className="arc-lb-cell-sub">{bestSub}</span>}
                      </td>

                      <td className="is-col-fav" data-label={lb.colFav}>
                        <button
                          type="button"
                          className="arc-lb-fav-btn"
                          onClick={() => {
                            playArcadeClick()
                            setGameFilter(entry.favoriteGame)
                          }}
                        >
                          {fav.icon}
                          <span>{fav.label}</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 6. Bottom Rich Analytics: Six-Game Hall of Fame + Activity & Payout Breakdown */}
      <div className="arc-lb-bottom-grid">
        {/* 6a. Six-Game Single-Session Hall of Fame Records */}
        <section className="eco-panel arc-lb-hof-panel">
          <div className="arc-lb-section-head">
            <div className="arc-lb-section-title">
              <SparkHighlightIcon size={15} />
              <h3>{lb.hofHeading}</h3>
            </div>
            <p className="eco-muted-line">{lb.hofSub}</p>
          </div>

          <div className="arc-lb-hof-grid">
            {board.hallOfFame.map(rec => {
              const gm = gameMeta[rec.gameType]
              const highlight = formatHofHighlight(rec)
              return (
                <article
                  key={rec.gameType}
                  className={`arc-lb-hof-card${gameFilter === rec.gameType ? ' is-selected' : ''}`}
                >
                  <div className="arc-lb-hof-head">
                    <span className="arc-lb-hof-game">
                      {gm.icon}
                      <strong>{gm.label}</strong>
                    </span>
                    {rec.payoutAmount > 0 && (
                      <span className="arc-lb-hof-payout eco-num">
                        +{rec.payoutAmount.toLocaleString()} {symbol}
                      </span>
                    )}
                  </div>

                  <div className="arc-lb-hof-record">{highlight}</div>

                  {rec.player ? (
                    <div className="arc-lb-hof-holder">
                      <Link
                        to={`/u/${encodeURIComponent(rec.player.username)}`}
                        className="arc-lb-hof-player-link"
                      >
                        <FramedAvatar frame={rec.player.avatarFrame} size="xs">
                          <GuestbookAvatar
                            seed={rec.player.username}
                            avatarUrl={rec.player.avatarUrl}
                            size={24}
                          />
                        </FramedAvatar>
                        <span className="arc-lb-hof-player-name">
                          <StyledUserName name={rec.player.displayName} nameStyle={rec.player.nameStyle} />
                        </span>
                      </Link>
                      {rec.player.uid && (
                        <UidBadge
                          uid={rec.player.uid}
                          isVanity={rec.player.isVanityUid}
                          label={rec.player.uidLabel}
                          language={language}
                          size="sm"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="arc-lb-hof-empty">{lb.hofNoRecord}</div>
                  )}

                  <div className="arc-lb-hof-actions">
                    <button
                      type="button"
                      className="arc-lb-micro-btn"
                      onClick={() => {
                        playArcadeClick()
                        setGameFilter(rec.gameType)
                      }}
                    >
                      {lb.hofViewBoard}
                    </button>
                    <button
                      type="button"
                      className="arc-lb-micro-btn is-accent"
                      onClick={() => onPlayGame(rec.gameType)}
                    >
                      <span>{lb.hofPlay}</span>
                      <ArrowUpRightIcon size={11} />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        {/* 6b. Six-Game Activity & Payout Distribution */}
        <section className="eco-panel arc-lb-breakdown-panel">
          <div className="arc-lb-section-head">
            <div className="arc-lb-section-title">
              <ArcadeGridIcon size={15} />
              <h3>{lb.breakdownHeading}</h3>
            </div>
            <p className="eco-muted-line">{lb.breakdownSub}</p>
          </div>

          <div className="arc-lb-breakdown-list">
            {board.gameBreakdown.map(item => {
              const gm = gameMeta[item.gameType]
              return (
                <button
                  key={item.gameType}
                  type="button"
                  className={`arc-lb-bd-row${gameFilter === item.gameType ? ' is-selected' : ''}`}
                  onClick={() => {
                    playArcadeClick()
                    setGameFilter(prev => (prev === item.gameType ? 'all' : item.gameType))
                  }}
                >
                  <div className="arc-lb-bd-top">
                    <span className="arc-lb-bd-name">
                      {gm.icon}
                      <strong>{gm.label}</strong>
                    </span>
                    <span className="arc-lb-bd-share eco-num">{item.sharePct}%</span>
                  </div>

                  <div className="arc-lb-bd-track" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, Math.max(item.plays > 0 ? 4 : 0, item.sharePct))}%` }} />
                  </div>

                  <div className="arc-lb-bd-foot eco-num">
                    <span>{lb.breakdownPlays(item.plays)}</span>
                    <span>{lb.breakdownPlayers(item.activePlayers)}</span>
                    <span>{lb.breakdownWinRate(item.winRatePct)}</span>
                    <strong>
                      {item.totalPayout.toLocaleString()} {symbol}
                    </strong>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
