import { ApiError } from '../guestbook/shared'
import { getAjaxCache, setAjaxCache } from '../utils/ajaxCache'
import { checkAndBroadcastGeoBlocked, type GeoDiagnosticInfo } from './geoGuard'
import type {
  ArchiveResult,
  BlogBootstrap,
  DomainDnsPayload,
  FriendLinksResponse,
  InitialSsrPayload,
  NavItemConfig,
  NavPage,
  NavPreviewPayload,
  PostDetail,
  PostReactionsState,
  PostsFeedResult,
  PublicComment,
  PublicDomainItem,
  PublicPage,
  PublicSeriesListResult,
  PublicSiteSettings,
  PulseNotesResponse,
  ReactionKind,
  SeriesDetailData,
  UserProfilePayload,
} from './types'

const NAV_SNAPSHOT_STORAGE_KEY = 'wwwss-nav-snapshot-v1'

export interface CachedNavSnapshot {
  siteTitle?: string
  defaultThemeSkin?: 'swiss' | 'minimal' | 'paper'
  navModules?: PublicSiteSettings['navModules']
  navItems?: NavItemConfig[]
  navPages?: NavPage[]
  friendLinksEnabled?: boolean
  economyEnabled?: boolean
  arcadeEnabled?: boolean
}

export function readCachedNavSnapshot(): CachedNavSnapshot | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(NAV_SNAPSHOT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as CachedNavSnapshot
  } catch {
    return null
  }
}

export function writeCachedNavSnapshotFromBootstrap(boot: BlogBootstrap): CachedNavSnapshot {
  const snapshot: CachedNavSnapshot = {
    siteTitle: boot.settings.siteTitle,
    defaultThemeSkin: boot.settings.defaultThemeSkin,
    navModules: boot.settings.navModules,
    navItems: Array.isArray(boot.settings.navItems) ? boot.settings.navItems : undefined,
    navPages: Array.isArray(boot.navPages) ? boot.navPages : [],
    friendLinksEnabled: boot.settings.friendLinks?.enabled ?? true,
    economyEnabled: boot.settings.economy?.enabled !== false,
    arcadeEnabled:
      boot.settings.economy?.enabled !== false && boot.settings.economy?.games?.enabled !== false,
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(NAV_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot))
    } catch {
      /* ignore quota / privacy mode storage errors */
    }
  }
  return snapshot
}

export function patchCachedNavSnapshot(patch: Partial<CachedNavSnapshot>): void {
  if (typeof window === 'undefined') return
  try {
    const current = readCachedNavSnapshot()
    if (!current) return
    window.localStorage.setItem(NAV_SNAPSHOT_STORAGE_KEY, JSON.stringify({ ...current, ...patch }))
  } catch {
    /* ignore storage errors */
  }
}

export function clearCachedNavSnapshot(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(NAV_SNAPSHOT_STORAGE_KEY)
  } catch {
    /* ignore storage errors */
  }
}

declare global {
  interface Window {
    __WWWSS_INITIAL__?: InitialSsrPayload
  }
}

let consumedInitialRoute: string | null = null

export function readInitialState(expectedRoute?: string): InitialSsrPayload | null {
  if (typeof window === 'undefined') return null
  const payload = window.__WWWSS_INITIAL__
  if (!payload) return null
  if (expectedRoute && payload.route !== expectedRoute) return null
  return payload
}

export function consumeInitialRouteData(route: string): InitialSsrPayload | null {
  if (typeof window === 'undefined') return null
  const payload = window.__WWWSS_INITIAL__
  if (!payload || payload.route !== route || consumedInitialRoute === route) return null
  consumedInitialRoute = route
  return payload
}

export async function blogApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const body = options.body ?? (options.method && options.method !== 'GET' ? '{}' : undefined)
  const res = await fetch(`/api/blog${path}`, {
    ...options,
    body,
    credentials: 'same-origin',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    checkAndBroadcastGeoBlocked(res.status, data)
    throw new ApiError(data.error || 'unavailable', res.status)
  }
  return data as T
}

export interface GeoStatusResponse {
  blocked: boolean
  shadowBlocked: boolean
  mode: 'block' | 'shadow' | 'off'
  reason: string
  geo: GeoDiagnosticInfo
  appealToken: string
  customNoticeZh: string
  customNoticeEn: string
  contactEmail: string
}

export function fetchGeoStatus(
  params: { path?: string; geoTest?: string } = {},
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams()
  if (params.path) qs.set('path', params.path)
  if (params.geoTest) qs.set('_geo_test', params.geoTest)
  const query = qs.toString()
  return blogApi<GeoStatusResponse>(`/geo/status${query ? `?${query}` : ''}`, { signal })
}

