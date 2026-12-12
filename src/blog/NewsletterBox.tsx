import { useState, type FormEvent } from 'react'
import { toast } from '../components/SwissToast'
import type { Language } from '../utils/constants'
import { NEWSLETTER_I18N } from '../utils/i18n-features'
import { ApiError } from '../guestbook/shared'
import { subscribeNewsletter } from './api'

interface NewsletterBoxProps {
  language: Language
  variant?: 'sidebar' | 'article' | 'compact'
}

export function NewsletterBox({ language, variant = 'sidebar' }: NewsletterBoxProps) {
  const copy = NEWSLETTER_I18N[language]
  const [emailInput, setEmailInput] = useState('')
  const [hp, setHp] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'pending' | 'already'>('idle')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const clean = emailInput.trim()
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      toast.error(copy.invalidEmail)
      return
    }
    setStatus('sending')
    try {
      const res = await subscribeNewsletter({ email: clean, hp })
      if (res.status === 'already_active') {
        setStatus('already')
        toast.info(copy.already, 3600)
      } else {
        setStatus('pending')
        setEmailInput('')
        toast.success(copy.pending, 4200)
      }
    } catch (err) {
      setStatus('idle')
      toast.error(err instanceof ApiError && err.status === 429 ? copy.rateLimited : copy.failed)
    }
  }

  return (
    <section className={`bl-newsletter-box is-${variant}`} aria-label={copy.title}>
      <div className="bl-newsletter-head">
        {variant === 'compact' ? (
          <div className="bl-newsletter-compact-row">
            <strong className="bl-newsletter-title">{copy.title}</strong>
            <span className="bl-newsletter-tag">{copy.tag}</span>
          </div>
        ) : (
          <strong className="bl-newsletter-title">{copy.title}</strong>
        )}
        <p className="bl-newsletter-desc">{copy.desc}</p>
      </div>

      {status === 'pending' || status === 'already' ? (
        <div className="bl-newsletter-feedback is-ok" role="status">
          <span className="bl-newsletter-dot" aria-hidden="true" />
          <span>{status === 'pending' ? copy.pending : copy.already}</span>
        </div>
      ) : (
        <form className="bl-newsletter-form" onSubmit={e => void handleSubmit(e)} noValidate>
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={hp}
            onChange={e => setHp(e.target.value)}
            style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
            aria-hidden="true"
          />
          <input
            type="email"
            inputMode="email"
            className="bl-newsletter-input"
            placeholder={copy.placeholder}
            aria-label={copy.title}
            value={emailInput}
            onChange={e => setEmailInput(e.target.value)}
            required
          />
          <button type="submit" className="bl-newsletter-btn" disabled={status === 'sending'}>
            {status === 'sending' ? copy.sending : copy.cta}
          </button>
        </form>
      )}
    </section>
  )
}
