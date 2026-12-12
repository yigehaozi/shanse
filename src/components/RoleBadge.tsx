import { USER_CARD_I18N } from '../utils/i18n-identity'
import type { Language } from '../utils/languages'
import { CoinLevelBadge, CustomSealBadge } from '../economy/CoinLevelBadge'
import { resolveSealTone } from '../economy/UserCosmetics'
import { EquippedMedalsRow } from '../economy/MedalBadge'
import type { EquippedMedalItem } from '../economy/economyApi'

export type RoleBadgeKind =
  | 'admin'
  | 'owner'
  | 'editor'
  | 'moderator'
  | 'circle_mod'
  | 'op'
  | 'member'
  | 'visitor'
  | 'ai'

export type MemberStatusKind = 'active' | 'muted' | 'banned'

const CIRCLE_ROLE_LABELS: Record<
  Language,
  { owner: string; circle_mod: string; op: string }
> = {
  zh: { owner: '总版主', circle_mod: '版主', op: '楼主' },
  'zh-TW': { owner: '總版主', circle_mod: '版主', op: '樓主' },
  en: { owner: 'Lead Mod', circle_mod: 'Mod', op: 'OP' },
  ja: { owner: '代表モデレーター', circle_mod: 'モデレーター', op: 'スレ主' },
  ko: { owner: '수석 운영진', circle_mod: '운영진', op: '작성자' },
  ru: { owner: 'Гл. модератор', circle_mod: 'Модератор', op: 'Автор' },
  de: { owner: 'Hauptmod', circle_mod: 'Mod', op: 'OP' },
  fr: { owner: 'Mod. chef', circle_mod: 'Mod', op: 'OP' },
  es: { owner: 'Mod. líder', circle_mod: 'Mod', op: 'OP' },
  pt: { owner: 'Mod. líder', circle_mod: 'Mod', op: 'OP' },
}

export function getRoleBadgeLabel(role: RoleBadgeKind, language: Language): string {
  if (role === 'ai') return 'AI'
  if (role === 'owner' || role === 'circle_mod' || role === 'op') {
    return (CIRCLE_ROLE_LABELS[language] || CIRCLE_ROLE_LABELS.en)[role]
  }
  const roles = USER_CARD_I18N[language]?.roles || USER_CARD_I18N.en.roles
  return roles[role]
}

/**
 * Bespoke 10×10 Swiss Industrial geometric micro-emblems for member role badges.
 * Zero emoji / zero Unicode symbol icons.
 */
function RoleMicroEmblem({ role }: { role: RoleBadgeKind }) {
  switch (role) {
    case 'admin':
      // Sharp 3-peak architectural founder crest (high-contrast token on inverted plate)
      return (
        <svg className="rb-ico" width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M1.2 9.6V3.6L3.9 6.2L6 2.2L8.1 6.2L10.8 3.6V9.6H1.2Z" fill="var(--rb-admin-crest, var(--accent))" />
        </svg>
      )
    case 'owner':
      // Sharp geometric keystone diamond in solid carbon
      return (
        <svg className="rb-ico" width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M6 1.2L10.8 6L6 10.8L1.2 6L6 1.2Z" stroke="currentColor" strokeWidth="1.5" />
          <rect x="4.7" y="4.7" width="2.6" height="2.6" fill="currentColor" />
        </svg>
      )
    case 'editor':
      // Precision drafting nib
      return (
        <svg className="rb-ico" width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="M2 10L4.2 9.4L9.8 3.8L8.2 2.2L2.6 7.8L2 10Z"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinejoin="miter"
          />
        </svg>
      )
    case 'moderator':
    case 'circle_mod':
      // Architectural moderation shield frame
      return (
        <svg className="rb-ico" width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="M6 1.4L10.2 3V6.3C10.2 8.4 8.4 9.9 6 10.7C3.6 9.9 1.8 8.4 1.8 6.3V3L6 1.4Z"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinejoin="miter"
          />
          <rect x="5" y="4.7" width="2" height="2.6" fill="currentColor" />
        </svg>
      )
    case 'member':
      // Minimal geometric verified-member identity pip (distinct from green accepted-answer check)
      return (
        <svg className="rb-ico" width="9" height="9" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="9" height="9" stroke="currentColor" strokeWidth="1.4" />
          <rect x="4.5" y="4.5" width="3" height="3" fill="currentColor" />
        </svg>
      )
    case 'ai':
      // Architectural concentric neural diamond emblem
      return (
        <svg className="rb-ico" width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M6 1.1L10.9 6L6 10.9L1.1 6Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="miter" />
          <rect x="4.8" y="4.8" width="2.4" height="2.4" fill="currentColor" />
        </svg>
      )
    default:
      return null
  }
}

