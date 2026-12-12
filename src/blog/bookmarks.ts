import { useCallback, useEffect, useState } from 'react'

export interface BookmarkEntry {
  slug: string
  title: string
  categoryName?: string
  readingMinutes: number
  savedAt: string
}

const STORAGE_KEY = 'wwwss-bookmarks-v1'
const MAX_BOOKMARKS = 100
const CHANGE_EVENT = 'wwwss:bookmarks-changed'

let cloudSyncEnabled = false

export function setBookmarkCloudSync(enabled: boolean) {
  cloudSyncEnabled = enabled
}

export async function syncBookmarksWithServer(): Promise<BookmarkEntry[]> {
  if (typeof window === 'undefined') return []
  cloudSyncEnabled = true
  const local = readBookmarks()
  try {
    const res =
      local.length > 0
        ? await fetch('/api/me/bookmarks', {
            method: 'PUT',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: local }),
          })
        : await fetch('/api/me/bookmarks', { credentials: 'same-origin' })
    if (!res.ok) return local
    const json = (await res.json()) as { bookmarks?: unknown[] }
    if (Array.isArray(json.bookmarks)) {
      const merged = json.bookmarks
        .map(sanitizeEntry)
        .filter((x): x is BookmarkEntry => x !== null)
      writeBookmarks(merged)
      return merged
    }
  } catch {
    /* keep local bookmarks offline */
  }
  return local
}

function sanitizeEntry(raw: unknown): BookmarkEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const slug = typeof r.slug === 'string' ? r.slug.trim() : ''
  const title = typeof r.title === 'string' ? r.title.trim() : ''
  if (!slug || !title) return null
  return {
    slug,
    title: title.slice(0, 200),
    categoryName: typeof r.categoryName === 'string' ? r.categoryName.slice(0, 60) : undefined,
    readingMinutes:
      typeof r.readingMinutes === 'number' && Number.isFinite(r.readingMinutes)
        ? Math.max(1, Math.round(r.readingMinutes))
        : 1,
    savedAt: typeof r.savedAt === 'string' ? r.savedAt : new Date().toISOString(),
  }
}

export function readBookmarks(): BookmarkEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    if (!Array.isArray(arr)) return []
    return arr.map(sanitizeEntry).filter((x): x is BookmarkEntry => x !== null).slice(0, MAX_BOOKMARKS)
  } catch {
    return []
  }
}

function writeBookmarks(list: BookmarkEntry[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_BOOKMARKS)))
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT))
  } catch {
    /* ignore storage quota errors */
  }
}

export function isBookmarked(slug: string): boolean {
  return readBookmarks().some(item => item.slug === slug)
}

export function toggleBookmark(entry: Omit<BookmarkEntry, 'savedAt'>): boolean {
  const list = readBookmarks()
  const exists = list.some(item => item.slug === entry.slug)
  if (exists) {
    writeBookmarks(list.filter(item => item.slug !== entry.slug))
    if (cloudSyncEnabled) {
      void fetch(`/api/me/bookmarks/${encodeURIComponent(entry.slug)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      }).catch(() => {})
    }
    return false
  }
  const next: BookmarkEntry = {
    ...entry,
    savedAt: new Date().toISOString(),
  }
  writeBookmarks([next, ...list])
  if (cloudSyncEnabled) {
    void fetch('/api/me/bookmarks', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    }).catch(() => {})
  }
  return true
}

export function removeBookmark(slug: string) {
  const list = readBookmarks()
  writeBookmarks(list.filter(item => item.slug !== slug))
  if (cloudSyncEnabled) {
    void fetch(`/api/me/bookmarks/${encodeURIComponent(slug)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    }).catch(() => {})
  }
}

export function clearBookmarks() {
  writeBookmarks([])
  if (cloudSyncEnabled) {
    void fetch('/api/me/bookmarks', {
      method: 'DELETE',
      credentials: 'same-origin',
    }).catch(() => {})
  }
}

export function useBookmarks() {
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>(() => readBookmarks())

  useEffect(() => {
    const sync = () => setBookmarks(readBookmarks())
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) sync()
    }
    window.addEventListener(CHANGE_EVENT, sync)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const has = useCallback((slug: string) => bookmarks.some(b => b.slug === slug), [bookmarks])
  const toggle = useCallback((entry: Omit<BookmarkEntry, 'savedAt'>) => toggleBookmark(entry), [])
  const remove = useCallback((slug: string) => removeBookmark(slug), [])
  const clear = useCallback(() => clearBookmarks(), [])

  return { bookmarks, has, toggle, remove, clear }
}
