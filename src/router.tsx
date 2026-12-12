import { startTransition, useEffect, useState, type AnchorHTMLAttributes, type FocusEvent, type MouseEvent } from 'react'
import {
  maybeEngageScrollRestoreShieldForLocation,
  releaseScrollRestoreShield,
  resolveHashTargetY,
  runBeforeRouteLeaveFlush,
} from './blog/readingPosition'
import { SITE_URL } from './utils/constants'

export type RouteMatch =
  | { kind: 'home'; pathname: string; search: string }
  | { kind: 'circles'; tag?: string; pathname: string; search: string }
  | { kind: 'circle'; slug: string; pathname: string; search: string }
  | { kind: 'circle-thread-new'; slug?: string; pathname: string }
  | { kind: 'circle-thread-edit'; slug?: string; threadId: string; pathname: string }
  | { kind: 'circle-thread'; slug?: string; threadId: string; pathname: string }
  | { kind: 'circle-mod'; slug: string; pathname: string; search: string }
  | { kind: 'auth-login'; pathname: string; search: string }
  | { kind: 'auth-register'; pathname: string; search: string }
  | { kind: 'auth-invite'; inviteCode: string; pathname: string; search: string }
  | { kind: 'auth-verify-email'; pathname: string; search: string }
  | { kind: 'auth-reset-password'; pathname: string; search: string }
  | { kind: 'auth-oauth-complete'; pathname: string; search: string }
  | { kind: 'account'; pathname: string; search: string }
  | { kind: 'notifications'; pathname: string }
  | { kind: 'shanshi'; tab?: string; pathname: string; search: string }
  | { kind: 'arcade'; game?: string; pathname: string; search: string }
  | { kind: 'notes'; pathname: string; search: string }
  | { kind: 'post'; slug: string; pathname: string }
  | { kind: 'archive'; pathname: string }
  | { kind: 'links'; pathname: string }
  | { kind: 'category'; slug: string; pathname: string }
  | { kind: 'tag'; slug: string; pathname: string }
  | { kind: 'series-list'; pathname: string }
  | { kind: 'series'; slug: string; pathname: string }
  | { kind: 'author'; username: string; pathname: string }
  | { kind: 'user'; handle: string; scope?: 'visitor'; pathname: string }
  | { kind: 'guestbook'; pathname: string }
  | { kind: 'domains'; pathname: string }
  | { kind: 'observatory'; pathname: string }
  | {
      kind: 'unsubscribe'
      token: string
      subConfirm?: string
      subUnsub?: string
      circleToken?: string
      pathname: string
    }
  | { kind: 'error-preview'; code: 401 | 403 | 404 | 429 | 500 | 502 | 503; pathname: string; search: string }
  | { kind: 'legal'; doc: 'terms' | 'privacy' | 'rules'; pathname: string }
  | { kind: 'page'; slug: string; pathname: string }

const LEGACY_HASH_MAP: Record<string, string> = {
  '#guestbook': '/guestbook',
  '#collection': '/domains',
  '#observatory': '/observatory',
  '#overview': '/',
}

export function getCanonicalForumPath(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/circles') return '/forum'
  const editMatch = /^\/c\/([^/]+)\/t\/([^/]+)\/edit$/.exec(clean)
  if (editMatch) return `/t/${editMatch[2]}/edit`
  const threadMatch = /^\/c\/([^/]+)\/t\/([^/]+)$/.exec(clean)
  if (threadMatch) return `/t/${threadMatch[2]}`
  const newMatch = /^\/c\/([^/]+)\/new$/.exec(clean)
  if (newMatch) return `/f/${newMatch[1]}/new`
  const modMatch = /^\/c\/([^/]+)\/mod$/.exec(clean)
  if (modMatch) return `/f/${modMatch[1]}/mod`
  const boardMatch = /^\/c\/([^/]+)$/.exec(clean)
  if (boardMatch) return `/f/${boardMatch[1]}`
  return null
}

