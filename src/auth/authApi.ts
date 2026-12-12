import { ApiError } from '../guestbook/shared'
import { checkAndBroadcastGeoBlocked } from '../blog/geoGuard'
import type { EquippedMedalItem } from '../economy/economyApi'
import type { NotificationPrefSubkey } from '../utils/i18n-notif-prefs'

export interface OAuthLinkedAccount {
  provider: 'github' | 'google'
  providerUsername: string
  providerEmail: string
  providerAvatarUrl?: string
  createdAt: string
  lastUsedAt: string | null
}

export interface PublicOAuthConfig {
  github: boolean
  google: boolean
  allowAutoRegister: boolean
}

export interface OAuthPendingResponse {
  pending: {
    provider: 'github' | 'google'
    providerUsername: string
    displayName: string
    email: string
    avatarUrl: string
    suggestedUsername: string
    inviteCode: string
    returnTo: string
  }
  registrationMode: RegistrationMode
  registrationModes: RegistrationChannel[]
  requiresInvite: boolean
  allowsApproval: boolean
  allowsAnyInvite: boolean
  syncAvatarDefault: boolean
  invitePreview?: {
    valid: boolean
    code: string
    issuerScope: 'admin' | 'member'
    inviter: InvitePreviewResponse['inviter']
  } | null
}

export interface MemberUser {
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
  nameStyle?: string
  cardTheme?: string
  sealStyle?: string
  floorStyle?: string
  medalSlots?: number
  bio: string
  role: 'admin' | 'editor' | 'moderator' | 'member'
  status: string
  hasPassword?: boolean
  oauthProviders?: OAuthLinkedAccount[]
  totpEnabled: boolean
  emailVerified: boolean
  emailVerifiedAt: string | null
  circleQuota: number
  coinBalance?: number
  coinEarnedTotal?: number
  coinSpentTotal?: number
  coinLevel?: number
  coinLevelInfo?: {
    level: number
    nameZh: string
    nameEn: string
    badgeTone?: string
    canUpgradeNow?: boolean
  } | null
  checkinStreak?: number
  checkedInToday?: boolean
  checkinBoostRemaining?: number
  checkinCritCharges?: number
  streakFreezeCharges?: number
  customSeal?: string
  customSealEnabled?: boolean
  equippedMedals?: EquippedMedalItem[]
  ownedMedalsCount?: number
  inventory?: Record<string, number>
  inventoryCount?: number
  legalAcceptedVersion?: string | null
  legalAcceptedAt?: string | null
  currentLegalVersion?: string
  needsLegalReaccept?: boolean
  createdAt: string
  lastLoginAt: string | null
}

export type RegistrationMode = 'open' | 'invite_only' | 'member_invite' | 'approval' | 'closed'
export type RegistrationChannel = 'open' | 'approval' | 'invite_only' | 'member_invite'

export function resolveRegistrationModes(
  modes: RegistrationChannel[] | undefined,
  fallbackMode: RegistrationMode = 'open',
): RegistrationChannel[] {
  if (Array.isArray(modes)) return modes
  switch (fallbackMode) {
    case 'closed':
      return []
    case 'approval':
      return ['approval']
    case 'invite_only':
      return ['invite_only']
    case 'member_invite':
      return ['member_invite']
    case 'open':
    default:
      return ['open', 'member_invite']
  }
}

export interface AuthSessionResponse {
  authenticated: boolean
  circlesEnabled?: boolean
  registrationMode: RegistrationMode
  registrationModes?: RegistrationChannel[]
  requireEmailVerification: boolean
  creationPolicy?: 'staff_only' | 'verified_quota' | 'approval'
  canCreateMemberInvites?: boolean
  smtpEnabled: boolean
  powCaptcha?: import('../components/powSolver').PowCaptchaSettings
  ai?: import('../utils/i18n-ai').PublicAiConfig
  oauth?: PublicOAuthConfig
  user: MemberUser | null
}

