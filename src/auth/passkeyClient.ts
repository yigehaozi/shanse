export interface PasskeyItem {
  id: string
  credentialIdPreview: string
  algorithm: number
  label: string
  createdAt: string
  lastUsedAt: string | null
}

export type PasskeyPlatformKind =
  | 'mac'
  | 'iphone'
  | 'ipad'
  | 'windows'
  | 'android'
  | 'chromeos'
  | 'linux'
  | 'unknown'

export type PasskeyAttachmentChoice = 'platform' | 'cross-platform'

export interface DetectedPasskeyCapabilities {
  supported: boolean
  /** True when WebAuthn reports an active built-in biometric / platform authenticator */
  platformAvailable: boolean
  /** True when the browser can perform cross-device QR / roaming security key auth */
  hybridAvailable: boolean
  /** True when a concrete local platform authenticator was detected (no manual input needed by default) */
  detected: boolean
  platformKind: PasskeyPlatformKind
  browserName: string
}

export interface RegisterPasskeyParams {
  label?: string
  detectedLabel?: string
  authenticatorAttachment?: PasskeyAttachmentChoice | null
}

export type PasskeyOriginIssue = 'ok' | 'unsupported' | 'insecure' | 'ip_loopback' | 'ip_host'

export function isPasskeySupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  )
}

function isIpLiteralHostname(hostname: string): boolean {
  const h = String(hostname || '').trim().replace(/^\[|\]$/g, '')
  if (!h) return true
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h)) return true
  if (h.includes(':')) return true
  return false
}

export function getPasskeyContextIssue(): PasskeyOriginIssue {
  if (!isPasskeySupported()) return 'unsupported'
  if (typeof window === 'undefined') return 'unsupported'
  const host = String(window.location.hostname || '').trim().toLowerCase()
  if (host === '127.0.0.1' || host === '::1' || host === '[::1]') return 'ip_loopback'
  if (isIpLiteralHostname(host)) return 'ip_host'
  if (!window.isSecureContext) return 'insecure'
  return 'ok'
}

export function getLocalhostSwitchUrl(): string {
  if (typeof window === 'undefined') return ''
  const port = window.location.port ? `:${window.location.port}` : ''
  return `${window.location.protocol}//localhost${port}${window.location.pathname}${window.location.search}${window.location.hash}`
}

function detectPlatformKind(): PasskeyPlatformKind {
  if (typeof navigator === 'undefined') return 'unknown'
  const uaDataPlatform = String(
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || '',
  ).toLowerCase()
  const ua = String(navigator.userAgent || '')
  const plat = String(navigator.platform || '').toLowerCase()
  const maxTouch = Number(navigator.maxTouchPoints || 0)

  if (/iphone/i.test(ua)) return 'iphone'
  if (/ipad/i.test(ua) || ((/mac/i.test(plat) || uaDataPlatform === 'macos') && maxTouch > 1)) return 'ipad'
  if (/android/i.test(ua) || uaDataPlatform === 'android') return 'android'
  if (/cros/i.test(ua) || uaDataPlatform === 'chrome os' || uaDataPlatform === 'chromeos') return 'chromeos'
  if (/win/i.test(plat) || /windows/i.test(ua) || uaDataPlatform === 'windows') return 'windows'
  if (/mac/i.test(plat) || /macintosh|mac os/i.test(ua) || uaDataPlatform === 'macos') return 'mac'
  if (/linux/i.test(plat) || /linux/i.test(ua) || uaDataPlatform === 'linux') return 'linux'
  return 'unknown'
}

