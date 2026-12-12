import { useEffect, useRef, useState } from 'react'

export interface StatsSummary {
  visitors: number
  countries: number
  pageviews: number
  updatedAt: number | null
}

export interface CountryViews {
  code: string | null
  views: number
}

function readCountryViews(value: unknown, total: number): CountryViews[] | null {
  if (!Array.isArray(value)) return null
  const codes = new Set<string | null>()
  let sum = 0
  for (const row of value) {
    if (
      !row ||
      (row.code !== null && (typeof row.code !== 'string' || !/^[A-Z]{2}$/.test(row.code))) ||
      !Number.isSafeInteger(row.views) ||
      row.views < 0 ||
      codes.has(row.code)
    ) {
      return null
    }
    codes.add(row.code)
    sum += row.views
  }
  if (!Number.isSafeInteger(sum) || sum !== total) return null
  return [...value].sort((a, b) => b.views - a.views || (a.code ?? '').localeCompare(b.code ?? ''))
}

/** 数字缓动滚动：从当前值按 easeOutExpo 平滑过渡至目标值 */
export function useCountUp(target: number | null, duration = 1200, active = true): number | null {
  const [val, setVal] = useState<number | null>(null)
  const fromRef = useRef<number | null>(null)

  useEffect(() => {
    if (target === null || !active) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      fromRef.current = target
      setVal(target)
      return
    }
    const from = fromRef.current ?? 0
    if (fromRef.current === target) {
      setVal(target)
      return
    }
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress)
      const next = Math.round(from + (target - from) * eased)
      fromRef.current = next
      setVal(next)
      if (progress < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, active])

  return target === null ? null : val ?? (active ? target : 0)
}

/** 保持原有 /stats.json 轮询、严格整数校验与静默容错契约；支持后台直连 Umami API 缓存端点无缝切换与回退 */
export function useStats(statsMode: 'static_json' | 'umami_api' = 'static_json') {
  const [stats, setStats] = useState<StatsSummary | null>(null)
  const [countryViews, setCountryViews] = useState<CountryViews[] | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    let pending = false
    let lastSuccessAt = 0
    let lastStatsSig = ''
    let lastCountriesSig = '__init__'
    const controller = new AbortController()

    const fetchStatsPayload = async (): Promise<Record<string, unknown>> => {
      const ts = Date.now()
      if (statsMode === 'umami_api') {
        try {
          const r = await fetch(`/api/blog/stats?t=${ts}`, { signal: controller.signal })
          if (r.ok) {
            const d = (await r.json()) as Record<string, unknown>
            if (d && !d.fallback) return d
          }
        } catch {
          if (controller.signal.aborted) throw new Error('aborted')
        }
      }
      const r = await fetch(`/stats.json?t=${ts}`, { signal: controller.signal })
      if (!r.ok) throw new Error('stats_unavailable')
      return (await r.json()) as Record<string, unknown>
    }

    const load = (force = false) => {
      if (pending) return
      if (!force && document.hidden) return
      pending = true
      fetchStatsPayload()
        .then(d => {
          if (
            alive &&
            d &&
            [d.visitors, d.countries, d.pageviews].every(
              value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0,
            )
          ) {
            const updatedAt =
              typeof d.updatedAt === 'number' && Number.isSafeInteger(d.updatedAt) && d.updatedAt > 0
                ? d.updatedAt
                : null
            const nextStats: StatsSummary = {
              visitors: d.visitors as number,
              countries: d.countries as number,
              pageviews: d.pageviews as number,
              updatedAt,
            }
            const nextCountries = readCountryViews(d.countryViews, nextStats.pageviews)
            const statsSig = `${nextStats.visitors}|${nextStats.countries}|${nextStats.pageviews}|${nextStats.updatedAt ?? ''}`
            const countriesSig =
              nextCountries === null
                ? 'null'
                : nextCountries.map(row => `${row.code ?? ''}:${row.views}`).join(',')

            lastSuccessAt = Date.now()
            if (statsSig !== lastStatsSig) {
              lastStatsSig = statsSig
              setStats(nextStats)
            }
            if (countriesSig !== lastCountriesSig) {
              lastCountriesSig = countriesSig
              setCountryViews(nextCountries)
            }
          }
        })
        .catch(() => {
          /* 静默：保持当前有效数值 */
        })
        .finally(() => {
          pending = false
          if (alive) setLoading(false)
        })
    }

    const onVisibilityChange = () => {
      if (!document.hidden && Date.now() - lastSuccessAt >= 60 * 1000) {
        load(true)
      }
    }

    load(true)
    const timer = window.setInterval(() => load(false), 60 * 1000)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      alive = false
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [statsMode])

  return { stats, countryViews, loading }
}
