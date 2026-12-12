import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useThemeSkin } from '../hooks/useTheme'
import { useAuth } from '../auth/AuthContext'
import { FortuneWheelIcon, SparkHighlightIcon } from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { UidBadge } from '../components/UidBadge'
import { GuestbookAvatar } from '../guestbook/shared'
import { resolveEconomyError } from '../utils/i18n-economy'
import { getShanshiArcadeCopy } from '../utils/i18n-shanshi-arcade'
import { getShanshiArcadeV2Copy, localizeWheelSegmentLabel } from '../utils/i18n-shanshi-arcade-v2'
import type { Language } from '../utils/languages'
import {
  emitEconomyToast,
  emitRewardToast,
  spinWheelGameApi,
  type ArcadeOverviewResponse,
  type WheelSegmentConfig,
} from './economyApi'
import { ChipEmblem, DrawerBoardIcon } from './ArcadeArtwork'
import type { ArcadeFxHandle } from './ArcadeFxCanvas'
import { ArcadeGameViewport } from './ArcadeGameViewport'
import { getArcadeCabinetCopy } from './arcadeCabinetI18n'
import { useAnimatedNumber, useArcadeTurbo } from './arcadeJuice'
import {
  playArcadeClick,
  playArcadeLoss,
  playArcadePush,
  playArcadeWin,
  playChipClink,
  playWheelCharge,
  startWheelTickSync,
} from './arcadeSound'
import { FramedAvatar } from './MedalBadge'

interface ArcadeWheelGameProps {
  language: Language
  symbol: string
  balance?: number | null
  arcade: ArcadeOverviewResponse
  onSyncArcade: (next: ArcadeOverviewResponse) => void
}

function polarToCartesian(cx: number, cy: number, r: number, clockDeg: number) {
  const rad = ((clockDeg - 90) * Math.PI) / 180
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  }
}

function buildSectorPath(cx: number, cy: number, rOuter: number, rInner: number, startDeg: number, endDeg: number): string {
  const sOut = polarToCartesian(cx, cy, rOuter, startDeg)
  const eOut = polarToCartesian(cx, cy, rOuter, endDeg)
  const eIn = polarToCartesian(cx, cy, rInner, endDeg)
  const sIn = polarToCartesian(cx, cy, rInner, startDeg)
  const largeArc = endDeg - startDeg > 180 ? 1 : 0
  return [
    `M ${sOut.x.toFixed(2)} ${sOut.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${eOut.x.toFixed(2)} ${eOut.y.toFixed(2)}`,
    `L ${eIn.x.toFixed(2)} ${eIn.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${sIn.x.toFixed(2)} ${sIn.y.toFixed(2)}`,
    'Z',
  ].join(' ')
}

function buildArcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const s = polarToCartesian(cx, cy, r, startDeg)
  const e = polarToCartesian(cx, cy, r, endDeg)
  const largeArc = endDeg - startDeg > 180 ? 1 : 0
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`
}

function formatMultiplier(m: number): string {
  return Number.isInteger(m) ? `${m}×` : `${Number(m.toFixed(2))}×`
}

export function ArcadeWheelGame({ language, symbol, balance = null, arcade, onSyncArcade }: ArcadeWheelGameProps) {
  const uid = useId().replace(/:/g, '')
  const skin = useThemeSkin()
  const wheelAccent =
    skin === 'minimal'
      ? { bright: '#748ffc', mid: '#3b5bdb', deep: '#243c9e', dark: '#1a2d7a', dot: '#91a7ff' }
      : skin === 'paper'
        ? { bright: '#4ea384', mid: '#2b6a56', deep: '#1e4e3f', dark: '#14362b', dot: '#71c8a8' }
        : { bright: '#ff6f2c', mid: '#ff4d00', deep: '#c43200', dark: '#a82c00', dot: '#ff6a26' }
  const aCopy = useMemo(() => getShanshiArcadeCopy(language), [language])
  const v2 = useMemo(() => getShanshiArcadeV2Copy(language), [language])
  const cab = useMemo(() => getArcadeCabinetCopy(language), [language])
  const { user, openAuthModal, refreshSession } = useAuth()
  const { turbo } = useArcadeTurbo()
  const [infoOpen, setInfoOpen] = useState(false)
  const [sideTab, setSideTab] = useState<'odds' | 'board' | 'recent'>('odds')
  const [chargePct, setChargePct] = useState(0)
  const [isCharging, setIsCharging] = useState(false)
  const wheelFxRef = useRef<ArcadeFxHandle | null>(null)
  const dialWrapRef = useRef<HTMLDivElement | null>(null)
  const chargeTimerRef = useRef<number | null>(null)
  const chargeStartRef = useRef<number>(0)
  const chargePctRef = useRef<number>(0)
  const pointerDownActiveRef = useRef(false)

  const wCfg = arcade.config.wheel ?? {
    enabled: false,
    dailyMaxPlays: 15,
    betOptions: [10, 20, 50],
    segments: [],
  }
  const uStats = arcade.userStats
  const segments = Array.isArray(wCfg.segments) ? wCfg.segments : []
  const recentWheel = Array.isArray(arcade.recentWheel) ? arcade.recentWheel : []
  const dailyWheelBoard = Array.isArray(arcade.dailyWheelBoard) ? arcade.dailyWheelBoard : []
  const baseBet = wCfg.betOptions?.[0] ?? 10

  const [bet, setBet] = useState<number>(baseBet)
  const [spinning, setSpinning] = useState(false)
  const [rotationDeg, setRotationDeg] = useState(0)
  const [spinDurationMs, setSpinDurationMs] = useState(3850)
  const [landedIndex, setLandedIndex] = useState<number | null>(null)
  const [lastResult, setLastResult] = useState<{
    segment: WheelSegmentConfig
    payout: number
    usedTicket: boolean
    baseStake: number
  } | null>(null)
  const animatedWheelPayout = useAnimatedNumber(lastResult?.payout ?? 0, 540)
  const timerRef = useRef<number | null>(null)
  const rotationRef = useRef(0)
  const tickCancelRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (wCfg.betOptions.length > 0 && !wCfg.betOptions.includes(bet)) {
      setBet(wCfg.betOptions[0])
    }
  }, [wCfg.betOptions, bet])

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      if (chargeTimerRef.current !== null) window.clearInterval(chargeTimerRef.current)
      tickCancelRef.current?.()
    }
  }, [])

  const { totalWeight, rtpText } = useMemo(() => {
    const tw = segments.reduce((acc, s) => acc + Math.max(0, Number(s.weight || 0)), 0)
    if (tw <= 0) return { totalWeight: 1, rtpText: '94.1' }
    const ev = segments.reduce(
      (acc, s) => acc + (Math.max(0, Number(s.weight || 0)) / tw) * Math.max(0, Number(s.multiplier || 0)),
      0,
    )
    return { totalWeight: tw, rtpText: (ev * 100).toFixed(1) }
  }, [segments])

  const freeTickets = uStats?.wheelTickets ?? 0
  const willUseTicket = freeTickets > 0 && bet === baseBet
  const limitReached = Boolean(uStats && uStats.wheelToday >= uStats.wheelLimit)

  const stopChargingOnly = () => {
    if (chargeTimerRef.current !== null) {
      window.clearInterval(chargeTimerRef.current)
      chargeTimerRef.current = null
    }
    pointerDownActiveRef.current = false
    setIsCharging(false)
    setChargePct(0)
    chargePctRef.current = 0
  }

  const handleChargeStart = () => {
    if (spinning || limitReached) return
    if (!user) return
    pointerDownActiveRef.current = true
    chargeStartRef.current = performance.now()
    chargePctRef.current = 0
    if (chargeTimerRef.current !== null) window.clearInterval(chargeTimerRef.current)
    let lastSoundStep = -1
    chargeTimerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - chargeStartRef.current
      if (elapsed < 170) return
      const pct = Math.min(100, Math.round(((elapsed - 170) / 950) * 100))
      setIsCharging(true)
      setChargePct(pct)
      chargePctRef.current = pct
      const soundStep = Math.floor(pct / 18)
      if (soundStep > lastSoundStep) {
        lastSoundStep = soundStep
        playWheelCharge(pct / 100)
      }
    }, 40)
  }

  const handleChargeRelease = () => {
    if (!pointerDownActiveRef.current) return
    const power = chargePctRef.current / 100
    stopChargingOnly()
    void handleSpin(power)
  }

  async function handleSpin(chargePower = 0) {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (spinning || limitReached) return
    setSpinning(true)
    setLandedIndex(null)
    playArcadeClick()

    try {
      const res = await spinWheelGameApi(bet, true)
      const count = Math.max(1, segments.length)
      const sliceDeg = 360 / count
      const reducedMotion =
        typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

      const jitter = (Math.random() - 0.5) * sliceDeg * 0.44
      const prevDeg = rotationRef.current
      const curMod = ((prevDeg % 360) + 360) % 360
      const targetMod = (((360 - res.segmentIndex * sliceDeg + jitter) % 360) + 360) % 360
      const deltaForward = (targetMod - curMod + 360) % 360
      const bonusTurns = chargePower > 0.25 ? (chargePower > 0.72 ? 2 : 1) : 0
      const extraTurns = reducedMotion ? 1 : (turbo ? 3 : 6) + bonusTurns
      const spinMs = reducedMotion ? 240 : turbo ? 1650 : 3850 + bonusTurns * 260
      const nextDeg = prevDeg + extraTurns * 360 + deltaForward
      rotationRef.current = nextDeg
      setSpinDurationMs(spinMs)
      setRotationDeg(nextDeg)

      tickCancelRef.current?.()
      tickCancelRef.current = startWheelTickSync(prevDeg, nextDeg, count, spinMs)

      const settleDelay = spinMs + 50
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        tickCancelRef.current?.()
        tickCancelRef.current = null
        setSpinning(false)
        setLandedIndex(res.segmentIndex)
        setLastResult({
          segment: res.segment,
          payout: res.payout,
          usedTicket: res.usedTicket,
          baseStake: res.baseStake,
        })
        onSyncArcade(res.arcade)
        const segLabel = localizeWheelSegmentLabel(language, res.segment)
        const pt = wheelFxRef.current?.resolvePoint(dialWrapRef.current) ?? { x: 360, y: 240 }
        if (res.payout > 0) {
          const mult = Number(res.segment.multiplier || 0)
          if (mult >= 8) {
            playArcadeWin('jackpot')
            wheelFxRef.current?.burstLootPillar(pt.x, pt.y, 'legendary')
            wheelFxRef.current?.burstCoinFountain(pt.x, pt.y, 44)
          } else if (mult >= 3) {
            playArcadeWin('big')
            wheelFxRef.current?.burstLootPillar(pt.x, pt.y, 'rare')
            wheelFxRef.current?.burstCoinFountain(pt.x, pt.y, 28)
          } else if (mult >= 1) {
            playArcadeWin('small')
            wheelFxRef.current?.burstCoinFountain(pt.x, pt.y, 16)
          } else {
            playArcadePush()
          }
          const wheelH = dialWrapRef.current?.offsetHeight ?? 320
          wheelFxRef.current?.spawnFloatText(
            pt.x,
            Math.max(48, pt.y - Math.max(110, wheelH * 0.42)),
            `+${res.payout} ${symbol}`,
            mult >= 5 ? 'gold' : mult >= 2 ? 'accent' : 'emerald',
          )
          emitRewardToast({
            message: `${v2.tabWheel} · ${segLabel}`,
            delta: res.payout,
            unit: symbol,
            meta: formatMultiplier(res.segment.multiplier),
            icon: 'coin',
          })
        } else {
          playArcadeLoss()
          emitEconomyToast(v2.wheel.toastZero(segLabel), 'neutral')
        }
        void refreshSession()
      }, settleDelay)
    } catch (err) {
      setSpinning(false)
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    }
  }

  const sliceCount = Math.max(1, segments.length)
  const sliceDeg = 360 / sliceCount
  const CX = 200
  const CY = 200

  return (
    <section className="eco-panel eco-game-panel arc-cabinet-panel">
      <div className="eco-panel-head arc-cabinet-head is-atelier-slim">
        <p className="eco-muted-line">{v2.wheel.desc(rtpText)}</p>
        {uStats && (
          <div className="eco-arcade-head-tags">
            {freeTickets > 0 && (
              <span className="eco-kind-tag is-accent eco-num">
                <SparkHighlightIcon size={11} />
                <span>{v2.wheel.freeTicketBadge(freeTickets)}</span>
              </span>
            )}
            <span className="eco-kind-tag eco-num">
              {aCopy.todayCounter(uStats.wheelToday, uStats.wheelLimit)}
            </span>
          </div>
        )}
      </div>

      {!wCfg.enabled ? (
        <div className="eco-empty">{v2.wheel.paused}</div>
      ) : (
        <ArcadeGameViewport
          language={language}
          variant="cabinet"
          title={v2.wheel.title}
          stageCode={v2.wheel.title}
          icon={<FortuneWheelIcon size={15} />}
          symbol={symbol}
          balance={balance}
          todayPill={uStats ? aCopy.todayCounter(uStats.wheelToday, uStats.wheelLimit) : null}
          fxHandleRef={wheelFxRef}
          className={`eco-wheel-stage-col arc-wheel-arena${spinning ? ' is-spinning' : ''}${
            isCharging ? ' is-charging' : ''
          }${lastResult && lastResult.payout > 0 ? ' is-won-glow' : ''}`}
          hudLeftExtra={<span className="arc-hud-pill eco-num">RTP {rtpText}%</span>}
          hudRightExtra={
            <button
              type="button"
              className="arc-hud-btn eco-num"
              onClick={() => {
                playArcadeClick()
                setInfoOpen(true)
              }}
            >
              <DrawerBoardIcon size={13} />
              <span>{cab.wheelInfoBtn}</span>
            </button>
          }
          overlayOpen={infoOpen}
          overlayTitle={cab.wheelInfoBtn}
          onCloseOverlay={() => setInfoOpen(false)}
          overlayContent={
            <div className="arc-overlay-stack">
              <div className="arc-overlay-tabs is-three" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={sideTab === 'odds'}
                  className={`arc-overlay-tab-btn${sideTab === 'odds' ? ' is-active' : ''}`}
                  onClick={() => setSideTab('odds')}
                >
                  {cab.wheelOddsTab}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sideTab === 'board'}
                  className={`arc-overlay-tab-btn${sideTab === 'board' ? ' is-active' : ''}`}
                  onClick={() => setSideTab('board')}
                >
                  {cab.wheelBoardTab}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sideTab === 'recent'}
                  className={`arc-overlay-tab-btn${sideTab === 'recent' ? ' is-active' : ''}`}
                  onClick={() => setSideTab('recent')}
                >
                  {cab.recentTab}
                </button>
              </div>

              {sideTab === 'odds' ? (
                <div className="eco-wheel-odds-grid is-dark">
                  {segments.map((seg, i) => (
                    <div
                      key={`${seg.key}-${i}`}
                      className={`eco-wheel-odds-card is-dark is-rarity-${seg.rarity}${!spinning && landedIndex === i ? ' is-hit-now' : ''}`}
                    >
                      <span className="eco-wheel-odds-name">
                        <i className={`eco-wheel-tone-dot is-tone-${seg.tone}`} aria-hidden="true" />
                        <span className="eco-wheel-odds-title">{localizeWheelSegmentLabel(language, seg)}</span>
                      </span>
                      <span className="eco-wheel-odds-vals eco-num">
                        <strong>{formatMultiplier(seg.multiplier)}</strong>
                        <span className="arc-overlay-log-time">{((seg.weight / totalWeight) * 100).toFixed(1)}%</span>
                      </span>
                    </div>
                  ))}
                </div>
              ) : sideTab === 'board' ? (
                dailyWheelBoard.length === 0 ? (
                  <div className="arc-overlay-empty">{v2.wheel.leaderboardEmpty}</div>
                ) : (
                  <div className="arc-wheel-board-compact">
                    {dailyWheelBoard.map(entry => (
                      <div
                        key={entry.id}
                        className={`eco-wheel-board-row is-dark${entry.rank <= 3 ? ` is-top-${entry.rank}` : ''}`}
                      >
                        <span className="eco-wheel-rank eco-num">{String(entry.rank).padStart(2, '0')}</span>
                        <div className="eco-wheel-player">
                          <FramedAvatar frame={entry.avatarFrame} size="xs">
                            <GuestbookAvatar seed={entry.username} avatarUrl={entry.avatarUrl} size={24} />
                          </FramedAvatar>
                          <span className="eco-wheel-player-name">{entry.displayName}</span>
                          {entry.uid && (
                            <UidBadge
                              uid={entry.uid}
                              isVanity={entry.isVanityUid}
                              label={entry.uidLabel}
                              language={language}
                              size="sm"
                            />
                          )}
                        </div>
                        <div className="eco-wheel-board-hit eco-num">
                          <span className="arc-hud-pill is-gold">{formatMultiplier(entry.multiplier)}</span>
                          <strong className="arc-overlay-pos">
                            +{entry.payoutAmount} {symbol}
                          </strong>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : recentWheel.length === 0 ? (
                <div className="arc-overlay-empty">{v2.wheel.readySub}</div>
              ) : (
                <div className="arc-overlay-log-list">
                  {recentWheel.slice(0, 10).map(r => (
                    <div key={r.id} className="arc-overlay-log-row">
                      <span>
                        {localizeWheelSegmentLabel(language, {
                          key: r.segmentKey,
                          labelZh: r.labelZh,
                          labelEn: r.labelEn,
                        })}
                      </span>
                      <span className={`eco-num ${r.payout > 0 ? 'arc-overlay-pos' : 'arc-overlay-log-time'}`}>
                        {r.payout > 0 ? `+${r.payout} ${symbol}` : '0'} · {r.createdAt.slice(11, 16)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          }
        >

              <div ref={dialWrapRef} className={`eco-wheel-dial-wrap${spinning ? ' is-spinning' : ''}${isCharging ? ' is-charging' : ''}`}>
                {/* Fixed Precision Horological Top Pointer Assembly (Upgraded Proportion) */}
                <div className={`eco-wheel-pointer${spinning ? ' is-ticking' : ''}`} aria-hidden="true">
                  <svg width="56" height="54" viewBox="0 0 46 44" fill="none">
                    <defs>
                      <linearGradient id={`ptrMount-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3c3c44" />
                        <stop offset="100%" stopColor="#141418" />
                      </linearGradient>
                      <linearGradient id={`ptrLeft-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={wheelAccent.bright} />
                        <stop offset="100%" stopColor={wheelAccent.mid} />
                      </linearGradient>
                      <linearGradient id={`ptrRight-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={wheelAccent.deep} />
                        <stop offset="100%" stopColor={wheelAccent.dark} />
                      </linearGradient>
                      <filter id={`ptrShadow-${uid}`} x="-30%" y="-20%" width="160%" height="160%">
                        <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#000" floodOpacity="0.45" />
                      </filter>
                    </defs>
                    {/* Machined top mounting bracket with dual micro-screws */}
                    <rect x="6" y="1" width="34" height="12" fill={`url(#ptrMount-${uid})`} stroke="#71717a" strokeWidth="1" />
                    <circle cx="12" cy="7" r="2" fill="#a1a1aa" />
                    <line x1="10.8" y1="7" x2="13.2" y2="7" stroke="#18181b" strokeWidth="0.9" />
                    <circle cx="34" cy="7" r="2" fill="#a1a1aa" />
                    <line x1="32.8" y1="7" x2="35.2" y2="7" stroke="#18181b" strokeWidth="0.9" />
                    {/* Faceted needle pointer */}
                    <g filter={`url(#ptrShadow-${uid})`} className="eco-wheel-pointer-needle">
                      <polygon points="23,41 15,11 23,11" fill={`url(#ptrLeft-${uid})`} />
                      <polygon points="23,41 31,11 23,11" fill={`url(#ptrRight-${uid})`} />
                      <polygon points="23,41 15,11 31,11" fill="none" stroke="#18181b" strokeWidth="1" />
                      {/* Center jewel pivot */}
                      <circle cx="23" cy="13" r="4.5" fill="#18181b" stroke="#e4e4e7" strokeWidth="1.2" />
                      <circle cx="23" cy="13" r="1.8" fill={wheelAccent.dot} />
                    </g>
                  </svg>
                </div>

                {/* Layered SVG Mechanical Wheel (Static Bezel + Rotating Rotor + Clickable Center Crown) */}
                <div className="eco-wheel-chassis">
                  <svg
                    viewBox="0 0 400 400"
                    className="eco-wheel-frame-svg"
                    role="img"
                    aria-label={v2.wheel.title}
                  >
                    <defs>
                      {/* Outer machined titanium/obsidian bezel */}
                      <linearGradient id={`bezelOuter-${uid}`} x1="0.15" y1="0.08" x2="0.85" y2="0.92">
                        <stop offset="0%" stopColor="#3a3a42" />
                        <stop offset="48%" stopColor="#1b1b20" />
                        <stop offset="100%" stopColor="#0e0e11" />
                      </linearGradient>
                      <linearGradient id={`bezelLip-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#8a8a96" />
                        <stop offset="50%" stopColor="#2c2c34" />
                        <stop offset="100%" stopColor="#52525e" />
                      </linearGradient>
                      <radialGradient id={`dialVignette-${uid}`} cx="50%" cy="50%" r="50%">
                        <stop offset="68%" stopColor="#000000" stopOpacity="0" />
                        <stop offset="93%" stopColor="#000000" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#000000" stopOpacity="0.32" />
                      </radialGradient>
                      <linearGradient id={`specularSweep-${uid}`} x1="0.1" y1="0" x2="0.7" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
                        <stop offset="35%" stopColor="#ffffff" stopOpacity="0.03" />
                        <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                      </linearGradient>
                      {/* 6 refined horological radial gradients for sectors */}
                      <radialGradient id={`toneGold-${uid}`} cx="50%" cy="50%" r="52%">
                        <stop offset="22%" stopColor="#fae08c" />
                        <stop offset="68%" stopColor="#dca126" />
                        <stop offset="100%" stopColor="#a97009" />
                      </radialGradient>
                      <radialGradient id={`toneVermilion-${uid}`} cx="50%" cy="50%" r="52%">
                        <stop offset="22%" stopColor={wheelAccent.bright} />
                        <stop offset="68%" stopColor={wheelAccent.mid} />
                        <stop offset="100%" stopColor={wheelAccent.deep} />
                      </radialGradient>
                      <radialGradient id={`toneInk-${uid}`} cx="50%" cy="50%" r="52%">
                        <stop offset="20%" stopColor="#32323b" />
                        <stop offset="72%" stopColor="#1e1e24" />
                        <stop offset="100%" stopColor="#121216" />
                      </radialGradient>
                      <radialGradient id={`tonePaper-${uid}`} cx="50%" cy="50%" r="52%">
                        <stop offset="20%" stopColor="#ffffff" />
                        <stop offset="76%" stopColor="#f5f3ee" />
                        <stop offset="100%" stopColor="#e5e1d8" />
                      </radialGradient>
                      <radialGradient id={`toneStone-${uid}`} cx="50%" cy="50%" r="52%">
                        <stop offset="20%" stopColor="#f0ede6" />
                        <stop offset="76%" stopColor="#e2ded5" />
                        <stop offset="100%" stopColor="#d1ccc1" />
                      </radialGradient>
                      <radialGradient id={`toneMuted-${uid}`} cx="50%" cy="50%" r="52%">
                        <stop offset="20%" stopColor="#d9d6ce" />
                        <stop offset="76%" stopColor="#c9c5bc" />
                        <stop offset="100%" stopColor="#b5b0a5" />
                      </radialGradient>
                      {/* Dark-theme refined sector gradients */}
                      <radialGradient id={`tonePaperDark-${uid}`} cx="50%" cy="50%" r="52%">
                        <stop offset="20%" stopColor="#2f2f37" />
                        <stop offset="76%" stopColor="#24242b" />
                        <stop offset="100%" stopColor="#1a1a20" />
                      </radialGradient>
                      <radialGradient id={`toneStoneDark-${uid}`} cx="50%" cy="50%" r="52%">
                        <stop offset="20%" stopColor="#26262d" />
                        <stop offset="76%" stopColor="#1d1d23" />
                        <stop offset="100%" stopColor="#141419" />
                      </radialGradient>
                      <radialGradient id={`toneMutedDark-${uid}`} cx="50%" cy="50%" r="52%">
                        <stop offset="20%" stopColor="#1a1a20" />
                        <stop offset="76%" stopColor="#131318" />
                        <stop offset="100%" stopColor="#0c0c10" />
                      </radialGradient>
                      {/* Center crown metallic gradient */}
                      <radialGradient id={`crownRim-${uid}`} cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#6e6e7a" />
                        <stop offset="50%" stopColor="#232329" />
                        <stop offset="100%" stopColor="#0f0f13" />
                      </radialGradient>
                      <radialGradient id={`crownCore-${uid}`} cx="38%" cy="32%" r="68%">
                        <stop offset="0%" stopColor={wheelAccent.bright} />
                        <stop offset="65%" stopColor={wheelAccent.mid} />
                        <stop offset="100%" stopColor={wheelAccent.dark} />
                      </radialGradient>
                      <radialGradient id={`pegGrad-${uid}`} cx="35%" cy="30%" r="65%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="45%" stopColor="#d4d4dc" />
                        <stop offset="100%" stopColor="#52525b" />
                      </radialGradient>
                      <filter id={`wheelDrop-${uid}`} x="-12%" y="-12%" width="124%" height="124%">
                        <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#000" floodOpacity="0.28" />
                      </filter>
                    </defs>

                    {/* Static Machined Outer Bezel Casing */}
                    <g filter={`url(#wheelDrop-${uid})`}>
                      <circle cx={CX} cy={CY} r="184" fill={`url(#bezelOuter-${uid})`} stroke={`url(#bezelLip-${uid})`} strokeWidth="2.5" />
                      <circle cx={CX} cy={CY} r="172" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                      <circle cx={CX} cy={CY} r="164" fill="#111115" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
                    </g>

                    {/* Static 60-tick Swiss chronometer chapter ring on outer bezel */}
                    {Array.from({ length: 60 }).map((_, idx) => {
                      const deg = idx * 6
                      const major = idx % 5 === 0
                      const p1 = polarToCartesian(CX, CY, major ? 166 : 168.5, deg)
                      const p2 = polarToCartesian(CX, CY, 172.5, deg)
                      return (
                        <line
                          key={idx}
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke={major ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.22)'}
                          strokeWidth={major ? 1.5 : 0.9}
                        />
                      )
                    })}

                    {/* Static 24 Luminous Marquee Jewel Bulbs on Outer Brass Bezel */}
                    {Array.from({ length: 24 }).map((_, idx) => {
                      const pos = polarToCartesian(CX, CY, 178, idx * 15)
                      const isCardinal = idx % 6 === 0
                      const isWarm = idx % 2 === 0
                      const isWinFlash = Boolean(!spinning && lastResult && lastResult.payout > 0)
                      return (
                        <g key={idx}>
                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r={isCardinal ? 4.4 : 3.2}
                            fill="rgba(0, 0, 0, 0.55)"
                            stroke="rgba(229, 193, 108, 0.36)"
                            strokeWidth="0.7"
                          />
                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r={isCardinal ? 2.9 : 2.0}
                            className={`eco-wheel-led${isCardinal ? ' is-cardinal' : ''}${
                              isWarm ? ' is-warm' : ' is-cool'
                            }${spinning ? ' is-chasing' : isWinFlash ? ' is-celebrate' : ' is-idle-glow'}`}
                            style={{ animationDelay: `${idx * (spinning ? 48 : 130)}ms` }}
                          />
                        </g>
                      )
                    })}

                    {/* Rotating 12-Sector Horological Rotor */}
                    <g
                      className={`eco-wheel-rotor${spinning ? ' is-spinning' : ''}`}
                      style={{
                        transform: `rotate(${rotationDeg}deg)`,
                        transformOrigin: `${CX}px ${CY}px`,
                        transitionDuration: spinning ? `${spinDurationMs}ms` : undefined,
                      }}
                    >
                      {segments.map((seg, i) => {
                        const centerDeg = i * sliceDeg
                        const startDeg = centerDeg - sliceDeg / 2
                        const endDeg = centerDeg + sliceDeg / 2
                        const sectorD = buildSectorPath(CX, CY, 160, 44, startDeg, endDeg)
                        const outerAccentD = buildArcPath(CX, CY, 154, startDeg + 2.5, endDeg - 2.5)
                        const numPos = polarToCartesian(CX, CY, 118, centerDeg)
                        const markPos = polarToCartesian(CX, CY, 78, centerDeg)
                        const isLanded = !spinning && landedIndex === i
                        const isJackpot = seg.rarity === 'legendary'
                        const isRare = seg.rarity === 'rare'
                        const isZero = seg.multiplier <= 0

                        const lightFill =
                          seg.tone === 'gold'
                            ? `url(#toneGold-${uid})`
                            : seg.tone === 'vermilion'
                              ? `url(#toneVermilion-${uid})`
                              : seg.tone === 'ink'
                                ? `url(#toneInk-${uid})`
                                : seg.tone === 'stone'
                                  ? `url(#toneStone-${uid})`
                                  : seg.tone === 'muted'
                                    ? `url(#toneMuted-${uid})`
                                    : `url(#tonePaper-${uid})`

                        const darkFill =
                          seg.tone === 'paper'
                            ? `url(#tonePaperDark-${uid})`
                            : seg.tone === 'stone'
                              ? `url(#toneStoneDark-${uid})`
                              : seg.tone === 'muted'
                                ? `url(#toneMutedDark-${uid})`
                                : lightFill

                        return (
                          <g
                            key={`${seg.key}-${i}`}
                            className={`eco-wheel-sector is-tone-${seg.tone}${isLanded ? ' is-landed' : ''}`}
                          >
                            {/* Light & Dark theme dual-layer gradient wedge */}
                            <path d={sectorD} fill={lightFill} className="eco-wheel-wedge-light" />
                            <path d={sectorD} fill={darkFill} className="eco-wheel-wedge-dark" />

                            {/* Subtle precision inner rim accent arc */}
                            <path
                              d={outerAccentD}
                              fill="none"
                              className="eco-wheel-sector-arc"
                              strokeWidth={isJackpot || isRare ? 2.4 : 1}
                            />

                            {/* Sector multiplier typography (bold horological tabular numerals) */}
                            <g transform={`translate(${numPos.x.toFixed(1)}, ${numPos.y.toFixed(1)}) rotate(${centerDeg})`}>
                              <text
                                x="0"
                                y="6"
                                textAnchor="middle"
                                className={`eco-wheel-sector-num eco-num${isJackpot ? ' is-lg' : ''}${isZero ? ' is-zero' : ''}`}
                              >
                                {formatMultiplier(seg.multiplier)}
                              </text>
                            </g>

                            {/* Geometric precision micro-emblem closer to hub (no text clutter!) */}
                            <g transform={`translate(${markPos.x.toFixed(1)}, ${markPos.y.toFixed(1)}) rotate(${centerDeg})`}>
                              {isJackpot ? (
                                <g>
                                  <polygon points="0,-8 6.4,0 0,8 -6.4,0" className="eco-wheel-glyph is-solid" />
                                  <polygon points="0,-3.6 2.8,0 0,3.6 -2.8,0" fill="#fae08c" />
                                </g>
                              ) : isRare ? (
                                <polygon points="0,-5.5 4.5,0 0,5.5 -4.5,0" className="eco-wheel-glyph is-outline" />
                              ) : isZero ? (
                                <line x1="-5" y1="0" x2="5" y2="0" className="eco-wheel-glyph is-dash" />
                              ) : (
                                <rect x="-2.2" y="-2.2" width="4.4" height="4.4" className="eco-wheel-glyph is-pip" />
                              )}
                            </g>
                          </g>
                        )
                      })}

                      {/* Crisp radial dividers & concentric watchmaker calibration rings */}
                      {segments.map((_, i) => {
                        const boundaryDeg = i * sliceDeg - sliceDeg / 2
                        const pIn = polarToCartesian(CX, CY, 44, boundaryDeg)
                        const pOut = polarToCartesian(CX, CY, 160, boundaryDeg)
                        const peg = polarToCartesian(CX, CY, 155, boundaryDeg)
                        return (
                          <g key={`div-${i}`}>
                            <line
                              x1={pIn.x}
                              y1={pIn.y}
                              x2={pOut.x}
                              y2={pOut.y}
                              stroke="rgba(16,16,20,0.52)"
                              strokeWidth="1.2"
                            />
                            {/* Machined steel mechanical pin at sector border */}
                            <circle cx={peg.x} cy={peg.y + 1.2} r="3.6" fill="rgba(0,0,0,0.35)" />
                            <circle
                              cx={peg.x}
                              cy={peg.y}
                              r="3.2"
                              fill={`url(#pegGrad-${uid})`}
                              stroke="#18181b"
                              strokeWidth="0.9"
                            />
                          </g>
                        )
                      })}

                      {/* Inner recessed gauge ring */}
                      <circle cx={CX} cy={CY} r="96" fill="none" stroke="rgba(128,128,140,0.22)" strokeWidth="0.8" strokeDasharray="2 3" />
                      <circle cx={CX} cy={CY} r="56" fill="none" stroke="rgba(128,128,140,0.28)" strokeWidth="1" />
                    </g>

                    {/* Static Recessed Dish Depth Shadow & Glass Specular Sheen */}
                    <circle cx={CX} cy={CY} r="160" fill={`url(#dialVignette-${uid})`} pointerEvents="none" />
                    <circle cx={CX} cy={CY} r="160" fill={`url(#specularSweep-${uid})`} pointerEvents="none" />
                    <circle cx={CX} cy={CY} r="160" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" pointerEvents="none" />

                    {/* Sculpted Multi-Tier Center Watchmaker Crown (Clickable to Spin!) */}
                    <g
                      className={`eco-wheel-crown${spinning || limitReached ? ' is-disabled' : ''}`}
                      onClick={() => void handleSpin()}
                      role="button"
                      tabIndex={spinning || limitReached ? -1 : 0}
                      aria-label={willUseTicket ? v2.wheel.spinFreeBtn : v2.wheel.spinBtn(bet, symbol)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          void handleSpin()
                        }
                      }}
                    >
                      <circle cx={CX} cy={CY + 3} r="44" fill="rgba(0,0,0,0.35)" />
                      <circle cx={CX} cy={CY} r="44" fill={`url(#crownRim-${uid})`} stroke="rgba(255,255,255,0.25)" strokeWidth="1.4" />
                      {/* 16 micro knurled notches on crown ring */}
                      {Array.from({ length: 16 }).map((_, idx) => {
                        const p1 = polarToCartesian(CX, CY, 36.5, idx * 22.5)
                        const p2 = polarToCartesian(CX, CY, 41.5, idx * 22.5)
                        return (
                          <line
                            key={idx}
                            x1={p1.x}
                            y1={p1.y}
                            x2={p2.x}
                            y2={p2.y}
                            stroke="rgba(255,255,255,0.32)"
                            strokeWidth="1.2"
                          />
                        )
                      })}
                      <circle cx={CX} cy={CY} r="33" fill={`url(#crownCore-${uid})`} stroke="#141418" strokeWidth="1.6" />
                      <circle cx={CX} cy={CY} r="28" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.9" />
                      {/* Inner Swiss architectural diamond + currency symbol */}
                      <polygon points="200,178 222,200 200,222 178,200" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
                      <text x={CX} y={CY + 5} textAnchor="middle" className="eco-wheel-hub-text eco-num">
                        {symbol}
                      </text>
                    </g>
                  </svg>
                </div>
                <span className="arc-pedestal-shadow is-wheel" aria-hidden="true" />
              </div>

            {/* Result Marquee + Chip Stake Controls */}
            <div
              className={`arc-wheel-marquee${
                lastResult
                  ? lastResult.payout > 0
                    ? ` is-win is-rarity-${lastResult.segment.rarity}`
                    : ' is-zero'
                  : ''
              }`}
            >
              {lastResult ? (
                lastResult.payout > 0 ? (
                  <div className="arc-wheel-win-banner eco-num">
                    <span className={`arc-rarity-pill is-rarity-${lastResult.segment.rarity}`}>
                      {formatMultiplier(lastResult.segment.multiplier)}
                    </span>
                    <strong>{localizeWheelSegmentLabel(language, lastResult.segment)}</strong>
                    <span className="arc-wheel-win-amt">
                      +{animatedWheelPayout} {symbol}
                    </span>
                  </div>
                ) : (
                  <span className="eco-num">
                    {v2.wheel.resultZero(localizeWheelSegmentLabel(language, lastResult.segment))}
                  </span>
                )
              ) : (
                <div className="arc-wheel-ready-copy">
                  <strong>{v2.wheel.readyTitle}</strong>
                  <span>{v2.wheel.readySub}</span>
                </div>
              )}
            </div>

            <div className="arc-stage-dock arc-wheel-dock">
              {freeTickets > 0 && (
                <div className="arc-wheel-ticket-pill">{v2.wheel.freeTicketHint(baseBet, symbol)}</div>
              )}

              <div className="arc-wheel-dock-row">
                <div className="arc-chip-grid is-dark">
                  {wCfg.betOptions.map(opt => (
                    <button
                      key={opt}
                      type="button"
                      disabled={spinning}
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

                <button
                  type="button"
                  className={`arc-trigger-btn is-primary arc-wheel-spin-cta${isCharging ? ' is-charging' : ''}`}
                  disabled={spinning || limitReached}
                  onPointerDown={handleChargeStart}
                  onPointerUp={handleChargeRelease}
                  onPointerLeave={stopChargingOnly}
                  onPointerCancel={stopChargingOnly}
                  onClick={e => {
                    // Keyboard activation (detail === 0) triggers immediate spin cleanly
                    if (e.detail === 0) {
                      void handleSpin(0)
                    } else if (!user) {
                      openAuthModal('login')
                    }
                  }}
                >
                  {isCharging && (
                    <span className="arc-charge-fill" style={{ width: `${chargePct}%` }} aria-hidden="true" />
                  )}
                  <FortuneWheelIcon size={16} />
                  <span>
                    {spinning
                      ? v2.wheel.spinningBtn
                      : isCharging
                        ? cab.wheelCharging(chargePct)
                        : willUseTicket
                          ? v2.wheel.spinFreeBtn
                          : v2.wheel.spinBtn(bet, symbol)}
                  </span>
                </button>
              </div>
              {!spinning && <span className="arc-wheel-hold-tip">{cab.wheelHoldHint}</span>}
            </div>
        </ArcadeGameViewport>
      )}
    </section>
  )
}
