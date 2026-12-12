import type { EquippedMedalItem, PublicUserMedal } from '../economy/economyApi'

export interface PublicAuthor {
  id: string
  uid?: number | null
  isVanityUid?: boolean
  uidLabel?: string
  username: string
  displayName: string
  avatarUrl: string | null
  avatarFrame?: string
  nameStyle?: string
  cardTheme?: string
  sealStyle?: string
  floorStyle?: string
  bio: string
  role: 'admin' | 'editor' | 'moderator'
  postCount?: number
  coinLevel?: number
  coinLevelInfo?: { level: number; nameZh: string; nameEn: string; badgeTone?: string } | null
  customSeal?: string
  equippedMedals?: EquippedMedalItem[]
}

export interface CategorySummary {
  id: string
  slug: string
  name: string
  description?: string
  sortOrder?: number
  postCount?: number
}

export interface TagSummary {
  id: string
  slug: string
  name: string
  postCount?: number
}

export interface PostSummary {
  id: string
  slug: string
  title: string
  excerpt: string
  coverUrl: string | null
  lang: string
  status: 'draft' | 'scheduled' | 'published' | 'archived'
  pinned: boolean
  allowComments: boolean
  protected?: boolean
  passwordHint?: string
  newsletterSentAt?: string | null
  seriesId?: string | null
  seriesOrder?: number
  wordCount: number
  readingMinutes: number
  viewCount: number
  likeCount: number
  commentCount: number
  publishedAt: string | null
  scheduledAt: string | null
  createdAt: string
  updatedAt: string
  category: { id: string; slug: string; name: string } | null
  tags: Array<{ id: string; slug: string; name: string }>
  author: PublicAuthor | null
}

export interface TocItem {
  level: number
  id: string
  text: string
}

export type ReadingWidthMode = 'focused' | 'default' | 'wide' | 'full'
export type ReadingFontSize = 'sm' | 'md' | 'lg'

export interface RelatedPostItem {
  id: string
  slug: string
  title: string
  excerpt: string
  coverUrl: string | null
  readingMinutes: number
  publishedAt: string
  category: { slug: string; name: string } | null
}

export interface PublicAnnouncement {
  id: string
  title: string
  content: string
  linkUrl: string
  linkLabel: string
  level: 'accent' | 'info' | 'warning'
  pinned: boolean
  dismissible: boolean
  createdAt: string
}

export interface PostSeriesChapter {
  id: string
  slug: string
  title: string
  seriesOrder: number
  readingMinutes: number
  publishedAt: string | null
}

export interface PostSeriesBundle {
  id: string
  slug: string
  title: string
  description: string
  currentIndex: number
  totalCount: number
  chapters: PostSeriesChapter[]
}

export interface SeriesDetailData {
  id: string
  slug: string
  title: string
  description: string
  coverUrl: string | null
  updatedAt: string
  stats: {
    postCount: number
    totalWords: number
    totalMinutes: number
    totalViews: number
  }
  posts: Array<PostSummary & { seriesOrder: number }>
}

export type ReactionKind = 'insight' | 'spoton' | 'useful' | 'cheers'

export interface PostReactionsState {
  counts: Record<ReactionKind, number>
  viewer: ReactionKind[]
}

export interface PostDetail extends PostSummary {
  locked?: boolean
  tipSummary?: import('../economy/economyApi').TipSummary
  contentMd: string
  contentHtml: string
  toc: TocItem[]
  seoTitle: string
  seoDescription: string
  liked: boolean
  reactions?: PostReactionsState
  isPreview?: boolean
  series?: PostSeriesBundle | null
  prevPost: { slug: string; title: string; publishedAt: string | null } | null
  nextPost: { slug: string; title: string; publishedAt: string | null } | null
  relatedPosts?: RelatedPostItem[]
}

