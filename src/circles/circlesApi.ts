import { ApiError } from '../guestbook/shared'
import { checkAndBroadcastGeoBlocked } from '../blog/geoGuard'
import type { EquippedMedalItem } from '../economy/economyApi'
import { getAjaxCache, invalidateAjaxCache, setAjaxCache, userCacheScope } from '../utils/ajaxCache'

export type CircleVisibility = 'public' | 'restricted' | 'private'
export type CircleJoinMode = 'open' | 'approval' | 'invite_only'
export type CircleStatus = 'active' | 'pending_approval' | 'archived'
export type ThreadKind =
  | 'discussion'
  | 'question'
  | 'showcase'
  | 'announcement'
  | 'poll'
  | 'resource'
  | 'event'
  | 'debate'
export type CircleReactionKind = 'insight' | 'spoton' | 'useful' | 'cheers'
export type ReportReason = 'spam' | 'harassment' | 'offtopic' | 'nsfw' | 'impersonation' | 'other'
export type ResourceCategory = string
export type ResourcePricing = string
export type EventMode = string
export type EventRsvpStatus = 'going' | 'interested'
export type DebateSide = 'pro' | 'con' | 'neutral'
export type ResourcePricingTone = 'neutral' | 'ok' | 'accent' | 'warn'

export interface ResourceCategoryConfig {
  key: string
  labelZh: string
  labelEn: string
}

export interface ResourcePricingConfig {
  key: string
  labelZh: string
  labelEn: string
  tone: ResourcePricingTone
}

export interface EventModeConfig {
  key: string
  labelZh: string
  labelEn: string
  requireLocation: boolean
}

export interface ThreadTypesConfig {
  enabledKinds: ThreadKind[]
  poll: {
    maxOptions: number
    defaultAllowChangeVote: boolean
    defaultHideResultsBeforeVote: boolean
    defaultAnonymous: boolean
    allowAnonymousOption: boolean
  }
  resource: {
    categories: ResourceCategoryConfig[]
    pricings: ResourcePricingConfig[]
    platformPresets: string[]
    showPlatform: boolean
    showVersion: boolean
  }
  event: {
    modes: EventModeConfig[]
    maxCapacity: number
    defaultCapacity: number
    showMeetingUrl: boolean
  }
  debate: {
    defaultProLabel: string
    defaultConLabel: string
    allowNeutral: boolean
    showSummaries: boolean
  }
}

export const DEFAULT_THREAD_TYPES_CONFIG: ThreadTypesConfig = {
  enabledKinds: ['discussion', 'question', 'showcase', 'poll', 'resource', 'event', 'debate', 'announcement'],
  poll: {
    maxOptions: 12,
    defaultAllowChangeVote: true,
    defaultHideResultsBeforeVote: false,
    defaultAnonymous: false,
    allowAnonymousOption: true,
  },
  resource: {
    categories: [
      { key: 'opensource', labelZh: '开源项目', labelEn: 'Open Source' },
      { key: 'tool', labelZh: '效率工具', labelEn: 'Tool' },
      { key: 'design', labelZh: '设计素材', labelEn: 'Design' },
      { key: 'docs', labelZh: '文档教程', labelEn: 'Docs / Guide' },
      { key: 'book', labelZh: '书单读物', labelEn: 'Book / Reading' },
      { key: 'other', labelZh: '其他资源', labelEn: 'Other' },
    ],
    pricings: [
      { key: 'opensource', labelZh: '开源免费', labelEn: 'Open Source', tone: 'ok' },
      { key: 'free', labelZh: '免费', labelEn: 'Free', tone: 'ok' },
      { key: 'freemium', labelZh: '基础免费', labelEn: 'Freemium', tone: 'neutral' },
      { key: 'limited_free', labelZh: '限时免费', labelEn: 'Limited Free', tone: 'accent' },
      { key: 'paid', labelZh: '付费', labelEn: 'Paid', tone: 'neutral' },
    ],
    platformPresets: ['Web', 'macOS', 'Windows', 'iOS', 'Android', 'Linux', 'CLI', '跨平台'],
    showPlatform: true,
    showVersion: true,
  },
  event: {
    modes: [
      { key: 'online', labelZh: '线上活动', labelEn: 'Online', requireLocation: false },
      { key: 'offline', labelZh: '线下活动', labelEn: 'In-Person', requireLocation: true },
      { key: 'hybrid', labelZh: '线上 + 线下', labelEn: 'Hybrid', requireLocation: true },
    ],
    maxCapacity: 5000,
    defaultCapacity: 0,
    showMeetingUrl: true,
  },
  debate: {
    defaultProLabel: '',
    defaultConLabel: '',
    allowNeutral: true,
    showSummaries: true,
  },
}

export interface CircleAuthorBrief {
  id: string | null
  uid?: number | null
  isVanityUid?: boolean
  uidLabel?: string
  username: string
  displayName: string
  avatarUrl: string
  role: 'admin' | 'editor' | 'moderator' | 'member' | 'ai'
  isAi?: boolean
  circleRole?: 'owner' | 'moderator' | 'member' | null
  kind: 'staff' | 'member' | 'ai'
  profileUrl: string
  debateStance?: DebateSide | null
  coinLevel?: number
  coinLevelInfo?: { level: number; nameZh: string; nameEn: string; badgeTone?: string } | null
  customSeal?: string
  avatarFrame?: string
  nameStyle?: string
  cardTheme?: string
  sealStyle?: string
  floorStyle?: string
  equippedMedals?: EquippedMedalItem[]
}

export interface ThreadPollOption {
  id: string
  label: string
  sortOrder: number
  voteCount: number | null
  percent: number | null
  selected: boolean
}

