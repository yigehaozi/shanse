import { useEffect, useState } from 'react'
import { Link } from '../router'
import type { BookmarkEntry } from '../blog/bookmarks'
import { CoinLevelBadge } from '../economy/CoinLevelBadge'
import { FramedAvatar } from '../economy/MedalBadge'
import { MedalGlyph } from '../economy/MedalIcons'
import {
  fetchOnboardingQuests,
  subscribeEconomyChange,
  type EconomySummary,
  type OnboardingQuestsPayload,
} from '../economy/economyApi'
import { GuestbookAvatar } from '../guestbook/shared'
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BookmarkFlagIcon,
  CheckIcon,
  CirclesQuadIcon,
  InboxIcon,
  LinkChainIcon,
  NavShieldIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
} from '../components/SwissIcons'
import { getAjaxCache, setAjaxCache, userCacheScope } from '../utils/ajaxCache'
import { getCirclesI18n, getMemberInviteI18n } from '../utils/i18n-circles'
import { getEconomyCopy } from '../utils/i18n-economy'
import { getOnboardingCopy } from '../utils/i18n-onboarding'
import { getSyncLibraryCopy } from '../utils/i18n-sync'
import { getLocaleTag, type Language } from '../utils/languages'
import { getAccountCenterCopy } from './accountCenterI18n'
import type { MemberUser, MyInvitesResponse } from './authApi'

export type AccountTabKey =
  | 'overview'
  | 'profile'
  | 'prefs'
  | 'wallet'
  | 'circles'
  | 'library'
  | 'security'
  | 'invites'

export interface AccountLibrarySnapshot {
  bookmarks: BookmarkEntry[]
  highlightsCount: number
  draftsCount: number
}

export interface AccountForumCounts {
  threads: number
  replies: number
  bookmarks: number
  watches: number
  boards: number
}

interface AccountOverviewTabProps {
  language: Language
  user: MemberUser
  ecoEnabled: boolean
  currencySymbol: string
  inviteRewardAmount?: number
  unreadCount: number
  sessionsCount: number
  passkeyCount: number | null
  inviteSummary: MyInvitesResponse['summary'] | null
  librarySnapshot: AccountLibrarySnapshot | null
  forumCounts: AccountForumCounts | null
  ecoSummary: EconomySummary | null
  checkingIn: boolean
  onDailyCheckin: () => void
  onNavigateTab: (tab: AccountTabKey) => void
}

