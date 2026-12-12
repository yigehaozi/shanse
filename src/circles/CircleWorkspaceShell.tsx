import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthContext'
import { ListIcon } from '../blog/BlogIcons'
import {
  EssenceGemIcon,
  EyeOpenIcon,
  PlusIcon,
  StarIcon,
} from '../components/SwissIcons'
import { GuestbookAvatar } from '../guestbook/shared'
import { Link, navigate } from '../router'
import { getCirclesI18n } from '../utils/i18n-circles'
import type { Language } from '../utils/languages'
import {
  fetchForumSections,
  getCachedForumSections,
  prefetchForumBoard,
  prefetchForumLobby,
  seedCachedForumSectionsList,
  setCachedForumSections,
  type CircleSummary,
  type ForumSectionGroup,
} from './circlesApi'
import { getForumCopy } from './forumI18n'
import './circles.css'

interface CircleWorkspaceShellProps {
  language: Language
  activeSlug?: string
  activeFilter?: 'all' | 'essence' | 'unanswered' | 'watched'
  activeSectionSlug?: string
  activeNav?: 'lobby' | 'directory' | 'circle' | 'mod' | 'notifications'
  sections?: ForumSectionGroup[]
  circlesList?: CircleSummary[]
  canCreate?: boolean
  canRedeemCircleQuota?: boolean
  onCreateClick?: () => void
  onSelectFilter?: (filter: 'all' | 'essence' | 'unanswered' | 'watched') => void
  aside?: ReactNode
  wideMain?: boolean
  hideMobileRail?: boolean
  hideAsideOnMobile?: boolean
  children: ReactNode
}

