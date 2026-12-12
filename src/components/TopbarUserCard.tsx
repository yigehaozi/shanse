import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../auth/AuthContext'
import { fetchMemberProfile, type MemberUser } from '../auth/authApi'
import { loadProfileWithCache } from '../blog/UserHoverCard'
import type { UserProfilePayload } from '../blog/types'
import { GuestbookAvatar } from '../guestbook/shared'
import { Link, navigate, type RouteMatch } from '../router'
import {
  getCirclesI18n,
  getCirclesUiExtras,
  getMemberInviteI18n,
  localizeCircleRole,
} from '../utils/i18n-circles'
import { USER_CARD_I18N } from '../utils/i18n-identity'
import { getBrandDisplayName, type Language } from '../utils/languages'
import { toast } from './SwissToast'
import {
  ArcadeGridIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  CirclesQuadIcon,
  CloseIcon,
  CritBoltIcon,
  IdCardIcon,
  LinkChainIcon,
  LogoutIcon,
  MarketStoreIcon,
  NavDashboardIcon,
  ShanshiCoinIcon,
  UserIcon,
} from './SwissIcons'
import { SignalBellIcon } from '../blog/BlogIcons'
import { RoleBadge } from './RoleBadge'
import { UidBadge } from './UidBadge'
import { CoinBalancePill, CoinLevelBadge, CustomSealBadge } from '../economy/CoinLevelBadge'
import { getCardThemeClass, resolveSealTone, StyledUserName } from '../economy/UserCosmetics'
import { EquippedMedalsRow, FramedAvatar } from '../economy/MedalBadge'
import { emitRewardToast, performDailyCheckinApi, useEconomyConfig } from '../economy/economyApi'
import {
  formatCurrencyName,
  getEconomyCopy,
  getShanshiArcadePageCopy,
  getShanshiHubCopy,
  resolveEconomyError,
} from '../utils/i18n-economy'
import { getUtilityItemsCopy } from '../utils/i18n-utility-items'
import '../auth/auth.css'

interface TopbarUserCardProps {
  user: MemberUser
  unreadCount: number
  route: RouteMatch
  language: Language
  onSignOut: () => Promise<void> | void
}

const COMMUNITY_ROUTES = new Set<RouteMatch['kind']>([
  'circles',
  'circle',
  'circle-thread',
  'circle-mod',
  'account',
])

const UNREAD_METRIC_I18N: Record<Language, string> = {
  zh: '未读消息',
  'zh-TW': '未讀訊息',
  en: 'Unread',
  ja: '未読',
  ko: '안 읽음',
  ru: 'Непрочит.',
  fr: 'Non lus',
  de: 'Ungelesen',
  es: 'Sin leer',
  pt: 'Não lidas',
}

