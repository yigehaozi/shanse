import { useEffect, useState } from 'react'
import { getBrandDisplayName, getLocaleTag, type Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { POST_EXTRAS_I18N } from '../utils/i18n-features'
import { UTILITY_UI_I18N } from '../utils/i18n-identity'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { Link } from '../router'
import { ShareIcon } from '../components/ShareIcon'
import type { SharePayload } from '../components/ShareDialog'
import { ErrorPage } from '../components/ErrorPage'
import { ArrowLeftIcon, ArrowRightIcon, StatusDotIcon } from '../components/SwissIcons'
import { CommentIcon, EyeIcon, HeartIcon } from './BlogIcons'
import { SiteFooter } from './SiteFooter'
import { consumeInitialRouteData, fetchSeriesBySlug } from './api'
import { beginAjaxActivity, getAjaxCache, setAjaxCache } from '../utils/ajaxCache'
import { UserCardTrigger } from './UserHoverCard'
import type { BlogBootstrap, SeriesDetailData } from './types'
import './blog.css'
import './UserCard.css'

interface SeriesPageProps {
  slug: string
  language: Language
  bootstrap: BlogBootstrap | null
  onOpenShare: (payload: SharePayload) => void
  onCopyEmail: () => void
  onCopyWechat: () => void
}

export function SeriesPage({
  slug,
  language,
  bootstrap,
  onOpenShare,
  onCopyEmail,
  onCopyWechat,
}: SeriesPageProps) {
  const b = BLOG_I18N[language]
  const ex = POST_EXTRAS_I18N[language]
  const up = UPGRADE_I18N[language]
  const locale = getLocaleTag(language)
  const routeKey = `/series/${encodeURIComponent(slug)}`

  const [series, setSeries] = useState<SeriesDetailData | null>(() => {
    const init = consumeInitialRouteData(routeKey) || consumeInitialRouteData(`/series/${slug}`)
    if (init?.seriesDetail) {
      setAjaxCache(`blog:series:${slug}`, init.seriesDetail, 120_000)
      return init.seriesDetail
    }
    return getAjaxCache<SeriesDetailData>(`blog:series:${slug}`, { allowStale: true })
  })
  const [loading, setLoading] = useState(!series)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    const cached = getAjaxCache<SeriesDetailData>(`blog:series:${slug}`, { allowStale: true })
    if (cached) {
      setSeries(cached)
      setLoading(false)
      setNotFound(false)
    } else if (!series) {
      setLoading(true)
    }
    const controller = new AbortController()
    const doneAjax = beginAjaxActivity()
    setNotFound(false)
    fetchSeriesBySlug(slug, controller.signal)
      .then(res => {
        if (!controller.signal.aborted) {
          setAjaxCache(`blog:series:${slug}`, res.series, 120_000)
          setSeries(res.series)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSeries(null)
          setNotFound(true)
        }
      })
      .finally(() => {
        doneAjax()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [slug])

  useEffect(() => {
    const siteName = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    if (notFound) {
      document.title = `404 · ${siteName}`
      return
    }
    if (series) {
      document.title = `${series.title} · ${ex.seriesCollection} · ${siteName}`
    }
  }, [series, notFound, bootstrap?.settings.siteTitle, language, ex.seriesCollection])

  const fmtDate = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
          new Date(iso),
        )
      : ''

  return (
    <main id="main-content" className="bl-page">
      <div className="bl-container">
        <div className="up-wrap">
          <div className="up-topbar">
            <div className="up-topbar-left">
              <Link className="uc-btn up-back-btn" to="/series">
                <ArrowLeftIcon size={12} /> <span>{up.seriesIndex.navLabel}</span>
              </Link>
            </div>

            {series && (
              <div className="up-topbar-actions">
                <button
                  type="button"
                  className="uc-btn uc-btn-primary"
                  onClick={() =>
                    onOpenShare({
                      url: `${window.location.origin}/series/${encodeURIComponent(series.slug)}`,
                      title: `${series.title} · ${ex.seriesCollection}`,
                      description: series.description,
                      coverUrl: series.coverUrl || '/og/archive.png',
                      variant: 'series',
                    })
                  }
                >
                  <ShareIcon size={12} />
                  <span>{ex.seriesShare}</span>
                </button>
              </div>
            )}
          </div>

          {loading && !series ? (
            <div className="bl-skeleton-row">
              <div className="bl-skel-bar" style={{ width: '32%' }} />
              <div className="bl-skel-bar" style={{ width: '74%', height: 28 }} />
              <div className="bl-skel-bar" style={{ width: '58%' }} />
            </div>
          ) : notFound || !series ? (
            <ErrorPage
              code={404}
              language={language}
              siteTitle={bootstrap?.settings.siteTitle}
              titleOverride={ex.seriesNotFound}
              requestPath={`/series/${slug}`}
            />
          ) : (
            <>
              <section className="up-pass" aria-label={series.title}>
                <div className="up-pass-main">
                  <div className="up-pass-serial-bar">
                    <span className="up-serial-left">
                      <i aria-hidden="true" />
                      <span>{ex.seriesCollection}</span>
                      <span>·</span>
                      <span>{series.slug.toUpperCase()}</span>
                    </span>
                    <span className="up-status-stamp is-staff">
                      <StatusDotIcon size={7} /> <span>{ex.seriesChaptersCount(series.stats.postCount)}</span>
                    </span>
                  </div>

                  <div>
                    <h1 style={{ margin: 0, fontSize: 'clamp(1.6rem, 3vw, 2.2rem)', fontWeight: 800, letterSpacing: '-0.02em' }}>
                      {series.title}
                    </h1>
                    {series.description && (
                      <p className="up-pass-bio" style={{ marginTop: 16 }}>
                        {series.description}
                      </p>
                    )}
                  </div>

                  {series.posts[0] && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 'auto' }}>
                      <Link
                        className="uc-btn uc-btn-primary"
                        to={`/posts/${encodeURIComponent(series.posts[0].slug)}`}
                        style={{ flex: '0 0 auto', height: 36, padding: '0 18px' }}
                      >
                        <span>{ex.seriesStartCh1}</span> <ArrowRightIcon size={12} />
                      </Link>
                    </div>
                  )}
                </div>

                <div className="up-pass-side">
                  <div className="up-stat-grid" style={{ flex: 1 }}>
                    <div className="up-stat-cell">
                      <span className="up-stat-label">{ex.seriesStatChapters}</span>
                      <strong className="up-stat-val is-accent">{series.stats.postCount}</strong>
                    </div>
                    <div className="up-stat-cell">
                      <span className="up-stat-label">{ex.seriesStatWords}</span>
                      <strong className="up-stat-val">{series.stats.totalWords.toLocaleString()}</strong>
                    </div>
                    <div className="up-stat-cell">
                      <span className="up-stat-label">{ex.seriesStatTime}</span>
                      <strong className="up-stat-val">{b.home.minRead(series.stats.totalMinutes)}</strong>
                    </div>
                    <div className="up-stat-cell">
                      <span className="up-stat-label">{ex.seriesStatViews}</span>
                      <strong className="up-stat-val">{series.stats.totalViews.toLocaleString()}</strong>
                    </div>
                  </div>
                </div>
              </section>

              <section className="up-ledger-section">
                <div className="up-tabs-bar">
                  <div className="bl-section-tabs">
                    <span className="bl-section-tab is-active">
                      {ex.seriesOrderedHeading(series.posts.length)}
                    </span>
                  </div>
                </div>

                {series.posts.length === 0 ? (
                  <p style={{ padding: '28px 0', color: 'var(--muted)' }}>
                    {ex.seriesEmptyChapters}
                  </p>
                ) : (
                  <div className="up-series-posts-list">
                    {series.posts.map((post, idx) => (
                      <article
                        key={post.id}
                        className={`bl-post-card${post.coverUrl ? ' has-cover' : ''}`}
                      >
                        <div>
                          <div className="bl-post-meta">
                            <span className="bl-badge bl-badge-accent">
                              CH.{String(idx + 1).padStart(2, '0')}
                            </span>
                            {post.category && (
                              <Link className="bl-badge" to={`/categories/${encodeURIComponent(post.category.slug)}`}>
                                {post.category.name}
                              </Link>
                            )}
                            <time dateTime={post.publishedAt || post.createdAt}>
                              {fmtDate(post.publishedAt || post.createdAt)}
                            </time>
                            <span className="bl-meta-secondary">· {b.home.words(post.wordCount)}</span>
                            <span>· {b.home.minRead(post.readingMinutes)}</span>
                          </div>

                          <h3 className="bl-post-title">
                            <Link to={`/posts/${encodeURIComponent(post.slug)}`}>{post.title}</Link>
                          </h3>

                          {(post.protected || post.excerpt) && (
                            <p className="bl-post-excerpt">
                              {post.protected
                                ? UTILITY_UI_I18N[language].lockedExcerpt(post.passwordHint)
                                : post.excerpt}
                            </p>
                          )}

                          <div className="bl-post-foot">
                            <div className="bl-tag-row">
                              {post.tags.slice(0, 4).map(tag => (
                                <Link
                                  key={tag.id}
                                  className="bl-tag-chip"
                                  to={`/tags/${encodeURIComponent(tag.slug)}`}
                                >
                                  #{tag.name}
                                </Link>
                              ))}
                            </div>
                            <div className="bl-post-metrics">
                              {post.author && (
                                <span className="bl-metric-author">
                                  <UserCardTrigger
                                    language={language}
                                    user={{
                                      kind: 'author',
                                      handle: post.author.username,
                                      displayName: post.author.displayName,
                                      avatarUrl: post.author.avatarUrl,
                                      seed: post.author.id,
                                      role: post.author.role,
                                    }}
                                  >
                                    <Link to={`/authors/${encodeURIComponent(post.author.username)}`}>
                                      @{post.author.displayName}
                                    </Link>
                                  </UserCardTrigger>
                                </span>
                              )}
                              <span className="bl-metric bl-metric-views">
                                <EyeIcon /> {post.viewCount}
                              </span>
                              <span className="bl-metric">
                                <HeartIcon /> {post.likeCount}
                              </span>
                              <span className="bl-metric">
                                <CommentIcon /> {post.commentCount}
                              </span>
                            </div>
                          </div>
                        </div>

                        {post.coverUrl && (
                          <Link className="bl-post-cover-link" to={`/posts/${encodeURIComponent(post.slug)}`}>
                            <img src={post.coverUrl} alt={post.title} loading="lazy" decoding="async" />
                          </Link>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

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
