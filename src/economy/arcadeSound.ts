import { useCallback, useEffect, useState } from 'react'

/**
 * Swiss Mechanical Arcade Audio Engine (Zero external assets, 100% Web Audio API synthesis).
 * Tactile horological ticks, linen playing-card snaps, crystalline ascending chimes, and
 * user-controlled mute persisted in localStorage.
 */

const STORAGE_KEY = 'wwwss_arcade_sound'
const listeners = new Set<() => void>()

let sharedCtx: AudioContext | null = null
let cachedNoiseBuffer: AudioBuffer | null = null

export function isArcadeSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

export function setArcadeSoundEnabled(enabled: boolean): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0')
    } catch {
      /* ignore private-mode storage errors */
    }
  }
  listeners.forEach((fn) => fn())
  if (enabled) {
    playArcadeToggleOn()
  }
}

export function toggleArcadeSound(): boolean {
  const next = !isArcadeSoundEnabled()
  setArcadeSoundEnabled(next)
  return next
}

export function useArcadeSound() {
  const [enabled, setEnabled] = useState<boolean>(() => isArcadeSoundEnabled())

  useEffect(() => {
    const sync = () => setEnabled(isArcadeSoundEnabled())
    listeners.add(sync)
    window.addEventListener('storage', sync)
    return () => {
      listeners.delete(sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const toggle = useCallback(() => {
    return toggleArcadeSound()
  }, [])

  return { soundEnabled: enabled, toggleSound: toggle, setSoundEnabled: setArcadeSoundEnabled }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !isArcadeSoundEnabled()) return null
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    if (!sharedCtx) {
      sharedCtx = new Ctor()
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {})
    }
    return sharedCtx
  } catch {
    return null
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer
  }
  const len = Math.floor(ctx.sampleRate * 0.12)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1
  }
  cachedNoiseBuffer = buf
  return buf
}

function playTone(
  ctx: AudioContext,
  {
    type = 'triangle',
    freq,
    endFreq,
    startTime = ctx.currentTime,
    duration = 0.12,
    gain = 0.08,
    attack = 0.004,
  }: {
    type?: OscillatorType
    freq: number
    endFreq?: number
    startTime?: number
    duration?: number
    gain?: number
    attack?: number
  },
) {
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, startTime)
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration)
  }
  amp.gain.setValueAtTime(0.0001, startTime)
  amp.gain.linearRampToValueAtTime(gain, startTime + attack)
  amp.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)
  osc.connect(amp)
  amp.connect(ctx.destination)
  osc.start(startTime)
  osc.stop(startTime + duration + 0.02)
}

function playFilteredNoise(
  ctx: AudioContext,
  {
    filterType = 'bandpass',
    freq = 1800,
    q = 2.2,
    startTime = ctx.currentTime,
    duration = 0.035,
    gain = 0.06,
  }: {
    filterType?: BiquadFilterType
    freq?: number
    q?: number
    startTime?: number
    duration?: number
    gain?: number
  },
) {
  const src = ctx.createBufferSource()
  src.buffer = getNoiseBuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = filterType
  filter.frequency.setValueAtTime(freq, startTime)
  filter.Q.setValueAtTime(q, startTime)
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0.0001, startTime)
  amp.gain.linearRampToValueAtTime(gain, startTime + 0.002)
  amp.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)
  src.connect(filter)
  filter.connect(amp)
  amp.connect(ctx.destination)
  src.start(startTime)
  src.stop(startTime + duration + 0.015)
}

/** Tactile confirmation chime when turning audio ON */
export function playArcadeToggleOn(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  playTone(ctx, { type: 'sine', freq: 660, startTime: t, duration: 0.08, gain: 0.055 })
  playTone(ctx, { type: 'sine', freq: 990, startTime: t + 0.055, duration: 0.12, gain: 0.065 })
}

