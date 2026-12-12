import { useEffect, useRef, useState } from 'react'
import type { Language } from '../utils/constants'
import { PAGES_I18N } from '../utils/i18n-pages'
import { Link } from '../router'
import { ShareIcon } from '../components/ShareIcon'
import { ArrowLeftIcon, ArrowUpIcon } from '../components/SwissIcons'
import { CommentIcon, HeartIcon } from './BlogIcons'
import type { ReadingFontSize, ReadingWidthMode } from './types'

interface FloatingRailProps {
  language: Language
  backTo: string
  backLabel: string
  shareLabel: string
  onShare: () => void
  readingWidth?: ReadingWidthMode
  onSelectWidth?: (mode: ReadingWidthMode) => void
  onCycleWidth?: () => void
  readingFont?: ReadingFontSize
  onCycleFont?: () => void
  like?: {
    liked: boolean
    count: number
    busy: boolean
    label: string
    likedLabel: string
    onToggle: () => void
  }
  comments?: {
    count: number
    label: string
  }
  bookmark?: {
    saved: boolean
    label: string
    savedLabel: string
    onToggle: () => void
  }
}

function BookmarkIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" className="sw-ico">
      <path d="M3.2 2h9.6v12L8 10.6 3.2 14V2Z" />
    </svg>
  )
}

function WidthModeIcon({ mode }: { mode: ReadingWidthMode }) {
  if (mode === 'full') {
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" className="sw-ico">
        <path d="M2.5 9.5h4v4M13.5 6.5h-4v-4M9.5 6.5l4-4M6.5 9.5l-4 4" />
      </svg>
    )
  }
  if (mode === 'focused') {
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" className="sw-ico">
        <path d="M3.6 2.4v11.2M12.4 2.4v11.2M6.4 5.8h3.2M6.4 8h3.2M6.4 10.2h3.2" />
      </svg>
    )
  }
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" className="sw-ico">
      <path d="M2.2 8h11.6M4.8 5.2 2 8l2.8 2.8M11.2 5.2 14 8l-2.8 2.8" />
    </svg>
  )
}

const WIDTH_CODE: Record<ReadingWidthMode, string> = {
  focused: '980',
  default: '1240',
  wide: '1440',
  full: 'MAX',
}

const FONT_CODE: Record<ReadingFontSize, string> = {
  sm: 'A-',
  md: 'A',
  lg: 'A+',
}

