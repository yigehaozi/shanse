import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js/lib/core'
import javascript from 'highlight.js/lib/languages/javascript'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import css from 'highlight.js/lib/languages/css'
import json from 'highlight.js/lib/languages/json'
import bash from 'highlight.js/lib/languages/bash'
import shell from 'highlight.js/lib/languages/shell'
import python from 'highlight.js/lib/languages/python'
import go from 'highlight.js/lib/languages/go'
import rust from 'highlight.js/lib/languages/rust'
import sql from 'highlight.js/lib/languages/sql'
import yaml from 'highlight.js/lib/languages/yaml'
import nginx from 'highlight.js/lib/languages/nginx'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import diff from 'highlight.js/lib/languages/diff'
import markdown from 'highlight.js/lib/languages/markdown'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import java from 'highlight.js/lib/languages/java'
import http from 'highlight.js/lib/languages/http'
import { getSwissEmojiLabel } from '../guestbook/swissEmojiLabels'
import {
  SWISS_EMOJI_MAP,
  SWISS_EMOJI_TOKEN_RE,
  getSwissEmojiSvgClass,
  renderSwissEmojiHtml,
} from '../guestbook/swissEmojis'
import { isSupportedLanguage, type Language } from '../utils/languages'
import { renderSwissFlowchartSvg } from './swissDiagram'
import { isSameSiteHref, resolveSpaInternalHref } from '../router'
import type { TocItem } from './types'

hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('js', javascript)
hljs.registerLanguage('jsx', javascript)
hljs.registerLanguage('typescript', typescript)
hljs.registerLanguage('ts', typescript)
hljs.registerLanguage('tsx', typescript)
hljs.registerLanguage('xml', xml)
hljs.registerLanguage('html', xml)
hljs.registerLanguage('svg', xml)
hljs.registerLanguage('css', css)
hljs.registerLanguage('json', json)
hljs.registerLanguage('bash', bash)
hljs.registerLanguage('sh', bash)
hljs.registerLanguage('zsh', bash)
hljs.registerLanguage('shell', shell)
hljs.registerLanguage('python', python)
hljs.registerLanguage('py', python)
hljs.registerLanguage('go', go)
hljs.registerLanguage('rust', rust)
hljs.registerLanguage('rs', rust)
hljs.registerLanguage('sql', sql)
hljs.registerLanguage('yaml', yaml)
hljs.registerLanguage('yml', yaml)
hljs.registerLanguage('nginx', nginx)
hljs.registerLanguage('dockerfile', dockerfile)
hljs.registerLanguage('docker', dockerfile)
hljs.registerLanguage('diff', diff)
hljs.registerLanguage('markdown', markdown)
hljs.registerLanguage('md', markdown)
hljs.registerLanguage('c', c)
hljs.registerLanguage('cpp', cpp)
hljs.registerLanguage('java', java)
hljs.registerLanguage('http', http)

