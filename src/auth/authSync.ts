const AUTH_SYNC_CHANNEL = 'wwwss-auth-sync'
const AUTH_SYNC_STORAGE_KEY = 'wwwss-auth-sync-event'
export const ADMIN_BROWSER_KEY = 'wwwss-admin-browser'
const MEMBER_SIGNED_OUT_KEY = 'wwwss-member-signed-out'

export type AuthSyncEventKind = 'login' | 'logout' | 'profile' | 'notifications'

export function isMemberSignedOutExplicitly(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(MEMBER_SIGNED_OUT_KEY) === '1'
  } catch {
    return false
  }
}

export function markMemberSignedOutExplicitly(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(MEMBER_SIGNED_OUT_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function clearMemberSignedOutFlag(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(MEMBER_SIGNED_OUT_KEY)
  } catch {
    /* ignore */
  }
}

export function hasAdminBrowserMarker(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(ADMIN_BROWSER_KEY) === '1'
  } catch {
    return false
  }
}

export function broadcastAuthChange(kind: AuthSyncEventKind): void {
  if (typeof window === 'undefined') return
  if (kind === 'login') {
    clearMemberSignedOutFlag()
  }
  const payload = `${kind}:${Date.now()}`
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL)
      ch.postMessage({ kind, ts: Date.now() })
      ch.close()
    }
  } catch {
    /* ignore */
  }
  try {
    window.localStorage.setItem(AUTH_SYNC_STORAGE_KEY, payload)
  } catch {
    /* ignore */
  }
}

export function subscribeAuthChange(onChange: (kind: AuthSyncEventKind) => void): () => void {
  if (typeof window === 'undefined') return () => {}
  let lastHandled = 0
  const dispatch = (rawKind: unknown) => {
    const now = Date.now()
    if (now - lastHandled < 150) return
    lastHandled = now
    const kind: AuthSyncEventKind =
      rawKind === 'logout' || rawKind === 'profile' || rawKind === 'notifications'
        ? rawKind
        : 'login'
    onChange(kind)
  }

  let channel: BroadcastChannel | null = null
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(AUTH_SYNC_CHANNEL)
      channel.onmessage = (event: MessageEvent<{ kind?: AuthSyncEventKind }>) => {
        dispatch(event.data?.kind)
      }
    }
  } catch {
    channel = null
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== AUTH_SYNC_STORAGE_KEY || !event.newValue) return
    const kind = event.newValue.split(':')[0]
    dispatch(kind)
  }
  window.addEventListener('storage', onStorage)

  return () => {
    window.removeEventListener('storage', onStorage)
    try {
      channel?.close()
    } catch {
      /* ignore */
    }
  }
}
