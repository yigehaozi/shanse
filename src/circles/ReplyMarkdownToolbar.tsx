import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MutableRefObject,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import {
  FormatBoldIcon,
  FormatBulletListIcon,
  FormatCodeBlockIcon,
  FormatCodeIcon,
  FormatDividerIcon,
  FormatHeadingIcon,
  FormatItalicIcon,
  FormatOrderedListIcon,
  FormatStrikeIcon,
  FormatTableIcon,
  LinkChainIcon,
  QuoteMarksIcon,
  TaskCheckIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import type { Language } from '../utils/languages'
import {
  applyBlockLineFormat,
  applyCodeBlock,
  applyDividerInsert,
  applyInlineFormat,
  applyLinkInsert,
  applyTableInsert,
  commitTextareaEdit,
  normalizeReplyLinkUrl,
  tryContinueListOnEnter,
  type BlockLineFormatKind,
  type InlineFormatKind,
  type TextEditResult,
} from './replyMarkdownUtils'
import { getReplyToolbarCopy } from './replyToolbarI18n'

interface ReplyMarkdownToolbarProps {
  textareaRef: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange: (next: string) => void
  language: Language
  isPreview?: boolean
  onSwitchToWrite?: () => void
  onAfterEdit?: (nextValue: string, caret: number) => void
  compact?: boolean
  linkPopoverTriggerRef?: MutableRefObject<(() => void) | null>
}

interface CodeLangOption {
  value: string
  label: string
}

const CODE_LANG_PRESETS: CodeLangOption[] = [
  { value: '', label: '__PLAIN__' },
  { value: 'ts', label: 'TypeScript' },
  { value: 'js', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'bash', label: 'Bash' },
  { value: 'json', label: 'JSON' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'sql', label: 'SQL' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'yaml', label: 'YAML' },
]

export interface ReplyShortcutOptions {
  value: string
  language: Language
  onChange: (next: string) => void
  onAfterEdit?: (nextValue: string, caret: number) => void
  onOpenLink?: () => void
  onSubmit?: () => void
}

/**
 * Tracks textareas where a handled `keydown('Enter')` already committed a Markdown list edit,
 * so any follow-up native `beforeinput(insertLineBreak)` / `keypress(Enter)` event (e.g. WebView,
 * mobile soft keyboards, or synthetic CDP char events) is cleanly swallowed without appending a
 * duplicate newline.
 */
const pendingEnterSwallowUntil = new WeakMap<HTMLTextAreaElement, number>()

export function markEnterSwallowed(ta: HTMLTextAreaElement): void {
  pendingEnterSwallowUntil.set(ta, performance.now() + 80)
}

export function clearEnterSwallow(ta: HTMLTextAreaElement): void {
  pendingEnterSwallowUntil.delete(ta)
}

export function isEnterSwallowActive(ta: HTMLTextAreaElement, consume = false): boolean {
  const until = pendingEnterSwallowUntil.get(ta)
  if (until !== undefined && performance.now() <= until) {
    if (consume) pendingEnterSwallowUntil.delete(ta)
    return true
  }
  return false
}

/**
 * Keyboard shortcuts & smart list Enter continuation for forum reply textareas.
 * Safely skips IME composition and yields to @mention navigation when called after it.
 */
export function handleReplyMarkdownShortcut(
  e: ReactKeyboardEvent<HTMLTextAreaElement>,
  opts: ReplyShortcutOptions,
): boolean {
  if (e.nativeEvent.isComposing) return false
  const ta = e.currentTarget
  clearEnterSwallow(ta)
  const curValue = ta.value ?? opts.value
  const selStart = ta.selectionStart ?? curValue.length
  const selEnd = ta.selectionEnd ?? curValue.length
  const t = getReplyToolbarCopy(opts.language)

  const mod = e.metaKey || e.ctrlKey
  if (mod && !e.altKey) {
    const key = e.key.toLowerCase()
    if (e.key === 'Enter' && !e.shiftKey) {
      if (opts.onSubmit) {
        e.preventDefault()
        markEnterSwallowed(ta)
        opts.onSubmit()
        return true
      }
      return false
    }
    if (!e.shiftKey && key === 'b') {
      e.preventDefault()
      const res = applyInlineFormat(curValue, selStart, selEnd, 'bold', t.sampleBold)
      commitTextareaEdit(ta, res, opts.onChange, opts.onAfterEdit)
      return true
    }
    if (!e.shiftKey && key === 'i') {
      e.preventDefault()
      const res = applyInlineFormat(curValue, selStart, selEnd, 'italic', t.sampleItalic)
      commitTextareaEdit(ta, res, opts.onChange, opts.onAfterEdit)
      return true
    }
    if (!e.shiftKey && key === 'e') {
      e.preventDefault()
      const res = applyInlineFormat(curValue, selStart, selEnd, 'code', t.sampleInlineCode)
      commitTextareaEdit(ta, res, opts.onChange, opts.onAfterEdit)
      return true
    }
    if (e.shiftKey && key === 'x') {
      e.preventDefault()
      const res = applyInlineFormat(curValue, selStart, selEnd, 'strike', t.sampleStrike)
      commitTextareaEdit(ta, res, opts.onChange, opts.onAfterEdit)
      return true
    }
    if (!e.shiftKey && key === 'k' && opts.onOpenLink) {
      e.preventDefault()
      opts.onOpenLink()
      return true
    }
  }

  // Plain Enter inside a Markdown list auto-continues (or exits empty list line)
  if (!mod && !e.shiftKey && !e.altKey && e.key === 'Enter') {
    const res = tryContinueListOnEnter(curValue, selStart, selEnd)
    if (res) {
      e.preventDefault()
      markEnterSwallowed(ta)
      commitTextareaEdit(ta, res, opts.onChange, opts.onAfterEdit)
      return true
    }
  }

  return false
}

type PopoverKind = null | 'link' | 'code'

export function ReplyMarkdownToolbar({
  textareaRef,
  value,
  onChange,
  language,
  isPreview = false,
  onSwitchToWrite,
  onAfterEdit,
  compact = false,
  linkPopoverTriggerRef,
}: ReplyMarkdownToolbarProps) {
  const t = getReplyToolbarCopy(language)
  const [openPop, setOpenPop] = useState<PopoverKind>(null)
  const [popPos, setPopPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 })
  const [linkUrl, setLinkUrl] = useState('')
  const [linkLabel, setLinkLabel] = useState('')

  const linkBtnRef = useRef<HTMLButtonElement | null>(null)
  const codeBtnRef = useRef<HTMLButtonElement | null>(null)
  const layerRef = useRef<HTMLDivElement | null>(null)
  const linkUrlInputRef = useRef<HTMLInputElement | null>(null)
  const linkLabelInputRef = useRef<HTMLInputElement | null>(null)
  const savedSelRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 })
  const valueRef = useRef(value)
  valueRef.current = value

  const captureSelection = useCallback(() => {
    const ta = textareaRef.current
    const cur = valueRef.current
    if (ta && !isPreview) {
      return {
        start: ta.selectionStart ?? cur.length,
        end: ta.selectionEnd ?? cur.length,
      }
    }
    return { start: cur.length, end: cur.length }
  }, [textareaRef, isPreview])

  const runDirectEdit = useCallback(
    (build: (cur: string, start: number, end: number) => TextEditResult) => {
      setOpenPop(null)
      const cur = valueRef.current
      if (isPreview && onSwitchToWrite) {
        onSwitchToWrite()
        const res = build(cur, cur.length, cur.length)
        onChange(res.nextValue)
        onAfterEdit?.(res.nextValue, res.selectionEnd)
        requestAnimationFrame(() => {
          const ta = textareaRef.current
          if (!ta) return
          ta.focus({ preventScroll: true })
          try {
            ta.setSelectionRange(res.selectionStart, res.selectionEnd)
          } catch {
            /* ignore */
          }
        })
        return
      }
      const ta = textareaRef.current
      const start = ta ? (ta.selectionStart ?? cur.length) : cur.length
      const end = ta ? (ta.selectionEnd ?? cur.length) : cur.length
      const res = build(cur, start, end)
      commitTextareaEdit(ta, res, onChange, onAfterEdit)
    },
    [isPreview, onSwitchToWrite, onChange, onAfterEdit, textareaRef],
  )

  const handleInline = (kind: InlineFormatKind, placeholder: string) => {
    runDirectEdit((cur, start, end) => applyInlineFormat(cur, start, end, kind, placeholder))
  }

  const handleBlock = (kind: BlockLineFormatKind, placeholder: string) => {
    runDirectEdit((cur, start, end) => applyBlockLineFormat(cur, start, end, kind, placeholder))
  }

  const handleTable = () => {
    runDirectEdit((cur, start, end) =>
      applyTableInsert(cur, start, end, t.sampleTableCols, t.sampleTableCell),
    )
  }

  const handleDivider = () => {
    runDirectEdit((cur, start, end) => applyDividerInsert(cur, start, end))
  }

  const computePopoverPos = useCallback((kind: Exclude<PopoverKind, null>) => {
    const anchor = kind === 'link' ? linkBtnRef.current : codeBtnRef.current
    if (!anchor) return { top: 8, left: 8 }
    const rect = anchor.getBoundingClientRect()
    const popW = kind === 'link' ? Math.min(310, window.innerWidth - 20) : Math.min(280, window.innerWidth - 20)
    const estH = layerRef.current?.offsetHeight || (kind === 'link' ? 172 : 168)
    const idealLeft = Math.round(rect.left)
    const left = Math.max(10, Math.min(idealLeft, window.innerWidth - popW - 10))
    const spaceBelow = window.innerHeight - rect.bottom - 10
    const top =
      spaceBelow >= estH || spaceBelow >= rect.top - 10
        ? Math.min(Math.round(rect.bottom + 6), window.innerHeight - estH - 10)
        : Math.max(10, Math.round(rect.top - estH - 6))
    return { top: Math.max(10, top), left }
  }, [])

  const openLinkPopover = useCallback(() => {
    if (isPreview && onSwitchToWrite) onSwitchToWrite()
    const sel = captureSelection()
    savedSelRef.current = sel
    const selected = valueRef.current.slice(sel.start, sel.end).trim()
    const looksLikeUrl = /^(?:https?:\/\/|mailto:|\/(?!\/))/i.test(selected)
    setLinkUrl(looksLikeUrl ? selected : '')
    setLinkLabel(looksLikeUrl ? '' : selected)
    setPopPos(computePopoverPos('link'))
    setOpenPop('link')
    requestAnimationFrame(() => {
      if (looksLikeUrl) linkLabelInputRef.current?.focus()
      else linkUrlInputRef.current?.focus()
    })
  }, [isPreview, onSwitchToWrite, captureSelection, computePopoverPos])

  useEffect(() => {
    if (!linkPopoverTriggerRef) return
    linkPopoverTriggerRef.current = openLinkPopover
    return () => {
      linkPopoverTriggerRef.current = null
    }
  }, [linkPopoverTriggerRef, openLinkPopover])

  // Prevent duplicate trailing newline when WebView / synthetic CDP / soft keyboards
  // emit `keypress` or `beforeinput(insertLineBreak)` after a prevented `keydown('Enter')`.
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta || isPreview) return
    const onBeforeInput = (ev: InputEvent) => {
      if (
        ev.inputType === 'insertLineBreak' ||
        ev.inputType === 'insertParagraph' ||
        ev.data === '\n' ||
        ev.data === '\r'
      ) {
        if (isEnterSwallowActive(ta, true)) {
          ev.preventDefault()
        }
      }
    }
    const onKeyPress = (ev: KeyboardEvent) => {
      if (ev.key === 'Enter' && isEnterSwallowActive(ta, false)) {
        ev.preventDefault()
      }
    }
    ta.addEventListener('beforeinput', onBeforeInput)
    ta.addEventListener('keypress', onKeyPress)
    return () => {
      ta.removeEventListener('beforeinput', onBeforeInput)
      ta.removeEventListener('keypress', onKeyPress)
    }
  }, [textareaRef, isPreview])

  const toggleLinkPopover = () => {
    if (openPop === 'link') {
      setOpenPop(null)
      textareaRef.current?.focus({ preventScroll: true })
      return
    }
    openLinkPopover()
  }

  const toggleCodePopover = () => {
    if (openPop === 'code') {
      setOpenPop(null)
      textareaRef.current?.focus({ preventScroll: true })
      return
    }
    if (isPreview && onSwitchToWrite) onSwitchToWrite()
    savedSelRef.current = captureSelection()
    setPopPos(computePopoverPos('code'))
    setOpenPop('code')
  }

  const handleConfirmLink = () => {
    const normalized = normalizeReplyLinkUrl(linkUrl)
    if (!normalized) {
      toast.error(t.linkInvalidUrl)
      linkUrlInputRef.current?.focus()
      return
    }
    const cur = valueRef.current
    const start = Math.min(savedSelRef.current.start, cur.length)
    const end = Math.min(savedSelRef.current.end, cur.length)
    const res = applyLinkInsert(cur, start, end, normalized, linkLabel)
    setOpenPop(null)
    setLinkUrl('')
    setLinkLabel('')
    commitTextareaEdit(textareaRef.current, res, onChange, onAfterEdit)
  }

  const handlePickCodeLang = (lang: string) => {
    const cur = valueRef.current
    const start = Math.min(savedSelRef.current.start, cur.length)
    const end = Math.min(savedSelRef.current.end, cur.length)
    const res = applyCodeBlock(cur, start, end, lang, t.sampleCode)
    setOpenPop(null)
    commitTextareaEdit(textareaRef.current, res, onChange, onAfterEdit)
  }

  // Top Layer Popover lifecycle + outside click / Escape / scroll-reposition
  useEffect(() => {
    const layer = layerRef.current as (HTMLDivElement & {
      showPopover?: () => void
      hidePopover?: () => void
    }) | null
    if (!openPop || !layer) return
    const sync = () => setPopPos(computePopoverPos(openPop))
    sync()
    try {
      layer.showPopover?.()
    } catch {
      /* ignore */
    }
    const raf = requestAnimationFrame(sync)

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (
        !layer.contains(target) &&
        !linkBtnRef.current?.contains(target) &&
        !codeBtnRef.current?.contains(target)
      ) {
        setOpenPop(null)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpenPop(null)
        textareaRef.current?.focus({ preventScroll: true })
      }
    }
    window.addEventListener('resize', sync)
    window.addEventListener('scroll', sync, { passive: true, capture: true })
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', sync)
      window.removeEventListener('scroll', sync, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
      try {
        layer.hidePopover?.()
      } catch {
        /* ignore */
      }
    }
  }, [openPop, computePopoverPos, textareaRef])

  const keepFocus = (e: React.MouseEvent) => e.preventDefault()

  return (
    <div
      className={`cr-md-toolbar${compact ? ' is-compact' : ''}${isPreview ? ' is-preview' : ''}`}
      role="toolbar"
      aria-label={t.toolbarAria}
    >
      <div className="cr-md-tools">
        {/* Inline text formatting */}
        <button
          type="button"
          className="cr-md-btn"
          title={t.boldTitle}
          aria-label={t.boldAria}
          onMouseDown={keepFocus}
          onClick={() => handleInline('bold', t.sampleBold)}
        >
          <FormatBoldIcon size={14} />
        </button>
        <button
          type="button"
          className="cr-md-btn"
          title={t.italicTitle}
          aria-label={t.italicAria}
          onMouseDown={keepFocus}
          onClick={() => handleInline('italic', t.sampleItalic)}
        >
          <FormatItalicIcon size={14} />
        </button>
        <button
          type="button"
          className="cr-md-btn"
          title={t.strikeTitle}
          aria-label={t.strikeAria}
          onMouseDown={keepFocus}
          onClick={() => handleInline('strike', t.sampleStrike)}
        >
          <FormatStrikeIcon size={14} />
        </button>
        <button
          type="button"
          className="cr-md-btn"
          title={t.inlineCodeTitle}
          aria-label={t.inlineCodeAria}
          onMouseDown={keepFocus}
          onClick={() => handleInline('code', t.sampleInlineCode)}
        >
          <FormatCodeIcon size={14} />
        </button>

        <span className="cr-md-sep" aria-hidden="true" />

        {/* Block structure & lists */}
        <button
          type="button"
          className="cr-md-btn"
          title={t.headingTitle}
          aria-label={t.headingAria}
          onMouseDown={keepFocus}
          onClick={() => handleBlock('heading', t.sampleHeading)}
        >
          <FormatHeadingIcon size={14} />
        </button>
        <button
          type="button"
          className="cr-md-btn"
          title={t.quoteTitle}
          aria-label={t.quoteAria}
          onMouseDown={keepFocus}
          onClick={() => handleBlock('quote', t.sampleQuote)}
        >
          <QuoteMarksIcon size={14} />
        </button>
        <button
          type="button"
          className="cr-md-btn"
          title={t.bulletTitle}
          aria-label={t.bulletAria}
          onMouseDown={keepFocus}
          onClick={() => handleBlock('bullet', t.sampleBullet)}
        >
          <FormatBulletListIcon size={14} />
        </button>
        <button
          type="button"
          className="cr-md-btn"
          title={t.orderedTitle}
          aria-label={t.orderedAria}
          onMouseDown={keepFocus}
          onClick={() => handleBlock('ordered', t.sampleOrdered)}
        >
          <FormatOrderedListIcon size={14} />
        </button>
        <button
          type="button"
          className="cr-md-btn"
          title={t.taskTitle}
          aria-label={t.taskAria}
          onMouseDown={keepFocus}
          onClick={() => handleBlock('task', t.sampleTask)}
        >
          <TaskCheckIcon size={14} />
        </button>

        <span className="cr-md-sep" aria-hidden="true" />

        {/* Rich block & hyperlink insertions */}
        <button
          ref={linkBtnRef}
          type="button"
          className={`cr-md-btn${openPop === 'link' ? ' is-open' : ''}`}
          title={t.linkTitle}
          aria-label={t.linkAria}
          aria-haspopup="dialog"
          aria-expanded={openPop === 'link'}
          onClick={toggleLinkPopover}
        >
          <LinkChainIcon size={14} />
        </button>
        <button
          ref={codeBtnRef}
          type="button"
          className={`cr-md-btn${openPop === 'code' ? ' is-open' : ''}`}
          title={t.codeBlockTitle}
          aria-label={t.codeBlockAria}
          aria-haspopup="menu"
          aria-expanded={openPop === 'code'}
          onClick={toggleCodePopover}
        >
          <FormatCodeBlockIcon size={14} />
        </button>
        <button
          type="button"
          className="cr-md-btn"
          title={t.tableTitle}
          aria-label={t.tableAria}
          onMouseDown={keepFocus}
          onClick={handleTable}
        >
          <FormatTableIcon size={14} />
        </button>
        <button
          type="button"
          className="cr-md-btn"
          title={t.dividerTitle}
          aria-label={t.dividerAria}
          onMouseDown={keepFocus}
          onClick={handleDivider}
        >
          <FormatDividerIcon size={14} />
        </button>
      </div>

      {!compact && <span className="cr-md-hint">{t.shortcutHint}</span>}

      {openPop &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={layerRef}
            popover="manual"
            className={`cr-md-popover${openPop === 'link' ? ' is-link' : ' is-code'}`}
            style={{ top: popPos.top, left: popPos.left, right: 'auto', bottom: 'auto' }}
            role="dialog"
            aria-label={openPop === 'link' ? t.linkPopTitle : t.codePopTitle}
          >
            {openPop === 'link' ? (
              <div className="cr-md-link-form">
                <div className="cr-md-pop-head">{t.linkPopTitle}</div>
                <label className="cr-md-pop-field">
                  <span className="cr-md-pop-label">{t.linkUrlLabel}</span>
                  <input
                    ref={linkUrlInputRef}
                    type="url"
                    className="cr-md-pop-input"
                    placeholder={t.linkUrlPlaceholder}
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleConfirmLink()
                      }
                    }}
                  />
                </label>
                <label className="cr-md-pop-field">
                  <span className="cr-md-pop-label">{t.linkTextLabel}</span>
                  <input
                    ref={linkLabelInputRef}
                    type="text"
                    className="cr-md-pop-input"
                    placeholder={t.linkTextPlaceholder}
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleConfirmLink()
                      }
                    }}
                  />
                </label>
                <div className="cr-md-pop-actions">
                  <button
                    type="button"
                    className="cr-md-pop-btn"
                    onClick={() => {
                      setOpenPop(null)
                      textareaRef.current?.focus({ preventScroll: true })
                    }}
                  >
                    {t.linkCancel}
                  </button>
                  <button
                    type="button"
                    className="cr-md-pop-btn is-primary"
                    onClick={handleConfirmLink}
                  >
                    {t.linkInsert}
                  </button>
                </div>
              </div>
            ) : (
              <div className="cr-md-lang-wrap">
                <div className="cr-md-pop-head">{t.codePopTitle}</div>
                <div className="cr-md-lang-grid" role="menu">
                  {CODE_LANG_PRESETS.map((opt) => (
                    <button
                      key={opt.value || 'plain'}
                      type="button"
                      role="menuitem"
                      className="cr-md-lang-opt"
                      onClick={() => handlePickCodeLang(opt.value)}
                    >
                      {opt.label === '__PLAIN__' ? t.codePlain : opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}