const SAFE_PROTOCOLS = /^(?:https?:|mailto:|\/(?!\/)|#)/i
const CALLOUT_TYPES = new Set(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'])

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function parseFenceMeta(rawInfo: string): { lang: string; title: string; highlight: string } {
  const info = String(rawInfo || '').trim()
  if (!info) return { lang: '', title: '', highlight: '' }

  let rest = info
  const langMatch = /^([a-z0-9_+#.-]+)/i.exec(rest)
  const lang = langMatch ? langMatch[1].toLowerCase() : ''
  if (langMatch) rest = rest.slice(langMatch[0].length).trim()

  let title = ''
  const titleMatch = /\btitle=(?:"([^"]+)"|'([^']+)'|(\S+))/i.exec(rest)
  if (titleMatch) {
    title = (titleMatch[1] || titleMatch[2] || titleMatch[3] || '').trim().slice(0, 120)
    rest = `${rest.slice(0, titleMatch.index)} ${rest.slice(titleMatch.index + titleMatch[0].length)}`.trim()
  }

  let highlight = ''
  const hlMatch = /\{([0-9,\s-]+)\}/.exec(rest)
  if (hlMatch) {
    highlight = hlMatch[1].replace(/\s+/g, '')
    rest = `${rest.slice(0, hlMatch.index)} ${rest.slice(hlMatch.index + hlMatch[0].length)}`.trim()
  }

  if (!title && rest) {
    const bareFile = /^([A-Za-z0-9_./-]+\.[A-Za-z0-9_-]{1,12})\b/.exec(rest)
    if (bareFile) title = bareFile[1].slice(0, 120)
  }

  return { lang, title, highlight }
}

function parseHighlightRanges(spec: string): Set<number> {
  const out = new Set<number>()
  if (!spec) return out
  for (const part of spec.split(',')) {
    const seg = part.trim()
    if (!seg) continue
    const range = /^(\d+)-(\d+)$/.exec(seg)
    if (range) {
      const a = Math.max(1, Number(range[1]))
      const b = Math.min(5000, Number(range[2]))
      const start = Math.min(a, b)
      const end = Math.max(a, b)
      for (let n = start; n <= end; n++) out.add(n)
    } else if (/^\d+$/.test(seg)) {
      out.add(Number(seg))
    }
  }
  return out
}

function isMeaningfulCaption(alt: string): boolean {
  const clean = String(alt || '').trim()
  if (clean.length < 2) return false
  if (
    /^(?:img|image|photo|pic|screenshot|screen[_ -]?shot|wechatimg)?[-_\d\s]*\.(?:png|jpe?g|webp|gif|avif)$/i.test(
      clean,
    )
  ) {
    return false
  }
  if (/^[a-f0-9-]{20,}$/i.test(clean)) return false
  return true
}

const MATH_SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ',
  nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ',
  chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  infty: '∞', sum: '∑', prod: '∏', int: '∫', partial: '∂', nabla: '∇',
  pm: '±', mp: '∓', times: '×', cdot: '·', div: '÷', ast: '∗',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠',
  approx: '≈', equiv: '≡', sim: '∼', propto: '∝',
  to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔',
  Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', mapsto: '↦',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', cup: '∪', cap: '∩',
  forall: '∀', exists: '∃', neg: '¬', land: '∧', lor: '∨',
  ldots: '…', dots: '…', cdots: '⋯', quad: ' ', qquad: ' ',
}

const MATH_FUNCS = new Set([
  'log', 'ln', 'lg', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'max', 'min',
  'sup', 'inf', 'lim', 'exp', 'det', 'mod', 'arg', 'deg',
])

function renderSimpleMathExpr(raw: string): string {
  let out = escapeHtml(String(raw || '').trim())
  const rmBlocks: string[] = []
  out = out.replace(/\\_/g, '\uE001')
  out = out.replace(/\\(?:text|mathrm|operatorname)\{([^{}]+)\}/g, (_m, inner: string) => {
    const idx = rmBlocks.length
    rmBlocks.push(inner.replace(/\uE001/g, '_'))
    return `\uE002${idx}\uE003`
  })
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(
      /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
      '<span class="md-math-frac"><span class="md-math-num">$1</span><span class="md-math-den">$2</span></span>',
    )
    out = out.replace(
      /\\sqrt\{([^{}]+)\}/g,
      '<span class="md-math-sqrt"><span class="md-math-rad-sign">√</span><span class="md-math-rad">$1</span></span>',
    )
  }
  out = out.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')
  out = out.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
  out = out.replace(/\^([A-Za-z0-9+\-*])/g, '<sup>$1</sup>')
  out = out.replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>')
  out = out.replace(/\\([A-Za-z]+)/g, (full, cmd: string) => {
    if (MATH_SYMBOLS[cmd]) return MATH_SYMBOLS[cmd]
    if (MATH_FUNCS.has(cmd)) return `<span class="md-math-fn">${cmd}</span>`
    return full
  })
  out = out.replace(/\\[,;:!]/g, ' ').replace(/\\([{}%$#&])/g, '$1')
  if (rmBlocks.length > 0) {
    out = out.replace(/\uE002(\d+)\uE003/g, (_m, idx: string) => `<span class="md-math-rm">${rmBlocks[Number(idx)] ?? ''}</span>`)
  }
  out = out.replace(/\uE001/g, '_')
  return out
}

function preprocessMath(source: string) {
  const blocks: string[] = []
  const inlines: string[] = []
  const lines = String(source || '').split(/\r?\n/)
  const outLines: string[] = []
  let inFence = false
  let inDisplayMath = false
  let mathBuf: string[] = []

  for (const line of lines) {
    if (!inDisplayMath && /^\s*(?:```|~~~)/.test(line)) {
      inFence = !inFence
      outLines.push(line)
      continue
    }
    if (inFence) {
      outLines.push(line)
      continue
    }

    const trimmed = line.trim()
    if (!inDisplayMath && trimmed === '$$') {
      inDisplayMath = true
      mathBuf = []
      continue
    }
    if (inDisplayMath) {
      if (trimmed === '$$') {
        blocks.push(mathBuf.join('\n').trim())
        outLines.push(`%%MATHBLK_${blocks.length - 1}%%`)
        inDisplayMath = false
        mathBuf = []
      } else {
        mathBuf.push(line)
      }
      continue
    }

    const singleDisplay = /^\$\$([^$]+)\$\$$/.exec(trimmed)
    if (singleDisplay && singleDisplay[1].trim()) {
      blocks.push(singleDisplay[1].trim())
      outLines.push(`%%MATHBLK_${blocks.length - 1}%%`)
      continue
    }

    const processed = line.replace(
      /(`[^`]*`)|(?<![\\$A-Za-z0-9])\$(?!\s)([^\n$]{1,240}?)(?<!\s)\$(?![0-9])/g,
      (full, inlineCode: string | undefined, expr: string | undefined) => {
        if (inlineCode) return inlineCode
        if (!expr || /^\d[\d,.]*(?:\s|$)/.test(expr)) return full
        if (!/[A-Za-z\\^_=+\-*/<>]/.test(expr)) return full
        inlines.push(expr)
        return `%%MATHINL_${inlines.length - 1}%%`
      },
    )
    outLines.push(processed)
  }

  if (inDisplayMath) outLines.push('$$', ...mathBuf)
  return { markdown: outLines.join('\n'), blocks, inlines }
}

function hydrateMathTokens(html: string, blocks: string[], inlines: string[]): string {
  let out = html
  if (blocks.length > 0) {
    out = out.replace(/<p>%%MATHBLK_(\d+)%%<\/p>|%%MATHBLK_(\d+)%%/g, (_m, a: string | undefined, b: string | undefined) => {
      const idx = Number(a ?? b)
      const expr = blocks[idx] ?? ''
      return `<div class="md-math-block" role="math" aria-label="${escapeHtml(expr)}">${renderSimpleMathExpr(expr)}</div>`
    })
  }
  if (inlines.length > 0) {
    out = out.replace(/%%MATHINL_(\d+)%%/g, (_m, a: string) => {
      const idx = Number(a)
      const expr = inlines[idx] ?? ''
      return `<span class="md-math-inline" role="math" aria-label="${escapeHtml(expr)}">${renderSimpleMathExpr(expr)}</span>`
    })
  }
  return out
}

/** Splits hljs HTML into balanced per-line HTML strings so multi-line <span> tokens never break across lines */
function splitHighlightedLines(highlightedHtml: string): string[] {
  const clean = highlightedHtml.replace(/\r?\n$/, '')
  const rawLines = clean.split('\n')
  const openStack: string[] = []
  const out: string[] = []

  for (const rawLine of rawLines) {
    const prefix = openStack.join('')
    const tagRe = /<(\/?)span\b[^>]*>/g
    let match: RegExpExecArray | null
    while ((match = tagRe.exec(rawLine)) !== null) {
      if (match[1] === '/') {
        openStack.pop()
      } else {
        openStack.push(match[0])
      }
    }
    const suffix = '</span>'.repeat(openStack.length)
    out.push(`${prefix}${rawLine}${suffix}`)
  }

  return out
}

const rawCodeStore = new WeakMap<HTMLElement, string>()

function slugifyHeading(raw: string, counts: Map<string, number>): string {
  const base =
    raw
      .trim()
      .toLowerCase()
      .replace(/[`~!@#$%^&*()+=[\]{}\\|;:'",.<>/?]+/g, ' ')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 80) || 'section'
  const prev = counts.get(base) ?? 0
  counts.set(base, prev + 1)
  return prev === 0 ? base : `${base}-${prev + 1}`
}

function createBaseMd(breaks = false): InstanceType<typeof MarkdownIt> {
  const md = new MarkdownIt({ html: false, linkify: true, breaks, typographer: false })
  md.validateLink = url => SAFE_PROTOCOLS.test(String(url || '').trim())
  const defaultLinkOpen =
    md.renderer.rules.link_open ||
    ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts))
  md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
    const href = String(tokens[idx].attrGet('href') || '')
    if (/^https?:\/\//i.test(href)) {
      if (resolveSpaInternalHref(href)) {
        // Same-site SPA route: keep in-app for AJAX navigation without target="_blank" or nofollow
      } else if (isSameSiteHref(href)) {
        tokens[idx].attrSet('target', '_blank')
        tokens[idx].attrSet('rel', 'noopener noreferrer')
      } else {
        tokens[idx].attrSet('target', '_blank')
        tokens[idx].attrSet('rel', 'noopener noreferrer nofollow')
      }
    }
    return defaultLinkOpen(tokens, idx, opts, env, self)
  }
  return md
}

const articleMd = (() => {
  const md = createBaseMd(false)

  // Collapsible Swiss details & spoiler container: :::details 标题 ... ::: or :::spoiler 剧透标题 ... :::
  md.block.ruler.before('fence', 'wwwss_details', (state, startLine, endLine, silent) => {
    const startPos = state.bMarks[startLine] + state.tShift[startLine]
    const maxPos = state.eMarks[startLine]
    const firstLine = state.src.slice(startPos, maxPos).trim()
    const openMatch = /^:::(details|spoiler)(?:\s+(.*))?$/i.exec(firstLine)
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

    const kind = openMatch[1].toLowerCase()
    const rawSummary = (openMatch[2] || '').trim()
    const oldParent = state.parentType
    const oldLineMax = state.lineMax
    state.parentType = 'container' as typeof state.parentType
    state.lineMax = nextLine

    const openTok = state.push('wwwss_details_open', 'details', 1)
    openTok.meta = {
      summary: rawSummary || (kind === 'spoiler' ? '剧透折叠 · 点击展开' : '展开详情'),
      isDefaultSummary: !rawSummary && kind === 'details',
      kind,
    }
    openTok.map = [startLine, nextLine + 1]

    state.md.block.tokenize(state, startLine + 1, nextLine)

    state.push('wwwss_details_close', 'details', -1)

    state.parentType = oldParent
    state.lineMax = oldLineMax
    state.line = nextLine + 1
    return true
  })

  md.renderer.rules.wwwss_details_open = (tokens, idx) => {
    const meta = tokens[idx].meta || {}
    const summary = escapeHtml(String(meta.summary || '展开详情'))
    const defAttr = meta.isDefaultSummary ? ' data-default-summary="1"' : ''
    const cls = meta.kind === 'spoiler' ? 'md-details md-spoiler' : 'md-details'
    return `<details class="${cls}"><summary${defAttr}>${summary}</summary><div class="md-details-body">`
  }
  md.renderer.rules.wwwss_details_close = () => '</div></details>\n'

  md.core.ruler.after('inline', 'wwwss_inline_spoiler', state => {
    const SPOILER_RE = /\|\|([^|\n]+?)\|\|/g
    for (const blockToken of state.tokens) {
      if (blockToken.type !== 'inline' || !Array.isArray(blockToken.children)) continue
      const nextChildren = []
      let changed = false
      for (const child of blockToken.children) {
        if (child.type !== 'text' || !child.content.includes('||')) {
          nextChildren.push(child)
          continue
        }
        SPOILER_RE.lastIndex = 0
        let lastIdx = 0
        let match: RegExpExecArray | null
        let matchedHere = false
        while ((match = SPOILER_RE.exec(child.content)) !== null) {
          matchedHere = true
          changed = true
          if (match.index > lastIdx) {
            const before = new state.Token('text', '', 0)
            before.content = child.content.slice(lastIdx, match.index)
            nextChildren.push(before)
          }
          const open = new state.Token('wwwss_spoiler_open', 'span', 1)
          open.attrSet('class', 'md-inline-spoiler')
          open.attrSet('tabindex', '0')
          open.attrSet('role', 'button')
          const inner = new state.Token('text', '', 0)
          inner.content = match[1]
          const close = new state.Token('wwwss_spoiler_close', 'span', -1)
          nextChildren.push(open, inner, close)
          lastIdx = match.index + match[0].length
        }
        if (!matchedHere) {
          nextChildren.push(child)
        } else if (lastIdx < child.content.length) {
          const after = new state.Token('text', '', 0)
          after.content = child.content.slice(lastIdx)
          nextChildren.push(after)
        }
      }
      if (changed) blockToken.children = nextChildren
    }
  })

  md.core.ruler.after('inline', 'wwwss_task_lists', state => {
    const tokens = state.tokens
    for (let i = 2; i < tokens.length; i++) {
      if (
        tokens[i].type === 'inline' &&
        tokens[i - 1].type === 'paragraph_open' &&
        tokens[i - 2].type === 'list_item_open'
      ) {
        const match = /^\[([ xX])\]\s+/.exec(tokens[i].content)
        if (match) {
          const checked = match[1].toLowerCase() === 'x'
          tokens[i].content = tokens[i].content.slice(match[0].length)
          const children = tokens[i].children
          if (children?.[0]?.type === 'text') {
            children[0].content = children[0].content.replace(/^\[([ xX])\]\s+/, '')
          }
          tokens[i - 2].attrJoin('class', 'md-task-item')
          const box = new state.Token('html_inline', '', 0)
          box.content = `<input class="md-task-box" type="checkbox" disabled${checked ? ' checked' : ''} aria-label="${checked ? 'Completed' : 'Incomplete'}" />`
          children?.unshift(box)
        }
      }
    }
  })

  md.core.ruler.after('wwwss_task_lists', 'wwwss_callouts', state => {
    const tokens = state.tokens
    for (let i = 0; i < tokens.length - 2; i++) {
      if (
        tokens[i].type === 'blockquote_open' &&
        tokens[i + 1].type === 'paragraph_open' &&
        tokens[i + 2].type === 'inline'
      ) {
        const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\r?\n|\s+)?/i.exec(tokens[i + 2].content)
        if (match) {
          const kind = match[1].toUpperCase()
          if (!CALLOUT_TYPES.has(kind)) continue
          tokens[i].attrJoin('class', `md-callout md-callout-${kind.toLowerCase()}`)
          tokens[i].attrSet('data-callout', kind)
          const inlineChildren = tokens[i + 2].children
          const firstChild = inlineChildren?.[0]
          if (firstChild && firstChild.type === 'text') {
            firstChild.content = firstChild.content.replace(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i, '')
            if (!firstChild.content && inlineChildren?.[1]?.type === 'softbreak') {
              inlineChildren.splice(0, 2)
            }
          }
          const badge = new state.Token('html_inline', '', 0)
          badge.content = `<span class="md-callout-label">${kind}</span>`
          inlineChildren?.unshift(badge)
        }
      }
    }
  })

  md.core.ruler.after('wwwss_callouts', 'wwwss_headings_toc', state => {
    const toc: TocItem[] = []
    const counts = new Map<string, number>()
    const tokens = state.tokens
    for (let i = 0; i < tokens.length - 1; i++) {
      if (tokens[i].type === 'heading_open' && tokens[i + 1].type === 'inline') {
        const level = Number(tokens[i].tag.slice(1))
        const plain = tokens[i + 1].children
          ? tokens[i + 1].children!
              .filter(c => c.type === 'text' || c.type === 'code_inline')
              .map(c => c.content)
              .join('')
          : tokens[i + 1].content
        const id = slugifyHeading(plain, counts)
        tokens[i].attrSet('id', id)
        if (level >= 2 && level <= 4) toc.push({ level, id, text: plain.trim() })
      }
    }
    state.env.toc = toc
  })

  // Standalone images with meaningful alt -> architectural <figure class="md-figure"> + FIG.XX caption
  md.core.ruler.after('wwwss_headings_toc', 'wwwss_figures', state => {
    const tokens = state.tokens
    let figIndex = 0
    for (let i = 0; i < tokens.length - 2; i++) {
      if (
        tokens[i].type === 'paragraph_open' &&
        tokens[i + 1].type === 'inline' &&
        tokens[i + 2].type === 'paragraph_close' &&
        tokens[i + 1].children?.length === 1 &&
        tokens[i + 1].children![0].type === 'image'
      ) {
        const prevType = i > 0 ? tokens[i - 1].type : ''
        if (
          prevType === 'list_item_open' ||
          prevType === 'td_open' ||
          prevType === 'th_open' ||
          prevType === 'blockquote_open'
        ) {
          continue
        }
        const imgTok = tokens[i + 1].children![0]
        const alt =
          (imgTok.children || [])
            .map(c => c.content)
            .join('')
            .trim() || String(imgTok.content || '').trim()
        if (!isMeaningfulCaption(alt)) continue
        figIndex += 1
        const figCode = `FIG.${String(figIndex).padStart(2, '0')}`
        tokens[i].tag = 'figure'
        tokens[i].attrJoin('class', 'md-figure')
        tokens[i + 2].tag = 'figure'
        const cap = new state.Token('html_inline', '', 0)
        cap.content = `<figcaption class="md-figcaption"><span class="md-fig-index">${figCode}</span><span class="md-fig-sep" aria-hidden="true">//</span><span class="md-fig-text">${escapeHtml(alt)}</span></figcaption>`
        tokens[i + 1].children!.push(cap)
      }
    }
  })

  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx]
    const { lang, title, highlight } = parseFenceMeta(token.info || '')
    const highlighted =
      lang && hljs.getLanguage(lang)
        ? hljs.highlight(token.content, { language: lang, ignoreIllegals: true }).value
        : escapeHtml(token.content)
    const lineCount = token.content.replace(/\r?\n$/, '').split(/\r?\n/).length
    const label = lang ? lang.toUpperCase() : 'TEXT'
    const titleHtml = title ? `<span class="md-code-title">${escapeHtml(title)}</span>` : ''
    const titleAttr = title ? ` data-title="${escapeHtml(title)}"` : ''
    const hlAttr = highlight ? ` data-highlight="${escapeHtml(highlight)}"` : ''
    return `<div class="md-code-block" data-lang="${escapeHtml(lang)}"${titleAttr}${hlAttr} data-lines="${lineCount}"><div class="md-code-head"><div class="md-code-ident"><span class="md-code-lang">${escapeHtml(label)}</span>${titleHtml}</div></div><pre><code class="hljs language-${escapeHtml(lang || 'plaintext')}">${highlighted}</code></pre></div>`
  }

  return md
})()