export interface PublicComment {
  id: string
  postId: string
  parentId: string | null
  replyToId: string | null
  replyToName: string | null
  isAdminReply: boolean
  isAiReply?: boolean
  aiModel?: string
  authorKind?: 'staff' | 'member' | 'visitor' | 'ai'
  authorUsername?: string | null
  authorUid?: number | null
  authorIsVanityUid?: boolean
  staffRole: 'admin' | 'editor' | 'moderator' | null
  staffUsername?: string | null
  replyToAuthorKind?: 'staff' | 'member' | 'visitor' | 'ai' | null
  replyToAuthorUsername?: string | null
  name: string
  website: string | null
  body: string
  bodyHtml: string
  seed: string
  avatarUrl: string | null
  avatarFrame?: string
  nameStyle?: string
  sealStyle?: string
  floorStyle?: string
  createdAt: string
  publishedAt: string | null
  replies: PublicComment[]
}

export interface NavPage {
  id: string
  slug: string
  title: string
  navOrder: number
}

export interface PublicPage {
  id: string
  slug: string
  title: string
  contentMd: string
  contentHtml: string
  toc: TocItem[]
  showInNav: boolean
  navOrder: number
  allowComments: boolean
  seoDescription: string
  publishedAt: string | null
  updatedAt: string
}

export interface NavItemConfig {
  id: string
  kind: 'builtin' | 'page' | 'custom'
  key: string
  to: string
  label: string
  enabled: boolean
  external: boolean
}

export interface FriendLink {
  id: string
  name: string
  url: string
  logoUrl: string
  description: string
  category: string
  rssUrl: string
  featured: boolean
  sortOrder: number
  approvedAt: string
}

export interface FriendLinksSettings {
  enabled: boolean
  allowApplications: boolean
  pageTitle: string
  pageSubtitle: string
  guidelinesMd: string
  guidelinesHtml?: string
  mySiteInfo: {
    name: string
    url: string
    logoUrl: string
    description: string
    rssUrl: string
  }
  categories: string[]
}

export interface FriendFeedItem {
  id: string
  linkId: string
  siteName: string
  siteUrl: string
  siteLogoUrl: string
  title: string
  url: string
  summary: string
  publishedAt: string
}

export interface FriendLinksResponse {
  links: FriendLink[]
  feedItems?: FriendFeedItem[]
  settings: FriendLinksSettings
}

export interface PulseNoteItem {
  id: string
  contentMd: string
  contentHtml: string
  images: string[]
  tags: string[]
  pinned: boolean
  likeCount: number
  liked?: boolean
  author?: PublicAuthor | null
  createdAt: string
  updatedAt?: string
}

export interface PulseNotesResponse {
  notes: PulseNoteItem[]
  tags: Array<{ name: string; count: number }>
  total: number
  page: number
  limit: number
  hasMore: boolean
}

export type DomainTierStatus = 'active' | 'vault' | 'inquire'

export interface PublicDomainItem {
  id: string
  index: string
  domain: string
  stem: string
  tld: string
  href: string
  sigil: string
  tierStatus: DomainTierStatus
  tagZh: string
  tagEn: string
  noteZh: string
  noteEn: string
  registryInfo: string
  allowInquiry: boolean
  priceHint: string
  sortOrder: number
}

export interface DomainDnsPayload {
  domain: string
  queriedAt: string
  latencyMs: number
  records: {
    A: string[]
    AAAA: string[]
    CNAME: string[]
    NS: string[]
  }
}

export interface PublicSiteSettings {
  siteUrl?: string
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
    shanshi?: boolean
    arcade?: boolean
    notes?: boolean
    archive: boolean
    guestbook: boolean
    domains: boolean
    observatory: boolean
  }
  navItems?: NavItemConfig[]
  friendLinks?: FriendLinksSettings
  circles?: {
    enabled: boolean
    registrationMode: 'open' | 'invite_only' | 'member_invite' | 'approval' | 'closed'
    registrationModes?: Array<'open' | 'approval' | 'invite_only' | 'member_invite'>
    requireEmailVerification: boolean
    creationPolicy: 'staff_only' | 'verified_quota' | 'approval'
    defaultMemberInviteQuota?: number
    memberInviteExpireDays?: number
    memberInviteMaxUsesPerLink?: number
    memberInviteMaxActiveLinks?: number
    maxUploadBytes: number
    threadTypes?: import('../circles/circlesApi').ThreadTypesConfig
  }
  economy?: import('../economy/economyApi').EconomyConfig
  ai?: import('../utils/i18n-ai').PublicAiConfig
  analytics?: {
    statsMode: 'static_json' | 'umami_api'
    respectAdminIgnore?: boolean
    umamiHost?: string
  }
}

