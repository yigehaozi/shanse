import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CloseIcon } from './SwissIcons'

/**
 * Shared Swiss Industrial native <dialog> shell for frontend modals.
 * Uses showModal() for proper backdrop dimming, Escape-key close,
 * backdrop click dismissal, 0px sharp geometry, and 100dvh mobile safety.
 */
export function SwissDialog({
  open,
  title,
  onClose,
  className = '',
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement | null>(null)

  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    if (open && !dlg.open) {
      try {
        dlg.showModal()
      } catch {
        /* ignore */
      }
    } else if (!open && dlg.open) {
      dlg.close()
    }
  }, [open])

  if (!open) return null

  return (
    <dialog
      ref={ref}
      className={`auth-dialog sw-modal${className ? ` ${className}` : ''}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="auth-dialog-head">
        <div className="sw-modal-head-text">
          <h2 className="auth-dialog-title">{title}</h2>
        </div>
        <button
          type="button"
          className="auth-dialog-close"
          onClick={onClose}
          aria-label="Close"
        >
          <CloseIcon size={13} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export interface SwissConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void | Promise<void>
  onClose: () => void
}

export function SwissConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = true,
  busy = false,
  onConfirm,
  onClose,
}: SwissConfirmDialogProps) {
  return (
    <SwissDialog open={open} title={title} onClose={busy ? () => {} : onClose}>
      <div className="auth-dialog-body">
        <p className="sw-modal-message">{message}</p>
        <div className="auth-actions sw-modal-actions">
          <button type="button" className="auth-btn" disabled={busy} onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`auth-btn ${danger ? 'is-danger-solid' : 'is-primary'}`}
            disabled={busy}
            onClick={() => void onConfirm()}
          >
            {busy ? '…' : confirmLabel}
          </button>
        </div>
      </div>
    </SwissDialog>
  )
}

export interface SwissPromptDialogProps {
  open: boolean
  title: string
  label: string
  description?: string
  placeholder?: string
  initialValue?: string
  required?: boolean
  multiline?: boolean
  maxLength?: number
  confirmLabel: string
  cancelLabel: string
  danger?: boolean
  busy?: boolean
  onSubmit: (value: string) => void | Promise<void>
  onClose: () => void
}

export function SwissPromptDialog({
  open,
  title,
  label,
  description,
  placeholder,
  initialValue = '',
  required = false,
  multiline = false,
  maxLength = 500,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  onSubmit,
  onClose,
}: SwissPromptDialogProps) {
  const [val, setVal] = useState(initialValue)

  useEffect(() => {
    if (open) setVal(initialValue)
  }, [open, initialValue])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (required && !val.trim()) return
    void onSubmit(val.trim())
  }

  return (
    <SwissDialog open={open} title={title} onClose={busy ? () => {} : onClose}>
      <form className="auth-dialog-body" onSubmit={handleSubmit}>
        {description && <p className="sw-modal-message">{description}</p>}
        <div className="auth-field">
          <label className="auth-label">{label}</label>
          {multiline ? (
            <textarea
              className="auth-textarea"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder={placeholder}
              required={required}
              maxLength={maxLength}
              autoFocus
            />
          ) : (
            <input
              type="text"
              className="auth-input"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder={placeholder}
              required={required}
              maxLength={maxLength}
              autoFocus
            />
          )}
        </div>
        <div className="auth-actions sw-modal-actions">
          <button type="button" className="auth-btn" disabled={busy} onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            type="submit"
            className={`auth-btn ${danger ? 'is-danger-solid' : 'is-primary'}`}
            disabled={busy || (required && !val.trim())}
          >
            {busy ? '…' : confirmLabel}
          </button>
        </div>
      </form>
    </SwissDialog>
  )
}
