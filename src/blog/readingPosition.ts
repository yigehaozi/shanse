import { useEffect, useLayoutEffect } from 'react'
import { getDocumentNavigationType, getNavigationKind } from '../router'

export const SESSION_SCROLL_PREFIX = 'wwwss-scroll-pos:'
export const READ_POS_PREFIX = 'wwwss-read-pos:'

export const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

const SCROLL_RESTORE_ATTR = 'data-scroll-restore'
const SCROLL_SHIELD_MAX_MS = 550

type RouteLeaveFlusher = () => void
const routeLeaveFlushers = new Set<RouteLeaveFlusher>()

export function registerBeforeRouteLeaveFlush(fn: RouteLeaveFlusher): () => void {
  routeLeaveFlushers.add(fn)
  return () => {
    routeLeaveFlushers.delete(fn)
  }
}

export function runBeforeRouteLeaveFlush() {
  routeLeaveFlushers.forEach(fn => {
    try {
      fn()
    } catch {
      /* ignore */
    }
  })
}

declare global {
  interface Window {
    __WWWSS_SCROLL_SHIELD_T__?: number
  }
}

export function engageScrollRestoreShield(maxMs = SCROLL_SHIELD_MAX_MS) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (window.__WWWSS_SCROLL_SHIELD_T__) {
    window.clearTimeout(window.__WWWSS_SCROLL_SHIELD_T__)
  }
  document.documentElement.setAttribute(SCROLL_RESTORE_ATTR, '1')
  window.__WWWSS_SCROLL_SHIELD_T__ = window.setTimeout(() => {
    document.documentElement.removeAttribute(SCROLL_RESTORE_ATTR)
    window.__WWWSS_SCROLL_SHIELD_T__ = undefined
  }, maxMs)
}

export function releaseScrollRestoreShield() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (window.__WWWSS_SCROLL_SHIELD_T__) {
    window.clearTimeout(window.__WWWSS_SCROLL_SHIELD_T__)
    window.__WWWSS_SCROLL_SHIELD_T__ = undefined
  }
  document.documentElement.removeAttribute(SCROLL_RESTORE_ATTR)
}

export function resolveScrollRestoreKeys(pathname: string): { routeKey: string; storedKey: string } | null {
  const clean = pathname.replace(/\/+$/, '') || '/'
  const postM = /^\/posts\/([^/]+)$/.exec(clean)
  if (postM) {
    let slug = postM[1]
    try {
      slug = decodeURIComponent(slug)
    } catch {
      /* keep raw */
    }
    return { routeKey: `/posts/${slug}`, storedKey: slug }
  }
  const thM = /^\/c\/[^/]+\/t\/([^/]+)$/.exec(clean)
  if (thM) {
    let id = thM[1]
    try {
      id = decodeURIComponent(id)
    } catch {
      /* keep raw */
    }
    return { routeKey: `/c/t/${id}`, storedKey: `thread:${id}` }
  }
  const pageM = /^\/pages\/([^/]+)$/.exec(clean)
  if (pageM) {
    let slug = pageM[1]
    try {
      slug = decodeURIComponent(slug)
    } catch {
      /* keep raw */
    }
    return { routeKey: `/${slug}`, storedKey: '' }
  }
  if (clean === '/about') {
    return { routeKey: '/about', storedKey: '' }
  }
  return null
}

export function maybeEngageScrollRestoreShieldForLocation(
  pathname = typeof window !== 'undefined' ? window.location.pathname : '',
  hash = typeof window !== 'undefined' ? window.location.hash : '',
  mode: 'pop' | 'push' = 'pop',
): boolean {
  if (typeof window === 'undefined') return false
  const keys = resolveScrollRestoreKeys(pathname)
  if (!keys) {
    releaseScrollRestoreShield()
    return false
  }
  const hasHash = Boolean(hash && hash.length > 1)
  if (mode === 'push') {
    if (hasHash) {
      engageScrollRestoreShield()
      return true
    }
    releaseScrollRestoreShield()
    return false
  }
  const sessionSnap = readSessionPosition(keys.routeKey)
  if (hasHash || hasSignificantPosition(sessionSnap)) {
    try {
      if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    } catch {
      /* ignore */
    }
    engageScrollRestoreShield()
    return true
  }
  releaseScrollRestoreShield()
  return false
}

