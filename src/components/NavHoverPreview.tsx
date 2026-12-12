import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import { GuestbookAvatar } from '../guestbook/shared'
import type { CountryViews, StatsSummary } from '../hooks/useStats'
import { Link } from '../router'
import { getCirclesI18n } from '../utils/i18n-circles'
import { getShanshiArcadeCopy } from '../utils/i18n-shanshi-arcade'
import { getShanshiArcadeV2Copy } from '../utils/i18n-shanshi-arcade-v2'
import { localizeShopItem } from '../utils/i18n-shanshi-catalog'
import { getLocaleTag, type Language } from '../utils/languages'
import { BrandLogo } from './BrandLogo'
import { ArcadeChipGlyph, NavArcadeCoverArt, type NavArcadeGameId } from './NavArcadeCoverArt'
import { NAV_PREVIEW_I18N } from './navPreviewI18n'
import type { PartialNavPreview } from './navPreviewLoader'
import {
  ArcadeGridIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BagSatchelIcon,
  BumpUpIcon,
  DewBoostIcon,
  DomainTierIcon,
  FrameCornerIcon,
  MarketStoreIcon,
  MedalRibbonIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
  VanityDiamondIcon,
} from './SwissIcons'
import './NavHoverPreview.css'

export interface PreviewNavTarget {
  id: string
  iconKind: string
  to: string
  label: string
  external: boolean
  pageSlug?: string
  rect: { left: number; top: number; width: number; height: number; bottom: number }
}

interface NavHoverPreviewProps {
  target: PreviewNavTarget
  data: PartialNavPreview | null
  language: Language
  stats?: StatsSummary | null
  countryViews?: CountryViews[] | null
  onPointerEnter: () => void
  onPointerLeave: () => void
  onNavigate: () => void
}

const WIDTH_BY_KIND: Record<string, number> = {
  blog: 472,
  circles: 448,
  shanshi: 448,
  arcade: 540,
  notes: 372,
  archive: 432,
  links: 440,
  guestbook: 388,
  domains: 420,
  observatory: 388,
  page: 356,
  custom: 320,
}

const SHORTCUT_MAP: Record<string, string> = {
  blog: 'G H',
  notes: 'G N',
  archive: 'G A',
  links: 'G L',
  guestbook: 'G G',
  domains: 'G D',
  observatory: 'G O',
}

