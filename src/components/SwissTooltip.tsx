import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import './SwissTooltip.css'

export type SwissTooltipTone = 'default' | 'stone' | 'ink' | 'vermilion' | 'accent' | 'gold'

interface ActiveTooltip {
  target: HTMLElement
  title: string
  code?: string
  badge?: string
  sub?: string
  tone: SwissTooltipTone
  preferPos: 'top' | 'bottom'
}

const SKIP_NATIVE_TAGS = new Set(['IFRAME', 'OBJECT', 'EMBED', 'APPLET', 'HTML', 'BODY'])
const SHORTCUT_SUFFIX_RE = /^(.+?)\s*\(([⌘⇧⌥⌃←→↑↓↵A-Za-z0-9+/ ]{1,14})\)$/
/** Triggers that already open rich hover cards, nav previews, or expanded menus */
const SUPPRESS_CONTAINER_SELECTOR =
  '[data-sw-tip-suppress="1"], .uc-trigger, .md-mention, .sw-top-nav-link, [aria-expanded="true"]'

/** Stores suppressed native `title` values safely without mutating React props. */
const suppressedTitles = new WeakMap<HTMLElement, string>()

function suppressNativeTitle(el: HTMLElement): string | null {
  const raw = el.getAttribute('title')
  if (raw && raw.trim()) {
    const trimmed = raw.trim()
    suppressedTitles.set(el, trimmed)
    el.removeAttribute('title')
    return trimmed
  }
  return suppressedTitles.get(el) ?? null
}

function restoreNativeTitle(el: HTMLElement | null) {
  if (!el) return
  const saved = suppressedTitles.get(el)
  if (!saved) return
  suppressedTitles.delete(el)
  // Only restore if React hasn't written a fresh non-empty title while hovered
  if (!el.hasAttribute('title')) {
    el.setAttribute('title', saved)
  }
}

function isHtmlElement(node: unknown): node is HTMLElement {
  return typeof HTMLElement !== 'undefined' && node instanceof HTMLElement
}

function isSuppressedContext(el: HTMLElement): boolean {
  return Boolean(el.closest(SUPPRESS_CONTAINER_SELECTOR))
}

function isElementClipped(node: HTMLElement): boolean {
  if (node.scrollWidth > node.clientWidth + 1) {
    const ox = window.getComputedStyle(node).overflowX
    if (ox === 'hidden' || ox === 'clip') return true
  }
  if (node.scrollHeight > node.clientHeight + 1) {
    const oy = window.getComputedStyle(node).overflowY
    if (oy === 'hidden' || oy === 'clip') return true
  }
  return false
}

function isVisuallyTruncated(el: HTMLElement): boolean {
  if (isElementClipped(el)) return true
  const descendants = el.querySelectorAll<HTMLElement>('*')
  for (let i = 0; i < descendants.length; i++) {
    if (isElementClipped(descendants[i])) return true
  }
  return false
}

function isRedundantSelfEcho(el: HTMLElement, payload: ActiveTooltip): boolean {
  // Tooltips carrying structured metadata (code, shortcut badge, or extra sub-description) add info
  if (payload.code || payload.badge || payload.sub) return false
  const visibleText = (el.innerText || '').replace(/\s+/g, ' ').trim().toLowerCase()
  if (!visibleText) return false
  const tipText = payload.title.replace(/\s+/g, ' ').trim().toLowerCase()
  if (!tipText || visibleText !== tipText) return false
  // Allow tooltip when visible text is visually truncated (e.g. ellipsis / line-clamp)
  return !isVisuallyTruncated(el)
}

function findNativeTitleAncestor(raw: EventTarget | null): HTMLElement | null {
  let cur: Element | null =
    raw instanceof Element ? raw : raw instanceof Node ? raw.parentElement : null
  while (cur) {
    if (isHtmlElement(cur) && !SKIP_NATIVE_TAGS.has(cur.tagName)) {
      const native = cur.getAttribute('title')
      if ((native && native.trim()) || suppressedTitles.has(cur)) {
        return cur
      }
    }
    cur = cur.parentElement
  }
  return null
}

