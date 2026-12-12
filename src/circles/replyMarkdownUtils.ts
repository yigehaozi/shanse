import { flushSync } from 'react-dom'

export interface TextEditResult {
  nextValue: string
  selectionStart: number
  selectionEnd: number
}

export type InlineFormatKind = 'bold' | 'italic' | 'strike' | 'code'
export type BlockLineFormatKind = 'heading' | 'quote' | 'bullet' | 'ordered' | 'task'

const INLINE_MARKERS: Record<InlineFormatKind, string> = {
  bold: '**',
  italic: '*',
  strike: '~~',
  code: '`',
}

/**
 * Smartly toggle inline Markdown delimiters (`**`, `*`, `~~`, `` ` ``).
 * - Unwraps when the selection (or the characters immediately flanking it) is already wrapped.
 * - Avoids misinterpreting `**bold**` as `*italic*`.
 * - Inserts a localized placeholder and selects it when selection is empty.
 */
export function applyInlineFormat(
  source: string,
  start: number,
  end: number,
  kind: InlineFormatKind,
  placeholder: string,
): TextEditResult {
  const marker = INLINE_MARKERS[kind]
  const mLen = marker.length
  const selected = source.slice(start, end)

  // Case 1: Selection itself includes opening & closing markers
  const isSelfWrapped =
    selected.length >= mLen * 2 &&
    selected.startsWith(marker) &&
    selected.endsWith(marker) &&
    !(kind === 'italic' && selected.startsWith('**') && selected.endsWith('**'))

  if (isSelfWrapped) {
    const inner = selected.slice(mLen, selected.length - mLen)
    const nextValue = source.slice(0, start) + inner + source.slice(end)
    return {
      nextValue,
      selectionStart: start,
      selectionEnd: start + inner.length,
    }
  }

  // Case 2: Selection is immediately flanked by opening & closing markers
  const before = source.slice(Math.max(0, start - mLen), start)
  const after = source.slice(end, end + mLen)
  const isFlanked =
    start >= mLen &&
    before === marker &&
    after === marker &&
    !(
      kind === 'italic' &&
      ((start >= 2 && source.slice(start - 2, start) === '**') ||
        source.slice(end, end + 2) === '**')
    )

  if (isFlanked) {
    const nextValue = source.slice(0, start - mLen) + selected + source.slice(end + mLen)
    return {
      nextValue,
      selectionStart: start - mLen,
      selectionEnd: end - mLen,
    }
  }

  // Case 3: Wrap selected text (or insert localized placeholder and select it)
  const content = selected || placeholder
  const nextValue = source.slice(0, start) + marker + content + marker + source.slice(end)
  return {
    nextValue,
    selectionStart: start + mLen,
    selectionEnd: start + mLen + content.length,
  }
}

/**
 * Smartly toggle line-prefix block Markdown (`### `, `> `, `- `, `1. `, `- [ ] `)
 * across every line intersecting `[start, end]`.
 */
export function applyBlockLineFormat(
  source: string,
  start: number,
  end: number,
  kind: BlockLineFormatKind,
  placeholder: string,
): TextEditResult {
  const lineStart = source.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  const rawLineEnd = source.indexOf('\n', end)
  const lineEnd = rawLineEnd === -1 ? source.length : rawLineEnd
  const block = source.slice(lineStart, lineEnd)

  // Empty line with collapsed caret -> insert prefix + selectable placeholder
  if (start === end && block.trim() === '') {
    const prefix =
      kind === 'heading'
        ? '### '
        : kind === 'quote'
          ? '> '
          : kind === 'bullet'
            ? '- '
            : kind === 'ordered'
              ? '1. '
              : '- [ ] '
    const insertion = `${prefix}${placeholder}`
    const nextValue = source.slice(0, lineStart) + insertion + source.slice(lineEnd)
    return {
      nextValue,
      selectionStart: lineStart + prefix.length,
      selectionEnd: lineStart + insertion.length,
    }
  }

  const lines = block.split('\n')
  const nonEmptyLines = lines.filter((l) => l.trim().length > 0)

  const checkRegex: Record<BlockLineFormatKind, RegExp> = {
    heading: /^#{1,6}\s+/,
    quote: /^>\s?/,
    bullet: /^[-*+]\s+(?!\[[ xX]\]\s)/,
    ordered: /^\d+\.\s+/,
    task: /^[-*+]\s+\[[ xX]\]\s+/,
  }

  const allAlreadyPrefixed =
    nonEmptyLines.length > 0 && nonEmptyLines.every((l) => checkRegex[kind].test(l))

  let orderCounter = 1
  const transformed = lines.map((line) => {
    if (!line.trim()) return line
    if (allAlreadyPrefixed) {
      return line.replace(checkRegex[kind], '')
    }
    if (kind === 'heading') {
      return `### ${line.replace(/^#{1,6}\s+/, '')}`
    }
    if (kind === 'quote') {
      return checkRegex.quote.test(line) ? line : `> ${line}`
    }
    if (kind === 'bullet') {
      // Strip competing list prefix cleanly before applying `- `
      const clean = line.replace(/^(?:[-*+]\s+\[[ xX]\]\s+|\d+\.\s+|[-*+]\s+)/, '')
      return `- ${clean}`
    }
    if (kind === 'ordered') {
      const clean = line.replace(/^(?:[-*+]\s+\[[ xX]\]\s+|\d+\.\s+|[-*+]\s+)/, '')
      const num = orderCounter++
      return `${num}. ${clean}`
    }
    // task
    const clean = line.replace(/^(?:[-*+]\s+\[[ xX]\]\s+|\d+\.\s+|[-*+]\s+)/, '')
    return `- [ ] ${clean}`
  })

  const nextBlock = transformed.join('\n')
  const nextValue = source.slice(0, lineStart) + nextBlock + source.slice(lineEnd)

  if (lines.length === 1 && start === end) {
    const delta = nextBlock.length - block.length
    const caret = Math.max(lineStart, start + delta)
    return { nextValue, selectionStart: caret, selectionEnd: caret }
  }

  return {
    nextValue,
    selectionStart: lineStart,
    selectionEnd: lineStart + nextBlock.length,
  }
}

