import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableHeader from '@tiptap/extension-table-header'
import TableCell from '@tiptap/extension-table-cell'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  EmojiFaceIcon,
  EnterKeyIcon,
  FormatBulletListIcon,
  FormatOrderedListIcon,
  ImageFrameIcon,
  LinkChainIcon,
  OutlineIcon,
  QuoteMarksIcon,
  RedoIcon,
  SearchIcon,
  TaskCheckIcon,
  UndoIcon,
} from '../components/SwissIcons'
import EmojiPicker from '../guestbook/EmojiPicker'
import { hydrateKnownMentionsInHtml, rememberMentionCandidate } from '../blog/mentionRegistry'
import { GuestbookAvatar } from '../guestbook/shared'
import { SWISS_EMOJI_EXACT_RE, SWISS_EMOJI_MAP } from '../guestbook/swissEmojis'
import type { Language } from '../utils/languages'
import {
  CALLOUT_KINDS,
  CODE_LANGUAGES,
  SWISS_SEARCH_KEY,
  SwissCallout,
  SwissCodeBlock,
  SwissDetails,
  SwissEmojiNode,
  SwissImageBlock,
  SwissInlineCode,
  SwissSearchHighlight,
  findDocSearchMatches,
} from './editorExtensions'
import { editorJsonToMarkdown, markdownToEditorHtml } from './editorMarkdown'
import { getSwissEditorStrings } from './swissEditorI18n'
import '../blog/prose.css'
import './SwissRichEditor.css'

export type EditorViewMode = 'visual' | 'split' | 'source'

export interface SwissRichEditorHandle {
  insertImage: (url: string, alt?: string) => void
  focus: () => void
}

export interface EditorMentionCandidate {
  id: string
  username: string
  displayName: string
  avatarUrl?: string
  avatarFrame?: string
  roleLabel?: string
}

interface SwissRichEditorProps {
  value: string
  onChange: (nextMarkdown: string) => void
  language?: Language
  placeholder?: string
  uploading?: boolean
  onUploadFile?: (file: File) => Promise<{ url: string; alt: string } | null>
  onRequestMediaPicker?: () => void
  onSearchMentions?: (query: string) => Promise<EditorMentionCandidate[]>
  statusLeft?: string
  minHeight?: number
}

const MENTION_TRIGGER_RE = /(?:^|[\s(（[【,，。.;；:：!！?？])@([a-zA-Z0-9_\u4e00-\u9fa5-]{0,32})$/

const MODE_STORAGE_KEY = 'wwwss-editor-mode'
const MORE_STORAGE_KEY = 'wwwss-editor-more-open'

type OpenPopover = null | 'heading' | 'link' | 'image' | 'emoji' | 'code' | 'callout' | 'table' | 'color'

interface SlashItem {
  id: 'code' | 'diagram' | 'callout' | 'details' | 'table' | 'todo' | 'img' | 'math' | 'hr'
  cmd: string
  label: string
  hint: string
}

const SLASH_ITEMS: SlashItem[] = [
  { id: 'code', cmd: '/code', label: '代码块', hint: '带语言、文件名与行号高亮' },
  { id: 'diagram', cmd: '/diagram', label: '流程图 (SVG)', hint: 'Swiss 原生零依赖矢量拓扑图' },
  { id: 'callout', cmd: '/callout', label: '提示框 (Callout)', hint: 'NOTE / TIP / WARNING 标注块' },
  { id: 'details', cmd: '/details', label: '折叠面板', hint: ':::details 可展开补充说明' },
  { id: 'table', cmd: '/table', label: '数据表格 3×3', hint: '标准 GFM 网格表格' },
  { id: 'todo', cmd: '/todo', label: '任务清单', hint: '可勾选的复选待办列表' },
  { id: 'img', cmd: '/img', label: '插入图片', hint: '从媒体库选择或本地上传' },
  { id: 'math', cmd: '/math', label: '数学公式块', hint: '$$ ... $$ 块级工程公式' },
  { id: 'hr', cmd: '/hr', label: '水平分割线', hint: '章节硬切分隔线 (---)' },
]

const SWISS_SWATCH_PRESETS = ['#FF4D00', '#101010', '#FCFCFA', '#F0F0EA', '#71716A', '#2B8A57', '#D22B1E', '#2563EB']

function extractHeadings(md: string): Array<{ level: number; text: string; line: number }> {
  const out: Array<{ level: number; text: string; line: number }> = []
  const lines = md.split('\n')
  let inFence = false
  lines.forEach((raw, idx) => {
    if (/^\s*```/.test(raw)) {
      inFence = !inFence
      return
    }
    if (inFence) return
    const m = /^(#{1,4})\s+(.+)$/.exec(raw.trim())
    if (m) {
      out.push({
        level: m[1].length,
        text: m[2].replace(/[`*_~[\]()]/g, '').trim(),
        line: idx,
      })
    }
  })
  return out
}

function nextFootnoteIndex(md: string): number {
  let max = 0
  const re = /\[\^(\d+)\]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(md)) !== null) {
    const n = Number(m[1])
    if (n > max) max = n
  }
  return max + 1
}

function findTextMatches(
  source: string,
  query: string,
  caseSensitive: boolean,
): Array<{ start: number; end: number }> {
  if (!query) return []
  const hay = caseSensitive ? source : source.toLowerCase()
  const needle = caseSensitive ? query : query.toLowerCase()
  const out: Array<{ start: number; end: number }> = []
  let from = 0
  while (from <= hay.length - needle.length) {
    const idx = hay.indexOf(needle, from)
    if (idx === -1) break
    out.push({ start: idx, end: idx + needle.length })
    from = idx + needle.length
  }
  return out
}

