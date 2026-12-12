import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import type { Language, SigilKind } from '../utils/constants'
import { DOMAIN_COLLECTION, TRANSLATIONS } from '../utils/constants'
import { DOMAINS_PRO_I18N } from '../utils/i18n-features'
import { ApiError } from '../guestbook/shared'
import { fetchDomainDns, fetchPublicDomains, submitDomainInquiry } from '../blog/api'
import type { DomainDnsPayload, DomainTierStatus, PublicDomainItem } from '../blog/types'
import { DomainSigil3D } from './DomainSigil3D'
import { toast } from './SwissToast'
import { SwissPowCaptcha, type SwissPowCaptchaHandle } from './SwissPowCaptcha'
import { isPowScopeRequired } from './powSolver'
import { getPowUiCopy, isPowErrorCode, translatePowError } from './powUiI18n'
import { useAuth } from '../auth/AuthContext'
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DomainTierIcon,
} from './SwissIcons'
import './DomainsSection.css'

interface DomainsSectionProps {
  active: boolean
  language: Language
  onCopyDomain: (domain: string) => void
}

const AUTO_ADVANCE_MS = 3800

const VALID_SIGILS = new Set<SigilKind>([
  'torus-link',
  'singularity',
  'lattice',
  'icosahedron',
  'star-prism',
  'helix',
  'gyro-rings',
  'torus-knot',
  'crystal',
])

function toSafeSigil(raw: string): SigilKind {
  return VALID_SIGILS.has(raw as SigilKind) ? (raw as SigilKind) : 'torus-link'
}

function mod(n: number, m: number): number {
  if (m <= 0) return 0
  return ((n % m) + m) % m
}

const STATIC_TIER_BY_ID: Record<string, DomainTierStatus> = {
  'ssss-ss': 'vault',
  '6-ke': 'vault',
  'zjs-net': 'inquire',
  'jgy-ai': 'inquire',
  'gleams-si': 'vault',
  'jie-ge': 'active',
  'si-cd': 'active',
  'yisi-yun': 'inquire',
  'fayi-ge': 'inquire',
}

const STATIC_FALLBACK_ITEMS: PublicDomainItem[] = DOMAIN_COLLECTION.map((item, idx) => {
  const tierStatus: DomainTierStatus = STATIC_TIER_BY_ID[item.id] ?? 'vault'
  return {
    id: item.id,
    index: item.index,
    domain: item.domain,
    stem: item.stem,
    tld: item.tld,
    href: item.href,
    sigil: item.sigil,
    tierStatus,
    tagZh: item.tag.zh,
    tagEn: item.tag.en,
    noteZh: item.note.zh,
    noteEn: item.note.en,
    registryInfo: '',
    allowInquiry: tierStatus === 'inquire',
    priceHint: '',
    sortOrder: idx + 1,
  }
})

const STATIC_I18N_BY_DOMAIN = new Map(
  DOMAIN_COLLECTION.map(d => [d.domain.toUpperCase(), d] as const),
)

