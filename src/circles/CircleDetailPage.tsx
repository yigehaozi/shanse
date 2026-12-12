import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import { consumeInitialRouteData } from '../blog/api'
import { renderClientMarkdown } from '../blog/markdown'
import { ErrorPage } from '../components/ErrorPage'
import {
  ArrowLeftIcon,
  BellWatchIcon,
  CloseIcon,
  EssenceGemIcon,
  InfoSquareIcon,
  LayoutCardsIcon,
  LayoutCompactIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SlidersIcon,
  StarIcon,
} from '../components/SwissIcons'
import { SwissPagination } from '../components/SwissPagination'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { ApiError, GuestbookAvatar } from '../guestbook/shared'
import { hydrateSwissEmojisInHtml } from '../guestbook/swissEmojis'
import { Link, navigate } from '../router'
import { getCirclesI18n, mapAuthError } from '../utils/i18n-circles'
import { getEconomyCopy } from '../utils/i18n-economy'
import type { Language } from '../utils/languages'
import { CircleFormModal } from './CircleFormModal'
import { CircleWorkspaceShell } from './CircleWorkspaceShell'
import { ForumTopicTable, type ForumViewMode } from './ForumTopicTable'
import { getForumCopy } from './forumI18n'
import { useThreadTypesConfig } from './useThreadTypesConfig'
import { beginAjaxActivity } from '../utils/ajaxCache'
import {
  buildCircleThreadsCacheKey,
  fetchCircleDetail,
  fetchCircleThreads,
  getCachedCircleDetail,
  getCachedCircleThreads,
  joinCircle,
  setCachedCircleDetail,
  setCachedCircleThreads,
  toggleBoardWatch,
  type CircleDetailResponse,
  type CircleThreadItem,
  type ThreadKind,
} from './circlesApi'
import '../blog/prose.css'
import '../auth/auth.css'
import './circles.css'

const BOARD_PAGE_SIZE = 20
const VIEW_STORAGE_KEY = 'wwwss-forum-view'

function loadStoredViewMode(): ForumViewMode {
  try {
    return window.localStorage.getItem(VIEW_STORAGE_KEY) === 'cards' ? 'cards' : 'compact'
  } catch {
    return 'compact'
  }
}

