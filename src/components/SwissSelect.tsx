import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { CheckIcon, ChevronDownIcon } from './SwissIcons'
import './SwissSelect.css'

export interface SwissSelectOption {
  value: string
  label: string
  hint?: string
  disabled?: boolean
}

interface SwissSelectProps {
  value: string
  options: readonly SwissSelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  size?: 'sm' | 'md'
  className?: string
  style?: CSSProperties
  id?: string
  ariaLabel?: string
}

export function SwissSelect({
  value,
  options,
  onChange,
  placeholder = '—',
  disabled = false,
  size = 'md',
  className = '',
  style,
  id,
  ariaLabel,
}: SwissSelectProps) {
  const [open, setOpen] = useState(false)
  const [dropUp, setDropUp] = useState(false)
  const [menuStyle, setMenuStyle] = useState<CSSProperties | undefined>(undefined)
  const [activeIndex, setActiveIndex] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const listId = useId()

  const selectedIndex = options.findIndex(o => o.value === value)
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const menuEl = menuRef.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null
    if (menuEl && typeof menuEl.showPopover === 'function') {
      try {
        menuEl.showPopover()
      } catch {
        /* already open or unsupported */
      }
    }
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const vw = window.innerWidth
      const vh = window.innerHeight
      const isMobileDock = vw <= 767
      const bottomSafe = isMobileDock ? 68 : 8
      const topSafe = isMobileDock ? 60 : 8
      const edgePad = 8
      const estimatedMenuHeight = Math.min(280, options.length * 44 + 12)
      const spaceBelow = Math.max(0, vh - bottomSafe - rect.bottom)
      const spaceAbove = Math.max(0, rect.top - topSafe)
      const shouldFlip = spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow
      setDropUp(shouldFlip)
      const availHeight = shouldFlip ? spaceAbove - 6 : spaceBelow - 6
      const maxHeight = Math.max(120, Math.min(276, availHeight))
      const maxWidth = Math.max(rect.width, Math.min(420, vw - edgePad * 2))
      const measuredWidth = menuRef.current ? Math.ceil(menuRef.current.getBoundingClientRect().width) : 0
      const effectiveWidth = Math.min(maxWidth, Math.max(rect.width, measuredWidth || Math.min(180, maxWidth)))
      const nearRightEdge = vw - rect.right <= 24 && rect.left > vw * 0.45
      const overflowsRight = rect.left + effectiveWidth > vw - edgePad
      const alignRight = nearRightEdge || overflowsRight

      const horizStyle: CSSProperties = alignRight
        ? {
            left: 'auto',
            right: Math.max(
              edgePad,
              Math.min(vw - edgePad - Math.min(effectiveWidth, maxWidth), Math.round(vw - rect.right)),
            ),
          }
        : {
            left: Math.max(edgePad, Math.round(rect.left)),
            right: 'auto',
          }

      setMenuStyle(
        shouldFlip
          ? {
              position: 'fixed',
              ...horizStyle,
              top: 'auto',
              bottom: Math.max(bottomSafe, Math.round(vh - rect.top + 3)),
              minWidth: Math.ceil(rect.width),
              maxWidth,
              maxHeight,
            }
          : {
              position: 'fixed',
              ...horizStyle,
              top: Math.round(rect.bottom + 3),
              bottom: 'auto',
              minWidth: Math.ceil(rect.width),
              maxWidth,
              maxHeight,
            },
      )
    }
    updatePosition()
    const rafId = requestAnimationFrame(updatePosition)
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return
      updatePosition()
    }
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', onScroll, true)
      if (menuEl && typeof menuEl.hidePopover === 'function') {
        try {
          menuEl.hidePopover()
        } catch {
          /* already closed */
        }
      }
    }
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const startIdx = selectedIndex >= 0 ? selectedIndex : options.findIndex(o => !o.disabled)
    setActiveIndex(startIdx)
    const raf = requestAnimationFrame(() => {
      if (startIdx >= 0) optionRefs.current[startIdx]?.focus()
    })
    return () => cancelAnimationFrame(raf)
    // Only run initial focus on open toggle, not when parent passes a fresh options array identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const commit = (opt: SwissSelectOption) => {
    if (opt.disabled) return
    onChange(opt.value)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const moveFocus = (dir: 1 | -1) => {
    if (!options.length) return
    let next = activeIndex
    for (let step = 0; step < options.length; step++) {
      next = (next + dir + options.length) % options.length
      if (!options[next]?.disabled) {
        setActiveIndex(next)
        optionRefs.current[next]?.focus()
        return
      }
    }
  }

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setOpen(v => !v)
    }
  }

  const handleListKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      moveFocus(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      moveFocus(-1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      const idx = options.findIndex(o => !o.disabled)
      if (idx >= 0) {
        setActiveIndex(idx)
        optionRefs.current[idx]?.focus()
      }
    } else if (e.key === 'End') {
      e.preventDefault()
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i]?.disabled) {
          setActiveIndex(i)
          optionRefs.current[i]?.focus()
          break
        }
      }
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div
      ref={rootRef}
      className={`sw-select sw-select-${size}${open ? ' is-open' : ''}${dropUp ? ' is-drop-up' : ''}${className ? ` ${className}` : ''}`}
      style={style}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        className="sw-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen(v => !v)}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className={`sw-select-value${selected ? '' : ' is-placeholder'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDownIcon size={11} className="sw-select-chevron" strokeWidth={1.9} />
      </button>

      {open && (
        <div
          ref={menuRef}
          id={listId}
          popover="manual"
          role="listbox"
          className="sw-select-menu"
          style={menuStyle}
          onKeyDown={handleListKeyDown}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value
            return (
              <button
                key={`${opt.value}-${idx}`}
                ref={el => {
                  optionRefs.current[idx] = el
                }}
                type="button"
                role="option"
                disabled={opt.disabled}
                aria-selected={isSelected}
                className={`sw-select-opt${isSelected ? ' is-selected' : ''}`}
                onClick={() => commit(opt)}
                onMouseEnter={() => setActiveIndex(idx)}
              >
                <span className="sw-select-opt-main">
                  <span className="sw-select-opt-label">{opt.label}</span>
                  {opt.hint && <span className="sw-select-opt-hint">{opt.hint}</span>}
                </span>
                <span className="sw-select-opt-check" aria-hidden="true">
                  {isSelected ? <CheckIcon size={11} /> : null}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