export function parseRoute(pathname: string, search = ''): RouteMatch {
  const clean = pathname.replace(/\/+$/, '') || '/'

  if (clean === '/') return { kind: 'home', pathname: '/', search }
  if (clean === '/forum' || clean === '/circles') return { kind: 'circles', pathname: '/forum', search }
  if (clean === '/forum/new') return { kind: 'circle-thread-new', slug: undefined, pathname: '/forum/new' }
  const forumTagMatch = /^\/forum\/tag\/([^/]+)$/.exec(clean)
  if (forumTagMatch) {
    return {
      kind: 'circles',
      tag: decodeURIComponent(forumTagMatch[1]),
      pathname: clean,
      search,
    }
  }
  if (clean === '/login') return { kind: 'auth-login', pathname: '/login', search }
  if (clean === '/register') return { kind: 'auth-register', pathname: '/register', search }
  if (clean === '/verify-email') return { kind: 'auth-verify-email', pathname: '/verify-email', search }
  if (clean === '/reset-password') return { kind: 'auth-reset-password', pathname: '/reset-password', search }
  if (clean === '/oauth/complete') {
    return { kind: 'auth-oauth-complete', pathname: '/oauth/complete', search }
  }
  if (clean === '/me') return { kind: 'account', pathname: '/me', search }
  if (clean === '/notifications') return { kind: 'notifications', pathname: '/notifications' }
  if (clean === '/arcade' || clean === '/games') {
    return { kind: 'arcade', pathname: clean, search }
  }
  const arcadeSub = /^\/(?:arcade|games)\/(quarry|codebreaker|mines|wheel|blackjack|hilo|leaderboard)$/.exec(clean)
  if (arcadeSub) {
    return { kind: 'arcade', game: arcadeSub[1], pathname: clean, search }
  }
  if (clean === '/shanshi/arcade') {
    const g = new URLSearchParams(search).get('game') || undefined
    return { kind: 'arcade', game: g, pathname: clean, search }
  }
  if (clean === '/shanshi' || clean === '/market') {
    return { kind: 'shanshi', pathname: clean, search }
  }
  const shanshiSub = /^\/shanshi\/(shop|medals|uids|bag)$/.exec(clean)
  if (shanshiSub) {
    return { kind: 'shanshi', tab: shanshiSub[1], pathname: clean, search }
  }
  if (clean === '/notes') return { kind: 'notes', pathname: '/notes', search }
  if (clean === '/archive') return { kind: 'archive', pathname: '/archive' }
  if (clean === '/series') return { kind: 'series-list', pathname: '/series' }
  if (clean === '/links') return { kind: 'links', pathname: '/links' }
  if (clean === '/guestbook') return { kind: 'guestbook', pathname: '/guestbook' }
  if (clean === '/domains') return { kind: 'domains', pathname: '/domains' }
  if (clean === '/observatory') return { kind: 'observatory', pathname: '/observatory' }
  if (clean === '/terms' || clean === '/pages/terms' || clean === '/legal') {
    return { kind: 'legal', doc: 'terms', pathname: '/terms' }
  }
  if (clean === '/privacy' || clean === '/pages/privacy') {
    return { kind: 'legal', doc: 'privacy', pathname: '/privacy' }
  }
  if (clean === '/rules' || clean === '/pages/rules') {
    return { kind: 'legal', doc: 'rules', pathname: '/rules' }
  }
  if (clean === '/unsubscribe') {
    const qs = new URLSearchParams(search)
    const token = qs.get('token') || ''
    const subConfirm = qs.get('sub_confirm') || ''
    const subUnsub = qs.get('sub_unsub') || ''
    const circleToken = qs.get('circle_token') || ''
    return { kind: 'unsubscribe', token, subConfirm, subUnsub, circleToken, pathname: '/unsubscribe' }
  }

  const shortThreadEditMatch = /^\/t\/([^/]+)\/edit$/.exec(clean)
  if (shortThreadEditMatch) {
    return {
      kind: 'circle-thread-edit',
      slug: undefined,
      threadId: decodeURIComponent(shortThreadEditMatch[1]),
      pathname: clean,
    }
  }

  const shortThreadMatch = /^\/t\/([^/]+)$/.exec(clean)
  if (shortThreadMatch) {
    return {
      kind: 'circle-thread',
      slug: undefined,
      threadId: decodeURIComponent(shortThreadMatch[1]),
      pathname: clean,
    }
  }

  const circleThreadEditMatch = /^\/(?:f|c)\/([^/]+)\/t\/([^/]+)\/edit$/.exec(clean)
  if (circleThreadEditMatch) {
    return {
      kind: 'circle-thread-edit',
      slug: decodeURIComponent(circleThreadEditMatch[1]),
      threadId: decodeURIComponent(circleThreadEditMatch[2]),
      pathname: clean,
    }
  }

  const circleThreadMatch = /^\/(?:f|c)\/([^/]+)\/t\/([^/]+)$/.exec(clean)
  if (circleThreadMatch) {
    return {
      kind: 'circle-thread',
      slug: decodeURIComponent(circleThreadMatch[1]),
      threadId: decodeURIComponent(circleThreadMatch[2]),
      pathname: clean,
    }
  }

  const circleThreadNewMatch = /^\/(?:f|c)\/([^/]+)\/new$/.exec(clean)
  if (circleThreadNewMatch) {
    return { kind: 'circle-thread-new', slug: decodeURIComponent(circleThreadNewMatch[1]), pathname: clean }
  }

  const circleModMatch = /^\/(?:f|c)\/([^/]+)\/mod$/.exec(clean)
  if (circleModMatch) {
    return { kind: 'circle-mod', slug: decodeURIComponent(circleModMatch[1]), pathname: clean, search }
  }

  const circleMatch = /^\/(?:f|c)\/([^/]+)$/.exec(clean)
  if (circleMatch) {
    return { kind: 'circle', slug: decodeURIComponent(circleMatch[1]), pathname: clean, search }
  }

  const inviteMatch = /^\/i\/([^/]+)$/.exec(clean)
  if (inviteMatch) {
    return {
      kind: 'auth-invite',
      inviteCode: decodeURIComponent(inviteMatch[1]),
      pathname: clean,
      search,
    }
  }

  const postMatch = /^\/posts\/([^/]+)$/.exec(clean)
  if (postMatch) return { kind: 'post', slug: decodeURIComponent(postMatch[1]), pathname: clean }

  const catMatch = /^\/categories\/([^/]+)$/.exec(clean)
  if (catMatch) return { kind: 'category', slug: decodeURIComponent(catMatch[1]), pathname: clean }

  const tagMatch = /^\/tags\/([^/]+)$/.exec(clean)
  if (tagMatch) return { kind: 'tag', slug: decodeURIComponent(tagMatch[1]), pathname: clean }

  const seriesMatch = /^\/series\/([^/]+)$/.exec(clean)
  if (seriesMatch) return { kind: 'series', slug: decodeURIComponent(seriesMatch[1]), pathname: clean }

  const authorMatch = /^\/authors\/([^/]+)$/.exec(clean)
  if (authorMatch) return { kind: 'author', username: decodeURIComponent(authorMatch[1]), pathname: clean }

  const userMatch = /^\/u\/([^/]+)$/.exec(clean)
  if (userMatch) {
    const qs = new URLSearchParams(search)
    const scope = qs.get('scope') === 'visitor' ? 'visitor' : undefined
    return { kind: 'user', handle: decodeURIComponent(userMatch[1]), scope, pathname: clean }
  }

  const errPreviewMatch = /^\/_error\/(401|403|404|429|500|502|503)$/.exec(clean)
  if (errPreviewMatch) {
    return {
      kind: 'error-preview',
      code: Number(errPreviewMatch[1]) as 401 | 403 | 404 | 429 | 500 | 502 | 503,
      pathname: clean,
      search,
    }
  }

  const pMatch = /^\/p\/([^/]+)$/.exec(clean)
  if (pMatch) return { kind: 'page', slug: decodeURIComponent(pMatch[1]), pathname: clean }

  const topSlug = clean.slice(1)
  if (topSlug && !topSlug.includes('/')) {
    return { kind: 'page', slug: decodeURIComponent(topSlug), pathname: clean }
  }

  return { kind: 'page', slug: '__404__', pathname: clean }
}

