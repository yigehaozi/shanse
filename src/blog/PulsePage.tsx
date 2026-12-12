import { useEffect, useMemo, useState } from 'react'
import { getBrandDisplayName, getLocaleTag, type Language } from '../utils/constants'
import { PULSE_I18N } from '../utils/i18n-features'
import { Link, navigate } from '../router'
import { ReactionIcon } from './BlogIcons'
import { ImageLightbox, type LightboxState } from './ImageLightbox'
import { NewsletterBox } from './NewsletterBox'
import { SiteFooter } from './SiteFooter'
import { UserCardTrigger } from './UserHoverCard'
import { consumeInitialRouteData, fetchPulseNotes, togglePulseLike } from './api'
import { beginAjaxActivity, getAjaxCache, setAjaxCache } from '../utils/ajaxCache'
import type { BlogBootstrap, PulseNoteItem, PulseNotesResponse } from './types'
import { toast } from '../components/SwissToast'
import { ArrowLeftIcon, ArrowRightIcon, ArrowUpRightIcon, CloseIcon, RefreshIcon } from '../components/SwissIcons'
import './prose.css'
import './blog.css'

interface PulsePageProps {
  language: Language
  bootstrap: BlogBootstrap | null
  initialTag?: string
  onCopyEmail: () => void
  onCopyWechat: () => void
}

function formatPulseTimestamp(iso: string, locale: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
}

