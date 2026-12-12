import { useEffect, useMemo, useRef, useState } from 'react'
import { getLocaleTag, type Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { POST_EXTRAS_I18N } from '../utils/i18n-features'
import { UTILITY_UI_I18N } from '../utils/i18n-identity'
import { COMMON_UI_I18N, MOBILE_UI_I18N } from '../utils/i18n-pages'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { Link } from '../router'
import { useBookmarks } from './bookmarks'
import { SiteFooter } from './SiteFooter'
import { consumeInitialRouteData, fetchArchive } from './api'
import { beginAjaxActivity, getAjaxCache, setAjaxCache } from '../utils/ajaxCache'
import { UserCardTrigger } from './UserHoverCard'
import { ArrowRightIcon, ChevronDownIcon, CloseIcon, StarIcon } from '../components/SwissIcons'
import type { ArchiveResult, BlogBootstrap } from './types'
import './blog.css'

interface ArchivePageProps {
  language: Language
  bootstrap: BlogBootstrap | null
  onCopyEmail: () => void
  onCopyWechat: () => void
}

export function ArchivePage({ language, bootstrap, onCopyEmail, onCopyWechat }: ArchivePageProps) {
  const b = BLOG_I18N[language]
  const ex = POST_EXTRAS_I18N[language]
  const cu = COMMON_UI_I18N[language]
  const up = UPGRADE_I18N[language]
  const locale = getLocaleTag(language)
  const { bookmarks, remove: removeBookmark, clear: clearBookmarks } = useBookmarks()
  const [data, setData] = useState<ArchiveResult | null>(() => {
    const init = consumeInitialRouteData('/archive')
    if (init?.archive) {
      setAjaxCache('blog:archive', init.archive, 180_000)
      return init.archive
    }
    return getAjaxCache<ArchiveResult>('blog:archive', { allowStale: true })
  })
  const [loading, setLoading] = useState(!data)
  const [mobileHeatmapOpen, setMobileHeatmapOpen] = useState(false)
  const mui = MOBILE_UI_I18N[language]
  const [activeCat, setActiveCat] = useState<string>('')
  const [showBookmarks, setShowBookmarks] = useState(false)
  const [hoverDay, setHoverDay] = useState<{ date: string; count: number } | null>(null)
  const heatmapScrollRef = useRef<HTMLDivElement>(null)

  const heatmap = useMemo(() => {
    const map = data?.activityByDay ?? {}
    const today = new Date()
    const endUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
    // Align grid so last column ends on Saturday (7 rows: Sun..Sat, 52 weeks = 364 days)
    const dayOfWeek = endUtc.getUTCDay()
    const alignedEnd = new Date(endUtc.getTime() + (6 - dayOfWeek) * 86400_000)
    const startUtc = new Date(alignedEnd.getTime() - (52 * 7 - 1) * 86400_000)

    const weeks: Array<Array<{ date: string; count: number; level: 0 | 1 | 2 | 3 | 4; future: boolean }>> = []
    let activeDays = 0
    let totalOutputs = 0

    for (let w = 0; w < 52; w++) {
      const col: Array<{ date: string; count: number; level: 0 | 1 | 2 | 3 | 4; future: boolean }> = []
      for (let d = 0; d < 7; d++) {
        const cur = new Date(startUtc.getTime() + (w * 7 + d) * 86400_000)
        const iso = cur.toISOString().slice(0, 10)
        const future = cur.getTime() > endUtc.getTime()
        const count = future ? 0 : map[iso] || 0
        if (count > 0) {
          activeDays += 1
          totalOutputs += count
        }
        const level: 0 | 1 | 2 | 3 | 4 =
          count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4
        col.push({ date: iso, count, level, future })
      }
      weeks.push(col)
    }
    return { weeks, activeDays, totalOutputs }
  }, [data?.activityByDay])

  useEffect(() => {
    const controller = new AbortController()
    const doneAjax = beginAjaxActivity()
    fetchArchive(controller.signal)
      .then(res => {
        if (!controller.signal.aborted) {
          setAjaxCache('blog:archive', res, 180_000)
          setData(res)
        }
      })
      .catch(() => {
        /* ignore abort / transient load error */
      })
      .finally(() => {
        doneAjax()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!data) return
    const scroller = heatmapScrollRef.current
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      scroller.scrollLeft = scroller.scrollWidth
    }
  }, [data])

  const fmtMonthDay = (iso: string) =>
    new Intl.DateTimeFormat(locale, { month: '2-digit', day: '2-digit' }).format(new Date(iso))

  const filteredYears = useMemo(() => {
    if (!data) return []
    if (!activeCat) return data.years
    return data.years
      .map(group => ({
        year: group.year,
        posts: group.posts.filter(p => p.category?.slug === activeCat),
      }))
      .filter(group => group.posts.length > 0)
  }, [data, activeCat])

  const totalMinutes = useMemo(() => {
    if (!data) return 0
    return data.years.reduce((sum, g) => sum + g.posts.reduce((s, p) => s + (p.readingMinutes || 1), 0), 0)
  }, [data])

  const activeCategories = useMemo(
    () => (data?.categories ?? []).filter(c => (c.postCount ?? 0) > 0),
    [data],
  )

  return (
    <main id="main-content" className="bl-page">
      <div className="bl-container">
        {/* Distinct Chronological Spec Masthead */}
        <header className="bl-archive-head">
          <div className="bl-archive-head-copy">
            <div className="bl-archive-title-row">
              <h1 className="bl-masthead-title">{b.archive.title}</h1>
              <Link to="/series" className="bl-archive-series-link">
                <span>{up.seriesIndex.viewAll}</span> <ArrowRightIcon size={11} />
              </Link>
            </div>
            {data && <p className="bl-masthead-sub">{b.archive.subtitle(data.totalPosts)}</p>}
          </div>

          {data && (
            <dl className="bl-archive-stats">
              <div>
                <dt>{b.home.articlesUnit}</dt>
                <dd>{String(data.totalPosts).padStart(2, '0')}</dd>
              </div>
              {typeof data.totalNotes === 'number' && (
                <div>
                  <dt>{b.nav.notes}</dt>
                  <dd>{String(data.totalNotes).padStart(2, '0')}</dd>
                </div>
              )}
              <div>
                <dt>{b.archive.categoriesTitle}</dt>
                <dd>{String(activeCategories.length).padStart(2, '0')}</dd>
              </div>
              <div>
                <dt>{UTILITY_UI_I18N[language].minutesUnit}</dt>
                <dd>{String(totalMinutes).padStart(2, '0')}</dd>
              </div>
            </dl>
          )}
        </header>

        {/* 52-Week × 7-Day Swiss Square Contribution Heatmap */}
        {data && (
          <section
            className={`bl-heatmap-card${mobileHeatmapOpen ? ' is-mobile-open' : ''}`}
            aria-label={ex.heatmapAria}
          >
            <div className="bl-heatmap-head">
              <div className="bl-heatmap-title-group">
                <span className="bl-eyebrow" style={{ marginBottom: 0 }}>
                  <i aria-hidden="true" />
                  <span>{ex.heatmapTitle(heatmap.activeDays, heatmap.totalOutputs)}</span>
                </span>
                <button
                  type="button"
                  className="bl-heatmap-mobile-toggle"
                  aria-expanded={mobileHeatmapOpen}
                  onClick={() => setMobileHeatmapOpen(v => !v)}
                >
                  <span>{mobileHeatmapOpen ? mui.collapseHeatmap : mui.expandHeatmap}</span>
                  <ChevronDownIcon size={11} className="bl-heatmap-mobile-chev" />
                </button>
              </div>
              <div className="bl-heatmap-meta">
                <span className="bl-heatmap-readout">
                  {hoverDay ? ex.heatmapDay(hoverDay.date, hoverDay.count) : ex.heatmapHint}
                </span>
                <span className="bl-heatmap-legend" aria-hidden="true">
                  <span>{ex.heatmapLess}</span>
                  <i data-level="0" />
                  <i data-level="1" />
                  <i data-level="2" />
                  <i data-level="3" />
                  <i data-level="4" />
                  <span>{ex.heatmapMore}</span>
                </span>
              </div>
            </div>

            <div ref={heatmapScrollRef} className="bl-heatmap-scroll">
              <div
                className="bl-heatmap-grid"
                onMouseLeave={() => setHoverDay(null)}
              >
                {heatmap.weeks.map((week, wIdx) => (
                  <div key={wIdx} className="bl-heatmap-col">
                    {week.map(cell => {
                      const isSelected = hoverDay?.date === cell.date
                      return (
                        <button
                          key={cell.date}
                          type="button"
                          disabled={cell.future}
                          className={`bl-heatmap-cell${cell.future ? ' is-future' : ''}${isSelected ? ' is-selected' : ''}`}
                          data-level={cell.level}
                          title={`${cell.date}: ${cell.count}`}
                          aria-label={`${cell.date}: ${cell.count}`}
                          aria-pressed={isSelected}
                          onMouseEnter={() => {
                            if (!cell.future) setHoverDay({ date: cell.date, count: cell.count })
                          }}
                          onClick={() => {
                            if (!cell.future) {
                              setHoverDay(cur =>
                                cur?.date === cell.date ? null : { date: cell.date, count: cell.count },
                              )
                            }
                          }}
                        />
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Interactive In-Page Section Underline Filter Bar */}
        {data && (activeCategories.length > 0 || bookmarks.length > 0) && (
          <div className="bl-stream-bar bl-archive-bar">
            <nav className="bl-section-tabs" aria-label={b.archive.categoriesTitle}>
              <button
                type="button"
                className={`bl-section-tab${!showBookmarks && !activeCat ? ' is-active' : ''}`}
                onClick={() => {
                  setShowBookmarks(false)
                  setActiveCat('')
                }}
              >
                <span>{b.home.allPosts}</span>
                <span className="bl-section-tab-n">{data.totalPosts}</span>
              </button>
              {activeCategories.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  className={`bl-section-tab${!showBookmarks && activeCat === cat.slug ? ' is-active' : ''}`}
                  onClick={() => {
                    setShowBookmarks(false)
                    setActiveCat(cur => (cur === cat.slug ? '' : cat.slug))
                  }}
                >
                  <span>{cat.name}</span>
                  <span className="bl-section-tab-n">{cat.postCount ?? 0}</span>
                </button>
              ))}
              {bookmarks.length > 0 && (
                <button
                  type="button"
                  className={`bl-section-tab${showBookmarks ? ' is-active' : ''}`}
                  onClick={() => setShowBookmarks(v => !v)}
                >
                  <span><StarIcon size={11} filled /> {up.bookmark.save}</span>
                  <span className="bl-section-tab-n">{bookmarks.length}</span>
                </button>
              )}
            </nav>

            {!showBookmarks && data.years.length > 1 && (
              <div className="bl-archive-year-jumps">
                {data.years.map(g => (
                  <a key={g.year} href={`#year-${g.year}`} className="bl-archive-year-pill">
                    {g.year}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Saved Bookmarks Ledger (when toggled) */}
        {showBookmarks && (
          <section className="bl-ledger bl-bm-ledger" aria-label={up.bookmark.heading}>
            <div className="bl-bm-bar">
              <span>{up.bookmark.heading} · {bookmarks.length}</span>
              {bookmarks.length > 0 && (
                <button type="button" className="bl-search-sec-action" onClick={clearBookmarks}>
                  {up.bookmark.clearAll}
                </button>
              )}
            </div>
            {bookmarks.length === 0 ? (
              <div className="bl-empty"><p>{up.bookmark.empty}</p></div>
            ) : (
              bookmarks.map(bm => (
                <div key={bm.slug} className="bl-ledger-row bl-bm-row">
                  <time className="bl-ledger-date" dateTime={bm.savedAt}>
                    {fmtMonthDay(bm.savedAt)}
                  </time>
                  <Link className="bl-ledger-title" to={`/posts/${encodeURIComponent(bm.slug)}`}>
                    <span>{bm.title}</span>
                  </Link>
                  <div className="bl-ledger-meta">
                    <span className="bl-ledger-read">{b.home.minRead(bm.readingMinutes)}</span>
                    {bm.categoryName && <span className="bl-badge">{bm.categoryName}</span>}
                    <button
                      type="button"
                      className="bl-bm-remove"
                      aria-label={up.bookmark.removeAria}
                      onClick={() => removeBookmark(bm.slug)}
                    >
                      <CloseIcon size={11} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* Full-Width 2-Column Chronological Year Ledger */}
        {!showBookmarks && (
        <section className="bl-ledger" aria-label={b.archive.title}>
          {loading && <div className="bl-empty"><p>{cu.loading}</p></div>}
          {!loading && filteredYears.length === 0 && (
            <div className="bl-empty"><p>{b.archive.empty}</p></div>
          )}

          {filteredYears.map(group => (
            <div key={group.year} id={`year-${group.year}`} className="bl-ledger-year">
              <div className="bl-ledger-year-col">
                <h2 className="bl-ledger-year-num">{group.year}</h2>
                <span className="bl-ledger-year-count">
                  {String(group.posts.length).padStart(2, '0')} // {b.home.articlesUnit}
                </span>
              </div>

              <div className="bl-ledger-rows">
                {group.posts.map(post => (
                  <div key={post.id} className="bl-ledger-row">
                    <time className="bl-ledger-date" dateTime={post.publishedAt}>
                      {fmtMonthDay(post.publishedAt)}
                    </time>
                    <Link className="bl-ledger-title" to={`/posts/${encodeURIComponent(post.slug)}`}>
                      {post.pinned && <i className="bl-ledger-pin" aria-hidden="true" />}
                      <span>{post.title}</span>
                    </Link>
                    <div className="bl-ledger-meta">
                      {post.author && (
                        <UserCardTrigger
                          language={language}
                          user={{
                            kind: 'author',
                            handle: post.author.username,
                            displayName: post.author.displayName,
                            avatarUrl: post.author.avatarUrl,
                            seed: post.author.id,
                            role: post.author.role,
                            bio: post.author.bio || bootstrap?.settings.defaultAuthorBio,
                          }}
                        >
                          <Link
                            className="bl-ledger-author"
                            to={`/authors/${encodeURIComponent(post.author.username)}`}
                            style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}
                          >
                            @{post.author.displayName}
                          </Link>
                        </UserCardTrigger>
                      )}
                      <span className="bl-ledger-lang">{post.lang.toUpperCase()}</span>
                      <span className="bl-ledger-read">{b.home.minRead(post.readingMinutes)}</span>
                      {post.category && (
                        <Link className="bl-badge" to={`/categories/${encodeURIComponent(post.category.slug)}`}>
                          {post.category.name}
                        </Link>
                      )}
                      <Link
                        className="bl-ledger-go"
                        to={`/posts/${encodeURIComponent(post.slug)}`}
                        aria-hidden="true"
                        tabIndex={-1}
                      >
                        <ArrowRightIcon size={12} />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
        )}

        {/* Bottom 2-Column Full-Width Taxonomy Matrix */}
        {data && (data.categories.length > 0 || data.tags.length > 0) && (
          <section className="bl-archive-taxonomy" aria-label={b.archive.categoriesTitle}>
            {data.categories.length > 0 && (
              <div className="bl-archive-tax-col">
                <h2 className="bl-aside-title">{b.archive.categoriesTitle}</h2>
                <div className="bl-cat-list">
                  {data.categories.map(cat => (
                    <Link key={cat.id} className="bl-cat-item" to={`/categories/${encodeURIComponent(cat.slug)}`}>
                      <span>{cat.name}</span>
                      <span className="bl-cat-count">{String(cat.postCount ?? 0).padStart(2, '0')}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {data.tags.length > 0 && (
              <div className="bl-archive-tax-col">
                <h2 className="bl-aside-title">{b.archive.tagsTitle}</h2>
                <div className="bl-tag-row">
                  {data.tags.map(tag => (
                    <Link key={tag.id} className="bl-tag-chip" to={`/tags/${encodeURIComponent(tag.slug)}`}>
                      #{tag.name} <span className="bl-chip-count">{tag.postCount ?? 0}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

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
