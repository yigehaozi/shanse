import { createContext, useContext, useState } from 'react'
import { CONTACTS, TRANSLATIONS, getBrandDisplayName, type Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { localizeDefaultSiteDesc } from '../utils/i18n-identity'
import { COMMON_UI_I18N, MOBILE_UI_I18N, PAGES_I18N } from '../utils/i18n-pages'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { resolvePublicSiteHost } from '../utils/siteUrl'
import { LEGAL_UI_I18N } from '../legal/legalUiI18n'
import { Link } from '../router'
import { ContactIcon } from '../components/ContactIcon'
import { BrandMark } from '../components/BrandLogo'
import { ShareIcon } from '../components/ShareIcon'
import { ArrowUpIcon, ArrowUpRightIcon, ChevronDownIcon } from '../components/SwissIcons'
import { RssIcon } from './BlogIcons'
import { readCachedNavSnapshot } from './api'
import type { BlogBootstrap } from './types'

export interface SiteShareContextValue {
  openShare: () => void
  prefetchShare?: () => void
}

export const SiteShareContext = createContext<SiteShareContextValue | null>(null)

interface SiteFooterProps {
  language: Language
  bootstrap: BlogBootstrap | null
  onCopyEmail: () => void
  onCopyWechat: () => void
  onOpenShare?: () => void
  onPrefetchShare?: () => void
}

export function SiteFooter({
  language,
  bootstrap,
  onCopyEmail,
  onCopyWechat,
  onOpenShare,
  onPrefetchShare,
}: SiteFooterProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const shareCtx = useContext(SiteShareContext)
  const effectiveOpenShare = onOpenShare ?? shareCtx?.openShare
  const effectivePrefetchShare = onPrefetchShare ?? shareCtx?.prefetchShare
  const t = TRANSLATIONS[language]
  const b = BLOG_I18N[language]
  const cu = COMMON_UI_I18N[language]
  const mui = MOBILE_UI_I18N[language]
  const p = PAGES_I18N[language]
  const up = UPGRADE_I18N[language]
  const legalUi = LEGAL_UI_I18N[language] || LEGAL_UI_I18N.en
  const cachedNav =
    !bootstrap &&
    typeof window !== 'undefined' &&
    !(document.getElementById('root')?.hasAttribute('data-ssr') && !window.__WWWSS_INITIAL__)
      ? readCachedNavSnapshot()
      : null
  const siteTitle = getBrandDisplayName(bootstrap?.settings.siteTitle ?? cachedNav?.siteTitle, language)
  const siteHost = resolvePublicSiteHost(bootstrap).toUpperCase()
  const rawSiteDesc =
    bootstrap?.settings.siteDescription?.trim() ||
    bootstrap?.settings.siteSubtitle?.trim() ||
    ''
  const siteDesc = localizeDefaultSiteDesc(rawSiteDesc, language) || cu.footerTagline
  const navModules = bootstrap?.settings.navModules ?? cachedNav?.navModules
  const ecoEnabled = bootstrap
    ? bootstrap.settings.economy?.enabled !== false
    : (cachedNav?.economyEnabled ?? true)
  const arcadeEnabled = bootstrap
    ? ecoEnabled && bootstrap.settings.economy?.games?.enabled !== false
    : (cachedNav?.arcadeEnabled ?? true)
  const showCircles = navModules?.circles !== false
  const showShanshi = ecoEnabled && navModules?.shanshi !== false
  const showArcade = arcadeEnabled && navModules?.arcade !== false
  const showNotes = navModules?.notes !== false
  const showArchive = navModules?.archive !== false
  const showGuestbook = navModules?.guestbook !== false
  const showDomains = navModules?.domains !== false
  const showObservatory = navModules?.observatory !== false
  const showLinks = bootstrap
    ? (bootstrap.settings.friendLinks?.enabled ?? true)
    : (cachedNav?.friendLinksEnabled ?? true)
  const stats = bootstrap?.stats
  const year = new Date().getFullYear()
  const contactEmail = (
    bootstrap?.settings.contactEmail !== undefined
      ? bootstrap.settings.contactEmail
      : CONTACTS.email
  ).trim()
  const contactWechat = (
    bootstrap?.settings.contactWechat !== undefined
      ? bootstrap.settings.contactWechat
      : CONTACTS.wechat
  ).trim()

  const handleBackToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <footer className={`bl-footer${mobileNavOpen ? ' is-mobile-expanded' : ''}`}>
      <div className="bl-footer-grid">
        {/* Brand Colophon */}
        <div className="bl-footer-colophon">
          <div className="bl-footer-colophon-main">
            <div className="bl-footer-brand-row">
              <Link to="/" className="bl-footer-brand">
                <BrandMark size={18} />
                <strong>{siteTitle}</strong>
              </Link>
              <span className="bl-footer-code" aria-hidden="true">
                <span className="bl-footer-code-label">{b.home.indexTag}</span>
                <span className="bl-footer-code-sep">·</span>
                <span className="bl-footer-code-host">{siteHost}</span>
              </span>
            </div>

            <p className="bl-footer-desc">{siteDesc}</p>
          </div>

          <div className="bl-footer-actions">
            {contactEmail && (
              <button
                type="button"
                className="bl-footer-action-btn"
                onClick={onCopyEmail}
                data-sw-tip={contactEmail}
                data-sw-tip-code={cu.email}
                aria-label={`${cu.email}: ${contactEmail}`}
              >
                <ContactIcon kind="email" size={13} />
                <span>{cu.email}</span>
              </button>
            )}
            {contactWechat && (
              <button
                type="button"
                className="bl-footer-action-btn"
                onClick={onCopyWechat}
                data-sw-tip={contactWechat}
                data-sw-tip-code={cu.wechat}
                aria-label={`${cu.wechat}: ${contactWechat}`}
              >
                <ContactIcon kind="wechat" size={13} />
                <span>{cu.wechat}</span>
              </button>
            )}
            {effectiveOpenShare && (
              <button
                type="button"
                className="bl-footer-action-btn bl-footer-share-btn"
                onClick={effectiveOpenShare}
                onPointerEnter={effectivePrefetchShare}
                onFocus={effectivePrefetchShare}
                aria-label={t.share.ariaLabel}
              >
                <ShareIcon size={13} />
                <span>{t.share.button}</span>
              </button>
            )}
            <button
              type="button"
              className="bl-footer-action-btn bl-footer-top-btn"
              onClick={handleBackToTop}
              aria-label={p.reading.backToTop}
            >
              <ArrowUpIcon size={13} />
              <span>{p.reading.backToTop}</span>
            </button>
          </div>
        </div>

        {/* Mobile-only progressive disclosure bar for full footer directory */}
        <button
          type="button"
          className="bl-footer-mobile-toggle"
          aria-expanded={mobileNavOpen}
          onClick={() => setMobileNavOpen(v => !v)}
        >
          <span>{mui.footerMoreNav}</span>
          <ChevronDownIcon size={12} className="bl-footer-mobile-chevron" />
        </button>

        {/* 01 Publication & Independent Reading */}
        <nav className="bl-footer-col bl-footer-col-pub" aria-label={cu.footerContent}>
          <div className="bl-footer-col-head">
            <span className="bl-footer-col-idx">01</span>
            <span>{cu.footerContent}</span>
          </div>
          <ul className="bl-footer-list">
            <li>
              <Link to="/">{b.nav.blog}</Link>
            </li>
            <li>
              <Link to="/series">{up.seriesIndex.navLabel}</Link>
            </li>
            {showNotes && (
              <li>
                <Link to="/notes">{b.nav.notes}</Link>
              </li>
            )}
            {showArchive && (
              <li>
                <Link to="/archive">{b.nav.archive}</Link>
              </li>
            )}
            {showLinks && (
              <li>
                <Link to="/links">{b.nav.links}</Link>
              </li>
            )}
          </ul>
        </nav>

        {/* 02 Community & Interactive Spaces */}
        <nav className="bl-footer-col bl-footer-col-spaces" aria-label={cu.footerExplore}>
          <div className="bl-footer-col-head">
            <span className="bl-footer-col-idx">02</span>
            <span>{cu.footerExplore}</span>
          </div>
          <ul className="bl-footer-list">
            {showCircles && (
              <li>
                <Link to="/forum">{b.nav.circles}</Link>
              </li>
            )}
            {showShanshi && (
              <li>
                <Link to="/shanshi">{b.nav.shanshi}</Link>
              </li>
            )}
            {showArcade && (
              <li>
                <Link to="/arcade">{b.nav.arcade}</Link>
              </li>
            )}
            {showGuestbook && (
              <li>
                <Link to="/guestbook">{b.nav.guestbook}</Link>
              </li>
            )}
            {showDomains && (
              <li>
                <Link to="/domains">{b.nav.domains}</Link>
              </li>
            )}
            {showObservatory && (
              <li>
                <Link to="/observatory">{b.nav.observatory}</Link>
              </li>
            )}
          </ul>
        </nav>

        {/* 03 Machine-Readable Feeds & Indexing */}
        <nav className="bl-footer-col bl-footer-col-protocol" aria-label={cu.footerProtocol}>
          <div className="bl-footer-col-head">
            <span className="bl-footer-col-idx">03</span>
            <span>{cu.footerProtocol}</span>
          </div>
          <ul className="bl-footer-list">
            <li>
              <a href="/rss.xml" target="_blank" rel="noreferrer" className="bl-footer-icon-link">
                <RssIcon size={12} />
                <span>RSS</span>
              </a>
            </li>
            <li>
              <a href="/feed.json" target="_blank" rel="noreferrer">
                JSON Feed
              </a>
            </li>
            <li>
              <a href="/links.opml" target="_blank" rel="noreferrer">
                OPML
              </a>
            </li>
            <li>
              <a href="/llms.txt" target="_blank" rel="noreferrer">
                llms.txt
              </a>
            </li>
            <li>
              <a href="/sitemap.xml" target="_blank" rel="noreferrer">
                {cu.sitemap}
              </a>
            </li>
          </ul>
        </nav>

        {/* 04 Site Dossier, Legal Policies & Admin */}
        <nav className="bl-footer-col bl-footer-col-legal" aria-label={cu.footerLegal}>
          <div className="bl-footer-col-head">
            <span className="bl-footer-col-idx">04</span>
            <span>{cu.footerLegal}</span>
          </div>
          <ul className="bl-footer-list">
            <li>
              <Link to="/about">{cu.footerAbout}</Link>
            </li>
            <li>
              <Link to="/terms">{legalUi.docs.terms}</Link>
            </li>
            <li>
              <Link to="/privacy">{legalUi.docs.privacy}</Link>
            </li>
            <li>
              <Link to="/rules">{legalUi.docs.rules}</Link>
            </li>
            <li>
              <a href="/admin/" className="bl-footer-icon-link">
                <span>{cu.admin}</span>
                <ArrowUpRightIcon size={11} />
              </a>
            </li>
          </ul>
        </nav>
      </div>

      {/* Architectural Colophon Base Strip */}
      <div className="bl-footer-bottom">
        <div className="bl-footer-meta">
          <span className="bl-footer-signal" aria-hidden="true" />
          <span className="bl-footer-copy">
            © {year} {siteTitle}
          </span>
          <span className="bl-footer-sep" aria-hidden="true" />
          <span className="bl-footer-tagline">{cu.footerTagline}</span>
          <span className="bl-footer-sep bl-footer-sep-legal" aria-hidden="true" />
          <nav className="bl-footer-legal" aria-label={legalUi.hubEyebrow}>
            <Link to="/terms">{legalUi.docs.terms}</Link>
            <Link to="/privacy">{legalUi.docs.privacy}</Link>
            <Link to="/rules">{legalUi.docs.rules}</Link>
          </nav>
        </div>

        {stats && (
          <div className="bl-footer-telemetry" aria-label="Site metrics">
            <span className="bl-footer-stat">
              <strong>{stats.posts}</strong>
              <span>{b.home.articlesUnit}</span>
            </span>
            {typeof stats.notes === 'number' && showNotes && (
              <span className="bl-footer-stat">
                <strong>{stats.notes}</strong>
                <span>{b.nav.notes}</span>
              </span>
            )}
            {showGuestbook && (
              <span className="bl-footer-stat">
                <strong>{stats.guestbook}</strong>
                <span>{b.nav.guestbook}</span>
              </span>
            )}
            {showLinks && (
              <span className="bl-footer-stat">
                <strong>{stats.links}</strong>
                <span>{b.nav.links}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </footer>
  )
}
