import { useEffect } from 'react'
import { CheckIcon } from './SwissIcons'

interface CopyFeedbackProps {
  text: string | null
  manualValue?: string
  closeLabel: string
  onClose: () => void
  className?: string
}

export function CopyFeedback({ text, manualValue, closeLabel, onClose, className = '' }: CopyFeedbackProps) {
  const isError = manualValue !== undefined

  useEffect(() => {
    if (!isError) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isError, onClose])

  if (!text) return null

  if (isError) {
    return (
      <div className={`copy-toast copy-toast-error ${className}`}>
        <p role="alert">{text}</p>
        <input
          aria-label={text}
          readOnly
          value={manualValue}
          onFocus={event => event.currentTarget.select()}
        />
        <button type="button" onClick={onClose}>{closeLabel}</button>
      </div>
    )
  }

  return (
    <p className={`copy-toast ${className}`} role="status" aria-live="polite">
      <span style={{ color: 'var(--accent)', display: 'inline-flex' }}>
        <CheckIcon size={13} strokeWidth={2.1} />
      </span>
      {text}
    </p>
  )
}
