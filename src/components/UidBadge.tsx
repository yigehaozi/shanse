import type { MouseEvent } from 'react'
import { UID_UI_I18N } from '../utils/i18n-identity'
import { localizeUidRuleLabel } from '../utils/i18n-uid-rules'
import type { Language } from '../utils/languages'
import { toast } from './SwissToast'
import { VanityDiamondIcon } from './SwissIcons'
import './uid-badge.css'

export interface UidBadgeProps {
  uid: number | null | undefined
  isVanity?: boolean
  label?: string
  language?: Language
  size?: 'sm' | 'md'
  copyable?: boolean
  copyUrl?: boolean
  showLabel?: boolean
  inverted?: boolean
  prefix?: string
  className?: string
}

export function UidBadge({
  uid,
  isVanity = false,
  label,
  language = 'zh',
  size = 'md',
  copyable = false,
  copyUrl = false,
  showLabel = false,
  inverted = false,
  prefix = 'UID',
  className,
}: UidBadgeProps) {
  if (typeof uid !== 'number' || !Number.isFinite(uid) || uid <= 0) return null

  const copy = UID_UI_I18N[language] || UID_UI_I18N.en
  const localizedLabel = label?.trim() ? localizeUidRuleLabel(language, label.trim()) : ''
  const displayLabel = localizedLabel || (isVanity ? copy.vanityBadge : '')
  const formatted = prefix ? `${prefix} ${uid}` : String(uid)
  const cls = [
    'uid-badge',
    size === 'sm' ? 'uid-badge-sm' : '',
    isVanity ? 'uid-badge-vanity' : '',
    inverted ? 'uid-badge-inverted' : '',
    copyable ? 'uid-badge-copy' : '',
    className || '',
  ]
    .filter(Boolean)
    .join(' ')

  const hasHiddenVanityLabel = Boolean(isVanity && displayLabel && !showLabel)
  const hasShortUrlTip = Boolean(copyable && copyUrl)
  const showTooltip = hasHiddenVanityLabel || hasShortUrlTip
  const tipCode = hasHiddenVanityLabel ? displayLabel : prefix ? undefined : 'UID'
  const tipSub = hasShortUrlTip ? copy.shortUrlLabel : undefined
  const tipTone = isVanity ? 'vermilion' : 'default'

  const handleCopy = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    const value =
      copyUrl && typeof window !== 'undefined'
        ? `${window.location.origin}/u/${uid}`
        : `UID ${uid}`
    navigator.clipboard
      ?.writeText(value)
      .then(() => toast.success(copyUrl ? copy.shortUrlCopied : copy.copiedUid(uid)))
      .catch(() => {})
  }

  const inner = (
    <>
      {isVanity && (
        <VanityDiamondIcon size={size === 'sm' ? 9 : 11} className="uid-badge-icon" />
      )}
      <span className="uid-badge-num">{formatted}</span>
      {showLabel && isVanity && displayLabel && (
        <span className="uid-badge-tag">{displayLabel}</span>
      )}
    </>
  )

  if (copyable) {
    return (
      <button
        type="button"
        className={cls}
        onClick={handleCopy}
        data-sw-tip={showTooltip ? formatted : undefined}
        data-sw-tip-code={showTooltip ? tipCode : undefined}
        data-sw-tip-sub={showTooltip ? tipSub : undefined}
        data-sw-tip-tone={showTooltip ? tipTone : undefined}
        aria-label={copy.copyUidAria(uid)}
      >
        {inner}
      </button>
    )
  }

  return (
    <span
      className={cls}
      data-sw-tip={showTooltip ? formatted : undefined}
      data-sw-tip-code={showTooltip ? tipCode : undefined}
      data-sw-tip-tone={showTooltip ? tipTone : undefined}
      data-sw-tip-tap={showTooltip ? '1' : undefined}
    >
      {inner}
    </span>
  )
}
