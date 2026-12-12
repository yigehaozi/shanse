import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { GuestbookAvatar } from '../guestbook/shared'
import { renderTextWithSwissEmojis } from '../guestbook/swissEmojis'
import { navigate } from '../router'
import { RoleBadge } from '../components/RoleBadge'
import { UidBadge } from '../components/UidBadge'
import { CoinLevelBadge, CustomSealBadge } from '../economy/CoinLevelBadge'
import { EquippedMedalsRow, FramedAvatar } from '../economy/MedalBadge'
import { toast } from '../components/SwissToast'
import { ArrowRightIcon, ArrowUpRightIcon, AiAssistantAvatar } from '../components/SwissIcons'
import { getBrandDisplayName, type Language } from '../utils/languages'
import { localizeDefaultAuthorBio, USER_CARD_I18N } from '../utils/i18n-identity'
import { getNavTitlesI18n } from '../utils/i18n-nav-titles'
import { getAiProfileCopy } from '../utils/i18n-ai-profile'
import { getCardThemeClass, resolveSealTone, StyledUserName } from '../economy/UserCosmetics'
import { fetchAuthorProfile, fetchVisitorProfile } from './api'
import type { UserProfilePayload } from './types'
import './UserCard.css'

export interface UserCardTarget {
  kind: 'author' | 'member' | 'visitor'
  handle: string
  scope?: 'visitor'
  uid?: number | null
  isVanityUid?: boolean
  uidLabel?: string
  displayName: string
  avatarUrl?: string | null
  avatarFrame?: string | null
  nameStyle?: string | null
  cardTheme?: string | null
  sealStyle?: string | null
  seed?: string
  role?: 'admin' | 'editor' | 'moderator' | 'member' | 'ai' | null
  bio?: string
  website?: string | null
}

// Shared in-memory cache across Hover Cards and Standalone Profile Pages
const profileCache = new Map<string, UserProfilePayload>()
const inflightMap = new Map<string, Promise<UserProfilePayload>>()

export function getProfileCacheKey(
  kind: 'author' | 'member' | 'visitor',
  handle: string,
  scope?: 'visitor',
): string {
  const bucket = kind === 'author' ? 'author' : scope === 'visitor' ? 'visitor-strict' : 'user'
  return `${bucket}:${handle.trim().toLowerCase()}`
}

export function getCachedProfile(
  kind: 'author' | 'member' | 'visitor',
  handle: string,
  scope?: 'visitor',
): UserProfilePayload | null {
  return profileCache.get(getProfileCacheKey(kind, handle, scope)) ?? null
}

export function setCachedProfile(
  kind: 'author' | 'member' | 'visitor',
  handle: string,
  data: UserProfilePayload,
  scope?: 'visitor',
) {
  profileCache.set(getProfileCacheKey(kind, handle, scope), data)
  if (data.kind === 'ai') {
    profileCache.set(getProfileCacheKey('member', 'ai'), data)
  } else if (data.kind === 'author') {
    profileCache.set(getProfileCacheKey('author', data.author.username), data)
    if (data.author.uid) {
      profileCache.set(getProfileCacheKey('author', String(data.author.uid)), data)
      profileCache.set(getProfileCacheKey('member', String(data.author.uid)), data)
    }
  } else if (data.kind === 'member') {
    profileCache.set(getProfileCacheKey('member', data.member.username), data)
    if (data.member.uid) {
      profileCache.set(getProfileCacheKey('member', String(data.member.uid)), data)
    }
  } else {
    profileCache.set(getProfileCacheKey('visitor', data.visitor.displayName, scope), data)
  }
}

export function loadProfileWithCache(
  kind: 'author' | 'member' | 'visitor',
  handle: string,
  scope?: 'visitor',
): Promise<UserProfilePayload> {
  const key = getProfileCacheKey(kind, handle, scope)
  const cached = profileCache.get(key)
  if (cached) return Promise.resolve(cached)

  const existing = inflightMap.get(key)
  if (existing) return existing

  const req = (
    kind === 'author' ? fetchAuthorProfile(handle) : fetchVisitorProfile(handle, undefined, scope)
  )
    .then(res => {
      setCachedProfile(kind, handle, res.profile, scope)
      return res.profile
    })
    .finally(() => {
      inflightMap.delete(key)
    })

  inflightMap.set(key, req)
  return req
}