function detectBrowserName(): string {
  if (typeof navigator === 'undefined') return ''
  const ua = String(navigator.userAgent || '')
  if (/edg\//i.test(ua)) return 'Edge'
  if (/opr\/|opera/i.test(ua)) return 'Opera'
  if (/firefox\//i.test(ua)) return 'Firefox'
  if (/chrome\/|crios\//i.test(ua)) return 'Chrome'
  if (/safari\//i.test(ua) && !/chrome|chromium|crios/i.test(ua)) return 'Safari'
  return ''
}

/**
 * Probes real browser WebAuthn capabilities (built-in Touch ID / Face ID / Windows Hello
 * + hybrid cross-device QR transport) and identifies the current platform & browser.
 */
export async function detectDevicePasskeyCapabilities(): Promise<DetectedPasskeyCapabilities> {
  const supported = isPasskeySupported()
  const platformKind = detectPlatformKind()
  const browserName = detectBrowserName()

  if (!supported) {
    return {
      supported: false,
      platformAvailable: false,
      hybridAvailable: false,
      detected: false,
      platformKind,
      browserName,
    }
  }

  let platformAvailable = false
  let hybridAvailable = true

  try {
    const pkc = window.PublicKeyCredential as typeof PublicKeyCredential & {
      getClientCapabilities?: () => Promise<Record<string, boolean>>
    }
    if (typeof pkc.getClientCapabilities === 'function') {
      const caps = await pkc.getClientCapabilities()
      if (caps && typeof caps === 'object') {
        if (typeof caps.userVerifyingPlatformAuthenticator === 'boolean') {
          platformAvailable = caps.userVerifyingPlatformAuthenticator
        }
        if (typeof caps.hybridTransport === 'boolean') {
          hybridAvailable = caps.hybridTransport
        }
      }
    }
    if (!platformAvailable && typeof pkc.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      platformAvailable = Boolean(await pkc.isUserVerifyingPlatformAuthenticatorAvailable())
    }
  } catch {
    platformAvailable = false
  }

  return {
    supported: true,
    platformAvailable,
    hybridAvailable,
    detected: platformAvailable,
    platformKind,
    browserName,
  }
}

function base64UrlToBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64u.length % 4)) % 4)
  const b64 = (b64u + pad).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  const buf = new ArrayBuffer(bin.length)
  const out = new Uint8Array(buf)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function listMyPasskeys(): Promise<PasskeyItem[]> {
  const r = await fetch('/api/auth/passkeys', { credentials: 'same-origin' })
  if (!r.ok) return []
  const json = (await r.json()) as { passkeys?: PasskeyItem[] }
  return Array.isArray(json.passkeys) ? json.passkeys : []
}

export async function deleteMyPasskey(id: string): Promise<void> {
  const r = await fetch(`/api/auth/passkeys/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  })
  if (!r.ok) throw new Error('delete_failed')
}

export async function registerNewPasskey(params?: string | RegisterPasskeyParams): Promise<PasskeyItem> {
  const normalized: RegisterPasskeyParams =
    typeof params === 'string' ? { label: params } : (params || {})
  const authenticatorAttachment =
    normalized.authenticatorAttachment === 'platform' || normalized.authenticatorAttachment === 'cross-platform'
      ? normalized.authenticatorAttachment
      : undefined

  const optRes = await fetch('/api/auth/passkeys/register/options', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(authenticatorAttachment ? { authenticatorAttachment } : {}),
  })
  const optJson = await optRes.json().catch(() => ({}))
  if (!optRes.ok || !optJson?.options) {
    const err = new Error(optJson?.error || 'options_failed') as Error & { code?: string }
    err.code = optJson?.error || 'options_failed'
    throw err
  }
  const o = optJson.options
  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: base64UrlToBytes(o.challenge),
    rp: o.rp,
    user: {
      id: base64UrlToBytes(o.user.id),
      name: o.user.name,
      displayName: o.user.displayName,
    },
    pubKeyCredParams: o.pubKeyCredParams,
    timeout: o.timeout || 60000,
    attestation: 'none',
    authenticatorSelection: o.authenticatorSelection,
    excludeCredentials: (o.excludeCredentials || []).map((c: { id: string }) => ({
      id: base64UrlToBytes(c.id),
      type: 'public-key' as const,
    })),
  }

  const cred = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null
  if (!cred) throw new Error('cancelled')
  const resp = cred.response as AuthenticatorAttestationResponse
  const transports = typeof resp.getTransports === 'function' ? resp.getTransports() : []

  const verRes = await fetch('/api/auth/passkeys/register/verify', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientDataJSON: bytesToBase64Url(resp.clientDataJSON),
      attestationObject: bytesToBase64Url(resp.attestationObject),
      transports,
      label: String(normalized.label || '').trim(),
      detectedLabel: String(normalized.detectedLabel || '').trim(),
    }),
  })
  const verJson = await verRes.json().catch(() => ({}))
  if (!verRes.ok || !verJson?.passkey) {
    const err = new Error(verJson?.error || 'verify_failed') as Error & { code?: string }
    err.code = verJson?.error || 'verify_failed'
    throw err
  }
  return verJson.passkey as PasskeyItem
}

export async function loginWithPasskey(identifier = ''): Promise<{ authenticated: boolean; user?: unknown }> {
  const optRes = await fetch('/api/auth/passkeys/login/options', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: identifier.trim() }),
  })
  const optJson = await optRes.json().catch(() => ({}))
  if (!optRes.ok || !optJson?.options) {
    const err = new Error(optJson?.error || 'options_failed') as Error & { code?: string }
    err.code = optJson?.error || 'options_failed'
    throw err
  }
  const o = optJson.options
  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: base64UrlToBytes(o.challenge),
    rpId: o.rpId,
    timeout: o.timeout || 60000,
    userVerification: 'preferred',
    ...(Array.isArray(o.allowCredentials) && o.allowCredentials.length > 0
      ? {
          allowCredentials: o.allowCredentials.map((c: { id: string; transports?: string[] }) => ({
            id: base64UrlToBytes(c.id),
            type: 'public-key' as const,
            transports: c.transports as AuthenticatorTransport[] | undefined,
          })),
        }
      : {}),
  }

  const cred = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null
  if (!cred) throw new Error('cancelled')
  const resp = cred.response as AuthenticatorAssertionResponse

  const verRes = await fetch('/api/auth/passkeys/login/verify', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      credentialId: bytesToBase64Url(cred.rawId),
      clientDataJSON: bytesToBase64Url(resp.clientDataJSON),
      authenticatorData: bytesToBase64Url(resp.authenticatorData),
      signature: bytesToBase64Url(resp.signature),
    }),
  })
  const verJson = await verRes.json().catch(() => ({}))
  if (!verRes.ok || !verJson?.authenticated) {
    throw new Error(verJson?.error || 'verify_failed')
  }
  return verJson
}