const commentMd = (() => {
  const md = createBaseMd(true)
  md.disable(['image', 'html_block', 'html_inline'])

  md.core.ruler.after('block', 'wwwss_comment_heading_demote', state => {
    for (const tok of state.tokens) {
      if (tok.type === 'heading_open' || tok.type === 'heading_close') {
        const orig = Number(tok.tag.slice(1)) || 2
        const mapped = orig <= 2 ? 4 : orig === 3 ? 5 : 6
        tok.tag = `h${mapped}`
        if (tok.type === 'heading_open') {
          const tier = orig <= 1 ? 'md-c-h1' : orig === 2 ? 'md-c-h2' : orig === 3 ? 'md-c-h3' : 'md-c-h4'
          tok.attrJoin('class', tier)
        }
      }
    }
  })

  md.core.ruler.after('inline', 'wwwss_comment_task_lists', state => {
    const tokens = state.tokens
    for (let i = 2; i < tokens.length; i++) {
      if (
        tokens[i].type === 'inline' &&
        tokens[i - 1].type === 'paragraph_open' &&
        tokens[i - 2].type === 'list_item_open'
      ) {
        const match = /^\[([ xX])\]\s+/.exec(tokens[i].content)
        if (match) {
          const checked = match[1].toLowerCase() === 'x'
          tokens[i].content = tokens[i].content.slice(match[0].length)
          const children = tokens[i].children
          if (children && children[0]?.type === 'text') {
            children[0].content = children[0].content.replace(/^\[([ xX])\]\s+/, '')
          }
          tokens[i - 2].attrJoin('class', 'md-task-item')
          const box = new state.Token('html_inline', '', 0)
          box.content = `<input class="md-task-box" type="checkbox" disabled${checked ? ' checked' : ''} aria-label="${checked ? 'Completed' : 'Incomplete'}" />`
          children?.unshift(box)
        }
      }
    }
  })

  return md
})()