const ANCHOR_TOP_OFFSET = 72
const MIN_RESTORE_Y = 60
const CLEAR_TOP_Y = 32
const STABILIZE_WINDOW_MS = 1800

export interface ReadingPositionSnapshot {
  y: number
  ratio: number
  blockIdx?: number
  blockOffset?: number
  inComments?: boolean
  commentsOffset?: number
  replyId?: string
  replyFloor?: number
  replyOffset?: number
  hash?: string
  t: number
}

export interface CaptureReadingPositionOptions {
  anchorTopOffset?: number
  replySelector?: string
}

export interface ComputeRestoreOptions {
  anchorTopOffset?: number
}

export function getThreadReadPosKey(threadId: string): string {
  return `thread:${threadId}`
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function getMaxScrollY(): number {
  if (typeof document === 'undefined' || typeof window === 'undefined') return 0
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
}

export function captureReadingPosition(
  proseEl: HTMLElement | null,
  commentsSelector?: string,
  options?: CaptureReadingPositionOptions,
): ReadingPositionSnapshot {
  const anchorOffset = options?.anchorTopOffset ?? ANCHOR_TOP_OFFSET
  const y = Math.max(0, Math.round(window.scrollY))
  const maxScroll = getMaxScrollY()
  const ratio = maxScroll > 0 ? clamp(y / maxScroll, 0, 1) : 0
  const snap: ReadingPositionSnapshot = {
    y,
    ratio,
    hash: window.location.hash || '',
    t: Date.now(),
  }

  if (commentsSelector) {
    const commentsEl = document.querySelector<HTMLElement>(commentsSelector)
    if (commentsEl) {
      const cRect = commentsEl.getBoundingClientRect()
      if (cRect.top <= anchorOffset + 48) {
        snap.inComments = true
        snap.commentsOffset = Math.round(anchorOffset - cRect.top)
        if (options?.replySelector) {
          const cards = commentsEl.querySelectorAll<HTMLElement>(options.replySelector)
          for (let i = 0; i < cards.length; i++) {
            const card = cards[i]
            const rect = card.getBoundingClientRect()
            if (rect.height <= 0) continue
            if (rect.bottom > anchorOffset && rect.top <= window.innerHeight) {
              if (rect.top <= anchorOffset + 260 && card.id) {
                snap.replyId = card.id
                snap.replyOffset = Math.round(anchorOffset - rect.top)
                const floorNum = Number(card.dataset.floor)
                if (Number.isInteger(floorNum) && floorNum >= 2) {
                  snap.replyFloor = floorNum
                }
              }
              break
            }
          }
        }
        return snap
      }
    }
  }

  if (proseEl && proseEl.children.length > 0) {
    const children = proseEl.children
    for (let i = 0; i < children.length; i++) {
      const child = children[i] as HTMLElement
      const rect = child.getBoundingClientRect()
      if (rect.height <= 0) continue
      if (rect.bottom > anchorOffset && rect.top <= window.innerHeight) {
        if (rect.top <= anchorOffset + 260) {
          snap.blockIdx = i
          snap.blockOffset = Math.round(anchorOffset - rect.top)
        }
        break
      }
    }
  }

  return snap
}

export function computeRestoreY(
  snap: ReadingPositionSnapshot,
  proseEl: HTMLElement | null,
  commentsSelector?: string,
  options?: ComputeRestoreOptions,
): number {
  const anchorOffset = options?.anchorTopOffset ?? ANCHOR_TOP_OFFSET
  const maxScroll = getMaxScrollY()

  if (snap.replyId) {
    const replyEl = document.getElementById(snap.replyId)
    if (replyEl) {
      const target = Math.round(
        replyEl.getBoundingClientRect().top + window.scrollY + (snap.replyOffset ?? 0) - anchorOffset,
      )
      return clamp(target, 0, maxScroll)
    }
  }

  if (snap.inComments && commentsSelector) {
    const commentsEl = document.querySelector<HTMLElement>(commentsSelector)
    if (commentsEl) {
      const target = Math.round(
        commentsEl.getBoundingClientRect().top + window.scrollY + (snap.commentsOffset ?? 0) - anchorOffset,
      )
      return clamp(target, 0, maxScroll)
    }
  }

  if (typeof snap.blockIdx === 'number' && snap.blockIdx >= 0 && proseEl) {
    const child = proseEl.children[snap.blockIdx] as HTMLElement | undefined
    if (child) {
      const target = Math.round(
        child.getBoundingClientRect().top + window.scrollY + (snap.blockOffset ?? 0) - anchorOffset,
      )
      return clamp(target, 0, maxScroll)
    }
  }

  if (typeof snap.y === 'number' && snap.y > 0) {
    return clamp(Math.round(snap.y), 0, maxScroll)
  }

  if (typeof snap.ratio === 'number' && snap.ratio > 0) {
    return clamp(Math.round(maxScroll * snap.ratio), 0, maxScroll)
  }

  return 0
}

function parseSnapshot(raw: string | null): ReadingPositionSnapshot | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as Partial<ReadingPositionSnapshot>
    if (!data || typeof data !== 'object') return null
    const y = typeof data.y === 'number' && Number.isFinite(data.y) ? data.y : 0
    const ratio = typeof data.ratio === 'number' && Number.isFinite(data.ratio) ? data.ratio : 0
    if (y <= 0 && ratio <= 0) return null
    return {
      y,
      ratio,
      blockIdx: typeof data.blockIdx === 'number' ? data.blockIdx : undefined,
      blockOffset: typeof data.blockOffset === 'number' ? data.blockOffset : undefined,
      inComments: Boolean(data.inComments),
      commentsOffset: typeof data.commentsOffset === 'number' ? data.commentsOffset : undefined,
      replyId: typeof data.replyId === 'string' && data.replyId ? data.replyId : undefined,
      replyFloor:
        typeof data.replyFloor === 'number' && Number.isInteger(data.replyFloor) && data.replyFloor >= 2
          ? data.replyFloor
          : undefined,
      replyOffset:
        typeof data.replyOffset === 'number' && Number.isFinite(data.replyOffset)
          ? data.replyOffset
          : undefined,
      hash: typeof data.hash === 'string' ? data.hash : '',
      t: typeof data.t === 'number' ? data.t : 0,
    }
  } catch {
    return null
  }
}