export function PulsePage({
  language,
  bootstrap,
  initialTag = '',
  onCopyEmail,
  onCopyWechat,
}: PulsePageProps) {
  const copy = PULSE_I18N[language]
  const locale = getLocaleTag(language)
  const [activeTag, setActiveTag] = useState(initialTag)
  const [page, setPage] = useState(1)
  const [retrySeed, setRetrySeed] = useState(0)
  const pulseCacheKey = `pulse:notes:${page}:${activeTag}`
  const [data, setData] = useState<PulseNotesResponse | null>(() => {
    if (!initialTag) {
      const ssr = consumeInitialRouteData('/notes')?.pulseNotes ?? null
      if (ssr) {
        setAjaxCache(pulseCacheKey, ssr, 90_000)
        return ssr
      }
    }
    return getAjaxCache<PulseNotesResponse>(pulseCacheKey, { allowStale: true })
  })
  const [loading, setLoading] = useState(!data)
  const [error, setError] = useState(false)
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({})

  useEffect(() => {
    setActiveTag(initialTag)
    setPage(1)
  }, [initialTag])

  useEffect(() => {
    document.title = `${copy.title} · ${getBrandDisplayName(bootstrap?.settings.siteTitle, language)}`
  }, [copy.title, bootstrap?.settings.siteTitle, language])

  useEffect(() => {
    const cached = getAjaxCache<PulseNotesResponse>(pulseCacheKey, { allowStale: true })
    if (cached) {
      setData(cached)
      setLoading(false)
      setError(false)
    } else if (!data) {
      setLoading(true)
    }
    const controller = new AbortController()
    const doneAjax = beginAjaxActivity()
    setError(false)
    fetchPulseNotes({ page, limit: 20, tag: activeTag }, controller.signal)
      .then(res => {
        if (!controller.signal.aborted) {
          setAjaxCache(pulseCacheKey, res, 90_000)
          setData(res)
        }
      })
      .catch(err => {
        if (!(err instanceof DOMException && err.name === 'AbortError')) setError(true)
      })
      .finally(() => {
        doneAjax()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [pulseCacheKey, page, activeTag, retrySeed])

  const selectTag = (tag: string) => {
    setActiveTag(tag)
    setPage(1)
    navigate(tag ? `/notes?tag=${encodeURIComponent(tag)}` : '/notes', { replace: true })
  }

  const handleToggleLike = async (note: PulseNoteItem) => {
    if (likingIds[note.id]) return
    setLikingIds(prev => ({ ...prev, [note.id]: true }))
    try {
      const res = await togglePulseLike(note.id)
      setData(prev =>
        prev
          ? {
              ...prev,
              notes: prev.notes.map(n =>
                n.id === note.id ? { ...n, liked: res.liked, likeCount: res.likeCount } : n,
              ),
            }
          : prev,
      )
    } catch {
      toast.error(copy.loadError)
    } finally {
      setLikingIds(prev => ({ ...prev, [note.id]: false }))
    }
  }

  const totalSparks = useMemo(
    () => (data?.notes ?? []).reduce((sum, n) => sum + (n.likeCount || 0), 0),
    [data?.notes],
  )
  const maxTagCount = useMemo(
    () => Math.max(1, ...(data?.tags ?? []).map(t => t.count)),
    [data?.tags],
  )

  return (
    <main className="bl-page">
      <div className="bl-container">
        <header className="bl-masthead bl-pulse-masthead">
          <div className="bl-pulse-masthead-row">
            <div className="bl-pulse-masthead-copy">
              <h1 className="bl-masthead-headline">
                {copy.title}
                <i className="bl-masthead-dot" aria-hidden="true" />
              </h1>
              <p className="bl-post-excerpt" style={{ marginTop: 10, maxWidth: 680 }}>
                {copy.subtitle}
              </p>
            </div>
            <a className="ps-btn-glass bl-pulse-compose-btn" href="/admin/#pulse">
              <span>{copy.composeAdmin}</span> <ArrowUpRightIcon size={12} />
            </a>
          </div>
        </header>

        {/* Flush 46px Swiss Topic Index Bar (aligned with Home & Archive bars, zero vertical scroll) */}
        <div className="bl-stream-bar bl-pulse-topic-bar">
          <nav className="bl-section-tabs" aria-label={copy.topicsLedger}>
            <button
              type="button"
              className={`bl-section-tab${!activeTag ? ' is-active' : ''}`}
              onClick={() => selectTag('')}
            >
              <span>{copy.allTopics}</span>
              {data && <span className="bl-section-tab-n">{data.total}</span>}
            </button>
            {(data?.tags ?? []).map(t => (
              <button
                key={t.name}
                type="button"
                className={`bl-section-tab${activeTag.toLowerCase() === t.name.toLowerCase() ? ' is-active' : ''}`}
                onClick={() => selectTag(activeTag.toLowerCase() === t.name.toLowerCase() ? '' : t.name)}
              >
                <span>#{t.name}</span>
                <span className="bl-section-tab-n">{t.count}</span>
              </button>
            ))}
          </nav>

          <div className={`bl-pulse-bar-meta${activeTag ? ' has-filter' : ''}`}>
            <span className="bl-links-bar-spec">
              PULSE // {String(data?.total ?? 0).padStart(2, '0')}
            </span>
            {activeTag && (
              <button type="button" className="bl-pulse-clear-btn" onClick={() => selectTag('')}>
                <span>#{activeTag}</span>
                <CloseIcon size={11} />
              </button>
            )}
          </div>
        </div>

        {/* Balanced 2-Column Swiss Architectural Layout */}
        <div className="bl-grid">
          <section className="bl-stream bl-pulse-stream" aria-busy={loading}>
            {loading && !data && (
              <div className="bl-pulse-timeline" aria-busy="true">
                {[0, 1, 2].map(n => (
                  <div key={n} className="bl-skeleton-row" style={{ paddingBlock: 24 }}>
                    <div className="bl-skel-bar" style={{ width: '24%' }} />
                    <div className="bl-skel-bar" style={{ width: '84%' }} />
                    <div className="bl-skel-bar" style={{ width: '58%' }} />
                  </div>
                ))}
              </div>
            )}

            {error && (
              <div className="bl-empty">
                <p>{copy.loadError}</p>
                <button type="button" className="ps-btn-glass" onClick={() => setRetrySeed(s => s + 1)}>
                  <RefreshIcon size={12} /> <span>{copy.retry}</span>
                </button>
              </div>
            )}

            {!loading && !error && data && data.notes.length === 0 && (
              <div className="bl-empty">
                <h3>{copy.emptyTitle}</h3>
                <p>{copy.emptyHint}</p>
                {activeTag && (
                  <button type="button" className="ps-btn-glass" onClick={() => selectTag('')}>
                    {copy.clearFilter}
                  </button>
                )}
              </div>
            )}

            {data && data.notes.length > 0 && (
              <div className="bl-pulse-timeline">
                {data.notes.map((note, idx) => {
                  const serial = String((data.page - 1) * data.limit + idx + 1).padStart(2, '0')
                  return (
                    <article key={note.id} className={`bl-pulse-item${note.pinned ? ' is-pinned' : ''}`}>
                      <div className="bl-pulse-rail" aria-hidden="true">
                        <span className="bl-pulse-node" />
                      </div>
                      <div className="bl-pulse-card">
                        <header className="bl-pulse-head">
                          <div className="bl-pulse-meta">
                            <span className="bl-post-serial">P.{serial}</span>
                            {note.pinned && <span className="bl-badge bl-badge-accent">{copy.pinned}</span>}
                            <time dateTime={note.createdAt}>{formatPulseTimestamp(note.createdAt, locale)}</time>
                          </div>
                          {note.author && (
                            <UserCardTrigger
                              language={language}
                              user={{
                                kind: 'author',
                                handle: note.author.username,
                                displayName: note.author.displayName,
                                avatarUrl: note.author.avatarUrl,
                                seed: note.author.id,
                                role: note.author.role,
                                bio: note.author.bio || bootstrap?.settings.defaultAuthorBio,
                              }}
                            >
                              <Link className="bl-pulse-author" to={`/authors/${encodeURIComponent(note.author.username)}`}>
                                @{note.author.displayName}
                              </Link>
                            </UserCardTrigger>
                          )}
                        </header>

                        <div
                          className="md-prose bl-pulse-prose"
                          dangerouslySetInnerHTML={{ __html: note.contentHtml }}
                        />

                        {note.images.length > 0 && (
                          <div className="bl-pulse-gallery" data-count={Math.min(4, note.images.length)}>
                            {note.images.slice(0, 4).map((src, imgIdx) => (
                              <button
                                key={`${note.id}-img-${imgIdx}`}
                                type="button"
                                className="bl-pulse-img-btn"
                                aria-label={copy.imageAlt(imgIdx)}
                                onClick={() =>
                                  setLightbox({
                                    items: note.images.slice(0, 4).map((u, k) => ({
                                      src: u,
                                      alt: copy.imageAlt(k),
                                    })),
                                    index: imgIdx,
                                  })
                                }
                              >
                                <img src={src} alt={copy.imageAlt(imgIdx)} loading="lazy" decoding="async" />
                              </button>
                            ))}
                          </div>
                        )}

                        <footer className="bl-pulse-foot">
                          <div className="bl-tag-row">
                            {note.tags.map(tg => (
                              <button
                                key={tg}
                                type="button"
                                className={`bl-tag-chip${activeTag.toLowerCase() === tg.toLowerCase() ? ' is-active' : ''}`}
                                onClick={() => selectTag(activeTag.toLowerCase() === tg.toLowerCase() ? '' : tg)}
                              >
                                #{tg}
                              </button>
                            ))}
                          </div>

                          <button
                            type="button"
                            className={`bl-pulse-like-btn${note.liked ? ' is-liked' : ''}`}
                            onClick={() => void handleToggleLike(note)}
                            aria-pressed={Boolean(note.liked)}
                          >
                            <ReactionIcon kind="insight" active={Boolean(note.liked)} size={13} />
                            <span>{note.liked ? copy.sparked : copy.spark}</span>
                            <strong>{note.likeCount}</strong>
                          </button>
                        </footer>
                      </div>
                    </article>
                  )
                })}

                {(data.page > 1 || data.hasMore) && (
                  <nav className="bl-pagination" aria-label="Pulse Pagination" style={{ marginTop: 24 }}>
                    <button
                      type="button"
                      className="ps-btn-glass"
                      disabled={data.page <= 1}
                      onClick={() => {
                        setPage(p => Math.max(1, p - 1))
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                    >
                      <ArrowLeftIcon size={12} /> <span>{copy.prev}</span>
                    </button>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                      PAGE {String(data.page).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      className="ps-btn-glass"
                      disabled={!data.hasMore}
                      onClick={() => {
                        setPage(p => p + 1)
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                    >
                      <span>{copy.next}</span> <ArrowRightIcon size={12} />
                    </button>
                  </nav>
                )}
              </div>
            )}
          </section>

          <aside className="bl-aside bl-pulse-page-aside">
            {/* Pulse Telemetry Strip */}
            <div className="bl-pulse-strip" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
              <div className="bl-pulse-cell">
                <strong className="bl-pulse-num">{data?.total ?? 0}</strong>
                <span className="bl-pulse-lbl">{copy.statPulses}</span>
              </div>
              <div className="bl-pulse-cell">
                <strong className="bl-pulse-num">{data?.tags.length ?? 0}</strong>
                <span className="bl-pulse-lbl">{copy.statTopics}</span>
              </div>
              <div className="bl-pulse-cell">
                <strong className="bl-pulse-num">{totalSparks}</strong>
                <span className="bl-pulse-lbl">{copy.statSparks}</span>
              </div>
            </div>

            {/* Proportional Topic Density Ledger */}
            {data && data.tags.length > 0 && (
              <div className="bl-aside-block">
                <div className="bl-aside-title">{copy.topicsLedger}</div>
                <div className="bl-tag-ledger">
                  {data.tags.slice(0, 12).map(tg => {
                    const isActive = activeTag.toLowerCase() === tg.name.toLowerCase()
                    const pct = Math.max(12, Math.round((tg.count / maxTagCount) * 100))
                    return (
                      <button
                        key={tg.name}
                        type="button"
                        className={`bl-tag-ledger-row bl-pulse-ledger-btn${isActive ? ' is-active' : ''}`}
                        onClick={() => selectTag(isActive ? '' : tg.name)}
                      >
                        <span className="bl-tag-ledger-name">#{tg.name}</span>
                        <span className="bl-tag-ledger-bar-wrap" aria-hidden="true">
                          <span className="bl-tag-ledger-bar" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="bl-tag-ledger-n">{String(tg.count).padStart(2, '0')}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Double Opt-in Newsletter Box */}
            {bootstrap?.settings.newsletterEnabled !== false && (
              <NewsletterBox language={language} variant="sidebar" />
            )}
          </aside>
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
        fallbackLabel="PULSE"
        onChangeIndex={nextIdx => setLightbox(prev => (prev ? { ...prev, index: nextIdx } : null))}
        onClose={() => setLightbox(null)}
      />
    </main>
  )
}