/**
 * Compute clean leading/trailing newlines so block elements (code fence, table, divider)
 * always parse as standalone blocks without leaving messy triple blank lines.
 */
function computeBlockSurround(source: string, start: number, end: number): { lead: string; trail: string } {
  const before = source.slice(0, start)
  const after = source.slice(end)
  const lead =
    before.length === 0 ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const trail =
    after.length === 0 ? '\n' : after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
  return { lead, trail }
}

/** Insert or wrap selection in a fenced code block (```lang ... ```). */
export function applyCodeBlock(
  source: string,
  start: number,
  end: number,
  lang: string,
  placeholder: string,
): TextEditResult {
  const selected = source.slice(start, end)
  const body = selected || placeholder
  const { lead, trail } = computeBlockSurround(source, start, end)
  const safeLang = lang.replace(/[^a-z0-9_+#.-]/gi, '').toLowerCase()
  const openFence = `${lead}\`\`\`${safeLang}\n`
  const closeFence = `\n\`\`\`${trail}`
  const nextValue = source.slice(0, start) + openFence + body + closeFence + source.slice(end)
  const bodyStart = start + openFence.length
  return {
    nextValue,
    selectionStart: bodyStart,
    selectionEnd: bodyStart + body.length,
  }
}

/** Validate and normalize a user-entered hyperlink URL (safe protocols only). */
export function normalizeReplyLinkUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  // Allow relative internal paths like /t/123 or #anchor or mailto:
  if (/^(?:https?:\/\/|mailto:|\/(?!\/)|#)/i.test(trimmed)) {
    return trimmed
  }
  // Reject dangerous or unknown schemes like javascript:, data:, vbscript:
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return null
  }
  // Bare domain like example.com/foo -> prepend https://
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(trimmed)) {
    return `https://${trimmed}`
  }
  return null
}

/** Insert a Markdown hyperlink `[label](url)` at `[start, end]`. */
export function applyLinkInsert(
  source: string,
  start: number,
  end: number,
  url: string,
  label: string,
): TextEditResult {
  const cleanLabel = (label.trim() || url.trim()).replace(/\[/g, '\\[').replace(/\]/g, '\\]')
  const cleanUrl = url.trim().replace(/\)/g, '%29')
  const md = `[${cleanLabel}](${cleanUrl})`
  const nextValue = source.slice(0, start) + md + source.slice(end)
  const caret = start + md.length
  return {
    nextValue,
    selectionStart: caret,
    selectionEnd: caret,
  }
}

/** Insert a clean 3-column × 2-row GFM table template. */
export function applyTableInsert(
  source: string,
  start: number,
  end: number,
  cols: [string, string, string],
  cellText: string,
): TextEditResult {
  const { lead, trail } = computeBlockSurround(source, start, end)
  const header = `| ${cols[0]} | ${cols[1]} | ${cols[2]} |`
  const divider = '| --- | --- | --- |'
  const row = `| ${cellText} | ${cellText} | ${cellText} |`
  const tableBlock = `${lead}${header}\n${divider}\n${row}${trail}`
  const nextValue = source.slice(0, start) + tableBlock + source.slice(end)
  // Select the first header cell so user can start naming columns right away
  const firstColStart = start + lead.length + 2
  return {
    nextValue,
    selectionStart: firstColStart,
    selectionEnd: firstColStart + cols[0].length,
  }
}

