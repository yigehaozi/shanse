import { useSyncExternalStore } from 'react'

interface CacheEntry<T> {
  data: T
  updatedAt: number
  ttlMs: number
}

const MAX_CACHE_ENTRIES = 240
const DEFAULT_TTL_MS = 120_000
const cacheStore = new Map<string, CacheEntry<unknown>>()

export function getAjaxCache<T>(key: string, options?: { allowStale?: boolean }): T | null {
  const entry = cacheStore.get(key)
  if (!entry) return null
  const isExpired = Date.now() - entry.updatedAt > entry.ttlMs
  if (isExpired && !options?.allowStale) {
    cacheStore.delete(key)
    return null
  }
  // Touch key for LRU recency
  cacheStore.delete(key)
  cacheStore.set(key, entry)
  return entry.data as T
}

export function setAjaxCache<T>(key: string, data: T, ttlMs = DEFAULT_TTL_MS): T {
  if (cacheStore.has(key)) {
    cacheStore.delete(key)
  } else if (cacheStore.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value
    if (oldestKey !== undefined) cacheStore.delete(oldestKey)
  }
  cacheStore.set(key, { data, updatedAt: Date.now(), ttlMs })
  return data
}

export function invalidateAjaxCache(prefixOrKey: string): void {
  if (!prefixOrKey) return
  for (const key of Array.from(cacheStore.keys())) {
    if (key === prefixOrKey || key.startsWith(prefixOrKey)) {
      cacheStore.delete(key)
    }
  }
}

export function clearAjaxCache(): void {
  cacheStore.clear()
}

export function userCacheScope(userId?: string | null): string {
  return userId ? `u:${userId}` : 'anon'
}

// ── Global Non-Blocking Top Hairline AJAX Activity Indicator ──
// Delayed by 140ms so instant cache hits & fast edge/local fetches never twitch;
// once shown, remains visible for at least 180ms for calm visual continuity.
let activeRequests = 0
let barVisible = false
let showTimer: ReturnType<typeof setTimeout> | null = null
let hideTimer: ReturnType<typeof setTimeout> | null = null
let shownAt = 0
const listeners = new Set<() => void>()

function emitBusyChange() {
  for (const fn of listeners) fn()
}

export function beginAjaxActivity(): () => void {
  if (typeof window === 'undefined') return () => {}
  let released = false
  activeRequests += 1
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
  if (!barVisible && !showTimer) {
    showTimer = setTimeout(() => {
      showTimer = null
      if (activeRequests > 0) {
        barVisible = true
        shownAt = Date.now()
        emitBusyChange()
      }
    }, 140)
  }

  return () => {
    if (released) return
    released = true
    activeRequests = Math.max(0, activeRequests - 1)
    if (activeRequests > 0) return
    if (showTimer) {
      clearTimeout(showTimer)
      showTimer = null
    }
    if (!barVisible) return
    const elapsed = Date.now() - shownAt
    const remain = Math.max(0, 180 - elapsed)
    if (remain === 0) {
      barVisible = false
      emitBusyChange()
    } else if (!hideTimer) {
      hideTimer = setTimeout(() => {
        hideTimer = null
        if (activeRequests === 0 && barVisible) {
          barVisible = false
          emitBusyChange()
        }
      }, remain)
    }
  }
}

export async function trackAjax<T>(task: Promise<T>): Promise<T> {
  const done = beginAjaxActivity()
  try {
    return await task
  } finally {
    done()
  }
}

function subscribeAjaxBusy(callback: () => void): () => void {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

function getAjaxBusySnapshot(): boolean {
  return barVisible
}

export function useAjaxBusy(): boolean {
  return useSyncExternalStore(subscribeAjaxBusy, getAjaxBusySnapshot, () => false)
}
