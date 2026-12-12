import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { markNotificationsRead } from '../auth/authApi'
import {
  CloseIcon,
  HashIdIcon,
  LayoutCardsIcon,
  LayoutCompactIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
} from '../components/SwissIcons'
import { SwissPagination } from '../components/SwissPagination'
import { SwissSelect } from '../components/SwissSelect'
import { Link, navigate } from '../router'
import { getCirclesI18n } from '../utils/i18n-circles'
import { getEconomyCopy } from '../utils/i18n-economy'
import { getSocialQuestsCopy } from '../utils/i18n-social'
import type { Language } from '../utils/languages'
import { CircleWorkspaceShell } from './CircleWorkspaceShell'
import { ForumSidebarRail } from './ForumSidebarRail'
import { ForumTopicTable, type ForumViewMode } from './ForumTopicTable'
import { getForumCopy } from './forumI18n'
import { useThreadTypesConfig } from './useThreadTypesConfig'
import { beginAjaxActivity } from '../utils/ajaxCache'
import {
  buildForumLobbyCacheKey,
  fetchCirclesLobby,
  getCachedForumLobby,
  seedCachedForumSectionsList,
  setCachedForumLobby,
  type CircleLobbyResponse,
  type CircleLobbyThreadItem,
  type ThreadKind,
} from './circlesApi'
import '../auth/auth.css'
import './circles.css'

const FORUM_PAGE_SIZE = 20
const VIEW_STORAGE_KEY = 'wwwss-forum-view'

function loadStoredViewMode(): ForumViewMode {
  try {
    const raw = window.localStorage.getItem(VIEW_STORAGE_KEY)
    return raw === 'cards' ? 'cards' : 'compact'
  } catch {
    return 'compact'
  }
}

