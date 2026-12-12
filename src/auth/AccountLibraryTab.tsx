import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '../router'
import { removeBookmark, syncBookmarksWithServer, type BookmarkEntry } from '../blog/bookmarks'
import { toast } from '../components/SwissToast'
import {
  ArrowUpRightIcon,
  BookmarkFlagIcon,
  CloseIcon,
  EditPencilIcon,
  PlusIcon,
  QuoteMarksIcon,
  RefreshIcon,
  SearchIcon,
} from '../components/SwissIcons'
import {
  beginAjaxActivity,
  getAjaxCache,
  setAjaxCache,
  userCacheScope,
} from '../utils/ajaxCache'
import { getSyncLibraryCopy } from '../utils/i18n-sync'
import { getLocaleTag, type Language } from '../utils/languages'
import { getAccountCenterCopy } from './accountCenterI18n'
import type { AccountLibrarySnapshot } from './AccountOverviewTab'

interface CloudHighlight {
  id: string
  postSlug: string
  postTitle: string
  quoteText: string
  note: string
  createdAt: string
}

interface CloudDraft {
  draftKey: string
  scope: 'thread' | 'reply'
  title: string
  payload: Record<string, unknown>
  updatedAt: string
}

interface LibraryPayload {
  bookmarks: BookmarkEntry[]
  highlights: CloudHighlight[]
  drafts: CloudDraft[]
}

type LibrarySubTab = 'bookmarks' | 'highlights' | 'drafts'

function resolveDraftLink(draftKey: string): string {
  const m = /^wwwss-circle-thread-draft:([^:]+):(.+)$/.exec(draftKey)
  if (!m) return '/forum/new'
  const board = m[1]
  const target = m[2]
  if (target && target !== 'new') {
    return `/f/${encodeURIComponent(board)}/t/${encodeURIComponent(target)}/edit`
  }
  return board && board !== 'forum' ? `/f/${encodeURIComponent(board)}/new` : '/forum/new'
}

