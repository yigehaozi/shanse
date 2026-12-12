import { useState } from 'react'
import {
  CipherLockIcon,
  EyeClosedIcon,
  EyeOpenIcon,
  LinkChainIcon,
} from '../components/SwissIcons'
import { UidBadge } from '../components/UidBadge'
import { GuestbookAvatar } from '../guestbook/shared'
import { getCirclesI18n, getMemberInviteI18n, mapInviteStatusText } from '../utils/i18n-circles'
import type { Language } from '../utils/languages'
import type { InvitePreviewResponse } from './authApi'
import { evaluatePasswordStrength, getAuthGateUiCopy } from './authUiI18n'

/**
 * Swiss equal-height password input with inline custom-vector visibility toggle
 * and optional 4-tick mechanical strength meter for registration / password reset.
 */
export function AuthPasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  required = true,
  minLength,
  placeholder,
  showStrength = false,
  language,
}: {
  id: string
  value: string
  onChange: (next: string) => void
  autoComplete?: string
  required?: boolean
  minLength?: number
  placeholder?: string
  showStrength?: boolean
  language: Language
}) {
  const [visible, setVisible] = useState(false)
  const ui = getAuthGateUiCopy(language)
  const strength = showStrength ? evaluatePasswordStrength(value) : 0
  const strengthLabel =
    strength === 1
      ? ui.pwStrengthShort
      : strength === 2
        ? ui.pwStrengthWeak
        : strength === 3
          ? ui.pwStrengthGood
          : strength === 4
            ? ui.pwStrengthStrong
            : ''

  return (
    <>
      <div className="auth-pw-wrap">
        <input
          id={id}
          className="auth-input auth-pw-input"
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
        />
        <button
          type="button"
          className="auth-pw-toggle"
          onClick={() => setVisible(v => !v)}
          aria-label={visible ? ui.hidePassword : ui.showPassword}
          aria-pressed={visible}
          data-sw-tip={visible ? ui.hidePassword : ui.showPassword}
        >
          {visible ? <EyeClosedIcon size={14} /> : <EyeOpenIcon size={14} />}
        </button>
      </div>
      {showStrength && value.length > 0 && (
        <div className={`auth-pw-meter is-s${strength}`} aria-live="polite">
          <div className="auth-pw-bars" aria-hidden="true">
            <span className={strength >= 1 ? 'is-on' : ''} />
            <span className={strength >= 2 ? 'is-on' : ''} />
            <span className={strength >= 3 ? 'is-on' : ''} />
            <span className={strength >= 4 ? 'is-on' : ''} />
          </div>
          <span className="auth-pw-meter-label">{strengthLabel}</span>
        </div>
      )}
    </>
  )
}

/**
 * Highlighted 2FA TOTP / recovery code entry slot shown when account requires second factor.
 */
export function AuthTotpBox({
  id,
  value,
  onChange,
  label,
  language,
}: {
  id: string
  value: string
  onChange: (next: string) => void
  label: string
  language: Language
}) {
  const ui = getAuthGateUiCopy(language)
  return (
    <div className="auth-totp-box">
      <div className="auth-totp-head">
        <CipherLockIcon size={13} />
        <span>{ui.totpCardTitle}</span>
      </div>
      <p className="auth-totp-hint">{ui.totpCardHint}</p>
      <div className="auth-field">
        <label className="auth-label" htmlFor={id}>
          {label}
        </label>
        <input
          id={id}
          className="auth-input auth-totp-input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="000 000"
        />
      </div>
    </div>
  )
}

/**
 * Unified registration invite status & inviter credential banner shared by AuthPage and AuthModal.
 */
export function AuthInviteBanner({
  language,
  checkingInvite,
  invitePreview,
  inviteCode,
  requiresInvite,
  allowsApproval,
  allowsAnyInvite,
  allowsMemberInvite,
  avatarSize = 36,
}: {
  language: Language
  checkingInvite: boolean
  invitePreview: InvitePreviewResponse | null
  inviteCode: string
  requiresInvite: boolean
  allowsApproval: boolean
  allowsAnyInvite: boolean
  allowsMemberInvite: boolean
  avatarSize?: number
}) {
  const t = getCirclesI18n(language).auth
  const invT = getMemberInviteI18n(language)
  const ui = getAuthGateUiCopy(language)

  if (checkingInvite) {
    return (
      <div className="auth-invite-card is-muted">
        <div className="auth-invite-eyebrow">
          <LinkChainIcon size={12} />
          <span>{invT.bannerChecking}</span>
        </div>
      </div>
    )
  }

  if (invitePreview) {
    if (invitePreview.valid) {
      return (
        <div className="auth-invite-card">
          <div className="auth-invite-eyebrow">
            <LinkChainIcon size={12} />
            <span>{invT.bannerEyebrow}</span>
          </div>
          <div className="auth-invite-row">
            {invitePreview.inviter && (
              <GuestbookAvatar
                seed={invitePreview.inviter.id}
                avatarUrl={invitePreview.inviter.avatarUrl}
                frame={invitePreview.inviter.avatarFrame}
                size={avatarSize}
              />
            )}
            <div className="auth-invite-meta">
              <div className="auth-invite-title">
                <span>
                  {invitePreview.inviter
                    ? invT.bannerFrom(
                        invitePreview.inviter.displayName || invitePreview.inviter.username,
                      )
                    : invT.bannerAdminInvite}
                </span>
                {invitePreview.inviter?.uid ? (
                  <UidBadge
                    uid={invitePreview.inviter.uid}
                    isVanity={invitePreview.inviter.isVanityUid}
                    label={invitePreview.inviter.uidLabel}
                    size="sm"
                    language={language}
                  />
                ) : null}
              </div>
              <div className="auth-invite-sub">
                {invitePreview.inviter && <span>@{invitePreview.inviter.username}</span>}
                {typeof invitePreview.remainingUses === 'number' && (
                  <span>{invT.bannerRemaining(invitePreview.remainingUses)}</span>
                )}
                {invitePreview.expiresAt && (
                  <span>
                    {invT.expiresAtLabel} {invitePreview.expiresAt.slice(0, 10)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )
    }

    return (
      <div className="auth-invite-card is-error">
        <div className="auth-invite-eyebrow">
          <LinkChainIcon size={12} />
          <span>{invT.bannerEyebrow}</span>
        </div>
        <div className="auth-invite-title">{mapInviteStatusText(invitePreview.status, invT)}</div>
      </div>
    )
  }

  if (requiresInvite && !inviteCode.trim()) {
    return (
      <div className="auth-invite-card is-muted">
        <div className="auth-invite-eyebrow">
          <LinkChainIcon size={12} />
          <span>{invT.bannerEyebrow}</span>
        </div>
        <div className="auth-invite-sub">
          {allowsMemberInvite ? invT.bannerMemberModeHint : t.errors.inviteRequired}
        </div>
      </div>
    )
  }

  if (allowsApproval && allowsAnyInvite && !inviteCode.trim()) {
    return (
      <div className="auth-invite-card is-muted">
        <div className="auth-invite-eyebrow">
          <LinkChainIcon size={12} />
          <span>{invT.bannerEyebrow}</span>
        </div>
        <div className="auth-invite-sub">{ui.hybridApprovalHint}</div>
      </div>
    )
  }

  return null
}
