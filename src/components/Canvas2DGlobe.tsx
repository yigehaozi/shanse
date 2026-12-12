import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo'
import type { CountryViews } from '../hooks/useStats'
import { TRANSLATIONS, getLocaleTag, type Language } from '../utils/constants'
import { COUNTRY_CENTROIDS } from '../utils/countryCentroids'
import { getCountryHitTester, getWorldCountries } from './globeGeoLookup'
import { CloseIcon } from './SwissIcons'

interface Canvas2DGlobeProps {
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

function formatCoord(lon: number, lat: number): string {
  const normLon = ((((lon + 180) % 360) + 360) % 360) - 180
  const clampedLat = Math.max(-90, Math.min(90, lat))
  const latStr = `${Math.abs(clampedLat).toFixed(1)}°${clampedLat >= 0 ? 'N' : 'S'}`
  const lonStr = `${Math.abs(normLon).toFixed(1)}°${normLon >= 0 ? 'E' : 'W'}`
  return `${latStr} · ${lonStr}`
}

/**
 * Pure Canvas 2D Interactive 3D Orthographic Globe (Zero WebGL Required).
 * Seamlessly activates whenever a visitor's browser/VM/device has WebGL disabled or unavailable,
 * preserving the exact Swiss Monochrome + International Vermilion interactive Earth experience.
 */
export function Canvas2DGlobe({
  countryViews,
  totalViews,
  language,
  selectedCode,
  onSelectCode,
}: Canvas2DGlobeProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const coordTextRef = useRef<HTMLSpanElement>(null)
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)
  const [themeTick, setThemeTick] = useState(0)

  // Center viewing coordinates (lon, lat); rotation passed to d3-geo is [-lon, -lat]
  const lonRef = useRef(108)
  const latRef = useRef(26)
  const focusRef = useRef<[number, number] | null>(null)
  const hoveredRef = useRef<string | null>(null)
  const selectedRef = useRef<string | null>(selectedCode)
  selectedRef.current = selectedCode

  const dragRef = useRef({ active: false, moved: false, x: 0, y: 0, vx: 0, vy: 0 })
  const sizeRef = useRef(360)
  const scheduleRef = useRef<() => void>(() => {})

  const countries = useMemo(() => getWorldCountries(), [])
  const hitTester = useMemo(() => getCountryHitTester(), [])
  const graticule = useMemo(() => geoGraticule10(), [])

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

  const { pins, arcPaths } = useMemo(() => {
    const active = (countryViews ?? [])
      .filter(r => r.code && r.views > 0 && r.code in COUNTRY_CENTROIDS)
      .sort((a, b) => b.views - a.views)
    const maxViews = active[0]?.views ?? 1

    const nextPins = active.slice(0, 48).map(row => {
      const [lon, lat] = COUNTRY_CENTROIDS[row.code!]
      const ratio = Math.pow(row.views / maxViews, 0.45)
      return { code: row.code!, lon, lat, ratio }
    })

    const nextArcs: Array<[number, number][]> = []
    if (active.length >= 2) {
      const hub = COUNTRY_CENTROIDS[active[0].code!]
      for (const row of active.slice(1, 7)) {
        const dst = COUNTRY_CENTROIDS[row.code!]
        const interp = geoInterpolate([hub[0], hub[1]], [dst[0], dst[1]])
        const pts: [number, number][] = []
        const steps = 24
        for (let i = 0; i <= steps; i++) {
          pts.push(interp(i / steps))
        }
        nextArcs.push(pts)
      }
    }
    return { pins: nextPins, arcPaths: nextArcs }
  }, [countryViews])

  const pinsRef = useRef(pins)
  const arcsRef = useRef(arcPaths)
  pinsRef.current = pins
  arcsRef.current = arcPaths