export interface InvitePreviewResponse {
  valid: boolean
  status:
    | 'valid'
    | 'not_found'
    | 'revoked'
    | 'expired'
    | 'exhausted'
    | 'registration_closed'
    | 'invite_admin_only'
    | 'member_invites_disabled'
    | 'inviter_unavailable'
  code?: string
  issuerScope?: 'admin' | 'member'
  maxUses?: number
  usesCount?: number
  remainingUses?: number
  expiresAt?: string | null
  registrationMode: RegistrationMode
  registrationModes?: RegistrationChannel[]
  inviter?: {
    id: string
    uid: number | null
    isVanityUid: boolean
    uidLabel: string
    username: string
    displayName: string
    avatarUrl: string
    avatarFrame?: string
    role: 'admin' | 'editor' | 'moderator' | 'member'
  } | null
}

export interface MemberInviteSummary {
  registrationMode: RegistrationMode
  registrationModes?: RegistrationChannel[]
  isUnlimited: boolean
  totalQuota: number | null
  defaultQuota: number
  defaultExpireDays: number
  siteDefaultExpireDays?: number
  customExpireDays?: number | null
  maxUsesPerLink?: number
  committedSlots: number
  usedSlots: number
  invitedCount: number
  activeLinks: number
  maxActiveLinks: number
  remainingQuota: number | null
  modeAllowsCreate: boolean
  needsEmailVerify: boolean
  canCreate: boolean
}

export interface MemberInviteItem {
  id: string
  code: string
  codePrefix: string
  invitePath: string
  maxUses: number
  usesCount: number
  expiresAt: string | null
  revokedAt: string | null
  status: 'active' | 'expired' | 'exhausted' | 'revoked'
  note: string
  createdAt: string
}

export interface InvitedFriendItem {
  id: string
  uid: number | null
  isVanityUid: boolean
  uidLabel: string
  username: string
  displayName: string
  avatarUrl: string
  avatarFrame?: string
  role: 'admin' | 'editor' | 'moderator' | 'member'
  status: string
  createdAt: string
}

export interface MyInvitesResponse {
  summary: MemberInviteSummary
  invites: MemberInviteItem[]
  invitees: InvitedFriendItem[]
}

export interface NotificationPrefs {
  inappReplies: boolean
  inappMentions: boolean
  inappGovernance: boolean
  inappEconomy?: boolean
  emailReplies: boolean
  emailMentions: boolean
  emailGovernance: boolean
  emailEconomyEvents?: boolean
  emailEconomyDigest?: boolean
  disabledTypes?: NotificationPrefSubkey[]
}

export interface NotificationItem {
  id: string
  type:
    | 'thread_reply'
    | 'reply_reply'
    | 'reply_quoted'
    | 'mention'
    | 'thread_accepted'
    | 'ai_reply'
    | 'thread_watch_reply'
    | 'post_comment_reply'
    | 'board_watch_thread'
    | 'content_reaction'
    | 'event_rsvp'
    | 'thread_essence'
    | 'thread_moved'
    | 'thread_pinned'
    | 'thread_locked'
    | 'thread_moderated'
    | 'reply_moderated'
    | 'pending_review'
    | 'join_approved'
    | 'join_rejected'
    | 'new_join_request'
    | 'circle_role_changed'
    | 'circle_muted'
    | 'circle_banned'
    | 'circle_restored'
    | 'new_report'
    | 'report_resolved'
    | 'comment_approved'
    | 'account_notice'
    | 'invite_redeemed'
    | 'security_alert'
    | 'coin_tip'
    | 'coin_bounty'
    | 'coin_unlock'
    | 'coin_milestone'
    | 'coin_admin_adjust'
    | 'thread_boosted'
  circleId: string | null
  circle?: { slug: string; name: string } | null
  threadId: string | null
  replyId: string | null
  title: string
  excerpt: string
  linkUrl: string
  isRead: boolean
  actor: { username: string; displayName: string; avatarUrl: string; avatarFrame?: string } | null
  createdAt: string
  readAt: string | null
}

export interface MemberSessionItem {
  id: string
  current: boolean
  ip: string
  userAgent: string
  createdAt: string
  lastSeenAt: string
  expiresAt: string
}

