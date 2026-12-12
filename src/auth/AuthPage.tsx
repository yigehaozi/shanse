import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BrandMark } from '../components/BrandLogo'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CirclesQuadIcon,
  GitHubMarkIcon,
  GoogleMarkIcon,
  HashIdIcon,
  LinkChainIcon,
  NavShieldIcon,
  ShanshiCoinIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { getPasskeyUiCopy } from '../utils/i18n-passkeys'
import { isPasskeySupported, loginWithPasskey } from './passkeyClient'
import { SwissPowCaptcha, type SwissPowCaptchaHandle } from '../components/SwissPowCaptcha'
import { isPowScopeRequired } from '../components/powSolver'
import { getPowUiCopy } from '../components/powUiI18n'
import { ApiError, GuestbookAvatar } from '../guestbook/shared'
import { Link, navigate } from '../router'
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
  completeOAuthRegistration,
  confirmEmailChange,
  confirmPasswordReset,
  fetchInvitePreview,
  fetchOAuthPending,
  loginMember,
  registerMember,
  requestPasswordReset,
  resendVerificationEmail,
  verifyMemberEmail,
  type InvitePreviewResponse,
  type OAuthPendingResponse,
} from './authApi'
import { LEGAL_POLICY_VERSION } from '../legal/legalTypes'
import { LEGAL_UI_I18N } from '../legal/legalUiI18n'
import { useAuth } from './AuthContext'
import { AuthInviteBanner, AuthPasswordInput, AuthTotpBox } from './AuthFormParts'
import { AuthLegalConsent, AuthLegalFootnote } from './AuthLegalConsent'
import { OAuthButtons } from './OAuthButtons'
import { formatOAuthProviderName, getOAuthUiCopy, mapOAuthError } from './oauthI18n'
import { getAuthGateUiCopy } from './authUiI18n'
import './auth.css'

export type AuthPageKind =
  | 'login'
  | 'register'
  | 'verify-email'
  | 'reset-password'
  | 'oauth-complete'

const SPECIFIC_INVITE_ERRORS = new Set([
  'invite_admin_only',
  'inviter_unavailable',
  'invite_quota_exceeded',
  'invite_active_limit',
  'member_invites_disabled',
])

