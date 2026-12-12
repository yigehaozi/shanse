import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import QRCode from 'qrcode'
import { RoleBadge } from '../components/RoleBadge'
import { UidBadge } from '../components/UidBadge'
import { SwissConfirmDialog, SwissDialog } from '../components/SwissDialogs'
import { SwissFileUpload } from '../components/SwissFileUpload'
import { SwissPagination } from '../components/SwissPagination'
import { SwissSelect, type SwissSelectOption } from '../components/SwissSelect'
import { ThemePickerBody } from '../components/ThemeMenu'
import { toast } from '../components/SwissToast'
import { useTheme } from '../hooks/useTheme'
import { getThemeUiCopy } from '../utils/i18n-theme'
import {
  ArcadeGridIcon,
  ArrowUpRightIcon,
  BagSatchelIcon,
  BookmarkFlagIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CirclesQuadIcon,
  CopyIcon,
  IdCardIcon,
  InboxIcon,
  LinkChainIcon,
  LogoutIcon,
  MarketStoreIcon,
  MedalRibbonIcon,
  NavDashboardIcon,
  NavShieldIcon,
  PlusIcon,
  QrMatrixIcon,
  RefreshIcon,
  ShanshiCoinIcon,
  SlidersIcon,
  UserIcon,
  VaultLockIcon,
} from '../components/SwissIcons'
import { ApiError, GuestbookAvatar } from '../guestbook/shared'
import { Link } from '../router'
import {
  getCirclesI18n,
  getCirclesUiExtras,
  getMemberInviteI18n,
  mapAuthError,
  mapInviteStatusText,
} from '../utils/i18n-circles'
import {
  getNotifPrefsCopy,
  type NotificationPrefSubkey,
} from '../utils/i18n-notif-prefs'
import { getLocaleTag, type Language } from '../utils/languages'
import {
  beginAjaxActivity,
  getAjaxCache,
  setAjaxCache,
  userCacheScope,
} from '../utils/ajaxCache'
import { syncBookmarksWithServer } from '../blog/bookmarks'
import { fetchMyForum } from '../circles/circlesApi'
import {
  acceptLatestLegalPolicy,
  createMyInvite,
  disableMember2FA,
  enableMember2FA,
  fetchMemberProfile,
  fetchMemberSessions,
  fetchMyInvites,
  requestEmailChange,
  revokeMemberSession,
  revokeMyInvite,
  setupMember2FA,
  updateMemberPassword,
  updateMemberProfile,
  updateNotificationPrefs,
  uploadMemberAvatar,
  type MemberInviteItem,
  type MemberSessionItem,
  type MyInvitesResponse,
  type NotificationPrefs,
} from './authApi'
import { listMyPasskeys } from './passkeyClient'
import { getAccountCenterCopy } from './accountCenterI18n'
import {
  AccountOverviewTab,
  type AccountForumCounts,
  type AccountLibrarySnapshot,
  type AccountTabKey,
} from './AccountOverviewTab'
import { AccountForumTab } from './AccountForumTab'
import { AccountLibraryTab } from './AccountLibraryTab'
import { AccountOAuthPanel } from './AccountOAuthPanel'
import { AccountPasskeysPanel } from './AccountPasskeysPanel'
import { getOAuthUiCopy } from './oauthI18n'
import { getPasskeyUiCopy } from '../utils/i18n-passkeys'
import { getSyncLibraryCopy } from '../utils/i18n-sync'
import { useAuth } from './AuthContext'
import { LEGAL_POLICY_VERSION } from '../legal/legalTypes'
import { LEGAL_UI_I18N } from '../legal/legalUiI18n'
import { EconomyWalletTab } from '../economy/EconomyWalletTab'
import { CoinLevelBadge, CustomSealBadge } from '../economy/CoinLevelBadge'
import { getCardThemeClass, resolveSealTone, StyledUserName } from '../economy/UserCosmetics'
import { EquippedMedalsRow, FramedAvatar } from '../economy/MedalBadge'
import {
  emitRewardToast,
  fetchEconomySummary,
  performDailyCheckinApi,
  subscribeEconomyChange,
  useEconomyConfig,
  type EconomySummary,
} from '../economy/economyApi'
import { getEconomyCopy, getShanshiHubCopy, resolveEconomyError } from '../utils/i18n-economy'
import { getUtilityItemsCopy } from '../utils/i18n-utility-items'
import './auth.css'

const INVITE_API_ERRORS = new Set([
  'invite_quota_exceeded',
  'invite_active_limit',
  'invite_max_uses_per_link_exceeded',
  'member_invites_disabled',
  'invite_admin_only',
  'inviter_unavailable',
])

const INVITE_EXTRAS_I18N: Record<
  Language,
  {
    retryLoad: string
    perLinkCapErr: (cap: number) => string
    capSummary: (cap: number, active: number, maxActive: number) => string
  }
> = {
  zh: {
    retryLoad: '重试加载',
    perLinkCapErr: (cap) => `单条邀请链接最多允许 ${cap} 人使用`,
    capSummary: (cap, active, maxActive) => `（单条最多 ${cap} 人 · 生效中 ${active}/${maxActive} 条）`,
  },
  'zh-TW': {
    retryLoad: '重試載入',
    perLinkCapErr: (cap) => `單條邀請連結最多允許 ${cap} 人使用`,
    capSummary: (cap, active, maxActive) => `（單條最多 ${cap} 人 · 生效中 ${active}/${maxActive} 條）`,
  },
  en: {
    retryLoad: 'Retry',
    perLinkCapErr: (cap) => `Max ${cap} uses per invite link`,
    capSummary: (cap, active, maxActive) => ` (Max ${cap}/link · Active ${active}/${maxActive})`,
  },
  ja: {
    retryLoad: '再読み込み',
    perLinkCapErr: (cap) => `1つの招待リンクは最大 ${cap} 名まで利用できます`,
    capSummary: (cap, active, maxActive) => `（1リンク最大 ${cap} 名 · 有効 ${active}/${maxActive} 件）`,
  },
  ko: {
    retryLoad: '다시 시도',
    perLinkCapErr: (cap) => `초대 링크당 최대 ${cap}명까지 사용할 수 있습니다`,
    capSummary: (cap, active, maxActive) => ` (링크당 최대 ${cap}명 · 활성 ${active}/${maxActive})`,
  },
  ru: {
    retryLoad: 'Повторить',
    perLinkCapErr: (cap) => `Максимум ${cap} активаций на одну ссылку`,
    capSummary: (cap, active, maxActive) => ` (Макс. ${cap}/ссылка · Активных ${active}/${maxActive})`,
  },
  fr: {
    retryLoad: 'Réessayer',
    perLinkCapErr: (cap) => `Maximum ${cap} utilisations par lien d’invitation`,
    capSummary: (cap, active, maxActive) => ` (Max ${cap}/lien · Actifs ${active}/${maxActive})`,
  },
  de: {
    retryLoad: 'Erneut laden',
    perLinkCapErr: (cap) => `Maximal ${cap} Nutzungen pro Einladungslink`,
    capSummary: (cap, active, maxActive) => ` (Max. ${cap}/Link · Aktiv ${active}/${maxActive})`,
  },
  es: {
    retryLoad: 'Reintentar',
    perLinkCapErr: (cap) => `Máximo ${cap} usos por enlace de invitación`,
    capSummary: (cap, active, maxActive) => ` (Máx. ${cap}/enlace · Activos ${active}/${maxActive})`,
  },
  pt: {
    retryLoad: 'Tentar novamente',
    perLinkCapErr: (cap) => `Máximo de ${cap} usos por link de convite`,
    capSummary: (cap, active, maxActive) => ` (Máx. ${cap}/link · Ativos ${active}/${maxActive})`,
  },
}

function parseAccountTab(search?: string): AccountTabKey {
  const qsStr =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : ''
  const raw = new URLSearchParams(qsStr).get('tab')
  if (raw === 'forum') return 'circles'
  if (
    raw === 'overview' ||
    raw === 'profile' ||
    raw === 'wallet' ||
    raw === 'library' ||
    raw === 'security' ||
    raw === 'prefs' ||
    raw === 'circles' ||
    raw === 'invites'
  ) {
    return raw
  }
  return 'overview'
}

