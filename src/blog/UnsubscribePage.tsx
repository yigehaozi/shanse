import { useEffect, useState } from 'react'
import type { Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { NEWSLETTER_I18N } from '../utils/i18n-features'
import { COMMON_UI_I18N } from '../utils/i18n-pages'
import { Link } from '../router'
import { ArrowLeftIcon } from '../components/SwissIcons'
import { unsubscribeCircleNotifications } from '../auth/authApi'
import {
  confirmNewsletterSubscription,
  confirmUnsubscribe,
  unsubscribeNewsletter,
} from './api'
import './blog.css'

interface UnsubscribePageProps {
  token: string
  subConfirm?: string
  subUnsub?: string
  circleToken?: string
  language: Language
}

export function UnsubscribePage({ token, subConfirm, subUnsub, circleToken, language }: UnsubscribePageProps) {
  const b = BLOG_I18N[language].unsubscribe
  const cu = COMMON_UI_I18N[language]
  const sc = NEWSLETTER_I18N[language]

  const activeMode = subConfirm
    ? 'sub_confirm'
    : subUnsub
      ? 'sub_unsub'
      : circleToken
        ? 'circle_unsub'
        : 'comment_unsub'
  const hasAnyToken = Boolean(subConfirm || subUnsub || circleToken || token)
  const [state, setState] = useState<'loading' | 'ok' | 'err'>(hasAnyToken ? 'loading' : 'err')
  const [emailAddr, setEmailAddr] = useState('')

  useEffect(() => {
    setState('loading')
    if (subConfirm) {
      confirmNewsletterSubscription(subConfirm)
        .then(res => {
          setEmailAddr(res.email || '')
          setState('ok')
        })
        .catch(() => setState('err'))
      return
    }
    if (subUnsub) {
      unsubscribeNewsletter(subUnsub)
        .then(res => {
          setEmailAddr(res.email || '')
          setState('ok')
        })
        .catch(() => setState('err'))
      return
    }
    if (circleToken) {
      unsubscribeCircleNotifications(circleToken)
        .then(() => setState('ok'))
        .catch(() => setState('err'))
      return
    }
    if (!token) {
      setState('err')
      return
    }
    confirmUnsubscribe(token)
      .then(() => setState('ok'))
      .catch(() => setState('err'))
  }, [token, subConfirm, subUnsub, circleToken])

  const heading =
    activeMode === 'sub_confirm'
      ? sc.confirmTitle
      : activeMode === 'sub_unsub'
        ? sc.unsubTitle
        : b.title

  const message =
    state === 'loading'
      ? b.processing
      : activeMode === 'sub_confirm'
        ? state === 'ok'
          ? sc.confirmOk(emailAddr)
          : sc.confirmErr
        : activeMode === 'sub_unsub'
          ? state === 'ok'
            ? sc.unsubOk(emailAddr)
            : sc.unsubErr
          : state === 'ok'
            ? b.success
            : b.invalid

  return (
    <main className="bl-page">
      <div className="bl-container">
        <div className="bl-empty bl-unsub-empty">
          <span className={`bl-badge${state === 'ok' ? ' bl-badge-accent' : ''}`}>{cu.mailPrefBadge}</span>
          <h3>{heading}</h3>
          <p>{message}</p>
          <Link className="ps-btn-primary" to="/">
            <ArrowLeftIcon size={12} /> <span>{b.backHome}</span>
          </Link>
        </div>
      </div>
    </main>
  )
}
