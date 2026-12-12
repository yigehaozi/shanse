import { useEffect, useMemo, useState } from 'react'
import { SiteFooter } from '../blog/SiteFooter'
import type { BlogBootstrap } from '../blog/types'
import { ContactIcon } from '../components/ContactIcon'
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CipherLockIcon,
  CopyDocIcon,
  CopyIcon,
  DebateScaleIcon,
  HistoryIcon,
  IdCardIcon,
  InboxIcon,
  InfoSquareIcon,
  LedgerIcon,
  NavShieldIcon,
  OutlineIcon,
  PrinterIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { Link } from '../router'
import { CONTACTS, getBrandDisplayName, type Language } from '../utils/constants'
import { resolvePublicSiteHost, resolvePublicSiteUrl, resolveUmamiHost } from '../utils/siteUrl'
import { LegalLiveTables } from './LegalLiveTables'
import { loadLegalBundle } from './legalLoader'
import {
  LEGAL_EFFECTIVE_DATE,
  LEGAL_POLICY_VERSION,
  LEGAL_UPDATED_DATE,
  interpolateLegal,
  type LegalCallout,
  type LegalDocKind,
  type LegalDocument,
  type LegalSiteContext,
  type LegalTable,
} from './legalTypes'
import { LEGAL_UI_I18N } from './legalUiI18n'
import '../blog/blog.css'
import './legal.css'

const DOC_ORDER: readonly LegalDocKind[] = ['terms', 'privacy', 'rules']

function readUmamiDisabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem('umami.disabled') === '1'
  } catch {
    return false
  }
}

function docIcon(kind: LegalDocKind, size = 13) {
  if (kind === 'privacy') return <NavShieldIcon size={size} />
  if (kind === 'rules') return <DebateScaleIcon size={size} />
  return <CopyDocIcon size={size} />
}

interface LegalPageProps {
  docKind: LegalDocKind
  language: Language
  bootstrap: BlogBootstrap | null
  onCopyEmail: () => void
  onCopyWechat: () => void
}

