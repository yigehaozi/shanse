import { randomUUID } from 'node:crypto';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';

function isPrivateOrReservedIp(ipStr) {
  const family = isIP(ipStr);
  if (family === 4) {
    const [a, b] = ipStr.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    const low = ipStr.toLowerCase();
    if (low === '::' || low === '::1') return true;
    if (low.startsWith('fc') || low.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(low)) return true;
    if (low.startsWith('ff')) return true;
    if (low.startsWith('::ffff:')) {
      const v4 = low.slice(7);
      if (isIP(v4) === 4) return isPrivateOrReservedIp(v4);
    }
    return false;
  }
  return true;
}

export async function assertSafeExternalUrl(rawUrl, { skipDnsLookup = false } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('invalid_url');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('invalid_protocol');
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('blocked_private_host');
  }
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error('blocked_private_ip');
    return parsed;
  }
  if (skipDnsLookup) return parsed;
  const addrs = await dnsLookup(host, { all: true });
  if (!addrs.length) throw new Error('dns_failed');
  for (const entry of addrs) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error('blocked_private_ip');
    }
  }
  return parsed;
}

function decodeEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : '';
    });
}

function stripHtmlToPlain(raw, maxLen = 220) {
  const decoded = decodeEntities(raw)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = [...decoded];
  return chars.length > maxLen ? `${chars.slice(0, maxLen).join('')}…` : decoded;
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = re.exec(block);
  return m ? m[1].trim() : '';
}

function toIsoDate(raw) {
  if (!raw) return null;
  const d = new Date(decodeEntities(raw).trim());
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

/**
 * Parses RSS 2.0, Atom 1.0, or JSON Feed 1.x payloads into normalized feed entries.
 */
export function parseSyndicationFeed(bodyText, baseUrl = '') {
  const trimmed = String(bodyText || '').trim();
  if (!trimmed) return [];

  // 1. JSON Feed 1.0 / 1.1
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed);
      if (Array.isArray(obj.items)) {
        return obj.items
          .map((item) => {
            const rawLink = String(item.url || item.external_url || '').trim();
            let resolvedUrl = rawLink;
            try {
              resolvedUrl = new URL(rawLink, baseUrl || undefined).href;
            } catch {
              /* ignore */
            }
            if (!/^https?:\/\//i.test(resolvedUrl)) return null;
            const title = stripHtmlToPlain(item.title || resolvedUrl, 160);
            const summary = stripHtmlToPlain(item.summary || item.content_text || item.content_html || '', 220);
            const pub = toIsoDate(item.date_published || item.date_modified);
            return {
              guid: String(item.id || resolvedUrl).slice(0, 300),
              title: title || 'Untitled',
              url: resolvedUrl.slice(0, 500),
              summary,
              publishedAt: pub,
            };
          })
          .filter(Boolean);
      }
    } catch {
      return [];
    }
  }

  // 2. Atom 1.0 (<entry>...</entry>)
  const atomEntries = Array.from(trimmed.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi));
  if (atomEntries.length > 0) {
    return atomEntries
      .map((m) => {
        const block = m[1];
        const title = stripHtmlToPlain(extractTag(block, 'title'), 160);
        const altLink =
          /<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i.exec(block)?.[1] ||
          /<link[^>]+href=["']([^"']+)["']/i.exec(block)?.[1] ||
          extractTag(block, 'id');
        let resolvedUrl = decodeEntities(altLink || '').trim();
        try {
          resolvedUrl = new URL(resolvedUrl, baseUrl || undefined).href;
        } catch {
          /* ignore */
        }
        if (!/^https?:\/\//i.test(resolvedUrl)) return null;
        const summary = stripHtmlToPlain(extractTag(block, 'summary') || extractTag(block, 'content'), 220);
        const pub = toIsoDate(extractTag(block, 'published') || extractTag(block, 'updated'));
        const guid = stripHtmlToPlain(extractTag(block, 'id'), 300) || resolvedUrl;
        return {
          guid,
          title: title || resolvedUrl,
          url: resolvedUrl.slice(0, 500),
          summary,
          publishedAt: pub,
        };
      })
      .filter(Boolean);
  }

  // 3. RSS 2.0 / RDF (<item>...</item>)
  const rssItems = Array.from(trimmed.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi));
  return rssItems
    .map((m) => {
      const block = m[1];
      const title = stripHtmlToPlain(extractTag(block, 'title'), 160);
      const rawLink = decodeEntities(extractTag(block, 'link')).trim();
      let resolvedUrl = rawLink;
      try {
        resolvedUrl = new URL(rawLink, baseUrl || undefined).href;
      } catch {
        /* ignore */
      }
      if (!/^https?:\/\//i.test(resolvedUrl)) return null;
      const summary = stripHtmlToPlain(
        extractTag(block, 'description') || extractTag(block, 'content:encoded'),
        220,
      );
      const pub = toIsoDate(extractTag(block, 'pubDate') || extractTag(block, 'dc:date'));
      const guid = stripHtmlToPlain(extractTag(block, 'guid'), 300) || resolvedUrl;
      return {
        guid,
        title: title || resolvedUrl,
        url: resolvedUrl.slice(0, 500),
        summary,
        publishedAt: pub,
      };
    })
    .filter(Boolean);
}

