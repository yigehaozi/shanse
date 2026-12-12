import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../hooks/useLanguage'
import { useTheme } from '../hooks/useTheme'
import { LANGUAGE_LIST, LANGUAGE_META, TRANSLATIONS } from '../utils/constants'
import {
  broadcastAuthChange,
  clearMemberSignedOutFlag,
  isMemberSignedOutExplicitly,
} from '../auth/authSync'
import { BrandLogo } from '../components/BrandLogo'
import { LanguageMenu } from '../components/LanguageMenu'
import { RoleBadge } from '../components/RoleBadge'
import { SwissToaster } from '../components/SwissToast'
import { SwissTooltipHost } from '../components/SwissTooltip'
import { ThemeIcon } from '../components/ThemeIcon'
import { ThemeMenu, ThemePickerBody } from '../components/ThemeMenu'
import { getThemeUiCopy } from '../utils/i18n-theme'
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CirclesQuadIcon,
  GlobeGridIcon,
  NavContentIcon,
  NavDashboardIcon,
  NavOperationsIcon,
  NavShieldIcon,
  ShanshiCoinIcon,
  SlidersIcon,
} from '../components/SwissIcons'
import { MenuIcon } from '../blog/BlogIcons'
import { GuestbookAvatar } from '../guestbook/shared'
import { adminApi, canRole, onAdminUnauthorized, type AdminUser, type DashboardData } from './adminApi'
import { AdminI18nContext, getAdminStrings } from './adminI18n'
import { LoginView } from './LoginView'
import { DashboardView } from './DashboardView'
import type { EconomyRulesSubTab } from './EconomyRulesView'
import type { EconomyMarketSubTab } from './EconomyMarketAdminView'
import type { EconomyGamesSubTab } from './EconomyGamesAdminView'
import type { CommunityAccessSubTab } from './CommunityAccessView'
import type { ModerationSubTab } from './ModerationPolicyView'
import type { GeoAccessSubTab } from './GeoAccessAdminView'
import type { AiAssistantSubTab } from './AiAssistantAdminView'
import './admin-console.css'

const PostsView = lazy(() => import('./PostsView').then(m => ({ default: m.PostsView })))
const PulseAdminView = lazy(() => import('./PulseAdminView').then(m => ({ default: m.PulseAdminView })))
const PagesView = lazy(() => import('./PagesView').then(m => ({ default: m.PagesView })))
const AnnouncementsView = lazy(() => import('./AnnouncementsView').then(m => ({ default: m.AnnouncementsView })))
const DomainsAdminView = lazy(() => import('./DomainsAdminView').then(m => ({ default: m.DomainsAdminView })))
const LinksView = lazy(() => import('./LinksView').then(m => ({ default: m.LinksView })))
const SubscribersView = lazy(() => import('./SubscribersView').then(m => ({ default: m.SubscribersView })))
const TaxonomyView = lazy(() => import('./TaxonomyView').then(m => ({ default: m.TaxonomyView })))
const CommentsView = lazy(() => import('./CommentsView').then(m => ({ default: m.CommentsView })))
const CirclesAdminView = lazy(() => import('./CirclesAdminView').then(m => ({ default: m.CirclesAdminView })))
const EconomyOverviewView = lazy(() => import('./EconomyOverviewView').then(m => ({ default: m.EconomyOverviewView })))
const EconomyRulesView = lazy(() => import('./EconomyRulesView').then(m => ({ default: m.EconomyRulesView })))
const EconomyMarketAdminView = lazy(() => import('./EconomyMarketAdminView').then(m => ({ default: m.EconomyMarketAdminView })))
const EconomyGamesAdminView = lazy(() => import('./EconomyGamesAdminView').then(m => ({ default: m.EconomyGamesAdminView })))
const EconomyLedgerView = lazy(() => import('./EconomyLedgerView').then(m => ({ default: m.EconomyLedgerView })))
const CommunityAccessView = lazy(() => import('./CommunityAccessView').then(m => ({ default: m.CommunityAccessView })))
const ModerationPolicyView = lazy(() => import('./ModerationPolicyView').then(m => ({ default: m.ModerationPolicyView })))
const GeoAccessAdminView = lazy(() => import('./GeoAccessAdminView').then(m => ({ default: m.GeoAccessAdminView })))
const GuestbookWordsView = lazy(() => import('./GuestbookWordsView').then(m => ({ default: m.GuestbookWordsView })))
const MediaView = lazy(() => import('./MediaView').then(m => ({ default: m.MediaView })))
const UsersView = lazy(() => import('./UsersView').then(m => ({ default: m.UsersView })))
const SettingsView = lazy(() => import('./SettingsView').then(m => ({ default: m.SettingsView })))
const AiAssistantAdminView = lazy(() => import('./AiAssistantAdminView').then(m => ({ default: m.AiAssistantAdminView })))
const DataOpsView = lazy(() => import('./DataOpsView').then(m => ({ default: m.DataOpsView })))
const ProfileView = lazy(() => import('./ProfileView').then(m => ({ default: m.ProfileView })))

