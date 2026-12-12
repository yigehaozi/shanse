import { useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { BannerFrameIcon, CloseIcon, ImageFrameIcon, UploadIcon } from './SwissIcons'

interface SwissFileUploadProps {
  id?: string
  value?: string
  fallbackPreview?: ReactNode
  uploading?: boolean
  disabled?: boolean
  aspect?: 'square' | 'banner'
  accept?: string
  uploadLabel: string
  replaceLabel?: string
  uploadingLabel: string
  hint?: string
  onFileSelect: (file: File) => void | Promise<void>
  onClear?: () => void
}

export function SwissFileUpload({
  id,
  value = '',
  fallbackPreview,
  uploading = false,
  disabled = false,
  aspect = 'square',
  accept = 'image/png,image/jpeg,image/webp,image/gif,image/avif',
  uploadLabel,
  replaceLabel,
  uploadingLabel,
  hint,
  onFileSelect,
  onClear,
}: SwissFileUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [failedUrl, setFailedUrl] = useState('')
  const [dragging, setDragging] = useState(false)
  const showPreview = Boolean(value && failedUrl !== value)
  const isDisabled = disabled || uploading

  const triggerPick = () => {
    if (isDisabled) return
    inputRef.current?.click()
  }

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    void onFileSelect(file)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (isDisabled) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      triggerPick()
    }
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (isDisabled) return
    e.preventDefault()
    if (!dragging) setDragging(true)
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    setDragging(false)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    if (isDisabled) return
    const file = e.dataTransfer?.files?.[0]
    if (file) void onFileSelect(file)
  }

  return (
    <div
      role="button"
      tabIndex={isDisabled ? -1 : 0}
      aria-disabled={isDisabled}
      className={`sw-upload-box${showPreview ? ' has-file' : ''}${dragging ? ' is-dragging' : ''}${isDisabled ? ' is-disabled' : ''}`}
      onClick={triggerPick}
      onKeyDown={handleKeyDown}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        disabled={isDisabled}
        onChange={handleChange}
        className="sw-upload-hidden"
        tabIndex={-1}
      />
      {showPreview ? (
        <div className={`sw-upload-preview is-${aspect}`}>
          <img src={value} alt="" onError={() => setFailedUrl(value)} />
        </div>
      ) : fallbackPreview ? (
        <div className={`sw-upload-preview is-${aspect} is-fallback`} aria-hidden="true">
          {fallbackPreview}
        </div>
      ) : (
        <div className={`sw-upload-placeholder is-${aspect}`} aria-hidden="true">
          {aspect === 'banner' ? <BannerFrameIcon size={22} /> : <ImageFrameIcon size={18} />}
        </div>
      )}
      <div className="sw-upload-meta">
        <span className="sw-upload-title">
          <UploadIcon size={13} />
          <span>{uploading ? uploadingLabel : showPreview ? (replaceLabel || uploadLabel) : uploadLabel}</span>
        </span>
        {hint && <span className="sw-upload-spec">{hint}</span>}
      </div>
      {showPreview && onClear && (
        <button
          type="button"
          className="sw-upload-clear"
          disabled={isDisabled}
          onClick={(e) => {
            e.stopPropagation()
            onClear()
          }}
          aria-label="Remove"
        >
          <CloseIcon size={11} />
        </button>
      )}
    </div>
  )
}