export function CirclesDirectoryPage({
  language,
  search = '',
  initialTag = '',
}: {
  language: Language
  search?: string
  initialTag?: string
}) {
  const dict = getCirclesI18n(language)
  const cT = dict.circle
  const fT = getForumCopy(language)
  const socialCopy = getSocialQuestsCopy(language)
  const threadTypesCfg = useThreadTypesConfig()
  const { user, authReady, unreadCount, openAuthModal, applyNotificationSummary } = useAuth()

  // Parse URL query state (?page=N&filter=...&sort=...&kind=...&q=...&section=...)
  const urlState = useMemo(() => {
    const qs = new URLSearchParams(search || '')
    const rawFilter = (qs.get('filter') || 'all').toLowerCase()
    const filter: 'all' | 'essence' | 'unanswered' | 'watched' | 'following' =
      rawFilter === 'essence' ||
      rawFilter === 'unanswered' ||
      rawFilter === 'watched' ||
      rawFilter === 'following'
        ? rawFilter
        : 'all'
    const rawSort = (qs.get('sort') || 'latest').toLowerCase()
    const sort: 'latest' | 'newest' | 'hot' | 'replies' =
      rawSort === 'newest' || rawSort === 'hot' || rawSort === 'popular' || rawSort === 'replies'
        ? (rawSort === 'popular' ? 'hot' : rawSort)
        : 'latest'
    const pageRaw = Number(qs.get('page') || 1)
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1
    const kind = qs.get('kind') || ''
    const q = qs.get('q') || ''
    const section = qs.get('section') || ''
    const tag = initialTag || qs.get('tag') || ''
    return { filter, sort, page, kind, q, section, tag }
  }, [search, initialTag])

  const lobbyCacheKey = useMemo(
    () =>
      buildForumLobbyCacheKey(
        {
          filter: urlState.filter,
          section: urlState.section || undefined,
          tag: urlState.tag || undefined,
          kind: urlState.kind || undefined,
          sort: urlState.sort,
          q: urlState.q || undefined,
          page: urlState.page,
          pageSize: FORUM_PAGE_SIZE,
        },
        user?.id,
      ),
    [urlState, user?.id],
  )

  const [queryInput, setQueryInput] = useState(urlState.q)
  const [viewMode, setViewMode] = useState<ForumViewMode>(() => loadStoredViewMode())
  const [lobbyData, setLobbyData] = useState<CircleLobbyResponse | null>(() => getCachedForumLobby(lobbyCacheKey))
  const [threads, setThreads] = useState<CircleLobbyThreadItem[]>(() => getCachedForumLobby(lobbyCacheKey)?.threads ?? [])
  const [loading, setLoading] = useState(() => !getCachedForumLobby(lobbyCacheKey))
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [followingItems, setFollowingItems] = useState<
    Array<{
      itemType: 'thread' | 'post'
      id: string
      title: string
      url: string
      boardName: string
      excerpt: string
      replyCount: number
      viewCount: number
      createdAt: string
      author: { username: string; displayName: string }
    }>
  >([])
  const [followingLoading, setFollowingLoading] = useState(false)
  const stageTopRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setQueryInput(urlState.q)
  }, [urlState.q])

  const buildForumUrl = useCallback(
    (overrides: Partial<typeof urlState> & { tag?: string }) => {
      const next = { ...urlState, ...overrides }
      const basePath = next.tag ? `/forum/tag/${encodeURIComponent(next.tag.toLowerCase())}` : '/forum'
      const qs = new URLSearchParams()
      if (next.filter && next.filter !== 'all') qs.set('filter', next.filter)
      if (next.sort && next.sort !== 'latest') qs.set('sort', next.sort)
      if (next.kind) qs.set('kind', next.kind)
      if (next.section) qs.set('section', next.section)
      if (next.q && next.q.trim()) qs.set('q', next.q.trim())
      if (next.page && next.page > 1) qs.set('page', String(next.page))
      const qStr = qs.toString()
      return `${basePath}${qStr ? `?${qStr}` : ''}`
    },
    [urlState],
  )

  const goFilter = useCallback(
    (patch: Partial<typeof urlState> & { tag?: string }, replace = false) => {
      navigate(buildForumUrl({ ...patch, page: patch.page ?? 1 }), { replace })
    },
    [buildForumUrl],
  )

  // Debounced search query push
  useEffect(() => {
    const trimmed = queryInput.trim()
    if (trimmed === urlState.q) return
    const timer = window.setTimeout(() => {
      goFilter({ q: trimmed, page: 1 }, true)
    }, 260)
    return () => window.clearTimeout(timer)
  }, [queryInput, urlState.q, goFilter])

  const handleViewChange = (next: ForumViewMode) => {
    setViewMode(next)
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next)
    } catch {
      /* ignore storage errors */
    }
  }

  // Clear lobby-scoped notifications on visit
  useEffect(() => {
    if (!authReady || !user || unreadCount <= 0) return
    void markNotificationsRead({ types: ['join_rejected', 'circle_banned'] })
      .then(res => {
        if ((res.marked ?? 0) > 0) applyNotificationSummary(res)
      })
      .catch(() => {})
  }, [authReady, user, unreadCount, applyNotificationSummary])

  const loadForum = useCallback(
    async (signal?: AbortSignal) => {
      if (urlState.filter === 'following') {
        if (!user) {
          setFollowingItems([])
          setFollowingLoading(false)
          setLoading(false)
          return
        }
        setFollowingLoading(true)
        const doneAjax = beginAjaxActivity()
        try {
          const r = await fetch('/api/forum/following?limit=30', { credentials: 'same-origin', signal })
          const json = r.ok ? await r.json() : { items: [] }
          if (!signal?.aborted) {
            setFollowingItems(Array.isArray(json.items) ? json.items : [])
          }
        } catch {
          /* ignore abort */
        } finally {
          doneAjax()
          if (!signal?.aborted) {
            setFollowingLoading(false)
            setLoading(false)
          }
        }
        return
      }
      const cached = getCachedForumLobby(lobbyCacheKey)
      if (cached) {
        setLobbyData(cached)
        setThreads(cached.threads || [])
        setLoading(false)
        setFetchError(null)
      } else {
        setLoading(true)
      }
      setFetchError(null)
      const doneAjax = beginAjaxActivity()
      try {
        const res = await fetchCirclesLobby(
          {
            filter: urlState.filter,
            section: urlState.section || undefined,
            tag: urlState.tag || undefined,
            kind: urlState.kind || undefined,
            sort: urlState.sort,
            q: urlState.q || undefined,
            page: urlState.page,
            pageSize: FORUM_PAGE_SIZE,
          },
          signal,
        )
        if (signal?.aborted) return
        setCachedForumLobby(lobbyCacheKey, res)
        if (res.sections?.length) seedCachedForumSectionsList(res.sections, user?.id)
        setLobbyData(res)
        setThreads(res.threads || [])
      } catch (err) {
        if (signal?.aborted || (err as Error)?.name === 'AbortError') return
        setFetchError((err as Error)?.message || 'unavailable')
      } finally {
        doneAjax()
        if (!signal?.aborted) setLoading(false)
      }
    },
    [urlState, lobbyCacheKey, user?.id],
  )

  useEffect(() => {
    if (!authReady) return
    const ac = new AbortController()
    void loadForum(ac.signal)
    return () => ac.abort()
  }, [authReady, user?.id, loadForum])

  const kindOptions = useMemo(() => {
    const enabled = threadTypesCfg.enabledKinds || []
    return [
      { value: '', label: cT.allKinds },
      ...enabled.map((k: ThreadKind) => ({ value: k, label: dict.thread.kinds[k] || k })),
    ]
  }, [threadTypesCfg.enabledKinds, cT, dict.thread.kinds])

  const handleNewPostClick = () => {
    if (!user) {
      openAuthModal('login')
      return
    }
    navigate('/forum/new')
  }

  const totalItems = lobbyData?.total ?? 0

  return (
    <CircleWorkspaceShell
      language={language}
      activeNav="lobby"
      activeFilter={urlState.filter === 'following' ? 'all' : urlState.filter}
      activeSectionSlug={urlState.section}
      sections={lobbyData?.sections}
      onSelectFilter={f => goFilter({ filter: f, tag: '', section: '', page: 1 })}
      aside={
        <ForumSidebarRail
          telemetry={lobbyData?.telemetry}
          hotTags={lobbyData?.hotTags}
          activeMembers={lobbyData?.activeMembers}
          activeTag={urlState.tag}
          language={language}
          onSelectTag={tg => goFilter({ tag: tg, page: 1 })}
        />
      }
    >
      <div className="fm-stage-inner" ref={stageTopRef}>
        {/* Active Tag Banner */}
        {urlState.tag && (
          <div className="fm-tag-banner">
            <div className="fm-tag-banner-left">
              <span className="fm-tag-banner-ico" aria-hidden="true">
                <HashIdIcon size={14} />
              </span>
              <h1 className="fm-tag-banner-title">{fT.tagBannerTitle(urlState.tag)}</h1>
              <span className="fm-tag-banner-count">{totalItems}</span>
            </div>
            <Link
              to="/forum"
              className="auth-btn fm-tag-clear-btn"
              onClick={e => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                  e.preventDefault()
                  goFilter({ tag: '', page: 1 })
                }
              }}
            >
              <CloseIcon size={11} />
              <span>{fT.tagClear}</span>
            </Link>
          </div>
        )}

        {/* Unified 36px Equal-Height Forum Toolbar */}
        <header className="fm-toolbar" aria-label={fT.forumTitle}>
          <div className="fm-toolbar-search">
            <span className="fm-search-ico" aria-hidden="true">
              <SearchIcon size={14} />
            </span>
            <input
              type="text"
              role="searchbox"
              className="fm-search-input"
              value={queryInput}
              onChange={e => setQueryInput(e.target.value)}
              placeholder={dict.directory.searchPlaceholder}
              aria-label={dict.directory.searchPlaceholder}
            />
            {queryInput && (
              <button
                type="button"
                className="fm-search-clear"
                aria-label={fT.tagClear}
                onClick={() => {
                  setQueryInput('')
                  goFilter({ q: '', page: 1 }, true)
                }}
              >
                <CloseIcon size={11} />
              </button>
            )}
          </div>

          <div className="fm-toolbar-controls">
            {/* Sort segmented bar + Creator Following Feed */}
            <div className="fm-seg-group" role="tablist" aria-label={fT.sortActive}>
              {(
                [
                  ['latest', fT.sortActive],
                  ['newest', fT.sortNewest],
                  ['hot', fT.sortHot],
                  ['replies', fT.sortReplies],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  role="tab"
                  aria-selected={urlState.filter !== 'following' && urlState.sort === val}
                  className={`fm-seg-btn${urlState.filter !== 'following' && urlState.sort === val ? ' is-active' : ''}`}
                  onClick={() =>
                    goFilter({
                      filter: urlState.filter === 'following' ? 'all' : urlState.filter,
                      sort: val,
                      page: 1,
                    })
                  }
                >
                  {lbl}
                </button>
              ))}
              <button
                type="button"
                role="tab"
                aria-selected={urlState.filter === 'following'}
                className={`fm-seg-btn${urlState.filter === 'following' ? ' is-active' : ''}`}
                onClick={() => {
                  if (!user) {
                    openAuthModal('login')
                    return
                  }
                  goFilter({ filter: 'following', page: 1 })
                }}
              >
                {socialCopy.followingFeedTab}
              </button>
            </div>

            {/* Thread Kind Select */}
            <div className="fm-kind-select">
              <SwissSelect
                size="sm"
                value={urlState.kind}
                options={kindOptions}
                onChange={val => goFilter({ kind: val, page: 1 })}
                ariaLabel={cT.allKinds}
              />
            </div>

            {/* Compact vs Cards View Switcher */}
            <div className="fm-view-switch" role="group" aria-label={fT.viewCompact}>
              <button
                type="button"
                className={`fm-view-btn${viewMode === 'compact' ? ' is-active' : ''}`}
                title={fT.viewCompact}
                aria-label={fT.viewCompact}
                aria-pressed={viewMode === 'compact'}
                onClick={() => handleViewChange('compact')}
              >
                <LayoutCompactIcon size={14} />
              </button>
              <button
                type="button"
                className={`fm-view-btn${viewMode === 'cards' ? ' is-active' : ''}`}
                title={fT.viewCards}
                aria-label={fT.viewCards}
                aria-pressed={viewMode === 'cards'}
                onClick={() => handleViewChange('cards')}
              >
                <LayoutCardsIcon size={14} />
              </button>
            </div>

            {/* Mobile/Tablet New Topic Button */}
            <button
              type="button"
              className="auth-btn is-primary fm-toolbar-new-btn"
              onClick={handleNewPostClick}
            >
              <PlusIcon size={13} />
              <span>{fT.newPost}</span>
            </button>
          </div>
        </header>

        {/* Main Feed Body */}
        {urlState.filter === 'following' ? (
          !user ? (
            <div className="cr-empty fm-empty-card">
              <p className="fm-empty-title">{socialCopy.followingLoginHint}</p>
              <button type="button" className="auth-btn is-primary" onClick={() => openAuthModal('login')}>
                <span>{dict.nav.login}</span>
              </button>
            </div>
          ) : followingLoading && followingItems.length === 0 ? (
            <div className="fm-skeleton-list" aria-busy="true">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="fm-skeleton-row">
                  <span className="fm-skel-ava" />
                  <div className="fm-skel-lines">
                    <span className="fm-skel-line is-title" />
                    <span className="fm-skel-line is-meta" />
                  </div>
                </div>
              ))}
            </div>
          ) : followingItems.length === 0 ? (
            <div className="cr-empty fm-empty-card">
              <p className="fm-empty-title">{socialCopy.followingEmptyTitle}</p>
              <p className="auth-hint" style={{ margin: 0 }}>{socialCopy.followingEmptyHint}</p>
            </div>
          ) : (
            <div className={`fm-following-list${followingLoading ? ' is-ajax-refreshing' : ''}`}>
              {followingItems.map(item => (
                <article key={`${item.itemType}-${item.id}`} className="fm-following-item">
                  <div className="fm-following-meta">
                    <span className="cr-badge">
                      {item.itemType === 'post' ? socialCopy.followingArticleTag : item.boardName}
                    </span>
                    <a
                      href={item.itemType === 'post' ? `/authors/${encodeURIComponent(item.author.username)}` : `/u/${encodeURIComponent(item.author.username)}`}
                      className="fm-following-author"
                      onClick={(e) => {
                        e.preventDefault()
                        navigate(
                          item.itemType === 'post'
                            ? `/authors/${encodeURIComponent(item.author.username)}`
                            : `/u/${encodeURIComponent(item.author.username)}`,
                        )
                      }}
                    >
                      @{item.author.username} · {item.author.displayName}
                    </a>
                    <time className="fm-following-date" dateTime={item.createdAt}>
                      {item.createdAt.slice(0, 10)}
                    </time>
                  </div>
                  <a
                    href={item.url}
                    className="fm-following-title"
                    onClick={(e) => {
                      e.preventDefault()
                      navigate(item.url)
                    }}
                  >
                    {item.title}
                  </a>
                  {item.excerpt && <p className="fm-following-excerpt">{item.excerpt}</p>}
                </article>
              ))}
            </div>
          )
        ) : loading && threads.length === 0 ? (
          <div className="fm-skeleton-list" aria-busy="true">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="fm-skeleton-row">
                <span className="fm-skel-ava" />
                <div className="fm-skel-lines">
                  <span className="fm-skel-line is-title" />
                  <span className="fm-skel-line is-meta" />
                </div>
              </div>
            ))}
          </div>
        ) : fetchError ? (
          <div className="cr-empty fm-empty-card">
            <p className="fm-empty-title">{dict.auth.errors.generic}</p>
            <button type="button" className="auth-btn is-primary" onClick={() => void loadForum()}>
              <RefreshIcon size={13} />
              <span>{getEconomyCopy(language).retry}</span>
            </button>
          </div>
        ) : threads.length === 0 ? (
          <div className="cr-empty fm-empty-card">
            <p className="fm-empty-title">{cT.emptyThreads}</p>
            <button type="button" className="auth-btn is-primary" onClick={handleNewPostClick}>
              <PlusIcon size={13} />
              <span>{fT.newPost}</span>
            </button>
          </div>
        ) : (
          <div className={loading ? 'is-ajax-refreshing' : undefined}>
            <ForumTopicTable
              threads={threads}
              viewMode={viewMode}
              language={language}
              threadTypesCfg={threadTypesCfg}
              activeTag={urlState.tag}
              onSelectTag={tg => goFilter({ tag: tg, page: 1 })}
              onSelectBoard={slug => navigate(`/f/${encodeURIComponent(slug)}`)}
            />

            {totalItems > FORUM_PAGE_SIZE && (
              <div className="fm-pagination-wrap">
                <SwissPagination
                  page={urlState.page}
                  pageSize={FORUM_PAGE_SIZE}
                  totalItems={totalItems}
                  language={language}
                  scrollTargetRef={stageTopRef}
                  onPageChange={nextPage => goFilter({ page: nextPage })}
                />
              </div>
            )}
          </div>
        )}

        {/* Mobile/Tablet Below-Fold Telemetry & Hot Tags */}
        <div className="fm-mobile-telemetry-slot">
          <ForumSidebarRail
            telemetry={lobbyData?.telemetry}
            hotTags={lobbyData?.hotTags}
            activeMembers={lobbyData?.activeMembers}
            activeTag={urlState.tag}
            language={language}
            onSelectTag={tg => goFilter({ tag: tg, page: 1 })}
          />
        </div>
      </div>
    </CircleWorkspaceShell>
  )
}
