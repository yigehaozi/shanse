export interface GeoDiagnosticInfo {
  ip: string
  countryCode: string
  countryName: string
  countryNameEn: string
  regionName: string
  city: string
  isp: string
  asn: string
  org?: string
  timezone?: string
  cfRay: string
  requestId: string
  source: string
  path: string
  checkedAt: string
}

export interface GeoBlockedPayload {
  geo: GeoDiagnosticInfo
  appealToken: string
  customNoticeZh?: string
  customNoticeEn?: string
  contactEmail?: string
}

type Listener = (payload: GeoBlockedPayload | null) => void

let currentGeoBlocked: GeoBlockedPayload | null = null
const listeners = new Set<Listener>()

export function getGeoBlockedState(): GeoBlockedPayload | null {
  return currentGeoBlocked
}

export function notifyGeoBlocked(payload: GeoBlockedPayload): void {
  currentGeoBlocked = payload
  for (const fn of listeners) {
    try {
      fn(payload)
    } catch {
      /* ignore listener failure */
    }
  }
}

export function clearGeoBlockedState(): void {
  if (!currentGeoBlocked) return
  currentGeoBlocked = null
  for (const fn of listeners) {
    try {
      fn(null)
    } catch {
      /* ignore */
    }
  }
}

export function subscribeGeoBlocked(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Inspect a failed API response body; if it is a regional 403 geo_blocked envelope,
 * publish it to the SPA guard so even edge-cached HTML immediately switches to the
 * 403 diagnostic + appeal screen.
 */
export function checkAndBroadcastGeoBlocked(status: number, data: unknown): boolean {
  if (status !== 403 || !data || typeof data !== 'object') return false
  const rec = data as Record<string, unknown>
  if (rec.error !== 'geo_blocked' || !rec.geo || typeof rec.geo !== 'object') return false
  notifyGeoBlocked({
    geo: rec.geo as GeoDiagnosticInfo,
    appealToken: typeof rec.appealToken === 'string' ? rec.appealToken : '',
    customNoticeZh: typeof rec.customNoticeZh === 'string' ? rec.customNoticeZh : '',
    customNoticeEn: typeof rec.customNoticeEn === 'string' ? rec.customNoticeEn : '',
    contactEmail: typeof rec.contactEmail === 'string' ? rec.contactEmail : '',
  })
  return true
}
