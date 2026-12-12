import {
  fetchArchive,
  fetchCustomPage,
  fetchFriendLinks,
  fetchNavPreview,
  fetchPosts,
  fetchPublicDomains,
  fetchPulseNotes,
  fetchSeriesList,
} from '../blog/api'
import type { NavPreviewPayload } from '../blog/types'
import { fetchCirclesDirectory } from '../circles/circlesApi'
import type { CountryViews, StatsSummary } from '../hooks/useStats'

const TTL_MS = 60_000

export type PartialNavPreview = Partial<Omit<NavPreviewPayload, 'pages'>> & {
  pages?: NavPreviewPayload['pages']
}

let cachedUserKey = '__anon__'
let aggregatedCache: { data: NavPreviewPayload; ts: number } | null = null
let aggregatedUnavailableUntil = 0
let aggregatedInflight: Promise<NavPreviewPayload | null> | null = null

const sectionCache = new Map<string, { value: unknown; ts: number }>()
const sectionInflight = new Map<string, Promise<unknown>>()

export function syncNavPreviewUser(userId: string | null | undefined) {
  const nextKey = userId || '__anon__'
  if (nextKey !== cachedUserKey) {
    cachedUserKey = nextKey
    aggregatedCache = null
    sectionCache.clear()
  }
}

export function getCachedNavPreviewSnapshot(): PartialNavPreview {
  const merged: PartialNavPreview =
    aggregatedCache && Date.now() - aggregatedCache.ts < TTL_MS
      ? { ...aggregatedCache.data }
      : {}
  const now = Date.now()
  for (const [key, entry] of sectionCache.entries()) {
    if (now - entry.ts >= TTL_MS) continue
    if (key.startsWith('page:')) {
      const slug = key.slice(5)
      if (!merged.pages) merged.pages = {}
      if (entry.value) merged.pages[slug] = entry.value as NavPreviewPayload['pages'][string]
    } else if (merged[key as keyof PartialNavPreview] === undefined || merged[key as keyof PartialNavPreview] === null) {
      ;(merged as Record<string, unknown>)[key] = entry.value
    }
  }
  return merged
}