export interface ThreadPollData {
  multiSelect: boolean
  maxChoices: number
  closesAt: string | null
  closedAt: string | null
  isClosed: boolean
  allowChangeVote: boolean
  hideResultsBeforeVote: boolean
  anonymous: boolean
  resultsHidden: boolean
  totalVotes: number | null
  totalVoters: number
  myOptionIds: string[]
  hasVoted: boolean
  canClose: boolean
  options: ThreadPollOption[]
  recentVoters: CircleAuthorBrief[]
}

export interface ThreadResourceData {
  url: string
  host: string
  category: ResourceCategory
  pricing: ResourcePricing
  platform: string
  version: string
}

export interface ThreadEventData {
  startsAt: string
  endsAt: string | null
  mode: EventMode
  location: string
  meetingUrl: string
  capacity: number
  rsvpClosesAt: string | null
  goingCount: number
  interestedCount: number
  spotsLeft: number | null
  isFull: boolean
  isRsvpClosed: boolean
  isEnded: boolean
  myStatus: EventRsvpStatus | null
  myNote: string
  attendees: CircleAuthorBrief[]
}

export interface ThreadDebateData {
  proLabel: string
  conLabel: string
  proSummary: string
  conSummary: string
  proCount: number
  conCount: number
  neutralCount: number
  totalCount: number
  proPercent: number
  conPercent: number
  myStance: DebateSide | null
}

export type ThreadWidgetSummary =
  | {
      kind: 'poll'
      optionCount: number
      totalVoters: number
      multiSelect: boolean
      maxChoices: number
      closesAt: string | null
      isClosed: boolean
      hasVoted: boolean
    }
  | {
      kind: 'resource'
      url: string
      host: string
      category: ResourceCategory
      pricing: ResourcePricing
      platform: string
      version: string
    }
  | {
      kind: 'event'
      startsAt: string | null
      endsAt: string | null
      mode: EventMode
      location: string
      capacity: number
      goingCount: number
      interestedCount: number
      isFull: boolean
      isRsvpClosed: boolean
      myStatus: EventRsvpStatus | null
    }
  | {
      kind: 'debate'
      proLabel: string
      conLabel: string
      proCount: number
      conCount: number
      neutralCount: number
      totalCount: number
      proPercent: number
      conPercent: number
      myStance: DebateSide | null
    }

export interface ThreadPollInput {
  options: Array<{ id?: string; label: string } | string>
  multiSelect?: boolean
  maxChoices?: number
  closesAt?: string | null
  allowChangeVote?: boolean
  hideResultsBeforeVote?: boolean
  anonymous?: boolean
}

export interface ThreadResourceInput {
  url: string
  category?: ResourceCategory
  pricing?: ResourcePricing
  platform?: string
  version?: string
}

export interface ThreadEventInput {
  startsAt: string
  endsAt?: string | null
  mode?: EventMode
  location?: string
  meetingUrl?: string
  capacity?: number
  rsvpClosesAt?: string | null
}

export interface ThreadDebateInput {
  proLabel: string
  conLabel: string
  proSummary?: string
  conSummary?: string
}

export interface CircleMembership {
  role: 'owner' | 'moderator' | 'member'
  status: 'active' | 'muted' | 'banned'
  mutedUntil: string | null
  joinedAt: string
}

export type CirclePostPolicy = 'all_members' | 'board_members' | 'staff_only'

export interface ForumParticipantBrief {
  id: string
  uid?: number | null
  username: string
  displayName: string
  avatarUrl: string
  avatarFrame?: string
  isAi?: boolean
  role?: 'op' | 'replier'
}

export interface ThreadReadState {
  hasRead: boolean
  lastReadFloor: number
  unreadCount: number
  firstUnreadFloor: number | null
  lastReadAt: string | null
}

export interface ForumBoardTreeItem {
  id: string
  slug: string
  name: string
  tagline: string
  avatarUrl: string
  visibility: CircleVisibility
  joinMode: CircleJoinMode
  sectionId: string | null
  sectionSlug: string | null
  sectionName: string | null
  sortOrder: number
  accentColor: string
  iconKey: string
  postPolicy: CirclePostPolicy
  threadCount: number
  memberCount: number
  watcherCount: number
  lastActivityAt: string | null
  isWatching: boolean
  canPost: boolean
  canModerate: boolean
}

export interface ForumSectionGroup {
  id: string
  slug: string
  name: string
  description: string
  iconKey: string
  accentColor: string
  sortOrder: number
  isCollapsedDefault: boolean
  boards: ForumBoardTreeItem[]
}

export interface ForumTelemetry {
  todayThreads: number
  yesterdayThreads: number
  todayReplies: number
  totalThreads: number
  totalReplies: number
  totalBoards: number
  totalMembers: number
}

export interface ForumHotTag {
  tag: string
  displayTag: string
  count: number
}

export interface ForumActiveMember {
  id: string
  uid?: number | null
  username: string
  displayName: string
  avatarUrl: string
  avatarFrame?: string
  role: string
  level: number
  levelTitle: string
  levelTitleEn?: string
  levelTone?: string
  customSeal?: string
  equippedMedals?: EquippedMedalItem[]
  threadCount: number
  replyCount: number
  score: number
}

export interface CircleSummary {
  id: string
  slug: string
  name: string
  tagline: string
  descriptionMd: string
  rulesMd: string
  avatarUrl: string
  bannerUrl: string
  visibility: CircleVisibility
  joinMode: CircleJoinMode
  status: CircleStatus
  sectionId?: string | null
  sectionSlug?: string | null
  sectionName?: string | null
  sortOrder?: number
  accentColor?: string
  iconKey?: string
  postPolicy?: CirclePostPolicy
  allowMemberThreads: boolean
  allowNonMemberInteract?: boolean
  memberCount: number
  watcherCount?: number
  isWatching?: boolean
  notifyNewThread?: boolean
  threadCount: number
  lastActivityAt: string | null
  creatorId: string | null
  createdAt: string
  updatedAt: string
  membership: CircleMembership | null
  hasPendingRequest: boolean
}

