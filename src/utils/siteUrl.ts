import type { BlogBootstrap } from '../blog/types'

const FALLBACK_PUBLIC_SITE_URL = 'https://example.com'

function isPrivateIpv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!m) return false
  const a = Number(m[1])
  const b = Number(m[2])
  if (a === 10 || a === 127 || a === 0) return true
  if (a === 192 && b === 168) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 169 && b === 254) return true
  return false
}

export function isLocalHostname(rawHost: string): boolean {
  const host = String(rawHost || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
  if (!host) return true
  if (host === 'localhost' || host === '::1' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return true
  }
  return isPrivateIpv4(host)
}

function normalizePublicHttpUrl(raw: string | undefined | null): string {
  const val = String(raw || '').trim()
  if (!val) return ''
  try {
    const parsed = new URL(val)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    if (isLocalHostname(parsed.hostname)) return ''
    return parsed.origin.replace(/\/+$/, '')
  } catch {
    return ''
  }
}

/**
 * Dynamically resolve the canonical public site origin:
 * 1. In production / staging / any custom domain, always use live `window.location.origin`
 *    so domain migrations and upgrades work automatically without code changes.
 * 2. In local development (`localhost`, `127.0.0.1`, LAN IPs), inherit the backend
 *    configured `SITE_URL` (`bootstrap.settings.siteUrl`) or friendLinks canonical URL
 *    so local preview never leaks `http://127.0.0.1:5173` into legal prose or colophons.
 * 3. Fallback cleanly before bootstrap resolves.
 */
export function resolvePublicSiteUrl(bootstrap?: BlogBootstrap | null): string {
  if (typeof window !== 'undefined' && !isLocalHostname(window.location.hostname)) {
    return window.location.origin.replace(/\/+$/, '')
  }
  const fromBootstrap = normalizePublicHttpUrl(bootstrap?.settings.siteUrl)
  if (fromBootstrap) return fromBootstrap
  const fromMySite = normalizePublicHttpUrl(bootstrap?.settings.friendLinks?.mySiteInfo?.url)
  if (fromMySite) return fromMySite
  return FALLBACK_PUBLIC_SITE_URL
}

export function resolvePublicSiteHost(bootstrap?: BlogBootstrap | null): string {
  const url = resolvePublicSiteUrl(bootstrap)
  try {
    return new URL(url).hostname
  } catch {
    return 'example.com'
  }
}

export function resolveUmamiHost(bootstrap?: BlogBootstrap | null): string {
  const configured = String(bootstrap?.settings.analytics?.umamiHost || '').trim()
  if (configured && !isLocalHostname(configured)) return configured
  const siteHost = resolvePublicSiteHost(bootstrap)
  const apex = siteHost.replace(/^www\./i, '')
  return `stat.${apex}`
}