export function DomainsSection({ active, language, onCopyDomain }: DomainsSectionProps) {
  const t = TRANSLATIONS[language]
  const dc = DOMAINS_PRO_I18N[language]
  const [mounted, setMounted] = useState(false)
  const [items, setItems] = useState<PublicDomainItem[]>(STATIC_FALLBACK_ITEMS)
  const [activeIdx, setActiveIdx] = useState(0)
  const [paused, setPaused] = useState(false)

  // Live DNS Telemetry drawer state
  const [dnsOpen, setDnsOpen] = useState(false)
  const [dnsLoading, setDnsLoading] = useState(false)
  const [dnsData, setDnsData] = useState<DomainDnsPayload | null>(null)

  // Inquiry Modal state
  const { powCaptcha } = useAuth()
  const powRequired = isPowScopeRequired(powCaptcha, 'domain_inquiry', false)
  const powRef = useRef<SwissPowCaptchaHandle | null>(null)
  const [powToken, setPowToken] = useState<string | null>(null)
  const [powHighlight, setPowHighlight] = useState(false)
  const [inquiryOpen, setInquiryOpen] = useState(false)
  const [buyerName, setBuyerName] = useState('')
  const [buyerEmail, setBuyerEmail] = useState('')
  const [budget, setBudget] = useState('')
  const [message, setMessage] = useState('')
  const [hp, setHp] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const activeTabRef = useRef<HTMLButtonElement>(null)
  const plinthTouchRef = useRef<{ x: number; y: number } | null>(null)

  const pausedRef = useRef({ hover: false, focus: false, manualUntil: 0 })
  const total = items.length || 1

  // Keep active domain pill centered in horizontal strip on tablet portrait & mobile
  useEffect(() => {
    if (!active || typeof window === 'undefined' || window.innerWidth >= 960) return
    activeTabRef.current?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [active, activeIdx])

  useEffect(() => {
    setMounted(true)
    const controller = new AbortController()
    fetchPublicDomains(controller.signal)
      .then(res => {
        if (!controller.signal.aborted && Array.isArray(res.domains) && res.domains.length > 0) {
          setItems(res.domains)
          setActiveIdx(cur => (cur >= res.domains.length ? 0 : cur))
        }
      })
      .catch(() => {
        /* fallback gracefully to static seed */
      })
    return () => controller.abort()
  }, [])

  const syncPauseState = useCallback(() => {
    setPaused(pausedRef.current.hover || pausedRef.current.focus || dnsOpen || inquiryOpen)
  }, [dnsOpen, inquiryOpen])

  useEffect(() => {
    syncPauseState()
  }, [dnsOpen, inquiryOpen, syncPauseState])

  const selectIndex = useCallback(
    (idx: number) => {
      pausedRef.current.manualUntil = performance.now() + 5200
      setActiveIdx(mod(idx, total))
    },
    [total],
  )

  const step = useCallback(
    (delta: -1 | 1) => {
      pausedRef.current.manualUntil = performance.now() + 5200
      setActiveIdx(cur => mod(cur + delta, total))
    },
    [total],
  )

  useEffect(() => {
    if (!active) return
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

    const timer = window.setInterval(() => {
      if (document.hidden || motionQuery.matches) return
      if (pausedRef.current.hover || pausedRef.current.focus || dnsOpen || inquiryOpen) return
      if (performance.now() < pausedRef.current.manualUntil) return
      setActiveIdx(cur => mod(cur + 1, total))
    }, AUTO_ADVANCE_MS)

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open], .sw-lang-menu')) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        step(-1)
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        step(1)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [active, step, total, dnsOpen, inquiryOpen])

  const current = items[mod(activeIdx, total)] ?? STATIC_FALLBACK_ITEMS[0]

  const resolveItemText = useCallback(
    (item: PublicDomainItem) => {
      const preset = STATIC_I18N_BY_DOMAIN.get(item.domain.toUpperCase())
      const isZh = language === 'zh' || language === 'zh-TW'
      const tag =
        language !== 'zh' && language !== 'en' && preset
          ? preset.tag[language]
          : isZh
            ? item.tagZh || preset?.tag[language] || item.tagEn
            : item.tagEn || preset?.tag.en || item.tagZh
      const note =
        language !== 'zh' && language !== 'en' && preset
          ? preset.note[language]
          : isZh
            ? item.noteZh || preset?.note[language] || item.noteEn
            : item.noteEn || preset?.note.en || item.noteZh
      return { tag, note }
    },
    [language],
  )

  const currentCopy = useMemo(() => resolveItemText(current), [current, resolveItemText])

  // Fetch DNS records whenever DNS drawer is open and current domain changes
  useEffect(() => {
    if (!dnsOpen || !current?.domain) return
    const controller = new AbortController()
    setDnsLoading(true)
    setDnsData(null)
    fetchDomainDns(current.domain, controller.signal)
      .then(res => {
        if (!controller.signal.aborted) setDnsData(res)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDnsData({
            domain: current.domain,
            queriedAt: new Date().toISOString(),
            latencyMs: 0,
            records: { A: [], AAAA: [], CNAME: [], NS: [] },
          })
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setDnsLoading(false)
      })
    return () => controller.abort()
  }, [dnsOpen, current?.domain])

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (inquiryOpen) {
      if (!dlg.open) dlg.showModal()
    } else if (dlg.open) {
      dlg.close()
    }
  }, [inquiryOpen])

  const handleInquirySubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!buyerName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim()) || !message.trim()) {
      toast.error(dc.errRequired)
      return
    }
    if (powRequired && powToken === null) {
      toast.warning(getPowUiCopy(language).toastRequired, undefined, 'pow-req')
      setPowHighlight(true)
      window.setTimeout(() => setPowHighlight(false), 900)
      return
    }
    setSubmitting(true)
    try {
      await submitDomainInquiry({
        domainId: current.id,
        name: buyerName.trim(),
        email: buyerEmail.trim(),
        budget: budget.trim() || undefined,
        message: message.trim(),
        ...(powToken ? { powToken } : {}),
        hp,
      })
      powRef.current?.reset()
      setInquiryOpen(false)
      setBuyerName('')
      setBuyerEmail('')
      setBudget('')
      setMessage('')
      toast.success(dc.sentToast, 4200)
    } catch (err) {
      powRef.current?.reset()
      if (err instanceof ApiError && isPowErrorCode(err.code)) {
        toast.error(translatePowError(language, err.code))
      } else {
        toast.error(err instanceof ApiError && err.status === 429 ? dc.errRate : dc.errFailed)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const hasDnsRecords = Boolean(
    dnsData &&
      (dnsData.records.A.length ||
        dnsData.records.AAAA.length ||
        dnsData.records.CNAME.length ||
        dnsData.records.NS.length),
  )

  return (
    <section
      id="collection"
      className={`sp-panel sw-archive${active ? ' is-active' : ''}`}
      aria-label={t.nav.collection}
      aria-hidden={!active}
    >
      <div
        className="sw-archive-split sp-interactive"
        style={{ '--domain-count': items.length } as CSSProperties}
        onPointerEnter={() => {
          pausedRef.current.hover = true
          syncPauseState()
        }}
        onPointerLeave={() => {
          pausedRef.current.hover = false
          syncPauseState()
        }}
        onFocus={() => {
          pausedRef.current.focus = true
          syncPauseState()
        }}
        onBlur={() => {
          pausedRef.current.focus = false
          syncPauseState()
        }}
      >
        {/* Left Exhibition Stage */}
        <div className="sw-archive-stage">
          <div className="sw-stage-bar">
            <div className="sw-stage-meta">
              <span className="sw-stage-num">
                {current.index} / {String(items.length).padStart(2, '0')}
              </span>
              <span className={`sw-tier-badge is-${current.tierStatus}`}>
                <DomainTierIcon tier={current.tierStatus} size={9} />
                <span>{dc.tier[current.tierStatus] || dc.tier.vault}</span>
              </span>
              <span className="sw-stage-sep" aria-hidden="true">/</span>
              <span className="sw-stage-tag">
                {currentCopy.tag}
                {current.registryInfo ? ` · ${current.registryInfo}` : ''}
              </span>
            </div>

            <div className="sw-stage-arrows">
              <button
                type="button"
                className="sw-step-btn"
                onClick={() => step(-1)}
                aria-label={t.domains.prevCard}
                tabIndex={active ? 0 : -1}
              >
                <ChevronLeftIcon size={14} />
              </button>
              <button
                type="button"
                className="sw-step-btn"
                onClick={() => step(1)}
                aria-label={t.domains.nextCard}
                tabIndex={active ? 0 : -1}
              >
                <ChevronRightIcon size={14} />
              </button>
            </div>

            {active && !paused && (
              <span
                key={`${activeIdx}-${active}`}
                className="sw-stage-progress"
                aria-hidden="true"
              />
            )}
          </div>

          <div className="sw-sculpture-gallery">
            {active && mounted && <DomainSigil3D kind={toSafeSigil(current.sigil)} />}
          </div>

          {dnsOpen && (
            <div className="sw-dns-drawer" role="region" aria-label={dc.dnsTitle}>
              <div className="sw-dns-head">
                <span>
                  {dc.dnsTitle} · <strong>{current.domain}</strong>
                  {dnsData ? ` (${dnsData.latencyMs}ms)` : ''}
                </span>
                <button type="button" className="sw-dns-close" onClick={() => setDnsOpen(false)}>
                  <span>{dc.dnsClose}</span>
                  <CloseIcon size={11} />
                </button>
              </div>
              {dnsLoading ? (
                <div className="sw-dns-empty">{dc.dnsProbing}</div>
              ) : !hasDnsRecords ? (
                <div className="sw-dns-empty">{dc.dnsEmpty}</div>
              ) : (
                <div className="sw-dns-grid">
                  {(['A', 'AAAA', 'CNAME', 'NS'] as const).map(type => {
                    const vals = dnsData?.records[type] ?? []
                    if (!vals.length) return null
                    return (
                      <div key={type} className="sw-dns-row">
                        <span className="sw-dns-type">{type}</span>
                        <span className="sw-dns-val">{vals.join('  ·  ')}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <div
            className="sw-stage-plinth"
            onTouchStart={e => {
              if (e.touches.length !== 1) return
              plinthTouchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
            }}
            onTouchEnd={e => {
              const start = plinthTouchRef.current
              plinthTouchRef.current = null
              if (!start || e.changedTouches.length !== 1) return
              const dx = e.changedTouches[0].clientX - start.x
              const dy = e.changedTouches[0].clientY - start.y
              if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                step(dx < 0 ? 1 : -1)
              }
            }}
          >
            <div key={current.id} className="sw-stage-headline">
              <h2 className="sw-domain-display">
                <span>{current.stem}</span>
                <span className="sw-domain-tld">{current.tld}</span>
              </h2>
              <p className="sw-domain-note ed-stage-note">{currentCopy.note}</p>
            </div>

            <div className="sw-domain-actions ed-stage-actions">
              <button
                type="button"
                className="ps-btn-primary ed-btn-solid"
                onClick={() => onCopyDomain(current.domain)}
                aria-label={t.domains.copyAria(current.domain)}
                tabIndex={active ? 0 : -1}
              >
                {t.domains.copyDomain}
              </button>
              <a
                href={current.href}
                target="_blank"
                rel="noopener noreferrer"
                className="ps-btn-glass"
                aria-label={t.domains.visitAria(current.domain)}
                tabIndex={active ? 0 : -1}
              >
                <span>{t.domains.visitDomain}</span>
                <ArrowUpRightIcon size={12} />
              </a>
              <button
                type="button"
                className={`ps-btn-glass${dnsOpen ? ' is-active-btn' : ''}`}
                onClick={() => setDnsOpen(v => !v)}
                aria-expanded={dnsOpen}
                tabIndex={active ? 0 : -1}
              >
                {dc.dnsBtn}
              </button>
              {current.tierStatus !== 'vault' && current.allowInquiry && (
                <button
                  type="button"
                  className="ps-btn-glass sw-inquire-trigger"
                  onClick={() => setInquiryOpen(true)}
                  tabIndex={active ? 0 : -1}
                >
                  {dc.inquireBtn}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Full-Height Dynamic Hairline Index */}
        <div className="sw-archive-index" role="tablist" aria-label={t.nav.collection}>
          {items.map((item, idx) => {
            const isActive = idx === activeIdx
            const rowCopy = resolveItemText(item)
            return (
              <button
                key={item.id}
                ref={isActive ? activeTabRef : undefined}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`sw-index-row ed-exhibit-trigger${isActive ? ' is-active' : ''}`}
                onClick={() => selectIndex(idx)}
                onPointerEnter={e => {
                  if (e.pointerType === 'mouse' && idx !== activeIdx) setActiveIdx(idx)
                }}
                tabIndex={active ? 0 : -1}
              >
                <span className="sw-index-num">{item.index}</span>
                <span className="sw-index-domain">{item.domain}</span>
                <span className="sw-index-tag">{rowCopy.tag}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 0px Swiss Domain Inquiry Modal */}
      <dialog
        ref={dialogRef}
        className="ps-dialog sw-inquiry-dialog sp-interactive"
        aria-labelledby="sw-inquiry-title"
        onClose={() => setInquiryOpen(false)}
        onClick={e => {
          if (e.target === dialogRef.current) setInquiryOpen(false)
        }}
      >
        <div className="sw-inquiry-shell">
          <header className="sw-inquiry-head">
            <div>
              <h3 id="sw-inquiry-title" className="sw-inquiry-title">
                {dc.inquireTitle(current.domain)}
              </h3>
            </div>
            <button
              type="button"
              className="ps-dialog-close"
              aria-label={dc.cancel}
              onClick={() => setInquiryOpen(false)}
            >
              <CloseIcon size={14} />
            </button>
          </header>

          <form className="sw-inquiry-body" onSubmit={e => void handleInquirySubmit(e)} noValidate>
            <p className="sw-inquiry-desc">{dc.inquireDesc}</p>

            {current.priceHint && (
              <div className="sw-inquiry-hint">
                <span>{dc.priceHintLabel}</span>
                <strong>{current.priceHint}</strong>
              </div>
            )}

            <div className="sw-inquiry-grid">
              <label className="sw-inquiry-field">
                <span>{dc.fieldName}</span>
                <input
                  type="text"
                  required
                  maxLength={60}
                  placeholder={dc.fieldNamePh}
                  value={buyerName}
                  onChange={e => setBuyerName(e.target.value)}
                />
              </label>
              <label className="sw-inquiry-field">
                <span>{dc.fieldEmail}</span>
                <input
                  type="email"
                  required
                  maxLength={120}
                  placeholder={dc.fieldEmailPh}
                  value={buyerEmail}
                  onChange={e => setBuyerEmail(e.target.value)}
                />
              </label>
            </div>

            <label className="sw-inquiry-field">
              <span>{dc.fieldBudget}</span>
              <input
                type="text"
                maxLength={80}
                placeholder={dc.fieldBudgetPh}
                value={budget}
                onChange={e => setBudget(e.target.value)}
              />
            </label>

            <label className="sw-inquiry-field">
              <span>{dc.fieldMsg}</span>
              <textarea
                rows={4}
                required
                maxLength={1200}
                placeholder={dc.fieldMsgPh}
                value={message}
                onChange={e => setMessage(e.target.value)}
              />
            </label>

            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={hp}
              onChange={e => setHp(e.target.value)}
              style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
              aria-hidden="true"
            />

            {powRequired && (
              <SwissPowCaptcha
                ref={powRef}
                scope="domain_inquiry"
                lang={language}
                compact
                disabled={submitting}
                highlighted={powHighlight}
                onTokenChange={setPowToken}
              />
            )}

            <footer className="sw-inquiry-foot">
              <button
                type="button"
                className="ps-btn-glass"
                onClick={() => setInquiryOpen(false)}
              >
                {dc.cancel}
              </button>
              <button type="submit" className="ps-btn-primary" disabled={submitting}>
                {submitting ? dc.submitting : dc.submit}
              </button>
            </footer>
          </form>
        </div>
      </dialog>
    </section>
  )
}