export interface CircleModeratorBrief {
  id: string
  username: string
  displayName: string
  avatarUrl: string
  avatarFrame?: string
  circleRole: 'owner' | 'moderator'
  siteRole: string
  profileUrl: string
}

export interface CircleThreadItem {
  id: string
  circleId: string
  circleSlug?: string
  circleName?: string
  circleAccentColor?: string
  circleSectionSlug?: string
  circleSectionName?: string
  kind: ThreadKind
  title: string
  contentMd: string
  contentHtml: string
  images: Array<{ url: string; alt: string }>
  tags?: string[]
  status: 'published' | 'pending_review' | 'hidden' | 'deleted'
  pinned: boolean
  globalPinned?: boolean
  globalPinnedAt?: string | null
  locked: boolean
  featured: boolean
  isEssence?: boolean
  essenceAt?: string | null
  lastFloorNum?: number
  acceptedReplyId: string | null
  bountyAmount?: number
  bountyStatus?: 'none' | 'open' | 'awarded' | 'refunded'
  bountyWinnerId?: string | null
  highlightedUntil?: string | null
  isHighlighted?: boolean
  highlightStyle?: 'vermilion' | 'emerald' | 'gold' | 'aurora'
  lastBumpedAt?: string | null
  unlockPrice?: number
  hasLockedContent?: boolean
  isUnlocked?: boolean
  lockedContentHtml?: string | null
  unlockCount?: number
  tipSummary?: import('../economy/economyApi').TipSummary
  participants?: ForumParticipantBrief[]
  readState?: ThreadReadState
  bookmarked?: boolean
  watching?: boolean
  watchLevel?: 'watching' | 'normal' | 'muted'
  bookmarkCount?: number
  watcherCount?: number
  excerpt?: string
  replyCount: number
  reactionCount: number
  viewCount: number
  reactions: Record<CircleReactionKind, number>
  myReactions: CircleReactionKind[]
  lastReplyAt: string | null
  lastReplyUser: { username: string; displayName: string } | null
  author: CircleAuthorBrief
  widgetSummary?: ThreadWidgetSummary | null
  poll?: ThreadPollData | null
  resource?: ThreadResourceData | null
  event?: ThreadEventData | null
  debate?: ThreadDebateData | null
  createdAt: string
  updatedAt: string
}

export interface CircleReplyItem {
  id: string
  threadId: string
  circleId: string
  parentId: string | null
  replyToId: string | null
  replyToName: string
  floorNum?: number
  quoteReplyId?: string | null
  quoteFloorNum?: number | null
  editedAt?: string | null
  editCount?: number
  bodyMd: string
  bodyHtml: string
  images: Array<{ url: string; alt: string }>
  status: 'published' | 'pending_review' | 'hidden' | 'deleted'
  reactionCount: number
  reactions: Record<CircleReactionKind, number>
  myReactions: CircleReactionKind[]
  tipSummary?: { count: number; totalAmount: number }
  aiModel?: string
  author: CircleAuthorBrief | null
  createdAt: string
  updatedAt: string
  children?: CircleReplyItem[]
  childrenCount?: number
  hasMoreChildren?: boolean
}

export interface CircleLobbyThreadItem extends CircleThreadItem {
  circleSlug: string
  circleName: string
  circleAvatarUrl: string
  circleVisibility: CircleVisibility
  circleJoined: boolean
  excerpt: string
}

export interface CircleLobbyResponse {
  threads: CircleLobbyThreadItem[]
  total: number
  page?: number
  pageSize?: number
  totalPages?: number
  offset: number
  limit: number
  hasMore: boolean
  scope: 'all' | 'joined' | 'public' | 'watched'
  filter?: string
  stats: {
    totalThreads: number
    publicCircleCount: number
    joinedCircleCount: number
  }
  sections?: ForumSectionGroup[]
  boards?: ForumBoardTreeItem[]
  telemetry?: ForumTelemetry
  hotTags?: ForumHotTag[]
  activeMembers?: ForumActiveMember[]
}

export interface CircleDirectoryResponse {
  circles: CircleSummary[]
  total: number
  offset: number
  limit: number
  hotThreads: Array<{
    id: string
    title: string
    kind: ThreadKind
    replyCount: number
    reactionCount: number
    circleSlug: string
    circleName: string
    authorName: string
    createdAt: string
  }>
  canCreate: boolean
  canCreateReason?: 'ok' | 'guest' | 'circles_disabled' | 'staff_only' | 'email_not_verified' | 'quota_exhausted'
  circleQuota?: number | null
  ownedCirclesCount?: number
  canRedeemCircleQuota?: boolean
  creationPolicy: string
}

export interface CircleDetailResponse {
  circle: CircleSummary
  moderators: CircleModeratorBrief[]
  canRead: boolean
  canPost: boolean
  canModerate: boolean
  canManageSettings: boolean
  isWatching?: boolean
  notifyNewThread?: boolean
  watcherCount?: number
  modPending?: {
    requests: number
    reports: number
  }
  clearedNotifications?: number
}

export interface FloorAnchor {
  floorNum: number
  createdAt: string
}

export interface CircleThreadDetailResponse {
  thread: CircleThreadItem
  circle: CircleSummary
  canReply: boolean
  canInteract?: boolean
  canModerate: boolean
  canEdit: boolean
  replies: CircleReplyItem[]
  pendingAiInvocations?: import('../utils/i18n-ai').PendingAiInvocation[]
  totalReplies: number
  page?: number
  pageSize?: number
  totalPages?: number
  resolvedPage?: number
  locatedFloor?: number | null
  sort?: 'asc' | 'desc' | 'top'
  onlyAuthor?: boolean
  floorAnchors?: FloorAnchor[]
  offset: number
  limit: number
  hasMore: boolean
  clearedNotifications?: number
}

