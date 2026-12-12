import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDownIcon, EllipsisIcon } from './SwissIcons'

export interface SwissActionMenuItem {
  key: string
  label: string
  danger?: boolean
  accent?: boolean
  dividerBefore?: boolean
  disabled?: boolean
  onSelect: () => void
}

interface SwissActionMenuProps {
  items: SwissActionMenuItem[]
  ariaLabel?: string
  buttonLabel?: string
  compact?: boolean
}

export function SwissActionMenu({
  items,
  ariaLabel = 'More actions',
  buttonLabel,
  compact = false,
}: SwissActionMenuProps) {
  const [open, setOpen] = useState(false)
  const [menuStyle, setMenuStyle] = useState<CSSProperties | undefined>(undefined)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const menuId = useId()

  const visibleItems = items.filter(Boolean)

  useEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const menuW = 184
      const estH = visibleItems.length * 38 + 16
      const spaceBelow = window.innerHeight - rect.bottom - 12
      const flipUp = spaceBelow < estH && rect.top > estH + 12
      const left = Math.max(8, Math.min(rect.right - menuW, window.innerWidth - menuW - 8))
      setMenuStyle(
        flipUp
          ? {
              position: 'fixed',
              left,
              bottom: window.innerHeight - rect.top + 4,
              minWidth: menuW,
            }
          : {
              position: 'fixed',
              left,
              top: rect.bottom + 4,
              minWidth: menuW,
            },
      )
    }
    updatePosition()

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, visibleItems.length])

  if (visibleItems.length === 0) return null

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`sw-menu-trigger${compact ? ' is-compact' : ''}${open ? ' is-open' : ''}`}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
      >
        {buttonLabel ? (
          <>
            <span>{buttonLabel}</span>
            <ChevronDownIcon size={10} />
          </>
        ) : (
          <EllipsisIcon size={14} />
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            className="sw-menu-popover"
            style={menuStyle}
            onClick={(e) => e.stopPropagation()}
          >
            {visibleItems.map((item) => (
              <div key={item.key}>
                {item.dividerBefore && <div className="sw-menu-divider" role="separator" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  className={`sw-menu-item${item.danger ? ' is-danger' : ''}${item.accent ? ' is-accent' : ''}`}
                  onClick={() => {
                    setOpen(false)
                    item.onSelect()
                  }}
                >
                  {item.label}
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
