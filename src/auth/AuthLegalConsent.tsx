import type { RefObject } from 'react'
import { CheckIcon } from '../components/SwissIcons'
import { LEGAL_UI_I18N } from '../legal/legalUiI18n'
import type { Language } from '../utils/languages'

interface AuthLegalConsentProps {
  id: string
  language: Language
  checked: boolean
  highlighted?: boolean
  inputRef?: RefObject<HTMLInputElement>
  onChange: (next: boolean) => void
}

/**
 * Mandatory registration consent checkbox shared by AuthPage (/register, /i/:code)
 * and AuthModal. Opens policy pages in a new tab so half-filled registration forms
 * are never lost and nested <dialog> focus traps never occur.
 */
export function AuthLegalConsent({
  id,
  language,
  checked,
  highlighted = false,
  inputRef,
  onChange,
}: AuthLegalConsentProps) {
  const ui = LEGAL_UI_I18N[language] || LEGAL_UI_I18N.en
  const isCjkQuote = language === 'zh' || language === 'zh-TW'
  const wrap = (label: string) => (isCjkQuote ? `《${label}》` : label)

  return (
    <div className={`auth-consent-box${checked ? ' is-checked' : ''}${highlighted ? ' is-highlight' : ''}`}>
      <label className="auth-consent-label" htmlFor={id}>
        <span className="auth-consent-control">
          <input
            ref={inputRef}
            id={id}
            type="checkbox"
            className="auth-consent-input"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
          />
          <span className="auth-consent-tick" aria-hidden="true">
            {checked && <CheckIcon size={11} strokeWidth={2.2} />}
          </span>
        </span>
        <span className="auth-consent-text">
          {ui.consentPrefix}
          <a
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="auth-consent-link"
            onClick={(e) => e.stopPropagation()}
          >
            {wrap(ui.docs.terms)}
          </a>
          {ui.consentSep}
          <a
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="auth-consent-link"
            onClick={(e) => e.stopPropagation()}
          >
            {wrap(ui.docs.privacy)}
          </a>
          {ui.consentAnd}
          <a
            href="/rules"
            target="_blank"
            rel="noopener noreferrer"
            className="auth-consent-link"
            onClick={(e) => e.stopPropagation()}
          >
            {wrap(ui.docs.rules)}
          </a>
          {ui.consentSuffix}
        </span>
      </label>
    </div>
  )
}

/**
 * Quiet legal links footnote for login forms (non-blocking transparency).
 */
export function AuthLegalFootnote({ language }: { language: Language }) {
  const ui = LEGAL_UI_I18N[language] || LEGAL_UI_I18N.en
  return (
    <p className="auth-legal-footnote">
      <span>{ui.loginLegalHint}</span>
      <a href="/terms" target="_blank" rel="noopener noreferrer">
        {ui.docs.terms}
      </a>
      <span className="auth-legal-dot" aria-hidden="true">
        ·
      </span>
      <a href="/privacy" target="_blank" rel="noopener noreferrer">
        {ui.docs.privacy}
      </a>
      <span className="auth-legal-dot" aria-hidden="true">
        ·
      </span>
      <a href="/rules" target="_blank" rel="noopener noreferrer">
        {ui.docs.rules}
      </a>
    </p>
  )
}
