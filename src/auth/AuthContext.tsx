import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Language } from '../utils/languages'
import {
  fetchAuthSession,
  fetchNotifications,
  fetchUnreadCount,
  logoutMember,
  resolveRegistrationModes,
  type AuthSessionResponse,
  type MemberUser,
  type PublicOAuthConfig,
  type RegistrationChannel,
} from './authApi'
import { toast } from '../components/SwissToast'
import { formatOAuthProviderName, getOAuthUiCopy, mapOAuthError } from './oauthI18n'
import type { AuthModalMode } from './AuthModal'

const LazyAuthModal = lazy(() =>
  import('./AuthModal').then(m => ({ default: m.AuthModal })),
)
import {
  broadcastAuthChange,
  clearMemberSignedOutFlag,
  hasAdminBrowserMarker,
  isMemberSignedOutExplicitly,
  markMemberSignedOutExplicitly,
  subscribeAuthChange,
} from './authSync'
import { subscribeEconomyChange } from '../economy/economyApi'
import { DEFAULT_POW_CAPTCHA_SETTINGS, type PowCaptchaSettings } from '../components/powSolver'
import { clearAjaxCache } from '../utils/ajaxCache'
import { setBookmarkCloudSync, syncBookmarksWithServer } from '../blog/bookmarks'
import type { PublicAiConfig } from '../utils/i18n-ai'

export interface AuthContextValue {
  loading: boolean
  authReady: boolean
  user: MemberUser | null
  unreadCount: number
  notificationTotal: number
  unreadByCircle: Record<string, number>
  registrationMode: AuthSessionResponse['registrationMode']
  registrationModes: RegistrationChannel[]
  requireEmailVerification: boolean
  circlesEnabled: boolean
  creationPolicy: 'staff_only' | 'verified_quota' | 'approval'
  canCreateMemberInvites: boolean
  smtpEnabled: boolean
  powCaptcha: PowCaptchaSettings
  aiConfig: PublicAiConfig | null
  oauthConfig: PublicOAuthConfig
  refreshSession: () => Promise<void>
  refreshUnread: (opts?: { broadcast?: boolean }) => Promise<void>
  setUnreadCount: (n: number) => void
  setNotificationTotal: (n: number) => void
  applyNotificationSummary: (summary: {
    unreadCount: number
    totalCount?: number
    unreadByCircle?: Record<string, number>
    broadcast?: boolean
  }) => void
  signOut: () => Promise<void>
  openAuthModal: (mode?: AuthModalMode) => void
  closeAuthModal: () => void
}

const DEFAULT_AUTH: AuthContextValue = {
  loading: false,
  authReady: false,
  user: null,
  unreadCount: 0,
  notificationTotal: 0,
  unreadByCircle: {},
  registrationMode: 'open',
  registrationModes: ['open', 'member_invite'],
  requireEmailVerification: false,
  circlesEnabled: true,
  creationPolicy: 'staff_only',
  canCreateMemberInvites: false,
  smtpEnabled: false,
  powCaptcha: DEFAULT_POW_CAPTCHA_SETTINGS,
  aiConfig: null,
  oauthConfig: { github: false, google: false, allowAutoRegister: true },
  refreshSession: async () => {},
  refreshUnread: async () => {},
  setUnreadCount: () => {},
  setNotificationTotal: () => {},
  applyNotificationSummary: () => {},
  signOut: async () => {},
  openAuthModal: () => {},
  closeAuthModal: () => {},
}

const AuthContext = createContext<AuthContextValue>(DEFAULT_AUTH)

export function useAuth(): AuthContextValue {
  return useContext(AuthContext)
}

