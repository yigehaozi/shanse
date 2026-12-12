import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { BlackjackCardIcon, CheckIcon, CloseIcon, PlayingCardIcon } from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { resolveEconomyError } from '../utils/i18n-economy'
import { getShanshiArcadeCopy } from '../utils/i18n-shanshi-arcade'
import { getShanshiArcadeV2Copy } from '../utils/i18n-shanshi-arcade-v2'
import { getUtilityItemsCopy } from '../utils/i18n-utility-items'
import type { Language } from '../utils/languages'
import { ChipEmblem, PokerChipStackSvg } from './ArcadeArtwork'
import type { ArcadeFxHandle } from './ArcadeFxCanvas'
import { ArcadeGameViewport } from './ArcadeGameViewport'
import { getArcadeCabinetCopy } from './arcadeCabinetI18n'
import { useArcadeTurbo } from './arcadeJuice'
import {
  playArcadeLoss,
  playArcadePush,
  playArcadeWin,
  playCardSnap,
  playChipClink,
} from './arcadeSound'
import {
  actBlackjackGameApi,
  emitEconomyToast,
  emitRewardToast,
  startBlackjackGameApi,
  type ArcadeOverviewResponse,
  type BlackjackSession,
  type PlayingCard,
} from './economyApi'
import { SwissPlayingCard } from './SwissPlayingCard'

interface ArcadeBlackjackGameProps {
  language: Language
  symbol: string
  balance?: number | null
  arcade: ArcadeOverviewResponse
  onSyncArcade: (next: ArcadeOverviewResponse) => void
}

