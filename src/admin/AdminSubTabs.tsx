import type { ReactNode } from 'react'

export interface AdminSubTabItem<T extends string = string> {
  id: T
  label: string
  badge?: number
  badgeTone?: 'accent' | 'muted'
  visible?: boolean
}

interface AdminSubTabsProps<T extends string = string> {
  items: Array<AdminSubTabItem<T>>
  active: T
  onChange: (id: T) => void
  ariaLabel?: string
  rightSlot?: ReactNode
}

/**
 * Unified Swiss Industrial secondary tab bar for multi-facet admin workspaces.
 * Enforces equal-height 36px controls, 0px sharp corners, and zero vertical wobble on narrow horizontal scroll.
 */
export function AdminSubTabs<T extends string = string>({
  items,
  active,
  onChange,
  ariaLabel = '子视图切换',
  rightSlot,
}: AdminSubTabsProps<T>) {
  const visible = items.filter(item => item.visible !== false)
  if (visible.length <= 1 && !rightSlot) return null

  return (
    <div className="ac-subtabs-bar">
      {visible.length > 1 ? (
        <div className="ac-subtabs-strip" role="tablist" aria-label={ariaLabel}>
          {visible.map(item => {
            const isActive = item.id === active
            const hasBadge = typeof item.badge === 'number' && item.badge > 0
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`ac-subtab-btn${isActive ? ' is-active' : ''}`}
                onClick={() => onChange(item.id)}
              >
                <span className="ac-subtab-label">{item.label}</span>
                {hasBadge && (
                  <span
                    className={`ac-subtab-badge${
                      item.badgeTone === 'muted' ? ' is-muted' : ' is-accent'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="ac-subtabs-spacer" />
      )}
      {rightSlot && <div className="ac-subtabs-right">{rightSlot}</div>}
    </div>
  )
}