export function TopbarUserCard({
  user,
  unreadCount,
  route,
  language,
  onSignOut,
}: TopbarUserCardProps) {
  const dict = getCirclesI18n(language)
  const extras = getCirclesUiExtras(language)
  const invT = getMemberInviteI18n(language)
  const cardI18n = USER_CARD_I18N[language]
  const unreadLabel = UNREAD_METRIC_I18N[language]
  const { registrationModes, canCreateMemberInvites } = useAuth()
  const ecoCfg = useEconomyConfig()
  const ecoCopy = getEconomyCopy(language)
  const [checkingIn, setCheckingIn] = useState(false)
  const isStaff = user.role !== 'member'
  const showInviteShortcut =
    canCreateMemberInvites ||
    registrationModes.includes('member_invite') ||
    (isStaff && (registrationModes.includes('invite_only') || registrationModes.includes('member_invite')))
  const isCommunityZone = COMMUNITY_ROUTES.has(route.kind)

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const openTimerRef = useRef<number | null>(null)
  const closeTimerRef = useRef<number | null>(null)
  const hoverOpenedAtRef = useRef<number>(0)

  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 54, left: 0 })
  const [profile, setProfile] = useState<UserProfilePayload | null>(null)
  const [joinedCircles, setJoinedCircles] = useState<
    Array<{ slug: string; name: string; avatarUrl: string; role: string; threadCount: number }>
  >([])

  const hydrateData = useCallback(() => {
    void loadProfileWithCache(isStaff ? 'author' : 'member', user.username)
      .then(setProfile)
      .catch(() => {})
    void fetchMemberProfile()
      .then((res) => {
        const list = res.joinedCircles || res.circles || []
        setJoinedCircles(
          list.map((c) => ({
            slug: c.slug,
            name: c.name,
            avatarUrl: c.avatarUrl || '',
            role: c.role || 'member',
            threadCount: Number(c.threadCount || 0),
          })),
        )
      })
      .catch(() => {})
  }, [user.username, isStaff])

  const updatePosition = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const vw = document.documentElement.clientWidth || window.innerWidth
    const isCompactViewport = vw <= 639
    const measuredW = popoverRef.current?.offsetWidth || 0
    const cardW = measuredW > 0 ? measuredW : Math.min(362, vw - 16)
    const left = isCompactViewport
      ? Math.round((vw - cardW) / 2)
      : Math.max(8, Math.min(rect.right - cardW, vw - cardW - 8))
    const top = Math.round(rect.bottom + 6)
    setCoords({ top, left: Math.round(left) })
  }, [])

  useLayoutEffect(() => {
    if (open) {
      updatePosition()
    }
  }, [open, updatePosition])

  const openNow = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    updatePosition()
    setOpen(true)
    hydrateData()
  }, [updatePosition, hydrateData])

  const handlePointerEnter = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'touch') return
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    if (open) return
    if (openTimerRef.current) window.clearTimeout(openTimerRef.current)
    openTimerRef.current = window.setTimeout(() => {
      hoverOpenedAtRef.current = Date.now()
      openNow()
    }, 140)
  }

  const scheduleClose = () => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => setOpen(false), 200)
  }

  const cancelClose = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  useEffect(() => {
    setOpen(false)
  }, [route.pathname])

  useEffect(() => {
    return () => {
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current)
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!triggerRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('resize', updatePosition)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', updatePosition)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, updatePosition])

  const profileHref = isStaff
    ? `/authors/${encodeURIComponent(user.username)}`
    : `/u/${encodeURIComponent(user.username)}`

  // Context-aware 3 metrics adapted by current route zone AND user role
  const metrics: Array<{ val: string | number; label: string; accent?: boolean }> = (() => {
    if (isStaff && !isCommunityZone) {
      return [
        { val: profile?.kind === 'author' ? profile.stats.postCount : '—', label: cardI18n.posts, accent: true },
        { val: profile?.kind === 'author' ? profile.stats.totalViews.toLocaleString() : '—', label: cardI18n.views },
        { val: profile?.kind === 'author' ? profile.stats.totalLikes.toLocaleString() : '—', label: cardI18n.likes },
      ]
    }
    if (isStaff && isCommunityZone) {
      return [
        { val: joinedCircles.length, label: dict.nav.circles, accent: true },
        { val: unreadCount, label: unreadLabel, accent: unreadCount > 0 },
        { val: profile?.kind === 'author' ? profile.stats.postCount : '—', label: cardI18n.posts },
      ]
    }
    const ownCircleCount = Math.max(
      joinedCircles.length,
      profile?.kind === 'member' ? profile.stats.circleCount : 0,
    )
    if (isCommunityZone) {
      return [
        {
          val: ownCircleCount,
          label: dict.nav.circles,
          accent: true,
        },
        { val: profile?.kind === 'member' ? profile.stats.threadCount : '—', label: dict.profile.recentThreads },
        { val: profile?.kind === 'member' ? profile.stats.replyCount : '—', label: dict.thread.replyAction },
      ]
    }
    return [
      {
        val: ownCircleCount,
        label: dict.nav.circles,
        accent: true,
      },
      { val: profile?.kind === 'member' ? profile.stats.commentCount : '—', label: cardI18n.comments },
      { val: unreadCount, label: unreadLabel, accent: unreadCount > 0 },
    ]
  })()

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="ed-tool-btn sw-auth-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${dict.nav.account} · ${user.displayName || user.username} (@${user.username})`}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'touch') scheduleClose()
        }}
        onClick={() => {
          if (open && Date.now() - hoverOpenedAtRef.current < 450) return
          if (open) setOpen(false)
          else openNow()
        }}
      >
        <GuestbookAvatar seed={user.id} avatarUrl={user.avatarUrl} frame={user.avatarFrame} size={20} />
        <StyledUserName name={user.displayName || user.username} nameStyle={user.nameStyle} className="sw-auth-label" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            className={`tuc-popover${getCardThemeClass(user.cardTheme) ? ` ${getCardThemeClass(user.cardTheme)}` : ''}`}
            role="dialog"
            aria-label={dict.nav.account}
            style={{ top: coords.top, left: coords.left }}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
          >
            <div className="tuc-strip">
              <span className="tuc-strip-left">
                <i className="tuc-strip-dot" aria-hidden="true" />
                <span>{isStaff ? cardI18n.staffPass : cardI18n.memberPass}</span>
              </span>
              {user.uid ? (
                <UidBadge
                  uid={user.uid}
                  isVanity={user.isVanityUid}
                  label={user.uidLabel}
                  language={language}
                  size="sm"
                  inverted
                  copyable
                />
              ) : (
                <span>{isCommunityZone ? dict.nav.circles : getBrandDisplayName(undefined, language)}</span>
              )}
            </div>

            <div className="tuc-body">
              <div className="tuc-identity">
                <div className="tuc-avatar-frame">
                  <FramedAvatar frame={user.avatarFrame}>
                    <GuestbookAvatar seed={user.id} avatarUrl={user.avatarUrl} size={40} />
                  </FramedAvatar>
                </div>
                <div className="tuc-id-text">
                  <div className="tuc-name-row">
                    <StyledUserName name={user.displayName || user.username} nameStyle={user.nameStyle} className="tuc-name" />
                    <RoleBadge role={user.role} language={language} compact />
                    {user.customSeal && user.customSealEnabled !== false && (
                      <CustomSealBadge seal={user.customSeal} tone={resolveSealTone(user.sealStyle)} compact />
                    )}
                    <EquippedMedalsRow medals={user.equippedMedals} language={language} size="xs" />
                  </div>
                  <div className="tuc-handle">
                    @{user.username}
                    {(!isStaff || user.emailVerified) && (
                      <> · {user.emailVerified ? dict.profile.emailVerifiedTag : dict.profile.emailUnverifiedTag}</>
                    )}
                  </div>
                </div>
              </div>

              {ecoCfg?.enabled !== false && (
                <div className="tuc-economy-bar">
                  <div className="tuc-economy-left">
                    <CoinBalancePill
                      balance={Number(user.coinBalance ?? 0)}
                      symbol={ecoCfg?.currencySymbol || 'SS'}
                    />
                    {user.coinLevelInfo && (
                      <CoinLevelBadge levelInfo={user.coinLevelInfo} lang={language} />
                    )}
                  </div>
                  <button
                    type="button"
                    className={`eco-btn tuc-checkin-btn${user.checkedInToday ? '' : ' eco-btn-accent'}`}
                    disabled={Boolean(user.checkedInToday) || checkingIn}
                    onClick={() => {
                      if (checkingIn || user.checkedInToday) return
                      setCheckingIn(true)
                      void performDailyCheckinApi()
                        .then((res) => {
                          const uCopy = getUtilityItemsCopy(language)
                          const baseMeta =
                            res.critAttempted && Number(res.critMultiplier || 1) >= 2
                              ? uCopy.checkinCritHitMeta(res.streakDay, Number(res.critMultiplier))
                              : res.critAttempted && res.critMissed
                                ? uCopy.checkinCritMissMeta(res.streakDay, Boolean(res.boosted))
                                : res.boosted
                                  ? `${ecoCopy.checkinStreak(res.streakDay)} · 2×`
                                  : ecoCopy.checkinStreak(res.streakDay)
                          emitRewardToast({
                            message: ecoCopy.checkinToastTitle,
                            delta: res.reward,
                            unit: formatCurrencyName(language, ecoCfg),
                            meta: res.streakFrozen ? `${baseMeta} · ${uCopy.checkinFrozenTag}` : baseMeta,
                            icon: 'coin',
                          })
                        })
                        .catch((err: unknown) => {
                          const code = err instanceof Error ? err.message : 'checkin_failed'
                          toast.error(resolveEconomyError(language, code))
                        })
                        .finally(() => setCheckingIn(false))
                    }}
                  >
                    {user.checkedInToday ? (
                      <CheckIcon size={11} />
                    ) : Number(user.checkinCritCharges || 0) > 0 ? (
                      <CritBoltIcon size={11} />
                    ) : (
                      <ShanshiCoinIcon size={11} />
                    )}
                    <span>{user.checkedInToday ? ecoCopy.checkinDone : ecoCopy.checkinShortBtn}</span>
                  </button>
                </div>
              )}

              <div className="tuc-metrics">
                {metrics.map((m, i) => (
                  <div key={i} className="tuc-metric">
                    <strong className={m.accent ? 'is-accent' : undefined}>{m.val}</strong>
                    <span>{m.label}</span>
                  </div>
                ))}
              </div>

              {joinedCircles.length > 0 && (
                <div className="tuc-circles-box">
                  <div className="tuc-section-head">
                    <span>{dict.profile.joinedCircles}</span>
                    {joinedCircles.length > 3 && (
                      <Link
                        to="/forum"
                        className="tuc-section-more"
                        onClick={() => setOpen(false)}
                      >
                        <span>+{joinedCircles.length - 3}</span>
                        <ArrowRightIcon size={11} />
                      </Link>
                    )}
                  </div>
                  <div className="tuc-circle-list">
                    {joinedCircles.slice(0, 3).map((c) => {
                      const roleText =
                        c.role === 'owner' || c.role === 'moderator'
                          ? localizeCircleRole(c.role, language)
                          : ''
                      return (
                        <Link
                          key={c.slug}
                          to={`/f/${encodeURIComponent(c.slug)}`}
                          className="tuc-circle-row"
                          onClick={() => setOpen(false)}
                        >
                          {c.avatarUrl ? (
                            <img src={c.avatarUrl} alt="" className="tuc-circle-emblem" />
                          ) : (
                            <span className="tuc-circle-emblem">
                              {(c.name || c.slug).slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <span className="tuc-circle-name">{c.name}</span>
                          <span className="tuc-circle-meta">
                            {roleText ? <span>{roleText}</span> : <span>{c.threadCount}</span>}
                            <ArrowRightIcon size={11} />
                          </span>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              )}

              {(() => {
                const showWalletShortcut = ecoCfg?.enabled !== false
                const showArcadeShortcut = showWalletShortcut && ecoCfg?.games?.enabled !== false
                const hubCopy = getShanshiHubCopy(language)
                const arcadeCopy = getShanshiArcadePageCopy(language)
                const gridCount =
                  4 + (showWalletShortcut ? 2 : 0) + (showArcadeShortcut ? 1 : 0) + (showInviteShortcut ? 1 : 0)
                const isGridOdd = gridCount % 2 === 1
                const circlesIsFull = !showInviteShortcut && isGridOdd
                const inviteIsFull = showInviteShortcut && isGridOdd
                return (
                  <div className="tuc-links">
                    <Link to={profileHref} className="tuc-link-btn" onClick={() => setOpen(false)}>
                      <span className="tuc-link-main">
                        <span className="tuc-link-ico" aria-hidden="true">
                          <IdCardIcon size={13} />
                        </span>
                        <span className="tuc-link-label">{cardI18n.openCard}</span>
                      </span>
                      <ArrowUpRightIcon size={12} />
                    </Link>
                    <Link to="/me" className="tuc-link-btn" onClick={() => setOpen(false)}>
                      <span className="tuc-link-main">
                        <span className="tuc-link-ico" aria-hidden="true">
                          <UserIcon size={13} />
                        </span>
                        <span className="tuc-link-label">{dict.nav.account}</span>
                      </span>
                      <ArrowRightIcon size={12} />
                    </Link>
                    {showWalletShortcut && (
                      <>
                        <Link to="/me?tab=wallet" className="tuc-link-btn" onClick={() => setOpen(false)}>
                          <span className="tuc-link-main">
                            <span className="tuc-link-ico" aria-hidden="true">
                              <ShanshiCoinIcon size={13} />
                            </span>
                            <span className="tuc-link-label">{ecoCopy.walletTab}</span>
                          </span>
                          <ArrowRightIcon size={12} />
                        </Link>
                        <Link to="/shanshi" className="tuc-link-btn" onClick={() => setOpen(false)}>
                          <span className="tuc-link-main">
                            <span className="tuc-link-ico" aria-hidden="true">
                              <MarketStoreIcon size={13} />
                            </span>
                            <span className="tuc-link-label">{hubCopy.hubNavLabel}</span>
                          </span>
                          <ArrowRightIcon size={12} />
                        </Link>
                        {showArcadeShortcut && (
                          <Link to="/arcade" className="tuc-link-btn" onClick={() => setOpen(false)}>
                            <span className="tuc-link-main">
                              <span className="tuc-link-ico" aria-hidden="true">
                                <ArcadeGridIcon size={13} />
                              </span>
                              <span className="tuc-link-label">{arcadeCopy.navLabel}</span>
                            </span>
                            <ArrowRightIcon size={12} />
                          </Link>
                        )}
                      </>
                    )}
                    <Link to="/notifications" className="tuc-link-btn" onClick={() => setOpen(false)}>
                      <span className="tuc-link-main">
                        <span className="tuc-link-ico" aria-hidden="true">
                          <SignalBellIcon size={13} />
                        </span>
                        <span className="tuc-link-label">{dict.nav.notifications}</span>
                      </span>
                      {unreadCount > 0 ? (
                        <span className="acc-tag is-alert">{unreadCount > 99 ? '99+' : unreadCount}</span>
                      ) : (
                        <ArrowRightIcon size={12} />
                      )}
                    </Link>
                    <Link
                      to="/forum"
                      className={`tuc-link-btn${circlesIsFull ? ' is-full' : ''}`}
                      onClick={() => setOpen(false)}
                    >
                      <span className="tuc-link-main">
                        <span className="tuc-link-ico" aria-hidden="true">
                          <CirclesQuadIcon size={13} />
                        </span>
                        <span className="tuc-link-label">{dict.nav.circles}</span>
                      </span>
                      <ArrowRightIcon size={12} />
                    </Link>
                    {showInviteShortcut && (
                      <Link
                        to="/me?tab=invites"
                        className={`tuc-link-btn${inviteIsFull ? ' is-full' : ''}`}
                        onClick={() => setOpen(false)}
                      >
                        <span className="tuc-link-main">
                          <span className="tuc-link-ico" aria-hidden="true">
                            <LinkChainIcon size={13} />
                          </span>
                          <span className="tuc-link-label">{invT.tabLabel}</span>
                        </span>
                        <ArrowRightIcon size={12} />
                      </Link>
                    )}
                    {isStaff && (
                      <a
                        href={isCommunityZone ? '/admin/#circles' : '/admin/'}
                        className="tuc-link-btn is-full"
                        onClick={() => setOpen(false)}
                      >
                        <span className="tuc-link-main">
                          <span className="tuc-link-ico" aria-hidden="true">
                            <NavDashboardIcon size={13} />
                          </span>
                          <span className="tuc-link-label">
                            {extras.adminConsole}
                            {isCommunityZone ? ` · ${dict.nav.circles}` : ''}
                          </span>
                        </span>
                        <ArrowUpRightIcon size={12} />
                      </a>
                    )}
                    <button
                      type="button"
                      className="tuc-link-btn is-danger is-full"
                      onClick={() => {
                        setOpen(false)
                        void Promise.resolve(onSignOut()).then(() => {
                          toast.success(dict.nav.signOut)
                          if (route.kind === 'notifications') {
                            navigate('/')
                          } else if (route.kind === 'account') {
                            navigate('/forum')
                          }
                        })
                      }}
                    >
                      <span className="tuc-link-main">
                        <span className="tuc-link-ico" aria-hidden="true">
                          <LogoutIcon size={13} />
                        </span>
                        <span className="tuc-link-label">{dict.nav.signOut}</span>
                      </span>
                      <CloseIcon size={12} />
                    </button>
                  </div>
                )
              })()}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
