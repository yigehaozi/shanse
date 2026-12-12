import { Extension, Node, mergeAttributes } from '@tiptap/core'
import Code from '@tiptap/extension-code'
import CodeBlock from '@tiptap/extension-code-block'
import Image from '@tiptap/extension-image'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PmNode } from '@tiptap/pm/model'

/** Allow inline code to coexist with links and emphasis (e.g. [`/logo.svg`](/logo.svg), **`node:sqlite`**) */
export const SwissInlineCode = Code.extend({
  excludes: '',
})
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { SWISS_EMOJI_MAP, SwissEmojiGraphic } from '../guestbook/swissEmojis'
import { ArrowUpRightIcon } from '../components/SwissIcons'

export const CODE_LANGUAGES = [
  { value: '', label: 'TEXT' },
  { value: 'ts', label: 'TS' },
  { value: 'tsx', label: 'TSX' },
  { value: 'js', label: 'JS' },
  { value: 'bash', label: 'BASH' },
  { value: 'python', label: 'PYTHON' },
  { value: 'sql', label: 'SQL' },
  { value: 'css', label: 'CSS' },
  { value: 'html', label: 'HTML' },
  { value: 'json', label: 'JSON' },
  { value: 'yaml', label: 'YAML' },
  { value: 'nginx', label: 'NGINX' },
  { value: 'docker', label: 'DOCKER' },
  { value: 'go', label: 'GO' },
  { value: 'rust', label: 'RUST' },
  { value: 'diff', label: 'DIFF' },
  { value: 'md', label: 'MD' },
  { value: 'mermaid', label: 'MERMAID' },
] as const

export const CALLOUT_KINDS = [
  { value: 'NOTE', label: 'NOTE · 信息' },
  { value: 'TIP', label: 'TIP · 技巧' },
  { value: 'IMPORTANT', label: 'IMPORTANT · 重要' },
  { value: 'WARNING', label: 'WARNING · 警告' },
  { value: 'CAUTION', label: 'CAUTION · 警示' },
] as const

/* ── 1. Swiss Callout Node (> [!NOTE|TIP|IMPORTANT|WARNING|CAUTION]) ── */
function CalloutNodeView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const kind = String(node.attrs.kind || 'NOTE').toUpperCase()

  const unwrapCallout = () => {
    if (typeof getPos !== 'function') return
    const pos = getPos()
    if (typeof pos !== 'number') return
    editor
      .chain()
      .focus()
      .setNodeSelection(pos)
      .lift('callout')
      .run()
  }

  return (
    <NodeViewWrapper className={`se-callout se-callout-${kind.toLowerCase()}`} data-callout={kind}>
      <div className="se-node-bar" contentEditable={false}>
        <div className="se-callout-pills">
          {CALLOUT_KINDS.map(item => (
            <button
              key={item.value}
              type="button"
              className={`se-mini-pill${kind === item.value ? ' is-active' : ''}`}
              onClick={() => updateAttributes({ kind: item.value })}
            >
              {item.value}
            </button>
          ))}
        </div>
        <button type="button" className="se-mini-act" title="转为普通正文" onClick={unwrapCallout}>
          取消框
        </button>
      </div>
      <NodeViewContent className="se-callout-content" />
    </NodeViewWrapper>
  )
}

export const SwissCallout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      kind: {
        default: 'NOTE',
        parseHTML: el => (el.getAttribute('data-callout') || 'NOTE').toUpperCase(),
        renderHTML: attrs => ({ 'data-callout': attrs.kind }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout"]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout' }), 0]
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView)
  },
})

/* ── 2. Swiss Collapsible Details Block (:::details Summary ... :::) ── */
function DetailsNodeView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const summary = String(node.attrs.summary || '展开详情')

  return (
    <NodeViewWrapper className="se-details">
      <div className="se-details-head" contentEditable={false}>
        <span className="se-details-tag">折叠面板</span>
        <input
          type="text"
          className="se-details-input"
          value={summary}
          placeholder="输入折叠标题…"
          onChange={e => updateAttributes({ summary: e.target.value })}
          onKeyDown={e => e.stopPropagation()}
        />
        <button type="button" className="se-mini-act is-danger" title="删除折叠面板" onClick={deleteNode}>
          删除
        </button>
      </div>
      <NodeViewContent className="se-details-body" />
    </NodeViewWrapper>
  )
}

