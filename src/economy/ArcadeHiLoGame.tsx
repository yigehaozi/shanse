import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { CheckIcon, CloseIcon, HiLoScaleIcon, RefreshIcon, SparkHighlightIcon } from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { resolveEconomyError } from '../utils/i18n-economy'
import { getShanshiArcadeCopy } from '../utils/i18n-shanshi-arcade'
import { getShanshiArcadeV2Copy } from '../utils/i18n-shanshi-arcade-v2'
import type { Language } from '../utils/languages'
import { ChipEmblem, HiLoWingArrow, PokerChipStackSvg } from './ArcadeArtwork'
import type { ArcadeFxHandle } from './ArcadeFxCanvas'
import { ArcadeGameViewport } from './ArcadeGameViewport'
import { getArcadeCabinetCopy } from './arcadeCabinetI18n'
import { useArcadeTurbo } from './arcadeJuice'
import {
  playArcadeLoss,
  playArcadeWin,
  playCardSnap,
  playChipClink,
  playStepSuccess,
} from './arcadeSound'
import {
  cashoutHiLoGameApi,
  emitEconomyToast,
  emitRewardToast,
  guessHiLoGameApi,
  skipHiLoCardApi,
  startHiLoGameApi,
  type ArcadeOverviewResponse,
  type HiLoOption,
  type HiLoSession,
} from './economyApi'
import { SwissPlayingCard } from './SwissPlayingCard'

interface ArcadeHiLoGameProps {
  language: Language
  symbol: string
  balance?: number | null
  arcade: ArcadeOverviewResponse
  onSyncArcade: (next: ArcadeOverviewResponse) => void
}

