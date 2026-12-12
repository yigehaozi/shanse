import { Suspense, lazy, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { Language, LanguagePreference } from '../utils/constants'
import { LANGUAGE_LIST, LANGUAGE_META, TRANSLATIONS } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { getNavTitlesI18n } from '../utils/i18n-nav-titles'
import { COMMON_UI_I18N, MOBILE_UI_I18N } from '../utils/i18n-pages'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { useAuth } from '../auth/AuthContext'
import type { ThemeMode, ThemeSkin, ThemeTransitionOrigin } from '../hooks/useTheme'
import { getThemeUiCopy } from '../utils/i18n-theme'
import type {
  NavItemConfig,
  NavPage,
  PublicSiteSettings,
  ReadingWidthMode,
} from '../blog/types'
import type { CountryViews, StatsSummary } from '../hooks/useStats'
import { Link, type RouteMatch } from '../router'
import { BrandLogo } from './BrandLogo'
import { LanguageMenu } from './LanguageMenu'
import type { PreviewNavTarget } from './NavHoverPreview'
import {
  getCachedNavPreviewSnapshot,
  hasNavPreviewContent,
  loadNavPreviewForTab,
  syncNavPreviewUser,
  type PartialNavPreview,
} from './navPreviewLoader'
import { ThemeIcon } from './ThemeIcon'
import { ThemeMenu, ThemePickerBody } from './ThemeMenu'
import { ShareIcon } from './ShareIcon'
import { MenuIcon, RssIcon, SignalBellIcon } from '../blog/BlogIcons'

const LazyNavHoverPreview = lazy(() =>
  import('./NavHoverPreview').then(m => ({ default: m.NavHoverPreview })),
)
const LazyTopbarUserCard = lazy(() =>
  import('./TopbarUserCard').then(m => ({ default: m.TopbarUserCard })),
)
import {
  ArcadeGridIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  GlobeGridIcon,
  MarketStoreIcon,
  SearchIcon,
  UserIcon,
} from './SwissIcons'
import './Navbar.css'

export type SceneId = 'overview' | 'observatory' | 'collection' | 'guestbook'

export const SCENES: readonly SceneId[] = [
  'overview',
  'observatory',
  'collection',
  'guestbook',
] as const

interface NavbarProps {
  route: RouteMatch
  language: Language
  isAuto: boolean
  detectedLanguage: Language
  onLanguageChange: (language: LanguagePreference) => void
  themeMode: ThemeMode
  themeSkin: ThemeSkin
  onThemeModeChange: (mode: ThemeMode, origin?: ThemeTransitionOrigin) => void
  onThemeSkinChange: (skin: ThemeSkin, origin?: ThemeTransitionOrigin) => void
  onOpenShare: () => void
  onPrefetchShare: () => void
  onPrefetchGuestbook: () => void
  onPrefetchSearch?: () => void
  onOpenSearch: () => void
  navPages: NavPage[]
  navModules?: PublicSiteSettings['navModules']
  navItems?: NavItemConfig[]
  navReady?: boolean
  friendLinksEnabled?: boolean
  economyEnabled?: boolean
  arcadeEnabled?: boolean
  readingWidth?: ReadingWidthMode
  siteTitle?: string
  stats?: StatsSummary | null
  countryViews?: CountryViews[] | null
}

export type NavLayoutMode = 'spatial' | 'editorial' | 'reading'

const ABOUT_NAV_I18N: Record<Language, string> = {
  zh: '关于',
  'zh-TW': '關於',
  en: 'About',
  ja: '概要',
  ko: '소개',
  ru: 'О сайте',
  fr: 'À propos',
  de: 'Über',
  es: 'Acerca',
  pt: 'Sobre',
}

function getNavLayout(route: RouteMatch): NavLayoutMode {
  if (
    route.kind === 'observatory' ||
    route.kind === 'domains' ||
    route.kind === 'guestbook' ||
    route.kind === 'circles' ||
    route.kind === 'circle' ||
    route.kind === 'circle-thread-new' ||
    route.kind === 'circle-thread-edit' ||
    route.kind === 'circle-thread' ||
    route.kind === 'circle-mod'
  ) {
    return 'spatial'
  }
  if (route.kind === 'post') return 'reading'
  return 'editorial'
}

function NavTabIcon({ kind }: { kind: string }) {
  const common = {
    width: 15,
    height: 15,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.65,
    strokeLinecap: 'square' as const,
    strokeLinejoin: 'miter' as const,
    'aria-hidden': true as const,
    className: 'sw-mobile-ico',
  }
  switch (kind) {
    case 'blog':
      return (
        <svg {...common}>
          <rect x="2.2" y="2.2" width="11.6" height="11.6" />
          <path d="M5 5.6h6M5 8.2h6M5 10.8h3.6" />
        </svg>
      )
    case 'circles':
      return (
        <svg {...common}>
          <rect x="2.2" y="2.2" width="5.2" height="5.2" />
          <rect x="8.6" y="2.2" width="5.2" height="5.2" />
          <rect x="2.2" y="8.6" width="5.2" height="5.2" />
          <rect x="8.6" y="8.6" width="5.2" height="5.2" fill="currentColor" />
        </svg>
      )
    case 'shanshi':
      return <MarketStoreIcon size={15} className="sw-mobile-ico" />
    case 'arcade':
      return <ArcadeGridIcon size={15} className="sw-mobile-ico" />
    case 'notes':
      return (
        <svg {...common}>
          <path d="M9.2 1.8 3.6 9h4.2L6.8 14.2 12.4 7H8.2l1-5.2Z" />
        </svg>
      )
    case 'archive':
      return (
        <svg {...common}>
          <rect x="2" y="2.5" width="12" height="3.2" />
          <path d="M3.2 5.7V13.5h9.6V5.7" />
          <path d="M6.2 9.2h3.6" />
        </svg>
      )
    case 'links':
      return (
        <svg {...common}>
          <path d="M6.2 9.8 9.8 6.2" />
          <path d="M8.6 3.6h3.8v3.8" />
          <path d="M7.4 12.4H3.6V8.6" />
        </svg>
      )
    case 'guestbook':
      return (
        <svg {...common}>
          <path d="M2.2 2.8h11.6v8.2H6.6L3.2 13.6V11H2.2V2.8Z" />
          <path d="M5.2 6h5.6M5.2 8.4h3.4" />
        </svg>
      )
    case 'domains':
      return (
        <svg {...common}>
          <rect x="2.2" y="2.2" width="4.6" height="4.6" />
          <rect x="9.2" y="2.2" width="4.6" height="4.6" />
          <rect x="2.2" y="9.2" width="4.6" height="4.6" />
          <rect x="9.2" y="9.2" width="4.6" height="4.6" fill="currentColor" />
        </svg>
      )
    case 'observatory':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="5.6" />
          <path d="M2.4 8h11.2" />
          <path d="M8 2.4c1.8 1.6 1.8 9.6 0 11.2M8 2.4c-1.8 1.6-1.8 9.6 0 11.2" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <rect x="2.6" y="2.2" width="10.8" height="11.6" />
          <path d="M5.2 6h5.6M5.2 9h3.8" />
        </svg>
      )
  }
}