// Singleton coordinator so only one hover card stays open at any moment
let activeCardId: string | null = null
const cardListeners = new Set<(id: string | null) => void>()

function claimActiveCard(id: string | null) {
  activeCardId = id
  cardListeners.forEach(fn => fn(id))
}

function getCardCopy(lang: Language) {
  return USER_CARD_I18N[lang]
}

function shortDate(iso: string | undefined | null): string {
  if (!iso) return ''
  return String(iso).slice(0, 10)
}

function cleanHost(url: string | null | undefined): string {
  if (!url) return ''
  try {
    return new URL(url).hostname.replace(/^www\.(?=.+\.)/i, '')
  } catch {
    return url
  }
}

function isTouchOnlyDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.innerWidth <= 767 ||
      Boolean(window.matchMedia?.('(hover: none), (pointer: coarse)').matches))
  )
}

function computePopoverCoords(
  anchorEl: HTMLElement,
  pop: HTMLDivElement | null,
  context: 'blog' | 'circle',
): { top: number; left: number } {
  const rect = anchorEl.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const edge = 12
  const gap = 8
  const topbarRaw = getComputedStyle(document.documentElement).getPropertyValue('--topbar-h').trim()
  const topbarH = Number.parseFloat(topbarRaw) || 48
  const topSafe = topbarH + 8
  const bottomSafe = vh - edge
  const maxAvailH = Math.max(180, bottomSafe - topSafe)

  const cardW = pop ? pop.offsetWidth || Math.min(336, vw - edge * 2) : Math.min(336, vw - edge * 2)
  let naturalH = context === 'circle' ? 390 : 260
  if (pop) {
    const headEl = pop.firstElementChild as HTMLElement | null
    const bodyEl = pop.children[1] as HTMLElement | undefined
    naturalH =
      headEl && bodyEl ? headEl.offsetHeight + bodyEl.scrollHeight + 4 : Math.max(pop.offsetHeight, pop.scrollHeight)
  }
  const cardH = Math.min(naturalH, maxAvailH)

  const clampLeft = (val: number) => Math.max(edge, Math.min(val, vw - cardW - edge))
  const clampTop = (val: number) => Math.max(topSafe, Math.min(val, bottomSafe - cardH))

  const centeredLeft = clampLeft(rect.left + rect.width / 2 - cardW / 2)
  const spaceBelow = bottomSafe - (rect.bottom + gap)
  const spaceAbove = rect.top - gap - topSafe
  const spaceLeft = rect.left - gap - edge
  const spaceRight = vw - edge - (rect.right + gap)

  let top: number
  let left: number

  if (spaceBelow >= cardH) {
    top = rect.bottom + gap
    left = centeredLeft
  } else if (spaceAbove >= cardH) {
    top = rect.top - gap - cardH
    left = centeredLeft
  } else if (spaceLeft >= cardW) {
    left = rect.left - gap - cardW
    top = clampTop(rect.top + rect.height / 2 - cardH / 2)
  } else if (spaceRight >= cardW) {
    left = rect.right + gap
    top = clampTop(rect.top + rect.height / 2 - cardH / 2)
  } else {
    left = centeredLeft
    top =
      spaceAbove > spaceBelow
        ? clampTop(rect.top - gap - cardH)
        : clampTop(rect.bottom + gap)
  }

  return { top: Math.round(top), left: Math.round(left) }
}

interface UserCardPopoverViewProps {
  popoverRef: RefObject<HTMLDivElement>
  user: UserCardTarget
  profile: UserProfilePayload | null
  language: Language
  context: 'blog' | 'circle'
  coords: { top: number; left: number }
  onMouseEnter: () => void
  onMouseLeave: () => void
  onCloseImmediate: () => void
}

