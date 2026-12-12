import { useEffect, useState, type RefObject } from 'react'
import { QuoteMarksIcon } from '../components/SwissIcons'
import type { Language } from '../utils/languages'
import { getForumCopy } from './forumI18n'

export interface QuoteSelectionPayload {
  floorNum: number
  replyId?: string
  authorName: string
  authorUsername: string
  excerpt: string
}

export function FloorQuotePopover({
  containerRef,
  enabled,
  language,
  onQuote,
}: {
  containerRef: RefObject<HTMLElement | null>
  enabled: boolean
  language: Language
  onQuote: (payload: QuoteSelectionPayload) => void
}) {
  const fT = getForumCopy(language)
  const [pop, setPop] = useState<{
    top: number
    left: number
    payload: QuoteSelectionPayload
  } | null>(null)

  useEffect(() => {
    if (!enabled) {
      setPop(null)
      return
    }
    const handleMouseUp = () => {
      window.setTimeout(() => {
        const root = containerRef.current
        const sel = window.getSelection()
        if (!root || !sel || sel.isCollapsed || sel.rangeCount === 0) {
          setPop(null)
          return
        }
        const selectedText = sel.toString().trim()
        if (selectedText.length < 2 || selectedText.length > 600) {
          setPop(null)
          return
        }
        const range = sel.getRangeAt(0)
        const ancestor =
          range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
            ? (range.commonAncestorContainer as HTMLElement)
            : range.commonAncestorContainer.parentElement
        if (!ancestor || !root.contains(ancestor)) {
          setPop(null)
          return
        }
        const proseHost = ancestor.closest<HTMLElement>('[data-quote-floor]')
        if (!proseHost) {
          setPop(null)
          return
        }
        const floorNum = Number(proseHost.dataset.quoteFloor || 1)
        const replyId = proseHost.dataset.quoteReplyId || undefined
        const authorName = proseHost.dataset.quoteAuthor || ''
        const authorUsername = proseHost.dataset.quoteUsername || ''
        const rect = range.getBoundingClientRect()
        if (!rect.width && !rect.height) {
          setPop(null)
          return
        }
        const left = Math.min(window.innerWidth - 110, Math.max(70, rect.left + rect.width / 2))
        const top = Math.max(64, rect.top - 42)
        setPop({
          top,
          left,
          payload: {
            floorNum,
            replyId,
            authorName,
            authorUsername,
            excerpt: selectedText,
          },
        })
      }, 15)
    }

    const handleScrollOrKey = () => setPop(null)

    document.addEventListener('mouseup', handleMouseUp)
    window.addEventListener('scroll', handleScrollOrKey, { passive: true })
    document.addEventListener('keydown', handleScrollOrKey)
    return () => {
      document.removeEventListener('mouseup', handleMouseUp)
      window.removeEventListener('scroll', handleScrollOrKey)
      document.removeEventListener('keydown', handleScrollOrKey)
    }
  }, [containerRef, enabled])

  if (!pop) return null

  return (
    <button
      type="button"
      className="fm-quote-pop"
      style={{ top: `${pop.top}px`, left: `${pop.left}px` }}
      onMouseDown={e => {
        e.preventDefault()
        onQuote(pop.payload)
        window.getSelection()?.removeAllRanges()
        setPop(null)
      }}
    >
      <QuoteMarksIcon size={12} />
      <span>{fT.quoteSelection}</span>
    </button>
  )
}