export function submitGeoAppeal(payload: {
  category: 'false_positive' | 'proxy_exit' | 'whitelist_request' | 'other'
  email?: string
  message: string
  appealToken?: string
  requestPath?: string
  website?: string
}) {
  return blogApi<{ ticketNo: string; createdAt: string }>('/geo/appeal', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchBootstrap(signal?: AbortSignal) {
  let qs = ''
  if (typeof window !== 'undefined') {
    const geoTest = new URLSearchParams(window.location.search).get('_geo_test')
    if (geoTest) qs = `?_geo_test=${encodeURIComponent(geoTest)}`
  }
  return blogApi<BlogBootstrap>(`/bootstrap${qs}`, { signal })
}

export function fetchNavPreview(signal?: AbortSignal) {
  return blogApi<NavPreviewPayload>('/nav-preview', { signal })
}

export function fetchPosts(
  params: {
    page?: number
    limit?: number
    category?: string
    tag?: string
    lang?: string
    author?: string
    q?: string
    sort?: 'latest' | 'popular' | 'liked'
  },
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams()
  if (params.page && params.page > 1) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.category) qs.set('category', params.category)
  if (params.tag) qs.set('tag', params.tag)
  if (params.lang) qs.set('lang', params.lang)
  if (params.author) qs.set('author', params.author)
  if (params.q) qs.set('q', params.q)
  if (params.sort && params.sort !== 'latest') qs.set('sort', params.sort)
  const query = qs.toString()
  return blogApi<PostsFeedResult>(`/posts${query ? `?${query}` : ''}`, { signal })
}

export function getStoredUnlockToken(slug: string): string {
  if (typeof window === 'undefined') return ''
  try {
    return sessionStorage.getItem(`wwwss-unlock:${slug}`) || ''
  } catch {
    return ''
  }
}

export function saveUnlockToken(slug: string, token: string): void {
  if (typeof window === 'undefined') return
  try {
    if (token) sessionStorage.setItem(`wwwss-unlock:${slug}`, token)
    else sessionStorage.removeItem(`wwwss-unlock:${slug}`)
  } catch {
    /* ignore */
  }
}

const postPrefetchInflight = new Map<string, Promise<void>>()
const pagePrefetchInflight = new Map<string, Promise<void>>()

export function fetchPostBySlug(slug: string, signal?: AbortSignal, previewToken?: string) {
  const qs = previewToken ? `?preview=${encodeURIComponent(previewToken)}` : ''
  const unlockTok = getStoredUnlockToken(slug)
  return blogApi<{ post: PostDetail }>(`/posts/${encodeURIComponent(slug)}${qs}`, {
    signal,
    headers: unlockTok ? { 'X-Post-Unlock': unlockTok } : undefined,
  })
}

export function prefetchPostBySlug(slug: string) {
  const clean = String(slug || '').trim()
  if (!clean || typeof window === 'undefined') return
  const cacheKey = `blog:post:${clean}`
  if (getAjaxCache<PostDetail>(cacheKey)) return
  if (postPrefetchInflight.has(clean)) return
  const task = fetchPostBySlug(clean)
    .then(res => {
      if (res?.post) setAjaxCache(cacheKey, res.post, 120_000)
    })
    .catch(() => {
      /* ignore speculative prefetch failures */
    })
    .finally(() => {
      postPrefetchInflight.delete(clean)
    })
  postPrefetchInflight.set(clean, task)
}

export async function unlockProtectedPost(slug: string, password: string) {
  const res = await blogApi<{ unlockToken: string; post: PostDetail }>(
    `/posts/${encodeURIComponent(slug)}/unlock`,
    { method: 'POST', body: JSON.stringify({ password }) },
  )
  if (res.unlockToken) saveUnlockToken(slug, res.unlockToken)
  return res
}

export function togglePostReaction(slug: string, kind: ReactionKind) {
  const unlockTok = getStoredUnlockToken(slug)
  return blogApi<{ reactions: PostReactionsState }>(
    `/posts/${encodeURIComponent(slug)}/react`,
    {
      method: 'POST',
      headers: unlockTok ? { 'X-Post-Unlock': unlockTok } : undefined,
      body: JSON.stringify({ kind }),
    },
  )
}

export function recordPostView(slug: string) {
  return blogApi<{ viewCount: number }>(`/posts/${encodeURIComponent(slug)}/view`, { method: 'POST' })
}

export function togglePostLike(slug: string) {
  const unlockTok = getStoredUnlockToken(slug)
  return blogApi<{ liked: boolean; likeCount: number }>(`/posts/${encodeURIComponent(slug)}/like`, {
    method: 'POST',
    headers: unlockTok ? { 'X-Post-Unlock': unlockTok } : undefined,
  })
}

export function fetchPostComments(slug: string, signal?: AbortSignal) {
  const unlockTok = getStoredUnlockToken(slug)
  return blogApi<{
    total: number
    comments: PublicComment[]
    allowComments: boolean
    pendingAiInvocations?: import('../utils/i18n-ai').PendingAiInvocation[]
  }>(
    `/posts/${encodeURIComponent(slug)}/comments`,
    {
      signal,
      headers: unlockTok ? { 'X-Post-Unlock': unlockTok } : undefined,
    },
  )
}

export function submitPostComment(
  slug: string,
  payload: {
    name: string
    email?: string
    website?: string
    body: string
    seed: string
    requestId: string
    parentId?: string | null
    replyToId?: string | null
    notifyReplies?: boolean
    powToken?: string
    hp?: string
  },
) {
  const unlockTok = getStoredUnlockToken(slug)
  return blogApi<{
    id: string
    status: 'pending' | 'published'
    coinReward?: import('../economy/economyApi').CoinRewardHint
    aiTrigger?: import('../utils/i18n-ai').AiTriggerResult
  }>(`/posts/${encodeURIComponent(slug)}/comments`, {
      method: 'POST',
      headers: unlockTok ? { 'X-Post-Unlock': unlockTok } : undefined,
      body: JSON.stringify(payload),
    },
  )
}

export function fetchArchive(signal?: AbortSignal) {
  return blogApi<ArchiveResult>('/archive', { signal })
}

export function fetchCustomPage(slug: string, signal?: AbortSignal) {
  return blogApi<{ page: PublicPage }>(`/pages/${encodeURIComponent(slug)}`, { signal })
}

export function prefetchCustomPage(slug: string) {
  const clean = String(slug || '').trim()
  if (!clean || clean === '__404__' || typeof window === 'undefined') return
  const cacheKey = `blog:page:${clean}`
  if (getAjaxCache<PublicPage>(cacheKey)) return
  if (pagePrefetchInflight.has(clean)) return
  const task = fetchCustomPage(clean)
    .then(res => {
      if (res?.page) setAjaxCache(cacheKey, res.page, 180_000)
    })
    .catch(() => {
      /* ignore speculative prefetch failures */
    })
    .finally(() => {
      pagePrefetchInflight.delete(clean)
    })
  pagePrefetchInflight.set(clean, task)
}

export function fetchFriendLinks(signal?: AbortSignal) {
  return blogApi<FriendLinksResponse>('/links', { signal })
}

export function applyFriendLink(payload: {
  name: string
  url: string
  logoUrl?: string
  description: string
  category?: string
  rssUrl?: string
  contactEmail?: string
  note?: string
  powToken?: string
  hp?: string
}) {
  return blogApi<{ id?: string; submitted: boolean; status: 'pending' }>('/links/apply', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function confirmUnsubscribe(token: string) {
  return blogApi<{ unsubscribed: boolean }>('/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export function fetchAuthorProfile(username: string, signal?: AbortSignal) {
  return blogApi<{ profile: UserProfilePayload }>(`/authors/${encodeURIComponent(username)}`, { signal })
}

export function fetchVisitorProfile(name: string, signal?: AbortSignal, scope?: 'visitor') {
  const qs = scope === 'visitor' ? '?scope=visitor' : ''
  return blogApi<{ profile: UserProfilePayload }>(`/users/${encodeURIComponent(name)}${qs}`, { signal })
}

export function fetchSeriesList(signal?: AbortSignal) {
  return blogApi<PublicSeriesListResult>('/series', { signal })
}

export function fetchSeriesBySlug(slug: string, signal?: AbortSignal) {
  return blogApi<{ series: SeriesDetailData }>(`/series/${encodeURIComponent(slug)}`, { signal })
}

export function fetchPulseNotes(
  params: { page?: number; limit?: number; tag?: string } = {},
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams()
  if (params.page && params.page > 1) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.tag) qs.set('tag', params.tag)
  const q = qs.toString()
  return blogApi<PulseNotesResponse>(`/notes${q ? `?${q}` : ''}`, { signal })
}

export function togglePulseLike(id: string) {
  return blogApi<{ liked: boolean; likeCount: number }>(`/notes/${encodeURIComponent(id)}/like`, {
    method: 'POST',
  })
}

export function fetchPublicDomains(signal?: AbortSignal) {
  return blogApi<{ domains: PublicDomainItem[] }>('/domains', { signal })
}

export function fetchDomainDns(domain: string, signal?: AbortSignal) {
  return blogApi<DomainDnsPayload>(`/domains/${encodeURIComponent(domain)}/dns`, { signal })
}

export function submitDomainInquiry(payload: {
  domainId: string
  name: string
  email: string
  budget?: string
  message: string
  powToken?: string
  hp?: string
}) {
  return blogApi<{ id?: string; submitted: boolean }>('/domains/inquire', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function subscribeNewsletter(payload: { email: string; name?: string; hp?: string }) {
  return blogApi<{ status: 'pending_confirmation' | 'already_active' }>('/subscribe', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function confirmNewsletterSubscription(token: string) {
  return blogApi<{ confirmed: boolean; email: string }>('/subscribe/confirm', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export function unsubscribeNewsletter(token: string) {
  return blogApi<{ unsubscribed: boolean; email: string }>('/subscribe/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}