function stripMdExcerpt(md: string, maxLen: number): string {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*_`~|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

async function fetchFallbackSection(kind: string, pageSlug?: string): Promise<PartialNavPreview> {
  const cacheKey = kind === 'page' && pageSlug ? `page:${pageSlug}` : kind
  const existing = sectionCache.get(cacheKey)
  if (existing && Date.now() - existing.ts < TTL_MS) {
    return getCachedNavPreviewSnapshot()
  }

  let task = sectionInflight.get(cacheKey)
  if (!task) {
    task = (async () => {
      try {
        switch (kind) {
          case 'blog': {
            const [feed, taxRes] = await Promise.all([
              fetchPosts({ limit: 3 }),
              fetch('/api/blog/taxonomy', { credentials: 'same-origin' })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
            ])
            const cats: Array<{ slug: string; name: string; postCount: number }> = Array.isArray(
              taxRes?.categories,
            )
              ? taxRes.categories
                  .filter((c: { postCount?: number }) => Number(c.postCount || 0) > 0)
                  .slice(0, 5)
                  .map((c: { slug: string; name: string; postCount?: number }) => ({
                    slug: c.slug,
                    name: c.name,
                    postCount: Number(c.postCount || 0),
                  }))
              : []
            const value: NavPreviewPayload['blog'] = {
              totalPosts: Number(feed.total || feed.posts.length || 0),
              totalCategories: Array.isArray(taxRes?.categories) ? taxRes.categories.length : cats.length,
              totalSeries: 0,
              latestPosts: (feed.posts || []).slice(0, 3).map((p) => ({
                slug: p.slug,
                title: p.title,
                excerpt: p.protected ? '' : String(p.excerpt || '').slice(0, 96),
                coverUrl: p.coverUrl || null,
                categoryName: p.category?.name || '',
                readingMinutes: Number(p.readingMinutes || 1),
                publishedAt: p.publishedAt || null,
                protected: Boolean(p.protected),
              })),
              topCategories: cats,
            }
            sectionCache.set(cacheKey, { value, ts: Date.now() })
            break
          }

          case 'circles': {
            const dir = await fetchCirclesDirectory({ sort: 'active', limit: 6 })
            const list = dir.circles || []
            const value: NavPreviewPayload['circles'] = {
              totalCircles: Number(dir.total || list.length || 0),
              totalThreads: list.reduce((acc, c) => acc + Number(c.threadCount || 0), 0),
              totalMembers: list.reduce((acc, c) => acc + Number(c.memberCount || 0), 0),
              topCircles: list.slice(0, 3).map((c) => ({
                slug: c.slug,
                name: c.name,
                tagline: String(c.tagline || '').slice(0, 64),
                avatarUrl: c.avatarUrl || '',
                threadCount: Number(c.threadCount || 0),
                memberCount: Number(c.memberCount || 0),
              })),
              hotThreads: (dir.hotThreads || []).slice(0, 3).map((th) => ({
                id: th.id,
                title: th.title,
                kind: th.kind || 'discussion',
                circleSlug: th.circleSlug,
                circleName: th.circleName,
                replyCount: Number(th.replyCount || 0),
              })),
            }
            sectionCache.set(cacheKey, { value, ts: Date.now() })
            break
          }

          case 'notes': {
            const res = await fetchPulseNotes({ limit: 3 })
            const value: NavPreviewPayload['notes'] = {
              totalNotes: Number(res.total || res.notes.length || 0),
              latestNotes: (res.notes || []).slice(0, 3).map((n) => ({
                id: n.id,
                excerpt: stripMdExcerpt(n.contentMd, 88),
                tags: (n.tags || []).slice(0, 2),
                likeCount: Number(n.likeCount || 0),
                imageCount: Array.isArray(n.images) ? n.images.length : 0,
                createdAt: n.createdAt,
              })),
            }
            sectionCache.set(cacheKey, { value, ts: Date.now() })
            break
          }

          case 'archive': {
            const [arch, seriesRes] = await Promise.all([
              fetchArchive(),
              fetchSeriesList().catch(() => null),
            ])
            const years = (arch.years || []).slice(0, 5).map((y) => ({
              year: String(y.year),
              count: y.posts.length,
            }))
            const totalPosts = (arch.years || []).reduce((acc, y) => acc + y.posts.length, 0)
            const topSeries = (seriesRes?.series || []).slice(0, 2).map((s) => ({
              slug: s.slug,
              title: s.title,
              postCount: Number(s.stats?.postCount || 0),
            }))
            const value: NavPreviewPayload['archive'] = { totalPosts, years, topSeries }
            sectionCache.set(cacheKey, { value, ts: Date.now() })
            break
          }

          case 'links': {
            const res = await fetchFriendLinks()
            const list = res.links || []
            const value: NavPreviewPayload['links'] = {
              totalLinks: list.length,
              rssCount: list.filter((l) => Boolean(l.rssUrl && l.rssUrl.trim())).length,
              featuredLinks: list.slice(0, 4).map((l) => ({
                name: l.name,
                url: l.url,
                logoUrl: l.logoUrl || '',
                description: String(l.description || '').slice(0, 56),
              })),
              latestFeedItems: (res.feedItems || []).slice(0, 2).map((f) => ({
                title: f.title,
                url: f.url,
                siteName: f.siteName,
              })),
            }
            sectionCache.set(cacheKey, { value, ts: Date.now() })
            break
          }

          case 'guestbook': {
            const resp = await fetch('/api/guestbook/messages?limit=3', { credentials: 'same-origin' })
            if (!resp.ok) break
            const json = (await resp.json()) as {
              messages?: Array<{
                id: string
                name: string
                seed: string
                avatarUrl?: string | null
                avatarFrame?: string
                body: string
                publishedAt?: string
                createdAt: string
              }>
              hasMore?: boolean
            }
            const msgs = json.messages || []
            const value: NavPreviewPayload['guestbook'] = {
              totalMessages: msgs.length,
              latestMessages: msgs.slice(0, 3).map((m) => ({
                id: m.id,
                name: m.name,
                seed: m.seed || m.name,
                avatarUrl: m.avatarUrl || null,
                avatarFrame: m.avatarFrame || '',
                body: String(m.body || '').replace(/\s+/g, ' ').trim().slice(0, 80),
                createdAt: m.publishedAt || m.createdAt,
              })),
            }
            sectionCache.set(cacheKey, { value, ts: Date.now() })
            break
          }

          case 'domains': {
            const res = await fetchPublicDomains()
            const items = res.domains || []
            const value: NavPreviewPayload['domains'] = {
              totalDomains: items.length,
              inquireCount: items.filter((d) => d.tierStatus === 'inquire').length,
              items: items.slice(0, 4).map((d) => ({
                domain: d.domain,
                tierStatus: d.tierStatus,
                tagZh: d.tagZh || '',
                tagEn: d.tagEn || d.tagZh || '',
                noteZh: String(d.noteZh || '').slice(0, 40),
                noteEn: String(d.noteEn || d.noteZh || '').slice(0, 40),
                priceHint: d.priceHint || '',
              })),
            }
            sectionCache.set(cacheKey, { value, ts: Date.now() })
            break
          }

          case 'shanshi': {
            const [shopRes, medalsRes] = await Promise.all([
              fetch('/api/economy/shop', { credentials: 'same-origin' })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
              fetch('/api/economy/medals', { credentials: 'same-origin' })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
            ])
            if (!shopRes && !medalsRes) break
            const items = Array.isArray(shopRes?.items) ? shopRes.items : []
            const medals = Array.isArray(medalsRes?.medals) ? medalsRes.medals : []
            const currencySymbol = String(shopRes?.currencySymbol || 'SS')
            const pickedKeys = new Set<string>()
            const featured: Array<{
              key: string
              nameZh: string
              nameEn: string
              descZh: string
              descEn: string
              category: 'consumable' | 'frame' | 'privilege'
              price: number
            }> = []
            const getShopCat = (it: Record<string, unknown>): 'consumable' | 'frame' | 'privilege' => {
              const raw = it.kind ?? it.category
              return raw === 'frame' || raw === 'privilege' ? raw : 'consumable'
            }
            const tryPick = (pred: (it: Record<string, unknown>) => boolean) => {
              const hit = items.find((it: Record<string, unknown>) => !pickedKeys.has(String(it.key || '')) && pred(it))
              if (hit) {
                pickedKeys.add(String(hit.key))
                featured.push({
                  key: String(hit.key),
                  nameZh: String(hit.nameZh || hit.key),
                  nameEn: String(hit.nameEn || hit.nameZh || hit.key),
                  descZh: String(hit.descZh || ''),
                  descEn: String(hit.descEn || hit.descZh || ''),
                  category: getShopCat(hit),
                  price: Math.max(0, Number(hit.finalPrice ?? hit.price ?? 0)),
                })
              }
            }
            tryPick((it) => it.key === 'highlight_card_24h')
            tryPick((it) => getShopCat(it) === 'consumable')
            tryPick((it) => it.key === 'frame_cinnabar_lacquer' || it.key === 'frame_vermilion_pulse')
            tryPick((it) => getShopCat(it) === 'frame')
            tryPick((it) => it.key === 'bump_pass')
            tryPick((it) => getShopCat(it) === 'privilege')
            const value: NonNullable<NavPreviewPayload['shanshi']> = {
              enabled: shopRes?.enabled !== false,
              currencySymbol,
              totalItems: items.length,
              consumableCount: items.filter((it: Record<string, unknown>) => getShopCat(it) === 'consumable').length,
              frameCount: items.filter((it: Record<string, unknown>) => getShopCat(it) === 'frame').length,
              privilegeCount: items.filter((it: Record<string, unknown>) => getShopCat(it) === 'privilege').length,
              totalMedals: medals.length,
              uidMarketEnabled: true,
              uidRuleCount: 0,
              featuredItems: featured.slice(0, 3),
            }
            sectionCache.set(cacheKey, { value, ts: Date.now() })
            break
          }

          case 'arcade': {
            const resp = await fetch('/api/economy/arcade', { credentials: 'same-origin' })
            if (!resp.ok) break
            const json = (await resp.json()) as {
              enabled?: boolean
              config?: {
                quarry?: { enabled?: boolean; cost?: number; pityThreshold?: number }
                codebreaker?: { enabled?: boolean; cost?: number; rewardStep1_3?: number }
                mines?: { enabled?: boolean; betOptions?: number[]; maxPayoutMultiplier?: number }
                wheel?: { enabled?: boolean; betOptions?: number[]; segments?: Array<{ multiplier?: number }> }
                blackjack?: { enabled?: boolean; betOptions?: number[]; blackjackPayoutMultiplier?: number }
                hilo?: { enabled?: boolean; betOptions?: number[]; maxPayoutMultiplier?: number }
              }
              recentWinners?: Array<{
                id: string
                gameType: 'quarry' | 'codebreaker' | 'mines' | 'wheel' | 'blackjack' | 'hilo'
                displayName?: string
                username?: string
                payout?: number
                createdAt: string
              }>
            }
            const gCfg = json.config || {}
            const minOpt = (arr?: number[], fallback = 10) => {
              const nums = Array.isArray(arr) ? arr.map(Number).filter((n) => Number.isFinite(n) && n > 0) : []
              return nums.length > 0 ? Math.min(...nums) : fallback
            }
            const maxWheelMult =
              (gCfg.wheel?.segments || []).reduce((acc, s) => Math.max(acc, Number(s?.multiplier || 0)), 0) || 10
            const value: NonNullable<NavPreviewPayload['arcade']> = {
              enabled: json.enabled !== false,
              currencySymbol: 'SS',
              totalPlays: 0,
              games: [
                {
                  id: 'quarry',
                  enabled: gCfg.quarry?.enabled !== false,
                  minCost: Math.max(0, Number(gCfg.quarry?.cost ?? 20)),
                  variableBet: false,
                  highlightKind: 'pity',
                  highlightVal: Math.max(1, Number(gCfg.quarry?.pityThreshold ?? 10)),
                },
                {
                  id: 'codebreaker',
                  enabled: gCfg.codebreaker?.enabled !== false,
                  minCost: Math.max(0, Number(gCfg.codebreaker?.cost ?? 10)),
                  variableBet: false,
                  highlightKind: 'reward',
                  highlightVal: Math.max(0, Number(gCfg.codebreaker?.rewardStep1_3 ?? 35)),
                },
                {
                  id: 'mines',
                  enabled: gCfg.mines?.enabled !== false,
                  minCost: minOpt(gCfg.mines?.betOptions, 10),
                  variableBet: true,
                  highlightKind: 'mult',
                  highlightVal: Number(gCfg.mines?.maxPayoutMultiplier ?? 12),
                },
                {
                  id: 'wheel',
                  enabled: gCfg.wheel?.enabled !== false,
                  minCost: minOpt(gCfg.wheel?.betOptions, 10),
                  variableBet: true,
                  highlightKind: 'mult',
                  highlightVal: maxWheelMult,
                },
                {
                  id: 'blackjack',
                  enabled: gCfg.blackjack?.enabled !== false,
                  minCost: minOpt(gCfg.blackjack?.betOptions, 10),
                  variableBet: true,
                  highlightKind: 'mult',
                  highlightVal: Number(gCfg.blackjack?.blackjackPayoutMultiplier ?? 2.3),
                },
                {
                  id: 'hilo',
                  enabled: gCfg.hilo?.enabled !== false,
                  minCost: minOpt(gCfg.hilo?.betOptions, 10),
                  variableBet: true,
                  highlightKind: 'mult',
                  highlightVal: Number(gCfg.hilo?.maxPayoutMultiplier ?? 15),
                },
              ],
              recentWins: (json.recentWinners || []).slice(0, 3).map((w) => ({
                id: w.id,
                gameType: w.gameType,
                playerName: w.displayName || w.username || 'Member',
                payout: Math.max(0, Number(w.payout || 0)),
                createdAt: w.createdAt,
              })),
            }
            sectionCache.set(cacheKey, { value, ts: Date.now() })
            break
          }

          case 'page': {
            if (!pageSlug) break
            const res = await fetchCustomPage(pageSlug)
            if (res?.page) {
              const value = {
                slug: res.page.slug,
                title: res.page.title,
                excerpt:
                  (res.page.seoDescription && res.page.seoDescription.trim()) ||
                  stripMdExcerpt(res.page.contentMd, 130),
                updatedAt: res.page.updatedAt,
              }
              sectionCache.set(cacheKey, { value, ts: Date.now() })
            }
            break
          }
        }
      } catch {
        /* permission denied or unavailable -> keep empty so hover card auto-suppresses */
      }
    })().finally(() => {
      sectionInflight.delete(cacheKey)
    })
    sectionInflight.set(cacheKey, task)
  }

  await task
  return getCachedNavPreviewSnapshot()
}

export async function loadNavPreviewForTab(
  kind: string,
  pageSlug?: string,
): Promise<PartialNavPreview> {
  if (kind === 'observatory' || kind === 'custom') {
    return getCachedNavPreviewSnapshot()
  }

  // Fast 1-shot path: GET /api/blog/nav-preview
  if (aggregatedCache && Date.now() - aggregatedCache.ts < TTL_MS) {
    const snap = getCachedNavPreviewSnapshot()
    if (
      (kind === 'shanshi' && !snap.shanshi) ||
      (kind === 'arcade' && !snap.arcade)
    ) {
      return fetchFallbackSection(kind, pageSlug)
    }
    return snap
  }

  if (Date.now() >= aggregatedUnavailableUntil) {
    if (!aggregatedInflight) {
      aggregatedInflight = fetchNavPreview()
        .then((data) => {
          aggregatedCache = { data, ts: Date.now() }
          return data
        })
        .catch(() => {
          // If backend hasn't been restarted yet (404), silently use live per-section fallback for 60s
          aggregatedUnavailableUntil = Date.now() + TTL_MS
          return null
        })
        .finally(() => {
          aggregatedInflight = null
        })
    }
    const agg = await aggregatedInflight
    if (agg) {
      if (
        (kind === 'shanshi' && !agg.shanshi) ||
        (kind === 'arcade' && !agg.arcade)
      ) {
        return fetchFallbackSection(kind, pageSlug)
      }
      return getCachedNavPreviewSnapshot()
    }
  }

  return fetchFallbackSection(kind, pageSlug)
}

/**
 * Strict visibility guard: if a tab has no accessible/meaningful content (e.g., permission-restricted or empty),
 * suppress the hover card altogether instead of showing an empty "暂无公开内容" box.
 */
export function hasNavPreviewContent(
  kind: string,
  pageSlug: string | undefined,
  data: PartialNavPreview | null,
  stats?: StatsSummary | null,
  countryViews?: CountryViews[] | null,
): boolean {
  if (kind === 'custom') return true
  if (kind === 'observatory') {
    return Boolean(
      (stats && (stats.pageviews > 0 || stats.visitors > 0 || stats.countries > 0)) ||
        (Array.isArray(countryViews) && countryViews.length > 0),
    )
  }
  if (!data) return false
  switch (kind) {
    case 'blog':
      return Boolean(
        data.blog &&
          (data.blog.latestPosts.length > 0 || data.blog.topCategories.length > 0),
      )
    case 'circles':
      return Boolean(
        data.circles &&
          (data.circles.topCircles.length > 0 || data.circles.hotThreads.length > 0),
      )
    case 'notes':
      return Boolean(data.notes && data.notes.latestNotes.length > 0)
    case 'archive':
      return Boolean(
        data.archive && (data.archive.years.length > 0 || data.archive.topSeries.length > 0),
      )
    case 'links':
      return Boolean(
        data.links &&
          (data.links.featuredLinks.length > 0 || data.links.latestFeedItems.length > 0),
      )
    case 'guestbook':
      return Boolean(data.guestbook && data.guestbook.latestMessages.length > 0)
    case 'domains':
      return Boolean(data.domains && data.domains.items.length > 0)
    case 'shanshi':
      return Boolean(
        data.shanshi &&
          data.shanshi.enabled &&
          (data.shanshi.totalItems > 0 || data.shanshi.totalMedals > 0),
      )
    case 'arcade':
      return Boolean(
        data.arcade &&
          data.arcade.enabled &&
          data.arcade.games.some((g) => g.enabled),
      )
    case 'page':
      return Boolean(pageSlug && data.pages?.[pageSlug]?.excerpt)
    default:
      return false
  }
}