export function readSessionPosition(routeKey: string): ReadingPositionSnapshot | null {
  try {
    return parseSnapshot(sessionStorage.getItem(`${SESSION_SCROLL_PREFIX}${routeKey}`))
  } catch {
    return null
  }
}

export function writeSessionPosition(routeKey: string, snap: ReadingPositionSnapshot | null) {
  try {
    const key = `${SESSION_SCROLL_PREFIX}${routeKey}`
    if (!snap || snap.y < CLEAR_TOP_Y) {
      sessionStorage.removeItem(key)
    } else {
      sessionStorage.setItem(key, JSON.stringify(snap))
    }
  } catch {
    /* ignore storage quota / private mode errors */
  }
}

export function readStoredLongFormPosition(slug: string): ReadingPositionSnapshot | null {
  try {
    return parseSnapshot(localStorage.getItem(`${READ_POS_PREFIX}${slug}`))
  } catch {
    return null
  }
}

export function writeStoredLongFormPosition(slug: string, snap: ReadingPositionSnapshot | null) {
  try {
    const key = `${READ_POS_PREFIX}${slug}`
    if (!snap) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(snap))
  } catch {
    /* ignore */
  }
}

export function shouldAutoRestoreScroll(sessionSnap: ReadingPositionSnapshot | null): boolean {
  const navKind = getNavigationKind()
  if (navKind === 'pop') return Boolean(sessionSnap)
  if (navKind === 'push') return false

  // Initial document load: restore on browser reload or back/forward,
  // or when a very fresh same-tab reload snapshot was just captured.
  const docType = getDocumentNavigationType()
  if (docType === 'reload' || docType === 'back_forward') return true
  if (sessionSnap && sessionSnap.t > 0 && Date.now() - sessionSnap.t < 15_000) return true
  return false
}