export type AdminTab =
  | 'dashboard'
  | 'posts'
  | 'pulse'
  | 'taxonomy'
  | 'pages'
  | 'media'
  | 'circles'
  | 'members'
  | 'community-access'
  | 'uid-vault'
  | 'economy-overview'
  | 'economy-rules'
  | 'economy-market'
  | 'economy-games'
  | 'economy-ledger'
  | 'comments'
  | 'guestbook'
  | 'moderation-policy'
  | 'geo-access'
  | 'announcements'
  | 'links'
  | 'domains'
  | 'subscribers'
  | 'site-config'
  | 'ai-assistant'
  | 'notifications'
  | 'staff'
  | 'ops'
  | 'profile'

type NavGroupId = 'content' | 'community' | 'economy' | 'moderation' | 'operations' | 'system'

const VALID_TABS = new Set<AdminTab>([
  'dashboard',
  'posts',
  'pulse',
  'taxonomy',
  'pages',
  'media',
  'circles',
  'members',
  'community-access',
  'uid-vault',
  'economy-overview',
  'economy-rules',
  'economy-market',
  'economy-games',
  'economy-ledger',
  'comments',
  'guestbook',
  'moderation-policy',
  'geo-access',
  'announcements',
  'links',
  'domains',
  'subscribers',
  'site-config',
  'ai-assistant',
  'notifications',
  'staff',
  'ops',
  'profile',
])

const NAV_GROUPS_STORAGE_KEY = 'wwwss-admin-nav-groups'

const DEFAULT_OPEN_GROUPS: Record<NavGroupId, boolean> = {
  content: true,
  community: true,
  economy: true,
  moderation: true,
  operations: true,
  system: true,
}

interface AdminRouteState {
  tab: AdminTab
  subTab?: string
}

