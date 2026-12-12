import { useCallback, useEffect, useState } from 'react'
import { CommentIcon } from '../blog/BlogIcons'
import {
  BellWatchIcon,
  BookmarkFlagIcon,
  CirclesQuadIcon,
  EssenceGemIcon,
  GlobalPinIcon,
  RefreshIcon,
  StarIcon,
} from '../components/SwissIcons'
import { SwissPagination } from '../components/SwissPagination'
import { toast } from '../components/SwissToast'
import {
  fetchMyForum,
  toggleBoardWatch,
  toggleThreadBookmark,
  toggleThreadWatch,
  type CircleSummary,
  type CircleThreadItem,
  type MyForumReplyItem,
  type MyForumResponse,
} from '../circles/circlesApi'
import { formatCompactCount, formatShortRelativeTime } from '../circles/ForumTopicTable'
import { getForumCopy } from '../circles/forumI18n'
import { Link } from '../router'
import {
  beginAjaxActivity,
  getAjaxCache,
  invalidateAjaxCache,
  setAjaxCache,
  userCacheScope,
} from '../utils/ajaxCache'
import { getCirclesI18n } from '../utils/i18n-circles'
import { getEconomyCopy } from '../utils/i18n-economy'
import { getLocaleTag, type Language } from '../utils/languages'
import type { AccountForumCounts } from './AccountOverviewTab'
import '../circles/circles.css'

type MyForumSubTab = 'threads' | 'replies' | 'bookmarks' | 'watches' | 'boards'

function parseSubTab(search?: string): MyForumSubTab {
  const qs = new URLSearchParams(search || '')
  const raw = (qs.get('sub') || 'threads').toLowerCase()
  if (raw === 'replies' || raw === 'bookmarks' || raw === 'watches' || raw === 'boards') return raw
  return 'threads'
}