export interface BlogBootstrap {
  settings: PublicSiteSettings
  navPages: NavPage[]
  taxonomy: {
    categories: CategorySummary[]
    tags: TagSummary[]
    langs: Array<{ lang: string; postCount: number }>
    authors: PublicAuthor[]
  }
  announcements?: PublicAnnouncement[]
  latestPulse?: PulseNoteItem[]
  stats?: {
    posts: number
    notes?: number
    links: number
    guestbook: number
  }
}

export interface PostsFeedResult {
  posts: PostSummary[]
  total: number
  page: number
  limit: number
  totalPages: number
  hasMore: boolean
}

export interface ArchiveResult {
  totalPosts: number
  totalNotes?: number
  activityByDay?: Record<string, number>
  years: Array<{
    year: string
    posts: Array<{
      id: string
      slug: string
      title: string
      lang: string
      pinned: boolean
      readingMinutes: number
      publishedAt: string
      category: { slug: string; name: string } | null
      author?: PublicAuthor | null
    }>
  }>
  categories: CategorySummary[]
  tags: TagSummary[]
}

export interface PublicProfileEconomySummary {
  enabled: boolean
  arcadeEnabled: boolean
  currencySymbol: string
  level: number
  maxLevel: number
  current: {
    level: number
    nameZh: string
    nameEn: string
    badgeTone?: string
    minEarned: number
  }
  next: {
    level: number
    nameZh: string
    nameEn: string
    minEarned: number
  } | null
  isMaxLevel: boolean
  earnedTotal: number
  earnedNeededForNext: number
  progressPct: number
  medalCount: number
  totalMedals: number
  arcadePlays: number
  arcadeWins: number
  checkinDays: number
  maxStreak: number
}

export interface ProfileCircleItem {
  slug: string
  name: string
  tagline: string
  avatarUrl: string
  accentColor?: string
  sectionSlug?: string
  sectionName?: string
  memberCount: number
  watcherCount?: number
  threadCount?: number
  role: 'owner' | 'moderator' | 'member' | 'watcher'
}

export interface ProfileThreadItem {
  id: string
  circleSlug: string
  circleName: string
  circleAccentColor?: string
  kind: 'discussion' | 'question' | 'showcase' | 'announcement' | 'poll' | 'resource' | 'event' | 'debate'
  title: string
  replyCount: number
  viewCount?: number
  reactionCount: number
  globalPinned?: boolean
  pinned?: boolean
  isEssence?: boolean
  tags?: string[]
  createdAt: string
}

export interface ProfileCircleReplyItem {
  id: string
  floorNum?: number
  threadId: string
  threadTitle: string
  circleSlug: string
  circleName: string
  circleAccentColor?: string
  body: string
  bodyHtml: string
  createdAt: string
}

export interface AuthorProfileData {
  kind: 'author'
  serial: string
  profileUrl: string
  author: PublicAuthor & { joinedAt: string }
  stats: {
    postCount: number
    totalWords: number
    totalViews: number
    totalLikes: number
    replyCount: number
    circleCount?: number
    circleThreadCount?: number
    circleReplyCount?: number
    firstPostAt: string
    lastPostAt: string
  }
  topCategories: Array<{ id: string; slug: string; name: string; count: number }>
  topTags: Array<{ id: string; slug: string; name: string; count: number }>
  posts: PostSummary[]
  recentReplies: Array<{
    id: string
    body: string
    bodyHtml: string
    replyToName: string | null
    createdAt: string
    postSlug: string
    postTitle: string
  }>
  circleReplies?: ProfileCircleReplyItem[]
  medals?: PublicUserMedal[]
  economy?: PublicProfileEconomySummary
  joinedCircles?: ProfileCircleItem[]
  threads?: ProfileThreadItem[]
}