function UserCardPopoverView({
  popoverRef,
  user,
  profile,
  language,
  context,
  coords,
  onMouseEnter,
  onMouseLeave,
  onCloseImmediate,
}: UserCardPopoverViewProps) {
  const copy = getCardCopy(language)
  const navTitles = getNavTitlesI18n(language)
  const aiCopy = getAiProfileCopy(language)

  const isAi = profile ? profile.kind === 'ai' : user.role === 'ai' || user.handle.toLowerCase() === 'ai'
  const isAuthor = !isAi && (profile ? profile.kind === 'author' : user.kind === 'author')
  const isMember = !isAi && (profile ? profile.kind === 'member' : user.kind === 'member')
  const profileUrl = isAi
    ? '/u/ai'
    : profile
      ? profile.profileUrl
      : user.kind === 'author'
        ? `/authors/${encodeURIComponent(user.handle)}`
        : user.scope === 'visitor'
          ? `/u/${encodeURIComponent(user.handle)}?scope=visitor`
          : `/u/${encodeURIComponent(user.handle)}`

  const displayName =
    profile?.kind === 'ai'
      ? profile.ai.displayName
      : profile?.kind === 'author'
        ? profile.author.displayName
        : profile?.kind === 'member'
          ? profile.member.displayName
          : profile?.kind === 'visitor'
            ? profile.visitor.displayName
            : user.displayName

  const avatarUrl =
    profile?.kind === 'ai'
      ? null
      : profile?.kind === 'author'
        ? profile.author.avatarUrl
        : profile?.kind === 'member'
          ? profile.member.avatarUrl
          : profile?.kind === 'visitor'
            ? profile.visitor.avatarUrl
            : user.avatarUrl ?? null

  const seed =
    profile?.kind === 'ai'
      ? profile.ai.id
      : profile?.kind === 'author'
        ? profile.author.id
        : profile?.kind === 'member'
          ? profile.member.id
          : profile?.kind === 'visitor'
            ? profile.visitor.seed
            : user.seed || user.handle

  const roleKey =
    isAi
      ? 'ai'
      : profile?.kind === 'author'
        ? profile.author.role
        : profile?.kind === 'member'
          ? 'member'
          : user.role || 'visitor'

  const resolvedUid =
    isAi
      ? null
      : profile?.kind === 'author'
        ? profile.author.uid ?? null
        : profile?.kind === 'member'
          ? profile.member.uid ?? null
          : user.uid ?? null

  const resolvedVanity =
    isAi
      ? false
      : profile?.kind === 'author'
        ? Boolean(profile.author.isVanityUid)
        : profile?.kind === 'member'
          ? Boolean(profile.member.isVanityUid)
          : Boolean(user.isVanityUid)

  const resolvedUidLabel =
    isAi
      ? undefined
      : profile?.kind === 'author'
        ? profile.author.uidLabel
        : profile?.kind === 'member'
          ? profile.member.uidLabel
          : user.uidLabel

  const serialText = isAi
    ? profile?.serial || 'AI-00'
    : resolvedUid
      ? `UID ${resolvedUid}`
      : profile?.serial || (isAuthor || isMember ? `@${user.handle}` : getBrandDisplayName(undefined, language))

  const subWebsiteHost =
    profile?.kind === 'visitor' && profile.visitor.website
      ? cleanHost(profile.visitor.website)
      : !profile && user.website
        ? cleanHost(user.website)
        : null

  const subText =
    profile?.kind === 'ai'
      ? `@ai · ${profile.ai.online ? aiCopy.statusOnline : aiCopy.statusStandby}`
      : isAi
        ? '@ai'
        : profile?.kind === 'author'
          ? `@${profile.author.username}`
          : profile?.kind === 'member'
            ? `@${profile.member.username}`
            : profile?.kind === 'visitor'
              ? profile.visitor.website
                ? cleanHost(profile.visitor.website)
                : `${copy.since} ${shortDate(profile.visitor.firstSeenAt)}`
              : user.website
                ? cleanHost(user.website)
                : isAuthor || isMember
                  ? `@${user.handle}`
                  : copy.communitySub

  const bioLine =
    profile?.kind === 'ai'
      ? profile.ai.bio
      : profile?.kind === 'author'
        ? localizeDefaultAuthorBio(profile.author.bio || user.bio, language) || copy.noBio
        : profile?.kind === 'member'
          ? profile.member.bio || copy.noBio
          : profile?.kind === 'visitor'
            ? profile.traces[0]?.body || ''
            : localizeDefaultAuthorBio(user.bio, language) || ''

  const visitorWebsite =
    profile?.kind === 'visitor' ? profile.visitor.website : user.website ?? null

  if (typeof document === 'undefined') return null

  const resolvedNameStyle =
    profile?.kind === 'author'
      ? profile.author.nameStyle
      : profile?.kind === 'member'
        ? profile.member.nameStyle
        : user.nameStyle || ''
  const resolvedCardTheme =
    profile?.kind === 'author'
      ? profile.author.cardTheme
      : profile?.kind === 'member'
        ? profile.member.cardTheme
        : user.cardTheme || ''

  return createPortal(
    <div
      ref={popoverRef}
      className={`uc-popover${getCardThemeClass(resolvedCardTheme) ? ` ${getCardThemeClass(resolvedCardTheme)}` : ''}`}
      role="dialog"
      aria-label={copy.previewAria(displayName)}
      style={{ top: coords.top, left: coords.left }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="uc-head-strip">
        <span className="uc-head-left">
          <i className="uc-head-dot" aria-hidden="true" />
          <span>{isAi ? aiCopy.hoverPassLabel : isAuthor ? copy.staffPass : isMember ? copy.memberPass : copy.visitorPass}</span>
        </span>
        {resolvedUid ? (
          <UidBadge
            uid={resolvedUid}
            isVanity={resolvedVanity}
            label={resolvedUidLabel}
            language={language}
            size="sm"
            inverted
            copyable
          />
        ) : (
          <span className="uc-head-serial">
            <span>{serialText}</span>
          </span>
        )}
      </div>

      <div className="uc-body">
        <div className="uc-identity">
          <div className="uc-avatar-frame">
            {isAi ? (
              <AiAssistantAvatar size={42} />
            ) : (
              <FramedAvatar
                frame={
                  profile?.kind === 'author'
                    ? profile.author.avatarFrame
                    : profile?.kind === 'member'
                      ? profile.member.avatarFrame
                      : user.avatarFrame || ''
                }
              >
                <GuestbookAvatar seed={seed} avatarUrl={avatarUrl} size={40} />
              </FramedAvatar>
            )}
          </div>
          <div className="uc-id-text">
            <div className="uc-name-row">
              <StyledUserName name={displayName} nameStyle={isAi ? '' : resolvedNameStyle} as="strong" className="uc-name" />
              <RoleBadge role={roleKey} language={language} compact />
              {profile?.kind === 'ai' && profile.ai.model && (
                <span className="ai-model-chip">{profile.ai.model}</span>
              )}
              {profile?.kind === 'author' && profile.author.coinLevelInfo && (
                <CoinLevelBadge levelInfo={profile.author.coinLevelInfo} lang={language} compact />
              )}
              {profile?.kind === 'author' && profile.author.customSeal && (
                <CustomSealBadge seal={profile.author.customSeal} tone={resolveSealTone(profile.author.sealStyle)} compact />
              )}
              {profile?.kind === 'author' && profile.author.equippedMedals && (
                <EquippedMedalsRow medals={profile.author.equippedMedals} language={language} size="xs" />
              )}
              {profile?.kind === 'member' && profile.member.coinLevelInfo && (
                <CoinLevelBadge levelInfo={profile.member.coinLevelInfo} lang={language} compact />
              )}
              {profile?.kind === 'member' && profile.member.customSeal && (
                <CustomSealBadge seal={profile.member.customSeal} tone={resolveSealTone(profile.member.sealStyle)} compact />
              )}
              {profile?.kind === 'member' && profile.member.equippedMedals && (
                <EquippedMedalsRow medals={profile.member.equippedMedals} language={language} size="xs" />
              )}
            </div>
            <span className="uc-sub">
              {subWebsiteHost ? (
                <>
                  <ArrowUpRightIcon size={10} /> <span>{subWebsiteHost}</span>
                </>
              ) : (
                subText
              )}
            </span>
          </div>
        </div>

        {bioLine && (
          <p className={`uc-bio${!isAuthor ? ' is-quote' : ''}`}>
            {isAuthor ? bioLine : renderTextWithSwissEmojis(bioLine, language)}
          </p>
        )}

        <div className="uc-metrics">
          {profile?.kind === 'ai' ? (
            <>
              <div className="uc-metric-cell">
                <strong>{profile.stats.totalReplies.toLocaleString()}</strong>
                <span>{aiCopy.hoverTotalLabel}</span>
              </div>
              <div className="uc-metric-cell">
                <strong>
                  {profile.stats.avgLatencyMs > 0
                    ? `${(profile.stats.avgLatencyMs / 1000).toFixed(1)}s`
                    : '—'}
                </strong>
                <span>{aiCopy.hoverLatencyLabel}</span>
              </div>
              <div className="uc-metric-cell">
                <strong>
                  {profile.ai.policy.coinCost > 0
                    ? `${profile.ai.policy.coinCost} ${profile.ai.policy.currencySymbol}`
                    : aiCopy.costFree}
                </strong>
                <span>{aiCopy.hoverFeeLabel}</span>
              </div>
            </>
          ) : profile?.kind === 'author' ? (
            context === 'circle' ? (
              <>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.postCount}</strong>
                  <span>{copy.posts}</span>
                </div>
                <div className="uc-metric-cell">
                  <strong>{profile.recentReplies.length}</strong>
                  <span>{navTitles.replyAction}</span>
                </div>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.totalLikes.toLocaleString()}</strong>
                  <span>{copy.likes}</span>
                </div>
              </>
            ) : (
              <>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.postCount}</strong>
                  <span>{copy.posts}</span>
                </div>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.totalViews.toLocaleString()}</strong>
                  <span>{copy.views}</span>
                </div>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.totalLikes.toLocaleString()}</strong>
                  <span>{copy.likes}</span>
                </div>
              </>
            )
          ) : profile?.kind === 'member' ? (
            context === 'circle' ? (
              <>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.circleCount}</strong>
                  <span>{navTitles.circles}</span>
                </div>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.threadCount}</strong>
                  <span>{navTitles.recentThreads}</span>
                </div>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.replyCount}</strong>
                  <span>{navTitles.replyAction}</span>
                </div>
              </>
            ) : (
              <>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.commentCount}</strong>
                  <span>{copy.comments}</span>
                </div>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.circleCount}</strong>
                  <span>{navTitles.circles}</span>
                </div>
                <div className="uc-metric-cell">
                  <strong>{profile.stats.threadCount}</strong>
                  <span>{navTitles.recentThreads}</span>
                </div>
              </>
            )
          ) : profile?.kind === 'visitor' ? (
            <>
              <div className="uc-metric-cell">
                <strong>{profile.stats.totalTraces}</strong>
                <span>{copy.traces}</span>
              </div>
              <div className="uc-metric-cell">
                <strong>{profile.stats.commentCount}</strong>
                <span>{copy.comments}</span>
              </div>
              <div className="uc-metric-cell">
                <strong>{profile.stats.guestbookCount}</strong>
                <span>{copy.guestbook}</span>
              </div>
            </>
          ) : (
            <>
              <div className="uc-metric-cell">
                <strong>—</strong>
                <span>{isAuthor ? copy.posts : isMember ? navTitles.circles : copy.traces}</span>
              </div>
              <div className="uc-metric-cell">
                <strong>—</strong>
                <span>{isAuthor ? copy.views : isMember ? navTitles.recentThreads : copy.comments}</span>
              </div>
              <div className="uc-metric-cell">
                <strong>—</strong>
                <span>{isAuthor ? copy.likes : isMember ? navTitles.replyAction : copy.guestbook}</span>
              </div>
            </>
          )}
        </div>

        {context === 'circle' && profile?.kind === 'member' && profile.joinedCircles.length > 0 && (
          <div className="tuc-circles-box">
            <div className="tuc-section-head">
              <span>{navTitles.joinedCircles}</span>
              {profile.joinedCircles.length > 3 && (
                <span>+{profile.joinedCircles.length - 3}</span>
              )}
            </div>
            <div className="tuc-circle-list">
              {profile.joinedCircles.slice(0, 3).map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  className="tuc-circle-row"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    onCloseImmediate()
                    navigate(`/f/${encodeURIComponent(c.slug)}`)
                  }}
                >
                  <span className="tuc-circle-emblem">
                    {(c.name || c.slug).slice(0, 1).toUpperCase()}
                  </span>
                  <span className="tuc-circle-name">{c.name}</span>
                  <span className="tuc-circle-meta" aria-hidden="true"><ArrowRightIcon size={11} /></span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="uc-actions">
          <button
            type="button"
            className="uc-btn uc-btn-primary"
            onClick={e => {
              e.preventDefault()
              e.stopPropagation()
              onCloseImmediate()
              navigate(profileUrl)
            }}
          >
            <span>{copy.openCard}</span> <ArrowRightIcon size={11} />
          </button>

          {!isAuthor && visitorWebsite ? (
            <a
              className="uc-btn"
              href={visitorWebsite}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={e => e.stopPropagation()}
            >
              <span>{copy.visitSite}</span> <ArrowUpRightIcon size={11} />
            </a>
          ) : (
            <button
              type="button"
              className="uc-btn"
              onClick={e => {
                e.preventDefault()
                e.stopPropagation()
                const fullUrl = `${window.location.origin}${profileUrl}`
                void navigator.clipboard.writeText(fullUrl).then(() => {
                  toast.success(copy.copiedCard, 2000)
                })
              }}
            >
              {copy.copyCard}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

interface UserCardTriggerProps {
  user: UserCardTarget
  language?: Language
  context?: 'blog' | 'circle'
  children: ReactNode
  className?: string
  style?: CSSProperties
  block?: boolean
  onOpenChange?: (open: boolean) => void
}

export function UserCardTrigger({
  user,
  language = 'zh',
  context = 'blog',
  children,
  className = '',
  style,
  block = false,
  onOpenChange,
}: UserCardTriggerProps) {
  const instanceId = useId()
  const triggerRef = useRef<HTMLSpanElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const openTimerRef = useRef<number | null>(null)
  const closeTimerRef = useRef<number | null>(null)

  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 })
  const [profile, setProfile] = useState<UserProfilePayload | null>(() =>
    getCachedProfile(user.kind, user.handle, user.scope),
  )

  const setOpenSafe = useCallback(
    (next: boolean) => {
      setOpen(next)
      onOpenChange?.(next)
    },
    [onOpenChange],
  )

  useEffect(() => {
    const listener = (activeId: string | null) => {
      if (activeId !== instanceId) setOpenSafe(false)
    }
    cardListeners.add(listener)
    return () => {
      cardListeners.delete(listener)
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current)
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    }
  }, [instanceId, setOpenSafe])

  const updatePosition = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const next = computePopoverCoords(el, popoverRef.current, context)
    setCoords(prev => (prev.top === next.top && prev.left === next.left ? prev : next))
  }, [context])

  const openCard = () => {
    if (isTouchOnlyDevice()) return
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    if (open) return
    if (openTimerRef.current) window.clearTimeout(openTimerRef.current)
    openTimerRef.current = window.setTimeout(() => {
      updatePosition()
      claimActiveCard(instanceId)
      setOpenSafe(true)
      void loadProfileWithCache(user.kind, user.handle, user.scope)
        .then(setProfile)
        .catch(() => {})
    }, 170)
  }

  const scheduleClose = () => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => {
      if (activeCardId === instanceId) claimActiveCard(null)
      setOpenSafe(false)
    }, 210)
  }

  const cancelClose = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const closeImmediate = useCallback(() => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    if (activeCardId === instanceId) claimActiveCard(null)
    setOpenSafe(false)
  }, [instanceId, setOpenSafe])

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    const pop = popoverRef.current
    if (!pop || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => updatePosition())
    ro.observe(pop)
    return () => ro.disconnect()
  }, [open, profile, updatePosition])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeImmediate()
    }
    const onPop = () => closeImmediate()
    const onScroll = () => updatePosition()
    window.addEventListener('keydown', onKey)
    window.addEventListener('popstate', onPop)
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open, closeImmediate, updatePosition])

  return (
    <>
      <span
        ref={triggerRef}
        className={`uc-trigger${block ? ' uc-trigger-block' : ''}${className ? ` ${className}` : ''}`}
        data-sw-tip-suppress="1"
        style={style}
        onMouseEnter={openCard}
        onMouseLeave={scheduleClose}
        onFocus={openCard}
        onBlur={scheduleClose}
      >
        {children}
      </span>

      {open && (
        <UserCardPopoverView
          popoverRef={popoverRef}
          user={user}
          profile={profile}
          language={language}
          context={context}
          coords={coords}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          onCloseImmediate={closeImmediate}
        />
      )}
    </>
  )
}