async function req<T>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const body =
    isFormData || options.body !== undefined
      ? options.body
      : options.method && options.method !== 'GET'
        ? '{}'
        : undefined
  const res = await fetch(url, {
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
    checkAndBroadcastGeoBlocked(res.status, data)
    const err = new ApiError(data.error || 'unavailable', res.status) as ApiError & {
      extra?: Record<string, unknown>
    }
    err.extra = data
    throw err
  }
  return data as T
}

export function fetchThreadTypesConfig(signal?: AbortSignal) {
  return req<{ threadTypes: ThreadTypesConfig }>('/api/circles/thread-types', { signal })
}

export interface ForumSectionsPayload {
  sections: ForumSectionGroup[]
  boards: ForumBoardTreeItem[]
  watchedBoardIds: string[]
}

const FORUM_SECTIONS_TTL = 180_000
const FORUM_DETAIL_TTL = 90_000
const FORUM_LIST_TTL = 45_000
const FORUM_THREAD_TTL = 45_000

export function getCachedForumSections(userId?: string | null): ForumSectionsPayload | null {
  return (
    getAjaxCache<ForumSectionsPayload>(`forum:sections:${userCacheScope(userId)}`, { allowStale: true }) ||
    getAjaxCache<ForumSectionsPayload>('forum:sections:latest', { allowStale: true })
  )
}

export function setCachedForumSections(payload: ForumSectionsPayload, userId?: string | null): void {
  setAjaxCache(`forum:sections:${userCacheScope(userId)}`, payload, FORUM_SECTIONS_TTL)
  setAjaxCache('forum:sections:latest', payload, FORUM_SECTIONS_TTL)
}

export function seedCachedForumSectionsList(sections: ForumSectionGroup[], userId?: string | null): void {
  if (!sections || sections.length === 0) return
  const existing = getCachedForumSections(userId)
  const boards = sections.flatMap((s) => s.boards || [])
  setCachedForumSections(
    {
      sections,
      boards: boards.length > 0 ? boards : existing?.boards || [],
      watchedBoardIds: existing?.watchedBoardIds || [],
    },
    userId,
  )
}

export function getCachedCircleDetail(slug: string, userId?: string | null): CircleDetailResponse | null {
  if (!slug) return null
  return getAjaxCache<CircleDetailResponse>(`forum:detail:${userCacheScope(userId)}:${slug}`, { allowStale: true })
}

export function setCachedCircleDetail(slug: string, detail: CircleDetailResponse, userId?: string | null): void {
  if (!slug) return
  setAjaxCache(`forum:detail:${userCacheScope(userId)}:${slug}`, detail, FORUM_DETAIL_TTL)
}

export function buildCircleThreadsCacheKey(
  slug: string,
  params: { kind?: string; filter?: string; sort?: string; q?: string; page?: number; pageSize?: number },
  userId?: string | null,
): string {
  return `forum:threads:${userCacheScope(userId)}:${slug}:${params.filter || 'all'}:${params.sort || 'latest'}:${params.kind || ''}:${params.q || ''}:${params.page || 1}:${params.pageSize || 20}`
}

export type CircleThreadsPayload = {
  threads: CircleThreadItem[]
  total: number
  page?: number
  pageSize?: number
  totalPages?: number
  offset: number
  limit: number
}

export function getCachedCircleThreads(key: string): CircleThreadsPayload | null {
  return getAjaxCache<CircleThreadsPayload>(key, { allowStale: true })
}

export function setCachedCircleThreads(key: string, payload: CircleThreadsPayload): void {
  setAjaxCache(key, payload, FORUM_LIST_TTL)
}

export function buildForumLobbyCacheKey(
  params: { filter?: string; section?: string; tag?: string; kind?: string; sort?: string; q?: string; page?: number; pageSize?: number },
  userId?: string | null,
): string {
  return `forum:lobby:${userCacheScope(userId)}:${params.filter || 'all'}:${params.section || ''}:${params.tag || ''}:${params.kind || ''}:${params.sort || 'latest'}:${params.q || ''}:${params.page || 1}:${params.pageSize || 20}`
}

export function getCachedForumLobby(key: string): CircleLobbyResponse | null {
  return getAjaxCache<CircleLobbyResponse>(key, { allowStale: true })
}

export function setCachedForumLobby(key: string, payload: CircleLobbyResponse): void {
  setAjaxCache(key, payload, FORUM_LIST_TTL)
}

export function buildThreadDetailCacheKey(
  threadId: string,
  params: { page?: number; sort?: string; onlyAuthor?: boolean },
  userId?: string | null,
): string {
  return `forum:thread:${userCacheScope(userId)}:${threadId}:${params.page || 1}:${params.sort || 'asc'}:${params.onlyAuthor ? '1' : '0'}`
}

export function getCachedThreadDetail(key: string): CircleThreadDetailResponse | null {
  return getAjaxCache<CircleThreadDetailResponse>(key, { allowStale: true })
}

export function setCachedThreadDetail(key: string, payload: CircleThreadDetailResponse): void {
  setAjaxCache(key, payload, FORUM_THREAD_TTL)
}

export function invalidateForumCache(slug?: string): void {
  invalidateAjaxCache('forum:lobby:')
  invalidateAjaxCache('forum:sections:')
  if (slug) {
    invalidateAjaxCache(`forum:detail:`)
    invalidateAjaxCache(`forum:threads:`)
  }
}

