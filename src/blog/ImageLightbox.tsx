import { useCallback, useEffect, useRef, useState } from 'react'
import type { Language } from '../utils/languages'
import { UTILITY_UI_I18N } from '../utils/i18n-identity'
import { ArrowUpRightIcon, CloseIcon } from '../components/SwissIcons'

export interface LightboxImageItem {
  src: string
  alt: string
}

export interface LightboxState {
  items: LightboxImageItem[]
  index: number
}

interface ImageLightboxProps {
  state: LightboxState | null
  language: Language
  fallbackLabel: string
  onChangeIndex: (nextIndex: number) => void
  onClose: () => void
}

function getCopy(lang: Language) {
  const u = UTILITY_UI_I18N[lang]
  return {
    prev: u.lbPrev,
    next: u.lbNext,
    openOrig: u.lbOrig,
    zoomIn: u.lbZoomIn,
    zoomOut: u.lbZoomOut,
    hint: u.lbHint,
    close: u.lbClose,
  }
}

export function ImageLightbox({
  state,
  language,
  fallbackLabel,
  onChangeIndex,
  onClose,
}: ImageLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const activeThumbRef = useRef<HTMLButtonElement>(null)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const [zoomed, setZoomed] = useState(false)

  const copy = getCopy(language)
  const items = state?.items ?? []
  const total = items.length
  const safeIndex = total > 0 ? ((state?.index ?? 0) % total + total) % total : 0
  const current = items[safeIndex] ?? null
  const hasMultiple = total > 1

  const goPrev = useCallback(() => {
    if (total <= 1) return
    setZoomed(false)
    onChangeIndex((safeIndex - 1 + total) % total)
  }, [onChangeIndex, safeIndex, total])

  const goNext = useCallback(() => {
    if (total <= 1) return
    setZoomed(false)
    onChangeIndex((safeIndex + 1) % total)
  }, [onChangeIndex, safeIndex, total])

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (state && total > 0) {
      setZoomed(false)
      if (!dlg.open) dlg.showModal()
    } else if (dlg.open) {
      dlg.close()
    }
  }, [state, total])

  // Keyboard navigation while open (← / → / Home / End)
  useEffect(() => {
    if (!state || total === 0) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        e.stopPropagation()
        goPrev()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        e.stopPropagation()
        goNext()
      } else if (e.key === 'Home' && total > 1) {
        e.preventDefault()
        setZoomed(false)
        onChangeIndex(0)
      } else if (e.key === 'End' && total > 1) {
        e.preventDefault()
        setZoomed(false)
        onChangeIndex(total - 1)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [state, total, goPrev, goNext, onChangeIndex])

  // Preload adjacent images for instant switching & keep active thumbnail visible
  useEffect(() => {
    if (!state || total <= 1) return
    const prevImg = new Image()
    prevImg.src = items[(safeIndex - 1 + total) % total].src
    const nextImg = new Image()
    nextImg.src = items[(safeIndex + 1) % total].src
    activeThumbRef.current?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [state, safeIndex, total, items])

  return (
    <dialog
      ref={dialogRef}
      className="ps-dialog bl-lightbox"
      aria-label={current?.alt || fallbackLabel}
      onClose={onClose}
      onClick={e => {
        if (e.target === dialogRef.current) onClose()
      }}
    >
      {current && (
        <div className="bl-lb-shell">
          <header className="bl-lb-head">
            <div className="bl-lb-title-group">
              <span className="bl-lb-counter">
                {hasMultiple
                  ? `${String(safeIndex + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`
                  : 'IMG'}
              </span>
              <span className="bl-lb-caption" title={current.alt || fallbackLabel}>
                {current.alt || fallbackLabel}
              </span>
            </div>

            <div className="bl-lb-tools">
              <button
                type="button"
                className={`bl-lb-tool-btn${zoomed ? ' is-active' : ''}`}
                onClick={() => setZoomed(z => !z)}
              >
                {zoomed ? copy.zoomOut : copy.zoomIn}
              </button>
              <a
                className="bl-lb-tool-btn"
                href={current.src}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{copy.openOrig}</span> <ArrowUpRightIcon size={11} />
              </a>
              <button
                type="button"
                className="ps-dialog-close"
                aria-label={copy.close}
                onClick={onClose}
              >
                <CloseIcon size={14} />
              </button>
            </div>
          </header>

          <div
            className={`bl-lb-stage${zoomed ? ' is-zoomed' : ''}`}
            onTouchStart={e => {
              if (e.touches.length !== 1 || zoomed) return
              touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
            }}
            onTouchEnd={e => {
              const start = touchStartRef.current
              touchStartRef.current = null
              if (!start || zoomed || e.changedTouches.length !== 1) return
              const dx = e.changedTouches[0].clientX - start.x
              const dy = e.changedTouches[0].clientY - start.y
              if (dy >= 72 && Math.abs(dy) > Math.abs(dx) * 1.4) {
                onClose()
                return
              }
              if (hasMultiple && Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                if (dx > 0) goPrev()
                else goNext()
              }
            }}
          >
            {hasMultiple && (
              <button
                type="button"
                className="bl-lb-nav bl-lb-prev"
                aria-label={copy.prev}
                data-sw-tip={copy.prev}
                data-sw-tip-badge="←"
                onClick={goPrev}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
                  <path d="M10.5 3 5.5 8l5 5" />
                </svg>
              </button>
            )}

            <div className="bl-lb-viewport">
              <img
                key={`${safeIndex}-${current.src}`}
                src={current.src}
                alt={current.alt}
                className={`bl-lb-img${zoomed ? ' is-zoomed' : ''}`}
                onClick={() => setZoomed(z => !z)}
              />
            </div>

            {hasMultiple && (
              <button
                type="button"
                className="bl-lb-nav bl-lb-next"
                aria-label={copy.next}
                data-sw-tip={copy.next}
                data-sw-tip-badge="→"
                onClick={goNext}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
                  <path d="M5.5 3 10.5 8l-5 5" />
                </svg>
              </button>
            )}
          </div>

          {hasMultiple && (
            <footer className="bl-lb-foot">
              <button
                type="button"
                className="bl-lb-foot-nav"
                aria-label={copy.prev}
                onClick={goPrev}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
                  <path d="M10.5 3 5.5 8l5 5" />
                </svg>
              </button>
              <div className="bl-lb-strip" role="tablist" aria-label={fallbackLabel}>
                {items.map((item, idx) => {
                  const active = idx === safeIndex
                  return (
                    <button
                      key={`${idx}-${item.src}`}
                      ref={active ? activeThumbRef : undefined}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`${String(idx + 1).padStart(2, '0')} ${item.alt || fallbackLabel}`}
                      className={`bl-lb-thumb${active ? ' is-active' : ''}`}
                      onClick={() => {
                        setZoomed(false)
                        onChangeIndex(idx)
                      }}
                    >
                      <img src={item.src} alt="" loading="lazy" />
                      <span className="bl-lb-thumb-idx">{String(idx + 1).padStart(2, '0')}</span>
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                className="bl-lb-foot-nav"
                aria-label={copy.next}
                onClick={goNext}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
                  <path d="M5.5 3 10.5 8l-5 5" />
                </svg>
              </button>
              <span className="bl-lb-hint">{copy.hint}</span>
            </footer>
          )}
        </div>
      )}
    </dialog>
  )
}
