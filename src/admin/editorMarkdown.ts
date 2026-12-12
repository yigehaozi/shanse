import MarkdownIt from 'markdown-it'
import type { JSONContent } from '@tiptap/core'
import { SWISS_EMOJI_MAP, SWISS_EMOJI_TOKEN_RE } from '../guestbook/swissEmojis'

const SAFE_PROTOCOLS = /^(?:https?:|mailto:|\/(?!\/)|#)/i
const CALLOUT_TYPES = new Set(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'])
const EMOJI_TOKEN_RE = SWISS_EMOJI_TOKEN_RE

function escapeHtmlAttr(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function parseEditorFenceInfo(rawInfo: string): { lang: string; title: string; highlight: string } {
  let rest = String(rawInfo || '').trim()
  let lang = ''
  const langM = /^([^\s{]+)/.exec(rest)
  if (langM) {
    lang = langM[1].trim()
    rest = rest.slice(langM[0].length).trim()
  }
  let title = ''
  const titleM = /\b(?:title|file)=(?:"([^"]+)"|'([^']+)'|(\S+))/i.exec(rest)
  if (titleM) {
    title = (titleM[1] || titleM[2] || titleM[3] || '').trim()
    rest = (rest.slice(0, titleM.index) + ' ' + rest.slice(titleM.index + titleM[0].length)).trim()
  }
  let highlight = ''
  const hlM = /\{([0-9,\-\s]+)\}/.exec(rest)
  if (hlM) {
    highlight = hlM[1].replace(/\s+/g, '')
    rest = (rest.slice(0, hlM.index) + ' ' + rest.slice(hlM.index + hlM[0].length)).trim()
  }
  if (!title && rest && /^[\w./@-]+(?:\.[\w-]+)+$/.test(rest)) {
    title = rest
  }
  return { lang, title, highlight }
}

/**
 * Dedicated Markdown -> TipTap HTML parser.
 * Produces exact HTML shapes expected by TipTap StarterKit + Table + TaskList +
 * SwissCallout + SwissDetails + SwissEmojiNode without losing any Markdown semantics.
 */
const editorMdParser = (() => {
  const md = new MarkdownIt({ html: false, linkify: false, breaks: false, typographer: false })
  md.disable(['reference'])
  md.validateLink = url => SAFE_PROTOCOLS.test(String(url || '').trim())

  // :::details Summary ... ::: -> <div data-type="details" data-summary="...">
  md.block.ruler.before('fence', 'tiptap_details', (state, startLine, endLine, silent) => {
    const startPos = state.bMarks[startLine] + state.tShift[startLine]
    const maxPos = state.eMarks[startLine]
    const firstLine = state.src.slice(startPos, maxPos).trim()
    const openMatch = /^:::details(?:\s+(.*))?$/i.exec(firstLine)
    if (!openMatch) return false
    if (silent) return true

    let nextLine = startLine + 1
    let foundClose = false
    while (nextLine < endLine) {
      const pos = state.bMarks[nextLine] + state.tShift[nextLine]
      const max = state.eMarks[nextLine]
      if (state.src.slice(pos, max).trim() === ':::') {
        foundClose = true
        break
      }
      nextLine++
    }
    if (!foundClose) return false

    const summaryText = (openMatch[1] || '展开详情').trim()
    const oldParent = state.parentType
    const oldLineMax = state.lineMax
    state.parentType = 'container' as typeof state.parentType
    state.lineMax = nextLine

    const openTok = state.push('tiptap_details_open', 'div', 1)
    openTok.meta = { summary: summaryText }

    state.md.block.tokenize(state, startLine + 1, nextLine)

    state.push('tiptap_details_close', 'div', -1)

    state.parentType = oldParent
    state.lineMax = oldLineMax
    state.line = nextLine + 1
    return true
  })

  md.renderer.rules.tiptap_details_open = (tokens, idx) =>
    `<div data-type="details" data-summary="${escapeHtmlAttr(String(tokens[idx].meta?.summary || '展开详情'))}">`
  md.renderer.rules.tiptap_details_close = () => '</div>\n'

  // Transform GitHub callouts (> [!NOTE] ...) into <div data-type="callout" data-callout="NOTE">
  md.core.ruler.after('inline', 'tiptap_callouts', state => {
    const tokens = state.tokens
    for (let i = 0; i < tokens.length - 2; i++) {
      if (
        tokens[i].type === 'blockquote_open' &&
        tokens[i + 1].type === 'paragraph_open' &&
        tokens[i + 2].type === 'inline'
      ) {
        const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\r?\n|\s+)?/i.exec(tokens[i + 2].content)
        if (!match) continue
        const kind = match[1].toUpperCase()
        if (!CALLOUT_TYPES.has(kind)) continue

        // Find matching blockquote_close
        let depth = 1
        let closeIdx = -1
        for (let k = i + 1; k < tokens.length; k++) {
          if (tokens[k].type === 'blockquote_open') depth++
          else if (tokens[k].type === 'blockquote_close') {
            depth--
            if (depth === 0) {
              closeIdx = k
              break
            }
          }
        }
        if (closeIdx === -1) continue

        tokens[i].tag = 'div'
        tokens[i].attrSet('data-type', 'callout')
        tokens[i].attrSet('data-callout', kind)
        tokens[closeIdx].tag = 'div'

        // Strip [!KIND] marker from first inline token
        const inlineTok = tokens[i + 2]
        inlineTok.content = inlineTok.content.replace(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\r?\n|\s+)?/i, '')
        const children = inlineTok.children || []
        if (children[0]?.type === 'text') {
          children[0].content = children[0].content.replace(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i, '')
          if (!children[0].content && children[1]?.type === 'softbreak') {
            children.splice(0, 2)
          }
        }
      }
    }
  })

  // Transform GFM task lists (- [ ] / - [x]) into TipTap's <ul data-type="taskList"><li data-type="taskItem" data-checked="...">
  md.core.ruler.after('tiptap_callouts', 'tiptap_task_lists', state => {
    const tokens = state.tokens
    const taskLists = new Set<number>()

    for (let i = 2; i < tokens.length; i++) {
      if (
        tokens[i].type === 'inline' &&
        tokens[i - 1].type === 'paragraph_open' &&
        tokens[i - 2].type === 'list_item_open'
      ) {
        const match = /^\[([ xX])\]\s+/.exec(tokens[i].content)
        if (!match) continue
        const checked = match[1].toLowerCase() === 'x'
        tokens[i].content = tokens[i].content.slice(match[0].length)
        const children = tokens[i].children
        if (children?.[0]?.type === 'text') {
          children[0].content = children[0].content.replace(/^\[([ xX])\]\s+/, '')
        }
        tokens[i - 2].attrSet('data-type', 'taskItem')
        tokens[i - 2].attrSet('data-checked', checked ? 'true' : 'false')

        // Find enclosing bullet_list_open
        let depth = 0
        for (let k = i - 3; k >= 0; k--) {
          if (tokens[k].type === 'bullet_list_close') depth++
          else if (tokens[k].type === 'bullet_list_open') {
            if (depth === 0) {
              taskLists.add(k)
              break
            }
            depth--
          }
        }
      }
    }
    for (const idx of taskLists) {
      tokens[idx].attrSet('data-type', 'taskList')
    }
  })

  // Unwrap standalone block images (<p><img ...></p> -> <img ...>) for TipTap block Image node
  md.core.ruler.after('tiptap_task_lists', 'tiptap_block_images', state => {
    const tokens = state.tokens
    for (let i = 0; i < tokens.length - 2; i++) {
      if (
        tokens[i].type === 'paragraph_open' &&
        tokens[i + 1].type === 'inline' &&
        tokens[i + 2].type === 'paragraph_close' &&
        tokens[i + 1].children?.length === 1 &&
        tokens[i + 1].children![0].type === 'image'
      ) {
        // Only unwrap direct document / details / callout children (keep images inside list items / table cells wrapped)
        const prevType = i > 0 ? tokens[i - 1].type : ''
        if (prevType === 'list_item_open' || prevType === 'td_open' || prevType === 'th_open') continue
        tokens[i].hidden = true
        tokens[i + 2].hidden = true
      }
    }
  })

  // Convert Swiss emoji shortcodes (:smile:, :fire:, etc.) inside inline text tokens to <span data-swiss-emoji="code">
  md.core.ruler.after('tiptap_block_images', 'tiptap_swiss_emojis', state => {
    const tokens = state.tokens
    for (const tok of tokens) {
      if (tok.type !== 'inline' || !tok.children?.length) continue
      const nextChildren: typeof tok.children = []
      for (const child of tok.children) {
        if (child.type !== 'text' || !child.content.includes(':')) {
          nextChildren.push(child)
          continue
        }
        const raw = child.content
        EMOJI_TOKEN_RE.lastIndex = 0
        let lastIdx = 0
        let match: RegExpExecArray | null
        let matched = false
        while ((match = EMOJI_TOKEN_RE.exec(raw)) !== null) {
          if (!SWISS_EMOJI_MAP.has(match[1])) continue
          matched = true
          if (match.index > lastIdx) {
            const t = new state.Token('text', '', 0)
            t.content = raw.slice(lastIdx, match.index)
            nextChildren.push(t)
          }
          const eTok = new state.Token('html_inline', '', 0)
          eTok.content = `<span data-swiss-emoji="${match[1]}"></span>`
          nextChildren.push(eTok)
          lastIdx = match.index + match[0].length
        }
        if (!matched) {
          nextChildren.push(child)
        } else if (lastIdx < raw.length) {
          const t = new state.Token('text', '', 0)
          t.content = raw.slice(lastIdx)
          nextChildren.push(t)
        }
      }
      tok.children = nextChildren
    }
  })

  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx]
    const { lang, title, highlight } = parseEditorFenceInfo(token.info || '')
    const preAttrs = [
      title ? ` data-title="${escapeHtmlAttr(title)}"` : '',
      highlight ? ` data-highlight="${escapeHtmlAttr(highlight)}"` : '',
    ].join('')
    const codeClass = lang ? ` class="language-${escapeHtmlAttr(lang)}"` : ''
    const escaped = token.content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    return `<pre${preAttrs}><code${codeClass}>${escaped}</code></pre>\n`
  }

  return md
})()