/** Computes visible blackjack score while stepping through staged dealer reveals */
function evalVisibleCardsScore(cards: PlayingCard[]): { score: number; soft: boolean } {
  let total = 0
  let aces = 0
  for (const c of cards) {
    if (c.hidden || !c.rank) continue
    if (c.rank === 'A') {
      total += 11
      aces += 1
    } else if (c.rank === 'K' || c.rank === 'Q' || c.rank === 'J' || c.rank === '10') {
      total += 10
    } else {
      total += Number(c.rank) || 0
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10
    aces -= 1
  }
  return { score: total, soft: aces > 0 && total <= 21 }
}

export function ArcadeBlackjackGame({
  language,
  symbol,
  balance = null,
  arcade,
  onSyncArcade,
}: ArcadeBlackjackGameProps) {
  const aCopy = useMemo(() => getShanshiArcadeCopy(language), [language])
  const v2 = useMemo(() => getShanshiArcadeV2Copy(language), [language])
  const cab = useMemo(() => getArcadeCabinetCopy(language), [language])
  const { user, openAuthModal, refreshSession } = useAuth()
  const { turbo } = useArcadeTurbo()

  const bjCfg = arcade.config.blackjack ?? {
    enabled: false,
    dailyMaxPlays: 15,
    betOptions: [10, 20, 50],
    blackjackPayoutMultiplier: 2.3,
    allowDouble: true,
  }
  const uStats = arcade.userStats

  const [bet, setBet] = useState<number>(bjCfg.betOptions?.[0] ?? 10)
  const [session, setSession] = useState<BlackjackSession | null>(arcade.activeBlackjack ?? null)
  const [busy, setBusy] = useState(false)
  const [dealerRevealing, setDealerRevealing] = useState(false)
  const [visibleDealerCount, setVisibleDealerCount] = useState<number | null>(null)
  const [dealerHoleFlipped, setDealerHoleFlipped] = useState(false)
  const [dealAnimEpoch, setDealAnimEpoch] = useState(0)

  const bjFxRef = useRef<ArcadeFxHandle | null>(null)
  const timersRef = useRef<number[]>([])

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter(t => t !== id)
      fn()
    }, ms)
    timersRef.current.push(id)
    return id
  }, [])

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(id => window.clearTimeout(id))
    timersRef.current = []
  }, [])

  useEffect(() => () => clearTimers(), [clearTimers])

  useEffect(() => {
    if (arcade.activeBlackjack && !dealerRevealing) {
      setSession(arcade.activeBlackjack)
    }
  }, [arcade.activeBlackjack, dealerRevealing])

  useEffect(() => {
    if (bjCfg.betOptions.length > 0 && !bjCfg.betOptions.includes(bet)) {
      setBet(bjCfg.betOptions[0])
    }
  }, [bjCfg.betOptions, bet])

  const notifyOutcome = useCallback(
    (sess: BlackjackSession, payout: number) => {
      const center = bjFxRef.current?.resolvePoint(null) ?? { x: 420, y: 240 }
      if (sess.status === 'won') {
        const isNatural = sess.outcome === 'blackjack'
        playArcadeWin(isNatural ? 'jackpot' : 'big')
        if (isNatural) {
          bjFxRef.current?.burstLootPillar(center.x, center.y, 'legendary')
        }
        bjFxRef.current?.burstCoinFountain(center.x, center.y + 24, isNatural ? 38 : 24)
        bjFxRef.current?.spawnFloatText(
          center.x,
          center.y - 22,
          isNatural ? `BLACKJACK! +${payout} ${symbol}` : `+${payout} ${symbol}`,
          'gold',
        )
        emitRewardToast({
          message: isNatural ? v2.blackjack.outcomes.blackjack : v2.tabBlackjack,
          delta: payout,
          unit: symbol,
          meta: `${sess.playerScore} vs ${sess.dealerScore}`,
          icon: 'coin',
        })
      } else if (sess.status === 'push') {
        playArcadePush()
        bjFxRef.current?.spawnFloatText(center.x, center.y - 16, cab.pushStamp, 'neutral')
        emitEconomyToast(v2.blackjack.toastPush(payout, symbol), 'neutral')
      } else if (sess.status === 'lost') {
        playArcadeLoss()
        bjFxRef.current?.spawnFloatText(center.x, center.y - 16, cab.loseStamp, 'danger')
        emitEconomyToast(v2.blackjack.outcomes[sess.outcome || 'dealer_win'] || v2.blackjack.toastLost, 'danger')
      }
    },
    [cab.loseStamp, cab.pushStamp, symbol, v2],
  )

  /**
   * Choreographs the dealer hole-card 3D flip + staggered draw sequence so the player
   * feels real casino tension instead of instant static settlement.
   */
  const runDealerRevealChoreography = useCallback(
    (finalSession: BlackjackSession, payout: number, nextArcade: ArcadeOverviewResponse) => {
      clearTimers()
      const totalDealer = finalSession.dealerCards.length
      const hasRevealSteps = totalDealer >= 2 && finalSession.outcome !== 'bust'
      if (!hasRevealSteps) {
        setDealerRevealing(false)
        setVisibleDealerCount(null)
        setDealerHoleFlipped(false)
        setSession(finalSession)
        onSyncArcade(nextArcade)
        notifyOutcome(finalSession, payout)
        void refreshSession()
        setBusy(false)
        return
      }

      const stepMs = turbo ? 125 : 370
      setDealerRevealing(true)
      setSession(finalSession)
      // Step 0: Flip hole card (show first 2 dealer cards with 3D flip on card #2)
      setVisibleDealerCount(2)
      setDealerHoleFlipped(true)
      playCardSnap(0.03)

      // Step 1..N: Draw each subsequent dealer card from the shoe one by one
      for (let count = 3; count <= totalDealer; count++) {
        scheduleTimer(() => {
          setVisibleDealerCount(count)
          playCardSnap(0)
        }, (count - 2) * stepMs)
      }

      // Final step: Lock outcome stamp, fire coin particles, update balance
      const finishDelay = Math.max(1, totalDealer - 1) * stepMs + (turbo ? 80 : 180)
      scheduleTimer(() => {
        setDealerRevealing(false)
        setVisibleDealerCount(null)
        onSyncArcade(nextArcade)
        notifyOutcome(finalSession, payout)
        void refreshSession()
        setBusy(false)
      }, finishDelay)
    },
    [clearTimers, notifyOutcome, onSyncArcade, refreshSession, scheduleTimer, turbo],
  )

  async function handleDeal() {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (busy) return
    clearTimers()
    setBusy(true)
    setDealerRevealing(false)
    setVisibleDealerCount(null)
    setDealerHoleFlipped(false)
    playChipClink()
    const snapGap = turbo ? 0.045 : 0.12
    playCardSnap(0.05)
    playCardSnap(0.05 + snapGap)
    playCardSnap(0.05 + snapGap * 2)
    playCardSnap(0.05 + snapGap * 3)
    try {
      const res = await startBlackjackGameApi(bet)
      setDealAnimEpoch(e => e + 1)
      if (res.session.status !== 'active') {
        // Immediate natural Blackjack -> run short dramatic reveal
        runDealerRevealChoreography(res.session, res.payout ?? res.session.payoutAmount, res.arcade)
      } else {
        setSession(res.session)
        onSyncArcade(res.arcade)
        if (res.usedTicket) {
          emitEconomyToast(getUtilityItemsCopy(language).blackjackTicketUsedToast, 'accent')
        }
        await refreshSession()
        setBusy(false)
      }
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
      setBusy(false)
    }
  }

  async function handleAction(action: 'hit' | 'stand' | 'double') {
    if (!session || session.status !== 'active' || busy) return
    setBusy(true)
    if (action === 'double') {
      playChipClink()
    }
    if (action === 'hit' || action === 'double') {
      playCardSnap(0)
    }
    try {
      const res = await actBlackjackGameApi(session.sessionId, action)
      if (res.session.status !== 'active') {
        runDealerRevealChoreography(res.session, res.payout, res.arcade)
      } else {
        setSession(res.session)
        onSyncArcade(res.arcade)
        await refreshSession()
        setBusy(false)
      }
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
      setBusy(false)
    }
  }

  const isActive = Boolean(session && session.status === 'active')
  const limitReached = Boolean(uStats && uStats.blackjackToday >= uStats.blackjackLimit)

  // Keyboard shortcuts during active hand: H (Hit), S (Stand), D (Double)
  useEffect(() => {
    if (!isActive || busy || dealerRevealing) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const k = e.key.toLowerCase()
      if (k === 'h') {
        e.preventDefault()
        void handleAction('hit')
      } else if (k === 's') {
        e.preventDefault()
        void handleAction('stand')
      } else if (k === 'd' && session?.canDouble) {
        e.preventDefault()
        void handleAction('double')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })
  const outcomeSettled = Boolean(session && session.status !== 'active' && !dealerRevealing)
  const outcomeTone = outcomeSettled && session
    ? session.outcome === 'blackjack'
      ? 'blackjack'
      : session.status === 'won'
        ? 'won'
        : session.status === 'push'
          ? 'push'
          : 'lost'
    : ''

  const displayedDealerCards =
    session && visibleDealerCount !== null
      ? session.dealerCards.slice(0, visibleDealerCount)
      : session?.dealerCards || []

  const displayedDealerEval =
    session && visibleDealerCount !== null
      ? evalVisibleCardsScore(displayedDealerCards)
      : { score: session?.dealerScore ?? 0, soft: Boolean(session?.dealerSoft) }

  const dealStepMs = turbo ? 55 : 145
  const arcUid = useId().replace(/:/g, '')

  return (
    <section className="eco-panel eco-game-panel arc-cabinet-panel">
      <div className="eco-panel-head arc-cabinet-head is-atelier-slim">
        <p className="eco-muted-line">{v2.blackjack.desc(bjCfg.blackjackPayoutMultiplier)}</p>
        {uStats && (
          <div className="eco-arcade-head-pills">
            {Number(uStats.blackjackTickets || 0) > 0 && (
              <span className="eco-inline-boost-pill is-crit eco-num">
                <BlackjackCardIcon size={11} />
                <span>{getUtilityItemsCopy(language).blackjackTicketBadge(Number(uStats.blackjackTickets || 0))}</span>
              </span>
            )}
            <span className="eco-kind-tag eco-num">
              {aCopy.todayCounter(uStats.blackjackToday, uStats.blackjackLimit)}
            </span>
          </div>
        )}
      </div>

      {!bjCfg.enabled ? (
        <div className="eco-empty">{v2.blackjack.paused}</div>
      ) : (
        <ArcadeGameViewport
          language={language}
          variant="felt"
          title={v2.blackjack.title}
          stageCode={v2.blackjack.title}
          icon={<PlayingCardIcon size={15} />}
          symbol={symbol}
          balance={balance}
          todayPill={uStats ? aCopy.todayCounter(uStats.blackjackToday, uStats.blackjackLimit) : null}
          fxHandleRef={bjFxRef}
          className={`arc-bj-table${outcomeTone ? ` is-outcome-${outcomeTone}` : ''}${
            dealerRevealing ? ' is-dealer-turn' : ''
          }`}
          hudLeftExtra={
            dealerRevealing ? <span className="arc-hud-pill is-gold eco-num">{cab.bjDealerTurn}</span> : null
          }
          hudRightExtra={
            <span className="arc-shoe-badge eco-num">
              <i className="arc-shoe-stack" aria-hidden="true" />
              <span>{cab.bjShoeLabel}</span>
            </span>
          }
        >
          {!session ? (
            <div className="arc-bj-idle">
              <div className="arc-bj-idle-fan">
                <SwissPlayingCard card={{ rank: 'A', suit: 'spades' }} size="md" className="arc-fan-left" />
                <SwissPlayingCard card={{ rank: 'K', suit: 'diamonds' }} size="md" className="arc-fan-right" />
              </div>
              <strong className="arc-table-title">{v2.blackjack.idleTitle}</strong>
              <span className="arc-table-sub">{v2.blackjack.idleSub}</span>
              <div className="arc-felt-ribbon eco-num">
                {cab.bjTableRibbon(bjCfg.blackjackPayoutMultiplier)}
              </div>
            </div>
          ) : (
            <div className="arc-bj-seats">
              {/* Dealer Seat */}
              <div className="arc-bj-seat is-dealer">
                <div className="arc-bj-seat-head">
                  <span className="arc-seat-label">{v2.blackjack.dealerLabel}</span>
                  <span
                    className={`arc-score-chip eco-num${
                      displayedDealerEval.score > 21
                        ? ' is-bust'
                        : displayedDealerEval.score === 21
                          ? ' is-twentyone'
                          : ''
                    }`}
                  >
                    {displayedDealerEval.score}
                    {displayedDealerEval.soft ? ` · ${v2.blackjack.softTag}` : ''}
                  </span>
                </div>
                <div className="arc-card-spread">
                  {displayedDealerCards.map((c, idx) => {
                    const isFlippedHole = idx === 1 && dealerHoleFlipped && !c.hidden
                    const staggerDelay =
                      dealAnimEpoch > 0 && idx < 2 && !dealerHoleFlipped
                        ? (idx * 2 + 1) * dealStepMs
                        : 0
                    return (
                      <SwissPlayingCard
                        key={`${session.sessionId}-d-${idx}-${c.hidden ? 'h' : `${c.rank}${c.suit}`}`}
                        card={c}
                        size="md"
                        flipReveal={isFlippedHole}
                        dealDelayMs={staggerDelay}
                        className={isFlippedHole ? '' : 'arc-card-deal-shoe'}
                      />
                    )
                  })}
                </div>
              </div>

              {/* Luxury Salon Silk-Screened Gold Felt Arc + Physical Betting Circle & Outcome Stamp */}
              <div className="arc-bj-centerline">
                <svg
                  className="arc-bj-felt-arc"
                  viewBox="0 0 680 90"
                  fill="none"
                  aria-hidden="true"
                >
                  <defs>
                    <path id={`bjArc-${arcUid}`} d="M 44 26 Q 340 76 636 26" />
                  </defs>
                  <path d="M 24 8 Q 340 58 656 8" stroke="rgba(229, 193, 108, 0.36)" strokeWidth="1.2" />
                  <path d="M 56 41 Q 340 90 624 41" stroke="rgba(229, 193, 108, 0.18)" strokeWidth="0.9" strokeDasharray="3 4" />
                  <polygon points="24,8 28,4 32,8 28,12" fill="rgba(229, 193, 108, 0.62)" />
                  <polygon points="656,8 652,4 648,8 652,12" fill="rgba(229, 193, 108, 0.62)" />
                  <text
                    fill="rgba(242, 218, 152, 0.82)"
                    fontSize="10.5"
                    fontWeight="700"
                    letterSpacing="2.4"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    <textPath href={`#bjArc-${arcUid}`} startOffset="50%" textAnchor="middle">
                      {cab.bjTableRibbon(bjCfg.blackjackPayoutMultiplier)}
                    </textPath>
                  </text>
                </svg>

                <div className="arc-bj-centerline-fg">
                  <div className={`arc-betting-circle${session.doubled ? ' is-doubled' : ''}`}>
                    <PokerChipStackSvg stacks={session.doubled ? 2 : 1} bet={session.betAmount} symbol={symbol} />
                  </div>
                  {outcomeSettled ? (
                    <div className={`arc-bj-stamp is-${outcomeTone} eco-num`}>
                      {session.status === 'won' ? <CheckIcon size={15} /> : <CloseIcon size={15} />}
                      <strong>
                        {session.outcome === 'blackjack'
                          ? cab.blackjackStamp
                          : v2.blackjack.outcomes[session.outcome || ''] || ''}
                      </strong>
                      {session.payoutAmount > 0 && (
                        <span className="arc-stamp-payout">
                          +{session.payoutAmount} {symbol}
                        </span>
                      )}
                    </div>
                  ) : dealerRevealing ? (
                    <div className="arc-felt-ribbon is-live eco-num">{cab.bjDealerTurn}</div>
                  ) : null}
                </div>
              </div>

              {/* Player Seat */}
              <div className="arc-bj-seat is-player">
                <div className="arc-card-spread">
                  {session.playerCards.map((c, idx) => (
                    <SwissPlayingCard
                      key={`${session.sessionId}-p-${idx}-${c.rank}${c.suit}`}
                      card={c}
                      size="md"
                      flipReveal={idx >= 2}
                      dealDelayMs={dealAnimEpoch > 0 && idx < 2 ? idx * 2 * dealStepMs : 0}
                      className={idx >= 2 ? '' : 'arc-card-deal-shoe'}
                    />
                  ))}
                </div>
                <div className="arc-bj-seat-head">
                  <span className="arc-seat-label">{v2.blackjack.playerLabel}</span>
                  <span
                    className={`arc-score-chip eco-num${
                      session.playerScore > 21
                        ? ' is-bust'
                        : session.playerScore === 21
                          ? ' is-twentyone'
                          : ''
                    }`}
                  >
                    {session.playerScore}
                    {session.playerSoft ? ` · ${v2.blackjack.softTag}` : ''}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Integrated In-Table Bottom Tactile Control Deck */}
          <div className="arc-stage-dock arc-table-dock is-in-felt">
            {!isActive && !dealerRevealing ? (
              <div className="arc-dock-bet-bar">
                <div className="arc-dock-chips-wrap">
                  <span className="arc-dock-dark-label">{v2.blackjack.stakeLabel}</span>
                  <div className="arc-chip-grid is-dark">
                    {bjCfg.betOptions.map(opt => (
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
                  onClick={() => void handleDeal()}
                >
                  {bet === bjCfg.betOptions[0] && Number(uStats?.blackjackTickets || 0) > 0 ? (
                    <>
                      <BlackjackCardIcon size={16} />
                      <span>{getUtilityItemsCopy(language).blackjackFreeStartBtn(Number(uStats?.blackjackTickets || 0))}</span>
                    </>
                  ) : (
                    <>
                      <PlayingCardIcon size={16} />
                      <span>{v2.blackjack.dealBtn(bet, symbol)}</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className={`arc-bj-action-deck${session?.canDouble ? ' has-double' : ''}`}>
                <button
                  type="button"
                  className="arc-trigger-btn is-primary"
                  disabled={busy || dealerRevealing}
                  onClick={() => void handleAction('hit')}
                >
                  <span>{v2.blackjack.hitBtn}</span>
                  <kbd className="arc-kbd-hint eco-num" aria-hidden="true">H</kbd>
                </button>
                <button
                  type="button"
                  className="arc-trigger-btn is-stand is-dark"
                  disabled={busy || dealerRevealing}
                  onClick={() => void handleAction('stand')}
                >
                  <span>{v2.blackjack.standBtn}</span>
                  <kbd className="arc-kbd-hint eco-num" aria-hidden="true">S</kbd>
                </button>
                {session?.canDouble && (
                  <button
                    type="button"
                    className="arc-trigger-btn is-double"
                    disabled={busy || dealerRevealing}
                    onClick={() => void handleAction('double')}
                  >
                    <span className="eco-num">{v2.blackjack.doubleBtn(session.betAmount, symbol)}</span>
                    <kbd className="arc-kbd-hint is-on-gold eco-num" aria-hidden="true">D</kbd>
                  </button>
                )}
              </div>
            )}
          </div>
        </ArcadeGameViewport>
      )}
    </section>
  )
}
