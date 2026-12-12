import { useMemo, useState } from 'react'
import type { Language } from '../utils/constants'
import { TRANSLATIONS, getLocaleTag } from '../utils/constants'
import { useCountUp, type CountryViews, type StatsSummary } from '../hooks/useStats'
import { CloseIcon } from './SwissIcons'
import './StatsSection.css'

interface StatsSectionProps {
  active: boolean
  language: Language
  stats: StatsSummary | null
  countryViews: CountryViews[] | null
  loading: boolean
  selectedCode: string | null
  onSelectCode: (code: string | null) => void
  mobileView?: 'globe' | 'ledger'
  onChangeMobileView?: (view: 'globe' | 'ledger') => void
}

const MOBILE_OBS_TABS: Record<Language, { globe: string; ledger: string }> = {
  zh: { globe: '3D 地球', ledger: '地区榜单' },
  'zh-TW': { globe: '3D 地球', ledger: '地區榜單' },
  en: { globe: '3D Globe', ledger: 'Ledger' },
  ja: { globe: '3D 地球儀', ledger: '地域一覧' },
  ko: { globe: '3D 지구본', ledger: '지역 목록' },
  ru: { globe: '3D Глобус', ledger: 'Регионы' },
  fr: { globe: 'Globe 3D', ledger: 'Régions' },
  de: { globe: '3D-Globus', ledger: 'Regionen' },
  es: { globe: 'Globo 3D', ledger: 'Regiones' },
  pt: { globe: 'Globo 3D', ledger: 'Regiões' },
}

/**
 * Mode 02 · Swiss Architectural Split Telemetry Ledger
 * Desktop / Tablet Landscape: Left 52% Earth aperture | Right 48% KPI + Ledger
 * Tablet Portrait (680-1023px): Top 42% live Earth | Bottom 58% KPI + Ledger
 * Mobile (<680px): Pinned KPI + Segmented [3D Globe | Ledger] switcher
 */