  useEffect(() => {
    const obs = new MutationObserver(() => setThemeTick(n => n + 1))
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] })
    return () => obs.disconnect()
  }, [])

  useEffect(() => {
    if (!selectedCode) {
      focusRef.current = null
      scheduleRef.current()
      return
    }
    const coord = COUNTRY_CENTROIDS[selectedCode]
    if (!coord) return
    focusRef.current = [coord[0], coord[1]]
    scheduleRef.current()
  }, [selectedCode])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced = motionQuery.matches
    let tabVisible = !document.hidden
    let raf = 0
    let lastCoordTick = 0

    const measure = () => {
      const maxDim = window.innerWidth < 680 ? 310 : window.innerWidth < 1024 ? 336 : 486
      const layerH = wrap.closest('.sp-earth-layer')?.clientHeight || 0
      const availH = layerH > 0 ? Math.max(170, layerH - 42) : maxDim
      const s = Math.max(170, Math.min(wrap.clientWidth || maxDim, availH, maxDim))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      sizeRef.current = s
      canvas.width = Math.round(s * dpr)
      canvas.height = Math.round(s * dpr)
      canvas.style.width = `${s}px`
      canvas.style.height = `${s}px`
      return { s, dpr }
    }

    let { s, dpr } = measure()

    const renderFrame = (now: number) => {
      raf = 0
      if (focusRef.current) {
        const [tLon, tLat] = focusRef.current
        const dLon = ((((tLon - lonRef.current + 180) % 360) + 360) % 360) - 180
        const dLat = tLat - latRef.current
        if (reduced || (Math.abs(dLon) < 0.08 && Math.abs(dLat) < 0.08)) {
          lonRef.current = tLon
          latRef.current = tLat
          if (reduced) focusRef.current = null
        } else {
          lonRef.current += dLon * 0.085
          latRef.current += dLat * 0.085
        }
      } else if (!dragRef.current.active) {
        lonRef.current += dragRef.current.vx
        latRef.current = Math.max(-52, Math.min(52, latRef.current + dragRef.current.vy))
        dragRef.current.vx *= 0.92
        dragRef.current.vy *= 0.92
        if (Math.abs(dragRef.current.vx) < 0.01) dragRef.current.vx = 0
        if (Math.abs(dragRef.current.vy) < 0.01) dragRef.current.vy = 0
        if (!reduced && !hoveredRef.current && Math.abs(dragRef.current.vx) < 0.05) {
          lonRef.current -= 0.14
        }
      }

      const isLight = document.documentElement.dataset.theme === 'light'
      const cx = s / 2
      const cy = s / 2
      const radius = s * 0.415

      const projection = geoOrthographic()
        .translate([cx, cy])
        .scale(radius)
        .clipAngle(90)
        .rotate([-lonRef.current, -latRef.current])

      const path = geoPath(projection, ctx)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, s, s)

      // Matte architectural sphere body
      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.28,
        cy - radius * 0.28,
        radius * 0.08,
        cx,
        cy,
        radius,
      )
      if (isLight) {
        sphereGrad.addColorStop(0, '#ffffff')
        sphereGrad.addColorStop(0.75, '#f6f6f2')
        sphereGrad.addColorStop(1, '#e8e8e0')
      } else {
        sphereGrad.addColorStop(0, '#1c1c1a')
        sphereGrad.addColorStop(0.76, '#141413')
        sphereGrad.addColorStop(1, '#101010')
      }
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fillStyle = sphereGrad
      ctx.fill()

      // Fine lat/lon graticule
      ctx.beginPath()
      path(graticule)
      ctx.strokeStyle = isLight ? 'rgba(16, 16, 16, 0.07)' : 'rgba(252, 252, 250, 0.065)'
      ctx.lineWidth = 0.75
      ctx.stroke()

      // Vector landmass polygons
      const activeSelected = selectedRef.current
      const rootStyle = getComputedStyle(document.documentElement)
      const accentHex = rootStyle.getPropertyValue('--accent').trim() || '#ff4d00'
      const accentGlow = rootStyle.getPropertyValue('--accent-glow').trim() || (isLight ? 'rgba(255, 77, 0, 0.24)' : 'rgba(255, 77, 0, 0.3)')

      const activeHovered = hoveredRef.current
      for (let i = 0; i < countries.length; i++) {
        const c = countries[i]
        const isHighlighted =
          (c.alpha2 !== null && c.alpha2 === activeSelected) ||
          (c.alpha2 !== null && c.alpha2 === activeHovered)
        ctx.beginPath()
        path(c)
        if (isHighlighted) {
          ctx.fillStyle = accentGlow
        } else {
          ctx.fillStyle = isLight ? 'rgba(16, 16, 16, 0.13)' : 'rgba(252, 252, 250, 0.17)'
        }
        ctx.fill()
        ctx.strokeStyle = isLight ? 'rgba(16, 16, 16, 0.26)' : 'rgba(252, 252, 250, 0.26)'
        ctx.lineWidth = 0.6
        ctx.stroke()
      }

      // Geodesic telemetry arcs
      const centerGeo: [number, number] = [lonRef.current, latRef.current]
      const currentArcs = arcsRef.current
      if (currentArcs.length > 0) {
        ctx.strokeStyle = isLight ? 'rgba(16, 16, 16, 0.56)' : 'rgba(252, 252, 250, 0.6)'
        ctx.lineWidth = 1
        for (let a = 0; a < currentArcs.length; a++) {
          const pts = currentArcs[a]
          ctx.beginPath()
          let started = false
          for (let j = 0; j < pts.length; j++) {
            const pt = pts[j]
            if (geoDistance(pt, centerGeo) <= Math.PI / 2) {
              const projected = projection(pt)
              if (projected) {
                if (!started) {
                  ctx.moveTo(projected[0], projected[1])
                  started = true
                } else {
                  ctx.lineTo(projected[0], projected[1])
                }
              }
            } else {
              started = false
            }
          }
          ctx.stroke()
        }
      }

      // Signal Orange (#FF4D00) / monochrome visitor pins on visible hemisphere
      const currentPins = pinsRef.current
      for (let i = 0; i < currentPins.length; i++) {
        const pin = currentPins[i]
        if (geoDistance([pin.lon, pin.lat], centerGeo) > Math.PI / 2) continue
        const projected = projection([pin.lon, pin.lat])
        if (!projected) continue
        const r = 2.4 + pin.ratio * 2.8
        const isHigh = pin.ratio > 0.32 || pin.code === activeSelected
        ctx.beginPath()
        ctx.arc(projected[0], projected[1], r, 0, Math.PI * 2)
        ctx.fillStyle = isHigh
          ? accentHex
          : isLight
            ? 'rgba(16, 16, 16, 0.78)'
            : 'rgba(252, 252, 250, 0.84)'
        ctx.fill()
      }

      // Crisp 1.25px outer sphere rim
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.strokeStyle = isLight ? 'rgba(16, 16, 16, 0.34)' : 'rgba(252, 252, 250, 0.24)'
      ctx.lineWidth = 1.25
      ctx.stroke()

      if (coordTextRef.current && now - lastCoordTick >= 80) {
        lastCoordTick = now
        coordTextRef.current.textContent = formatCoord(lonRef.current, latRef.current)
      }

      const keepRunning =
        tabVisible &&
        (!reduced ||
          dragRef.current.active ||
          Math.abs(dragRef.current.vx) > 0.01 ||
          Math.abs(dragRef.current.vy) > 0.01 ||
          Boolean(focusRef.current))
      if (keepRunning) {
        raf = requestAnimationFrame(renderFrame)
      }
    }

    const schedule = () => {
      if (!raf && tabVisible) raf = requestAnimationFrame(renderFrame)
    }
    scheduleRef.current = schedule

    const ro = new ResizeObserver(() => {
      const measured = measure()
      s = measured.s
      dpr = measured.dpr
      schedule()
    })
    ro.observe(wrap)

    const onVisibility = () => {
      tabVisible = !document.hidden
      if (tabVisible) schedule()
      else if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }
    const onMotion = (e: MediaQueryListEvent) => {
      reduced = e.matches
      schedule()
    }
    document.addEventListener('visibilitychange', onVisibility)
    motionQuery.addEventListener('change', onMotion)

    schedule()

    return () => {
      scheduleRef.current = () => {}
      if (raf) cancelAnimationFrame(raf)
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery.removeEventListener('change', onMotion)
    }
  }, [countries, graticule])

  useEffect(() => {
    scheduleRef.current()
  }, [themeTick, pins, arcPaths, selectedCode])

  const hitTestAtClient = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current
      const wrap = wrapRef.current
      if (!canvas || !wrap) return null
      const rect = canvas.getBoundingClientRect()
      const x = clientX - rect.left
      const y = clientY - rect.top
      const s = rect.width
      const radius = s * 0.415
      if (Math.hypot(x - s / 2, y - s / 2) > radius) return null
      const projection = geoOrthographic()
        .translate([s / 2, s / 2])
        .scale(radius)
        .clipAngle(90)
        .rotate([-lonRef.current, -latRef.current])
      const inv = projection.invert?.([x, y])
      if (!inv || Number.isNaN(inv[0]) || Number.isNaN(inv[1])) return null
      const code = hitTester([inv[0], inv[1]])
      if (!code) return null
      const wrapRect = wrap.getBoundingClientRect()
      return {
        code,
        x: clientX - wrapRect.left,
        y: clientY - wrapRect.top,
      }
    },
    [hitTester],
  )

  const showHit = useCallback(
    (hit: { code: string; x: number; y: number } | null) => {
      if (!hit) {
        hoveredRef.current = null
        setTooltip(null)
        return
      }
      hoveredRef.current = hit.code
      const views = viewsMap.get(hit.code) ?? 0
      const share = totalViews > 0 ? ((views / totalViews) * 100).toFixed(1) : '0.0'
      setTooltip({
        x: hit.x,
        y: hit.y,
        code: hit.code,
        name: regionNames?.of(hit.code) ?? hit.code,
        views,
        share,
      })
      scheduleRef.current()
    },
    [viewsMap, totalViews, regionNames],
  )

  return (
    <div ref={wrapRef} className={`globe-stage globe-fallback${selectedCode ? ' is-locked' : ''}`}>
      <div className="globe-orb-frame">
        <div className="globe-armillary" aria-hidden="true">
          <div className="globe-ring globe-ring-ecliptic">
            <span className="globe-satellite" />
          </div>
        </div>

        <div className="globe-canvas-slot sp-earth-interactive">
          <canvas
            ref={canvasRef}
            className="globe-2d-canvas"
            aria-label={globeT.ariaLabel}
            onPointerDown={e => {
              focusRef.current = null
              dragRef.current = { active: true, moved: false, x: e.clientX, y: e.clientY, vx: 0, vy: 0 }
              setTooltip(null)
              e.currentTarget.setPointerCapture(e.pointerId)
              scheduleRef.current()
            }}
            onPointerMove={e => {
              if (dragRef.current.active) {
                const dx = e.clientX - dragRef.current.x
                const dy = e.clientY - dragRef.current.y
                if (Math.abs(dx) + Math.abs(dy) > 3) dragRef.current.moved = true
                lonRef.current -= dx * 0.35
                latRef.current = Math.max(-52, Math.min(52, latRef.current + dy * 0.32))
                dragRef.current.vx = -dx * 0.14
                dragRef.current.vy = dy * 0.12
                dragRef.current.x = e.clientX
                dragRef.current.y = e.clientY
                scheduleRef.current()
                return
              }
              showHit(hitTestAtClient(e.clientX, e.clientY))
            }}
            onPointerUp={e => {
              const wasMoved = dragRef.current.moved
              dragRef.current.active = false
              if (!wasMoved) {
                const hit = hitTestAtClient(e.clientX, e.clientY)
                onSelectCode(hit ? hit.code : null)
                showHit(hit)
              }
              scheduleRef.current()
            }}
            onPointerCancel={() => {
              dragRef.current.active = false
              showHit(null)
            }}
            onPointerLeave={() => {
              dragRef.current.active = false
              showHit(null)
            }}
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
            26.0°N · 108.0°E
          </span>
        </div>
      </div>
    </div>
  )
}
