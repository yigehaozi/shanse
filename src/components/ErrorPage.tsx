import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, navigate } from '../router'
import { fetchGeoStatus, submitGeoAppeal } from '../blog/api'
import type { GeoDiagnosticInfo } from '../blog/geoGuard'
import { ApiError } from '../guestbook/shared'
import {
  getBrandDisplayName,
  getLocaleTag,
  LANGUAGE_LIST,
  LANGUAGE_META,
  TRANSLATIONS,
  type Language,
  type LanguagePreference,
} from '../utils/constants'
import { BrandMark } from './BrandLogo'
import { SwissSelect } from './SwissSelect'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ClockGaugeIcon,
  CopyDocIcon,
  RadarCompassIcon,
  RefreshIcon,
  ShieldBlockIcon,
  VaultLockIcon,
} from './SwissIcons'
import { ERROR_I18N, type ErrorHttpCode } from './errorI18n'
import './ErrorPage.css'

export interface ErrorPageProps {
  code: ErrorHttpCode
  variant?: 'geo' | 'permission'
  language: Language
  isAuto?: boolean
  detectedLanguage?: Language
  siteTitle?: string
  standalone?: boolean
  titleOverride?: string
  descOverride?: string
  requestPath?: string
  geo?: GeoDiagnosticInfo | null
  geoLoading?: boolean
  appealToken?: string
  customNotice?: string
  contactEmail?: string
  retryAfterSeconds?: number
  errorDetail?: string
  extraSlot?: ReactNode
  onRetry?: () => void
  onOpenSearch?: () => void
  onOpenAuth?: () => void
  onToggleTheme?: () => void
  onToggleLanguage?: (next: LanguagePreference) => void
}

function renderStatusIcon(code: ErrorHttpCode) {
  switch (code) {
    case 401:
      return <VaultLockIcon size={22} />
    case 403:
      return <ShieldBlockIcon size={22} />
    case 404:
      return <RadarCompassIcon size={22} />
    case 429:
      return <ClockGaugeIcon size={22} />
    case 500:
    case 502:
    case 503:
    default:
      return <AlertTriangleIcon size={22} />
  }
}

