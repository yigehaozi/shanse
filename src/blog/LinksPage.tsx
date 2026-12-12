import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { getBrandDisplayName, getLocaleTag, type Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { LINKS_FEED_I18N } from '../utils/i18n-features'
import { localizeDefaultSiteDesc } from '../utils/i18n-identity'
import { localizeFriendCategory, MOBILE_UI_I18N, PAGES_I18N } from '../utils/i18n-pages'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { ApiError } from '../guestbook/shared'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { SwissPowCaptcha, type SwissPowCaptchaHandle } from '../components/SwissPowCaptcha'
import { isPowScopeRequired } from '../components/powSolver'
import { getPowUiCopy, isPowErrorCode, translatePowError } from '../components/powUiI18n'
import { useAuth } from '../auth/AuthContext'
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  DownloadIcon,
  PlusIcon,
} from '../components/SwissIcons'
import { FloatingRail } from './FloatingRail'
import { RssIcon } from './BlogIcons'
import { SiteFooter } from './SiteFooter'
import { applyFriendLink, consumeInitialRouteData, fetchFriendLinks } from './api'
import { beginAjaxActivity, getAjaxCache, setAjaxCache } from '../utils/ajaxCache'
import type { BlogBootstrap, FriendFeedItem, FriendLink, FriendLinksResponse } from './types'
import './prose.css'
import './blog.css'

const DEFAULT_ZH_TITLE = '友情链接'
const DEFAULT_ZH_SUBTITLE = '彼此独立、保持更新、值得长期订阅的数字邻里与独立博客。'
const DEFAULT_ZH_GUIDELINES_MARKER = '交换与申请须知'

interface LinksPageProps {
  language: Language
  bootstrap: BlogBootstrap | null
  onOpenShare: (payload: { url: string; title: string; description?: string; coverUrl?: string | null }) => void
  onCopyText: (value: string) => Promise<boolean>
  onCopyEmail: () => void
  onCopyWechat: () => void
}

function getHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '')
  } catch {
    return rawUrl
  }
}

function FriendLogo({ src, name, size = 48 }: { src?: string; name: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setFailed(false)
  }, [src])

  const initial = Array.from((name || '?').trim())[0]?.toUpperCase() || '?'

  if (src && !failed) {
    return (
      <span className="bl-link-logo" style={{ width: size, height: size }}>
        <img
          src={src}
          alt={name}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      </span>
    )
  }

  return (
    <span className="bl-link-logo is-fallback" style={{ width: size, height: size }} aria-hidden="true">
      <span>{initial}</span>
    </span>
  )
}