export interface VisitorProfileData {
  kind: 'visitor'
  serial: string
  profileUrl: string
  visitor: {
    displayName: string
    seed: string
    avatarUrl: string | null
    website: string | null
    firstSeenAt: string
    lastSeenAt: string
  }
  stats: {
    totalTraces: number
    commentCount: number
    guestbookCount: number
    discussedPostsCount: number
  }
  traces: Array<{
    kind: 'comment' | 'guestbook'
    id: string
    body: string
    bodyHtml: string
    replyToName: string | null
    postSlug: string
    postTitle: string
    createdAt: string
  }>
}

export interface MemberProfileData {
  kind: 'member'
  serial: string
  profileUrl: string
  member: {
    id: string
    uid?: number | null
    isVanityUid?: boolean
    uidLabel?: string
    username: string
    displayName: string
    avatarUrl: string | null
    bio: string
    role: 'member'
    joinedAt: string
    emailVerified: boolean
    coinLevel?: number
    coinLevelInfo?: { level: number; nameZh: string; nameEn: string; badgeTone?: string } | null
    customSeal?: string
    coinEarnedTotal?: number
    avatarFrame?: string
    nameStyle?: string
    cardTheme?: string
    sealStyle?: string
    equippedMedals?: EquippedMedalItem[]
  }
  medals?: PublicUserMedal[]
  economy?: PublicProfileEconomySummary
  stats: {
    circleCount: number
    threadCount: number
    replyCount: number
    commentCount: number
  }
  joinedCircles: ProfileCircleItem[]
  threads: ProfileThreadItem[]
  replies: ProfileCircleReplyItem[]
  comments: Array<{
    id: string
    body: string
    bodyHtml: string
    replyToName: string | null
    postSlug: string
    postTitle: string
    createdAt: string
  }>
  hasVisitorTraces?: boolean
}

export interface AiAssistantActivityItem {
  id: string
  scene: 'circle' | 'comment' | 'guestbook'
  targetTitle: string
  circleName?: string
  circleSlug?: string
  replyToName?: string | null
  excerpt: string
  bodyHtml: string
  model: string
  linkUrl: string
  createdAt: string
}

