import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BrandMark } from '../components/BrandLogo'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { getPasskeyUiCopy } from '../utils/i18n-passkeys'
import { isPasskeySupported, loginWithPasskey } from './passkeyClient'
import { SwissPowCaptcha, type SwissPowCaptchaHandle } from '../components/SwissPowCaptcha'
import { isPowScopeRequired, type PowCaptchaSettings } from '../components/powSolver'
import { getPowUiCopy } from '../components/powUiI18n'
import { ApiError } from '../guestbook/shared'
import { getBrandDisplayName } from '../utils/constants'
import {
  getCirclesI18n,
  getMemberInviteI18n,
  mapAuthError,
  mapInviteStatusText,
} from '../utils/i18n-circles'
import { UID_UI_I18N } from '../utils/i18n-identity'
import type { Language } from '../utils/languages'
import {
  fetchInvitePreview,
  loginMember,
  registerMember,
  requestPasswordReset,
  resendVerificationEmail,
  resolveRegistrationModes,
  type AuthSessionResponse,
  type InvitePreviewResponse,
  type PublicOAuthConfig,
  type RegistrationChannel,
} from './authApi'
import { OAuthButtons } from './OAuthButtons'
import { LEGAL_POLICY_VERSION } from '../legal/legalTypes'
import { LEGAL_UI_I18N } from '../legal/legalUiI18n'
import { AuthInviteBanner, AuthPasswordInput, AuthTotpBox } from './AuthFormParts'
import { AuthLegalConsent, AuthLegalFootnote } from './AuthLegalConsent'
import { getAuthGateUiCopy } from './authUiI18n'
import './auth.css'

export type AuthModalMode = 'login' | 'register' | 'forgot'

const SPECIFIC_INVITE_ERRORS = new Set([
  'invite_admin_only',
  'inviter_unavailable',
  'invite_quota_exceeded',
  'invite_active_limit',
  'member_invites_disabled',
])