function parseMentionTarget(el: HTMLAnchorElement): { target: UserCardTarget; context: 'blog' | 'circle' } | null {
  const handle = el.dataset.mentionHandle?.trim()
  if (!handle) return null
  const kind: 'author' | 'member' = el.dataset.mentionKind === 'author' ? 'author' : 'member'
  const rawRole = el.dataset.mentionRole
  const role: UserCardTarget['role'] =
    rawRole === 'admin' || rawRole === 'editor' || rawRole === 'moderator' || rawRole === 'member'
      ? rawRole
      : kind === 'author'
        ? 'editor'
        : 'member'
  const uidNum = el.dataset.mentionUid ? Number(el.dataset.mentionUid) : NaN
  const context: 'blog' | 'circle' = el.closest('.cr-workspace, .cr-thread-card, .cr-reply-card')
    ? 'circle'
    : 'blog'
  return {
    context,
    target: {
      kind,
      handle,
      displayName: el.dataset.mentionName?.trim() || handle,
      role,
      uid: Number.isFinite(uidNum) && uidNum > 0 ? uidNum : null,
      isVanityUid: el.dataset.mentionVanity === '1',
      uidLabel: el.dataset.mentionUidLabel || undefined,
      avatarUrl: el.dataset.mentionAvatar || null,
      seed: el.dataset.mentionSeed || handle,
    },
  }
}

