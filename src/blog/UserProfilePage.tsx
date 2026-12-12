import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { useAuth } from '../auth/AuthContext'
import { getBrandDisplayName, getLocaleTag, type Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { getCirclesI18n, localizeCircleRole } from '../utils/i18n-circles'
import { getEconomyCopy, formatLevelTitle } from '../utils/i18n-economy'
import { localizeMedal } from '../utils/i18n-shanshi-catalog'
import {
  formatProfileSerial,
  localizeDefaultAuthorBio,
  PROFILE_TELEMETRY_I18N,
  UID_UI_I18N,
  USER_PROFILE_I18N,
  UTILITY_UI_I18N,
} from '../utils/i18n-identity'
import { Link } from '../router'
import { GuestbookAvatar } from '../guestbook/shared'
import { hydrateSwissEmojisInHtml, renderTextWithSwissEmojis } from '../guestbook/swissEmojis'
import { RoleBadge } from '../components/RoleBadge'
import { SwissPagination } from '../components/SwissPagination'
import { UidBadge } from '../components/UidBadge'
import { CoinLevelBadge, CustomSealBadge } from '../economy/CoinLevelBadge'
import { getCardThemeClass, resolveSealTone, StyledUserName } from '../economy/UserCosmetics'
import { EquippedMedalsRow, FramedAvatar, getMedalTierLabel, MedalEmblem } from '../economy/MedalBadge'
import type { PublicUserMedal } from '../economy/economyApi'
import { ShareIcon } from '../components/ShareIcon'
import { ErrorPage } from '../components/ErrorPage'
import { toast } from '../components/SwissToast'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CopyIcon,
  EssenceGemIcon,
  GlobalPinIcon,
  ReplyCornerIcon,
  ShanshiCoinIcon,
  StatusDotIcon,
} from '../components/SwissIcons'
import { getForumCopy } from '../circles/forumI18n'
import { CommentIcon, EyeIcon, HeartIcon } from './BlogIcons'
import { SiteFooter } from './SiteFooter'
import { AiEmployeeProfileView } from './AiEmployeeProfileView'
import { consumeInitialRouteData } from './api'
import { renderProfileSharePoster } from './profilePoster'
import { getAiProfileCopy } from '../utils/i18n-ai-profile'
import { getSocialQuestsCopy } from '../utils/i18n-social'
import type { SharePayload } from '../components/ShareDialog'
import { getPosterThemeSpec, usePosterAppearance } from '../utils/posterTheme'
import { getCachedProfile, loadProfileWithCache, setCachedProfile } from './UserHoverCard'
import type {
  BlogBootstrap,
  ProfileCircleItem,
  ProfileThreadItem,
  PublicProfileEconomySummary,
  UserProfilePayload,
} from './types'
import './blog.css'
import './UserCard.css'

interface UserProfilePageProps {
  mode: 'author' | 'visitor'
  handle: string
  scope?: 'visitor'
  language: Language
  bootstrap: BlogBootstrap | null
  onOpenShare: (payload: SharePayload) => void
  onRegisterRouteShare?: (payload: SharePayload | null) => void
  onCopyEmail: () => void
  onCopyWechat: () => void
}

function getCopy(lang: Language) {
  return USER_PROFILE_I18N[lang]
}

function formatWordsCompact(words: number, lang: Language): string {
  if ((lang === 'zh' || lang === 'zh-TW') && words >= 10000) {
    return `${(words / 10000).toFixed(1)}w`
  }
  if (words >= 1000) return `${(words / 1000).toFixed(1)}k`
  return String(words)
}

function fmtIsoDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return String(iso).slice(0, 10)
}

function fmtDateTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}

const EMPTY_MEMBER_BIO_I18N: Record<Language, string> = {
  zh: '这位社区成员尚未填写个人简介。',
  'zh-TW': '這位社群成員尚未填寫個人簡介。',
  en: 'This community member has not written a bio yet.',
  ja: 'このメンバーはまだ自己紹介を記入していません。',
  ko: '이 커뮤니티 회원은 아직 자기소개를 작성하지 않았습니다.',
  ru: 'Этот участник сообщества ещё не заполнил описание профиля.',
  fr: 'Ce membre n’a pas encore rédigé de présentation.',
  de: 'Dieses Mitglied hat noch keine Kurzbeschreibung hinterlegt.',
  es: 'Este miembro aún no ha escrito una biografía.',
  pt: 'Este membro ainda não escreveu uma biografia.',
}

const EDIT_BIO_CTA_I18N: Record<Language, string> = {
  zh: '完善简介',
  'zh-TW': '完善簡介',
  en: 'Add bio',
  ja: 'プロフィールを編集',
  ko: '소개 작성',
  ru: 'Заполнить',
  fr: 'Compléter',
  de: 'Profil ergänzen',
  es: 'Editar bio',
  pt: 'Editar bio',
}

function ProfileTierStrip({
  economy,
  language,
}: {
  economy: PublicProfileEconomySummary
  language: Language
}) {
  const tele = PROFILE_TELEMETRY_I18N[language] || PROFILE_TELEMETRY_I18N.en
  const nextTitle = economy.next ? formatLevelTitle(language, economy.next) : ''
  const footText = economy.isMaxLevel
    ? tele.tierMaxLevel(economy.maxLevel)
    : economy.next
      ? economy.earnedNeededForNext <= 0
        ? tele.tierReadyNext(economy.next.level, nextTitle)
        : tele.tierNextNeed(
            economy.next.level,
            nextTitle,
            economy.earnedNeededForNext.toLocaleString(),
            economy.currencySymbol,
          )
      : tele.tierMaxLevel(economy.maxLevel)

  return (
    <div className="up-eco-tier-bar">
      <div className="up-eco-tier-head">
        <span className="up-eco-tier-label">
          <i aria-hidden="true" />
          <span>{tele.tierHeading}</span>
        </span>
        <span className="up-eco-earned-pill" title={tele.tierEarnedLabel}>
          <ShanshiCoinIcon size={11} />
          <strong>{economy.earnedTotal.toLocaleString()}</strong>
          <span className="up-eco-earned-sym">{economy.currencySymbol}</span>
        </span>
      </div>
      <div className="up-eco-meter-track" aria-hidden="true">
        <div
          className="up-eco-meter-fill"
          style={{ width: `${Math.max(0, Math.min(100, economy.progressPct))}%` }}
        />
      </div>
      <div className="up-eco-tier-foot">
        <span className="up-eco-tier-note">{footText}</span>
        <span className="up-eco-tier-pct">{economy.progressPct}%</span>
      </div>
    </div>
  )
}

function ProfileTelemetryCell({
  label,
  value,
  denom,
  sub,
  accent = false,
  onClick,
  ariaLabel,
}: {
  label: string
  value: string | number
  denom?: string | number
  sub?: string
  accent?: boolean
  onClick?: () => void
  ariaLabel?: string
}) {
  const content = (
    <>
      <span className="up-stat-label-row">
        <span className="up-stat-label">{label}</span>
        {onClick && <ArrowUpRightIcon size={10} className="up-stat-jump-ico" />}
      </span>
      <span className="up-stat-val-line">
        <strong className={`up-stat-val${accent ? ' is-accent' : ''}`}>{value}</strong>
        {denom !== undefined && <span className="up-stat-denom">/{denom}</span>}
      </span>
      {sub && <span className="up-stat-sub">{sub}</span>}
    </>
  )

  if (onClick) {
    return (
      <button
        type="button"
        className="up-stat-cell is-interactive"
        onClick={onClick}
        aria-label={ariaLabel || label}
      >
        {content}
      </button>
    )
  }

  return <div className="up-stat-cell">{content}</div>
}

