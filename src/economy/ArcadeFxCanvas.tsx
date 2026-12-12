import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react'
import { useThemeSkin } from '../hooks/useTheme'

export type FxFloatTone = 'accent' | 'gold' | 'emerald' | 'danger' | 'neutral'

export interface ArcadeFxHandle {
  /** Convert a DOMRect (or element) center into stage-local pixel coordinates; falls back to stage center */
  resolvePoint: (el?: HTMLElement | DOMRect | null) => { x: number; y: number }
  /** Rock shards + metallic sparks for Quarry pickaxe strike or Mines dig */
  burstRockSparks: (x: number, y: number, intensity?: 1 | 2 | 3, rarityHint?: string) => void
  /** Vertical light pillar + floating crystals/confetti for rare/legendary loot & jackpot wins */
  burstLootPillar: (x: number, y: number, rarity?: string) => void
  /** Luminous crystalline sparkles on safe Mines tile reveal or Hi-Lo streak */
  burstGemSparkle: (x: number, y: number, streak?: number) => void
  /** Shockwave ring + ember burst on Mines hazard detonation */
  burstExplosion: (x: number, y: number) => void
  /** Spinning gold coin fountain for cashout / win / wheel payout */
  burstCoinFountain: (x: number, y: number, count?: number) => void
  /** Crisp game-style rising floating readout (e.g. "+200 SS", "2.52×", "BLACKJACK!") */
  spawnFloatText: (x: number, y: number, text: string, tone?: FxFloatTone) => void
}

const NOOP_FX: ArcadeFxHandle = {
  resolvePoint: () => ({ x: 0, y: 0 }),
  burstRockSparks: () => {},
  burstLootPillar: () => {},
  burstGemSparkle: () => {},
  burstExplosion: () => {},
  burstCoinFountain: () => {},
  spawnFloatText: () => {},
}

export const ArcadeFxContext = createContext<ArcadeFxHandle>(NOOP_FX)

export function useArcadeFx(): ArcadeFxHandle {
  return useContext(ArcadeFxContext)
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  gravity: number
  drag: number
  size: number
  color: string
  alpha: number
  life: number
  maxLife: number
  rot: number
  vrot: number
  shape: 'shard' | 'spark' | 'diamond' | 'coin' | 'confetti' | 'smoke'
}

interface Shockwave {
  x: number
  y: number
  r: number
  maxR: number
  color: string
  life: number
  maxLife: number
  lineWidth: number
}

interface LightPillar {
  x: number
  y: number
  width: number
  color: string
  life: number
  maxLife: number
}

interface FloatText {
  x: number
  y: number
  vy: number
  text: string
  color: string
  stroke: string
  life: number
  maxLife: number
  scale: number
}

interface AmbientMote {
  nx: number
  ny: number
  vx: number
  vy: number
  r: number
  phase: number
  speed: number
  tone: 'gold' | 'accent' | 'ivory'
}

export type ArcadeAmbientMode = 'mineral' | 'salon' | 'vault' | 'none'

function createAmbientMotes(count = 14): AmbientMote[] {
  const tones: AmbientMote['tone'][] = ['gold', 'ivory', 'accent']
  return Array.from({ length: count }, (_, idx) => ({
    nx: ((idx * 0.6180339) % 1),
    ny: ((idx * 0.381966 + 0.13) % 1),
    vx: ((idx % 2 === 0 ? 1 : -1) * (0.0022 + (idx % 5) * 0.0007)),
    vy: -(0.0042 + (idx % 4) * 0.0014),
    r: 1.0 + (idx % 3) * 0.55,
    phase: idx * 1.17,
    speed: 0.7 + (idx % 4) * 0.32,
    tone: tones[idx % tones.length],
  }))
}

/**
 * High-FPS Theme-Aware Canvas 2D Particle, Shockwave, Ambient Dust & Floating Combat-Text Engine.
 * Respects `prefers-reduced-motion` and pauses automatically when tab is hidden.
 */
export const ArcadeFxCanvas = forwardRef<
  ArcadeFxHandle,
  { className?: string; ambientMode?: ArcadeAmbientMode }
