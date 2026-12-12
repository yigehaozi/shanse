import { useCallback, useEffect, useState } from 'react'
import { SwissConfirmDialog } from '../components/SwissDialogs'
import { GitHubMarkIcon, GoogleMarkIcon, LinkChainIcon } from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { ApiError } from '../guestbook/shared'
import { getCirclesI18n } from '../utils/i18n-circles'
import { getLocaleTag, type Language } from '../utils/languages'
import {
  buildOAuthStartUrl,
  fetchOAuthAccounts,
  unbindOAuthAccount,
  type OAuthLinkedAccount,
  type PublicOAuthConfig,
} from './authApi'
import {
  formatOAuthProviderName,
  getOAuthUiCopy,
  mapOAuthError,
  type OAuthProviderKey,
} from './oauthI18n'

export function AccountOAuthPanel({
  language,
  oauthConfig,
  initialAccounts,
  onChanged,
}: {
  language: Language
  oauthConfig: PublicOAuthConfig
  initialAccounts?: OAuthLinkedAccount[]
  onChanged?: () => void
}) {
  const copy = getOAuthUiCopy(language)
  const cancelLabel = getCirclesI18n(language).composer.cancel
  const locale = getLocaleTag(language)
  const [accounts, setAccounts] = useState<OAuthLinkedAccount[]>(() => initialAccounts ?? [])
  const [confirmUnbind, setConfirmUnbind] = useState<OAuthProviderKey | null>(null)
  const [busy, setBusy] = useState(false)

  const reload = useCallback((signal?: AbortSignal) => {
    void fetchOAuthAccounts(signal)
      .then((res) => {
        if (!signal?.aborted) setAccounts(res.accounts || [])
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const ac = new AbortController()
    reload(ac.signal)
    return () => ac.abort()
  }, [reload])

  const byProvider = new Map<OAuthProviderKey, OAuthLinkedAccount>()
  for (const acc of accounts) {
    byProvider.set(acc.provider, acc)
  }

  // Hide panel completely if admin disabled both providers AND user has zero linked accounts
  if (!oauthConfig.github && !oauthConfig.google && accounts.length === 0) {
    return null
  }

  const fmtDate = (iso: string | null) => {
    if (!iso) return ''
    try {
      return new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(iso))
    } catch {
      return iso.slice(0, 10)
    }
  }

  const handleConfirmUnbind = async () => {
    if (!confirmUnbind) return
    setBusy(true)
    try {
      await unbindOAuthAccount(confirmUnbind)
      const label = formatOAuthProviderName(confirmUnbind)
      setAccounts((prev) => prev.filter((item) => item.provider !== confirmUnbind))
      setConfirmUnbind(null)
      toast.success(copy.unbindSuccess(label))
      onChanged?.()
    } catch (err) {
      const code = (err as ApiError)?.code || (err as ApiError)?.message || 'oauth_exchange_failed'
      toast.error(mapOAuthError(code, language))
    } finally {
      setBusy(false)
    }
  }

  const providers: OAuthProviderKey[] = ['github', 'google']

  return (
    <section id="acc-sec-oauth" className="acc-card">
      <div className="acc-card-head">
        <div className="acc-card-head-main">
          <span className="acc-card-ico" aria-hidden="true">
            <LinkChainIcon size={14} />
          </span>
          <div className="acc-card-head-text">
            <h3>{copy.securityCardTitle}</h3>
            <p className="acc-card-desc">{copy.securityCardDesc}</p>
          </div>
        </div>
        <span className={`acc-status-pill${accounts.length > 0 ? ' is-ok' : ' is-muted'}`}>
          <i className="acc-status-dot" aria-hidden="true" />
          <span>{accounts.length} / 2</span>
        </span>
      </div>

      <div className="acc-oauth-list">
        {providers.map((provider) => {
          const linked = byProvider.get(provider)
          const enabled = provider === 'github' ? oauthConfig.github : oauthConfig.google
          const name = formatOAuthProviderName(provider)
          if (!enabled && !linked) return null

          const metaParts: string[] = []
          if (linked?.providerUsername) {
            metaParts.push(provider === 'github' ? `@${linked.providerUsername}` : linked.providerUsername)
          }
          if (linked?.providerEmail && linked.providerEmail !== linked.providerUsername) {
            metaParts.push(linked.providerEmail)
          }
          if (linked?.lastUsedAt) {
            metaParts.push(copy.lastUsed(fmtDate(linked.lastUsedAt)))
          }

          return (
            <div key={provider} className="acc-oauth-row">
              <div className="acc-oauth-row-left">
                <span className="acc-oauth-ico" aria-hidden="true">
                  {provider === 'github' ? (
                    <GitHubMarkIcon size={16} />
                  ) : (
                    <GoogleMarkIcon size={16} />
                  )}
                </span>
                <div className="acc-oauth-row-copy">
                  <div className="acc-oauth-row-title">
                    <strong>{name}</strong>
                    <span className={`acc-status-pill${linked ? ' is-ok' : ' is-muted'}`}>
                      <i className="acc-status-dot" aria-hidden="true" />
                      <span>{linked ? copy.boundTag : copy.unboundTag}</span>
                    </span>
                  </div>
                  <div className="acc-oauth-row-sub">
                    {linked
                      ? metaParts.join(' · ')
                      : enabled
                        ? copy.securityCardDesc
                        : copy.notEnabledHint}
                  </div>
                </div>
              </div>

              <div className="acc-list-row-actions">
                {linked ? (
                  <button
                    type="button"
                    className="auth-btn is-sm is-danger"
                    disabled={busy}
                    onClick={() => setConfirmUnbind(provider)}
                  >
                    {copy.unbindBtn}
                  </button>
                ) : enabled ? (
                  <a
                    href={buildOAuthStartUrl(provider, {
                      intent: 'bind',
                      returnTo: '/me?tab=security',
                    })}
                    className="auth-btn is-sm is-primary"
                  >
                    {copy.bindBtn}
                  </a>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>

      <SwissConfirmDialog
        open={Boolean(confirmUnbind)}
        title={confirmUnbind ? copy.unbindConfirmTitle(formatOAuthProviderName(confirmUnbind)) : ''}
        message={confirmUnbind ? copy.unbindConfirmMsg(formatOAuthProviderName(confirmUnbind)) : ''}
        confirmLabel={copy.unbindBtn}
        cancelLabel={cancelLabel}
        danger
        busy={busy}
        onConfirm={() => void handleConfirmUnbind()}
        onClose={() => setConfirmUnbind(null)}
      />
    </section>
  )
}