function ProfileMedalsShowcase({
  medals,
  language,
  page,
  onPageChange,
  sectionRef,
}: {
  medals: PublicUserMedal[]
  language: Language
  page: number
  onPageChange: (next: number) => void
  sectionRef: React.RefObject<HTMLElement>
}) {
  if (!medals.length) return null
  const ecoCopy = getEconomyCopy(language)
  const PROFILE_MEDALS_PAGE_SIZE = 12
  const safePage = Math.max(1, Math.min(page, Math.max(1, Math.ceil(medals.length / PROFILE_MEDALS_PAGE_SIZE))))
  const paged = medals.slice((safePage - 1) * PROFILE_MEDALS_PAGE_SIZE, safePage * PROFILE_MEDALS_PAGE_SIZE)

  return (
    <section id="up-medals" ref={sectionRef} className="eco-panel up-medals-section">
      <div className="eco-panel-head" style={{ marginBottom: 10 }}>
        <div>
          <h3 className="eco-sub-title">{ecoCopy.profileMedalsHeading(medals.length)}</h3>
        </div>
        <Link to="/shanshi?tab=medals" className="eco-btn eco-btn-sm">
          <span>{ecoCopy.profileMedalsLink}</span>
          <ArrowUpRightIcon size={11} />
        </Link>
      </div>
      <div className="eco-profile-medals-grid">
        {paged.map(m => {
          const loc = localizeMedal(language, m)
          const label = loc.name
          const desc = loc.desc
          const tipSub = m.note ? `${desc}${desc ? ' · ' : ''}${m.note}` : desc
          const hasTip = Boolean(tipSub)
          return (
            <div
              key={m.key}
              className={`eco-profile-medal-item${m.equipped ? ' is-equipped' : ''}`}
              data-sw-tip={hasTip ? label : undefined}
              data-sw-tip-code={hasTip ? m.code : undefined}
              data-sw-tip-badge={hasTip ? getMedalTierLabel(m.tier, language) : undefined}
              data-sw-tip-sub={tipSub || undefined}
              data-sw-tip-tone={hasTip ? m.tier : undefined}
              data-sw-tip-tap={hasTip ? '1' : undefined}
            >
              <MedalEmblem medalKey={m.key} iconKey={m.iconKey} chassis={m.chassis} tier={m.tier} size={38} />
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: '0.84rem', color: 'var(--ink)' }}>
                  {label}
                </strong>
                <span className="eco-num eco-muted-line" style={{ fontSize: '0.7rem' }}>
                  {m.code} · {m.acquiredAt.slice(0, 10)}
                </span>
              </div>
            </div>
          )
        })}
      </div>
      <SwissPagination
        page={safePage}
        pageSize={PROFILE_MEDALS_PAGE_SIZE}
        totalItems={medals.length}
        onPageChange={onPageChange}
        language={language}
        scrollTargetRef={sectionRef}
      />
    </section>
  )
}

function ProfileCirclesList({
  circles,
  language,
}: {
  circles: ProfileCircleItem[]
  language: Language
}) {
  const circlesDict = getCirclesI18n(language)
  const fT = getForumCopy(language)
  if (circles.length === 0) {
    return (
      <div className="bl-empty">
        <p>{fT.myForumEmpty}</p>
      </div>
    )
  }
  return (
    <div className="up-circle-grid">
      {circles.map((c) => {
        const isModRole = c.role === 'owner' || c.role === 'moderator'
        return (
          <article key={c.slug} className="up-circle-card">
            <div className="bl-post-meta up-circle-meta">
              <span
                className="up-board-dot"
                style={c.accentColor ? { backgroundColor: c.accentColor } : undefined}
                aria-hidden="true"
              />
              <Link className="bl-badge is-compact up-board-slug-badge" to={`/f/${encodeURIComponent(c.slug)}`}>
                /f/{c.slug}
              </Link>
              {isModRole && (
                <RoleBadge
                  role={c.role === 'owner' ? 'owner' : 'circle_mod'}
                  language={language}
                  label={localizeCircleRole(c.role, language)}
                  compact
                />
              )}
            </div>
            <h3 className="up-circle-title">
              <Link to={`/f/${encodeURIComponent(c.slug)}`}>{c.name}</Link>
            </h3>
            {c.tagline && <p className="up-circle-tagline">{c.tagline}</p>}
            <div className="up-board-foot">
              <span className="up-board-stat">{circlesDict.directory.threadCount(c.threadCount ?? 0)}</span>
              <span className="up-board-sep" aria-hidden="true">·</span>
              <span className="up-board-stat">{fT.watchersCount(c.watcherCount ?? c.memberCount ?? 0)}</span>
              <Link to={`/f/${encodeURIComponent(c.slug)}`} className="up-board-enter" aria-label={c.name}>
                <ArrowUpRightIcon size={12} />
              </Link>
            </div>
          </article>
        )
      })}
    </div>
  )
}

function ProfileThreadsList({
  threads,
  language,
}: {
  threads: ProfileThreadItem[]
  language: Language
}) {
  const circlesDict = getCirclesI18n(language)
  const fT = getForumCopy(language)
  if (threads.length === 0) {
    return (
      <div className="bl-empty">
        <p>{circlesDict.circle.emptyThreads}</p>
      </div>
    )
  }
  return (
    <div className="up-thread-list">
      {threads.map((th) => (
        <article key={th.id} className="up-thread-row">
          <div className="up-thread-head">
            <div className="bl-post-meta up-thread-badges">
              <Link className="up-board-pill" to={`/f/${encodeURIComponent(th.circleSlug)}`}>
                <span
                  className="up-board-dot"
                  style={th.circleAccentColor ? { backgroundColor: th.circleAccentColor } : undefined}
                  aria-hidden="true"
                />
                <span>{th.circleName}</span>
              </Link>
              {th.globalPinned && (
                <span className="bl-badge is-compact bl-badge-accent">
                  <GlobalPinIcon size={10} />
                  <span>{fT.badgeGlobalPin}</span>
                </span>
              )}
              {th.pinned && !th.globalPinned && (
                <span className="bl-badge is-compact bl-badge-accent">{fT.badgePin}</span>
              )}
              {th.isEssence && (
                <span className="bl-badge is-compact up-badge-essence">
                  <EssenceGemIcon size={10} />
                  <span>{fT.badgeEssence}</span>
                </span>
              )}
              <span className="bl-badge is-compact">{circlesDict.thread.kinds[th.kind] || th.kind}</span>
            </div>
            <div className="up-thread-metrics">
              <span className="bl-metric">
                <CommentIcon size={12} /> {th.replyCount}
              </span>
              {typeof th.viewCount === 'number' && (
                <span className="bl-metric">
                  <EyeIcon size={12} /> {th.viewCount}
                </span>
              )}
              <time dateTime={th.createdAt}>{fmtIsoDate(th.createdAt)}</time>
            </div>
          </div>
          <h3 className="up-thread-title">
            <Link to={`/t/${encodeURIComponent(th.id)}`}>{th.title}</Link>
          </h3>
          {Array.isArray(th.tags) && th.tags.length > 0 && (
            <div className="up-thread-tags">
              {th.tags.slice(0, 5).map(tg => (
                <Link key={tg} className="bl-tag-chip" to={`/forum/tag/${encodeURIComponent(tg.toLowerCase())}`}>
                  #{tg}
                </Link>
              ))}
            </div>
          )}
        </article>
      ))}
    </div>
  )
}

