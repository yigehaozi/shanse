import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import {
  THEME_SKINS,
  type ThemeMode,
  type ThemeSkin,
  type ThemeTransitionOrigin,
} from '../hooks/useTheme'
import type { Language } from '../utils/languages'
import { getThemeUiCopy } from '../utils/i18n-theme'
import { CheckIcon } from './SwissIcons'
import { ThemeIcon } from './ThemeIcon'
import './ThemeMenu.css'

const MODE_OPTIONS: readonly ThemeMode[] = ['auto', 'light', 'dark']

interface SwatchSpec {
  lightBg: string
  lightLine: string
  lightAccent: string
  darkBg: string
  darkLine: string
  darkAccent: string
  radius: string
}

export const SKIN_SWATCHES: Record<ThemeSkin, SwatchSpec> = {
  swiss: {
    lightBg: '#FCFCFA',
    lightLine: '#101010',
    lightAccent: '#FF4D00',
    darkBg: '#101010',
    darkLine: '#42423D',
    darkAccent: '#FF4D00',
    radius: '0px',
  },
  minimal: {
    lightBg: '#F8F9FB',
    lightLine: '#CBD2DF',
    lightAccent: '#3B5BDB',
    darkBg: '#0F1115',
    darkLine: '#384050',
    darkAccent: '#748FFC',
    radius: '5px',
  },
  paper: {
    lightBg: '#F6F1E7',
    lightLine: '#C7BBA6',
    lightAccent: '#2B6A56',
    darkBg: '#171411',
    darkLine: '#493F34',
    darkAccent: '#58B392',
    radius: '3px',
  },
}

function getClickOrigin(e: ReactMouseEvent<HTMLElement>): ThemeTransitionOrigin {
  const rect = e.currentTarget.getBoundingClientRect()
  return {
    x: Math.round(rect.left + rect.width / 2),
    y: Math.round(rect.top + rect.height / 2),
  }
}

export function SkinMiniSwatch({ skin }: { skin: ThemeSkin }) {
  const sw = SKIN_SWATCHES[skin]
  return (
    <span
      className={`sw-theme-swatch is-${skin}`}
      style={{ borderRadius: sw.radius }}
      aria-hidden="true"
    >
      <span
        className="sw-theme-swatch-half"
        style={{ background: sw.lightBg, borderRightColor: sw.lightLine }}
      >
        <i className="sw-theme-swatch-bar" style={{ background: sw.lightAccent }} />
        <i className="sw-theme-swatch-line" style={{ background: sw.lightLine }} />
      </span>
      <span className="sw-theme-swatch-half" style={{ background: sw.darkBg }}>
        <i className="sw-theme-swatch-bar" style={{ background: sw.darkAccent }} />
        <i className="sw-theme-swatch-line" style={{ background: sw.darkLine }} />
      </span>
    </span>
  )
}

export interface ThemePickerBodyProps {
  language: Language
  mode: ThemeMode
  skin: ThemeSkin
  onModeChange: (mode: ThemeMode, origin?: ThemeTransitionOrigin) => void
  onSkinChange: (skin: ThemeSkin, origin?: ThemeTransitionOrigin) => void
  layout?: 'popover' | 'drawer' | 'inline'
  onAfterSelect?: () => void
  showShortcutHint?: boolean
}

export function ThemePickerBody({
  language,
  mode,
  skin,
  onModeChange,
  onSkinChange,
  layout = 'popover',
  onAfterSelect,
  showShortcutHint = false,
}: ThemePickerBodyProps) {
  const copy = getThemeUiCopy(language)

  return (
    <div className={`sw-theme-body is-${layout}`}>
      <div className="sw-theme-section">
        <div className="sw-theme-sec-label">{copy.modeHeading}</div>
        <div className="sw-theme-mode-seg" role="radiogroup" aria-label={copy.modeHeading}>
          {MODE_OPTIONS.map(m => {
            const active = mode === m
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={active}
                className={`sw-theme-mode-btn${active ? ' is-active' : ''}`}
                onClick={e => {
                  onModeChange(m, getClickOrigin(e))
                }}
              >
                <ThemeIcon mode={m} size={13} />
                <span>{copy.modes[m]}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="sw-theme-section">
        <div className="sw-theme-sec-label">{copy.skinHeading}</div>
        <div className="sw-theme-skin-list" role="radiogroup" aria-label={copy.skinHeading}>
          {THEME_SKINS.map(s => {
            const active = skin === s
            const meta = copy.skins[s]
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={active}
                className={`sw-theme-skin-opt${active ? ' is-selected' : ''}`}
                onClick={e => {
                  onSkinChange(s, getClickOrigin(e))
                  onAfterSelect?.()
                }}
              >
                <SkinMiniSwatch skin={s} />
                <span className="sw-theme-skin-copy">
                  <strong className="sw-theme-skin-name">{meta.name}</strong>
                  <em className="sw-theme-skin-desc">{meta.desc}</em>
                </span>
                <span className="sw-theme-skin-mark" aria-hidden="true">
                  {active && <CheckIcon size={12} />}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {showShortcutHint && (
        <div className="sw-theme-foot">{copy.shortcutHint}</div>
      )}
    </div>
  )
}

interface ThemeMenuProps {
  language: Language
  mode: ThemeMode
  skin: ThemeSkin
  onModeChange: (mode: ThemeMode, origin?: ThemeTransitionOrigin) => void
  onSkinChange: (skin: ThemeSkin, origin?: ThemeTransitionOrigin) => void
  className?: string
  showShortcutHint?: boolean
}

export function ThemeMenu({
  language,
  mode,
  skin,
  onModeChange,
  onSkinChange,
  className = '',
  showShortcutHint = true,
}: ThemeMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const copy = getThemeUiCopy(language)

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && rootRef.current?.contains(target)) return
      setOpen(false)
    }

    const onDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onDocumentKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onDocumentKeyDown, true)
    }
  }, [open])

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      setOpen(true)
    }
  }

  const tipSummary = `${copy.panelTitle} · ${copy.skins[skin].shortName} (${copy.modes[mode]})`

  return (
    <div ref={rootRef} className={`sw-theme-control sw-theme-topbar${className ? ` ${className}` : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`ed-tool-btn ed-tool-icon sw-theme-trigger${open ? ' is-open' : ''}`}
        onClick={() => setOpen(v => !v)}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={copy.triggerAria}
        data-sw-tip={open ? undefined : tipSummary}
        data-sw-tip-pos="bottom"
      >
        <span className="sw-theme-trigger-ico">
          <ThemeIcon mode={mode} size={15} />
          <span className="sw-theme-accent-pip" aria-hidden="true" />
        </span>
      </button>

      {open && (
        <div
          id={menuId}
          className="sw-theme-menu"
          role="dialog"
          aria-label={copy.panelTitle}
        >
          <div className="sw-theme-head">
            <span className="sw-theme-head-title">
              <i aria-hidden="true" />
              {copy.panelTitle}
            </span>
            <span className="sw-theme-head-meta">
              {copy.skins[skin].shortName} · {copy.modes[mode]}
            </span>
          </div>
          <ThemePickerBody
            language={language}
            mode={mode}
            skin={skin}
            onModeChange={onModeChange}
            onSkinChange={onSkinChange}
            layout="popover"
            showShortcutHint={showShortcutHint}
          />
        </div>
      )}
    </div>
  )
}
