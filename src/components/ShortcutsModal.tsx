import { useEffect, useRef } from 'react'
import type { Language } from '../utils/constants'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { ArrowRightIcon, CloseIcon } from './SwissIcons'

interface ShortcutsModalProps {
  open: boolean
  language: Language
  onClose: () => void
}

interface ShortcutRow {
  keys: string[]
  label: string
}

export function ShortcutsModal({ open, language, onClose }: ShortcutsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const sc = UPGRADE_I18N[language].shortcuts
  const closeLabel = UPGRADE_I18N[language].cite.close

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  const generalRows: ShortcutRow[] = [
    { keys: ['⌘K', '/'], label: sc.items.search },
    { keys: ['?'], label: sc.items.help },
    { keys: ['T'], label: sc.items.theme },
    { keys: ['Esc'], label: sc.items.esc },
  ]

  const navRows: ShortcutRow[] = [
    { keys: ['G', 'H'], label: sc.items.goHome },
    { keys: ['G', 'N'], label: sc.items.goNotes },
    { keys: ['G', 'A'], label: sc.items.goArchive },
    { keys: ['G', 'S'], label: sc.items.goSeries },
    { keys: ['G', 'L'], label: sc.items.goLinks },
    { keys: ['G', 'G'], label: sc.items.goGuestbook },
    { keys: ['G', 'D'], label: sc.items.goDomains },
    { keys: ['G', 'O'], label: sc.items.goObservatory },
  ]

  const readingRows: ShortcutRow[] = [
    { keys: ['J', 'K'], label: sc.items.listMove },
    { keys: ['↵'], label: sc.items.listOpen },
    { keys: ['[', ']'], label: sc.items.prevNextPost },
    { keys: ['B'], label: sc.items.toggleBookmark },
  ]

  const renderGroup = (title: string, rows: ShortcutRow[], chord = false) => (
    <section className="sw-kbd-group">
      <h3 className="sw-kbd-group-title">{title}</h3>
      <ul className="sw-kbd-list">
        {rows.map(row => (
          <li key={row.label} className="sw-kbd-row">
            <span className="sw-kbd-label">{row.label}</span>
            <span className="sw-kbd-keys">
              {row.keys.map((k, idx) => (
                <span key={`${k}-${idx}`} className="sw-kbd-key-wrap">
                  {idx > 0 && (
                    <span className="sw-kbd-sep" aria-hidden="true">
                      {chord ? <ArrowRightIcon size={10} /> : '/'}
                    </span>
                  )}
                  <kbd className="sw-kbd-cap">{k}</kbd>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <dialog
      ref={dialogRef}
      className="ps-dialog sw-kbd-dialog"
      aria-labelledby="sw-kbd-heading"
      onCancel={e => {
        e.preventDefault()
        onClose()
      }}
      onClick={e => {
        if (e.target === dialogRef.current) onClose()
      }}
    >
      <div className="sw-kbd-shell">
        <header className="sw-kbd-head">
          <div className="sw-kbd-title-group">
            <h2 id="sw-kbd-heading">{sc.title}</h2>
          </div>
          <button
            type="button"
            className="ps-dialog-close"
            onClick={onClose}
            aria-label={closeLabel}
          >
            <CloseIcon size={14} />
          </button>
        </header>

        <p className="sw-kbd-hint">{sc.hint}</p>

        <div className="sw-kbd-body">
          {renderGroup(sc.groups.general, generalRows)}
          {renderGroup(sc.groups.reading, readingRows)}
          {renderGroup(sc.groups.navigation, navRows, true)}
        </div>
      </div>
    </dialog>
  )
}