function findTooltipTarget(raw: EventTarget | null): HTMLElement | null {
  let cur: Element | null =
    raw instanceof Element ? raw : raw instanceof Node ? raw.parentElement : null

  while (cur) {
    if (isHtmlElement(cur)) {
      if (cur.hasAttribute('data-native-title')) return null
      // Never double-layer a tooltip on top of rich hover cards, nav previews, or open dropdowns
      if (isSuppressedContext(cur)) return null
      // Respect bespoke side-rail pure-CSS hover tooltips (avoid double-layering)
      if (cur.hasAttribute('data-label') && cur.classList.contains('bl-rail-btn')) {
        return null
      }
      const explicit = cur.getAttribute('data-sw-tip')
      if (explicit && explicit.trim()) {
        return cur
      }
      if (!SKIP_NATIVE_TAGS.has(cur.tagName)) {
        const native = cur.getAttribute('title')
        if ((native && native.trim()) || suppressedTitles.has(cur)) {
          return cur
        }
      }
    }
    cur = cur.parentElement
  }
  return null
}

function parseTone(raw: string | null): SwissTooltipTone {
  switch (raw) {
    case 'vermilion':
    case 'accent':
    case 'gold':
    case 'ink':
    case 'stone':
      return raw
    default:
      return 'default'
  }
}

function extractTooltipPayload(el: HTMLElement): ActiveTooltip | null {
  const explicit = el.getAttribute('data-sw-tip')?.trim()
  const preferPos = el.getAttribute('data-sw-tip-pos') === 'bottom' ? 'bottom' : 'top'

  if (explicit) {
    return {
      target: el,
      title: explicit,
      code: el.getAttribute('data-sw-tip-code')?.trim() || undefined,
      badge: el.getAttribute('data-sw-tip-badge')?.trim() || undefined,
      sub: el.getAttribute('data-sw-tip-sub')?.trim() || undefined,
      tone: parseTone(el.getAttribute('data-sw-tip-tone')),
      preferPos,
    }
  }

  const native = suppressNativeTitle(el)
  if (!native) return null

  const kbdMatch = SHORTCUT_SUFFIX_RE.exec(native)
  if (kbdMatch) {
    return {
      target: el,
      title: kbdMatch[1].trim(),
      badge: kbdMatch[2].trim(),
      tone: 'default',
      preferPos,
    }
  }

  return {
    target: el,
    title: native,
    tone: 'default',
    preferPos,
  }
}

/**
 * Global single-instance Top-Layer Swiss Industrial Tooltip Host.
 * Renders above `<dialog showModal()>`, hover cards, and clipped scroll containers.
 * Supports both structured `data-sw-tip*` badges and seamless site-wide takeover of native `title`.
 */
