import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import createGlobe, { type Arc, type COBEOptions, type Marker } from 'cobe'
import type { CountryViews } from '../hooks/useStats'
import { TRANSLATIONS, getLocaleTag, type Language } from '../utils/constants'
import { angularDistance, COUNTRY_CENTROIDS } from '../utils/countryCentroids'
import type { CountryHitTester } from './globeGeoLookup'
import { CloseIcon } from './SwissIcons'
import './VisitorGlobe.css'

const LazyCanvas2DGlobe = lazy(() =>
  import('./Canvas2DGlobe').then(m => ({ default: m.Canvas2DGlobe })),
)

interface VisitorGlobeProps {
  countryViews: CountryViews[] | null
  totalViews: number
  language: Language
  selectedCode: string | null
  onSelectCode: (code: string | null) => void
}

interface TooltipState {
  x: number
  y: number
  code: string
  name: string
  views: number
  share: string
}

const GLOBE_SCALE = 1.03
const SPHERE_R2 = 0.64
const INITIAL_ANGLES = locationToAngles(28, 108)

let polygonLookupPromise: Promise<CountryHitTester | null> | null = null

function loadPolygonLookup(): Promise<CountryHitTester | null> {
  if (!polygonLookupPromise) {
    polygonLookupPromise = import('./globeGeoLookup')
      .then(mod => mod.getCountryHitTester())
      .catch(() => {
        polygonLookupPromise = null
        return null
      })
  }
  return polygonLookupPromise
}

function locationToAngles(lat: number, lon: number): [number, number] {
  return [Math.PI - ((lon * Math.PI) / 180 - Math.PI / 2), (lat * Math.PI) / 180]
}

function anglesToCoordLabel(phi: number, theta: number): string {
  const latDeg = Math.max(-90, Math.min(90, (theta * 180) / Math.PI))
  const rawLon = (((Math.PI * 1.5 - phi) * 180) / Math.PI) % 360
  const lonDeg = rawLon > 180 ? rawLon - 360 : rawLon < -180 ? rawLon + 360 : rawLon
  const latStr = `${Math.abs(latDeg).toFixed(1)}°${latDeg >= 0 ? 'N' : 'S'}`
  const lonStr = `${Math.abs(lonDeg).toFixed(1)}°${lonDeg >= 0 ? 'E' : 'W'}`
  return `${latStr} · ${lonStr}`
}

function screenToLonLat(
  x: number,
  y: number,
  width: number,
  height: number,
  phi: number,
  theta: number,
): [number, number] | null {
  if (width <= 0 || height <= 0) return null
  const bx = ((x / width) * 2 - 1) / GLOBE_SCALE
  const by = (1 - (y / height) * 2) / GLOBE_SCALE
  const r2 = bx * bx + by * by
  if (r2 > SPHERE_R2) return null

  const bz = Math.sqrt(SPHERE_R2 - r2)
  const len = Math.hypot(bx, by, bz)
  const hx = bx / len
  const hy = by / len
  const hz = bz / len

  const c = Math.cos(theta)
  const e = Math.sin(theta)
  const d = Math.cos(phi)
  const f = Math.sin(phi)

  const px = hx * d + hy * f * e - hz * f * c
  const py = hy * c + hz * e
  const pz = hx * f - hy * d * e + hz * d * c

  const lat = Math.asin(Math.max(-1, Math.min(1, py))) * (180 / Math.PI)
  const lon = Math.atan2(-pz, px) * (180 / Math.PI)
  return [lon, lat]
}

function mix3(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]
}

function readActiveSkin(): string {
  if (typeof document === 'undefined') return 'swiss'
  return document.documentElement.dataset.skin || 'swiss'
}

function getSkinMarkerColor(isLight: boolean, skin: string): [number, number, number] {
  if (skin === 'minimal') {
    return isLight ? [0.231, 0.357, 0.859] : [0.455, 0.561, 0.988]
  }
  if (skin === 'paper') {
    return isLight ? [0.169, 0.416, 0.337] : [0.345, 0.702, 0.573]
  }
  return [1.0, 0.302, 0.0]
}