export function LegalPage({
  docKind,
  language,
  bootstrap,
  onCopyEmail,
  onCopyWechat,
}: LegalPageProps) {
  const ui = LEGAL_UI_I18N[language] || LEGAL_UI_I18N.en
  const [doc, setDoc] = useState<LegalDocument | null>(null)
  const [activeId, setActiveId] = useState('')
  const [umamiDisabled, setUmamiDisabled] = useState<boolean>(readUmamiDisabled)
  const [changelogOpen, setChangelogOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.hash === '#legal-changelog',
  )

  const siteCtx = useMemo<LegalSiteContext>(() => {
    const siteTitle = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    const siteUrl = resolvePublicSiteUrl(bootstrap)
    const siteHost = resolvePublicSiteHost(bootstrap)
    const umamiHost = resolveUmamiHost(bootstrap)
    const contactEmail =
      (bootstrap?.settings.contactEmail !== undefined ? bootstrap.settings.contactEmail : CONTACTS.email).trim() ||
      CONTACTS.email
    const currencySymbol = bootstrap?.settings.economy?.currencySymbol || 'SS'
    return { siteTitle, siteUrl, siteHost, umamiHost, contactEmail, currencySymbol }
  }, [bootstrap, language])

  useEffect(() => {
    setChangelogOpen(typeof window !== 'undefined' && window.location.hash === '#legal-changelog')
  }, [docKind])

  useEffect(() => {
    let active = true
    void loadLegalBundle(language).then((bundle) => {
      if (!active) return
      const next = bundle[docKind]
      setDoc(next)
      setActiveId(next.sections[0]?.id || '')
    })
    return () => {
      active = false
    }
  }, [language, docKind])

  useEffect(() => {
    const title = ui.docs[docKind]
    document.title = `${title} · ${siteCtx.siteTitle}`
  }, [docKind, ui.docs, siteCtx.siteTitle])

  useEffect(() => {
    if (!doc) return
    const hash = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : ''
    if (hash) {
      const target = document.getElementById(hash)
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
        setActiveId(hash)
      }
    }
    const nodes = doc.sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => Boolean(el))
    if (!nodes.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id)
          }
        }
      },
      { rootMargin: '-84px 0px -68% 0px', threshold: 0 },
    )
    nodes.forEach((n) => observer.observe(n))
    return () => observer.disconnect()
  }, [doc])

  const handleCopyDocLink = () => {
    const url = `${siteCtx.siteUrl}/${docKind}`
    void navigator.clipboard?.writeText(url).then(
      () => toast.info(ui.linkCopied, 2200),
      () => toast.info(url, 2200),
    )
  }

  const handleCopySectionAnchor = (sectionId: string) => {
    const url = `${siteCtx.siteUrl}/${docKind}#${sectionId}`
    void navigator.clipboard?.writeText(url).then(
      () => toast.info(ui.linkCopied, 2000),
      () => toast.info(url, 2000),
    )
  }

  const handleToggleUmami = () => {
    const next = !umamiDisabled
    try {
      if (next) {
        window.localStorage.setItem('umami.disabled', '1')
      } else {
        window.localStorage.removeItem('umami.disabled')
      }
    } catch {
      /* ignore private mode storage error */
    }
    setUmamiDisabled(next)
    if (next) {
      toast.success(ui.umamiToastDisabled, 3200)
    } else {
      toast.info(ui.umamiToastEnabled, 2800)
    }
  }

  const t = (raw: string) => interpolateLegal(raw, siteCtx)

  const renderTable = (tbl: LegalTable, key: string) => {
    const monoSet = new Set(tbl.monoCols || [])
    return (
      <div key={key} className="lg-table-block">
        {tbl.caption && <div className="lg-table-caption">{t(tbl.caption)}</div>}
        <div className="lg-table-wrap">
          <table className="lg-table">
            <thead>
              <tr>
                {tbl.headers.map((h, hIdx) => (
                  <th key={hIdx}>{t(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tbl.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className={monoSet.has(cIdx) ? 'is-mono' : undefined}>
                      {t(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  const renderCallout = (callout: LegalCallout, key: string) => (
    <div key={key} className={`lg-callout is-${callout.tone}`} role="note">
      <div className="lg-callout-head">
        {callout.tone === 'warning' ? <AlertTriangleIcon size={14} /> : <InfoSquareIcon size={14} />}
        <strong>{t(callout.title)}</strong>
      </div>
      <p>{t(callout.body)}</p>
    </div>
  )

  const otherDocs = DOC_ORDER.filter((k) => k !== docKind)

  return (
    <main id="main-content" className="bl-page lg-page">
      <div className="bl-container">
        {/* Top Masthead & Equal-Height Document Switcher Bar */}
        <header className="lg-hero">
          <div className="lg-hero-bar">
            <nav className="lg-doc-tabs" aria-label={ui.hubEyebrow}>
              {DOC_ORDER.map((kind) => {
                const isActive = kind === docKind
                return (
                  <Link
                    key={kind}
                    to={`/${kind}`}
                    className={`lg-doc-tab${isActive ? ' is-active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {docIcon(kind, 13)}
                    <span>{ui.docs[kind]}</span>
                  </Link>
                )
              })}
            </nav>

            <div className="lg-hero-actions">
              <button type="button" className="lg-action-btn" onClick={handleCopyDocLink}>
                <CopyIcon size={13} />
                <span>{ui.copyLink}</span>
              </button>
              <button type="button" className="lg-action-btn" onClick={() => window.print()}>
                <PrinterIcon size={13} />
                <span>{ui.printDoc}</span>
              </button>
            </div>
          </div>

          <div className="lg-hero-main">
            <div className="lg-hero-eyebrow">
              <span>{doc?.code || 'DOC'}</span>
              <span className="lg-dot" aria-hidden="true" />
              <span>{ui.hubEyebrow}</span>
            </div>
            <h1 className="lg-title">{doc ? t(doc.title) : ui.docs[docKind]}</h1>
            {doc && <p className="lg-lead">{t(doc.lead)}</p>}

            <div className="lg-meta-strip">
              <span className="lg-meta-chip is-accent">
                <span>{ui.versionLabel}</span>
                <strong>v{LEGAL_POLICY_VERSION}</strong>
              </span>
              <span className="lg-meta-chip">
                <span>{ui.effectiveLabel}</span>
                <strong>{LEGAL_EFFECTIVE_DATE}</strong>
              </span>
              <span className="lg-meta-chip">
                <span>{ui.updatedLabel}</span>
                <strong>{LEGAL_UPDATED_DATE}</strong>
              </span>
            </div>
          </div>
        </header>

        {!doc ? (
          <div className="lg-skeleton" aria-busy="true">
            <div className="bl-skel-bar" style={{ width: '32%', height: 22 }} />
            <div className="bl-skel-bar" style={{ width: '88%', height: 14 }} />
            <div className="bl-skel-bar" style={{ width: '74%', height: 14 }} />
          </div>
        ) : (
          <div className="lg-layout">
            {/* Desktop Sticky Left Rail: TOC + Legal Contact Card */}
            <aside className="lg-aside">
              <div className="lg-aside-card">
                <div className="lg-aside-head">
                  <OutlineIcon size={12} />
                  <h2>{ui.tocTitle}</h2>
                </div>
                <nav className="lg-toc-list" aria-label={ui.tocTitle}>
                  {doc.sections.map((sec) => (
                    <a
                      key={sec.id}
                      href={`#${sec.id}`}
                      className={`lg-toc-link${activeId === sec.id ? ' is-active' : ''}`}
                      onClick={(e) => {
                        e.preventDefault()
                        document.getElementById(sec.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        setActiveId(sec.id)
                      }}
                    >
                      <span className="lg-toc-num">{sec.num}</span>
                      <span className="lg-toc-text">{t(sec.title)}</span>
                    </a>
                  ))}
                  <a
                    href="#legal-changelog"
                    className={`lg-toc-link${activeId === 'legal-changelog' ? ' is-active' : ''}`}
                    onClick={(e) => {
                      e.preventDefault()
                      setChangelogOpen(true)
                      setActiveId('legal-changelog')
                      requestAnimationFrame(() => {
                        document.getElementById('legal-changelog')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      })
                    }}
                  >
                    <span className="lg-toc-num">
                      <HistoryIcon size={11} />
                    </span>
                    <span className="lg-toc-text">{ui.changelogTitle}</span>
                  </a>
                </nav>
              </div>

              <div className="lg-aside-card lg-contact-card">
                <div className="lg-aside-head">
                  <ContactIcon kind="email" size={12} />
                  <h2>{ui.contactTitle}</h2>
                </div>
                <p className="lg-contact-desc">{ui.contactDesc}</p>
                <button type="button" className="lg-contact-btn" onClick={onCopyEmail}>
                  <CopyIcon size={12} />
                  <span>{siteCtx.contactEmail}</span>
                </button>
              </div>
            </aside>

            {/* Main Structured Legal Body */}
            <article className="lg-main">
              {/* Mobile / Tablet Collapsible TOC */}
              <details className="lg-mobile-toc">
                <summary>
                  <span className="lg-mobile-toc-title">
                    <OutlineIcon size={13} />
                    <span>
                      {ui.tocTitle} ({doc.sections.length})
                    </span>
                  </span>
                  <ChevronDownIcon size={11} className="lg-mobile-toc-chev" />
                </summary>
                <div className="lg-mobile-toc-body">
                  {doc.sections.map((sec) => (
                    <a
                      key={sec.id}
                      href={`#${sec.id}`}
                      className={`lg-toc-link${activeId === sec.id ? ' is-active' : ''}`}
                      onClick={(e) => {
                        e.preventDefault()
                        document.getElementById(sec.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        setActiveId(sec.id)
                      }}
                    >
                      <span className="lg-toc-num">{sec.num}</span>
                      <span className="lg-toc-text">{t(sec.title)}</span>
                    </a>
                  ))}
                </div>
              </details>

              {/* Key Takeaways Box */}
              <section className="lg-takeaways" aria-label={ui.takeawaysTitle}>
                <div className="lg-takeaways-head">
                  <InfoSquareIcon size={14} />
                  <h2>{ui.takeawaysTitle}</h2>
                </div>
                <ul className="lg-takeaways-list">
                  {doc.takeaways.map((item, idx) => (
                    <li key={idx}>
                      <span className="lg-takeaway-mark" aria-hidden="true">
                        <CheckIcon size={11} />
                      </span>
                      <span>{t(item)}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Numbered Legal Chapters */}
              <div className="lg-sections">
                {doc.sections.map((sec) => (
                  <section key={sec.id} id={sec.id} className="lg-section">
                    <header className="lg-sec-head">
                      <span className="lg-sec-num">{sec.num}</span>
                      <h2 className="lg-sec-title">{t(sec.title)}</h2>
                      <button
                        type="button"
                        className="lg-sec-anchor"
                        onClick={() => handleCopySectionAnchor(sec.id)}
                        aria-label={`${ui.copyLink}: ${t(sec.title)}`}
                        data-sw-tip={ui.copyLink}
                      >
                        <CopyIcon size={12} />
                      </button>
                    </header>

                    <div className="lg-sec-body">
                      {sec.paragraphs.map((para, pIdx) => (
                        <p key={pIdx}>{t(para)}</p>
                      ))}

                      {sec.bullets && sec.bullets.length > 0 && (
                        <ul className="lg-bullets">
                          {sec.bullets.map((bItem, bIdx) => (
                            <li key={bIdx}>{t(bItem)}</li>
                          ))}
                        </ul>
                      )}

                      {sec.subsections && sec.subsections.length > 0 && (
                        <div className="lg-subsecs">
                          {sec.subsections.map((sub, sIdx) => (
                            <div key={sIdx} className="lg-subsec">
                              <h3 className="lg-subsec-title">{t(sub.title)}</h3>
                              {sub.paragraphs?.map((pText, pIdx) => (
                                <p key={pIdx}>{t(pText)}</p>
                              ))}
                              {sub.bullets && sub.bullets.length > 0 && (
                                <ul className="lg-bullets">
                                  {sub.bullets.map((bItem, bIdx) => (
                                    <li key={bIdx}>{t(bItem)}</li>
                                  ))}
                                </ul>
                              )}
                              {sub.table && renderTable(sub.table, `${sec.id}-sub-${sIdx}-tbl`)}
                              {sub.callout && renderCallout(sub.callout, `${sec.id}-sub-${sIdx}-co`)}
                            </div>
                          ))}
                        </div>
                      )}

                      {sec.table && renderTable(sec.table, `${sec.id}-tbl`)}

                      {sec.tables && sec.tables.map((tbl, tIdx) => renderTable(tbl, `${sec.id}-tbl-${tIdx}`))}

                      {/* Live-Synced Economy, 30-Level Ladder, Sinks & Arcade Rule Tables */}
                      {(sec.widget === 'live-earn-table' ||
                        sec.widget === 'live-level-ladder' ||
                        sec.widget === 'live-sinks-table' ||
                        sec.widget === 'live-arcade-table') && (
                        <LegalLiveTables
                          kind={sec.widget}
                          language={language}
                          bootstrap={bootstrap}
                          currencySymbol={siteCtx.currencySymbol}
                        />
                      )}

                      {sec.callout && renderCallout(sec.callout, `${sec.id}-co`)}

                      {/* Privacy Page Interactive Widget 1: Self-Hosted Umami Opt-Out Switch */}
                      {sec.widget === 'umami-optout' && (
                        <div className={`lg-widget-card${umamiDisabled ? ' is-disabled' : ''}`}>
                          <div className="lg-widget-copy">
                            <div className="lg-widget-title">
                              <NavShieldIcon size={14} />
                              <strong>{ui.umamiTitle}</strong>
                            </div>
                            <p>{t(ui.umamiDesc)}</p>
                            <span className={`lg-widget-status${umamiDisabled ? ' is-off' : ' is-on'}`}>
                              <span className="lg-status-dot" aria-hidden="true" />
                              <span>{umamiDisabled ? ui.umamiStatusDisabled : ui.umamiStatusEnabled}</span>
                            </span>
                          </div>
                          <button
                            type="button"
                            className={`lg-widget-btn${umamiDisabled ? ' is-secondary' : ' is-primary'}`}
                            onClick={handleToggleUmami}
                          >
                            {umamiDisabled ? ui.umamiBtnEnable : ui.umamiBtnDisable}
                          </button>
                        </div>
                      )}

                      {/* Privacy Page Interactive Widget 2: Self-Service Rights Shortcuts */}
                      {sec.widget === 'privacy-rights' && (
                        <div className="lg-rights-box">
                          <div className="lg-rights-head">{ui.rightsTitle}</div>
                          <div className="lg-rights-grid">
                            <Link to="/me?tab=profile" className="lg-right-link">
                              <IdCardIcon size={14} />
                              <span>{ui.rightsProfile}</span>
                              <ArrowRightIcon size={12} className="lg-right-arrow" />
                            </Link>
                            <Link to="/me?tab=security" className="lg-right-link">
                              <CipherLockIcon size={14} />
                              <span>{ui.rightsSecurity}</span>
                              <ArrowRightIcon size={12} className="lg-right-arrow" />
                            </Link>
                            <Link to="/me?tab=prefs" className="lg-right-link">
                              <InboxIcon size={14} />
                              <span>{ui.rightsPrefs}</span>
                              <ArrowRightIcon size={12} className="lg-right-arrow" />
                            </Link>
                            <Link to="/me?tab=wallet" className="lg-right-link">
                              <LedgerIcon size={14} />
                              <span>{ui.rightsWallet}</span>
                              <ArrowRightIcon size={12} className="lg-right-arrow" />
                            </Link>
                          </div>
                        </div>
                      )}
                    </div>
                  </section>
                ))}
              </div>

              {/* Revision Changelog (collapsed by default to stay compact as history grows) */}
              <section
                id="legal-changelog"
                className={`lg-changelog${changelogOpen ? ' is-open' : ''}`}
                aria-labelledby="legal-changelog-heading"
              >
                <button
                  type="button"
                  className="lg-changelog-toggle"
                  aria-expanded={changelogOpen}
                  aria-controls="legal-changelog-body"
                  onClick={() => setChangelogOpen((prev) => !prev)}
                >
                  <span className="lg-changelog-head">
                    <HistoryIcon size={13} />
                    <h2 id="legal-changelog-heading">{ui.changelogTitle}</h2>
                    {doc.changelog[0] && (
                      <span className="lg-changelog-ver-pill">v{doc.changelog[0].version}</span>
                    )}
                  </span>
                  <span className="lg-changelog-toggle-meta">
                    <span className="lg-changelog-count-pill">{ui.changelogCount(doc.changelog.length)}</span>
                    <span className="lg-changelog-action-pill">
                      <span>{changelogOpen ? ui.changelogCollapse : ui.changelogExpand}</span>
                      <ChevronDownIcon size={11} className="lg-changelog-chev" />
                    </span>
                  </span>
                </button>
                <div id="legal-changelog-body" className="lg-changelog-body" hidden={!changelogOpen}>
                  <ol className="lg-changelog-list">
                    {doc.changelog.map((entry) => (
                      <li key={`${entry.version}-${entry.date}`} className="lg-changelog-item">
                        <div className="lg-changelog-meta">
                          <span className="lg-changelog-ver">v{entry.version}</span>
                          <span className="lg-changelog-date">{entry.date}</span>
                        </div>
                        <p>{t(entry.summary)}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>

              {/* Related Policies Cross-Links */}
              <section className="lg-related" aria-label={ui.relatedTitle}>
                <div className="lg-related-head">{ui.relatedTitle}</div>
                <div className="lg-related-grid">
                  {otherDocs.map((kind) => (
                    <Link key={kind} to={`/${kind}`} className="lg-related-card">
                      <span className="lg-related-ico">{docIcon(kind, 15)}</span>
                      <span className="lg-related-title">{ui.docs[kind]}</span>
                      <ArrowRightIcon size={13} className="lg-related-arrow" />
                    </Link>
                  ))}
                </div>
              </section>
            </article>
          </div>
        )}

        <SiteFooter
          language={language}
          bootstrap={bootstrap}
          onCopyEmail={onCopyEmail}
          onCopyWechat={onCopyWechat}
        />
      </div>
    </main>
  )
}