export function SwissTooltipHost() {
  const [active, setActive] = useState<ActiveTooltip | null>(null)
  const [ready, setReady] = useState(false)
  const hostRef = useRef<HTMLDivElement>(null)

  const stateRef = useRef<{
    currentEl: HTMLElement | null
    pendingEl: HTMLElement | null
    mutedEl: HTMLElement | null
    showTimer: number | null
    hideTimer: number | null
    tapTimer: number | null
    lastHiddenAt: number
    lastTouchAt: number
    isVisible: boolean
  }>({
    currentEl: null,
    pendingEl: null,
    mutedEl: null,
    showTimer: null,
    hideTimer: null,
    tapTimer: null,
    lastHiddenAt: 0,
    lastTouchAt: 0,
    isVisible: false,
  })

  useEffect(() => {
    const st = stateRef.current

    const releaseMuted = () => {
      if (st.mutedEl) {
        restoreNativeTitle(st.mutedEl)
        st.mutedEl = null
      }
    }

    const muteNativeTitle = (el: HTMLElement) => {
      if (st.mutedEl && st.mutedEl !== el) {
        restoreNativeTitle(st.mutedEl)
      }
      suppressNativeTitle(el)
      st.mutedEl = el
    }

    const clearTimers = () => {
      if (st.showTimer !== null) {
        window.clearTimeout(st.showTimer)
        st.showTimer = null
      }
      if (st.hideTimer !== null) {
        window.clearTimeout(st.hideTimer)
        st.hideTimer = null
      }
      if (st.tapTimer !== null) {
        window.clearTimeout(st.tapTimer)
        st.tapTimer = null
      }
    }

    const hideNow = () => {
      clearTimers()
      if (st.currentEl) restoreNativeTitle(st.currentEl)
      if (st.pendingEl && st.pendingEl !== st.currentEl) restoreNativeTitle(st.pendingEl)
      if (st.isVisible) st.lastHiddenAt = Date.now()
      st.currentEl = null
      st.pendingEl = null
      st.isVisible = false
      setReady(false)
      setActive(null)
    }

    const showForTarget = (el: HTMLElement, immediate: boolean) => {
      clearTimers()
      releaseMuted()
      if (st.currentEl && st.currentEl !== el) {
        restoreNativeTitle(st.currentEl)
      }
      if (st.pendingEl && st.pendingEl !== el) {
        restoreNativeTitle(st.pendingEl)
      }

      const payload = extractTooltipPayload(el)
      if (!payload) {
        hideNow()
        return
      }

      if (isRedundantSelfEcho(el, payload)) {
        hideNow()
        muteNativeTitle(el)
        return
      }

      st.pendingEl = el
      const isWarm = st.isVisible || Date.now() - st.lastHiddenAt < 240
      const delay = immediate || isWarm ? 0 : 85

      const commit = () => {
        st.showTimer = null
        if (!el.isConnected || isSuppressedContext(el)) {
          hideNow()
          return
        }
        const fresh = extractTooltipPayload(el)
        if (!fresh || isRedundantSelfEcho(el, fresh)) {
          hideNow()
          if (fresh) muteNativeTitle(el)
          return
        }
        st.currentEl = el
        st.pendingEl = null
        st.isVisible = true
        setReady(false)
        setActive(fresh)
      }

      if (delay === 0) {
        commit()
      } else {
        st.showTimer = window.setTimeout(commit, delay)
      }
    }

    const scheduleHide = () => {
      if (st.showTimer !== null) {
        window.clearTimeout(st.showTimer)
        st.showTimer = null
      }
      if (st.pendingEl) {
        restoreNativeTitle(st.pendingEl)
        st.pendingEl = null
      }
      if (st.hideTimer !== null) {
        window.clearTimeout(st.hideTimer)
      }
      st.hideTimer = window.setTimeout(() => {
        hideNow()
      }, 65)
    }

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const target = findTooltipTarget(e.target)
      if (!target) {
        if (e.target instanceof Element && e.target.closest(SUPPRESS_CONTAINER_SELECTOR)) {
          if (st.isVisible || st.pendingEl) hideNow()
        }
        // Also silence native OS title bubbles inside hover-card / nav-preview triggers
        const nativeEl = findNativeTitleAncestor(e.target)
        if (nativeEl && isSuppressedContext(nativeEl)) {
          muteNativeTitle(nativeEl)
        }
        return
      }
      if (target === st.currentEl || target === st.pendingEl) {
        if (st.hideTimer !== null) {
          window.clearTimeout(st.hideTimer)
          st.hideTimer = null
        }
        return
      }
      showForTarget(target, false)
    }

    const onPointerOut = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const related = e.relatedTarget
      if (st.mutedEl && !(related instanceof Node && st.mutedEl.contains(related))) {
        releaseMuted()
      }
      const tracked = st.currentEl || st.pendingEl
      if (!tracked) return
      if (related instanceof Node && tracked.contains(related)) return
      const nextTarget = findTooltipTarget(related)
      if (nextTarget && nextTarget !== tracked) {
        showForTarget(nextTarget, true)
        return
      }
      scheduleHide()
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        st.lastTouchAt = Date.now()
      }
      const target = findTooltipTarget(e.target)
      // Touch tap on informational badges (medals, rank, seal) toggles their tooltip
      if (e.pointerType === 'touch' && target?.getAttribute('data-sw-tip-tap') === '1') {
        if (st.currentEl === target && st.isVisible) {
          hideNow()
        } else {
          showForTarget(target, true)
          st.tapTimer = window.setTimeout(hideNow, 3200)
        }
        return
      }
      if (st.isVisible || st.pendingEl) {
        hideNow()
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      // Skip touch-triggered focus and mouse click focus; show on keyboard focus-visible only
      if (Date.now() - st.lastTouchAt < 500) return
      const target = findTooltipTarget(e.target)
      if (!target) return
      try {
        if (!target.matches(':focus-visible')) return
      } catch {
        return
      }
      showForTarget(target, true)
    }

    const onFocusOut = () => {
      if (st.isVisible || st.pendingEl) {
        hideNow()
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (st.isVisible || st.pendingEl)) {
        hideNow()
      }
    }

    const onScrollOrResize = () => {
      if (st.isVisible || st.pendingEl) {
        hideNow()
      }
    }

    document.addEventListener('pointerover', onPointerOver, true)
    document.addEventListener('pointerout', onPointerOut, true)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('focusin', onFocusIn, true)
    document.addEventListener('focusout', onFocusOut, true)
    document.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', onScrollOrResize, { capture: true, passive: true })
    window.addEventListener('resize', onScrollOrResize, { passive: true })
    window.addEventListener('blur', onScrollOrResize)

    return () => {
      hideNow()
      releaseMuted()
      document.removeEventListener('pointerover', onPointerOver, true)
      document.removeEventListener('pointerout', onPointerOut, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('focusin', onFocusIn, true)
      document.removeEventListener('focusout', onFocusOut, true)
      document.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
      window.removeEventListener('blur', onScrollOrResize)
    }
  }, [])

  useLayoutEffect(() => {
    const el = hostRef.current as
      | (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void })
      | null
    if (!el) return

    if (!active || !active.target.isConnected) {
      if (typeof el.hidePopover === 'function') {
        try {
          el.hidePopover()
        } catch {
          /* already hidden */
        }
      }
      setReady(false)
      return
    }

    // Promote to browser Top Layer so it ALWAYS paints above open <dialog showModal()> & hover cards
    if (typeof el.showPopover === 'function') {
      try {
        el.hidePopover?.()
      } catch {
        /* ignore */
      }
      try {
        el.showPopover()
      } catch {
        /* ignore fallback */
      }
    }

    const rect = active.target.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) return

    // Reset position temporarily to measure natural layout within max-width
    el.style.left = '0px'
    el.style.top = '0px'
    const tipRect = el.getBoundingClientRect()
    const tipW = tipRect.width
    const tipH = tipRect.height

    const gap = 9
    const edgePad = 10
    const vw = window.innerWidth
    const vh = window.innerHeight

    let placement: 'top' | 'bottom' = active.preferPos
    if (placement === 'top' && rect.top - tipH - gap < edgePad) {
      placement = 'bottom'
    } else if (placement === 'bottom' && rect.bottom + tipH + gap > vh - edgePad) {
      placement = 'top'
    }

    const top =
      placement === 'top'
        ? Math.max(edgePad, rect.top - tipH - gap)
        : Math.min(vh - tipH - edgePad, rect.bottom + gap)

    const anchorX = rect.left + rect.width / 2
    const maxLeft = Math.max(edgePad, vw - tipW - edgePad)
    const left = Math.min(maxLeft, Math.max(edgePad, anchorX - tipW / 2))
    const arrowX = Math.min(Math.max(12, tipW - 12), Math.max(12, anchorX - left))

    el.setAttribute('data-placement', placement)
    el.style.left = `${Math.round(left)}px`
    el.style.top = `${Math.round(top)}px`
    el.style.setProperty('--sw-tip-arrow-x', `${Math.round(arrowX)}px`)

    setReady(true)
  }, [active])

  const isMultiline = Boolean(active && active.title.length > 26)
  const hasSub = Boolean(active?.sub)

  return (
    <div
      ref={hostRef}
      popover="manual"
      role="tooltip"
      aria-hidden={!active}
      className={`sw-tooltip-host${active ? ' is-open' : ''}${ready ? ' is-ready' : ''}`}
      data-placement={active?.preferPos ?? 'top'}
    >
      {active && (
        <div
          className={`sw-tooltip-box is-tone-${active.tone}${hasSub ? ' has-sub' : ''}${isMultiline ? ' is-multiline' : ''}`}
        >
          <div className="sw-tooltip-head">
            {active.code && <span className="sw-tooltip-code">{active.code}</span>}
            <span className="sw-tooltip-title">{active.title}</span>
            {active.badge && <span className="sw-tooltip-badge">{active.badge}</span>}
          </div>
          {active.sub && <div className="sw-tooltip-sub">{active.sub}</div>}
          <i className="sw-tooltip-arrow" aria-hidden="true" />
        </div>
      )}
    </div>
  )
}