export function Navbar({
  route,
  language,
  isAuto,
  detectedLanguage,
  onLanguageChange,
  themeMode,
  themeSkin,
  onThemeModeChange,
  onThemeSkinChange,
  onOpenShare,
  onPrefetchShare,
  onPrefetchGuestbook,
  onPrefetchSearch,
  onOpenSearch,
  navPages,
  navModules,
  navItems,
  navReady = true,
  friendLinksEnabled = true,
  economyEnabled = true,
  arcadeEnabled = true,
  readingWidth = 'default',
  siteTitle = '山色',
  stats = null,
  countryViews = [],
}: NavbarProps) {
  const t = TRANSLATIONS[language]
  const b = BLOG_I18N[language].nav
  const mui = MOBILE_UI_I18N[language]
  const navLayout = getNavLayout(route)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sheetLangOpen, setSheetLangOpen] = useState(false)
  const [sheetThemeOpen, setSheetThemeOpen] = useState(false)
  const themeCopy = getThemeUiCopy(language)
  const [scrolled, setScrolled] = useState(false)
  const [navOverflow, setNavOverflow] = useState({ left: false, right: false })
  const [previewTarget, setPreviewTarget] = useState<PreviewNavTarget | null>(null)
  const [previewData, setPreviewData] = useState<PartialNavPreview>(() => getCachedNavPreviewSnapshot())
  const menuRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const topNavRef = useRef<HTMLElement>(null)
  const openTimerRef = useRef<number | null>(null)
  const closeTimerRef = useRef<number | null>(null)
  const previewOpenRef = useRef(false)

  const clearPreviewTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const closePreviewNow = useCallback(() => {
    clearPreviewTimers()
    setPreviewTarget(null)
  }, [clearPreviewTimers])

  const schedulePreviewClose = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
    }
    closeTimerRef.current = window.setTimeout(() => {
      setPreviewTarget(null)
      closeTimerRef.current = null
    }, 180)
  }, [])

  const ensurePreviewForTab = useCallback((kind: string, pageSlug?: string) => {
    void loadNavPreviewForTab(kind, pageSlug).then((snapshot) => {
      setPreviewData({ ...snapshot })
    })
  }, [])

  useEffect(() => {
    setMobileMenuOpen(false)
    setSheetLangOpen(false)
    closePreviewNow()
  }, [route.pathname, closePreviewNow])

  useEffect(() => {
    if (!previewTarget) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePreviewNow()
    }
    const onPointerDown = (e: PointerEvent) => {
      const targetEl = e.target as HTMLElement | null
      if (targetEl?.closest('.sw-nav-preview') || targetEl?.closest('.sw-top-nav')) return
      closePreviewNow()
    }
    const onScrollOrResize = () => closePreviewNow()
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('scroll', onScrollOrResize, { passive: true })
    window.addEventListener('resize', onScrollOrResize, { passive: true })
    const navEl = topNavRef.current
    navEl?.addEventListener('scroll', onScrollOrResize, { passive: true })
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('scroll', onScrollOrResize)
      window.removeEventListener('resize', onScrollOrResize)
      navEl?.removeEventListener('scroll', onScrollOrResize)
    }
  }, [previewTarget, closePreviewNow])

  useEffect(() => () => clearPreviewTimers(), [clearPreviewTimers])

  useEffect(() => {
    if (navLayout === 'spatial') {
      setScrolled(false)
      return
    }
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [navLayout, route.pathname])

  // Track tablet horizontal scroll overflow on top nav & keep active tab visible
  useEffect(() => {
    const nav = topNavRef.current
    if (!nav) return
    const syncOverflow = () => {
      const left = nav.scrollLeft > 4
      const right = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4
      setNavOverflow(prev => (prev.left === left && prev.right === right ? prev : { left, right }))
    }
    syncOverflow()
    const activeEl = nav.querySelector<HTMLElement>('.sw-top-nav-link.is-active')
    if (activeEl && nav.scrollWidth > nav.clientWidth + 2) {
      activeEl.scrollIntoView({ inline: 'nearest', block: 'nearest' })
      requestAnimationFrame(syncOverflow)
    }
    nav.addEventListener('scroll', syncOverflow, { passive: true })
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncOverflow) : null
    ro?.observe(nav)
    return () => {
      nav.removeEventListener('scroll', syncOverflow)
      ro?.disconnect()
    }
  }, [route.pathname, language, navPages.length, navItems?.length])

  useEffect(() => {
    if (!mobileMenuOpen) {
      setSheetLangOpen(false)
      setSheetThemeOpen(false)
      return
    }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!menuRef.current?.contains(target) && !sheetRef.current?.contains(target)) {
        setMobileMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [mobileMenuOpen])

  const mods = navModules ?? {
    circles: true,
    shanshi: true,
    arcade: true,
    notes: true,
    archive: true,
    guestbook: true,
    domains: true,
    observatory: true,
  }

  const builtinMap: Record<
    string,
    { to: string; defaultLabel: string; active: boolean; prefetch?: () => void }
  > = {
    blog: {
      to: '/',
      defaultLabel: b.blog,
      active:
        route.kind === 'home' ||
        route.kind === 'post' ||
        route.kind === 'category' ||
        route.kind === 'tag' ||
        route.kind === 'series' ||
        route.kind === 'author' ||
        route.kind === 'user',
    },
    circles: {
      to: '/forum',
      defaultLabel: b.circles,
      active:
        route.kind === 'circles' ||
        route.kind === 'circle' ||
        route.kind === 'circle-thread-new' ||
        route.kind === 'circle-thread-edit' ||
        route.kind === 'circle-thread' ||
        route.kind === 'circle-mod',
    },
    shanshi: {
      to: '/shanshi',
      defaultLabel: b.shanshi,
      active: route.kind === 'shanshi',
    },
    arcade: {
      to: '/arcade',
      defaultLabel: b.arcade,
      active: route.kind === 'arcade',
    },
    notes: { to: '/notes', defaultLabel: b.notes, active: route.kind === 'notes' },
    archive: { to: '/archive', defaultLabel: b.archive, active: route.kind === 'archive' },
    links: { to: '/links', defaultLabel: b.links, active: route.kind === 'links' },
    guestbook: {
      to: '/guestbook',
      defaultLabel: b.guestbook,
      active: route.kind === 'guestbook',
      prefetch: onPrefetchGuestbook,
    },
    domains: { to: '/domains', defaultLabel: b.domains, active: route.kind === 'domains' },
    observatory: { to: '/observatory', defaultLabel: b.observatory, active: route.kind === 'observatory' },
  }

  const { user: authUser, unreadCount, openAuthModal, signOut } = useAuth()
  const cNav = getNavTitlesI18n(language)

  useEffect(() => {
    syncNavPreviewUser(authUser?.id)
    setPreviewData(getCachedNavPreviewSnapshot())
  }, [authUser?.id])

  const canShowPreview = Boolean(
    previewTarget &&
      hasNavPreviewContent(
        previewTarget.iconKind,
        previewTarget.pageSlug,
        previewData,
        stats,
        countryViews,
      ),
  )
  previewOpenRef.current = canShowPreview

  const navPageBySlug = new Map(navPages.map(pg => [pg.slug, pg]))
  const configuredSource: NavItemConfig[] = !navReady
    ? []
    : Array.isArray(navItems) && navItems.length > 0
      ? navItems
      : [
          { id: 'blog', kind: 'builtin', key: 'blog', to: '/', label: '', enabled: true, external: false },
          { id: 'circles', kind: 'builtin', key: 'circles', to: '/forum', label: '', enabled: mods.circles !== false, external: false },
          { id: 'shanshi', kind: 'builtin', key: 'shanshi', to: '/shanshi', label: '', enabled: mods.shanshi !== false, external: false },
          { id: 'arcade', kind: 'builtin', key: 'arcade', to: '/arcade', label: '', enabled: mods.arcade !== false, external: false },
          { id: 'notes', kind: 'builtin', key: 'notes', to: '/notes', label: '', enabled: mods.notes !== false, external: false },
          { id: 'archive', kind: 'builtin', key: 'archive', to: '/archive', label: '', enabled: mods.archive, external: false },
          { id: 'links', kind: 'builtin', key: 'links', to: '/links', label: '', enabled: friendLinksEnabled, external: false },
          { id: 'guestbook', kind: 'builtin', key: 'guestbook', to: '/guestbook', label: '', enabled: mods.guestbook, external: false },
          { id: 'domains', kind: 'builtin', key: 'domains', to: '/domains', label: '', enabled: mods.domains, external: false },
          { id: 'observatory', kind: 'builtin', key: 'observatory', to: '/observatory', label: '', enabled: mods.observatory, external: false },
        ]

  type ResolvedNavItem = {
    id: string
    iconKind: string
    to: string
    label: string
    active: boolean
    external: boolean
    pageSlug?: string
    prefetch?: () => void
  }

  const resolvedNavItems: ResolvedNavItem[] = []
  const seenPageSlugs = new Set<string>()

  for (const item of configuredSource) {
    if (!item.enabled) {
      if (item.kind === 'page' && item.key) seenPageSlugs.add(item.key)
      continue
    }
    if (item.kind === 'builtin') {
      if (item.key === 'links' && !friendLinksEnabled) continue
      if (item.key === 'shanshi' && !economyEnabled) continue
      if (item.key === 'arcade' && !arcadeEnabled) continue
      const def = builtinMap[item.key]
      if (!def) continue
      resolvedNavItems.push({
        id: item.id,
        iconKind: item.key,
        to: def.to,
        label: item.label.trim() || def.defaultLabel,
        active: def.active,
        external: false,
        prefetch: def.prefetch,
      })
    } else if (item.kind === 'page') {
      const slug = (item.key || item.to.replace(/^\/+/, '')).trim()
      if (!slug || slug === 'links') continue
      seenPageSlugs.add(slug)
      const pg = navPageBySlug.get(slug)
      const isDefaultAbout = slug === 'about' && !item.label.trim() && (!pg?.title || pg.title === '关于')
      const label = isDefaultAbout ? ABOUT_NAV_I18N[language] : item.label.trim() || pg?.title || slug
      if (!pg && !item.label.trim() && navPages.length > 0 && slug !== 'about') continue
      resolvedNavItems.push({
        id: item.id,
        iconKind: 'page',
        to: `/${encodeURIComponent(slug)}`,
        label,
        active: route.kind === 'page' && route.slug === slug,
        external: false,
        pageSlug: slug,
      })
    } else if (item.kind === 'custom' && item.to) {
      const label = item.label.trim() || item.to
      resolvedNavItems.push({
        id: item.id,
        iconKind: 'custom',
        to: item.to,
        label,
        active: !item.external && route.pathname === item.to,
        external: item.external || /^https?:\/\//i.test(item.to),
      })
    }
  }

  // Append any published showInNav custom pages not explicitly placed in navItems
  if (navReady) {
    for (const pg of navPages) {
      if (pg.slug === 'links' || seenPageSlugs.has(pg.slug)) continue
      resolvedNavItems.push({
        id: `page-${pg.slug}`,
        iconKind: 'page',
        to: `/${encodeURIComponent(pg.slug)}`,
        label: pg.title,
        active: route.kind === 'page' && route.slug === pg.slug,
        external: false,
        pageSlug: pg.slug,
      })
    }
  }

  const handleNavPointerEnter = (item: ResolvedNavItem, e: ReactPointerEvent<HTMLElement>) => {
    item.prefetch?.()
    if (e.pointerType === 'touch') return
    if (typeof window === 'undefined' || window.innerWidth < 768) return
    if (typeof window.matchMedia === 'function' && !window.matchMedia('(hover: hover)').matches) return

    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }

    const r = e.currentTarget.getBoundingClientRect()
    const nextTarget: PreviewNavTarget = {
      id: item.id,
      iconKind: item.iconKind,
      to: item.to,
      label: item.label,
      external: item.external,
      pageSlug: item.pageSlug,
      rect: { left: r.left, top: r.top, width: r.width, height: r.height, bottom: r.bottom },
    }

    if (item.iconKind !== 'observatory' && item.iconKind !== 'custom') {
      ensurePreviewForTab(item.iconKind, item.pageSlug)
    }

    if (previewOpenRef.current) {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current)
        openTimerRef.current = null
      }
      setPreviewTarget(nextTarget)
      return
    }

    if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current)
    openTimerRef.current = window.setTimeout(() => {
      setPreviewTarget(nextTarget)
      openTimerRef.current = null
    }, 150)
  }

  const hideMobileBar =
    route.kind === 'post' ||
    route.kind === 'circle-thread' ||
    route.kind === 'circle-thread-new' ||
    route.kind === 'circle-thread-edit'

  useEffect(() => {
    if (typeof document === 'undefined') return
    if (hideMobileBar) {
      document.documentElement.dataset.mobileDockHidden = 'true'
    } else {
      delete document.documentElement.dataset.mobileDockHidden
    }
    return () => {
      delete document.documentElement.dataset.mobileDockHidden
    }
  }, [hideMobileBar])

  const mobileDockItems = resolvedNavItems.filter(i => !i.external).slice(0, 4)
  const mobileDockIds = new Set(mobileDockItems.map(i => i.id))
  const mobileOverflowItems = resolvedNavItems.filter(i => !mobileDockIds.has(i.id))
  const hasSeriesInNav = resolvedNavItems.some(i => i.to === '/series')
  const currentLangMeta = LANGUAGE_META[language]
  const detectedLangMeta = LANGUAGE_META[detectedLanguage]

  return (
    <>
      <header
        className="sw-topbar ed-header"
        data-layout={navLayout}
        data-read-width={navLayout === 'reading' ? readingWidth : undefined}
        data-scrolled={scrolled ? 'true' : undefined}
      >
        <div className="sw-topbar-inner">
          <div className="sw-topbar-left">
            <Link
              className="sw-brand-link"
              to="/"
              aria-label={t.nav.backToTop}
            >
              <BrandLogo size={26} label={siteTitle} />
            </Link>

            <span className="sw-topbar-sep" aria-hidden="true" />

            <nav
              ref={topNavRef}
              className="sw-top-nav"
              aria-label={t.nav.navigationLabel}
              data-overflow-left={navOverflow.left ? 'true' : undefined}
              data-overflow-right={navOverflow.right ? 'true' : undefined}
            >
              {resolvedNavItems.map(item =>
                item.external ? (
                  <a
                    key={item.id}
                    href={item.to}
                    target="_blank"
                    rel="noreferrer"
                    data-nav-key={item.iconKind}
                    className={`sw-top-nav-link${canShowPreview && previewTarget?.id === item.id ? ' is-previewing' : ''}`}
                    onPointerEnter={e => handleNavPointerEnter(item, e)}
                    onPointerLeave={schedulePreviewClose}
                    onClick={closePreviewNow}
                  >
                    <span>{item.label}</span>
                    <ArrowUpRightIcon size={11} />
                  </a>
                ) : (
                  <Link
                    key={item.id}
                    to={item.to}
                    data-nav-key={item.iconKind}
                    className={`sw-top-nav-link${item.active ? ' is-active' : ''}${canShowPreview && previewTarget?.id === item.id ? ' is-previewing' : ''}`}
                    aria-current={item.active ? 'page' : undefined}
                    onPointerEnter={e => handleNavPointerEnter(item, e)}
                    onPointerLeave={schedulePreviewClose}
                    onClick={closePreviewNow}
                  >
                    {item.label}
                  </Link>
                ),
              )}
            </nav>
          </div>

          <div className="sw-topbar-tools ed-tools" ref={menuRef}>
            <button
              type="button"
              className="ed-tool-btn sw-search-btn"
              onClick={onOpenSearch}
              onPointerEnter={onPrefetchSearch}
              onFocus={onPrefetchSearch}
              aria-label={b.search}
              data-sw-tip={b.search}
              data-sw-tip-badge="⌘K"
              data-sw-tip-pos="bottom"
            >
              <SearchIcon size={14} />
              <span className="sw-search-kbd">⌘K</span>
            </button>

            <LanguageMenu
              language={language}
              isAuto={isAuto}
              detectedLanguage={detectedLanguage}
              onSelect={onLanguageChange}
              variant="topbar"
            />

            <ThemeMenu
              language={language}
              mode={themeMode}
              skin={themeSkin}
              onModeChange={onThemeModeChange}
              onSkinChange={onThemeSkinChange}
              className="sw-topbar-theme-btn"
            />

            {authUser && (
              <Link
                to="/notifications"
                className={`ed-tool-btn sw-notif-btn${unreadCount > 0 ? ' has-unread' : ''}${route.kind === 'notifications' ? ' is-active' : ''}`}
                aria-label={unreadCount > 0 ? cNav.unreadCount(unreadCount) : cNav.notifications}
                data-sw-tip={unreadCount > 0 ? cNav.unreadCount(unreadCount) : cNav.notifications}
                data-sw-tip-tone={unreadCount > 0 ? 'accent' : 'default'}
                data-sw-tip-pos="bottom"
              >
                <SignalBellIcon size={14} />
                {unreadCount > 0 && (
                  <span className="sw-notif-count" aria-hidden="true">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
            )}

            {authUser ? (
              <Suspense
                fallback={
                  <Link
                    to="/me"
                    className="ed-tool-btn sw-auth-btn"
                    aria-label={authUser.displayName}
                  >
                    <UserIcon size={14} />
                    <span className="sw-auth-label">{authUser.displayName}</span>
                  </Link>
                }
              >
                <LazyTopbarUserCard
                  user={authUser}
                  unreadCount={unreadCount}
                  route={route}
                  language={language}
                  onSignOut={signOut}
                />
              </Suspense>
            ) : (
              <button
                type="button"
                className="ed-tool-btn sw-auth-btn"
                onClick={() => openAuthModal('login')}
                aria-label={cNav.login}
                data-sw-tip={cNav.login}
                data-sw-tip-pos="bottom"
              >
                <UserIcon size={14} />
                <span className="sw-auth-label">{cNav.login}</span>
              </button>
            )}

            <button
              type="button"
              className={`ed-tool-btn sw-mobile-more-btn${mobileMenuOpen ? ' is-open' : ''}`}
              onClick={() => setMobileMenuOpen(v => !v)}
              aria-label={b.more}
              aria-expanded={mobileMenuOpen}
            >
              <MenuIcon size={15} />
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <>
          <div
            className="sw-mobile-sheet-backdrop"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            ref={sheetRef}
            className={`sw-mobile-sheet${hideMobileBar ? ' is-flush-bottom' : ''}`}
            role="dialog"
            aria-label={b.more}
          >
            <div className="sw-mobile-sheet-head">
              <span className="sw-mobile-sheet-title">
                <i aria-hidden="true" />
                <span>{b.more}</span>
              </span>
              <button
                type="button"
                className="ps-dialog-close"
                aria-label={t.closeFeedback}
                onClick={() => setMobileMenuOpen(false)}
              >
                <CloseIcon size={14} />
              </button>
            </div>

            {/* Equal-height Appearance & Language quick row */}
            <div className="sw-mobile-prefs" aria-label={mui.appearanceAndLang}>
              <button
                type="button"
                className={`sw-mobile-pref-btn${sheetThemeOpen ? ' is-open' : ''}`}
                aria-expanded={sheetThemeOpen}
                onClick={() => {
                  setSheetThemeOpen(v => !v)
                  setSheetLangOpen(false)
                }}
                aria-label={themeCopy.triggerAria}
              >
                <ThemeIcon mode={themeMode} size={14} />
                <span className="sw-mobile-pref-label">{themeCopy.skins[themeSkin].shortName}</span>
                <ChevronDownIcon size={11} className="sw-mobile-pref-chev" />
              </button>
              <button
                type="button"
                className={`sw-mobile-pref-btn${sheetLangOpen ? ' is-open' : ''}`}
                aria-expanded={sheetLangOpen}
                onClick={() => {
                  setSheetLangOpen(v => !v)
                  setSheetThemeOpen(false)
                }}
                aria-label={`${t.languageMenu.selectAria}: ${currentLangMeta.nativeName}`}
              >
                <GlobeGridIcon size={14} />
                <span className="sw-mobile-pref-label">{currentLangMeta.nativeName}</span>
                <ChevronDownIcon size={11} className="sw-mobile-pref-chev" />
              </button>
            </div>

            {sheetThemeOpen && (
              <ThemePickerBody
                language={language}
                mode={themeMode}
                skin={themeSkin}
                onModeChange={onThemeModeChange}
                onSkinChange={onThemeSkinChange}
                layout="drawer"
              />
            )}

            {sheetLangOpen && (
              <div className="sw-mobile-lang-grid" role="listbox" aria-label={t.languageMenu.selectAria}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isAuto}
                  className={`sw-mobile-lang-opt sw-mobile-lang-auto${isAuto ? ' is-selected' : ''}`}
                  onClick={() => {
                    onLanguageChange('auto')
                    setSheetLangOpen(false)
                  }}
                >
                  <span className="sw-mobile-lang-code">{t.languageMenu.autoBadge}</span>
                  <span className="sw-mobile-lang-name">
                    {t.languageMenu.auto} · {detectedLangMeta.nativeName}
                  </span>
                  {isAuto && <CheckIcon size={11} className="sw-mobile-lang-mark" />}
                </button>
                {LANGUAGE_LIST.map(item => {
                  const selected = !isAuto && language === item.code
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      lang={item.bcp47}
                      className={`sw-mobile-lang-opt${selected ? ' is-selected' : ''}`}
                      onClick={() => {
                        onLanguageChange(item.code)
                        setSheetLangOpen(false)
                      }}
                    >
                      <span className="sw-mobile-lang-code">{item.shortLabel}</span>
                      <span className="sw-mobile-lang-name">{item.nativeName}</span>
                      {selected && <CheckIcon size={11} className="sw-mobile-lang-mark" />}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="sw-mobile-sheet-grid" role="menu">
              {mobileOverflowItems.map(item =>
                item.external ? (
                  <a
                    key={item.id}
                    className="sw-mobile-pop-item"
                    href={item.to}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <NavTabIcon kind={item.iconKind} />
                    <span>{item.label}</span>
                    <span className="sw-mobile-pop-arrow" aria-hidden="true"><ArrowUpRightIcon size={12} /></span>
                  </a>
                ) : (
                  <Link
                    key={item.id}
                    to={item.to}
                    className={`sw-mobile-pop-item${item.active ? ' is-active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <NavTabIcon kind={item.iconKind} />
                    <span>{item.label}</span>
                    <span className="sw-mobile-pop-arrow" aria-hidden="true"><ArrowRightIcon size={12} /></span>
                  </Link>
                ),
              )}
              {!hasSeriesInNav && (
                <Link
                  to="/series"
                  className={`sw-mobile-pop-item${route.kind === 'series-list' || route.kind === 'series' ? ' is-active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <NavTabIcon kind="archive" />
                  <span>{UPGRADE_I18N[language].seriesIndex.navLabel}</span>
                  <span className="sw-mobile-pop-arrow" aria-hidden="true"><ArrowRightIcon size={12} /></span>
                </Link>
              )}
              <button
                type="button"
                className="sw-mobile-pop-item"
                onPointerEnter={onPrefetchShare}
                onFocus={onPrefetchShare}
                onClick={() => {
                  setMobileMenuOpen(false)
                  onOpenShare()
                }}
              >
                <ShareIcon size={14} />
                <span>{t.share.button}</span>
                <span className="sw-mobile-pop-arrow" aria-hidden="true"><ArrowRightIcon size={12} /></span>
              </button>
              <a
                className="sw-mobile-pop-item"
                href="/rss.xml"
                target="_blank"
                rel="noreferrer"
                onClick={() => setMobileMenuOpen(false)}
              >
                <RssIcon size={14} />
                <span>{b.rss}</span>
                <span className="sw-mobile-pop-arrow" aria-hidden="true"><ArrowUpRightIcon size={12} /></span>
              </a>
              <a
                className="sw-mobile-pop-item"
                href="/admin/"
                onClick={() => setMobileMenuOpen(false)}
              >
                <NavTabIcon kind="page" />
                <span>{COMMON_UI_I18N[language].admin}</span>
                <span className="sw-mobile-pop-arrow" aria-hidden="true"><ArrowUpRightIcon size={12} /></span>
              </a>
            </div>
          </div>
        </>
      )}

      <nav
        className={`sw-mobile-bar${hideMobileBar ? ' is-reading-hidden' : ''}`}
        aria-label={t.nav.navigationLabel}
      >
        {mobileDockItems.map(item => (
          <Link
            key={item.id}
            to={item.to}
            data-nav-key={item.iconKind}
            className={`sw-mobile-tab${item.active ? ' is-active' : ''}`}
            aria-current={item.active ? 'page' : undefined}
            onPointerEnter={item.prefetch}
          >
            <NavTabIcon kind={item.iconKind} />
            <span className="sw-mobile-label">{item.label}</span>
          </Link>
        ))}
      </nav>

      {canShowPreview && previewTarget && (
        <Suspense fallback={null}>
          <LazyNavHoverPreview
            target={previewTarget}
            data={previewData}
            language={language}
            stats={stats}
            countryViews={countryViews}
            onPointerEnter={clearPreviewTimers}
            onPointerLeave={schedulePreviewClose}
            onNavigate={closePreviewNow}
          />
        </Suspense>
      )}
    </>
  )
}
