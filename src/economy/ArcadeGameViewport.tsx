import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthContext'
import { CloseIcon, ShanshiCoinIcon, SoundOffIcon, SoundOnIcon } from '../components/SwissIcons'
import { getShanshiArcadeV2Copy } from '../utils/i18n-shanshi-arcade-v2'
import type { Language } from '../utils/languages'
import { FullscreenEnterIcon, FullscreenExitIcon, TurboBoltIcon } from './ArcadeArtwork'
import { ArcadeFxCanvas, ArcadeFxContext, type ArcadeAmbientMode, type ArcadeFxHandle } from './ArcadeFxCanvas'
import { getArcadeCabinetCopy } from './arcadeCabinetI18n'
import { useAnimatedNumber, useArcadeTurbo } from './arcadeJuice'
import { playArcadeClick, useArcadeSound } from './arcadeSound'

export interface ArcadeGameViewportProps {
  language: Language
  variant?: 'cabinet' | 'felt'
  title: string
  stageCode: string
  icon?: ReactNode
  symbol?: string
  balance?: number | null
  todayPill?: string | null
  hudLeftExtra?: ReactNode
  hudRightExtra?: ReactNode
  className?: string
  children: ReactNode
  overlayOpen?: boolean
  overlayTitle?: string
  onCloseOverlay?: () => void
  overlayContent?: ReactNode
  /** Optional ref receiving the stage ArcadeFxHandle for imperative particle/float-text bursts */
  fxHandleRef?: MutableRefObject<ArcadeFxHandle | null>
  /** Subtle ambient floating dust / shimmer profile for the game stage */
  ambientMode?: ArcadeAmbientMode
}

/**
 * Shanshi Arcade 5.0 Full-Width Immersive Game Viewport:
 * - Eliminates nested double header bars in fullscreen -> single unified floating cinema HUD bar
 * - Atmospheric spotlight cone (cabinet) & luxury wood/brass rail frame (felt)
 * - Viewport-proportional fullscreen scaling (`is-fullscreen`) + centered compact control islands
 * - Built-in 60fps `ArcadeFxCanvas` particle / light-pillar / shockwave / combat-text layer
 */