export function AccountLibraryTab({
  language,
  userId,
  onSnapshotChange,
}: {
  language: Language
  userId?: string | null
  onSnapshotChange?: (snap: AccountLibrarySnapshot) => void
}) {
  const copy = getSyncLibraryCopy(language)
  const centerCopy = getAccountCenterCopy(language)
  const locale = getLocaleTag(language)
  const cacheKey = `acc:library:${userCacheScope(userId)}`

  const cachedInit = getAjaxCache<LibraryPayload>(cacheKey, { allowStale: true })
  const [subTab, setSubTab] = useState<LibrarySubTab>('bookmarks')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(!cachedInit)
  const [refreshing, setRefreshing] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>(() => cachedInit?.bookmarks ?? [])
  const [highlights, setHighlights] = useState<CloudHighlight[]>(() => cachedInit?.highlights ?? [])
  const [drafts, setDrafts] = useState<CloudDraft[]>(() => cachedInit?.drafts ?? [])

  const emitSnapshot = useCallback(
    (nextBookmarks: BookmarkEntry[], nextHighlights: CloudHighlight[], nextDrafts: CloudDraft[]) => {
      setAjaxCache<LibraryPayload>(cacheKey, {
        bookmarks: nextBookmarks,
        highlights: nextHighlights,
        drafts: nextDrafts,
      })
      onSnapshotChange?.({
        bookmarks: nextBookmarks,
        highlightsCount: nextHighlights.length,
        draftsCount: nextDrafts.length,
      })
    },
    [cacheKey, onSnapshotChange],
  )

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      const hasData = Boolean(getAjaxCache<LibraryPayload>(cacheKey, { allowStale: true }))
      if (hasData) setRefreshing(true)
      else setLoading(true)
      setLoadFailed(false)
      const doneAjax = beginAjaxActivity()
      try {
        const [bmList, hlRes, drRes] = await Promise.all([
          syncBookmarksWithServer(),
          fetch('/api/me/highlights', { credentials: 'same-origin', signal }).then((r) =>
            r.ok ? r.json() : { highlights: [] },
          ),
          fetch('/api/me/drafts', { credentials: 'same-origin', signal }).then((r) =>
            r.ok ? r.json() : { drafts: [] },
          ),
        ])
        if (signal?.aborted) return
        const nextHighlights = Array.isArray(hlRes?.highlights) ? hlRes.highlights : []
        const nextDrafts = Array.isArray(drRes?.drafts) ? drRes.drafts : []
        setBookmarks(bmList)
        setHighlights(nextHighlights)
        setDrafts(nextDrafts)
        emitSnapshot(bmList, nextHighlights, nextDrafts)
      } catch (err) {
        if (!signal?.aborted && (err as Error)?.name !== 'AbortError') {
          if (!hasData) setLoadFailed(true)
          else toast.error(copy.loadError)
        }
      } finally {
        doneAjax()
        if (!signal?.aborted) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [cacheKey, copy.loadError, emitSnapshot],
  )

  useEffect(() => {
    const ac = new AbortController()
    void loadAll(ac.signal)
    return () => ac.abort()
  }, [loadAll])

  const handleDeleteBookmark = (slug: string) => {
    removeBookmark(slug)
    const next = bookmarks.filter((b) => b.slug !== slug)
    setBookmarks(next)
    emitSnapshot(next, highlights, drafts)
    toast.success(copy.deletedToast, 2000, 'lib-del')
  }

  const handleDeleteHighlight = async (id: string) => {
    try {
      const r = await fetch(`/api/me/highlights/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!r.ok) throw new Error('failed')
      const next = highlights.filter((h) => h.id !== id)
      setHighlights(next)
      emitSnapshot(bookmarks, next, drafts)
      toast.success(copy.deletedToast, 2000, 'lib-del')
    } catch {
      toast.error(copy.loadError)
    }
  }

  const handleDeleteDraft = async (draftKey: string) => {
    try {
      const r = await fetch(`/api/me/drafts/${encodeURIComponent(draftKey)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!r.ok) throw new Error('failed')
      try {
        localStorage.removeItem(draftKey)
      } catch {
        /* ignore */
      }
      const next = drafts.filter((d) => d.draftKey !== draftKey)
      setDrafts(next)
      emitSnapshot(bookmarks, highlights, next)
      toast.success(copy.deletedToast, 2000, 'lib-del')
    } catch {
      toast.error(copy.loadError)
    }
  }

  const fmtDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso))
    } catch {
      return iso.slice(0, 16).replace('T', ' ')
    }
  }

  const needle = query.trim().toLowerCase()
  const filteredBookmarks = useMemo(() => {
    if (!needle) return bookmarks
    return bookmarks.filter(
      (bm) =>
        bm.title.toLowerCase().includes(needle) ||
        (bm.categoryName || '').toLowerCase().includes(needle),
    )
  }, [bookmarks, needle])

  const filteredHighlights = useMemo(() => {
    if (!needle) return highlights
    return highlights.filter(
      (hl) =>
        hl.quoteText.toLowerCase().includes(needle) ||
        hl.postTitle.toLowerCase().includes(needle) ||
        (hl.note || '').toLowerCase().includes(needle),
    )
  }, [highlights, needle])

  const filteredDrafts = useMemo(() => {
    if (!needle) return drafts
    return drafts.filter((dr) => (dr.title || copy.untitledDraft).toLowerCase().includes(needle))
  }, [drafts, needle, copy.untitledDraft])

  const totalCount = bookmarks.length + highlights.length + drafts.length

  return (
    <section className={`acc-card acc-library-card${refreshing ? ' is-ajax-refreshing' : ''}`}>
      <div className="acc-subbar">
        <div className="acc-seg-tabs" role="tablist" aria-label={copy.title}>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'bookmarks'}
            className={`acc-seg-tab${subTab === 'bookmarks' ? ' is-active' : ''}`}
            onClick={() => setSubTab('bookmarks')}
          >
            <BookmarkFlagIcon size={12} />
            <span>{copy.bookmarksTab}</span>
            <span className="acc-seg-cnt">{bookmarks.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'highlights'}
            className={`acc-seg-tab${subTab === 'highlights' ? ' is-active' : ''}`}
            onClick={() => setSubTab('highlights')}
          >
            <QuoteMarksIcon size={12} />
            <span>{copy.highlightsTab}</span>
            <span className="acc-seg-cnt">{highlights.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'drafts'}
            className={`acc-seg-tab${subTab === 'drafts' ? ' is-active' : ''}`}
            onClick={() => setSubTab('drafts')}
          >
            <EditPencilIcon size={12} />
            <span>{copy.draftsTab}</span>
            <span className="acc-seg-cnt">{drafts.length}</span>
          </button>
        </div>

        <div className="acc-subbar-tools">
          <div className="acc-inline-search">
            <span className="acc-inline-search-ico" aria-hidden="true">
              <SearchIcon size={13} />
            </span>
            <input
              type="search"
              className="acc-inline-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={centerCopy.library.searchPlaceholder}
              aria-label={centerCopy.library.searchPlaceholder}
            />
            {query && (
              <button
                type="button"
                className="acc-inline-search-clear"
                aria-label={centerCopy.library.clearSearch}
                onClick={() => setQuery('')}
              >
                <CloseIcon size={11} />
              </button>
            )}
          </div>
          <span className="acc-status-pill is-ok acc-library-sync-pill">
            <i className="acc-status-dot" aria-hidden="true" />
            <span>{copy.cloudSyncedTag}</span>
          </span>
        </div>
      </div>

      {loading ? (
        <div className="acc-skeleton-stack" aria-busy="true">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="acc-skeleton-row">
              <span className="acc-skel-line is-title" />
              <span className="acc-skel-line is-meta" />
            </div>
          ))}
        </div>
      ) : loadFailed && totalCount === 0 ? (
        <div className="acc-empty-card">
          <span className="acc-empty-ico" aria-hidden="true">
            <RefreshIcon size={18} />
          </span>
          <p className="acc-empty-text">{copy.loadError}</p>
          <button type="button" className="auth-btn is-primary is-sm" onClick={() => void loadAll()}>
            <RefreshIcon size={12} />
            <span>{centerCopy.quick.refresh}</span>
          </button>
        </div>
      ) : subTab === 'bookmarks' ? (
        filteredBookmarks.length === 0 ? (
          <div className="acc-empty-card">
            <span className="acc-empty-ico" aria-hidden="true">
              <BookmarkFlagIcon size={18} />
            </span>
            <p className="acc-empty-text">
              {needle ? centerCopy.library.noSearchMatches : copy.emptyBookmarks}
            </p>
            {needle ? (
              <button type="button" className="auth-btn is-sm" onClick={() => setQuery('')}>
                {centerCopy.library.clearSearch}
              </button>
            ) : (
              <Link to="/" className="auth-btn is-primary is-sm">
                <span>{centerCopy.quick.browsePosts}</span>
                <ArrowUpRightIcon size={11} />
              </Link>
            )}
          </div>
        ) : (
          <div className="acc-list-stack">
            {filteredBookmarks.map((bm) => (
              <div key={bm.slug} className="acc-list-row">
                <div className="acc-list-row-main">
                  <Link to={`/posts/${encodeURIComponent(bm.slug)}`} className="acc-list-row-title">
                    {bm.title}
                  </Link>
                  <span className="acc-list-row-meta">
                    {bm.categoryName ? `${bm.categoryName} · ` : ''}
                    {fmtDate(bm.savedAt)}
                  </span>
                </div>
                <div className="acc-list-row-actions">
                  <Link to={`/posts/${encodeURIComponent(bm.slug)}`} className="auth-btn is-sm">
                    <span>{copy.openArticle}</span>
                    <ArrowUpRightIcon size={11} />
                  </Link>
                  <button
                    type="button"
                    className="auth-btn is-sm is-quiet acc-icon-sq-btn"
                    aria-label={copy.deleteBtn}
                    onClick={() => handleDeleteBookmark(bm.slug)}
                  >
                    <CloseIcon size={11} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : subTab === 'highlights' ? (
        filteredHighlights.length === 0 ? (
          <div className="acc-empty-card">
            <span className="acc-empty-ico" aria-hidden="true">
              <QuoteMarksIcon size={18} />
            </span>
            <p className="acc-empty-text">
              {needle ? centerCopy.library.noSearchMatches : copy.emptyHighlights}
            </p>
            {needle ? (
              <button type="button" className="auth-btn is-sm" onClick={() => setQuery('')}>
                {centerCopy.library.clearSearch}
              </button>
            ) : (
              <Link to="/" className="auth-btn is-primary is-sm">
                <span>{centerCopy.quick.browsePosts}</span>
                <ArrowUpRightIcon size={11} />
              </Link>
            )}
          </div>
        ) : (
          <div className="acc-list-stack">
            {filteredHighlights.map((hl) => (
              <div key={hl.id} className="acc-list-row acc-highlight-row">
                <div className="acc-list-row-main">
                  <blockquote className="acc-highlight-quote">“{hl.quoteText}”</blockquote>
                  <div className="acc-list-row-meta">
                    <Link to={`/posts/${encodeURIComponent(hl.postSlug)}`}>{hl.postTitle}</Link>
                    <span> · {fmtDate(hl.createdAt)}</span>
                  </div>
                </div>
                <div className="acc-list-row-actions">
                  <button
                    type="button"
                    className="auth-btn is-sm is-quiet acc-icon-sq-btn"
                    aria-label={copy.deleteBtn}
                    onClick={() => void handleDeleteHighlight(hl.id)}
                  >
                    <CloseIcon size={11} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : filteredDrafts.length === 0 ? (
        <div className="acc-empty-card">
          <span className="acc-empty-ico" aria-hidden="true">
            <EditPencilIcon size={18} />
          </span>
          <p className="acc-empty-text">
            {needle ? centerCopy.library.noSearchMatches : copy.emptyDrafts}
          </p>
          {needle ? (
            <button type="button" className="auth-btn is-sm" onClick={() => setQuery('')}>
              {centerCopy.library.clearSearch}
            </button>
          ) : (
            <Link to="/forum/new" className="auth-btn is-primary is-sm">
              <PlusIcon size={12} />
              <span>{centerCopy.quick.newTopic}</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="acc-list-stack">
          {filteredDrafts.map((dr) => (
            <div key={dr.draftKey} className="acc-list-row">
              <div className="acc-list-row-main">
                <span className="acc-list-row-title">{dr.title || copy.untitledDraft}</span>
                <span className="acc-list-row-meta">{fmtDate(dr.updatedAt)}</span>
              </div>
              <div className="acc-list-row-actions">
                <Link to={resolveDraftLink(dr.draftKey)} className="auth-btn is-sm">
                  <span>{copy.resumeDraft}</span>
                  <ArrowUpRightIcon size={11} />
                </Link>
                <button
                  type="button"
                  className="auth-btn is-sm is-quiet acc-icon-sq-btn"
                  aria-label={copy.deleteBtn}
                  onClick={() => void handleDeleteDraft(dr.draftKey)}
                >
                  <CloseIcon size={11} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
