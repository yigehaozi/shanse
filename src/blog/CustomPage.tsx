import { useEffect, useRef, useState } from 'react'
import { CONTACTS, getBrandDisplayName, getLocaleTag, type Language } from '../utils/constants'
import { useThemeSkin, type ThemeSkin } from '../hooks/useTheme'
import { BLOG_I18N } from '../utils/i18n-blog'
import { localizeDefaultSiteDesc, UTILITY_UI_I18N } from '../utils/i18n-identity'
import { COMMON_UI_I18N, MOBILE_UI_I18N, PAGES_I18N } from '../utils/i18n-pages'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { Link } from '../router'
import { BrandLogo, BrandMark } from '../components/BrandLogo'
import { RoleBadge } from '../components/RoleBadge'
import { UidBadge } from '../components/UidBadge'
import { ContactIcon } from '../components/ContactIcon'
import { toast } from '../components/SwissToast'
import { ErrorPage } from '../components/ErrorPage'
import { ArrowUpRightIcon, ChevronDownIcon } from '../components/SwissIcons'
import { GuestbookAvatar } from '../guestbook/shared'
import { FloatingRail } from './FloatingRail'
import { ImageLightbox, type LightboxState } from './ImageLightbox'
import { ListIcon, RssIcon } from './BlogIcons'
import { SiteFooter } from './SiteFooter'
import { consumeInitialRouteData, fetchCustomPage } from './api'
import { beginAjaxActivity, getAjaxCache, setAjaxCache } from '../utils/ajaxCache'
import {
  captureReadingPosition,
  computeRestoreY,
  findActiveHeadingId,
  hasSignificantPosition,
  readSessionPosition,
  registerBeforeRouteLeaveFlush,
  releaseScrollRestoreShield,
  resolveHashTargetY,
  shouldAutoRestoreScroll,
  startStabilizedRestore,
  useIsomorphicLayoutEffect,
  writeSessionPosition,
} from './readingPosition'
import type { BlogBootstrap, PublicPage } from './types'
import './prose.css'
import './blog.css'

interface SwatchItem {
  name: string
  token: string
  hex: string
}

interface SkinSpecimen {
  light: readonly SwatchItem[]
  dark: readonly SwatchItem[]
  signal: readonly SwatchItem[]
  radius: string
  grid: string
}

const SKIN_SPECIMENS: Record<ThemeSkin, SkinSpecimen> = {
  swiss: {
    light: [
      { name: 'Paper Canvas', token: '--bg', hex: '#FCFCFA' },
      { name: 'Paper Elevated', token: '--bg-elevated', hex: '#F0F0EA' },
      { name: 'Surface Pure', token: '--surface', hex: '#FFFFFF' },
      { name: 'Hairline', token: '--line', hex: '#D8D8D0' },
      { name: 'Ink Primary', token: '--ink', hex: '#101010' },
    ],
    dark: [
      { name: 'Carbon Canvas', token: '--bg', hex: '#101010' },
      { name: 'Carbon Elevated', token: '--bg-elevated', hex: '#171715' },
      { name: 'Carbon Surface', token: '--surface', hex: '#141413' },
      { name: 'Hairline', token: '--line', hex: '#282825' },
      { name: 'Ink Primary', token: '--ink', hex: '#FCFCFA' },
    ],
    signal: [
      { name: 'Vermilion Signal', token: '--accent', hex: '#FF4D00' },
      { name: 'Vermilion Bright', token: '--accent-bright', hex: '#FF6A2B' },
      { name: 'Danger (Light)', token: '--danger', hex: '#D22B1E' },
      { name: 'Danger (Dark)', token: '--danger', hex: '#E83E30' },
    ],
    radius: '0px',
    grid: '1px / 2px',
  },
  minimal: {
    light: [
      { name: 'Mist Canvas', token: '--bg', hex: '#F8F9FB' },
      { name: 'Mist Elevated', token: '--bg-elevated', hex: '#F1F3F6' },
      { name: 'Surface Pure', token: '--surface', hex: '#FFFFFF' },
      { name: 'Hairline', token: '--line', hex: '#E4E7EE' },
      { name: 'Ink Primary', token: '--ink', hex: '#18181B' },
    ],
    dark: [
      { name: 'Slate Canvas', token: '--bg', hex: '#0F1115' },
      { name: 'Slate Elevated', token: '--bg-elevated', hex: '#161920' },
      { name: 'Slate Surface', token: '--surface', hex: '#171A21' },
      { name: 'Hairline', token: '--line', hex: '#252A34' },
      { name: 'Ink Primary', token: '--ink', hex: '#F1F3F7' },
    ],
    signal: [
      { name: 'Indigo (Light)', token: '--accent', hex: '#3B5BDB' },
      { name: 'Indigo (Dark)', token: '--accent', hex: '#748FFC' },
      { name: 'Danger (Light)', token: '--danger', hex: '#D9383A' },
      { name: 'Danger (Dark)', token: '--danger', hex: '#F06565' },
    ],
    radius: '8px / 12px',
    grid: '1px',
  },
  paper: {
    light: [
      { name: 'Warm Paper', token: '--bg', hex: '#F6F1E7' },
      { name: 'Paper Elevated', token: '--bg-elevated', hex: '#EDE6D8' },
      { name: 'Parchment Surface', token: '--surface', hex: '#FBF8F1' },
      { name: 'Hairline', token: '--line', hex: '#DFD6C5' },
      { name: 'Ink Primary', token: '--ink', hex: '#26211B' },
    ],
    dark: [
      { name: 'Espresso Canvas', token: '--bg', hex: '#171411' },
      { name: 'Espresso Elevated', token: '--bg-elevated', hex: '#1F1B17' },
      { name: 'Espresso Surface', token: '--surface', hex: '#211D18' },
      { name: 'Hairline', token: '--line', hex: '#332C24' },
      { name: 'Ink Primary', token: '--ink', hex: '#EDE5D8' },
    ],
    signal: [
      { name: 'Pine Ink (Light)', token: '--accent', hex: '#2B6A56' },
      { name: 'Pine Ink (Dark)', token: '--accent', hex: '#58B392' },
      { name: 'Danger (Light)', token: '--danger', hex: '#B83B2E' },
      { name: 'Danger (Dark)', token: '--danger', hex: '#E06356' },
    ],
    radius: '5px / 8px',
    grid: '1px',
  },
}