/** Multi-Skin × Dual-Polarity COBE v2 palette */
function getThemeGlobeOptions(isLight: boolean, skin = 'swiss'): Partial<COBEOptions> {
  const baseColor: [number, number, number] =
    skin === 'minimal'
      ? isLight
        ? [0.972, 0.976, 0.984]
        : [0.125, 0.138, 0.168]
      : skin === 'paper'
        ? isLight
          ? [0.965, 0.945, 0.906]
          : [0.156, 0.137, 0.118]
        : isLight
          ? [0.985, 0.985, 0.975]
          : [0.145, 0.145, 0.138]
  const glowColor: [number, number, number] =
    skin === 'minimal'
      ? isLight
        ? [0.9, 0.915, 0.94]
        : [0.095, 0.105, 0.13]
      : skin === 'paper'
        ? isLight
          ? [0.925, 0.9, 0.85]
          : [0.118, 0.102, 0.088]
        : isLight
          ? [0.92, 0.92, 0.89]
          : [0.11, 0.11, 0.105]
  return {
    dark: isLight ? 0 : 1,
    diffuse: isLight ? 1.85 : 1.35,
    mapBrightness: isLight ? 5.9 : 8.4,
    baseColor,
    markerColor: getSkinMarkerColor(isLight, skin),
    glowColor,
    arcColor: isLight ? [0.07, 0.07, 0.07] : [0.985, 0.985, 0.975],
  }
}

