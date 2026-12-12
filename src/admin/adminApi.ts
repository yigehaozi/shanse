import { ApiError } from '../guestbook/shared'
import { clearCachedNavSnapshot } from '../blog/api'
import type { FriendLinksSettings, NavItemConfig, PostSummary } from '../blog/types'
import type { Language } from '../utils/languages'
import { formatAuditActionLocalized } from './adminI18n'

export type Role = 'admin' | 'editor' | 'moderator'

export interface AdminUser {
  id: string
  uid?: number | null
  isVanityUid?: boolean
  uidLabel?: string
  username: string
  displayName: string
  email: string
  avatarUrl: string
  customAvatarUrl?: string
  avatarFrame?: string
  bio: string
  role: Role
  status: 'active' | 'disabled'
  totpEnabled: boolean
  createdAt: string
  updatedAt: string
  lastLoginAt: string | null
}

export interface UidReservationItem {
  id: string
  action: 'reserve' | 'release'
  kind: 'exact' | 'range'
  uidStart: number
  uidEnd: number
  label: string
  note: string
  enabled: boolean
  forSale?: boolean
  coinPrice?: number
  soldAt?: string | null
  soldTo?: string | null
  heldCount: number
  creatorUsername?: string
  createdAt: string
  updatedAt: string
  holder?: {
    id: string
    username: string
    displayName: string
    role: string
    status: string
  } | null
}

export interface UidRuleItem {
  id: string
  ruleKey: string | null
  name: string
  kind: 'builtin' | 'template'
  pattern: string
  description: string
  tierLabel: string
  enabled: boolean
  allowSelfPick?: boolean
  salePrice?: number
  isSystem: boolean
  sortOrder: number
  samples: number[]
  createdAt: string
  updatedAt: string
}

export interface UidOverviewResponse {
  config: {
    autoStartNumber: number
    nextUid: number
    nextAvailablePreview: number[]
  }
  stats: {
    totalUsers: number
    assignedVanityCount: number
    fixedReservedCount: number
    availableExactCount: number
    forSaleExactCount?: number
    uidsSoldCount?: number
    releaseExceptionCount: number
    activeRulesCount: number
  }
  reservations: UidReservationItem[]
  rules: UidRuleItem[]
}

export interface UidCheckResult {
  uid: number
  availableForAuto: boolean
  availableForAdminAssign: boolean
  reservedForAuto: boolean
  isVanityUid: boolean
  uidLabel: string
  releasedOverride: boolean
  holder: {
    id: string
    username: string
    displayName: string
    role: string
    status: string
    avatarUrl?: string
  } | null
  matchedReservation: {
    id: string
    kind: 'exact' | 'range'
    uidStart: number
    uidEnd: number
    label: string
    note: string
  } | null
  matchedRelease: {
    id: string
    uidStart: number
    uidEnd: number
    note: string
  } | null
  matchedRules: Array<{
    id: string
    ruleKey: string | null
    name: string
    kind: 'builtin' | 'template'
    pattern: string
    tierLabel: string
  }>
}

export interface AdminPost extends PostSummary {
  contentMd: string
  seoTitle: string
  seoDescription: string
  seriesId?: string | null
  seriesOrder?: number
  hasAccessPassword?: boolean
  passwordHint?: string
  newsletterSentAt?: string | null
}

export interface AdminPulseNote {
  id: string
  contentMd: string
  contentHtml: string
  images: string[]
  tags: string[]
  pinned: boolean
  likeCount: number
  status: 'draft' | 'published'
  createdAt: string
  updatedAt: string
}

export interface AdminDomainItem {
  id: string
  domain: string
  stem: string
  tld: string
  href: string
  sigil: string
  tierStatus: 'active' | 'vault' | 'inquire'
  tagZh: string
  tagEn: string
  noteZh: string
  noteEn: string
  registryInfo: string
  allowInquiry: boolean
  priceHint: string
  sortOrder: number
  enabled: boolean
  inquiryCount: number
  createdAt: string
  updatedAt: string
}

