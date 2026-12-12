import { CommentIcon, EyeIcon } from '../blog/BlogIcons'
import { UserCardTrigger, type UserCardTarget } from '../blog/UserHoverCard'
import { CircleAuthorBadges } from '../components/RoleBadge'
import { SparkHighlightIcon } from '../components/SwissIcons'
import { useEconomyConfig } from '../economy/economyApi'
import { getHighlightStyleClass, StyledUserName } from '../economy/UserCosmetics'
import { getHighlightStampLabel } from '../utils/i18n-cosmetics'
import { GuestbookAvatar } from '../guestbook/shared'
import { Link } from '../router'
import { getCirclesI18n } from '../utils/i18n-circles'
import { getEconomyCopy } from '../utils/i18n-economy'
import { getLocaleTag, type Language } from '../utils/languages'
import { ThreadWidgetMiniBar } from './ThreadTypeWidgets'
import { getBountyTooltipSub, TopicTitleLine } from './TopicTitleLine'
import { getForumCopy } from './forumI18n'
import type { CircleThreadItem, ThreadTypesConfig } from './circlesApi'

export type ForumViewMode = 'compact' | 'cards'

export function formatCompactCount(n: number): string {
  const v = Math.max(0, Number(n || 0))
  if (v >= 10000) return `${(v / 1000).toFixed(0)}k`
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return String(v)
}

const REL_TIME_UNIT: Record<Language, { now: string; m: string; h: string; d: string }> = {
  zh: { now: '刚刚', m: '分', h: '时', d: '天' },
  'zh-TW': { now: '剛剛', m: '分', h: '時', d: '天' },
  en: { now: 'now', m: 'm', h: 'h', d: 'd' },
  ja: { now: '今', m: '分', h: '時間', d: '日' },
  ko: { now: '방금', m: '분', h: '시간', d: '일' },
  ru: { now: 'сейчас', m: 'м', h: 'ч', d: 'д' },
  fr: { now: 'inst.', m: 'm', h: 'h', d: 'j' },
  de: { now: 'jetzt', m: 'm', h: 'Std', d: 'T' },
  es: { now: 'ahora', m: 'm', h: 'h', d: 'd' },
  pt: { now: 'agora', m: 'm', h: 'h', d: 'd' },
}

