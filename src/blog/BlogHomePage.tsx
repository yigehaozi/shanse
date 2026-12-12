import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { CONTACTS, LANGUAGE_META, getBrandDisplayName, getLocaleTag, type Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { POST_EXTRAS_I18N, PULSE_I18N } from '../utils/i18n-features'
import { localizeDefaultAuthorBio, localizeDefaultSiteDesc, UTILITY_UI_I18N } from '../utils/i18n-identity'
import { COMMON_UI_I18N, PAGES_I18N } from '../utils/i18n-pages'
import { Link, navigate } from '../router'
import { BrandMark } from '../components/BrandLogo'
import { ContactIcon } from '../components/ContactIcon'
import { SwissSelect, type SwissSelectOption } from '../components/SwissSelect'
import { RoleBadge } from '../components/RoleBadge'
import { UidBadge } from '../components/UidBadge'
import { GuestbookAvatar } from '../guestbook/shared'
import { CommentIcon, EyeIcon, HeartIcon, ReactionIcon, RssIcon } from './BlogIcons'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  EnterKeyIcon,
  RefreshIcon,
  SearchIcon,
} from '../components/SwissIcons'
import { NewsletterBox } from './NewsletterBox'
import { SiteFooter } from './SiteFooter'
import { consumeInitialRouteData, fetchPosts } from './api'
import { beginAjaxActivity, getAjaxCache, setAjaxCache } from '../utils/ajaxCache'
import { UserCardTrigger } from './UserHoverCard'
import type { BlogBootstrap, PostsFeedResult, PublicAnnouncement } from './types'
import './blog.css'

interface BlogHomePageProps {
  language: Language
  bootstrap: BlogBootstrap | null
  filterCategory?: string
  filterTag?: string
  filterAuthor?: string
  initialQuery?: string
  onCopyEmail: () => void
  onCopyWechat: () => void
}

function formatDate(iso: string | null, locale: string) {
  if (!iso) return ''
  return new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(iso),
  )
}