export function renderClientMarkdown(source: string): { html: string; toc: TocItem[] } {
  const defs = new Map<string, string>()
  const lines = String(source || '').split(/\r?\n/)
  const bodyLines: string[] = []
  let inFence = false
  for (const line of lines) {
    if (/^\s*(?:```|~~~)/.test(line)) {
      inFence = !inFence
      bodyLines.push(line)
      continue
    }
    if (!inFence) {
      const defMatch = /^\[\^([a-zA-Z0-9_-]{1,32})\]:\s+(.+)$/.exec(line)
      if (defMatch) {
        defs.set(defMatch[1], defMatch[2].trim())
        continue
      }
    }
    bodyLines.push(line)
  }

  const ordered: Array<{ id: string; index: number; text: string }> = []
  const seen = new Map<string, number>()
  let fnMd = source
  if (defs.size > 0) {
    let fenceFlag = false
    fnMd = bodyLines
      .map(line => {
        if (/^\s*(?:```|~~~)/.test(line)) {
          fenceFlag = !fenceFlag
          return line
        }
        if (fenceFlag) return line
        return line.replace(/(`[^`]*`)|\[\^([a-zA-Z0-9_-]{1,32})\]/g, (full, inlineCode: string | undefined, id: string | undefined) => {
          if (inlineCode || !id) return full
          if (!defs.has(id)) return full
          if (!seen.has(id)) {
            seen.set(id, ordered.length + 1)
            ordered.push({ id, index: ordered.length + 1, text: defs.get(id)! })
          }
          return `%%FNREF_${seen.get(id)}_${id}%%`
        })
      })
      .join('\n')
  }

  const { markdown, blocks: mathBlocks, inlines: mathInlines } = preprocessMath(fnMd)
  const env: { toc?: TocItem[] } = {}
  let html = articleMd.render(markdown, env)
  html = hydrateMathTokens(html, mathBlocks, mathInlines)
  if (ordered.length > 0) {
    html = html.replace(/%%FNREF_(\d+)_([a-zA-Z0-9_-]+)%%/g, (_m: string, idx: string, id: string) => {
      const safeId = escapeHtml(id)
      return `<sup class="md-fn-ref" id="fnref-${safeId}" data-fn-id="${safeId}"><a href="#fn-${safeId}">[${idx}]</a></sup>`
    })
    const items = ordered
      .map(fn => {
        const rendered = commentMd.renderInline(fn.text)
        const safeId = escapeHtml(fn.id)
        return `<li id="fn-${safeId}" data-fn-body="1"><span class="md-fn-content">${rendered}</span> <a class="md-fn-back" href="#fnref-${safeId}" aria-label="Back to reference">${FN_BACK_SVG}</a></li>`
      })
      .join('')
    html += `<section class="md-footnotes" aria-label="Footnotes"><ol>${items}</ol></section>`
  }
  return { html: hydrateSwissEmojisOutsideCode(html), toc: env.toc || [] }
}

const EMOJI_TOKEN_RE = SWISS_EMOJI_TOKEN_RE

const SWISS_SVG_ATTR = 'viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" class="sw-ico"'
const FN_BACK_SVG = `<svg ${SWISS_SVG_ATTR} width="11" height="11"><path d="M12.5 3.5v5.5H3.6M6.5 6.2 3.5 9l3 2.8"/></svg>`
const FN_DOWN_SVG = `<svg ${SWISS_SVG_ATTR} width="11" height="11"><path d="M8 3v9.6M4 8.8l4 4 4-4"/></svg>`
const FN_UP_SVG = `<svg ${SWISS_SVG_ATTR} width="11" height="11"><path d="M8 13V3.4M4 7.2 8 3.2l4 4"/></svg>`
const FN_CLOSE_SVG = `<svg ${SWISS_SVG_ATTR} width="11" height="11"><path d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5"/></svg>`

/** Hydrate :code: Swiss vector emojis in HTML string while skipping <pre>, <code>, and tags */
export function hydrateSwissEmojisOutsideCode(html: string): string {
  if (!html || !html.includes(':')) return html
  const parts = html.split(/(<[^>]+>)/g)
  let codeDepth = 0
  return parts
    .map(part => {
      if (part.startsWith('<')) {
        if (/^<(?:pre|code)\b/i.test(part)) codeDepth++
        else if (/^<\/(?:pre|code)\b/i.test(part)) codeDepth = Math.max(0, codeDepth - 1)
        return part
      }
      if (codeDepth > 0 || !part.includes(':')) return part
      return part.replace(EMOJI_TOKEN_RE, (full, code: string) => {
        const def = SWISS_EMOJI_MAP.get(code)
        if (!def) return full
        return renderSwissEmojiHtml(def, 18)
      })
    })
    .join('')
}

function hydrateSwissEmojisInDom(container: HTMLElement) {
  const rawLang = typeof document !== 'undefined' ? document.documentElement.dataset.lang : undefined
  const docLang: Language = isSupportedLanguage(rawLang) ? rawLang : 'zh'
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  const targets: Text[] = []
  let node = walker.nextNode()
  while (node) {
    const text = node.nodeValue || ''
    if (text.includes(':')) {
      const parent = node.parentElement
      if (parent && !parent.closest('pre, code, script, style, textarea, .sw-emj')) {
        targets.push(node as Text)
      }
    }
    node = walker.nextNode()
  }
  for (const textNode of targets) {
    const raw = textNode.nodeValue || ''
    EMOJI_TOKEN_RE.lastIndex = 0
    let match: RegExpExecArray | null
    let lastIdx = 0
    let matchedAny = false
    const frag = document.createDocumentFragment()
    while ((match = EMOJI_TOKEN_RE.exec(raw)) !== null) {
      const def = SWISS_EMOJI_MAP.get(match[1])
      if (!def) continue
      matchedAny = true
      if (match.index > lastIdx) {
        frag.appendChild(document.createTextNode(raw.slice(lastIdx, match.index)))
      }
      const label = getSwissEmojiLabel(def.code, docLang)
      const span = document.createElement('span')
      if (def.src) {
        span.className = 'sw-emj sw-emj-sticker is-animated'
        span.setAttribute('role', 'img')
        span.setAttribute('aria-label', label)
        const img = document.createElement('img')
        img.className = 'sw-emj-img'
        img.src = def.src
        img.width = 40
        img.height = 40
        img.alt = label
        img.loading = 'lazy'
        img.decoding = 'async'
        img.draggable = false
        span.appendChild(img)
      } else {
        span.className = def.anim ? 'sw-emj is-animated' : 'sw-emj'
        span.setAttribute('role', 'img')
        span.setAttribute('aria-label', label)
        span.innerHTML = `<svg class="${getSwissEmojiSvgClass(def)}" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">${def.svgInner || ''}</svg>`
      }
      frag.appendChild(span)
      lastIdx = match.index + match[0].length
    }
    if (matchedAny) {
      if (lastIdx < raw.length) frag.appendChild(document.createTextNode(raw.slice(lastIdx)))
      textNode.replaceWith(frag)
    }
  }
}

export function renderClientCommentMarkdown(source: string): string {
  const { markdown, blocks, inlines } = preprocessMath(String(source || ''))
  return hydrateMathTokens(commentMd.render(markdown), blocks, inlines)
}

export interface ProseEnhanceLabels {
  copy: string
  copied: string
  copyHeadingAria?: string
  footnoteLabel?: string
  wrap?: string
  unwrap?: string
  expandLines?: (total: number) => string
  collapseLines?: string
  diagramTab?: string
  sourceTab?: string
  diagramBadge?: string
  detailsFallback?: string
}

const FOLD_LINE_THRESHOLD = 26

/**
 * Enhances server-rendered or client-rendered HTML inside an article container:
 * - Upgrades ```mermaid / ```diagram flowcharts into native Swiss SVG diagrams with source toggle
 * - Applies highlight.js coloring, tabular line numbers, Vermilion focus lines, WRAP & long-code fold
 * - Mounts Swiss Industrial copy buttons in every code header
 */
export function enhanceProseDom(
  container: HTMLElement,
  labels: ProseEnhanceLabels,
  onOpenLightbox?: (
    src: string,
    alt: string,
    index: number,
    all: Array<{ src: string; alt: string }>,
  ) => void,
  onCopyAnchor?: () => void,
) {
  const wrapText = labels.wrap || 'WRAP'
  const unwrapText = labels.unwrap || 'NOWRAP'
  const expandFn = labels.expandLines || ((n: number) => `Expand all ${n} lines`)
  const collapseText = labels.collapseLines || 'Collapse code'
  const diagramTabLabel = labels.diagramTab || 'DIAGRAM'
  const sourceTabLabel = labels.sourceTab || 'SOURCE'
  const diagramBadgeLabel = labels.diagramBadge || 'FLOWCHART'

  if (labels.detailsFallback) {
    container.querySelectorAll<HTMLElement>('details.md-details > summary').forEach(sum => {
      if (sum.dataset.defaultSummary === '1' || sum.textContent?.trim() === '展开详情') {
        sum.dataset.defaultSummary = '1'
        sum.textContent = labels.detailsFallback!
      }
    })
  }

  const blocks = container.querySelectorAll<HTMLElement>('.md-code-block')
  blocks.forEach(block => {
    const codeEl = block.querySelector<HTMLElement>('pre > code')
    const head = block.querySelector<HTMLElement>('.md-code-head')
    const lang = (block.dataset.lang || '').toLowerCase()

    // Capture pristine source code once before line wrapping mutates DOM
    let rawSource = rawCodeStore.get(block)
    if (rawSource === undefined) {
      rawSource = codeEl?.textContent || ''
      rawCodeStore.set(block, rawSource)
    }

    // 1. Native zero-dep Swiss SVG Flowchart upgrade OR lazy full Mermaid (sequence/state/class/ER/gantt/pie/subgraph)
    if ((lang === 'mermaid' || lang === 'diagram') && !block.dataset.diagramChecked) {
      block.dataset.diagramChecked = '1'
      const hasSubgraph = /^\s*subgraph\b/im.test(rawSource)
      const rendered = !hasSubgraph ? renderSwissFlowchartSvg(rawSource) : null
      if (rendered) {
        block.dataset.diagramBound = '1'
        block.classList.add('md-diagram-card')
        const langEl = head?.querySelector<HTMLElement>('.md-code-lang')
        if (langEl) langEl.textContent = diagramBadgeLabel
        const canvas = document.createElement('div')
        canvas.className = 'md-diagram-canvas'
        canvas.innerHTML = rendered.svg
        const preEl = block.querySelector('pre')
        if (preEl) {
          preEl.classList.add('md-diagram-source')
          block.insertBefore(canvas, preEl)
        }
      } else if (lang === 'mermaid') {
        void import('./mermaidHydrator').then((m) =>
          m.mountLazyMermaidDiagram(block, rawSource, {
            diagramTab: diagramTabLabel,
            sourceTab: sourceTabLabel,
            diagramBadge: diagramBadgeLabel,
          }),
        )
      }
    }

    // 2. Syntax highlight + line-number, focus-line & Git diff (+/-) wrapping
    if (codeEl && !block.dataset.linesWrapped) {
      block.dataset.linesWrapped = '1'
      let highlightedHtml = codeEl.innerHTML
      if (!codeEl.classList.contains('hljs')) {
        if (lang && hljs.getLanguage(lang)) {
          highlightedHtml = hljs.highlight(rawSource, { language: lang, ignoreIllegals: true }).value
        } else {
          highlightedHtml = escapeHtml(rawSource)
        }
        codeEl.classList.add('hljs')
      }

      const hlLines = parseHighlightRanges(block.dataset.highlight || '')
      const splitLines = splitHighlightedLines(highlightedHtml)
      const rawLines = rawSource.replace(/\r?\n$/, '').split(/\r?\n/)
      const isDiff = lang === 'diff' || lang === 'patch'
      const lineCount = splitLines.length
      block.dataset.lines = String(lineCount)

      if (lineCount >= 2 || hlLines.size > 0 || isDiff) {
        block.classList.add('has-line-numbers')
        if (isDiff) block.classList.add('is-diff-block')
        codeEl.innerHTML = splitLines
          .map((lineHtml, idx) => {
            const rawLine = rawLines[idx] ?? ''
            let diffCls = ''
            if (isDiff) {
              if (rawLine.startsWith('+') && !rawLine.startsWith('+++')) diffCls = ' is-diff-add'
              else if (rawLine.startsWith('-') && !rawLine.startsWith('---')) diffCls = ' is-diff-del'
              else if (rawLine.startsWith('@@')) diffCls = ' is-diff-hunk'
            }
            return `<span class="md-code-line${hlLines.has(idx + 1) ? ' is-highlight' : ''}${diffCls}" data-line="${idx + 1}">${lineHtml || ' '}</span>`
          })
          .join('\n')
      } else {
        codeEl.innerHTML = highlightedHtml
      }
    }

    // 3. Header controls (Diagram/Source toggle, WRAP toggle, COPY button)
    if (head) {
      let tools = head.querySelector<HTMLElement>('.md-code-tools')
      if (!tools) {
        tools = document.createElement('div')
        tools.className = 'md-code-tools'
        head.appendChild(tools)
      }

      if (block.dataset.diagramBound === '1') {
        let diagBtn = tools.querySelector<HTMLButtonElement>('.md-diag-toggle')
        if (!diagBtn) {
          diagBtn = document.createElement('button')
          diagBtn.type = 'button'
          diagBtn.className = 'md-code-copy md-diag-toggle'
          diagBtn.addEventListener('click', () => {
            const showingSource = block.classList.toggle('is-source')
            diagBtn!.textContent = showingSource
              ? diagBtn!.dataset.lblDiagram || diagramTabLabel
              : diagBtn!.dataset.lblSource || sourceTabLabel
            diagBtn!.setAttribute('aria-pressed', String(showingSource))
          })
          tools.appendChild(diagBtn)
        }
        diagBtn.dataset.lblDiagram = diagramTabLabel
        diagBtn.dataset.lblSource = sourceTabLabel
        diagBtn.textContent = block.classList.contains('is-source') ? diagramTabLabel : sourceTabLabel
        const langEl = head.querySelector<HTMLElement>('.md-code-lang')
        if (langEl) langEl.textContent = diagramBadgeLabel
      } else {
        let wrapBtn = tools.querySelector<HTMLButtonElement>('.md-code-wrap-btn')
        if (!wrapBtn) {
          wrapBtn = document.createElement('button')
          wrapBtn.type = 'button'
          wrapBtn.className = 'md-code-copy md-code-wrap-btn'
          wrapBtn.setAttribute('aria-pressed', 'false')
          wrapBtn.addEventListener('click', () => {
            const wrapped = block.classList.toggle('is-wrapped')
            wrapBtn!.textContent = wrapped
              ? wrapBtn!.dataset.lblUnwrap || unwrapText
              : wrapBtn!.dataset.lblWrap || wrapText
            wrapBtn!.classList.toggle('is-active', wrapped)
            wrapBtn!.setAttribute('aria-pressed', String(wrapped))
          })
          tools.appendChild(wrapBtn)
        }
        wrapBtn.dataset.lblWrap = wrapText
        wrapBtn.dataset.lblUnwrap = unwrapText
        wrapBtn.textContent = block.classList.contains('is-wrapped') ? unwrapText : wrapText
      }

      let copyBtn = tools.querySelector<HTMLButtonElement>('.md-code-copy:not(.md-code-wrap-btn):not(.md-diag-toggle)')
      if (!copyBtn) {
        copyBtn = document.createElement('button')
        copyBtn.type = 'button'
        copyBtn.className = 'md-code-copy'
        copyBtn.textContent = labels.copy
        copyBtn.addEventListener('click', async () => {
          const text = rawCodeStore.get(block) ?? codeEl?.textContent ?? ''
          try {
            await navigator.clipboard.writeText(text)
            copyBtn!.textContent = copyBtn!.dataset.lblCopied || labels.copied
            copyBtn!.classList.add('is-copied')
            window.setTimeout(() => {
              copyBtn!.textContent = copyBtn!.dataset.lblCopy || labels.copy
              copyBtn!.classList.remove('is-copied')
            }, 1600)
          } catch {
            /* ignore */
          }
        })
        tools.appendChild(copyBtn)
      }
      copyBtn.dataset.lblCopy = labels.copy
      copyBtn.dataset.lblCopied = labels.copied
      if (!copyBtn.classList.contains('is-copied')) copyBtn.textContent = labels.copy
    }

    // 4. Auto-fold very long code blocks (> 26 lines) with Swiss expand bar
    const totalLines = Number(block.dataset.lines || '0')
    if (totalLines > FOLD_LINE_THRESHOLD && block.dataset.diagramBound !== '1') {
      let foldBtn = block.querySelector<HTMLButtonElement>('.md-code-fold-btn')
      const setFoldHtml = (btn: HTMLButtonElement, isCollapsed: boolean) => {
        const text = isCollapsed
          ? btn.dataset.lblExpand || expandFn(totalLines)
          : btn.dataset.lblCollapse || collapseText
        btn.innerHTML = `<span>${escapeHtml(text)}</span> ${isCollapsed ? FN_DOWN_SVG : FN_UP_SVG}`
      }
      if (!foldBtn) {
        block.classList.add('is-collapsible', 'is-collapsed')
        foldBtn = document.createElement('button')
        foldBtn.type = 'button'
        foldBtn.className = 'md-code-fold-btn'
        foldBtn.setAttribute('aria-expanded', 'false')
        foldBtn.addEventListener('click', () => {
          const collapsed = block.classList.toggle('is-collapsed')
          foldBtn!.setAttribute('aria-expanded', String(!collapsed))
          setFoldHtml(foldBtn!, collapsed)
        })
        block.appendChild(foldBtn)
      }
      foldBtn.dataset.lblExpand = expandFn(totalLines)
      foldBtn.dataset.lblCollapse = collapseText
      setFoldHtml(foldBtn, block.classList.contains('is-collapsed'))
    }
  })

  // Mount crisp deep-link # anchor buttons on section headings
  const headings = container.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]')
  headings.forEach(heading => {
    if (heading.querySelector('.md-heading-anchor')) return
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'md-heading-anchor'
    btn.textContent = '#'
    btn.setAttribute('aria-label', labels.copyHeadingAria || 'Copy link to section')
    btn.addEventListener('click', async e => {
      e.preventDefault()
      const url = `${window.location.origin}${window.location.pathname}#${encodeURIComponent(heading.id)}`
      window.history.replaceState(null, '', `#${encodeURIComponent(heading.id)}`)
      try {
        await navigator.clipboard.writeText(url)
        onCopyAnchor?.()
      } catch {
        /* ignore */
      }
    })
    heading.appendChild(btn)
  })

  // Render crisp 0px architectural swatch squares before inline hex color tokens (e.g. `#FF4D00`)
  const inlineCodes = container.querySelectorAll<HTMLElement>(':not(pre) > code')
  inlineCodes.forEach(codeEl => {
    if (codeEl.dataset.hexBound) return
    const raw = (codeEl.textContent || '').trim()
    if (!/^#[0-9a-fA-F]{6}$/.test(raw)) return
    codeEl.dataset.hexBound = '1'
    codeEl.classList.add('md-hex-code')
    const chip = document.createElement('span')
    chip.className = 'md-hex-swatch'
    chip.style.backgroundColor = raw
    chip.setAttribute('aria-hidden', 'true')
    codeEl.prepend(chip)
  })

  // Hydrate bespoke 2-tone Swiss vector emoji shortcodes (:smile:, :fire:, etc.) outside code blocks
  hydrateSwissEmojisInDom(container)

  // Interactive inline spoiler reveal (||hidden||)
  container.querySelectorAll<HTMLElement>('.md-inline-spoiler').forEach(el => {
    if (el.dataset.spoilerBound) return
    el.dataset.spoilerBound = '1'
    const toggle = () => el.classList.toggle('is-revealed')
    el.addEventListener('click', toggle)
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        toggle()
      }
    })
  })

  // Normalize same-site SPA links (including historical stored HTML) so they never force new-tab reloads
  container.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(anchor => {
    if (
      anchor.hasAttribute('download') ||
      anchor.classList.contains('md-heading-anchor') ||
      anchor.closest('sup.md-fn-ref')
    ) {
      return
    }
    const internal = resolveSpaInternalHref(anchor.getAttribute('href'))
    if (!internal) return
    if (anchor.getAttribute('target') === '_blank') {
      anchor.removeAttribute('target')
    }
    const rel = anchor.getAttribute('rel')
    if (rel && /\bnofollow\b/i.test(rel)) {
      anchor.removeAttribute('rel')
    }
    anchor.dataset.spaLink = '1'
  })

  // Mount Swiss Footnote Hover Popovers on inline [^id] references
  bindFootnotePopovers(container, labels.footnoteLabel || 'NOTE')

  if (onOpenLightbox) {
    const imgs = container.querySelectorAll<HTMLImageElement>('img:not(.sw-emj-img)')
    imgs.forEach(img => {
      if (img.dataset.lbBound) return
      img.dataset.lbBound = '1'
      img.classList.add('md-zoomable')
      img.addEventListener('click', () => {
        const list = Array.from(container.querySelectorAll<HTMLImageElement>('img:not(.sw-emj-img)'))
        const idx = Math.max(0, list.indexOf(img))
        const all = list.map(el => ({
          src: el.currentSrc || el.getAttribute('src') || el.src,
          alt: el.alt || '',
        }))
        onOpenLightbox(all[idx]?.src || img.currentSrc || img.src, img.alt || '', idx, all)
      })
    })
  }
}