export function VisitorGlobe({
  countryViews,
  totalViews,
  language,
  selectedCode,
  onSelectCode,
}: VisitorGlobeProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const coordTextRef = useRef<HTMLSpanElement>(null)
  const globeRef = useRef<ReturnType<typeof createGlobe> | null>(null)

  const [tooltip, setTooltip] = useState<TooltipState | null>(null)
  const [themeTick, setThemeTick] = useState(0)
  const [contextEpoch, setContextEpoch] = useState(0)
  const [webglUnavailable, setWebglUnavailable] = useState(false)

  const hoveredRef = useRef<string | null>(null)
  const phiRef = useRef(INITIAL_ANGLES[0])
  const thetaRef = useRef(INITIAL_ANGLES[1])
  const focusRef = useRef<[number, number] | null>(null)
  const lastCoordTickRef = useRef(0)
  const dragRef = useRef({
    active: false,
    moved: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  })

  const tabVisibleRef = useRef(typeof document === 'undefined' ? true : !document.hidden)
  const reducedRef = useRef(false)
  const settleUntilRef = useRef(0)
  const scheduleLoopRef = useRef<() => void>(() => {})

  const hoverRafRef = useRef(0)
  const pendingPointerRef = useRef<{ x: number; y: number } | null>(null)
  const polygonTesterRef = useRef<CountryHitTester | null>(null)
  const pointerInsideRef = useRef(false)

  useEffect(() => {
    const obs = new MutationObserver(() => setThemeTick(n => n + 1))
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] })
    return () => obs.disconnect()
  }, [])

  const viewsMap = useMemo(() => {
    const map = new Map<string, number>()
    if (!countryViews) return map
    for (const row of countryViews) {
      if (row.code) map.set(row.code, row.views)
    }
    return map
  }, [countryViews])

  const locale = getLocaleTag(language)
  const globeT = TRANSLATIONS[language].globe

  const regionNames = useMemo(
    () =>
      typeof Intl.DisplayNames === 'function'
        ? new Intl.DisplayNames([locale], { type: 'region' })
        : null,
    [locale],
  )

  const selectedRegionName = selectedCode ? regionNames?.of(selectedCode) ?? selectedCode : null

  const { markers, arcs } = useMemo(() => {
    const isLight = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light'
    const skin = readActiveSkin()
    const active = (countryViews ?? [])
      .filter(r => r.code && r.views > 0 && r.code in COUNTRY_CENTROIDS)
      .sort((a, b) => b.views - a.views)

    const maxViews = active[0]?.views ?? 1
    const lowColor: [number, number, number] = isLight ? [0.22, 0.22, 0.2] : [0.82, 0.82, 0.78]
    const highColor: [number, number, number] = getSkinMarkerColor(isLight, skin)

    const nextMarkers: Marker[] = active.slice(0, 48).map(row => {
      const [lon, lat] = COUNTRY_CENTROIDS[row.code!]
      const ratio = Math.pow(row.views / maxViews, 0.45)
      return {
        location: [lat, lon],
        size: 0.024 + ratio * 0.032,
        color: mix3(lowColor, highColor, ratio),
      }
    })

    const nextArcs: Arc[] = []
    if (active.length >= 2) {
      const [hubLon, hubLat] = COUNTRY_CENTROIDS[active[0].code!]
      active.slice(1, 7).forEach(row => {
        const [lon, lat] = COUNTRY_CENTROIDS[row.code!]
        nextArcs.push({
          from: [hubLat, hubLon],
          to: [lat, lon],
        })
      })
    }

    return { markers: nextMarkers, arcs: nextArcs }
  }, [countryViews, themeTick])

  const markersRef = useRef(markers)
  const arcsRef = useRef(arcs)
  markersRef.current = markers
  arcsRef.current = arcs

  useEffect(() => {
    if (!selectedCode) {
      focusRef.current = null
      scheduleLoopRef.current()
      return
    }
    const coord = COUNTRY_CENTROIDS[selectedCode]
    if (!coord) return
    const [lon, lat] = coord
    focusRef.current = locationToAngles(lat, lon)
    scheduleLoopRef.current()
  }, [selectedCode])

  useEffect(() => {
    if (webglUnavailable) return
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    const slot = slotRef.current
    if (!canvas || !wrap || !slot) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedRef.current = motionQuery.matches
    const isLight = document.documentElement.dataset.theme === 'light'
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const measure = () => {
      const maxDim = window.innerWidth < 680 ? 310 : window.innerWidth < 1024 ? 336 : 486
      const layerH = wrap.closest('.sp-earth-layer')?.clientHeight || 0
      const availH = layerH > 0 ? Math.max(170, layerH - 42) : maxDim
      const s = Math.max(170, Math.min(wrap.clientWidth || maxDim, availH, maxDim))
      canvas.style.width = `${s}px`
      canvas.style.height = `${s}px`
      return s
    }

    if (new URLSearchParams(window.location.search).get('globe') === '2d') {
      setWebglUnavailable(true)
      return
    }

    let size = measure()
    let globe: ReturnType<typeof createGlobe> | null = null

    const baseOpts: COBEOptions = {
      devicePixelRatio: dpr,
      width: size,
      height: size,
      phi: phiRef.current,
      theta: thetaRef.current,
      mapSamples: 22000,
      mapBaseBrightness: 0.09,
      arcWidth: 0.36,
      arcHeight: 0.2,
      markerElevation: 0.01,
      markers: markersRef.current,
      arcs: arcsRef.current,
      scale: GLOBE_SCALE,
      ...(getThemeGlobeOptions(isLight, readActiveSkin()) as Pick<
        COBEOptions,
        'dark' | 'diffuse' | 'mapBrightness' | 'baseColor' | 'markerColor' | 'glowColor' | 'arcColor'
      >),
    }

    const tryInitGlobe = (context?: WebGLContextAttributes) => {
      try {
        const instance = createGlobe(canvas, context ? { ...baseOpts, context } : baseOpts)
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
        if (!gl || gl.isContextLost()) {
          instance.destroy()
          return null
        }
        return instance
      } catch {
        return null
      }
    }

    globe =
      tryInitGlobe() ??
      tryInitGlobe({ antialias: false, failIfMajorPerformanceCaveat: false })

    if (!globe) {
      setWebglUnavailable(true)
      return
    }

    globeRef.current = globe
    settleUntilRef.current = performance.now() + 450

    let raf = 0
    let lostFallbackTimer = 0

    const onContextLost = (event: Event) => {
      event.preventDefault()
      if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
      globeRef.current = null
      if (lostFallbackTimer) window.clearTimeout(lostFallbackTimer)
      // Give mobile/GPU drivers a brief window to restore before switching to Canvas 2D 3D globe
      lostFallbackTimer = window.setTimeout(() => {
        lostFallbackTimer = 0
        setWebglUnavailable(true)
      }, 1200)
    }

    const onContextRestored = () => {
      if (lostFallbackTimer) {
        window.clearTimeout(lostFallbackTimer)
        lostFallbackTimer = 0
      }
      setContextEpoch(n => n + 1)
    }

    canvas.addEventListener('webglcontextlost', onContextLost)
    canvas.addEventListener('webglcontextrestored', onContextRestored)

    const shouldKeepRunning = (now: number) => {
      if (!tabVisibleRef.current) return false
      if (!reducedRef.current) return true
      if (now < settleUntilRef.current) return true
      if (dragRef.current.active) return true
      if (Math.abs(dragRef.current.vx) > 0.0004 || Math.abs(dragRef.current.vy) > 0.0004) return true
      if (focusRef.current) return true
      return false
    }

    const tick = (now: number) => {
      raf = 0
      const activeGlobe = globeRef.current
      if (!activeGlobe) return

      if (focusRef.current) {
        const [targetPhi, targetTheta] = focusRef.current
        const doublePi = Math.PI * 2
        const distPos = (targetPhi - phiRef.current + doublePi) % doublePi
        const distNeg = (phiRef.current - targetPhi + doublePi) % doublePi
        const deltaPhi = distPos < distNeg ? distPos : -distNeg
        const deltaTheta = targetTheta - thetaRef.current

        if (reducedRef.current || (Math.abs(deltaPhi) < 0.0008 && Math.abs(deltaTheta) < 0.0008)) {
          phiRef.current = targetPhi
          thetaRef.current = targetTheta
          if (reducedRef.current) focusRef.current = null
        } else {
          phiRef.current += deltaPhi * 0.085
          thetaRef.current += deltaTheta * 0.085
        }
      } else if (!dragRef.current.active) {
        phiRef.current += dragRef.current.vx
        thetaRef.current = Math.max(-0.85, Math.min(0.85, thetaRef.current + dragRef.current.vy))
        dragRef.current.vx *= 0.92
        dragRef.current.vy *= 0.92
        if (Math.abs(dragRef.current.vx) < 0.0002) dragRef.current.vx = 0
        if (Math.abs(dragRef.current.vy) < 0.0002) dragRef.current.vy = 0
        if (!reducedRef.current && !hoveredRef.current && Math.abs(dragRef.current.vx) < 0.001) {
          phiRef.current += 0.0024
        }
      }

      activeGlobe.update({ phi: phiRef.current, theta: thetaRef.current })

      if (coordTextRef.current && now - lastCoordTickRef.current >= 80) {
        lastCoordTickRef.current = now
        coordTextRef.current.textContent = anglesToCoordLabel(phiRef.current, thetaRef.current)
      }

      if (shouldKeepRunning(now)) {
        raf = requestAnimationFrame(tick)
      }
    }

    const scheduleLoop = () => {
      if (!raf && globeRef.current && tabVisibleRef.current) {
        raf = requestAnimationFrame(tick)
      }
    }
    scheduleLoopRef.current = scheduleLoop

    let resizeRaf = 0
    const ro = new ResizeObserver(() => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0
        const nextSize = measure()
        if (nextSize !== size) {
          size = nextSize
          globeRef.current?.update({ width: size, height: size })
          scheduleLoop()
        }
      })
    })
    ro.observe(wrap)

    const onVisibilityChange = () => {
      tabVisibleRef.current = !document.hidden
      if (tabVisibleRef.current) {
        scheduleLoop()
      } else if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedRef.current = e.matches
      scheduleLoop()
    }
    motionQuery.addEventListener('change', onMotionChange)

    scheduleLoop()

    return () => {
      pointerInsideRef.current = false
      scheduleLoopRef.current = () => {}
      if (raf) cancelAnimationFrame(raf)
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current)
      if (lostFallbackTimer) window.clearTimeout(lostFallbackTimer)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      motionQuery.removeEventListener('change', onMotionChange)
      ro.disconnect()
      globe?.destroy()
      globeRef.current = null
      if (canvas.parentElement && canvas.parentElement !== slot) {
        const wrapper = canvas.parentElement
        slot.appendChild(canvas)
        wrapper.remove()
      }
    }
  }, [webglUnavailable, contextEpoch])

  useEffect(() => {
    const globe = globeRef.current
    if (!globe) return
    const isLight = document.documentElement.dataset.theme === 'light'
    globe.update({
      ...getThemeGlobeOptions(isLight, readActiveSkin()),
      markers,
      arcs,
    })
    scheduleLoopRef.current()
  }, [markers, arcs, themeTick])

  const hitTestCountry = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current
      const wrap = wrapRef.current
      if (!canvas || !wrap) return null

      const rect = canvas.getBoundingClientRect()
      const x = clientX - rect.left
      const y = clientY - rect.top
      const lonLat = screenToLonLat(x, y, rect.width, rect.height, phiRef.current, thetaRef.current)
      if (!lonLat) return null

      const wrapRect = wrap.getBoundingClientRect()
      const tx = Math.round(Math.max(88, Math.min(wrapRect.width - 88, clientX - wrapRect.left)))
      const ty = Math.round(Math.max(48, clientY - wrapRect.top))

      let snapped: string | null = null
      let bestDist = 0.065
      for (const [code, views] of viewsMap.entries()) {
        if (views <= 0) continue
        const c = COUNTRY_CENTROIDS[code]
        if (!c) continue
        const d = angularDistance(lonLat, c)
        if (d < bestDist) {
          bestDist = d
          snapped = code
        }
      }
      if (snapped) return { code: snapped, x: tx, y: ty }

      const polygonHit = polygonTesterRef.current?.(lonLat) ?? null
      if (polygonHit) return { code: polygonHit, x: tx, y: ty }
      return null
    },
    [viewsMap],
  )

  const showHitTooltip = useCallback(
    (hit: { code: string; x: number; y: number } | null) => {
      if (!hit) {
        hoveredRef.current = null
        setTooltip(prev => (prev ? null : prev))
        return
      }
      hoveredRef.current = hit.code
      const views = viewsMap.get(hit.code) ?? 0
      const share = totalViews > 0 ? ((views / totalViews) * 100).toFixed(1) : '0.0'
      const name = regionNames?.of(hit.code) ?? hit.code
      setTooltip(prev =>
        prev &&
        prev.code === hit.code &&
        prev.views === views &&
        prev.name === name &&
        Math.abs(prev.x - hit.x) < 2 &&
        Math.abs(prev.y - hit.y) < 2
          ? prev
          : { x: hit.x, y: hit.y, code: hit.code, name, views, share },
      )
    },
    [viewsMap, totalViews, regionNames],
  )

  const hitTestRef = useRef(hitTestCountry)
  const showTooltipRef = useRef(showHitTooltip)
  hitTestRef.current = hitTestCountry
  showTooltipRef.current = showHitTooltip

  const ensurePolygonLookup = useCallback(() => {
    if (polygonTesterRef.current) return
    void loadPolygonLookup().then(tester => {
      if (!tester) return
      polygonTesterRef.current = tester
      const pos = pendingPointerRef.current
      if (pointerInsideRef.current && pos && !dragRef.current.active) {
        showTooltipRef.current(hitTestRef.current(pos.x, pos.y))
      }
    })
  }, [])

  const onPointerEnter = () => {
    pointerInsideRef.current = true
    ensurePolygonLookup()
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerInsideRef.current = true
    ensurePolygonLookup()
    e.currentTarget.setPointerCapture(e.pointerId)
    focusRef.current = null
    dragRef.current = { active: true, moved: false, x: e.clientX, y: e.clientY, vx: 0, vy: 0 }
    setTooltip(null)
    scheduleLoopRef.current()
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.x
      const dy = e.clientY - dragRef.current.y
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragRef.current.moved = true
      phiRef.current += dx * 0.006
      thetaRef.current = Math.max(-0.85, Math.min(0.85, thetaRef.current + dy * 0.005))
      dragRef.current.vx = dx * 0.0024
      dragRef.current.vy = dy * 0.002
      dragRef.current.x = e.clientX
      dragRef.current.y = e.clientY
      setTooltip(prev => (prev ? null : prev))
      scheduleLoopRef.current()
      return
    }

    pointerInsideRef.current = true
    ensurePolygonLookup()
    pendingPointerRef.current = { x: e.clientX, y: e.clientY }
    if (!hoverRafRef.current) {
      hoverRafRef.current = requestAnimationFrame(() => {
        hoverRafRef.current = 0
        const pos = pendingPointerRef.current
        if (!pos || dragRef.current.active) return
        showHitTooltip(hitTestCountry(pos.x, pos.y))
      })
    }
  }

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved
    dragRef.current.active = false
    if (!wasMoved) {
      const hit = hitTestCountry(e.clientX, e.clientY)
      onSelectCode(hit ? hit.code : null)
      showHitTooltip(hit)
    }
    scheduleLoopRef.current()
  }

  const onPointerLeave = () => {
    pointerInsideRef.current = false
    dragRef.current.active = false
    hoveredRef.current = null
    pendingPointerRef.current = null
    setTooltip(null)
  }

  if (webglUnavailable) {
    return (
      <Suspense
        fallback={
          <div className="globe-stage globe-fallback" aria-hidden="true">
            <div className="globe-fallback-placeholder">
              <svg className="globe-fallback-svg" viewBox="0 0 240 240">
                <circle cx="120" cy="120" r="100" fill="none" stroke="var(--line-strong)" strokeWidth="1" />
                <ellipse cx="120" cy="120" rx="100" ry="38" fill="none" stroke="var(--line)" strokeWidth="1" />
                <ellipse cx="120" cy="120" rx="44" ry="100" fill="none" stroke="var(--line)" strokeWidth="1" />
                <circle cx="160" cy="92" r="3" fill="var(--accent)" />
              </svg>
            </div>
          </div>
        }
      >
        <LazyCanvas2DGlobe
          countryViews={countryViews}
          totalViews={totalViews}
          language={language}
          selectedCode={selectedCode}
          onSelectCode={onSelectCode}
        />
      </Suspense>
    )
  }

  return (
    <div ref={wrapRef} className={`globe-stage${selectedCode ? ' is-locked' : ''}`}>
      <div className="globe-orb-frame">
        <div className="globe-corona" aria-hidden="true" />

        {/* Single minimalist tilted orbital ring */}
        <div className="globe-armillary" aria-hidden="true">
          <div className="globe-ring globe-ring-ecliptic">
            <span className="globe-satellite" />
          </div>
        </div>

        {/* Preserved COBE v2 Earth canvas slot */}
        <div ref={slotRef} className="globe-canvas-slot sp-earth-interactive">
          <canvas
            ref={canvasRef}
            className="cobe-canvas"
            aria-label={globeT.dotMatrixAriaLabel}
            onPointerEnter={onPointerEnter}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerLeave}
            onPointerLeave={onPointerLeave}
          />
        </div>
      </div>

      {tooltip && (
        <div
          className="globe-tooltip"
          style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
          role="status"
        >
          <span className="globe-tooltip-code">{tooltip.code}</span>
          <strong>{tooltip.name}</strong>
          <span className="globe-tooltip-val">
            {tooltip.views > 0
              ? `${tooltip.views.toLocaleString(locale)} · ${tooltip.share}%`
              : globeT.noVisits}
          </span>
        </div>
      )}

      <div className="globe-hud-bar sp-earth-interactive">
        <div className="globe-coord-hud">
          <span className="globe-coord-dot" aria-hidden="true" />
          {selectedRegionName && (
            <button
              type="button"
              className="globe-coord-region"
              onClick={() => onSelectCode(null)}
              title={globeT.releaseLock}
            >
              <span>{selectedRegionName}</span>
              <CloseIcon size={10} />
            </button>
          )}
          <span ref={coordTextRef} className="globe-coord-val">
            28.0°N · 108.0°E
          </span>
        </div>
      </div>
    </div>
  )
}
