import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Shared game-feel utilities for Shanshi Arcade 4.0:
 * - Persistent Standard / Turbo choreography toggle (`wwwss_arcade_turbo`)
 * - Smooth animated counter hook (`useAnimatedNumber`) for rolling payouts & balances
 */

const TURBO_STORAGE_KEY = 'wwwss_arcade_turbo'
const turboListeners = new Set<() => void>()

export function isArcadeTurboEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(TURBO_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setArcadeTurboEnabled(enabled: boolean): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TURBO_STORAGE_KEY, enabled ? '1' : '0')
    } catch {
      /* ignore private-mode storage errors */
    }
  }
  turboListeners.forEach(fn => fn())
}

export function toggleArcadeTurbo(): boolean {
  const next = !isArcadeTurboEnabled()
  setArcadeTurboEnabled(next)
  return next
}

export function useArcadeTurbo() {
  const [turbo, setTurbo] = useState<boolean>(() => isArcadeTurboEnabled())

  useEffect(() => {
    const sync = () => setTurbo(isArcadeTurboEnabled())
    turboListeners.add(sync)
    window.addEventListener('storage', sync)
    return () => {
      turboListeners.delete(sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const toggle = useCallback(() => toggleArcadeTurbo(), [])

  return { turbo, toggleTurbo: toggle, setTurbo: setArcadeTurboEnabled }
}

/** Smoothly rolls an integer value toward `target` over `durationMs` */
export function useAnimatedNumber(target: number, durationMs = 420): number {
  const [display, setDisplay] = useState<number>(target)
  const fromRef = useRef<number>(target)
  const rafRef = useRef<number>(0)

  useEffect(() => {
    const startVal = fromRef.current
    if (startVal === target || durationMs <= 0 || typeof window === 'undefined') {
      fromRef.current = target
      setDisplay(target)
      return
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      fromRef.current = target
      setDisplay(target)
      return
    }

    const t0 = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs)
      const eased = 1 - Math.pow(1 - p, 3)
      const val = Math.round(startVal + (target - startVal) * eased)
      fromRef.current = val
      setDisplay(val)
      if (p < 1) {
        rafRef.current = window.requestAnimationFrame(step)
      }
    }
    rafRef.current = window.requestAnimationFrame(step)
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    }
  }, [target, durationMs])

  return display
}