export const SwissDetails = Node.create({
  name: 'detailsBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      summary: {
        default: '展开详情',
        parseHTML: el => el.getAttribute('data-summary') || '展开详情',
        renderHTML: attrs => ({ 'data-summary': attrs.summary }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="details"]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'details' }), 0]
  },

  addNodeView() {
    return ReactNodeViewRenderer(DetailsNodeView)
  },
})

/* ── 3. Inline 2-Tone Swiss Vector Emoji Node (:smile:, :fire:, ...) ── */
function EmojiNodeView({ node, selected }: NodeViewProps) {
  const code = String(node.attrs.code || '')
  const def = SWISS_EMOJI_MAP.get(code)

  return (
    <NodeViewWrapper as="span" className={`se-emoji-node${selected ? ' is-selected' : ''}`} contentEditable={false}>
      {def ? (
        <span
          className={def.src ? 'sw-emj sw-emj-sticker is-animated' : def.anim ? 'sw-emj is-animated' : 'sw-emj'}
          role="img"
          aria-label={def.zh}
        >
          <SwissEmojiGraphic item={def} size={def.src ? 34 : 18} />
        </span>
      ) : (
        <span>:{code}:</span>
      )}
    </NodeViewWrapper>
  )
}

export const SwissEmojiNode = Node.create({
  name: 'swissEmoji',
  inline: true,
  group: 'inline',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      code: {
        default: 'smile',
        parseHTML: el => el.getAttribute('data-swiss-emoji') || 'smile',
        renderHTML: attrs => ({ 'data-swiss-emoji': attrs.code }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-swiss-emoji]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes)]
  },

  addNodeView() {
    return ReactNodeViewRenderer(EmojiNodeView)
  },
})

/* ── 4. Swiss Code Block with Language, Filename Title & Highlight Lines ── */
function CodeBlockNodeView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const language = String(node.attrs.language || '')
  const title = String(node.attrs.title || '')
  const highlight = String(node.attrs.highlight || '')

  return (
    <NodeViewWrapper className="se-code-block">
      <div className="se-node-bar se-code-bar" contentEditable={false}>
        <div className="se-code-meta-inputs">
          <label className="se-code-lang-label">
            <span>CODE //</span>
            <select
              className="se-code-lang-select"
              aria-label="代码块语言"
              value={language}
              onChange={e => updateAttributes({ language: e.target.value })}
            >
              {CODE_LANGUAGES.map(lang => (
                <option key={lang.value || 'plain'} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>
          <input
            type="text"
            className="se-code-meta-input"
            aria-label="代码文件名或标题"
            placeholder="文件名（如 server/app.mjs）"
            value={title}
            onChange={e => updateAttributes({ title: e.target.value })}
            onKeyDown={e => e.stopPropagation()}
          />
          <input
            type="text"
            className="se-code-meta-input is-hl"
            aria-label="高亮行号"
            placeholder="高亮行（如 2,5-7）"
            value={highlight}
            onChange={e => updateAttributes({ highlight: e.target.value })}
            onKeyDown={e => e.stopPropagation()}
          />
        </div>
        <button type="button" className="se-mini-act is-danger" title="删除代码块" onClick={deleteNode}>
          删除
        </button>
      </div>
      <pre className="se-code-pre">
        <NodeViewContent as="code" />
      </pre>
    </NodeViewWrapper>
  )
}

export const SwissCodeBlock = CodeBlock.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      title: {
        default: '',
        parseHTML: el => el.getAttribute('data-title') || el.querySelector('code')?.getAttribute('data-title') || '',
        renderHTML: attrs => (attrs.title ? { 'data-title': String(attrs.title) } : {}),
      },
      highlight: {
        default: '',
        parseHTML: el => el.getAttribute('data-highlight') || el.querySelector('code')?.getAttribute('data-highlight') || '',
        renderHTML: attrs => (attrs.highlight ? { 'data-highlight': String(attrs.highlight) } : {}),
      },
    }
  },
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockNodeView)
  },
})

