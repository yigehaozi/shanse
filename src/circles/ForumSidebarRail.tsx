import { CoinLevelBadge } from '../economy/CoinLevelBadge'
import { GuestbookAvatar } from '../guestbook/shared'
import { Link } from '../router'
import type { Language } from '../utils/languages'
import { formatCompactCount } from './ForumTopicTable'
import { getForumCopy } from './forumI18n'
import type { ForumActiveMember, ForumHotTag, ForumTelemetry } from './circlesApi'

export interface ForumSidebarRailProps {
  telemetry?: ForumTelemetry | null
  hotTags?: ForumHotTag[]
  activeMembers?: ForumActiveMember[]
  activeTag?: string
  language: Language
  onSelectTag?: (tag: string) => void
}

export function ForumSidebarRail({
  telemetry,
  hotTags = [],
  activeMembers = [],
  activeTag = '',
  language,
  onSelectTag,
}: ForumSidebarRailProps) {
  const fT = getForumCopy(language)

  return (
    <div className="fm-right-rail">
      {/* 1. Forum Telemetry 2x2 Grid */}
      {telemetry && (
        <section className="fm-rail-card fm-telemetry-card">
          <h3 className="fm-rail-title">{fT.statsHeading}</h3>
          <div className="fm-telemetry-grid">
            <div className="fm-telemetry-cell">
              <strong className="fm-telemetry-val is-accent">{formatCompactCount(telemetry.todayThreads)}</strong>
              <span className="fm-telemetry-lbl">{fT.statToday}</span>
            </div>
            <div className="fm-telemetry-cell">
              <strong className="fm-telemetry-val">{formatCompactCount(telemetry.yesterdayThreads)}</strong>
              <span className="fm-telemetry-lbl">{fT.statYesterday}</span>
            </div>
            <div className="fm-telemetry-cell">
              <strong className="fm-telemetry-val">{formatCompactCount(telemetry.totalThreads)}</strong>
              <span className="fm-telemetry-lbl">{fT.statTotalThreads}</span>
            </div>
            <div className="fm-telemetry-cell">
              <strong className="fm-telemetry-val">{formatCompactCount(telemetry.totalReplies)}</strong>
              <span className="fm-telemetry-lbl">{fT.statTotalReplies}</span>
            </div>
          </div>
        </section>
      )}

      {/* 2. Hot #Tags Cloud */}
      <section className="fm-rail-card fm-tags-card">
        <h3 className="fm-rail-title">{fT.hotTagsHeading}</h3>
        {hotTags.length === 0 ? (
          <p className="fm-rail-empty">{fT.hotTagsEmpty}</p>
        ) : (
          <div className="fm-hot-tags">
            {hotTags.map(t => {
              const isAct = activeTag.toLowerCase() === t.tag.toLowerCase()
              return (
                <Link
                  key={t.tag}
                  to={`/forum/tag/${encodeURIComponent(t.tag)}`}
                  className={`fm-hot-tag-pill${isAct ? ' is-active' : ''}`}
                  onClick={e => {
                    if (onSelectTag && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                      e.preventDefault()
                      onSelectTag(t.tag)
                    }
                  }}
                >
                  <span>#{t.displayTag}</span>
                  <span className="fm-hot-tag-n">{t.count}</span>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      {/* 3. Active Contributors */}
      {activeMembers.length > 0 && (
        <section className="fm-rail-card fm-active-card">
          <h3 className="fm-rail-title">{fT.activeMembersHeading}</h3>
          <div className="fm-active-list">
            {activeMembers.map(m => (
              <Link
                key={m.id}
                to={
                  m.role === 'admin' || m.role === 'editor' || m.role === 'moderator'
                    ? `/authors/${encodeURIComponent(m.username)}`
                    : `/u/${encodeURIComponent(m.username)}`
                }
                className="fm-active-row"
              >
                <span className="fm-active-ava">
                  <GuestbookAvatar seed={m.username} avatarUrl={m.avatarUrl} size={28} frame={m.avatarFrame} />
                </span>
                <span className="fm-active-info">
                  <span className="fm-active-name-row">
                    <span className="fm-active-name">{m.displayName}</span>
                    <CoinLevelBadge
                      levelInfo={{
                        level: m.level,
                        nameZh: m.levelTitle,
                        nameEn: m.levelTitleEn || m.levelTitle,
                        badgeTone: m.levelTone,
                      }}
                      lang={language}
                      compact
                      hideTitle
                    />
                  </span>
                  <span className="fm-active-score">{fT.activeMembersScore(m.threadCount, m.replyCount)}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