export function FloatingRail({
  language,
  backTo,
  backLabel,
  shareLabel,
  onShare,
  readingWidth = 'default',
  onSelectWidth,
  onCycleWidth,
  readingFont = 'md',
  onCycleFont,
  like,
  comments,
  bookmark,
}: FloatingRailProps) {
  const r = PAGES_I18N[language].reading
  const [progress, setProgress] = useState(0)
  const [scrollable, setScrollable] = useState(false)
  const [showTop, setShowTop] = useState(false)
  const [widthMenuOpen, setWidthMenuOpen] = useState(false)
  const widthWrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight
      const canScroll = maxScroll > 40
      setScrollable(canScroll)
      const ratio = canScroll ? Math.max(0, Math.min(1, window.scrollY / maxScroll)) : 0
      setProgress(Math.round(ratio * 100))
      setShowTop(window.scrollY > 420)
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update)
    }
    update()
    const timer = window.setTimeout(update, 300)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.clearTimeout(timer)
      if (raf) window.cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [readingWidth, readingFont])

  useEffect(() => {
    if (!widthMenuOpen) return
    const onDown = (e: PointerEvent) => {
      if (!widthWrapRef.current?.contains(e.target as Node)) setWidthMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWidthMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [widthMenuOpen])

  const widthOptions: Array<{ value: ReadingWidthMode; label: string; spec: string }> = [
    { value: 'focused', label: r.widthFocused, spec: '980px' },
    { value: 'default', label: r.widthDefault, spec: '1240px' },
    { value: 'wide', label: r.widthWide, spec: '1440px' },
    { value: 'full', label: r.widthFull, spec: '100%' },
  ]
  const widthNameMap: Record<ReadingWidthMode, string> = {
    focused: r.widthFocused,
    default: r.widthDefault,
    wide: r.widthWide,
    full: r.widthFull,
  }
  const fontNameMap: Record<ReadingFontSize, string> = {
    sm: r.fontSm,
    md: r.fontMd,
    lg: r.fontLg,
  }

  const hasWidthControl = Boolean(onSelectWidth || onCycleWidth)
  const showRightRail = scrollable || hasWidthControl || Boolean(onCycleFont)

  return (
    <>
      <nav className="bl-rail bl-rail-left" data-width={readingWidth} aria-label={backLabel}>
        <Link className="bl-rail-btn" to={backTo} aria-label={backLabel} data-label={backLabel}>
          <ArrowLeftIcon />
        </Link>

        {(like || comments) && <span className="bl-rail-gap" aria-hidden="true" />}

        {like && (
          <button
            type="button"
            className={`bl-rail-btn${like.liked ? ' is-on' : ''}`}
            disabled={like.busy}
            aria-pressed={like.liked}
            aria-label={`${like.liked ? like.likedLabel : like.label} · ${like.count}`}
            data-label={like.liked ? like.likedLabel : like.label}
            onClick={like.onToggle}
          >
            <HeartIcon size={15} filled={like.liked} />
            <span className="bl-rail-count">{like.count}</span>
          </button>
        )}

        {comments && (
          <a
            className="bl-rail-btn"
            href="#comments"
            aria-label={`${comments.label} · ${comments.count}`}
            data-label={comments.label}
            onClick={e => {
              e.preventDefault()
              document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
          >
            <CommentIcon size={15} />
            <span className="bl-rail-count">{comments.count}</span>
          </a>
        )}

        {bookmark && (
          <button
            type="button"
            className={`bl-rail-btn${bookmark.saved ? ' is-on' : ''}`}
            aria-pressed={bookmark.saved}
            aria-label={bookmark.saved ? bookmark.savedLabel : bookmark.label}
            data-label={bookmark.saved ? bookmark.savedLabel : bookmark.label}
            onClick={bookmark.onToggle}
          >
            <BookmarkIcon filled={bookmark.saved} />
          </button>
        )}

        <button type="button" className="bl-rail-btn" aria-label={shareLabel} data-label={shareLabel} onClick={onShare}>
          <ShareIcon size={14} />
        </button>
      </nav>

      {showRightRail && (
        <div className="bl-rail bl-rail-right" data-width={readingWidth}>
          {hasWidthControl && (
            <div ref={widthWrapRef} className="bl-rail-pop-wrap">
              <button
                type="button"
                className={`bl-rail-btn${readingWidth !== 'default' || widthMenuOpen ? ' is-accent-border' : ''}${widthMenuOpen ? ' is-open' : ''}`}
                aria-haspopup={onSelectWidth ? 'menu' : undefined}
                aria-expanded={onSelectWidth ? widthMenuOpen : undefined}
                aria-label={`${r.widthLabel}: ${widthNameMap[readingWidth]}`}
                data-label={widthMenuOpen ? undefined : `${r.widthLabel} · ${widthNameMap[readingWidth]}`}
                onClick={() => {
                  if (onSelectWidth) setWidthMenuOpen(v => !v)
                  else onCycleWidth?.()
                }}
              >
                <WidthModeIcon mode={readingWidth} />
                <span className="bl-rail-count">{WIDTH_CODE[readingWidth]}</span>
              </button>

              {onSelectWidth && widthMenuOpen && (
                <div className="bl-rail-popover" role="menu" aria-label={r.widthLabel}>
                  <div className="bl-rail-pop-head">{r.widthLabel}</div>
                  {widthOptions.map(opt => {
                    const active = opt.value === readingWidth
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={`bl-rail-pop-opt${active ? ' is-selected' : ''}`}
                        onClick={() => {
                          onSelectWidth(opt.value)
                          setWidthMenuOpen(false)
                        }}
                      >
                        <span>{opt.label}</span>
                        <span className="bl-rail-pop-spec">{opt.spec}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {onCycleFont && (
            <button
              type="button"
              className={`bl-rail-btn${readingFont !== 'md' ? ' is-accent-border' : ''}`}
              aria-label={`${r.fontLabel}: ${fontNameMap[readingFont]}`}
              data-label={`${r.fontLabel} · ${fontNameMap[readingFont]}`}
              onClick={onCycleFont}
            >
              <span className="bl-rail-font-glyph">{FONT_CODE[readingFont]}</span>
            </button>
          )}

          {scrollable && (hasWidthControl || onCycleFont) && <span className="bl-rail-gap" aria-hidden="true" />}

          {scrollable && (
            <>
              <div
                className="bl-rail-progress"
                role="progressbar"
                aria-label={r.progressLabel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <span className="bl-rail-progress-num">{String(progress).padStart(2, '0')}</span>
                <span className="bl-rail-progress-unit">%</span>
                <i className="bl-rail-progress-bar" style={{ transform: `scaleY(${progress / 100})` }} aria-hidden="true" />
              </div>
              <button
                type="button"
                className={`bl-rail-btn bl-rail-top${showTop ? ' is-visible' : ''}`}
                aria-label={r.backToTop}
                data-label={r.backToTop}
                tabIndex={showTop ? 0 : -1}
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              >
                <ArrowUpIcon />
              </button>
            </>
          )}
        </div>
      )}
    </>
  )
}
