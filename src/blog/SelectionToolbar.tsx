import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { Language } from '../utils/languages'
import { POST_EXTRAS_I18N } from '../utils/i18n-features'
import { getSyncLibraryCopy } from '../utils/i18n-sync'

interface SelectionToolbarProps {
  containerRef: RefObject<HTMLElement | null>
  language: Language
  onShareQuote: (text: string) => void
  onQuoteComment?: (text: string) => void
  onSaveHighlight?: (text: string) => void
  onCopyQuote: (text: string) => void
}

export function SelectionToolbar({
  containerRef,
  language,
  onShareQuote,
  onQuoteComment,
  onSaveHighlight,
  onCopyQuote,
}: SelectionToolbarProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<{ text: string; top: number; left: number; touchDock: boolean } | null>(null)
  const ex = POST_EXTRAS_I18N[language]
  const syncCopy = getSyncLibraryCopy(language)
  const t = { card: ex.selCard, comment: ex.selComment, copy: ex.selCopy, save: syncCopy.saveHighlightBtn }

  const inspectSelection = useCallback(() => {
    const container = containerRef.current
    const sel = window.getSelection()
    if (!container || !sel || sel.isCollapsed || sel.rangeCount === 0) {
      setState(null)
      return
    }
    const range = sel.getRangeAt(0)
    const ancestor = range.commonAncestorContainer
    const el = ancestor.nodeType === Node.ELEMENT_NODE ? (ancestor as HTMLElement) : ancestor.parentElement
    if (!el || !container.contains(el)) {
      setState(null)
      return
    }
    // Skip selections inside code blocks so normal code copying stays clean
    if (el.closest('pre, code, .md-code-block')) {
      setState(null)
      return
    }

    const raw = sel.toString().replace(/\s+/g, ' ').trim()
    const charLen = Array.from(raw).length
    if (charLen < 8 || charLen > 280) {
      setState(null)
      return
    }

    const rect = range.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) {
      setState(null)
      return
    }

    const touchDock =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)').matches === true

    const estW = 196 + (onQuoteComment ? 80 : 0) + (onSaveHighlight ? 88 : 0)
    let left = rect.left + rect.width / 2 - estW / 2
    left = Math.max(12, Math.min(left, window.innerWidth - estW - 12))
    const top = rect.top > 56 ? rect.top - 44 : rect.bottom + 10
    setState({ text: raw, top: Math.round(top), left: Math.round(left), touchDock })
  }, [containerRef, onQuoteComment])

  useEffect(() => {
    let timer: number | null = null
    const schedule = () => {
      if (timer) window.clearTimeout(timer)
      timer = window.setTimeout(inspectSelection, 80)
    }
    const onScroll = () => setState(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setState(null)
    }
    document.addEventListener('mouseup', schedule)
    document.addEventListener('touchend', schedule, { passive: true })
    document.addEventListener('keyup', schedule)
    document.addEventListener('selectionchange', schedule)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      if (timer) window.clearTimeout(timer)
      document.removeEventListener('mouseup', schedule)
      document.removeEventListener('touchend', schedule)
      document.removeEventListener('keyup', schedule)
      document.removeEventListener('selectionchange', schedule)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onKey)
    }
  }, [inspectSelection])

  if (!state || typeof document === 'undefined') return null

  const clearAndRun = (fn: (txt: string) => void) => {
    const txt = state.text
    window.getSelection()?.removeAllRanges()
    setState(null)
    fn(txt)
  }

  return createPortal(
    <div
      ref={barRef}
      className={`bl-sel-toolbar${state.touchDock ? ' is-touch-dock' : ''}`}
      role="toolbar"
      aria-label="Selection actions"
      style={state.touchDock ? undefined : { top: state.top, left: state.left }}
      onMouseDown={e => e.preventDefault()}
    >
      <button
        type="button"
        className="bl-sel-btn is-accent"
        onClick={() => clearAndRun(onShareQuote)}
      >
        <span>“ {t.card}</span>
      </button>
      {onQuoteComment && (
        <button
          type="button"
          className="bl-sel-btn"
          onClick={() => clearAndRun(onQuoteComment)}
        >
          <span>{t.comment}</span>
        </button>
      )}
      {onSaveHighlight && (
        <button
          type="button"
          className="bl-sel-btn"
          onClick={() => clearAndRun(onSaveHighlight)}
        >
          <span>{t.save}</span>
        </button>
      )}
      <button
        type="button"
        className="bl-sel-btn"
        onClick={() => clearAndRun(onCopyQuote)}
      >
        <span>{t.copy}</span>
      </button>
    </div>,
    document.body,
  )
}