export type NavigationKind = 'initial' | 'push' | 'pop'

let lastNavigationKind: NavigationKind = 'initial'
let programmaticPopDepth = 0

export function getNavigationKind(): NavigationKind {
  return lastNavigationKind
}

export function getDocumentNavigationType(): 'reload' | 'back_forward' | 'navigate' {
  if (typeof performance === 'undefined') return 'navigate'
  try {
    const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    const navType = entries?.[0]?.type
    if (navType === 'reload' || navType === 'back_forward') return navType
  } catch {
    /* ignore */
  }
  return 'navigate'
}

function extractHostname(urlStr: string | null | undefined): string {
  if (!urlStr) return ''
  try {
    return new URL(urlStr).hostname.toLowerCase()
  } catch {
    return ''
  }
}

let configuredSiteHost = extractHostname(SITE_URL)

export function setConfiguredSiteUrl(url: string | null | undefined) {
  const host = extractHostname(url)
  if (host) configuredSiteHost = host
}

/**
 * Mirrors the backend SPA route boundary in `server/app.mjs`:
 * excludes `/admin`, `/api`, `/uploads`, `/og`, `/assets`, and file-like dotted paths
 * (such as `/rss.xml`, `/feed.json`, `/posts/foo.md`, `/t/123.md`) while keeping `/u/*` & `/authors/*`.
 */