/** Subtle ceramic/metal Swiss button click (bet selector, codebreaker input, tab tap) */
export function playArcadeClick(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  playTone(ctx, { type: 'triangle', freq: 1450, endFreq: 780, startTime: t, duration: 0.028, gain: 0.04, attack: 0.0015 })
  playFilteredNoise(ctx, { filterType: 'highpass', freq: 2600, q: 1.4, startTime: t, duration: 0.018, gain: 0.025 })
}

/** Swiss mechanical escapement peg-tick as the Fortune Wheel pins strike the pointer */
export function playWheelPegTick(speed01 = 0.5): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  const s = Math.max(0, Math.min(1, speed01))
  const baseFreq = 1280 + s * 420
  const vol = 0.045 + (1 - s) * 0.032 // Slightly firmer crisp clack as the wheel slows down
  playTone(ctx, {
    type: 'triangle',
    freq: baseFreq,
    endFreq: 420,
    startTime: t,
    duration: 0.026,
    gain: vol,
    attack: 0.001,
  })
  playFilteredNoise(ctx, {
    filterType: 'bandpass',
    freq: 2200 + s * 600,
    q: 3.4,
    startTime: t,
    duration: 0.02,
    gain: vol * 0.72,
  })
}

/** Dry linen playing card flick / deal sound (Blackjack & Hi-Lo) */
export function playCardSnap(delaySec = 0): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime + Math.max(0, delaySec)
  playFilteredNoise(ctx, { filterType: 'bandpass', freq: 1750, q: 1.5, startTime: t, duration: 0.045, gain: 0.07 })
  playTone(ctx, { type: 'sine', freq: 290, endFreq: 130, startTime: t, duration: 0.042, gain: 0.05, attack: 0.002 })
}

/** Granite chisel strike for Quarry Blind Box crack */
export function playQuarryStrike(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  playTone(ctx, { type: 'triangle', freq: 210, endFreq: 68, startTime: t, duration: 0.09, gain: 0.1, attack: 0.002 })
  playFilteredNoise(ctx, { filterType: 'bandpass', freq: 1400, q: 1.8, startTime: t, duration: 0.07, gain: 0.085 })
  playTone(ctx, { type: 'sine', freq: 1850, endFreq: 1200, startTime: t + 0.015, duration: 0.06, gain: 0.035 })
}

/** Ascending crystalline harmonic chime for safe Mines reveal or Hi-Lo streak step */
export function playStepSuccess(stepIndex = 1): void {
  const ctx = getAudioContext()
  if (!ctx) return
  // Pentatonic scale ascending smoothly with streak/safe count
  const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98]
  const idx = Math.max(0, Math.min(scale.length - 1, Math.round(stepIndex) - 1))
  const freq = scale[idx]
  const t = ctx.currentTime
  playTone(ctx, { type: 'sine', freq, startTime: t, duration: 0.16, gain: 0.075 })
  playTone(ctx, { type: 'triangle', freq: freq * 1.5, startTime: t + 0.025, duration: 0.14, gain: 0.032 })
}

/** Win celebration chimes tiered by payout magnitude */
export function playArcadeWin(tier: 'small' | 'big' | 'jackpot' = 'small'): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  if (tier === 'jackpot') {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
    notes.forEach((f, i) => {
      playTone(ctx, { type: 'triangle', freq: f, startTime: t + i * 0.075, duration: 0.34, gain: 0.085 })
      playTone(ctx, { type: 'sine', freq: f * 2, startTime: t + i * 0.075 + 0.01, duration: 0.24, gain: 0.028 })
    })
  } else if (tier === 'big') {
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66]
    notes.forEach((f, i) => {
      playTone(ctx, { type: 'sine', freq: f, startTime: t + i * 0.068, duration: 0.24, gain: 0.08 })
    })
  } else {
    playTone(ctx, { type: 'sine', freq: 523.25, startTime: t, duration: 0.14, gain: 0.07 })
    playTone(ctx, { type: 'sine', freq: 783.99, startTime: t + 0.075, duration: 0.22, gain: 0.08 })
  }
}

