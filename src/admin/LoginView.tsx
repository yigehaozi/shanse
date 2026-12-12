import { useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { BrandLogo } from '../components/BrandLogo'
import { ArrowLeftIcon } from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import type { Language } from '../utils/languages'
import { adminApi, type AdminUser } from './adminApi'
import { getAdminStrings } from './adminI18n'

interface LoginViewProps {
  language: Language
  expiredNotice?: boolean
  onSuccess: (user: AdminUser) => void
}

export function LoginView({ language, expiredNotice = false, onSuccess }: LoginViewProps) {
  const s = getAdminStrings(language)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [totpRequired, setTotpRequired] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(expiredNotice ? s.shell.sessionExpired : null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await adminApi<{ authenticated: boolean; totpRequired?: boolean; user?: AdminUser }>(
        '/login',
        {
          method: 'POST',
          body: JSON.stringify({
            username: username.trim(),
            password,
            ...(totpRequired ? { totpCode: totpCode.trim() } : {}),
          }),
        },
      )
      if (res.totpRequired) {
        setTotpRequired(true)
        toast.info(s.login.totpPlaceholder)
        return
      }
      if (res.authenticated && res.user) {
        setPassword('')
        setTotpCode('')
        onSuccess(res.user)
      } else {
        toast.error(s.login.errCreds)
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'invalid_totp') toast.error(s.login.errTotp)
        else if (err.code === 'rate_limited') toast.error(s.login.errRate)
        else if (err.code === 'origin_denied') toast.error(s.login.errOrigin)
        else toast.error(s.login.errCreds)
      } else {
        toast.error(s.login.errNet)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ac-login-wrap">
      <section className="ac-login-card" aria-labelledby="ac-login-heading">
        <div className="ac-brand-row">
          <a className="ac-brand" href="/">
            <BrandLogo size={26} label="山色" />
          </a>
          <span className="ac-badge ac-badge-accent">RBAC</span>
        </div>

        <div>
          <h1 id="ac-login-heading" style={{ margin: '0 0 6px', fontSize: '1.45rem', fontWeight: 700 }}>
            {totpRequired ? s.login.title2fa : s.login.title}
          </h1>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
            {totpRequired ? s.login.sub2fa : s.login.sub}
          </p>
        </div>

        <form onSubmit={e => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!totpRequired ? (
            <>
              <div className="ac-field">
                <label htmlFor="ac-user">{s.login.username}</label>
                <input
                  id="ac-user"
                  className="ac-input"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                />
              </div>
              <div className="ac-field">
                <label htmlFor="ac-pass">{s.login.password}</label>
                <input
                  id="ac-pass"
                  className="ac-input"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </div>
            </>
          ) : (
            <div className="ac-field">
              <label htmlFor="ac-totp">{s.login.totpLabel}</label>
              <input
                id="ac-totp"
                className="ac-input"
                type="text"
                autoFocus
                required
                placeholder={s.login.totpPlaceholder}
                value={totpCode}
                onChange={e => setTotpCode(e.target.value)}
              />
            </div>
          )}

          {error && (
            <div className="ac-notice is-error" role="alert">
              {error}
            </div>
          )}

          <div className="ac-actions" style={{ justifyContent: 'space-between' }}>
            {totpRequired ? (
              <button
                type="button"
                className="ac-btn"
                onClick={() => {
                  setTotpRequired(false)
                  setTotpCode('')
                  setError(null)
                }}
              >
                <ArrowLeftIcon size={12} /> <span>{s.login.back}</span>
              </button>
            ) : (
              <a className="ac-btn" href="/">
                <ArrowLeftIcon size={12} /> <span>{s.login.backSite}</span>
              </a>
            )}
            <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
              {busy ? s.login.verifying : totpRequired ? s.login.submit2fa : s.login.submit}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