let fnPopoverEl: HTMLDivElement | null = null
let fnHideTimer: number | null = null
let fnOutsideBound = false

function hideFootnotePopover() {
  if (fnHideTimer) {
    window.clearTimeout(fnHideTimer)
    fnHideTimer = null
  }
  if (fnPopoverEl) {
    fnPopoverEl.style.display = 'none'
    fnPopoverEl.classList.remove('is-touch')
  }
}

function ensureFootnotePopover(): HTMLDivElement {
  if (fnPopoverEl && document.body.contains(fnPopoverEl)) return fnPopoverEl
  const el = document.createElement('div')
  el.className = 'md-fn-popover'
  el.setAttribute('role', 'tooltip')
  el.style.display = 'none'
  el.addEventListener('mouseenter', () => {
    if (fnHideTimer) {
      window.clearTimeout(fnHideTimer)
      fnHideTimer = null
    }
  })
  el.addEventListener('mouseleave', () => {
    if (!el.classList.contains('is-touch')) {
      el.style.display = 'none'
    }
  })
  document.body.appendChild(el)
  if (!fnOutsideBound) {
    fnOutsideBound = true
    document.addEventListener('pointerdown', e => {
      if (!fnPopoverEl || fnPopoverEl.style.display === 'none') return
      const target = e.target as HTMLElement | null
      if (target && (fnPopoverEl.contains(target) || target.closest('sup.md-fn-ref'))) return
      hideFootnotePopover()
    })
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') hideFootnotePopover()
    })
  }
  fnPopoverEl = el
  return el
}