export function UserProfilePage({
  mode,
  handle,
  scope,
  language,
  bootstrap,
  onOpenShare,
  onRegisterRouteShare,
  onCopyEmail,
  onCopyWechat,
}: UserProfilePageProps) {
  const { user: currentUser, openAuthModal } = useAuth()
  const socialCopy = getSocialQuestsCopy(language)
  const copy = getCopy(language)
  const tele = PROFILE_TELEMETRY_I18N[language] || PROFILE_TELEMETRY_I18N.en
  const uidCopy = UID_UI_I18N[language] || UID_UI_I18N.en
  const circlesDict = getCirclesI18n(language)
  const b = BLOG_I18N[language]
  const locale = getLocaleTag(language)
  const { skin: posterSkin, theme: posterTheme } = usePosterAppearance()

  const routePath =
    mode === 'author' ? `/authors/${encodeURIComponent(handle)}` : `/u/${encodeURIComponent(handle)}`

  const [profile, setProfile] = useState<UserProfilePayload | null>(() => {
    if (!scope) {
      const ssr = consumeInitialRouteData(routePath) || consumeInitialRouteData(`/${mode === 'author' ? 'authors' : 'u'}/${handle}`)
      if (ssr?.userProfile) {
        setCachedProfile(mode, handle, ssr.userProfile, scope)
        return ssr.userProfile
      }
    }
    return getCachedProfile(mode, handle, scope)
  })
  const [loading, setLoading] = useState(!profile)
  const [notFound, setNotFound] = useState(false)
  const [followState, setFollowState] = useState<{
    followerCount: number
    followingCount: number
    isFollowing: boolean
  } | null>(null)
  const [followBusy, setFollowBusy] = useState(false)

  const targetFollowUsername =
    profile?.kind === 'author'
      ? profile.author.username
      : profile?.kind === 'member'
        ? profile.member.username
        : ''
  const targetFollowUserId =
    profile?.kind === 'author'
      ? profile.author.id
      : profile?.kind === 'member'
        ? profile.member.id
        : ''

  useEffect(() => {
    if (!targetFollowUsername) {
      setFollowState(null)
      return
    }
    const ac = new AbortController()
    fetch(`/api/users/${encodeURIComponent(targetFollowUsername)}/follow-status`, {
      credentials: 'same-origin',
      signal: ac.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (ac.signal.aborted || !res) return
        setFollowState({
          followerCount: Number(res.followerCount || 0),
          followingCount: Number(res.followingCount || 0),
          isFollowing: Boolean(res.isFollowing),
        })
      })
      .catch(() => {})
    return () => ac.abort()
  }, [targetFollowUsername, currentUser?.id])

  const handleToggleFollow = async (targetDisplayName: string) => {
    if (!targetFollowUsername || followBusy) return
    if (!currentUser) {
      openAuthModal('login')
      return
    }
    setFollowBusy(true)
    const currentlyFollowing = Boolean(followState?.isFollowing)
    try {
      const r = await fetch(`/api/users/${encodeURIComponent(targetFollowUsername)}/follow`, {
        method: currentlyFollowing ? 'DELETE' : 'POST',
        credentials: 'same-origin',
      })
      const json = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(json?.error || 'follow_failed')
      setFollowState({
        followerCount: Number(json.followerCount || 0),
        followingCount: Number(json.followingCount || 0),
        isFollowing: Boolean(json.isFollowing),
      })
      toast.success(
        json.isFollowing
          ? socialCopy.followedToast(targetDisplayName)
          : socialCopy.unfollowedToast(targetDisplayName),
        2200,
        'creator-follow',
      )
    } catch {
      toast.error(circlesDict.auth.errors.generic)
    } finally {
      setFollowBusy(false)
    }
  }
  const [authorTab, setAuthorTab] = useState<'posts' | 'threads' | 'replies' | 'circles'>('posts')
  const [memberTab, setMemberTab] = useState<'threads' | 'replies' | 'circles' | 'comments'>('threads')
  const [visitorTab, setVisitorTab] = useState<'all' | 'comment' | 'guestbook'>('all')
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [sharePosterUrl, setSharePosterUrl] = useState<string>('/og/profile.png')
  const [profileMedalPage, setProfileMedalPage] = useState(1)
  const profileMedalsRef = useRef<HTMLElement | null>(null)
  const ledgerRef = useRef<HTMLElement | null>(null)

  const scrollToSection = (ref: React.RefObject<HTMLElement>) => {
    window.requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  useEffect(() => {
    setProfileMedalPage(1)
    setAuthorTab('posts')
    setMemberTab('circles')
    setVisitorTab('all')
    setSharePosterUrl('/og/profile.png')
    const cached = getCachedProfile(mode, handle, scope)
    if (cached) {
      setProfile(cached)
      setNotFound(false)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setNotFound(false)
    loadProfileWithCache(mode, handle, scope)
      .then(res => {
        if (!cancelled) setProfile(res)
      })
      .catch(() => {
        if (!cancelled) setNotFound(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [mode, handle, scope])

  useEffect(() => {
    const siteName = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    if (notFound) {
      document.title = `404 · ${siteName}`
      onRegisterRouteShare?.(null)
      return
    }
    if (!profile) {
      onRegisterRouteShare?.(null)
      return
    }
    const aiCopy = getAiProfileCopy(language)
    const disp =
      profile.kind === 'ai'
        ? profile.ai.displayName
        : profile.kind === 'author'
          ? profile.author.displayName
          : profile.kind === 'member'
            ? profile.member.displayName
            : profile.visitor.displayName
    const shareTitle = profile.kind === 'ai' ? aiCopy.shareTitle(disp) : copy.shareTitle(disp)
    const shareDesc =
      profile.kind === 'ai'
        ? profile.ai.bio || aiCopy.shareDesc(disp, siteName)
        : profile.kind === 'author'
          ? localizeDefaultAuthorBio(profile.author.bio, language) || copy.authorShareDesc(disp, siteName)
          : profile.kind === 'member'
            ? profile.member.bio || copy.visitorShareDesc(disp, siteName)
            : copy.visitorShareDesc(disp, siteName)
    document.title = `${shareTitle} · ${siteName}`
    const fullUrl = `${window.location.origin}${profile.profileUrl}`

    let cancelled = false
    const spec = getPosterThemeSpec(posterSkin, posterTheme)
    const renderPoster = (app: { skin: typeof posterSkin; theme: typeof posterTheme }) =>
      renderProfileSharePoster({
        profile,
        siteTitle: siteName,
        origin: window.location.origin,
        language,
        skin: app.skin,
        theme: app.theme,
      })

    void QRCode.toDataURL(fullUrl, {
      width: 180,
      margin: 0,
      color: { dark: spec.qrDark, light: spec.qrLight },
    })
      .then(async qr => {
        if (cancelled) return
        setQrDataUrl(qr)
        const poster = await renderProfileSharePoster({
          profile,
          qrDataUrl: qr,
          siteTitle: siteName,
          origin: window.location.origin,
          language,
          skin: posterSkin,
          theme: posterTheme,
        })
        if (cancelled) return
        setSharePosterUrl(poster)
        onRegisterRouteShare?.({
          url: fullUrl,
          title: shareTitle,
          description: shareDesc,
          coverUrl: poster,
          variant: 'profile',
          renderPoster,
        })
      })
      .catch(() => {})

    return () => {
      cancelled = true
      onRegisterRouteShare?.(null)
    }
  }, [profile, notFound, bootstrap?.settings.siteTitle, language, posterSkin, posterTheme, onRegisterRouteShare])

  const copyCardLink = () => {
    const url = `${window.location.origin}${profile?.profileUrl || routePath}`
    void navigator.clipboard.writeText(url).then(() => {
      toast.success(copy.copiedUrl, 2200)
    })
  }

  const openProfileShare = () => {
    if (!profile) return
    const siteName = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    const aiCopy = getAiProfileCopy(language)
    const disp =
      profile.kind === 'ai'
        ? profile.ai.displayName
        : profile.kind === 'author'
          ? profile.author.displayName
          : profile.kind === 'member'
            ? profile.member.displayName
            : profile.visitor.displayName
    onOpenShare({
      url: `${window.location.origin}${profile.profileUrl}`,
      title: profile.kind === 'ai' ? aiCopy.shareTitle(disp) : copy.shareTitle(disp),
      description:
        profile.kind === 'ai'
          ? profile.ai.bio || aiCopy.shareDesc(disp, siteName)
          : profile.kind === 'author'
            ? localizeDefaultAuthorBio(profile.author.bio, language) || copy.authorShareDesc(disp, siteName)
            : profile.kind === 'member'
              ? profile.member.bio || copy.visitorShareDesc(disp, siteName)
              : copy.visitorShareDesc(disp, siteName),
      coverUrl: sharePosterUrl || '/og/profile.png',
      variant: 'profile',
      renderPoster: app =>
        renderProfileSharePoster({
          profile,
          siteTitle: siteName,
          origin: window.location.origin,
          language,
          skin: app.skin,
          theme: app.theme,
        }),
    })
  }

  return (
    <main className="bl-page">
      <div className="bl-container">
        <div className="up-topbar">
          <div className="up-topbar-left">
            <Link className="up-back-link" to="/">
              <ArrowLeftIcon size={12} />
              <span>{copy.backHome}</span>
            </Link>
          </div>

          {profile && (
            <div className="up-action-seg" role="group" aria-label={copy.shareCard}>
              <button
                type="button"
                className="up-seg-btn"
                onClick={copyCardLink}
              >
                <CopyIcon size={12} />
                <span>{copy.copyUrl}</span>
              </button>
              <button
                type="button"
                className="up-seg-btn is-share"
                onClick={openProfileShare}
              >
                <ShareIcon size={12} />
                <span>{copy.shareCard}</span>
              </button>
            </div>
          )}
        </div>

        <div className="up-wrap">

          {loading && !profile ? (
            <div className="bl-skeleton-row">
              <div className="bl-skel-bar" style={{ width: '35%' }} />
              <div className="bl-skel-bar" style={{ width: '75%' }} />
              <div className="bl-skel-bar" style={{ width: '55%' }} />
            </div>
          ) : notFound || !profile ? (
            <ErrorPage
              code={404}
              language={language}
              siteTitle={bootstrap?.settings.siteTitle}
              titleOverride={copy.notFoundTitle}
              descOverride={copy.notFoundSub}
              requestPath={mode === 'author' ? `/authors/${handle}` : `/u/${handle}`}
            />
          ) : profile.kind === 'ai' ? (
            <AiEmployeeProfileView
              profile={profile}
              qrDataUrl={qrDataUrl}
              language={language}
            />
          ) : profile.kind === 'author' ? (
            <>
              {/* ── Author Swiss Digital Identity Pass ── */}
              <section
                className={`up-pass${getCardThemeClass(profile.author.cardTheme) ? ` ${getCardThemeClass(profile.author.cardTheme)}` : ''}`}
                aria-label={copy.shareTitle(profile.author.displayName)}
              >
                <div className="up-pass-main">
                  <div className="up-pass-serial-bar">
                    <span className="up-serial-left">
                      <i aria-hidden="true" />
                      <span>{copy.protocol}</span>
                      <span>·</span>
                      <span>{formatProfileSerial(profile.serial, language)}</span>
                    </span>
                    <span className="up-status-stamp is-staff">
                      <StatusDotIcon size={7} /> <span>{copy.verifiedStaff}</span>
                    </span>
                  </div>

                  <div className="up-hero-lockup">
                    <div className="up-avatar-box">
                      <FramedAvatar frame={profile.author.avatarFrame}>
                        <GuestbookAvatar
                          seed={profile.author.id}
                          avatarUrl={profile.author.avatarUrl}
                          size={68}
                        />
                      </FramedAvatar>
                    </div>
                    <div className="up-hero-titles">
                      <div className="up-hero-name-row">
                        <StyledUserName
                          name={profile.author.displayName}
                          nameStyle={profile.author.nameStyle}
                          as="h1"
                          className="up-hero-name"
                        />
                        <div className="up-hero-badges">
                          <RoleBadge role={profile.author.role} language={language} />
                          {profile.author.uid ? (
                            <UidBadge
                              uid={profile.author.uid}
                              isVanity={profile.author.isVanityUid}
                              label={profile.author.uidLabel}
                              language={language}
                              copyable
                            />
                          ) : null}
                          {profile.author.coinLevelInfo && (
                            <CoinLevelBadge levelInfo={profile.author.coinLevelInfo} lang={language} />
                          )}
                          {profile.author.customSeal && (
                            <CustomSealBadge
                              seal={profile.author.customSeal}
                              tone={resolveSealTone(profile.author.sealStyle)}
                            />
                          )}
                          {profile.author.equippedMedals && profile.author.equippedMedals.length > 0 && (
                            <EquippedMedalsRow medals={profile.author.equippedMedals} language={language} size="sm" />
                          )}
                        </div>
                      </div>
                      <div className="up-hero-handle">
                        <span className="up-hero-username">@{profile.author.username}</span>
                        <span className="up-hero-sep" aria-hidden="true">·</span>
                        <span>
                          {copy.joinedAt} {fmtIsoDate(profile.author.joinedAt)}
                        </span>
                      </div>
                      {followState && (
                        <div className="up-follow-row">
                          <span className="up-follow-stat">{socialCopy.followersCount(followState.followerCount)}</span>
                          <span className="up-hero-sep" aria-hidden="true">·</span>
                          <span className="up-follow-stat">{socialCopy.followingCount(followState.followingCount)}</span>
                          {currentUser?.id !== targetFollowUserId && (
                            <button
                              type="button"
                              className={`up-follow-btn${followState.isFollowing ? ' is-following' : ' is-primary'}`}
                              disabled={followBusy}
                              onClick={() => void handleToggleFollow(profile.author.displayName)}
                            >
                              {followState.isFollowing ? socialCopy.followingBtn : socialCopy.followBtn}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {profile.author.bio && (
                    <p className="up-pass-bio">
                      {localizeDefaultAuthorBio(profile.author.bio, language)}
                    </p>
                  )}

                  {(profile.topCategories.length > 0 || profile.topTags.length > 0) && (
                    <div className="up-pass-tags">
                      {profile.topCategories.map(cat => (
                        <Link
                          key={cat.id}
                          className="bl-badge"
                          to={`/categories/${encodeURIComponent(cat.slug)}`}
                        >
                          {cat.name} · {cat.count}
                        </Link>
                      ))}
                      {profile.topTags.slice(0, 6).map(tag => (
                        <Link
                          key={tag.id}
                          className="bl-tag-chip"
                          to={`/tags/${encodeURIComponent(tag.slug)}`}
                        >
                          #{tag.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div className="up-pass-side">
                  {profile.economy?.enabled && (
                    <ProfileTierStrip economy={profile.economy} language={language} />
                  )}

                  {(() => {
                    const eco = profile.economy
                    const authorCircles = profile.joinedCircles || []
                    const authorThreads = profile.threads || []
                    const circleCount = profile.stats.circleCount ?? authorCircles.length
                    const circleThreadCount = profile.stats.circleThreadCount ?? authorThreads.length
                    const circleReplyCount = profile.stats.circleReplyCount ?? 0
                    const totalRepliesCount = profile.stats.replyCount + circleReplyCount
                    const medalCount = eco?.medalCount ?? (profile.medals?.length || 0)
                    const totalMedals = eco?.totalMedals ?? Math.max(medalCount, 127)
                    const equippedCount = profile.author.equippedMedals?.length || 0
                    return (
                      <div className="up-stat-grid is-six">
                        <ProfileTelemetryCell
                          label={tele.statArticles}
                          value={profile.stats.postCount}
                          sub={tele.subWords(formatWordsCompact(profile.stats.totalWords, language))}
                          accent
                          onClick={() => {
                            setAuthorTab('posts')
                            scrollToSection(ledgerRef)
                          }}
                          ariaLabel={tele.jumpSectionAria(tele.statArticles)}
                        />
                        <ProfileTelemetryCell
                          label={tele.statViews}
                          value={profile.stats.totalViews.toLocaleString()}
                          sub={tele.subLikes(profile.stats.totalLikes.toLocaleString())}
                        />
                        <ProfileTelemetryCell
                          label={tele.statCircles}
                          value={circleCount}
                          sub={tele.subThreads(circleThreadCount)}
                          onClick={() => {
                            setAuthorTab(circleCount === 0 && circleThreadCount > 0 ? 'threads' : 'circles')
                            scrollToSection(ledgerRef)
                          }}
                          ariaLabel={tele.jumpSectionAria(tele.statCircles)}
                        />
                        <ProfileTelemetryCell
                          label={tele.statReplies}
                          value={totalRepliesCount.toLocaleString()}
                          sub={
                            circleReplyCount > 0
                              ? tele.subCircleReplies(circleReplyCount)
                              : tele.subArticleReplies(profile.stats.replyCount)
                          }
                          onClick={() => {
                            setAuthorTab('replies')
                            scrollToSection(ledgerRef)
                          }}
                          ariaLabel={tele.jumpSectionAria(tele.statReplies)}
                        />
                        <ProfileTelemetryCell
                          label={tele.statMedals}
                          value={medalCount}
                          denom={totalMedals}
                          sub={equippedCount > 0 ? tele.subEquipped(equippedCount) : tele.subCollected}
                          onClick={medalCount > 0 ? () => scrollToSection(profileMedalsRef) : undefined}
                          ariaLabel={tele.jumpMedalsAria}
                        />
                        {eco?.arcadeEnabled ? (
                          <ProfileTelemetryCell
                            label={tele.statArcade}
                            value={eco.arcadePlays}
                            sub={eco.arcadePlays > 0 ? tele.subArcadeWins(eco.arcadeWins) : tele.subArcadeIdle}
                          />
                        ) : eco?.enabled ? (
                          <ProfileTelemetryCell
                            label={tele.statCheckins}
                            value={eco.checkinDays}
                            sub={tele.subMaxStreak(eco.maxStreak)}
                          />
                        ) : (
                          <ProfileTelemetryCell
                            label={tele.statLikes}
                            value={profile.stats.totalLikes.toLocaleString()}
                            sub={tele.subWords(formatWordsCompact(profile.stats.totalWords, language))}
                          />
                        )}
                      </div>
                    )
                  })()}

                  <div className="up-qr-strip">
                    <div className="up-qr-box">
                      {qrDataUrl && <img src={qrDataUrl} alt="Digital pass QR code" />}
                    </div>
                    <div className="up-qr-meta">
                      <span className="up-qr-title">{copy.qrTitle}</span>
                      <span className="up-qr-uri">{typeof window !== 'undefined' ? window.location.host : 'shanse'}{profile.profileUrl}</span>
                      {profile.author.uid ? (
                        <button
                          type="button"
                          className="up-qr-uid-link"
                          onClick={() => {
                            const direct = `${window.location.origin}/u/${profile.author.uid}`
                            void navigator.clipboard
                              .writeText(direct)
                              .then(() => toast.success(uidCopy.shortUrlCopied, 2200))
                          }}
                        >
                          <span>{uidCopy.shortUrlLabel}:</span>
                          <strong>{typeof window !== 'undefined' ? window.location.host : 'shanse'}/u/{profile.author.uid}</strong>
                        </button>
                      ) : null}
                      <span className="up-qr-sub">{copy.qrSub}</span>
                    </div>
                  </div>
                </div>
              </section>

              {profile.medals && profile.medals.length > 0 && (
                <ProfileMedalsShowcase
                  medals={profile.medals}
                  language={language}
                  page={profileMedalPage}
                  onPageChange={setProfileMedalPage}
                  sectionRef={profileMedalsRef}
                />
              )}

              {/* ── Author Works, Circles, Threads & Replies Ledger ── */}
              <section id="up-ledger" ref={ledgerRef} className="up-ledger-section">
                <div className="up-tabs-bar">
                  <div className="bl-section-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authorTab === 'posts'}
                      className={`bl-section-tab${authorTab === 'posts' ? ' is-active' : ''}`}
                      onClick={() => setAuthorTab('posts')}
                    >
                      {copy.tabArticles(profile.posts.length)}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authorTab === 'threads'}
                      className={`bl-section-tab${authorTab === 'threads' ? ' is-active' : ''}`}
                      onClick={() => setAuthorTab('threads')}
                    >
                      {tele.tabThreads(profile.threads?.length ?? 0)}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authorTab === 'replies'}
                      className={`bl-section-tab${authorTab === 'replies' ? ' is-active' : ''}`}
                      onClick={() => setAuthorTab('replies')}
                    >
                      {tele.tabReplies(profile.stats.replyCount + (profile.stats.circleReplyCount ?? 0))}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authorTab === 'circles'}
                      className={`bl-section-tab${authorTab === 'circles' ? ' is-active' : ''}`}
                      onClick={() => setAuthorTab('circles')}
                    >
                      {tele.tabCircles(profile.joinedCircles?.length ?? 0)}
                    </button>
                  </div>
                </div>

                {authorTab === 'posts' ? (
                  profile.posts.length === 0 ? (
                    <div className="bl-empty">
                      <p>{copy.emptyPosts}</p>
                    </div>
                  ) : (
                    <div>
                      {profile.posts.map((post, idx) => (
                        <article
                          key={post.id}
                          className={`bl-post-card${post.coverUrl ? ' has-cover' : ''}`}
                        >
                          <div>
                            <div className="bl-post-meta">
                              <span className="bl-post-serial">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              {post.pinned && (
                                <span className="bl-badge bl-badge-accent">{b.home.pinned}</span>
                              )}
                              {post.category && (
                                <Link
                                  className="bl-badge"
                                  to={`/categories/${encodeURIComponent(post.category.slug)}`}
                                >
                                  {post.category.name}
                                </Link>
                              )}
                              <time dateTime={post.publishedAt || post.createdAt}>
                                {fmtIsoDate(post.publishedAt || post.createdAt)}
                              </time>
                              <span className="bl-post-meta-read">· {b.home.minRead(post.readingMinutes)}</span>
                            </div>

                            <h2 className="bl-post-title">
                              <Link to={`/posts/${encodeURIComponent(post.slug)}`}>
                                {post.title}
                              </Link>
                            </h2>

                            {(post.protected || post.excerpt) && (
                              <p className="bl-post-excerpt">
                                {post.protected
                                  ? UTILITY_UI_I18N[language].lockedExcerpt(post.passwordHint)
                                  : post.excerpt}
                              </p>
                            )}

                            <div className="bl-post-foot">
                              <div className="bl-tag-row">
                                {post.tags.slice(0, 4).map(tag => (
                                  <Link
                                    key={tag.id}
                                    className="bl-tag-chip"
                                    to={`/tags/${encodeURIComponent(tag.slug)}`}
                                  >
                                    #{tag.name}
                                  </Link>
                                ))}
                              </div>
                              <div className="bl-post-metrics">
                                <span className="bl-metric">
                                  <EyeIcon /> {post.viewCount}
                                </span>
                                <span className="bl-metric">
                                  <HeartIcon /> {post.likeCount}
                                </span>
                                <span className="bl-metric">
                                  <CommentIcon /> {post.commentCount}
                                </span>
                              </div>
                            </div>
                          </div>

                          {post.coverUrl && (
                            <Link
                              className="bl-post-cover-link"
                              to={`/posts/${encodeURIComponent(post.slug)}`}
                            >
                              <img
                                src={post.coverUrl}
                                alt={post.title}
                                loading="lazy"
                                decoding="async"
                              />
                            </Link>
                          )}
                        </article>
                      ))}
                    </div>
                  )
                ) : authorTab === 'circles' ? (
                  <ProfileCirclesList circles={profile.joinedCircles || []} language={language} />
                ) : authorTab === 'threads' ? (
                  <ProfileThreadsList threads={profile.threads || []} language={language} />
                ) : (() => {
                  const combinedReplies = [
                    ...profile.recentReplies.map(r => ({
                      kind: 'blog' as const,
                      id: r.id,
                      bodyHtml: r.bodyHtml,
                      replyToName: r.replyToName,
                      createdAt: r.createdAt,
                      postSlug: r.postSlug,
                      postTitle: r.postTitle,
                    })),
                    ...(profile.circleReplies || []).map(r => ({
                      kind: 'circle' as const,
                      id: r.id,
                      floorNum: r.floorNum || 0,
                      bodyHtml: r.bodyHtml,
                      createdAt: r.createdAt,
                      threadId: r.threadId,
                      threadTitle: r.threadTitle,
                      circleSlug: r.circleSlug,
                      circleName: r.circleName,
                      circleAccentColor: r.circleAccentColor || '',
                    })),
                  ].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))

                  if (combinedReplies.length === 0) {
                    return (
                      <div className="bl-empty">
                        <p>{copy.emptyTraces}</p>
                      </div>
                    )
                  }
                  return (
                    <div className="up-trace-list">
                      {combinedReplies.map((rep, idx) => (
                        <article key={`${rep.kind}-${rep.id}`} className="up-trace-item">
                          <div className="up-trace-head">
                            <span className="bl-post-serial">{String(idx + 1).padStart(2, '0')}</span>
                            {rep.kind === 'blog' ? (
                              <span className="bl-badge is-compact bl-badge-accent">
                                {copy.kindOfficialReply}
                              </span>
                            ) : (
                              <>
                                <span className="bl-badge is-compact">{tele.kindCircleReply}</span>
                                <Link
                                  className="up-board-pill"
                                  to={`/f/${encodeURIComponent(rep.circleSlug)}`}
                                >
                                  <span
                                    className="up-board-dot"
                                    style={rep.circleAccentColor ? { backgroundColor: rep.circleAccentColor } : undefined}
                                    aria-hidden="true"
                                  />
                                  <span>{rep.circleName}</span>
                                </Link>
                                {rep.floorNum > 0 && (
                                  <span className="bl-badge is-compact">#{rep.floorNum}</span>
                                )}
                              </>
                            )}
                            {rep.kind === 'blog' && rep.replyToName && (
                              <span className="up-trace-reply-to">
                                <ArrowRightIcon size={10} />
                                <span>@{rep.replyToName}</span>
                              </span>
                            )}
                            <time dateTime={rep.createdAt}>{fmtDateTime(rep.createdAt, locale)}</time>
                          </div>
                          <div
                            className={`up-trace-body md-prose md-prose-comment${rep.kind === 'blog' ? ' is-accent' : ''}`}
                            dangerouslySetInnerHTML={{
                              __html: hydrateSwissEmojisInHtml(rep.bodyHtml, language),
                            }}
                          />
                          <div className="up-trace-foot">
                            {rep.kind === 'blog' ? (
                              <Link
                                className="up-trace-link"
                                to={`/posts/${encodeURIComponent(rep.postSlug)}#comment-${rep.id}`}
                              >
                                <ReplyCornerIcon size={11} className="up-trace-link-ico" />
                                <span className="up-trace-link-text">
                                  {copy.inArticle}《{rep.postTitle}》
                                </span>
                                <span className="up-trace-link-cta">
                                  <span>{copy.viewContext}</span>
                                  <ArrowRightIcon size={11} />
                                </span>
                              </Link>
                            ) : (
                              <Link
                                className="up-trace-link"
                                to={
                                  rep.floorNum > 0
                                    ? `/t/${encodeURIComponent(rep.threadId)}?locateFloor=${rep.floorNum}`
                                    : `/t/${encodeURIComponent(rep.threadId)}#reply-${rep.id}`
                                }
                              >
                                <ReplyCornerIcon size={11} className="up-trace-link-ico" />
                                <span className="up-trace-link-text">
                                  {tele.inThread}《{rep.threadTitle}》
                                </span>
                                <span className="up-trace-link-cta">
                                  <span>{copy.viewContext}</span>
                                  <ArrowRightIcon size={11} />
                                </span>
                              </Link>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )
                })()}
              </section>
            </>
          ) : profile.kind === 'member' ? (
            <>
              {/* ── Verified Community Member Digital Identity Pass ── */}
              <section
                className={`up-pass${getCardThemeClass(profile.member.cardTheme) ? ` ${getCardThemeClass(profile.member.cardTheme)}` : ''}`}
                aria-label={copy.shareTitle(profile.member.displayName)}
              >
                <div className="up-pass-main">
                  <div className="up-pass-serial-bar">
                    <span className="up-serial-left">
                      <i aria-hidden="true" />
                      <span>{copy.protocol}</span>
                      <span>·</span>
                      <span>{formatProfileSerial(profile.serial, language)}</span>
                    </span>
                    <span className="up-status-stamp is-staff">
                      <StatusDotIcon size={7} /> <span>{copy.verifiedMember}</span>
                    </span>
                  </div>

                  <div className="up-hero-lockup">
                    <div className="up-avatar-box">
                      <FramedAvatar frame={profile.member.avatarFrame}>
                        <GuestbookAvatar
                          seed={profile.member.id}
                          avatarUrl={profile.member.avatarUrl}
                          size={68}
                        />
                      </FramedAvatar>
                    </div>
                    <div className="up-hero-titles">
                      <div className="up-hero-name-row">
                        <StyledUserName
                          name={profile.member.displayName}
                          nameStyle={profile.member.nameStyle}
                          as="h1"
                          className="up-hero-name"
                        />
                        <div className="up-hero-badges">
                          <RoleBadge role="member" language={language} />
                          {profile.member.uid ? (
                            <UidBadge
                              uid={profile.member.uid}
                              isVanity={profile.member.isVanityUid}
                              label={profile.member.uidLabel}
                              language={language}
                              copyable
                            />
                          ) : null}
                          {profile.member.coinLevelInfo && (
                            <CoinLevelBadge levelInfo={profile.member.coinLevelInfo} lang={language} />
                          )}
                          {profile.member.customSeal && (
                            <CustomSealBadge
                              seal={profile.member.customSeal}
                              tone={resolveSealTone(profile.member.sealStyle)}
                            />
                          )}
                          {profile.member.equippedMedals && profile.member.equippedMedals.length > 0 && (
                            <EquippedMedalsRow medals={profile.member.equippedMedals} language={language} size="sm" />
                          )}
                        </div>
                      </div>
                      <div className="up-hero-handle">
                        <span className="up-hero-username">@{profile.member.username}</span>
                        <span className="up-hero-sep" aria-hidden="true">·</span>
                        <span>
                          {copy.joinedAt} {fmtIsoDate(profile.member.joinedAt)}
                        </span>
                      </div>
                      {followState && (
                        <div className="up-follow-row">
                          <span className="up-follow-stat">{socialCopy.followersCount(followState.followerCount)}</span>
                          <span className="up-hero-sep" aria-hidden="true">·</span>
                          <span className="up-follow-stat">{socialCopy.followingCount(followState.followingCount)}</span>
                          {currentUser?.id !== targetFollowUserId && (
                            <button
                              type="button"
                              className={`up-follow-btn${followState.isFollowing ? ' is-following' : ' is-primary'}`}
                              disabled={followBusy}
                              onClick={() => void handleToggleFollow(profile.member.displayName)}
                            >
                              {followState.isFollowing ? socialCopy.followingBtn : socialCopy.followBtn}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {profile.member.bio ? (
                    <p className="up-pass-bio">{profile.member.bio}</p>
                  ) : (
                    <div className="up-pass-bio is-empty">
                      <span>{EMPTY_MEMBER_BIO_I18N[language]}</span>
                      {currentUser?.id === profile.member.id && (
                        <Link to="/me" className="up-bio-edit-link">
                          <span>{EDIT_BIO_CTA_I18N[language]}</span>
                          <ArrowRightIcon size={11} />
                        </Link>
                      )}
                    </div>
                  )}

                  {profile.hasVisitorTraces && (
                    <div className="up-pass-tags">
                      <Link
                        to={`/u/${encodeURIComponent(profile.member.username)}?scope=visitor`}
                        className="uc-btn"
                      >
                        <span>{circlesDict.profile.viewVisitorTraces}</span> <ArrowRightIcon size={12} />
                      </Link>
                    </div>
                  )}
                </div>

                <div className="up-pass-side">
                  {profile.economy?.enabled && (
                    <ProfileTierStrip economy={profile.economy} language={language} />
                  )}

                  {(() => {
                    const eco = profile.economy
                    const medalCount = eco?.medalCount ?? (profile.medals?.length || 0)
                    const totalMedals = eco?.totalMedals ?? Math.max(medalCount, 127)
                    const equippedCount = profile.member.equippedMedals?.length || 0
                    return (
                      <div className="up-stat-grid is-six">
                        <ProfileTelemetryCell
                          label={tele.statCircles}
                          value={profile.stats.circleCount}
                          sub={tele.subPublicCircles}
                          accent
                          onClick={() => {
                            setMemberTab('circles')
                            scrollToSection(ledgerRef)
                          }}
                          ariaLabel={tele.jumpSectionAria(tele.statCircles)}
                        />
                        <ProfileTelemetryCell
                          label={tele.statThreads}
                          value={profile.stats.threadCount}
                          sub={tele.subPublicThreads}
                          onClick={() => {
                            setMemberTab('threads')
                            scrollToSection(ledgerRef)
                          }}
                          ariaLabel={tele.jumpSectionAria(tele.statThreads)}
                        />
                        <ProfileTelemetryCell
                          label={tele.statReplies}
                          value={profile.stats.replyCount}
                          sub={tele.subCircleReplies(profile.stats.replyCount)}
                          onClick={() => {
                            setMemberTab('replies')
                            scrollToSection(ledgerRef)
                          }}
                          ariaLabel={tele.jumpSectionAria(tele.statReplies)}
                        />
                        <ProfileTelemetryCell
                          label={tele.statComments}
                          value={profile.stats.commentCount}
                          sub={tele.subPublicComments}
                          onClick={() => {
                            setMemberTab('comments')
                            scrollToSection(ledgerRef)
                          }}
                          ariaLabel={tele.jumpSectionAria(tele.statComments)}
                        />
                        <ProfileTelemetryCell
                          label={tele.statMedals}
                          value={medalCount}
                          denom={totalMedals}
                          sub={equippedCount > 0 ? tele.subEquipped(equippedCount) : tele.subCollected}
                          onClick={medalCount > 0 ? () => scrollToSection(profileMedalsRef) : undefined}
                          ariaLabel={tele.jumpMedalsAria}
                        />
                        {eco?.arcadeEnabled ? (
                          <ProfileTelemetryCell
                            label={tele.statArcade}
                            value={eco.arcadePlays}
                            sub={eco.arcadePlays > 0 ? tele.subArcadeWins(eco.arcadeWins) : tele.subArcadeIdle}
                          />
                        ) : (
                          <ProfileTelemetryCell
                            label={tele.statCheckins}
                            value={eco?.checkinDays ?? 0}
                            sub={tele.subMaxStreak(eco?.maxStreak ?? 0)}
                          />
                        )}
                      </div>
                    )
                  })()}

                  <div className="up-qr-strip">
                    <div className="up-qr-box">
                      {qrDataUrl && <img src={qrDataUrl} alt="Digital pass QR code" />}
                    </div>
                    <div className="up-qr-meta">
                      <span className="up-qr-title">{copy.qrTitle}</span>
                      <span className="up-qr-uri">{typeof window !== 'undefined' ? window.location.host : 'shanse'}{profile.profileUrl}</span>
                      {profile.member.uid ? (
                        <button
                          type="button"
                          className="up-qr-uid-link"
                          onClick={() => {
                            const direct = `${window.location.origin}/u/${profile.member.uid}`
                            void navigator.clipboard
                              .writeText(direct)
                              .then(() => toast.success(uidCopy.shortUrlCopied, 2200))
                          }}
                        >
                          <span>{uidCopy.shortUrlLabel}:</span>
                          <strong>{typeof window !== 'undefined' ? window.location.host : 'shanse'}/u/{profile.member.uid}</strong>
                        </button>
                      ) : null}
                      <span className="up-qr-sub">{copy.qrSub}</span>
                    </div>
                  </div>
                </div>
              </section>

              {profile.medals && profile.medals.length > 0 && (
                <ProfileMedalsShowcase
                  medals={profile.medals}
                  language={language}
                  page={profileMedalPage}
                  onPageChange={setProfileMedalPage}
                  sectionRef={profileMedalsRef}
                />
              )}

              {/* ── Member Circles, Threads & Comments Ledger ── */}
              <section id="up-ledger" ref={ledgerRef} className="up-ledger-section">
                <div className="up-tabs-bar">
                  <div className="bl-section-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={memberTab === 'threads'}
                      className={`bl-section-tab${memberTab === 'threads' ? ' is-active' : ''}`}
                      onClick={() => setMemberTab('threads')}
                    >
                      {tele.tabThreads(profile.threads.length)}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={memberTab === 'replies'}
                      className={`bl-section-tab${memberTab === 'replies' ? ' is-active' : ''}`}
                      onClick={() => setMemberTab('replies')}
                    >
                      {tele.tabReplies(profile.stats.replyCount)}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={memberTab === 'circles'}
                      className={`bl-section-tab${memberTab === 'circles' ? ' is-active' : ''}`}
                      onClick={() => setMemberTab('circles')}
                    >
                      {tele.tabCircles(profile.joinedCircles.length)}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={memberTab === 'comments'}
                      className={`bl-section-tab${memberTab === 'comments' ? ' is-active' : ''}`}
                      onClick={() => setMemberTab('comments')}
                    >
                      {copy.tabComments(profile.comments.length)}
                    </button>
                  </div>
                </div>

                {memberTab === 'circles' ? (
                  <ProfileCirclesList circles={profile.joinedCircles} language={language} />
                ) : memberTab === 'threads' ? (
                  <ProfileThreadsList threads={profile.threads} language={language} />
                ) : memberTab === 'replies' ? (
                  profile.replies.length === 0 ? (
                    <div className="bl-empty">
                      <p>{copy.emptyTraces}</p>
                    </div>
                  ) : (
                    <div className="up-trace-list">
                      {profile.replies.map((rep, idx) => (
                        <article key={rep.id} className="up-trace-item">
                          <div className="up-trace-head">
                            <span className="bl-post-serial">{String(idx + 1).padStart(2, '0')}</span>
                            <span className="bl-badge is-compact">{tele.kindCircleReply}</span>
                            <Link
                              className="up-board-pill"
                              to={`/f/${encodeURIComponent(rep.circleSlug)}`}
                            >
                              <span
                                className="up-board-dot"
                                style={rep.circleAccentColor ? { backgroundColor: rep.circleAccentColor } : undefined}
                                aria-hidden="true"
                              />
                              <span>{rep.circleName}</span>
                            </Link>
                            {(rep.floorNum ?? 0) > 0 && (
                              <span className="bl-badge is-compact">#{rep.floorNum}</span>
                            )}
                            <time dateTime={rep.createdAt}>{fmtDateTime(rep.createdAt, locale)}</time>
                          </div>
                          <div
                            className="up-trace-body md-prose md-prose-comment"
                            dangerouslySetInnerHTML={{ __html: hydrateSwissEmojisInHtml(rep.bodyHtml, language) }}
                          />
                          <div className="up-trace-foot">
                            <Link
                              className="up-trace-link"
                              to={
                                (rep.floorNum ?? 0) > 0
                                  ? `/t/${encodeURIComponent(rep.threadId)}?locateFloor=${rep.floorNum}`
                                  : `/t/${encodeURIComponent(rep.threadId)}#reply-${rep.id}`
                              }
                            >
                              <ReplyCornerIcon size={11} className="up-trace-link-ico" />
                              <span className="up-trace-link-text">
                                {tele.inThread}《{rep.threadTitle}》
                              </span>
                              <span className="up-trace-link-cta">
                                <span>{copy.viewContext}</span>
                                <ArrowRightIcon size={11} />
                              </span>
                            </Link>
                          </div>
                        </article>
                      ))}
                    </div>
                  )
                ) : profile.comments.length === 0 ? (
                  <div className="bl-empty">
                    <p>{copy.emptyTraces}</p>
                  </div>
                ) : (
                  <div className="up-trace-list">
                    {profile.comments.map((cm, idx) => (
                      <article key={cm.id} className="up-trace-item">
                        <div className="up-trace-head">
                          <span className="bl-post-serial">{String(idx + 1).padStart(2, '0')}</span>
                          <span className="bl-badge is-compact">{copy.kindComment}</span>
                          <time dateTime={cm.createdAt}>{fmtDateTime(cm.createdAt, locale)}</time>
                        </div>
                        <div
                          className="up-trace-body md-prose md-prose-comment"
                          dangerouslySetInnerHTML={{ __html: hydrateSwissEmojisInHtml(cm.bodyHtml, language) }}
                        />
                        <div className="up-trace-foot">
                          <Link
                            className="up-trace-link"
                            to={`/posts/${encodeURIComponent(cm.postSlug)}#comment-${cm.id}`}
                          >
                            <ReplyCornerIcon size={11} className="up-trace-link-ico" />
                            <span className="up-trace-link-text">
                              {copy.inArticle}《{cm.postTitle}》
                            </span>
                            <span className="up-trace-link-cta">
                              <span>{copy.viewContext}</span>
                              <ArrowRightIcon size={11} />
                            </span>
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <>
              {/* ── Community Visitor Swiss Digital Identity Pass ── */}
              <section className="up-pass" aria-label={copy.visitorPassAria(profile.visitor.displayName)}>
                <div className="up-pass-main">
                  <div className="up-pass-serial-bar">
                    <span className="up-serial-left">
                      <i aria-hidden="true" />
                      <span>{copy.protocol}</span>
                      <span>·</span>
                      <span>{formatProfileSerial(profile.serial, language)}</span>
                    </span>
                    <span className="up-status-stamp">
                      <StatusDotIcon size={7} /> <span>{copy.communityTrace}</span>
                    </span>
                  </div>

                  <div className="up-hero-lockup">
                    <div className="up-avatar-box">
                      <GuestbookAvatar
                        seed={profile.visitor.seed}
                        avatarUrl={profile.visitor.avatarUrl}
                        size={68}
                      />
                    </div>
                    <div className="up-hero-titles">
                      <div className="up-hero-name-row">
                        <h1 className="up-hero-name">{profile.visitor.displayName}</h1>
                        <div className="up-hero-badges">
                          <RoleBadge role="visitor" language={language} />
                        </div>
                      </div>
                      <div className="up-hero-handle">
                        <span>
                          {copy.firstSeen} {fmtIsoDate(profile.visitor.firstSeenAt)}
                        </span>
                        <span className="up-hero-sep" aria-hidden="true">·</span>
                        <span>
                          {copy.lastSeen} {fmtIsoDate(profile.visitor.lastSeenAt)}
                        </span>
                        {profile.visitor.website && (
                          <>
                            <span className="up-hero-sep" aria-hidden="true">·</span>
                            <a
                              className="up-ext-link"
                              href={profile.visitor.website}
                              target="_blank"
                              rel="noopener noreferrer nofollow"
                            >
                              <ArrowUpRightIcon size={11} />{' '}
                              <span>{profile.visitor.website.replace(/^https?:\/\//i, '')}</span>
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <p className="up-pass-bio">
                    {copy.visitorSummary(
                      fmtIsoDate(profile.visitor.firstSeenAt),
                      fmtIsoDate(profile.visitor.lastSeenAt),
                      profile.stats.totalTraces,
                      profile.stats.discussedPostsCount,
                    )}
                  </p>
                </div>

                <div className="up-pass-side">
                  <div className="up-stat-grid">
                    <div className="up-stat-cell">
                      <span className="up-stat-label">{copy.statTraces}</span>
                      <strong className="up-stat-val is-accent">{profile.stats.totalTraces}</strong>
                    </div>
                    <div className="up-stat-cell">
                      <span className="up-stat-label">{copy.statComments}</span>
                      <strong className="up-stat-val">{profile.stats.commentCount}</strong>
                    </div>
                    <div className="up-stat-cell">
                      <span className="up-stat-label">{copy.statGuestbook}</span>
                      <strong className="up-stat-val">{profile.stats.guestbookCount}</strong>
                    </div>
                    <div className="up-stat-cell">
                      <span className="up-stat-label">{copy.statDiscussed}</span>
                      <strong className="up-stat-val">{profile.stats.discussedPostsCount}</strong>
                    </div>
                  </div>

                  <div className="up-qr-strip">
                    <div className="up-qr-box">
                      {qrDataUrl && <img src={qrDataUrl} alt="Digital pass QR code" />}
                    </div>
                    <div className="up-qr-meta">
                      <span className="up-qr-title">{copy.qrTitle}</span>
                      <span className="up-qr-uri">
                        {typeof window !== 'undefined' ? window.location.host : 'shanse'}/u/{profile.visitor.displayName}
                      </span>
                      <span className="up-qr-sub">{copy.qrSub}</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* ── Visitor Public Footprints Timeline ── */}
              <section className="up-ledger-section">
                <div className="up-tabs-bar">
                  <div className="bl-section-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={visitorTab === 'all'}
                      className={`bl-section-tab${visitorTab === 'all' ? ' is-active' : ''}`}
                      onClick={() => setVisitorTab('all')}
                    >
                      {copy.tabAllTraces(profile.traces.length)}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={visitorTab === 'comment'}
                      className={`bl-section-tab${visitorTab === 'comment' ? ' is-active' : ''}`}
                      onClick={() => setVisitorTab('comment')}
                    >
                      {copy.tabComments(profile.stats.commentCount)}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={visitorTab === 'guestbook'}
                      className={`bl-section-tab${visitorTab === 'guestbook' ? ' is-active' : ''}`}
                      onClick={() => setVisitorTab('guestbook')}
                    >
                      {copy.tabGuestbook(profile.stats.guestbookCount)}
                    </button>
                  </div>
                </div>

                {(() => {
                  const filtered =
                    visitorTab === 'all'
                      ? profile.traces
                      : profile.traces.filter(t => t.kind === visitorTab)
                  if (filtered.length === 0) {
                    return (
                      <div className="bl-empty">
                        <p>{copy.emptyTraces}</p>
                      </div>
                    )
                  }
                  return (
                    <div className="up-trace-list">
                      {filtered.map((item, idx) => (
                        <article key={`${item.kind}-${item.id}`} className="up-trace-item">
                          <div className="up-trace-head">
                            <span className="bl-post-serial">{String(idx + 1).padStart(2, '0')}</span>
                            <span
                              className={`bl-badge is-compact${
                                item.kind === 'guestbook' ? ' bl-badge-accent' : ''
                              }`}
                            >
                              {item.kind === 'comment'
                                ? copy.kindComment
                                : copy.kindGuestbook}
                            </span>
                            {item.replyToName && (
                              <span className="up-trace-reply-to">
                                <ArrowRightIcon size={10} />
                                <span>@{item.replyToName}</span>
                              </span>
                            )}
                            <time dateTime={item.createdAt}>
                              {fmtDateTime(item.createdAt, locale)}
                            </time>
                          </div>

                          {item.kind === 'comment' ? (
                            <div
                              className="up-trace-body md-prose md-prose-comment"
                              dangerouslySetInnerHTML={{
                                __html: hydrateSwissEmojisInHtml(item.bodyHtml, language),
                              }}
                            />
                          ) : (
                            <div className="up-trace-body is-accent">
                              {renderTextWithSwissEmojis(item.body, language)}
                            </div>
                          )}

                          <div className="up-trace-foot">
                            {item.kind === 'comment' ? (
                              <Link
                                className="up-trace-link"
                                to={`/posts/${encodeURIComponent(item.postSlug)}#comment-${item.id}`}
                              >
                                <ReplyCornerIcon size={11} className="up-trace-link-ico" />
                                <span className="up-trace-link-text">
                                  {copy.inArticle}《{item.postTitle}》
                                </span>
                                <span className="up-trace-link-cta">
                                  <span>{copy.viewContext}</span>
                                  <ArrowRightIcon size={11} />
                                </span>
                              </Link>
                            ) : (
                              <Link className="up-trace-link" to="/guestbook">
                                <ReplyCornerIcon size={11} className="up-trace-link-ico" />
                                <span className="up-trace-link-text">{copy.fromGuestbook}</span>
                                <span className="up-trace-link-cta">
                                  <span>{copy.goGuestbook}</span>
                                  <ArrowRightIcon size={11} />
                                </span>
                              </Link>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )
                })()}
              </section>
            </>
          )}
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
