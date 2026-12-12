import { GitHubMarkIcon, GoogleMarkIcon } from '../components/SwissIcons'
import type { Language } from '../utils/languages'
import { buildOAuthStartUrl, type PublicOAuthConfig } from './authApi'
import { getOAuthUiCopy } from './oauthI18n'

export function OAuthButtons({
  language,
  oauth,
  inviteCode = '',
  returnTo = '',
  disabled = false,
}: {
  language: Language
  oauth: PublicOAuthConfig
  inviteCode?: string
  returnTo?: string
  disabled?: boolean
}) {
  if (!oauth.github && !oauth.google) return null
  const copy = getOAuthUiCopy(language)
  const both = oauth.github && oauth.google
  const safeReturnTo =
    returnTo ||
    (typeof window !== 'undefined' &&
    !window.location.pathname.startsWith('/login') &&
    !window.location.pathname.startsWith('/register') &&
    !window.location.pathname.startsWith('/i/')
      ? `${window.location.pathname}${window.location.search}`
      : '/')

  return (
    <div className="auth-oauth-block">
      <div className="auth-oauth-divider">
        <span>{copy.dividerOr}</span>
      </div>
      <div className={`auth-oauth-row${both ? ' is-dual' : ' is-single'}`}>
        {oauth.github && (
          <a
            href={
              disabled
                ? undefined
                : buildOAuthStartUrl('github', {
                    intent: 'login',
                    inviteCode,
                    returnTo: safeReturnTo,
                  })
            }
            aria-disabled={disabled}
            className={`auth-btn auth-oauth-btn${disabled ? ' is-disabled' : ''}`}
          >
            <GitHubMarkIcon size={15} />
            <span>{copy.continueGithub}</span>
          </a>
        )}
        {oauth.google && (
          <a
            href={
              disabled
                ? undefined
                : buildOAuthStartUrl('google', {
                    intent: 'login',
                    inviteCode,
                    returnTo: safeReturnTo,
                  })
            }
            aria-disabled={disabled}
            className={`auth-btn auth-oauth-btn${disabled ? ' is-disabled' : ''}`}
          >
            <GoogleMarkIcon size={15} />
            <span>{copy.continueGoogle}</span>
          </a>
        )}
      </div>
    </div>
  )
}