export function CircleDetailPage({
  slug,
  language,
  search = '',
}: {
  slug: string
  language: Language
  search?: string
}) {
  const dict = getCirclesI18n(language)
  const t = dict.circle
  const fT = getForumCopy(language)
  const threadTypesCfg = useThreadTypesConfig()
  const { user, authReady, openAuthModal, refreshUnread } = useAuth()

  const urlState = useMemo(() => {
    const qs = new URLSearchParams(search || '')
    const rawFilter = (qs.get('filter') || 'all').toLowerCase()
    const filter: 'all' | 'essence' | 'unanswered' =
      rawFilter === 'essence' || rawFilter === 'unanswered' ? rawFilter : 'all'
    const rawSort = (qs.get('sort') || 'latest').toLowerCase()
    const sort: 'latest' | 'newest' | 'hot' | 'replies' =
      rawSort === 'newest' || rawSort === 'hot' || rawSort === 'popular' || rawSort === 'replies'
        ? rawSort === 'popular'
          ? 'hot'
          : rawSort
        : 'latest'
    const pageRaw = Number(qs.get('page') || 1)
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1
    const kind = qs.get('kind') || ''
    const q = qs.get('q') || ''
    return { filter, sort, page, kind, q }
  }, [search])

  const threadsCacheKey = useMemo(
    () =>
      buildCircleThreadsCacheKey(
        slug,
        {
          kind: urlState.kind || undefined,
          filter: urlState.filter,
          sort: urlState.sort,
          q: urlState.q || undefined,
          page: urlState.page,
          pageSize: BOARD_PAGE_SIZE,
        },
        user?.id,
      ),
    [slug, urlState, user?.id],
  )

  const [detail, setDetail] = useState<CircleDetailResponse | null>(() => {
    const ssrPayload = consumeInitialRouteData(`/f/${slug}`) || consumeInitialRouteData(`/c/${slug}`)
    return (
      (ssrPayload?.circleDetail as CircleDetailResponse | undefined) ??
      getCachedCircleDetail(slug, user?.id) ??
      null
    )
  })
  const [loading, setLoading] = useState(() => !detail)
  const [switchingBoard, setSwitchingBoard] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [bannedErr, setBannedErr] = useState(false)

  const [queryInput, setQueryInput] = useState(urlState.q)
  const [viewMode, setViewMode] = useState<ForumViewMode>(() => loadStoredViewMode())
  const [threads, setThreads] = useState<CircleThreadItem[]>(() => getCachedCircleThreads(threadsCacheKey)?.threads ?? [])
  const [totalThreads, setTotalThreads] = useState(() => getCachedCircleThreads(threadsCacheKey)?.total ?? 0)
  const [threadsLoading, setThreadsLoading] = useState(() => !getCachedCircleThreads(threadsCacheKey))
  const [threadsError, setThreadsError] = useState<string | null>(null)
  const hasDetailRef = useRef(Boolean(detail))
  const detailSlugRef = useRef(detail?.circle?.slug || '')

  const [watchBusy, setWatchBusy] = useState(false)
  const [inviteCode, setInviteCode] = useState(() => new URLSearchParams(search).get('invite') || '')
  const [applyMsg, setApplyMsg] = useState('')
  const [joinBusy, setJoinBusy] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const listTopRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setQueryInput(urlState.q)
  }, [urlState.q, slug])

  useEffect(() => {
    setEditOpen(false)
    setRulesOpen(false)
  }, [slug])

  const goBoard = useCallback(
    (patch: Partial<typeof urlState>, replace = false) => {
      const next = { ...urlState, ...patch }
      const qs = new URLSearchParams()
      if (next.filter && next.filter !== 'all') qs.set('filter', next.filter)
      if (next.sort && next.sort !== 'latest') qs.set('sort', next.sort)
      if (next.kind) qs.set('kind', next.kind)
      if (next.q && next.q.trim()) qs.set('q', next.q.trim())
      if (next.page && next.page > 1) qs.set('page', String(next.page))
      const s = qs.toString()
      navigate(`/f/${encodeURIComponent(slug)}${s ? `?${s}` : ''}`, { replace })
    },
    [slug, urlState],
  )

  useEffect(() => {
    const trimmed = queryInput.trim()
    if (trimmed === urlState.q) return
    const timer = window.setTimeout(() => {
      goBoard({ q: trimmed, page: 1 }, true)
    }, 260)
    return () => window.clearTimeout(timer)
  }, [queryInput, urlState.q, goBoard])

  // Coordinated zero-flicker AJAX board + threads loader (parallel fetch on board swap, SWR cache instant hydration)
  const loadBoardAndThreads = useCallback(
    async (signal?: AbortSignal) => {
      const cachedDetail = getCachedCircleDetail(slug, user?.id)
      const cachedThreads = getCachedCircleThreads(threadsCacheKey)
      const isBoardChange = detailSlugRef.current !== slug

      if (cachedDetail) {
        hasDetailRef.current = true
        detailSlugRef.current = cachedDetail.circle.slug
        setDetail(cachedDetail)
        setLoading(false)
        setNotFound(false)
        setBannedErr(false)
      }
      if (cachedThreads) {
        setThreads(cachedThreads.threads || [])
        setTotalThreads(cachedThreads.total || 0)
        setThreadsLoading(false)
        setThreadsError(null)
      }

      if (isBoardChange && hasDetailRef.current && !cachedDetail) {
        setSwitchingBoard(true)
      } else if (!hasDetailRef.current && !cachedDetail) {
        setLoading(true)
      }
      if (!cachedThreads) {
        setThreadsLoading(true)
      }
      setNotFound(false)
      setBannedErr(false)
      setThreadsError(null)

      const doneAjax = beginAjaxActivity()
      try {
        // Fetch detail and threads concurrently so board switches swap atomically in 1 RTT!
        const detailPromise = fetchCircleDetail(slug, signal)
        const threadsPromise = fetchCircleThreads(
          slug,
          {
            kind: urlState.kind || undefined,
            filter: urlState.filter,
            sort: urlState.sort,
            q: urlState.q || undefined,
            page: urlState.page,
            pageSize: BOARD_PAGE_SIZE,
          },
          signal,
        ).catch((err) => ({ __err: err as Error }))

        const detailRes = await detailPromise
        if (signal?.aborted) return
        setCachedCircleDetail(slug, detailRes, user?.id)
        hasDetailRef.current = true
        detailSlugRef.current = detailRes.circle.slug

        if (detailRes.clearedNotifications && detailRes.clearedNotifications > 0) {
          void refreshUnread({ broadcast: true })
        }

        if (!detailRes.canRead) {
          setDetail(detailRes)
          setThreads([])
          setTotalThreads(0)
          setThreadsError(null)
          return
        }

        const threadsOutcome = await threadsPromise
        if (signal?.aborted) return

        // Commit board detail + thread list atomically in one React render tick (zero partial flash!)
        setDetail(detailRes)
        if ('__err' in threadsOutcome) {
          const err = threadsOutcome.__err
          if (err?.name !== 'AbortError') {
            setThreadsError(err?.message || 'unavailable')
          }
        } else {
          setCachedCircleThreads(threadsCacheKey, threadsOutcome)
          setThreads(threadsOutcome.threads || [])
          setTotalThreads(threadsOutcome.total || 0)
          setThreadsError(null)
        }
      } catch (err) {
        const apiErr = err as ApiError
        if (signal?.aborted || apiErr.name === 'AbortError') return
        if (apiErr.status === 403 && apiErr.message === 'circle_banned') {
          setBannedErr(true)
          setDetail(null)
          hasDetailRef.current = false
        } else {
          setNotFound(true)
          setDetail(null)
          hasDetailRef.current = false
        }
      } finally {
        doneAjax()
        if (!signal?.aborted) {
          setLoading(false)
          setSwitchingBoard(false)
          setThreadsLoading(false)
        }
      }
    },
    [slug, urlState, threadsCacheKey, user?.id, refreshUnread],
  )

  useEffect(() => {
    if (!authReady) return
    const ac = new AbortController()
    void loadBoardAndThreads(ac.signal)
    return () => ac.abort()
  }, [authReady, user?.id, loadBoardAndThreads])

  useEffect(() => {
    if (detail?.circle?.name) {
      document.title = `${detail.circle.name} · ${fT.forumTitle}`
    }
  }, [detail?.circle?.name, fT.forumTitle])

  const handleWatchToggle = async () => {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (!detail || watchBusy) return
    setWatchBusy(true)
    try {
      const res = await toggleBoardWatch(slug)
      setDetail(prev => {
        if (!prev) return prev
        const updated: CircleDetailResponse = {
          ...prev,
          isWatching: res.isWatching,
          notifyNewThread: res.notifyNewThread,
          watcherCount: res.watcherCount,
          circle: {
            ...prev.circle,
            isWatching: res.isWatching,
            notifyNewThread: res.notifyNewThread,
            watcherCount: res.watcherCount,
          },
        }
        setCachedCircleDetail(slug, updated, user?.id)
        return updated
      })
      toast.success(res.isWatching ? fT.watchBoardOnToast : fT.watchBoardOffToast)
    } catch {
      toast.error(dict.auth.errors.generic)
    } finally {
      setWatchBusy(false)
    }
  }

  const handleBoardNotifyToggle = async () => {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (!detail || watchBusy) return
    const currentNotify = Boolean(detail.notifyNewThread ?? detail.circle.notifyNewThread)
    setWatchBusy(true)
    try {
      const res = await toggleBoardWatch(slug, { notifyNewThread: !currentNotify })
      setDetail(prev => {
        if (!prev) return prev
        const updated: CircleDetailResponse = {
          ...prev,
          isWatching: res.isWatching,
          notifyNewThread: res.notifyNewThread,
          watcherCount: res.watcherCount,
          circle: {
            ...prev.circle,
            isWatching: res.isWatching,
            notifyNewThread: res.notifyNewThread,
            watcherCount: res.watcherCount,
          },
        }
        setCachedCircleDetail(slug, updated, user?.id)
        return updated
      })
      toast.success(res.notifyNewThread ? fT.boardNewThreadNotifyOnToast : fT.boardNewThreadNotifyOffToast)
    } catch {
      toast.error(dict.auth.errors.generic)
    } finally {
      setWatchBusy(false)
    }
  }

  const handleJoinRestricted = async (e: FormEvent) => {
    e.preventDefault()
    if (!user) {
      openAuthModal('login')
      return
    }
    setJoinBusy(true)
    try {
      const res = await joinCircle(slug, {
        inviteCode: inviteCode.trim() || undefined,
        message: applyMsg.trim() || undefined,
      })
      if (res.pending) {
        toast.info(t.pendingApproval)
      } else {
        toast.success(t.joined)
      }
      await loadBoardAndThreads()
    } catch (err) {
      const code = (err as ApiError)?.message
      toast.error(mapAuthError(code, dict.auth.errors, language))
    } finally {
      setJoinBusy(false)
    }
  }

  const handleViewChange = (next: ForumViewMode) => {
    setViewMode(next)
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next)
    } catch {
      /* ignore */
    }
  }

  const kindOptions = useMemo(() => {
    const enabled = threadTypesCfg.enabledKinds || []
    return [
      { value: '', label: t.allKinds },
      ...enabled.map((k: ThreadKind) => ({ value: k, label: dict.thread.kinds[k] || k })),
    ]
  }, [threadTypesCfg.enabledKinds, t, dict.thread.kinds])

  if (loading && !detail) {
    return (
      <CircleWorkspaceShell language={language} activeSlug={slug} activeNav="circle">
        <div className="fm-stage-inner">
          <div className="fm-skeleton-list">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="fm-skeleton-row">
                <span className="fm-skel-ava" />
                <div className="fm-skel-lines">
                  <span className="fm-skel-line is-title" />
                  <span className="fm-skel-line is-meta" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </CircleWorkspaceShell>
    )
  }

  if (notFound) {
    return <ErrorPage code={404} language={language} />
  }

  if (bannedErr) {
    return (
      <CircleWorkspaceShell language={language} activeSlug={slug} activeNav="circle">
        <div className="cr-empty fm-empty-card">
          <p className="fm-empty-title">{t.bannedBanner}</p>
          <Link to="/forum" className="auth-btn">
            <ArrowLeftIcon size={12} />
            <span>{fT.forumTitle}</span>
          </Link>
        </div>
      </CircleWorkspaceShell>
    )
  }

  if (!detail) return null
  const c = detail.circle
  const isWatching = Boolean(detail.isWatching ?? c.isWatching)
  const watcherCount = Number(detail.watcherCount ?? c.watcherCount ?? c.memberCount ?? 0)
  const postPolicy = c.postPolicy || (c.allowMemberThreads ? 'all_members' : 'staff_only')
  const policyLabel =
    postPolicy === 'staff_only'
      ? fT.postPolicyStaff
      : postPolicy === 'board_members' || c.visibility !== 'public'
        ? fT.postPolicyMembers
        : fT.postPolicyOpen
  const rulesHtml = c.rulesMd ? hydrateSwissEmojisInHtml(renderClientMarkdown(c.rulesMd).html) : ''
  const descHtml = c.descriptionMd ? hydrateSwissEmojisInHtml(renderClientMarkdown(c.descriptionMd).html) : ''

  return (
    <CircleWorkspaceShell
      language={language}
      activeSlug={slug}
      activeNav="circle"
      aside={
        <div className="fm-right-rail">
          <section className="fm-rail-card">
            <h3 className="fm-rail-title">{t.aboutTitle}</h3>
            {descHtml ? (
              <div className="md-prose fm-board-side-prose" dangerouslySetInnerHTML={{ __html: descHtml }} />
            ) : c.tagline ? (
              <p className="fm-rail-empty">{c.tagline}</p>
            ) : null}
            <div className="fm-board-side-stats">
              <div>
                <strong>{c.threadCount}</strong>
                <span>{fT.statTotalThreads}</span>
              </div>
              <div>
                <strong>{watcherCount}</strong>
                <span>{fT.watchingBoard}</span>
              </div>
            </div>
          </section>

          {detail.moderators.length > 0 && (
            <section className="fm-rail-card">
              <h3 className="fm-rail-title">{t.moderatorsTitle}</h3>
              <div className="fm-active-list">
                {detail.moderators.map(m => (
                  <Link key={m.id} to={m.profileUrl} className="fm-active-row">
                    <span className="fm-active-ava">
                      <GuestbookAvatar seed={m.username} avatarUrl={m.avatarUrl} size={26} frame={m.avatarFrame} />
                    </span>
                    <span className="fm-active-info">
                      <span className="fm-active-name">{m.displayName}</span>
                      <span className="fm-active-score">@{m.username}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {rulesHtml && (
            <section className="fm-rail-card">
              <h3 className="fm-rail-title">{t.rulesTitle}</h3>
              <div className="md-prose fm-board-side-prose" dangerouslySetInnerHTML={{ __html: rulesHtml }} />
            </section>
          )}
        </div>
      }
    >
      <div className={`fm-stage-inner${switchingBoard ? ' is-ajax-refreshing' : ''}`} ref={listTopRef}>
        {/* Breadcrumb */}
        <nav className="fm-breadcrumb" aria-label="Breadcrumb">
          <Link to="/forum" className="fm-crumb-link">
            {fT.forumTitle}
          </Link>
          <span className="fm-crumb-sep" aria-hidden="true">/</span>
          <span className="fm-crumb-cur">{c.name}</span>
        </nav>

        {/* Compact Forum Board Header */}
        <section className="fm-board-hero">
          <div className="fm-board-hero-main">
            <div className="fm-board-hero-title-row">
              <span
                className="fm-board-hero-dot"
                style={c.accentColor ? { backgroundColor: c.accentColor } : undefined}
                aria-hidden="true"
              />
              <h1 className="fm-board-hero-title">{c.name}</h1>
              <span className="fm-board-policy-pill">{policyLabel}</span>
            </div>
            {c.tagline && <p className="fm-board-hero-sub">{c.tagline}</p>}
          </div>

          <div className="fm-board-hero-actions">
            <button
              type="button"
              className={`auth-btn fm-board-action-btn${isWatching ? ' is-watching' : ''}`}
              disabled={watchBusy}
              onClick={handleWatchToggle}
            >
              <StarIcon size={13} filled={isWatching} />
              <span>{isWatching ? fT.watchingBoard : fT.watchBoard}</span>
              <span className="fm-board-action-cnt">{watcherCount}</span>
            </button>

            {isWatching && (
              <button
                type="button"
                className={`auth-btn fm-board-action-btn${Boolean(detail.notifyNewThread ?? c.notifyNewThread) ? ' is-watching' : ''}`}
                disabled={watchBusy}
                aria-pressed={Boolean(detail.notifyNewThread ?? c.notifyNewThread)}
                onClick={handleBoardNotifyToggle}
              >
                <BellWatchIcon size={13} filled={Boolean(detail.notifyNewThread ?? c.notifyNewThread)} />
                <span>
                  {Boolean(detail.notifyNewThread ?? c.notifyNewThread)
                    ? fT.boardNewThreadNotifyOn
                    : fT.boardNewThreadNotifyOff}
                </span>
              </button>
            )}

            {(!user || detail.canPost) && (
              <button
                type="button"
                className="auth-btn is-primary fm-board-action-btn"
                onClick={() => {
                  if (!user) openAuthModal('login')
                  else navigate(`/f/${encodeURIComponent(slug)}/new`)
                }}
              >
                <PlusIcon size={13} />
                <span>{fT.postHere}</span>
              </button>
            )}

            {detail.canModerate && (
              <Link
                to={`/f/${encodeURIComponent(slug)}/mod`}
                className="auth-btn fm-board-action-btn"
              >
                <SlidersIcon size={13} />
                <span>{t.modConsole}</span>
              </Link>
            )}

            {rulesHtml && (
              <button
                type="button"
                className="auth-btn fm-board-action-btn fm-mobile-rules-btn"
                onClick={() => setRulesOpen(v => !v)}
              >
                <InfoSquareIcon size={13} />
                <span>{t.rulesTitle}</span>
              </button>
            )}
          </div>
        </section>

        {rulesOpen && rulesHtml && (
          <div className="fm-board-rules-inline">
            <div className="fm-board-rules-head">
              <strong>{t.rulesTitle}</strong>
              <button type="button" className="fm-search-clear" onClick={() => setRulesOpen(false)} aria-label={dict.composer.cancel}>
                <CloseIcon size={12} />
              </button>
            </div>
            <div className="md-prose" dangerouslySetInnerHTML={{ __html: rulesHtml }} />
          </div>
        )}

        {/* Restricted / Private Gate */}
        {!detail.canRead ? (
          <section className="cr-empty fm-empty-card fm-gate-card">
            <h2 className="fm-empty-title">{t.visibility[c.visibility]}</h2>
            <p className="fm-gate-desc">{t.restrictedNotice}</p>
            {user ? (
              c.hasPendingRequest ? (
                <div className="fm-gate-pending">{t.pendingApproval}</div>
              ) : (
                <form className="fm-gate-form" onSubmit={handleJoinRestricted}>
                  {c.joinMode === 'invite_only' ? (
                    <input
                      type="text"
                      className="auth-input"
                      value={inviteCode}
                      onChange={e => setInviteCode(e.target.value)}
                      placeholder={t.invitePlaceholder}
                      required
                    />
                  ) : (
                    <input
                      type="text"
                      className="auth-input"
                      value={applyMsg}
                      onChange={e => setApplyMsg(e.target.value)}
                      placeholder={t.applyMessagePlaceholder}
                    />
                  )}
                  <button type="submit" className="auth-btn is-primary" disabled={joinBusy}>
                    {joinBusy ? dict.composer.submitting : c.joinMode === 'approval' ? t.applyJoin : t.join}
                  </button>
                </form>
              )
            ) : (
              <button type="button" className="auth-btn is-primary" onClick={() => openAuthModal('login')}>
                {dict.nav.login}
              </button>
            )}
          </section>
        ) : (
          <>
            {/* Unified 36px Board Filter & Search Toolbar */}
            <header className="fm-toolbar">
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
                    onClick={() => {
                      setQueryInput('')
                      goBoard({ q: '', page: 1 }, true)
                    }}
                    aria-label={fT.tagClear}
                  >
                    <CloseIcon size={11} />
                  </button>
                )}
              </div>

              <div className="fm-toolbar-controls">
                {/* Filter pills: All / Essence / Unanswered */}
                <div className="fm-seg-group" role="tablist">
                  {(
                    [
                      ['all', fT.allTopics],
                      ['essence', fT.essenceTopics],
                      ['unanswered', fT.unansweredTopics],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      role="tab"
                      aria-selected={urlState.filter === val}
                      className={`fm-seg-btn${urlState.filter === val ? ' is-active' : ''}`}
                      onClick={() => goBoard({ filter: val, page: 1 })}
                    >
                      {val === 'essence' && <EssenceGemIcon size={11} />}
                      <span>{lbl}</span>
                    </button>
                  ))}
                </div>

                <div className="fm-seg-group" role="tablist">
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
                      aria-selected={urlState.sort === val}
                      className={`fm-seg-btn${urlState.sort === val ? ' is-active' : ''}`}
                      onClick={() => goBoard({ sort: val, page: 1 })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="fm-kind-select">
                  <SwissSelect
                    size="sm"
                    value={urlState.kind}
                    options={kindOptions}
                    onChange={val => goBoard({ kind: val, page: 1 })}
                    ariaLabel={t.allKinds}
                  />
                </div>

                <div className="fm-view-switch" role="group">
                  <button
                    type="button"
                    className={`fm-view-btn${viewMode === 'compact' ? ' is-active' : ''}`}
                    title={fT.viewCompact}
                    aria-label={fT.viewCompact}
                    onClick={() => handleViewChange('compact')}
                  >
                    <LayoutCompactIcon size={14} />
                  </button>
                  <button
                    type="button"
                    className={`fm-view-btn${viewMode === 'cards' ? ' is-active' : ''}`}
                    title={fT.viewCards}
                    aria-label={fT.viewCards}
                    onClick={() => handleViewChange('cards')}
                  >
                    <LayoutCardsIcon size={14} />
                  </button>
                </div>
              </div>
            </header>

            {threadsLoading && threads.length === 0 ? (
              <div className="fm-skeleton-list" aria-busy="true">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="fm-skeleton-row">
                    <span className="fm-skel-ava" />
                    <div className="fm-skel-lines">
                      <span className="fm-skel-line is-title" />
                      <span className="fm-skel-line is-meta" />
                    </div>
                  </div>
                ))}
              </div>
            ) : threadsError ? (
              <div className="cr-empty fm-empty-card">
                <p className="fm-empty-title">{dict.auth.errors.generic}</p>
                <button type="button" className="auth-btn is-primary" onClick={() => void loadBoardAndThreads()}>
                  <RefreshIcon size={13} />
                  <span>{getEconomyCopy(language).retry}</span>
                </button>
              </div>
            ) : threads.length === 0 ? (
              <div className="cr-empty fm-empty-card">
                <p className="fm-empty-title">{t.emptyThreads}</p>
                {(!user || detail.canPost) && (
                  <button
                    type="button"
                    className="auth-btn is-primary"
                    onClick={() => {
                      if (!user) openAuthModal('login')
                      else navigate(`/f/${encodeURIComponent(slug)}/new`)
                    }}
                  >
                    <PlusIcon size={13} />
                    <span>{fT.postHere}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className={threadsLoading && !switchingBoard ? 'is-ajax-refreshing' : undefined}>
                <ForumTopicTable
                  threads={threads}
                  viewMode={viewMode}
                  language={language}
                  threadTypesCfg={threadTypesCfg}
                  hideBoardPill
                  currentBoardSlug={slug}
                  onSelectTag={tg => navigate(`/forum/tag/${encodeURIComponent(tg)}`)}
                  onSelectBoard={boardSlug => navigate(`/f/${encodeURIComponent(boardSlug)}`)}
                />

                {totalThreads > BOARD_PAGE_SIZE && (
                  <div className="fm-pagination-wrap">
                    <SwissPagination
                      page={urlState.page}
                      pageSize={BOARD_PAGE_SIZE}
                      totalItems={totalThreads}
                      language={language}
                      scrollTargetRef={listTopRef}
                      onPageChange={nextPage => goBoard({ page: nextPage })}
                    />
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {editOpen && (
        <CircleFormModal
          language={language}
          existing={c}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false)
            void loadBoardAndThreads()
          }}
        />
      )}
    </CircleWorkspaceShell>
  )
}