export async function syncAllFriendFeeds(db, { fetchImpl = null, skipSsrfCheck = false } = {}) {
  const links = db
    .prepare(
      "SELECT id, name, url, rss_url FROM friend_links WHERE status = 'approved' AND rss_url != '' ORDER BY sort_order ASC LIMIT 60",
    )
    .all();

  if (!links.length) return { syncedLinks: 0, totalItems: 0, failedLinks: 0, failures: [] };

  const doFetch = fetchImpl || fetch;
  const now = new Date().toISOString();
  let syncedLinks = 0;
  let totalItems = 0;
  const failures = [];

  const concurrency = 4;
  for (let i = 0; i < links.length; i += concurrency) {
    const batch = links.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (link) => {
        try {
          if (!skipSsrfCheck) {
            await assertSafeExternalUrl(link.rss_url, { skipDnsLookup: Boolean(fetchImpl) });
          }
          const res = await doFetch(link.rss_url, {
            method: 'GET',
            redirect: 'follow',
            signal: AbortSignal.timeout(10000),
            headers: {
              'User-Agent': 'Shanse-Blogroll-Reader/1.0 (+https://example.com/links)',
              Accept: 'application/rss+xml, application/atom+xml, application/feed+json, application/xml, text/xml, */*',
            },
          });
          if (!res.ok) {
            await res.body?.cancel?.().catch(() => {});
            failures.push({
              linkId: link.id,
              name: link.name,
              rssUrl: link.rss_url,
              reason: `HTTP ${res.status}`,
            });
            return;
          }
          const raw = await res.text();
          if (raw.length > 1_500_000) {
            failures.push({
              linkId: link.id,
              name: link.name,
              rssUrl: link.rss_url,
              reason: 'feed_too_large',
            });
            return;
          }
          const parsed = parseSyndicationFeed(raw, link.url).slice(0, 5);
          if (!parsed.length) {
            failures.push({
              linkId: link.id,
              name: link.name,
              rssUrl: link.rss_url,
              reason: 'empty_feed',
            });
            return;
          }

          db.exec('BEGIN IMMEDIATE');
          try {
            const upsert = db.prepare(
              `INSERT INTO friend_feed_items (id, link_id, guid, title, url, summary, published_at, fetched_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(link_id, guid) DO UPDATE SET
                 title = excluded.title,
                 url = excluded.url,
                 summary = excluded.summary,
                 published_at = COALESCE(excluded.published_at, friend_feed_items.published_at),
                 fetched_at = excluded.fetched_at`,
            );
            for (const entry of parsed) {
              upsert.run(
                randomUUID(),
                link.id,
                entry.guid,
                entry.title,
                entry.url,
                entry.summary,
                entry.publishedAt || now,
                now,
              );
            }
            // Keep latest 8 cached entries per friend site
            db.prepare(
              `DELETE FROM friend_feed_items
               WHERE link_id = ? AND id NOT IN (
                 SELECT id FROM friend_feed_items WHERE link_id = ? ORDER BY published_at DESC, fetched_at DESC LIMIT 8
               )`,
            ).run(link.id, link.id);
            db.exec('COMMIT');
            syncedLinks += 1;
            totalItems += parsed.length;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        } catch (err) {
          /* transient remote RSS error should never interrupt other feeds */
          const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
          const reason =
            code === 'ENOTFOUND' || code === 'EAI_AGAIN'
              ? 'dns_failed'
              : err instanceof Error && err.name === 'TimeoutError'
                ? 'timeout'
                : err instanceof Error
                  ? err.message
                  : 'fetch_failed';
          failures.push({
            linkId: link.id,
            name: link.name,
            rssUrl: link.rss_url,
            reason,
          });
        }
      }),
    );
  }

  return { syncedLinks, totalItems, failedLinks: failures.length, failures };
}