function resolveAdminRoute(raw: string): AdminRouteState {
  const clean = raw.replace(/^#/, '').trim()
  if (!clean) return { tab: 'dashboard' }
  const [rawTab, rawSub] = clean.split('/')
  const sub = rawSub?.trim() || undefined

  switch (rawTab) {
    case 'notes':
      return { tab: 'pulse' }
    case 'links-config':
      return { tab: 'links', subTab: 'config' }
    case 'words':
      return { tab: 'moderation-policy', subTab: 'words' }
    case 'settings':
    case 'settings-general':
      return { tab: 'site-config', subTab: 'general' }
    case 'settings-nav':
      return { tab: 'site-config', subTab: 'nav' }
    case 'settings-analytics':
      return { tab: 'site-config', subTab: 'analytics' }
    case 'settings-notify':
      return { tab: 'notifications', subTab: 'channels' }
    case 'settings-logs':
      return { tab: 'notifications', subTab: 'logs' }
    case 'users':
      return { tab: 'staff' }
    case 'data':
    case 'data-backup':
      return { tab: 'ops', subTab: 'backup' }
    case 'audit-logs':
      return { tab: 'ops', subTab: 'audit' }
    case 'economy':
      if (sub === 'rules') return { tab: 'economy-rules' }
      if (sub === 'ledger') return { tab: 'economy-ledger' }
      if (sub === 'market') return { tab: 'economy-market' }
      if (sub === 'games') return { tab: 'economy-games' }
      return { tab: 'economy-overview' }
    default:
      if (VALID_TABS.has(rawTab as AdminTab)) {
        return { tab: rawTab as AdminTab, subTab: sub }
      }
      return { tab: 'dashboard' }
  }
}

function getGroupForTab(t: AdminTab): NavGroupId | null {
  if (['posts', 'pulse', 'taxonomy', 'pages', 'media'].includes(t)) return 'content'
  if (['circles', 'members', 'community-access', 'uid-vault'].includes(t)) return 'community'
  if (['economy-overview', 'economy-rules', 'economy-market', 'economy-games', 'economy-ledger'].includes(t)) {
    return 'economy'
  }
  if (['comments', 'guestbook', 'moderation-policy', 'geo-access'].includes(t)) return 'moderation'
  if (['announcements', 'links', 'domains', 'subscribers'].includes(t)) return 'operations'
  if (['site-config', 'ai-assistant', 'notifications', 'staff', 'ops'].includes(t)) return 'system'
  return null
}

function loadInitialOpenGroups(initialTab: AdminTab): Record<NavGroupId, boolean> {
  let base = { ...DEFAULT_OPEN_GROUPS }
  try {
    const raw = localStorage.getItem(NAV_GROUPS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<NavGroupId, boolean>>
      base = {
        content: typeof parsed.content === 'boolean' ? parsed.content : true,
        community: typeof parsed.community === 'boolean' ? parsed.community : true,
        economy: typeof parsed.economy === 'boolean' ? parsed.economy : true,
        moderation: typeof parsed.moderation === 'boolean' ? parsed.moderation : true,
        operations: typeof parsed.operations === 'boolean' ? parsed.operations : true,
        system: typeof parsed.system === 'boolean' ? parsed.system : true,
      }
    }
  } catch {
    /* ignore storage errors */
  }
  const activeGrp = getGroupForTab(initialTab)
  if (activeGrp) base[activeGrp] = true
  return base
}

function NavGroupIcon({ group }: { group: NavGroupId }) {
  switch (group) {
    case 'content':
      return <NavContentIcon size={13} className="ac-nav-group-ico" />
    case 'community':
      return <CirclesQuadIcon size={13} className="ac-nav-group-ico" />
    case 'economy':
      return <ShanshiCoinIcon size={13} className="ac-nav-group-ico" />
    case 'moderation':
      return <NavShieldIcon size={13} className="ac-nav-group-ico" />
    case 'operations':
      return <NavOperationsIcon size={13} className="ac-nav-group-ico" />
    case 'system':
      return <SlidersIcon size={13} className="ac-nav-group-ico" />
  }
}

function ChevronSvg() {
  return <ChevronDownIcon size={11} className="ac-nav-chevron" strokeWidth={1.9} />
}

function ExternalSiteSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M9.5 2.5H13.5V6.5M13.5 2.5L7.5 8.5M12 9.5V13H3V4H6.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

function LogoutSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M6.5 2.5H3V13.5H6.5M10.5 5L13.5 8L10.5 11M13 8H6"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

export function AdminApp() {
  const { language, isAuto, detectedLanguage, setLanguage } = useLanguage()
  const { mode, skin, setMode, setSkin } = useTheme()
  const s = getAdminStrings(language)
  const themeCopy = getThemeUiCopy(language)

  const [checking, setChecking] = useState(true)
  const [user, setUser] = useState<AdminUser | null>(null)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerLangOpen, setDrawerLangOpen] = useState(false)
  const [drawerThemeOpen, setDrawerThemeOpen] = useState(false)
  const [routeState, setRouteState] = useState<AdminRouteState>(() => resolveAdminRoute(window.location.hash))
  const tab = routeState.tab
  const subTab = routeState.subTab
  const [openGroups, setOpenGroups] = useState<Record<NavGroupId, boolean>>(() =>
    loadInitialOpenGroups(resolveAdminRoute(window.location.hash).tab),
  )
  const [startCreatePost, setStartCreatePost] = useState(false)
  const [startEditPostId, setStartEditPostId] = useState<string | null>(null)
  const [badges, setBadges] = useState({
    circles: 0,
    members: 0,
    comments: 0,
    guestbook: 0,
    geoAppeals: 0,
    links: 0,
    domainInquiries: 0,
    failedNotifications: 0,
  })
  const syncedCommunityUserRef = useRef<string | null>(null)

  useEffect(() => {
    adminApi<{ authenticated: boolean; user: AdminUser | null }>('/session')
      .then(res => setUser(res.authenticated ? res.user : null))
      .catch(() => setUser(null))
      .finally(() => setChecking(false))
  }, [])

  // Auto-sync a matching frontend community session whenever staff is signed into /admin/,
  // respecting explicit frontend sign-out until the next fresh login.
  useEffect(() => {
    if (!user) {
      syncedCommunityUserRef.current = null
      return
    }
    if (syncedCommunityUserRef.current === user.id) return
    if (isMemberSignedOutExplicitly()) return
    syncedCommunityUserRef.current = user.id
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch('/api/auth/session', {
          credentials: 'include',
          headers: { Accept: 'application/json' },
        })
        if (cancelled) return
        const sess = res.ok
          ? ((await res.json()) as { authenticated?: boolean; user?: { id?: string } | null })
          : null
        if (!sess?.authenticated || sess.user?.id !== user.id) {
          await adminApi('/profile/community-session', { method: 'POST', body: '{}' })
          if (!cancelled) broadcastAuthChange('login')
        }
      } catch {
        /* non-blocking */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user?.id])

  // Auto-return to login whenever any API returns 401
  useEffect(() => {
    return onAdminUnauthorized(() => {
      setUser(null)
      setSessionExpired(true)
    })
  }, [])

  const refreshBadges = useCallback(() => {
    void adminApi<DashboardData>('/dashboard')
      .then(d =>
        setBadges({
          circles: (d.circles?.pendingCircles ?? 0) + (d.circles?.openReports ?? 0),
          members: d.members?.pendingApproval ?? 0,
          comments: d.comments.pending,
          guestbook: d.guestbook.pending,
          geoAppeals: d.geoAppeals?.pending ?? 0,
          links: d.links?.pending ?? 0,
          domainInquiries: d.domainInquiries?.pending ?? 0,
          failedNotifications: d.failedNotifications ?? 0,
        }),
      )
      .catch(() => {})
  }, [])

  useEffect(() => {
    const onHash = () => {
      const next = resolveAdminRoute(window.location.hash)
      setRouteState(next)
      const grp = getGroupForTab(next.tab)
      if (grp) {
        setOpenGroups(prev => (prev[grp] ? prev : { ...prev, [grp]: true }))
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    if (!user) return
    try {
      localStorage.setItem('wwwss-admin-browser', '1')
    } catch {
      /* ignore storage errors */
    }
    refreshBadges()
  }, [user, tab, refreshBadges])

  function persistOpenGroups(next: Record<NavGroupId, boolean>) {
    try {
      localStorage.setItem(NAV_GROUPS_STORAGE_KEY, JSON.stringify(next))
    } catch {
      /* ignore storage errors */
    }
  }

  function selectTab(next: AdminTab | string, explicitSubTab?: string) {
    const parsed = resolveAdminRoute(next)
    const resolved: AdminRouteState = {
      tab: parsed.tab,
      subTab: explicitSubTab !== undefined ? explicitSubTab : parsed.subTab,
    }
    setRouteState(resolved)
    const grp = getGroupForTab(resolved.tab)
    if (grp) {
      setOpenGroups(prev => {
        if (prev[grp]) return prev
        const updated = { ...prev, [grp]: true }
        persistOpenGroups(updated)
        return updated
      })
    }
    setDrawerOpen(false)
    const hashStr = resolved.subTab ? `#${resolved.tab}/${resolved.subTab}` : `#${resolved.tab}`
    window.history.replaceState(null, '', hashStr)
  }

  function toggleGroup(id: NavGroupId) {
    setOpenGroups(prev => {
      const updated = { ...prev, [id]: !prev[id] }
      persistOpenGroups(updated)
      return updated
    })
  }

  async function logout() {
    try {
      await adminApi('/logout', { method: 'POST' })
    } finally {
      setSessionExpired(false)
      setUser(null)
    }
  }

  if (checking) {
    return (
      <div className="ac-login-wrap">
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--muted)' }}>
          {s.shell.loadingSession}
        </p>
      </div>
    )
  }

  if (!user) {
    return (
      <>
        <LoginView
          language={language}
          expiredNotice={sessionExpired}
          onSuccess={u => {
            clearMemberSignedOutFlag()
            syncedCommunityUserRef.current = null
            setSessionExpired(false)
            setUser(u)
          }}
        />
        <SwissToaster language={language} />
        <SwissTooltipHost />
      </>
    )
  }

  const navTree: Array<{
    id: NavGroupId
    label: string
    items: Array<{ id: AdminTab; label: string; badge?: number; visible: boolean }>
  }> = [
    {
      id: 'content',
      label: s.groups.content,
      items: [
        { id: 'posts', label: s.tabs.posts, visible: true },
        { id: 'pulse', label: s.tabs.pulse, visible: canRole(user, ['admin', 'editor']) },
        { id: 'taxonomy', label: s.tabs.taxonomy, visible: canRole(user, ['admin', 'editor']) },
        { id: 'pages', label: s.tabs.pages, visible: canRole(user, ['admin']) },
        { id: 'media', label: s.tabs.media, visible: canRole(user, ['admin', 'editor']) },
      ],
    },
    {
      id: 'community',
      label: s.groups.community,
      items: [
        {
          id: 'circles',
          label: s.tabs.circles,
          badge: badges.circles,
          visible: canRole(user, ['admin', 'editor', 'moderator']),
        },
        {
          id: 'members',
          label: s.tabs.members,
          badge: badges.members,
          visible: canRole(user, ['admin']),
        },
        {
          id: 'community-access',
          label: s.tabs.communityAccess,
          visible: canRole(user, ['admin']),
        },
        {
          id: 'uid-vault',
          label: s.tabs.uidVault,
          visible: canRole(user, ['admin']),
        },
      ],
    },
    {
      id: 'economy',
      label: s.groups.economy,
      items: [
        {
          id: 'economy-overview',
          label: s.tabs.economyOverview,
          visible: canRole(user, ['admin', 'editor', 'moderator']),
        },
        {
          id: 'economy-rules',
          label: s.tabs.economyRules,
          visible: canRole(user, ['admin']),
        },
        {
          id: 'economy-market',
          label: s.tabs.economyMarket,
          visible: canRole(user, ['admin']),
        },
        {
          id: 'economy-games',
          label: s.tabs.economyGames,
          visible: canRole(user, ['admin']),
        },
        {
          id: 'economy-ledger',
          label: s.tabs.economyLedger,
          visible: canRole(user, ['admin', 'moderator']),
        },
      ],
    },
    {
      id: 'moderation',
      label: s.groups.moderation,
      items: [
        { id: 'comments', label: s.tabs.comments, badge: badges.comments, visible: true },
        {
          id: 'guestbook',
          label: s.tabs.guestbook,
          badge: badges.guestbook,
          visible: canRole(user, ['admin', 'moderator']),
        },
        {
          id: 'moderation-policy',
          label: s.tabs.moderationPolicy,
          visible: canRole(user, ['admin', 'moderator']),
        },
        {
          id: 'geo-access',
          label: s.tabs.geoAccess,
          badge: badges.geoAppeals,
          visible: canRole(user, ['admin']),
        },
      ],
    },
    {
      id: 'operations',
      label: s.groups.operations,
      items: [
        { id: 'announcements', label: s.tabs.announcements, visible: canRole(user, ['admin', 'editor']) },
        { id: 'links', label: s.tabs.links, badge: badges.links, visible: true },
        {
          id: 'domains',
          label: s.tabs.domains,
          badge: badges.domainInquiries,
          visible: canRole(user, ['admin', 'editor']),
        },
        { id: 'subscribers', label: s.tabs.subscribers, visible: canRole(user, ['admin']) },
      ],
    },
    {
      id: 'system',
      label: s.groups.system,
      items: [
        { id: 'site-config', label: s.tabs.siteConfig, visible: canRole(user, ['admin']) },
        { id: 'ai-assistant', label: s.tabs.aiAssistant, visible: canRole(user, ['admin']) },
        {
          id: 'notifications',
          label: s.tabs.notifications,
          badge: badges.failedNotifications,
          visible: canRole(user, ['admin']),
        },
        { id: 'staff', label: s.tabs.staff, visible: canRole(user, ['admin']) },
        { id: 'ops', label: s.tabs.ops, visible: canRole(user, ['admin']) },
      ],
    },
  ]

  let activeParentLabel = ''
  let activeTitle = s.tabs.dashboard
  if (tab === 'profile') {
    activeParentLabel = s.groups.personal
    activeTitle = s.tabs.profile
  } else if (tab !== 'dashboard') {
    for (const grp of navTree) {
      const found = grp.items.find(i => i.id === tab)
      if (found) {
        activeParentLabel = grp.label
        activeTitle = found.label
        break
      }
    }
  }

  return (
    <AdminI18nContext.Provider value={{ language, s }}>
      <div className="ac-shell">
      {drawerOpen && <div className="ac-drawer-backdrop" onClick={() => setDrawerOpen(false)} />}

      <aside className={`ac-sidebar${drawerOpen ? ' is-open' : ''}`}>
        <div className="ac-side-head">
          <a className="ac-brand" href="/">
            <BrandLogo size={24} label="山色" />
          </a>
          <span className="ac-badge ac-badge-muted">CMS</span>
        </div>

        <nav className="ac-side-nav" aria-label="Admin sections">
          {/* Top-level Overview Entry */}
          <button
            type="button"
            className={`ac-nav-btn ac-nav-root${tab === 'dashboard' ? ' is-active' : ''}`}
            onClick={() => selectTab('dashboard')}
          >
            <span className="ac-nav-root-label">
              <NavDashboardIcon size={13} className="ac-nav-group-ico" />
              <span>{s.tabs.dashboard}</span>
            </span>
          </button>

          {/* 2-Level Collapsible Tree Groups */}
          {navTree.map(grp => {
            const visibleItems = grp.items.filter(i => i.visible)
            if (!visibleItems.length) return null
            const isOpen = openGroups[grp.id]
            const hasActiveChild = visibleItems.some(i => i.id === tab)
            const totalBadge = visibleItems.reduce((sum, i) => sum + (i.badge || 0), 0)

            return (
              <div key={grp.id} className={`ac-nav-tree-group${isOpen ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className={`ac-nav-parent${hasActiveChild ? ' has-active' : ''}`}
                  aria-expanded={isOpen}
                  onClick={() => toggleGroup(grp.id)}
                >
                  <span className="ac-nav-parent-label">
                    <NavGroupIcon group={grp.id} />
                    <span>{grp.label}</span>
                  </span>
                  <span className="ac-nav-parent-right">
                    {!isOpen && totalBadge > 0 && <span className="ac-nav-badge">{totalBadge}</span>}
                    <ChevronSvg />
                  </span>
                </button>

                {isOpen && (
                  <div className="ac-nav-children">
                    {visibleItems.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`ac-nav-btn ac-nav-sub-btn${tab === item.id ? ' is-active' : ''}`}
                        onClick={() => selectTab(item.id)}
                      >
                        <span>{item.label}</span>
                        {item.badge ? <span className="ac-nav-badge">{item.badge}</span> : null}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </nav>

        <div className="ac-side-foot">
          {/* Mobile-only drawer utility bar: Theme + 10-Language + Logout (declutters topbar on <= 767px) */}
          <div className="ac-side-mobile-tools">
            <button
              type="button"
              className={`ac-side-tool-btn${drawerThemeOpen ? ' is-open' : ''}`}
              aria-expanded={drawerThemeOpen}
              onClick={() => {
                setDrawerThemeOpen(v => !v)
                setDrawerLangOpen(false)
              }}
              aria-label={themeCopy.triggerAria}
            >
              <ThemeIcon mode={mode} size={13} />
              <span>{themeCopy.skins[skin].shortName}</span>
              <ChevronDownIcon size={10} className="ac-side-tool-chev" />
            </button>
            <button
              type="button"
              className={`ac-side-tool-btn${drawerLangOpen ? ' is-open' : ''}`}
              aria-expanded={drawerLangOpen}
              onClick={() => {
                setDrawerLangOpen(v => !v)
                setDrawerThemeOpen(false)
              }}
              aria-label={TRANSLATIONS[language].languageMenu.selectAria}
            >
              <GlobeGridIcon size={13} />
              <span>{LANGUAGE_META[language].shortLabel}</span>
              <ChevronDownIcon size={10} className="ac-side-tool-chev" />
            </button>
            <button
              type="button"
              className="ac-side-tool-btn is-danger"
              onClick={() => void logout()}
              aria-label={s.shell.logout}
            >
              <LogoutSvg />
              <span>{s.shell.logout}</span>
            </button>
          </div>

          {drawerThemeOpen && (
            <ThemePickerBody
              language={language}
              mode={mode}
              skin={skin}
              onModeChange={setMode}
              onSkinChange={setSkin}
              layout="drawer"
            />
          )}

          {drawerLangOpen && (
            <div className="ac-side-lang-grid" role="listbox" aria-label={TRANSLATIONS[language].languageMenu.selectAria}>
              <button
                type="button"
                role="option"
                aria-selected={isAuto}
                className={`ac-side-lang-opt is-full${isAuto ? ' is-selected' : ''}`}
                onClick={() => {
                  setLanguage('auto')
                  setDrawerLangOpen(false)
                }}
              >
                <span className="ac-side-lang-code">{TRANSLATIONS[language].languageMenu.autoBadge}</span>
                <span>{TRANSLATIONS[language].languageMenu.auto} · {LANGUAGE_META[detectedLanguage].nativeName}</span>
                {isAuto && <CheckIcon size={11} className="ac-side-lang-mark" />}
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
                    className={`ac-side-lang-opt${selected ? ' is-selected' : ''}`}
                    onClick={() => {
                      setLanguage(item.code)
                      setDrawerLangOpen(false)
                    }}
                  >
                    <span className="ac-side-lang-code">{item.shortLabel}</span>
                    <span>{item.nativeName}</span>
                    {selected && <CheckIcon size={11} className="ac-side-lang-mark" />}
                  </button>
                )
              })}
            </div>
          )}

          <button
            type="button"
            className={`ac-side-user${tab === 'profile' ? ' is-active' : ''}`}
            onClick={() => selectTab('profile')}
            title={s.tabs.profile}
            aria-current={tab === 'profile' ? 'page' : undefined}
          >
            <GuestbookAvatar seed={user.id} avatarUrl={user.avatarUrl} frame={user.avatarFrame} size={36} />
            <span className="ac-side-user-meta">
              <span className="ac-side-user-row">
                <strong>{user.displayName}</strong>
                <RoleBadge role={user.role} language={language} compact />
              </span>
              <span className="ac-side-user-sub">
                <span>@{user.username}{user.uid ? ` · UID ${user.uid}` : ''}</span>
                {user.totpEnabled && <i className="ac-side-user-2fa">2FA</i>}
              </span>
            </span>
            <span className="ac-side-user-arrow" aria-hidden="true">
              <ArrowRightIcon size={12} />
            </span>
          </button>
        </div>
      </aside>

      <div className="ac-main">
        <header className="ac-topbar">
          <div className="ac-topbar-left">
            <button
              type="button"
              className="ac-btn ac-mobile-toggle"
              onClick={() => setDrawerOpen(v => !v)}
              aria-label={s.shell.menu}
            >
              <MenuIcon size={15} />
            </button>
            <h1 className="ac-topbar-title">
              {activeParentLabel && (
                <span className="ac-topbar-crumb">
                  {activeParentLabel} <span>/</span>{' '}
                </span>
              )}
              {activeTitle}
            </h1>
          </div>
          <div className="ac-topbar-right">
            <a
              className="ed-tool-btn ac-topbar-act"
              href="/"
              target="_blank"
              rel="noreferrer"
              title={s.shell.siteLink}
              aria-label={s.shell.siteLink}
            >
              <ExternalSiteSvg />
              <span className="ac-topbar-act-label">{s.shell.siteLink}</span>
            </a>
            <LanguageMenu
              language={language}
              isAuto={isAuto}
              detectedLanguage={detectedLanguage}
              onSelect={setLanguage}
              variant="topbar"
            />
            <ThemeMenu
              language={language}
              mode={mode}
              skin={skin}
              onModeChange={setMode}
              onSkinChange={setSkin}
              className="ac-topbar-theme-btn"
              showShortcutHint={false}
            />
            <button
              type="button"
              className="ed-tool-btn ac-topbar-act ac-topbar-logout"
              onClick={() => void logout()}
              title={s.shell.logout}
              aria-label={s.shell.logout}
            >
              <LogoutSvg />
              <span className="ac-topbar-act-label">{s.shell.logout}</span>
            </button>
          </div>
        </header>

        <main className="ac-content">
          <Suspense fallback={<div className="ac-loading" aria-busy="true" />}>
          {tab === 'dashboard' && (
            <DashboardView
              user={user}
              onNavigate={next => selectTab(next)}
              canCreatePost={canRole(user, ['admin', 'editor'])}
              onNewPost={() => {
                setStartEditPostId(null)
                setStartCreatePost(true)
                selectTab('posts')
              }}
              onEditPost={postId => {
                setStartCreatePost(false)
                setStartEditPostId(postId)
                selectTab('posts')
              }}
            />
          )}
          {tab === 'posts' && (
            <PostsView
              user={user}
              initialCreate={startCreatePost}
              initialEditId={startEditPostId}
              onConsumedCreate={() => setStartCreatePost(false)}
              onConsumedEdit={() => setStartEditPostId(null)}
            />
          )}
          {tab === 'pulse' && canRole(user, ['admin', 'editor']) && (
            <PulseAdminView
              user={user}
              onOpenPostEditor={postId => {
                setStartCreatePost(false)
                setStartEditPostId(postId)
                selectTab('posts')
              }}
            />
          )}
          {tab === 'pages' && canRole(user, ['admin']) && <PagesView />}
          {tab === 'announcements' && canRole(user, ['admin', 'editor']) && <AnnouncementsView user={user} />}
          {tab === 'taxonomy' && canRole(user, ['admin', 'editor']) && <TaxonomyView user={user} />}
          {tab === 'media' && canRole(user, ['admin', 'editor']) && <MediaView />}
          {tab === 'circles' && (
            <CirclesAdminView
              user={user}
              mode="governance"
              activeSubTab={
                subTab === 'threads'
                  ? 'threads'
                  : subTab === 'reports'
                    ? 'reports'
                    : subTab === 'thread_types'
                      ? 'thread_types'
                      : 'circles'
              }
              onSubTabChange={next => selectTab('circles', next)}
              onNavigate={next => selectTab(next)}
              onCountsChanged={refreshBadges}
            />
          )}
          {tab === 'members' && canRole(user, ['admin']) && (
            <UsersView
              currentUser={user}
              mode="members"
              onCurrentUserUpdated={setUser}
              onCountsChanged={refreshBadges}
            />
          )}
          {tab === 'community-access' && canRole(user, ['admin']) && (
            <CommunityAccessView
              user={user}
              activeSubTab={
                (subTab === 'invites'
                  ? 'invites'
                  : subTab === 'oauth'
                    ? 'oauth'
                    : 'policy') as CommunityAccessSubTab
              }
              onSubTabChange={next => selectTab('community-access', next)}
              onNavigate={next => selectTab(next)}
            />
          )}
          {tab === 'uid-vault' && canRole(user, ['admin']) && (
            <UsersView currentUser={user} mode="uids" onCurrentUserUpdated={setUser} />
          )}
          {tab === 'economy-overview' && (
            <EconomyOverviewView user={user} onNavigate={next => selectTab(next)} />
          )}
          {tab === 'economy-rules' && canRole(user, ['admin']) && (
            <EconomyRulesView
              activeSubTab={
                (subTab === 'sinks' ? 'sinks' : subTab === 'levels' ? 'levels' : 'faucets') as EconomyRulesSubTab
              }
              onSubTabChange={next => selectTab('economy-rules', next)}
            />
          )}
          {tab === 'economy-market' && canRole(user, ['admin']) && (
            <EconomyMarketAdminView
              activeSubTab={(subTab === 'medals' ? 'medals' : 'items') as EconomyMarketSubTab}
              onSubTabChange={next => selectTab('economy-market', next)}
            />
          )}
          {tab === 'economy-games' && canRole(user, ['admin']) && (
            <EconomyGamesAdminView
              activeSubTab={
                (['quarry', 'codebreaker', 'mines', 'wheel', 'blackjack', 'hilo'].includes(subTab || '')
                  ? subTab
                  : 'quarry') as EconomyGamesSubTab
              }
              onSubTabChange={next => selectTab('economy-games', next)}
            />
          )}
          {tab === 'economy-ledger' && canRole(user, ['admin', 'moderator']) && (
            <EconomyLedgerView user={user} />
          )}
          {tab === 'comments' && <CommentsView user={user} onCountsChanged={refreshBadges} />}
          {tab === 'guestbook' && canRole(user, ['admin', 'moderator']) && (
            <GuestbookWordsView initialTab="guestbook" onCountsChanged={refreshBadges} />
          )}
          {tab === 'moderation-policy' && canRole(user, ['admin', 'moderator']) && (
            <ModerationPolicyView
              user={user}
              activeSubTab={(subTab === 'policy' ? 'policy' : 'words') as ModerationSubTab}
              onSubTabChange={next => selectTab('moderation-policy', next)}
              onNavigate={next => selectTab(next)}
            />
          )}
          {tab === 'geo-access' && canRole(user, ['admin']) && (
            <GeoAccessAdminView
              user={user}
              activeSubTab={(subTab === 'policy' ? 'policy' : 'appeals') as GeoAccessSubTab}
              onSubTabChange={next => selectTab('geo-access', next)}
              onCountsChanged={refreshBadges}
            />
          )}
          {tab === 'links' && (
            <LinksView
              user={user}
              activeSubTab={subTab === 'config' ? 'config' : 'directory'}
              onSubTabChange={next => selectTab('links', next)}
              onCountsChanged={refreshBadges}
            />
          )}
          {tab === 'domains' && canRole(user, ['admin', 'editor']) && (
            <DomainsAdminView
              user={user}
              activeSubTab={subTab === 'inquiries' ? 'inquiries' : 'domains'}
              onSubTabChange={next => selectTab('domains', next)}
              onCountsChanged={refreshBadges}
            />
          )}
          {tab === 'subscribers' && canRole(user, ['admin']) && <SubscribersView />}
          {tab === 'site-config' && canRole(user, ['admin']) && (
            <SettingsView
              group="site"
              activeSubTab={subTab || 'general'}
              onSubTabChange={next => selectTab('site-config', next)}
              onNavigate={next => selectTab(next)}
            />
          )}
          {tab === 'ai-assistant' && canRole(user, ['admin']) && (
            <AiAssistantAdminView
              activeSubTab={(subTab === 'logs' ? 'logs' : 'config') as AiAssistantSubTab}
              onSubTabChange={next => selectTab('ai-assistant', next)}
            />
          )}
          {tab === 'notifications' && canRole(user, ['admin']) && (
            <SettingsView
              group="notifications"
              activeSubTab={subTab || 'channels'}
              onSubTabChange={next => selectTab('notifications', next)}
              failedNotifications={badges.failedNotifications}
              onCountsChanged={refreshBadges}
              onNavigate={next => selectTab(next)}
            />
          )}
          {tab === 'staff' && canRole(user, ['admin']) && (
            <UsersView currentUser={user} mode="staff" onCurrentUserUpdated={setUser} />
          )}
          {tab === 'ops' && canRole(user, ['admin']) && (
            <DataOpsView
              activeSubTab={subTab === 'audit' ? 'audit' : 'backup'}
              onSubTabChange={next => selectTab('ops', next)}
            />
          )}
          {tab === 'profile' && <ProfileView user={user} onUserUpdated={setUser} />}
          </Suspense>
        </main>
      </div>

      <SwissToaster language={language} />
      <SwissTooltipHost />
      </div>
    </AdminI18nContext.Provider>
  )
}