/** Neutral balanced double-tap for Blackjack Push or even return */
export function playArcadePush(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  playTone(ctx, { type: 'sine', freq: 440, startTime: t, duration: 0.09, gain: 0.055 })
  playTone(ctx, { type: 'sine', freq: 440, startTime: t + 0.1, duration: 0.11, gain: 0.05 })
}

/** Restrained matte mechanical thud for Bust / Mine Hit / Zero Spin / Broken Chain */
export function playArcadeLoss(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  playTone(ctx, { type: 'triangle', freq: 293.66, endFreq: 246.94, startTime: t, duration: 0.15, gain: 0.075 })
  playTone(ctx, { type: 'triangle', freq: 220, endFreq: 164.81, startTime: t + 0.11, duration: 0.22, gain: 0.07 })
  playFilteredNoise(ctx, { filterType: 'lowpass', freq: 650, q: 1.2, startTime: t, duration: 0.08, gain: 0.05 })
}

/** 3-stage escalating steel pickaxe strike on granite ore (stage 1 -> 2 -> 3 final shatter) */
export function playPickaxeHit(stage: 1 | 2 | 3 = 1): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  const pitchBoost = stage === 3 ? 1.38 : stage === 2 ? 1.16 : 1
  // Heavy stone impact body
  playTone(ctx, {
    type: 'triangle',
    freq: 220 * pitchBoost,
    endFreq: 56,
    startTime: t,
    duration: stage === 3 ? 0.16 : 0.1,
    gain: stage === 3 ? 0.13 : 0.095,
    attack: 0.002,
  })
  // Metallic pickaxe ring
  playTone(ctx, {
    type: 'sine',
    freq: 1720 * pitchBoost,
    endFreq: 1280 * pitchBoost,
    startTime: t + 0.006,
    duration: stage === 3 ? 0.22 : 0.11,
    gain: stage === 3 ? 0.055 : 0.036,
    attack: 0.001,
  })
  // Rock rubble shatter burst
  playFilteredNoise(ctx, {
    filterType: 'bandpass',
    freq: stage === 3 ? 1950 : 1450,
    q: 1.4,
    startTime: t,
    duration: stage === 3 ? 0.14 : 0.075,
    gain: stage === 3 ? 0.11 : 0.075,
  })
}

/** Tactile sonar drill pulse while probing a Mines tile */
export function playMineSonarPing(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  playTone(ctx, { type: 'sine', freq: 920, endFreq: 1240, startTime: t, duration: 0.065, gain: 0.048, attack: 0.002 })
  playTone(ctx, { type: 'sine', freq: 1180, endFreq: 1560, startTime: t + 0.095, duration: 0.07, gain: 0.045, attack: 0.002 })
  playFilteredNoise(ctx, { filterType: 'bandpass', freq: 1100, q: 2.5, startTime: t + 0.02, duration: 0.09, gain: 0.03 })
}

/** Deep sub-bass mine detonation boom + crackling debris */
export function playMineExplosion(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  playTone(ctx, { type: 'sawtooth', freq: 145, endFreq: 34, startTime: t, duration: 0.36, gain: 0.12, attack: 0.003 })
  playTone(ctx, { type: 'triangle', freq: 92, endFreq: 28, startTime: t + 0.02, duration: 0.42, gain: 0.11, attack: 0.004 })
  playFilteredNoise(ctx, { filterType: 'lowpass', freq: 980, q: 0.9, startTime: t, duration: 0.28, gain: 0.11 })
}

/** Sequential electronic vault scanner tick while checking each Codebreaker digit */
export function playVaultScanTick(slotIdx = 0): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  const freq = 740 + slotIdx * 135
  playTone(ctx, { type: 'square', freq, endFreq: freq * 1.08, startTime: t, duration: 0.048, gain: 0.028, attack: 0.002 })
}