export const SwissRichEditor = forwardRef<SwissRichEditorHandle, SwissRichEditorProps>(function SwissRichEditor(
  {
    value,
    onChange,
    language = 'zh',
    placeholder = '开始写作… 支持直接排版、粘贴/拖拽图片上传，也可随时切换 Markdown 源码。',
    uploading = false,
    onUploadFile,
    onRequestMediaPicker,
    onSearchMentions,
    statusLeft,
    minHeight = 520,
  },
  ref,
) {
  const ed = useMemo(() => getSwissEditorStrings(language), [language])
  const [mode, setMode] = useState<EditorViewMode>(() => {
    try {
      const saved = localStorage.getItem(MODE_STORAGE_KEY)
      if (saved === 'visual' || saved === 'split' || saved === 'source') return saved
    } catch {
      /* ignore */
    }
    return 'visual'
  })

  const [moreOpen, setMoreOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MORE_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const [popover, setPopover] = useState<OpenPopover>(null)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [replaceQuery, setReplaceQuery] = useState('')
  const [findCaseSensitive, setFindCaseSensitive] = useState(false)
  const [findIndex, setFindIndex] = useState(0)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkText, setLinkText] = useState('')
  const [tableHover, setTableHover] = useState<{ r: number; c: number }>({ r: 3, c: 3 })
  const [customHex, setCustomHex] = useState('#FF4D00')
  const [previewHtml, setPreviewHtml] = useState('')
  const [slashState, setSlashState] = useState<{
    query: string
    from: number
    to: number
    top: number
    left: number
    selectedIdx: number
  } | null>(null)
  const [mentionState, setMentionState] = useState<{
    mode: 'visual' | 'source'
    query: string
    from: number
    to: number
    top: number
    left: number
    selectedIdx: number
  } | null>(null)
  const [mentionItems, setMentionItems] = useState<EditorMentionCandidate[]>([])
  const [mentionLoading, setMentionLoading] = useState(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const visualWrapRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const findInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const openFindBarRef = useRef<((withReplace?: boolean) => void) | null>(null)

  const slashStateRef = useRef(slashState)
  slashStateRef.current = slashState
  const runSlashRef = useRef<((item: SlashItem) => void) | null>(null)
  const mentionStateRef = useRef(mentionState)
  mentionStateRef.current = mentionState
  const mentionItemsRef = useRef(mentionItems)
  mentionItemsRef.current = mentionItems
  const runMentionRef = useRef<((cand: EditorMentionCandidate) => void) | null>(null)
  const onSearchMentionsRef = useRef(onSearchMentions)
  onSearchMentionsRef.current = onSearchMentions
  const mentionCacheRef = useRef<Map<string, EditorMentionCandidate[]>>(new Map())
  const mentionReqIdRef = useRef(0)

  const latestValueRef = useRef(value)
  latestValueRef.current = value
  const lastEmittedRef = useRef<string>(value)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const onUploadRef = useRef(onUploadFile)
  onUploadRef.current = onUploadFile

  // Close popovers on outside click or Escape
  useEffect(() => {
    if (!popover) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setPopover(null)
      }
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [popover])

  const persistMode = (next: EditorViewMode) => {
    setMode(next)
    setPopover(null)
    setSlashState(null)
    setMentionState(null)
    try {
      localStorage.setItem(MODE_STORAGE_KEY, next)
    } catch {
      /* ignore */
    }
  }

  // On narrow phones (<= 640px), automatically downgrade remembered 'split' preview to 'visual'
  useEffect(() => {
    if (typeof window === 'undefined') return
    const syncNarrowMode = () => {
      if (window.innerWidth <= 640) {
        setMode(prev => (prev === 'split' ? 'visual' : prev))
      }
    }
    syncNarrowMode()
    window.addEventListener('resize', syncNarrowMode, { passive: true })
    return () => window.removeEventListener('resize', syncNarrowMode)
  }, [])

  const toggleMore = () => {
    setMoreOpen(prev => {
      const next = !prev
      try {
        localStorage.setItem(MORE_STORAGE_KEY, next ? '1' : '0')
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        code: false,
        codeBlock: false,
        heading: { levels: [1, 2, 3, 4] },
      }),
      SwissInlineCode,
      SwissCodeBlock,
      SwissCallout,
      SwissDetails,
      SwissEmojiNode,
      SwissImageBlock,
      SwissSearchHighlight,
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer nofollow' },
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder }),
    ],
    content: markdownToEditorHtml(value),
    editorProps: {
      attributes: {
        class: 'se-prosemirror md-prose',
        spellcheck: 'false',
      },
      handleKeyDown: (_view, event) => {
        if ((event.metaKey || event.ctrlKey) && !event.altKey) {
          const lower = event.key.toLowerCase()
          if (lower === 'f' || lower === 'h') {
            event.preventDefault()
            openFindBarRef.current?.(lower === 'h')
            return true
          }
        }
        const curMention = mentionStateRef.current
        if (curMention && curMention.mode === 'visual') {
          const items = mentionItemsRef.current
          if (event.key === 'Escape') {
            event.preventDefault()
            setMentionState(null)
            return true
          }
          if (items.length > 0) {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setMentionState(prev =>
                prev ? { ...prev, selectedIdx: (prev.selectedIdx + 1) % items.length } : null,
              )
              return true
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              setMentionState(prev =>
                prev ? { ...prev, selectedIdx: (prev.selectedIdx - 1 + items.length) % items.length } : null,
              )
              return true
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
              event.preventDefault()
              const chosen = items[curMention.selectedIdx % items.length]
              if (chosen) runMentionRef.current?.(chosen)
              return true
            }
          }
        }
        const curSlash = slashStateRef.current
        if (!curSlash) return false
        const matches = SLASH_ITEMS.filter(item => {
          const q = curSlash.query.toLowerCase()
          return !q || item.id.includes(q) || item.cmd.includes(q) || item.label.toLowerCase().includes(q)
        })
        if (event.key === 'Escape') {
          event.preventDefault()
          setSlashState(null)
          return true
        }
        if (matches.length === 0) return false
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setSlashState(prev => (prev ? { ...prev, selectedIdx: (prev.selectedIdx + 1) % matches.length } : null))
          return true
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          setSlashState(prev =>
            prev ? { ...prev, selectedIdx: (prev.selectedIdx - 1 + matches.length) % matches.length } : null,
          )
          return true
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          const chosen = matches[curSlash.selectedIdx % matches.length]
          if (chosen) runSlashRef.current?.(chosen)
          return true
        }
        return false
      },
      handlePaste: (_view, event) => {
        const items = event.clipboardData?.items
        if (!items || !onUploadRef.current) return false
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile()
            if (file) {
              event.preventDefault()
              void onUploadRef.current(file).then(res => {
                if (res) insertImageUnified(res.url, res.alt)
              })
              return true
            }
          }
        }
        return false
      },
      handleDrop: (_view, event) => {
        const file = event.dataTransfer?.files?.[0]
        if (!file || !file.type.startsWith('image/') || !onUploadRef.current) return false
        event.preventDefault()
        void onUploadRef.current(file).then(res => {
          if (res) insertImageUnified(res.url, res.alt)
        })
        return true
      },
    },
    onUpdate: ({ editor: ed }) => {
      const md = editorJsonToMarkdown(ed.getJSON())
      lastEmittedRef.current = md
      if (md !== latestValueRef.current) {
        onChangeRef.current(md)
      }
      // Detect visual-mode '/' slash command & '@' mention trigger
      const { selection } = ed.state
      if (!selection.empty || ed.isActive('codeBlock')) {
        setSlashState(null)
        setMentionState(null)
        return
      }
      const $from = selection.$from
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\n', '\0')

      const getCaretCoords = () => {
        const wrap = visualWrapRef.current
        let top = 40
        let left = 24
        if (wrap) {
          try {
            const coords = ed.view.coordsAtPos(selection.from)
            const rect = wrap.getBoundingClientRect()
            top = Math.max(12, coords.bottom - rect.top + wrap.scrollTop + 6)
            left = Math.max(12, Math.min(rect.width - 280, coords.left - rect.left))
          } catch {
            /* fallback coords */
          }
        }
        return { top, left }
      }

      const m = /(?:^|\s)\/([a-z0-9_-]{0,16})$/i.exec(textBefore)
      if (m) {
        const query = m[1] || ''
        const slashLen = query.length + 1
        const { top, left } = getCaretCoords()
        setMentionState(null)
        setSlashState(prev => ({
          query,
          from: selection.from - slashLen,
          to: selection.from,
          top,
          left,
          selectedIdx: prev && prev.query === query ? prev.selectedIdx : 0,
        }))
        return
      }
      setSlashState(null)

      if (onSearchMentionsRef.current) {
        const mm = MENTION_TRIGGER_RE.exec(textBefore)
        if (mm) {
          const query = mm[1] || ''
          const mentionLen = query.length + 1
          const { top, left } = getCaretCoords()
          setMentionState(prev => ({
            mode: 'visual',
            query,
            from: selection.from - mentionLen,
            to: selection.from,
            top,
            left,
            selectedIdx: prev && prev.query === query ? prev.selectedIdx : 0,
          }))
          return
        }
      }
      setMentionState(null)
    },
    onSelectionUpdate: ({ editor: ed }) => {
      if (!slashStateRef.current && !mentionStateRef.current) return
      const { selection } = ed.state
      if (!selection.empty || ed.isActive('codeBlock')) {
        setSlashState(null)
        setMentionState(null)
        return
      }
      const $from = selection.$from
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\n', '\0')
      if (slashStateRef.current && !/(?:^|\s)\/([a-z0-9_-]{0,16})$/i.test(textBefore)) {
        setSlashState(null)
      }
      if (mentionStateRef.current?.mode === 'visual' && !MENTION_TRIGGER_RE.test(textBefore)) {
        setMentionState(null)
      }
    },
  })

  // Sync external value changes (initial async load, draft restore, revision rollback, or switching back from Source mode)
  useEffect(() => {
    if (!editor) return
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value
      editor.commands.setContent(markdownToEditorHtml(value), false)
    }
  }, [value, editor])

  // Render live split preview when in split mode
  useEffect(() => {
    if (mode !== 'split') return
    let cancelled = false
    const timer = window.setTimeout(() => {
      void import('../blog/markdown').then(m => {
        if (!cancelled) setPreviewHtml(hydrateKnownMentionsInHtml(m.renderClientMarkdown(value).html))
      })
    }, 100)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [value, mode])

  useEffect(() => {
    if (mode !== 'split' || !previewRef.current || !previewHtml) return
    let active = true
    void Promise.all([
      import('../blog/markdown'),
      import('../utils/i18n-blog'),
      import('../utils/i18n-upgrades'),
      import('../utils/i18n-identity'),
    ]).then(([m, bMod, uMod, idMod]) => {
      if (!active || !previewRef.current) return
      const b = bMod.BLOG_I18N[language]
      const up = uMod.UPGRADE_I18N[language]
      const util = idMod.UTILITY_UI_I18N[language]
      m.enhanceProseDom(previewRef.current, {
        copy: b.post.copyCode,
        copied: b.post.copiedCode,
        footnoteLabel: util.footnoteLabel,
        detailsFallback: util.detailsFallback,
        ...up.code,
      })
    })
    return () => {
      active = false
    }
  }, [mode, previewHtml, language])

  // Source textarea insertion helper
  const insertSourceAtCursor = useCallback(
    (before: string, after = '', sample = '') => {
      const el = textareaRef.current
      const cur = latestValueRef.current
      if (!el) {
        const next = `${cur}${before}${sample}${after}`
        onChange(next)
        return
      }
      const start = el.selectionStart
      const end = el.selectionEnd
      const selected = cur.slice(start, end) || sample
      const next = cur.slice(0, start) + before + selected + after + cur.slice(end)
      onChange(next)
      requestAnimationFrame(() => {
        el.focus()
        const caretStart = start + before.length
        el.setSelectionRange(caretStart, caretStart + selected.length)
      })
    },
    [onChange],
  )

  const insertImageUnified = useCallback(
    (url: string, alt = '') => {
      if (mode === 'visual' && editor) {
        editor.chain().focus().setImage({ src: url, alt }).run()
      } else {
        insertSourceAtCursor(`\n![${alt.replace(/\]/g, '')}](${url})\n`)
      }
    },
    [mode, editor, insertSourceAtCursor],
  )

  useImperativeHandle(
    ref,
    () => ({
      insertImage: insertImageUnified,
      focus: () => {
        if (mode === 'visual') editor?.commands.focus()
        else textareaRef.current?.focus()
      },
    }),
    [insertImageUnified, mode, editor],
  )

  const handleFileUpload = async (file: File) => {
    if (!onUploadFile) return
    const res = await onUploadFile(file)
    if (res) insertImageUnified(res.url, res.alt)
  }

  // Unified formatting commands (work in Visual, Split, and Source!)
  const cmdHeading = (level: 0 | 2 | 3 | 4) => {
    setPopover(null)
    if (mode === 'visual' && editor) {
      if (level === 0) editor.chain().focus().setParagraph().run()
      else editor.chain().focus().toggleHeading({ level }).run()
    } else if (level > 0) {
      insertSourceAtCursor(`\n${'#'.repeat(level)} `, '\n', `标题 ${level}`)
    }
  }

  const cmdBold = () => {
    if (mode === 'visual' && editor) editor.chain().focus().toggleBold().run()
    else insertSourceAtCursor('**', '**', '加粗文字')
  }

  const cmdItalic = () => {
    if (mode === 'visual' && editor) editor.chain().focus().toggleItalic().run()
    else insertSourceAtCursor('*', '*', '斜体文字')
  }

  const cmdStrike = () => {
    if (mode === 'visual' && editor) editor.chain().focus().toggleStrike().run()
    else insertSourceAtCursor('~~', '~~', '删除线文字')
  }

  const cmdInlineCode = () => {
    if (mode === 'visual' && editor) editor.chain().focus().toggleCode().run()
    else insertSourceAtCursor('`', '`', 'code')
  }

  const cmdBulletList = () => {
    if (mode === 'visual' && editor) editor.chain().focus().toggleBulletList().run()
    else insertSourceAtCursor('\n- ', '\n', '列表项')
  }

  const cmdOrderedList = () => {
    if (mode === 'visual' && editor) editor.chain().focus().toggleOrderedList().run()
    else insertSourceAtCursor('\n1. ', '\n', '编号项')
  }

  const cmdTaskList = () => {
    if (mode === 'visual' && editor) editor.chain().focus().toggleTaskList().run()
    else insertSourceAtCursor('\n- [ ] ', '\n', '待办事项')
  }

  const cmdBlockquote = () => {
    if (mode === 'visual' && editor) editor.chain().focus().toggleBlockquote().run()
    else insertSourceAtCursor('\n> ', '\n', '引用内容')
  }

  const openLinkPopover = () => {
    if (popover === 'link') {
      setPopover(null)
      return
    }
    if (mode === 'visual' && editor) {
      const attrs = editor.getAttributes('link')
      const { from, to } = editor.state.selection
      setLinkUrl(String(attrs.href || ''))
      setLinkText(editor.state.doc.textBetween(from, to, ' '))
    } else if (textareaRef.current) {
      const el = textareaRef.current
      setLinkUrl('')
      setLinkText(value.slice(el.selectionStart, el.selectionEnd))
    }
    setPopover('link')
  }

  const applyLink = () => {
    const cleanUrl = linkUrl.trim()
    setPopover(null)
    if (mode === 'visual' && editor) {
      if (!cleanUrl) {
        editor.chain().focus().extendMarkRange('link').unsetLink().run()
        return
      }
      const { empty } = editor.state.selection
      if (empty) {
        const label = linkText.trim() || cleanUrl
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'text',
            text: label,
            marks: [{ type: 'link', attrs: { href: cleanUrl } }],
          })
          .run()
      } else {
        editor.chain().focus().extendMarkRange('link').setLink({ href: cleanUrl }).run()
      }
    } else if (cleanUrl) {
      insertSourceAtCursor('[', `](${cleanUrl})`, linkText.trim() || '链接文字')
    }
  }

  const cmdEmoji = (picked: string) => {
    setPopover(null)
    const m = SWISS_EMOJI_EXACT_RE.exec(picked.trim())
    if (mode === 'visual' && editor) {
      if (m && SWISS_EMOJI_MAP.has(m[1])) {
        editor.chain().focus().insertContent({ type: 'swissEmoji', attrs: { code: m[1] } }).run()
      } else {
        editor.chain().focus().insertContent(picked).run()
      }
    } else {
      insertSourceAtCursor(picked)
    }
  }

  const cmdCodeBlock = (lang: string) => {
    setPopover(null)
    if (mode === 'visual' && editor) {
      editor.chain().focus().setCodeBlock({ language: lang }).run()
    } else {
      insertSourceAtCursor(`\n\`\`\`${lang}\n`, '\n```\n', '// code')
    }
  }

  const cmdCallout = (kind: string) => {
    setPopover(null)
    if (mode === 'visual' && editor) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'callout',
          attrs: { kind },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: '在此输入提示内容…' }] }],
        })
        .run()
    } else {
      insertSourceAtCursor(`\n> [!${kind}]\n> `, '\n', '提示内容')
    }
  }

  const cmdTable = (rows: number, cols: number) => {
    setPopover(null)
    if (mode === 'visual' && editor) {
      editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run()
    } else {
      const header = `| ${Array.from({ length: cols }, (_, i) => `列 ${i + 1}`).join(' | ')} |`
      const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`
      const body = Array.from({ length: Math.max(1, rows - 1) }, () => `| ${Array.from({ length: cols }, () => '内容').join(' | ')} |`).join('\n')
      insertSourceAtCursor(`\n${header}\n${sep}\n${body}\n`)
    }
  }

  const cmdDetails = () => {
    setPopover(null)
    if (mode === 'visual' && editor) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'detailsBlock',
          attrs: { summary: '点击展开详细说明' },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: '在此填写可折叠的补充内容、配置片段或日志…' }] }],
        })
        .run()
    } else {
      insertSourceAtCursor('\n:::details 点击展开详细说明\n', '\n:::\n', '折叠内容…')
    }
  }

  const cmdFootnote = () => {
    const idx = nextFootnoteIndex(latestValueRef.current)
    const refToken = `[^${idx}]`
    const defLine = `[^${idx}]: 在此填写脚注说明`
    if (mode === 'visual' && editor) {
      editor
        .chain()
        .focus()
        .insertContent(refToken)
        .run()
      const endPos = editor.state.doc.content.size
      editor
        .chain()
        .insertContentAt(endPos, { type: 'paragraph', content: [{ type: 'text', text: defLine }] })
        .run()
    } else {
      const el = textareaRef.current
      const cur = latestValueRef.current
      const pos = el ? el.selectionEnd : cur.length
      const next = `${cur.slice(0, pos)}${refToken}${cur.slice(pos)}\n\n${defLine}`
      onChange(next)
    }
  }

  const cmdHr = () => {
    if (mode === 'visual' && editor) editor.chain().focus().setHorizontalRule().run()
    else insertSourceAtCursor('\n---\n')
  }

  const cmdColorHex = (hex: string) => {
    const norm = /^#[0-9a-fA-F]{6}$/.test(hex.trim()) ? hex.trim().toUpperCase() : '#FF4D00'
    setPopover(null)
    if (mode === 'visual' && editor) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'text',
          text: norm,
          marks: [{ type: 'code' }],
        })
        .run()
    } else {
      insertSourceAtCursor(`\`${norm}\``)
    }
  }

  const cmdClearFormat = () => {
    if (mode === 'visual' && editor) {
      editor.chain().focus().unsetAllMarks().clearNodes().run()
    }
  }

  const executeSlashCommand = (item: SlashItem) => {
    const cur = slashStateRef.current
    setSlashState(null)
    if (!editor || !cur) return
    editor.chain().focus().deleteRange({ from: cur.from, to: cur.to }).run()
    switch (item.id) {
      case 'code':
        editor.chain().focus().setCodeBlock({ language: 'ts' }).run()
        break
      case 'diagram':
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'codeBlock',
            attrs: { language: 'mermaid' },
            content: [{ type: 'text', text: 'flowchart LR\n  A[Client] --> B{Router}\n  B --> C[API]' }],
          })
          .run()
        break
      case 'callout':
        cmdCallout('NOTE')
        break
      case 'details':
        cmdDetails()
        break
      case 'table':
        cmdTable(3, 3)
        break
      case 'todo':
        cmdTaskList()
        break
      case 'img':
        if (onRequestMediaPicker) onRequestMediaPicker()
        else fileInputRef.current?.click()
        break
      case 'math':
        editor
          .chain()
          .focus()
          .insertContent({ type: 'paragraph', content: [{ type: 'text', text: '$$\nE = mc^2\n$$' }] })
          .run()
        break
      case 'hr':
        cmdHr()
        break
    }
  }
  runSlashRef.current = executeSlashCommand

  const slashMatches = useMemo(() => {
    if (!slashState) return []
    const q = slashState.query.toLowerCase()
    return SLASH_ITEMS.filter(
      item => !q || item.id.includes(q) || item.cmd.includes(q) || item.label.toLowerCase().includes(q),
    )
  }, [slashState])

  // Fetch @mention candidates when mention trigger is active
  useEffect(() => {
    if (!mentionState || !onSearchMentionsRef.current) return
    const key = mentionState.query.trim().toLowerCase()
    const cached = mentionCacheRef.current.get(key)
    if (cached) {
      setMentionItems(cached)
      setMentionLoading(false)
      return
    }
    const reqId = ++mentionReqIdRef.current
    setMentionLoading(true)
    const delay = key ? 90 : 0
    const timer = window.setTimeout(() => {
      const fn = onSearchMentionsRef.current
      if (!fn) return
      void fn(mentionState.query)
        .then(list => {
          if (mentionReqIdRef.current !== reqId) return
          const safe = Array.isArray(list) ? list : []
          mentionCacheRef.current.set(key, safe)
          setMentionItems(safe)
        })
        .catch(() => {
          if (mentionReqIdRef.current === reqId) setMentionItems([])
        })
        .finally(() => {
          if (mentionReqIdRef.current === reqId) setMentionLoading(false)
        })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [mentionState?.query, Boolean(mentionState)])

  // Clear mention cache if search callback changes (e.g. switching circles)
  useEffect(() => {
    mentionCacheRef.current.clear()
  }, [onSearchMentions])

  const insertMentionCandidate = useCallback(
    (cand: EditorMentionCandidate) => {
      const cur = mentionStateRef.current
      if (!cur) return
      setMentionState(null)
      rememberMentionCandidate({
        id: cand.id,
        username: cand.username,
        displayName: cand.displayName,
        avatarUrl: cand.avatarUrl,
      })
      const token = `@${cand.username} `
      if (cur.mode === 'visual' && editor) {
        editor.chain().focus().deleteRange({ from: cur.from, to: cur.to }).insertContent(token).run()
      } else if (cur.mode === 'source') {
        const text = latestValueRef.current
        const next = text.slice(0, cur.from) + token + text.slice(cur.to)
        const nextCaret = cur.from + token.length
        onChange(next)
        requestAnimationFrame(() => {
          const el = textareaRef.current
          if (el) {
            el.focus()
            el.setSelectionRange(nextCaret, nextCaret)
          }
        })
      }
    },
    [editor, onChange],
  )
  runMentionRef.current = insertMentionCandidate

  const detectSourceMention = useCallback((text: string, caret: number) => {
    if (!onSearchMentionsRef.current) {
      setMentionState(null)
      return
    }
    const before = text.slice(0, caret)
    const mm = MENTION_TRIGGER_RE.exec(before)
    if (!mm) {
      setMentionState(prev => (prev?.mode === 'source' ? null : prev))
      return
    }
    const query = mm[1] || ''
    const from = caret - (query.length + 1)
    const linesBefore = before.split('\n').length
    const el = textareaRef.current
    const scrollTop = el?.scrollTop ?? 0
    const approxTop = Math.max(12, Math.min(340, linesBefore * 24 - scrollTop + 14))
    setMentionState(prev => ({
      mode: 'source',
      query,
      from,
      to: caret,
      top: approxTop,
      left: 16,
      selectedIdx: prev && prev.mode === 'source' && prev.query === query ? prev.selectedIdx : 0,
    }))
  }, [])

  // Source textarea keyboard ergonomics: Tab indent, Cmd+B/I/E/K, Enter list continuation
  const handleSourceKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const curMention = mentionStateRef.current
    if (curMention && curMention.mode === 'source') {
      const items = mentionItemsRef.current
      if (e.key === 'Escape') {
        e.preventDefault()
        setMentionState(null)
        return
      }
      if (items.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          setMentionState(prev =>
            prev ? { ...prev, selectedIdx: (prev.selectedIdx + 1) % items.length } : null,
          )
          return
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault()
          setMentionState(prev =>
            prev ? { ...prev, selectedIdx: (prev.selectedIdx - 1 + items.length) % items.length } : null,
          )
          return
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault()
          const chosen = items[curMention.selectedIdx % items.length]
          if (chosen) insertMentionCandidate(chosen)
          return
        }
      }
    }
    const el = e.currentTarget
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 'b') {
      e.preventDefault()
      cmdBold()
      return
    }
    if (mod && e.key.toLowerCase() === 'i') {
      e.preventDefault()
      cmdItalic()
      return
    }
    if (mod && e.key.toLowerCase() === 'e') {
      e.preventDefault()
      cmdInlineCode()
      return
    }
    if (mod && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      openLinkPopover()
      return
    }
    if (mod && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'h')) {
      e.preventDefault()
      openFindBarRef.current?.(e.key.toLowerCase() === 'h')
      return
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      const start = el.selectionStart
      const end = el.selectionEnd
      if (!e.shiftKey) {
        const next = value.slice(0, start) + '  ' + value.slice(end)
        onChange(next)
        requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2))
      } else {
        const lineStart = value.lastIndexOf('\n', start - 1) + 1
        if (value.slice(lineStart, lineStart + 2) === '  ') {
          const next = value.slice(0, lineStart) + value.slice(lineStart + 2)
          onChange(next)
          requestAnimationFrame(() => el.setSelectionRange(Math.max(lineStart, start - 2), Math.max(lineStart, end - 2)))
        }
      }
      return
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      const start = el.selectionStart
      if (start === el.selectionEnd) {
        const lineStart = value.lastIndexOf('\n', start - 1) + 1
        const line = value.slice(lineStart, start)
        const taskM = /^(\s*[-*+]\s+\[[ xX]\]\s+)(.*)$/.exec(line)
        const ulM = /^(\s*[-*+]\s+)(.*)$/.exec(line)
        const olM = /^(\s*)(\d+)\.\s+(.*)$/.exec(line)
        const bqM = /^(\s*>\s+)(.*)$/.exec(line)
        if (taskM) {
          e.preventDefault()
          const ins = taskM[2].trim() ? `\n${taskM[1].replace(/\[[xX]\]/, '[ ]')}` : '\n'
          const next = taskM[2].trim() ? value.slice(0, start) + ins + value.slice(start) : value.slice(0, lineStart) + '\n' + value.slice(start)
          const caret = taskM[2].trim() ? start + ins.length : lineStart + 1
          onChange(next)
          requestAnimationFrame(() => el.setSelectionRange(caret, caret))
        } else if (ulM) {
          e.preventDefault()
          const next = ulM[2].trim() ? value.slice(0, start) + '\n' + ulM[1] + value.slice(start) : value.slice(0, lineStart) + '\n' + value.slice(start)
          const caret = ulM[2].trim() ? start + 1 + ulM[1].length : lineStart + 1
          onChange(next)
          requestAnimationFrame(() => el.setSelectionRange(caret, caret))
        } else if (olM) {
          e.preventDefault()
          const prefix = `${olM[1]}${Number(olM[2]) + 1}. `
          const next = olM[3].trim() ? value.slice(0, start) + '\n' + prefix + value.slice(start) : value.slice(0, lineStart) + '\n' + value.slice(start)
          const caret = olM[3].trim() ? start + 1 + prefix.length : lineStart + 1
          onChange(next)
          requestAnimationFrame(() => el.setSelectionRange(caret, caret))
        } else if (bqM && bqM[2].trim()) {
          e.preventDefault()
          const next = value.slice(0, start) + '\n' + bqM[1] + value.slice(start)
          const caret = start + 1 + bqM[1].length
          onChange(next)
          requestAnimationFrame(() => el.setSelectionRange(caret, caret))
        }
      }
    }
  }

  const handleSourcePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items
    if (!items || !onUploadFile) return
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          e.preventDefault()
          void handleFileUpload(file)
          return
        }
      }
    }
  }

  const handleSourceDrop = (e: DragEvent<HTMLTextAreaElement>) => {
    const file = e.dataTransfer.files?.[0]
    if (file && file.type.startsWith('image/') && onUploadFile) {
      e.preventDefault()
      void handleFileUpload(file)
    }
  }

  // Synced scroll in Split mode
  const handleSourceScroll = () => {
    if (mode !== 'split') return
    const ta = textareaRef.current
    const pv = previewRef.current
    if (!ta || !pv) return
    const maxTa = ta.scrollHeight - ta.clientHeight
    const maxPv = pv.scrollHeight - pv.clientHeight
    if (maxTa > 0 && maxPv > 0) {
      pv.scrollTop = (ta.scrollTop / maxTa) * maxPv
    }
  }

  // Find & replace across both Visual (ProseMirror) and Markdown Source/Split modes
  const sourceMatches = useMemo(
    () => (mode !== 'visual' && findOpen && findQuery ? findTextMatches(value, findQuery, findCaseSensitive) : []),
    [mode, findOpen, value, findQuery, findCaseSensitive],
  )

  const visualMatches = useMemo(() => {
    if (mode !== 'visual' || !editor || !findOpen || !findQuery) return []
    return findDocSearchMatches(editor.state.doc, findQuery, findCaseSensitive)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, editor, findOpen, value, findQuery, findCaseSensitive])

  const findTotal = mode === 'visual' ? visualMatches.length : sourceMatches.length
  const safeFindIndex = findTotal > 0 ? ((findIndex % findTotal) + findTotal) % findTotal : 0

  // Keep ProseMirror live highlight decorations in sync
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    const meta =
      mode === 'visual' && findOpen && findQuery
        ? { query: findQuery, caseSensitive: findCaseSensitive, activeIndex: safeFindIndex }
        : { query: '', caseSensitive: false, activeIndex: 0 }
    try {
      editor.view.dispatch(editor.state.tr.setMeta(SWISS_SEARCH_KEY, meta))
    } catch {
      /* ignore view lifecycle race */
    }
  }, [editor, mode, findOpen, findQuery, findCaseSensitive, safeFindIndex, value])

  const revealMatchAt = useCallback(
    (targetIdx: number) => {
      if (mode === 'visual') {
        requestAnimationFrame(() => {
          const hit = visualWrapRef.current?.querySelector('.se-search-hit.is-current') as HTMLElement | null
          hit?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        })
        return
      }
      const match = sourceMatches[targetIdx]
      const ta = textareaRef.current
      if (!match || !ta) return
      const lineNum = value.slice(0, match.start).split('\n').length - 1
      const lineHeight = parseFloat(getComputedStyle(ta).lineHeight) || 22
      ta.scrollTop = Math.max(0, lineNum * lineHeight - ta.clientHeight * 0.35)
      ta.setSelectionRange(match.start, match.end)
    },
    [mode, sourceMatches, value],
  )

  const openFindBar = useCallback(
    (withReplace = false) => {
      let selectedText = ''
      if (mode === 'visual' && editor) {
        const { from, to } = editor.state.selection
        if (to > from && to - from <= 80) {
          const text = editor.state.doc.textBetween(from, to, '\n')
          if (text && !text.includes('\n')) selectedText = text
        }
      } else if (textareaRef.current) {
        const el = textareaRef.current
        const text = value.slice(el.selectionStart, el.selectionEnd)
        if (text && text.length <= 80 && !text.includes('\n')) selectedText = text
      }
      if (selectedText) {
        setFindQuery(selectedText)
        setFindIndex(0)
      }
      setFindOpen(true)
      if (withReplace) setReplaceOpen(true)
      requestAnimationFrame(() => {
        const input = withReplace && (selectedText || findQuery) ? replaceInputRef.current : findInputRef.current
        input?.focus()
        input?.select()
      })
    },
    [mode, editor, value, findQuery],
  )
  openFindBarRef.current = openFindBar

  const closeFindBar = useCallback(() => {
    setFindOpen(false)
    if (mode === 'visual') {
      editor?.commands.focus()
    } else {
      textareaRef.current?.focus()
    }
  }, [mode, editor])

  const stepFind = (delta: 1 | -1) => {
    if (findTotal === 0) return
    const nextIdx = (safeFindIndex + delta + findTotal) % findTotal
    setFindIndex(nextIdx)
    revealMatchAt(nextIdx)
  }

  const replaceCurrent = () => {
    if (!findQuery || findTotal === 0) return
    if (mode === 'visual' && editor) {
      const target = visualMatches[safeFindIndex]
      if (!target) return
      editor.chain().insertContentAt({ from: target.from, to: target.to }, replaceQuery).run()
      const nextCount = findTotal - 1
      const nextIdx = nextCount > 0 ? safeFindIndex % nextCount : 0
      setFindIndex(nextIdx)
      if (nextCount > 0) revealMatchAt(nextIdx)
      return
    }
    const target = sourceMatches[safeFindIndex]
    if (!target) return
    const next = value.slice(0, target.start) + replaceQuery + value.slice(target.end)
    onChange(next)
    const nextCount = findTotal - 1
    setFindIndex(nextCount > 0 ? safeFindIndex % nextCount : 0)
  }

  const replaceAll = () => {
    if (!findQuery || findTotal === 0) return
    if (mode === 'visual' && editor) {
      const tr = editor.state.tr
      for (let i = visualMatches.length - 1; i >= 0; i--) {
        const m = visualMatches[i]
        tr.insertText(replaceQuery, m.from, m.to)
      }
      editor.view.dispatch(tr)
      setFindIndex(0)
      return
    }
    let out = ''
    let last = 0
    for (const m of sourceMatches) {
      out += value.slice(last, m.start) + replaceQuery
      last = m.end
    }
    out += value.slice(last)
    onChange(out)
    setFindIndex(0)
  }

  const headings = useMemo(() => extractHeadings(value), [value])

  const jumpToHeading = (text: string, lineIdx: number) => {
    if (mode === 'visual' && editor) {
      let targetPos: number | null = null
      editor.state.doc.descendants((node, pos) => {
        if (targetPos !== null) return false
        if (node.type.name === 'heading' && node.textContent.trim() === text) {
          targetPos = pos + 1
          return false
        }
        return true
      })
      if (targetPos !== null) {
        editor.chain().focus().setTextSelection(targetPos).scrollIntoView().run()
      }
    } else if (textareaRef.current) {
      const lines = value.split('\n')
      let offset = 0
      for (let i = 0; i < Math.min(lineIdx, lines.length); i++) offset += lines[i].length + 1
      const el = textareaRef.current
      el.focus()
      el.setSelectionRange(offset, offset)
      const ratio = lineIdx / Math.max(1, lines.length)
      el.scrollTop = Math.max(0, ratio * el.scrollHeight - 60)
    }
  }

  const activeHeadingLabel =
    mode === 'visual' && editor
      ? editor.isActive('heading', { level: 2 })
        ? 'H2'
        : editor.isActive('heading', { level: 3 })
          ? 'H3'
          : editor.isActive('heading', { level: 4 })
            ? 'H4'
            : ed.bodyText
      : ed.headingLabel

  const inTable = Boolean(mode === 'visual' && editor?.isActive('table'))

  return (
    <div ref={rootRef} className="se-root">
      {/* ── Top Mode & Workspace Strip ── */}
      <div className="se-mode-bar">
        <div className="se-mode-tabs" role="tablist" aria-label={ed.modeAria}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'visual'}
            className={`se-mode-btn${mode === 'visual' ? ' is-active' : ''}`}
            onClick={() => persistMode('visual')}
          >
            {ed.modeVisual}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'split'}
            className={`se-mode-btn se-mode-split-btn${mode === 'split' ? ' is-active' : ''}`}
            onClick={() => persistMode('split')}
          >
            {ed.modeSplit}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'source'}
            className={`se-mode-btn${mode === 'source' ? ' is-active' : ''}`}
            onClick={() => persistMode('source')}
          >
            {ed.modeSource}
          </button>
        </div>

        <div className="se-mode-right">
          <button
            type="button"
            className={`se-tb-btn se-outline-btn${outlineOpen ? ' is-active' : ''}`}
            onClick={() => setOutlineOpen(v => !v)}
            title={ed.outlineTitle}
          >
            <OutlineIcon size={12} />
            <span>{ed.outlineBtn(headings.length)}</span>
          </button>
          <button
            type="button"
            className={`se-tb-btn se-find-btn${findOpen ? ' is-active' : ''}`}
            onClick={() => (findOpen ? closeFindBar() : openFindBar(false))}
            title={ed.findTitle}
            aria-label={ed.findTitle}
          >
            <SearchIcon size={12} />
            <span className="se-find-lbl">{ed.findBtn}</span>
          </button>
        </div>
      </div>

      {/* ── Row 1: Primary (Frequently Used) Toolbar — Always Visible ── */}
      <div className="se-bar se-bar-primary">
        {mode === 'visual' && (
          <>
            <button
              type="button"
              className="se-tb-btn se-tb-icon"
              title={`${ed.undo} (⌘Z)`}
              aria-label={ed.undo}
              disabled={!editor?.can().undo()}
              onClick={() => editor?.chain().focus().undo().run()}
            >
              <UndoIcon size={14} />
            </button>
            <button
              type="button"
              className="se-tb-btn se-tb-icon"
              title={`${ed.redo} (⌘⇧Z)`}
              aria-label={ed.redo}
              disabled={!editor?.can().redo()}
              onClick={() => editor?.chain().focus().redo().run()}
            >
              <RedoIcon size={14} />
            </button>
            <span className="se-sep" aria-hidden="true" />
          </>
        )}

        {/* Heading selector */}
        <div className="se-pop-wrap">
          <button
            type="button"
            className={`se-tb-btn${popover === 'heading' ? ' is-active' : ''}`}
            onClick={() => setPopover(p => (p === 'heading' ? null : 'heading'))}
          >
            <span>{activeHeadingLabel}</span>
            <ChevronDownIcon size={10} />
          </button>
          {popover === 'heading' && (
            <div className="se-popover se-menu">
              <button type="button" className="se-menu-item" onClick={() => cmdHeading(0)}>
                <span>{ed.paragraphOpt}</span>
                <code>P</code>
              </button>
              <button type="button" className="se-menu-item" onClick={() => cmdHeading(2)}>
                <strong>{ed.h2Opt}</strong>
                <code>H2</code>
              </button>
              <button type="button" className="se-menu-item" onClick={() => cmdHeading(3)}>
                <strong>{ed.h3Opt}</strong>
                <code>H3</code>
              </button>
              <button type="button" className="se-menu-item" onClick={() => cmdHeading(4)}>
                <strong>{ed.h4Opt}</strong>
                <code>H4</code>
              </button>
            </div>
          )}
        </div>

        <span className="se-sep" aria-hidden="true" />

        {/* Core Inline Formatting */}
        <button
          type="button"
          className={`se-tb-btn${mode === 'visual' && editor?.isActive('bold') ? ' is-active' : ''}`}
          title={ed.bold}
          onClick={cmdBold}
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          className={`se-tb-btn${mode === 'visual' && editor?.isActive('italic') ? ' is-active' : ''}`}
          title={ed.italic}
          onClick={cmdItalic}
        >
          <em>I</em>
        </button>
        <button
          type="button"
          className={`se-tb-btn${mode === 'visual' && editor?.isActive('strike') ? ' is-active' : ''}`}
          title={ed.strike}
          onClick={cmdStrike}
        >
          <s>S</s>
        </button>
        <button
          type="button"
          className={`se-tb-btn${mode === 'visual' && editor?.isActive('code') ? ' is-active' : ''}`}
          title={ed.inlineCode}
          onClick={cmdInlineCode}
        >
          {'</>'}
        </button>

        <span className="se-sep" aria-hidden="true" />

        {/* Core Lists & Quote (Crisp Swiss icon buttons — keeps primary bar on 1 single row) */}
        <button
          type="button"
          className={`se-tb-btn se-tb-icon${mode === 'visual' && editor?.isActive('bulletList') ? ' is-active' : ''}`}
          title={ed.bulletTitle}
          aria-label={ed.bulletTitle}
          onClick={cmdBulletList}
        >
          <FormatBulletListIcon size={14} />
        </button>
        <button
          type="button"
          className={`se-tb-btn se-tb-icon${mode === 'visual' && editor?.isActive('orderedList') ? ' is-active' : ''}`}
          title={ed.orderedTitle}
          aria-label={ed.orderedTitle}
          onClick={cmdOrderedList}
        >
          <FormatOrderedListIcon size={14} />
        </button>
        <button
          type="button"
          className={`se-tb-btn se-tb-icon${mode === 'visual' && editor?.isActive('taskList') ? ' is-active' : ''}`}
          title={ed.taskTitle}
          aria-label={ed.taskTitle}
          onClick={cmdTaskList}
        >
          <TaskCheckIcon size={14} />
        </button>
        <button
          type="button"
          className={`se-tb-btn se-tb-icon${mode === 'visual' && editor?.isActive('blockquote') ? ' is-active' : ''}`}
          title={ed.quoteTitle}
          aria-label={ed.quoteTitle}
          onClick={cmdBlockquote}
        >
          <QuoteMarksIcon size={14} />
        </button>

        <span className="se-sep" aria-hidden="true" />

        {/* Link Popover */}
        <div className="se-pop-wrap">
          <button
            type="button"
            className={`se-tb-btn se-tb-icon${popover === 'link' || (mode === 'visual' && editor?.isActive('link')) ? ' is-active' : ''}`}
            title={ed.linkTitle}
            aria-label={ed.linkTitle}
            onClick={openLinkPopover}
          >
            <LinkChainIcon size={14} />
          </button>
          {popover === 'link' && (
            <div className="se-popover se-form-pop">
              <div className="se-pop-title">{ed.linkPopTitle}</div>
              <input
                type="url"
                className="ac-input"
                placeholder="https://example.com"
                value={linkUrl}
                autoFocus
                onChange={e => setLinkUrl(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    applyLink()
                  }
                }}
              />
              <input
                type="text"
                className="ac-input"
                placeholder={ed.linkTextPlaceholder}
                value={linkText}
                onChange={e => setLinkText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    applyLink()
                  }
                }}
              />
              <div className="se-pop-actions">
                {mode === 'visual' && editor?.isActive('link') && (
                  <button
                    type="button"
                    className="se-tb-btn"
                    onClick={() => {
                      editor.chain().focus().extendMarkRange('link').unsetLink().run()
                      setPopover(null)
                    }}
                  >
                    {ed.unlink}
                  </button>
                )}
                <button type="button" className="se-tb-btn is-primary" onClick={applyLink}>
                  {ed.confirm}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Image Upload / Media Picker */}
        {(onUploadFile || onRequestMediaPicker) && (
          <div className="se-pop-wrap">
            <button
              type="button"
              className={`se-tb-btn${!uploading && !(onUploadFile && onRequestMediaPicker) ? ' se-tb-icon' : ''}${popover === 'image' ? ' is-active' : ''}`}
              title={ed.image}
              aria-label={ed.image}
              disabled={uploading}
              onClick={() => {
                if (onUploadFile && onRequestMediaPicker) {
                  setPopover(p => (p === 'image' ? null : 'image'))
                } else if (onUploadFile) {
                  fileInputRef.current?.click()
                } else if (onRequestMediaPicker) {
                  onRequestMediaPicker()
                }
              }}
            >
              {uploading ? (
                <span>{ed.uploading}</span>
              ) : (
                <>
                  <ImageFrameIcon size={14} />
                  {onUploadFile && onRequestMediaPicker && <ChevronDownIcon size={10} />}
                </>
              )}
            </button>
            {popover === 'image' && (
              <div className="se-popover se-menu">
                {onUploadFile && (
                  <button
                    type="button"
                    className="se-menu-item"
                    onClick={() => {
                      setPopover(null)
                      fileInputRef.current?.click()
                    }}
                  >
                    <span>{ed.uploadLocal}</span>
                    <code>LOCAL</code>
                  </button>
                )}
                {onRequestMediaPicker && (
                  <button
                    type="button"
                    className="se-menu-item"
                    onClick={() => {
                      setPopover(null)
                      onRequestMediaPicker()
                    }}
                  >
                    <span>{ed.pickMedia}</span>
                    <code>VAULT</code>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Swiss Vector & Animated Sticker Picker */}
        <div className="se-pop-wrap">
          <button
            type="button"
            className={`se-tb-btn se-tb-icon${popover === 'emoji' ? ' is-active' : ''}`}
            title={ed.emojiTitle}
            aria-label={ed.emojiTitle}
            onClick={() => setPopover(p => (p === 'emoji' ? null : 'emoji'))}
          >
            <EmojiFaceIcon size={14} />
          </button>
          {popover === 'emoji' && (
            <div className="se-popover se-emoji-pop">
              <EmojiPicker language={language} onSelect={cmdEmoji} />
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          hidden
          onChange={e => {
            const f = e.target.files?.[0]
            if (f) void handleFileUpload(f)
            e.target.value = ''
          }}
        />

        {/* Expand / Collapse Less-Frequent Tools */}
        <button
          type="button"
          className={`se-tb-btn se-more-toggle${moreOpen ? ' is-open' : ''}`}
          aria-expanded={moreOpen}
          onClick={toggleMore}
        >
          <span>{moreOpen ? ed.lessTools : ed.moreTools}</span>
          {moreOpen ? <ChevronUpIcon size={10} /> : <ChevronDownIcon size={10} />}
        </button>
      </div>

      {/* ── Row 2: Secondary (Less Frequent / Advanced) Toolbar — Collapsible ── */}
      {moreOpen && (
        <div className="se-bar se-bar-secondary" aria-label={ed.advancedLabel}>
          <span className="se-bar-label">{ed.advancedLabel}</span>

          {/* Code block language menu */}
          <div className="se-pop-wrap">
            <button
              type="button"
              className={`se-tb-btn${popover === 'code' || (mode === 'visual' && editor?.isActive('codeBlock')) ? ' is-active' : ''}`}
              onClick={() => setPopover(p => (p === 'code' ? null : 'code'))}
            >
              <span>{ed.codeBlock}</span>
              <ChevronDownIcon size={10} />
            </button>
            {popover === 'code' && (
              <div className="se-popover se-lang-grid">
                {CODE_LANGUAGES.map(l => (
                  <button
                    key={l.value || 'plain'}
                    type="button"
                    className="se-lang-opt"
                    onClick={() => cmdCodeBlock(l.value)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 5-Type Callout menu */}
          <div className="se-pop-wrap">
            <button
              type="button"
              className={`se-tb-btn${popover === 'callout' || (mode === 'visual' && editor?.isActive('callout')) ? ' is-active' : ''}`}
              onClick={() => setPopover(p => (p === 'callout' ? null : 'callout'))}
            >
              <span>{ed.callout}</span>
              <ChevronDownIcon size={10} />
            </button>
            {popover === 'callout' && (
              <div className="se-popover se-menu">
                {CALLOUT_KINDS.map(item => (
                  <button
                    key={item.value}
                    type="button"
                    className="se-menu-item"
                    onClick={() => cmdCallout(item.value)}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Visual Table Size Picker */}
          <div className="se-pop-wrap">
            <button
              type="button"
              className={`se-tb-btn${popover === 'table' || inTable ? ' is-active' : ''}`}
              onClick={() => setPopover(p => (p === 'table' ? null : 'table'))}
            >
              <span>{ed.table}</span>
              <ChevronDownIcon size={10} />
            </button>
            {popover === 'table' && (
              <div className="se-popover se-table-picker">
                <div className="se-pop-title">
                  {ed.tablePickTitle(tableHover.r, tableHover.c)}
                </div>
                <div className="se-table-grid">
                  {Array.from({ length: 6 }, (_, rIdx) =>
                    Array.from({ length: 6 }, (_, cIdx) => {
                      const r = rIdx + 1
                      const c = cIdx + 1
                      const active = r <= tableHover.r && c <= tableHover.c
                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          className={`se-table-cell-pick${active ? ' is-active' : ''}`}
                          aria-label={`${r}×${c}`}
                          onMouseEnter={() => setTableHover({ r, c })}
                          onFocus={() => setTableHover({ r, c })}
                          onClick={() => cmdTable(r, c)}
                        />
                      )
                    }),
                  )}
                </div>
              </div>
            )}
          </div>

          <button type="button" className="se-tb-btn" title={ed.detailsTitle} onClick={cmdDetails}>
            {ed.details}
          </button>

          <button type="button" className="se-tb-btn" title={ed.footnoteTitle} onClick={cmdFootnote}>
            {ed.footnote}
          </button>

          <button type="button" className="se-tb-btn" title={ed.dividerTitle} onClick={cmdHr}>
            {ed.divider}
          </button>

          {/* Swiss Color Swatch Token Picker */}
          <div className="se-pop-wrap">
            <button
              type="button"
              className={`se-tb-btn${popover === 'color' ? ' is-active' : ''}`}
              title={ed.colorTitle}
              onClick={() => setPopover(p => (p === 'color' ? null : 'color'))}
            >
              {ed.colorToken}
            </button>
            {popover === 'color' && (
              <div className="se-popover se-color-pop">
                <div className="se-pop-title">{ed.colorPopTitle}</div>
                <div className="se-swatch-row">
                  {SWISS_SWATCH_PRESETS.map(hex => (
                    <button
                      key={hex}
                      type="button"
                      className="se-swatch-btn"
                      title={hex}
                      style={{ backgroundColor: hex }}
                      onClick={() => cmdColorHex(hex)}
                    />
                  ))}
                </div>
                <div className="se-color-custom">
                  <input
                    type="text"
                    className="ac-input"
                    value={customHex}
                    maxLength={7}
                    onChange={e => setCustomHex(e.target.value)}
                  />
                  <button type="button" className="se-tb-btn is-primary" onClick={() => cmdColorHex(customHex)}>
                    {ed.insert}
                  </button>
                </div>
              </div>
            )}
          </div>

          {mode === 'visual' && (
            <button type="button" className="se-tb-btn" title={ed.clearFormatTitle} onClick={cmdClearFormat}>
              {ed.clearFormat}
            </button>
          )}
        </div>
      )}

      {/* ── Contextual Table Editing Bar (Auto-appears when cursor is inside a table) ── */}
      {inTable && editor && (
        <div className="se-bar se-table-bar" role="toolbar" aria-label={ed.tableBarLabel}>
          <span className="se-bar-label">{ed.tableBarLabel}</span>
          <button type="button" className="se-mini-tb" onClick={() => editor.chain().focus().addRowBefore().run()}>
            {ed.rowBefore}
          </button>
          <button type="button" className="se-mini-tb" onClick={() => editor.chain().focus().addRowAfter().run()}>
            {ed.rowAfter}
          </button>
          <button type="button" className="se-mini-tb" onClick={() => editor.chain().focus().deleteRow().run()}>
            {ed.delRow}
          </button>
          <span className="se-sep" aria-hidden="true" />
          <button type="button" className="se-mini-tb" onClick={() => editor.chain().focus().addColumnBefore().run()}>
            {ed.colBefore}
          </button>
          <button type="button" className="se-mini-tb" onClick={() => editor.chain().focus().addColumnAfter().run()}>
            {ed.colAfter}
          </button>
          <button type="button" className="se-mini-tb" onClick={() => editor.chain().focus().deleteColumn().run()}>
            {ed.delCol}
          </button>
          <span className="se-sep" aria-hidden="true" />
          <button type="button" className="se-mini-tb is-danger" onClick={() => editor.chain().focus().deleteTable().run()}>
            {ed.delTable}
          </button>
        </div>
      )}

      {/* ── Compact Single-Row Collapsible Find & Replace Strip ── */}
      {findOpen && (
        <div
          className={`se-find-bar${replaceOpen ? ' has-replace' : ''}`}
          role="search"
          aria-label={ed.findTitle}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              closeFindBar()
            }
          }}
        >
          <div className="se-find-row">
            <div className="se-find-main">
            <div className={`se-find-field${findQuery && findTotal === 0 ? ' is-empty' : ''}`}>
              <SearchIcon size={12} className="se-find-lead-ico" />
              <input
                ref={findInputRef}
                type="text"
                className="se-find-input"
                placeholder={ed.findPlaceholder}
                aria-label={ed.findPlaceholder}
                value={findQuery}
                autoFocus
                onChange={e => {
                  setFindQuery(e.target.value)
                  setFindIndex(0)
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    stepFind(e.shiftKey ? -1 : 1)
                  }
                }}
              />
              {findQuery && (
                <span className={`se-find-count${findTotal === 0 ? ' is-zero' : ''}`} aria-live="polite">
                  {findTotal > 0 ? `${safeFindIndex + 1}/${findTotal}` : '0/0'}
                </span>
              )}
              <button
                type="button"
                className={`se-find-flag${findCaseSensitive ? ' is-active' : ''}`}
                aria-pressed={findCaseSensitive}
                title={findCaseSensitive ? ed.caseSensitiveOn : ed.caseSensitive}
                onClick={() => {
                  setFindCaseSensitive(v => !v)
                  setFindIndex(0)
                }}
              >
                Aa
              </button>
            </div>

            <div className="se-find-nav" role="group" aria-label={ed.findBtn}>
              <button
                type="button"
                className="se-find-btn se-find-icon"
                disabled={findTotal === 0}
                title={`${ed.prevMatch} (⇧↵)`}
                aria-label={ed.prevMatch}
                onClick={() => stepFind(-1)}
              >
                <ChevronUpIcon size={11} />
              </button>
              <button
                type="button"
                className="se-find-btn se-find-icon"
                disabled={findTotal === 0}
                title={`${ed.nextMatch} (↵)`}
                aria-label={ed.nextMatch}
                onClick={() => stepFind(1)}
              >
                <ChevronDownIcon size={11} />
              </button>
            </div>

            <button
              type="button"
              className={`se-find-btn se-find-replace-toggle${replaceOpen ? ' is-active' : ''}`}
              aria-expanded={replaceOpen}
              title={`${ed.replaceToggle} (⌘H)`}
              onClick={() => {
                setReplaceOpen(prev => {
                  const next = !prev
                  if (next) {
                    requestAnimationFrame(() => replaceInputRef.current?.focus())
                  }
                  return next
                })
              }}
            >
              <span>{ed.replaceToggle}</span>
              <span className="se-find-toggle-ico">
                {replaceOpen ? <ChevronUpIcon size={10} /> : <ChevronDownIcon size={10} />}
              </span>
            </button>
          </div>

          {replaceOpen && (
            <div className="se-find-replace">
              <div className="se-find-field se-find-replace-field">
                <input
                  ref={replaceInputRef}
                  type="text"
                  className="se-find-input"
                  placeholder={ed.replacePlaceholder}
                  aria-label={ed.replacePlaceholder}
                  value={replaceQuery}
                  onChange={e => setReplaceQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      if (e.metaKey || e.ctrlKey) replaceAll()
                      else replaceCurrent()
                    }
                  }}
                />
              </div>
              <button
                type="button"
                className="se-find-btn"
                disabled={findTotal === 0}
                title={`${ed.replaceOne} (↵)`}
                onClick={replaceCurrent}
              >
                {ed.replaceOne}
              </button>
              <button
                type="button"
                className="se-find-btn"
                disabled={findTotal === 0}
                title={`${ed.replaceAll} (⌘↵)`}
                onClick={replaceAll}
              >
                {ed.replaceAll}
              </button>
            </div>
          )}

            <button
              type="button"
              className="se-find-btn se-find-icon se-find-close"
              aria-label={ed.closeFind}
              title={`${ed.closeFind} (Esc)`}
              onClick={closeFindBar}
            >
              <CloseIcon size={12} />
            </button>
          </div>
        </div>
      )}

      {/* ── Main Editing Body + Optional Outline Rail ── */}
      <div className={`se-workspace${outlineOpen ? ' has-outline' : ''}`} style={{ minHeight }}>
        <div className="se-canvas-col">
          {mode === 'visual' ? (
            <div
              ref={visualWrapRef}
              className="se-visual-wrap"
              onClick={e => {
                if (e.target === e.currentTarget) {
                  setSlashState(null)
                  setMentionState(null)
                  editor?.commands.focus('end')
                }
              }}
            >
              <EditorContent editor={editor} />
              {slashState && slashMatches.length > 0 && (
                <div
                  className="se-slash-menu"
                  role="listbox"
                  aria-label={ed.slashAria}
                  style={{ top: slashState.top, left: slashState.left }}
                >
                  <div className="se-slash-head">
                    <span>{ed.slashHead}</span>
                    <span className="se-kbd-hints">
                      <ArrowUpIcon size={10} />
                      <ArrowDownIcon size={10} />
                      <EnterKeyIcon size={10} />
                    </span>
                  </div>
                  {slashMatches.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={idx === slashState.selectedIdx % slashMatches.length}
                      className={`se-slash-item${idx === slashState.selectedIdx % slashMatches.length ? ' is-active' : ''}`}
                      onMouseDown={e => {
                        e.preventDefault()
                        executeSlashCommand(item)
                      }}
                    >
                      <span className="se-slash-cmd">{item.cmd}</span>
                      <span className="se-slash-text">
                        <strong>{ed.slashItems[item.id]?.label || item.label}</strong>
                        <small>{ed.slashItems[item.id]?.hint || item.hint}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {mentionState && mentionState.mode === 'visual' && (
                <div
                  className="se-mention-menu"
                  role="listbox"
                  aria-label={ed.mentionAria}
                  style={{ top: mentionState.top, left: mentionState.left }}
                >
                  <div className="se-slash-head">
                    <span>{ed.mentionHead}</span>
                    <span className="se-kbd-hints">
                      <ArrowUpIcon size={10} />
                      <ArrowDownIcon size={10} />
                      <EnterKeyIcon size={10} />
                    </span>
                  </div>
                  {mentionLoading && mentionItems.length === 0 ? (
                    <div className="se-mention-empty">{ed.mentionSearching}</div>
                  ) : mentionItems.length === 0 ? (
                    <div className="se-mention-empty">{ed.mentionEmpty}</div>
                  ) : (
                    mentionItems.map((cand, idx) => (
                      <button
                        key={cand.id}
                        type="button"
                        role="option"
                        aria-selected={idx === mentionState.selectedIdx % mentionItems.length}
                        className={`se-mention-item${idx === mentionState.selectedIdx % mentionItems.length ? ' is-active' : ''}`}
                        onMouseDown={e => {
                          e.preventDefault()
                          insertMentionCandidate(cand)
                        }}
                      >
                        <GuestbookAvatar seed={cand.id || cand.username} avatarUrl={cand.avatarUrl} frame={cand.avatarFrame} size={24} />
                        <span className="se-mention-meta">
                          <strong>{cand.displayName}</strong>
                          <small>@{cand.username}</small>
                        </span>
                        {cand.roleLabel && <span className="se-mention-role">{cand.roleLabel}</span>}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className={`ac-split-panes se-source-panes${mode === 'source' ? ' is-write-only' : ''}`}>
              <div className="se-source-wrap">
                <textarea
                  ref={textareaRef}
                  className="ac-md-textarea se-source-textarea"
                  placeholder={placeholder}
                  value={value}
                  onChange={e => {
                    onChange(e.target.value)
                    detectSourceMention(e.target.value, e.target.selectionStart ?? e.target.value.length)
                  }}
                  onClick={e => {
                    const el = e.currentTarget
                    detectSourceMention(el.value, el.selectionStart ?? el.value.length)
                  }}
                  onKeyUp={e => {
                    if (['ArrowUp', 'ArrowDown', 'Enter', 'Escape', 'Tab'].includes(e.key)) return
                    const el = e.currentTarget
                    detectSourceMention(el.value, el.selectionStart ?? el.value.length)
                  }}
                  onKeyDown={handleSourceKeyDown}
                  onPaste={handleSourcePaste}
                  onDrop={handleSourceDrop}
                  onScroll={handleSourceScroll}
                />
                {mentionState && mentionState.mode === 'source' && (
                  <div
                    className="se-mention-menu"
                    role="listbox"
                    aria-label={ed.mentionAria}
                    style={{ top: mentionState.top, left: mentionState.left }}
                  >
                    <div className="se-slash-head">
                      <span>{ed.mentionHead}</span>
                      <span className="se-kbd-hints">
                        <ArrowUpIcon size={10} />
                        <ArrowDownIcon size={10} />
                        <EnterKeyIcon size={10} />
                      </span>
                    </div>
                    {mentionLoading && mentionItems.length === 0 ? (
                      <div className="se-mention-empty">{ed.mentionSearching}</div>
                    ) : mentionItems.length === 0 ? (
                      <div className="se-mention-empty">{ed.mentionEmpty}</div>
                    ) : (
                      mentionItems.map((cand, idx) => (
                        <button
                          key={cand.id}
                          type="button"
                          role="option"
                          aria-selected={idx === mentionState.selectedIdx % mentionItems.length}
                          className={`se-mention-item${idx === mentionState.selectedIdx % mentionItems.length ? ' is-active' : ''}`}
                          onMouseDown={e => {
                            e.preventDefault()
                            insertMentionCandidate(cand)
                          }}
                        >
                          <GuestbookAvatar seed={cand.id || cand.username} avatarUrl={cand.avatarUrl} frame={cand.avatarFrame} size={24} />
                          <span className="se-mention-meta">
                            <strong>{cand.displayName}</strong>
                            <small>@{cand.username}</small>
                          </span>
                          {cand.roleLabel && <span className="se-mention-role">{cand.roleLabel}</span>}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
              {mode === 'split' && (
                <div
                  ref={previewRef}
                  className="ac-md-preview md-prose"
                  dangerouslySetInnerHTML={{
                    __html: previewHtml || `<p style="color:var(--muted)">${ed.previewEmpty}</p>`,
                  }}
                />
              )}
            </div>
          )}
        </div>

        {outlineOpen && (
          <aside className="se-outline-rail" aria-label={ed.outlineHead}>
            <div className="se-outline-head">
              <span>{ed.outlineHead}</span>
              <button
                type="button"
                className="se-mini-act"
                aria-label={ed.outlineClose}
                onClick={() => setOutlineOpen(false)}
              >
                <CloseIcon size={11} />
              </button>
            </div>
            {headings.length === 0 ? (
              <div className="se-outline-empty">{ed.outlineEmpty}</div>
            ) : (
              <ul className="se-outline-list">
                {headings.map((h, i) => (
                  <li key={`${h.line}-${i}`} style={{ paddingLeft: `${Math.max(0, h.level - 2) * 12}px` }}>
                    <button
                      type="button"
                      className="se-outline-btn"
                      onClick={() => jumpToHeading(h.text, h.line)}
                    >
                      <span>H{h.level}</span>
                      <em>{h.text}</em>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}
      </div>

      {/* ── Unified Bottom Statusbar ── */}
      <div className="ac-editor-statusbar">
        <span>{statusLeft || ed.statusDefault}</span>
        <span className="se-status-desktop-hint">
          {mode === 'visual' ? ed.statusVisual : mode === 'split' ? ed.statusSplit : ed.statusSource}
          {onSearchMentions ? ed.statusMention : ''}
          {ed.statusTail}
        </span>
      </div>
    </div>
  )
})