export function ErrorPage({
  code,
  variant = 'geo',
  language,
  isAuto = false,
  detectedLanguage,
  siteTitle,
  standalone = false,
  titleOverride,
  descOverride,
  requestPath,
  geo,
  geoLoading = false,
  appealToken = '',
  customNotice = '',
  contactEmail = '',
  retryAfterSeconds = 60,
  errorDetail = '',
  extraSlot,
  onRetry,
  onOpenSearch,
  onOpenAuth,
  onToggleTheme,
  onToggleLanguage,
}: ErrorPageProps) {
  const dict = ERROR_I18N[language] || ERROR_I18N.en
  const key = code === 403 ? (variant === 'permission' ? '403-perm' : '403-geo') : code
  const title = titleOverride || dict.titles[key]
  const desc = descOverride || dict.descs[key]
  const isZh = language === 'zh' || language === 'zh-TW'

  // 429 Countdown state
  const [countdown, setCountdown] = useState(() => (code === 429 ? Math.max(0, retryAfterSeconds) : 0))
  useEffect(() => {
    if (code !== 429) return
    setCountdown(Math.max(0, retryAfterSeconds))
  }, [code, retryAfterSeconds])
  useEffect(() => {
    if (code !== 429 || countdown <= 0) return
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [code, countdown])

  // Copy feedback state
  const [copiedKey, setCopiedKey] = useState<'ip' | 'all' | 'ticket' | null>(null)
  const copyValue = async (val: string, mark: 'ip' | 'all' | 'ticket') => {
    if (!val) return
    try {
      await navigator.clipboard.writeText(val)
      setCopiedKey(mark)
      window.setTimeout(() => setCopiedKey((cur) => (cur === mark ? null : cur)), 1800)
    } catch {
      /* fallback ignored */
    }
  }

  // Geo 403 Appeal Form state
  const [category, setCategory] = useState<'false_positive' | 'proxy_exit' | 'whitelist_request' | 'other'>(
    'false_positive',
  )
  const [emailInput, setEmailInput] = useState('')
  const [messageInput, setMessageInput] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [receipt, setReceipt] = useState<{ ticketNo: string; createdAt: string } | null>(null)

  const categoryOptions = useMemo(
    () => [
      { value: 'false_positive', label: dict.geo.catFalsePositive },
      { value: 'proxy_exit', label: dict.geo.catProxyExit },
      { value: 'whitelist_request', label: dict.geo.catWhitelist },
      { value: 'other', label: dict.geo.catOther },
    ],
    [dict.geo],
  )

  const effectivePath =
    requestPath ||
    geo?.path ||
    (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/')

  const geoLocationStr = geo ? [geo.regionName, geo.city].filter(Boolean).join(' · ') || '—' : '—'
  const geoNetworkStr = geo ? [geo.asn, geo.isp || geo.org].filter(Boolean).join(' · ') || '—' : '—'
  const geoTraceStr = geo ? geo.cfRay || geo.requestId || '—' : '—'
  const geoRegionStr = useMemo(() => {
    if (!geo) return '—'
    const cc = (geo.countryCode || '').trim().toUpperCase()
    let localized = ''
    if (cc && cc !== 'XX' && typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      try {
        localized = new Intl.DisplayNames([getLocaleTag(language)], { type: 'region' }).of(cc) || ''
      } catch {
        localized = ''
      }
    }
    const label =
      (language === 'zh' && geo.countryName) ||
      localized ||
      geo.countryNameEn ||
      geo.countryName ||
      cc ||
      '—'
    return `${label} (${cc || 'XX'})`
  }, [geo, isZh, language])

  const langMenuDict = TRANSLATIONS[language].languageMenu
  const resolvedAutoLang = detectedLanguage || language
  const languageOptions = useMemo(
    () => [
      {
        value: 'auto',
        label: `${langMenuDict.auto} (${LANGUAGE_META[resolvedAutoLang].nativeName})`,
        hint: langMenuDict.autoBadge,
      },
      ...LANGUAGE_LIST.map((item) => ({
        value: item.code,
        label: item.nativeName,
        hint: item.shortLabel,
      })),
    ],
    [langMenuDict.auto, langMenuDict.autoBadge, resolvedAutoLang],
  )

  const handleCopyDiagnostics = () => {
    if (!geo) return
    const lines = [
      `Site: ${getBrandDisplayName(siteTitle, language)}`,
      `Status: HTTP 403 (Service Region Notice)`,
      `IP: ${geo.ip}`,
      `Region: ${geoRegionStr}`,
      `Location: ${geoLocationStr}`,
      `Network: ${geoNetworkStr}`,
      `Source: ${geo.source}`,
      `Trace ID: ${geoTraceStr}`,
      `Path: ${effectivePath}`,
      `Time (UTC): ${geo.checkedAt}`,
    ]
    void copyValue(lines.join('\n'), 'all')
  }

  const handleSubmitAppeal = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    const trimmed = messageInput.trim()
    if (trimmed.length < 5) {
      setFormError(dict.geo.messageTooShort)
      return
    }
    setFormError('')
    setSubmitting(true)
    try {
      const res = await submitGeoAppeal({
        category,
        email: emailInput.trim() || undefined,
        message: trimmed,
        appealToken: appealToken || undefined,
        requestPath: effectivePath,
        website: honeypot,
      })
      setReceipt(res)
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setFormError(dict.geo.rateLimitedErr)
      } else {
        setFormError(dict.geo.submitFailedErr)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back()
    } else {
      navigate('/')
    }
  }

  const handleReload = () => {
    if (onRetry) {
      onRetry()
      return
    }
    if (typeof window !== 'undefined') {
      window.location.reload()
    }
  }

  return (
    <div className={`er-shell${standalone ? ' is-standalone' : ''}`} role={code >= 500 ? 'alert' : undefined}>
      {standalone && (
        <header className="er-standalone-bar">
          <div className="er-standalone-inner">
            <div className="er-standalone-brand">
              <BrandMark size={22} />
              <span>{getBrandDisplayName(siteTitle, language)}</span>
              <span className="er-standalone-code">HTTP {code}</span>
            </div>
            <div className="er-standalone-actions">
              {onToggleLanguage && (
                <SwissSelect
                  size="sm"
                  className="er-lang-select"
                  value={isAuto ? 'auto' : language}
                  options={languageOptions}
                  onChange={(val) => onToggleLanguage(val as LanguagePreference)}
                  ariaLabel={langMenuDict.selectAria}
                />
              )}
              {onToggleTheme && (
                <button type="button" className="er-top-btn" onClick={onToggleTheme}>
                  {dict.actions.toggleTheme}
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      <div className="er-wrap" style={standalone ? { paddingTop: 24 } : undefined}>
        <section className="er-card" aria-labelledby="er-page-title">
          <header className="er-card-header">
            <div className="er-header-main">
              <div className="er-code-row">
                <p className="er-code" aria-hidden="true">
                  {code}
                </p>
              </div>
              <h1 id="er-page-title" className="er-title">
                {title}
              </h1>
              <p className="er-desc">{desc}</p>
            </div>
            <div className="er-icon-plate" aria-hidden="true">
              {renderStatusIcon(code)}
            </div>
          </header>

          <div className="er-body">
            {/* 403 Geo Variant: Notice + Connection Telemetry + Misjudgment Appeal Form */}
            {code === 403 && variant === 'geo' && (
              <>
                <div className="er-notice">
                  {customNotice || dict.geo.policyNote}
                </div>

                <div className="er-telemetry">
                  <div className="er-telemetry-head">
                    <h2 className="er-section-title">{dict.geo.telemetryTitle}</h2>
                    {geo && (
                      <button
                        type="button"
                        className={`er-mini-btn${copiedKey === 'all' ? ' is-done' : ''}`}
                        onClick={handleCopyDiagnostics}
                      >
                        {copiedKey === 'all' ? <CheckIcon size={12} /> : <CopyDocIcon size={12} />}
                        <span>{copiedKey === 'all' ? dict.geo.copied : dict.geo.copyAll}</span>
                      </button>
                    )}
                  </div>

                  {geoLoading && !geo ? (
                    <div style={{ padding: '16px 14px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--muted)' }}>
                      {dict.geo.loadingGeo}
                    </div>
                  ) : (
                    <dl className="er-dl">
                      <div className="er-dl-item">
                        <dt>{dict.geo.ip}</dt>
                        <dd>
                          <span>{geo?.ip || '—'}</span>
                          {geo?.ip && (
                            <button
                              type="button"
                              className={`er-mini-btn${copiedKey === 'ip' ? ' is-done' : ''}`}
                              onClick={() => void copyValue(geo.ip, 'ip')}
                            >
                              {copiedKey === 'ip' ? <CheckIcon size={11} /> : <CopyDocIcon size={11} />}
                              <span>{copiedKey === 'ip' ? dict.geo.copied : dict.geo.copyIp}</span>
                            </button>
                          )}
                        </dd>
                      </div>
                      <div className="er-dl-item">
                        <dt>{dict.geo.region}</dt>
                        <dd>
                          <span className="er-region-badge">{geoRegionStr}</span>
                        </dd>
                      </div>
                      <div className="er-dl-item">
                        <dt>{dict.geo.location}</dt>
                        <dd>{geoLocationStr}</dd>
                      </div>
                      <div className="er-dl-item">
                        <dt>{dict.geo.network}</dt>
                        <dd>{geoNetworkStr}</dd>
                      </div>
                      <div className="er-dl-item">
                        <dt>{dict.geo.source}</dt>
                        <dd>{geo?.source || '—'}</dd>
                      </div>
                      <div className="er-dl-item">
                        <dt>{dict.geo.traceId}</dt>
                        <dd>{geoTraceStr}</dd>
                      </div>
                      <div className="er-dl-item">
                        <dt>{dict.geo.requestPath}</dt>
                        <dd>{effectivePath}</dd>
                      </div>
                      <div className="er-dl-item">
                        <dt>{dict.geo.timestamp}</dt>
                        <dd>{geo?.checkedAt || '—'}</dd>
                      </div>
                    </dl>
                  )}
                </div>

                <div className="er-appeal">
                  {receipt ? (
                    <div className="er-receipt" role="status">
                      <h2 className="er-receipt-title">{dict.geo.receiptTitle}</h2>
                      <p className="er-receipt-desc">{dict.geo.receiptDesc}</p>
                      <div className="er-ticket-bar">
                        <div>
                          <div style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', color: 'var(--muted)', textTransform: 'uppercase' }}>
                            {dict.geo.ticketLabel}
                          </div>
                          <div className="er-ticket-code">{receipt.ticketNo}</div>
                        </div>
                        <button
                          type="button"
                          className={`er-mini-btn${copiedKey === 'ticket' ? ' is-done' : ''}`}
                          onClick={() => void copyValue(receipt.ticketNo, 'ticket')}
                        >
                          {copiedKey === 'ticket' ? <CheckIcon size={12} /> : <CopyDocIcon size={12} />}
                          <span>{copiedKey === 'ticket' ? dict.geo.copied : dict.geo.copyTicket}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="er-appeal-head">
                        <h2 className="er-appeal-title">{dict.geo.appealTitle}</h2>
                        <p className="er-appeal-sub">{dict.geo.appealSubtitle}</p>
                      </div>

                      <form className="er-form" onSubmit={handleSubmitAppeal} noValidate>
                        <div className="er-honeypot" aria-hidden="true">
                          <label>
                            Website
                            <input
                              type="text"
                              name="website"
                              tabIndex={-1}
                              autoComplete="off"
                              value={honeypot}
                              onChange={(e) => setHoneypot(e.target.value)}
                            />
                          </label>
                        </div>

                        <div className="er-form-grid">
                          <div className="er-field">
                            <span className="er-label">{dict.geo.categoryLabel}</span>
                            <SwissSelect
                              value={category}
                              onChange={(val) =>
                                setCategory(val as 'false_positive' | 'proxy_exit' | 'whitelist_request' | 'other')
                              }
                              options={categoryOptions}
                              ariaLabel={dict.geo.categoryLabel}
                            />
                          </div>
                          <label className="er-field">
                            <span className="er-label">{dict.geo.emailLabel}</span>
                            <input
                              type="email"
                              className="er-input"
                              placeholder={dict.geo.emailPlaceholder}
                              value={emailInput}
                              onChange={(e) => setEmailInput(e.target.value)}
                              maxLength={120}
                            />
                          </label>
                        </div>

                        <label className="er-field">
                          <span className="er-label">{dict.geo.messageLabel}</span>
                          <textarea
                            className="er-textarea"
                            placeholder={dict.geo.messagePlaceholder}
                            value={messageInput}
                            onChange={(e) => setMessageInput(e.target.value)}
                            maxLength={1000}
                            required
                          />
                        </label>

                        {formError && (
                          <div className="er-alert" role="alert">
                            {formError}
                          </div>
                        )}

                        <div className="er-actions">
                          <button type="submit" className="er-btn is-primary" disabled={submitting}>
                            <span>{submitting ? dict.geo.submittingBtn : dict.geo.submitBtn}</span>
                          </button>
                          <button type="button" className="er-btn" onClick={handleReload}>
                            <RefreshIcon size={13} />
                            <span>{dict.actions.retry}</span>
                          </button>
                        </div>
                      </form>
                    </>
                  )}

                  {contactEmail && (
                    <p className="er-direct-mail">
                      {dict.geo.directEmailPrefix}{' '}
                      <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
                    </p>
                  )}
                </div>
              </>
            )}

            {/* 404 Path Chip + Quick Destinations */}
            {code === 404 && (
              <>
                <div className="er-path-chip">
                  <span className="er-path-label">{dict.actions.pathLabel}</span>
                  <span>{effectivePath}</span>
                </div>

                <div className="er-quick-wrap">
                  <h2 className="er-section-title">{dict.actions.quickLinksTitle}</h2>
                  <div className="er-quick-grid">
                    <Link className="er-quick-card" to="/">
                      <span>{dict.actions.navHome}</span>
                      <ArrowUpRightIcon size={12} />
                    </Link>
                    <Link className="er-quick-card" to="/archive">
                      <span>{dict.actions.navArchive}</span>
                      <ArrowUpRightIcon size={12} />
                    </Link>
                    <Link className="er-quick-card" to="/forum">
                      <span>{dict.actions.navCircles}</span>
                      <ArrowUpRightIcon size={12} />
                    </Link>
                    <Link className="er-quick-card" to="/guestbook">
                      <span>{dict.actions.navGuestbook}</span>
                      <ArrowUpRightIcon size={12} />
                    </Link>
                  </div>
                </div>
              </>
            )}

            {/* 429 Live Countdown */}
            {code === 429 && (
              <div className="er-countdown">
                <div className="er-countdown-row">
                  <span>{countdown > 0 ? dict.actions.retryIn(countdown) : dict.actions.retry}</span>
                  <span>{countdown}s</span>
                </div>
                <div className="er-countdown-track">
                  <div
                    className="er-countdown-fill"
                    style={{
                      width: `${retryAfterSeconds > 0 ? Math.max(0, Math.min(100, ((retryAfterSeconds - countdown) / retryAfterSeconds) * 100)) : 100}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* 500 / 502 / 503 Technical Details */}
            {(code === 500 || code === 502 || code === 503) && errorDetail && (
              <details className="er-tech-details">
                <summary>{dict.actions.techDetail}</summary>
                <pre>{errorDetail}</pre>
              </details>
            )}

            {extraSlot}

            {/* Unified Action Row for non-geo errors */}
            {!(code === 403 && variant === 'geo') && (
              <div className="er-actions">
                {code === 401 && (
                  onOpenAuth ? (
                    <button type="button" className="er-btn is-primary" onClick={onOpenAuth}>
                      <span>{dict.actions.signIn}</span>
                    </button>
                  ) : (
                    <Link className="er-btn is-primary" to="/login">
                      <span>{dict.actions.signIn}</span>
                    </Link>
                  )
                )}

                {(code === 500 || code === 502 || code === 503) && (
                  <button type="button" className="er-btn is-primary" onClick={handleReload}>
                    <RefreshIcon size={13} />
                    <span>{dict.actions.reload}</span>
                  </button>
                )}

                {code === 429 && (
                  <button
                    type="button"
                    className="er-btn is-primary"
                    disabled={countdown > 0}
                    onClick={handleReload}
                  >
                    <RefreshIcon size={13} />
                    <span>{countdown > 0 ? dict.actions.retryIn(countdown) : dict.actions.retry}</span>
                  </button>
                )}

                <Link className={`er-btn${code === 404 || (code === 403 && variant === 'permission') ? ' is-solid' : ''}`} to="/">
                  <ArrowLeftIcon size={12} />
                  <span>{dict.actions.backHome}</span>
                </Link>

                {code === 404 && onOpenSearch && (
                  <button type="button" className="er-btn" onClick={onOpenSearch}>
                    <span>{dict.actions.search} (⌘K)</span>
                  </button>
                )}

                <button type="button" className="er-btn" onClick={handleBack}>
                  <span>{dict.actions.goBack}</span>
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

/* ── Dedicated /_error/:code Interactive Preview Route ──────────────────── */

interface ErrorPreviewPageProps {
  code: ErrorHttpCode
  search: string
  language: Language
  siteTitle?: string
  onOpenSearch?: () => void
}

const PREVIEW_CODES: ErrorHttpCode[] = [401, 403, 404, 429, 500, 502, 503]

export function ErrorPreviewPage({
  code,
  search,
  language,
  siteTitle,
  onOpenSearch,
}: ErrorPreviewPageProps) {
  const dict = ERROR_I18N[language] || ERROR_I18N.en
  const qs = useMemo(() => new URLSearchParams(search), [search])
  const variantParam = qs.get('variant') === 'permission' ? 'permission' : 'geo'
  const geoTestParam = qs.get('_geo_test') || ''
  const [geoState, setGeoState] = useState<{
    loading: boolean
    geo: GeoDiagnosticInfo | null
    appealToken: string
    customNoticeZh: string
    customNoticeEn: string
    contactEmail: string
  }>({
    loading: code === 403 && variantParam === 'geo',
    geo: null,
    appealToken: '',
    customNoticeZh: '',
    customNoticeEn: '',
    contactEmail: '',
  })

  useEffect(() => {
    if (code !== 403 || variantParam !== 'geo') return
    const ac = new AbortController()
    setGeoState((prev) => ({ ...prev, loading: true }))
    fetchGeoStatus({ path: `/_error/403${search}`, geoTest: geoTestParam || undefined }, ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return
        setGeoState({
          loading: false,
          geo: res.geo,
          appealToken: res.appealToken || '',
          customNoticeZh: res.customNoticeZh || '',
          customNoticeEn: res.customNoticeEn || '',
          contactEmail: res.contactEmail || '',
        })
      })
      .catch(() => {
        if (!ac.signal.aborted) {
          setGeoState((prev) => ({ ...prev, loading: false }))
        }
      })
    return () => ac.abort()
  }, [code, variantParam, geoTestParam, search])

  const isZh = language === 'zh' || language === 'zh-TW'
  const customNotice = isZh ? geoState.customNoticeZh : geoState.customNoticeEn

  return (
    <main id="main-content" className="bl-page">
      <div className="bl-container">
        <div className="er-preview-wrap">
          <div className="er-preview-strip">
            <div className="er-preview-head">
              <span className="er-preview-label">{dict.actions.previewBanner}</span>
            </div>
            <nav className="er-preview-tabs" aria-label="Error status previews">
              {PREVIEW_CODES.map((c) => {
                if (c === 403) {
                  return (
                    <span key="403-pair" style={{ display: 'inline-flex', gap: 6, flexShrink: 0 }}>
                      <Link
                        className={`er-preview-pill${code === 403 && variantParam === 'geo' ? ' is-active' : ''}`}
                        to="/_error/403"
                      >
                        {dict.actions.geoVariant}
                      </Link>
                      <Link
                        className={`er-preview-pill${code === 403 && variantParam === 'permission' ? ' is-active' : ''}`}
                        to="/_error/403?variant=permission"
                      >
                        {dict.actions.permVariant}
                      </Link>
                    </span>
                  )
                }
                return (
                  <Link
                    key={c}
                    className={`er-preview-pill${code === c ? ' is-active' : ''}`}
                    to={`/_error/${c}`}
                  >
                    HTTP {c}
                  </Link>
                )
              })}
            </nav>
          </div>
        </div>

        <ErrorPage
          code={code}
          variant={code === 403 ? variantParam : undefined}
          language={language}
          siteTitle={siteTitle}
          requestPath={`/_error/${code}${search}`}
          geo={geoState.geo}
          geoLoading={geoState.loading}
          appealToken={geoState.appealToken}
          customNotice={customNotice}
          contactEmail={geoState.contactEmail}
          retryAfterSeconds={code === 429 ? 45 : undefined}
          errorDetail={code >= 500 ? `Trace: ERR-PREVIEW-${code} · Route: /_error/${code}` : undefined}
          onOpenSearch={onOpenSearch}
        />
      </div>
    </main>
  )
}
