import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import {
  ArcadeGridIcon,
  CheckIcon,
  CipherLockIcon,
  CloseIcon,
  FortuneWheelIcon,
  HiLoScaleIcon,
  MinePickIcon,
  MineShieldIcon,
  PlayingCardIcon,
  SoundOffIcon,
  SoundOnIcon,
  SparkHighlightIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { resolveEconomyError } from '../utils/i18n-economy'
import { getShanshiArcadeCopy } from '../utils/i18n-shanshi-arcade'
import { getShanshiArcadeV2Copy } from '../utils/i18n-shanshi-arcade-v2'
import { getUtilityItemsCopy } from '../utils/i18n-utility-items'
import { localizeQuarryPrize } from '../utils/i18n-shanshi-catalog'
import type { Language } from '../utils/languages'
import {
  ChipEmblem,
  DrawerCodexIcon,
  KeypadBackspaceGlyph,
  MineBombArt,
  MineDrillGlyph,
  MineGemArt,
  PickaxeToolSvg,
  QuarryAltarPedestal,
  QuarryCrystalArt,
  VaultLockCoreGlyph,
} from './ArcadeArtwork'
import { QuarryLootShowcase, QuarryPrizeMiniGlyph } from './QuarryLootArt'
import { ArcadeBlackjackGame } from './ArcadeBlackjackGame'
import type { ArcadeFxHandle } from './ArcadeFxCanvas'
import { ArcadeGameViewport } from './ArcadeGameViewport'
import { ArcadeHiLoGame } from './ArcadeHiLoGame'
import { ArcadeWheelGame } from './ArcadeWheelGame'
import { getArcadeCabinetCopy } from './arcadeCabinetI18n'
import { useArcadeTurbo } from './arcadeJuice'
import {
  playArcadeClick,
  playArcadeLoss,
  playArcadeWin,
  playChipClink,
  playMineExplosion,
  playMineSonarPing,
  playPickaxeHit,
  playStepSuccess,
  playVaultScanTick,
  playVaultUnlock,
  useArcadeSound,
} from './arcadeSound'
import {
  cashoutMinesGameApi,
  emitEconomyToast,
  emitRewardToast,
  fetchArcadeOverview,
  guessCodebreakerApi,
  playQuarryDrawApi,
  revealMinesTileApi,
  startCodebreakerApi,
  startMinesGameApi,
  subscribeEconomyChange,
  useEconomyConfig,
  type ArcadeOverviewResponse,
  type CodebreakerSession,
  type MinesSession,
  type QuarryDrawResult,
} from './economyApi'

export type ArcadeGameTab = 'quarry' | 'codebreaker' | 'mines' | 'wheel' | 'blackjack' | 'hilo'

interface ShanshiArcadePanelProps {
  language: Language
  initialGame?: string | null
  activeGame?: ArcadeGameTab
  balance?: number | null
  onGameChange?: (next: ArcadeGameTab) => void
  onOverviewSync?: (data: ArcadeOverviewResponse) => void
  hideHeaderBar?: boolean
}

function previewMinesMultiplier(mineCount: number, safeRevealed: number, houseEdgePct = 5, maxMultiplier = 12): number {
  const m = Math.max(1, Math.min(20, Math.round(Number(mineCount || 5))))
  const k = Math.max(0, Math.min(25 - m, Math.round(Number(safeRevealed || 0))))
  if (k === 0) return 1
  let survivalProb = 1
  for (let i = 0; i < k; i++) {
    survivalProb *= (25 - m - i) / (25 - i)
  }
  if (survivalProb <= 0) return maxMultiplier
  const edgeFactor = Math.max(0.5, (100 - Math.max(0, Math.min(35, Number(houseEdgePct || 5)))) / 100)
  const raw = (1 / survivalProb) * edgeFactor
  const capped = Math.min(Number(maxMultiplier || 12), Math.max(1.02, raw))
  return Math.round(capped * 100) / 100
}

const VALID_ARCADE_TABS = new Set<ArcadeGameTab>(['quarry', 'codebreaker', 'mines', 'wheel', 'blackjack', 'hilo'])
const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

function resolveInitialGameTab(raw?: string | null): ArcadeGameTab {
  if (raw && VALID_ARCADE_TABS.has(raw as ArcadeGameTab)) {
    return raw as ArcadeGameTab
  }
  return 'quarry'
}

export function ShanshiArcadePanel({
  language,
  initialGame,
  activeGame,
  balance = null,
  onGameChange,
  onOverviewSync,
  hideHeaderBar = false,
}: ShanshiArcadePanelProps) {
  const aCopy = useMemo(() => getShanshiArcadeCopy(language), [language])
  const v2 = useMemo(() => getShanshiArcadeV2Copy(language), [language])
  const cab = useMemo(() => getArcadeCabinetCopy(language), [language])
  const { user, openAuthModal, refreshSession } = useAuth()
  const { soundEnabled, toggleSound } = useArcadeSound()
  const { turbo } = useArcadeTurbo()
  const ecoCfg = useEconomyConfig()
  const symbol = ecoCfg?.currencySymbol || 'SS'

  const quarryFxRef = useRef<ArcadeFxHandle | null>(null)
  const quarryOreElRef = useRef<HTMLButtonElement | null>(null)
  const cbFxRef = useRef<ArcadeFxHandle | null>(null)
  const minesFxRef = useRef<ArcadeFxHandle | null>(null)
  const timersRef = useRef<number[]>([])

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter(t => t !== id)
      fn()
    }, ms)
    timersRef.current.push(id)
    return id
  }, [])

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach(id => window.clearTimeout(id))
    timersRef.current = []
  }, [])

  useEffect(() => () => clearAllTimers(), [clearAllTimers])

  const [arcade, setArcade] = useState<ArcadeOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [internalGameTab, setInternalGameTab] = useState<ArcadeGameTab>(() =>
    resolveInitialGameTab(activeGame ?? initialGame),
  )
  const [busy, setBusy] = useState(false)

  const gameTab = activeGame ?? internalGameTab
  const setGameTab = useCallback(
    (next: ArcadeGameTab) => {
      setInternalGameTab(next)
      onGameChange?.(next)
    },
    [onGameChange],
  )

  useEffect(() => {
    if (activeGame && VALID_ARCADE_TABS.has(activeGame)) {
      setInternalGameTab(activeGame)
    } else if (initialGame && VALID_ARCADE_TABS.has(initialGame as ArcadeGameTab)) {
      setInternalGameTab(initialGame as ArcadeGameTab)
    }
  }, [activeGame, initialGame])

  // Quarry interactive 3-strike choreography state
  const [lastQuarry, setLastQuarry] = useState<QuarryDrawResult | null>(null)
  const [quarryAnimating, setQuarryAnimating] = useState(false)
  const [quarryBurstKey, setQuarryBurstKey] = useState(0)
  const [quarryPhase, setQuarryPhase] = useState<'idle' | 'striking' | 'revealed'>('idle')
  const [quarryHits, setQuarryHits] = useState<0 | 1 | 2 | 3>(0)
  const [quarrySwingKey, setQuarrySwingKey] = useState(0)
  const [quarryHintRarity, setQuarryHintRarity] = useState<string | undefined>(undefined)
  const [quarryInfoOpen, setQuarryInfoOpen] = useState(false)
  const [quarryInfoTab, setQuarryInfoTab] = useState<'odds' | 'recent'>('odds')
  const pendingQuarryRef = useRef<{ prize: QuarryDrawResult; arcade: ArcadeOverviewResponse } | null>(null)
  const quarryAutoTimerRef = useRef<number | null>(null)
  const quarryHitsRef = useRef<number>(0)

  // Codebreaker state + sequential slot scan choreography
  const [cbSession, setCbSession] = useState<CodebreakerSession | null>(null)
  const [cbInput, setCbInput] = useState('')
  const [cbScanSlot, setCbScanSlot] = useState<number | null>(null)
  const [cbScanningGuess, setCbScanningGuess] = useState('')

  // Mines state + tactile sonar probing choreography
  const [minesSession, setMinesSession] = useState<MinesSession | null>(null)
  const [minesBet, setMinesBet] = useState(10)
  const [minesCount, setMinesCount] = useState(5)
  const [minesShakeKey, setMinesShakeKey] = useState(0)
  const [probingTile, setProbingTile] = useState<number | null>(null)

  const syncFromArcade = useCallback(
    (res: ArcadeOverviewResponse) => {
      setArcade(res)
      onOverviewSync?.(res)
      if (res.activeCodebreaker) setCbSession(res.activeCodebreaker)
      if (res.activeMines) setMinesSession(res.activeMines)
      if (res.config.mines.betOptions.length && !res.config.mines.betOptions.includes(minesBet)) {
        setMinesBet(res.config.mines.betOptions[0])
      }
      if (res.config.mines.mineOptions.length && !res.config.mines.mineOptions.includes(minesCount)) {
        setMinesCount(res.config.mines.mineOptions[Math.min(1, res.config.mines.mineOptions.length - 1)])
      }
    },
    [minesBet, minesCount, onOverviewSync],
  )

  const load = useCallback(async () => {
    try {
      const res = await fetchArcadeOverview()
      setLoadError('')
      syncFromArcade(res)
    } catch (err) {
      const msg = resolveEconomyError(language, err instanceof Error ? err.message : 'load_failed')
      setLoadError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [language, syncFromArcade])

  useEffect(() => {
    void load()
    return subscribeEconomyChange(() => void load())
  }, [load, user?.id])

  const clearQuarryAutoTimer = useCallback(() => {
    if (quarryAutoTimerRef.current !== null) {
      window.clearTimeout(quarryAutoTimerRef.current)
      quarryAutoTimerRef.current = null
    }
  }, [])

  useEffect(() => () => clearQuarryAutoTimer(), [clearQuarryAutoTimer])

  const revealPendingQuarry = useCallback(async () => {
    clearQuarryAutoTimer()
    const payload = pendingQuarryRef.current
    pendingQuarryRef.current = null
    if (!payload) {
      setQuarryPhase('idle')
      setQuarryAnimating(false)
      setBusy(false)
      return
    }
    const { prize, arcade: nextArcade } = payload
    setLastQuarry(prize)
    setQuarryPhase('revealed')
    setQuarryBurstKey(k => k + 1)
    syncFromArcade(nextArcade)
    setBusy(false)
    scheduleTimer(() => setQuarryAnimating(false), 380)

    const pt = quarryFxRef.current?.resolvePoint(quarryOreElRef.current) ?? { x: 320, y: 200 }
    const oreH = quarryOreElRef.current?.offsetHeight ?? 180
    const floatTopY = Math.max(46, pt.y - Math.max(96, oreH * 0.56))
    const label = localizeQuarryPrize(language, prize)
    const rarityLabel = aCopy.rarityLabels[prize.rarity] || prize.rarity
    if (prize.rarity === 'legendary' || prize.rarity === 'rare' || prize.rarity === 'uncommon') {
      quarryFxRef.current?.burstLootPillar(pt.x, pt.y, prize.rarity)
    } else {
      quarryFxRef.current?.burstRockSparks(pt.x, pt.y, 3, prize.rarity)
    }
    if (prize.coinsWon > 0) {
      quarryFxRef.current?.burstCoinFountain(pt.x, pt.y + 10, prize.rarity === 'legendary' ? 38 : 20)
      quarryFxRef.current?.spawnFloatText(
        pt.x,
        floatTopY,
        `+${prize.coinsWon} ${symbol}`,
        prize.rarity === 'legendary' ? 'gold' : prize.rarity === 'rare' ? 'accent' : 'emerald',
      )
    } else {
      quarryFxRef.current?.spawnFloatText(
        pt.x,
        floatTopY,
        rarityLabel,
        prize.rarity === 'legendary' ? 'gold' : prize.rarity === 'rare' ? 'accent' : 'emerald',
      )
    }

    playArcadeWin(
      prize.rarity === 'legendary' ? 'jackpot' : prize.rarity === 'rare' ? 'big' : 'small',
    )
    if (prize.coinsWon > 0) {
      emitRewardToast({
        message: `${aCopy.tabQuarry} · ${label}`,
        delta: prize.coinsWon,
        unit: symbol,
        meta: rarityLabel,
        icon: 'coin',
      })
    } else {
      emitRewardToast({
        message: aCopy.quarry.toastItem(label),
        badge: label,
        meta: rarityLabel,
        icon: prize.kind === 'medal' ? 'medal' : 'spark',
      })
    }
    await refreshSession()
  }, [aCopy, clearQuarryAutoTimer, language, refreshSession, scheduleTimer, symbol, syncFromArcade])

  const executeQuarryStrike = useCallback(() => {
    const pending = pendingQuarryRef.current
    if (!pending) return
    clearQuarryAutoTimer()

    const nextHit = Math.min(3, quarryHitsRef.current + 1) as 1 | 2 | 3
    quarryHitsRef.current = nextHit
    setQuarryHits(nextHit)
    setQuarrySwingKey(k => k + 1)
    setQuarryAnimating(true)

    const pt = quarryFxRef.current?.resolvePoint(quarryOreElRef.current) ?? { x: 320, y: 200 }
    playPickaxeHit(nextHit)
    quarryFxRef.current?.burstRockSparks(pt.x, pt.y, nextHit, nextHit >= 2 ? pending.prize.rarity : undefined)

    if (nextHit >= 3) {
      scheduleTimer(() => {
        void revealPendingQuarry()
      }, turbo ? 90 : 190)
    } else {
      const autoDelay = turbo ? 180 : 620
      quarryAutoTimerRef.current = window.setTimeout(() => {
        executeQuarryStrike()
      }, autoDelay)
    }
  }, [clearQuarryAutoTimer, revealPendingQuarry, scheduleTimer, turbo])

  // Spacebar support for tactile quarry striking while an ore block is active
  useEffect(() => {
    if (gameTab !== 'quarry' || quarryPhase !== 'striking') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        const target = e.target as HTMLElement | null
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
        e.preventDefault()
        executeQuarryStrike()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [executeQuarryStrike, gameTab, quarryPhase])

  // ── 1. Quarry Blind Box (Interactive 3-Strike Pickaxe Choreography) ──
  async function handleQuarryDraw() {
    if (quarryPhase === 'striking' && pendingQuarryRef.current) {
      executeQuarryStrike()
      return
    }
    if (!user) {
      openAuthModal('login')
      return
    }
    if (busy) return
    setBusy(true)
    setLastQuarry(null)
    setQuarryPhase('striking')
    quarryHitsRef.current = 0
    setQuarryHits(0)
    setQuarryHintRarity(undefined)
    setQuarryAnimating(true)
    try {
      const res = await playQuarryDrawApi()
      pendingQuarryRef.current = { prize: res.prize, arcade: res.arcade }
      setQuarryHintRarity(res.prize.rarity)
      executeQuarryStrike()
    } catch (err) {
      clearQuarryAutoTimer()
      pendingQuarryRef.current = null
      setQuarryPhase('idle')
      setQuarryHits(0)
      quarryHitsRef.current = 0
      setQuarryAnimating(false)
      setBusy(false)
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    }
  }

  // ── 2. Swiss Codebreaker ──
  async function handleStartCodebreaker() {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (busy) return
    setBusy(true)
    playArcadeClick()
    try {
      const res = await startCodebreakerApi()
      setCbSession(res.session)
      setCbInput('')
      syncFromArcade(res.arcade)
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusy(false)
    }
  }

  const submitCodebreakerGuess = useCallback(
    async (rawGuess: string) => {
      if (!cbSession || cbSession.status !== 'active' || busy) return
      const clean = rawGuess.trim()
      if (!/^\d{4}$/.test(clean) || new Set(clean).size !== 4) {
        toast.error(resolveEconomyError(language, 'invalid_code_guess'))
        return
      }
      setBusy(true)
      setCbScanningGuess(clean)
      const stepMs = turbo ? 40 : 115

      // Sequential electronic scanner sweep across 4 digits while server validates
      const scanPromise = new Promise<void>(resolve => {
        for (let slot = 0; slot < 4; slot++) {
          scheduleTimer(() => {
            setCbScanSlot(slot)
            playVaultScanTick(slot)
          }, slot * stepMs)
        }
        scheduleTimer(() => {
          setCbScanSlot(null)
          resolve()
        }, 4 * stepMs + (turbo ? 20 : 60))
      })

      try {
        const [res] = await Promise.all([guessCodebreakerApi(cbSession.sessionId, clean), scanPromise])
        setCbScanningGuess('')
        setCbSession(res.session)
        setCbInput('')
        syncFromArcade(res.arcade)
        if (res.won) {
          playVaultUnlock()
          const center = cbFxRef.current?.resolvePoint(null) ?? { x: 360, y: 180 }
          cbFxRef.current?.burstLootPillar(center.x, center.y, 'legendary')
          cbFxRef.current?.burstCoinFountain(center.x, center.y + 20, 28)
          cbFxRef.current?.spawnFloatText(center.x, center.y - 24, `+${res.payout} ${symbol}`, 'gold')
          emitRewardToast({
            message: aCopy.tabCodebreaker,
            delta: res.payout,
            unit: symbol,
            meta: res.session.attempts.length ? `${res.session.attempts.length} ${aCopy.codebreaker.stepsUnit}` : undefined,
            icon: 'coin',
          })
          await refreshSession()
        } else if (res.session.status === 'lost') {
          playArcadeLoss()
          emitEconomyToast(aCopy.codebreaker.toastLost(res.session.secret || ''), 'neutral')
        } else {
          const lastAttempt = res.session.attempts[res.session.attempts.length - 1]
          if (lastAttempt && lastAttempt.bulls > 0) {
            playStepSuccess(lastAttempt.bulls + 1)
          }
        }
      } catch (err) {
        setCbScanSlot(null)
        setCbScanningGuess('')
        toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
      } finally {
        setBusy(false)
      }
    },
    [aCopy, busy, cbSession, language, refreshSession, scheduleTimer, symbol, syncFromArcade, turbo],
  )

  const handleKeypadDigit = useCallback(
    (digit: string) => {
      if (!cbSession || cbSession.status !== 'active' || busy) return
      setCbInput(prev => {
        if (prev.length >= 4 || prev.includes(digit)) return prev
        playArcadeClick()
        return prev + digit
      })
    },
    [busy, cbSession],
  )

  const handleKeypadBackspace = useCallback(() => {
    if (!cbSession || cbSession.status !== 'active' || busy) return
    setCbInput(prev => {
      if (!prev) return prev
      playArcadeClick()
      return prev.slice(0, -1)
    })
  }, [busy, cbSession])

  const handleKeypadClear = useCallback(() => {
    if (!cbSession || cbSession.status !== 'active' || busy) return
    setCbInput(prev => {
      if (!prev) return prev
      playArcadeClick()
      return ''
    })
  }, [busy, cbSession])

  // Direct physical keyboard support while playing Codebreaker
  useEffect(() => {
    if (gameTab !== 'codebreaker' || !cbSession || cbSession.status !== 'active') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        handleKeypadDigit(e.key)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        handleKeypadBackspace()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        handleKeypadClear()
      } else if (e.key === 'Enter' && cbInput.length === 4) {
        e.preventDefault()
        void submitCodebreakerGuess(cbInput)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    cbInput,
    cbSession,
    gameTab,
    handleKeypadBackspace,
    handleKeypadClear,
    handleKeypadDigit,
    submitCodebreakerGuess,
  ])

  // Digits proven absent from any 0A0B attempt (helpful tactile deduction highlight)
  const eliminatedCbDigits = useMemo(() => {
    const out = new Set<string>()
    if (!cbSession) return out
    for (const att of cbSession.attempts) {
      if (att.bulls === 0 && att.cows === 0) {
        for (const ch of att.guess) out.add(ch)
      }
    }
    return out
  }, [cbSession])

  // ── 3. Shanshi Mines (Tactile Sonar Probing -> Gem Sparkle / Mine Detonation) ──
  async function handleStartMines() {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (busy) return
    setBusy(true)
    playChipClink()
    try {
      const res = await startMinesGameApi(minesBet, minesCount)
      setProbingTile(null)
      setMinesSession(res.session)
      syncFromArcade(res.arcade)
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusy(false)
    }
  }

  async function handleRevealTile(idx: number, tileEl?: HTMLElement | null) {
    if (!minesSession || minesSession.status !== 'active' || busy) return
    if (minesSession.revealed.includes(idx)) return
    setBusy(true)
    setProbingTile(idx)
    playMineSonarPing()

    const tileRect = tileEl ? tileEl.getBoundingClientRect() : null
    const probeMs = turbo ? 110 : 370
    const probeDelay = new Promise<void>(resolve => {
      scheduleTimer(resolve, probeMs)
    })

    try {
      const [res] = await Promise.all([revealMinesTileApi(minesSession.sessionId, idx), probeDelay])
      setProbingTile(null)
      setMinesSession(res.session)
      syncFromArcade(res.arcade)
      const pt = minesFxRef.current?.resolvePoint(tileRect) ?? { x: 320, y: 220 }

      if (res.shieldTriggered) {
        const uCopy = getUtilityItemsCopy(language)
        playStepSuccess(Math.max(1, res.session.revealed.length + 1))
        minesFxRef.current?.burstGemSparkle(pt.x, pt.y, 6)
        minesFxRef.current?.spawnFloatText(pt.x, pt.y - 14, uCopy.minesTileDefusedLabel, 'emerald')
        emitEconomyToast(
          uCopy.minesShieldTriggeredToast(Number(res.minesShieldRemaining ?? res.arcade?.userStats?.minesShieldCharges ?? 0)),
          'accent',
        )
        void refreshSession()
      } else if (res.hitMine) {
        setMinesShakeKey(k => k + 1)
        playMineExplosion()
        minesFxRef.current?.burstExplosion(pt.x, pt.y)
        minesFxRef.current?.spawnFloatText(pt.x, pt.y - 12, 'BOOM!', 'danger')
        emitEconomyToast(aCopy.mines.toastHitMine, 'danger')
      } else if (res.autoCashedOut) {
        playArcadeWin('jackpot')
        minesFxRef.current?.burstLootPillar(pt.x, pt.y, 'legendary')
        minesFxRef.current?.burstCoinFountain(pt.x, pt.y, 34)
        minesFxRef.current?.spawnFloatText(pt.x, pt.y - 18, `+${res.payout} ${symbol}`, 'gold')
        emitRewardToast({
          message: aCopy.tabMines,
          delta: res.payout,
          unit: symbol,
          meta: res.session.currentMultiplier ? `×${res.session.currentMultiplier}` : undefined,
          icon: 'coin',
        })
        await refreshSession()
      } else {
        playStepSuccess(res.session.revealed.length)
        minesFxRef.current?.burstGemSparkle(pt.x, pt.y, res.session.revealed.length)
        minesFxRef.current?.spawnFloatText(
          pt.x,
          pt.y - 14,
          `${res.session.currentMultiplier.toFixed(2)}×`,
          'gold',
        )
      }
    } catch (err) {
      setProbingTile(null)
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCashoutMines() {
    if (!minesSession || minesSession.status !== 'active' || minesSession.revealed.length === 0 || busy) return
    setBusy(true)
    try {
      const res = await cashoutMinesGameApi(minesSession.sessionId)
      setMinesSession(res.session)
      syncFromArcade(res.arcade)
      const pt = minesFxRef.current?.resolvePoint(null) ?? { x: 340, y: 240 }
      minesFxRef.current?.burstCoinFountain(pt.x, pt.y + 30, res.multiplier >= 3 ? 36 : 22)
      minesFxRef.current?.spawnFloatText(pt.x, pt.y - 12, `+${res.payout} ${symbol}`, 'emerald')
      playArcadeWin(res.multiplier >= 3 ? 'big' : 'small')
      emitRewardToast({
        message: aCopy.tabMines,
        delta: res.payout,
        unit: symbol,
        meta: `×${res.multiplier}`,
        icon: 'coin',
      })
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !arcade) {
    return <div className="eco-loading">{aCopy.loading}</div>
  }

  if (!arcade) {
    return (
      <section className="eco-panel">
        <div className="eco-empty">
          <p style={{ margin: 0 }}>{loadError || aCopy.loadFailed}</p>
          <button
            type="button"
            className="eco-btn eco-btn-sm eco-btn-accent"
            style={{ marginTop: 12 }}
            onClick={() => {
              setLoading(true)
              setLoadError('')
              void load()
            }}
          >
            {aCopy.retry}
          </button>
        </div>
      </section>
    )
  }

  if (!arcade.enabled) {
    return (
      <div className="eco-panel">
        <div className="eco-empty">{aCopy.disabled}</div>
      </div>
    )
  }

  const gCfg = arcade.config
  const uStats = arcade.userStats
  const totalWeight = gCfg.quarry.prizes.reduce((acc, p) => acc + Math.max(0, p.weight), 0) || 1
  const activeMinesCount = minesSession && minesSession.status === 'active' ? minesSession.mineCount : minesCount
  const minesSafeTotal = Math.max(1, 25 - activeMinesCount)
  const minesFirstMult = previewMinesMultiplier(
    minesCount,
    1,
    gCfg.mines.houseEdgePct,
    gCfg.mines.maxPayoutMultiplier,
  )
  const cbIsActive = Boolean(cbSession && cbSession.status === 'active')
  const cbStepIndex = cbSession ? cbSession.attempts.length + 1 : 1
  const minesIsActive = Boolean(minesSession && minesSession.status === 'active')
  const minesSafeRemaining = minesIsActive
    ? Math.max(0, minesSafeTotal - (minesSession?.revealed.length || 0))
    : 25 - minesCount
  const minesLiveMult = minesIsActive ? minesSession?.currentMultiplier || 1 : 1
  const minesNextMult = minesIsActive ? minesSession?.nextMultiplier || minesFirstMult : minesFirstMult

  const quarryPityPct = uStats
    ? Math.min(100, Math.round((uStats.quarryPityProgress / Math.max(1, uStats.quarryPityThreshold)) * 100))
    : 0
  const quarryPityReady = Boolean(uStats && uStats.quarryPityProgress + 1 >= uStats.quarryPityThreshold)

  return (
    <div className="eco-hub-section">
      {/* Arcade Selector + Personal Stats Strip (hidden when hosted inside standalone ShanshiArcadePage) */}
      {!hideHeaderBar && (
        <div className="eco-arcade-head-bar">
          <div className="eco-arcade-tabs-scroll">
            <div className="eco-seg-group eco-arcade-seg-group" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={gameTab === 'quarry'}
                className={`eco-seg-btn${gameTab === 'quarry' ? ' is-active' : ''}`}
                onClick={() => setGameTab('quarry')}
              >
                <MinePickIcon size={12} />
                <span>{aCopy.tabQuarry}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={gameTab === 'codebreaker'}
                className={`eco-seg-btn${gameTab === 'codebreaker' ? ' is-active' : ''}`}
                onClick={() => setGameTab('codebreaker')}
              >
                <CipherLockIcon size={12} />
                <span>{aCopy.tabCodebreaker}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={gameTab === 'mines'}
                className={`eco-seg-btn${gameTab === 'mines' ? ' is-active' : ''}`}
                onClick={() => setGameTab('mines')}
              >
                <ArcadeGridIcon size={12} />
                <span>{aCopy.tabMines}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={gameTab === 'wheel'}
                className={`eco-seg-btn${gameTab === 'wheel' ? ' is-active' : ''}`}
                onClick={() => setGameTab('wheel')}
              >
                <FortuneWheelIcon size={12} />
                <span>{v2.tabWheel}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={gameTab === 'blackjack'}
                className={`eco-seg-btn${gameTab === 'blackjack' ? ' is-active' : ''}`}
                onClick={() => setGameTab('blackjack')}
              >
                <PlayingCardIcon size={12} />
                <span>{v2.tabBlackjack}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={gameTab === 'hilo'}
                className={`eco-seg-btn${gameTab === 'hilo' ? ' is-active' : ''}`}
                onClick={() => setGameTab('hilo')}
              >
                <HiLoScaleIcon size={12} />
                <span>{v2.tabHilo}</span>
              </button>
            </div>
          </div>

          <div className="eco-arcade-mini-stats eco-num">
            {uStats && (
              <>
                <span className="eco-arcade-stat-chip">
                  <span className="eco-muted">{aCopy.statPlays}</span>
                  <strong>{uStats.totalPlays}</strong>
                </span>
                <span className="eco-arcade-stat-chip">
                  <span className="eco-muted">{aCopy.statNet}</span>
                  <strong className={uStats.netProfit >= 0 ? 'eco-pos' : 'eco-neg'}>
                    {uStats.netProfit >= 0 ? `+${uStats.netProfit}` : uStats.netProfit} {symbol}
                  </strong>
                </span>
              </>
            )}
            <button
              type="button"
              className={`eco-arcade-stat-chip eco-arcade-sound-chip${soundEnabled ? ' is-on' : ' is-off'}`}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? v2.sound.ariaOn : v2.sound.ariaOff}
              onClick={() => toggleSound()}
            >
              {soundEnabled ? <SoundOnIcon size={13} /> : <SoundOffIcon size={13} />}
              <span>{soundEnabled ? v2.sound.on : v2.sound.off}</span>
            </button>
          </div>
        </div>
      )}

      {/* ── GAME 1: QUARRY BLIND BOX (IMMERSIVE ORE VAULT CABINET) ── */}
      {gameTab === 'quarry' && (
        <section className="eco-panel eco-game-panel arc-cabinet-panel">
          <div className="eco-panel-head arc-cabinet-head is-atelier-slim">
            <p className="eco-muted-line">
              {aCopy.quarry.desc(gCfg.quarry.cost, symbol, gCfg.quarry.pityThreshold)}
            </p>
            {uStats && (
              <span className="eco-kind-tag eco-num">
                {aCopy.todayCounter(uStats.quarryToday, uStats.quarryLimit)}
              </span>
            )}
          </div>

          {!gCfg.quarry.enabled ? (
            <div className="eco-empty">{aCopy.quarry.paused}</div>
          ) : (
            <ArcadeGameViewport
              language={language}
              variant="cabinet"
              title={aCopy.quarry.title}
              stageCode={aCopy.quarry.title}
              icon={<MinePickIcon size={15} />}
              symbol={symbol}
              balance={balance}
              todayPill={uStats ? aCopy.todayCounter(uStats.quarryToday, uStats.quarryLimit) : null}
              fxHandleRef={quarryFxRef}
              className={`arc-quarry-chamber${quarryAnimating ? ' is-shaking' : ''}${
                quarryPhase === 'striking' ? ' is-striking' : ''
              }${quarryPhase === 'revealed' && lastQuarry ? ` is-revealed is-rarity-${lastQuarry.rarity}` : ''}`}
              hudLeftExtra={
                quarryPityReady ? (
                  <span className="arc-hud-pill is-gold">
                    <SparkHighlightIcon size={11} />
                    <span>{cab.quarryPityReady}</span>
                  </span>
                ) : null
              }
              hudRightExtra={
                <button
                  type="button"
                  className="arc-hud-btn eco-num"
                  onClick={() => {
                    playArcadeClick()
                    setQuarryInfoOpen(true)
                  }}
                >
                  <DrawerCodexIcon size={13} />
                  <span>{cab.quarryCodexBtn}</span>
                </button>
              }
              overlayOpen={quarryInfoOpen}
              overlayTitle={cab.quarryCodexBtn}
              onCloseOverlay={() => setQuarryInfoOpen(false)}
              overlayContent={
                <div className="arc-overlay-stack">
                  <div className="arc-overlay-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={quarryInfoTab === 'odds'}
                      className={`arc-overlay-tab-btn${quarryInfoTab === 'odds' ? ' is-active' : ''}`}
                      onClick={() => setQuarryInfoTab('odds')}
                    >
                      {aCopy.quarry.oddsHeading}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={quarryInfoTab === 'recent'}
                      className={`arc-overlay-tab-btn${quarryInfoTab === 'recent' ? ' is-active' : ''}`}
                      onClick={() => setQuarryInfoTab('recent')}
                    >
                      {cab.recentTab}
                    </button>
                  </div>

                  {quarryInfoTab === 'odds' ? (
                    <div className="arc-codex-list is-dark">
                      {gCfg.quarry.prizes.map(p => {
                        const pct = (p.weight / totalWeight) * 100
                        return (
                          <div key={p.key} className={`arc-codex-row is-dark is-rarity-${p.rarity}`}>
                            <span className="arc-codex-bar" style={{ width: `${Math.min(100, Math.max(4, pct * 2.2))}%` }} />
                            <QuarryPrizeMiniGlyph prize={p} />
                            <span className="arc-codex-name">{localizeQuarryPrize(language, p)}</span>
                            <span className="arc-codex-pct eco-num">{pct.toFixed(1)}%</span>
                          </div>
                        )
                      })}
                    </div>
                  ) : arcade.recentQuarry.length > 0 ? (
                    <div className="arc-overlay-log-list">
                      {arcade.recentQuarry.slice(0, 10).map(r => (
                        <div key={r.id} className="arc-overlay-log-row">
                          <span className="arc-overlay-log-item">
                            <QuarryPrizeMiniGlyph prize={r.prize} />
                            <span>{localizeQuarryPrize(language, r.prize)}</span>
                          </span>
                          <span className="eco-num arc-overlay-log-time">{r.createdAt.slice(11, 16)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="arc-overlay-empty">{aCopy.quarry.unopenedTitle}</div>
                  )}
                </div>
              }
            >
              <div className="arc-quarry-center" key={quarryBurstKey}>
                <button
                  ref={quarryOreElRef}
                  type="button"
                  className={`arc-quarry-ore-hitbox${quarryPhase === 'striking' ? ' is-interactive' : ''}${
                    quarryPhase === 'revealed' && lastQuarry ? ' is-loot-showcase' : ''
                  }`}
                  onClick={() => {
                    if (quarryPhase === 'striking') {
                      executeQuarryStrike()
                    } else if (!busy) {
                      void handleQuarryDraw()
                    }
                  }}
                  aria-label={
                    quarryPhase === 'striking'
                      ? cab.quarryTapStrike(Math.max(1, 3 - quarryHits))
                      : aCopy.quarry.drawBtn(gCfg.quarry.cost, symbol)
                  }
                >
                  {quarryPhase === 'revealed' && lastQuarry ? (
                    <div className="arc-quarry-loot-reveal" key={`loot-${quarryBurstKey}`}>
                      <QuarryLootShowcase
                        prize={lastQuarry}
                        label={localizeQuarryPrize(language, lastQuarry)}
                        symbol={symbol}
                      />
                    </div>
                  ) : (
                    <div className="arc-quarry-ore-stage" key={`hit-${quarrySwingKey}`}>
                      <QuarryCrystalArt
                        size={164}
                        rarity={undefined}
                        hintRarity={quarryHintRarity}
                        crackStage={quarryPhase === 'striking' ? quarryHits : 0}
                        cracking={quarryAnimating || quarryPhase === 'striking'}
                        opened={false}
                      />
                      {quarryPhase === 'striking' && (
                        <span className="arc-quarry-pickaxe-arm is-swing" key={`px-${quarrySwingKey}`}>
                          <PickaxeToolSvg size={84} />
                        </span>
                      )}
                    </div>
                  )}
                  <QuarryAltarPedestal
                    rarity={
                      quarryPhase === 'revealed'
                        ? lastQuarry?.rarity
                        : quarryPhase === 'striking'
                          ? quarryHintRarity
                          : undefined
                    }
                    active={quarryPhase !== 'idle'}
                  />
                </button>

                {/* 3-Segment Ore Shell Integrity Bar during Active Striking */}
                {quarryPhase === 'striking' && (
                  <div className="arc-ore-hp-wrap eco-num" aria-live="polite">
                    <div className="arc-ore-hp-head">
                      <span>{cab.quarryOreHp}</span>
                      <strong>{Math.max(0, 3 - quarryHits)} / 3</strong>
                    </div>
                    <div className="arc-ore-hp-segs">
                      {[0, 1, 2].map(seg => (
                        <i key={seg} className={seg < 3 - quarryHits ? 'is-intact' : 'is-broken'} />
                      ))}
                    </div>
                  </div>
                )}

                <div className="arc-quarry-readout">
                  {quarryPhase === 'striking' ? (
                    <>
                      <strong className="arc-quarry-loot-title is-strike-prompt">
                        {cab.quarryTapStrike(Math.max(1, 3 - quarryHits))}
                      </strong>
                      <span className="arc-stage-sub">{cab.quarryAutoCrackHint}</span>
                    </>
                  ) : lastQuarry ? (
                    <>
                      <span className={`arc-rarity-pill is-rarity-${lastQuarry.rarity} eco-num`}>
                        {aCopy.rarityLabels[lastQuarry.rarity] || lastQuarry.rarity.toUpperCase()}
                      </span>
                      <strong className="arc-quarry-loot-title">
                        {localizeQuarryPrize(language, lastQuarry)}
                      </strong>
                      <div className="arc-quarry-loot-sub eco-num">
                        {lastQuarry.coinsWon > 0 && `+${lastQuarry.coinsWon} ${symbol}`}
                        {lastQuarry.itemWon && aCopy.quarry.addedBag}
                        {lastQuarry.medalWon && aCopy.quarry.unlockedMedals}
                        {lastQuarry.isPityHit && aCopy.quarry.pityHitSuffix}
                      </div>
                    </>
                  ) : (
                    <>
                      <strong className="arc-quarry-loot-title">{aCopy.quarry.unopenedTitle}</strong>
                      <span className="arc-stage-sub">{cab.quarryCrackHint}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Integrated In-Stage Pity Energy Gauge + Heavy Arcade Trigger */}
              <div className="arc-stage-dock arc-quarry-dock">
                {uStats && (
                  <div className="arc-pity-meter">
                    <div className="arc-pity-head eco-num">
                      <span>{aCopy.quarry.pityLabel}</span>
                      <strong>
                        {uStats.quarryPityProgress} / {uStats.quarryPityThreshold}
                      </strong>
                    </div>
                    <div className="arc-energy-track">
                      <div className="arc-energy-fill" style={{ width: `${quarryPityPct}%` }} />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className={`arc-trigger-btn is-primary arc-quarry-cta${quarryPhase === 'striking' ? ' is-striking-btn' : ''}`}
                  disabled={
                    quarryPhase === 'striking'
                      ? !pendingQuarryRef.current
                      : busy || Boolean(uStats && uStats.quarryToday >= uStats.quarryLimit)
                  }
                  onClick={() => void handleQuarryDraw()}
                >
                  <MinePickIcon size={16} />
                  <span>
                    {quarryPhase === 'striking'
                      ? cab.quarryTapStrike(Math.max(1, 3 - quarryHits))
                      : busy
                        ? aCopy.quarry.drawingBtn
                        : aCopy.quarry.drawBtn(gCfg.quarry.cost, symbol)}
                  </span>
                </button>
              </div>
            </ArcadeGameViewport>
          )}
        </section>
      )}

      {/* ── GAME 2: SWISS CODEBREAKER (ELECTRONIC VAULT TERMINAL + TACTILE KEYPAD) ── */}
      {gameTab === 'codebreaker' && (
        <section className="eco-panel eco-game-panel arc-cabinet-panel">
          <div className="eco-panel-head arc-cabinet-head is-atelier-slim">
            <p className="eco-muted-line">
              {aCopy.codebreaker.desc(gCfg.codebreaker.cost, symbol, gCfg.codebreaker.maxAttempts)}
            </p>
            {uStats && (
              <span className="eco-kind-tag eco-num">
                {aCopy.todayCounter(uStats.codebreakerToday, uStats.codebreakerLimit)}
              </span>
            )}
          </div>

          {!gCfg.codebreaker.enabled ? (
            <div className="eco-empty">{aCopy.codebreaker.paused}</div>
          ) : (
            <ArcadeGameViewport
              language={language}
              variant="cabinet"
              ambientMode="vault"
              title={aCopy.codebreaker.title}
              stageCode={aCopy.codebreaker.title}
              icon={<CipherLockIcon size={15} />}
              symbol={symbol}
              balance={balance}
              todayPill={uStats ? aCopy.todayCounter(uStats.codebreakerToday, uStats.codebreakerLimit) : null}
              fxHandleRef={cbFxRef}
              className={`arc-cb-terminal${cbScanSlot !== null ? ' is-scanning' : ''}`}
              hudLeftExtra={
                <span className={`arc-cb-state-pill eco-num${cbIsActive ? ' is-live' : cbSession?.status === 'won' ? ' is-won' : cbSession?.status === 'lost' ? ' is-lost' : ''}`}>
                  {cbScanSlot !== null
                    ? cab.cbScanning
                    : cbIsActive
                      ? aCopy.codebreaker.statusActive(
                          Math.min(cbSession!.attempts.length + 1, cbSession!.maxAttempts),
                          cbSession!.maxAttempts,
                        )
                      : cbSession?.status === 'won'
                        ? cab.winStamp
                        : cbSession?.status === 'lost'
                          ? cab.loseStamp
                          : aCopy.codebreaker.statusIdle}
                </span>
              }
            >
              {/* Top Vault LCD Lock Display + Mechanical Vault Dial + Live Step Bounty Ladder */}
              <div className="arc-cb-lcd-bar">
                <div className="arc-cb-lock-display">
                  <div className="arc-cb-lock-cluster">
                    <VaultLockCoreGlyph
                      size={52}
                      filledCount={cbScanningGuess ? 4 : cbInput.length}
                      status={
                        cbScanSlot !== null
                          ? 'scanning'
                          : cbSession?.status === 'won'
                            ? 'won'
                            : cbSession?.status === 'lost'
                              ? 'lost'
                              : cbIsActive
                                ? 'active'
                                : 'idle'
                      }
                    />
                    <div className="arc-cb-lcd-slots eco-num" aria-live="polite">
                    {[0, 1, 2, 3].map(slotIdx => {
                      const activeDigits = cbScanningGuess || cbInput
                      const revealedChar =
                        cbSession && cbSession.status !== 'active' && cbSession.secret
                          ? cbSession.secret[slotIdx]
                          : cbIsActive
                            ? activeDigits[slotIdx] || ''
                            : ''
                      const isCursor = cbIsActive && cbScanSlot === null && cbInput.length === slotIdx
                      const isScanningSlot = cbScanSlot === slotIdx
                      return (
                        <span
                          key={slotIdx}
                          className={`arc-cb-lcd-digit${revealedChar ? ' has-val' : ''}${isCursor ? ' is-cursor' : ''}${
                            isScanningSlot ? ' is-scan-hit' : ''
                          }${
                            cbSession?.status === 'won'
                              ? ' is-won'
                              : cbSession?.status === 'lost'
                                ? ' is-lost'
                                : ''
                          }`}
                        >
                          {revealedChar || (cbIsActive ? '_' : '?')}
                        </span>
                      )
                    })}
                    </div>
                  </div>
                </div>

                {/* 4-Tier Bounty Ladder */}
                <div className="arc-cb-ladder eco-num">
                  {[
                    { label: `1–3 ${aCopy.codebreaker.stepsUnit}`, val: gCfg.codebreaker.rewardStep1_3, active: cbIsActive && cbStepIndex <= 3, top: true },
                    { label: `4 ${aCopy.codebreaker.stepsUnit}`, val: gCfg.codebreaker.rewardStep4, active: cbIsActive && cbStepIndex === 4, top: false },
                    { label: `5 ${aCopy.codebreaker.stepsUnit}`, val: gCfg.codebreaker.rewardStep5, active: cbIsActive && cbStepIndex === 5, top: false },
                    { label: `6 ${aCopy.codebreaker.stepsUnit}`, val: gCfg.codebreaker.rewardStep6, active: cbIsActive && cbStepIndex >= 6, top: false },
                  ].map((tier, idx) => (
                    <div
                      key={idx}
                      className={`arc-cb-tier${tier.top ? ' is-top' : ''}${tier.active ? ' is-now' : ''}`}
                    >
                      <span>{tier.label}</span>
                      <strong>+{tier.val} {symbol}</strong>
                    </div>
                  ))}
                </div>
              </div>

              {/* Main Terminal Body: Left Attempt Decoder Grid + Right Mechanical Keypad */}
              <div className="arc-cb-body">
                <div className="arc-cb-decoder">
                  <div className="arc-cb-attempts">
                    {Array.from({ length: cbSession?.maxAttempts ?? gCfg.codebreaker.maxAttempts }).map((_, idx) => {
                      const att = cbSession?.attempts[idx]
                      const isCurrent = Boolean(cbIsActive && cbSession!.attempts.length === idx)
                      return (
                        <div
                          key={idx}
                          className={`arc-cb-row${att ? ' is-filled' : ''}${isCurrent ? ' is-current' : ''}`}
                        >
                          <span className="arc-cb-idx eco-num">#{String(idx + 1).padStart(2, '0')}</span>
                          <div className="arc-cb-cells eco-num">
                            {[0, 1, 2, 3].map(d => {
                              const liveDigits = cbScanningGuess || cbInput
                              const isScanHit = isCurrent && cbScanSlot === d
                              return (
                                <span
                                  key={d}
                                  className={`arc-cb-cell${att ? ' is-filled' : isCurrent && liveDigits[d] ? ' is-typing' : ''}${
                                    isScanHit ? ' is-scan-hit' : ''
                                  }`}
                                >
                                  {att ? att.guess[d] : isCurrent ? liveDigits[d] || '' : ''}
                                </span>
                              )
                            })}
                          </div>

                          <div className="arc-cb-feedback">
                            {att ? (
                              <>
                                <span className="arc-cb-leds" aria-hidden="true">
                                  {[0, 1, 2, 3].map(ledIdx => (
                                    <i
                                      key={ledIdx}
                                      className={
                                        ledIdx < att.bulls
                                          ? 'is-bull'
                                          : ledIdx < att.bulls + att.cows
                                            ? 'is-cow'
                                            : 'is-off'
                                      }
                                    />
                                  ))}
                                </span>
                                <span className="arc-cb-badges eco-num">
                                  <span className="eco-cb-bull">{att.bulls}A</span>
                                  <span className="eco-cb-cow">{att.cows}B</span>
                                </span>
                              </>
                            ) : (
                              <span className="arc-cb-wait eco-num">
                                {isCurrent ? aCopy.codebreaker.nextStepTag : '—'}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Compact A/B Legend Bar */}
                  <div className="arc-cb-legend-strip">
                    <div className="arc-cb-legend-item">
                      <span className="eco-cb-bull eco-num">A</span>
                      <span>{aCopy.codebreaker.legendA}</span>
                    </div>
                    <div className="arc-cb-legend-item">
                      <span className="eco-cb-cow eco-num">B</span>
                      <span>{aCopy.codebreaker.legendB}</span>
                    </div>
                  </div>
                </div>

                {/* Right Tactical Mechanical Keypad */}
                <div className="arc-cb-pad-panel">
                  {cbSession && cbSession.status !== 'active' && (
                    <div className={`arc-outcome-strip is-${cbSession.status}`}>
                      {cbSession.status === 'won' ? (
                        <>
                          <CheckIcon size={15} />
                          <span>
                            {aCopy.codebreaker.bannerWon(
                              cbSession.attempts.length,
                              cbSession.secret || '',
                              cbSession.payoutAmount,
                              symbol,
                            )}
                          </span>
                        </>
                      ) : (
                        <>
                          <CloseIcon size={15} />
                          <span>{aCopy.codebreaker.bannerLost(cbSession.secret || '')}</span>
                        </>
                      )}
                    </div>
                  )}

                  <div className={`arc-keypad-grid${!cbIsActive ? ' is-locked' : ''}`}>
                    {KEYPAD_DIGITS.map(d => {
                      const inUse = cbInput.includes(d)
                      const eliminated = eliminatedCbDigits.has(d)
                      return (
                        <button
                          key={d}
                          type="button"
                          className={`arc-key-btn eco-num${inUse ? ' is-used' : ''}${eliminated ? ' is-eliminated' : ''}`}
                          disabled={!cbIsActive || busy || inUse || cbInput.length >= 4}
                          onClick={() => handleKeypadDigit(d)}
                        >
                          <i className="arc-key-led" aria-hidden="true" />
                          <span>{d}</span>
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      className="arc-key-btn is-fn"
                      disabled={!cbIsActive || busy || cbInput.length === 0}
                      onClick={handleKeypadClear}
                    >
                      {cab.keypadClear}
                    </button>
                    <button
                      type="button"
                      className={`arc-key-btn eco-num${cbInput.includes('0') ? ' is-used' : ''}${eliminatedCbDigits.has('0') ? ' is-eliminated' : ''}`}
                      disabled={!cbIsActive || busy || cbInput.includes('0') || cbInput.length >= 4}
                      onClick={() => handleKeypadDigit('0')}
                    >
                      <i className="arc-key-led" aria-hidden="true" />
                      <span>0</span>
                    </button>
                    <button
                      type="button"
                      className="arc-key-btn is-fn"
                      disabled={!cbIsActive || busy || cbInput.length === 0}
                      aria-label={cab.keypadBackspace}
                      onClick={handleKeypadBackspace}
                    >
                      <KeypadBackspaceGlyph size={16} />
                    </button>
                  </div>

                  {!cbIsActive ? (
                    <button
                      type="button"
                      className="arc-trigger-btn is-primary"
                      disabled={busy || Boolean(uStats && uStats.codebreakerToday >= uStats.codebreakerLimit)}
                      onClick={() => void handleStartCodebreaker()}
                    >
                      <CipherLockIcon size={15} />
                      <span>{aCopy.codebreaker.startBtn(gCfg.codebreaker.cost, symbol)}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="arc-trigger-btn is-primary"
                        disabled={busy || cbInput.length !== 4}
                        onClick={() => void submitCodebreakerGuess(cbInput)}
                      >
                        <CipherLockIcon size={15} />
                        <span>
                          {aCopy.codebreaker.submitBtn(cbSession!.attempts.length, cbSession!.maxAttempts)}
                        </span>
                      </button>
                      <span className="arc-keypad-tip">{cab.keypadHint}</span>
                    </>
                  )}
                </div>
              </div>
            </ArcadeGameViewport>
          )}
        </section>
      )}

      {/* ── GAME 3: SHANSHI MINES (FULL-WIDTH IMMERSIVE 5×5 SUBTERRANEAN ARENA + INTEGRATED BOTTOM DOCK) ── */}
      {gameTab === 'mines' && (
        <section className="eco-panel eco-game-panel arc-cabinet-panel">
          <div className="eco-panel-head arc-cabinet-head is-atelier-slim">
            <p className="eco-muted-line">{aCopy.mines.desc}</p>
            {uStats && (
              <div className="eco-arcade-head-pills">
                {Number(uStats.minesShieldCharges || 0) > 0 && (
                  <span className="eco-inline-boost-pill is-shield eco-num">
                    <MineShieldIcon size={11} />
                    <span>{getUtilityItemsCopy(language).minesShieldBadge(Number(uStats.minesShieldCharges || 0))}</span>
                  </span>
                )}
                <span className="eco-kind-tag eco-num">
                  {aCopy.todayCounter(uStats.minesToday, uStats.minesLimit)}
                </span>
              </div>
            )}
          </div>

          {!gCfg.mines.enabled ? (
            <div className="eco-empty">{aCopy.mines.paused}</div>
          ) : (
            <ArcadeGameViewport
              language={language}
              variant="cabinet"
              title={aCopy.mines.title}
              stageCode={aCopy.mines.title}
              icon={<ArcadeGridIcon size={15} />}
              symbol={symbol}
              balance={balance}
              todayPill={uStats ? aCopy.todayCounter(uStats.minesToday, uStats.minesLimit) : null}
              fxHandleRef={minesFxRef}
              className={`arc-mines-arena${minesSession?.status === 'lost' ? ' is-detonated' : ''}${
                minesIsActive && (minesSession?.revealed.length || 0) >= 5
                  ? ' is-blaze'
                  : minesIsActive && (minesSession?.revealed.length || 0) > 0
                    ? ' is-hot'
                    : ''
              }`}
              hudLeftExtra={
                <span className={`arc-hud-pill eco-num${probingTile !== null ? ' is-gold' : ''}`}>
                  {probingTile !== null
                    ? cab.minesProbing
                    : cab.minesHudBrief(25 - activeMinesCount, activeMinesCount, gCfg.mines.maxPayoutMultiplier)}
                </span>
              }
            >
              {/* Unified Tactical Telemetry Bar */}
              <div className="arc-mines-hud eco-num">
                <div className="arc-mines-hud-cell">
                  <span>{cab.minesMultiplier}</span>
                  <strong className={minesIsActive && (minesSession?.revealed.length || 0) > 0 ? 'is-glow' : ''}>
                    {minesLiveMult.toFixed(2)}×
                  </strong>
                </div>
                <div className="arc-mines-hud-cell is-mid">
                  <span>{cab.minesSafeLeft}</span>
                  <strong>
                    {minesSafeRemaining} / {minesSafeTotal}
                  </strong>
                  <div className="arc-mines-prog-track" aria-hidden="true">
                    <i
                      style={{
                        width: `${Math.min(100, Math.round(((minesSafeTotal - minesSafeRemaining) / Math.max(1, minesSafeTotal)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="arc-mines-hud-cell">
                  <span>{cab.minesNext}</span>
                  <strong className="is-accent">{minesNextMult.toFixed(2)}×</strong>
                </div>
              </div>

              {/* Centered Full-Stage 5×5 Beveled Rock Grid with Evolving Gem Tiers */}
              <div key={minesShakeKey} className="arc-mines-grid-wrap">
                <div className="arc-mines-grid" role="grid" aria-label={aCopy.mines.gridAriaLabel}>
                  {Array.from({ length: 25 }).map((_, idx) => {
                    const revealOrder = minesSession ? minesSession.revealed.indexOf(idx) : -1
                    const isSafe = revealOrder >= 0
                    const isDefused = Boolean(minesSession?.defusedMines?.includes(idx))
                    const gemTier: 1 | 2 | 3 = revealOrder >= 6 ? 3 : revealOrder >= 3 ? 2 : 1
                    const mineIndex = minesSession?.mines ? minesSession.mines.indexOf(idx) : -1
                    const isMine = mineIndex >= 0
                    const isHit = minesSession?.hitMine === idx
                    const isProbing = probingTile === idx
                    const clickable = Boolean(minesIsActive && !isSafe && !isDefused && !busy)
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={!clickable}
                        onClick={e => void handleRevealTile(idx, e.currentTarget)}
                        style={isMine && !isHit ? { animationDelay: `${Math.min(450, mineIndex * 48)}ms` } : undefined}
                        className={`arc-mine-tile${clickable ? ' is-armed' : ''}${isProbing ? ' is-probing' : ''}${
                          isSafe ? ` is-safe is-gem-t${gemTier}` : ''
                        }${isDefused ? ' is-defused' : ''}${isMine && !isDefused ? ' is-mine' : ''}${isHit ? ' is-hit' : ''}`}
                        aria-label={aCopy.mines.tileAriaLabel(idx + 1)}
                      >
                        {isProbing ? (
                          <MineDrillGlyph size={30} />
                        ) : isDefused ? (
                          <MineShieldIcon size={24} />
                        ) : isSafe ? (
                          <MineGemArt size={32} tier={gemTier} />
                        ) : isMine ? (
                          <MineBombArt size={28} detonated={isHit} />
                        ) : (
                          <span className="arc-mine-coord eco-num">{String(idx + 1).padStart(2, '0')}</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Integrated In-Stage Bottom Arcade Console (Zero External White Sidebar) */}
              <div className="arc-stage-dock arc-mines-dock">
                {minesSession && !minesIsActive && (
                  <div className={`arc-outcome-strip is-${minesSession.status === 'lost' ? 'lost' : 'won'}`}>
                    {minesSession.status === 'lost' ? <CloseIcon size={15} /> : <CheckIcon size={15} />}
                    <span>
                      {minesSession.status === 'lost'
                        ? aCopy.mines.bannerLost
                        : aCopy.mines.bannerWon(minesSession.payoutAmount, symbol)}
                    </span>
                  </div>
                )}

                {minesIsActive ? (
                  <div className="arc-mines-dock-live">
                    <div className="arc-mines-lock-badge eco-num">
                      <ChipEmblem size={14} />
                      <span>{cab.minesRoundLock(minesSession!.betAmount, symbol, minesSession!.mineCount)}</span>
                    </div>
                    <button
                      type="button"
                      className={`arc-trigger-btn arc-mines-dock-cta${
                        minesSession!.revealed.length > 0 ? ' is-cashout' : ' is-primary'
                      }`}
                      disabled={busy || minesSession!.revealed.length === 0}
                      onClick={() => void handleCashoutMines()}
                    >
                      <SparkHighlightIcon size={16} />
                      <span>
                        {minesSession!.revealed.length === 0
                          ? aCopy.mines.revealFirstBtn
                          : aCopy.mines.cashoutBtn(minesSession!.currentPayout, symbol)}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="arc-mines-dock-bar">
                    <div className="arc-dock-group">
                      <span className="arc-dock-dark-label">{aCopy.mines.stakeLabel}</span>
                      <div className="arc-chip-grid">
                        {gCfg.mines.betOptions.map(b => (
                          <button
                            key={b}
                            type="button"
                            disabled={busy}
                            className={`arc-chip-btn is-dark eco-num${minesBet === b ? ' is-active' : ''}`}
                            onClick={() => {
                              playArcadeClick()
                              setMinesBet(b)
                            }}
                          >
                            <ChipEmblem size={13} />
                            <span>{b} {symbol}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="arc-dock-group">
                      <span className="arc-dock-dark-label">{aCopy.mines.hazardsLabel}</span>
                      <div className="arc-chip-grid">
                        {gCfg.mines.mineOptions.map((m, idx) => {
                          const riskTone = idx === 0 ? 'low' : idx === gCfg.mines.mineOptions.length - 1 ? 'high' : 'mid'
                          return (
                            <button
                              key={m}
                              type="button"
                              disabled={busy}
                              className={`arc-chip-btn is-dark is-risk-${riskTone} eco-num${minesCount === m ? ' is-active' : ''}`}
                              onClick={() => {
                                playArcadeClick()
                                setMinesCount(m)
                              }}
                            >
                              <i className="arc-risk-dot" aria-hidden="true" />
                              <span>{aCopy.mines.hazardsOption(m)}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="arc-trigger-btn is-primary arc-mines-dock-cta"
                      disabled={busy || Boolean(uStats && uStats.minesToday >= uStats.minesLimit)}
                      onClick={() => void handleStartMines()}
                    >
                      <ArcadeGridIcon size={16} />
                      <span>{aCopy.mines.startBtn(minesBet, symbol)}</span>
                    </button>
                  </div>
                )}
              </div>
            </ArcadeGameViewport>
          )}
        </section>
      )}

      {/* ── GAME 4: FORTUNE WHEEL ── */}
      {gameTab === 'wheel' && (
        <ArcadeWheelGame language={language} symbol={symbol} balance={balance} arcade={arcade} onSyncArcade={syncFromArcade} />
      )}

      {/* ── GAME 5: BLACKJACK ── */}
      {gameTab === 'blackjack' && (
        <ArcadeBlackjackGame language={language} symbol={symbol} balance={balance} arcade={arcade} onSyncArcade={syncFromArcade} />
      )}

      {/* ── GAME 6: HI-LO CASCADE ── */}
      {gameTab === 'hilo' && (
        <ArcadeHiLoGame language={language} symbol={symbol} balance={balance} arcade={arcade} onSyncArcade={syncFromArcade} />
      )}
    </div>
  )
}