const inflightPrefetch = new Set<string>()

export function prefetchForumBoard(slug: string, userId?: string | null): void {
  if (!slug || typeof window === 'undefined') return
  const scopeKey = `${userCacheScope(userId)}:${slug}`
  if (inflightPrefetch.has(`board:${scopeKey}`)) return
  const hasDetail = Boolean(getAjaxCache(`forum:detail:${scopeKey}`))
  const threadsKey = buildCircleThreadsCacheKey(slug, { filter: 'all', sort: 'latest', page: 1, pageSize: 20 }, userId)
  const hasThreads = Boolean(getAjaxCache(threadsKey))
  if (hasDetail && hasThreads) return

  inflightPrefetch.add(`board:${scopeKey}`)
  const tasks: Promise<unknown>[] = []
  if (!hasDetail) {
    tasks.push(
      fetchCircleDetail(slug)
        .then((res) => setCachedCircleDetail(slug, res, userId))
        .catch(() => {}),
    )
  }
  if (!hasThreads) {
    tasks.push(
      fetchCircleThreads(slug, { filter: 'all', sort: 'latest', page: 1, pageSize: 20 })
        .then((res) => setCachedCircleThreads(threadsKey, res))
        .catch(() => {}),
    )
  }
  void Promise.all(tasks).finally(() => {
    inflightPrefetch.delete(`board:${scopeKey}`)
  })
}

export function prefetchForumLobby(userId?: string | null): void {
  if (typeof window === 'undefined') return
  const key = buildForumLobbyCacheKey({ filter: 'all', sort: 'latest', page: 1, pageSize: 20 }, userId)
  if (getAjaxCache(key) || inflightPrefetch.has(`lobby:${key}`)) return
  inflightPrefetch.add(`lobby:${key}`)
  void fetchCirclesLobby({ filter: 'all', sort: 'latest', page: 1, pageSize: 20 })
    .then((res) => {
      setCachedForumLobby(key, res)
      if (res.sections?.length) seedCachedForumSectionsList(res.sections, userId)
    })
    .catch(() => {})
    .finally(() => {
      inflightPrefetch.delete(`lobby:${key}`)
    })
}

export function fetchForumSections(signal?: AbortSignal) {
  return req<ForumSectionsPayload>(
    '/api/forum/sections',
    { signal },
  )
}

export function fetchForumTags(q = '', limit = 20, signal?: AbortSignal) {
  const qs = new URLSearchParams()
  if (q.trim()) qs.set('q', q.trim())
  if (limit) qs.set('limit', String(limit))
  const s = qs.toString()
  return req<{ tags: ForumHotTag[] }>(`/api/forum/tags${s ? `?${s}` : ''}`, { signal })
}

export function fetchCirclesLobby(
  params: {
    scope?: 'all' | 'joined' | 'public' | 'watched'
    filter?: 'all' | 'essence' | 'unanswered' | 'watched'
    section?: string
    kind?: string
    circle?: string
    board?: string
    tag?: string
    sort?: 'latest' | 'newest' | 'popular' | 'hot' | 'replies' | 'essence'
    q?: string
    page?: number
    pageSize?: number
    offset?: number
    limit?: number
    lite?: boolean
  } = {},
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams()
  if (params.scope && params.scope !== 'all') qs.set('scope', params.scope)
  if (params.filter && params.filter !== 'all') qs.set('filter', params.filter)
  if (params.section) qs.set('section', params.section)
  if (params.kind) qs.set('kind', params.kind)
  if (params.board || params.circle) qs.set('board', params.board || params.circle || '')
  if (params.tag) qs.set('tag', params.tag)
  if (params.sort && params.sort !== 'latest') qs.set('sort', params.sort)
  if (params.q) qs.set('q', params.q)
  if (params.page && params.page > 1) qs.set('page', String(params.page))
  else if (params.page === 1 && params.pageSize) qs.set('page', '1')
  if (params.pageSize) qs.set('pageSize', String(params.pageSize))
  if (params.offset) qs.set('offset', String(params.offset))
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.lite) qs.set('lite', '1')
  const q = qs.toString()
  return req<CircleLobbyResponse>(`/api/forum/lobby${q ? `?${q}` : ''}`, { signal })
}

export function toggleBoardWatch(slug: string, opts?: { notifyNewThread?: boolean }) {
  return req<{ ok: boolean; isWatching: boolean; notifyNewThread: boolean; watcherCount: number }>(
    `/api/forum/boards/${encodeURIComponent(slug)}/watch`,
    {
      method: 'POST',
      body: JSON.stringify(opts?.notifyNewThread !== undefined ? { notifyNewThread: opts.notifyNewThread } : {}),
    },
  )
}

export function markThreadRead(threadId: string, lastReadFloor: number, lastReadReplyId?: string | null) {
  return req<{ ok: boolean; readState: ThreadReadState }>(
    `/api/threads/${encodeURIComponent(threadId)}/read`,
    {
      method: 'POST',
      body: JSON.stringify({ lastReadFloor, ...(lastReadReplyId ? { lastReadReplyId } : {}) }),
    },
  )
}

export function toggleThreadBookmark(threadId: string) {
  return req<{ ok: boolean; bookmarked: boolean; bookmarkCount: number }>(
    `/api/threads/${encodeURIComponent(threadId)}/bookmark`,
    { method: 'POST', body: '{}' },
  )
}

export function toggleThreadWatch(threadId: string, level?: 'watching' | 'normal' | 'muted') {
  return req<{ ok: boolean; watching: boolean; watchLevel: 'watching' | 'normal' | 'muted'; watcherCount: number }>(
    `/api/threads/${encodeURIComponent(threadId)}/watch`,
    { method: 'POST', body: JSON.stringify(level ? { level } : {}) },
  )
}

