import { useEffect, useState } from 'react'
import { adminApi } from './adminApi'

export interface DashboardTrendBucket {
  date: string
  newUsers: number
  forumThreads: number
  forumReplies: number
  shanshiMinted: number
  shanshiBurned: number
  arcadeNet: number
}

interface DashboardTrendsResponse {
  days: number
  todayBizDate: string
  currencySymbol: string
  buckets: DashboardTrendBucket[]
}

function buildPolyline(points: Array<{ x: number; y: number }>): string {
  return points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
}

function buildAreaPath(points: Array<{ x: number; y: number }>, baseY: number): string {
  if (!points.length) return ''
  const first = points[0]
  const last = points[points.length - 1]
  const line = points.map(p => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  return `M ${first.x.toFixed(1)} ${baseY.toFixed(1)} ${line} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} Z`
}

export function CommunityTrendPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const [data, setData] = useState<DashboardTrendsResponse | null>(null)
  const [mode, setMode] = useState<'community' | 'economy'>('community')
  const [activeIdx, setActiveIdx] = useState<number>(-1)

  useEffect(() => {
    const controller = new AbortController()
    void adminApi<DashboardTrendsResponse>('/dashboard/trends?days=14', {
      signal: controller.signal,
    })
      .then(res => {
        setData(res)
        setActiveIdx(prev =>
          prev >= 0 && prev < res.buckets.length ? prev : Math.max(0, res.buckets.length - 1),
        )
      })
      .catch(() => {
        /* Keep previous data on transient error */
      })
    return () => controller.abort()
  }, [refreshKey])

  const buckets = data?.buckets || []
  const symbol = data?.currencySymbol || 'SS'
  const safeIdx = buckets.length > 0 ? Math.min(Math.max(0, activeIdx), buckets.length - 1) : 0
  const activeBucket = buckets[safeIdx] || null

  const SVG_W = 680
  const SVG_H = 176
  const PAD_L = 42
  const PAD_R = 16
  const PAD_T = 16
  const PAD_B = 26
  const PLOT_W = SVG_W - PAD_L - PAD_R
  const PLOT_H = SVG_H - PAD_T - PAD_B
  const baseY = PAD_T + PLOT_H

  const primaryVals = buckets.map(b =>
    mode === 'community' ? b.forumThreads + b.forumReplies : b.shanshiMinted,
  )
  const secondaryVals = buckets.map(b =>
    mode === 'community' ? b.newUsers : b.shanshiBurned,
  )
  const maxVal = Math.max(1, ...primaryVals, ...secondaryVals)
  const stepX = buckets.length > 1 ? PLOT_W / (buckets.length - 1) : PLOT_W

  const toPoint = (idx: number, val: number) => ({
    x: PAD_L + (buckets.length > 1 ? idx * stepX : PLOT_W / 2),
    y: PAD_T + PLOT_H - (val / maxVal) * (PLOT_H - 6),
  })

  const primaryPoints = primaryVals.map((v, i) => toPoint(i, v))
  const secondaryPoints = secondaryVals.map((v, i) => toPoint(i, v))

  const sumPrimary = primaryVals.reduce((acc, n) => acc + n, 0)
  const sumSecondary = secondaryVals.reduce((acc, n) => acc + n, 0)

  return (
    <section className="ac-panel ac-trend-panel" aria-label="近 14 日社区与经济趋势">
      <div className="ac-panel-head ac-trend-head">
        <div className="ac-trend-title-wrap">
          <h2>近 14 日趋势遥测</h2>
          <span className="ac-badge ac-badge-muted">
            {mode === 'community'
              ? `讨论 ${sumPrimary.toLocaleString()} · 新注册 ${sumSecondary.toLocaleString()}`
              : `产出 +${sumPrimary.toLocaleString()} ${symbol} · 消耗 −${sumSecondary.toLocaleString()} ${symbol}`}
          </span>
        </div>
        <div className="ac-tabs ac-trend-mode-tabs" role="tablist" aria-label="趋势维度">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'community'}
            className={`ac-tab${mode === 'community' ? ' is-active' : ''}`}
            onClick={() => setMode('community')}
          >
            社区发帖与增长
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'economy'}
            className={`ac-tab${mode === 'economy' ? ' is-active' : ''}`}
            onClick={() => setMode('economy')}
          >
            山石产出与消耗
          </button>
        </div>
      </div>

      {!buckets.length ? (
        <div className="ac-trend-empty">正在加载 14 日趋势数据…</div>
      ) : (
        <>
          <div className="ac-trend-svg-wrap">
            <svg
              className="ac-trend-svg"
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-label={mode === 'community' ? '近14日社区互动与新增注册折线图' : '近14日山石产出与消耗折线图'}
            >
              {[0, 0.5, 1].map(ratio => {
                const y = PAD_T + PLOT_H * (1 - ratio)
                const tick = Math.round(maxVal * ratio)
                return (
                  <g key={ratio}>
                    <line
                      x1={PAD_L}
                      x2={SVG_W - PAD_R}
                      y1={y}
                      y2={y}
                      className={ratio === 0 ? 'ac-trend-axis-base' : 'ac-trend-axis-grid'}
                    />
                    <text x={PAD_L - 8} y={y + 3.5} textAnchor="end" className="ac-trend-axis-tick">
                      {tick >= 1000 ? `${(tick / 1000).toFixed(1)}k` : tick}
                    </text>
                  </g>
                )
              })}

              <path d={buildAreaPath(primaryPoints, baseY)} className="ac-trend-area-primary" />
              <polyline points={buildPolyline(primaryPoints)} className="ac-trend-line-primary" />
              <polyline points={buildPolyline(secondaryPoints)} className="ac-trend-line-secondary" />

              {buckets.map((b, idx) => {
                const p1 = primaryPoints[idx]
                const p2 = secondaryPoints[idx]
                const isActive = idx === safeIdx
                const hitW = Math.max(18, stepX)
                return (
                  <g
                    key={b.date}
                    className={`ac-trend-slot${isActive ? ' is-active' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${b.date}`}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onFocus={() => setActiveIdx(idx)}
                    onClick={() => setActiveIdx(idx)}
                  >
                    <rect
                      x={p1.x - hitW / 2}
                      y={PAD_T}
                      width={hitW}
                      height={PLOT_H + 18}
                      fill="transparent"
                    />
                    {isActive && (
                      <line
                        x1={p1.x}
                        x2={p1.x}
                        y1={PAD_T}
                        y2={baseY}
                        className="ac-trend-cursor"
                      />
                    )}
                    <circle
                      cx={p1.x}
                      cy={p1.y}
                      r={isActive ? 4 : 2.5}
                      className="ac-trend-dot-primary"
                    />
                    <circle
                      cx={p2.x}
                      cy={p2.y}
                      r={isActive ? 3.5 : 2}
                      className="ac-trend-dot-secondary"
                    />
                    {(idx === 0 || idx === buckets.length - 1 || idx % 2 === 1 || isActive) && (
                      <text
                        x={p1.x}
                        y={SVG_H - 6}
                        textAnchor="middle"
                        className={`ac-trend-x-label${isActive ? ' is-active' : ''}`}
                      >
                        {b.date.slice(5)}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          </div>

          <div className="ac-trend-foot">
            <div className="ac-dash-legend">
              <span>
                <i className="ac-dash-swatch is-accent" />
                {mode === 'community' ? '帖子 + 回复' : `产出 (+${symbol})`}
              </span>
              <span>
                <i className="ac-dash-swatch is-ink" />
                {mode === 'community' ? '新注册用户' : `消耗 (−${symbol})`}
              </span>
            </div>
            {activeBucket && (
              <div className="ac-trend-readout">
                <strong>{activeBucket.date}</strong>
                {mode === 'community' ? (
                  <span>
                    新注册 {activeBucket.newUsers} · 主题 {activeBucket.forumThreads} · 回复{' '}
                    {activeBucket.forumReplies}
                  </span>
                ) : (
                  <span>
                    产出 +{activeBucket.shanshiMinted.toLocaleString()} · 消耗 −
                    {activeBucket.shanshiBurned.toLocaleString()} · 游艺净回收{' '}
                    {activeBucket.arcadeNet >= 0 ? `+${activeBucket.arcadeNet}` : activeBucket.arcadeNet}
                  </span>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}

export function EconomyMintBurnSvgChart({
  trend14d,
  symbol,
}: {
  trend14d: Array<{ date: string; inflow: number; outflow: number; txCount: number }>
  symbol: string
}) {
  const [activeIdx, setActiveIdx] = useState(() => Math.max(0, trend14d.length - 1))
  const safeIdx = trend14d.length > 0 ? Math.min(Math.max(0, activeIdx), trend14d.length - 1) : 0
  const active = trend14d[safeIdx] || null

  const SVG_W = 540
  const SVG_H = 166
  const PAD_L = 44
  const PAD_R = 14
  const PAD_T = 14
  const PAD_B = 24
  const PLOT_W = SVG_W - PAD_L - PAD_R
  const PLOT_H = SVG_H - PAD_T - PAD_B
  const baseY = PAD_T + PLOT_H

  const maxVal = Math.max(1, ...trend14d.map(d => Math.max(d.inflow, d.outflow)))
  const stepX = trend14d.length > 1 ? PLOT_W / (trend14d.length - 1) : PLOT_W
  const toPoint = (idx: number, val: number) => ({
    x: PAD_L + (trend14d.length > 1 ? idx * stepX : PLOT_W / 2),
    y: PAD_T + PLOT_H - (val / maxVal) * (PLOT_H - 6),
  })

  const inPoints = trend14d.map((d, i) => toPoint(i, d.inflow))
  const outPoints = trend14d.map((d, i) => toPoint(i, d.outflow))

  return (
    <div className="ac-trend-inline-wrap">
      <div className="ac-trend-svg-wrap">
        <svg
          className="ac-trend-svg"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-label="近14日山石产出与消耗趋势SVG图"
        >
          {[0, 0.5, 1].map(ratio => {
            const y = PAD_T + PLOT_H * (1 - ratio)
            const tick = Math.round(maxVal * ratio)
            return (
              <g key={ratio}>
                <line
                  x1={PAD_L}
                  x2={SVG_W - PAD_R}
                  y1={y}
                  y2={y}
                  className={ratio === 0 ? 'ac-trend-axis-base' : 'ac-trend-axis-grid'}
                />
                <text x={PAD_L - 8} y={y + 3.5} textAnchor="end" className="ac-trend-axis-tick">
                  {tick >= 1000 ? `${(tick / 1000).toFixed(1)}k` : tick}
                </text>
              </g>
            )
          })}

          <path d={buildAreaPath(inPoints, baseY)} className="ac-trend-area-primary" />
          <polyline points={buildPolyline(inPoints)} className="ac-trend-line-primary" />
          <polyline points={buildPolyline(outPoints)} className="ac-trend-line-secondary" />

          {trend14d.map((day, idx) => {
            const pIn = inPoints[idx]
            const pOut = outPoints[idx]
            const isActive = idx === safeIdx
            const hitW = Math.max(16, stepX)
            return (
              <g
                key={day.date}
                className={`ac-trend-slot${isActive ? ' is-active' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={`${day.date} 产出 ${day.inflow} 消耗 ${day.outflow}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onFocus={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              >
                <rect
                  x={pIn.x - hitW / 2}
                  y={PAD_T}
                  width={hitW}
                  height={PLOT_H + 18}
                  fill="transparent"
                />
                {isActive && (
                  <line x1={pIn.x} x2={pIn.x} y1={PAD_T} y2={baseY} className="ac-trend-cursor" />
                )}
                <circle cx={pIn.x} cy={pIn.y} r={isActive ? 4 : 2.4} className="ac-trend-dot-primary" />
                <circle cx={pOut.x} cy={pOut.y} r={isActive ? 3.5 : 2} className="ac-trend-dot-secondary" />
                {(idx === 0 || idx === trend14d.length - 1 || idx % 2 === 1 || isActive) && (
                  <text
                    x={pIn.x}
                    y={SVG_H - 6}
                    textAnchor="middle"
                    className={`ac-trend-x-label${isActive ? ' is-active' : ''}`}
                  >
                    {day.date.slice(8)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>

      <div className="ac-trend-foot">
        <div className="ac-dash-legend">
          <span>
            <i className="ac-dash-swatch is-accent" />
            产出 (+{symbol})
          </span>
          <span>
            <i className="ac-dash-swatch is-ink" />
            消耗 (−{symbol})
          </span>
        </div>
        {active && (
          <div className="ac-trend-readout">
            <strong>{active.date}</strong>
            <span>
              +{active.inflow.toLocaleString()} / −{active.outflow.toLocaleString()} ({active.txCount} 笔)
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
