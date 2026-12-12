import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import {
  LANGUAGE_LIST,
  LANGUAGE_META,
  TRANSLATIONS,
  type Language,
  type LanguagePreference,
} from '../utils/constants'
import { CheckIcon, ChevronDownIcon, GlobeGridIcon, StatusDotIcon } from './SwissIcons'
import './LanguageMenu.css'

interface LanguageMenuProps {
  language: Language
  isAuto: boolean
  detectedLanguage: Language
  onSelect: (value: LanguagePreference) => void
  variant?: 'topbar' | 'floating'
}

const OPTION_VALUES: readonly LanguagePreference[] = [
  'auto',
  ...LANGUAGE_LIST.map(item => item.code),
]

export function LanguageMenu({
  language,
  isAuto,
  detectedLanguage,
  onSelect,
  variant = 'topbar',
}: LanguageMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const menuId = useId()

  const t = TRANSLATIONS[language]
  const currentMeta = LANGUAGE_META[language]
  const detectedMeta = LANGUAGE_META[detectedLanguage]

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

  useEffect(() => {
    if (!open) return
    const activeIndex = isAuto
      ? 0
      : Math.max(0, OPTION_VALUES.indexOf(language))
    const raf = window.requestAnimationFrame(() => {
      optionRefs.current[activeIndex]?.focus()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [open, isAuto, language])

  const choose = (value: LanguagePreference) => {
    onSelect(value)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      setOpen(true)
    }
  }

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const total = OPTION_VALUES.length
    const currentIndex = optionRefs.current.findIndex(el => el === document.activeElement)

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      event.stopPropagation()
      const next = currentIndex < 0 ? 0 : (currentIndex + 1) % total
      optionRefs.current[next]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      const prev = currentIndex < 0 ? total - 1 : (currentIndex - 1 + total) % total
      optionRefs.current[prev]?.focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      event.stopPropagation()
      optionRefs.current[0]?.focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      event.stopPropagation()
      optionRefs.current[total - 1]?.focus()
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div
      ref={rootRef}
      className={`sw-lang-control sw-lang-${variant}${open ? ' is-open' : ''}`}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`ed-tool-btn sw-lang-trigger${open ? ' is-open' : ''}`}
        onClick={() => setOpen(prev => !prev)}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${t.languageMenu.selectAria}: ${currentMeta.nativeName}`}
        title={`${t.languageMenu.title}: ${currentMeta.nativeName}`}
        data-lang-trigger="true"
      >
        <GlobeGridIcon size={14} className="sw-lang-globe" />
        <span className="sw-lang-code">{currentMeta.shortLabel}</span>
        <ChevronDownIcon size={10} className="sw-lang-chevron" />
      </button>

      {open && (
        <div
          id={menuId}
          className="sw-lang-menu"
          role="listbox"
          aria-label={t.languageMenu.selectAria}
          onKeyDown={handleMenuKeyDown}
        >
          <div className="sw-lang-head">
            <span className="sw-lang-head-title">
              <i aria-hidden="true" />
              {t.languageMenu.title}
            </span>
            <span className={`sw-lang-head-meta${isAuto ? ' is-auto' : ''}`}>
              {isAuto ? t.languageMenu.autoBadge : String(LANGUAGE_LIST.length).padStart(2, '0')}
            </span>
          </div>

          <div className="sw-lang-list">
            <button
              ref={el => {
                optionRefs.current[0] = el
              }}
              type="button"
              role="option"
              aria-selected={isAuto}
              data-lang="auto"
              className={`sw-lang-option sw-lang-option-auto${isAuto ? ' is-selected' : ''}`}
              onClick={() => choose('auto')}
            >
              <span className="sw-lang-opt-code">{t.languageMenu.autoBadge}</span>
              <span className="sw-lang-opt-name">
                {t.languageMenu.auto}
                <em> · {detectedMeta.nativeName}</em>
              </span>
              <span className="sw-lang-opt-mark" aria-hidden="true">
                {isAuto ? <CheckIcon size={11} /> : null}
              </span>
            </button>

            {LANGUAGE_LIST.map((item, idx) => {
              const isSelected = !isAuto && language === item.code
              const isDetectedActive = isAuto && language === item.code
              return (
                <button
                  key={item.code}
                  ref={el => {
                    optionRefs.current[idx + 1] = el
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-lang={item.code}
                  lang={item.bcp47}
                  className={`sw-lang-option${isSelected ? ' is-selected' : ''}${isDetectedActive ? ' is-detected' : ''}`}
                  onClick={() => choose(item.code)}
                >
                  <span className="sw-lang-opt-code">{item.shortLabel}</span>
                  <span className="sw-lang-opt-name">{item.nativeName}</span>
                  <span className="sw-lang-opt-mark" aria-hidden="true">
                    {isSelected ? <CheckIcon size={11} /> : isDetectedActive ? <StatusDotIcon size={8} /> : null}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