export function markdownToEditorHtml(markdown: string): string {
  const src = String(markdown || '')
  if (!src.trim()) return ''
  return editorMdParser.render(src)
}

/* ═══════════════════════════════════════════════════════════════════════════
   TipTap / ProseMirror JSON -> Clean Standard GFM Markdown Serializer
   ═══════════════════════════════════════════════════════════════════════════ */

function getLinkKey(node: JSONContent): { href: string; title: string } | null {
  if (node.type !== 'text' || !node.marks?.length) return null
  const linkMark = node.marks.find(m => m.type === 'link')
  const href = String(linkMark?.attrs?.href || '').trim()
  if (!href) return null
  return { href, title: String(linkMark?.attrs?.title || '') }
}

function serializeInline(nodes?: JSONContent[]): string {
  if (!nodes || nodes.length === 0) return ''
  const out: string[] = []
  let i = 0
  while (i < nodes.length) {
    const link = getLinkKey(nodes[i])
    if (link) {
      const group: JSONContent[] = []
      while (i < nodes.length) {
        const cur = getLinkKey(nodes[i])
        if (!cur || cur.href !== link.href || cur.title !== link.title) break
        group.push(nodes[i])
        i++
      }
      const inner = group.map(n => serializeInlineNode(n, true)).join('')
      const titleSuffix = link.title ? ` "${link.title.replace(/"/g, '\\"')}"` : ''
      out.push(`[${inner}](${link.href}${titleSuffix})`)
    } else {
      out.push(serializeInlineNode(nodes[i], false))
      i++
    }
  }
  return out.join('')
}