export function ArcadeHiLoGame({
  language,
  symbol,
  balance = null,
  arcade,
  onSyncArcade,
}: ArcadeHiLoGameProps) {
  const aCopy = useMemo(() => getShanshiArcadeCopy(language), [language])
  const v2 = useMemo(() => getShanshiArcadeV2Copy(language), [language])
  const cab = useMemo(() => getArcadeCabinetCopy(language), [language])
  const { user, openAuthModal, refreshSession } = useAuth()
  const { turbo } = useArcadeTurbo()

  const hlCfg = arcade.config.hilo ?? {
    enabled: false,
    dailyMaxPlays: 12,
    betOptions: [10, 20, 50],
    houseEdgePct: 5,
    maxPayoutMultiplier: 15,
    freeSkips: 2,
  }
  const uStats = arcade.userStats

  const [bet, setBet] = useState<number>(hlCfg.betOptions?.[0] ?? 10)
  const [session, setSession] = useState<HiLoSession | null>(arcade.activeHiLo ?? null)
  const [busy, setBusy] = useState(false)
  const [resolvingDir, setResolvingDir] = useState<'high' | 'low' | null>(null)
  const [flipKey, setFlipKey] = useState(0)

  const hiloFxRef = useRef<ArcadeFxHandle | null>(null)
  const pedestalRef = useRef<HTMLDivElement | null>(null)
  const timersRef = useRef<number[]>([])

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter(t => t !== id)
      fn()
    }, ms)
    timersRef.current.push(id)
    return id
  }, [])

  useEffect(() => {
    return () => {
      timersRef.current.forEach(id => window.clearTimeout(id))
      timersRef.current = []
    }
  }, [])

  useEffect(() => {
    if (arcade.activeHiLo && !resolvingDir) {
      setSession(arcade.activeHiLo)
    }
  }, [arcade.activeHiLo, resolvingDir])

  useEffect(() => {
    if (hlCfg.betOptions.length > 0 && !hlCfg.betOptions.includes(bet)) {
      setBet(hlCfg.betOptions[0])
    }
  }, [hlCfg.betOptions, bet])

  function formatOptionTitle(opt: HiLoOption, rank: string): string {
    if (opt.mode === 'strict_high') return v2.hilo.highStrict(rank)
    if (opt.mode === 'strict_low') return v2.hilo.lowStrict(rank)
    if (opt.mode === 'same_only') return v2.hilo.sameExact(rank)
    if (opt.mode === 'gte') return v2.hilo.highGte(rank)
    return v2.hilo.lowLte(rank)
  }

  async function handleStart() {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (busy) return
    setBusy(true)
    playChipClink()
    playCardSnap(0.05)
    try {
      const res = await startHiLoGameApi(bet)
      setSession(res.session)
      setFlipKey(k => k + 1)
      onSyncArcade(res.arcade)
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusy(false)
    }
  }

  async function handleGuess(direction: 'high' | 'low') {
    if (!session || session.status !== 'active' || busy) return
    setBusy(true)
    setResolvingDir(direction)
    playCardSnap(0)

    const revealMs = turbo ? 105 : 290
    const flipWait = new Promise<void>(resolve => {
      scheduleTimer(resolve, revealMs)
    })

    try {
      const [res] = await Promise.all([guessHiLoGameApi(session.sessionId, direction), flipWait])
      setResolvingDir(null)
      setSession(res.session)
      setFlipKey(k => k + 1)
      onSyncArcade(res.arcade)
      const pt = hiloFxRef.current?.resolvePoint(pedestalRef.current) ?? { x: 420, y: 240 }
      const pedH = pedestalRef.current?.offsetHeight ?? 180
      const floatTopY = Math.max(46, pt.y - Math.max(106, pedH * 0.56))

      if (!res.won) {
        playArcadeLoss()
        hiloFxRef.current?.spawnFloatText(pt.x, floatTopY, cab.loseStamp, 'danger')
        emitEconomyToast(v2.hilo.toastLost, 'danger')
      } else if (res.autoCashedOut) {
        playArcadeWin('jackpot')
        hiloFxRef.current?.burstLootPillar(pt.x, pt.y, 'legendary')
        hiloFxRef.current?.burstCoinFountain(pt.x, pt.y, 40)
        hiloFxRef.current?.spawnFloatText(pt.x, floatTopY, `+${res.payout} ${symbol}`, 'gold')
        emitRewardToast({
          message: v2.tabHilo,
          delta: res.payout,
          unit: symbol,
          meta: `${res.session.currentMultiplier}×`,
          icon: 'coin',
        })
        await refreshSession()
      } else {
        playStepSuccess(res.session.streak)
        hiloFxRef.current?.burstGemSparkle(pt.x, pt.y, res.session.streak)
        hiloFxRef.current?.spawnFloatText(
          pt.x,
          floatTopY,
          `${res.session.currentMultiplier}×`,
          res.session.streak >= 3 ? 'gold' : 'emerald',
        )
        toast.success(v2.hilo.toastStepWin(res.session.currentMultiplier))
      }
    } catch (err) {
      setResolvingDir(null)
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusy(false)
    }
  }

  async function handleSkip() {
    if (!session || session.status !== 'active' || busy) return
    setBusy(true)
    playCardSnap(0)
    try {
      const res = await skipHiLoCardApi(session.sessionId)
      setSession(res.session)
      setFlipKey(k => k + 1)
      onSyncArcade(res.arcade)
      toast.info(res.usedSkipCard ? v2.hilo.toastSkipCard : v2.hilo.toastSkipFree)
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCashout() {
    if (!session || session.status !== 'active' || session.streak < 1 || busy) return
    setBusy(true)
    try {
      const res = await cashoutHiLoGameApi(session.sessionId)
      setSession(res.session)
      onSyncArcade(res.arcade)
      const pt = hiloFxRef.current?.resolvePoint(pedestalRef.current) ?? { x: 420, y: 240 }
      hiloFxRef.current?.burstCoinFountain(pt.x, pt.y + 10, res.multiplier >= 4 ? 38 : 24)
      hiloFxRef.current?.spawnFloatText(pt.x, pt.y - 24, `+${res.payout} ${symbol}`, 'emerald')
      playArcadeWin(res.multiplier >= 4 ? 'big' : 'small')
      emitRewardToast({
        message: v2.tabHilo,
        delta: res.payout,
        unit: symbol,
        meta: `${res.multiplier}×`,
        icon: 'coin',
      })
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusy(false)
    }
  }

  const isActive = Boolean(session && session.status === 'active')
  const limitReached = Boolean(uStats && uStats.hiloToday >= uStats.hiloLimit)
  const bagSkipCards = uStats?.hiloSkipCards ?? 0
  const canSkip = Boolean(isActive && session && (session.freeSkipsLeft > 0 || bagSkipCards > 0))
  const currentRank = session?.currentCard?.rank || '7'
  const highOpt = session?.options?.high
  const lowOpt = session?.options?.low
  const streakHeat = session && session.status === 'active' ? (session.streak >= 3 ? 'is-blaze' : session.streak > 0 ? 'is-hot' : '') : ''

  // Arrow-key tactile shortcuts while playing Hi-Lo (Up/Left = Higher, Down/Right = Lower)
  useEffect(() => {
    if (!isActive || busy) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      if ((e.key === 'ArrowUp' || e.key === 'ArrowLeft') && highOpt) {
        e.preventDefault()
        void handleGuess('high')
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowRight') && lowOpt) {
        e.preventDefault()
        void handleGuess('low')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <section className="eco-panel eco-game-panel arc-cabinet-panel">
      <div className="eco-panel-head arc-cabinet-head is-atelier-slim">
        <p className="eco-muted-line">{v2.hilo.desc(hlCfg.maxPayoutMultiplier, hlCfg.freeSkips)}</p>
        {uStats && (
          <div className="eco-arcade-head-tags">
            {bagSkipCards > 0 && (
              <span className="eco-kind-tag is-accent eco-num">
                <SparkHighlightIcon size={11} />
                <span>{v2.hilo.skipCardsBadge(bagSkipCards)}</span>
              </span>
            )}
            <span className="eco-kind-tag eco-num">
              {aCopy.todayCounter(uStats.hiloToday, uStats.hiloLimit)}
            </span>
          </div>
        )}
      </div>

      {!hlCfg.enabled ? (
        <div className="eco-empty">{v2.hilo.paused}</div>
      ) : (
        <ArcadeGameViewport
          language={language}
          variant="felt"
          title={v2.hilo.title}
          stageCode={v2.hilo.title}
          icon={<HiLoScaleIcon size={15} />}
          symbol={symbol}
          balance={balance}
          todayPill={uStats ? aCopy.todayCounter(uStats.hiloToday, uStats.hiloLimit) : null}
          fxHandleRef={hiloFxRef}
          className={`arc-hilo-table${
            session?.status === 'lost' ? ' is-outcome-lost' : streakHeat ? ` ${streakHeat}` : ''
          }`}
          hudLeftExtra={
            resolvingDir ? (
              <span className="arc-hud-pill is-gold eco-num">{cab.hiloRevealing}</span>
            ) : bagSkipCards > 0 ? (
              <span className="arc-hud-pill is-gold eco-num">
                <SparkHighlightIcon size={11} />
                <span>{v2.hilo.skipCardsBadge(bagSkipCards)}</span>
              </span>
            ) : null
          }
        >
          {/* Top Streak Telemetry Bar */}
          <div className="arc-hilo-hud eco-num">
            <div className="arc-hilo-hud-cell">
              <span>{v2.hilo.streakLabel}</span>
              <strong>{session ? session.streak : 0}</strong>
            </div>
            <div className="arc-hilo-hud-cell">
              <span>{v2.hilo.multLabel}</span>
              <strong className="is-accent">{session ? `${session.currentMultiplier}×` : '1.00×'}</strong>
            </div>
            <div className="arc-hilo-hud-cell">
              <span>{v2.hilo.potentialLabel}</span>
              <strong className={session && session.currentPayout > 0 ? 'is-glow' : ''}>
                {session ? `${session.currentPayout} ${symbol}` : `0 ${symbol}`}
              </strong>
            </div>
          </div>

          {!session || !session.currentCard ? (
            <div className="arc-hilo-idle">
              <div className="arc-hilo-idle-stage">
                <div className="arc-hilo-wing-preview is-high" aria-hidden="true">
                  <HiLoWingArrow dir="up" size={22} />
                  <span>{cab.hiloHigher}</span>
                </div>
                <div className="arc-hilo-card-pedestal">
                  <SwissPlayingCard card={{ rank: '7', suit: 'hearts' }} size="lg" />
                </div>
                <div className="arc-hilo-wing-preview is-low" aria-hidden="true">
                  <HiLoWingArrow dir="down" size={22} />
                  <span>{cab.hiloLower}</span>
                </div>
              </div>
              <strong className="arc-table-title">{v2.hilo.idleTitle}</strong>
              <span className="arc-table-sub">{cab.hiloDeckHint}</span>
            </div>
          ) : (
            <>
              <div className="arc-hilo-duel">
                {/* Left Wing: HIGHER */}
                <button
                  type="button"
                  className={`arc-hilo-wing is-high${resolvingDir === 'high' ? ' is-locked-pick' : ''}`}
                  disabled={!isActive || busy || !highOpt}
                  onClick={() => void handleGuess('high')}
                >
                  <span className="arc-hilo-wing-top">
                    <span className="arc-hilo-wing-icon-badge">
                      <HiLoWingArrow dir="up" size={20} />
                    </span>
                    <span className="arc-hilo-wing-top-meta">
                      <span className="arc-hilo-wing-tag eco-num">{cab.hiloHigher}</span>
                      <kbd className="arc-kbd-hint arc-kbd-dir" aria-hidden="true">
                        <HiLoWingArrow dir="up" size={9} />
                      </kbd>
                    </span>
                  </span>
                  <div className="arc-hilo-wing-hero">
                    {highOpt && <span className="arc-hilo-wing-mult eco-num">{highOpt.nextMultiplier}×</span>}
                    <strong className="arc-hilo-wing-title">
                      {highOpt ? formatOptionTitle(highOpt, currentRank) : cab.hiloHigher}
                    </strong>
                  </div>
                  {highOpt && (
                    <div className="arc-hilo-wing-foot">
                      <div className="arc-wing-prob-track" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, Math.max(6, highOpt.probabilityPct))}%` }} />
                      </div>
                      <span className="arc-hilo-wing-meta eco-num">
                        <span>{v2.hilo.probLabel(highOpt.probabilityPct)}</span>
                        <strong>{v2.hilo.nextLabel(highOpt.nextMultiplier)}</strong>
                      </span>
                    </div>
                  )}
                </button>

                {/* Center Spotlight Anchor Card + Physical Pot Stack */}
                <div className="arc-hilo-center-col">
                  <span className="arc-seat-label">{v2.hilo.anchorHeading}</span>
                  <div
                    ref={pedestalRef}
                    className={`arc-hilo-card-pedestal${resolvingDir ? ' is-flipping-back' : ''}${
                      streakHeat ? ` ${streakHeat}` : ''
                    }`}
                  >
                    {resolvingDir ? (
                      <SwissPlayingCard card={{ hidden: true }} size="lg" className="arc-card-suspense" />
                    ) : (
                      <SwissPlayingCard
                        key={`${session.sessionId}-${flipKey}-${session.history.length}-${session.currentCard.rank}${session.currentCard.suit}`}
                        card={session.currentCard}
                        size="lg"
                        status={session.status === 'lost' ? 'loss' : session.streak > 0 ? 'win' : 'start'}
                        flipReveal={flipKey > 0}
                        className={flipKey > 0 ? '' : 'arc-card-deal'}
                      />
                    )}
                  </div>
                  <PokerChipStackSvg stacks={1} bet={session.betAmount} symbol={symbol} />
                  {session.status !== 'active' && (
                    <div className={`arc-bj-stamp is-${session.status === 'lost' ? 'lost' : 'won'} eco-num`}>
                      {session.status === 'lost' ? <CloseIcon size={14} /> : <CheckIcon size={14} />}
                      <span>
                        {session.status === 'lost'
                          ? v2.hilo.bannerLost
                          : session.status === 'won'
                            ? v2.hilo.bannerWonCap(session.payoutAmount, symbol)
                            : v2.hilo.bannerCashedOut(session.payoutAmount, symbol)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Right Wing: LOWER */}
                <button
                  type="button"
                  className={`arc-hilo-wing is-low${resolvingDir === 'low' ? ' is-locked-pick' : ''}`}
                  disabled={!isActive || busy || !lowOpt}
                  onClick={() => void handleGuess('low')}
                >
                  <span className="arc-hilo-wing-top">
                    <span className="arc-hilo-wing-icon-badge">
                      <HiLoWingArrow dir="down" size={20} />
                    </span>
                    <span className="arc-hilo-wing-top-meta">
                      <span className="arc-hilo-wing-tag eco-num">{cab.hiloLower}</span>
                      <kbd className="arc-kbd-hint arc-kbd-dir" aria-hidden="true">
                        <HiLoWingArrow dir="down" size={9} />
                      </kbd>
                    </span>
                  </span>
                  <div className="arc-hilo-wing-hero">
                    {lowOpt && <span className="arc-hilo-wing-mult eco-num">{lowOpt.nextMultiplier}×</span>}
                    <strong className="arc-hilo-wing-title">
                      {lowOpt ? formatOptionTitle(lowOpt, currentRank) : cab.hiloLower}
                    </strong>
                  </div>
                  {lowOpt && (
                    <div className="arc-hilo-wing-foot">
                      <div className="arc-wing-prob-track" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, Math.max(6, lowOpt.probabilityPct))}%` }} />
                      </div>
                      <span className="arc-hilo-wing-meta eco-num">
                        <span>{v2.hilo.probLabel(lowOpt.probabilityPct)}</span>
                        <strong>{v2.hilo.nextLabel(lowOpt.nextMultiplier)}</strong>
                      </span>
                    </div>
                  )}
                </button>
              </div>

              {/* History Card Trail with Linked Gold Streak Track */}
              {session.history.length > 0 && (
                <div className="arc-hilo-trail">
                  <span className="arc-seat-label">{v2.hilo.historyHeading}</span>
                  <div className="eco-hilo-history-strip arc-hilo-chain-linked">
                    {session.history.map((c, idx) => (
                      <SwissPlayingCard
                        key={idx}
                        card={c}
                        size="sm"
                        status={c.kind}
                        badge={
                          c.kind === 'start'
                            ? v2.hilo.tagStart
                            : c.kind === 'skip'
                              ? v2.hilo.tagSkip
                              : c.kind === 'win'
                                ? cab.winStamp
                                : cab.loseStamp
                        }
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Integrated In-Table Bottom Control Deck: Bet Chips + Start / Skip + Cashout */}
          <div className="arc-stage-dock arc-table-dock is-in-felt">
            {!isActive ? (
              <div className="arc-dock-bet-bar">
                <div className="arc-dock-chips-wrap">
                  <span className="arc-dock-dark-label">{v2.hilo.stakeLabel}</span>
                  <div className="arc-chip-grid is-dark">
                    {hlCfg.betOptions.map(opt => (
                      <button
                        key={opt}
                        type="button"
                        disabled={isActive || busy}
                        className={`arc-chip-btn is-dark eco-num${bet === opt ? ' is-active' : ''}`}
                        onClick={() => {
                          playChipClink()
                          setBet(opt)
                        }}
                      >
                        <ChipEmblem size={13} />
                        <span>
                          {opt} {symbol}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  className="arc-trigger-btn is-primary arc-dock-cta"
                  disabled={busy || limitReached}
                  onClick={() => void handleStart()}
                >
                  <HiLoScaleIcon size={16} />
                  <span>{v2.hilo.startBtn(bet, symbol)}</span>
                </button>
              </div>
            ) : (
              <div className="arc-hilo-dock-actions">
                <button
                  type="button"
                  className="arc-trigger-btn is-stand is-dark"
                  disabled={busy || !canSkip}
                  onClick={() => void handleSkip()}
                >
                  <RefreshIcon size={15} />
                  <span className="eco-num">
                    {session && session.freeSkipsLeft > 0
                      ? v2.hilo.skipFreeBtn(session.freeSkipsLeft)
                      : bagSkipCards > 0
                        ? v2.hilo.skipCardBtn(bagSkipCards)
                        : v2.hilo.noSkipsBtn}
                  </span>
                </button>
                <button
                  type="button"
                  className={`arc-trigger-btn${session && session.streak >= 1 ? ' is-cashout' : ' is-primary'}`}
                  disabled={busy || !session || session.streak < 1}
                  onClick={() => void handleCashout()}
                >
                  <SparkHighlightIcon size={16} />
                  <span className="eco-num">
                    {session && session.streak >= 1
                      ? v2.hilo.cashoutBtn(session.currentPayout, symbol)
                      : v2.hilo.guessFirstBtn}
                  </span>
                </button>
              </div>
            )}
          </div>
        </ArcadeGameViewport>
      )}
    </section>
  )
}