/**
 * Global delegated hover-card + SPA click bridge for DB-verified `.md-mention` anchors
 * rendered inside Markdown HTML across blog posts, circle threads, replies, comments, and pulse notes.
 */
export function GlobalMentionHoverCard({ language = 'zh' }: { language?: Language }) {
  const instanceId = useId()
  const popoverRef = useRef<HTMLDivElement>(null)
  const anchorElRef = useRef<HTMLAnchorElement | null>(null)
  const pendingElRef = useRef<HTMLAnchorElement | null>(null)
  const openTimerRef = useRef<number | null>(null)
  const closeTimerRef = useRef<number | null>(null)
  const reqIdRef = useRef(0)

  const [active, setActive] = useState<{
    user: UserCardTarget
    context: 'blog' | 'circle'
    anchor: HTMLAnchorElement
  } | null>(null)
  const [profile, setProfile] = useState<UserProfilePayload | null>(null)
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 })

  const clearAnchorHighlight = useCallback(() => {
    if (anchorElRef.current) {
      anchorElRef.current.classList.remove('is-card-open')
      anchorElRef.current = null
    }
  }, [])

  const closeImmediate = useCallback(() => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    pendingElRef.current = null
    clearAnchorHighlight()
    if (activeCardId === instanceId) claimActiveCard(null)
    setActive(null)
  }, [clearAnchorHighlight, instanceId])

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const scheduleClose = useCallback(() => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    pendingElRef.current = null
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => {
      clearAnchorHighlight()
      if (activeCardId === instanceId) claimActiveCard(null)
      setActive(null)
    }, 210)
  }, [clearAnchorHighlight, instanceId])

  const updatePosition = useCallback(() => {
    const el = anchorElRef.current
    if (!el || !el.isConnected) return
    const ctx: 'blog' | 'circle' = el.closest('.cr-workspace, .cr-thread-card, .cr-reply-card')
      ? 'circle'
      : 'blog'
    const next = computePopoverCoords(el, popoverRef.current, ctx)
    setCoords(prev => (prev.top === next.top && prev.left === next.left ? prev : next))
  }, [])

  useEffect(() => {
    const listener = (activeId: string | null) => {
      if (activeId !== instanceId) {
        clearAnchorHighlight()
        setActive(null)
      }
    }
    cardListeners.add(listener)
    return () => {
      cardListeners.delete(listener)
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current)
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
      clearAnchorHighlight()
    }
  }, [clearAnchorHighlight, instanceId])

  useEffect(() => {
    const openForAnchor = (el: HTMLAnchorElement) => {
      if (isTouchOnlyDevice()) return
      const parsed = parseMentionTarget(el)
      if (!parsed) return
      cancelClose()
      if (anchorElRef.current === el) return
      if (pendingElRef.current === el) return
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current)
      pendingElRef.current = el
      openTimerRef.current = window.setTimeout(() => {
        pendingElRef.current = null
        if (!el.isConnected) return
        clearAnchorHighlight()
        anchorElRef.current = el
        el.classList.add('is-card-open')
        const nextCoords = computePopoverCoords(el, popoverRef.current, parsed.context)
        setCoords(nextCoords)
        claimActiveCard(instanceId)
        const cached = getCachedProfile(parsed.target.kind, parsed.target.handle)
        setProfile(cached)
        setActive({ user: parsed.target, context: parsed.context, anchor: el })
        const rid = ++reqIdRef.current
        void loadProfileWithCache(parsed.target.kind, parsed.target.handle)
          .then(data => {
            if (reqIdRef.current === rid && anchorElRef.current === el) {
              setProfile(data)
            }
          })
          .catch(() => {})
      }, 170)
    }

    const onMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      const anchor = target?.closest<HTMLAnchorElement>('a.md-mention[data-mention-handle]')
      if (!anchor) return
      const related = e.relatedTarget as Node | null
      if (related && anchor.contains(related)) return
      openForAnchor(anchor)
    }

    const onMouseOut = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      const anchor = target?.closest<HTMLAnchorElement>('a.md-mention[data-mention-handle]')
      if (!anchor) return
      const related = e.relatedTarget as Node | null
      if (related && (anchor.contains(related) || popoverRef.current?.contains(related))) return
      if (pendingElRef.current === anchor || anchorElRef.current === anchor) {
        scheduleClose()
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null
      const anchor = target?.closest<HTMLAnchorElement>('a.md-mention[data-mention-handle]')
      if (!anchor) return
      openForAnchor(anchor)
    }

    const onFocusOut = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null
      const anchor = target?.closest<HTMLAnchorElement>('a.md-mention[data-mention-handle]')
      if (!anchor) return
      const related = e.relatedTarget as Node | null
      if (related && (anchor.contains(related) || popoverRef.current?.contains(related))) return
      if (pendingElRef.current === anchor || anchorElRef.current === anchor) {
        scheduleClose()
      }
    }

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return
      }
      const target = e.target as HTMLElement | null
      const anchor = target?.closest<HTMLAnchorElement>('a.md-mention[data-mention-handle]')
      if (!anchor) return
      const href = anchor.getAttribute('href')
      if (anchor.dataset.mentionKind === 'ai' || href === '#ai-assistant') {
        e.preventDefault()
        closeImmediate()
        navigate('/u/ai')
        return
      }
      if (!href || !href.startsWith('/')) return
      e.preventDefault()
      closeImmediate()
      navigate(href)
    }

    document.addEventListener('mouseover', onMouseOver)
    document.addEventListener('mouseout', onMouseOut)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    document.addEventListener('click', onClick)
    return () => {
      document.removeEventListener('mouseover', onMouseOver)
      document.removeEventListener('mouseout', onMouseOut)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('click', onClick)
    }
  }, [cancelClose, clearAnchorHighlight, closeImmediate, instanceId, scheduleClose])

  useLayoutEffect(() => {
    if (!active) return
    updatePosition()
    const pop = popoverRef.current
    if (!pop || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => updatePosition())
    ro.observe(pop)
    return () => ro.disconnect()
  }, [active, profile, updatePosition])

  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeImmediate()
    }
    const onPop = () => closeImmediate()
    const onScroll = () => {
      if (!anchorElRef.current?.isConnected) {
        closeImmediate()
        return
      }
      updatePosition()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('popstate', onPop)
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [active, closeImmediate, updatePosition])

  if (!active) return null

  return (
    <UserCardPopoverView
      popoverRef={popoverRef}
      user={active.user}
      profile={profile}
      language={language}
      context={active.context}
      coords={coords}
      onMouseEnter={cancelClose}
      onMouseLeave={scheduleClose}
      onCloseImmediate={closeImmediate}
    />
  )
}