function wrapInlineCode(text: string): string {
  // Choose shortest backtick fence not appearing in text
  let ticks = '`'
  while (text.includes(ticks)) ticks += '`'
  const needsPad = text.startsWith('`') || text.endsWith('`') || (text.startsWith(' ') && text.endsWith(' '))
  return needsPad ? `${ticks} ${text} ${ticks}` : `${ticks}${text}${ticks}`
}

function serializeInlineNode(node: JSONContent, skipLink = false): string {
  if (node.type === 'hardBreak') return '  \n'
  if (node.type === 'swissEmoji') {
    const code = String(node.attrs?.code || '')
    return code ? `:${code}:` : ''
  }
  if (node.type === 'image') {
    const src = String(node.attrs?.src || '')
    const alt = String(node.attrs?.alt || '').replace(/\]/g, '\\]')
    return src ? `![${alt}](${src})` : ''
  }
  if (node.type !== 'text') return ''

  const rawText = node.text ?? ''
  const marks = node.marks ?? []
  if (marks.length === 0) return rawText

  // Preserve leading/trailing whitespace outside emphasis markers so ** word ** never breaks GFM parsing
  const hasCode = marks.some(m => m.type === 'code')
  let out = hasCode ? wrapInlineCode(rawText) : rawText

  // Apply non-link, non-code marks inside out
  const wrapWithTrim = (input: string, delim: string) => {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(input)
    if (!m || !m[2]) return input
    return `${m[1]}${delim}${m[2]}${delim}${m[3]}`
  }

  for (const mark of marks) {
    if (mark.type === 'bold') out = wrapWithTrim(out, '**')
    else if (mark.type === 'italic') out = wrapWithTrim(out, '*')
    else if (mark.type === 'strike') out = wrapWithTrim(out, '~~')
  }

  if (!skipLink) {
    const linkMark = marks.find(m => m.type === 'link')
    if (linkMark?.attrs?.href) {
      const href = String(linkMark.attrs.href).trim()
      const title = linkMark.attrs.title ? ` "${String(linkMark.attrs.title).replace(/"/g, '\\"')}"` : ''
      out = `[${out}](${href}${title})`
    }
  }

  return out
}

function prefixLines(block: string, prefix: string): string {
  return block
    .split('\n')
    .map(line => (line.length > 0 ? `${prefix}${line}` : prefix.trimEnd()))
    .join('\n')
}