export interface AiAssistantProfileData {
  kind: 'ai'
  serial: string
  profileUrl: string
  ai: {
    id: string
    username: string
    displayName: string
    bio: string
    online: boolean
    model: string
    showModelBadge: boolean
    joinedAt: string
    scenes: {
      circles: boolean
      comments: boolean
      guestbook: boolean
    }
    policy: {
      coinCost: number
      currencySymbol: string
      cooldownSeconds: number
      dailyUserLimit: number
      minLevel: number
      maxHistoryTurns: number
      staffExempt: boolean
    }
  }
  stats: {
    totalReplies: number
    todayReplies: number
    circleReplies: number
    commentReplies: number
    guestbookReplies: number
    activeCircles: number
    avgLatencyMs: number
    successRate: number
  }
  recentActivities: AiAssistantActivityItem[]
  activitiesPagination?: {
    scene: 'all' | 'circle' | 'comment' | 'guestbook'
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export type UserProfilePayload =
  | AuthorProfileData
  | MemberProfileData
  | VisitorProfileData
  | AiAssistantProfileData

export interface PublicSeriesCard {
  id: string
  slug: string
  title: string
  description: string
  coverUrl: string | null
  updatedAt: string
  firstPostSlug: string | null
  firstPostTitle: string | null
  stats: {
    postCount: number
    totalWords: number
    totalMinutes: number
    totalViews: number
  }
}

export interface PublicSeriesListResult {
  series: PublicSeriesCard[]
  totalSeries: number
  totalChapters: number
  totalMinutes: number
}

export interface NavPreviewPayload {
  blog: {
    totalPosts: number
    totalCategories: number
    totalSeries: number
    latestPosts: Array<{
      slug: string
      title: string
      excerpt: string
      coverUrl: string | null
      categoryName: string
      readingMinutes: number
      publishedAt: string | null
      protected: boolean
    }>
    topCategories: Array<{ slug: string; name: string; postCount: number }>
  }
  circles: {
    totalCircles: number
    totalThreads: number
    totalMembers: number
    topCircles: Array<{
      slug: string
      name: string
      tagline: string
      avatarUrl: string
      threadCount: number
      memberCount: number
    }>
    hotThreads: Array<{
      id: string
      title: string
      kind: 'discussion' | 'question' | 'showcase' | 'announcement' | 'poll' | 'resource' | 'event' | 'debate'
      circleSlug: string
      circleName: string
      replyCount: number
    }>
  }
  notes: {
    totalNotes: number
    latestNotes: Array<{
      id: string
      excerpt: string
      tags: string[]
      likeCount: number
      imageCount: number
      createdAt: string
    }>
  }
  archive: {
    totalPosts: number
    years: Array<{ year: string; count: number }>
    topSeries: Array<{ slug: string; title: string; postCount: number }>
  }
  links: {
    totalLinks: number
    rssCount: number
    featuredLinks: Array<{ name: string; url: string; logoUrl: string; description: string }>
    latestFeedItems: Array<{ title: string; url: string; siteName: string }>
  }
  guestbook: {
    totalMessages: number
    latestMessages: Array<{
      id: string
      name: string
      seed: string
      avatarUrl?: string | null
      avatarFrame?: string
      nameStyle?: string
      body: string
      createdAt: string
    }>
  }
  domains: {
    totalDomains: number
    inquireCount: number
    items: Array<{
      domain: string
      tierStatus: 'active' | 'vault' | 'inquire'
      tagZh: string
      tagEn: string
      noteZh: string
      noteEn: string
      priceHint: string
    }>
  }
  shanshi?: {
    enabled: boolean
    currencySymbol: string
    totalItems: number
    consumableCount: number
    frameCount: number
    privilegeCount: number
    totalMedals: number
    uidMarketEnabled: boolean
    uidRuleCount: number
    featuredItems: Array<{
      key: string
      nameZh: string
      nameEn: string
      descZh: string
      descEn: string
      category: 'consumable' | 'frame' | 'privilege'
      price: number
    }>
  } | null
  arcade?: {
    enabled: boolean
    currencySymbol: string
    totalPlays: number
    games: Array<{
      id: 'quarry' | 'codebreaker' | 'mines' | 'wheel' | 'blackjack' | 'hilo'
      enabled: boolean
      minCost: number
      variableBet: boolean
      highlightKind?: 'pity' | 'reward' | 'mult'
      highlightVal?: number
    }>
    recentWins: Array<{
      id: string
      gameType: 'quarry' | 'codebreaker' | 'mines' | 'wheel' | 'blackjack' | 'hilo'
      playerName: string
      payout: number
      createdAt: string
    }>
  } | null
  pages: Record<
    string,
    { slug: string; title: string; excerpt: string; updatedAt: string }
  >
}

export interface InitialSsrPayload {
  route?: string
  bootstrap?: BlogBootstrap
  feed?: PostsFeedResult
  post?: PostDetail
  archive?: ArchiveResult
  linksData?: FriendLinksResponse
  page?: PublicPage
  userProfile?: UserProfilePayload
  seriesList?: PublicSeriesListResult
  seriesDetail?: SeriesDetailData
  pulseNotes?: PulseNotesResponse
  circlesDirectory?: unknown
  circleDetail?: unknown
  circleThread?: unknown
  notFound?: boolean
}