export function ArcadeGameViewport({
  language,
  variant = 'cabinet',
  title,
  stageCode,
  icon,
  symbol = 'SS',
  balance = null,
  todayPill = null,
  hudLeftExtra,
  hudRightExtra,
  className = '',
  children,
  overlayOpen = false,
  overlayTitle,
  onCloseOverlay,
  overlayContent,
  fxHandleRef,
  ambientMode,
}: ArcadeGameViewportProps) {
  const cab = useMemo(() => getArcadeCabinetCopy(language), [language])
  const v2 = useMemo(() => getShanshiArcadeV2Copy(language), [language])
  const { user } = useAuth()
  const { soundEnabled, toggleSound } = useArcadeSound()
  const { turbo, toggleTurbo } = useArcadeTurbo()

  const rootRef = useRef<HTMLDivElement | null>(null)
  const fxRef = useRef<ArcadeFxHandle | null>(null)
  const nativeFsEnteredRef = useRef(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const rawBalance = balance ?? user?.coinBalance ?? null
  const animatedBalance = useAnimatedNumber(rawBalance ?? 0, 420)

  const fxProxy = useMemo<ArcadeFxHandle>(
    () => ({
      resolvePoint: el => fxRef.current?.resolvePoint(el) ?? { x: 300, y: 200 },
      burstRockSparks: (x, y, intensity, rarityHint) =>
        fxRef.current?.burstRockSparks(x, y, intensity, rarityHint),
      burstLootPillar: (x, y, rarity) => fxRef.current?.burstLootPillar(x, y, rarity),
      burstGemSparkle: (x, y, streak) => fxRef.current?.burstGemSparkle(x, y, streak),
      burstExplosion: (x, y) => fxRef.current?.burstExplosion(x, y),
      burstCoinFountain: (x, y, count) => fxRef.current?.burstCoinFountain(x, y, count),
      spawnFloatText: (x, y, text, tone) => fxRef.current?.spawnFloatText(x, y, text, tone),
    }),
    [],
  )

  useEffect(() => {
    if (fxHandleRef) {
      fxHandleRef.current = fxProxy
    }
    return () => {
      if (fxHandleRef) {
        fxHandleRef.current = null
      }
    }
  }, [fxHandleRef, fxProxy])

  const exitFullscreen = useCallback(() => {
    nativeFsEnteredRef.current = false
    setIsFullscreen(false)
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {})
    }
  }, [])

  const enterFullscreen = useCallback(() => {
    playArcadeClick()
    setIsFullscreen(true)
    const el = rootRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null
    if (!el) return
    try {
      const req = el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.()
      if (req && typeof (req as Promise<void>).then === 'function') {
        void (req as Promise<void>)
          .then(() => {
            nativeFsEnteredRef.current = true
          })
          .catch(() => {
            nativeFsEnteredRef.current = false
          })
      }
    } catch {
      nativeFsEnteredRef.current = false
    }
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      playArcadeClick()
      exitFullscreen()
    } else {
      enterFullscreen()
    }
  }, [enterFullscreen, exitFullscreen, isFullscreen])

  const handleToggleTurbo = useCallback(() => {
    playArcadeClick()
    toggleTurbo()
  }, [toggleTurbo])

  useEffect(() => {
    const onFsChange = () => {
      const activeEl = document.fullscreenElement
      if (activeEl && activeEl === rootRef.current) {
        nativeFsEnteredRef.current = true
        setIsFullscreen(true)
      } else if (nativeFsEnteredRef.current) {
        nativeFsEnteredRef.current = false
        setIsFullscreen(false)
      }
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  useEffect(() => {
    if (!isFullscreen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [isFullscreen])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (overlayOpen && onCloseOverlay) {
          e.preventDefault()
          onCloseOverlay()
          return
        }
        if (isFullscreen) {
          e.preventDefault()
          exitFullscreen()
        }
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return
      }
      if ((e.key === 'f' || e.key === 'F') && !overlayOpen) {
        e.preventDefault()
        toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [exitFullscreen, isFullscreen, onCloseOverlay, overlayOpen, toggleFullscreen])

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined' && document.fullscreenElement === rootRef.current) {
        void document.exitFullscreen?.().catch(() => {})
      }
    }
  }, [])

  const baseClass = variant === 'felt' ? 'arc-felt-table' : 'arc-stage'

  return (
    <ArcadeFxContext.Provider value={fxProxy}>
      <div
        ref={rootRef}
        className={`${baseClass} arc-viewport${isFullscreen ? ' is-fullscreen' : ''}${className ? ` ${className}` : ''}`}
        data-arcade-fullscreen={isFullscreen ? '1' : '0'}
        data-arcade-variant={variant}
      >
        {/* Atmospheric Stage Depth Layer (Micro-Grain Texture + Spotlight Cone + Brass Frame) */}
        <div className="arc-vp-atmosphere" aria-hidden="true">
          <div className="arc-vp-texture" />
          <div className="arc-vp-spotlight" />
          <div className="arc-vp-brass-inlay" />
          <div className="arc-vp-corner-marks" />
        </div>

        {/* 60fps Canvas Particle / Ambient Shimmer / Light Pillar / Shockwave / Floating Text Layer */}
        <ArcadeFxCanvas ref={fxRef} ambientMode={ambientMode ?? (variant === 'felt' ? 'salon' : 'mineral')} />

        {/* Single Unified Top HUD Bar (Fullscreen = Sleek Floating Cinema Bar; Normal = Compact Stage Header) */}
        {isFullscreen ? (
          <header className="arc-vp-fs-bar">
            <div className="arc-vp-fs-left">
              {icon && <span className="arc-vp-fs-icon" aria-hidden="true">{icon}</span>}
              <strong className="arc-vp-fs-title">{title}</strong>
              {todayPill && <span className="arc-hud-pill eco-num">{todayPill}</span>}
              {hudLeftExtra}
            </div>
            <div className="arc-vp-fs-right">
              {rawBalance !== null && (
                <span className="arc-vp-balance-pill eco-num">
                  <ShanshiCoinIcon size={14} />
                  <strong>{animatedBalance.toLocaleString()}</strong>
                  <span>{symbol}</span>
                </span>
              )}
              {hudRightExtra}
              <button
                type="button"
                className={`arc-hud-btn eco-num${turbo ? ' is-turbo' : ''}`}
                onClick={handleToggleTurbo}
                aria-pressed={turbo}
                title={turbo ? cab.turboOn : cab.turboOff}
              >
                <TurboBoltIcon size={13} />
                <span className="arc-hud-btn-text">{turbo ? cab.turboOn : cab.turboOff}</span>
              </button>
              <button
                type="button"
                className={`arc-hud-btn eco-num${soundEnabled ? ' is-on' : ''}`}
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                title={soundEnabled ? v2.sound.ariaOn : v2.sound.ariaOff}
              >
                {soundEnabled ? <SoundOnIcon size={13} /> : <SoundOffIcon size={13} />}
                <span className="arc-hud-btn-text">{soundEnabled ? v2.sound.on : v2.sound.off}</span>
              </button>
              <button
                type="button"
                className="arc-hud-btn is-exit eco-num"
                onClick={toggleFullscreen}
                title={cab.exitFullscreen}
                aria-label={cab.exitFullscreen}
              >
                <FullscreenExitIcon size={13} />
                <span className="arc-hud-btn-text">{cab.exitFullscreen}</span>
              </button>
            </div>
          </header>
        ) : (
          <div className="arc-stage-hud arc-vp-hud">
            <div className="arc-vp-hud-left">
              {icon && <span className="arc-vp-hud-icon" aria-hidden="true">{icon}</span>}
              <span className="arc-hud-code">{stageCode}</span>
              {hudLeftExtra}
            </div>
            <div className="arc-vp-hud-right">
              {hudRightExtra}
              <button
                type="button"
                className={`arc-hud-btn eco-num${turbo ? ' is-turbo' : ''}`}
                onClick={handleToggleTurbo}
                aria-pressed={turbo}
                title={turbo ? cab.turboOn : cab.turboOff}
              >
                <TurboBoltIcon size={13} />
                <span className="arc-hud-btn-text">{turbo ? cab.turboOn : cab.turboOff}</span>
              </button>
              <button
                type="button"
                className="arc-hud-btn is-fs-cta eco-num"
                onClick={toggleFullscreen}
                title={`${cab.enterFullscreen} (F)`}
                aria-label={cab.enterFullscreen}
              >
                <FullscreenEnterIcon size={13} />
                <span className="arc-hud-btn-text">{cab.enterFullscreen}</span>
              </button>
            </div>
          </div>
        )}

        {/* Pure Immersive Game Canvas Frame */}
        <div className="arc-vp-stage-shell">
          <div className="arc-vp-body">{children}</div>
        </div>

        {/* In-Stage Floating Info Overlay (Works identically in both normal & native Fullscreen top-layer) */}
        {overlayOpen && overlayContent && (
          <div
            className="arc-vp-overlay-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={overlayTitle || title}
            onClick={e => {
              if (e.target === e.currentTarget) onCloseOverlay?.()
            }}
          >
            <div className="arc-vp-overlay-sheet">
              <div className="arc-vp-overlay-head">
                <strong className="arc-vp-overlay-title">{overlayTitle || title}</strong>
                <button
                  type="button"
                  className="arc-hud-btn eco-num"
                  onClick={() => onCloseOverlay?.()}
                  aria-label={cab.closePanel}
                >
                  <CloseIcon size={13} />
                  <span>{cab.closePanel}</span>
                </button>
              </div>
              <div className="arc-vp-overlay-body">{overlayContent}</div>
            </div>
          </div>
        )}
      </div>
    </ArcadeFxContext.Provider>
  )
}