export function AccountForumTab({
  language,
  search,
  userId,
  onCountsChange,
}: {
  language: Language
  search?: string
  userId?: string | null
  onCountsChange?: (counts: AccountForumCounts) => void
}) {
  const fT = getForumCopy(language)
  const cDict = getCirclesI18n(language)
  const locale = getLocaleTag(language)
  const scopePrefix = `acc:forum:${userCacheScope(userId)}:`
  const [subTab, setSubTab] = useState<MyForumSubTab>(() => parseSubTab(search))
  const [page, setPage] = useState(1)

  const currentCacheKey = `${scopePrefix}${subTab}:${page}`
  const [data, setData] = useState<MyForumResponse | null>(() =>
    getAjaxCache<MyForumResponse>(currentCacheKey, { allowStale: true }),
  )
  const [loading, setLoading] = useState(() => !data)
  const [refreshing, setRefreshing] = useState(false)
  const [err, setErr] = useState(false)

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const key = `${scopePrefix}${subTab}:${page}`
      const cached = getAjaxCache<MyForumResponse>(key, { allowStale: true })
      if (cached) {
        setData(cached)
        setLoading(false)
        setRefreshing(true)
      } else if (data) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setErr(false)
      const doneAjax = beginAjaxActivity()
      try {
        const res = await fetchMyForum({ tab: subTab, page, pageSize: 15 }, signal)
        if (!signal?.aborted) {
          setAjaxCache(key, res)
          setData(res)
          if (res.counts) onCountsChange?.(res.counts)
        }
      } catch (e) {
        if (!signal?.aborted && (e as Error)?.name !== 'AbortError') {
          if (!cached && !data) setErr(true)
          else toast.error(cDict.auth.errors.generic)
        }
      } finally {
        doneAjax()
        if (!signal?.aborted) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scopePrefix, subTab, page, onCountsChange, cDict.auth.errors.generic],
  )

  useEffect(() => {
    const ac = new AbortController()
    void load(ac.signal)
    return () => ac.abort()
  }, [load])

  const counts = data?.counts || { threads: 0, replies: 0, bookmarks: 0, watches: 0, boards: 0 }

  const subTabs: Array<{ id: MyForumSubTab; label: string; count: number }> = [
    { id: 'threads', label: fT.myForumThreads, count: counts.threads },
    { id: 'replies', label: fT.myForumReplies, count: counts.replies },
    { id: 'bookmarks', label: fT.myForumBookmarks, count: counts.bookmarks },
    { id: 'watches', label: fT.myForumWatches, count: counts.watches },
    { id: 'boards', label: fT.myForumBoards, count: counts.boards },
  ]

  const handleUnbookmark = async (threadId: string) => {
    try {
      await toggleThreadBookmark(threadId)
      invalidateAjaxCache(scopePrefix)
      toast.success(fT.bookmarkRemovedToast)
      void load()
    } catch {
      toast.error(cDict.auth.errors.generic)
    }
  }

  const handleUnwatchThread = async (threadId: string) => {
    try {
      await toggleThreadWatch(threadId, 'normal')
      invalidateAjaxCache(scopePrefix)
      toast.success(fT.watchThreadOffToast)
      void load()
    } catch {
      toast.error(cDict.auth.errors.generic)
    }
  }

  const handleUnwatchBoard = async (slug: string) => {
    try {
      await toggleBoardWatch(slug)
      invalidateAjaxCache(scopePrefix)
      toast.success(fT.watchBoardOffToast)
      void load()
    } catch {
      toast.error(cDict.auth.errors.generic)
    }
  }

  return (
    <section className={`acc-card fm-myforum-panel${refreshing ? ' is-ajax-refreshing' : ''}`}>
      <div className="acc-subbar">
        <div className="acc-seg-tabs" role="tablist" aria-label={fT.myForumTab}>
          {subTabs.map((st) => (
            <button
              key={st.id}
              type="button"
              role="tab"
              aria-selected={subTab === st.id}
              className={`acc-seg-tab${subTab === st.id ? ' is-active' : ''}`}
              onClick={() => {
                setSubTab(st.id)
                setPage(1)
              }}
            >
              <span>{st.label}</span>
              <span className="acc-seg-cnt">{st.count}</span>
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <div className="acc-skeleton-stack" aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="acc-skeleton-row">
              <span className="acc-skel-line is-title" />
              <span className="acc-skel-line is-meta" />
            </div>
          ))}
        </div>
      ) : err ? (
        <div className="acc-empty-card">
          <span className="acc-empty-ico" aria-hidden="true">
            <RefreshIcon size={18} />
          </span>
          <p className="acc-empty-text">{cDict.auth.errors.generic}</p>
          <button type="button" className="auth-btn is-primary is-sm" onClick={() => void load()}>
            <RefreshIcon size={12} />
            <span>{getEconomyCopy(language).retry}</span>
          </button>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="acc-empty-card">
          <span className="acc-empty-ico" aria-hidden="true">
            <CirclesQuadIcon size={18} />
          </span>
          <p className="acc-empty-text">{fT.myForumEmpty}</p>
          <Link to="/forum" className="auth-btn is-primary is-sm">
            {fT.forumTitle}
          </Link>
        </div>
      ) : (
        <>
          <div className="fm-myforum-list">
            {subTab === 'boards' &&
              (data.items as Array<CircleSummary & { watchedAt?: string }>).map((b) => (
                <div key={b.id} className="fm-myforum-row">
                  <div className="fm-myforum-main">
                    <div className="fm-myforum-title-row">
                      <span
                        className="fm-board-dot"
                        style={b.accentColor ? { backgroundColor: b.accentColor } : undefined}
                        aria-hidden="true"
                      />
                      <Link to={`/f/${encodeURIComponent(b.slug)}`} className="fm-myforum-title">
                        {b.name}
                      </Link>
                    </div>
                    <div className="fm-myforum-meta">
                      <span>/f/{b.slug}</span>
                      <span>·</span>
                      <span>
                        {fT.statTotalThreads}: {b.threadCount}
                      </span>
                      <span>·</span>
                      <span>{fT.watchersCount(b.watcherCount ?? b.memberCount ?? 0)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="auth-btn fm-myforum-action"
                    onClick={() => void handleUnwatchBoard(b.slug)}
                  >
                    <StarIcon size={12} filled />
                    <span>{fT.unwatchBoard}</span>
                  </button>
                </div>
              ))}

            {subTab === 'replies' &&
              (data.items as MyForumReplyItem[]).map((r) => {
                const href =
                  r.floorNum > 0
                    ? `/t/${encodeURIComponent(r.threadId)}?locateFloor=${r.floorNum}#floor-${r.floorNum}`
                    : `/t/${encodeURIComponent(r.threadId)}`
                return (
                  <div key={r.id} className="fm-myforum-row">
                    <div className="fm-myforum-main">
                      <div className="fm-myforum-title-row">
                        {r.floorNum > 0 && (
                          <span className="cr-floor-num">{fT.jumpToFloor(r.floorNum)}</span>
                        )}
                        <Link to={href} className="fm-myforum-title">
                          {r.threadTitle}
                        </Link>
                      </div>
                      {r.excerpt && <p className="fm-myforum-excerpt">{r.excerpt}</p>}
                      <div className="fm-myforum-meta">
                        <Link to={`/f/${encodeURIComponent(r.circleSlug)}`} className="fm-board-pill">
                          <span
                            className="fm-board-dot"
                            style={
                              r.circleAccentColor
                                ? { backgroundColor: r.circleAccentColor }
                                : undefined
                            }
                          />
                          <span>{r.circleName}</span>
                        </Link>
                        <time
                          dateTime={r.createdAt}
                          title={new Date(r.createdAt).toLocaleString(locale)}
                        >
                          {formatShortRelativeTime(r.createdAt, language)}
                        </time>
                        {r.editedAt && <span className="fm-edited-tag">{fT.replyEditedTag}</span>}
                      </div>
                    </div>
                  </div>
                )
              })}

            {(subTab === 'threads' || subTab === 'bookmarks' || subTab === 'watches') &&
              (data.items as CircleThreadItem[]).map((th) => {
                const unread = th.readState?.unreadCount || 0
                const firstUnread = th.readState?.firstUnreadFloor
                const href = firstUnread
                  ? `/t/${encodeURIComponent(th.id)}?locateFloor=${firstUnread}`
                  : `/t/${encodeURIComponent(th.id)}`
                return (
                  <div key={th.id} className="fm-myforum-row">
                    <div className="fm-myforum-main">
                      <div className="fm-myforum-title-row">
                        {th.globalPinned && (
                          <span className="cr-inline-tag is-global-pin">
                            <GlobalPinIcon size={10} />
                            <span>{fT.badgeGlobalPin}</span>
                          </span>
                        )}
                        {(th.isEssence || th.featured) && (
                          <span className="cr-inline-tag is-essence">
                            <EssenceGemIcon size={10} />
                            <span>{fT.badgeEssence}</span>
                          </span>
                        )}
                        <Link to={href} className="fm-myforum-title">
                          {th.title}
                        </Link>
                        {unread > 0 && (
                          <Link to={href} className="fm-unread-pill">
                            {fT.unreadNew(unread)}
                          </Link>
                        )}
                      </div>
                      <div className="fm-myforum-meta">
                        {th.circleSlug && th.circleName && (
                          <Link
                            to={`/f/${encodeURIComponent(th.circleSlug)}`}
                            className="fm-board-pill"
                          >
                            <span
                              className="fm-board-dot"
                              style={
                                th.circleAccentColor
                                  ? { backgroundColor: th.circleAccentColor }
                                  : undefined
                              }
                            />
                            <span>{th.circleName}</span>
                          </Link>
                        )}
                        {(th.tags || []).slice(0, 3).map((tg) => (
                          <Link
                            key={tg}
                            to={`/forum/tag/${encodeURIComponent(tg.toLowerCase())}`}
                            className="fm-tag-chip"
                          >
                            #{tg}
                          </Link>
                        ))}
                        <span className="fm-stat-chip">
                          <CommentIcon size={11} />
                          <span>{formatCompactCount(th.replyCount)}</span>
                        </span>
                        <time dateTime={th.lastReplyAt || th.createdAt}>
                          {formatShortRelativeTime(th.lastReplyAt || th.createdAt, language)}
                        </time>
                      </div>
                    </div>

                    {subTab === 'bookmarks' && (
                      <button
                        type="button"
                        className="auth-btn fm-myforum-action"
                        onClick={() => void handleUnbookmark(th.id)}
                      >
                        <BookmarkFlagIcon size={12} filled />
                        <span>{fT.removeBookmark}</span>
                      </button>
                    )}
                    {subTab === 'watches' && (
                      <button
                        type="button"
                        className="auth-btn fm-myforum-action"
                        onClick={() => void handleUnwatchThread(th.id)}
                      >
                        <BellWatchIcon size={12} filled />
                        <span>{fT.unwatchThread}</span>
                      </button>
                    )}
                  </div>
                )
              })}
          </div>

          {data.total > data.pageSize && (
            <div className="fm-pagination-wrap">
              <SwissPagination
                page={page}
                pageSize={data.pageSize}
                totalItems={data.total}
                language={language}
                onPageChange={setPage}
              />
            </div>
          )}
        </>
      )}
    </section>
  )
}