export function AccountOverviewTab({
  language,
  user,
  ecoEnabled,
  currencySymbol,
  inviteRewardAmount = 30,
  unreadCount,
  sessionsCount,
  passkeyCount,
  inviteSummary,
  librarySnapshot,
  forumCounts,
  ecoSummary,
  checkingIn,
  onDailyCheckin,
  onNavigateTab,
}: AccountOverviewTabProps) {
  const c = getAccountCenterCopy(language)
  const ecoCopy = getEconomyCopy(language)
  const onbCopy = getOnboardingCopy(language)
  const libCopy = getSyncLibraryCopy(language)
  const invT = getMemberInviteI18n(language)
  const dict = getCirclesI18n(language)
  const locale = getLocaleTag(language)

  const onbCacheKey = `eco:quests:onboarding:${userCacheScope(user.id)}`
  const [onboarding, setOnboarding] = useState<OnboardingQuestsPayload | null>(() =>
    getAjaxCache<OnboardingQuestsPayload>(onbCacheKey, { allowStale: true }),
  )

  useEffect(() => {
    if (!ecoEnabled) return
    let active = true
    const ac = new AbortController()
    const load = () => {
      void fetchOnboardingQuests(ac.signal)
        .then((res) => {
          if (!active) return
          setOnboarding(res)
          setAjaxCache(onbCacheKey, res, 60_000)
        })
        .catch(() => {})
    }
    load()
    const unsub = subscribeEconomyChange(load)
    return () => {
      active = false
      ac.abort()
      unsub()
    }
  }, [ecoEnabled, onbCacheKey])

  const showOnboardingBanner = Boolean(
    ecoEnabled && onboarding && onboarding.enabled && !onboarding.graduation.claimed,
  )
  const onbPct =
    onboarding && onboarding.totalCount > 0
      ? Math.min(100, Math.round((onboarding.completedCount / onboarding.totalCount) * 100))
      : 0

  const balance = ecoSummary?.balance ?? Number(user.coinBalance ?? 0)
  const checkedInToday = Boolean(ecoSummary?.checkin.checkedInToday)
  const streak = ecoSummary?.checkin.streak ?? 0
  const recentBookmarks = (librarySnapshot?.bookmarks || []).slice(0, 4)

  const attentionCount =
    (user.emailVerified ? 0 : 1) +
    (user.totpEnabled ? 0 : 1) +
    (passkeyCount !== null && passkeyCount === 0 ? 1 : 0) +
    (user.needsLegalReaccept ? 1 : 0)

  const fmtDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(new Date(iso))
    } catch {
      return iso.slice(0, 10)
    }
  }

  return (
    <div className="acc-ov-wrap">
      {showOnboardingBanner && onboarding && (
        <section className="acc-card acc-ov-onb-banner">
          <div className="acc-ov-onb-main">
            <div className="acc-ov-onb-head">
              <span className="acc-ov-onb-badge">
                <SparkHighlightIcon size={12} />
                <span>{onbCopy.overviewBadge}</span>
              </span>
              <strong className="acc-ov-onb-title eco-num">
                {onbCopy.overviewTitle(onboarding.completedCount, onboarding.totalCount)}
              </strong>
              {(onboarding.claimableCount > 0 || onboarding.graduation.unlocked) && (
                <span className="acc-ov-onb-ready eco-num">
                  {onbCopy.overviewClaimable(
                    onboarding.claimableCount + (onboarding.graduation.unlocked ? 1 : 0),
                  )}
                </span>
              )}
            </div>
            <div className="acc-ov-onb-sub-row">
              <div className="eco-progress-bar acc-ov-onb-bar" aria-hidden="true">
                <span style={{ width: `${onbPct}%` }} />
              </div>
              <span className="acc-ov-onb-desc">
                {onbCopy.overviewDesc(onboarding.totalPossibleReward, currencySymbol)}
              </span>
            </div>
          </div>

          <div className="acc-ov-onb-right">
            <div className="acc-ov-onb-previews" aria-hidden="true">
              <MedalGlyph
                medalKey={onboarding.graduation.medal.key}
                iconKey={onboarding.graduation.medal.iconKey}
                chassis={onboarding.graduation.medal.chassis}
                tier={onboarding.graduation.medal.tier}
                size={28}
              />
              <FramedAvatar frame={onboarding.graduation.frame.key} size="xs">
                <GuestbookAvatar seed={user.id} avatarUrl={user.avatarUrl} size={24} />
              </FramedAvatar>
            </div>
            <Link to="/shanshi?tab=quests" className="auth-btn is-primary acc-ov-onb-cta">
              <span>{onbCopy.overviewAction}</span>
              <ArrowRightIcon size={12} />
            </Link>
          </div>
        </section>
      )}
      <div className="acc-ov-grid">
        {/* 1. Shanshi Assets & Daily Check-in */}
        {ecoEnabled && (
          <section className="acc-card acc-ov-card">
            <div className="acc-card-head">
              <div className="acc-card-head-main">
                <span className="acc-card-ico" aria-hidden="true">
                  <ShanshiCoinIcon size={14} />
                </span>
                <h3>{c.overview.walletCardTitle}</h3>
              </div>
              <button
                type="button"
                className="acc-card-link-btn"
                onClick={() => onNavigateTab('wallet')}
              >
                <span>{c.overview.openWallet}</span>
                <ArrowRightIcon size={11} />
              </button>
            </div>

            <div className="acc-ov-wallet-hero">
              <div className="acc-ov-balance-block">
                <span className="acc-ov-caption">{c.overview.balanceHint}</span>
                <div className="acc-ov-balance-row">
                  <strong className="acc-ov-balance-val eco-num">
                    {balance.toLocaleString()}
                    <span className="acc-ov-balance-sym">{currencySymbol}</span>
                  </strong>
                  {(ecoSummary?.levelState.current || user.coinLevelInfo) && (
                    <CoinLevelBadge
                      level={ecoSummary?.levelState.level}
                      levelInfo={ecoSummary?.levelState.current || user.coinLevelInfo}
                      lang={language}
                    />
                  )}
                </div>
              </div>

              {ecoSummary && (
                <button
                  type="button"
                  className={`auth-btn acc-ov-checkin-btn${checkedInToday ? '' : ' is-primary'}`}
                  disabled={checkedInToday || checkingIn}
                  onClick={onDailyCheckin}
                >
                  {checkedInToday && <CheckIcon size={12} />}
                  <span>
                    {checkedInToday
                      ? c.overview.checkinDone
                      : ecoSummary.checkin.todayReward > 0
                        ? `${c.overview.checkinNow} +${ecoSummary.checkin.todayReward}`
                        : c.overview.checkinNow}
                  </span>
                </button>
              )}
            </div>

            <div className="acc-ov-metric-strip is-cols-3">
              <div className="acc-ov-metric-cell">
                <span className="acc-ov-metric-label">{ecoCopy.monthIncomeLabel}</span>
                <strong className="acc-ov-metric-val eco-num is-pos">
                  {ecoSummary ? `+${ecoSummary.monthStats.income.toLocaleString()}` : '—'}
                </strong>
              </div>
              <div className="acc-ov-metric-cell">
                <span className="acc-ov-metric-label">{ecoCopy.monthExpenseLabel}</span>
                <strong className="acc-ov-metric-val eco-num is-neg">
                  {ecoSummary ? `-${ecoSummary.monthStats.expense.toLocaleString()}` : '—'}
                </strong>
              </div>
              <div className="acc-ov-metric-cell">
                <span className="acc-ov-metric-label">{ecoCopy.dailyCapLabel}</span>
                <strong className="acc-ov-metric-val eco-num">
                  {ecoSummary ? `${ecoSummary.dailyCap.used}/${ecoSummary.dailyCap.limit}` : '—'}
                </strong>
              </div>
            </div>

            {streak > 0 && (
              <div className="acc-ov-foot-meta">
                <span className="acc-status-pill is-ok">
                  <i className="acc-status-dot" aria-hidden="true" />
                  <span>{c.overview.checkinStreak(streak)}</span>
                </span>
              </div>
            )}
          </section>
        )}

        {/* 2. Security Posture Card */}
        <section className="acc-card acc-ov-card">
          <div className="acc-card-head">
            <div className="acc-card-head-main">
              <span className="acc-card-ico" aria-hidden="true">
                <NavShieldIcon size={14} />
              </span>
              <h3>{c.overview.securityCardTitle}</h3>
            </div>
            <button
              type="button"
              className="acc-card-link-btn"
              onClick={() => onNavigateTab('security')}
            >
              <span>{c.overview.openSecurity}</span>
              <ArrowRightIcon size={11} />
            </button>
          </div>

          <div className="acc-ov-check-grid">
            <button
              type="button"
              className="acc-ov-check-item"
              onClick={() => onNavigateTab(user.emailVerified ? 'profile' : 'security')}
            >
              <span className="acc-ov-check-label">{c.security.emailItem}</span>
              <span className={`acc-status-pill${user.emailVerified ? ' is-ok' : ' is-warn'}`}>
                <i className="acc-status-dot" aria-hidden="true" />
                <span>{user.emailVerified ? dict.profile.emailVerifiedTag : dict.profile.emailUnverifiedTag}</span>
              </span>
            </button>

            <button
              type="button"
              className="acc-ov-check-item"
              onClick={() => onNavigateTab('security')}
            >
              <span className="acc-ov-check-label">{c.security.twoFaItem}</span>
              <span className={`acc-status-pill${user.totpEnabled ? ' is-ok' : ' is-muted'}`}>
                <i className="acc-status-dot" aria-hidden="true" />
                <span>{user.totpEnabled ? c.security.enabled : c.security.disabled}</span>
              </span>
            </button>

            <button
              type="button"
              className="acc-ov-check-item"
              onClick={() => onNavigateTab('security')}
            >
              <span className="acc-ov-check-label">{c.security.passkeyItem}</span>
              <span className={`acc-status-pill${(passkeyCount ?? 0) > 0 ? ' is-ok' : ' is-muted'}`}>
                <i className="acc-status-dot" aria-hidden="true" />
                <span>
                  {passkeyCount === null
                    ? '—'
                    : passkeyCount > 0
                      ? c.security.passkeyCount(passkeyCount)
                      : c.security.passkeyEmpty}
                </span>
              </span>
            </button>

            <button
              type="button"
              className="acc-ov-check-item"
              onClick={() => onNavigateTab('security')}
            >
              <span className="acc-ov-check-label">{c.security.legalItem}</span>
              <span className={`acc-status-pill${user.needsLegalReaccept ? ' is-warn' : ' is-ok'}`}>
                <i className="acc-status-dot" aria-hidden="true" />
                <span>{user.needsLegalReaccept ? c.security.needsConfirm : c.security.synced}</span>
              </span>
            </button>
          </div>

          <div className="acc-ov-foot-meta">
            <span className={`acc-status-pill${attentionCount === 0 ? ' is-ok' : ' is-warn'}`}>
              <i className="acc-status-dot" aria-hidden="true" />
              <span>
                {attentionCount === 0 ? c.security.statusStrong : c.security.statusAttention(attentionCount)}
              </span>
            </span>
            <div className="acc-ov-foot-right">
              <span className="acc-ov-foot-note">{c.overview.activeSessionsHint(Math.max(1, sessionsCount))}</span>
              {unreadCount > 0 && (
                <Link to="/notifications" className="acc-ov-inline-alert">
                  <InboxIcon size={11} />
                  <span>{c.overview.unreadAlerts(unreadCount)}</span>
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* 3. Reading Library & Forum Activity */}
        <section className="acc-card acc-ov-card">
          <div className="acc-card-head">
            <div className="acc-card-head-main">
              <span className="acc-card-ico" aria-hidden="true">
                <CirclesQuadIcon size={14} />
              </span>
              <h3>{c.overview.contentCardTitle}</h3>
            </div>
            <div className="acc-card-head-actions">
              <button
                type="button"
                className="acc-card-link-btn"
                onClick={() => onNavigateTab('library')}
              >
                <span>{c.overview.openLibrary}</span>
                <ArrowRightIcon size={11} />
              </button>
              <button
                type="button"
                className="acc-card-link-btn"
                onClick={() => onNavigateTab('circles')}
              >
                <span>{c.overview.openForumTab}</span>
                <ArrowRightIcon size={11} />
              </button>
            </div>
          </div>

          <div className="acc-ov-metric-strip is-cols-3 is-clickable">
            <button type="button" className="acc-ov-metric-cell" onClick={() => onNavigateTab('library')}>
              <span className="acc-ov-metric-label">{c.overview.bookmarksLabel}</span>
              <strong className="acc-ov-metric-val eco-num">
                {librarySnapshot ? librarySnapshot.bookmarks.length : '—'}
              </strong>
            </button>
            <button type="button" className="acc-ov-metric-cell" onClick={() => onNavigateTab('library')}>
              <span className="acc-ov-metric-label">{c.overview.highlightsLabel}</span>
              <strong className="acc-ov-metric-val eco-num">
                {librarySnapshot ? librarySnapshot.highlightsCount : '—'}
              </strong>
            </button>
            <button type="button" className="acc-ov-metric-cell" onClick={() => onNavigateTab('library')}>
              <span className="acc-ov-metric-label">{c.overview.draftsLabel}</span>
              <strong className="acc-ov-metric-val eco-num">
                {librarySnapshot ? librarySnapshot.draftsCount : '—'}
              </strong>
            </button>
            <button type="button" className="acc-ov-metric-cell" onClick={() => onNavigateTab('circles')}>
              <span className="acc-ov-metric-label">{c.overview.threadsLabel}</span>
              <strong className="acc-ov-metric-val eco-num">
                {forumCounts ? forumCounts.threads : '—'}
              </strong>
            </button>
            <button type="button" className="acc-ov-metric-cell" onClick={() => onNavigateTab('circles')}>
              <span className="acc-ov-metric-label">{c.overview.repliesLabel}</span>
              <strong className="acc-ov-metric-val eco-num">
                {forumCounts ? forumCounts.replies : '—'}
              </strong>
            </button>
            <button type="button" className="acc-ov-metric-cell" onClick={() => onNavigateTab('circles')}>
              <span className="acc-ov-metric-label">{c.overview.boardsLabel}</span>
              <strong className="acc-ov-metric-val eco-num">
                {forumCounts ? forumCounts.boards : '—'}
              </strong>
            </button>
          </div>
        </section>

        {/* 4. Invites & Network Growth */}
        <section className="acc-card acc-ov-card">
          <div className="acc-card-head">
            <div className="acc-card-head-main">
              <span className="acc-card-ico" aria-hidden="true">
                <LinkChainIcon size={14} />
              </span>
              <h3>{c.overview.inviteCardTitle}</h3>
            </div>
            <button
              type="button"
              className="acc-card-link-btn"
              onClick={() => onNavigateTab('invites')}
            >
              <span>{c.overview.openInvites}</span>
              <ArrowRightIcon size={11} />
            </button>
          </div>

          <div className="acc-ov-metric-strip is-cols-3">
            <div className="acc-ov-metric-cell">
              <span className="acc-ov-metric-label">{invT.quotaRemaining}</span>
              <strong className="acc-ov-metric-val eco-num is-accent">
                {inviteSummary
                  ? inviteSummary.isUnlimited
                    ? invT.quotaUnlimited
                    : (inviteSummary.remainingQuota ?? 0)
                  : '—'}
              </strong>
            </div>
            <div className="acc-ov-metric-cell">
              <span className="acc-ov-metric-label">{invT.invitedCount}</span>
              <strong className="acc-ov-metric-val eco-num">
                {inviteSummary ? inviteSummary.invitedCount : '—'}
              </strong>
            </div>
            <div className="acc-ov-metric-cell">
              <span className="acc-ov-metric-label">{invT.quotaOccupied}</span>
              <strong className="acc-ov-metric-val eco-num">
                {inviteSummary
                  ? inviteSummary.isUnlimited
                    ? inviteSummary.usedSlots
                    : `${inviteSummary.committedSlots}/${inviteSummary.totalQuota ?? 0}`
                  : '—'}
              </strong>
            </div>
          </div>

          {ecoEnabled && (
            <div className="acc-ov-bonus-box">
              <span className="acc-ov-bonus-ico" aria-hidden="true">
                <ShanshiCoinIcon size={14} />
              </span>
              <div className="acc-ov-bonus-copy">
                <strong>{ecoCopy.accountInviteBonus(inviteRewardAmount, currencySymbol)}</strong>
                <span>{ecoCopy.accountInviteBonusHint}</span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 5. Recent Cloud Bookmarks */}
      <section className="acc-card">
        <div className="acc-card-head">
          <div className="acc-card-head-main">
            <span className="acc-card-ico" aria-hidden="true">
              <BookmarkFlagIcon size={14} />
            </span>
            <h3>{c.overview.recentBookmarksTitle}</h3>
          </div>
          <button
            type="button"
            className="acc-card-link-btn"
            onClick={() => onNavigateTab('library')}
          >
            <span>{c.overview.viewAll}</span>
            <ArrowRightIcon size={11} />
          </button>
        </div>

        {recentBookmarks.length === 0 ? (
          <div className="acc-empty-card is-compact">
            <span className="acc-empty-ico" aria-hidden="true">
              <BookmarkFlagIcon size={18} />
            </span>
            <p className="acc-empty-text">{c.overview.recentBookmarksEmpty}</p>
            <Link to="/" className="auth-btn is-sm">
              <span>{c.quick.browsePosts}</span>
              <ArrowUpRightIcon size={11} />
            </Link>
          </div>
        ) : (
          <div className="acc-list-stack">
            {recentBookmarks.map((bm) => (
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
                    <span>{libCopy.openArticle}</span>
                    <ArrowUpRightIcon size={11} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