export function updateReply(
  replyId: string,
  payload: { bodyMd: string; images?: Array<{ url: string; alt: string }> },
) {
  return req<{ reply: CircleReplyItem }>(`/api/replies/${encodeURIComponent(replyId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export interface MyForumReplyItem {
  id: string
  threadId: string
  threadTitle: string
  threadKind: ThreadKind
  circleSlug: string
  circleName: string
  circleAccentColor: string
  parentId: string | null
  floorNum: number
  excerpt: string
  reactionCount: number
  createdAt: string
  editedAt: string | null
}

export interface MyForumResponse {
  tab: 'threads' | 'replies' | 'bookmarks' | 'watches' | 'boards'
  counts: {
    threads: number
    replies: number
    bookmarks: number
    watches: number
    boards: number
  }
  total: number
  page: number
  pageSize: number
  totalPages: number
  items: Array<CircleThreadItem | MyForumReplyItem | (CircleSummary & { watchedAt?: string })>
}

export function fetchMyForum(
  params: { tab?: 'threads' | 'replies' | 'bookmarks' | 'watches' | 'boards'; page?: number; pageSize?: number } = {},
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams()
  if (params.tab) qs.set('tab', params.tab)
  if (params.page) qs.set('page', String(params.page))
  if (params.pageSize) qs.set('pageSize', String(params.pageSize))
  const s = qs.toString()
  return req<MyForumResponse>(`/api/me/forum${s ? `?${s}` : ''}`, { signal })
}

export function fetchCirclesDirectory(
  params: { filter?: 'all' | 'joined'; sort?: 'active' | 'members' | 'newest'; q?: string; offset?: number; limit?: number } = {},
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams()
  if (params.filter && params.filter !== 'all') qs.set('filter', params.filter)
  if (params.sort && params.sort !== 'active') qs.set('sort', params.sort)
  if (params.q) qs.set('q', params.q)
  if (params.offset) qs.set('offset', String(params.offset))
  if (params.limit) qs.set('limit', String(params.limit))
  const q = qs.toString()
  return req<CircleDirectoryResponse>(`/api/circles${q ? `?${q}` : ''}`, { signal })
}

export function searchCirclesAndThreads(
  params: { q: string; circle?: string; kind?: string; limit?: number },
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams({ q: params.q })
  if (params.circle) qs.set('circle', params.circle)
  if (params.kind) qs.set('kind', params.kind)
  if (params.limit) qs.set('limit', String(params.limit))
  return req<{ q: string; circles: CircleSummary[]; threads: CircleThreadItem[]; total: number }>(
    `/api/circles/search?${qs.toString()}`,
    { signal },
  )
}

export function uploadCircleImage(file: File, circleSlug?: string) {
  const fd = new FormData()
  fd.append('file', file)
  const qs = circleSlug ? `?circle=${encodeURIComponent(circleSlug)}` : ''
  return req<{ mediaId: string; url: string; width: number | null; height: number | null; sizeBytes: number }>(
    `/api/circles/upload${qs}`,
    { method: 'POST', body: fd },
  )
}

export function createCircle(payload: {
  slug: string
  name: string
  tagline?: string
  descriptionMd?: string
  rulesMd?: string
  avatarUrl?: string
  bannerUrl?: string
  visibility?: CircleVisibility
  joinMode?: CircleJoinMode
  allowMemberThreads?: boolean
  allowNonMemberInteract?: boolean
}) {
  return req<{ circle: CircleSummary; pendingApproval: boolean }>('/api/circles', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchCircleDetail(slug: string, signal?: AbortSignal) {
  return req<CircleDetailResponse>(`/api/circles/${encodeURIComponent(slug)}`, { signal })
}

export function updateCircle(
  slug: string,
  payload: Partial<{
    name: string
    tagline: string
    descriptionMd: string
    rulesMd: string
    avatarUrl: string
    bannerUrl: string
    visibility: CircleVisibility
    joinMode: CircleJoinMode
    allowMemberThreads: boolean
    allowNonMemberInteract: boolean
    status: 'active' | 'archived'
  }>,
) {
  return req<{ circle: CircleSummary }>(`/api/circles/${encodeURIComponent(slug)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function joinCircle(slug: string, payload: { inviteCode?: string; message?: string } = {}) {
  return req<{ ok: boolean; joined: boolean; pending?: boolean }>(`/api/circles/${encodeURIComponent(slug)}/join`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function leaveCircle(slug: string) {
  return req<{ ok: boolean; joined: boolean }>(`/api/circles/${encodeURIComponent(slug)}/leave`, {
    method: 'POST',
    body: '{}',
  })
}

export function fetchCircleThreads(
  slug: string,
  params: {
    kind?: string
    filter?: 'all' | 'essence' | 'unanswered'
    tag?: string
    sort?: 'latest' | 'newest' | 'popular' | 'hot' | 'replies' | 'essence'
    q?: string
    status?: string
    page?: number
    pageSize?: number
    offset?: number
    limit?: number
  } = {},
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams()
  if (params.kind) qs.set('kind', params.kind)
  if (params.filter && params.filter !== 'all') qs.set('filter', params.filter)
  if (params.tag) qs.set('tag', params.tag)
  if (params.sort && params.sort !== 'latest') qs.set('sort', params.sort)
  if (params.q) qs.set('q', params.q)
  if (params.status) qs.set('status', params.status)
  if (params.page) qs.set('page', String(params.page))
  if (params.pageSize) qs.set('pageSize', String(params.pageSize))
  if (params.offset) qs.set('offset', String(params.offset))
  if (params.limit) qs.set('limit', String(params.limit))
  const q = qs.toString()
  return req<{
    threads: CircleThreadItem[]
    total: number
    page?: number
    pageSize?: number
    totalPages?: number
    offset: number
    limit: number
  }>(
    `/api/circles/${encodeURIComponent(slug)}/threads${q ? `?${q}` : ''}`,
    { signal },
  )
}

export function createCircleThread(
  slug: string,
  payload: {
    title: string
    contentMd: string
    kind?: ThreadKind
    tags?: string[]
    images?: Array<{ url: string; alt: string }>
    requestId?: string
    poll?: ThreadPollInput
    resource?: ThreadResourceInput
    event?: ThreadEventInput
    debate?: ThreadDebateInput
    bountyAmount?: number
    unlockPrice?: number
    lockedContentMd?: string
  },
) {
  return req<{
    thread: CircleThreadItem
    pendingReview?: boolean
    coinReward?: import('../economy/economyApi').CoinRewardHint
    aiTrigger?: import('../utils/i18n-ai').AiTriggerResult
  }>(`/api/circles/${encodeURIComponent(slug)}/threads`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then((res) => {
    invalidateForumCache(slug)
    return res
  })
}

export function fetchThreadDetail(
  threadId: string,
  params: {
    page?: number
    pageSize?: number
    sort?: 'asc' | 'desc' | 'top'
    onlyAuthor?: boolean
    locateFloor?: number
    offset?: number
    limit?: number
  } = {},
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', String(params.page))
  if (params.pageSize) qs.set('pageSize', String(params.pageSize))
  if (params.sort && params.sort !== 'asc') qs.set('sort', params.sort)
  if (params.onlyAuthor) qs.set('onlyAuthor', '1')
  if (params.locateFloor && params.locateFloor > 0) qs.set('locateFloor', String(params.locateFloor))
  if (params.offset) qs.set('offset', String(params.offset))
  if (params.limit) qs.set('limit', String(params.limit))
  const q = qs.toString()
  return req<CircleThreadDetailResponse>(`/api/threads/${encodeURIComponent(threadId)}${q ? `?${q}` : ''}`, {
    signal,
  })
}

export function updateThread(
  threadId: string,
  payload: Partial<{
    title: string
    contentMd: string
    kind: ThreadKind
    tags: string[]
    images: Array<{ url: string; alt: string }>
    poll: ThreadPollInput
    resource: ThreadResourceInput
    event: ThreadEventInput
    debate: ThreadDebateInput
    bountyAdd: number
  }>,
) {
  return req<{ thread: CircleThreadItem }>(`/api/threads/${encodeURIComponent(threadId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function voteThreadPoll(threadId: string, optionIds: string[]) {
  return req<{ ok: boolean; poll: ThreadPollData }>(`/api/threads/${encodeURIComponent(threadId)}/poll/vote`, {
    method: 'POST',
    body: JSON.stringify({ optionIds }),
  })
}

export function closeThreadPoll(threadId: string) {
  return req<{ ok: boolean; poll: ThreadPollData }>(`/api/threads/${encodeURIComponent(threadId)}/poll/close`, {
    method: 'POST',
    body: '{}',
  })
}

export function rsvpThreadEvent(
  threadId: string,
  status: 'going' | 'interested' | 'cancel',
  note?: string,
) {
  return req<{ ok: boolean; event: ThreadEventData }>(`/api/threads/${encodeURIComponent(threadId)}/event/rsvp`, {
    method: 'POST',
    body: JSON.stringify({ status, ...(note !== undefined ? { note } : {}) }),
  })
}

export function setThreadDebateStance(threadId: string, side: 'pro' | 'con' | 'neutral' | 'clear') {
  return req<{ ok: boolean; debate: ThreadDebateData }>(`/api/threads/${encodeURIComponent(threadId)}/debate/stance`, {
    method: 'POST',
    body: JSON.stringify({ side }),
  })
}

export function deleteThread(threadId: string) {
  return req<{ ok: boolean }>(`/api/threads/${encodeURIComponent(threadId)}`, { method: 'DELETE', body: '{}' })
}

export async function moderateThread(
  threadId: string,
  payload: {
    action:
      | 'pin'
      | 'unpin'
      | 'global_pin'
      | 'global_unpin'
      | 'essence'
      | 'unessence'
      | 'lock'
      | 'unlock'
      | 'feature'
      | 'unfeature'
      | 'hide'
      | 'publish'
      | 'delete'
      | 'move'
    targetCircleId?: string
    targetCircleSlug?: string
    reason?: string
  },
) {
  const res = await req<{ ok: boolean; circleSlug?: string }>(`/api/threads/${encodeURIComponent(threadId)}/moderate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  invalidateForumCache(res.circleSlug || '*')
  return res
}

export function acceptThreadReply(threadId: string, replyId: string | null) {
  return req<{ ok: boolean; acceptedReplyId: string | null }>(
    `/api/threads/${encodeURIComponent(threadId)}/accept-reply`,
    { method: 'POST', body: JSON.stringify({ replyId }) },
  )
}

export function createThreadReply(
  threadId: string,
  payload: {
    bodyMd: string
    replyToId?: string
    quoteReplyId?: string
    quoteFloorNum?: number
    images?: Array<{ url: string; alt: string }>
    requestId?: string
  },
) {
  return req<{
    reply: CircleReplyItem
    pendingReview?: boolean
    coinReward?: import('../economy/economyApi').CoinRewardHint
    aiTrigger?: import('../utils/i18n-ai').AiTriggerResult
  }>(`/api/threads/${encodeURIComponent(threadId)}/replies`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchReplyChildren(replyId: string, params: { offset?: number; limit?: number } = {}) {
  const qs = new URLSearchParams()
  if (params.offset) qs.set('offset', String(params.offset))
  if (params.limit) qs.set('limit', String(params.limit))
  const q = qs.toString()
  return req<{ replies: CircleReplyItem[]; total: number; hasMore: boolean }>(
    `/api/replies/${encodeURIComponent(replyId)}/children${q ? `?${q}` : ''}`,
  )
}

export function deleteReply(replyId: string) {
  return req<{ ok: boolean; skeletonPreserved: boolean }>(`/api/replies/${encodeURIComponent(replyId)}`, {
    method: 'DELETE',
    body: '{}',
  })
}

export function toggleCircleReaction(targetType: 'threads' | 'replies', targetId: string, kind: CircleReactionKind) {
  return req<{
    ok: boolean
    active: boolean
    reactions: Record<CircleReactionKind, number>
    total: number
    myReactions: CircleReactionKind[]
  }>(`/api/${targetType}/${encodeURIComponent(targetId)}/react`, {
    method: 'POST',
    body: JSON.stringify({ kind }),
  })
}

export function submitCircleReport(
  slug: string,
  payload: { targetType: 'thread' | 'reply' | 'member'; targetId: string; reason: ReportReason; detail?: string },
) {
  return req<{ reportId: string }>(`/api/circles/${encodeURIComponent(slug)}/reports`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

// Governance endpoints
export function fetchCircleJoinRequests(slug: string, status = 'pending') {
  return req<{
    requests: Array<{
      id: string
      userId: string
      username: string
      displayName: string
      avatarUrl: string
      avatarFrame?: string
      message: string
      status: string
      createdAt: string
    }>
    total: number
    clearedNotifications?: number
  }>(`/api/circles/${encodeURIComponent(slug)}/requests?status=${encodeURIComponent(status)}`)
}

export function handleCircleJoinRequest(slug: string, reqId: string, action: 'approve' | 'reject', note = '') {
  return req<{ ok: boolean }>(`/api/circles/${encodeURIComponent(slug)}/requests/${encodeURIComponent(reqId)}/${action}`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  })
}

export interface CircleMentionCandidate {
  id: string
  username: string
  displayName: string
  avatarUrl: string
  avatarFrame?: string
  role?: 'admin' | 'editor' | 'moderator' | 'member' | 'ai'
  siteRole: string
  circleRole: 'owner' | 'moderator' | 'member' | null
  inCircle: boolean
  isAi?: boolean
  aiCoinCost?: number
  aiModel?: string
}

export function searchCircleMentionCandidates(slug: string, q = '', limit = 8, signal?: AbortSignal) {
  const qs = new URLSearchParams()
  if (q.trim()) qs.set('q', q.trim())
  if (limit) qs.set('limit', String(limit))
  const query = qs.toString()
  return req<{ candidates: CircleMentionCandidate[] }>(
    `/api/circles/${encodeURIComponent(slug)}/mention-candidates${query ? `?${query}` : ''}`,
    { signal },
  )
}

export function fetchCircleMembers(slug: string, status = 'all') {
  return req<{
    members: Array<{
      userId: string
      username: string
      displayName: string
      avatarUrl: string
      avatarFrame?: string
      siteRole: string
      role: 'owner' | 'moderator' | 'member'
      status: 'active' | 'muted' | 'banned'
      mutedUntil: string | null
      banReason: string
      joinedAt: string
      profileUrl: string
    }>
    total: number
  }>(`/api/circles/${encodeURIComponent(slug)}/members?status=${encodeURIComponent(status)}&limit=100`)
}

export function updateCircleMember(
  slug: string,
  userId: string,
  payload: { role?: 'owner' | 'moderator' | 'member'; status?: 'active' | 'muted' | 'banned'; muteHours?: number; reason?: string },
) {
  return req<{ ok: boolean }>(`/api/circles/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function fetchCircleInvites(slug: string) {
  return req<{
    invites: Array<{
      id: string
      code?: string
      codePrefix: string
      maxUses: number
      usesCount: number
      expiresAt: string | null
      revokedAt: string | null
      createdAt: string
      creatorName: string
    }>
  }>(`/api/circles/${encodeURIComponent(slug)}/invites`)
}

export function createCircleInvite(slug: string, maxUses = 10) {
  return req<{ invite: { id: string; code: string; codePrefix: string; maxUses: number } }>(
    `/api/circles/${encodeURIComponent(slug)}/invites`,
    { method: 'POST', body: JSON.stringify({ maxUses }) },
  )
}

export function revokeCircleInvite(slug: string, invId: string) {
  return req<{ ok: boolean }>(`/api/circles/${encodeURIComponent(slug)}/invites/${encodeURIComponent(invId)}`, {
    method: 'DELETE',
    body: '{}',
  })
}

export function fetchCircleReports(slug: string, status = 'open') {
  return req<{
    reports: Array<{
      id: string
      targetType: string
      targetId: string
      reason: ReportReason
      detail: string
      status: string
      resolutionNote: string
      reporter: { username: string; displayName: string }
      createdAt: string
    }>
    total: number
    clearedNotifications?: number
  }>(`/api/circles/${encodeURIComponent(slug)}/reports?status=${encodeURIComponent(status)}`)
}

export function resolveCircleReport(slug: string, repId: string, status: 'resolved' | 'dismissed', resolutionNote = '') {
  return req<{ ok: boolean }>(`/api/circles/${encodeURIComponent(slug)}/reports/${encodeURIComponent(repId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, resolutionNote }),
  })
}

export function fetchCircleModLogs(slug: string) {
  return req<{
    logs: Array<{
      id: string
      action: string
      targetType: string
      targetId: string
      reason: string
      actor: { username: string; displayName: string }
      createdAt: string
    }>
    total: number
  }>(`/api/circles/${encodeURIComponent(slug)}/mod-logs?limit=50`)
}