export function StatsSection({
  active,
  language,
  stats,
  countryViews,
  loading,
  selectedCode,
  onSelectCode,
  mobileView = 'globe',
  onChangeMobileView,
}: StatsSectionProps) {
  const t = TRANSLATIONS[language]
  const tabLabels = MOBILE_OBS_TABS[language] ?? MOBILE_OBS_TABS.en
  const [search, setSearch] = useState('')

  const visitors = useCountUp(stats?.visitors ?? null, 1100, active)
  const countries = useCountUp(stats?.countries ?? null, 950, active)
  const pageviews = useCountUp(stats?.pageviews ?? null, 1300, active)

  const locale = getLocaleTag(language)

  const regionNames = useMemo(
    () =>
      typeof Intl.DisplayNames === 'function'
        ? new Intl.DisplayNames([locale], { type: 'region' })
        : null,
    [locale],
  )

  const totalViews = stats?.pageviews ?? 0
  const maxViews = countryViews?.[0]?.views ?? 1
  const rows = countryViews ?? []

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(row => {
      const name = (row.code === null ? t.countryUnknown : regionNames?.of(row.code) ?? row.code).toLowerCase()
      const code = (row.code ?? '').toLowerCase()
      return name.includes(q) || code.includes(q)
    })
  }, [rows, search, regionNames, t.countryUnknown])

  const handleSelectRegion = (code: string | null) => {
    if (!code) return
    const next = selectedCode === code ? null : code
    onSelectCode(next)
    if (next && typeof window !== 'undefined' && window.innerWidth < 680) {
      onChangeMobileView?.('globe')
    }
  }

  const topQuickRegions = useMemo(() => rows.filter(r => Boolean(r.code)).slice(0, 10), [rows])

  return (
    <section
      id="observatory"
      className={`sp-panel sw-telemetry${active ? ' is-active' : ''}`}
      data-mobile-view={mobileView}
      aria-label={t.nav.observatory}
      aria-hidden={!active}
    >
      <div className="sw-telemetry-split">
        {/* Left / Top open architectural window framing the live 3D Earth */}
        <div className="sw-telemetry-aperture" aria-hidden="true" />

        {/* Right / Bottom architectural ledger */}
        <div className="sw-telemetry-pane sp-interactive">
          <div className="sw-kpi-band stats-bar" aria-busy={loading && !stats}>
            <div className="sw-kpi-cell">
              <span className="sw-kpi-label">
                <i className="sw-kpi-dot" aria-hidden="true" />
                {t.statVisitors}
              </span>
              <b className="sw-kpi-num">
                {visitors !== null ? visitors.toLocaleString(locale) : '—'}
              </b>
            </div>
            <div className="sw-kpi-cell">
              <span className="sw-kpi-label">{t.statCountries}</span>
              <b className="sw-kpi-num">
                {countries !== null ? countries.toLocaleString(locale) : '—'}
              </b>
            </div>
            <div className="sw-kpi-cell">
              <span className="sw-kpi-label">{t.statViews}</span>
              <b className="sw-kpi-num">
                {pageviews !== null ? pageviews.toLocaleString(locale) : '—'}
              </b>
            </div>
          </div>

          {/* Mobile-only (<680px) Swiss segmented view switcher: 3D Globe vs Region Ledger */}
          <div className="sw-obs-view-tabs" role="tablist" aria-label={t.nav.observatory}>
            <button
              type="button"
              role="tab"
              aria-selected={mobileView === 'globe'}
              className={`sw-obs-view-tab${mobileView === 'globe' ? ' is-active' : ''}`}
              onClick={() => onChangeMobileView?.('globe')}
            >
              <span className="sw-obs-tab-num">01</span>
              <span>{tabLabels.globe}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileView === 'ledger'}
              className={`sw-obs-view-tab${mobileView === 'ledger' ? ' is-active' : ''}`}
              onClick={() => onChangeMobileView?.('ledger')}
            >
              <span className="sw-obs-tab-num">02</span>
              <span>{tabLabels.ledger}</span>
              {rows.length > 0 && <span className="sw-obs-tab-cnt">{rows.length}</span>}
            </button>
          </div>

          {/* Mobile-only Globe view bottom quick-focus chips */}
          {topQuickRegions.length > 0 && (
            <div className="sw-obs-quick-bar" aria-label={tabLabels.ledger}>
              {topQuickRegions.map(row => {
                const label = row.code ? regionNames?.of(row.code) ?? row.code : t.countryUnknown
                const isActive = row.code !== null && selectedCode === row.code
                return (
                  <button
                    key={row.code!}
                    type="button"
                    className={`sw-obs-quick-chip${isActive ? ' is-active' : ''}`}
                    onClick={() => onSelectCode(isActive ? null : row.code)}
                  >
                    <span className="sw-obs-quick-iso">{row.code}</span>
                    <span>{label}</span>
                  </button>
                )
              })}
            </div>
          )}

          <div className="sw-telemetry-ledger-body">
          {(rows.length > 8 || selectedCode) && (
            <div className="sw-region-bar">
              {rows.length > 8 ? (
                <input
                  type="search"
                  className="sw-region-search"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={t.stats.searchRegions}
                  aria-label={t.stats.searchRegions}
                  tabIndex={active ? 0 : -1}
                />
              ) : (
                <span className="sw-region-focus-code">
                  {selectedCode ? `LOCK // ${selectedCode}` : ''}
                </span>
              )}
              {selectedCode && (
                <button
                  type="button"
                  className="sw-region-reset"
                  onClick={() => onSelectCode(null)}
                  tabIndex={active ? 0 : -1}
                >
                  {t.stats.clearFocus} <CloseIcon size={11} />
                </button>
              )}
            </div>
          )}

          {rows.length > 0 ? (
            filteredRows.length > 0 ? (
              <div className="ps-region-scroll">
                <div className="sw-ledger-list" role="list" aria-label={t.nav.observatory}>
                  {filteredRows.map(row => {
                    const rank = rows.indexOf(row) + 1
                    const label = row.code === null ? t.countryUnknown : regionNames?.of(row.code) ?? row.code
                    const share = totalViews > 0 ? ((row.views / totalViews) * 100).toFixed(1) : '0.0'
                    const pct = Math.max(3, Math.round((row.views / maxViews) * 100))
                    const isActive = row.code !== null && selectedCode === row.code
                    return (
                      <button
                        key={row.code ?? 'unknown'}
                        type="button"
                        className={`sw-ledger-row ed-ledger-row${isActive ? ' is-active' : ''}`}
                        onClick={() => handleSelectRegion(row.code)}
                        disabled={!row.code}
                        tabIndex={active && row.code ? 0 : -1}
                      >
                        <span className={`sw-ledger-rank${rank <= 3 ? ' is-top' : ''}`}>
                          {String(rank).padStart(2, '0')}
                        </span>
                        <span className="sw-ledger-ident">
                          <strong className="sw-ledger-name ed-ledger-name">{label}</strong>
                          {row.code && <em className="sw-ledger-iso">{row.code}</em>}
                        </span>
                        <span className="sw-ledger-bar" aria-hidden="true">
                          <i style={{ transform: `scaleX(${pct / 100})` }} />
                        </span>
                        <span className="sw-ledger-views">{row.views.toLocaleString(locale)}</span>
                        <span className="sw-ledger-share">{share}%</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <p className="sw-ledger-empty">{t.stats.noRegionsMatch}</p>
            )
          ) : (
            <p className="sw-ledger-empty" role="status">
              {loading
                ? t.countryViewsLoading
                : countryViews === null
                  ? t.countryViewsUnavailable
                  : t.countryViewsEmpty}
            </p>
          )}
          </div>
        </div>
      </div>
    </section>
  )
}
