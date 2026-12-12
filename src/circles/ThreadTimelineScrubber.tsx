import { useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownIcon, ArrowUpIcon, ElevatorArrowsIcon } from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { getLocaleTag, type Language } from '../utils/languages'
import { getForumCopy } from './forumI18n'
import type { FloorAnchor } from './circlesApi'

/** Only display the floor scrubber / elevator on genuinely long threads (10+ floors) */
export const TIMELINE_MIN_FLOORS = 10

export interface ThreadTimelineScrubberProps {
  currentFloor: number
  maxFloor: number
  floorAnchors: FloorAnchor[]
  threadCreatedAt: string
  canReply?: boolean
  language: Language
  onJumpFloor: (floorNum: number) => void
  onFocusComposer?: () => void
}

export function ThreadTimelineScrubber({
  currentFloor,
  maxFloor,
  floorAnchors,
  threadCreatedAt,
  language,
  onJumpFloor,
}: ThreadTimelineScrubberProps) {
  const fT = getForumCopy(language)
  const locale = getLocaleTag(language)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [draggingFloor, setDraggingFloor] = useState<number | null>(null)
  const [jumpInput, setJumpInput] = useState('')
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)
  const [mobileInput, setMobileInput] = useState('')

  const safeMax = Math.max(1, maxFloor)

  // Hide completely on short threads so the right rail stays clean and high-signal
  if (safeMax < TIMELINE_MIN_FLOORS) {
    return null
  }

  const activeFloor = draggingFloor ?? Math.min(safeMax, Math.max(1, currentFloor))
  const progressPct = safeMax <= 1 ? 0 : Math.min(100, Math.max(0, ((activeFloor - 1) / (safeMax - 1)) * 100))

  const activeAnchorDate = (() => {
    if (activeFloor <= 1) return threadCreatedAt
    const found = floorAnchors.find(a => a.floorNum === activeFloor) || floorAnchors.find(a => a.floorNum >= activeFloor)
    return found?.createdAt || threadCreatedAt
  })()

  const formatShortDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(locale, { month: 'short', day: 'numeric' })
    } catch {
      return ''
    }
  }

  const floorFromClientX = (clientX: number) => {
    const el = trackRef.current
    if (!el || safeMax <= 1) return 1
    const rect = el.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)))
    return Math.max(1, Math.min(safeMax, Math.round(1 + ratio * (safeMax - 1))))
  }

  const handleTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setDraggingFloor(floorFromClientX(e.clientX))
  }

  const handleTrackPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingFloor === null) return
    setDraggingFloor(floorFromClientX(e.clientX))
  }

  const handleTrackPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingFloor === null) return
    const target = floorFromClientX(e.clientX)
    setDraggingFloor(null)
    onJumpFloor(target)
  }

  const handleDesktopJump = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = jumpInput.trim()
    if (!trimmed) return
    const n = Math.round(Number(trimmed))
    if (!Number.isFinite(n) || n < 1 || n > safeMax) {
      toast.warning(fT.elevatorInvalid(safeMax), 2600)
      return
    }
    setJumpInput('')
    onJumpFloor(n)
  }

  const handleMobileJump = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = mobileInput.trim()
    if (!trimmed) return
    const n = Math.round(Number(trimmed))
    if (!Number.isFinite(n) || n < 1 || n > safeMax) {
      toast.warning(fT.elevatorInvalid(safeMax), 2600)
      return
    }
    setMobileSheetOpen(false)
    setMobileInput('')
    onJumpFloor(n)
  }

  return (
    <>
      {/* Desktop Compact Horizontal Floor Scrubber & Direct Jumper (10+ floors only) */}
      <section className="fm-timeline-card" aria-label={fT.timelineTotal(safeMax)}>
        <div className="fm-timeline-head">
          <span className="fm-timeline-cur">
            #{activeFloor} <span className="fm-timeline-of">/ {safeMax}</span>
          </span>
          <span className="fm-timeline-date">{formatShortDate(activeAnchorDate)}</span>
        </div>

        <div
          ref={trackRef}
          className={`fm-timeline-htrack${draggingFloor !== null ? ' is-dragging' : ''}`}
          role="slider"
          aria-label={fT.timelineTotal(safeMax)}
          aria-orientation="horizontal"
          aria-valuemin={1}
          aria-valuemax={safeMax}
          aria-valuenow={activeFloor}
          tabIndex={0}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onKeyDown={e => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
              e.preventDefault()
              onJumpFloor(Math.min(safeMax, activeFloor + 1))
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
              e.preventDefault()
              onJumpFloor(Math.max(1, activeFloor - 1))
            } else if (e.key === 'Home') {
              e.preventDefault()
              onJumpFloor(1)
            } else if (e.key === 'End') {
              e.preventDefault()
              onJumpFloor(safeMax)
            }
          }}
        >
          <div className="fm-timeline-hrail" />
          <div className="fm-timeline-hfill" style={{ width: `${progressPct}%` }} />
          <div className="fm-timeline-hthumb" style={{ left: `${progressPct}%` }} />
        </div>

        <div className="fm-timeline-actions">
          <button
            type="button"
            className="fm-timeline-chip-btn"
            title={fT.timelineOp}
            aria-label={fT.timelineOp}
            onClick={() => onJumpFloor(1)}
          >
            <ArrowUpIcon size={10} />
            <span>#1</span>
          </button>
          <button
            type="button"
            className="fm-timeline-chip-btn"
            title={fT.timelineLatest}
            aria-label={fT.timelineLatest}
            onClick={() => onJumpFloor(safeMax)}
          >
            <ArrowDownIcon size={10} />
            <span>#{safeMax}</span>
          </button>
          <form className="fm-timeline-jump-form" onSubmit={handleDesktopJump}>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={safeMax}
              value={jumpInput}
              onChange={e => setJumpInput(e.target.value)}
              placeholder={`1–${safeMax}`}
              aria-label={fT.elevatorPlaceholder}
              className="fm-timeline-jump-input"
            />
            <button type="submit" className="auth-btn is-primary fm-timeline-jump-go">
              {fT.elevatorGo}
            </button>
          </form>
        </div>
      </section>

      {/* Mobile Floating Floor Pill (< 1024px, 10+ floors only) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="fm-mobile-elevator-wrap">
            {mobileSheetOpen && (
              <div className="fm-mobile-elevator-pop">
                <div className="fm-mobile-elev-row">
                  <button
                    type="button"
                    className="fm-mobile-elev-btn"
                    onClick={() => {
                      setMobileSheetOpen(false)
                      onJumpFloor(1)
                    }}
                  >
                    <ArrowUpIcon size={12} />
                    <span>#1</span>
                  </button>
                  <button
                    type="button"
                    className="fm-mobile-elev-btn"
                    onClick={() => {
                      setMobileSheetOpen(false)
                      onJumpFloor(safeMax)
                    }}
                  >
                    <ArrowDownIcon size={12} />
                    <span>#{safeMax}</span>
                  </button>
                </div>
                <form className="fm-mobile-elev-form" onSubmit={handleMobileJump}>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={safeMax}
                    value={mobileInput}
                    onChange={e => setMobileInput(e.target.value)}
                    placeholder={`1–${safeMax}`}
                    aria-label={fT.elevatorPlaceholder}
                    className="fm-elev-input"
                  />
                  <button type="submit" className="auth-btn is-primary fm-elev-go">
                    {fT.elevatorGo}
                  </button>
                </form>
              </div>
            )}
            <button
              type="button"
              className="fm-mobile-elevator-fab"
              aria-expanded={mobileSheetOpen}
              onClick={() => setMobileSheetOpen(v => !v)}
            >
              <ElevatorArrowsIcon size={12} />
              <span>
                #{activeFloor}/{safeMax}
              </span>
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}