/** Insert a standalone horizontal rule `---`. */
export function applyDividerInsert(source: string, start: number, end: number): TextEditResult {
  const { lead, trail } = computeBlockSurround(source, start, end)
  const block = `${lead}---${trail}`
  const nextValue = source.slice(0, start) + block + source.slice(end)
  const caret = start + block.length
  return {
    nextValue,
    selectionStart: caret,
    selectionEnd: caret,
  }
}

/**
 * Smart Enter continuation for Markdown lists (`- `, `* `, `1. `, `- [ ] `, `> `).
 * Returns null if the current line is not a continuable list/quote item.
 * Pressing Enter on an empty list item exits the list cleanly.
 */
export function tryContinueListOnEnter(
  source: string,
  start: number,
  end: number,
): TextEditResult | null {
  if (start !== end) return null
  const lineStart = source.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  const currentLineToCaret = source.slice(lineStart, start)
  const restOfLineEnd = source.indexOf('\n', start)
  const restOfLine = source.slice(start, restOfLineEnd === -1 ? source.length : restOfLineEnd)

  // Task list item: `- [ ] text` or `- [x] text`
  const taskMatch = /^(\s*[-*+]\s+\[[ xX]\]\s+)(.*)$/.exec(currentLineToCaret)
  if (taskMatch) {
    if (!taskMatch[2].trim() && !restOfLine.trim()) {
      const nextValue = source.slice(0, lineStart) + source.slice(start)
      return { nextValue, selectionStart: lineStart, selectionEnd: lineStart }
    }
    const nextPrefix = `\n${taskMatch[1].replace(/\[[xX]\]/, '[ ]')}`
    const nextValue = source.slice(0, start) + nextPrefix + source.slice(end)
    const caret = start + nextPrefix.length
    return { nextValue, selectionStart: caret, selectionEnd: caret }
  }

  // Unordered bullet item: `- text` or `* text`
  const bulletMatch = /^(\s*[-*+]\s+)(.*)$/.exec(currentLineToCaret)
  if (bulletMatch) {
    if (!bulletMatch[2].trim() && !restOfLine.trim()) {
      const nextValue = source.slice(0, lineStart) + source.slice(start)
      return { nextValue, selectionStart: lineStart, selectionEnd: lineStart }
    }
    const nextPrefix = `\n${bulletMatch[1]}`
    const nextValue = source.slice(0, start) + nextPrefix + source.slice(end)
    const caret = start + nextPrefix.length
    return { nextValue, selectionStart: caret, selectionEnd: caret }
  }

  // Ordered numbered item: `1. text` -> `2. `
  const orderedMatch = /^(\s*)(\d+)(\.\s+)(.*)$/.exec(currentLineToCaret)
  if (orderedMatch) {
    if (!orderedMatch[4].trim() && !restOfLine.trim()) {
      const nextValue = source.slice(0, lineStart) + source.slice(start)
      return { nextValue, selectionStart: lineStart, selectionEnd: lineStart }
    }
    const nextNum = Number(orderedMatch[2]) + 1
    const nextPrefix = `\n${orderedMatch[1]}${nextNum}${orderedMatch[3]}`
    const nextValue = source.slice(0, start) + nextPrefix + source.slice(end)
    const caret = start + nextPrefix.length
    return { nextValue, selectionStart: caret, selectionEnd: caret }
  }

  return null
}

/**
 * Commit a `TextEditResult` onto a controlled React `<textarea>` synchronously via `flushSync`
 * so the DOM value and caret selection are updated immediately before any subsequent keystroke.
 */
export function commitTextareaEdit(
  ta: HTMLTextAreaElement | null,
  result: TextEditResult,
  onChange: (next: string) => void,
  onAfterEdit?: (nextValue: string, caret: number) => void,
): void {
  const scrollTop = ta ? ta.scrollTop : 0
  try {
    flushSync(() => {
      onChange(result.nextValue)
    })
  } catch {
    onChange(result.nextValue)
  }
  onAfterEdit?.(result.nextValue, result.selectionEnd)
  if (!ta) return
  ta.focus({ preventScroll: true })
  try {
    ta.setSelectionRange(result.selectionStart, result.selectionEnd)
  } catch {
    /* ignore if element unmounted or hidden */
  }
  ta.scrollTop = scrollTop
}