>(function ArcadeFxCanvas({ className = '', ambientMode = 'none' }, ref) {
  const skin = useThemeSkin()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sizeRef = useRef<{ w: number; h: number }>({ w: 600, h: 420 })
  const particlesRef = useRef<Particle[]>([])
  const wavesRef = useRef<Shockwave[]>([])
  const pillarsRef = useRef<LightPillar[]>([])
  const floatsRef = useRef<FloatText[]>([])
  const motesRef = useRef<AmbientMote[]>(createAmbientMotes(14))
  const ambientModeRef = useRef<ArcadeAmbientMode>(ambientMode)
  ambientModeRef.current = ambientMode
  const rafRef = useRef<number>(0)
  const lastTsRef = useRef<number>(0)
  const kickLoopRef = useRef<() => void>(() => {})

  const skinAccent =
    skin === 'minimal' ? '#5c7cfa' : skin === 'paper' ? '#4ea384' : '#ff5a14'
  const skinBright =
    skin === 'minimal' ? '#91a7ff' : skin === 'paper' ? '#7fd4b5' : '#ff8a4c'

  const accentRef = useRef({ main: skinAccent, bright: skinBright })
  accentRef.current = { main: skinAccent, bright: skinBright }

  const isReducedMotion = () =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

  // Observe canvas container size cleanly across normal & fullscreen transitions
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect()
      const w = Math.max(1, Math.round(rect.width))
      const h = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      sizeRef.current = { w, h }
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
    }

    syncSize()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null
    ro?.observe(canvas)
    window.addEventListener('resize', syncSize)
    const onVisChange = () => {
      if (document.hidden && rafRef.current) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      } else if (!document.hidden && ambientModeRef.current !== 'none' && !isReducedMotion()) {
        kickLoopRef.current()
      }
    }
    document.addEventListener('visibilitychange', onVisChange)
    if (ambientModeRef.current !== 'none' && !isReducedMotion() && !document.hidden) {
      kickLoopRef.current()
    }
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', syncSize)
      document.removeEventListener('visibilitychange', onVisChange)
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
    }
  }, [ambientMode])

  const kickLoop = () => {
    if (rafRef.current) return
    lastTsRef.current = performance.now()
    const tick = (now: number) => {
      if (document.hidden) {
        rafRef.current = 0
        return
      }
      const dt = Math.min(0.045, Math.max(0.004, (now - lastTsRef.current) / 1000))
      lastTsRef.current = now

      const canvas = canvasRef.current
      if (!canvas) {
        rafRef.current = 0
        return
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        rafRef.current = 0
        return
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const { w, h } = sizeRef.current
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      // 0. Subtle Atelier Ambient Shimmer Motes
      const aMode = ambientModeRef.current
      const runAmbient = aMode !== 'none' && !isReducedMotion()
      if (runAmbient) {
        const { bright } = accentRef.current
        const motes = motesRef.current
        const sec = now * 0.001
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i]
          m.nx = (m.nx + m.vx * dt + 1) % 1
          m.ny = (m.ny + m.vy * dt + 1) % 1
          const pulse = 0.5 + 0.5 * Math.sin(sec * m.speed + m.phase)
          const alpha = (aMode === 'salon' ? 0.06 : 0.075) + pulse * (aMode === 'salon' ? 0.11 : 0.14)
          const px = m.nx * w
          const py = m.ny * h
          ctx.save()
          ctx.globalAlpha = alpha
          ctx.fillStyle =
            m.tone === 'gold'
              ? '#f5d06e'
              : m.tone === 'accent'
                ? bright
                : '#fffbeb'
          if (aMode === 'vault') {
            ctx.fillRect(px - m.r * 0.7, py - m.r * 0.7, m.r * 1.4, m.r * 1.4)
          } else {
            ctx.beginPath()
            ctx.arc(px, py, m.r, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.restore()
        }
      }

      // 1. Light Pillars
      const pillars = pillarsRef.current
      for (let i = pillars.length - 1; i >= 0; i--) {
        const p = pillars[i]
        p.life += dt
        if (p.life >= p.maxLife) {
          pillars.splice(i, 1)
          continue
        }
        const t = p.life / p.maxLife
        const env = t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.84
        const curW = p.width * (0.65 + t * 0.85)
        const grad = ctx.createLinearGradient(p.x - curW, 0, p.x + curW, 0)
        grad.addColorStop(0, 'rgba(255,255,255,0)')
        grad.addColorStop(0.5, p.color)
        grad.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.save()
        ctx.globalAlpha = Math.max(0, env * 0.55)
        ctx.fillStyle = grad
        ctx.fillRect(p.x - curW, 0, curW * 2, h)
        ctx.restore()
      }

      // 2. Shockwaves
      const waves = wavesRef.current
      for (let i = waves.length - 1; i >= 0; i--) {
        const sw = waves[i]
        sw.life += dt
        if (sw.life >= sw.maxLife) {
          waves.splice(i, 1)
          continue
        }
        const t = sw.life / sw.maxLife
        const eased = 1 - Math.pow(1 - t, 3)
        sw.r = sw.maxR * eased
        ctx.save()
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.9)
        ctx.strokeStyle = sw.color
        ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - t * 0.7))
        ctx.beginPath()
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }

      // 3. Particles
      const parts = particlesRef.current
      for (let i = parts.length - 1; i >= 0; i--) {
        const pt = parts[i]
        pt.life += dt
        if (pt.life >= pt.maxLife) {
          parts.splice(i, 1)
          continue
        }
        pt.vx *= Math.pow(pt.drag, dt * 60)
        pt.vy = pt.vy * Math.pow(pt.drag, dt * 60) + pt.gravity * dt
        pt.x += pt.vx * dt
        pt.y += pt.vy * dt
        pt.rot += pt.vrot * dt
        const t = pt.life / pt.maxLife
        const alpha = pt.alpha * (t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3)

        ctx.save()
        ctx.globalAlpha = Math.max(0, alpha)
        ctx.translate(pt.x, pt.y)
        ctx.rotate(pt.rot)
        ctx.fillStyle = pt.color

        if (pt.shape === 'spark') {
          ctx.fillRect(-pt.size * 1.4, -pt.size * 0.3, pt.size * 2.8, pt.size * 0.6)
        } else if (pt.shape === 'diamond') {
          const s = pt.size
          ctx.beginPath()
          ctx.moveTo(0, -s)
          ctx.lineTo(s * 0.72, 0)
          ctx.lineTo(0, s)
          ctx.lineTo(-s * 0.72, 0)
          ctx.closePath()
          ctx.fill()
        } else if (pt.shape === 'coin') {
          const squash = Math.abs(Math.cos(pt.rot * 2.6))
          ctx.beginPath()
          ctx.ellipse(0, 0, Math.max(1.8, pt.size * squash), pt.size, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = '#92400e'
          ctx.lineWidth = 1
          ctx.stroke()
        } else if (pt.shape === 'confetti') {
          ctx.fillRect(-pt.size * 0.9, -pt.size * 0.45, pt.size * 1.8, pt.size * 0.9)
        } else if (pt.shape === 'smoke') {
          ctx.beginPath()
          ctx.arc(0, 0, pt.size * (1 + t * 1.4), 0, Math.PI * 2)
          ctx.fill()
        } else {
          // Polygon rock shard
          const s = pt.size
          ctx.beginPath()
          ctx.moveTo(-s, -s * 0.4)
          ctx.lineTo(s * 0.6, -s * 0.9)
          ctx.lineTo(s, s * 0.5)
          ctx.lineTo(-s * 0.5, s * 0.85)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      }

      // 4. Floating Combat / Payout Readouts
      const floats = floatsRef.current
      for (let i = floats.length - 1; i >= 0; i--) {
        const ft = floats[i]
        ft.life += dt
        if (ft.life >= ft.maxLife) {
          floats.splice(i, 1)
          continue
        }
        ft.y += ft.vy * dt
        ft.vy *= Math.pow(0.95, dt * 60)
        const t = ft.life / ft.maxLife
        const pop = t < 0.14 ? 0.72 + (t / 0.14) * 0.36 : t < 0.28 ? 1.08 - ((t - 0.14) / 0.14) * 0.08 : 1
        const alpha = t < 0.72 ? 1 : 1 - (t - 0.72) / 0.28

        ctx.save()
        ctx.globalAlpha = Math.max(0, alpha)
        ctx.translate(ft.x, ft.y)
        ctx.scale(pop * ft.scale, pop * ft.scale)
        ctx.font = '800 18px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineWidth = 4
        ctx.lineJoin = 'round'
        ctx.strokeStyle = ft.stroke
        ctx.strokeText(ft.text, 0, 0)
        ctx.fillStyle = ft.color
        ctx.fillText(ft.text, 0, 0)
        ctx.restore()
      }

      if (
        runAmbient ||
        parts.length > 0 ||
        waves.length > 0 ||
        pillars.length > 0 ||
        floats.length > 0
      ) {
        rafRef.current = window.requestAnimationFrame(tick)
      } else {
        rafRef.current = 0
      }
    }
    rafRef.current = window.requestAnimationFrame(tick)
  }
  kickLoopRef.current = kickLoop

  useImperativeHandle(ref, () => ({
    resolvePoint(el?: HTMLElement | DOMRect | null) {
      const canvas = canvasRef.current
      if (!canvas) return { x: sizeRef.current.w * 0.5, y: sizeRef.current.h * 0.45 }
      const cRect = canvas.getBoundingClientRect()
      if (!el) return { x: cRect.width * 0.5, y: cRect.height * 0.44 }
      const r = 'getBoundingClientRect' in el ? el.getBoundingClientRect() : el
      return {
        x: r.left - cRect.left + r.width * 0.5,
        y: r.top - cRect.top + r.height * 0.5,
      }
    },

    burstRockSparks(x, y, intensity = 1, rarityHint) {
      if (isReducedMotion()) return
      const { main, bright } = accentRef.current
      const hintColor =
        rarityHint === 'legendary'
          ? '#fde047'
          : rarityHint === 'rare'
            ? bright
            : rarityHint === 'uncommon'
              ? '#6ee7b7'
              : '#fbbf24'
      const shardCount = 8 + intensity * 6
      const sparkCount = 6 + intensity * 6

      for (let i = 0; i < shardCount; i++) {
        const ang = Math.random() * Math.PI * 2
        const spd = 90 + Math.random() * (130 + intensity * 65)
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * 20,
          y: y + (Math.random() - 0.5) * 20,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 70,
          gravity: 540,
          drag: 0.985,
          size: 3.5 + Math.random() * (3.5 + intensity),
          color: i % 3 === 0 ? '#71717a' : i % 3 === 1 ? '#52525b' : '#a1a1aa',
          alpha: 0.95,
          life: 0,
          maxLife: 0.46 + Math.random() * 0.32,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 14,
          shape: 'shard',
        })
      }

      for (let i = 0; i < sparkCount; i++) {
        const ang = Math.random() * Math.PI * 2
        const spd = 140 + Math.random() * (180 + intensity * 75)
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 60,
          gravity: 300,
          drag: 0.96,
          size: 3 + Math.random() * 3,
          color: i % 2 === 0 ? hintColor : intensity >= 2 ? main : '#ffffff',
          alpha: 1,
          life: 0,
          maxLife: 0.34 + Math.random() * 0.24,
          rot: ang,
          vrot: 0,
          shape: 'spark',
        })
      }

      wavesRef.current.push({
        x,
        y,
        r: 6,
        maxR: 52 + intensity * 30,
        color: intensity >= 2 ? hintColor : 'rgba(255,255,255,0.75)',
        life: 0,
        maxLife: 0.28 + intensity * 0.06,
        lineWidth: 1.8 + intensity * 0.8,
      })

      kickLoop()
    },

    burstLootPillar(x, y, rarity = 'rare') {
      if (isReducedMotion()) return
      const { main, bright } = accentRef.current
      const isLeg = rarity === 'legendary'
      const isUncommon = rarity === 'uncommon'
      const primary = isLeg ? '#f5b82e' : isUncommon ? '#34d399' : main
      const secondary = isLeg ? '#fef08a' : isUncommon ? '#a7f3d0' : bright

      pillarsRef.current.push({
        x,
        y,
        width: isLeg ? 120 : 82,
        color: primary,
        life: 0,
        maxLife: isLeg ? 1.15 : 0.8,
      })

      wavesRef.current.push({
        x,
        y,
        r: 10,
        maxR: isLeg ? 210 : 145,
        color: secondary,
        life: 0,
        maxLife: isLeg ? 0.68 : 0.5,
        lineWidth: isLeg ? 4 : 2.6,
      })

      const count = isLeg ? 52 : 30
      const palette = isLeg
        ? ['#fde047', '#f5b82e', '#ffffff', '#fb923c', primary]
        : [primary, secondary, '#ffffff', '#fde68a']

      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2
        const spd = 110 + Math.random() * (isLeg ? 340 : 230)
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (isLeg ? 130 : 80),
          gravity: isLeg ? 340 : 380,
          drag: 0.975,
          size: 4 + Math.random() * 5,
          color: palette[i % palette.length],
          alpha: 1,
          life: 0,
          maxLife: 0.72 + Math.random() * 0.65,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 11,
          shape: i % 3 === 0 ? 'diamond' : 'confetti',
        })
      }

      kickLoop()
    },

    burstGemSparkle(x, y, streak = 1) {
      if (isReducedMotion()) return
      const { main, bright } = accentRef.current
      const count = Math.min(34, 14 + streak * 3)
      const colors = ['#ffffff', bright, main, '#fde047', '#6ee7b7']
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2
        const spd = 65 + Math.random() * 165
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          gravity: 190,
          drag: 0.965,
          size: 3.5 + Math.random() * 4.5,
          color: colors[i % colors.length],
          alpha: 1,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 8,
          shape: 'diamond',
        })
      }
      wavesRef.current.push({
        x,
        y,
        r: 8,
        maxR: 72 + Math.min(40, streak * 6),
        color: bright,
        life: 0,
        maxLife: 0.36,
        lineWidth: 2.2,
      })
      kickLoop()
    },

    burstExplosion(x, y) {
      if (isReducedMotion()) return
      wavesRef.current.push({
        x,
        y,
        r: 10,
        maxR: 185,
        color: '#ef4444',
        life: 0,
        maxLife: 0.48,
        lineWidth: 5,
      })
      wavesRef.current.push({
        x,
        y,
        r: 6,
        maxR: 118,
        color: '#fde047',
        life: 0,
        maxLife: 0.32,
        lineWidth: 3,
      })

      for (let i = 0; i < 36; i++) {
        const ang = Math.random() * Math.PI * 2
        const spd = 120 + Math.random() * 290
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 60,
          gravity: 420,
          drag: 0.96,
          size: 3.5 + Math.random() * 5,
          color: i % 3 === 0 ? '#ef4444' : i % 3 === 1 ? '#f97316' : '#fef08a',
          alpha: 1,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.4,
          rot: ang,
          vrot: (Math.random() - 0.5) * 14,
          shape: i % 2 === 0 ? 'spark' : 'shard',
        })
      }

      for (let i = 0; i < 12; i++) {
        const ang = Math.random() * Math.PI * 2
        const spd = 30 + Math.random() * 85
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          gravity: -20,
          drag: 0.94,
          size: 10 + Math.random() * 14,
          color: 'rgba(113, 113, 122, 0.38)',
          alpha: 0.55,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.35,
          rot: 0,
          vrot: 0,
          shape: 'smoke',
        })
      }
      kickLoop()
    },

    burstCoinFountain(x, y, count = 24) {
      if (isReducedMotion()) return
      const n = Math.min(48, Math.max(10, count))
      for (let i = 0; i < n; i++) {
        const spread = (Math.random() - 0.5) * 1.45
        const ang = -Math.PI * 0.5 + spread
        const spd = 210 + Math.random() * 230
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * 28,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          gravity: 640,
          drag: 0.992,
          size: 5 + Math.random() * 3.5,
          color: i % 4 === 0 ? '#fef08a' : '#f5b82e',
          alpha: 1,
          life: 0,
          maxLife: 0.85 + Math.random() * 0.55,
          rot: Math.random() * Math.PI * 2,
          vrot: 5 + Math.random() * 8,
          shape: 'coin',
        })
      }
      kickLoop()
    },

    spawnFloatText(x, y, text, tone = 'gold') {
      const { bright } = accentRef.current
      const color =
        tone === 'gold'
          ? '#fef08a'
          : tone === 'emerald'
            ? '#86efac'
            : tone === 'danger'
              ? '#fca5a5'
              : tone === 'accent'
                ? bright
                : '#ffffff'
      floatsRef.current.push({
        x,
        y,
        vy: -56,
        text,
        color,
        stroke: 'rgba(6, 7, 10, 0.92)',
        life: 0,
        maxLife: 1.05,
        scale: tone === 'gold' ? 1.15 : 1,
      })
      kickLoop()
    },
  }))

  return <canvas ref={canvasRef} className={`arc-fx-canvas${className ? ` ${className}` : ''}`} aria-hidden="true" />
})