/* ── 5. Swiss Visual Image Block with Editable Caption & Quick Delete ── */
function ImageNodeView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const src = String(node.attrs.src || '')
  const alt = String(node.attrs.alt || '')

  return (
    <NodeViewWrapper className={`se-img-block${selected ? ' is-selected' : ''}`} contentEditable={false}>
      <div className="se-img-frame">
        <img src={src} alt={alt} />
      </div>
      <div className="se-img-bar">
        <span className="se-img-tag">IMG</span>
        <input
          type="text"
          className="se-img-alt"
          value={alt}
          placeholder="图片说明 / Alt 文本（点击放大时将显示在标题栏）"
          onChange={e => updateAttributes({ alt: e.target.value })}
          onKeyDown={e => e.stopPropagation()}
        />
        <a className="se-mini-act" href={src} target="_blank" rel="noreferrer">
          <span>原图</span> <ArrowUpRightIcon size={11} />
        </a>
        <button type="button" className="se-mini-act is-danger" onClick={deleteNode}>
          移除
        </button>
      </div>
    </NodeViewWrapper>
  )
}

export const SwissImageBlock = Image.extend({
  inline: false,
  group: 'block',
  draggable: true,

  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView)
  },
})

/* ── 6. Swiss Live Search Highlight Extension (ProseMirror Decorations) ── */
export interface DocSearchRange {
  from: number
  to: number
}

export interface SearchMeta {
  query: string
  caseSensitive: boolean
  activeIndex: number
}

interface SearchPluginState extends SearchMeta {
  matches: DocSearchRange[]
  decorations: DecorationSet
}

export const SWISS_SEARCH_KEY = new PluginKey<SearchPluginState>('swissSearch')

export function findDocSearchMatches(
  doc: PmNode,
  query: string,
  caseSensitive: boolean,
): DocSearchRange[] {
  if (!query) return []
  const needle = caseSensitive ? query : query.toLowerCase()
  const out: DocSearchRange[] = []

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    let blockText = ''
    const charPositions: number[] = []
    let cursor = pos + 1

    node.forEach(child => {
      if (child.isText && child.text) {
        const text = child.text
        for (let i = 0; i < text.length; i++) {
          blockText += text[i]
          charPositions.push(cursor + i)
        }
      } else {
        // Non-text inline leaf (emoji/hardBreak) acts as a boundary so matches never bridge across it
        blockText += '\uFFFC'
        charPositions.push(-1)
      }
      cursor += child.nodeSize
    })

    if (!blockText) return false
    const hay = caseSensitive ? blockText : blockText.toLowerCase()
    let fromIdx = 0
    while (fromIdx <= hay.length - needle.length) {
      const idx = hay.indexOf(needle, fromIdx)
      if (idx === -1) break
      const startPos = charPositions[idx]
      const endCharPos = charPositions[idx + needle.length - 1]
      if (startPos >= 0 && endCharPos >= 0) {
        out.push({ from: startPos, to: endCharPos + 1 })
      }
      fromIdx = idx + needle.length
    }
    return false
  })

  return out
}

function buildSearchState(doc: PmNode, meta: SearchMeta): SearchPluginState {
  const matches = meta.query ? findDocSearchMatches(doc, meta.query, meta.caseSensitive) : []
  const activeIndex =
    matches.length > 0 ? ((meta.activeIndex % matches.length) + matches.length) % matches.length : 0
  const decorations =
    matches.length > 0
      ? DecorationSet.create(
          doc,
          matches.map((m, idx) =>
            Decoration.inline(m.from, m.to, {
              class: idx === activeIndex ? 'se-search-hit is-current' : 'se-search-hit',
            }),
          ),
        )
      : DecorationSet.empty
  return { ...meta, activeIndex, matches, decorations }
}

export const SwissSearchHighlight = Extension.create({
  name: 'swissSearchHighlight',

  addProseMirrorPlugins() {
    return [
      new Plugin<SearchPluginState>({
        key: SWISS_SEARCH_KEY,
        state: {
          init: () => ({
            query: '',
            caseSensitive: false,
            activeIndex: 0,
            matches: [],
            decorations: DecorationSet.empty,
          }),
          apply(tr, prev, _oldState, newState) {
            const meta = tr.getMeta(SWISS_SEARCH_KEY) as SearchMeta | undefined
            if (meta) {
              return buildSearchState(newState.doc, meta)
            }
            if (tr.docChanged && prev.query) {
              return buildSearchState(newState.doc, {
                query: prev.query,
                caseSensitive: prev.caseSensitive,
                activeIndex: prev.activeIndex,
              })
            }
            return prev
          },
        },
        props: {
          decorations(state) {
            return SWISS_SEARCH_KEY.getState(state)?.decorations ?? DecorationSet.empty
          },
        },
      }),
    ]
  },
})