export interface AdminDomainInquiry {
  id: string
  domainId: string | null
  domainName: string
  buyerName: string
  buyerEmail: string
  budget: string
  message: string
  status: 'pending' | 'contacted' | 'archived'
  createdAt: string
}

export interface AdminSubscriber {
  id: string
  email: string
  name: string
  status: 'pending' | 'active' | 'unsubscribed'
  createdAt: string
  confirmedAt: string | null
  unsubscribedAt: string | null
}

export interface AdminSeries {
  id: string
  slug: string
  title: string
  description: string
  coverUrl: string
  status: 'draft' | 'published'
  sortOrder: number
  postCount: number
  createdAt: string
  updatedAt: string
}

export interface PostRevision {
  id: string
  postId: string
  title: string
  excerpt: string
  contentMd: string
  coverUrl: string
  summary: string
  editorUsername: string
  editorName: string
  createdAt: string
}

export interface AdminPageItem {
  id: string
  slug: string
  title: string
  contentMd: string
  status: 'draft' | 'published'
  showInNav: boolean
  navOrder: number
  allowComments: boolean
  seoDescription: string
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface AdminCategory {
  id: string
  slug: string
  name: string
  description: string
  sortOrder: number
  postCount: number
}

export interface AdminTag {
  id: string
  slug: string
  name: string
  postCount: number
}

export interface AdminCommentItem {
  id: string
  postId: string
  postSlug: string
  postTitle: string
  parentId: string | null
  replyToId: string | null
  replyToName: string | null
  isAdminReply: boolean
  staffRole: Role | null
  name: string
  email: string
  website: string
  body: string
  bodyHtml: string
  seed: string
  avatarUrl: string | null
  avatarFrame?: string
  status: 'pending' | 'published' | 'rejected'
  notifyReplies: boolean
  unsubscribed: boolean
  matches: string[]
  createdAt: string
  publishedAt: string | null
}

export interface MediaItem {
  id: string
  filename: string
  storageKey: string
  url: string
  mimeType: string
  sizeBytes: number
  width: number | null
  height: number | null
  alt: string
  uploaderId: string | null
  createdAt: string
  refCount: number
}

export interface AdminFriendLink {
  id: string
  name: string
  url: string
  logoUrl: string
  description: string
  category: string
  rssUrl: string
  contactEmail: string
  note: string
  status: 'pending' | 'approved' | 'rejected'
  sortOrder: number
  featured: boolean
  healthStatus?: string
  healthCode?: number | null
  healthLatencyMs?: number | null
  healthCheckedAt?: string | null
  createdAt: string
  updatedAt: string
  approvedAt: string | null
}

export interface AdminAnnouncement {
  id: string
  title: string
  content: string
  linkUrl: string
  linkLabel: string
  level: 'accent' | 'info' | 'warning'
  pinned: boolean
  enabled: boolean
  dismissible: boolean
  startsAt: string | null
  endsAt: string | null
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface GeoAccessSettings {
  enabled: boolean
  mode: 'block' | 'shadow' | 'off'
  blockedCountries: string[]
  exemptCountries: string[]
  exemptAdminRoutes: boolean
  bypassStaff: boolean
  fallbackLookupEnabled: boolean
  offlineAutoSync?: boolean
  offlineSyncIntervalDays?: number
  allowlistIps: string[]
  customNoticeZh: string
  customNoticeEn: string
  contactEmail: string
}

export interface AdminGeoAppeal {
  id: string
  ticketNo: string
  ip: string
  countryCode: string
  countryName: string
  regionName: string
  city: string
  isp: string
  asn: string
  cfRay: string
  detectionSource: string
  requestPath: string
  userAgent: string
  category: 'false_positive' | 'proxy_exit' | 'whitelist_request' | 'other'
  email: string
  message: string
  status: 'pending' | 'whitelisted' | 'resolved' | 'rejected'
  adminNote: string
  whitelistedEntry: string
  handledBy: string | null
  handledAt: string | null
  createdAt: string
}

export interface GeoTestResult {
  ip: string
  decision: 'allow' | 'block' | 'shadow'
  reason: string
  matchedAllow: string | null
  mode: 'block' | 'shadow' | 'off'
  geo: {
    ip: string
    countryCode: string
    countryName: string
    countryNameEn: string
    regionName: string
    city: string
    isp: string
    asn: string
    org: string
    timezone: string
    source: string
  }
}

export interface GeoOfflineStatus {
  upstream: string
  storage: 'runtime' | 'bundled' | 'none'
  dataDir: string
  autoSync: boolean
  intervalDays: number
  lastSyncedAt: string | null
  lastAttemptAt: string | null
  lastError: string
  sourceMirror: string
  fileUpdatedAt: string | null
  nextSyncAt: string | null
  syncing: boolean
  counts: { CN: number; HK: number; MO: number; TW: number; total: number }
  details: Record<string, { v4: number; v6: number; total: number; storage: string }>
}

export interface AdminOAuthProviderConfig {
  enabled: boolean
  clientId: string
  callbackUrlOverride: string
  hasClientSecret: boolean
}

export interface AdminOAuthSettings {
  allowAutoRegister: boolean
  autoLinkByVerifiedEmail: boolean
  syncAvatarOnRegister: boolean
  github: AdminOAuthProviderConfig
  google: AdminOAuthProviderConfig
}

export interface AdminOAuthTestResult {
  ok: boolean
  provider: 'github' | 'google'
  clientIdOk: boolean
  hasClientSecret: boolean
  upstreamReachable: boolean
  upstreamStatus: number
  latencyMs: number
  callbackUrl: string
  warnings: string[]
}

export interface AdminSettings {
  siteTitle: string
  siteSubtitle: string
  siteDescription: string
  announcement: string
  defaultAuthorName: string
  defaultAuthorBio: string
  contactEmail?: string
  contactWechat?: string
  commentModeration: 'pre_moderated' | 'auto_publish'
  guestbookModeration: 'pre_moderated' | 'auto_publish'
  powCaptcha?: import('../components/powSolver').PowCaptchaSettings
  newsletterEnabled?: boolean
  defaultThemeSkin?: 'swiss' | 'minimal' | 'paper'
  postsPerPage: number
  navModules: {
    circles?: boolean
    notes?: boolean
    archive: boolean
    guestbook: boolean
    domains: boolean
    observatory: boolean
  }
  navItems: NavItemConfig[]
  friendLinks: FriendLinksSettings
  circles?: {
    enabled: boolean
    registrationMode: 'open' | 'invite_only' | 'member_invite' | 'approval' | 'closed'
    registrationModes?: Array<'open' | 'approval' | 'invite_only' | 'member_invite'>
    requireEmailVerification: boolean
    creationPolicy: 'staff_only' | 'verified_quota' | 'approval'
    defaultCircleQuota: number
    defaultMemberInviteQuota?: number
    memberInviteExpireDays?: number
    memberInviteMaxUsesPerLink?: number
    memberInviteMaxActiveLinks?: number
    wordFilterAction: 'block' | 'review'
    maxUploadBytes: number
    dailyUploadQuotaCount: number
    dailyUploadQuotaBytes: number
    threadTypes?: import('../circles/circlesApi').ThreadTypesConfig
  }
  geoAccess?: GeoAccessSettings
  smtp: {
    enabled: boolean
    host: string
    port: number
    secure: boolean
    user: string
    fromName: string
    fromEmail: string
    notifyAdminEmail: string
    notifyOnComment: boolean
    notifyOnGuestbook: boolean
    notifyVisitorReply: boolean
    hasPassword: boolean
  }
  webhook: {
    enabled: boolean
    preset: 'generic' | 'telegram' | 'feishu' | 'wecom'
    telegramChatId: string
    notifyOnComment: boolean
    notifyOnGuestbook: boolean
    hasUrl: boolean
    hasSecret: boolean
  }
  analytics: {
    enabled: boolean
    provider: 'umami' | 'custom' | 'none'
    scriptUrl: string
    websiteId: string
    recorderEnabled: boolean
    recorderUrl: string
    domains: string
    customHeadHtml: string
    respectAdminIgnore: boolean
    statsMode: 'static_json' | 'umami_api'
    umamiApiBase: string
    umamiApiWebsiteId: string
    syncIntervalSeconds: number
    hasApiToken: boolean
    status?: {
      lastSyncedAt: string | null
      lastError: string | null
      cachedSummary: {
        visitors: number
        pageviews: number
        countries: number
        active: number
        updatedAt: number | null
      } | null
    } | null
  }
  oauth?: AdminOAuthSettings
}

export interface NotificationJob {
  id: string
  channel: 'email' | 'webhook'
  eventType: string
  recipient: string
  subject: string
  status: 'queued' | 'sending' | 'sent' | 'failed'
  attempts: number
  maxAttempts: number
  lastError: string
  createdAt: string
  sentAt: string | null
}

export interface AuditLogItem {
  id: string
  userId: string | null
  username: string
  action: string
  targetType: string
  targetId: string
  detail: Record<string, unknown>
  ip: string
  createdAt: string
}

export interface SessionInfo {
  id: string
  current: boolean
  ip: string
  userAgent: string
  createdAt: string
  lastSeenAt: string
  expiresAt: string
}

export interface DashboardData {
  posts: { draft: number; scheduled: number; published: number; archived: number; total: number }
  notes?: { draft: number; published: number; total: number }
  subscribers?: { pending: number; active: number; unsubscribed: number; total: number }
  domainInquiries?: { pending: number; contacted: number; archived: number; total: number }
  circles?: { pendingCircles: number; openReports: number }
  members?: { pendingApproval: number }
  economy?: {
    enabled: boolean
    currencySymbol: string
    circulatingBalance: number
    holdersCount: number
    todayMinted: number
    todaySpent: number
    checkinsToday: number
    medalsOwned: number
    uidsForSale: number
    gamesPlayed: number
  }
  geoAppeals?: { pending: number }
  comments: { pending: number; published: number; rejected: number; total: number }
  guestbook: { pending: number; published: number; rejected: number; total: number }
  links?: { pending: number; approved: number; rejected: number; total: number }
  pages?: { draft: number; published: number; total: number }
  announcements?: { active: number; total: number }
  views: number
  likes: number
  words?: number
  media: { count: number; bytes: number }
  failedNotifications: number
  topPosts: Array<{
    id: string
    slug: string
    title: string
    categoryName?: string
    lang?: string
    pinned?: boolean
    readingMinutes?: number
    viewCount: number
    likeCount: number
    commentCount?: number
    publishedAt: string | null
  }>
  categories?: Array<{ id: string; slug: string; name: string; count: number }>
  langs?: Array<{ lang: string; count: number }>
  scheduledPosts?: Array<{ id: string; slug: string; title: string; scheduledAt: string | null }>
  recentInteractions?: Array<{
    kind: 'comment' | 'guestbook'
    id: string
    name: string
    body: string
    seed: string
    avatarUrl: string | null
    avatarFrame?: string
    status: 'pending' | 'published' | 'rejected'
    isAdminReply: boolean
    postTitle: string
    postSlug: string
    createdAt: string
  }>
  system?: {
    smtpEnabled: boolean
    webhookEnabled: boolean
    webhookPreset: string
    commentModeration: 'pre_moderated' | 'auto_publish'
    guestbookModeration: 'pre_moderated' | 'auto_publish'
    totpEnabled: boolean
    activeUsers: number
    activeWords: number
    serverTime: string
  }
  recentAudit: Array<{
    id: string
    username: string
    action: string
    targetType: string
    targetId: string
    createdAt: string
  }>
}

const unauthorizedListeners = new Set<() => void>()

export function onAdminUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener)
  return () => unauthorizedListeners.delete(listener)
}