export function AuthProvider({ language, children }: { language: Language; children: ReactNode }) {
  // Deterministic SSR-safe initial state: zero network fetches during Node prerender!
  const [loading, setLoading] = useState(false)
  const [authReady, setAuthReady] = useState(false)
  const [user, setUser] = useState<MemberUser | null>(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [notificationTotal, setNotificationTotal] = useState(0)
  const [unreadByCircle, setUnreadByCircle] = useState<Record<string, number>>({})
  const [registrationMode, setRegistrationMode] =
    useState<AuthSessionResponse['registrationMode']>('open')
  const [registrationModes, setRegistrationModes] = useState<RegistrationChannel[]>([
    'open',
    'member_invite',
  ])
  const [requireEmailVerification, setRequireEmailVerification] = useState(false)
  const [circlesEnabled, setCirclesEnabled] = useState(true)
  const [creationPolicy, setCreationPolicy] = useState<'staff_only' | 'verified_quota' | 'approval'>('staff_only')
  const [canCreateMemberInvites, setCanCreateMemberInvites] = useState(false)
  const [smtpEnabled, setSmtpEnabled] = useState(false)
  const [powCaptcha, setPowCaptcha] = useState<PowCaptchaSettings>(DEFAULT_POW_CAPTCHA_SETTINGS)
  const [aiConfig, setAiConfig] = useState<PublicAiConfig | null>(null)
  const [oauthConfig, setOAuthConfig] = useState<PublicOAuthConfig>({
    github: false,
    google: false,
    allowAutoRegister: true,
  })
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<AuthModalMode>('login')
  const lastUnreadSyncRef = useRef(0)
  const lastSessionSyncRef = useRef(0)
  const adminBridgeAttemptedRef = useRef(false)
  const userRef = useRef<MemberUser | null>(null)
  userRef.current = user

  const applyNotificationSummary = useCallback(
    (summary: {
      unreadCount: number
      totalCount?: number
      unreadByCircle?: Record<string, number>
      broadcast?: boolean
    }) => {
      lastUnreadSyncRef.current = Date.now()
      const nextUnread = Math.max(0, Number(summary.unreadCount || 0))
      setUnreadCount(nextUnread)
      if (typeof summary.totalCount === 'number') {
        setNotificationTotal(Math.max(0, summary.totalCount))
      }
      if (summary.unreadByCircle && typeof summary.unreadByCircle === 'object') {
        setUnreadByCircle(summary.unreadByCircle)
      } else if (nextUnread === 0) {
        setUnreadByCircle({})
      }
      if (summary.broadcast) {
        broadcastAuthChange('notifications')
      }
    },
    [],
  )

  const refreshUnread = useCallback(async (opts?: { broadcast?: boolean }) => {
    lastUnreadSyncRef.current = Date.now()
    try {
      const res = await fetchUnreadCount()
      const unread = Math.max(0, Number(res.unreadCount || 0))
      setUnreadCount(unread)
      if (res.unreadByCircle && typeof res.unreadByCircle === 'object') {
        setUnreadByCircle(res.unreadByCircle)
      } else if (unread === 0) {
        setUnreadByCircle({})
      }
      if (typeof res.totalCount === 'number') {
        setNotificationTotal(res.totalCount)
      } else {
        // Fallback for older backend instances before restart: read total from list endpoint
        try {
          const list = await fetchNotifications({ limit: 1 })
          setUnreadCount(Number(list.unreadCount ?? unread))
          setNotificationTotal(Number(list.totalAll ?? list.total ?? unread))
          if (list.unreadByCircle) setUnreadByCircle(list.unreadByCircle)
        } catch {
          setNotificationTotal((prev) => Math.max(prev, unread))
        }
      }
      if (opts?.broadcast) {
        broadcastAuthChange('notifications')
      }
    } catch {
      /* ignore transient */
    }
  }, [])

  const syncSession = useCallback(
    async (opts?: { silent?: boolean; allowAdminBridge?: boolean; broadcastIfSignedIn?: boolean }) => {
      const silent = Boolean(opts?.silent)
      const allowAdminBridge = opts?.allowAdminBridge ?? false
      const broadcastIfSignedIn = Boolean(opts?.broadcastIfSignedIn)
      lastSessionSyncRef.current = Date.now()
      try {
        if (!silent) setLoading(true)
        let data = await fetchAuthSession()

        // If this browser has an active /admin/ session and the user has not explicitly
        // signed out of the frontend, seamlessly mint the one-way community session cookie.
        if (
          !data.authenticated &&
          allowAdminBridge &&
          !adminBridgeAttemptedRef.current &&
          hasAdminBrowserMarker() &&
          !isMemberSignedOutExplicitly()
        ) {
          adminBridgeAttemptedRef.current = true
          try {
            const adminRes = await fetch('/api/admin/session', {
              credentials: 'include',
              headers: { Accept: 'application/json' },
            })
            if (adminRes.ok) {
              const adminJson = (await adminRes.json()) as { authenticated?: boolean }
              if (adminJson.authenticated) {
                const bridgeRes = await fetch('/api/admin/profile/community-session', {
                  method: 'POST',
                  credentials: 'include',
                  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                  body: '{}',
                })
                if (bridgeRes.ok) {
                  data = await fetchAuthSession()
                  if (data.authenticated) {
                    broadcastAuthChange('login')
                  }
                }
              }
            }
          } catch {
            /* keep unauthenticated cleanly */
          }
        }

        const mode = data.registrationMode || 'open'
        setRegistrationMode(mode)
        setRegistrationModes(resolveRegistrationModes(data.registrationModes, mode))
        setRequireEmailVerification(Boolean(data.requireEmailVerification))
        setCirclesEnabled(data.circlesEnabled !== false)
        if (
          data.creationPolicy === 'staff_only' ||
          data.creationPolicy === 'verified_quota' ||
          data.creationPolicy === 'approval'
        ) {
          setCreationPolicy(data.creationPolicy)
        }
        setCanCreateMemberInvites(Boolean(data.canCreateMemberInvites))
        setSmtpEnabled(Boolean(data.smtpEnabled))
        if (data.powCaptcha) {
          setPowCaptcha(data.powCaptcha)
        }
        if (data.ai) {
          setAiConfig(data.ai)
        }
        if (data.oauth) {
          setOAuthConfig({
            github: Boolean(data.oauth.github),
            google: Boolean(data.oauth.google),
            allowAutoRegister: data.oauth.allowAutoRegister !== false,
          })
        }
        const nextUser = data.authenticated && data.user ? data.user : null
        const prevUserId = userRef.current?.id ?? null
        setUser(nextUser)
        if (nextUser) {
          clearMemberSignedOutFlag()
          if (broadcastIfSignedIn) {
            broadcastAuthChange(prevUserId === nextUser.id ? 'profile' : 'login')
          }
          await refreshUnread()
        } else {
          setUnreadCount(0)
          setNotificationTotal(0)
          setUnreadByCircle({})
        }
      } catch {
        if (!silent) {
          setUser(null)
          setUnreadCount(0)
          setNotificationTotal(0)
          setUnreadByCircle({})
        }
      } finally {
        if (!silent) setLoading(false)
        setAuthReady(true)
      }
    },
    [refreshUnread],
  )

  const refreshSession = useCallback(async () => {
    await syncSession({ silent: false, allowAdminBridge: false, broadcastIfSignedIn: true })
  }, [syncSession])

  useEffect(() => {
    void syncSession({ silent: false, allowAdminBridge: true })
  }, [syncSession])

  // Surface OAuth redirect outcomes (?oauthError / ?oauthBound / ?oauthLogin) via SwissToast & strip query params
  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    const oauthError = url.searchParams.get('oauthError')
    const oauthBound = url.searchParams.get('oauthBound')
    const oauthLogin = url.searchParams.get('oauthLogin')
    if (!oauthError && !oauthBound && !oauthLogin) return

    const oauthCopy = getOAuthUiCopy(language)
    if (oauthError) {
      toast.error(mapOAuthError(oauthError, language), 5200, 'oauth-callback')
    } else if (oauthBound) {
      toast.success(
        oauthCopy.boundSuccess(formatOAuthProviderName(oauthBound)),
        3600,
        'oauth-callback',
      )
    } else if (oauthLogin) {
      toast.success(
        oauthCopy.loginSuccess(formatOAuthProviderName(oauthLogin)),
        3200,
        'oauth-callback',
      )
    }

    url.searchParams.delete('oauthError')
    url.searchParams.delete('oauthBound')
    url.searchParams.delete('oauthLogin')
    const clean = `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState(null, '', clean)
  }, [language])

  // Sync auth & notification read state across browser tabs and on tab focus/visibility
  useEffect(() => {
    const unsubscribe = subscribeAuthChange((kind) => {
      if (kind === 'logout') {
        clearAjaxCache()
        setUser(null)
        setUnreadCount(0)
        setNotificationTotal(0)
        setUnreadByCircle({})
        return
      }
      if (kind === 'notifications') {
        if (userRef.current) {
          void refreshUnread()
        }
        return
      }
      if (kind === 'login') {
        adminBridgeAttemptedRef.current = false
      }
      void syncSession({ silent: true, allowAdminBridge: false })
    })

    const onVisibleSync = () => {
      if (document.visibilityState !== 'visible') return
      if (userRef.current) {
        if (Date.now() - lastUnreadSyncRef.current > 5_000) {
          void refreshUnread()
        }
      } else if (Date.now() - lastSessionSyncRef.current > 8_000) {
        adminBridgeAttemptedRef.current = false
        void syncSession({ silent: true, allowAdminBridge: true })
      }
    }

    window.addEventListener('focus', onVisibleSync)
    document.addEventListener('visibilitychange', onVisibleSync)
    const unsubEconomy = subscribeEconomyChange(() => {
      if (userRef.current) {
        void syncSession({ silent: true, allowAdminBridge: false })
      }
    })
    return () => {
      unsubscribe()
      unsubEconomy()
      window.removeEventListener('focus', onVisibleSync)
      document.removeEventListener('visibilitychange', onVisibleSync)
    }
  }, [syncSession, refreshUnread])

  // Native SSE real-time notification stream with graceful fallback to 60s polling
  useEffect(() => {
    if (!user) {
      setBookmarkCloudSync(false)
      return
    }
    void syncBookmarksWithServer()
    let es: EventSource | null = null
    let sseOpen = false

    if (typeof window !== 'undefined' && typeof window.EventSource === 'function') {
      try {
        es = new EventSource('/api/events/stream')
        es.addEventListener('connected', () => {
          sseOpen = true
        })
        es.addEventListener('notification', (ev: MessageEvent) => {
          sseOpen = true
          try {
            const payload = JSON.parse(String(ev.data || '{}')) as {
              unreadCount?: number
              totalCount?: number
              unreadByCircle?: Record<string, number>
            }
            if (typeof payload.unreadCount === 'number') {
              applyNotificationSummary({
                unreadCount: payload.unreadCount,
                totalCount: typeof payload.totalCount === 'number' ? payload.totalCount : undefined,
                unreadByCircle: payload.unreadByCircle,
                broadcast: false,
              })
            }
          } catch {
            /* ignore malformed SSE payload */
          }
        })
        es.onerror = () => {
          sseOpen = false
        }
      } catch {
        sseOpen = false
      }
    }

    const timer = window.setInterval(() => {
      if (!sseOpen && document.visibilityState === 'visible') {
        void refreshUnread()
      }
    }, 60_000)

    return () => {
      window.clearInterval(timer)
      try {
        es?.close()
      } catch {
        /* ignore */
      }
    }
  }, [user, refreshUnread, applyNotificationSummary])

  const signOut = useCallback(async () => {
    markMemberSignedOutExplicitly()
    try {
      await logoutMember()
    } finally {
      clearAjaxCache()
      setUser(null)
      setUnreadCount(0)
      setNotificationTotal(0)
      setUnreadByCircle({})
      broadcastAuthChange('logout')
    }
  }, [])

  const openAuthModal = useCallback((mode: AuthModalMode = 'login') => {
    setModalMode(mode)
    setModalOpen(true)
  }, [])

  const closeAuthModal = useCallback(() => {
    setModalOpen(false)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        loading,
        authReady,
        user,
        unreadCount,
        notificationTotal,
        unreadByCircle,
        registrationMode,
        registrationModes,
        requireEmailVerification,
        circlesEnabled,
        creationPolicy,
        canCreateMemberInvites,
        smtpEnabled,
        powCaptcha,
        aiConfig,
        oauthConfig,
        refreshSession,
        refreshUnread,
        setUnreadCount,
        setNotificationTotal,
        applyNotificationSummary,
        signOut,
        openAuthModal,
        closeAuthModal,
      }}
    >
      {children}
      {modalOpen && (
        <Suspense fallback={null}>
          <LazyAuthModal
            language={language}
            initialMode={modalMode}
            registrationMode={registrationMode}
            registrationModes={registrationModes}
            powCaptcha={powCaptcha}
            oauthConfig={oauthConfig}
            onClose={closeAuthModal}
            onSuccess={() => {
              closeAuthModal()
              void refreshSession()
            }}
          />
        </Suspense>
      )}
    </AuthContext.Provider>
  )
}