export function LinksPage({
  language,
  bootstrap,
  onOpenShare,
  onCopyText,
  onCopyEmail,
  onCopyWechat,
}: LinksPageProps) {
  const b = BLOG_I18N[language]
  const pl = PAGES_I18N[language].links
  const lf = LINKS_FEED_I18N[language]
  const up = UPGRADE_I18N[language]

  const [data, setData] = useState<FriendLinksResponse | null>(() => {
    const init = consumeInitialRouteData('/links')
    if (init?.linksData) {
      setAjaxCache('blog:links', init.linksData, 180_000)
      return init.linksData
    }
    return getAjaxCache<FriendLinksResponse>('blog:links', { allowStale: true })
  })
  const [loading, setLoading] = useState(!data)
  const [activeCategory, setActiveCategory] = useState('')
  const [activeSourceId, setActiveSourceId] = useState('')
  const [viewMode, setViewMode] = useState<'directory' | 'feed'>('directory')
  const [mobileGuideOpen, setMobileGuideOpen] = useState(false)

  // Application form state
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [rssUrl, setRssUrl] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [note, setNote] = useState('')
  const [hp, setHp] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [copiedAll, setCopiedAll] = useState(false)
  const { user, authReady, powCaptcha: authPowCaptcha } = useAuth()
  const powRequired = isPowScopeRequired(
    authReady ? authPowCaptcha : (bootstrap?.settings.powCaptcha ?? authPowCaptcha),
    'friend_link',
    Boolean(user),
  )
  const powRef = useRef<SwissPowCaptchaHandle | null>(null)
  const [powToken, setPowToken] = useState<string | null>(null)
  const [powHighlight, setPowHighlight] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    if (!data) setLoading(true)
    const doneAjax = beginAjaxActivity()
    fetchFriendLinks(controller.signal)
      .then(res => {
        if (!controller.signal.aborted) {
          setAjaxCache('blog:links', res, 180_000)
          setData(res)
          if (!category && res.settings.categories.length > 0) {
            setCategory(res.settings.categories[0])
          }
        }
      })
      .catch(() => {
        /* ignore abort / transient load error */
      })
      .finally(() => {
        doneAjax()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const flSettings = data?.settings ?? bootstrap?.settings.friendLinks
  const rawTitle = flSettings?.pageTitle?.trim() || ''
  const rawSubtitle = flSettings?.pageSubtitle?.trim() || ''
  const pageTitle = !rawTitle || (rawTitle === DEFAULT_ZH_TITLE && language !== 'zh') ? pl.defaultTitle : rawTitle
  const pageSubtitle =
    !rawSubtitle || (rawSubtitle === DEFAULT_ZH_SUBTITLE && language !== 'zh') ? pl.defaultSubtitle : rawSubtitle

  const guidelinesHtml = flSettings?.guidelinesHtml || ''
  const showCustomGuidelinesHtml =
    Boolean(guidelinesHtml) &&
    (language === 'zh' || !guidelinesHtml.includes(DEFAULT_ZH_GUIDELINES_MARKER))

  useEffect(() => {
    document.title = `${pageTitle} · ${getBrandDisplayName(bootstrap?.settings.siteTitle, language)}`
  }, [pageTitle, bootstrap?.settings.siteTitle, language])

  const links: FriendLink[] = data?.links ?? []
  const feedItems: FriendFeedItem[] = data?.feedItems ?? []
  const locale = getLocaleTag(language)
  const fmtFeedDayKey = (iso: string) => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return 'UNKNOWN'
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y} / ${m} / ${day}`
  }
  const fmtFeedTime = (iso: string) => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return new Intl.DateTimeFormat(locale, { month: '2-digit', day: '2-digit' }).format(d)
  }

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of links) {
      if (item.category) map.set(item.category, (map.get(item.category) || 0) + 1)
    }
    return Array.from(map.entries())
  }, [links])

  const visibleLinks = useMemo(
    () => (activeCategory ? links.filter(l => l.category === activeCategory) : links),
    [links, activeCategory],
  )

  // Distinct RSS sources with synced counts (for top filter strip + Reading Room right rail)
  const feedSources = useMemo(() => {
    const countMap = new Map<string, { linkId: string; name: string; url: string; logoUrl: string; rssUrl?: string; count: number }>()
    for (const item of feedItems) {
      const existing = countMap.get(item.linkId)
      if (existing) {
        existing.count += 1
      } else {
        const matched = links.find(l => l.id === item.linkId)
        countMap.set(item.linkId, {
          linkId: item.linkId,
          name: item.siteName,
          url: item.siteUrl,
          logoUrl: item.siteLogoUrl,
          rssUrl: matched?.rssUrl,
          count: 1,
        })
      }
    }
    // Also include approved RSS-enabled links that have 0 synced items yet in sidebar list
    for (const l of links) {
      if (l.rssUrl && !countMap.has(l.id)) {
        countMap.set(l.id, {
          linkId: l.id,
          name: l.name,
          url: l.url,
          logoUrl: l.logoUrl,
          rssUrl: l.rssUrl,
          count: 0,
        })
      }
    }
    return Array.from(countMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  }, [feedItems, links])

  const filteredFeedItems = useMemo(
    () => (activeSourceId ? feedItems.filter(f => f.linkId === activeSourceId) : feedItems),
    [feedItems, activeSourceId],
  )

  const feedDayGroups = useMemo(() => {
    const groups: Array<{ day: string; items: Array<{ entry: FriendFeedItem; serial: number }> }> = []
    const byDay = new Map<string, Array<{ entry: FriendFeedItem; serial: number }>>()
    filteredFeedItems.forEach((entry, idx) => {
      const day = fmtFeedDayKey(entry.publishedAt)
      let bucket = byDay.get(day)
      if (!bucket) {
        bucket = []
        byDay.set(day, bucket)
        groups.push({ day, items: bucket })
      }
      bucket.push({ entry, serial: idx + 1 })
    })
    return groups
  }, [filteredFeedItems])

  const formCategories = useMemo(() => {
    const list = flSettings?.categories?.length
      ? flSettings.categories
      : ['工程与架构', '设计与视觉', '独立创作者', '数字邻里']
    return list.map(c => ({ value: c, label: localizeFriendCategory(c, language) }))
  }, [flSettings?.categories, language])

  const rawMySite = flSettings?.mySiteInfo ?? {
    name: getBrandDisplayName(bootstrap?.settings.siteTitle, language),
    url: typeof window !== 'undefined' ? window.location.origin : 'https://example.com',
    logoUrl: typeof window !== 'undefined' ? `${window.location.origin}/logo.svg` : 'https://example.com/logo.svg',
    description: bootstrap?.settings.siteSubtitle || '',
    rssUrl: typeof window !== 'undefined' ? `${window.location.origin}/rss.xml` : 'https://example.com/rss.xml',
  }
  const mySite = {
    ...rawMySite,
    name: getBrandDisplayName(rawMySite.name, language),
    description: localizeDefaultSiteDesc(rawMySite.description, language),
  }

  async function handleCopyMySiteAll() {
    const snippet = [
      `${pl.labelName}: ${mySite.name}`,
      `${pl.labelUrl}: ${mySite.url}`,
      mySite.logoUrl ? `${pl.labelLogo}: ${mySite.logoUrl}` : '',
      mySite.description ? `${pl.labelDesc}: ${mySite.description}` : '',
      mySite.rssUrl ? `${pl.labelRss}: ${mySite.rssUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n')
    const ok = await onCopyText(snippet)
    if (ok) {
      setCopiedAll(true)
      window.setTimeout(() => setCopiedAll(false), 1800)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !url.trim() || !description.trim()) {
      toast.error(pl.errRequired)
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
      await applyFriendLink({
        name: name.trim(),
        url: url.trim(),
        logoUrl: logoUrl.trim() || undefined,
        description: description.trim(),
        category: category || undefined,
        rssUrl: rssUrl.trim() || undefined,
        contactEmail: contactEmail.trim() || undefined,
        note: note.trim() || undefined,
        ...(powToken ? { powToken } : {}),
        hp,
      })
      powRef.current?.reset()
      setName('')
      setUrl('')
      setLogoUrl('')
      setDescription('')
      setRssUrl('')
      setContactEmail('')
      setNote('')
      toast.success(pl.submittedOk, 4600)
    } catch (err) {
      powRef.current?.reset()
      if (err instanceof ApiError) {
        if (isPowErrorCode(err.code)) toast.error(translatePowError(language, err.code))
        else if (err.code === 'duplicate_url') toast.error(pl.errDuplicate)
        else if (err.code === 'invalid_url') toast.error(pl.errInvalidUrl)
        else if (err.code === 'applications_closed') toast.error(pl.errClosed)
        else if (err.code === 'rate_limited') toast.error(pl.errRate)
        else toast.error(pl.errFailed)
      } else {
        toast.error(pl.errNet)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const allowApply = flSettings?.allowApplications ?? true

  return (
    <main id="main-content" className="bl-page">
      <FloatingRail
        language={language}
        backTo="/"
        backLabel={b.post.backToBlog}
        shareLabel={b.post.share}
        onShare={() =>
          onOpenShare({
            url: `${window.location.origin}/links`,
            title: pageTitle,
            description: pageSubtitle,
            coverUrl: '/og/links.png',
          })
        }
      />

      <div className="bl-container">
        {/* Distinct Directory Masthead (constant height across both view modes = 0px jump) */}
        <header className="bl-links-hero">
          <div className="bl-links-hero-top">
            <h1 className="bl-dossier-title">{pageTitle}</h1>
            {viewMode === 'directory' ? (
              allowApply && (
                <a
                  href="#apply-link"
                  className="ps-btn-primary"
                  onClick={e => {
                    e.preventDefault()
                    document.getElementById('apply-link')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                >
                  <PlusIcon size={12} /> <span>{pl.applyCta}</span>
                </a>
              )
            ) : (
              <button
                type="button"
                className="ps-btn-glass"
                onClick={() => setViewMode('directory')}
              >
                <ArrowLeftIcon size={12} /> <span>{lf.backDirectory}</span>
              </button>
            )}
          </div>
          {pageSubtitle && <p className="bl-dossier-lead">{pageSubtitle}</p>}
        </header>

        {/* Flush Dual Mode Band: Directory Matrix vs Neighborhood Wire-Dispatch Reader */}
        <div className="bl-links-mode-bar">
          <div className="bl-links-mode-tabs" role="tablist" aria-label={pageTitle}>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'directory'}
              className={`bl-links-mode-tab${viewMode === 'directory' ? ' is-active' : ''}`}
              onClick={() => setViewMode('directory')}
            >
              <span>{lf.tabDirectory}</span>
              <span className="bl-section-tab-n">{links.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'feed'}
              className={`bl-links-mode-tab${viewMode === 'feed' ? ' is-active' : ''}`}
              onClick={() => setViewMode('feed')}
            >
              <RssIcon size={12} />
              <span>{lf.tabFeed}</span>
              <span className="bl-section-tab-n">{feedItems.length}</span>
            </button>
          </div>
          <div className="bl-links-bar-right">
            {feedSources.length > 0 && (
              <a
                className="bl-links-opml-btn"
                href="/links.opml"
                download="www-ss-blogroll.opml"
                title={up.opml.title}
              >
                <DownloadIcon size={12} /> <span>{up.opml.button}</span>
              </a>
            )}
            <span className="bl-links-bar-spec">
              {viewMode === 'directory'
                ? `DIR // ${String(visibleLinks.length).padStart(2, '0')}`
                : `RSS // ${String(filteredFeedItems.length).padStart(2, '0')}`}
            </span>
          </div>
        </div>

        {/* Constant-Height 46px Sub-Filter Bar in BOTH Modes (Eliminates vertical jump on tab switch) */}
        <div className="bl-stream-bar bl-links-bar">
          {viewMode === 'directory' ? (
            <nav className="bl-section-tabs" aria-label={pl.fieldCategoryAria}>
              <button
                type="button"
                className={`bl-section-tab${!activeCategory ? ' is-active' : ''}`}
                onClick={() => setActiveCategory('')}
              >
                <span>{pl.allGroups}</span>
                <span className="bl-section-tab-n">{links.length}</span>
              </button>
              {categoryCounts.map(([cat, cnt]) => (
                <button
                  key={cat}
                  type="button"
                  className={`bl-section-tab${activeCategory === cat ? ' is-active' : ''}`}
                  onClick={() => setActiveCategory(cat)}
                >
                  <span>{localizeFriendCategory(cat, language)}</span>
                  <span className="bl-section-tab-n">{cnt}</span>
                </button>
              ))}
            </nav>
          ) : (
            <nav className="bl-section-tabs" aria-label={lf.sourceFilterAria}>
              <button
                type="button"
                className={`bl-section-tab${!activeSourceId ? ' is-active' : ''}`}
                onClick={() => setActiveSourceId('')}
              >
                <span>{lf.allSources}</span>
                <span className="bl-section-tab-n">{feedItems.length}</span>
              </button>
              {feedSources
                .filter(s => s.count > 0)
                .map(src => (
                  <button
                    key={src.linkId}
                    type="button"
                    className={`bl-section-tab${activeSourceId === src.linkId ? ' is-active' : ''}`}
                    onClick={() => setActiveSourceId(cur => (cur === src.linkId ? '' : src.linkId))}
                  >
                    <span>{src.name}</span>
                    <span className="bl-section-tab-n">{src.count}</span>
                  </button>
                ))}
            </nav>
          )}
        </div>

        {/* Friend Link Cards Matrix or Swiss Wire-Dispatch Reading Room */}
        <section className={`bl-links-section${viewMode === 'feed' ? ' is-feed' : ''}`} aria-label={pageTitle}>
          {loading && !data ? (
            <div className="bl-links-grid">
              {[0, 1, 2].map(i => (
                <div key={i} className="bl-link-card is-skeleton">
                  <div className="bl-skel-bar" style={{ width: '48%', height: 18 }} />
                  <div className="bl-skel-bar" style={{ width: '92%' }} />
                  <div className="bl-skel-bar" style={{ width: '65%' }} />
                </div>
              ))}
            </div>
          ) : viewMode === 'feed' ? (
            <div className="bl-feed-room">
              <div className="bl-feed-ledger">
                {filteredFeedItems.length === 0 ? (
                  <div className="bl-empty">
                    <h3>{lf.feedEmptyTitle}</h3>
                    <p>{lf.feedEmptyDesc}</p>
                  </div>
                ) : (
                  feedDayGroups.map(group => (
                    <div key={group.day} className="bl-feed-day-group">
                      <div className="bl-feed-day-head">
                        <span className="bl-feed-day-label">
                          <i aria-hidden="true" />
                          <time>{group.day}</time>
                        </span>
                        <span className="bl-feed-day-count">{lf.dayCount(group.items.length)}</span>
                      </div>

                      <div className="bl-feed-day-list">
                        {group.items.map(({ entry, serial }) => (
                          <a
                            key={entry.id}
                            className="bl-dispatch-card"
                            href={entry.url}
                            target="_blank"
                            rel="noreferrer noopener"
                          >
                            <div className="bl-dispatch-body">
                              <div className="bl-dispatch-meta">
                                <span className="bl-post-serial">D.{String(serial).padStart(2, '0')}</span>
                                <span className="bl-dispatch-source">
                                  <FriendLogo src={entry.siteLogoUrl} name={entry.siteName} size={18} />
                                  <strong>{entry.siteName}</strong>
                                </span>
                                <span className="bl-dispatch-host">{getHostname(entry.siteUrl)}</span>
                                <time className="bl-dispatch-time" dateTime={entry.publishedAt}>
                                  {fmtFeedTime(entry.publishedAt)}
                                </time>
                              </div>
                              <h2 className="bl-dispatch-title">{entry.title}</h2>
                              {entry.summary && <p className="bl-dispatch-summary">{entry.summary}</p>}
                            </div>
                            <span className="bl-dispatch-cta" aria-hidden="true">
                              <span>{lf.readOriginal}</span>
                              <ArrowUpRightIcon size={12} />
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Sticky Right Reading-Room Sources Rail */}
              <aside className="bl-feed-aside">
                <div className="bl-aside-block">
                  <div className="bl-aside-title">{lf.sourcesHeading}</div>
                  {feedSources.length === 0 ? (
                    <p className="bl-feed-aside-empty">{lf.sourcesEmpty}</p>
                  ) : (
                    <div className="bl-feed-source-list">
                      {feedSources.map(src => {
                        const isActive = activeSourceId === src.linkId
                        return (
                          <button
                            key={src.linkId}
                            type="button"
                            className={`bl-feed-source-item${isActive ? ' is-active' : ''}`}
                            disabled={src.count === 0}
                            onClick={() => setActiveSourceId(cur => (cur === src.linkId ? '' : src.linkId))}
                          >
                            <FriendLogo src={src.logoUrl} name={src.name} size={24} />
                            <span className="bl-feed-source-ident">
                              <strong className="bl-feed-source-name">{src.name}</strong>
                              <span className="bl-feed-source-host">{getHostname(src.url)}</span>
                            </span>
                            <span className="bl-feed-source-count">
                              {String(src.count).padStart(2, '0')}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className="bl-aside-block">
                  <div className="bl-aside-title">{lf.syncSpecTitle}</div>
                  <p className="bl-feed-spec-copy">{lf.syncSpecDesc}</p>
                </div>
              </aside>
            </div>
          ) : visibleLinks.length === 0 ? (
            <div className="bl-empty">
              <h3>{pl.emptyTitle}</h3>
              <p>{pl.emptyHint}</p>
            </div>
          ) : (
            <div className="bl-links-grid">
              {visibleLinks.map((item, idx) => (
                <article key={item.id} className={`bl-link-card${item.featured ? ' is-featured' : ''}`}>
                  <a
                    className="bl-link-card-main"
                    href={item.url}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    <div className="bl-link-head">
                      <FriendLogo src={item.logoUrl} name={item.name} size={46} />
                      <div className="bl-link-ident">
                        <div className="bl-link-name-row">
                          <h2 className="bl-link-name">{item.name}</h2>
                          {item.featured && (
                            <span className="bl-badge bl-badge-accent">{pl.featured}</span>
                          )}
                        </div>
                        <span className="bl-link-host">{getHostname(item.url)}</span>
                      </div>
                      <span className="bl-link-arrow" aria-hidden="true"><ArrowUpRightIcon size={12} /></span>
                    </div>
                    <p className="bl-link-desc">{item.description}</p>
                  </a>

                  <div className="bl-link-foot">
                    <span className="bl-link-cat">
                      <em className="bl-link-serial">{String(idx + 1).padStart(2, '0')}</em>
                      {item.category ? ` · ${localizeFriendCategory(item.category, language)}` : ''}
                    </span>
                    {item.rssUrl && (
                      <a
                        className="bl-link-rss"
                        href={item.rssUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        title={`${item.name} RSS`}
                        aria-label={`${item.name} RSS`}
                      >
                        <RssIcon size={12} /> RSS
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Bottom 2-Column Exchange Guidelines + My Site Card & Self-Service Application Form (Directory Mode Only) */}
        {viewMode === 'directory' && (
        <section className="bl-links-exchange" id="apply-link" aria-labelledby="apply-heading">
          <div className={`bl-links-guidelines${mobileGuideOpen ? ' is-mobile-open' : ''}`}>
            <button
              type="button"
              className="bl-links-guide-toggle"
              aria-expanded={mobileGuideOpen}
              onClick={() => setMobileGuideOpen(v => !v)}
            >
              <span>{MOBILE_UI_I18N[language].exchangeGuide}</span>
              <ChevronDownIcon size={12} className="bl-links-guide-chev" />
            </button>
            <div className="bl-links-guide-body">
            {showCustomGuidelinesHtml ? (
              <div
                className="md-prose bl-guidelines-prose"
                dangerouslySetInnerHTML={{ __html: guidelinesHtml }}
              />
            ) : (
              <div className="md-prose bl-guidelines-prose">
                <h3>{pl.guidelinesHeading}</h3>
                <ul>
                  {pl.guidelinesItems.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bl-mysite-card">
              <div className="bl-mysite-head">
                <span className="bl-aside-title">{pl.ourSiteInfo}</span>
                <button type="button" className="bl-tag-chip" onClick={() => void handleCopyMySiteAll()}>
                  {copiedAll ? (
                    <>
                      <CheckIcon size={11} /> <span>{pl.copied}</span>
                    </>
                  ) : (
                    pl.copyAll
                  )}
                </button>
              </div>
              <dl className="bl-mysite-list">
                <div>
                  <dt>{pl.labelName}</dt>
                  <dd>
                    <button type="button" onClick={() => void onCopyText(mySite.name)} title={pl.clickToCopy}>
                      {mySite.name}
                    </button>
                  </dd>
                </div>
                {mySite.url && (
                  <div>
                    <dt>{pl.labelUrl}</dt>
                    <dd>
                      <button type="button" onClick={() => void onCopyText(mySite.url)} title={pl.clickToCopy}>
                        {mySite.url}
                      </button>
                    </dd>
                  </div>
                )}
                {mySite.logoUrl && (
                  <div>
                    <dt>{pl.labelLogo}</dt>
                    <dd>
                      <button type="button" onClick={() => void onCopyText(mySite.logoUrl)} title={pl.clickToCopy}>
                        {mySite.logoUrl}
                      </button>
                    </dd>
                  </div>
                )}
                {mySite.description && (
                  <div>
                    <dt>{pl.labelDesc}</dt>
                    <dd>
                      <button type="button" onClick={() => void onCopyText(mySite.description)} title={pl.clickToCopy}>
                        {mySite.description}
                      </button>
                    </dd>
                  </div>
                )}
                {mySite.rssUrl && (
                  <div>
                    <dt>{pl.labelRss}</dt>
                    <dd>
                      <button type="button" onClick={() => void onCopyText(mySite.rssUrl)} title={pl.clickToCopy}>
                        {mySite.rssUrl}
                      </button>
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            </div>
          </div>

          <div className="bl-links-apply-col">
            <h2 id="apply-heading" className="bl-apply-heading">
              {pl.applyHeading}
            </h2>

            {!allowApply ? (
              <div className="bl-notice">{pl.closedNotice}</div>
            ) : (
              <form className="bl-apply-form" onSubmit={e => void handleSubmit(e)}>
                <div className="bl-apply-preview">
                  <FriendLogo src={logoUrl.trim()} name={name.trim() || 'S'} size={44} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                      {name.trim() || pl.previewName}
                    </div>
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.72rem',
                        color: 'var(--muted)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {url.trim() ? getHostname(url.trim()) : 'Shanse'}
                    </div>
                  </div>
                </div>

                <div className="bl-apply-grid">
                  <label className="bl-field">
                    <span>{pl.fieldName}</span>
                    <input
                      className="bl-input"
                      required
                      maxLength={60}
                      placeholder={pl.fieldNamePh}
                      value={name}
                      onChange={e => setName(e.target.value)}
                    />
                  </label>
                  <label className="bl-field">
                    <span>{pl.fieldUrl}</span>
                    <input
                      type="url"
                      className="bl-input"
                      required
                      maxLength={300}
                      placeholder="https://example.com"
                      value={url}
                      onChange={e => setUrl(e.target.value)}
                    />
                  </label>
                  <label className="bl-field">
                    <span>{pl.fieldLogo}</span>
                    <input
                      type="url"
                      className="bl-input"
                      maxLength={400}
                      placeholder="https://example.com/logo.svg"
                      value={logoUrl}
                      onChange={e => setLogoUrl(e.target.value)}
                    />
                  </label>
                  <div className="bl-field">
                    <span>{pl.fieldCategory}</span>
                    <SwissSelect
                      ariaLabel={pl.fieldCategoryAria}
                      value={category}
                      onChange={setCategory}
                      options={formCategories}
                    />
                  </div>
                </div>

                <label className="bl-field">
                  <span>{pl.fieldDesc(description.length)}</span>
                  <textarea
                    className="bl-textarea"
                    style={{ minHeight: 74 }}
                    required
                    maxLength={200}
                    placeholder={pl.fieldDescPh}
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                  />
                </label>

                <div className="bl-apply-grid">
                  <label className="bl-field">
                    <span>{pl.fieldRss}</span>
                    <input
                      type="url"
                      className="bl-input"
                      maxLength={300}
                      placeholder="https://example.com/rss.xml"
                      value={rssUrl}
                      onChange={e => setRssUrl(e.target.value)}
                    />
                  </label>
                  <label className="bl-field">
                    <span>{pl.fieldEmail}</span>
                    <input
                      type="email"
                      className="bl-input"
                      maxLength={254}
                      placeholder="hello@example.com"
                      value={contactEmail}
                      onChange={e => setContactEmail(e.target.value)}
                    />
                  </label>
                </div>

                <label className="bl-field">
                  <span>{pl.fieldNote}</span>
                  <input
                    className="bl-input"
                    maxLength={400}
                    placeholder={pl.fieldNotePh}
                    value={note}
                    onChange={e => setNote(e.target.value)}
                  />
                </label>

                <input
                  className="bl-hp"
                  tabIndex={-1}
                  autoComplete="off"
                  value={hp}
                  onChange={e => setHp(e.target.value)}
                  aria-hidden="true"
                />

                {powRequired && (
                  <SwissPowCaptcha
                    ref={powRef}
                    scope="friend_link"
                    lang={language}
                    disabled={submitting}
                    highlighted={powHighlight}
                    onTokenChange={setPowToken}
                  />
                )}

                <div className="bl-form-bar">
                  <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{pl.submitHint}</span>
                  <button type="submit" className="ps-btn-primary" disabled={submitting}>
                    {submitting ? pl.submittingBtn : pl.submitBtn}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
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