export function RoleBadge({
  role,
  language,
  label,
  compact = false,
}: {
  role: RoleBadgeKind
  language: Language
  label?: string
  compact?: boolean
}) {
  const text = label || getRoleBadgeLabel(role, language)
  return (
    <span className={`rb-tag rb-role-${role}${compact ? ' is-compact' : ''}`}>
      <RoleMicroEmblem role={role} />
      <span>{text}</span>
    </span>
  )
}

/**
 * Helper to render the right set of badges for an author inside a Circle thread or reply.
 * Distinguishes site founder/editor/mod, circle owner/mod, regular verified member, and thread OP.
 */
export function CircleAuthorBadges({
  author,
  language,
  isOp = false,
  compact = false,
}: {
  author: {
    role: 'admin' | 'editor' | 'moderator' | 'member' | 'ai'
    isAi?: boolean
    circleRole?: 'owner' | 'moderator' | 'member' | null
    coinLevelInfo?: { level: number; nameZh: string; nameEn: string; badgeTone?: string } | null
    customSeal?: string
    sealStyle?: string
    equippedMedals?: EquippedMedalItem[]
  }
  language: Language
  isOp?: boolean
  compact?: boolean
}) {
  if (author.role === 'ai' || author.isAi) {
    return <RoleBadge role="ai" language={language} compact={compact} />
  }

  const primaryRole: RoleBadgeKind =
    author.role === 'admin'
      ? 'admin'
      : author.role === 'editor'
        ? 'editor'
        : author.role === 'moderator'
          ? 'moderator'
          : author.circleRole === 'owner'
            ? 'owner'
            : author.circleRole === 'moderator'
              ? 'circle_mod'
              : 'member'

  // If site staff is ALSO the circle owner/mod (e.g., Founder who owns this circle), show the circle title too
  const secondaryCircleRole: RoleBadgeKind | null =
    author.role !== 'member' && author.circleRole === 'owner'
      ? 'owner'
      : author.role !== 'member' && author.role !== 'moderator' && author.circleRole === 'moderator'
        ? 'circle_mod'
        : null

  return (
    <>
      <RoleBadge role={primaryRole} language={language} compact={compact} />
      {secondaryCircleRole && (
        <RoleBadge role={secondaryCircleRole} language={language} compact={compact} />
      )}
      {isOp && <RoleBadge role="op" language={language} compact={compact} />}
      {author.coinLevelInfo && (
        <CoinLevelBadge levelInfo={author.coinLevelInfo} lang={language} compact={compact} hideTitle />
      )}
      {author.customSeal && (
        <CustomSealBadge seal={author.customSeal} tone={resolveSealTone(author.sealStyle)} compact={compact} />
      )}
      {author.equippedMedals && author.equippedMedals.length > 0 && (
        <EquippedMedalsRow
          medals={author.equippedMedals}
          language={language}
          size={compact ? 'xs' : 'sm'}
        />
      )}
    </>
  )
}

export function MemberStatusBadge({
  status,
  label,
}: {
  status: MemberStatusKind
  label: string
}) {
  return (
    <span className={`rb-status rb-status-${status}`}>
      <i className="rb-status-dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}
