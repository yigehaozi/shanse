import { useEffect, useState } from 'react'
import { getLocaleTag, type Language } from '../utils/constants'
import { POST_EXTRAS_I18N } from '../utils/i18n-features'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { Link } from '../router'
import { ArrowRightIcon } from '../components/SwissIcons'
import { SiteFooter } from './SiteFooter'
import { consumeInitialRouteData, fetchSeriesList } from './api'
import { beginAjaxActivity, getAjaxCache, setAjaxCache } from '../utils/ajaxCache'
import type { BlogBootstrap, PublicSeriesListResult } from './types'
import './blog.css'

interface SeriesIndexPageProps {
  language: Language
  bootstrap: BlogBootstrap | null
  onCopyEmail: () => void
  onCopyWechat: () => void
}

export function SeriesIndexPage({
  language,
  bootstrap,
  onCopyEmail,
  onCopyWechat,
}: SeriesIndexPageProps) {
  const up = UPGRADE_I18N[language]
  const ex = POST_EXTRAS_I18N[language]
  const locale = getLocaleTag(language)

  const [data, setData] = useState<PublicSeriesListResult | null>(() => {
    const init = consumeInitialRouteData('/series')
    if (init?.seriesList) {
      setAjaxCache('blog:series-list', init.seriesList, 180_000)
      return init.seriesList
    }
    return getAjaxCache<PublicSeriesListResult>('blog:series-list', { allowStale: true })
  })
  const [loading, setLoading] = useState(!data)

  useEffect(() => {
    const controller = new AbortController()
    const doneAjax = beginAjaxActivity()
    fetchSeriesList(controller.signal)
      .then(res => {
        if (!controller.signal.aborted) {
          setAjaxCache('blog:series-list', res, 180_000)
          setData(res)
        }
      })
      .catch(() => {
        /* ignore */
      })
      .finally(() => {
        doneAjax()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const fmtDate = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
          new Date(iso),
        )
      : ''

  return (
    <main id="main-content" className="bl-page">
      <div className="bl-container">
        <header className="bl-series-index-head">
          <div className="bl-series-index-intro">
            <h1 className="bl-series-index-title">{up.seriesIndex.title}</h1>
            {data && (
              <p className="bl-series-index-sub">
                {up.seriesIndex.subtitle(data.totalSeries, data.totalChapters)}
              </p>
            )}
          </div>

          {data && (
            <div className="bl-series-index-stats" aria-label={up.seriesIndex.title}>
              <div className="bl-series-stat-cell">
                <strong className="is-accent">{String(data.totalSeries).padStart(2, '0')}</strong>
                <span>{up.seriesIndex.seriesUnit}</span>
              </div>
              <div className="bl-series-stat-cell">
                <strong>{String(data.totalChapters).padStart(2, '0')}</strong>
                <span>{up.seriesIndex.chaptersUnit}</span>
              </div>
              <div className="bl-series-stat-cell">
                <strong>{data.totalMinutes}</strong>
                <span>{up.seriesIndex.minutesUnit}</span>
              </div>
            </div>
          )}
        </header>

        <section className="bl-series-index-body" aria-busy={loading}>
          {loading && !data ? (
            <div className="bl-skeleton-row" style={{ padding: 28 }}>
              <div className="bl-skel-bar" style={{ width: '36%' }} />
              <div className="bl-skel-bar" style={{ width: '74%', height: 24 }} />
              <div className="bl-skel-bar" style={{ width: '58%' }} />
            </div>
          ) : !data || data.series.length === 0 ? (
            <div className="bl-empty" style={{ padding: '64px 24px' }}>
              <h3>{up.seriesIndex.emptyTitle}</h3>
              <p>{up.seriesIndex.emptyHint}</p>
            </div>
          ) : (
            <div className="bl-series-index-grid">
              {data.series.map((item, idx) => {
                const serial = String(idx + 1).padStart(2, '0')
                return (
                  <article key={item.id} className="bl-series-card">
                    <div className="bl-series-card-head">
                      <span className="bl-series-card-serial">NO.{serial}</span>
                      <span className="bl-badge bl-badge-accent">
                        {up.seriesIndex.chaptersCount(item.stats.postCount)}
                      </span>
                    </div>

                    {item.coverUrl && (
                      <Link
                        className="bl-series-card-cover"
                        to={`/series/${encodeURIComponent(item.slug)}`}
                      >
                        <img src={item.coverUrl} alt={item.title} loading="lazy" decoding="async" />
                      </Link>
                    )}

                    <div className="bl-series-card-main">
                      <h2 className="bl-series-card-title">
                        <Link to={`/series/${encodeURIComponent(item.slug)}`}>{item.title}</Link>
                      </h2>
                      {item.description && <p className="bl-series-card-desc">{item.description}</p>}
                    </div>

                    <div className="bl-series-card-telemetry">
                      <span>
                        {ex.seriesStatWords}: {item.stats.totalWords.toLocaleString()}
                      </span>
                      <span>
                        {item.stats.totalMinutes} {up.seriesIndex.minutesUnit}
                      </span>
                      {item.updatedAt && <time dateTime={item.updatedAt}>{fmtDate(item.updatedAt)}</time>}
                    </div>

                    <div className="bl-series-card-foot">
                      <Link
                        className="uc-btn uc-btn-primary"
                        to={`/series/${encodeURIComponent(item.slug)}`}
                      >
                        <span>{up.seriesIndex.openSeries}</span> <ArrowRightIcon size={12} />
                      </Link>
                      {item.firstPostSlug && (
                        <Link
                          className="uc-btn"
                          to={`/posts/${encodeURIComponent(item.firstPostSlug)}`}
                          title={item.firstPostTitle || undefined}
                        >
                          {up.seriesIndex.startReading}
                        </Link>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        <SiteFooter
          language={language}
          bootstrap={bootstrap}
          onCopyEmail={onCopyEmail}
          onCopyWechat={onCopyWechat}
        />
      </div>
    </main>
  )
}