interface CustomPageProps {
  slug: string
  language: Language
  bootstrap: BlogBootstrap | null
  onOpenShare: (payload: { url: string; title: string; description?: string; coverUrl?: string | null }) => void
  onOpenSearch?: () => void
  onCopyEmail: () => void
  onCopyWechat: () => void
}

export function CustomPage({
  slug,
  language,
  bootstrap,
  onOpenShare,
  onOpenSearch,
  onCopyEmail,
  onCopyWechat,
}: CustomPageProps) {
  const b = BLOG_I18N[language]
  const d = PAGES_I18N[language].dossier
  const r = PAGES_I18N[language].reading
  const cu = COMMON_UI_I18N[language]
  const up = UPGRADE_I18N[language]
  const skin = useThemeSkin()
  const specimen = SKIN_SPECIMENS[skin] ?? SKIN_SPECIMENS.swiss
  const locale = getLocaleTag(language)
  const [page, setPage] = useState<PublicPage | null>(() => {
    const init = consumeInitialRouteData(`/${slug}`) || consumeInitialRouteData(`/p/${slug}`)
    if (init?.page) {
      setAjaxCache(`blog:page:${slug}`, init.page, 180_000)
      return init.page
    }
    return slug !== '__404__' ? getAjaxCache<PublicPage>(`blog:page:${slug}`, { allowStale: true }) : null
  })
  const [loading, setLoading] = useState(!page && slug !== '__404__')
  const [notFound, setNotFound] = useState(slug === '__404__')
  const [activeHeading, setActiveHeading] = useState('')
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const [mobileDossierOpen, setMobileDossierOpen] = useState(false)
  const proseRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setActiveHeading('')
    if (slug === '__404__') {
      setNotFound(true)
      setLoading(false)
      return
    }
    if (page && page.slug === slug) return
    const cached = getAjaxCache<PublicPage>(`blog:page:${slug}`, { allowStale: true })
    if (cached) {
      setPage(cached)
      setLoading(false)
      setNotFound(false)
    } else if (!page) {
      setLoading(true)
    }
    const controller = new AbortController()
    const doneAjax = beginAjaxActivity()
    setNotFound(false)
    fetchCustomPage(slug, controller.signal)
      .then(res => {
        if (!controller.signal.aborted) {
          setAjaxCache(`blog:page:${slug}`, res.page, 180_000)
          setPage(res.page)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPage(null)
          setNotFound(true)
        }
      })
      .finally(() => {
        doneAjax()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [slug])

  useEffect(() => {
    if (!page) return
    document.title = `${page.title} · ${getBrandDisplayName(bootstrap?.settings.siteTitle, language)}`
    const el = proseRef.current
    if (!el) return
    let cancelled = false
    void import('./markdown').then(m => {
      if (!cancelled && proseRef.current) {
        m.enhanceProseDom(
          proseRef.current,
          {
            copy: b.post.copyCode,
            copied: b.post.copiedCode,
            copyHeadingAria: r.copyHeadingAria,
            footnoteLabel: UTILITY_UI_I18N[language].footnoteLabel,
            detailsFallback: UTILITY_UI_I18N[language].detailsFallback,
            wrap: up.code.wrap,
            unwrap: up.code.unwrap,
            expandLines: up.code.expandLines,
            collapseLines: up.code.collapseLines,
            diagramTab: up.code.diagramTab,
            sourceTab: up.code.sourceTab,
            diagramBadge: up.code.diagramBadge,
          },
          (_src, _alt, index, all) => setLightbox({ items: all, index }),
          () => toast.info(r.anchorCopied, 2000),
        )
      }
    })

    const headings = Array.from(el.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]'))
    if (!headings.length) {
      return () => {
        cancelled = true
      }
    }
    setActiveHeading(prev => prev || headings[0].id)
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveHeading(entry.target.id)
        }
      },
      { rootMargin: '-72px 0px -70% 0px', threshold: 0 },
    )
    headings.forEach(h => observer.observe(h))
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [page, bootstrap?.settings.siteTitle, b.post.copyCode, b.post.copiedCode, r.copyHeadingAria, r.anchorCopied])

  useIsomorphicLayoutEffect(() => {
    if (notFound) {
      releaseScrollRestoreShield()
      return
    }
    if (!page) return
    const pageRouteKey = `/${page.slug}`
    const mountedPathname = window.location.pathname
    let restoring = false
    let saveTimer: number | null = null
    let stopRestore: (() => void) | null = null
    const prevRestoration =
      typeof window !== 'undefined' && 'scrollRestoration' in window.history
        ? window.history.scrollRestoration
        : null
    if (prevRestoration && prevRestoration !== 'manual') {
      try {
        window.history.scrollRestoration = 'manual'
      } catch {
        /* ignore */
      }
    }

    const flush = () => {
      if (restoring) return
      if (window.location.pathname !== mountedPathname) return
      writeSessionPosition(pageRouteKey, captureReadingPosition(proseRef.current))
    }

    const sessionSnap = readSessionPosition(pageRouteKey)
    const currentHash = window.location.hash || ''
    const canAutoRestore = shouldAutoRestoreScroll(sessionSnap)
    const hasExplicitDifferentHash = Boolean(
      currentHash && (!sessionSnap || (sessionSnap.hash || '') !== currentHash),
    )

    if (hasExplicitDifferentHash) {
      restoring = true
      stopRestore = startStabilizedRestore({
        getTargetY: () => resolveHashTargetY(currentHash),
        proseEl: proseRef.current,
        onApplied: () => {
          releaseScrollRestoreShield()
          const headingId = findActiveHeadingId(proseRef.current)
          if (headingId) setActiveHeading(headingId)
        },
        onEnd: () => {
          restoring = false
        },
      })
      releaseScrollRestoreShield()
    } else if (canAutoRestore && hasSignificantPosition(sessionSnap)) {
      restoring = true
      stopRestore = startStabilizedRestore({
        getTargetY: () => computeRestoreY(sessionSnap, proseRef.current),
        proseEl: proseRef.current,
        onApplied: () => {
          releaseScrollRestoreShield()
          const headingId = findActiveHeadingId(proseRef.current)
          if (headingId) setActiveHeading(headingId)
        },
        onEnd: () => {
          restoring = false
        },
      })
      releaseScrollRestoreShield()
    } else {
      releaseScrollRestoreShield()
    }

    const onScroll = () => {
      if (restoring) return
      if (saveTimer) window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(flush, 120)
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush()
    }

    const unregisterLeaveFlush = registerBeforeRouteLeaveFlush(flush)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      unregisterLeaveFlush()
      flush()
      stopRestore?.()
      restoring = false
      if (saveTimer) window.clearTimeout(saveTimer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (prevRestoration && 'scrollRestoration' in window.history) {
        try {
          window.history.scrollRestoration = prevRestoration
        } catch {
          /* ignore */
        }
      }
    }
  }, [page?.slug, notFound])

  useEffect(() => {
    if (notFound) {
      document.title = `404 · ${getBrandDisplayName(bootstrap?.settings.siteTitle, language)}`
    }
  }, [notFound, bootstrap?.settings.siteTitle, language])

  if (loading && !page) {
    return (
      <main className="bl-page">
        <div className="bl-container">
          <div className="bl-skeleton-row" style={{ paddingBlock: 48 }}>
            <div className="bl-skel-bar" style={{ width: '24%' }} />
            <div className="bl-skel-bar" style={{ width: '56%', height: 34 }} />
            <div className="bl-skel-bar" style={{ width: '88%' }} />
          </div>
        </div>
      </main>
    )
  }

  if (notFound || !page) {
    return (
      <main id="main-content" className="bl-page">
        <div className="bl-container">
          <ErrorPage
            code={404}
            language={language}
            siteTitle={bootstrap?.settings.siteTitle}
            titleOverride={b.post.notFoundTitle}
            descOverride={b.post.notFoundDesc}
            requestPath={slug === '__404__' ? undefined : `/${slug}`}
            onOpenSearch={onOpenSearch}
          />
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

  const settings = bootstrap?.settings
  const stats = bootstrap?.stats
  const updatedStr = page.updatedAt
    ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
        new Date(page.updatedAt),
      )
    : ''

  return (
    <main className="bl-page">
      <FloatingRail
        language={language}
        backTo="/"
        backLabel={b.post.backToBlog}
        shareLabel={b.post.share}
        onShare={() =>
          onOpenShare({
            url: `${window.location.origin}/${encodeURIComponent(page.slug)}`,
            title: page.title,
            description: page.seoDescription || settings?.siteDescription,
            coverUrl: '/og/about.png',
          })
        }
      />

      <div className={`bl-container${Boolean(page && page.slug !== slug) ? ' is-ajax-refreshing' : ''}`}>
        {/* Distinct Swiss Architectural Dossier Header (not an article meta header) */}
        <header className="bl-dossier-hero">
          <div className="bl-dossier-hero-main">
            <div className="bl-dossier-hero-top">
              <h1 className="bl-dossier-title">{page.title}</h1>
              {updatedStr && (
                <span className="bl-dossier-rev">
                  {d.revLabel} · {updatedStr}
                </span>
              )}
            </div>
            <p className="bl-dossier-lead">
              {page.seoDescription || localizeDefaultSiteDesc(settings?.siteSubtitle, language) || settings?.defaultAuthorBio}
            </p>
          </div>
        </header>

        {/* Two-column Dossier Layout: Left Identity & Telemetry Spec Sheet | Right Editable Narrative */}
        <div className="bl-dossier-grid">
          <aside className="bl-dossier-aside">
            <div className="bl-dossier-card">
              {(() => {
                const primaryAuthor =
                  bootstrap?.taxonomy.authors.find(a => a.role === 'admin') ?? bootstrap?.taxonomy.authors[0]
                return (
                  <div className="bl-dossier-identity">
                    {primaryAuthor?.avatarUrl ? (
                      <div className="uc-avatar-frame">
                        <GuestbookAvatar
                          seed={primaryAuthor.id}
                          avatarUrl={primaryAuthor.avatarUrl}
                          frame={primaryAuthor.avatarFrame}
                          size={40}
                        />
                      </div>
                    ) : (
                      <BrandMark size={40} />
                    )}
                    <div>
                      <div className="bl-dossier-name" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span>
                          {primaryAuthor?.displayName || settings?.defaultAuthorName || getBrandDisplayName(settings?.siteTitle, language)}
                        </span>
                        {primaryAuthor?.role ? (
                          <RoleBadge role={primaryAuthor.role} language={language} compact />
                        ) : null}
                        {primaryAuthor?.uid ? (
                          <UidBadge
                            uid={primaryAuthor.uid}
                            isVanity={primaryAuthor.isVanityUid}
                            label={primaryAuthor.uidLabel}
                            language={language}
                            size="sm"
                            copyable
                          />
                        ) : null}
                      </div>
                      <div className="bl-dossier-handle">{getBrandDisplayName(settings?.siteTitle, language)}</div>
                    </div>
                  </div>
                )
              })()}
              <button
                type="button"
                className={`bl-dossier-mobile-toggle${mobileDossierOpen ? ' is-open' : ''}`}
                aria-expanded={mobileDossierOpen}
                onClick={() => setMobileDossierOpen(v => !v)}
              >
                <span>{MOBILE_UI_I18N[language].dossierDetails}</span>
                <ChevronDownIcon size={12} className="bl-dossier-mobile-chev" />
              </button>
              <div className={`bl-dossier-collapsible${mobileDossierOpen ? ' is-mobile-open' : ''}`}>
              {settings?.defaultAuthorBio && (
                <p className="bl-dossier-bio">{settings.defaultAuthorBio}</p>
              )}

              <dl className="bl-dossier-specs">
                <div>
                  <dt>{d.statusLabel}</dt>
                  <dd>
                    <span className="bl-status-dot" aria-hidden="true" />
                    {d.statusActive}
                  </dd>
                </div>
                {stats && (
                  <>
                    <div>
                      <dt>{d.articlesLabel}</dt>
                      <dd>{stats.posts}</dd>
                    </div>
                    <div>
                      <dt>{d.networkLabel}</dt>
                      <dd>{stats.links}</dd>
                    </div>
                    <div>
                      <dt>{d.tracesLabel}</dt>
                      <dd>{stats.guestbook}</dd>
                    </div>
                  </>
                )}
              </dl>

              <div className="bl-dossier-links">
                {(settings?.contactEmail !== undefined ? settings.contactEmail : CONTACTS.email).trim() && (
                  <button
                    type="button"
                    className="bl-tag-chip"
                    onClick={onCopyEmail}
                    data-sw-tip={(settings?.contactEmail !== undefined ? settings.contactEmail : CONTACTS.email).trim()}
                    data-sw-tip-code={cu.email}
                  >
                    <ContactIcon kind="email" /> {cu.email}
                  </button>
                )}
                {(settings?.contactWechat !== undefined ? settings.contactWechat : CONTACTS.wechat).trim() && (
                  <button
                    type="button"
                    className="bl-tag-chip"
                    onClick={onCopyWechat}
                    data-sw-tip={(settings?.contactWechat !== undefined ? settings.contactWechat : CONTACTS.wechat).trim()}
                    data-sw-tip-code={cu.wechat}
                  >
                    <ContactIcon kind="wechat" /> {cu.wechat}
                  </button>
                )}
                <a className="bl-tag-chip" href="/rss.xml" target="_blank" rel="noreferrer">
                  <RssIcon size={12} /> RSS
                </a>
                {(settings?.friendLinks?.enabled ?? true) && (
                  <Link className="bl-tag-chip" to="/links">
                    <span>{b.nav.links}</span> <ArrowUpRightIcon size={11} />
                  </Link>
                )}
              </div>
              </div>
            </div>

            {page.toc.length > 0 && (
              <div className="bl-dossier-toc">
                <h2 className="bl-aside-title">{b.post.toc}</h2>
                <nav className="bl-toc-list">
                  {page.toc.map(item => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      data-level={item.level}
                      className={`bl-toc-link${activeHeading === item.id ? ' is-active' : ''}`}
                      onClick={e => {
                        e.preventDefault()
                        document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        setActiveHeading(item.id)
                      }}
                    >
                      {item.text}
                    </a>
                  ))}
                </nav>
              </div>
            )}
          </aside>

          <article className="bl-dossier-main">
            {page.toc.length > 0 && (
              <details className="bl-mobile-toc bl-dossier-mobile-toc">
                <summary>
                  <span className="bl-mobile-toc-title">
                    <ListIcon size={13} />
                    <span>
                      {b.post.toc} ({page.toc.length})
                    </span>
                  </span>
                  <ChevronDownIcon size={11} className="bl-mobile-toc-chevron" strokeWidth={1.9} />
                </summary>
                <div className="bl-mobile-toc-body">
                  {page.toc.map(item => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      data-level={item.level}
                      className={`bl-toc-link${activeHeading === item.id ? ' is-active' : ''}`}
                      onClick={e => {
                        e.preventDefault()
                        document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        setActiveHeading(item.id)
                      }}
                    >
                      {item.text}
                    </a>
                  ))}
                </div>
              </details>
            )}

            <div ref={proseRef} className="md-prose" dangerouslySetInnerHTML={{ __html: page.contentHtml }} />

            {page.slug === 'about' && (
              <section className="bl-design-specimen" aria-label={d.designTitle}>
                <header className="bl-specimen-head">
                  <div>
                    <h2 className="bl-specimen-title">{d.designTitle}</h2>
                  </div>
                  <span className="bl-specimen-hint">{d.designHint}</span>
                </header>

                <div className="bl-specimen-groups">
                  <div className="bl-specimen-group">
                    <div className="bl-specimen-group-head">
                      <div className="bl-specimen-group-label">{d.logoGroup}</div>
                      <div className="bl-specimen-logo-actions">
                        <a className="bl-tag-chip" href="/logo.svg" target="_blank" rel="noreferrer">
                          <span>{d.logoOpenSvg}</span> <ArrowUpRightIcon size={11} />
                        </a>
                        <button
                          type="button"
                          className="bl-tag-chip"
                          onClick={() => {
                            const logoUrl = `${window.location.origin}/logo.svg`
                            void navigator.clipboard?.writeText(logoUrl).then(
                              () => toast.info(d.logoUrlCopied, 1800),
                              () => toast.info(logoUrl, 1800),
                            )
                          }}
                        >
                          {d.logoCopyUrl}
                        </button>
                      </div>
                    </div>

                    <div className="bl-logo-plates">
                      <div className="bl-logo-plate is-paper">
                        <div className="bl-logo-stage">
                          <BrandMark size={56} />
                        </div>
                        <span className="bl-logo-caption">{d.logoPaperLabel}</span>
                      </div>

                      <div className="bl-logo-plate is-carbon">
                        <div className="bl-logo-stage">
                          <BrandMark size={56} />
                        </div>
                        <span className="bl-logo-caption">{d.logoCarbonLabel}</span>
                      </div>

                      <div className="bl-logo-plate is-lockup">
                        <div className="bl-logo-stage is-row">
                          <BrandMark size={38} inverted />
                          <span className="bl-logo-divider" aria-hidden="true" />
                          <BrandLogo size={36} label={getBrandDisplayName(settings?.siteTitle, language)} />
                        </div>
                        <span className="bl-logo-caption">{d.logoLockupLabel}</span>
                      </div>
                    </div>
                  </div>

                  {[
                    { key: 'paper', label: d.paperGroup, items: specimen.light },
                    { key: 'carbon', label: d.carbonGroup, items: specimen.dark },
                    { key: 'signal', label: d.signalGroup, items: specimen.signal },
                  ].map(group => (
                    <div key={group.key} className="bl-specimen-group">
                      <div className="bl-specimen-group-label">{group.label}</div>
                      <div className="bl-swatch-grid">
                        {group.items.map(swatch => (
                          <button
                            key={`${skin}-${group.key}-${swatch.token}-${swatch.hex}`}
                            type="button"
                            className="bl-swatch-card"
                            title={`${swatch.name} · ${swatch.hex}`}
                            onClick={() => {
                              void navigator.clipboard?.writeText(swatch.hex).then(
                                () => toast.info(d.swatchCopied(swatch.hex), 1800),
                                () => toast.info(swatch.hex, 1800),
                              )
                            }}
                          >
                            <span
                              className="bl-swatch-color"
                              style={{ backgroundColor: swatch.hex }}
                              aria-hidden="true"
                            />
                            <span className="bl-swatch-meta">
                              <strong>{swatch.hex}</strong>
                              <span>{swatch.token}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <dl className="bl-specimen-specs">
                  <div>
                    <dt>{d.specRadius}</dt>
                    <dd>{specimen.radius}</dd>
                  </div>
                  <div>
                    <dt>{d.specGrid}</dt>
                    <dd>{specimen.grid}</dd>
                  </div>
                  <div>
                    <dt>{d.specSans}</dt>
                    <dd>HarmonyOS Sans / HarmonyOS Sans SC</dd>
                  </div>
                  <div>
                    <dt>{d.specMono}</dt>
                    <dd>SF Mono / JetBrains Mono</dd>
                  </div>
                </dl>
              </section>
            )}
          </article>
        </div>

        <SiteFooter
          language={language}
          bootstrap={bootstrap}
          onCopyEmail={onCopyEmail}
          onCopyWechat={onCopyWechat}
        />
      </div>

      <ImageLightbox
        state={lightbox}
        language={language}
        fallbackLabel={cu.imagePreview}
        onChangeIndex={next => setLightbox(cur => (cur ? { ...cur, index: next } : cur))}
        onClose={() => setLightbox(null)}
      />
    </main>
  )
}