function formatCompactNum(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`
  if (n >= 10000) return `${(n / 1000).toFixed(1)}K`
  return n.toLocaleString()
}

function formatShortDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString(locale, { month: '2-digit', day: '2-digit' })
  } catch {
    return ''
  }
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function NavHoverPreview({
  target,
  data,
  language,
  stats,
  countryViews = [],
  onPointerEnter,
  onPointerLeave,
  onNavigate,
}: NavHoverPreviewProps) {
  const copy = NAV_PREVIEW_I18N[language] || NAV_PREVIEW_I18N.en
  const circleKinds = getCirclesI18n(language).thread.kinds
  const arcadeCopy = getShanshiArcadeCopy(language)
  const arcadeV2Copy = getShanshiArcadeV2Copy(language)
  const locale = getLocaleTag(language)
  const isZh = language === 'zh' || language === 'zh-TW'

  const regionDisplay = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: 'region' })
    } catch {
      return null
    }
  }, [locale])

  if (typeof document === 'undefined') return null

  const kind = (
    target.iconKind in copy.descs ? target.iconKind : 'custom'
  ) as keyof typeof copy.descs

  const vw = window.innerWidth
  const blogHasCats = Boolean(data?.blog && data.blog.topCategories.length > 0)
  const rawW = kind === 'blog' && !blogHasCats ? 396 : WIDTH_BY_KIND[kind] || 380
  const cardW = Math.min(rawW, vw - 24)
  const clampedLeft = Math.max(12, Math.min(vw - cardW - 12, Math.round(target.rect.left)))
  const top = Math.round(target.rect.bottom)
  const indicatorLeft = Math.max(
    0,
    Math.min(cardW - 24, Math.round(target.rect.left - clampedLeft)),
  )
  const indicatorWidth = Math.max(24, Math.min(cardW - indicatorLeft, Math.round(target.rect.width)))
  const shortcut = SHORTCUT_MAP[kind]

  /* ── 1. BLOG: 2-Column Editorial Magazine Spread (Featured Lead + Category Index Rail) ── */
  const renderBlog = () => {
    const blog = data?.blog
    if (!blog) return null
    const [lead, ...rest] = blog.latestPosts
    const hasCats = blog.topCategories.length > 0
    return (
      <div className={`sw-np-blog-grid${hasCats ? '' : ' is-single'}`}>
        <div className="sw-np-blog-main">
          <div className="sw-np-subhead">{copy.sections.latestPosts}</div>
          {lead && (
            <Link
              to={`/posts/${encodeURIComponent(lead.slug)}`}
              className="sw-np-lead"
              onClick={onNavigate}
            >
              {lead.coverUrl && (
                <div className="sw-np-lead-thumb">
                  <img src={lead.coverUrl} alt="" loading="lazy" />
                </div>
              )}
              <div className="sw-np-lead-meta">
                {lead.categoryName && <span className="sw-np-tag">{lead.categoryName}</span>}
                <span>{copy.units.minRead(lead.readingMinutes)}</span>
                {lead.publishedAt && <span>{formatShortDate(lead.publishedAt, locale)}</span>}
              </div>
              <strong className="sw-np-lead-title">{lead.title}</strong>
              {lead.excerpt && <p className="sw-np-lead-excerpt">{lead.excerpt}</p>}
            </Link>
          )}
          {rest.length > 0 && (
            <div className="sw-np-mini-list">
              {rest.map((p) => (
                <Link
                  key={p.slug}
                  to={`/posts/${encodeURIComponent(p.slug)}`}
                  className="sw-np-mini-row"
                  onClick={onNavigate}
                >
                  <span className="sw-np-mini-title">{p.title}</span>
                  <span className="sw-np-row-meta">{copy.units.minRead(p.readingMinutes)}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {hasCats && (
          <div className="sw-np-blog-rail">
            <div className="sw-np-rail-kpi">
              <strong>{String(blog.totalPosts).padStart(2, '0')}</strong>
              <span>{copy.units.posts(blog.totalPosts).replace(/^\d+\s*/, '') || 'POSTS'}</span>
            </div>
            <div className="sw-np-subhead">{copy.sections.categories}</div>
            <div className="sw-np-cat-list">
              {blog.topCategories.map((c) => (
                <Link
                  key={c.slug}
                  to={`/categories/${encodeURIComponent(c.slug)}`}
                  className="sw-np-cat-row"
                  onClick={onNavigate}
                >
                  <span>{c.name}</span>
                  <em>{c.postCount}</em>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  /* ── 2. CIRCLES: Community Club Monograms + Forum Topic Stream ── */
  const renderCircles = () => {
    const cr = data?.circles
    if (!cr) return null
    return (
      <div className="sw-np-body sw-np-section">
        {cr.topCircles.length > 0 && (
          <>
            <div className="sw-np-subhead">{copy.sections.activeCircles}</div>
            <div className="sw-np-club-strip">
              {cr.topCircles.map((c) => (
                <Link
                  key={c.slug}
                  to={`/f/${encodeURIComponent(c.slug)}`}
                  className="sw-np-club-card"
                  onClick={onNavigate}
                >
                  {c.avatarUrl ? (
                    <img src={c.avatarUrl} alt="" className="sw-np-club-ava" />
                  ) : (
                    <span className="sw-np-club-ava is-mono">{c.name.slice(0, 1).toUpperCase()}</span>
                  )}
                  <div className="sw-np-club-info">
                    <strong>{c.name}</strong>
                    <span>
                      {copy.units.threads(c.threadCount)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}

        {cr.hotThreads.length > 0 && (
          <>
            <div className="sw-np-subhead" style={{ marginTop: 4 }}>
              {copy.sections.hotThreads}
            </div>
            <div className="sw-np-thread-list">
              {cr.hotThreads.map((th) => (
                <Link
                  key={th.id}
                  to={`/t/${encodeURIComponent(th.id)}`}
                  className="sw-np-thread-row"
                  onClick={onNavigate}
                >
                  <div className="sw-np-thread-main">
                    <div className="sw-np-thread-tags">
                      <span className="sw-np-tag">{circleKinds[th.kind] || th.kind}</span>
                      <span className="sw-np-thread-club">{th.circleName}</span>
                    </div>
                    <strong className="sw-np-thread-title">{th.title}</strong>
                  </div>
                  <span className={`sw-np-reply-pill${th.replyCount > 0 ? ' is-hot' : ''}`}>
                    {th.replyCount}
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    )
  }

  /* ── 2B. SHANSHI MARKET: 2×2 Hall Quick-Jump Grid + Featured Goods Showcase ── */
  const renderShanshi = () => {
    const sh = data?.shanshi
    if (!sh) return null
    const sym = sh.currencySymbol || 'SS'
    const halls = [
      {
        id: 'shop',
        to: '/shanshi?tab=shop',
        label: copy.marketHalls.shop,
        sub: copy.units.items(sh.totalItems),
        icon: <MarketStoreIcon size={14} />,
      },
      {
        id: 'medals',
        to: '/shanshi?tab=medals',
        label: copy.marketHalls.medals,
        sub: copy.units.medals(sh.totalMedals),
        icon: <MedalRibbonIcon size={14} />,
      },
      {
        id: 'uids',
        to: '/shanshi?tab=uids',
        label: copy.marketHalls.uids,
        sub: sh.uidRuleCount > 0 ? copy.units.rules(sh.uidRuleCount) : copy.marketHalls.uidSub,
        icon: <VanityDiamondIcon size={14} />,
      },
      {
        id: 'bag',
        to: '/shanshi?tab=bag',
        label: copy.marketHalls.bag,
        sub: copy.marketHalls.bagSub,
        icon: <BagSatchelIcon size={14} />,
      },
    ]

    const renderItemGlyph = (key: string, cat: 'consumable' | 'frame' | 'privilege') => {
      if (cat === 'frame' || key.startsWith('frame_')) return <FrameCornerIcon size={13} />
      if (key.includes('highlight')) return <SparkHighlightIcon size={13} />
      if (key.includes('bump')) return <BumpUpIcon size={13} />
      if (key.includes('checkin') || key.includes('boost')) return <DewBoostIcon size={13} />
      return <ShanshiCoinIcon size={13} />
    }

    return (
      <div className="sw-np-body sw-np-section">
        <div className="sw-np-subhead">{copy.sections.marketHalls}</div>
        <div className="sw-np-hall-grid">
          {halls.map((h) => (
            <Link key={h.id} to={h.to} className="sw-np-hall-card" onClick={onNavigate}>
              <span className="sw-np-hall-ico" aria-hidden="true">
                {h.icon}
              </span>
              <div className="sw-np-hall-info">
                <strong>{h.label}</strong>
                <span>{h.sub}</span>
              </div>
            </Link>
          ))}
        </div>

        {sh.featuredItems.length > 0 && (
          <>
            <div className="sw-np-subhead" style={{ marginTop: 4 }}>
              {copy.sections.featuredGoods}
            </div>
            <div className="sw-np-shop-list">
              {sh.featuredItems.map((it) => {
                const loc = localizeShopItem(language, it)
                return (
                  <Link
                    key={it.key}
                    to={`/shanshi?tab=shop&filter=${encodeURIComponent(it.category)}`}
                    className="sw-np-shop-row"
                    onClick={onNavigate}
                  >
                    <span className="sw-np-shop-ico" aria-hidden="true">
                      {renderItemGlyph(it.key, it.category)}
                    </span>
                    <span className="sw-np-shop-name">{loc.name}</span>
                    <span className="sw-np-tag">{copy.shopCats[it.category]}</span>
                    <span className="sw-np-price-pill">
                      <ShanshiCoinIcon size={10} />
                      <span>
                        {it.price.toLocaleString()} {sym}
                      </span>
                    </span>
                  </Link>
                )
              })}
            </div>
          </>
        )}
      </div>
    )
  }

  /* ── 2C. SHANSHI ARCADE: Immersive Dark Arcade Cabinet Launcher (3×2 Game Stage Covers + Live Jackpot Strip) ── */
  const renderArcade = () => {
    const arc = data?.arcade
    if (!arc) return null
    const sym = arc.currencySymbol || 'SS'
    const gameMeta: Record<NavArcadeGameId, { code: string; to: string; label: string; felt?: boolean }> = {
      quarry: { code: '01', to: '/arcade', label: arcadeCopy.tabQuarry },
      codebreaker: { code: '02', to: '/arcade/codebreaker', label: arcadeCopy.tabCodebreaker },
      mines: { code: '03', to: '/arcade/mines', label: arcadeCopy.tabMines },
      wheel: { code: '04', to: '/arcade/wheel', label: arcadeV2Copy.tabWheel },
      blackjack: { code: '05', to: '/arcade/blackjack', label: arcadeV2Copy.tabBlackjack, felt: true },
      hilo: { code: '06', to: '/arcade/hilo', label: arcadeV2Copy.tabHilo, felt: true },
    }
    const enabledGames = arc.games.filter((g) => g.enabled)
    const peakMult = enabledGames.reduce(
      (acc, g) => (g.highlightKind === 'mult' && g.highlightVal ? Math.max(acc, g.highlightVal) : acc),
      15,
    )
    const formatHighlight = (g: (typeof enabledGames)[number]) => {
      if (g.highlightKind === 'pity' && g.highlightVal) return copy.arcadeMeta.pity(g.highlightVal)
      if (g.highlightKind === 'reward' && g.highlightVal) return copy.arcadeMeta.topReward(g.highlightVal, sym)
      if (g.highlightKind === 'mult' && g.highlightVal) return copy.arcadeMeta.maxMult(g.highlightVal)
      return ''
    }

    return (
      <div className="sw-np-arc-cabinet">
        <div className="sw-np-arc-marquee">
          <div className="sw-np-arc-marquee-left">
            <span className="sw-np-arc-led" aria-hidden="true" />
            <span className="sw-np-arc-marquee-ico" aria-hidden="true">
              <ArcadeGridIcon size={13} />
            </span>
            <span className="sw-np-arc-marquee-title">{target.label}</span>
            {arc.totalPlays > 0 && (
              <span className="sw-np-arc-marquee-plays">{copy.units.plays(arc.totalPlays)}</span>
            )}
          </div>
          <div className="sw-np-arc-marquee-pills">
            <span className="sw-np-arc-pill is-jackpot">{copy.arcadeMeta.maxMult(peakMult)}</span>
            <span className="sw-np-arc-pill is-live">{copy.units.games(enabledGames.length)}</span>
          </div>
        </div>

        <div className="sw-np-arc-grid">
          {enabledGames.map((g) => {
            const meta = gameMeta[g.id]
            const hl = formatHighlight(g)
            return (
              <Link
                key={g.id}
                to={meta.to}
                className={`sw-np-arc-tile is-game-${g.id}${meta.felt ? ' is-felt' : ''}`}
                onClick={onNavigate}
              >
                <div className="sw-np-arc-stage">
                  <NavArcadeCoverArt game={g.id} />
                  <span className="sw-np-arc-code">{meta.code}</span>
                  <span className="sw-np-arc-chip">
                    <ArcadeChipGlyph size={10} />
                    <span>
                      {g.minCost}
                      {g.variableBet ? '+' : ''}
                    </span>
                  </span>
                </div>
                <div className="sw-np-arc-plate">
                  <strong className="sw-np-arc-name">{meta.label}</strong>
                  <div className="sw-np-arc-plate-foot">
                    <span className="sw-np-arc-sub">{hl || `${g.minCost}${g.variableBet ? '+' : ''} ${sym}`}</span>
                    <span className="sw-np-arc-play-ico" aria-hidden="true">
                      <ArrowRightIcon size={10} />
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>

        <div className="sw-np-arc-feed">
          <div className="sw-np-arc-feed-head">
            <span className="sw-np-arc-feed-dot" aria-hidden="true" />
            <span>{arc.recentWins.length > 0 ? copy.sections.recentWins : copy.arcadeMeta.fairTag}</span>
          </div>
          {arc.recentWins.length > 0 && (
            <div className="sw-np-arc-win-strip">
              {arc.recentWins.slice(0, 3).map((w) => {
                const gm = gameMeta[w.gameType] || gameMeta.quarry
                return (
                  <Link key={w.id} to={gm.to} className="sw-np-arc-win-chip" onClick={onNavigate}>
                    <div className="sw-np-arc-win-chip-top">
                      <span className="sw-np-arc-win-who">{w.playerName}</span>
                      <span className="sw-np-arc-win-pay">
                        +{w.payout.toLocaleString()} {sym}
                      </span>
                    </div>
                    <span className="sw-np-arc-win-title">{gm.label}</span>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </div>
    )
  }

  /* ── 3. NOTES (PULSE): Vertical Swiss Timeline Spine Feed ── */
  const renderNotes = () => {
    const notes = data?.notes
    if (!notes) return null
    return (
      <div className="sw-np-body">
        <div className="sw-np-timeline">
          {notes.latestNotes.map((n, idx) => (
            <Link key={n.id} to="/notes" className="sw-np-tl-item" onClick={onNavigate}>
              <span className={`sw-np-tl-node${idx === 0 ? ' is-first' : ''}`} aria-hidden="true" />
              <div className="sw-np-tl-content">
                <div className="sw-np-tl-meta">
                  <span>{formatShortDate(n.createdAt, locale)}</span>
                  {n.tags.map((tg) => (
                    <span key={tg} className="sw-np-tl-tag">
                      #{tg}
                    </span>
                  ))}
                  {n.imageCount > 0 && <span className="sw-np-tl-tag">IMG×{n.imageCount}</span>}
                </div>
                <p className="sw-np-tl-text">{n.excerpt}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    )
  }

  /* ── 4. ARCHIVE: Yearly Distribution Bar Chart + Series Book-Spine Cards ── */
  const renderArchive = () => {
    const arch = data?.archive
    if (!arch) return null
    const maxYearCount = Math.max(1, ...arch.years.map((y) => y.count))
    return (
      <div className="sw-np-body sw-np-section">
        {arch.years.length > 0 && (
          <>
            <div className="sw-np-subhead">{copy.sections.yearlyIndex}</div>
            <div className="sw-np-year-chart">
              {arch.years.map((y, idx) => {
                const pct = Math.max(12, Math.round((y.count / maxYearCount) * 100))
                return (
                  <Link key={y.year} to="/archive" className="sw-np-year-row" onClick={onNavigate}>
                    <code className="sw-np-year-lbl">{y.year}</code>
                    <span className="sw-np-year-track">
                      <span
                        className={`sw-np-year-fill${idx === 0 ? ' is-accent' : ''}`}
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                    <em className="sw-np-year-num">{y.count}</em>
                  </Link>
                )
              })}
            </div>
          </>
        )}

        {arch.topSeries.length > 0 && (
          <>
            <div className="sw-np-subhead" style={{ marginTop: 4 }}>
              {copy.sections.featuredSeries}
            </div>
            <div className="sw-np-series-grid">
              {arch.topSeries.map((s) => (
                <Link
                  key={s.slug}
                  to={`/series/${encodeURIComponent(s.slug)}`}
                  className="sw-np-series-spine"
                  onClick={onNavigate}
                >
                  <strong>{s.title}</strong>
                  <span>{copy.units.chapters(s.postCount)}</span>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    )
  }

  /* ── 5. LINKS: 2×2 Neighbor Identity Cards (with Site Logos) + Live RSS Ticker ── */
  const renderLinks = () => {
    const links = data?.links
    if (!links) return null
    return (
      <div className="sw-np-body sw-np-section">
        <div className="sw-np-subhead">
          {copy.sections.featuredLinks}
          {links.rssCount > 0 && <em> · {copy.units.rss(links.rssCount)}</em>}
        </div>
        <div className="sw-np-neighbor-grid">
          {links.featuredLinks.map((lk) => (
            <a
              key={lk.url}
              href={lk.url}
              target="_blank"
              rel="noopener noreferrer"
              className="sw-np-neighbor-card"
              onClick={onNavigate}
            >
              <div className="sw-np-neighbor-top">
                {lk.logoUrl ? (
                  <img src={lk.logoUrl} alt="" className="sw-np-neighbor-logo" loading="lazy" />
                ) : (
                  <span className="sw-np-neighbor-logo is-mono">
                    {lk.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="sw-np-neighbor-id">
                  <strong>{lk.name}</strong>
                  <span>{safeHost(lk.url)}</span>
                </div>
              </div>
              {lk.description && <p className="sw-np-neighbor-desc">{lk.description}</p>}
            </a>
          ))}
        </div>
        {links.latestFeedItems && links.latestFeedItems.length > 0 && (
          <a
            href={links.latestFeedItems[0].url}
            target="_blank"
            rel="noopener noreferrer"
            className="sw-np-rss-ticker"
            onClick={onNavigate}
          >
            <span className="sw-np-rss-dot" aria-hidden="true" />
            <span className="sw-np-rss-site">{links.latestFeedItems[0].siteName}</span>
            <span className="sw-np-rss-title">{links.latestFeedItems[0].title}</span>
          </a>
        )}
      </div>
    )
  }

  /* ── 6. GUESTBOOK: Tactile Visitor Signature Notes with Boring Avatars ── */
  const renderGuestbook = () => {
    const gb = data?.guestbook
    if (!gb) return null
    return (
      <div className="sw-np-body">
        <div className="sw-np-sig-stack">
          {gb.latestMessages.map((m) => (
            <Link key={m.id} to="/guestbook" className="sw-np-sig-card" onClick={onNavigate}>
              <div className="sw-np-sig-head">
                <span className="sw-np-sig-author">
                  <GuestbookAvatar seed={m.seed || m.name} avatarUrl={m.avatarUrl} frame={m.avatarFrame} size={20} />
                  <strong>{m.name}</strong>
                </span>
                <span className="sw-np-row-meta">{formatShortDate(m.createdAt, locale)}</span>
              </div>
              <p className="sw-np-sig-body">{m.body}</p>
            </Link>
          ))}
        </div>
      </div>
    )
  }

  /* ── 7. DOMAINS: High-Contrast Swiss Vault Specimen Plaques (2×2 Grid) ── */
  const renderDomains = () => {
    const dom = data?.domains
    if (!dom) return null
    return (
      <div className="sw-np-body sw-np-section">
        <div className="sw-np-subhead">
          {copy.sections.vaultShowcase}
          {dom.inquireCount > 0 && <em> · {copy.units.inquire(dom.inquireCount)}</em>}
        </div>
        <div className="sw-np-vault-grid">
          {dom.items.map((d) => (
            <Link key={d.domain} to="/domains" className="sw-np-vault-plaque" onClick={onNavigate}>
              <div className="sw-np-vault-top">
                <DomainTierIcon tier={d.tierStatus} size={9} className={`is-tier-${d.tierStatus}`} />
                <span className={`sw-np-vault-tier is-tier-${d.tierStatus}`}>
                  {copy.domainTier[d.tierStatus]}
                </span>
              </div>
              <strong className="sw-np-vault-name">{d.domain}</strong>
              <span className="sw-np-vault-tag">
                {(isZh ? d.tagZh || d.noteZh : d.tagEn || d.noteEn) || d.priceHint || copy.digitalAssetFallback}
              </span>
            </Link>
          ))}
        </div>
      </div>
    )
  }

  /* ── 8. OBSERVATORY: Inverted Carbon Telemetry Instrument Console ── */
  const renderObservatory = () => {
    const safeList = Array.isArray(countryViews) ? countryViews : []
    const topRegions = [...safeList]
      .filter((c): c is { code: string; views: number } => Boolean(c.code && c.views > 0))
      .sort((a, b) => b.views - a.views)
      .slice(0, 3)
    const maxViews = topRegions[0]?.views || 1
    const regionCount = stats?.countries ?? safeList.length

    return (
      <div className="sw-np-obs-body">
        <div className="sw-np-obs-banner">
          <span className="sw-np-obs-pulse" aria-hidden="true" />
          <span className="sw-np-obs-title">{target.label}</span>
          <span className="sw-np-obs-live">{copy.liveBadge}</span>
        </div>
        <div className="sw-np-metrics is-obs">
          <div className="sw-np-metric">
            <strong>{stats ? formatCompactNum(stats.pageviews) : '—'}</strong>
            <span>{copy.units.pageviews}</span>
          </div>
          <div className="sw-np-metric">
            <strong>{stats ? formatCompactNum(stats.visitors) : '—'}</strong>
            <span>{copy.units.visitors}</span>
          </div>
          <div className="sw-np-metric">
            <strong>{regionCount || '—'}</strong>
            <span>{copy.units.regions}</span>
          </div>
        </div>
        {topRegions.length > 0 && (
          <div className="sw-np-obs-regions">
            <div className="sw-np-subhead">{copy.sections.topRegions}</div>
            <div className="sw-np-bars">
              {topRegions.map((r) => {
                let label = r.code
                try {
                  label = regionDisplay?.of(r.code) || r.code
                } catch {
                  label = r.code
                }
                const pct = Math.max(8, Math.round((r.views / maxViews) * 100))
                return (
                  <div key={r.code} className="sw-np-bar-row">
                    <div className="sw-np-bar-meta">
                      <span className="sw-np-reg-label">
                        <code className="sw-np-iso">{r.code}</code>
                        <span>{label}</span>
                      </span>
                      <code>{formatCompactNum(r.views)}</code>
                    </div>
                    <div className="sw-np-bar-track">
                      <div className="sw-np-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    )
  }

  /* ── 9. PAGE (About / Standalone Editorial Dossier) ── */
  const renderPage = () => {
    const pg = target.pageSlug ? data?.pages?.[target.pageSlug] : undefined
    if (!pg) return null
    const isAbout = target.pageSlug === 'about'
    return (
      <div className="sw-np-body sw-np-dossier">
        <div className="sw-np-dossier-head">
          {isAbout && <BrandLogo size={20} label="" />}
          <div className="sw-np-dossier-title-wrap">
            <strong className="sw-np-dossier-title">{pg.title}</strong>
          </div>
          {pg.updatedAt && (
            <span className="sw-np-kpi">{formatShortDate(pg.updatedAt, locale)}</span>
          )}
        </div>
        <p className="sw-np-excerpt">{pg.excerpt}</p>
      </div>
    )
  }

  /* ── 10. CUSTOM EXTERNAL LINK ── */
  const renderCustom = () => (
    <div className="sw-np-body sw-np-section">
      <div className="sw-np-subhead">{copy.sections.externalDest}</div>
      <div className="sw-np-url-box">{target.to}</div>
    </div>
  )

  const renderHeaderKpi = () => {
    if (!data) return ''
    switch (kind) {
      case 'blog':
        return copy.units.posts(data.blog?.totalPosts || 0)
      case 'circles':
        return `${copy.units.circles(data.circles?.totalCircles || 0)} · ${copy.units.threads(data.circles?.totalThreads || 0)}`
      case 'shanshi':
        return `${copy.units.items(data.shanshi?.totalItems || 0)} · ${copy.units.medals(data.shanshi?.totalMedals || 0)}`
      case 'arcade': {
        const liveCount = data.arcade?.games.filter((g) => g.enabled).length || 0
        return copy.units.games(liveCount)
      }
      case 'notes':
        return copy.units.notes(data.notes?.totalNotes || 0)
      case 'archive':
        return copy.units.posts(data.archive?.totalPosts || 0)
      case 'links':
        return copy.units.links(data.links?.totalLinks || 0)
      case 'guestbook':
        return copy.units.messages(data.guestbook?.totalMessages || 0)
      case 'domains':
        return copy.units.domains(data.domains?.totalDomains || 0)
      default:
        return ''
    }
  }

  // Blog (when 2-column with categories), Arcade, Observatory, and Page render their own tailored bespoke headers
  const hasBespokeHeader =
    (kind === 'blog' && blogHasCats) || kind === 'arcade' || kind === 'observatory' || kind === 'page'

  return createPortal(
    <div
      className={`sw-nav-preview is-kind-${kind}`}
      role="region"
      aria-label={target.label}
      style={{ top, left: clampedLeft, width: cardW }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {/* Top 3px Vermilion alignment beam directly beneath the hovered nav tab */}
      <span
        className="sw-np-beam"
        aria-hidden="true"
        style={{ left: indicatorLeft, width: indicatorWidth }}
      />

      {!hasBespokeHeader && (
        <div className="sw-np-head">
          <div className="sw-np-head-left">
            <p className="sw-np-desc">{copy.descs[kind]}</p>
          </div>
          {renderHeaderKpi() && <span className="sw-np-kpi">{renderHeaderKpi()}</span>}
        </div>
      )}

      {kind === 'blog' && renderBlog()}
      {kind === 'circles' && renderCircles()}
      {kind === 'shanshi' && renderShanshi()}
      {kind === 'arcade' && renderArcade()}
      {kind === 'notes' && renderNotes()}
      {kind === 'archive' && renderArchive()}
      {kind === 'links' && renderLinks()}
      {kind === 'guestbook' && renderGuestbook()}
      {kind === 'domains' && renderDomains()}
      {kind === 'observatory' && renderObservatory()}
      {kind === 'page' && renderPage()}
      {kind === 'custom' && renderCustom()}

      <div className="sw-np-foot">
        <div className="sw-np-foot-left">
          {shortcut ? (
            <kbd className="sw-np-kbd">{shortcut}</kbd>
          ) : (
            <span className="sw-np-route">{target.to}</span>
          )}
          {kind === 'archive' && (
            <Link to="/series" className="sw-np-sub-link" onClick={onNavigate}>
              {copy.actions.allSeries}
            </Link>
          )}
          {kind === 'shanshi' && (
            <Link to="/shanshi?tab=bag" className="sw-np-sub-link" onClick={onNavigate}>
              {copy.actions.openBag}
            </Link>
          )}
          {kind === 'arcade' && (
            <Link to="/shanshi" className="sw-np-sub-link" onClick={onNavigate}>
              {copy.actions.openMarket}
            </Link>
          )}
        </div>
        {target.external ? (
          <a
            href={target.to}
            target="_blank"
            rel="noopener noreferrer"
            className="sw-np-go"
            onClick={onNavigate}
          >
            <span>{copy.actions.openExternal}</span>
            <ArrowUpRightIcon size={12} />
          </a>
        ) : (
          <Link to={target.to} className={`sw-np-go${kind === 'arcade' ? ' is-arcade-cta' : ''}`} onClick={onNavigate}>
            <span>{kind === 'arcade' ? copy.arcadeMeta.playNow : copy.actions.openSection(target.label)}</span>
            <ArrowRightIcon size={12} />
          </Link>
        )}
      </div>
    </div>,
    document.body,
  )
}