export function AuthPage({
  kind,
  language,
  search = '',
  initialInviteCode = '',
}: {
  kind: AuthPageKind
  language: Language
  search?: string
  initialInviteCode?: string
}) {
  const dict = getCirclesI18n(language)
  const t = dict.auth
  const ui = getAuthGateUiCopy(language)
  const legalUi = LEGAL_UI_I18N[language] || LEGAL_UI_I18N.en
  const invT = getMemberInviteI18n(language)
  const uidCopy = UID_UI_I18N[language] || UID_UI_I18N.en
  const oauthCopy = getOAuthUiCopy(language)
  const brandName = getBrandDisplayName(undefined, language)
  const { user, registrationModes, powCaptcha, oauthConfig, refreshSession } = useAuth()
  const mountedAtRef = useRef(Date.now())
  const consentInputRef = useRef<HTMLInputElement | null>(null)
  const regPowRef = useRef<SwissPowCaptchaHandle | null>(null)
  const forgotPowRef = useRef<SwissPowCaptchaHandle | null>(null)

  const qs = new URLSearchParams(search)
  const token = qs.get('token') || ''
  const emailChangeToken = qs.get('email_change_token') || ''
  const nextParam = qs.get('next') || ''
  const nextUrl = nextParam || '/forum'
  const queryInviteCode = (initialInviteCode || qs.get('invite') || '').trim()
  const preservedNextQs = nextParam ? `?next=${encodeURIComponent(nextParam)}` : ''

  const [identifier, setIdentifier] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState(queryInviteCode)
  const [invitePreview, setInvitePreview] = useState<InvitePreviewResponse | null>(null)
  const [checkingInvite, setCheckingInvite] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [needsTotp, setNeedsTotp] = useState(false)
  const [canResend, setCanResend] = useState(false)
  const [forgotMode, setForgotMode] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [verifyError, setVerifyError] = useState('')
  const [notice, setNotice] = useState('')
  const [acceptedLegal, setAcceptedLegal] = useState(false)
  const [consentHighlight, setConsentHighlight] = useState(false)
  const [regPowToken, setRegPowToken] = useState<string | null>(null)
  const [regPowHighlight, setRegPowHighlight] = useState(false)
  const [forgotPowToken, setForgotPowToken] = useState<string | null>(null)
  const [forgotPowHighlight, setForgotPowHighlight] = useState(false)
  const [oauthPending, setOAuthPending] = useState<OAuthPendingResponse | null>(null)
  const [oauthPendingLoading, setOAuthPendingLoading] = useState(false)
  const [oauthPendingExpired, setOAuthPendingExpired] = useState(false)
  const [useProviderAvatar, setUseProviderAvatar] = useState(true)

  const powRequiredRegister = isPowScopeRequired(powCaptcha, 'register', false)
  const powRequiredForgot = isPowScopeRequired(powCaptcha, 'forgot_password', false)

  const isClosed = registrationModes.length === 0
  const allowsOpen = registrationModes.includes('open')
  const allowsApproval = !allowsOpen && registrationModes.includes('approval')
  const allowsAdminInvite = registrationModes.includes('invite_only')
  const allowsMemberInvite = registrationModes.includes('member_invite')
  const allowsCodeless = allowsOpen || allowsApproval
  const allowsAnyInvite = allowsAdminInvite || allowsMemberInvite
  const requiresInvite = !isClosed && !allowsCodeless && allowsAnyInvite
  const isSignedInInviteVisit = Boolean(user && kind === 'register' && queryInviteCode)

  const regStatusLabel = isClosed
    ? ui.modeClosed
    : allowsOpen
      ? ui.modeOpen
      : requiresInvite
        ? ui.modeInvite
        : ui.modeApproval
  const regStatusTone = isClosed
    ? 'is-closed'
    : allowsOpen
      ? 'is-open'
      : 'is-guarded'

  useEffect(() => {
    setForgotMode(false)
    setNotice('')
    setVerifyError('')
    setNeedsTotp(false)
    setCanResend(false)
  }, [kind])

  useEffect(() => {
    if (queryInviteCode) {
      setInviteCode(queryInviteCode)
    }
  }, [queryInviteCode])

  const heading =
    kind === 'login'
      ? forgotMode
        ? t.forgotTitle
        : t.loginTitle
      : kind === 'register'
        ? t.registerTitle
        : kind === 'verify-email'
          ? t.verifyEmailTitle
          : kind === 'oauth-complete'
            ? oauthCopy.completeTitle
            : t.resetTitle

  useEffect(() => {
    document.title = `${heading} · ${brandName}`
  }, [heading, brandName])

  // Live preview of invite code / short link on registration & oauth-complete pages
  useEffect(() => {
    if ((kind !== 'register' && kind !== 'oauth-complete') || user || isClosed) {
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
    const delay = clean === queryInviteCode ? 0 : 320
    setCheckingInvite(true)
    const timer = window.setTimeout(() => {
      fetchInvitePreview(clean, controller.signal)
        .then(res => {
          if (!controller.signal.aborted) {
            setInvitePreview(res)
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setInvitePreview(null)
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setCheckingInvite(false)
          }
        })
    }, delay)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [kind, user, isClosed, inviteCode, queryInviteCode])

  // Auto-verify email token on /verify-email
  useEffect(() => {
    if (kind !== 'verify-email') return
    if (!token && !emailChangeToken) return
    let active = true
    setSubmitting(true)
    const run = emailChangeToken
      ? confirmEmailChange(emailChangeToken)
      : verifyMemberEmail(token)
    run
      .then(() => {
        if (!active) return
        setNotice(t.verifySuccess)
        void refreshSession()
      })
      .catch(err => {
        if (!active) return
        const apiErr = err as ApiError
        setVerifyError(mapAuthError(apiErr.code || apiErr.message, t.errors))
      })
      .finally(() => {
        if (active) setSubmitting(false)
      })
    return () => {
      active = false
    }
  }, [kind, token, emailChangeToken, t.verifySuccess, t.errors, refreshSession])

  // Load pending OAuth registration ticket on /oauth/complete
  useEffect(() => {
    if (kind !== 'oauth-complete') return
    const ac = new AbortController()
    setOAuthPendingLoading(true)
    setOAuthPendingExpired(false)
    fetchOAuthPending(ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return
        setOAuthPending(res)
        setUsername(res.pending.suggestedUsername || '')
        setDisplayName(res.pending.displayName || '')
        if (res.pending.inviteCode) setInviteCode(res.pending.inviteCode)
        setUseProviderAvatar(Boolean(res.syncAvatarDefault && res.pending.avatarUrl))
      })
      .catch(() => {
        if (!ac.signal.aborted) {
          setOAuthPending(null)
          setOAuthPendingExpired(true)
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setOAuthPendingLoading(false)
      })
    return () => ac.abort()
  }, [kind])

  useEffect(() => {
    if (user && (kind === 'login' || (kind === 'register' && !queryInviteCode))) {
      navigate(nextUrl.startsWith('/') ? nextUrl : '/forum', { replace: true })
    }
  }, [user, kind, nextUrl, queryInviteCode])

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
        await refreshSession()
        navigate(nextUrl.startsWith('/') ? nextUrl : '/forum', { replace: true })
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
    setCanResend(false)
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
        await refreshSession()
        navigate(nextUrl.startsWith('/') ? nextUrl : '/forum', { replace: true })
      }
    } catch (err) {
      const apiErr = err as ApiError & { extra?: { canResend?: boolean } }
      if (apiErr.message === 'email_not_verified' && apiErr.extra?.canResend) setCanResend(true)
      toast.error(mapAuthError(apiErr.code || apiErr.message, t.errors))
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
        elapsedMs: Date.now() - mountedAtRef.current,
      })
      regPowRef.current?.reset()
      if (res.pending === 'verification') {
        const suffix = res.uid ? uidCopy.pendingUidSuffix(res.uid) : ''
        setNotice(`${t.pendingVerificationNotice}${suffix}`)
        setCanResend(true)
        return
      }
      if (res.pending === 'approval') {
        const suffix = res.uid ? uidCopy.pendingUidSuffix(res.uid) : ''
        setNotice(`${t.pendingApprovalNotice}${suffix}`)
        return
      }
      if (res.authenticated) {
        const assignedUid = res.user?.uid ?? res.uid
        toast.success(assignedUid ? uidCopy.registeredUidToast(assignedUid) : t.submitLogin, 4500)
        await refreshSession()
        navigate(nextUrl.startsWith('/') ? nextUrl : '/forum', { replace: true })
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

  const handleReset = async (e: FormEvent) => {
    e.preventDefault()
    setNotice('')
    if (password.length < 8) {
      toast.error(t.errors.weakPassword)
      return
    }
    setSubmitting(true)
    try {
      await confirmPasswordReset(token, password)
      toast.success(t.resetSuccess, 4200)
      setNotice(t.resetSuccess)
      setPassword('')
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

  const handleCompleteOAuth = async (e: FormEvent) => {
    e.preventDefault()
    setNotice('')
    if (!acceptedLegal) {
      toast.warning(legalUi.consentRequiredToast, undefined, 'legal-req')
      setConsentHighlight(true)
      consentInputRef.current?.focus()
      window.setTimeout(() => setConsentHighlight(false), 900)
      return
    }
    setSubmitting(true)
    try {
      const res = await completeOAuthRegistration({
        username: username.trim(),
        displayName: displayName.trim() || undefined,
        inviteCode: inviteCode.trim() || undefined,
        acceptLegal: true,
        legalVersion: LEGAL_POLICY_VERSION,
        useProviderAvatar,
      })
      if (res.pending === 'approval') {
        const suffix = res.uid ? uidCopy.pendingUidSuffix(res.uid) : ''
        const msg = `${t.pendingApprovalNotice}${suffix}`
        setNotice(msg)
        toast.info(msg, 4500)
        return
      }
      if (res.authenticated) {
        const assignedUid = res.user?.uid ?? res.uid
        toast.success(assignedUid ? uidCopy.registeredUidToast(assignedUid) : t.submitRegister, 4500)
        await refreshSession()
        const dest = res.returnTo && res.returnTo.startsWith('/') ? res.returnTo : '/me'
        navigate(dest, { replace: true })
      }
    } catch (err) {
      const apiErr = err as ApiError
      const errCode = apiErr.code || apiErr.message
      if (errCode === 'oauth_pending_expired') {
        setOAuthPending(null)
        setOAuthPendingExpired(true)
      }
      toast.error(
        oauthCopy.errors[errCode]
          ? mapOAuthError(errCode, language)
          : SPECIFIC_INVITE_ERRORS.has(errCode)
            ? mapInviteStatusText(errCode, invT)
            : mapAuthError(errCode, t.errors, language),
      )
    } finally {
      setSubmitting(false)
    }
  }

  const posterHeadline =
    kind === 'register'
      ? ui.registerHeadline
      : kind === 'verify-email'
        ? ui.verifyHeadline
        : kind === 'oauth-complete'
          ? oauthCopy.completeHeadline
          : kind === 'reset-password' || forgotMode
            ? ui.recoveryHeadline
            : ui.loginHeadline

  const posterSub =
    kind === 'register'
      ? ui.registerSub
      : kind === 'verify-email'
        ? ui.verifySub
        : kind === 'oauth-complete'
          ? oauthCopy.completePosterSub
          : kind === 'reset-password' || forgotMode
            ? ui.recoverySub
            : ui.loginSub

  const formSub =
    kind === 'login'
      ? forgotMode
        ? ui.forgotFormSub
        : ui.loginFormSub
      : kind === 'register'
        ? ui.registerFormSub
        : kind === 'verify-email'
          ? ui.verifyFormSub
          : kind === 'oauth-complete'
            ? oauthCopy.completeSub
            : ui.resetFormSub

  const showPrimaryTabs = (kind === 'login' && !forgotMode) || kind === 'register'
  const previewHandle = username.trim()
    ? `@${username.trim().toLowerCase()}`
    : ui.passDefaultHandle
  const previewDisplayName = displayName.trim() || username.trim() || ui.passDefaultName

  return (
    <main id="main-content" className="auth-gate-page">
      <section className="auth-gate" aria-labelledby="auth-page-heading">
        {/* Left Swiss Architectural Identity Showcase */}
        <aside className="auth-gate-poster">
          <div className="auth-poster-top">
            <Link to="/" className="auth-poster-brand">
              <BrandMark size={24} />
              <span className="auth-poster-brand-name">{brandName}</span>
              <span className="auth-poster-brand-sep" aria-hidden="true">/</span>
              <span className="auth-poster-brand-domain">SHANSE</span>
            </Link>
            <span className={`auth-poster-status ${regStatusTone}`}>
              <i aria-hidden="true" />
              <span>{regStatusLabel}</span>
            </span>
          </div>

          <div className="auth-poster-center">
            <h2 className="auth-gate-headline">{posterHeadline}</h2>
            <p className="auth-gate-sub">{posterSub}</p>

            {kind === 'register' && !isClosed && !isSignedInInviteVisit ? (
              <div className="auth-pass-card" aria-hidden="true">
                <div className="auth-pass-head">
                  <span className="auth-pass-label">{ui.passLabel}</span>
                  <span className="auth-pass-uid">{ui.passPendingUid}</span>
                </div>
                <div className="auth-pass-body">
                  <div className="auth-pass-avatar">
                    <GuestbookAvatar seed={username.trim() || 'shanse-new-member'} size={42} />
                  </div>
                  <div className="auth-pass-id">
                    <strong className="auth-pass-name">{previewDisplayName}</strong>
                    <span className="auth-pass-handle">{previewHandle}</span>
                  </div>
                </div>
                <div className="auth-pass-foot">
                  <span className="auth-pass-chip">{ui.passRank}</span>
                  <span className="auth-pass-sec">
                    <NavShieldIcon size={11} />
                    <span>{ui.passProtected}</span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="auth-perk-list">
                <div className="auth-perk-item">
                  <span className="auth-perk-ico">
                    <HashIdIcon size={14} />
                  </span>
                  <div className="auth-perk-copy">
                    <strong>{ui.perkUidTitle}</strong>
                    <span>{ui.perkUidDesc}</span>
                  </div>
                </div>
                <div className="auth-perk-item">
                  <span className="auth-perk-ico">
                    <CirclesQuadIcon size={14} />
                  </span>
                  <div className="auth-perk-copy">
                    <strong>{ui.perkCircleTitle}</strong>
                    <span>{ui.perkCircleDesc}</span>
                  </div>
                </div>
                <div className="auth-perk-item">
                  <span className="auth-perk-ico">
                    <ShanshiCoinIcon size={14} />
                  </span>
                  <div className="auth-perk-copy">
                    <strong>{ui.perkEcoTitle}</strong>
                    <span>{ui.perkEcoDesc}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="auth-poster-foot">
            <span>{ui.posterFoot}</span>
          </div>
        </aside>

        {/* Right Precision Form Console */}
        <div className="auth-gate-form-pane">
          {showPrimaryTabs ? (
            <nav className="auth-mode-switch" aria-label={ui.gateEyebrow}>
              <Link
                to={`/login${preservedNextQs}`}
                className={`auth-mode-tab${kind === 'login' ? ' is-active' : ''}`}
                aria-current={kind === 'login' ? 'page' : undefined}
              >
                <span className="auth-mode-idx">01</span>
                <span>{ui.tabLogin}</span>
              </Link>
              <Link
                to={`/register${preservedNextQs}`}
                className={`auth-mode-tab${kind === 'register' ? ' is-active' : ''}`}
                aria-current={kind === 'register' ? 'page' : undefined}
              >
                <span className="auth-mode-idx">02</span>
                <span>{ui.tabRegister}</span>
              </Link>
            </nav>
          ) : (
            <div className="auth-subflow-bar">
              {kind === 'login' && forgotMode ? (
                <button
                  type="button"
                  className="auth-subflow-back"
                  onClick={() => {
                    setForgotMode(false)
                    setNotice('')
                  }}
                >
                  <ArrowLeftIcon size={12} />
                  <span>{t.backToLogin}</span>
                </button>
              ) : (
                <Link to="/login" className="auth-subflow-back">
                  <ArrowLeftIcon size={12} />
                  <span>{t.backToLogin}</span>
                </Link>
              )}
              <span className="auth-subflow-code">
                {kind === 'verify-email'
                  ? 'VERIFY // EMAIL'
                  : kind === 'oauth-complete'
                    ? 'OAUTH // PASS'
                    : 'RECOVERY // KEY'}
              </span>
            </div>
          )}

          <div className="auth-gate-body">
            <div className="auth-form-head">
              <h1 id="auth-page-heading">{heading}</h1>
              <p className="auth-form-sub">{formSub}</p>
            </div>

            {/* Persistent outcome cards only (verify failure / pending verification / pending approval) */}
            {kind === 'verify-email' && verifyError && (
              <div className="auth-status-card is-danger" role="alert">
                <AlertTriangleIcon size={15} />
                <span>{verifyError}</span>
              </div>
            )}

            {notice && (
              <div className="auth-status-card is-ok" role="status">
                <CheckIcon size={15} />
                <span>{notice}</span>
              </div>
            )}

            {kind === 'login' && !forgotMode && (
              <form onSubmit={handleLogin} className="auth-form-stack">
                <div className="auth-field">
                  <label className="auth-label" htmlFor="pg-login-id">
                    {t.identifierLabel}
                  </label>
                  <input
                    id="pg-login-id"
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
                    <label className="auth-label" htmlFor="pg-login-pw">
                      {t.passwordLabel}
                    </label>
                    <button
                      type="button"
                      className="auth-inline-action"
                      onClick={() => {
                        setForgotMode(true)
                        setNotice('')
                      }}
                    >
                      {t.forgotPassword}
                    </button>
                  </div>
                  <AuthPasswordInput
                    id="pg-login-pw"
                    value={password}
                    onChange={setPassword}
                    autoComplete="current-password"
                    language={language}
                  />
                </div>

                {needsTotp && (
                  <AuthTotpBox
                    id="pg-login-totp"
                    value={totpCode}
                    onChange={setTotpCode}
                    label={t.totpLabel}
                    language={language}
                  />
                )}

                {canResend && (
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
                      onClick={handleResend}
                      disabled={submitting}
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
                <OAuthButtons
                  language={language}
                  oauth={oauthConfig}
                  returnTo={nextParam}
                  disabled={submitting || passkeyBusy}
                />
                <AuthLegalFootnote language={language} />
              </form>
            )}

            {kind === 'login' && forgotMode && (
              <form onSubmit={handleForgot} className="auth-form-stack">
                <div className="auth-field">
                  <label className="auth-label" htmlFor="pg-forgot-email">
                    {t.emailLabel}
                  </label>
                  <input
                    id="pg-forgot-email"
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

            {kind === 'register' &&
              (isSignedInInviteVisit && user ? (
                <div className="auth-form-stack">
                  <div className="auth-invite-card is-muted">
                    <div className="auth-invite-eyebrow">
                      <LinkChainIcon size={12} />
                      <span>{invT.bannerEyebrow}</span>
                    </div>
                    <div className="auth-invite-title">
                      {invT.alreadySignedInTitle(user.displayName || user.username)}
                    </div>
                    <div className="auth-invite-sub">{invT.alreadySignedInSub}</div>
                  </div>
                  <div className="auth-dual-actions">
                    <Link to="/forum" className="auth-btn auth-gate-btn">
                      {invT.goCircles}
                    </Link>
                    <Link to="/me?tab=invites" className="auth-btn is-primary auth-gate-btn">
                      {invT.goMyInvites}
                    </Link>
                  </div>
                </div>
              ) : isClosed ? (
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
                    avatarSize={38}
                  />

                  <div className="auth-field-grid">
                    <div className="auth-field">
                      <label className="auth-label" htmlFor="pg-reg-user">
                        {t.usernameLabel}
                      </label>
                      <input
                        id="pg-reg-user"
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
                      <label className="auth-label" htmlFor="pg-reg-display">
                        {t.displayNameLabel}
                      </label>
                      <input
                        id="pg-reg-display"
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
                    <label className="auth-label" htmlFor="pg-reg-email">
                      {t.emailLabel}
                    </label>
                    <input
                      id="pg-reg-email"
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
                    <label className="auth-label" htmlFor="pg-reg-pw">
                      {t.passwordLabel}
                    </label>
                    <AuthPasswordInput
                      id="pg-reg-pw"
                      value={password}
                      onChange={setPassword}
                      autoComplete="new-password"
                      minLength={8}
                      placeholder={ui.pwPlaceholder}
                      showStrength
                      language={language}
                    />
                  </div>

                  {(allowsAnyInvite || Boolean(queryInviteCode)) && (
                    <div className="auth-field">
                      <label className="auth-label" htmlFor="pg-reg-inv">
                        {t.inviteCodeLabel}
                        {!requiresInvite && ui.optionalSuffix}
                      </label>
                      <input
                        id="pg-reg-inv"
                        className="auth-input auth-gate-input"
                        type="text"
                        required={requiresInvite}
                        value={inviteCode}
                        onChange={e => setInviteCode(e.target.value)}
                        placeholder={allowsMemberInvite ? 'INV-... / REG-...' : 'REG-...'}
                      />
                    </div>
                  )}

                  {canResend && (
                    <div className="auth-resend-box">
                      <button
                        type="button"
                        className="auth-btn auth-resend-btn"
                        onClick={handleResend}
                        disabled={submitting}
                      >
                        {t.resendVerify}
                      </button>
                    </div>
                  )}

                  <AuthLegalConsent
                    id="pg-reg-legal"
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
                  {oauthConfig.allowAutoRegister && (
                    <OAuthButtons
                      language={language}
                      oauth={oauthConfig}
                      inviteCode={inviteCode}
                      returnTo={nextParam}
                      disabled={submitting}
                    />
                  )}
                </form>
              ))}

            {kind === 'verify-email' && (
              <div className="auth-form-stack">
                <Link to="/login" className="auth-submit-btn">
                  <span>{t.submitLogin}</span>
                  <ArrowRightIcon size={14} className="auth-submit-arrow" />
                </Link>
              </div>
            )}

            {kind === 'oauth-complete' && (
              oauthPendingLoading ? (
                <div className="auth-status-card is-muted">
                  <span>{ui.submitting}</span>
                </div>
              ) : oauthPendingExpired || !oauthPending ? (
                <div className="auth-form-stack">
                  <div className="auth-status-card is-danger" role="alert">
                    <AlertTriangleIcon size={15} />
                    <span>{oauthCopy.pendingExpired}</span>
                  </div>
                  <Link to="/login" className="auth-submit-btn">
                    <span>{oauthCopy.backToSignIn}</span>
                    <ArrowRightIcon size={14} className="auth-submit-arrow" />
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleCompleteOAuth} className="auth-form-stack">
                  <div className="auth-oauth-profile-card">
                    <GuestbookAvatar
                      seed={oauthPending.pending.email || oauthPending.pending.suggestedUsername}
                      avatarUrl={useProviderAvatar ? oauthPending.pending.avatarUrl : ''}
                      size={44}
                    />
                    <div className="auth-oauth-profile-meta">
                      <div className="auth-oauth-profile-provider">
                        {oauthPending.pending.provider === 'github' ? (
                          <GitHubMarkIcon size={13} />
                        ) : (
                          <GoogleMarkIcon size={13} />
                        )}
                        <span>
                          {oauthCopy.verifiedBy(
                            formatOAuthProviderName(oauthPending.pending.provider),
                          )}
                        </span>
                      </div>
                      <strong className="auth-oauth-profile-email">
                        {oauthPending.pending.email}
                      </strong>
                    </div>
                  </div>

                  {(oauthPending.allowsAnyInvite || Boolean(inviteCode)) && (
                    <AuthInviteBanner
                      language={language}
                      checkingInvite={checkingInvite}
                      invitePreview={invitePreview}
                      inviteCode={inviteCode}
                      requiresInvite={oauthPending.requiresInvite}
                      allowsApproval={oauthPending.allowsApproval}
                      allowsAnyInvite={oauthPending.allowsAnyInvite}
                      allowsMemberInvite={oauthPending.registrationModes.includes('member_invite')}
                      avatarSize={36}
                    />
                  )}

                  <div className="auth-field-grid">
                    <div className="auth-field">
                      <label className="auth-label" htmlFor="pg-oauth-user">
                        {t.usernameLabel}
                      </label>
                      <input
                        id="pg-oauth-user"
                        className="auth-input auth-gate-input"
                        type="text"
                        autoComplete="username"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="alice_dev"
                      />
                      <span className="auth-hint auth-hint-inline">{t.usernameHint}</span>
                    </div>
                    <div className="auth-field">
                      <label className="auth-label" htmlFor="pg-oauth-display">
                        {t.displayNameLabel}
                      </label>
                      <input
                        id="pg-oauth-display"
                        className="auth-input auth-gate-input"
                        type="text"
                        autoComplete="nickname"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder={ui.optionalSuffix.trim().replace(/^[（(]|[）)]$/g, '').trim()}
                      />
                    </div>
                  </div>

                  {oauthPending.allowsAnyInvite && (
                    <div className="auth-field">
                      <label className="auth-label" htmlFor="pg-oauth-inv">
                        {t.inviteCodeLabel}
                        {!oauthPending.requiresInvite && ui.optionalSuffix}
                      </label>
                      <input
                        id="pg-oauth-inv"
                        className="auth-input auth-gate-input"
                        type="text"
                        required={oauthPending.requiresInvite}
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value)}
                        placeholder={
                          oauthPending.registrationModes.includes('member_invite')
                            ? 'INV-... / REG-...'
                            : 'REG-...'
                        }
                      />
                    </div>
                  )}

                  {oauthPending.pending.avatarUrl && (
                    <label className="auth-oauth-avatar-opt">
                      <input
                        type="checkbox"
                        checked={useProviderAvatar}
                        onChange={(e) => setUseProviderAvatar(e.target.checked)}
                      />
                      <span>{oauthCopy.useProviderAvatar}</span>
                    </label>
                  )}

                  <AuthLegalConsent
                    id="pg-oauth-legal"
                    language={language}
                    checked={acceptedLegal}
                    highlighted={consentHighlight}
                    inputRef={consentInputRef}
                    onChange={setAcceptedLegal}
                  />

                  <button
                    type="submit"
                    className="auth-submit-btn"
                    disabled={
                      submitting ||
                      (inviteCode.trim().length > 0 && invitePreview !== null && !invitePreview.valid)
                    }
                  >
                    <span>{submitting ? ui.submitting : oauthCopy.completeSubmit}</span>
                    <ArrowRightIcon size={14} className="auth-submit-arrow" />
                  </button>
                </form>
              )
            )}

            {kind === 'reset-password' && (
              <form onSubmit={handleReset} className="auth-form-stack">
                <div className="auth-field">
                  <label className="auth-label" htmlFor="pg-reset-pw">
                    {t.newPasswordLabel}
                  </label>
                  <AuthPasswordInput
                    id="pg-reset-pw"
                    value={password}
                    onChange={setPassword}
                    autoComplete="new-password"
                    minLength={8}
                    placeholder={ui.pwPlaceholder}
                    showStrength
                    language={language}
                  />
                </div>
                <button
                  type="submit"
                  className="auth-submit-btn"
                  disabled={submitting || !token}
                >
                  <span>{submitting ? ui.submitting : t.submitReset}</span>
                  <ArrowRightIcon size={14} className="auth-submit-arrow" />
                </button>
              </form>
            )}
          </div>

          <footer className="auth-gate-footer">
            <Link to="/forum" className="auth-foot-back">
              <ArrowLeftIcon size={12} />
              <span>{dict.nav.circles}</span>
            </Link>
            {kind === 'login' && !forgotMode && (
              <div className="auth-foot-switch">
                <span>{ui.noAccountPrompt}</span>
                <Link to={`/register${preservedNextQs}`} className="auth-foot-link">
                  {ui.tabRegister}
                </Link>
              </div>
            )}
            {kind === 'register' && (
              <div className="auth-foot-switch">
                <span>{ui.hasAccountPrompt}</span>
                <Link to={`/login${preservedNextQs}`} className="auth-foot-link">
                  {ui.tabLogin}
                </Link>
              </div>
            )}
          </footer>
        </div>
      </section>
    </main>
  )
}