export function resolveHashTargetY(hash: string, anchorTopOffset = ANCHOR_TOP_OFFSET): number | null {
  const raw = hash.replace(/^#/, '')
  if (!raw) return null
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    /* keep raw */
  }
  const el = document.getElementById(decoded)
  if (!el) return null
  return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - anchorTopOffset))
}

export function findActiveHeadingId(proseEl: HTMLElement | null): string {
  if (!proseEl) return ''
  const headings = proseEl.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]')
  let current = ''
  for (let i = 0; i < headings.length; i++) {
    const h = headings[i]
    if (h.getBoundingClientRect().top <= 120) {
      current = h.id
    } else {
      break
    }
  }
  return current
}

export function hasSignificantPosition(snap: ReadingPositionSnapshot | null): snap is ReadingPositionSnapshot {
  if (!snap) return false
  return snap.y >= MIN_RESTORE_Y || snap.ratio >= 0.08
}

/**
 * Restores viewport scroll immediately and re-locks across async image / code-folding /
 * comment layout shifts for up to ~1.8s, canceling immediately on any user scroll input.
 */
export function startStabilizedRestore(options: {
  getTargetY: () => number | null
  proseEl: HTMLElement | null
  onApplied?: () => void
  onEnd?: () => void
}): () => void {
  const { getTargetY, proseEl, onApplied, onEnd } = options
  let active = true
  let rafId = 0
  let endTimer = 0
  let resizeObserver: ResizeObserver | null = null
  const imgCleanups: Array<() => void> = []

  const apply = () => {
    if (!active) return
    const targetY = getTargetY()
    if (targetY === null || targetY < 0) return
    if (Math.abs(window.scrollY - targetY) > 1) {
      window.scrollTo({ top: targetY, behavior: 'auto' })
    }
    onApplied?.()
  }

  const scheduleApply = () => {
    if (!active) return
    if (rafId) window.cancelAnimationFrame(rafId)
    rafId = window.requestAnimationFrame(() => {
      rafId = 0
      apply()
    })
  }

  const stop = () => {
    if (!active) return
    active = false
    if (rafId) window.cancelAnimationFrame(rafId)
    if (endTimer) window.clearTimeout(endTimer)
    resizeObserver?.disconnect()
    imgCleanups.forEach(fn => fn())
    window.removeEventListener('wheel', onUserInput)
    window.removeEventListener('touchstart', onUserInput)
    window.removeEventListener('pointerdown', onUserInput)
    window.removeEventListener('keydown', onUserKey)
    onEnd?.()
  }

  const onUserInput = () => stop()
  const onUserKey = (e: KeyboardEvent) => {
    if (
      e.key === 'ArrowDown' ||
      e.key === 'ArrowUp' ||
      e.key === 'PageDown' ||
      e.key === 'PageUp' ||
      e.key === 'Home' ||
      e.key === 'End' ||
      e.key === ' '
    ) {
      stop()
    }
  }

  window.addEventListener('wheel', onUserInput, { passive: true })
  window.addEventListener('touchstart', onUserInput, { passive: true })
  window.addEventListener('pointerdown', onUserInput, { passive: true })
  window.addEventListener('keydown', onUserKey)

  // Immediate + next-frame restore
  apply()
  scheduleApply()

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => scheduleApply())
    resizeObserver.observe(document.documentElement)
    if (proseEl) resizeObserver.observe(proseEl)
  }

  // Re-pin if article cover, inline prose images, or circle gallery thumbs load asynchronously
  const imgs = document.querySelectorAll<HTMLImageElement>('.bl-article-cover img, .md-prose img:not(.sw-emj-img), .cr-img-thumb')
  imgs.forEach(img => {
    if (img.complete) return
    const onImg = () => scheduleApply()
    img.addEventListener('load', onImg, { once: true })
    img.addEventListener('error', onImg, { once: true })
    imgCleanups.push(() => {
      img.removeEventListener('load', onImg)
      img.removeEventListener('error', onImg)
    })
  })

  endTimer = window.setTimeout(stop, STABILIZE_WINDOW_MS)
  return stop
}
