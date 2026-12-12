import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import EmojiPicker from '../guestbook/EmojiPicker'
import type { Language } from '../utils/languages'

interface SwissEmojiPopoverProps {
  language: Language
  onSelect: (value: string) => void
  ariaLabel?: string
  disabled?: boolean
}

export function SwissEmojiPopover({
  language,
  onSelect,
  ariaLabel = 'Emoji',
  disabled = false,
}: SwissEmojiPopoverProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const layerRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 })

  const computePos = useCallback(() => {
    const btn = triggerRef.current
    if (!btn) return { top: 8, left: 8 }
    const rect = btn.getBoundingClientRect()
    const pickerW = Math.min(388, Math.max(260, window.innerWidth - 24))
    const estH = layerRef.current?.offsetHeight || 420
    const left = Math.max(
      8,
      Math.min(Math.round(rect.right - pickerW), window.innerWidth - pickerW - 8),
    )
    const spaceBelow = window.innerHeight - rect.bottom - 12
    const top =
      spaceBelow >= estH || spaceBelow >= rect.top - 12
        ? Math.min(Math.round(rect.bottom + 6), window.innerHeight - estH - 8)
        : Math.max(8, Math.round(rect.top - estH - 6))
    return { top: Math.max(8, top), left }
  }, [])

  const syncPosition = useCallback(() => {
    setPos(computePos())
  }, [computePos])

  useEffect(() => {
    const layer = layerRef.current as (HTMLDivElement & {
      showPopover?: () => void
      hidePopover?: () => void
    }) | null
    if (!open || !layer) return
    syncPosition()
    try {
      layer.showPopover?.()
    } catch {
      /* ignore if already open or unsupported */
    }
    const raf = requestAnimationFrame(syncPosition)

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!triggerRef.current?.contains(target) && !layer.contains(target)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    window.addEventListener('resize', syncPosition)
    window.addEventListener('scroll', syncPosition, { passive: true, capture: true })
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', syncPosition)
      window.removeEventListener('scroll', syncPosition, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKey, true)
      try {
        layer.hidePopover?.()
      } catch {
        /* ignore */
      }
    }
  }, [open, syncPosition])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`cr-composer-btn cr-emoji-trigger${open ? ' is-open' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={ariaLabel}
        disabled={disabled}
        onClick={() => {
          setOpen((v) => {
            if (!v) setPos(computePos())
            return !v
          })
        }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="square"
          aria-hidden="true"
        >
          <rect x="1.5" y="1.5" width="13" height="13" />
          <path d="M5.5 6v.5M10.5 6v.5M5 10.2c.9.9 2 .3 3 .3s2.1.6 3-.3" />
        </svg>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={layerRef}
            popover="manual"
            className="sw-emoji-float"
            style={{ top: pos.top, left: pos.left, right: 'auto', bottom: 'auto' }}
          >
            <EmojiPicker
              language={language}
              onSelect={(val) => {
                onSelect(val)
                setOpen(false)
              }}
            />
          </div>,
          document.body,
        )}
    </>
  )
}