function bindFootnotePopovers(container: HTMLElement, footnoteLabel: string) {
  container.dataset.fnLabel = footnoteLabel
  const refs = container.querySelectorAll<HTMLElement>('sup.md-fn-ref')
  refs.forEach(sup => {
    if (sup.dataset.fnBound) return
    sup.dataset.fnBound = '1'
    const anchor = sup.querySelector<HTMLAnchorElement>('a')
    if (!anchor) return

    const show = (touchMode = false) => {
      if (fnHideTimer) {
        window.clearTimeout(fnHideTimer)
        fnHideTimer = null
      }
      const href = anchor.getAttribute('href') || ''
      if (!href.startsWith('#fn-')) return
      const targetId = href.slice(1)
      const li = container.querySelector<HTMLElement>(`#${CSS.escape(targetId)}`)
      if (!li) return
      const contentSpan = li.querySelector<HTMLElement>('.md-fn-content')
      let bodyHtml = ''
      if (contentSpan) {
        bodyHtml = contentSpan.innerHTML
      } else {
        const clone = li.cloneNode(true) as HTMLElement
        clone.querySelector('.md-fn-back')?.remove()
        bodyHtml = clone.innerHTML
      }
      const pop = ensureFootnotePopover()
      const idxLabel = anchor.textContent || '[*]'
      const activeLabel = container.dataset.fnLabel || 'NOTE'
      pop.innerHTML = `<div class="md-fn-pop-head"><span>${escapeHtml(activeLabel)} ${escapeHtml(idxLabel)}</span>${
        touchMode
          ? `<span class="md-fn-pop-acts"><button type="button" class="md-fn-pop-jump" aria-label="Jump to footnote">${FN_DOWN_SVG}</button><button type="button" class="md-fn-pop-close" aria-label="Close">${FN_CLOSE_SVG}</button></span>`
          : ''
      }</div><div class="md-fn-pop-body">${bodyHtml}</div>`
      pop.classList.toggle('is-touch', touchMode)
      pop.style.display = 'block'

      if (touchMode) {
        pop.style.width = ''
        pop.style.left = ''
        pop.style.top = ''
        pop.querySelector('.md-fn-pop-close')?.addEventListener('click', hideFootnotePopover)
        pop.querySelector('.md-fn-pop-jump')?.addEventListener('click', () => {
          hideFootnotePopover()
          li.scrollIntoView({ behavior: 'smooth', block: 'center' })
        })
        return
      }

      const rect = anchor.getBoundingClientRect()
      const pw = Math.min(340, window.innerWidth - 24)
      pop.style.width = `${pw}px`
      const ph = pop.offsetHeight || 76
      let left = rect.left + rect.width / 2 - pw / 2
      left = Math.max(12, Math.min(left, window.innerWidth - pw - 12))
      const top = rect.top > ph + 16 ? rect.top - ph - 8 : rect.bottom + 8
      pop.style.left = `${Math.round(left)}px`
      pop.style.top = `${Math.round(top)}px`
    }

    const hide = () => {
      if (fnPopoverEl?.classList.contains('is-touch')) return
      if (fnHideTimer) window.clearTimeout(fnHideTimer)
      fnHideTimer = window.setTimeout(() => {
        if (fnPopoverEl && !fnPopoverEl.classList.contains('is-touch')) {
          fnPopoverEl.style.display = 'none'
        }
      }, 160)
    }

    anchor.addEventListener('mouseenter', () => {
      if (window.matchMedia?.('(pointer: coarse)').matches) return
      show(false)
    })
    anchor.addEventListener('focus', () => {
      if (window.matchMedia?.('(pointer: coarse)').matches) return
      show(false)
    })
    anchor.addEventListener('mouseleave', hide)
    anchor.addEventListener('blur', hide)
    anchor.addEventListener('click', e => {
      if (window.matchMedia?.('(pointer: coarse)').matches) {
        e.preventDefault()
        show(true)
      }
    })
  })
}