export function CircleWorkspaceShell({
  language,
  activeSlug,
  activeFilter = 'all',
  activeSectionSlug = '',
  activeNav = 'lobby',
  sections: sectionsProp,
  aside,
  wideMain = false,
  hideMobileRail = false,
  hideAsideOnMobile = false,
  onSelectFilter,
  children,
}: CircleWorkspaceShellProps) {
  const dict = getCirclesI18n(language)
  const fT = getForumCopy(language)
  const { user, unreadByCircle, openAuthModal } = useAuth()
  const [fetchedSections, setFetchedSections] = useState<ForumSectionGroup[]>(
    () => getCachedForumSections(user?.id)?.sections ?? [],
  )

  useEffect(() => {
    if (sectionsProp && sectionsProp.length > 0) {
      seedCachedForumSectionsList(sectionsProp, user?.id)
      return
    }
    const cached = getCachedForumSections(user?.id)
    if (cached?.sections?.length) {
      setFetchedSections((prev) => (prev.length > 0 ? prev : cached.sections))
    }
    const ac = new AbortController()
    void fetchForumSections(ac.signal)
      .then((res) => {
        if (!ac.signal.aborted) {
          setCachedForumSections(res, user?.id)
          setFetchedSections(res.sections || [])
        }
      })
      .catch(() => {})
    return () => ac.abort()
  }, [sectionsProp, user?.id])

  const sections = useMemo(
    () => (sectionsProp && sectionsProp.length > 0 ? sectionsProp : fetchedSections),
    [sectionsProp, fetchedSections],
  )

  const allBoards = useMemo(() => {
    const flat = sections.flatMap((s) => s.boards || [])
    return [...flat].sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100))
  }, [sections])

  const handleNewPost = () => {
    if (!user) {
      openAuthModal('login')
      return
    }
    navigate(activeSlug ? `/f/${encodeURIComponent(activeSlug)}/new` : '/forum/new')
  }

  const handleQuickFilter = (filter: 'all' | 'essence' | 'unanswered' | 'watched', e: React.MouseEvent) => {
    if (filter === 'watched' && !user) {
      e.preventDefault()
      openAuthModal('login')
      return
    }
    if (onSelectFilter && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault()
      onSelectFilter(filter)
    }
  }

  const hasAside = Boolean(aside) && !wideMain

  return (
    <div
      className={`cr-page fm-page${hideMobileRail ? ' is-mobile-rail-hidden' : ''}${hideAsideOnMobile ? ' is-mobile-aside-hidden' : ''}`}
    >
      {/* Mobile & Portrait Tablet Quick Board Switcher Strip (<= 959px) */}
      <nav className={`cr-mobile-rail${hideMobileRail ? ' is-hidden-mobile' : ''}`} aria-label={fT.boardsHeading}>
        <Link
          to="/forum"
          className={`cr-mrail-chip${activeNav === 'lobby' && !activeSlug && activeFilter === 'all' && !activeSectionSlug ? ' is-active' : ''}`}
          onClick={(e) => handleQuickFilter('all', e)}
        >
          <span className="cr-mrail-dot" aria-hidden="true" />
          <span>{fT.allTopics}</span>
        </Link>
        <Link
          to="/forum?filter=essence"
          className={`cr-mrail-chip${activeNav === 'lobby' && !activeSlug && activeFilter === 'essence' ? ' is-active' : ''}`}
          onClick={(e) => handleQuickFilter('essence', e)}
        >
          <EssenceGemIcon size={11} />
          <span>{fT.essenceTopics}</span>
        </Link>
        {allBoards.slice(0, 14).map((b) => {
          const boardUnread = Number(unreadByCircle[b.id] || 0)
          return (
            <Link
              key={b.id}
              to={`/f/${encodeURIComponent(b.slug)}`}
              className={`cr-mrail-chip${activeSlug === b.slug ? ' is-active' : ''}${boardUnread > 0 ? ' has-unread' : ''}`}
              onMouseEnter={() => prefetchForumBoard(b.slug, user?.id)}
              onFocus={() => prefetchForumBoard(b.slug, user?.id)}
            >
              <span
                className="fm-board-dot"
                style={b.accentColor ? { backgroundColor: b.accentColor } : undefined}
                aria-hidden="true"
              />
              <span>{b.name}</span>
              {boardUnread > 0 && (
                <span className="cr-rail-count is-accent" title={dict.notifications.unreadOnly}>
                  {boardUnread > 99 ? '99+' : boardUnread}
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      <div className={`cr-workspace fm-workspace${hasAside ? ' has-aside' : ' is-wide'}`}>
        {/* Left Persistent Forum Navigation Rail (>= 960px) */}
        <aside className="cr-rail-left fm-rail-left" aria-label={fT.boardsHeading}>
          <div className="cr-rail-scroll">
            {/* Quick Post Primary CTA */}
            <div className="cr-rail-section fm-rail-top-cta">
              <button
                type="button"
                className="auth-btn is-primary fm-rail-new-btn"
                onClick={handleNewPost}
              >
                <PlusIcon size={13} />
                <span>{fT.newPost}</span>
              </button>
            </div>

            {/* Global Quick Views */}
            <div className="cr-rail-section">
              <div className="cr-rail-heading">{fT.forumTitle}</div>
              <Link
                to="/forum"
                className={`cr-rail-link${activeNav === 'lobby' && !activeSlug && activeFilter === 'all' && !activeSectionSlug ? ' is-active' : ''}`}
                onClick={(e) => handleQuickFilter('all', e)}
                onMouseEnter={() => prefetchForumLobby(user?.id)}
                onFocus={() => prefetchForumLobby(user?.id)}
              >
                <span className="cr-rail-ico" aria-hidden="true">
                  <ListIcon size={13} />
                </span>
                <span className="cr-rail-label">{fT.allTopics}</span>
              </Link>
              <Link
                to="/forum?filter=essence"
                className={`cr-rail-link${activeNav === 'lobby' && !activeSlug && activeFilter === 'essence' ? ' is-active' : ''}`}
                onClick={(e) => handleQuickFilter('essence', e)}
              >
                <span className="cr-rail-ico" aria-hidden="true">
                  <EssenceGemIcon size={13} />
                </span>
                <span className="cr-rail-label">{fT.essenceTopics}</span>
              </Link>
              <Link
                to="/forum?filter=unanswered"
                className={`cr-rail-link${activeNav === 'lobby' && !activeSlug && activeFilter === 'unanswered' ? ' is-active' : ''}`}
                onClick={(e) => handleQuickFilter('unanswered', e)}
              >
                <span className="cr-rail-ico" aria-hidden="true">
                  <EyeOpenIcon size={13} />
                </span>
                <span className="cr-rail-label">{fT.unansweredTopics}</span>
              </Link>
              {user && (
                <Link
                  to="/forum?filter=watched"
                  className={`cr-rail-link${activeNav === 'lobby' && !activeSlug && activeFilter === 'watched' ? ' is-active' : ''}`}
                  onClick={(e) => handleQuickFilter('watched', e)}
                >
                  <span className="cr-rail-ico" aria-hidden="true">
                    <StarIcon size={13} />
                  </span>
                  <span className="cr-rail-label">{fT.watchedTopics}</span>
                </Link>
              )}
            </div>

            {/* Flat Single-Level Forum Boards List */}
            {allBoards.length > 0 && (
              <div className="cr-rail-section fm-rail-boards-list">
                <div className="cr-rail-heading">{fT.boardsHeading}</div>
                {allBoards.map((b) => {
                  const boardUnread = Number(unreadByCircle[b.id] || 0)
                  return (
                    <Link
                      key={b.id}
                      to={`/f/${encodeURIComponent(b.slug)}`}
                      className={`cr-rail-circle fm-rail-board${activeSlug === b.slug ? ' is-active' : ''}${boardUnread > 0 ? ' has-unread' : ''}`}
                      onMouseEnter={() => prefetchForumBoard(b.slug, user?.id)}
                      onFocus={() => prefetchForumBoard(b.slug, user?.id)}
                    >
                      <span
                        className="fm-rail-board-dot"
                        style={b.accentColor ? { backgroundColor: b.accentColor } : undefined}
                        aria-hidden="true"
                      />
                      <span className="cr-rail-cname">{b.name}</span>
                      {b.isWatching && boardUnread === 0 && (
                        <span className="fm-rail-watch-star" title={fT.watchingBoard} aria-hidden="true">
                          <StarIcon size={10} filled />
                        </span>
                      )}
                      {boardUnread > 0 ? (
                        <span className="cr-rail-count is-accent" title={dict.notifications.unreadOnly}>
                          {boardUnread > 99 ? '99+' : boardUnread}
                        </span>
                      ) : (
                        <span
                          className={`cr-rail-num${b.threadCount > 0 ? ' has-items' : ' is-empty'}`}
                          title={dict.directory.threadCount(b.threadCount)}
                        >
                          {b.threadCount}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          <div className="cr-rail-footer">
            {user ? (
              <Link
                to="/me?tab=forum"
                className="cr-rail-user"
                title={fT.myForumTab}
              >
                <GuestbookAvatar seed={user.id} avatarUrl={user.avatarUrl} frame={user.avatarFrame} size={32} />
                <div className="cr-rail-user-meta">
                  <div className="cr-rail-user-name">{user.displayName || user.username}</div>
                  <div className="cr-rail-user-handle">
                    {fT.myForumTab} · @{user.username}
                  </div>
                </div>
              </Link>
            ) : (
              <div className="cr-rail-auth-box">
                <button
                  type="button"
                  className="auth-btn is-primary"
                  style={{ width: '100%' }}
                  onClick={() => openAuthModal('login')}
                >
                  {dict.nav.login}
                </button>
                <button
                  type="button"
                  className="auth-btn"
                  style={{ width: '100%' }}
                  onClick={() => openAuthModal('register')}
                >
                  {dict.nav.register}
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Center Main Forum Stage */}
        <main className="cr-stage fm-stage">{children}</main>

        {/* Right Context Rail (Forum Telemetry / Board Info / Thread Timeline) */}
        {hasAside && <aside className="cr-rail-right fm-rail-right">{aside}</aside>}
      </div>
    </div>
  )
}