function serializeBlocks(nodes?: JSONContent[]): string {
  if (!nodes || nodes.length === 0) return ''
  const out: string[] = []
  for (const node of nodes) {
    const chunk = serializeBlockNode(node)
    if (chunk !== null) out.push(chunk)
  }
  return out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()
}

function serializeListItem(item: JSONContent, bullet: string): string {
  const children = item.content ?? []
  if (children.length === 0) return bullet.trimEnd()
  const indent = ' '.repeat(bullet.length)
  const parts: string[] = []
  children.forEach((child, idx) => {
    const rendered = serializeBlockNode(child) ?? ''
    if (idx === 0) {
      const lines = rendered.split('\n')
      parts.push(`${bullet}${lines[0] ?? ''}`)
      for (let k = 1; k < lines.length; k++) {
        parts.push(lines[k] ? `${indent}${lines[k]}` : '')
      }
    } else if (rendered) {
      const sep = child.type === 'bulletList' || child.type === 'orderedList' || child.type === 'taskList' ? '\n' : '\n\n'
      parts.push(sep + prefixLines(rendered, indent))
    }
  })
  return parts.join('\n').replace(/\n\n\n+/g, '\n\n')
}

function serializeTable(node: JSONContent): string {
  const rows = node.content ?? []
  if (rows.length === 0) return ''
  const matrix: string[][] = rows.map(row =>
    (row.content ?? []).map(cell => {
      const inner = (cell.content ?? [])
        .map(block => serializeBlockNode(block) ?? '')
        .filter(Boolean)
        .join('<br>')
      return inner.replace(/\|/g, '\\|').replace(/\n/g, '<br>').trim()
    }),
  )
  const colCount = Math.max(1, ...matrix.map(r => r.length))
  const padRow = (cells: string[]) => {
    const padded = Array.from({ length: colCount }, (_, i) => cells[i] ?? '')
    return `| ${padded.join(' | ')} |`
  }
  const lines = [
    padRow(matrix[0] ?? []),
    `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`,
    ...matrix.slice(1).map(padRow),
  ]
  return lines.join('\n')
}

function serializeBlockNode(node: JSONContent): string | null {
  switch (node.type) {
    case 'paragraph': {
      return serializeInline(node.content)
    }
    case 'heading': {
      const level = Math.max(1, Math.min(6, Number(node.attrs?.level || 2)))
      return `${'#'.repeat(level)} ${serializeInline(node.content)}`
    }
    case 'blockquote': {
      const inner = serializeBlocks(node.content)
      return prefixLines(inner || '', '> ')
    }
    case 'callout': {
      const kind = String(node.attrs?.kind || 'NOTE').toUpperCase()
      const inner = serializeBlocks(node.content)
      return `> [!${kind}]\n${prefixLines(inner || '', '> ')}`
    }
    case 'detailsBlock': {
      const summary = String(node.attrs?.summary || '展开详情').trim() || '展开详情'
      const inner = serializeBlocks(node.content)
      return `:::details ${summary}\n${inner}\n:::`
    }
    case 'codeBlock': {
      const lang = String(node.attrs?.language || '').trim()
      const title = String(node.attrs?.title || '').trim()
      const highlight = String(node.attrs?.highlight || '').replace(/[^0-9,-]/g, '').trim()
      const code = (node.content ?? []).map(n => n.text ?? '').join('')
      let fence = '```'
      while (code.includes(fence)) fence += '`'
      const infoParts: string[] = []
      if (lang) infoParts.push(lang)
      if (title) infoParts.push(`title="${title.replace(/"/g, '\\"')}"`)
      if (highlight) infoParts.push(`{${highlight}}`)
      return `${fence}${infoParts.join(' ')}\n${code}\n${fence}`
    }
    case 'bulletList': {
      return (node.content ?? []).map(item => serializeListItem(item, '- ')).join('\n')
    }
    case 'orderedList': {
      const start = Number(node.attrs?.start || 1)
      return (node.content ?? [])
        .map((item, i) => serializeListItem(item, `${start + i}. `))
        .join('\n')
    }
    case 'taskList': {
      return (node.content ?? [])
        .map(item => serializeListItem(item, item.attrs?.checked ? '- [x] ' : '- [ ] '))
        .join('\n')
    }
    case 'table': {
      return serializeTable(node)
    }
    case 'image': {
      const src = String(node.attrs?.src || '')
      const alt = String(node.attrs?.alt || '').replace(/\]/g, '\\]')
      return src ? `![${alt}](${src})` : null
    }
    case 'horizontalRule': {
      return '---'
    }
    default: {
      if (node.content) return serializeBlocks(node.content)
      return null
    }
  }
}

export function editorJsonToMarkdown(doc: JSONContent): string {
  return serializeBlocks(doc.content)
}