export function AuthModal({
  language,
  initialMode = 'login',
  registrationMode,
  registrationModes,
  powCaptcha,
  oauthConfig,
  onClose,
  onSuccess,
}: {
  language: Language
  initialMode?: AuthModalMode
  registrationMode: AuthSessionResponse['registrationMode']
  registrationModes?: RegistrationChannel[]
  powCaptcha?: PowCaptchaSettings
  oauthConfig?: PublicOAuthConfig
  onClose: () => void
  onSuccess: () => void
}) {
  const t = getCirclesI18n(language).auth
  const ui = getAuthGateUiCopy(language)
  const legalUi = LEGAL_UI_I18N[language] || LEGAL_UI_I18N.en
  const invT = getMemberInviteI18n(language)
  const uidCopy = UID_UI_I18N[language] || UID_UI_I18N.en
  const brandName = getBrandDisplayName(undefined, language)
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const openedAtRef = useRef(Date.now())
  const consentInputRef = useRef<HTMLInputElement | null>(null)
  const regPowRef = useRef<SwissPowCaptchaHandle | null>(null)
  const forgotPowRef = useRef<SwissPowCaptchaHandle | null>(null)

  const [mode, setMode] = useState<AuthModalMode>(initialMode)
  const [identifier, setIdentifier] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [invitePreview, setInvitePreview] = useState<InvitePreviewResponse | null>(null)
  const [checkingInvite, setCheckingInvite] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [needsTotp, setNeedsTotp] = useState(false)
  const [canResendEmail, setCanResendEmail] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')
  const [acceptedLegal, setAcceptedLegal] = useState(false)
  const [consentHighlight, setConsentHighlight] = useState(false)
  const [regPowToken, setRegPowToken] = useState<string | null>(null)
  const [regPowHighlight, setRegPowHighlight] = useState(false)
  const [forgotPowToken, setForgotPowToken] = useState<string | null>(null)
  const [forgotPowHighlight, setForgotPowHighlight] = useState(false)

  const powRequiredRegister = isPowScopeRequired(powCaptcha, 'register', false)
  const powRequiredForgot = isPowScopeRequired(powCaptcha, 'forgot_password', false)

  const activeModes = resolveRegistrationModes(registrationModes, registrationMode)
  const isClosed = activeModes.length === 0
  const allowsOpen = activeModes.includes('open')
  const allowsApproval = !allowsOpen && activeModes.includes('approval')
  const allowsAdminInvite = activeModes.includes('invite_only')
  const allowsMemberInvite = activeModes.includes('member_invite')
  const allowsCodeless = allowsOpen || allowsApproval
  const allowsAnyInvite = allowsAdminInvite || allowsMemberInvite
  const requiresInvite = !isClosed && !allowsCodeless && allowsAnyInvite

  useEffect(() => {
    if (mode !== 'register' || isClosed) {
      setInvitePreview(null)
      setCheckingInvite(false)
      return
    }
    const clean = inviteCode.trim()
    if (clean.length < 4) {
      setInvitePreview(null)
      setCheckingInvite(false)
      return
    }
    const controller = new AbortController()
    setCheckingInvite(true)
    const timer = window.setTimeout(() => {
      fetchInvitePreview(clean, controller.signal)
        .then(res => {
          if (!controller.signal.aborted) setInvitePreview(res)
        })
        .catch(() => {
          if (!controller.signal.aborted) setInvitePreview(null)
        })
        .finally(() => {
          if (!controller.signal.aborted) setCheckingInvite(false)
        })
    }, 320)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [mode, isClosed, inviteCode])

  useEffect(() => {
    const dlg = dialogRef.current
    if (dlg && !dlg.open) {
      try {
        dlg.showModal()
      } catch {
        /* ignore */
      }
    }
    const handleCancel = (e: Event) => {
      e.preventDefault()
      onClose()
    }
    dlg?.addEventListener('cancel', handleCancel)
    return () => dlg?.removeEventListener('cancel', handleCancel)
  }, [onClose])

  const switchMode = (next: AuthModalMode) => {
    setMode(next)
    setNotice('')
    setNeedsTotp(false)
    setCanResendEmail(false)
  }

  const [passkeyBusy, setPasskeyBusy] = useState(false)
  const passkeySupported = isPasskeySupported()
  const passkeyCopy = getPasskeyUiCopy(language)

  const handlePasskeyLogin = async () => {
    if (!passkeySupported || passkeyBusy || submitting) return
    setPasskeyBusy(true)
    try {
      const res = await loginWithPasskey(identifier)
      if (res.authenticated) {
        toast.success(passkeyCopy.loginSuccessToast)
        onSuccess()
      }
    } catch (err) {
      const eObj = err as Error & { code?: string }
      const errName = eObj?.name || ''
      const errCode = eObj?.code || eObj?.message || ''
      const msg =
        errName === 'NotAllowedError' || errCode === 'cancelled'
          ? passkeyCopy.cancelledToast
          : errName === 'SecurityError' ||
              errCode === 'passkey_ip_origin_unsupported' ||
              errCode === 'passkey_origin_mismatch' ||
              errCode === 'passkey_rpid_mismatch'
            ? passkeyCopy.originErrorToast
            : passkeyCopy.failedToast
      toast.warning(msg)
    } finally {
      setPasskeyBusy(false)
    }
  }

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    setNotice('')
    setCanResendEmail(false)
    setSubmitting(true)
    try {
      const res = await loginMember({
        identifier: identifier.trim(),
        password,
        ...(needsTotp || totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
      })
      if (res.totpRequired) {
        setNeedsTotp(true)
        toast.info(t.errors.totpRequired)
        return
      }
      if (res.authenticated) {
        toast.success(t.submitLogin)
        onSuccess()
      }
    } catch (err) {
      const apiErr = err as ApiError & { extra?: { canResend?: boolean } }
      const errCode = apiErr.code || apiErr.message
      if (errCode === 'email_not_verified' && apiErr.extra?.canResend) {
        setCanResendEmail(true)
      }
      toast.error(mapAuthError(errCode, t.errors))
    } finally {
      setSubmitting(false)
    }
  }

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault()
    setNotice('')
    if (password.length < 8) {
      toast.error(t.errors.weakPassword)
      return
    }
    if (!acceptedLegal) {
      toast.error(legalUi.consentRequiredToast)
      setConsentHighlight(true)
      consentInputRef.current?.focus()
      window.setTimeout(() => setConsentHighlight(false), 900)
      return
    }
    if (powRequiredRegister && regPowToken === null) {
      toast.warning(getPowUiCopy(language).toastRequired, undefined, 'pow-req')
      setRegPowHighlight(true)
      window.setTimeout(() => setRegPowHighlight(false), 900)
      return
    }
    setSubmitting(true)
    try {
      const res = await registerMember({
        username: username.trim().toLowerCase(),
        displayName: displayName.trim() || username.trim(),
        email: email.trim(),
        password,
        ...(inviteCode.trim() ? { inviteCode: inviteCode.trim() } : {}),
        acceptLegal: true,
        legalVersion: LEGAL_POLICY_VERSION,
        ...(regPowToken ? { powToken: regPowToken } : {}),
        elapsedMs: Date.now() - openedAtRef.current,
      })
      regPowRef.current?.reset()
      if (res.pending === 'verification') {
        const suffix = res.uid ? uidCopy.pendingUidSuffix(res.uid) : ''
        setNotice(`${t.pendingVerificationNotice}${suffix}`)
        setCanResendEmail(true)
        return
      }
      if (res.pending === 'approval') {
        const suffix = res.uid ? uidCopy.pendingUidSuffix(res.uid) : ''
        setNotice(`${t.pendingApprovalNotice}${suffix}`)
        return
      }
      if (res.authenticated) {
        const assignedUid = res.user?.uid ?? res.uid
        toast.success(assignedUid ? uidCopy.registeredUidToast(assignedUid) : t.submitRegister, 4500)
        onSuccess()
      }
    } catch (err) {
      regPowRef.current?.reset()
      const apiErr = err as ApiError
      const errCode = apiErr.code || apiErr.message
      toast.error(
        SPECIFIC_INVITE_ERRORS.has(errCode)
          ? mapInviteStatusText(errCode, invT)
          : mapAuthError(errCode, t.errors, language),
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault()
    setNotice('')
    if (powRequiredForgot && forgotPowToken === null) {
      toast.warning(getPowUiCopy(language).toastRequired, undefined, 'pow-req')
      setForgotPowHighlight(true)
      window.setTimeout(() => setForgotPowHighlight(false), 900)
      return
    }
    setSubmitting(true)
    try {
      await requestPasswordReset(email.trim() || identifier.trim(), forgotPowToken || undefined)
      forgotPowRef.current?.reset()
      toast.success(t.forgotSent, 4200)
      setNotice(t.forgotSent)
    } catch (err) {
      forgotPowRef.current?.reset()
      const apiErr = err as ApiError
      const errCode = apiErr.code || apiErr.message
      toast.error(
        SPECIFIC_INVITE_ERRORS.has(errCode)
          ? mapInviteStatusText(errCode, invT)
          : mapAuthError(errCode, t.errors, language),
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleResend = async () => {
    const targetEmail = (email || (identifier.includes('@') ? identifier : '')).trim()
    if (!targetEmail) {
      toast.error(t.emailLabel)
      return
    }
    setSubmitting(true)
    try {
      await resendVerificationEmail(targetEmail)
      toast.success(t.resendSent, 4200)
    } catch (err) {
      const apiErr = err as ApiError
      const errCode = apiErr.code || apiErr.message
      toast.error(
        SPECIFIC_INVITE_ERRORS.has(errCode)
          ? mapInviteStatusText(errCode, invT)
          : mapAuthError(errCode, t.errors),
      )
    } finally {
      setSubmitting(false)
    }
  }

  const title =
    mode === 'login' ? t.loginTitle : mode === 'register' ? t.registerTitle : t.forgotTitle
  const subtitle =
    mode === 'login' ? ui.loginFormSub : mode === 'register' ? ui.registerFormSub : ui.forgotFormSub

  return (
    <dialog
      ref={dialogRef}
      className="auth-dialog auth-modal"
      aria-labelledby="auth-modal-title"
      onClick={e => {
        if (e.target === dialogRef.current) onClose()
      }}
    >
      <div className="auth-modal-head">
        <div className="auth-modal-brand-row">
          <span className="auth-modal-brand">
            <BrandMark size={20} />
            <span>{brandName}</span>
            <em>IDENTITY</em>
          </span>
          <button
            type="button"
            className="auth-dialog-close"
            onClick={onClose}
            aria-label={ui.closeLabel}
            data-sw-tip={ui.closeLabel}
          >
            <CloseIcon size={14} />
          </button>
        </div>
        <h2 id="auth-modal-title" className="auth-modal-title">
          {title}
        </h2>
        <p className="auth-modal-sub">{subtitle}</p>
      </div>

      {mode !== 'forgot' ? (
        <div className="auth-mode-switch is-modal" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-mode-tab${mode === 'login' ? ' is-active' : ''}`}
            onClick={() => switchMode('login')}
          >
            <span className="auth-mode-idx">01</span>
            <span>{ui.tabLogin}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`auth-mode-tab${mode === 'register' ? ' is-active' : ''}`}
            onClick={() => switchMode('register')}
          >
            <span className="auth-mode-idx">02</span>
            <span>{ui.tabRegister}</span>
          </button>
        </div>
      ) : (
        <div className="auth-subflow-bar is-modal">
          <button
            type="button"
            className="auth-subflow-back"
            onClick={() => switchMode('login')}
          >
            <ArrowLeftIcon size={12} />
            <span>{t.backToLogin}</span>
          </button>
          <span className="auth-subflow-code">RECOVERY // KEY</span>
        </div>
      )}

      <div className="auth-modal-body">
        {notice && (
          <div className="auth-status-card is-ok" role="status">
            <CheckIcon size={15} />
            <span>{notice}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="auth-form-stack">
            <div className="auth-field">
              <label className="auth-label" htmlFor="auth-login-id">
                {t.identifierLabel}
              </label>
              <input
                id="auth-login-id"
                className="auth-input auth-gate-input"
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                placeholder={t.identifierPlaceholder}
              />
            </div>

            <div className="auth-field">
              <div className="auth-label-row">
                <label className="auth-label" htmlFor="auth-login-pw">
                  {t.passwordLabel}
                </label>
                <button
                  type="button"
                  className="auth-inline-action"
                  onClick={() => switchMode('forgot')}
                >
                  {t.forgotPassword}
                </button>
              </div>
              <AuthPasswordInput
                id="auth-login-pw"
                value={password}
                onChange={setPassword}
                autoComplete="current-password"
                language={language}
              />
            </div>

            {needsTotp && (
              <AuthTotpBox
                id="auth-login-totp"
                value={totpCode}
                onChange={setTotpCode}
                label={t.totpLabel}
                language={language}
              />
            )}

            {canResendEmail && (
              <div className="auth-resend-box">
                {!identifier.includes('@') && (
                  <input
                    className="auth-input auth-gate-input"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder={t.emailLabel}
                  />
                )}
                <button
                  type="button"
                  className="auth-btn auth-resend-btn"
                  disabled={submitting}
                  onClick={handleResend}
                >
                  {t.resendVerify}
                </button>
              </div>
            )}

            <button type="submit" className="auth-submit-btn" disabled={submitting || passkeyBusy}>
              <span>{submitting ? ui.submitting : t.submitLogin}</span>
              <ArrowRightIcon size={14} className="auth-submit-arrow" />
            </button>
            {passkeySupported && (
              <button
                type="button"
                className="auth-btn auth-passkey-login-btn"
                disabled={submitting || passkeyBusy}
                onClick={() => void handlePasskeyLogin()}
              >
                <span>{passkeyBusy ? passkeyCopy.loggingInBtn : passkeyCopy.loginWithPasskeyBtn}</span>
              </button>
            )}
            {oauthConfig && (
              <OAuthButtons language={language} oauth={oauthConfig} disabled={submitting || passkeyBusy} />
            )}
            <AuthLegalFootnote language={language} />
          </form>
        )}

        {mode === 'register' &&
          (isClosed ? (
            <div className="auth-status-card is-muted">
              <AlertTriangleIcon size={15} />
              <span>{t.closedNotice}</span>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="auth-form-stack">
              <AuthInviteBanner
                language={language}
                checkingInvite={checkingInvite}
                invitePreview={invitePreview}
                inviteCode={inviteCode}
                requiresInvite={requiresInvite}
                allowsApproval={allowsApproval}
                allowsAnyInvite={allowsAnyInvite}
                allowsMemberInvite={allowsMemberInvite}
                avatarSize={34}
              />

              <div className="auth-field-grid">
                <div className="auth-field">
                  <label className="auth-label" htmlFor="auth-reg-user">
                    {t.usernameLabel}
                  </label>
                  <input
                    id="auth-reg-user"
                    className="auth-input auth-gate-input"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="alice_dev"
                  />
                  <span className="auth-hint auth-hint-inline">{t.usernameHint}</span>
                </div>

                <div className="auth-field">
                  <label className="auth-label" htmlFor="auth-reg-name">
                    {t.displayNameLabel}
                  </label>
                  <input
                    id="auth-reg-name"
                    className="auth-input auth-gate-input"
                    type="text"
                    autoComplete="nickname"
                    value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    placeholder={ui.optionalSuffix.trim().replace(/^[（(]|[）)]$/g, '').trim()}
                  />
                </div>
              </div>

              <div className="auth-field">
                <label className="auth-label" htmlFor="auth-reg-email">
                  {t.emailLabel}
                </label>
                <input
                  id="auth-reg-email"
                  className="auth-input auth-gate-input"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>

              <div className="auth-field">
                <label className="auth-label" htmlFor="auth-reg-pw">
                  {t.passwordLabel}
                </label>
                <AuthPasswordInput
                  id="auth-reg-pw"
                  value={password}
                  onChange={setPassword}
                  autoComplete="new-password"
                  minLength={8}
                  placeholder={ui.pwPlaceholder}
                  showStrength
                  language={language}
                />
              </div>

              {allowsAnyInvite && (
                <div className="auth-field">
                  <label className="auth-label" htmlFor="auth-reg-invite">
                    {t.inviteCodeLabel}
                    {!requiresInvite && ui.optionalSuffix}
                  </label>
                  <input
                    id="auth-reg-invite"
                    className="auth-input auth-gate-input"
                    type="text"
                    required={requiresInvite}
                    value={inviteCode}
                    onChange={e => setInviteCode(e.target.value)}
                    placeholder={allowsMemberInvite ? 'INV-... / REG-...' : 'REG-...'}
                  />
                </div>
              )}

              {canResendEmail && (
                <div className="auth-resend-box">
                  <button
                    type="button"
                    className="auth-btn auth-resend-btn"
                    disabled={submitting}
                    onClick={handleResend}
                  >
                    {t.resendVerify}
                  </button>
                </div>
              )}

              <AuthLegalConsent
                id="modal-reg-legal"
                language={language}
                checked={acceptedLegal}
                highlighted={consentHighlight}
                inputRef={consentInputRef}
                onChange={setAcceptedLegal}
              />

              {powRequiredRegister && (
                <SwissPowCaptcha
                  ref={regPowRef}
                  scope="register"
                  lang={language}
                  compact
                  disabled={submitting}
                  highlighted={regPowHighlight}
                  onTokenChange={setRegPowToken}
                />
              )}

              <button
                type="submit"
                className="auth-submit-btn"
                disabled={
                  submitting ||
                  (inviteCode.trim().length > 0 && invitePreview !== null && !invitePreview.valid)
                }
              >
                <span>{submitting ? ui.submitting : t.submitRegister}</span>
                <ArrowRightIcon size={14} className="auth-submit-arrow" />
              </button>
              {oauthConfig && oauthConfig.allowAutoRegister && (
                <OAuthButtons
                  language={language}
                  oauth={oauthConfig}
                  inviteCode={inviteCode}
                  disabled={submitting}
                />
              )}
            </form>
          ))}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="auth-form-stack">
            <div className="auth-field">
              <label className="auth-label" htmlFor="auth-forgot-email">
                {t.emailLabel}
              </label>
              <input
                id="auth-forgot-email"
                className="auth-input auth-gate-input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
            </div>
            {powRequiredForgot && (
              <SwissPowCaptcha
                ref={forgotPowRef}
                scope="forgot_password"
                lang={language}
                compact
                disabled={submitting}
                highlighted={forgotPowHighlight}
                onTokenChange={setForgotPowToken}
              />
            )}
            <button type="submit" className="auth-submit-btn" disabled={submitting}>
              <span>{submitting ? ui.submitting : t.submitForgot}</span>
              <ArrowRightIcon size={14} className="auth-submit-arrow" />
            </button>
          </form>
        )}
      </div>
    </dialog>
  )
}