export function AccountPage({
  language,
  search,
}: {
  language: Language
  search?: string
}) {
  const dict = getCirclesI18n(language)
  const t = dict.profile
  const authT = dict.auth
  const notifT = dict.notifications
  const legalUi = LEGAL_UI_I18N[language] || LEGAL_UI_I18N.en
  const themeCopy = getThemeUiCopy(language)
  const oauthCopy = getOAuthUiCopy(language)
  const centerCopy = getAccountCenterCopy(language)
  const hubCopy = getShanshiHubCopy(language)
  const { mode: themeMode, skin: themeSkin, setMode: setThemeMode, setSkin: setThemeSkin } = useTheme()
  const invT = getMemberInviteI18n(language)
  const ecoCopy = getEconomyCopy(language)
  const ecoCfg = useEconomyConfig()
  const {
    user,
    unreadCount,
    oauthConfig,
    openAuthModal,
    refreshSession,
    signOut,
  } = useAuth()

  const ecoEnabled = ecoCfg?.enabled !== false
  const arcadeEnabled = ecoEnabled && ecoCfg?.games?.enabled !== false
  const currencySymbol = ecoCfg?.currencySymbol || 'SS'

  const [tab, setTab] = useState<AccountTabKey>(() => parseAccountTab(search))
  const [loading, setLoading] = useState(true)
  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [customAvatarUrl, setCustomAvatarUrl] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [emailPw, setEmailPw] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    inappReplies: true,
    inappMentions: true,
    inappGovernance: true,
    inappEconomy: true,
    emailReplies: true,
    emailMentions: true,
    emailGovernance: true,
    emailEconomyEvents: true,
    emailEconomyDigest: false,
    disabledTypes: [],
  })
  const [openPrefGroups, setOpenPrefGroups] = useState<{
    replies: boolean
    governance: boolean
    economy: boolean
  }>({
    replies: true,
    governance: true,
    economy: true,
  })
  const [circles, setCircles] = useState<
    Array<{
      id: string
      slug: string
      name: string
      tagline: string
      avatarUrl: string
      visibility: string
      memberCount: number
      threadCount: number
      role: string
      status: string
    }>
  >([])
  const [sessions, setSessions] = useState<MemberSessionItem[]>([])
  const [sessionsExpanded, setSessionsExpanded] = useState(false)
  const [sessionsPage, setSessionsPage] = useState(1)
  const sessionsPanelRef = useRef<HTMLElement | null>(null)
  const mobileTabsRef = useRef<HTMLElement | null>(null)
  const SESSIONS_PAGE_SIZE = 5
  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => Number(Boolean(b.current)) - Number(Boolean(a.current))),
    [sessions],
  )
  const otherSessionsCount = Math.max(0, sortedSessions.length - 1)
  const sessionsTotalPages = Math.max(1, Math.ceil(sortedSessions.length / SESSIONS_PAGE_SIZE))
  const safeSessionsPage = Math.max(1, Math.min(sessionsPage, sessionsTotalPages))
  const pagedSessions = useMemo(
    () =>
      sortedSessions.slice(
        (safeSessionsPage - 1) * SESSIONS_PAGE_SIZE,
        safeSessionsPage * SESSIONS_PAGE_SIZE,
      ),
    [sortedSessions, safeSessionsPage],
  )
  const visibleSessions = sessionsExpanded ? pagedSessions : sortedSessions.slice(0, 1)

  const [inviteData, setInviteData] = useState<MyInvitesResponse | null>(null)
  const [confirmingLegal, setConfirmingLegal] = useState(false)
  const [inviteLoadError, setInviteLoadError] = useState('')
  const [inviteMaxUses, setInviteMaxUses] = useState(1)
  const [inviteExpireDays, setInviteExpireDays] = useState('')
  const [inviteNote, setInviteNote] = useState('')
  const [inviteBusy, setInviteBusy] = useState(false)
  const [latestInvite, setLatestInvite] = useState<MemberInviteItem | null>(null)
  const [qrModal, setQrModal] = useState<{ code: string; url: string; dataUrl: string } | null>(null)
  const [revokeTarget, setRevokeTarget] = useState<MemberInviteItem | null>(null)
  const [revokingInvite, setRevokingInvite] = useState(false)
  const [totpSetup, setTotpSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null)
  const [totpCode, setTotpCode] = useState('')
  const [disablePw, setDisablePw] = useState('')
  const [disableCode, setDisableCode] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  // Overview & Sidebar live aggregates (SWR cached per user)
  const [passkeyCount, setPasskeyCount] = useState<number | null>(null)
  const [ecoSummary, setEcoSummary] = useState<EconomySummary | null>(null)
  const [checkingIn, setCheckingIn] = useState(false)
  const [librarySnapshot, setLibrarySnapshot] = useState<AccountLibrarySnapshot | null>(null)
  const [forumCounts, setForumCounts] = useState<AccountForumCounts | null>(null)

  const selectTab = useCallback((nextTab: AccountTabKey) => {
    setTab(nextTab)
    if (typeof window !== 'undefined') {
      const targetUrl = nextTab === 'overview' ? '/me' : `/me?tab=${encodeURIComponent(nextTab)}`
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.history.replaceState(null, '', targetUrl)
      }
    }
  }, [])

  useEffect(() => {
    if (search !== undefined) {
      const nextTab = parseAccountTab(search)
      setTab(nextTab)
    }
  }, [search])

  // Horizontally center the active mobile tab inside the scrollable strip (without vertical page jump)
  useEffect(() => {
    const strip = mobileTabsRef.current
    if (!strip) return
    const activeBtn = strip.querySelector<HTMLElement>('.acc-mobile-tab.is-active')
    if (!activeBtn) return
    const targetLeft = Math.max(
      0,
      activeBtn.offsetLeft - strip.clientWidth / 2 + activeBtn.clientWidth / 2,
    )
    if (typeof strip.scrollTo === 'function') {
      strip.scrollTo({ left: targetLeft, behavior: 'smooth' })
    } else {
      strip.scrollLeft = targetLeft
    }
  }, [tab])

  // Load core account state + lightweight overview aggregates
  useEffect(() => {
    if (!user) {
      setLoading(false)
      return
    }
    const ac = new AbortController()
    const scope = userCacheScope(user.id)
    const libCacheKey = `acc:library:${scope}`
    const cachedLib = getAjaxCache<{
      bookmarks: Awaited<ReturnType<typeof syncBookmarksWithServer>>
      highlights: unknown[]
      drafts: unknown[]
    }>(libCacheKey, { allowStale: true })
    if (cachedLib) {
      setLibrarySnapshot({
        bookmarks: cachedLib.bookmarks || [],
        highlightsCount: Array.isArray(cachedLib.highlights) ? cachedLib.highlights.length : 0,
        draftsCount: Array.isArray(cachedLib.drafts) ? cachedLib.drafts.length : 0,
      })
    }

    setInviteLoadError('')
    const doneAjax = beginAjaxActivity()

    Promise.all([
      fetchMemberProfile(),
      fetchMemberSessions(),
      fetchMyInvites()
        .then((data) => ({ ok: true as const, data }))
        .catch((err) => ({ ok: false as const, err })),
      listMyPasskeys().catch(() => null),
      ecoEnabled ? fetchEconomySummary().catch(() => null) : Promise.resolve(null),
      Promise.all([
        syncBookmarksWithServer().catch(() => []),
        fetch('/api/me/highlights', { credentials: 'same-origin', signal: ac.signal })
          .then((r) => (r.ok ? r.json() : { highlights: [] }))
          .catch(() => ({ highlights: [] })),
        fetch('/api/me/drafts', { credentials: 'same-origin', signal: ac.signal })
          .then((r) => (r.ok ? r.json() : { drafts: [] }))
          .catch(() => ({ drafts: [] })),
      ]).catch(() => null),
      fetchMyForum({ tab: 'threads', page: 1, pageSize: 15 }, ac.signal).catch(() => null),
    ])
      .then(([prof, sess, invOutcome, pkList, ecoRes, libTuple, forumRes]) => {
        if (ac.signal.aborted) return
        setDisplayName(prof.user.displayName || '')
        setBio(prof.user.bio || '')
        setAvatarUrl(prof.user.avatarUrl || '')
        setCustomAvatarUrl(prof.user.customAvatarUrl || '')
        setPrefs(prof.prefs)
        setCircles(prof.joinedCircles || prof.circles || [])
        setSessions(sess.sessions || [])

        if (invOutcome.ok) {
          const invRes = invOutcome.data
          setInviteData(invRes)
          setInviteLoadError('')
          if (
            !invRes.summary.isUnlimited &&
            typeof invRes.summary.remainingQuota === 'number' &&
            invRes.summary.remainingQuota >= 1
          ) {
            setInviteMaxUses((prev) => Math.max(1, Math.min(prev, invRes.summary.remainingQuota!)))
          }
        } else {
          const apiErr = invOutcome.err as ApiError
          setInviteLoadError(apiErr?.code || apiErr?.message || 'unavailable')
        }

        if (Array.isArray(pkList)) {
          setPasskeyCount(pkList.length)
        }
        if (ecoRes) {
          setEcoSummary(ecoRes)
        }
        if (libTuple) {
          const [bmList, hlRes, drRes] = libTuple
          const nextHighlights = Array.isArray(hlRes?.highlights) ? hlRes.highlights : []
          const nextDrafts = Array.isArray(drRes?.drafts) ? drRes.drafts : []
          setAjaxCache(libCacheKey, {
            bookmarks: bmList,
            highlights: nextHighlights,
            drafts: nextDrafts,
          })
          setLibrarySnapshot({
            bookmarks: bmList,
            highlightsCount: nextHighlights.length,
            draftsCount: nextDrafts.length,
          })
        }
        if (forumRes) {
          setAjaxCache(`acc:forum:${scope}:threads:1`, forumRes)
          if (forumRes.counts) setForumCounts(forumRes.counts)
        }
      })
      .catch(() => {})
      .finally(() => {
        doneAjax()
        if (!ac.signal.aborted) setLoading(false)
      })

    return () => ac.abort()
  }, [user?.id, ecoEnabled])

  // Keep Overview economy summary live when user checks in / buys / upgrades anywhere
  useEffect(() => {
    if (!user || !ecoEnabled) return
    return subscribeEconomyChange(() => {
      void fetchEconomySummary()
        .then(setEcoSummary)
        .catch(() => {})
    })
  }, [user?.id, ecoEnabled])

  const handleOverviewCheckin = useCallback(async () => {
    if (checkingIn) return
    setCheckingIn(true)
    try {
      const res = await performDailyCheckinApi()
      const gained = Number(res.reward || 0)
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
        delta: gained,
        unit: currencySymbol,
        meta: res.streakFrozen ? `${baseMeta} · ${uCopy.checkinFrozenTag}` : baseMeta,
        icon: 'coin',
      })
      const nextSum = await fetchEconomySummary().catch(() => null)
      if (nextSum) setEcoSummary(nextSum)
      void refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setCheckingIn(false)
    }
  }, [checkingIn, currencySymbol, ecoCopy, language, refreshSession])

  if (!user) {
    return (
      <div className="auth-gate-page">
        <section className="auth-standalone">
          <div className="auth-standalone-head">
            <h1>{t.accountTitle}</h1>
          </div>
          <div className="auth-standalone-body">
            <div className="auth-alert">{authT.loginTitle}</div>
            <div className="auth-actions">
              <button
                type="button"
                className="auth-btn is-primary"
                onClick={() => openAuthModal('login')}
              >
                {dict.nav.login}
              </button>
              <button
                type="button"
                className="auth-btn"
                onClick={() => openAuthModal('register')}
              >
                {dict.nav.register}
              </button>
            </div>
          </div>
        </section>
      </div>
    )
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await updateMemberProfile({ displayName: displayName.trim(), bio })
      await refreshSession()
      toast.success(t.saved)
    } catch (err) {
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    } finally {
      setBusy(false)
    }
  }

  const handleAvatarFile = async (file: File) => {
    setUploadingAvatar(true)
    try {
      const res = await uploadMemberAvatar(file)
      setAvatarUrl(res.url)
      setCustomAvatarUrl(res.url)
      await refreshSession()
      toast.success(t.saved)
    } catch (err) {
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleRequestEmailChange = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await requestEmailChange({ newEmail: newEmail.trim(), currentPassword: emailPw })
      setNewEmail('')
      setEmailPw('')
      toast.success(t.emailChangeSent)
    } catch (err) {
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    } finally {
      setBusy(false)
    }
  }

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const hasPw = user?.hasPassword !== false
    try {
      await updateMemberPassword(
        hasPw ? { currentPassword, newPassword } : { newPassword },
      )
      setCurrentPassword('')
      setNewPassword('')
      if (!hasPw) await refreshSession()
      toast.success(hasPw ? t.passwordUpdated : oauthCopy.setPasswordSuccess)
    } catch (err) {
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    } finally {
      setBusy(false)
    }
  }

  const handleSetup2FA = async () => {
    setBusy(true)
    try {
      const res = await setupMember2FA()
      const qrDataUrl = await QRCode.toDataURL(res.otpauthUrl, { width: 180, margin: 1 })
      setTotpSetup({ secret: res.secret, qrDataUrl })
    } catch (err) {
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    } finally {
      setBusy(false)
    }
  }

  const handleEnable2FA = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await enableMember2FA(totpCode.trim())
      setRecoveryCodes(res.recoveryCodes || [])
      setTotpSetup(null)
      setTotpCode('')
      await refreshSession()
      toast.success(t.twoFactorEnabled)
    } catch (err) {
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    } finally {
      setBusy(false)
    }
  }

  const handleDisable2FA = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await disableMember2FA({ password: disablePw, code: disableCode.trim() })
      setDisablePw('')
      setDisableCode('')
      setRecoveryCodes([])
      await refreshSession()
      toast.success(t.saved)
    } catch (err) {
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    } finally {
      setBusy(false)
    }
  }

  const handleRevokeSession = async (id: string) => {
    try {
      await revokeMemberSession(id)
      const sess = await fetchMemberSessions()
      const nextSessions = sess.sessions || []
      setSessions(nextSessions)
      if (id === 'others' || nextSessions.length <= 1) {
        setSessionsExpanded(false)
        setSessionsPage(1)
      } else {
        const nextTotalPages = Math.max(1, Math.ceil(nextSessions.length / SESSIONS_PAGE_SIZE))
        setSessionsPage((prev) => Math.max(1, Math.min(prev, nextTotalPages)))
      }
      toast.success(t.saved)
    } catch (err) {
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    }
  }

  const notifPrefsCopy = getNotifPrefsCopy(language)

  type BooleanPrefKey = Exclude<keyof NotificationPrefs, 'disabledTypes'>

  const handleTogglePref = async (key: BooleanPrefKey) => {
    const nextVal = !prefs[key]
    const updated = { ...prefs, [key]: nextVal }
    setPrefs(updated)
    try {
      const res = await updateNotificationPrefs({ [key]: nextVal })
      if (res?.prefs) setPrefs(res.prefs)
      toast.success(notifT.prefsSaved, 2000)
    } catch (err) {
      setPrefs(prefs)
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    }
  }

  const handleToggleSubPref = async (subkey: NotificationPrefSubkey) => {
    const prevList = Array.isArray(prefs.disabledTypes) ? prefs.disabledTypes : []
    const isCurrentlyDisabled = prevList.includes(subkey)
    const nextDisabled: NotificationPrefSubkey[] = isCurrentlyDisabled
      ? prevList.filter((k) => k !== subkey)
      : [...prevList, subkey]
    const updated: NotificationPrefs = { ...prefs, disabledTypes: nextDisabled }
    setPrefs(updated)
    try {
      const res = await updateNotificationPrefs({ disabledTypes: nextDisabled })
      if (res?.prefs) setPrefs(res.prefs)
      toast.success(notifT.prefsSaved, 2000)
    } catch (err) {
      setPrefs(prefs)
      toast.error(mapAuthError((err as ApiError).code || (err as ApiError).message, authT.errors))
    }
  }

  const getFullInviteUrl = (item: Pick<MemberInviteItem, 'code' | 'invitePath'>) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const path = item.invitePath || `/i/${encodeURIComponent(item.code)}`
    return `${origin}${path}`
  }

  const handleCopyInviteUrl = (item: Pick<MemberInviteItem, 'code' | 'invitePath'>) => {
    const fullUrl = getFullInviteUrl(item)
    void navigator.clipboard?.writeText(fullUrl)
    toast.success(invT.copiedLink)
  }

  const handleOpenInviteQr = async (item: Pick<MemberInviteItem, 'code' | 'invitePath'>) => {
    const fullUrl = getFullInviteUrl(item)
    try {
      const dataUrl = await QRCode.toDataURL(fullUrl, { width: 220, margin: 1 })
      setQrModal({ code: item.code, url: fullUrl, dataUrl })
    } catch {
      toast.error(authT.errors.generic)
    }
  }

  const handleCreateMyInvite = async (e: FormEvent) => {
    e.preventDefault()
    if (!inviteData?.summary.canCreate) return
    setInviteBusy(true)
    try {
      const payload: { maxUses?: number; expireDays?: number; note?: string } = {
        maxUses: Math.max(1, Math.floor(inviteMaxUses || 1)),
        note: inviteNote.trim(),
      }
      if (inviteExpireDays !== '') {
        payload.expireDays = Number(inviteExpireDays)
      }
      const res = await createMyInvite(payload)
      setLatestInvite(res.invite)
      setInviteNote('')
      setInviteData((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              invites: [res.invite, ...prev.invites],
            }
          : { summary: res.summary, invites: [res.invite], invitees: [] },
      )
      if (!res.summary.isUnlimited && typeof res.summary.remainingQuota === 'number') {
        const nextCap = Math.min(
          res.summary.maxUsesPerLink ?? 100,
          Math.max(1, res.summary.remainingQuota),
        )
        setInviteMaxUses(Math.max(1, Math.min(inviteMaxUses, nextCap)))
      }
      toast.success(invT.createdToast)
    } catch (err) {
      const apiErr = err as ApiError
      const errCode = apiErr.code || apiErr.message
      toast.error(
        errCode === 'invite_max_uses_per_link_exceeded'
          ? (INVITE_EXTRAS_I18N[language] || INVITE_EXTRAS_I18N.en).perLinkCapErr(perLinkCap)
          : INVITE_API_ERRORS.has(errCode)
            ? mapInviteStatusText(errCode, invT)
            : mapAuthError(errCode, authT.errors),
      )
    } finally {
      setInviteBusy(false)
    }
  }

  const handleConfirmRevokeInvite = async () => {
    if (!revokeTarget) return
    setRevokingInvite(true)
    try {
      const res = await revokeMyInvite(revokeTarget.id)
      const revokedId = revokeTarget.id
      const nowIso = new Date().toISOString()
      setInviteData((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              invites: prev.invites.map((it) =>
                it.id === revokedId ? { ...it, status: 'revoked', revokedAt: nowIso } : it,
              ),
            }
          : prev,
      )
      if (latestInvite?.id === revokedId) setLatestInvite(null)
      setRevokeTarget(null)
      toast.success(invT.revokedToast)
      void fetchMyInvites()
        .then(setInviteData)
        .catch(() => {})
    } catch (err) {
      const apiErr = err as ApiError
      const errCode = apiErr.code || apiErr.message
      toast.error(
        INVITE_API_ERRORS.has(errCode)
          ? mapInviteStatusText(errCode, invT)
          : mapAuthError(errCode, authT.errors),
      )
    } finally {
      setRevokingInvite(false)
    }
  }

  const invSummary = inviteData?.summary ?? null
  const expireOptions: SwissSelectOption[] = (() => {
    const defDays = invSummary?.defaultExpireDays ?? 7
    const isStaff = user.role !== 'member'
    const opts: SwissSelectOption[] = [{ value: '', label: invT.expireDefault(defDays) }]
    const allDays = [1, 3, 7, 14, 30, 90]
    const candidates = isStaff || defDays === 0 ? allDays : allDays.filter((d) => d < defDays)
    for (const d of candidates) {
      if (d === defDays) continue
      opts.push({ value: String(d), label: invT.expireDaysOpt(d) })
    }
    if (isStaff && defDays > 0) {
      opts.push({ value: '0', label: invT.expireNever })
    }
    return opts
  })()

  const perLinkCap = invSummary?.maxUsesPerLink ?? 100
  const maxAllowedUses = invSummary
    ? invSummary.isUnlimited
      ? Math.min(100, perLinkCap)
      : Math.max(1, Math.min(100, perLinkCap, invSummary.remainingQuota ?? 1))
    : 1

  const reloadInvites = async () => {
    setInviteLoadError('')
    try {
      const invRes = await fetchMyInvites()
      setInviteData(invRes)
    } catch (err) {
      const apiErr = err as ApiError
      setInviteLoadError(apiErr?.code || apiErr?.message || 'unavailable')
    }
  }

  const getTabTitle = (key: AccountTabKey): string => {
    if (key === 'overview') return centerCopy.tabs.overview
    if (key === 'prefs') return centerCopy.tabs.prefs
    if (key === 'wallet') return ecoCopy.walletTab
    if (key === 'library') return getSyncLibraryCopy(language).tabLabel
    if (key === 'invites') return invT.tabLabel
    return t.accountTabs[key]
  }

  const getTabIcon = (key: AccountTabKey, size = 14): ReactNode => {
    switch (key) {
      case 'overview':
        return <NavDashboardIcon size={size} />
      case 'profile':
        return <UserIcon size={size} />
      case 'prefs':
        return <SlidersIcon size={size} />
      case 'wallet':
        return <ShanshiCoinIcon size={size} />
      case 'circles':
        return <CirclesQuadIcon size={size} />
      case 'library':
        return <BookmarkFlagIcon size={size} />
      case 'security':
        return <NavShieldIcon size={size} />
      case 'invites':
        return <LinkChainIcon size={size} />
    }
  }

  const mapStatusBadgeLabel = (st: MemberInviteItem['status']) => {
    if (st === 'active') return invT.statusActive
    if (st === 'expired') return invT.statusExpired
    if (st === 'exhausted') return invT.statusExhausted
    return invT.statusRevoked
  }

  const profileHref =
    user.role === 'member'
      ? `/u/${encodeURIComponent(user.username)}`
      : `/authors/${encodeURIComponent(user.username)}`

  const libraryTotal = librarySnapshot
    ? librarySnapshot.bookmarks.length +
      librarySnapshot.highlightsCount +
      librarySnapshot.draftsCount
    : 0
  const forumCountBadge = forumCounts
    ? forumCounts.threads + forumCounts.boards
    : circles.length
  const securityNeedsAttention = !user.emailVerified || Boolean(user.needsLegalReaccept)
  const securityAttentionCount =
    (user.emailVerified ? 0 : 1) +
    (user.totpEnabled ? 0 : 1) +
    (passkeyCount !== null && passkeyCount === 0 ? 1 : 0) +
    (user.needsLegalReaccept ? 1 : 0)

  const navGroups: Array<{ id: string; label: string; keys: AccountTabKey[] }> = [
    {
      id: 'personal',
      label: centerCopy.groups.personal,
      keys: ['overview', 'profile', 'prefs'],
    },
    {
      id: 'workspace',
      label: centerCopy.groups.workspace,
      keys: ecoEnabled ? ['wallet', 'circles', 'library'] : ['circles', 'library'],
    },
    {
      id: 'security',
      label: centerCopy.groups.security,
      keys: ['security', 'invites'],
    },
  ]

  const allTabKeys = navGroups.flatMap((g) => g.keys)

  const renderNavMeta = (key: AccountTabKey) => {
    if (key === 'wallet') {
      return (
        <span className="acc-nav-count is-wallet-balance">
          {Number(ecoSummary?.balance ?? user.coinBalance ?? 0).toLocaleString()} {currencySymbol}
        </span>
      )
    }
    if (key === 'circles' && forumCountBadge > 0) {
      return <span className="acc-nav-count">{forumCountBadge}</span>
    }
    if (key === 'library' && libraryTotal > 0) {
      return <span className="acc-nav-count">{libraryTotal}</span>
    }
    if (key === 'security' && securityNeedsAttention) {
      return <span className="acc-nav-alert-dot" aria-hidden="true" />
    }
    if (key === 'invites' && invSummary) {
      if (invSummary.invitedCount > 0) {
        return <span className="acc-nav-count">{invSummary.invitedCount}</span>
      }
      if (!invSummary.isUnlimited && invSummary.canCreate && (invSummary.remainingQuota ?? 0) > 0) {
        return <span className="acc-nav-count">{invSummary.remainingQuota}</span>
      }
    }
    return null
  }

  const scrollToSecuritySection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const renderMainHeadAction = () => {
    switch (tab) {
      case 'overview':
      case 'profile':
        return (
          <div className="acc-head-actions">
            <Link to={profileHref} className="auth-btn is-sm">
              <IdCardIcon size={12} />
              <span>{centerCopy.profile.viewPublicBtn}</span>
              <ArrowUpRightIcon size={11} />
            </Link>
            {ecoEnabled && tab === 'profile' && (
              <Link to="/shanshi?tab=bag" className="auth-btn is-sm">
                <BagSatchelIcon size={12} />
                <span>{centerCopy.quick.bag}</span>
              </Link>
            )}
          </div>
        )
      case 'wallet':
        return (
          <div className="acc-head-actions">
            <Link to="/shanshi" className="auth-btn is-sm is-primary">
              <MarketStoreIcon size={12} />
              <span>{hubCopy.hubNavLabel}</span>
              <ArrowUpRightIcon size={11} />
            </Link>
            <Link to="/shanshi?tab=bag" className="auth-btn is-sm">
              <BagSatchelIcon size={12} />
              <span>{centerCopy.quick.bag}</span>
            </Link>
          </div>
        )
      case 'circles':
        return (
          <div className="acc-head-actions">
            <Link to="/forum/new" className="auth-btn is-sm is-primary">
              <PlusIcon size={12} />
              <span>{centerCopy.quick.newTopic}</span>
            </Link>
            <Link to="/forum" className="auth-btn is-sm">
              <span>{centerCopy.quick.openForum}</span>
              <ArrowUpRightIcon size={11} />
            </Link>
          </div>
        )
      case 'library':
        return (
          <div className="acc-head-actions">
            <span className="acc-status-pill is-muted">
              <i className="acc-status-dot" aria-hidden="true" />
              <span>{centerCopy.library.totalCount(libraryTotal)}</span>
            </span>
          </div>
        )
      case 'security':
        return (
          <div className="acc-head-actions">
            <span className={`acc-status-pill${securityAttentionCount === 0 ? ' is-ok' : ' is-warn'}`}>
              <i className="acc-status-dot" aria-hidden="true" />
              <span>
                {securityAttentionCount === 0
                  ? centerCopy.security.statusStrong
                  : centerCopy.security.statusAttention(securityAttentionCount)}
              </span>
            </span>
          </div>
        )
      case 'prefs':
        return (
          <div className="acc-head-actions">
            <Link to="/notifications" className="auth-btn is-sm">
              <InboxIcon size={12} />
              <span>{dict.nav.notifications}</span>
              {unreadCount > 0 && (
                <span className="acc-tag is-alert">{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
            </Link>
          </div>
        )
      case 'invites':
        return (
          <div className="acc-head-actions">
            {ecoEnabled && invSummary && invSummary.modeAllowsCreate && !invSummary.isUnlimited && (
              <Link to="/shanshi?tab=shop&filter=privilege" className="auth-btn is-sm">
                <MarketStoreIcon size={12} />
                <span>{ecoCopy.accountInviteRedeemBtn}</span>
              </Link>
            )}
          </div>
        )
    }
  }

  return (
    <div className="acc-page">
      <div className="acc-console">
        {/* Left Sticky Compact Identity & 3-Group Control Rail */}
        <aside className="acc-sidebar">
          <div className="acc-sidebar-inner">
            <div className={`acc-side-profile${getCardThemeClass(user.cardTheme) ? ` ${getCardThemeClass(user.cardTheme)}` : ''}`}>
              <div className="acc-identity">
                <div className="acc-avatar">
                  <FramedAvatar frame={user.avatarFrame}>
                    <GuestbookAvatar seed={user.id} avatarUrl={avatarUrl} size={48} />
                  </FramedAvatar>
                </div>
                <div className="acc-meta">
                  <div className="acc-name-line">
                    <StyledUserName name={user.displayName || user.username} nameStyle={user.nameStyle} as="h1" />
                    {user.emailVerified ? (
                      <span
                        className="acc-verify-badge is-ok"
                        title={t.emailVerifiedTag}
                        aria-label={t.emailVerifiedTag}
                      >
                        <i className="acc-verify-dot" aria-hidden="true" />
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="acc-verify-badge is-warn"
                        data-sw-tip={t.emailUnverifiedTag}
                        aria-label={t.emailUnverifiedTag}
                        onClick={() => selectTab('security')}
                      >
                        <i className="acc-verify-dot" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="acc-handle-text">@{user.username}</div>
                </div>
              </div>

              <div className="acc-profile-id-row">
                <RoleBadge role={user.role} language={language} />
                {user.uid ? (
                  <UidBadge
                    uid={user.uid}
                    isVanity={user.isVanityUid}
                    label={user.uidLabel}
                    language={language}
                    copyable
                  />
                ) : null}
                {user.customSeal && user.customSealEnabled !== false && (
                  <CustomSealBadge seal={user.customSeal} tone={resolveSealTone(user.sealStyle)} />
                )}
              </div>

              {(user.coinLevelInfo || (user.equippedMedals && user.equippedMedals.length > 0)) && (
                <div className="acc-profile-honors">
                  {user.coinLevelInfo && (
                    <div className="acc-profile-level">
                      <CoinLevelBadge levelInfo={user.coinLevelInfo} lang={language} />
                    </div>
                  )}
                  {user.equippedMedals && user.equippedMedals.length > 0 && (
                    <div className="acc-profile-medals">
                      <EquippedMedalsRow medals={user.equippedMedals} language={language} size="sm" />
                    </div>
                  )}
                </div>
              )}

              {/* Mobile / Tablet Compact Quick Actions Strip (<= 899px) */}
              <div className="acc-mobile-quick-bar">
                <Link to={profileHref} className="acc-mq-btn">
                  <IdCardIcon size={12} />
                  <span>{centerCopy.quick.publicProfile}</span>
                </Link>
                <Link to="/notifications" className="acc-mq-btn">
                  <InboxIcon size={12} />
                  <span>{dict.nav.notifications}</span>
                  {unreadCount > 0 && (
                    <span className="acc-mq-dot">{unreadCount > 99 ? '99+' : unreadCount}</span>
                  )}
                </Link>
                {ecoEnabled && (
                  <Link to="/shanshi" className="acc-mq-btn">
                    <MarketStoreIcon size={12} />
                    <span>{hubCopy.hubNavLabel}</span>
                  </Link>
                )}
                <button
                  type="button"
                  className="acc-mq-btn is-danger"
                  onClick={() => {
                    void signOut()
                    toast.success(dict.nav.signOut)
                  }}
                >
                  <LogoutIcon size={12} />
                  <span>{dict.nav.signOut}</span>
                </button>
              </div>
            </div>

            {/* Desktop 3-Group Navigation (vertical) + Mobile Horizontal Scroll Strip */}
            <nav className="acc-side-nav" role="tablist" aria-label={t.accountTitle}>
              {navGroups.map((group) => (
                <div key={group.id} className="acc-nav-group">
                  <div className="acc-nav-group-label">{group.label}</div>
                  {group.keys.map((key) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={tab === key}
                      className={`acc-nav-btn${tab === key ? ' is-active' : ''}`}
                      onClick={() => selectTab(key)}
                    >
                      <span className="acc-nav-btn-main">
                        <span className="acc-nav-ico" aria-hidden="true">
                          {getTabIcon(key, 14)}
                        </span>
                        <span className="acc-nav-label">{getTabTitle(key)}</span>
                      </span>
                      {renderNavMeta(key)}
                    </button>
                  ))}
                </div>
              ))}
            </nav>

            {/* Mobile Flat Horizontal Tab Rail (<= 899px) */}
            <nav
              ref={mobileTabsRef}
              className="acc-mobile-tabs"
              role="tablist"
              aria-label={t.accountTitle}
            >
              {allTabKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={`acc-mobile-tab${tab === key ? ' is-active' : ''}`}
                  onClick={() => selectTab(key)}
                >
                  <span className="acc-nav-ico" aria-hidden="true">
                    {getTabIcon(key, 13)}
                  </span>
                  <span>{getTabTitle(key)}</span>
                  {key === 'security' && securityNeedsAttention && (
                    <span className="acc-nav-alert-dot" aria-hidden="true" />
                  )}
                </button>
              ))}
            </nav>

            {/* Desktop Compact 2x2 Quick Shortcuts + Dedicated Sign-out Footer */}
            <div className="acc-side-quick">
              <div className="acc-quick-heading">{centerCopy.quick.heading}</div>
              <div className="acc-quick-grid">
                <Link to={profileHref} className="acc-quick-tile">
                  <IdCardIcon size={13} />
                  <span>{centerCopy.quick.publicProfile}</span>
                </Link>
                <Link to="/notifications" className="acc-quick-tile">
                  <InboxIcon size={13} />
                  <span>{dict.nav.notifications}</span>
                  {unreadCount > 0 && (
                    <span className="acc-quick-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
                  )}
                </Link>
                {ecoEnabled && (
                  <Link to="/shanshi" className="acc-quick-tile">
                    <MarketStoreIcon size={13} />
                    <span>{hubCopy.hubNavLabel}</span>
                  </Link>
                )}
                {arcadeEnabled && (
                  <Link to="/arcade" className="acc-quick-tile">
                    <ArcadeGridIcon size={13} />
                    <span>{hubCopy.tabArcade}</span>
                  </Link>
                )}
              </div>
              <button
                type="button"
                className="acc-signout-btn"
                onClick={() => {
                  void signOut()
                  toast.success(dict.nav.signOut)
                }}
              >
                <LogoutIcon size={13} />
                <span>{dict.nav.signOut}</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Right Full-Width Modular Workspace Canvas */}
        <main className="acc-main">
          <div className="acc-main-inner">
            <header className="acc-main-head">
              <div className="acc-main-head-copy">
                <div className="acc-main-title-row">
                  <span className="acc-main-ico" aria-hidden="true">
                    {getTabIcon(tab, 16)}
                  </span>
                  <h2>{getTabTitle(tab)}</h2>
                </div>
                <p className="acc-main-sub">{centerCopy.subtitles[tab]}</p>
              </div>
              {renderMainHeadAction()}
            </header>

            {loading && !prefs ? (
              <div className="acc-card">
                <div className="acc-skeleton-stack" aria-busy="true">
                  <div className="acc-skeleton-row">
                    <span className="acc-skel-line is-title" />
                    <span className="acc-skel-line is-meta" />
                  </div>
                  <div className="acc-skeleton-row">
                    <span className="acc-skel-line is-title" />
                    <span className="acc-skel-line is-meta" />
                  </div>
                </div>
              </div>
            ) : (
              <>
                {tab === 'overview' && (
                  <AccountOverviewTab
                    language={language}
                    user={user}
                    ecoEnabled={ecoEnabled}
                    currencySymbol={currencySymbol}
                    inviteRewardAmount={ecoCfg?.rewards?.inviteInviter ?? 30}
                    unreadCount={unreadCount}
                    sessionsCount={sessions.length}
                    passkeyCount={passkeyCount}
                    inviteSummary={invSummary}
                    librarySnapshot={librarySnapshot}
                    forumCounts={forumCounts}
                    ecoSummary={ecoSummary}
                    checkingIn={checkingIn}
                    onDailyCheckin={() => void handleOverviewCheckin()}
                    onNavigateTab={selectTab}
                  />
                )}

                {tab === 'profile' && (
                  <div className="acc-tab-stack">
                    <div className="acc-profile-grid">
                      <form className="acc-card" onSubmit={handleSaveProfile}>
                        <div className="acc-card-head">
                          <div className="acc-card-head-main">
                            <span className="acc-card-ico" aria-hidden="true">
                              <UserIcon size={14} />
                            </span>
                            <h3>{centerCopy.profile.basicsTitle}</h3>
                          </div>
                        </div>

                        <div className="auth-field">
                          <label className="auth-label" htmlFor="acc-avatar">
                            {t.avatarUpload}
                          </label>
                          <SwissFileUpload
                            id="acc-avatar"
                            value={customAvatarUrl}
                            fallbackPreview={
                              <GuestbookAvatar
                                seed={user.id}
                                avatarUrl={avatarUrl}
                                frame={user.avatarFrame}
                                size={48}
                              />
                            }
                            aspect="square"
                            uploading={uploadingAvatar}
                            uploadLabel={t.avatarUpload}
                            uploadingLabel={dict.composer.uploading}
                            hint="PNG / JPG / WebP · ≤ 2MB"
                            onFileSelect={(file) => void handleAvatarFile(file)}
                          />
                        </div>

                        <div className="auth-field">
                          <label className="auth-label" htmlFor="acc-name">
                            {authT.displayNameLabel}
                          </label>
                          <input
                            id="acc-name"
                            className="auth-input"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            maxLength={48}
                            required
                          />
                        </div>

                        <div className="auth-field">
                          <div className="acc-field-head">
                            <label className="auth-label" htmlFor="acc-bio">
                              {t.bioLabel}
                            </label>
                            <span className="acc-char-counter eco-num">{bio.length} / 400</span>
                          </div>
                          <textarea
                            id="acc-bio"
                            className="auth-textarea"
                            value={bio}
                            onChange={(e) => setBio(e.target.value)}
                            maxLength={400}
                          />
                        </div>

                        <div className="auth-actions">
                          <span className="auth-hint">@{user.username}</span>
                          <button type="submit" className="auth-btn is-primary" disabled={busy}>
                            {t.saveProfile}
                          </button>
                        </div>
                      </form>

                      <aside className="acc-card acc-profile-preview-card">
                        <div className="acc-card-head">
                          <div className="acc-card-head-main">
                            <span className="acc-card-ico" aria-hidden="true">
                              <MedalRibbonIcon size={14} />
                            </span>
                            <h3>{centerCopy.profile.identityCardTitle}</h3>
                          </div>
                        </div>

                        <div className={`acc-live-pass${getCardThemeClass(user.cardTheme) ? ` ${getCardThemeClass(user.cardTheme)}` : ''}`}>
                          <div className="acc-live-pass-top">
                            <div className="acc-avatar is-preview">
                              <FramedAvatar frame={user.avatarFrame}>
                                <GuestbookAvatar seed={user.id} avatarUrl={avatarUrl} size={56} />
                              </FramedAvatar>
                            </div>
                            <div className="acc-live-pass-info">
                              <StyledUserName name={displayName.trim() || user.username} nameStyle={user.nameStyle} as="strong" />
                              <span>@{user.username}</span>
                            </div>
                          </div>

                          <div className="acc-live-pass-badges">
                            <RoleBadge role={user.role} language={language} />
                            {user.uid ? (
                              <UidBadge
                                uid={user.uid}
                                isVanity={user.isVanityUid}
                                label={user.uidLabel}
                                language={language}
                              />
                            ) : null}
                            {user.coinLevelInfo && (
                              <CoinLevelBadge levelInfo={user.coinLevelInfo} lang={language} />
                            )}
                            {user.customSeal && user.customSealEnabled !== false && (
                              <CustomSealBadge seal={user.customSeal} tone={resolveSealTone(user.sealStyle)} />
                            )}
                          </div>

                          {user.equippedMedals && user.equippedMedals.length > 0 && (
                            <div className="acc-live-pass-medals">
                              <EquippedMedalsRow
                                medals={user.equippedMedals}
                                language={language}
                                size="sm"
                              />
                            </div>
                          )}

                          {bio.trim() && <p className="acc-live-pass-bio">{bio.trim()}</p>}
                        </div>

                        <p className="auth-hint" style={{ margin: 0 }}>
                          {centerCopy.profile.identityCardDesc}
                        </p>

                        <div className="acc-live-pass-actions">
                          <Link to={profileHref} className="auth-btn is-sm">
                            <IdCardIcon size={12} />
                            <span>{centerCopy.profile.viewPublicBtn}</span>
                            <ArrowUpRightIcon size={11} />
                          </Link>
                          {ecoEnabled && (
                            <Link to="/shanshi?tab=bag" className="auth-btn is-sm is-primary">
                              <BagSatchelIcon size={12} />
                              <span>{centerCopy.profile.cosmeticsBtn}</span>
                            </Link>
                          )}
                        </div>
                      </aside>
                    </div>

                    <form className="acc-card" onSubmit={handleRequestEmailChange}>
                      <div className="acc-card-head">
                        <div className="acc-card-head-main">
                          <span className="acc-card-ico" aria-hidden="true">
                            <InboxIcon size={14} />
                          </span>
                          <div className="acc-card-head-text">
                            <h3>{t.changeEmailTitle}</h3>
                            <p className="acc-card-desc">{centerCopy.profile.emailSectionDesc}</p>
                          </div>
                        </div>
                        <span className={`acc-status-pill${user.emailVerified ? ' is-ok' : ' is-warn'}`}>
                          <i className="acc-status-dot" aria-hidden="true" />
                          <span>
                            {user.emailVerified ? t.emailVerifiedTag : t.emailUnverifiedTag}
                          </span>
                        </span>
                      </div>

                      <div className="acc-email-current-bar">
                        <span className="acc-email-current-label">
                          {centerCopy.profile.currentEmailLabel}
                        </span>
                        <strong className="acc-email-current-val">{user.email}</strong>
                      </div>

                      <div className="acc-grid-2">
                        <div className="auth-field">
                          <label className="auth-label" htmlFor="acc-new-email">
                            {t.newEmailLabel}
                          </label>
                          <input
                            id="acc-new-email"
                            type="email"
                            className="auth-input"
                            value={newEmail}
                            onChange={(e) => setNewEmail(e.target.value)}
                            required
                          />
                        </div>
                        <div className="auth-field">
                          <label className="auth-label" htmlFor="acc-email-pw">
                            {authT.currentPasswordLabel}
                          </label>
                          <input
                            id="acc-email-pw"
                            type="password"
                            className="auth-input"
                            value={emailPw}
                            onChange={(e) => setEmailPw(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                      <div className="auth-actions">
                        <span />
                        <button type="submit" className="auth-btn" disabled={busy}>
                          {t.sendEmailChange}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {tab === 'security' && (
                  <div className="acc-tab-stack">
                    {/* 4-Cell Security Posture Strip */}
                    <section className="acc-sec-posture" aria-label={centerCopy.overview.securityCardTitle}>
                      <button
                        type="button"
                        className="acc-sec-tile"
                        onClick={() => selectTab('profile')}
                      >
                        <span className="acc-sec-tile-label">{centerCopy.security.emailItem}</span>
                        <span className={`acc-status-pill${user.emailVerified ? ' is-ok' : ' is-warn'}`}>
                          <i className="acc-status-dot" aria-hidden="true" />
                          <span>{user.emailVerified ? t.emailVerifiedTag : t.emailUnverifiedTag}</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        className="acc-sec-tile"
                        onClick={() => scrollToSecuritySection('acc-sec-2fa')}
                      >
                        <span className="acc-sec-tile-label">{centerCopy.security.twoFaItem}</span>
                        <span className={`acc-status-pill${user.totpEnabled ? ' is-ok' : ' is-muted'}`}>
                          <i className="acc-status-dot" aria-hidden="true" />
                          <span>
                            {user.totpEnabled
                              ? centerCopy.security.enabled
                              : centerCopy.security.disabled}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        className="acc-sec-tile"
                        onClick={() => scrollToSecuritySection('acc-sec-passkeys')}
                      >
                        <span className="acc-sec-tile-label">{centerCopy.security.passkeyItem}</span>
                        <span className={`acc-status-pill${(passkeyCount ?? 0) > 0 ? ' is-ok' : ' is-muted'}`}>
                          <i className="acc-status-dot" aria-hidden="true" />
                          <span>
                            {passkeyCount === null
                              ? '—'
                              : passkeyCount > 0
                                ? centerCopy.security.passkeyCount(passkeyCount)
                                : centerCopy.security.passkeyEmpty}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        className="acc-sec-tile"
                        onClick={() => scrollToSecuritySection('acc-sec-legal')}
                      >
                        <span className="acc-sec-tile-label">{centerCopy.security.legalItem}</span>
                        <span className={`acc-status-pill${user.needsLegalReaccept ? ' is-warn' : ' is-ok'}`}>
                          <i className="acc-status-dot" aria-hidden="true" />
                          <span>
                            {user.needsLegalReaccept
                              ? centerCopy.security.needsConfirm
                              : centerCopy.security.synced}
                          </span>
                        </span>
                      </button>
                    </section>

                    <form id="acc-sec-password" className="acc-card" onSubmit={handlePasswordChange}>
                      <div className="acc-card-head">
                        <div className="acc-card-head-main">
                          <span className="acc-card-ico" aria-hidden="true">
                            <VaultLockIcon size={14} />
                          </span>
                          <div className="acc-card-head-text">
                            <h3>
                              {user.hasPassword === false
                                ? oauthCopy.setPasswordTitle
                                : t.changePasswordTitle}
                            </h3>
                            {user.hasPassword === false && (
                              <p className="acc-card-desc">{oauthCopy.setPasswordHint}</p>
                            )}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`acc-pw-inline-row${user.hasPassword === false ? ' is-single' : ''}`}
                      >
                        {user.hasPassword !== false && (
                          <div className="auth-field">
                            <label className="auth-label" htmlFor="acc-cur-pw">
                              {authT.currentPasswordLabel}
                            </label>
                            <input
                              id="acc-cur-pw"
                              type="password"
                              className="auth-input"
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              required
                            />
                          </div>
                        )}
                        <div className="auth-field">
                          <label className="auth-label" htmlFor="acc-new-pw">
                            {authT.newPasswordLabel}
                          </label>
                          <input
                            id="acc-new-pw"
                            type="password"
                            className="auth-input"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            minLength={8}
                            required
                          />
                        </div>
                        <button
                          type="submit"
                          className="auth-btn is-primary acc-pw-submit-btn"
                          disabled={busy}
                        >
                          {user.hasPassword === false ? oauthCopy.setPasswordBtn : authT.submitReset}
                        </button>
                      </div>
                    </form>

                    <section id="acc-sec-2fa" className="acc-card">
                      <div className="acc-card-head">
                        <div className="acc-card-head-main">
                          <span className="acc-card-ico" aria-hidden="true">
                            <NavShieldIcon size={14} />
                          </span>
                          <h3>{t.twoFactorTitle}</h3>
                        </div>
                        <span className={`acc-status-pill${user.totpEnabled ? ' is-ok' : ' is-muted'}`}>
                          <i className="acc-status-dot" aria-hidden="true" />
                          <span>
                            {user.totpEnabled
                              ? centerCopy.security.enabled
                              : centerCopy.security.disabled}
                          </span>
                        </span>
                      </div>

                      {user.totpEnabled ? (
                        <form onSubmit={handleDisable2FA} className="acc-totp-disable-wrap">
                          <div className="auth-alert is-ok">{t.twoFactorEnabled}</div>
                          <div className="acc-totp-disable-row">
                            <div className="auth-field">
                              <label className="auth-label" htmlFor="acc-dis-pw">
                                {authT.currentPasswordLabel}
                              </label>
                              <input
                                id="acc-dis-pw"
                                type="password"
                                className="auth-input"
                                value={disablePw}
                                onChange={(e) => setDisablePw(e.target.value)}
                                required
                              />
                            </div>
                            <div className="auth-field">
                              <label className="auth-label" htmlFor="acc-dis-code">
                                {authT.totpLabel}
                              </label>
                              <input
                                id="acc-dis-code"
                                inputMode="numeric"
                                maxLength={8}
                                className="auth-input acc-totp-code-input"
                                value={disableCode}
                                onChange={(e) => setDisableCode(e.target.value)}
                                placeholder="123456"
                                required
                              />
                            </div>
                            <button
                              type="submit"
                              className="auth-btn is-danger acc-totp-submit-btn"
                              disabled={busy}
                            >
                              {t.disableTwoFactor}
                            </button>
                          </div>
                        </form>
                      ) : totpSetup ? (
                        <form onSubmit={handleEnable2FA} className="acc-totp-setup">
                          <div className="acc-totp-qr-wrap">
                            <img
                              src={totpSetup.qrDataUrl}
                              alt="2FA QR"
                              className="acc-totp-qr-img"
                            />
                          </div>
                          <div className="acc-totp-setup-body">
                            <div className="auth-field">
                              <span className="auth-label">
                                {getCirclesUiExtras(language).totpSecret}
                              </span>
                              <div className="acc-totp-secret-row">
                                <code className="acc-totp-secret-code">{totpSetup.secret}</code>
                                <button
                                  type="button"
                                  className="auth-btn acc-totp-copy-btn"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(totpSetup.secret)
                                    toast.success(getPasskeyUiCopy(language).copiedToast)
                                  }}
                                >
                                  <CopyIcon size={12} />
                                  <span>{getPasskeyUiCopy(language).copyBtn}</span>
                                </button>
                              </div>
                            </div>

                            <div className="auth-field">
                              <label className="auth-label" htmlFor="acc-totp">
                                {authT.totpLabel}
                              </label>
                              <div className="acc-totp-verify-row">
                                <input
                                  id="acc-totp"
                                  inputMode="numeric"
                                  autoComplete="one-time-code"
                                  maxLength={6}
                                  className="auth-input acc-totp-code-input"
                                  value={totpCode}
                                  onChange={(e) => setTotpCode(e.target.value)}
                                  placeholder="123456"
                                  required
                                />
                                <button
                                  type="submit"
                                  className="auth-btn is-primary acc-totp-submit-btn"
                                  disabled={busy}
                                >
                                  {t.enableTwoFactor}
                                </button>
                                <button
                                  type="button"
                                  className="auth-btn is-quiet acc-totp-cancel-btn"
                                  onClick={() => {
                                    setTotpSetup(null)
                                    setTotpCode('')
                                  }}
                                >
                                  {dict.composer.cancel}
                                </button>
                              </div>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <div className="acc-2fa-off-row">
                          <p className="auth-hint" style={{ margin: 0 }}>
                            {t.twoFactorDisabled}
                          </p>
                          <button
                            type="button"
                            className="auth-btn"
                            onClick={handleSetup2FA}
                            disabled={busy}
                          >
                            {t.setupTwoFactor}
                          </button>
                        </div>
                      )}

                      {recoveryCodes.length > 0 && (
                        <div>
                          <div className="auth-alert" style={{ marginBottom: 8 }}>
                            {t.recoveryCodesHint}
                          </div>
                          <div className="acc-codes-grid">
                            {recoveryCodes.map((c) => (
                              <span key={c}>{c}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>

                    <AccountPasskeysPanel language={language} onCountChange={setPasskeyCount} />

                    <AccountOAuthPanel
                      language={language}
                      oauthConfig={oauthConfig}
                      initialAccounts={user.oauthProviders}
                      onChanged={() => void refreshSession()}
                    />

                    <section id="acc-sec-sessions" ref={sessionsPanelRef} className="acc-card">
                      <div className="acc-card-head">
                        <div className="acc-card-head-main">
                          <span className="acc-card-ico" aria-hidden="true">
                            <IdCardIcon size={14} />
                          </span>
                          <h3>{t.sessionsTitle}</h3>
                          <span className="acc-tag eco-num">{sortedSessions.length}</span>
                        </div>
                        {otherSessionsCount > 0 && (
                          <div className="acc-sessions-actions">
                            {sessionsExpanded && (
                              <button
                                type="button"
                                className="auth-btn is-sm"
                                onClick={() => {
                                  setSessionsExpanded(false)
                                  setSessionsPage(1)
                                }}
                              >
                                <ChevronUpIcon size={11} />
                                <span>{t.collapseOtherSessions}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="auth-btn is-sm is-danger"
                              onClick={() => void handleRevokeSession('others')}
                            >
                              {t.revokeOthers}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="acc-sessions-list">
                        {visibleSessions.map((s) => (
                          <div key={s.id} className="acc-session-row">
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className="acc-session-ip-line">
                                <span>{s.ip || '—'}</span>
                                {s.current && (
                                  <span className="acc-tag is-accent">{t.currentSession}</span>
                                )}
                              </div>
                              <div className="auth-hint" style={{ wordBreak: 'break-all' }}>
                                {s.userAgent || '—'}
                              </div>
                            </div>
                            {!s.current && (
                              <button
                                type="button"
                                className="auth-btn is-sm is-danger"
                                onClick={() => void handleRevokeSession(s.id)}
                              >
                                {t.revokeSession}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>

                      {!sessionsExpanded && otherSessionsCount > 0 && (
                        <button
                          type="button"
                          className="auth-btn acc-sessions-expand-btn"
                          aria-expanded={false}
                          onClick={() => {
                            setSessionsExpanded(true)
                            setSessionsPage(1)
                          }}
                        >
                          <ChevronDownIcon size={11} />
                          <span>{t.expandOtherSessions(otherSessionsCount)}</span>
                        </button>
                      )}

                      {sessionsExpanded && (
                        <SwissPagination
                          page={safeSessionsPage}
                          pageSize={SESSIONS_PAGE_SIZE}
                          totalItems={sortedSessions.length}
                          language={language}
                          scrollTargetRef={sessionsPanelRef}
                          onPageChange={setSessionsPage}
                          className="acc-sessions-pager"
                        />
                      )}
                    </section>

                    <section id="acc-sec-legal" className="acc-card acc-legal-card">
                      <div className="acc-card-head">
                        <div className="acc-card-head-main">
                          <span className="acc-card-ico" aria-hidden="true">
                            <NavShieldIcon size={14} />
                          </span>
                          <div className="acc-card-head-text">
                            <h3>{legalUi.acctTitle}</h3>
                            <p className="acc-card-desc">{legalUi.acctDesc}</p>
                          </div>
                        </div>
                        <span
                          className={`acc-status-pill${user.needsLegalReaccept ? ' is-warn' : ' is-ok'}`}
                        >
                          <i className="acc-status-dot" aria-hidden="true" />
                          <span>
                            {user.needsLegalReaccept
                              ? legalUi.acctStatusPending
                              : legalUi.acctStatusSynced}
                          </span>
                        </span>
                      </div>

                      <div className="acc-legal-meta">
                        <div className="acc-legal-stat">
                          <span>{legalUi.acctCurrentVer}</span>
                          <strong>v{user.currentLegalVersion || LEGAL_POLICY_VERSION}</strong>
                        </div>
                        <div className="acc-legal-stat">
                          <span>{legalUi.acctAcceptedVer}</span>
                          <strong>
                            {user.legalAcceptedVersion
                              ? `v${user.legalAcceptedVersion}`
                              : legalUi.acctNotRecorded}
                          </strong>
                        </div>
                        <div className="acc-legal-stat">
                          <span>{legalUi.acctAcceptedAt}</span>
                          <strong>
                            {user.legalAcceptedAt
                              ? new Intl.DateTimeFormat(getLocaleTag(language), {
                                  year: 'numeric',
                                  month: '2-digit',
                                  day: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }).format(new Date(user.legalAcceptedAt))
                              : '—'}
                          </strong>
                        </div>
                      </div>

                      <div className="acc-legal-actions">
                        <Link to="/terms" className="auth-btn is-sm">
                          {legalUi.docs.terms}
                        </Link>
                        <Link to="/privacy" className="auth-btn is-sm">
                          {legalUi.docs.privacy}
                        </Link>
                        <Link to="/rules" className="auth-btn is-sm">
                          {legalUi.docs.rules}
                        </Link>
                        {user.needsLegalReaccept && (
                          <button
                            type="button"
                            className="auth-btn is-sm is-primary"
                            disabled={confirmingLegal}
                            onClick={async () => {
                              setConfirmingLegal(true)
                              try {
                                await acceptLatestLegalPolicy(
                                  user.currentLegalVersion || LEGAL_POLICY_VERSION,
                                )
                                await refreshSession()
                                toast.success(legalUi.acctConfirmSuccess)
                              } catch {
                                toast.error(legalUi.acctConfirmFail)
                              } finally {
                                setConfirmingLegal(false)
                              }
                            }}
                          >
                            {confirmingLegal ? legalUi.acctConfirming : legalUi.acctConfirmBtn}
                          </button>
                        )}
                      </div>
                    </section>
                  </div>
                )}

                {tab === 'wallet' && (
                  <EconomyWalletTab
                    lang={language}
                    embeddedInAccount
                    onBalanceUpdated={() => void refreshSession()}
                  />
                )}

                {tab === 'prefs' && (
                  <div className="acc-tab-stack">
                    <section className="acc-card">
                      <div className="acc-card-head">
                        <div className="acc-card-head-main">
                          <span className="acc-card-ico" aria-hidden="true">
                            <SlidersIcon size={14} />
                          </span>
                          <div className="acc-card-head-text">
                            <h3>{themeCopy.accountSectionTitle}</h3>
                            <p className="acc-card-desc">{themeCopy.accountSectionDesc}</p>
                          </div>
                        </div>
                      </div>

                      <ThemePickerBody
                        language={language}
                        mode={themeMode}
                        skin={themeSkin}
                        onModeChange={setThemeMode}
                        onSkinChange={setThemeSkin}
                        layout="inline"
                      />
                      <p className="auth-hint" style={{ margin: 0 }}>
                        {themeCopy.localOnlyHint}
                      </p>
                    </section>

                    <section className="acc-card">
                      {(() => {
                        const disabledSet = new Set<NotificationPrefSubkey>(
                          Array.isArray(prefs.disabledTypes) ? prefs.disabledTypes : [],
                        )
                        const allExpanded =
                          openPrefGroups.replies &&
                          openPrefGroups.governance &&
                          openPrefGroups.economy

                        const inappGroups: Array<{
                          id: 'replies' | 'mentions' | 'governance' | 'economy'
                          prefKey: BooleanPrefKey
                          title: string
                          desc: string
                          subkeys: NotificationPrefSubkey[]
                          footerTip?: string
                        }> = [
                          {
                            id: 'replies',
                            prefKey: 'inappReplies',
                            title: notifT.prefReplies,
                            desc: notifPrefsCopy.groupDesc.replies,
                            subkeys: [
                              'forum_replies',
                              'reply_quotes',
                              'blog_comments',
                              'watches',
                              'reactions',
                              'events',
                            ],
                            footerTip: notifPrefsCopy.boardWatchTip,
                          },
                          {
                            id: 'mentions',
                            prefKey: 'inappMentions',
                            title: notifT.prefMentions,
                            desc: notifPrefsCopy.groupDesc.mentions,
                            subkeys: [],
                          },
                          {
                            id: 'governance',
                            prefKey: 'inappGovernance',
                            title: notifT.prefGovernance,
                            desc: notifPrefsCopy.groupDesc.governance,
                            subkeys: [
                              'thread_lifecycle',
                              'content_moderation',
                              'board_membership',
                              'moderation_queue',
                              'account_invites',
                            ],
                          },
                          {
                            id: 'economy',
                            prefKey: 'inappEconomy',
                            title: ecoCopy.notifInappEconomyTitle,
                            desc: notifPrefsCopy.groupDesc.economy,
                            subkeys: ['economy_rewards', 'economy_honors', 'thread_boosts'],
                          },
                        ]

                        return (
                          <>
                            <div className="acc-card-head">
                              <div className="acc-card-head-main">
                                <span className="acc-card-ico" aria-hidden="true">
                                  <InboxIcon size={14} />
                                </span>
                                <div className="acc-card-head-text">
                                  <h3>{notifT.inappGroup}</h3>
                                  <p className="acc-card-desc">{notifPrefsCopy.inappSubtitle}</p>
                                </div>
                              </div>
                              <button
                                type="button"
                                className="auth-btn is-sm acc-pref-expand-all"
                                onClick={() =>
                                  setOpenPrefGroups({
                                    replies: !allExpanded,
                                    governance: !allExpanded,
                                    economy: !allExpanded,
                                  })
                                }
                              >
                                {allExpanded ? notifPrefsCopy.collapseAll : notifPrefsCopy.expandAll}
                              </button>
                            </div>

                            <div className="acc-pref-groups">
                              {inappGroups.map((group) => {
                                const parentOn = Boolean(prefs[group.prefKey] ?? true)
                                const hasSubs = group.subkeys.length > 0
                                const isOpen =
                                  hasSubs &&
                                  group.id !== 'mentions' &&
                                  Boolean(openPrefGroups[group.id])
                                const activeSubCount = group.subkeys.filter(
                                  (sk) => !disabledSet.has(sk),
                                ).length
                                return (
                                  <div
                                    key={group.id}
                                    className={`acc-pref-group${!parentOn ? ' is-parent-off' : ''}`}
                                  >
                                    <div className="acc-pref-group-head">
                                      <div className="acc-pref-group-copy">
                                        <div className="acc-pref-group-title">{group.title}</div>
                                        <div className="auth-hint acc-pref-group-desc">
                                          {group.desc}
                                        </div>
                                      </div>
                                      <div className="acc-pref-group-controls">
                                        {hasSubs && group.id !== 'mentions' && (
                                          <button
                                            type="button"
                                            className={`acc-pref-group-toggle${isOpen ? ' is-open' : ''}`}
                                            aria-expanded={isOpen}
                                            onClick={() => {
                                              const gid = group.id as
                                                | 'replies'
                                                | 'governance'
                                                | 'economy'
                                              setOpenPrefGroups((prev) => ({
                                                ...prev,
                                                [gid]: !prev[gid],
                                              }))
                                            }}
                                          >
                                            <span>
                                              {notifPrefsCopy.enabledCount(
                                                parentOn ? activeSubCount : 0,
                                                group.subkeys.length,
                                              )}
                                            </span>
                                            <ChevronDownIcon
                                              size={11}
                                              className="acc-pref-chevron"
                                            />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          role="switch"
                                          aria-checked={parentOn}
                                          aria-label={group.title}
                                          className={`sw-toggle${parentOn ? ' is-on' : ''}`}
                                          onClick={() => void handleTogglePref(group.prefKey)}
                                        >
                                          <span className="sw-toggle-thumb" />
                                        </button>
                                      </div>
                                    </div>

                                    {isOpen && (
                                      <div className="acc-pref-subbody">
                                        {!parentOn && (
                                          <div className="auth-hint acc-pref-muted-banner">
                                            {notifPrefsCopy.parentMutedHint}
                                          </div>
                                        )}
                                        <div className="acc-pref-subgrid">
                                          {group.subkeys.map((subkey) => {
                                            const copy = notifPrefsCopy.subItems[subkey]
                                            const subOn = !disabledSet.has(subkey)
                                            const effectiveOn = parentOn && subOn
                                            return (
                                              <div
                                                key={subkey}
                                                className={`acc-pref-subitem${!parentOn ? ' is-disabled' : ''}`}
                                              >
                                                <div className="acc-pref-subcopy">
                                                  <div className="acc-pref-subtitle">
                                                    {copy.title}
                                                  </div>
                                                  <div className="auth-hint acc-pref-subdesc">
                                                    {copy.desc}
                                                  </div>
                                                </div>
                                                <button
                                                  type="button"
                                                  role="switch"
                                                  aria-checked={effectiveOn}
                                                  aria-label={copy.title}
                                                  disabled={!parentOn}
                                                  className={`sw-toggle${effectiveOn ? ' is-on' : ''}`}
                                                  onClick={() => void handleToggleSubPref(subkey)}
                                                >
                                                  <span className="sw-toggle-thumb" />
                                                </button>
                                              </div>
                                            )
                                          })}
                                        </div>
                                        {group.footerTip && (
                                          <div className="auth-hint acc-pref-foot-tip">
                                            {group.footerTip}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )
                              })}

                              <div className="acc-pref-security-row">
                                <div className="acc-pref-security-copy">
                                  <div className="acc-pref-group-title acc-pref-security-title">
                                    <NavShieldIcon size={13} />
                                    <span>{notifPrefsCopy.securityTitle}</span>
                                  </div>
                                  <div className="auth-hint acc-pref-group-desc">
                                    {notifPrefsCopy.securityDesc}
                                  </div>
                                </div>
                                <span className="acc-pref-always-on">
                                  {notifPrefsCopy.alwaysOnBadge}
                                </span>
                              </div>
                            </div>
                          </>
                        )
                      })()}
                    </section>

                    <section className="acc-card">
                      <div className="acc-card-head">
                        <div className="acc-card-head-main">
                          <span className="acc-card-ico" aria-hidden="true">
                            <InboxIcon size={14} />
                          </span>
                          <div className="acc-card-head-text">
                            <h3>{notifT.emailGroup}</h3>
                            <p className="acc-card-desc">{notifPrefsCopy.emailSubtitle}</p>
                          </div>
                        </div>
                      </div>

                      <div className="acc-email-pref-list">
                        {(
                          [
                            'emailReplies',
                            'emailMentions',
                            'emailGovernance',
                            'emailEconomyEvents',
                            'emailEconomyDigest',
                          ] as const
                        ).map((k) => {
                          const labelMap = {
                            emailReplies: notifT.prefReplies,
                            emailMentions: notifT.prefMentions,
                            emailGovernance: notifT.prefGovernance,
                            emailEconomyEvents: ecoCopy.notifEmailEventsTitle,
                            emailEconomyDigest: ecoCopy.notifEmailDigestTitle,
                          }
                          const desc =
                            k === 'emailReplies'
                              ? notifPrefsCopy.emailDesc.replies
                              : k === 'emailMentions'
                                ? notifPrefsCopy.emailDesc.mentions
                                : k === 'emailGovernance'
                                  ? notifPrefsCopy.emailDesc.governance
                                  : k === 'emailEconomyEvents'
                                    ? ecoCopy.notifEmailEventsDesc(
                                        ecoCfg?.notifications?.emailInstantMinAmount ?? 10,
                                        ecoCfg?.notifications?.emailInstantCooldownMinutes ?? 10,
                                        currencySymbol,
                                      )
                                    : ecoCopy.notifEmailDigestDesc
                          const checked = Boolean(
                            prefs[k] ?? (k === 'emailEconomyDigest' ? false : true),
                          )
                          return (
                            <div key={k} className="acc-check-row">
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div className="acc-pref-group-title">{labelMap[k]}</div>
                                {desc && (
                                  <div className="auth-hint" style={{ marginTop: 2 }}>
                                    {desc}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={checked}
                                aria-label={labelMap[k]}
                                className={`sw-toggle${checked ? ' is-on' : ''}`}
                                onClick={() => void handleTogglePref(k)}
                              >
                                <span className="sw-toggle-thumb" />
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    </section>
                  </div>
                )}

                {tab === 'circles' && (
                  <AccountForumTab
                    language={language}
                    search={search}
                    userId={user.id}
                    onCountsChange={setForumCounts}
                  />
                )}

                {tab === 'library' && (
                  <AccountLibraryTab
                    language={language}
                    userId={user.id}
                    onSnapshotChange={setLibrarySnapshot}
                  />
                )}

                {tab === 'invites' && (
                  <div className="acc-tab-stack">
                    {inviteLoadError && !invSummary && (
                      <div className="acc-card">
                        <div className="acc-empty-card">
                          <span className="acc-empty-ico" aria-hidden="true">
                            <RefreshIcon size={18} />
                          </span>
                          <p className="acc-empty-text">
                            {mapAuthError(inviteLoadError, authT.errors)} ({inviteLoadError})
                          </p>
                          <button
                            type="button"
                            className="auth-btn is-primary is-sm"
                            onClick={() => void reloadInvites()}
                          >
                            <RefreshIcon size={12} />
                            <span>
                              {(INVITE_EXTRAS_I18N[language] || INVITE_EXTRAS_I18N.en).retryLoad}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {(invSummary || ecoEnabled) && (
                      <section className="acc-card">
                        {ecoEnabled && (
                          <div className="acc-card-head">
                            <div className="acc-card-head-main">
                              <span className="acc-card-ico" aria-hidden="true">
                                <ShanshiCoinIcon size={14} />
                              </span>
                              <div className="acc-card-head-text">
                                <h3>
                                  {ecoCopy.accountInviteBonus(
                                    ecoCfg?.rewards?.inviteInviter ?? 30,
                                    currencySymbol,
                                  )}
                                </h3>
                                <p className="acc-card-desc">{ecoCopy.accountInviteBonusHint}</p>
                              </div>
                            </div>
                            {invSummary &&
                              invSummary.modeAllowsCreate &&
                              !invSummary.isUnlimited && (
                                <Link
                                  to="/shanshi?tab=shop&filter=privilege"
                                  className="auth-btn is-sm"
                                >
                                  <MarketStoreIcon size={12} />
                                  <span>{ecoCopy.accountInviteRedeemBtn}</span>
                                </Link>
                              )}
                          </div>
                        )}

                        {invSummary && (
                          <div className="acc-ov-metric-strip is-cols-3">
                            <div className="acc-ov-metric-cell">
                              <span className="acc-ov-metric-label">{invT.quotaRemaining}</span>
                              <strong className="acc-ov-metric-val eco-num is-accent">
                                {invSummary.isUnlimited
                                  ? invT.quotaUnlimited
                                  : (invSummary.remainingQuota ?? 0)}
                              </strong>
                            </div>
                            <div className="acc-ov-metric-cell">
                              <span className="acc-ov-metric-label">{invT.invitedCount}</span>
                              <strong className="acc-ov-metric-val eco-num">
                                {invSummary.invitedCount}
                              </strong>
                            </div>
                            <div className="acc-ov-metric-cell">
                              <span className="acc-ov-metric-label">{invT.quotaOccupied}</span>
                              <strong className="acc-ov-metric-val eco-num">
                                {invSummary.isUnlimited ? (
                                  invSummary.usedSlots
                                ) : (
                                  <>
                                    {invSummary.committedSlots}
                                    <em className="acc-ov-metric-sub">
                                      {invT.totalQuotaSuffix(invSummary.totalQuota ?? 0)}
                                    </em>
                                  </>
                                )}
                              </strong>
                            </div>
                          </div>
                        )}
                      </section>
                    )}

                    {invSummary && !invSummary.modeAllowsCreate && (
                      <div className="auth-alert">{invT.disabledModeNotice}</div>
                    )}
                    {invSummary && invSummary.modeAllowsCreate && invSummary.needsEmailVerify && (
                      <div className="auth-alert">{invT.verifyEmailNotice}</div>
                    )}
                    {invSummary &&
                      invSummary.modeAllowsCreate &&
                      !invSummary.needsEmailVerify &&
                      !invSummary.isUnlimited &&
                      (invSummary.remainingQuota ?? 0) <= 0 && (
                        <div
                          className="auth-alert"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span>{invT.quotaExhaustedNotice}</span>
                          {ecoEnabled && (
                            <Link
                              to="/shanshi?tab=shop&filter=privilege"
                              className="auth-btn is-sm is-primary"
                            >
                              <MarketStoreIcon size={12} />
                              <span>{ecoCopy.accountInviteRedeemBtn}</span>
                            </Link>
                          )}
                        </div>
                      )}

                    {invSummary && invSummary.modeAllowsCreate && (
                      <form className="acc-card" onSubmit={(e) => void handleCreateMyInvite(e)}>
                        <div className="acc-card-head">
                          <div className="acc-card-head-main">
                            <span className="acc-card-ico" aria-hidden="true">
                              <LinkChainIcon size={14} />
                            </span>
                            <div className="acc-card-head-text">
                              <h3>{invT.createHeading}</h3>
                              <p className="acc-card-desc">
                                {invT.subtitle}
                                {!invSummary.isUnlimited && (
                                  <span style={{ fontFamily: 'var(--font-mono)', marginLeft: 6 }}>
                                    {(INVITE_EXTRAS_I18N[language] || INVITE_EXTRAS_I18N.en).capSummary(
                                      perLinkCap,
                                      invSummary.activeLinks,
                                      invSummary.maxActiveLinks,
                                    )}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="inv-create-grid">
                          <div className="auth-field">
                            <label className="auth-label" htmlFor="inv-max-uses">
                              {invT.maxUsesLabel}
                            </label>
                            <input
                              id="inv-max-uses"
                              type="number"
                              min={1}
                              max={maxAllowedUses}
                              className="auth-input"
                              value={inviteMaxUses}
                              disabled={inviteBusy || !invSummary.canCreate}
                              onChange={(e) =>
                                setInviteMaxUses(
                                  Math.max(1, Math.min(maxAllowedUses, Number(e.target.value) || 1)),
                                )
                              }
                            />
                          </div>
                          <div className="auth-field">
                            <label className="auth-label" htmlFor="inv-expire-days">
                              {invT.expireLabel}
                            </label>
                            <SwissSelect
                              id="inv-expire-days"
                              ariaLabel={invT.expireLabel}
                              value={inviteExpireDays}
                              onChange={setInviteExpireDays}
                              options={expireOptions}
                              disabled={inviteBusy || !invSummary.canCreate}
                            />
                          </div>
                          <div className="auth-field">
                            <label className="auth-label" htmlFor="inv-note">
                              {invT.noteLabel}
                            </label>
                            <input
                              id="inv-note"
                              type="text"
                              maxLength={120}
                              className="auth-input"
                              value={inviteNote}
                              disabled={inviteBusy || !invSummary.canCreate}
                              onChange={(e) => setInviteNote(e.target.value)}
                              placeholder={invT.notePlaceholder}
                            />
                          </div>
                          <button
                            type="submit"
                            className="auth-btn is-primary"
                            disabled={inviteBusy || !invSummary.canCreate}
                          >
                            <LinkChainIcon size={13} />
                            <span>{inviteBusy ? invT.creatingBtn : invT.createBtn}</span>
                          </button>
                        </div>

                        {latestInvite && (
                          <div className="inv-latest-box">
                            <span className="inv-latest-url">{getFullInviteUrl(latestInvite)}</span>
                            <div className="inv-link-actions">
                              <button
                                type="button"
                                className="auth-btn is-sm is-primary"
                                onClick={() => handleCopyInviteUrl(latestInvite)}
                              >
                                <CopyIcon size={12} />
                                <span>{invT.copyLink}</span>
                              </button>
                              <button
                                type="button"
                                className="auth-btn is-sm"
                                onClick={() => void handleOpenInviteQr(latestInvite)}
                              >
                                <QrMatrixIcon size={12} />
                                <span>{invT.showQr}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </form>
                    )}

                    <section className="acc-card">
                      <div className="acc-card-head">
                        <div className="acc-card-head-main">
                          <span className="acc-card-ico" aria-hidden="true">
                            <CopyIcon size={14} />
                          </span>
                          <h3>{invT.linksHeading}</h3>
                        </div>
                        {inviteData && inviteData.invites.length > 0 && (
                          <span className="acc-tag eco-num">{inviteData.invites.length}</span>
                        )}
                      </div>

                      {!inviteData || inviteData.invites.length === 0 ? (
                        <div className="acc-empty-card is-compact">
                          <span className="acc-empty-ico" aria-hidden="true">
                            <LinkChainIcon size={18} />
                          </span>
                          <p className="acc-empty-text">{invT.linksEmpty}</p>
                        </div>
                      ) : (
                        <div className="inv-link-list">
                          {inviteData.invites.map((item) => (
                            <div key={item.id} className="inv-link-row">
                              <div className="inv-link-main">
                                <div className="inv-link-code-line">
                                  <span className="inv-link-code">
                                    {item.code ? `/i/${item.code}` : `${item.codePrefix}…`}
                                  </span>
                                  <span
                                    className={`acc-tag${item.status === 'active' ? ' is-accent' : ''}`}
                                  >
                                    {mapStatusBadgeLabel(item.status)}
                                  </span>
                                </div>
                                <div className="inv-link-meta">
                                  <span>{invT.usesOf(item.usesCount, item.maxUses)}</span>
                                  <span>
                                    {item.expiresAt
                                      ? `${invT.expiresAtLabel} ${item.expiresAt.slice(0, 10)}`
                                      : invT.neverExpires}
                                  </span>
                                  {item.note && <span>{item.note}</span>}
                                </div>
                              </div>
                              <div className="inv-link-actions">
                                {item.code && item.status === 'active' && (
                                  <>
                                    <button
                                      type="button"
                                      className="auth-btn is-sm"
                                      onClick={() => handleCopyInviteUrl(item)}
                                    >
                                      <CopyIcon size={12} />
                                      <span>{invT.copyLink}</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="auth-btn is-sm"
                                      onClick={() => void handleOpenInviteQr(item)}
                                    >
                                      <QrMatrixIcon size={12} />
                                      <span>{invT.showQr}</span>
                                    </button>
                                  </>
                                )}
                                {item.status === 'active' && (
                                  <button
                                    type="button"
                                    className="auth-btn is-sm is-danger"
                                    onClick={() => setRevokeTarget(item)}
                                  >
                                    {invT.revokeBtn}
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="acc-card">
                      <div className="acc-card-head">
                        <div className="acc-card-head-main">
                          <span className="acc-card-ico" aria-hidden="true">
                            <UserIcon size={14} />
                          </span>
                          <h3>{invT.friendsHeading}</h3>
                        </div>
                        {inviteData && inviteData.invitees.length > 0 && (
                          <span className="acc-tag eco-num">{inviteData.invitees.length}</span>
                        )}
                      </div>

                      {!inviteData || inviteData.invitees.length === 0 ? (
                        <div className="acc-empty-card is-compact">
                          <span className="acc-empty-ico" aria-hidden="true">
                            <UserIcon size={18} />
                          </span>
                          <p className="acc-empty-text">{invT.friendsEmpty}</p>
                        </div>
                      ) : (
                        <div className="inv-friend-grid">
                          {inviteData.invitees.map((friend) => (
                            <Link
                              key={friend.id}
                              to={
                                friend.uid
                                  ? `/u/${friend.uid}`
                                  : `/u/${encodeURIComponent(friend.username)}`
                              }
                              className="inv-friend-card"
                            >
                              <div className="inv-friend-left">
                                <GuestbookAvatar
                                  seed={friend.id}
                                  avatarUrl={friend.avatarUrl}
                                  frame={friend.avatarFrame}
                                  size={36}
                                />
                                <div className="inv-friend-meta">
                                  <div className="inv-friend-name">
                                    <span>{friend.displayName || friend.username}</span>
                                    {friend.uid ? (
                                      <UidBadge
                                        uid={friend.uid}
                                        isVanity={friend.isVanityUid}
                                        label={friend.uidLabel}
                                        size="sm"
                                        language={language}
                                      />
                                    ) : null}
                                  </div>
                                  <div className="inv-friend-sub">
                                    @{friend.username} · {friend.createdAt.slice(0, 10)}
                                  </div>
                                </div>
                              </div>
                              <ArrowUpRightIcon size={13} />
                            </Link>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <SwissDialog
        open={Boolean(qrModal)}
        title={invT.qrTitle}
        onClose={() => setQrModal(null)}
        className="inv-qr-dialog"
      >
        {qrModal && (
          <div className="inv-qr-body">
            <div className="inv-qr-frame">
              <img src={qrModal.dataUrl} alt={invT.qrTitle} />
            </div>
            <div className="inv-latest-url">{qrModal.url}</div>
            <p className="auth-hint" style={{ margin: 0 }}>
              {invT.qrHint}
            </p>
            <div className="inv-qr-actions">
              <button
                type="button"
                className="auth-btn is-primary"
                onClick={() => {
                  void navigator.clipboard?.writeText(qrModal.url)
                  toast.success(invT.copiedLink)
                }}
              >
                <CopyIcon size={13} />
                <span>{invT.copyLink}</span>
              </button>
            </div>
          </div>
        )}
      </SwissDialog>

      <SwissConfirmDialog
        open={Boolean(revokeTarget)}
        title={invT.revokeBtn}
        message={invT.revokeConfirm}
        confirmLabel={invT.revokeBtn}
        cancelLabel={dict.composer.cancel}
        danger
        busy={revokingInvite}
        onConfirm={() => void handleConfirmRevokeInvite()}
        onClose={() => setRevokeTarget(null)}
      />
    </div>
  )
}