export function isSpaInternalPath(pathname: string): boolean {
  const raw = String(pathname || '').trim()
  if (!raw.startsWith('/') || raw.startsWith('//')) return false
  const clean = raw.split(/[?#]/)[0] || '/'
  if (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/api' ||
    clean.startsWith('/api/') ||
    clean.startsWith('/uploads/') ||
    clean.startsWith('/og/') ||
    clean.startsWith('/assets/')
  ) {
    return false
  }
  if (clean.includes('.') && !clean.startsWith('/u/') && !clean.startsWith('/authors/')) {
    return false
  }
  return true
}

function isStandardHttpPort(port: string): boolean {
  return port === '' || port === '80' || port === '443'
}

/**
 * Resolves a raw link `href` (relative path OR full same-site URL) to a normalized SPA target
 * (`pathname + search + hash`), or returns `null` if it should be handled natively by the browser.
 */
export function resolveSpaInternalHref(rawHref: string | null | undefined): string | null {
  const trimmed = String(rawHref || '').trim()
  if (!trimmed || trimmed.startsWith('#')) return null
  if (/^(?:mailto:|tel:|javascript:|data:|blob:)/i.test(trimmed)) return null

  const base =
    typeof window !== 'undefined' && window.location?.href ? window.location.href : SITE_URL

  let parsed: URL
  try {
    parsed = new URL(trimmed, base)
  } catch {
    return null
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null

  const targetHost = parsed.hostname.toLowerCase()
  const matchesCurrentOrigin =
    typeof window !== 'undefined' &&
    Boolean(window.location?.origin) &&
    (parsed.origin === window.location.origin ||
      (targetHost === window.location.hostname.toLowerCase() &&
        (parsed.port === window.location.port ||
          (isStandardHttpPort(parsed.port) && isStandardHttpPort(window.location.port)))))
  const matchesConfiguredSite =
    Boolean(configuredSiteHost) && targetHost === configuredSiteHost && isStandardHttpPort(parsed.port)

  if (!matchesCurrentOrigin && !matchesConfiguredSite) return null
  if (!isSpaInternalPath(parsed.pathname)) return null

  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}

export function isSameSiteHref(rawHref: string | null | undefined): boolean {
  const trimmed = String(rawHref || '').trim()
  if (!trimmed || trimmed.startsWith('#')) return true
  if (/^(?:mailto:|tel:|javascript:|data:|blob:)/i.test(trimmed)) return false
  const base =
    typeof window !== 'undefined' && window.location?.href ? window.location.href : SITE_URL
  try {
    const parsed = new URL(trimmed, base)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    const targetHost = parsed.hostname.toLowerCase()
    if (
      typeof window !== 'undefined' &&
      window.location?.hostname &&
      (parsed.origin === window.location.origin ||
        (targetHost === window.location.hostname.toLowerCase() &&
          (parsed.port === window.location.port ||
            (isStandardHttpPort(parsed.port) && isStandardHttpPort(window.location.port)))))
    ) {
      return true
    }
    return Boolean(configuredSiteHost) && targetHost === configuredSiteHost && isStandardHttpPort(parsed.port)
  } catch {
    return false
  }
}

function scrollToHashElement(hash: string) {
  const y = resolveHashTargetY(hash)
  if (y !== null) {
    window.scrollTo({ top: y, behavior: 'smooth' })
    return
  }
  const raw = hash.replace(/^#/, '')
  if (!raw) return
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    /* keep raw */
  }
  document.getElementById(decoded)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export function navigate(to: string, { replace = false } = {}) {
  if (typeof window === 'undefined') return
  const target = new URL(to, window.location.origin)
  const nextUrl = `${target.pathname}${target.search}${target.hash}`
  const curUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
  const sameDocument =
    target.pathname === window.location.pathname && target.search === window.location.search

  if (sameDocument && target.hash) {
    if (nextUrl !== curUrl) {
      if (replace) window.history.replaceState(null, '', nextUrl)
      else window.history.pushState(null, '', nextUrl)
    }
    releaseScrollRestoreShield()
    scrollToHashElement(target.hash)
    return
  }

  if (nextUrl === curUrl) return
  runBeforeRouteLeaveFlush()
  lastNavigationKind = 'push'
  maybeEngageScrollRestoreShieldForLocation(target.pathname, target.hash, 'push')
  if (replace) window.history.replaceState(null, '', nextUrl)
  else window.history.pushState(null, '', nextUrl)
  programmaticPopDepth++
  try {
    window.dispatchEvent(new PopStateEvent('popstate'))
  } finally {
    programmaticPopDepth--
  }
  if (!target.hash) {
    releaseScrollRestoreShield()
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
}

export function useRoute(ssrHydrate = false): RouteMatch {
  const [route, setRoute] = useState<RouteMatch>(() => {
    if (ssrHydrate || typeof window === 'undefined') {
      return { kind: 'home', pathname: '/', search: '' }
    }
    return parseRoute(window.location.pathname, window.location.search)
  })

  useEffect(() => {
    // Seamless migration of legacy #guestbook / #collection / #observatory links
    const legacyTarget =
      window.location.pathname === '/' && LEGACY_HASH_MAP[window.location.hash]
        ? LEGACY_HASH_MAP[window.location.hash]
        : null
    if (legacyTarget) {
      window.history.replaceState(null, '', legacyTarget)
    }

    const canonicalizeLegacyForum = () => {
      const nextCanonical = getCanonicalForumPath(window.location.pathname)
      if (nextCanonical) {
        window.history.replaceState(null, '', `${nextCanonical}${window.location.search}${window.location.hash}`)
      }
    }
    canonicalizeLegacyForum()

    let lastPathAndSearch = `${window.location.pathname}${window.location.search}`

    const sync = () => {
      canonicalizeLegacyForum()
      const curPathAndSearch = `${window.location.pathname}${window.location.search}`
      const isHashOnlyPop = curPathAndSearch === lastPathAndSearch
      lastPathAndSearch = curPathAndSearch
      if (isHashOnlyPop) {
        releaseScrollRestoreShield()
        return
      }
      if (programmaticPopDepth === 0) {
        lastNavigationKind = 'pop'
        maybeEngageScrollRestoreShieldForLocation(window.location.pathname, window.location.hash, 'pop')
      }
      const next = parseRoute(window.location.pathname, window.location.search)
      startTransition(() => {
        setRoute(next)
      })
    }
    setRoute(parseRoute(window.location.pathname, window.location.search))
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  return route
}

let routePrefetcher: ((to: string) => void) | null = null

export function registerRoutePrefetcher(fn: ((to: string) => void) | null) {
  routePrefetcher = fn
}

export function prefetchRoute(to: string) {
  if (!to || typeof window === 'undefined') return
  routePrefetcher?.(to)
}

const PROSE_SPA_LINK_SCOPE = '.md-prose, .md-fn-popover'

function findProseInternalAnchor(target: EventTarget | null): HTMLAnchorElement | null {
  const el = target instanceof Element ? target : null
  if (!el) return null
  const anchor = el.closest<HTMLAnchorElement>('a[href]')
  if (!anchor) return null
  if (!anchor.closest(PROSE_SPA_LINK_SCOPE)) return null
  if (
    anchor.hasAttribute('download') ||
    anchor.matches('a.md-mention[data-mention-handle]') ||
    anchor.classList.contains('md-heading-anchor') ||
    Boolean(anchor.closest('sup.md-fn-ref'))
  ) {
    return null
  }
  return anchor
}

/**
 * Global delegated click + hover/focus prefetch bridge for internal links rendered inside
 * Markdown HTML containers (`.md-prose` and `.md-fn-popover`) across posts, custom pages,
 * forum threads, replies, comments, pulse notes, and guestbook AI answers.
 */
export function useProseSpaLinks() {
  useEffect(() => {
    const onPrefetchEvent = (e: Event) => {
      const anchor = findProseInternalAnchor(e.target)
      if (!anchor) return
      const internal = resolveSpaInternalHref(anchor.getAttribute('href'))
      if (internal) prefetchRoute(internal)
    }

    const onClick = (e: globalThis.MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return
      }
      const anchor = findProseInternalAnchor(e.target)
      if (!anchor) return
      const internal = resolveSpaInternalHref(anchor.getAttribute('href'))
      if (!internal) return

      e.preventDefault()
      const fnPop = anchor.closest<HTMLElement>('.md-fn-popover')
      if (fnPop) {
        fnPop.style.display = 'none'
        fnPop.classList.remove('is-touch')
      }
      navigate(internal)
    }

    document.addEventListener('mouseover', onPrefetchEvent)
    document.addEventListener('focusin', onPrefetchEvent)
    document.addEventListener('click', onClick)
    return () => {
      document.removeEventListener('mouseover', onPrefetchEvent)
      document.removeEventListener('focusin', onPrefetchEvent)
      document.removeEventListener('click', onClick)
    }
  }, [])
}

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string
  replace?: boolean
}

export function Link({ to, replace, onClick, onMouseEnter, onFocus, ...rest }: LinkProps) {
  const handleMouseEnter = (e: MouseEvent<HTMLAnchorElement>) => {
    onMouseEnter?.(e)
    prefetchRoute(to)
  }

  const handleFocus = (e: FocusEvent<HTMLAnchorElement>) => {
    onFocus?.(e)
    prefetchRoute(to)
  }

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      rest.target === '_blank'
    ) {
      return
    }
    e.preventDefault()
    navigate(to, { replace })
  }
  return (
    <a
      href={to}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onFocus={handleFocus}
      {...rest}
    />
  )
}
