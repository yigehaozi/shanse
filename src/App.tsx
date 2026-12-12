import { Suspense, lazy, useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { useLanguage } from './hooks/useLanguage'
import { useTheme } from './hooks/useTheme'
import { useCopyToClipboard } from './hooks/useCopyToClipboard'
import { useStats } from './hooks/useStats'
import {
  useRoute,
  useProseSpaLinks,
  parseRoute,
  navigate,
  registerRoutePrefetcher,
  setConfiguredSiteUrl,
} from './router'
import { Navbar } from './components/Navbar'
import { SpatialBackdrop } from './components/SpatialBackdrop'
import { GuestbookSlot, prefetchGuestbook } from './guestbook/GuestbookSlot'
import { CopyFeedback } from './components/CopyFeedback'
import { SwissToaster, toast } from './components/SwissToast'
import { SwissTooltipHost } from './components/SwissTooltip'
import { ChunkErrorBoundary } from './components/ChunkErrorBoundary'
import { ErrorPage, ErrorPreviewPage } from './components/ErrorPage'
import type { SharePayload } from './components/ShareDialog'
import { BlogHomePage } from './blog/BlogHomePage'
import { SiteShareContext } from './blog/SiteFooter'
import { GlobalMentionHoverCard } from './blog/UserHoverCard'
import {
  fetchBootstrap,
  prefetchCustomPage,
  prefetchPostBySlug,
  readCachedNavSnapshot,
  readInitialState,
  writeCachedNavSnapshotFromBootstrap,
  type CachedNavSnapshot,
} from './blog/api'
import { primeThreadTypesConfig } from './circles/useThreadTypesConfig'
import { prefetchForumBoard, prefetchForumLobby } from './circles/circlesApi'
import { primeEconomyConfig } from './economy/economyApi'
import { useAjaxBusy } from './utils/ajaxCache'
import { getGeoBlockedState, subscribeGeoBlocked, type GeoBlockedPayload } from './blog/geoGuard'
import type { BlogBootstrap, ReadingFontSize, ReadingWidthMode } from './blog/types'
import {
  CONTACTS,
  LANGUAGE_META,
  SITE_URL,
  TRANSLATIONS,
  getBrandDisplayName,
  type Language,
  type LanguagePreference,
} from './utils/constants'
import { BLOG_I18N } from './utils/i18n-blog'
import { getNavTitlesI18n } from './utils/i18n-nav-titles'
import { localizeDefaultSiteDesc, type ShareCardVariant } from './utils/i18n-identity'
import { PAGES_I18N } from './utils/i18n-pages'
import { UPGRADE_I18N } from './utils/i18n-upgrades'
import { AuthProvider } from './auth/AuthContext'

const LazyCirclesDirectoryPage = lazy(() =>
  import('./circles/CirclesDirectoryPage').then(m => ({ default: m.CirclesDirectoryPage })),
)
const LazyCircleDetailPage = lazy(() =>
  import('./circles/CircleDetailPage').then(m => ({ default: m.CircleDetailPage })),
)
const LazyCircleThreadPage = lazy(() =>
  import('./circles/CircleThreadPage').then(m => ({ default: m.CircleThreadPage })),
)
const LazyCircleThreadEditorPage = lazy(() =>
  import('./circles/CircleThreadEditorPage').then(m => ({ default: m.CircleThreadEditorPage })),
)
const LazyCircleModPage = lazy(() =>
  import('./circles/CircleModPage').then(m => ({ default: m.CircleModPage })),
)
const LazyAuthPage = lazy(() =>
  import('./auth/AuthPage').then(m => ({ default: m.AuthPage })),
)
const LazyAccountPage = lazy(() =>
  import('./auth/AccountPage').then(m => ({ default: m.AccountPage })),
)
const LazyNotificationsPage = lazy(() =>
  import('./auth/NotificationsPage').then(m => ({ default: m.NotificationsPage })),
)
const LazyShanshiHubPage = lazy(() =>
  import('./economy/ShanshiHubPage').then(m => ({ default: m.ShanshiHubPage })),
)
const LazyShanshiArcadePage = lazy(() =>
  import('./economy/ShanshiArcadePage').then(m => ({ default: m.ShanshiArcadePage })),
)

const LazyPostDetailPage = lazy(() =>
  import('./blog/PostDetailPage').then(m => ({ default: m.PostDetailPage })),
)
const LazyPulsePage = lazy(() =>
  import('./blog/PulsePage').then(m => ({ default: m.PulsePage })),
)
const LazyArchivePage = lazy(() =>
  import('./blog/ArchivePage').then(m => ({ default: m.ArchivePage })),
)
const LazyLinksPage = lazy(() =>
  import('./blog/LinksPage').then(m => ({ default: m.LinksPage })),
)
const LazyCustomPage = lazy(() =>
  import('./blog/CustomPage').then(m => ({ default: m.CustomPage })),
)
const LazyLegalPage = lazy(() =>
  import('./legal/LegalPage').then(m => ({ default: m.LegalPage })),
)
const LazyUserProfilePage = lazy(() =>
  import('./blog/UserProfilePage').then(m => ({ default: m.UserProfilePage })),
)
const LazySeriesPage = lazy(() =>
  import('./blog/SeriesPage').then(m => ({ default: m.SeriesPage })),
)
const LazySeriesIndexPage = lazy(() =>
  import('./blog/SeriesIndexPage').then(m => ({ default: m.SeriesIndexPage })),
)
const LazyShortcutsModal = lazy(() =>
  import('./components/ShortcutsModal').then(m => ({ default: m.ShortcutsModal })),
)
const LazyUnsubscribePage = lazy(() =>
  import('./blog/UnsubscribePage').then(m => ({ default: m.UnsubscribePage })),
)
const LazyDomainsSection = lazy(() =>
  import('./components/DomainsSection').then(m => ({ default: m.DomainsSection })),
)
const LazyStatsSection = lazy(() =>
  import('./components/StatsSection').then(m => ({ default: m.StatsSection })),
)
const LazySearchModal = lazy(() =>
  import('./blog/SearchModal').then(m => ({ default: m.SearchModal })),
)
const LazyVisitorGlobe = lazy(() =>
  import('./components/VisitorGlobe').then(m => ({ default: m.VisitorGlobe })),
)
const LazyShareDialog = lazy(() =>
  import('./components/ShareDialog').then(m => ({ default: m.ShareDialog })),
)

const prefetchShareDialog = () => {
  void import('./components/ShareDialog')
}
const prefetchSearchModal = () => {
  void import('./blog/SearchModal')
}

const ROUTE_SKELETON = (
  <main id="main-content" className="bl-page" aria-busy="true">
    <div className="sw-route-bar" aria-hidden="true" />
    <div className="bl-container">
      <div className="bl-skeleton-row" style={{ paddingBlock: 48 }}>
        <div className="bl-skel-bar" style={{ width: '28%' }} />
        <div className="bl-skel-bar" style={{ width: '68%', height: 28 }} />
        <div className="bl-skel-bar" style={{ width: '88%' }} />
        <div className="bl-skel-bar" style={{ width: '62%' }} />
      </div>
    </div>
  </main>
)

const GLOBE_PLACEHOLDER = (
  <div className="globe-stage globe-loading" aria-hidden="true">
    <div
      style={{
        width: 'min(80vw, 420px)',
        aspectRatio: '1 / 1',
        borderRadius: '50%',
        border: '1px solid var(--line)',
        opacity: 0.45,
      }}
    />
  </div>
)

function GlobalAjaxProgressBar() {
  const busy = useAjaxBusy()
  if (!busy) return null
  return <div className="sw-route-bar" aria-hidden="true" />
}

interface AppProps {
  ssrHydrate?: boolean
  ssrLang?: Language
}

function App({ ssrHydrate = false, ssrLang = 'en' }: AppProps) {
  const route = useRoute(ssrHydrate)
  useProseSpaLinks()
  const { language, isAuto, detectedLanguage, setLanguage } = useLanguage(ssrHydrate, ssrLang)
  const {
    mode: themeMode,
    skin: themeSkin,
    setMode: setThemeMode,
    setSkin: setThemeSkin,
    cycleTheme,
    syncSiteDefaultSkin,
  } = useTheme(ssrHydrate)
  const { copy } = useCopyToClipboard()
  const [bootstrap, setBootstrap] = useState<BlogBootstrap | null>(() => {
    if (ssrHydrate) return null
    return readInitialState()?.bootstrap ?? null
  })
  const [bootstrapSettled, setBootstrapSettled] = useState<boolean>(() => {
    if (ssrHydrate) return true
    return Boolean(readInitialState()?.bootstrap)
  })
  const [navSnapshot, setNavSnapshot] = useState<CachedNavSnapshot | null>(() => {
    if (ssrHydrate) return null
    return readCachedNavSnapshot()
  })
  const { stats, countryViews, loading: statsLoading } = useStats(
    bootstrap?.settings.analytics?.statsMode ?? 'static_json',
  )
  const t = TRANSLATIONS[language]
  const b = BLOG_I18N[language]
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [mobileObsView, setMobileObsView] = useState<'globe' | 'ledger'>('globe')
  const [shareOpen, setShareOpen] = useState(false)
  const [shareMounted, setShareMounted] = useState(false)
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchMounted, setSearchMounted] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [shortcutsMounted, setShortcutsMounted] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [readingWidth, setReadingWidth] = useState<ReadingWidthMode>('default')
  const [readingFont, setReadingFont] = useState<ReadingFontSize>('md')
  const [manualCopy, setManualCopy] = useState<{ id: number; text: string; manualValue?: string } | null>(null)
  const [geoBlocked, setGeoBlocked] = useState<GeoBlockedPayload | null>(() => getGeoBlockedState())
  const toastIdRef = useRef(0)

  useEffect(() => subscribeGeoBlocked(setGeoBlocked), [])

  useEffect(() => {
    try {
      const savedW = localStorage.getItem('wwwss-read-width')
      if (savedW === 'focused' || savedW === 'default' || savedW === 'wide' || savedW === 'full') {
        setReadingWidth(savedW)
      }
      const savedF = localStorage.getItem('wwwss-read-font')
      if (savedF === 'sm' || savedF === 'md' || savedF === 'lg') {
        setReadingFont(savedF)
      }
    } catch {
      /* ignore storage errors */
    }
  }, [])

  const updateReadingWidth = useCallback(
    (next: ReadingWidthMode) => {
      setReadingWidth(next)
      try {
        localStorage.setItem('wwwss-read-width', next)
      } catch {
        /* ignore */
      }
      const r = PAGES_I18N[language].reading
      const labelMap: Record<ReadingWidthMode, string> = {
        focused: r.widthFocused,
        default: r.widthDefault,
        wide: r.widthWide,
        full: r.widthFull,
      }
      toast.info(r.widthToast(labelMap[next]), 2000, 'read-width')
    },
    [language],
  )

  const cycleReadingWidth = useCallback(() => {
    const order: ReadingWidthMode[] = ['default', 'wide', 'full', 'focused']
    const next = order[(order.indexOf(readingWidth) + 1) % order.length]
    updateReadingWidth(next)
  }, [readingWidth, updateReadingWidth])

  const cycleReadingFont = useCallback(() => {
    const order: ReadingFontSize[] = ['sm', 'md', 'lg']
    const next = order[(order.indexOf(readingFont) + 1) % order.length]
    setReadingFont(next)
    try {
      localStorage.setItem('wwwss-read-font', next)
    } catch {
      /* ignore */
    }
    const r = PAGES_I18N[language].reading
    const labelMap: Record<ReadingFontSize, string> = { sm: r.fontSm, md: r.fontMd, lg: r.fontLg }
    toast.info(`${r.fontLabel}: ${labelMap[next]}`, 1800, 'read-font')
  }, [readingFont, language])

  useEffect(() => {
    setMounted(true)
    const initial = readInitialState()
    if (initial?.bootstrap) {
      setConfiguredSiteUrl(initial.bootstrap.settings.siteUrl)
      setBootstrap(initial.bootstrap)
      setBootstrapSettled(true)
      setNavSnapshot(writeCachedNavSnapshotFromBootstrap(initial.bootstrap))
      primeThreadTypesConfig(initial.bootstrap.settings.circles?.threadTypes)
      primeEconomyConfig(initial.bootstrap.settings.economy)
      if (initial.bootstrap.settings.defaultThemeSkin) {
        syncSiteDefaultSkin(initial.bootstrap.settings.defaultThemeSkin)
      }
    }
    const controller = new AbortController()
    fetchBootstrap(controller.signal)
      .then(res => {
        if (!controller.signal.aborted) {
          setConfiguredSiteUrl(res.settings.siteUrl)
          setBootstrap(res)
          setBootstrapSettled(true)
          setNavSnapshot(writeCachedNavSnapshotFromBootstrap(res))
          primeThreadTypesConfig(res.settings.circles?.threadTypes)
          primeEconomyConfig(res.settings.economy)
          if (res.settings.defaultThemeSkin) {
            syncSiteDefaultSkin(res.settings.defaultThemeSkin)
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setBootstrapSettled(true)
        }
        /* fallback gracefully when API offline */
      })
    return () => controller.abort()
  }, [])

  // Update document title on all non-post / non-custom-page routes
  useEffect(() => {
    const siteName = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    if (route.kind === 'home') {
      const sub = localizeDefaultSiteDesc(bootstrap?.settings.siteSubtitle, language)
      document.title = `${siteName} — ${sub || b.nav.blog}`
    } else if (route.kind === 'circles') {
      document.title = route.tag
        ? `#${route.tag} · ${b.nav.circles} · ${siteName}`
        : `${b.nav.circles} · ${siteName}`
    } else if (route.kind === 'circle') {
      document.title = `/f/${route.slug} · ${b.nav.circles} · ${siteName}`
    } else if (route.kind === 'circle-thread-new' || route.kind === 'circle-thread-edit') {
      document.title = route.slug
        ? `${getNavTitlesI18n(language).newThread} · /f/${route.slug} · ${siteName}`
        : `${getNavTitlesI18n(language).newThread} · ${b.nav.circles} · ${siteName}`
    } else if (route.kind === 'circle-mod') {
      document.title = `${getNavTitlesI18n(language).modTitle} · ${siteName}`
    } else if (route.kind === 'account') {
      document.title = `${getNavTitlesI18n(language).account} · ${siteName}`
    } else if (route.kind === 'notifications') {
      document.title = `${getNavTitlesI18n(language).notifications} · ${siteName}`
    } else if (route.kind === 'shanshi') {
      document.title = `${getNavTitlesI18n(language).shanshiTitle} · ${siteName}`
    } else if (route.kind === 'arcade') {
      document.title = `${getNavTitlesI18n(language).arcadeTitle} · ${siteName}`
    } else if (route.kind === 'auth-login') {
      document.title = `${getNavTitlesI18n(language).login} · ${siteName}`
    } else if (route.kind === 'auth-register' || route.kind === 'auth-invite') {
      document.title = `${getNavTitlesI18n(language).register} · ${siteName}`
    } else if (route.kind === 'notes') {
      document.title = `${b.nav.notes} · ${siteName}`
    } else if (route.kind === 'archive') {
      document.title = `${b.nav.archive} · ${siteName}`
    } else if (route.kind === 'series-list') {
      document.title = `${UPGRADE_I18N[language].seriesIndex.title} · ${siteName}`
    } else if (route.kind === 'links') {
      document.title = `${bootstrap?.settings.friendLinks?.pageTitle || b.nav.links} · ${siteName}`
    } else if (route.kind === 'guestbook') {
      document.title = `${b.nav.guestbook} · ${siteName}`
    } else if (route.kind === 'domains') {
      document.title = `${b.nav.domains} · ${siteName}`
    } else if (route.kind === 'observatory') {
      document.title = `${b.nav.observatory} · ${siteName}`
    } else if (route.kind === 'category') {
      const cat = bootstrap?.taxonomy.categories.find(c => c.slug === route.slug)
      document.title = `${cat?.name || route.slug} · ${siteName}`
    } else if (route.kind === 'tag') {
      const tag = bootstrap?.taxonomy.tags.find(tg => tg.slug === route.slug)
      document.title = `#${tag?.name || route.slug} · ${siteName}`
    } else if (route.kind === 'unsubscribe') {
      document.title = `${b.unsubscribe.title} · ${siteName}`
    } else if (route.kind === 'error-preview') {
      document.title = `HTTP ${route.code} · ${siteName}`
    }
  }, [
    route,
    bootstrap?.settings.siteTitle,
    bootstrap?.settings.siteSubtitle,
    bootstrap?.settings.friendLinks?.pageTitle,
    bootstrap?.taxonomy,
    b.nav,
    b.unsubscribe.title,
    language,
  ])

  const openSearch = useCallback(() => {
    setSearchMounted(true)
    setSearchOpen(true)
  }, [])

  const openShortcuts = useCallback(() => {
    setShortcutsMounted(true)
    setShortcutsOpen(true)
  }, [])

  // Register hover/focus route chunk prefetcher for instant navigation
  useEffect(() => {
    registerRoutePrefetcher((to: string) => {
      try {
        const u = new URL(to, window.location.origin)
        if (u.origin !== window.location.origin) return
        const m = parseRoute(u.pathname, u.search)
        if (m.kind === 'post') {
          void import('./blog/PostDetailPage')
          prefetchPostBySlug(m.slug)
        } else if (m.kind === 'circles') {
          void import('./circles/CirclesDirectoryPage')
          prefetchForumLobby()
        } else if (m.kind === 'circle') {
          void import('./circles/CircleDetailPage')
          prefetchForumBoard(m.slug)
        } else if (m.kind === 'circle-thread-new' || m.kind === 'circle-thread-edit') {
          void import('./circles/CircleThreadEditorPage')
          if (m.slug) prefetchForumBoard(m.slug)
        } else if (m.kind === 'circle-thread') void import('./circles/CircleThreadPage')
        else if (m.kind === 'circle-mod') void import('./circles/CircleModPage')
        else if (m.kind === 'account') void import('./auth/AccountPage')
        else if (m.kind === 'notifications') void import('./auth/NotificationsPage')
        else if (m.kind === 'shanshi') void import('./economy/ShanshiHubPage')
        else if (m.kind === 'arcade') void import('./economy/ShanshiArcadePage')
        else if (
          m.kind === 'auth-login' ||
          m.kind === 'auth-register' ||
          m.kind === 'auth-invite' ||
          m.kind === 'auth-verify-email' ||
          m.kind === 'auth-reset-password'
        ) {
          void import('./auth/AuthPage')
        }
        else if (m.kind === 'notes') void import('./blog/PulsePage')
        else if (m.kind === 'archive') void import('./blog/ArchivePage')
        else if (m.kind === 'series-list') void import('./blog/SeriesIndexPage')
        else if (m.kind === 'links') void import('./blog/LinksPage')
        else if (m.kind === 'series') void import('./blog/SeriesPage')
        else if (m.kind === 'author' || m.kind === 'user') void import('./blog/UserProfilePage')
        else if (m.kind === 'page') {
          void import('./blog/CustomPage')
          if (m.slug !== '__404__') prefetchCustomPage(m.slug)
        }
        else if (m.kind === 'legal') void import('./legal/LegalPage')
        else if (m.kind === 'domains') void import('./components/DomainsSection')
        else if (m.kind === 'observatory') {
          void import('./components/StatsSection')
          void import('./components/VisitorGlobe')
        } else if (m.kind === 'guestbook') prefetchGuestbook()
        else if (m.kind === 'unsubscribe') void import('./blog/UnsubscribePage')
      } catch {
        /* ignore malformed URLs */
      }
    })
    return () => registerRoutePrefetcher(null)
  }, [])

  // Global keyboard protocol: Cmd/Ctrl+K, '/', '?', 't' theme toggle, and 'g' chord route jumps
  useEffect(() => {
    let gPending = false
    let gTimer: number | null = null

    const clearG = () => {
      gPending = false
      if (gTimer !== null) {
        window.clearTimeout(gTimer)
        gTimer = null
      }
    }

    const isInputTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null
      const tag = el?.tagName
      return Boolean(
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable,
      )
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (
          isInputTarget(e.target) &&
          (route.kind === 'circle-thread-new' || route.kind === 'circle-thread-edit')
        ) {
          return
        }
        e.preventDefault()
        clearG()
        setShortcutsOpen(false)
        setSearchMounted(true)
        setSearchOpen(v => !v)
        return
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isInputTarget(e.target)) return

      const hasOpenDialog = Boolean(document.querySelector('dialog[open]'))

      if (e.key === '?' && !e.repeat) {
        if (shortcutsOpen) {
          e.preventDefault()
          setShortcutsOpen(false)
          return
        }
        if (hasOpenDialog) return
        e.preventDefault()
        clearG()
        setShortcutsMounted(true)
        setShortcutsOpen(true)
        return
      }

      if (hasOpenDialog) {
        clearG()
        return
      }

      if (e.key === '/') {
        e.preventDefault()
        clearG()
        setSearchMounted(true)
        setSearchOpen(true)
        return
      }

      const lower = e.key.toLowerCase()

      if (gPending) {
        const chordMap: Record<string, string> = {
          h: '/',
          n: '/notes',
          a: '/archive',
          s: '/series',
          l: '/links',
          g: '/guestbook',
          d: '/domains',
          o: '/observatory',
        }
        clearG()
        const dest = chordMap[lower]
        if (dest) {
          e.preventDefault()
          navigate(dest)
          return
        }
      }

      if (lower === 'g' && !e.shiftKey && !e.repeat) {
        gPending = true
        gTimer = window.setTimeout(() => {
          gPending = false
          gTimer = null
        }, 850)
        return
      }

      if (lower === 't' && !e.shiftKey && !e.repeat) {
        e.preventDefault()
        cycleTheme()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      clearG()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [cycleTheme, shortcutsOpen, route.kind])

  const closeFeedback = useCallback(() => setManualCopy(null), [])

  const showFeedback = useCallback((text: string, manualValue?: string) => {
    if (manualValue !== undefined) {
      toastIdRef.current += 1
      setManualCopy({ id: toastIdRef.current, text, manualValue })
      return
    }
    toast.success(text)
  }, [])

  const handleCopyText = useCallback(
    async (value: string) => {
      const success = await copy(value)
      if (success) showFeedback(`${t.copied} ${value}`)
      else showFeedback(t.copyFailed, value)
      return success
    },
    [copy, t.copied, t.copyFailed, showFeedback],
  )

  const contactWechat = (
    bootstrap?.settings.contactWechat !== undefined
      ? bootstrap.settings.contactWechat
      : CONTACTS.wechat
  ).trim()
  const contactEmail = (
    bootstrap?.settings.contactEmail !== undefined
      ? bootstrap.settings.contactEmail
      : CONTACTS.email
  ).trim()

  const handleCopyWechat = useCallback(() => {
    if (contactWechat) void handleCopyText(contactWechat)
  }, [handleCopyText, contactWechat])
  const handleCopyEmail = useCallback(() => {
    if (contactEmail) void handleCopyText(contactEmail)
  }, [handleCopyText, contactEmail])

  const getRouteCoverUrl = useCallback((r: typeof route): string => {
    switch (r.kind) {
      case 'post':
        return '/og/post.png'
      case 'archive':
        return '/og/archive.png'
      case 'links':
        return '/og/links.png'
      case 'guestbook':
        return '/og/guestbook.png'
      case 'domains':
        return '/og/domains.png'
      case 'observatory':
        return '/og/observatory.png'
      case 'page':
        return '/og/about.png'
      case 'circles':
      case 'circle':
      case 'circle-thread-new':
      case 'circle-thread-edit':
      case 'circle-thread':
      case 'circle-mod':
        return '/og/circles.png'
      case 'author':
      case 'user':
        return '/og/profile.png'
      default:
        return '/og-image.png'
    }
  }, [])

  const getRouteShareVariant = useCallback((r: typeof route): ShareCardVariant => {
    switch (r.kind) {
      case 'post':
        return 'post'
      case 'series':
        return 'series'
      case 'archive':
      case 'category':
      case 'tag':
        return 'archive'
      case 'links':
        return 'links'
      case 'guestbook':
        return 'guestbook'
      case 'domains':
        return 'domains'
      case 'observatory':
        return 'observatory'
      case 'page':
        return 'about'
      case 'circles':
      case 'circle':
      case 'circle-thread-new':
      case 'circle-thread-edit':
      case 'circle-thread':
      case 'circle-mod':
        return 'circles'
      case 'author':
      case 'user':
        return 'profile'
      default:
        return 'home'
    }
  }, [])

  const routeShareRef = useRef<SharePayload | null>(null)
  const registerRouteShare = useCallback((payload: SharePayload | null) => {
    routeShareRef.current = payload
  }, [])

  const handleOpenShare = useCallback(
    (custom?: SharePayload) => {
      const effectiveCustom = custom ?? routeShareRef.current ?? undefined
      const routeCover = getRouteCoverUrl(route)
      const routeVariant = getRouteShareVariant(route)
      const defaultDesc =
        routeVariant === 'home'
          ? localizeDefaultSiteDesc(bootstrap?.settings.siteSubtitle, language) || undefined
          : undefined
      setSharePayload(
        effectiveCustom
          ? {
              ...effectiveCustom,
              coverUrl: effectiveCustom.coverUrl || routeCover,
              variant: effectiveCustom.variant || routeVariant,
            }
          : {
              url: typeof window !== 'undefined' ? window.location.href : SITE_URL,
              title:
                typeof document !== 'undefined'
                  ? document.title
                  : getBrandDisplayName(bootstrap?.settings.siteTitle, language),
              description: defaultDesc,
              coverUrl: routeCover,
              variant: routeVariant,
            },
      )
      setShareMounted(true)
      setShareOpen(true)
    },
    [route, getRouteCoverUrl, getRouteShareVariant, bootstrap?.settings.siteSubtitle, bootstrap?.settings.siteTitle, language],
  )

  const handleCloseShare = useCallback(() => setShareOpen(false), [])

  const handleLanguageChange = useCallback(
    (value: LanguagePreference) => {
      const resolved = setLanguage(value)
      const nextT = TRANSLATIONS[resolved]
      showFeedback(
        value === 'auto'
          ? nextT.langAutoSwitched(LANGUAGE_META[resolved].nativeName)
          : nextT.langSwitched,
      )
    },
    [setLanguage, showFeedback],
  )

  const totalViews = stats?.pageviews ?? 0
  const isSpatial =
    route.kind === 'observatory' || route.kind === 'domains' || route.kind === 'guestbook'
  const spatialMode =
    route.kind === 'observatory' ? 'observatory' : route.kind === 'domains' ? 'collection' : 'guestbook'

  const siteShareValue = useMemo(
    () => ({
      openShare: () => handleOpenShare(),
      prefetchShare: prefetchShareDialog,
    }),
    [handleOpenShare, prefetchShareDialog],
  )

  if (geoBlocked) {
    const isZh = language === 'zh' || language === 'zh-TW'
    return (
      <div className="wwwss-root">
        <ErrorPage
          code={403}
          variant="geo"
          standalone
          language={language}
          isAuto={isAuto}
          detectedLanguage={detectedLanguage}
          siteTitle={bootstrap?.settings.siteTitle}
          requestPath={`${route.pathname}${'search' in route ? route.search : ''}`}
          geo={geoBlocked.geo}
          appealToken={geoBlocked.appealToken}
          customNotice={isZh ? geoBlocked.customNoticeZh : geoBlocked.customNoticeEn}
          contactEmail={geoBlocked.contactEmail}
          onToggleTheme={cycleTheme}
          onToggleLanguage={handleLanguageChange}
        />
      </div>
    )
  }

  return (
    <AuthProvider language={language}>
    <SiteShareContext.Provider value={siteShareValue}>
    <div className="wwwss-root">
      <GlobalAjaxProgressBar />
      <a className="sw-skip-link" href="#main-content">
        {UPGRADE_I18N[language].a11y.skipToContent}
      </a>
      <Navbar
        route={route}
        language={language}
        isAuto={isAuto}
        detectedLanguage={detectedLanguage}
        onLanguageChange={handleLanguageChange}
        themeMode={themeMode}
        themeSkin={themeSkin}
        onThemeModeChange={setThemeMode}
        onThemeSkinChange={setThemeSkin}
        onOpenShare={() => handleOpenShare()}
        onPrefetchShare={prefetchShareDialog}
        onPrefetchGuestbook={prefetchGuestbook}
        onPrefetchSearch={prefetchSearchModal}
        onOpenSearch={openSearch}
        navPages={bootstrap ? bootstrap.navPages : (navSnapshot?.navPages || [])}
        navModules={bootstrap ? bootstrap.settings.navModules : navSnapshot?.navModules}
        navItems={bootstrap ? bootstrap.settings.navItems : navSnapshot?.navItems}
        navReady={ssrHydrate || Boolean(bootstrap) || Boolean(navSnapshot) || bootstrapSettled}
        friendLinksEnabled={
          bootstrap ? (bootstrap.settings.friendLinks?.enabled ?? true) : (navSnapshot?.friendLinksEnabled ?? true)
        }
        economyEnabled={
          bootstrap ? bootstrap.settings.economy?.enabled !== false : (navSnapshot?.economyEnabled ?? true)
        }
        arcadeEnabled={
          bootstrap
            ? bootstrap.settings.economy?.enabled !== false &&
              bootstrap.settings.economy?.games?.enabled !== false
            : (navSnapshot?.arcadeEnabled ?? true)
        }
        readingWidth={readingWidth}
        siteTitle={getBrandDisplayName(bootstrap?.settings.siteTitle ?? navSnapshot?.siteTitle, language)}
        stats={stats}
        countryViews={countryViews}
      />

      {route.kind === 'home' && (
        <BlogHomePage
          language={language}
          bootstrap={bootstrap}
          initialQuery={new URLSearchParams(route.search).get('q') || ''}
          onCopyEmail={handleCopyEmail}
          onCopyWechat={handleCopyWechat}
        />
      )}

      {route.kind === 'category' && (
        <BlogHomePage
          language={language}
          bootstrap={bootstrap}
          filterCategory={route.slug}
          onCopyEmail={handleCopyEmail}
          onCopyWechat={handleCopyWechat}
        />
      )}

      {route.kind === 'tag' && (
        <BlogHomePage
          language={language}
          bootstrap={bootstrap}
          filterTag={route.slug}
          onCopyEmail={handleCopyEmail}
          onCopyWechat={handleCopyWechat}
        />
      )}

      {route.kind === 'series-list' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazySeriesIndexPage
              language={language}
              bootstrap={bootstrap}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'series' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazySeriesPage
              slug={route.slug}
              language={language}
              bootstrap={bootstrap}
              onOpenShare={handleOpenShare}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'author' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyUserProfilePage
              mode="author"
              handle={route.username}
              language={language}
              bootstrap={bootstrap}
              onOpenShare={handleOpenShare}
              onRegisterRouteShare={registerRouteShare}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'user' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyUserProfilePage
              mode="visitor"
              handle={route.handle}
              scope={route.scope}
              language={language}
              bootstrap={bootstrap}
              onOpenShare={handleOpenShare}
              onRegisterRouteShare={registerRouteShare}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'circles' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyCirclesDirectoryPage language={language} search={route.search} initialTag={route.tag} />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'circle' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyCircleDetailPage slug={route.slug} language={language} search={route.search} />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'circle-thread-new' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyCircleThreadEditorPage key="new" mode="create" slug={route.slug} language={language} />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'circle-thread-edit' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyCircleThreadEditorPage
              key={`edit:${route.threadId}`}
              mode="edit"
              slug={route.slug}
              threadId={route.threadId}
              language={language}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'circle-thread' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyCircleThreadPage slug={route.slug} threadId={route.threadId} language={language} />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'circle-mod' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyCircleModPage slug={route.slug} language={language} search={route.search} />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {(route.kind === 'auth-login' ||
        route.kind === 'auth-register' ||
        route.kind === 'auth-invite' ||
        route.kind === 'auth-verify-email' ||
        route.kind === 'auth-reset-password' ||
        route.kind === 'auth-oauth-complete') && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyAuthPage
              kind={
                route.kind === 'auth-login'
                  ? 'login'
                  : route.kind === 'auth-register' || route.kind === 'auth-invite'
                    ? 'register'
                    : route.kind === 'auth-verify-email'
                      ? 'verify-email'
                      : route.kind === 'auth-oauth-complete'
                        ? 'oauth-complete'
                        : 'reset-password'
              }
              language={language}
              search={route.search}
              initialInviteCode={route.kind === 'auth-invite' ? route.inviteCode : undefined}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'account' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyAccountPage language={language} search={route.search} />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'notifications' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyNotificationsPage language={language} />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'shanshi' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyShanshiHubPage
              language={language}
              bootstrap={bootstrap}
              initialTab={route.tab}
              search={route.search}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'arcade' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyShanshiArcadePage
              language={language}
              bootstrap={bootstrap}
              initialGame={route.game}
              search={route.search}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'post' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyPostDetailPage
              slug={route.slug}
              language={language}
              bootstrap={bootstrap}
              readingWidth={readingWidth}
              onChangeReadingWidth={updateReadingWidth}
              onCycleReadingWidth={cycleReadingWidth}
              readingFont={readingFont}
              onCycleReadingFont={cycleReadingFont}
              onOpenShare={handleOpenShare}
              onRegisterRouteShare={registerRouteShare}
              onOpenSearch={openSearch}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'notes' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyPulsePage
              language={language}
              bootstrap={bootstrap}
              initialTag={new URLSearchParams(route.search).get('tag') || ''}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'archive' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyArchivePage
              language={language}
              bootstrap={bootstrap}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'links' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyLinksPage
              language={language}
              bootstrap={bootstrap}
              onOpenShare={handleOpenShare}
              onCopyText={handleCopyText}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'unsubscribe' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyUnsubscribePage
              token={route.token}
              subConfirm={route.subConfirm}
              subUnsub={route.subUnsub}
              circleToken={route.circleToken}
              language={language}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'error-preview' && (
        <ErrorPreviewPage
          code={route.code}
          search={route.search}
          language={language}
          siteTitle={bootstrap?.settings.siteTitle}
          onOpenSearch={openSearch}
        />
      )}

      {route.kind === 'legal' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyLegalPage
              docKind={route.doc}
              language={language}
              bootstrap={bootstrap}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {route.kind === 'page' && (
        <ChunkErrorBoundary language={language}>
          <Suspense fallback={ROUTE_SKELETON}>
            <LazyCustomPage
              slug={route.slug}
              language={language}
              bootstrap={bootstrap}
              onOpenShare={handleOpenShare}
              onOpenSearch={openSearch}
              onCopyEmail={handleCopyEmail}
              onCopyWechat={handleCopyWechat}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {isSpatial && (
        <div
          className="sp-viewport sw-spatial-shell"
          data-mode={spatialMode}
          data-mobile-view={route.kind === 'observatory' ? mobileObsView : undefined}
        >
          <SpatialBackdrop modeIndex={route.kind === 'observatory' ? 1 : route.kind === 'domains' ? 2 : 3} />

          {route.kind === 'observatory' && (
            <div className="sp-earth-layer">
              <div className="sp-earth-camera">
                {mounted ? (
                  <ChunkErrorBoundary language={language} compact>
                    <Suspense fallback={GLOBE_PLACEHOLDER}>
                      <LazyVisitorGlobe
                        countryViews={countryViews}
                        totalViews={totalViews}
                        language={language}
                        selectedCode={selectedCode}
                        onSelectCode={setSelectedCode}
                      />
                    </Suspense>
                  </ChunkErrorBoundary>
                ) : (
                  GLOBE_PLACEHOLDER
                )}
              </div>
            </div>
          )}

          <main id="main-content" className="sp-stage">
            {route.kind === 'observatory' && (
              <ChunkErrorBoundary language={language} compact>
                <Suspense fallback={null}>
                  <LazyStatsSection
                    active
                    language={language}
                    stats={stats}
                    countryViews={countryViews}
                    loading={statsLoading}
                    selectedCode={selectedCode}
                    onSelectCode={setSelectedCode}
                    mobileView={mobileObsView}
                    onChangeMobileView={setMobileObsView}
                  />
                </Suspense>
              </ChunkErrorBoundary>
            )}
            {route.kind === 'domains' && (
              <ChunkErrorBoundary language={language} compact>
                <Suspense fallback={null}>
                  <LazyDomainsSection
                    active
                    language={language}
                    onCopyDomain={domain => void handleCopyText(domain)}
                  />
                </Suspense>
              </ChunkErrorBoundary>
            )}
            {route.kind === 'guestbook' && <GuestbookSlot active language={language} forceLoad />}
          </main>
        </div>
      )}

      {searchMounted && (
        <ChunkErrorBoundary language={language} compact>
          <Suspense fallback={null}>
            <LazySearchModal
              open={searchOpen}
              language={language}
              bootstrap={bootstrap}
              onToggleTheme={cycleTheme}
              onOpenShare={() => handleOpenShare()}
              onOpenShortcuts={openShortcuts}
              onClose={() => setSearchOpen(false)}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {shortcutsMounted && (
        <ChunkErrorBoundary language={language} compact>
          <Suspense fallback={null}>
            <LazyShortcutsModal
              open={shortcutsOpen}
              language={language}
              onClose={() => setShortcutsOpen(false)}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      <CopyFeedback
        key={manualCopy?.id ?? 0}
        text={manualCopy?.text ?? null}
        manualValue={manualCopy?.manualValue}
        closeLabel={t.closeFeedback}
        onClose={closeFeedback}
      />

      <SwissToaster language={language} />
      <SwissTooltipHost />

      <GlobalMentionHoverCard language={language} />

      {shareMounted && (
        <ChunkErrorBoundary language={language} compact>
          <Suspense fallback={null}>
            <LazyShareDialog
              open={shareOpen}
              language={language}
              siteTitle={bootstrap?.settings.siteTitle}
              payload={sharePayload}
              onClose={handleCloseShare}
              onCopy={handleCopyText}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}
    </div>
    </SiteShareContext.Provider>
    </AuthProvider>
  )
}

export default App