/** Heavy mechanical bolt unlock chime on Codebreaker victory */
export function playVaultUnlock(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  playFilteredNoise(ctx, { filterType: 'bandpass', freq: 1500, q: 2.2, startTime: t, duration: 0.055, gain: 0.075 })
  playTone(ctx, { type: 'triangle', freq: 320, endFreq: 180, startTime: t, duration: 0.09, gain: 0.08 })
  ;[587.33, 880, 1174.66].forEach((f, i) => {
    playTone(ctx, { type: 'sine', freq: f, startTime: t + 0.08 + i * 0.06, duration: 0.24, gain: 0.07 })
  })
}

/** Crisp ceramic casino chip clink for stake selection & Blackjack double-down */
export function playChipClink(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  playTone(ctx, { type: 'sine', freq: 2450, endFreq: 1980, startTime: t, duration: 0.042, gain: 0.042, attack: 0.001 })
  playTone(ctx, { type: 'sine', freq: 3120, endFreq: 2640, startTime: t + 0.032, duration: 0.05, gain: 0.036, attack: 0.001 })
}

/** Ascending charge hum pulse while holding down the Wheel spin lever */
export function playWheelCharge(ratio01 = 0.5): void {
  const ctx = getAudioContext()
  if (!ctx) return
  const t = ctx.currentTime
  const r = Math.max(0, Math.min(1, ratio01))
  playTone(ctx, {
    type: 'triangle',
    freq: 260 + r * 520,
    endFreq: 310 + r * 580,
    startTime: t,
    duration: 0.07,
    gain: 0.036 + r * 0.024,
    attack: 0.004,
  })
}

/* ── Exact Cubic-Bezier Wheel Peg-Tick Synchronization ────────────────────── */

function sampleBezier(a: number, b: number, u: number): number {
  const inv = 1 - u
  return 3 * inv * inv * u * a + 3 * inv * u * u * b + u * u * u
}

function sampleBezierDeriv(a: number, b: number, u: number): number {
  const inv = 1 - u
  return 3 * inv * inv * a + 6 * inv * u * (b - a) + 3 * u * u * (1 - b)
}

function evalCubicBezier(p1x: number, p1y: number, p2x: number, p2y: number, x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  let u = x
  for (let i = 0; i < 6; i++) {
    const err = sampleBezier(p1x, p2x, u) - x
    if (Math.abs(err) < 1e-4) break
    const d = sampleBezierDeriv(p1x, p2x, u)
    if (Math.abs(d) < 1e-5) break
    u = Math.max(0, Math.min(1, u - err / d))
  }
  return sampleBezier(p1y, p2y, u)
}

/**
 * Plays authentic decelerating mechanical peg ticks synchronized to the exact
 * CSS wheel rotor transition (`cubic-bezier(0.11, 0.86, 0.16, 1)`).
 * Returns a cancel handle for cleanup on unmount.
 */
export function startWheelTickSync(
  startDeg: number,
  endDeg: number,
  sectorCount: number,
  durationMs: number,
): () => void {
  if (typeof window === 'undefined' || durationMs <= 300) return () => {}
  const sliceDeg = 360 / Math.max(1, sectorCount)
  const deltaDeg = endDeg - startDeg
  if (deltaDeg <= 0) return () => {}

  const t0 = performance.now()
  let lastPegIdx = Math.floor((startDeg + sliceDeg / 2) / sliceDeg)
  let lastTickTime = 0
  let rafId = 0
  let cancelled = false

  const step = (now: number) => {
    if (cancelled) return
    const elapsed = now - t0
    const t = Math.min(1, elapsed / durationMs)
    const progress = evalCubicBezier(0.11, 0.86, 0.16, 1, t)
    const curDeg = startDeg + deltaDeg * progress
    const pegIdx = Math.floor((curDeg + sliceDeg / 2) / sliceDeg)

    if (pegIdx > lastPegIdx) {
      lastPegIdx = pegIdx
      if (now - lastTickTime >= 34) {
        lastTickTime = now
        playWheelPegTick(1 - t)
      }
    }

    if (t < 1) {
      rafId = window.requestAnimationFrame(step)
    }
  }

  rafId = window.requestAnimationFrame(step)
  return () => {
    cancelled = true
    if (rafId) window.cancelAnimationFrame(rafId)
  }
}