export function formatShortRelativeTime(iso: string | null | undefined, language: Language): string {
  if (!iso) return ''
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  const u = REL_TIME_UNIT[language] || REL_TIME_UNIT.en
  if (diffSec < 60) return u.now
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins}${u.m}`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}${u.h}`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days}${u.d}`
  const d = new Date(ts)
  return d.toLocaleDateString(getLocaleTag(language), { month: 'short', day: 'numeric' })
}

export interface ForumTopicTableProps {
  threads: CircleThreadItem[]
  viewMode: ForumViewMode
  language: Language
  threadTypesCfg?: ThreadTypesConfig
  hideBoardPill?: boolean
  currentBoardSlug?: string
  activeTag?: string
  onSelectTag?: (tag: string) => void
  onSelectBoard?: (slug: string) => void
}

function toUserCardTarget(author: CircleThreadItem['author']): UserCardTarget {
  return {
    kind: author.kind === 'staff' ? 'author' : 'member',
    handle: author.username,
    uid: author.uid ?? null,
    isVanityUid: author.isVanityUid,
    uidLabel: author.uidLabel,
    displayName: author.displayName,
    avatarUrl: author.avatarUrl,
    avatarFrame: author.avatarFrame,
    nameStyle: author.nameStyle,
    cardTheme: author.cardTheme,
    sealStyle: author.sealStyle,
    seed: author.id || author.username,
    role: author.role,
  }
}

export function ForumTopicTable({
  threads,
  viewMode,
  language,
  hideBoardPill = false,
  currentBoardSlug = '',
  activeTag = '',
  onSelectTag,
  onSelectBoard,
}: ForumTopicTableProps) {
  const dict = getCirclesI18n(language)
  const thT = dict.thread
  const fT = getForumCopy(language)
  const ecoCopy = getEconomyCopy(language)
  const ecoCfg = useEconomyConfig()
  const ecoSym = ecoCfg?.currencySymbol || 'SS'
  const locale = getLocaleTag(language)
  const currentBoardLower = currentBoardSlug.trim().toLowerCase()
  const shouldShowBoardPill = (th: CircleThreadItem) => {
    if (!th.circleSlug || !th.circleName) return false
    if (!hideBoardPill) return true
    return Boolean(currentBoardLower && th.circleSlug.toLowerCase() !== currentBoardLower)
  }

  const renderTitleLine = (th: CircleThreadItem, threadHref: string) => {
    const kindLabel = thT.kinds[th.kind] || th.kind
    const isEssence = Boolean(th.isEssence || th.featured)
    const hasBounty = Boolean(th.kind === 'question' && th.bountyAmount && th.bountyAmount > 0)
    const bountyAwarded = th.bountyStatus === 'awarded'
    const bountyLabel = hasBounty
      ? ecoCopy.bountyBadge(th.bountyAmount!, ecoSym, bountyAwarded)
      : null
    const unlockLabel = th.hasLockedContent && th.unlockPrice ? `${th.unlockPrice} ${ecoSym}` : null

    return (
      <TopicTitleLine
        to={threadHref}
        title={th.title}
        globalPinnedLabel={th.globalPinned ? fT.badgeGlobalPin : null}
        prefixAccentLabel={th.pinned ? fT.badgePin : null}
        essenceLabel={isEssence ? fT.badgeEssence : null}
        kindLabel={kindLabel}
        kindIsAccentOutline={th.kind === 'announcement'}
        bountyLabel={bountyLabel}
        bountyAwarded={bountyAwarded}
        bountyTooltip={hasBounty ? getBountyTooltipSub(language, bountyAwarded) : null}
        unlockLabel={unlockLabel}
        unlockTooltip={unlockLabel ? ecoCopy.unlockGateTitle : null}
        acceptedLabel={th.acceptedReplyId ? thT.acceptedAnswer : null}
        lockedLabel={th.locked ? thT.locked : null}
      />
    )
  }

  if (viewMode === 'cards') {
    return (
      <div className="fm-cards-list">
        {threads.map(th => {
          const unreadCount = th.readState?.unreadCount || 0
          const firstUnread = th.readState?.firstUnreadFloor
          const baseHref = `/t/${encodeURIComponent(th.id)}`
          const unreadHref = firstUnread ? `${baseHref}?locateFloor=${firstUnread}` : baseHref
          const activityIso = th.lastReplyAt || th.createdAt
          const tags = Array.isArray(th.tags) ? th.tags.slice(0, 5) : []
          const participants = Array.isArray(th.participants) ? th.participants.slice(0, 5) : []

          return (
            <article
              key={th.id}
              className={[
                'fm-card-item',
                th.isHighlighted ? 'is-highlighted' : '',
                th.isHighlighted ? getHighlightStyleClass(th.highlightStyle) : '',
                th.globalPinned ? 'is-global-pinned' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="fm-card-head">
                <UserCardTrigger
                  context="circle"
                  user={toUserCardTarget(th.author)}
                  language={language}
                  className="fm-avatar-link"
                >
                  <Link to={th.author.profileUrl} className="fm-avatar-link">
                    <GuestbookAvatar
                      seed={th.author.username}
                      avatarUrl={th.author.avatarUrl}
                      size={36}
                      frame={th.author.avatarFrame}
                    />
                  </Link>
                </UserCardTrigger>
                <div className="fm-card-head-main">
                  <div className="fm-card-author-row">
                    <UserCardTrigger
                      context="circle"
                      user={toUserCardTarget(th.author)}
                      language={language}
                      className="fm-author-name"
                    >
                      <Link to={th.author.profileUrl} className="fm-author-name">
                        <StyledUserName name={th.author.displayName} nameStyle={th.author.nameStyle} />
                      </Link>
                    </UserCardTrigger>
                    <CircleAuthorBadges author={th.author} language={language} compact />
                    <span className="fm-dot-sep" aria-hidden="true">·</span>
                    <time
                      className="fm-card-time"
                      dateTime={activityIso}
                      title={new Date(activityIso).toLocaleString(locale)}
                    >
                      {formatShortRelativeTime(activityIso, language)}
                    </time>
                  </div>
                  {renderTitleLine(th, baseHref)}
                </div>
              </div>

              {th.excerpt && <p className="fm-card-excerpt">{th.excerpt}</p>}

              {th.widgetSummary && (
                <div className="fm-card-widget">
                  <ThreadWidgetMiniBar summary={th.widgetSummary} language={language} />
                </div>
              )}

              <div className="fm-card-foot">
                <div className="fm-meta-chips">
                  {shouldShowBoardPill(th) && th.circleSlug && th.circleName && (
                    <Link
                      to={`/f/${encodeURIComponent(th.circleSlug)}`}
                      className="fm-board-pill"
                      onClick={e => {
                        if (onSelectBoard && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                          e.preventDefault()
                          onSelectBoard(th.circleSlug!)
                        }
                      }}
                    >
                      <span
                        className="fm-board-dot"
                        style={th.circleAccentColor ? { backgroundColor: th.circleAccentColor } : undefined}
                        aria-hidden="true"
                      />
                      <span>{th.circleName}</span>
                    </Link>
                  )}
                  {tags.map(tg => (
                    <Link
                      key={tg}
                      to={`/forum/tag/${encodeURIComponent(tg.toLowerCase())}`}
                      className={`fm-tag-chip${activeTag.toLowerCase() === tg.toLowerCase() ? ' is-active' : ''}`}
                      onClick={e => {
                        if (onSelectTag && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                          e.preventDefault()
                          onSelectTag(tg.toLowerCase())
                        }
                      }}
                    >
                      #{tg}
                    </Link>
                  ))}
                  {th.isHighlighted && (
                    <span
                      className={`fm-highlight-tag${getHighlightStyleClass(th.highlightStyle) ? ` ${getHighlightStyleClass(th.highlightStyle)}` : ''}`}
                    >
                      <SparkHighlightIcon size={10} />
                      <span>{getHighlightStampLabel(th.highlightStyle, language)}</span>
                    </span>
                  )}
                </div>

                <div className="fm-card-stats">
                  {participants.length > 1 && (
                    <div className="fm-avatar-stack is-sm" aria-label={fT.colParticipants}>
                      {participants.map(p => (
                        <span
                          key={p.id}
                          className={`fm-stack-ava${p.role === 'op' ? ' is-op' : ''}`}
                          title={p.displayName}
                        >
                          <GuestbookAvatar seed={p.username} avatarUrl={p.avatarUrl} size={20} />
                        </span>
                      ))}
                    </div>
                  )}
                  <Link to={baseHref} className="fm-stat-chip">
                    <CommentIcon size={12} />
                    <span>{formatCompactCount(th.replyCount)}</span>
                  </Link>
                  {unreadCount > 0 && (
                    <Link to={unreadHref} className="fm-unread-pill">
                      {fT.unreadNew(unreadCount)}
                    </Link>
                  )}
                  <span className="fm-stat-views" title={fT.colViews}>
                    <EyeIcon size={12} />
                    <span>{formatCompactCount(th.viewCount)}</span>
                  </span>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    )
  }

  // Default: Classic high-density forum table (Linux.do / Discourse / V2EX style)
  return (
    <div className="fm-table-wrap">
      <div className="fm-table-head" aria-hidden="true">
        <span className="fm-th-topic">{fT.colTopic}</span>
        <span className="fm-th-participants">{fT.colParticipants}</span>
        <span className="fm-th-num">{fT.colReplies}</span>
        <span className="fm-th-num fm-col-views">{fT.colViews}</span>
        <span className="fm-th-act">{fT.colActivity}</span>
      </div>

      <div className="fm-table-body">
        {threads.map(th => {
          const unreadCount = th.readState?.unreadCount || 0
          const firstUnread = th.readState?.firstUnreadFloor
          const baseHref = `/t/${encodeURIComponent(th.id)}`
          const unreadHref = firstUnread ? `${baseHref}?locateFloor=${firstUnread}` : baseHref
          const activityIso = th.lastReplyAt || th.createdAt
          const tags = Array.isArray(th.tags) ? th.tags.slice(0, 3) : []
          const participants = Array.isArray(th.participants) ? th.participants.slice(0, 5) : []

          return (
            <article
              key={th.id}
              className={[
                'fm-row',
                th.isHighlighted ? 'is-highlighted' : '',
                th.isHighlighted ? getHighlightStyleClass(th.highlightStyle) : '',
                th.globalPinned ? 'is-global-pinned' : '',
                th.pinned ? 'is-pinned' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {/* Topic Main Column */}
              <div className="fm-cell-topic">
                <UserCardTrigger
                  context="circle"
                  user={toUserCardTarget(th.author)}
                  language={language}
                  className="fm-avatar-link"
                >
                  <Link to={th.author.profileUrl} className="fm-avatar-link">
                    <GuestbookAvatar
                      seed={th.author.username}
                      avatarUrl={th.author.avatarUrl}
                      size={36}
                      frame={th.author.avatarFrame}
                    />
                  </Link>
                </UserCardTrigger>

                <div className="fm-topic-main">
                  {renderTitleLine(th, baseHref)}

                  <div className="fm-topic-sub">
                    {shouldShowBoardPill(th) && th.circleSlug && th.circleName && (
                      <Link
                        to={`/f/${encodeURIComponent(th.circleSlug)}`}
                        className="fm-board-pill"
                        onClick={e => {
                          if (onSelectBoard && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                            e.preventDefault()
                            onSelectBoard(th.circleSlug!)
                          }
                        }}
                      >
                        <span
                          className="fm-board-dot"
                          style={th.circleAccentColor ? { backgroundColor: th.circleAccentColor } : undefined}
                          aria-hidden="true"
                        />
                        <span>{th.circleName}</span>
                      </Link>
                    )}

                    {tags.map(tg => (
                      <Link
                        key={tg}
                        to={`/forum/tag/${encodeURIComponent(tg.toLowerCase())}`}
                        className={`fm-tag-chip${activeTag.toLowerCase() === tg.toLowerCase() ? ' is-active' : ''}`}
                        onClick={e => {
                          if (onSelectTag && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                            e.preventDefault()
                            onSelectTag(tg.toLowerCase())
                          }
                        }}
                      >
                        #{tg}
                      </Link>
                    ))}

                    <span className="fm-sub-author">
                      <UserCardTrigger
                        context="circle"
                        user={toUserCardTarget(th.author)}
                        language={language}
                        className="fm-sub-author-link"
                      >
                        <Link to={th.author.profileUrl} className="fm-sub-author-link">
                          <StyledUserName name={th.author.displayName} nameStyle={th.author.nameStyle} />
                        </Link>
                      </UserCardTrigger>
                      {th.lastReplyUser && th.lastReplyUser.username !== th.author.username && (
                        <>
                          <span className="fm-sub-sep" aria-hidden="true">/</span>
                          <span className="fm-sub-replier">{th.lastReplyUser.displayName}</span>
                        </>
                      )}
                    </span>

                    <time
                      className="fm-sub-mobile-time"
                      dateTime={activityIso}
                      title={new Date(activityIso).toLocaleString(locale)}
                    >
                      {formatShortRelativeTime(activityIso, language)}
                    </time>
                  </div>
                </div>
              </div>

              {/* Participants Stack (Desktop) */}
              <div className="fm-cell-participants">
                <div className="fm-avatar-stack">
                  {participants.map(p => (
                    <Link
                      key={p.id}
                      to={`/u/${encodeURIComponent(p.username)}`}
                      className={`fm-stack-ava${p.role === 'op' ? ' is-op' : ''}`}
                      title={p.displayName}
                    >
                      <GuestbookAvatar seed={p.username} avatarUrl={p.avatarUrl} size={22} />
                    </Link>
                  ))}
                </div>
              </div>

              {/* Replies + Unread Pill */}
              <div className="fm-cell-replies">
                <Link to={unreadCount > 0 ? unreadHref : baseHref} className="fm-replies-link">
                  <span className={`fm-replies-num${th.replyCount > 0 ? ' has-replies' : ''}`}>
                    {formatCompactCount(th.replyCount)}
                  </span>
                  {unreadCount > 0 && (
                    <span className="fm-unread-pill">{fT.unreadNew(unreadCount)}</span>
                  )}
                </Link>
              </div>

              {/* Views */}
              <div className="fm-cell-views">
                <span className="fm-views-num">{formatCompactCount(th.viewCount)}</span>
              </div>

              {/* Activity Time */}
              <div className="fm-cell-activity">
                <Link
                  to={unreadCount > 0 ? unreadHref : baseHref}
                  className="fm-act-time"
                  title={new Date(activityIso).toLocaleString(locale)}
                >
                  {formatShortRelativeTime(activityIso, language)}
                </Link>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
