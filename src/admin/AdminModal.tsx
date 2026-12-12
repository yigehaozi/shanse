import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { CloseIcon } from '../components/SwissIcons'

interface AdminModalProps {
  open: boolean
  title: string
  onClose: () => void
  width?: string
  children: ReactNode
}

/**
 * Native <dialog> wrapper using showModal() for proper ::backdrop dimming,
 * Escape-key dismissal, backdrop-click close, and Swiss Industrial print-shadow framing.
 */
export function AdminModal({ open, title, onClose, width, children }: AdminModalProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    if (open && !dlg.open) dlg.showModal()
    else if (!open && dlg.open) dlg.close()
  }, [open])

  if (!open) return null

  return (
    <dialog
      ref={ref}
      className="ps-dialog ac-modal"
      style={width ? ({ '--ac-modal-w': width } as CSSProperties) : undefined}
      onCancel={e => {
        e.preventDefault()
        onClose()
      }}
      onClick={e => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="ac-modal-head">
        <h3>{title}</h3>
        <button type="button" className="ps-dialog-close" onClick={onClose} aria-label="Close">
          <CloseIcon size={14} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void | Promise<void>
  onClose: () => void
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = '确认',
  cancelLabel = '取消',
  danger = true,
  busy = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <AdminModal open={open} title={title} onClose={onClose} width="min(460px, 94vw)">
      <div className="ac-modal-body">
        <p style={{ margin: 0, lineHeight: 1.65, color: 'var(--ink-soft)' }}>{message}</p>
      </div>
      <div className="ac-modal-foot">
        <button type="button" className="ac-btn" disabled={busy} onClick={onClose}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`ac-btn ${danger ? 'ac-btn-danger' : 'ac-btn-primary'}`}
          disabled={busy}
          onClick={() => void onConfirm()}
        >
          {busy ? '…' : confirmLabel}
        </button>
      </div>
    </AdminModal>
  )
}

interface PromptDialogProps {
  open: boolean
  title: string
  label: string
  description?: string
  placeholder?: string
  inputType?: 'text' | 'password'
  minLength?: number
  initialValue?: string
  required?: boolean
  matchValue?: string
  danger?: boolean
  confirmLabel?: string
  cancelLabel?: string
  busy?: boolean
  onSubmit: (value: string) => void | Promise<void>
  onClose: () => void
}

export function PromptDialog({
  open,
  title,
  label,
  description,
  placeholder,
  inputType = 'text',
  minLength,
  initialValue = '',
  required = true,
  matchValue,
  danger = false,
  confirmLabel = '确认',
  cancelLabel = '取消',
  busy = false,
  onSubmit,
  onClose,
}: PromptDialogProps) {
  const [val, setVal] = useState(initialValue)

  useEffect(() => {
    if (open) setVal(initialValue)
  }, [open, initialValue])

  const matchFailed = Boolean(matchValue && val.trim().toLowerCase() !== matchValue.trim().toLowerCase())
  const submitDisabled =
    busy ||
    matchFailed ||
    (required && !val.trim()) ||
    Boolean(minLength && val.length < minLength)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (submitDisabled) return
    void onSubmit(val)
  }

  return (
    <AdminModal open={open} title={title} onClose={busy ? () => {} : onClose} width="min(460px, 94vw)">
      <form onSubmit={handleSubmit}>
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {description && (
            <p style={{ margin: 0, lineHeight: 1.65, color: 'var(--ink-soft)', fontSize: 13 }}>
              {description}
            </p>
          )}
          <div className="ac-field">
            <label>{label}</label>
            <input
              type={inputType}
              className="ac-input"
              required={required}
              autoFocus
              minLength={minLength}
              placeholder={placeholder}
              value={val}
              onChange={e => setVal(e.target.value)}
            />
          </div>
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" disabled={busy} onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            type="submit"
            className={`ac-btn ${danger ? 'ac-btn-danger' : 'ac-btn-primary'}`}
            disabled={submitDisabled}
          >
            {busy ? '…' : confirmLabel}
          </button>
        </div>
      </form>
    </AdminModal>
  )
}