export function BlogHomePage({
  language,
  bootstrap,
  filterCategory = '',
  filterTag = '',
  filterAuthor = '',
  initialQuery = '',
  onCopyEmail,
  onCopyWechat,
}: BlogHomePageProps) {
  const b = BLOG_I18N[language]
  const ex = POST_EXTRAS_I18N[language]
  const pc = PULSE_I18N[language]
  const px = PAGES_I18N[language].homeExtra
  const pd = PAGES_I18N[language].dossier
  const cu = COMMON_UI_I18N[language]
  const locale = getLocaleTag(language)
  const routeKey = filterCategory
    ? `/categories/${filterCategory}`
    : filterTag
      ? `/tags/${filterTag}`
      : filterAuthor
        ? `/authors/${filterAuthor}`
        : '/'

  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<'latest' | 'popular' | 'liked'>('latest')
  const [langFilter, setLangFilter] = useState('')
  const [searchInput, setSearchInput] = useState(initialQuery)
  const [query, setQuery] = useState(initialQuery)
  const [retrySeed, setRetrySeed] = useState(0)
  const [annIdx, setAnnIdx] = useState(0)
  const [annPaused, setAnnPaused] = useState(false)
  const [annExpanded, setAnnExpanded] = useState(false)
  const [mobilePulseOpen, setMobilePulseOpen] = useState(false)
  const [mobileTagsOpen, setMobileTagsOpen] = useState(false)
  const [dismissedAnn, setDismissedAnn] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('wwwss-dismissed-ann') ?? sessionStorage.getItem('wwwss-dismissed-ann')
      const parsed = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  })
  const feedCacheKey = `blog:posts:${page}:${bootstrap?.settings.postsPerPage || 10}:${filterCategory}:${filterTag}:${filterAuthor}:${langFilter}:${query}:${sort}`
  const [feed, setFeed] = useState<PostsFeedResult | null>(() => {
    const initial = consumeInitialRouteData(routeKey)
    if (initial?.feed) {
      setAjaxCache(feedCacheKey, initial.feed, 90_000)
      return initial.feed
    }
    return getAjaxCache<PostsFeedResult>(feedCacheKey, { allowStale: true })
  })
  const [loading, setLoading] = useState(!feed)
  const [error, setError] = useState(false)
  const [kbdIdx, setKbdIdx] = useState<number | null>(null)
  const cardRefs = useRef<Array<HTMLElement | null>>([])

  useEffect(() => {
    setKbdIdx(null)
    cardRefs.current = []
  }, [feed?.posts, page, filterCategory, filterTag, filterAuthor, langFilter, query, sort])

  useEffect(() => {
    const posts = feed?.posts ?? []
    if (posts.length === 0) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable ||
        document.querySelector('dialog[open]')
      ) {
        return
      }

      const key = e.key.toLowerCase()
      if (key === 'j') {
        e.preventDefault()
        setKbdIdx(prev => {
          const next = prev === null ? 0 : Math.min(posts.length - 1, prev + 1)
          requestAnimationFrame(() => {
            cardRefs.current[next]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
          })
          return next
        })
      } else if (key === 'k') {
        e.preventDefault()
        setKbdIdx(prev => {
          const next = prev === null ? 0 : Math.max(0, prev - 1)
          requestAnimationFrame(() => {
            cardRefs.current[next]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
          })
          return next
        })
      } else if (e.key === 'Enter' && kbdIdx !== null) {
        const active = document.activeElement
        if (active && active !== document.body && active.tagName !== 'ARTICLE') return
        const chosen = posts[kbdIdx]
        if (chosen) {
          e.preventDefault()
          navigate(`/posts/${encodeURIComponent(chosen.slug)}`)
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [feed?.posts, kbdIdx])

  useEffect(() => {
    setPage(1)
    setQuery(initialQuery)
    setSearchInput(initialQuery)
  }, [filterCategory, filterTag, filterAuthor, initialQuery])

  useEffect(() => {
    const cached = getAjaxCache<PostsFeedResult>(feedCacheKey, { allowStale: true })
    if (cached) {
      setFeed(cached)
      setLoading(false)
      setError(false)
    } else {
      setLoading(true)
    }
    const controller = new AbortController()
    const doneAjax = beginAjaxActivity()
    setError(false)
    fetchPosts(
      {
        page,
        limit: bootstrap?.settings.postsPerPage || 10,
        category: filterCategory,
        tag: filterTag,
        author: filterAuthor,
        lang: langFilter,
        q: query,
        sort,
      },
      controller.signal,
    )
      .then(result => {
        if (!controller.signal.aborted) {
          setAjaxCache(feedCacheKey, result, 90_000)
          setFeed(result)
        }
      })
      .catch(err => {
        if (!(err instanceof DOMException && err.name === 'AbortError')) setError(true)
      })
      .finally(() => {
        doneAjax()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [feedCacheKey, page, sort, filterCategory, filterTag, filterAuthor, langFilter, query, retrySeed, bootstrap?.settings.postsPerPage])

  const annDismissKey = (a: Pick<PublicAnnouncement, 'id' | 'content'>) => `${a.id}:${a.content}`

  const activeAnnouncements = useMemo<PublicAnnouncement[]>(() => {
    const list = bootstrap?.announcements ?? []
    const isDismissed = (a: Pick<PublicAnnouncement, 'id' | 'content'>) =>
      dismissedAnn.includes(a.id) || dismissedAnn.includes(annDismissKey(a))
    const visible = list.filter(a => !isDismissed(a))
    if (visible.length > 0) return visible
    if (list.length === 0 && bootstrap?.settings.announcement) {
      const legacy: PublicAnnouncement = {
        id: 'legacy',
        title: '',
        content: bootstrap.settings.announcement,
        linkUrl: '',
        linkLabel: '',
        level: 'accent',
        pinned: true,
        dismissible: true,
        createdAt: '',
      }
      if (!isDismissed(legacy)) return [legacy]
    }
    return []
  }, [bootstrap?.announcements, bootstrap?.settings.announcement, dismissedAnn])

  useEffect(() => {
    if (activeAnnouncements.length <= 1 || annPaused) return
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => {
      setAnnIdx(i => (i + 1) % activeAnnouncements.length)
    }, 6800)
    return () => window.clearInterval(timer)
  }, [activeAnnouncements.length, annPaused])

  const currentAnnouncement = activeAnnouncements.length
    ? activeAnnouncements[annIdx % activeAnnouncements.length]
    : null

  const dismissCurrentAnnouncement = (ann: PublicAnnouncement) => {
    const key = annDismissKey(ann)
    const next = [...new Set([...dismissedAnn, key])].slice(-60)
    setDismissedAnn(next)
    setAnnIdx(0)
    try {
      localStorage.setItem('wwwss-dismissed-ann', JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  const handleSearch = (e: FormEvent) => {
    e.preventDefault()
    setPage(1)
    setQuery(searchInput.trim())
  }

  const settings = bootstrap?.settings
  const taxonomy = bootstrap?.taxonomy
  const mastheadHeadline = settings
    ? localizeDefaultSiteDesc(settings.siteSubtitle, language)
    : ''

  const activeCategoryName =
    taxonomy?.categories.find(c => c.slug === filterCategory)?.name || filterCategory
  const activeTagName = taxonomy?.tags.find(t => t.slug === filterTag)?.name || filterTag
  const activeAuthorName =
    taxonomy?.authors.find(a => a.username === filterAuthor)?.displayName || filterAuthor

  const isCategoryVisibleInTabs = Boolean(
    filterCategory && (!taxonomy || taxonomy.categories.some(c => c.slug === filterCategory)),
  )
  const unshownCategoryFilter = filterCategory && !isCategoryVisibleInTabs ? filterCategory : ''
  const hasFilter = Boolean(filterCategory || filterTag || filterAuthor || langFilter || query)
  const activeFilterBanner = filterTag
    ? b.home.filterTag(activeTagName)
    : filterAuthor
      ? b.home.filterAuthor(activeAuthorName)
      : query
        ? b.home.filterQuery(query)
        : langFilter
          ? `${b.home.languages} // ${langFilter.toUpperCase()}`
          : unshownCategoryFilter
            ? b.home.filterCategory(activeCategoryName)
            : ''
  const showFilterBanner = Boolean(activeFilterBanner)

  return (
    <main id="main-content" className="bl-page">
      <div className="bl-container">
        <header className={`bl-masthead${mastheadHeadline ? '' : ' is-compact'}`}>
          {mastheadHeadline ? (
            <div className="bl-masthead-row">
              <h1 className="bl-masthead-headline">
                {mastheadHeadline}
                <i className="bl-masthead-dot" aria-hidden="true" />
              </h1>
            </div>
          ) : (
            <h1 className="bl-sr-only">
              {getBrandDisplayName(settings?.siteTitle, language)}
            </h1>
          )}
          {currentAnnouncement && (
            <div
              className={`bl-announcement is-${currentAnnouncement.level}${annExpanded ? ' is-expanded' : ''}`}
              role="status"
              onMouseEnter={() => setAnnPaused(true)}
              onMouseLeave={() => setAnnPaused(false)}
            >
              <div
                className="bl-announcement-main"
                onClick={() => setAnnExpanded(v => !v)}
              >
                <span className={`bl-badge${currentAnnouncement.level === 'accent' ? ' bl-badge-accent' : ''}`}>
                  {currentAnnouncement.title || px.noticeBadge}
                </span>
                <span key={currentAnnouncement.id} className="bl-announcement-text">
                  {currentAnnouncement.content}
                </span>
              </div>
              <div className="bl-announcement-aside">
                {currentAnnouncement.linkUrl && (() => {
                  const cleanLabel = (currentAnnouncement.linkLabel || '')
                    .replace(/\s*[\u2192\u2197]\s*$/u, '')
                    .trim()
                  return /^https?:\/\//i.test(currentAnnouncement.linkUrl) ? (
                    <a
                      className="bl-announcement-link"
                      href={currentAnnouncement.linkUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={cleanLabel || currentAnnouncement.title || px.noticeBadge}
                    >
                      {cleanLabel && <span className="bl-ann-link-lbl">{cleanLabel}</span>}
                      <ArrowUpRightIcon size={11} />
                    </a>
                  ) : (
                    <Link
                      className="bl-announcement-link"
                      to={currentAnnouncement.linkUrl}
                      aria-label={cleanLabel || currentAnnouncement.title || px.noticeBadge}
                    >
                      {cleanLabel && <span className="bl-ann-link-lbl">{cleanLabel}</span>}
                      <ArrowRightIcon size={11} />
                    </Link>
                  )
                })()}
                <div className="bl-announcement-ctrl">
                  {activeAnnouncements.length > 1 && (
                    <>
                      <button
                        type="button"
                        className="bl-ann-btn bl-ann-nav-btn"
                        aria-label={px.prevNotice}
                        onClick={() =>
                          setAnnIdx(i => (i - 1 + activeAnnouncements.length) % activeAnnouncements.length)
                        }
                      >
                        <ChevronLeftIcon size={11} />
                      </button>
                      <span className="bl-ann-counter">
                        {String((annIdx % activeAnnouncements.length) + 1).padStart(2, '0')}/
                        {String(activeAnnouncements.length).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        className="bl-ann-btn bl-ann-nav-btn"
                        aria-label={px.nextNotice}
                        onClick={() => setAnnIdx(i => (i + 1) % activeAnnouncements.length)}
                      >
                        <ChevronRightIcon size={11} />
                      </button>
                    </>
                  )}
                  {currentAnnouncement.dismissible && (
                    <button
                      type="button"
                      className="bl-ann-btn bl-ann-close-btn"
                      aria-label={px.dismissNotice}
                      onClick={() => dismissCurrentAnnouncement(currentAnnouncement)}
                    >
                      <CloseIcon size={11} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </header>

        <div className="bl-grid">
          <section className="bl-stream" aria-busy={loading}>
            {/* Continuous 46px architectural index bar: Editorial Section Tabs (left) + Quiet Inline Selectors (right) */}
            <div className="bl-stream-bar">
              {taxonomy && taxonomy.categories.length > 0 ? (
                <nav className="bl-section-tabs" aria-label={b.home.categories}>
                  <Link className={`bl-section-tab${!filterCategory ? ' is-active' : ''}`} to="/">
                    <span>{b.home.allPosts}</span>
                    {typeof bootstrap?.stats?.posts === 'number' && (
                      <span className="bl-section-tab-n">{bootstrap.stats.posts}</span>
                    )}
                  </Link>
                  {taxonomy.categories.map(cat => (
                    <Link
                      key={cat.id}
                      className={`bl-section-tab${filterCategory === cat.slug ? ' is-active' : ''}`}
                      to={`/categories/${encodeURIComponent(cat.slug)}`}
                    >
                      <span>{cat.name}</span>
                      <span className="bl-section-tab-n">{cat.postCount ?? 0}</span>
                    </Link>
                  ))}
                </nav>
              ) : (
                <span />
              )}

              <div className="bl-stream-utils">
                {taxonomy && taxonomy.langs.length > 1 && (
                  <SwissSelect
                    size="sm"
                    className={`bl-bar-select${langFilter ? ' is-filtered' : ''}`}
                    ariaLabel={b.home.languages}
                    value={langFilter}
                    options={[
                      { value: '', label: b.home.allLanguages },
                      ...taxonomy.langs.map(
                        (item): SwissSelectOption => ({
                          value: item.lang,
                          label: LANGUAGE_META[item.lang as Language]?.shortLabel || item.lang.toUpperCase(),
                          hint: `${LANGUAGE_META[item.lang as Language]?.nativeName || item.lang} · ${item.postCount}`,
                        }),
                      ),
                    ]}
                    onChange={val => {
                      setLangFilter(val)
                      setPage(1)
                    }}
                  />
                )}

                <SwissSelect
                  size="sm"
                  className={`bl-bar-select${sort !== 'latest' ? ' is-filtered' : ''}`}
                  ariaLabel="Sort"
                  value={sort}
                  options={[
                    { value: 'latest', label: px.sortLatest },
                    { value: 'popular', label: px.sortPopular },
                    { value: 'liked', label: px.sortLiked },
                  ]}
                  onChange={val => {
                    setSort(val as 'latest' | 'popular' | 'liked')
                    setPage(1)
                  }}
                />
              </div>
            </div>

            {showFilterBanner && (
              <div className="bl-filter-bar">
                <span>{activeFilterBanner}</span>
                <button
                  type="button"
                  className="ps-btn-glass"
                  style={{ minHeight: 28, padding: '0 10px', fontSize: '0.68rem' }}
                  onClick={() => {
                    setLangFilter('')
                    setSearchInput('')
                    setQuery('')
                    setPage(1)
                    if (unshownCategoryFilter || filterTag || filterAuthor) navigate('/')
                  }}
                >
                  {b.home.clearFilter}
                </button>
              </div>
            )}

            {loading && !feed && (
              <>
                {[0, 1, 2].map(n => (
                  <div key={n} className="bl-skeleton-row" aria-hidden="true">
                    <div className="bl-skel-bar" style={{ width: '36%' }} />
                    <div className="bl-skel-bar" style={{ width: '72%', height: 24 }} />
                    <div className="bl-skel-bar" style={{ width: '92%' }} />
                    <div className="bl-skel-bar" style={{ width: '60%' }} />
                  </div>
                ))}
              </>
            )}

            {error && (
              <div className="bl-empty">
                <p>{px.loadError}</p>
                <button type="button" className="ps-btn-glass" onClick={() => setRetrySeed(s => s + 1)}>
                  <RefreshIcon size={12} /> <span>{px.retry}</span>
                </button>
              </div>
            )}

            {!loading && !error && feed && feed.posts.length === 0 && (
              <div className="bl-empty">
                <h3>{b.home.emptyTitle}</h3>
                <p>{b.home.emptyHint}</p>
              </div>
            )}

            {feed?.posts.map((post, idx) => {
              const isLeadSpread = idx === 0 && post.pinned && Boolean(post.coverUrl) && page === 1 && !hasFilter
              const serial = String((page - 1) * (feed.limit || 10) + idx + 1).padStart(2, '0')
              const isKbdFocused = kbdIdx === idx
              if (isLeadSpread) {
                return (
                  <article
                    key={post.id}
                    ref={el => {
                      cardRefs.current[idx] = el
                    }}
                    className={`bl-lead-spread${isKbdFocused ? ' is-kbd-focus' : ''}`}
                  >
                    <Link className="bl-lead-media" to={`/posts/${encodeURIComponent(post.slug)}`}>
                      <span className="bl-lead-serial">NO.{serial}</span>
                      <img src={post.coverUrl!} alt={post.title} loading="eager" decoding="async" />
                    </Link>
                    <div className="bl-lead-body">
                      <div className="bl-post-meta">
                        <span className="bl-badge bl-badge-accent">{b.home.pinned}</span>
                        {post.protected && (
                          <span className="bl-badge">{ex.lockedBadge}</span>
                        )}
                        {post.category && (
                          <Link className="bl-badge" to={`/categories/${encodeURIComponent(post.category.slug)}`}>
                            {post.category.name}
                          </Link>
                        )}
                        <time dateTime={post.publishedAt || post.createdAt}>
                          {formatDate(post.publishedAt || post.createdAt, locale)}
                        </time>
                        <span className="bl-post-meta-read">· {b.home.minRead(post.readingMinutes)}</span>
                      </div>

                      <h2 className="bl-lead-title">
                        <Link to={`/posts/${encodeURIComponent(post.slug)}`}>{post.title}</Link>
                      </h2>

                      {(post.protected || post.excerpt) && (
                        <p className="bl-lead-excerpt">
                          {post.protected ? UTILITY_UI_I18N[language].lockedExcerpt(post.passwordHint) : post.excerpt}
                        </p>
                      )}

                      <div className="bl-post-foot">
                        <div className="bl-tag-row">
                          {post.tags.slice(0, 4).map(tag => (
                            <Link
                              key={tag.id}
                              className={`bl-tag-chip${filterTag === tag.slug ? ' is-active' : ''}`}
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
                                  bio: post.author.bio || bootstrap?.settings.defaultAuthorBio,
                                }}
                              >
                                <Link to={`/authors/${encodeURIComponent(post.author.username)}`}>
                                  @{post.author.displayName}
                                </Link>
                              </UserCardTrigger>
                            </span>
                          )}
                          <span className="bl-metric bl-metric-views" title={b.post.views}>
                            <EyeIcon /> {post.viewCount}
                          </span>
                          <span className="bl-metric" title={b.post.likes}>
                            <HeartIcon /> {post.likeCount}
                          </span>
                          <span className="bl-metric" title={b.comments.heading}>
                            <CommentIcon /> {post.commentCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              }

              return (
                <article
                  key={post.id}
                  ref={el => {
                    cardRefs.current[idx] = el
                  }}
                  className={`bl-post-card${post.coverUrl ? ' has-cover' : ''}${post.pinned ? ' is-pinned' : ''}${isKbdFocused ? ' is-kbd-focus' : ''}`}
                >
                  <div>
                    <div className="bl-post-meta">
                      <span className="bl-post-serial">{serial}</span>
                      {post.pinned && <span className="bl-badge bl-badge-accent">{b.home.pinned}</span>}
                      {post.protected && (
                        <span className="bl-badge">{ex.lockedBadge}</span>
                      )}
                      {post.category && (
                        <Link className="bl-badge" to={`/categories/${encodeURIComponent(post.category.slug)}`}>
                          {post.category.name}
                        </Link>
                      )}
                      <time dateTime={post.publishedAt || post.createdAt}>
                        {formatDate(post.publishedAt || post.createdAt, locale)}
                      </time>
                      <span className="bl-post-meta-read">· {b.home.minRead(post.readingMinutes)}</span>
                      <span className="bl-meta-lang">· {post.lang.toUpperCase()}</span>
                    </div>

                    <h2 className="bl-post-title">
                      <Link to={`/posts/${encodeURIComponent(post.slug)}`}>{post.title}</Link>
                    </h2>

                    {(post.protected || post.excerpt) && (
                      <p className="bl-post-excerpt">
                        {post.protected ? UTILITY_UI_I18N[language].lockedExcerpt(post.passwordHint) : post.excerpt}
                      </p>
                    )}

                    <div className="bl-post-foot">
                      <div className="bl-tag-row">
                        {post.tags.map(tag => (
                          <Link
                            key={tag.id}
                            className={`bl-tag-chip${filterTag === tag.slug ? ' is-active' : ''}`}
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
                                bio: post.author.bio || bootstrap?.settings.defaultAuthorBio,
                              }}
                            >
                              <Link to={`/authors/${encodeURIComponent(post.author.username)}`}>
                                @{post.author.displayName}
                              </Link>
                            </UserCardTrigger>
                          </span>
                        )}
                        <span className="bl-metric bl-metric-views" title={b.post.views}>
                          <EyeIcon /> {post.viewCount}
                        </span>
                        <span className="bl-metric" title={b.post.likes}>
                          <HeartIcon /> {post.likeCount}
                        </span>
                        <span className="bl-metric" title={b.comments.heading}>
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
              )
            })}

            {feed && feed.totalPages > 1 && (
              <nav className="bl-pagination" aria-label="Pagination">
                <button
                  type="button"
                  className="ps-btn-glass"
                  disabled={feed.page <= 1}
                  onClick={() => {
                    setPage(p => Math.max(1, p - 1))
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  <ArrowLeftIcon size={12} /> <span>{b.home.prevPage}</span>
                </button>
                <span>{b.home.pageOf(feed.page, feed.totalPages)}</span>
                <button
                  type="button"
                  className="ps-btn-glass"
                  disabled={feed.page >= feed.totalPages}
                  onClick={() => {
                    setPage(p => Math.min(feed.totalPages, p + 1))
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  <span>{b.home.nextPage}</span> <ArrowRightIcon size={12} />
                </button>
              </nav>
            )}
          </section>

          <aside className="bl-aside">
            {/* Exact 46px seamless search bar aligned pixel-for-pixel with left stream bar */}
            <form className="bl-aside-search-cell" onSubmit={handleSearch}>
              <SearchIcon size={14} className="bl-aside-search-ico" strokeWidth={1.8} />
              <input
                type="text"
                inputMode="search"
                className="bl-aside-search-input"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                placeholder={b.home.searchPlaceholder}
                aria-label={b.nav.search}
              />
              {searchInput && (
                <button
                  type="button"
                  className="bl-aside-search-act"
                  aria-label={b.home.clearFilter}
                  onClick={() => {
                    setSearchInput('')
                    setQuery('')
                    setPage(1)
                  }}
                >
                  <CloseIcon size={12} />
                </button>
              )}
              <button type="submit" className="bl-aside-search-act is-go" aria-label={b.nav.search} title={b.nav.search}>
                <EnterKeyIcon size={12} />
              </button>
            </form>

            {/* Site Owner / Host Dossier Card */}
            <section className="bl-host-card" aria-label={px.hostEyebrow}>
              <div className="bl-host-head">
                <span className="bl-aside-title">{px.hostEyebrow}</span>
                <span className="bl-host-status">
                  <span className="bl-status-dot" aria-hidden="true" />
                  {pd.statusActive}
                </span>
              </div>

              {(() => {
                const primaryAuthor =
                  bootstrap?.taxonomy.authors.find(a => a.role === 'admin') ?? bootstrap?.taxonomy.authors[0]
                const hostHandle = primaryAuthor?.username || 'admin'
                const hostName = primaryAuthor?.displayName || bootstrap?.settings.defaultAuthorName || 'Admin'
                return (
                  <UserCardTrigger
                    language={language}
                    block
                    user={{
                      kind: 'author',
                      handle: hostHandle,
                      uid: primaryAuthor?.uid ?? null,
                      isVanityUid: primaryAuthor?.isVanityUid,
                      uidLabel: primaryAuthor?.uidLabel,
                      displayName: hostName,
                      avatarUrl: primaryAuthor?.avatarUrl,
                      avatarFrame: primaryAuthor?.avatarFrame,
                      seed: primaryAuthor?.id || 'admin',
                      role: primaryAuthor?.role || 'admin',
                      bio: primaryAuthor?.bio || bootstrap?.settings.defaultAuthorBio,
                    }}
                  >
                    <Link
                      to={`/authors/${encodeURIComponent(hostHandle)}`}
                      className="bl-host-identity"
                      style={{ textDecoration: 'none', color: 'inherit' }}
                    >
                      {primaryAuthor?.avatarUrl ? (
                        <div className="uc-avatar-frame">
                          <GuestbookAvatar
                            seed={primaryAuthor.id}
                            avatarUrl={primaryAuthor.avatarUrl}
                            frame={primaryAuthor.avatarFrame}
                            size={40}
                          />
                        </div>
                      ) : (
                        <BrandMark size={40} />
                      )}
                      <div className="bl-host-ident-text">
                        <div className="bl-host-name" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span>{hostName}</span>
                          {primaryAuthor?.role ? (
                            <RoleBadge role={primaryAuthor.role} language={language} compact />
                          ) : null}
                          {primaryAuthor?.uid ? (
                            <UidBadge
                              uid={primaryAuthor.uid}
                              isVanity={primaryAuthor.isVanityUid}
                              label={primaryAuthor.uidLabel}
                              language={language}
                              size="sm"
                            />
                          ) : null}
                        </div>
                        <div className="bl-host-handle">
                          @{hostHandle} · {getBrandDisplayName(bootstrap?.settings.siteTitle, language)}
                        </div>
                      </div>
                    </Link>
                  </UserCardTrigger>
                )
              })()}

              {bootstrap?.settings.defaultAuthorBio && (
                <p className="bl-host-bio">
                  {localizeDefaultAuthorBio(bootstrap.settings.defaultAuthorBio, language)}
                </p>
              )}

              <div className="bl-host-actions">
                <Link className="bl-host-action" to="/about">
                  <span>{px.hostAboutCta}</span>
                  <ArrowRightIcon size={12} />
                </Link>
                <Link className="bl-host-action" to="/domains">
                  <span>{b.nav.domains}</span>
                  <ArrowUpRightIcon size={12} />
                </Link>
              </div>
            </section>

            {/* Site Telemetry Index Cells */}
            {bootstrap?.stats && (
              <div
                className="bl-pulse-strip"
                data-cols={typeof bootstrap.stats.notes === 'number' ? '4' : '3'}
              >
                <Link className="bl-pulse-cell" to="/archive">
                  <strong className="bl-pulse-num">{bootstrap.stats.posts}</strong>
                  <span className="bl-pulse-lbl">{b.home.articlesUnit}</span>
                </Link>
                {typeof bootstrap.stats.notes === 'number' && (
                  <Link className="bl-pulse-cell" to="/notes">
                    <strong className="bl-pulse-num">{bootstrap.stats.notes}</strong>
                    <span className="bl-pulse-lbl">{b.nav.notes}</span>
                  </Link>
                )}
                <Link className="bl-pulse-cell" to="/links">
                  <strong className="bl-pulse-num">{bootstrap.stats.links}</strong>
                  <span className="bl-pulse-lbl">{b.nav.links}</span>
                </Link>
                <Link className="bl-pulse-cell" to="/guestbook">
                  <strong className="bl-pulse-num">{bootstrap.stats.guestbook}</strong>
                  <span className="bl-pulse-lbl">{b.nav.guestbook}</span>
                </Link>
              </div>
            )}

            {/* Latest Pulse Micro-Stream Sidebar Card */}
            {bootstrap?.latestPulse && bootstrap.latestPulse.length > 0 && (
              <section
                className={`bl-aside-pulse bl-aside-collapsible${mobilePulseOpen ? ' is-mobile-open' : ''}`}
                aria-label={b.nav.notes}
              >
                <button
                  type="button"
                  className="bl-aside-mobile-toggle"
                  aria-expanded={mobilePulseOpen}
                  onClick={() => setMobilePulseOpen(v => !v)}
                >
                  <span>{pc.sidebarHeading}</span>
                  <ChevronDownIcon size={12} className="bl-aside-mobile-chevron" />
                </button>
                <div className="bl-aside-pulse-head">
                  <span className="bl-aside-title" style={{ marginBottom: 0 }}>
                    {pc.sidebarHeading}
                  </span>
                  <Link className="bl-aside-pulse-more" to="/notes">
                    <span>{pc.allLink}</span> <ArrowRightIcon size={11} />
                  </Link>
                </div>
                <div className="bl-aside-pulse-list bl-aside-collapsible-body">
                  {bootstrap.latestPulse.map(note => (
                    <Link key={note.id} className="bl-aside-pulse-item" to="/notes">
                      <div
                        className="bl-aside-pulse-text"
                        dangerouslySetInnerHTML={{ __html: note.contentHtml }}
                      />
                      <div className="bl-aside-pulse-meta">
                        <time dateTime={note.createdAt}>{formatDate(note.createdAt, locale)}</time>
                        {note.images.length > 0 && <span>{pc.imgBadge(note.images.length)}</span>}
                        {note.likeCount > 0 && (
                          <span className="bl-metric">
                            <ReactionIcon kind="insight" size={11} /> {note.likeCount}
                          </span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Double Opt-in Newsletter Box */}
            {bootstrap?.settings.newsletterEnabled !== false && (
              <NewsletterBox language={language} variant="sidebar" />
            )}

            {/* Proportional Tag Density Ledger (visually distinct from article inline chips) */}
            {taxonomy && taxonomy.tags.length > 0 && (() => {
              const topTags = taxonomy.tags.slice(0, 10)
              const maxCnt = Math.max(1, ...topTags.map(t => t.postCount ?? 0))
              return (
                <div className={`bl-aside-block bl-aside-tags bl-aside-collapsible${mobileTagsOpen ? ' is-mobile-open' : ''}`}>
                  <button
                    type="button"
                    className="bl-aside-mobile-toggle"
                    aria-expanded={mobileTagsOpen}
                    onClick={() => setMobileTagsOpen(v => !v)}
                  >
                    <span>{b.home.tags}</span>
                    <ChevronDownIcon size={12} className="bl-aside-mobile-chevron" />
                  </button>
                  <h2 className="bl-aside-title bl-aside-desktop-title">{b.home.tags}</h2>
                  <div className="bl-tag-ledger bl-aside-collapsible-body">
                    {topTags.map(tag => {
                      const cnt = tag.postCount ?? 0
                      const pct = Math.max(14, Math.round((cnt / maxCnt) * 100))
                      return (
                        <Link
                          key={tag.id}
                          className={`bl-tag-ledger-row${filterTag === tag.slug ? ' is-active' : ''}`}
                          to={`/tags/${encodeURIComponent(tag.slug)}`}
                        >
                          <span className="bl-tag-ledger-name">#{tag.name}</span>
                          <span className="bl-tag-ledger-bar-wrap" aria-hidden="true">
                            <span className="bl-tag-ledger-bar" style={{ width: `${pct}%` }} />
                          </span>
                          <span className="bl-tag-ledger-n">{String(cnt).padStart(2, '0')}</span>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              )
            })()}

            <div className="bl-aside-block bl-aside-contacts">
              <h2 className="bl-aside-title">{b.home.contacts}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(bootstrap?.settings.contactEmail !== undefined
                  ? bootstrap.settings.contactEmail
                  : CONTACTS.email
                ).trim() && (
                  <button
                    type="button"
                    className="bl-tag-chip"
                    onClick={onCopyEmail}
                    data-sw-tip={(bootstrap?.settings.contactEmail !== undefined
                      ? bootstrap.settings.contactEmail
                      : CONTACTS.email
                    ).trim()}
                    data-sw-tip-code={cu.email}
                  >
                    <ContactIcon kind="email" /> {cu.email}
                  </button>
                )}
                {(bootstrap?.settings.contactWechat !== undefined
                  ? bootstrap.settings.contactWechat
                  : CONTACTS.wechat
                ).trim() && (
                  <button
                    type="button"
                    className="bl-tag-chip"
                    onClick={onCopyWechat}
                    data-sw-tip={(bootstrap?.settings.contactWechat !== undefined
                      ? bootstrap.settings.contactWechat
                      : CONTACTS.wechat
                    ).trim()}
                    data-sw-tip-code={cu.wechat}
                  >
                    <ContactIcon kind="wechat" /> {cu.wechat}
                  </button>
                )}
                <a className="bl-tag-chip" href="/rss.xml" target="_blank" rel="noreferrer">
                  <RssIcon size={12} /> RSS
                </a>
                <a className="bl-tag-chip" href="/admin/">
                  {cu.admin}
                </a>
              </div>
            </div>
          </aside>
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