async function reqJson<T>(url: string, options: RequestInit = {}): Promise<T> {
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

export function fetchAuthSession(signal?: AbortSignal) {
  return reqJson<AuthSessionResponse>('/api/auth/session', { signal })
}

export function fetchInvitePreview(code: string, signal?: AbortSignal) {
  return reqJson<InvitePreviewResponse>(`/api/auth/invite-preview?code=${encodeURIComponent(code)}`, { signal })
}

export function fetchMyInvites(signal?: AbortSignal) {
  return reqJson<MyInvitesResponse>('/api/auth/invites', { signal })
}

export function createMyInvite(payload: { maxUses?: number; expireDays?: number; note?: string }) {
  return reqJson<{ invite: MemberInviteItem; summary: MemberInviteSummary }>('/api/auth/invites', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function revokeMyInvite(id: string) {
  return reqJson<{ ok: boolean; summary: MemberInviteSummary }>(`/api/auth/invites/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: '{}',
  })
}

export function registerMember(payload: {
  username: string
  displayName?: string
  email: string
  password: string
  inviteCode?: string
  acceptLegal: boolean
  legalVersion?: string
  powToken?: string
  hp?: string
  elapsedMs?: number
}) {
  return reqJson<{
    authenticated?: boolean
    pending?: 'verification' | 'approval'
    uid?: number | null
    user?: MemberUser
  }>('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) })
}

export function acceptLatestLegalPolicy(legalVersion?: string) {
  return reqJson<{
    ok: boolean
    legalVersion: string
    legalAcceptedAt: string
    user: MemberUser
  }>('/api/auth/legal/accept', {
    method: 'POST',
    body: JSON.stringify({ acceptLegal: true, ...(legalVersion ? { legalVersion } : {}) }),
  })
}

export function loginMember(payload: { identifier: string; password: string; totpCode?: string }) {
  return reqJson<{
    authenticated: boolean
    totpRequired?: boolean
    user?: MemberUser
  }>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) })
}

export function logoutMember() {
  return reqJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST', body: '{}' })
}

export function verifyMemberEmail(token: string) {
  return reqJson<{ ok: boolean; verified: boolean }>('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export function resendVerificationEmail(email: string) {
  return reqJson<{ ok: boolean }>('/api/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export function requestPasswordReset(email: string, powToken?: string) {
  return reqJson<{ ok: boolean }>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify(powToken ? { email, powToken } : { email }),
  })
}

export function confirmPasswordReset(token: string, newPassword: string) {
  return reqJson<{ ok: boolean }>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  })
}

export function confirmEmailChange(token: string) {
  return reqJson<{ ok: boolean; email: string }>('/api/auth/confirm-email-change', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export function fetchMemberProfile(signal?: AbortSignal) {
  return reqJson<{
    user: MemberUser
    prefs: NotificationPrefs
    quota: { limit: number; used: number }
    joinedCircles?: Array<{
      id: string
      slug: string
      name: string
      tagline: string
      avatarUrl: string
      visibility: 'public' | 'restricted' | 'private'
      role: 'owner' | 'moderator' | 'member'
      status: 'active' | 'muted' | 'banned'
      memberCount: number
      threadCount: number
    }>
    circles?: Array<{
      id: string
      slug: string
      name: string
      tagline: string
      avatarUrl: string
      visibility: 'public' | 'restricted' | 'private'
      role: 'owner' | 'moderator' | 'member'
      status: 'active' | 'muted' | 'banned'
      memberCount: number
      threadCount: number
    }>
  }>('/api/auth/profile', { signal })
}

export function updateMemberProfile(payload: { displayName?: string; bio?: string; avatarUrl?: string }) {
  return reqJson<{ user: MemberUser }>('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function requestEmailChange(payload: { newEmail: string; currentPassword: string }) {
  return reqJson<{ ok: boolean; pending?: boolean }>('/api/auth/change-email', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function uploadMemberAvatar(file: File) {
  const fd = new FormData()
  fd.append('file', file)
  return reqJson<{ url: string; mediaId: string; user?: MemberUser }>('/api/auth/profile/avatar', {
    method: 'POST',
    body: fd,
  })
}

export function updateMemberPassword(payload: {
  currentPassword?: string
  newPassword: string
  revokeOthers?: boolean
}) {
  return reqJson<{ ok: boolean }>('/api/auth/profile/password', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function setupMember2FA() {
  return reqJson<{ secret: string; otpauthUrl: string }>('/api/auth/profile/2fa/setup', {
    method: 'POST',
    body: '{}',
  })
}

export function enableMember2FA(code: string) {
  return reqJson<{ ok: boolean; recoveryCodes: string[] }>('/api/auth/profile/2fa/enable', {
    method: 'POST',
    body: JSON.stringify({ code }),
  })
}

export function disableMember2FA(payload: { password: string; code: string }) {
  return reqJson<{ ok: boolean }>('/api/auth/profile/2fa/disable', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchMemberSessions(signal?: AbortSignal) {
  return reqJson<{ sessions: MemberSessionItem[] }>('/api/auth/profile/sessions', { signal })
}

export function revokeMemberSession(id: string) {
  return reqJson<{ ok: boolean }>(`/api/auth/profile/sessions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: '{}',
  })
}

export function fetchNotifications(params: { unread?: boolean; offset?: number; limit?: number } = {}, signal?: AbortSignal) {
  const qs = new URLSearchParams()
  if (params.unread) qs.set('unread', '1')
  if (params.offset) qs.set('offset', String(params.offset))
  if (params.limit) qs.set('limit', String(params.limit))
  const q = qs.toString()
  return reqJson<{
    items: NotificationItem[]
    unreadCount: number
    unreadByCircle?: Record<string, number>
    totalAll?: number
    total: number
    hasMore?: boolean
  }>(`/api/notifications${q ? `?${q}` : ''}`, { signal })
}

export function fetchUnreadCount(signal?: AbortSignal) {
  return reqJson<{
    unreadCount: number
    totalCount?: number
    unreadByCircle?: Record<string, number>
  }>('/api/notifications/unread-count', { signal })
}

export function markNotificationsRead(payload: {
  ids?: string[]
  all?: boolean
  threadId?: string
  circleId?: string
  circleSlug?: string
  types?: NotificationItem['type'][]
}) {
  return reqJson<{
    ok: boolean
    marked?: number
    unreadCount: number
    totalCount?: number
    unreadByCircle?: Record<string, number>
  }>('/api/notifications/read', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteNotification(id: string) {
  return reqJson<{
    ok: boolean
    deleted: number
    unreadCount: number
    totalCount?: number
    unreadByCircle?: Record<string, number>
  }>(`/api/notifications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: '{}',
  })
}

export function clearReadNotifications() {
  return reqJson<{
    ok: boolean
    deleted: number
    unreadCount: number
    totalCount?: number
    unreadByCircle?: Record<string, number>
  }>('/api/notifications', {
    method: 'DELETE',
    body: JSON.stringify({ clearRead: true }),
  })
}

export function updateNotificationPrefs(payload: Partial<NotificationPrefs>) {
  return reqJson<{ ok: boolean; prefs: NotificationPrefs }>('/api/notifications/prefs', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function unsubscribeCircleNotifications(token: string) {
  return reqJson<{ ok: boolean; unsubscribed: boolean }>('/api/notifications/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export function buildOAuthStartUrl(
  provider: 'github' | 'google',
  opts: { intent?: 'login' | 'bind'; inviteCode?: string; returnTo?: string } = {},
) {
  const qs = new URLSearchParams()
  if (opts.intent === 'bind') qs.set('intent', 'bind')
  if (opts.inviteCode?.trim()) qs.set('inviteCode', opts.inviteCode.trim())
  if (opts.returnTo?.trim()) qs.set('returnTo', opts.returnTo.trim())
  const q = qs.toString()
  return `/api/auth/oauth/${provider}/start${q ? `?${q}` : ''}`
}

export function fetchOAuthPending(signal?: AbortSignal) {
  return reqJson<OAuthPendingResponse>('/api/auth/oauth/pending', { signal })
}

export function completeOAuthRegistration(payload: {
  username: string
  displayName?: string
  inviteCode?: string
  acceptLegal: true
  legalVersion?: string
  useProviderAvatar?: boolean
}) {
  return reqJson<{
    authenticated?: boolean
    pending?: 'approval'
    uid?: number | null
    returnTo?: string
    user?: MemberUser
  }>('/api/auth/oauth/complete', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchOAuthAccounts(signal?: AbortSignal) {
  return reqJson<{ hasPassword: boolean; accounts: OAuthLinkedAccount[] }>(
    '/api/auth/oauth/accounts',
    { signal },
  )
}

export function unbindOAuthAccount(provider: 'github' | 'google') {
  return reqJson<{ ok: boolean }>(`/api/auth/oauth/accounts/${provider}`, {
    method: 'DELETE',
    body: '{}',
  })
}