export async function adminApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const body = isFormData
    ? options.body
    : (options.body ?? (options.method && options.method !== 'GET' ? '{}' : undefined))
  const res = await fetch(`/api/admin${path}`, {
    ...options,
    body,
    credentials: 'same-origin',
    headers: {
      ...(!isFormData && body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && path !== '/login' && path !== '/session') {
      unauthorizedListeners.forEach(fn => fn())
    }
    throw new ApiError(
      data.error || 'unavailable',
      res.status,
      typeof data.detail === 'string' && data.detail.trim() ? data.detail.trim() : undefined,
    )
  }
  const method = (options.method || 'GET').toUpperCase()
  if (
    method !== 'GET' &&
    (path.startsWith('/pages') ||
      path.startsWith('/friend-links') ||
      path.startsWith('/economy'))
  ) {
    clearCachedNavSnapshot()
  }
  return data as T
}

export function canRole(user: AdminUser | null, allowed: Role[]): boolean {
  return Boolean(user && user.status === 'active' && allowed.includes(user.role))
}

export function formatAdminTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatAuditAction(action: string, language: Language = 'zh'): string {
  return formatAuditActionLocalized(action, language)
}

export type AiProviderKind = 'openai' | 'anthropic' | 'gemini'

export interface AdminAiConfig {
  enabled: boolean
  provider: AiProviderKind
  baseUrl: string
  model: string
  displayName: string
  bio: string
  systemPrompt: string
  temperature: number
  maxTokens: number
  timeoutSec: number
  maxContextChars: number
  maxHistoryTurns: number
  showModelBadge: boolean
  scenes: {
    circles: boolean
    comments: boolean
    guestbook: boolean
  }
  access: {
    minLevel: number
    staffExempt: boolean
    cooldownSeconds: number
    dailyUserLimit: number
    dailyGlobalLimit: number
    coinCost: number
  }
  hasApiKey: boolean
  apiKeyPreview: string
}

export interface AdminAiConfigResponse {
  config: AdminAiConfig
  defaults: {
    providers: AiProviderKind[]
    providerUrls: Record<AiProviderKind, string>
    providerModels: Record<AiProviderKind, string>
  }
}

export interface AdminAiTestResult {
  ok: boolean
  provider: AiProviderKind
  model: string
  reply?: string
  latencyMs?: number
  promptTokens?: number
  completionTokens?: number
  errorCode?: string
  error?: string
}

export interface AdminAiModelOption {
  id: string
  label?: string
}

export interface AdminAiModelsResult {
  ok: boolean
  provider: AiProviderKind
  models: AdminAiModelOption[]
  latencyMs?: number
  errorCode?: string
  error?: string
}

export interface AdminAiInvocationItem {
  id: string
  scene: 'circle_thread' | 'circle_reply' | 'post_comment' | 'guestbook'
  status: 'pending' | 'generating' | 'completed' | 'failed' | 'cancelled'
  provider: string
  model: string
  promptExcerpt: string
  coinCost: number
  coinRefunded: boolean
  promptTokens: number
  completionTokens: number
  latencyMs: number
  errorCode: string
  errorMessage: string
  linkUrl: string
  triggerUser: {
    id: string
    uid: number | null
    username: string
    displayName: string
  } | null
  createdAt: string
  completedAt: string | null
}

export interface AdminAiInvocationsResponse {
  items: AdminAiInvocationItem[]
  total: number
  offset: number
  limit: number
  hasMore: boolean
  summary: {
    todayTotal: number
    todayCompleted: number
    todayFailed: number
    weekTotal: number
    weekSuccessRate: number
    weekTokens: number
    weekNetCoins: number
    weekRefundedCoins: number
    weekAvgLatencyMs: number
    allTimeTotal: number
    allTimeTokens: number
  }
}
