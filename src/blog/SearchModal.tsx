import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { getCirclesI18n } from '../utils/i18n-circles'
import { UTILITY_UI_I18N } from '../utils/i18n-identity'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { navigate } from '../router'
import {
  searchCirclesAndThreads,
  type CircleSummary,
  type CircleThreadItem,
} from '../circles/circlesApi'
import { fetchPosts } from './api'
import { useBookmarks } from './bookmarks'
import {
  ArcadeGridIcon,
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  EnterKeyIcon,
  HistoryIcon,
  MarketStoreIcon,
  StarIcon,
} from '../components/SwissIcons'
import type { BlogBootstrap, PostSummary } from './types'

interface SearchModalProps {
  open: boolean
  language: Language
  bootstrap?: BlogBootstrap | null
  onToggleTheme?: () => void
  onOpenShare?: () => void
  onOpenShortcuts?: () => void
  onClose: () => void
}

interface PaletteCopy {
  placeholder: string
  mobilePlaceholder: string
  allCats: string
  recent: string
  clearRecent: string
  quickJump: string
  quickJumpCompact: string
  showMoreCmds: (n: number) => string
  collapseCmds: string
  cancel: string
  popular: string
  hotTags: string
  matchedCmds: string
  matchedPosts: (n: number) => string
  viewAllResults: (n: number) => string
  resetFilters: string
  navMove: string
  navOpen: string
  navClose: string
  indexedPosts: (n: number) => string
  cmdTheme: string
  cmdThemeSub: string
  cmdShare: string
  cmdShareSub: string
  cmdRss: string
  cmdAbout: string
  clearInput: string
}

const PALETTE_I18N: Record<Language, PaletteCopy> = {
  zh: {
    placeholder: '搜索文章、标签、页面，或输入指令（如 主题 / 友链 / RSS）…',
    mobilePlaceholder: '搜索文章、论坛、标签…',
    allCats: '全部分类',
    recent: '最近搜索',
    clearRecent: '清空',
    quickJump: '快速直达 & 快捷指令',
    quickJumpCompact: '快速直达',
    showMoreCmds: n => `展开更多入口与指令 (+${n})`,
    collapseCmds: '收起更多入口',
    cancel: '取消',
    popular: '热门阅读',
    hotTags: '热门标签',
    matchedCmds: '快捷指令',
    matchedPosts: n => `匹配文章 · ${n}`,
    viewAllResults: n => `在首页查看全部 ${n} 篇结果`,
    resetFilters: '清空筛选条件',
    navMove: '选择',
    navOpen: '打开',
    navClose: '关闭',
    indexedPosts: n => `已索引 ${n} 篇`,
    cmdTheme: '切换浅色 / 深色主题',
    cmdThemeSub: 'THEME',
    cmdShare: '分享当前页面卡片',
    cmdShareSub: 'SHARE',
    cmdRss: 'RSS 订阅源',
    cmdAbout: '关于本站',
    clearInput: '清空输入',
  },
  'zh-TW': {
    placeholder: '搜尋文章、標籤、頁面，或輸入指令（如 主題 / 友鏈 / RSS）…',
    mobilePlaceholder: '搜尋文章、論壇、標籤…',
    allCats: '全部分類',
    recent: '最近搜尋',
    clearRecent: '清空',
    quickJump: '快速直達 & 快捷指令',
    quickJumpCompact: '快速直達',
    showMoreCmds: n => `展開更多入口與指令 (+${n})`,
    collapseCmds: '收合更多入口',
    cancel: '取消',
    popular: '熱門閱讀',
    hotTags: '熱門標籤',
    matchedCmds: '快捷指令',
    matchedPosts: n => `符合文章 · ${n}`,
    viewAllResults: n => `在首頁檢視全部 ${n} 篇結果`,
    resetFilters: '清除篩選條件',
    navMove: '選擇',
    navOpen: '開啟',
    navClose: '關閉',
    indexedPosts: n => `已索引 ${n} 篇`,
    cmdTheme: '切換淺色 / 深色主題',
    cmdThemeSub: 'THEME',
    cmdShare: '分享目前頁面卡片',
    cmdShareSub: 'SHARE',
    cmdRss: 'RSS 訂閱源',
    cmdAbout: '關於本站',
    clearInput: '清除輸入',
  },
  en: {
    placeholder: 'Search articles, tags, pages, or commands (theme / links / rss)…',
    mobilePlaceholder: 'Search posts, circles, tags…',
    allCats: 'All Categories',
    recent: 'Recent Searches',
    clearRecent: 'Clear',
    quickJump: 'Quick Jump & Actions',
    quickJumpCompact: 'Quick Jump',
    showMoreCmds: n => `Show ${n} more shortcuts`,
    collapseCmds: 'Show fewer',
    cancel: 'Cancel',
    popular: 'Popular Reading',
    hotTags: 'Hot Tags',
    matchedCmds: 'Commands',
    matchedPosts: n => `Matching Articles · ${n}`,
    viewAllResults: n => `View all ${n} results on home`,
    resetFilters: 'Reset filters',
    navMove: 'Navigate',
    navOpen: 'Open',
    navClose: 'Close',
    indexedPosts: n => `${n} indexed`,
    cmdTheme: 'Toggle Light / Dark Theme',
    cmdThemeSub: 'THEME',
    cmdShare: 'Share Current Page Card',
    cmdShareSub: 'SHARE',
    cmdRss: 'RSS Feed',
    cmdAbout: 'About',
    clearInput: 'Clear query',
  },
  ja: {
    placeholder: '記事・タグ・ページを検索、またはコマンドを入力…',
    mobilePlaceholder: '記事・サークル・タグを検索…',
    allCats: 'すべて',
    recent: '最近の検索',
    clearRecent: 'クリア',
    quickJump: 'クイック移動 & アクション',
    quickJumpCompact: 'クイック移動',
    showMoreCmds: n => `さらに ${n} 件を表示`,
    collapseCmds: '折りたたむ',
    cancel: '閉じる',
    popular: '人気の記事',
    hotTags: '人気タグ',
    matchedCmds: 'コマンド',
    matchedPosts: n => `一致する記事 · ${n}`,
    viewAllResults: n => `すべての結果 (${n}) を表示`,
    resetFilters: '絞り込みを解除',
    navMove: '移動',
    navOpen: '開く',
    navClose: '閉じる',
    indexedPosts: n => `${n} 件収録`,
    cmdTheme: 'ライト / ダーク切替',
    cmdThemeSub: 'THEME',
    cmdShare: '現在のページを共有',
    cmdShareSub: 'SHARE',
    cmdRss: 'RSS フィード',
    cmdAbout: 'このサイトについて',
    clearInput: 'クリア',
  },
  ko: {
    placeholder: '글, 태그, 페이지 검색 또는 명령 입력…',
    mobilePlaceholder: '글, 서클, 태그 검색…',
    allCats: '전체 카테고리',
    recent: '최근 검색',
    clearRecent: '지우기',
    quickJump: '빠른 이동 & 동작',
    quickJumpCompact: '빠른 이동',
    showMoreCmds: n => `항목 ${n}개 더 보기`,
    collapseCmds: '접기',
    cancel: '닫기',
    popular: '인기 글',
    hotTags: '인기 태그',
    matchedCmds: '명령',
    matchedPosts: n => `검색 결과 · ${n}`,
    viewAllResults: n => `전체 ${n}개 결과 보기`,
    resetFilters: '필터 초기화',
    navMove: '이동',
    navOpen: '열기',
    navClose: '닫기',
    indexedPosts: n => `${n}편 색인`,
    cmdTheme: '라이트 / 다크 테마 전환',
    cmdThemeSub: 'THEME',
    cmdShare: '현재 페이지 카드 공유',
    cmdShareSub: 'SHARE',
    cmdRss: 'RSS 피드',
    cmdAbout: '소개',
    clearInput: '지우기',
  },
  ru: {
    placeholder: 'Поиск статей, тегов, страниц или команд…',
    mobilePlaceholder: 'Поиск статей, кругов, тегов…',
    allCats: 'Все разделы',
    recent: 'Недавний поиск',
    clearRecent: 'Очистить',
    quickJump: 'Быстрый переход и действия',
    quickJumpCompact: 'Быстрый переход',
    showMoreCmds: n => `Показать ещё ${n}`,
    collapseCmds: 'Свернуть',
    cancel: 'Закрыть',
    popular: 'Популярное',
    hotTags: 'Теги',
    matchedCmds: 'Команды',
    matchedPosts: n => `Статьи · ${n}`,
    viewAllResults: n => `Все результаты (${n})`,
    resetFilters: 'Сбросить фильтры',
    navMove: 'Выбор',
    navOpen: 'Открыть',
    navClose: 'Закрыть',
    indexedPosts: n => `${n} в индексе`,
    cmdTheme: 'Переключить тему',
    cmdThemeSub: 'THEME',
    cmdShare: 'Поделиться страницей',
    cmdShareSub: 'SHARE',
    cmdRss: 'RSS-лента',
    cmdAbout: 'О сайте',
    clearInput: 'Очистить',
  },
  fr: {
    placeholder: 'Rechercher articles, tags, pages ou commandes…',
    mobilePlaceholder: 'Rechercher articles, cercles, tags…',
    allCats: 'Toutes catégories',
    recent: 'Recherches récentes',
    clearRecent: 'Effacer',
    quickJump: 'Accès rapide & actions',
    quickJumpCompact: 'Accès rapide',
    showMoreCmds: n => `Afficher ${n} de plus`,
    collapseCmds: 'Réduire',
    cancel: 'Fermer',
    popular: 'Articles populaires',
    hotTags: 'Tags populaires',
    matchedCmds: 'Commandes',
    matchedPosts: n => `Articles · ${n}`,
    viewAllResults: n => `Voir les ${n} résultats`,
    resetFilters: 'Réinitialiser',
    navMove: 'Naviguer',
    navOpen: 'Ouvrir',
    navClose: 'Fermer',
    indexedPosts: n => `${n} indexés`,
    cmdTheme: 'Changer de thème',
    cmdThemeSub: 'THEME',
    cmdShare: 'Partager la page',
    cmdShareSub: 'SHARE',
    cmdRss: 'Flux RSS',
    cmdAbout: 'À propos',
    clearInput: 'Effacer',
  },
  de: {
    placeholder: 'Artikel, Tags, Seiten oder Befehle suchen…',
    mobilePlaceholder: 'Artikel, Kreise, Tags suchen…',
    allCats: 'Alle Kategorien',
    recent: 'Letzte Suchen',
    clearRecent: 'Leeren',
    quickJump: 'Schnellzugriff & Aktionen',
    quickJumpCompact: 'Schnellzugriff',
    showMoreCmds: n => `${n} weitere anzeigen`,
    collapseCmds: 'Weniger anzeigen',
    cancel: 'Schließen',
    popular: 'Beliebte Artikel',
    hotTags: 'Beliebte Tags',
    matchedCmds: 'Befehle',
    matchedPosts: n => `Artikel · ${n}`,
    viewAllResults: n => `Alle ${n} Ergebnisse`,
    resetFilters: 'Filter zurücksetzen',
    navMove: 'Wählen',
    navOpen: 'Öffnen',
    navClose: 'Schließen',
    indexedPosts: n => `${n} indexiert`,
    cmdTheme: 'Hell / Dunkel umschalten',
    cmdThemeSub: 'THEME',
    cmdShare: 'Seite teilen',
    cmdShareSub: 'SHARE',
    cmdRss: 'RSS-Feed',
    cmdAbout: 'Über',
    clearInput: 'Leeren',
  },
  es: {
    placeholder: 'Buscar artículos, etiquetas, páginas o comandos…',
    mobilePlaceholder: 'Buscar artículos, círculos, tags…',
    allCats: 'Todas las categorías',
    recent: 'Búsquedas recientes',
    clearRecent: 'Limpiar',
    quickJump: 'Acceso rápido y acciones',
    quickJumpCompact: 'Acceso rápido',
    showMoreCmds: n => `Mostrar ${n} más`,
    collapseCmds: 'Mostrar menos',
    cancel: 'Cerrar',
    popular: 'Artículos populares',
    hotTags: 'Etiquetas',
    matchedCmds: 'Comandos',
    matchedPosts: n => `Artículos · ${n}`,
    viewAllResults: n => `Ver los ${n} resultados`,
    resetFilters: 'Restablecer filtros',
    navMove: 'Mover',
    navOpen: 'Abrir',
    navClose: 'Cerrar',
    indexedPosts: n => `${n} indexados`,
    cmdTheme: 'Cambiar tema claro / oscuro',
    cmdThemeSub: 'THEME',
    cmdShare: 'Compartir página',
    cmdShareSub: 'SHARE',
    cmdRss: 'Feed RSS',
    cmdAbout: 'Acerca de',
    clearInput: 'Limpiar',
  },
  pt: {
    placeholder: 'Pesquisar artigos, tags, páginas ou comandos…',
    mobilePlaceholder: 'Buscar artigos, círculos, tags…',
    allCats: 'Todas as categorias',
    recent: 'Buscas recentes',
    clearRecent: 'Limpar',
    quickJump: 'Acesso rápido e ações',
    quickJumpCompact: 'Acesso rápido',
    showMoreCmds: n => `Mostrar mais ${n}`,
    collapseCmds: 'Mostrar menos',
    cancel: 'Fechar',
    popular: 'Leituras populares',
    hotTags: 'Tags populares',
    matchedCmds: 'Comandos',
    matchedPosts: n => `Artigos · ${n}`,
    viewAllResults: n => `Ver todos os ${n} resultados`,
    resetFilters: 'Limpar filtros',
    navMove: 'Navegar',
    navOpen: 'Abrir',
    navClose: 'Fechar',
    indexedPosts: n => `${n} indexados`,
    cmdTheme: 'Alternar tema claro / escuro',
    cmdThemeSub: 'THEME',
    cmdShare: 'Compartilhar página',
    cmdShareSub: 'SHARE',
    cmdRss: 'Feed RSS',
    cmdAbout: 'Sobre',
    clearInput: 'Limpar',
  },
}

const RECENT_KEY = 'wwwss-recent-searches-v1'
const MAX_RECENT = 6

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, MAX_RECENT) : []
  } catch {
    return []
  }
}

function saveRecent(list: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, MAX_RECENT)))
  } catch {
    /* ignore quota errors */
  }
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function highlightText(text: string, query: string): ReactNode {
  const tokens = query
    .trim()
    .split(/\s+/)
    .filter(t => t.length > 0)
    .slice(0, 5)
  if (!tokens.length || !text) return text
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi')
  const parts = text.split(pattern)
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="bl-search-mark">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

function formatCompactDate(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`
}

type SearchViewportMode = 'mobile' | 'tablet' | 'desktop'

function getSearchViewportMode(): SearchViewportMode {
  if (typeof window === 'undefined') return 'desktop'
  if (window.matchMedia('(max-width: 679px)').matches) return 'mobile'
  if (window.matchMedia('(max-width: 1024px)').matches) return 'tablet'
  return 'desktop'
}

function useSearchViewportMode(): SearchViewportMode {
  const [mode, setMode] = useState<SearchViewportMode>(() => getSearchViewportMode())

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mqMobile = window.matchMedia('(max-width: 679px)')
    const mqTablet = window.matchMedia('(max-width: 1024px)')
    const sync = () => {
      setMode(mqMobile.matches ? 'mobile' : mqTablet.matches ? 'tablet' : 'desktop')
    }
    sync()
    mqMobile.addEventListener('change', sync)
    mqTablet.addEventListener('change', sync)
    return () => {
      mqMobile.removeEventListener('change', sync)
      mqTablet.removeEventListener('change', sync)
    }
  }, [])

  return mode
}

interface QuickCommand {
  id: string
  label: string
  badge: string
  keywords: string
  icon:
    | 'home'
    | 'shanshi'
    | 'arcade'
    | 'archive'
    | 'series'
    | 'links'
    | 'guestbook'
    | 'domains'
    | 'globe'
    | 'page'
    | 'theme'
    | 'share'
    | 'rss'
    | 'print'
    | 'kbd'
  group: 'nav' | 'action'
  desktopOnly?: boolean
  run: () => void
}

function CmdIcon({ kind }: { kind: QuickCommand['icon'] }) {
  const p = {
    width: 14,
    height: 14,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'square' as const,
    strokeLinejoin: 'miter' as const,
    'aria-hidden': true as const,
  }
  switch (kind) {
    case 'home':
      return (
        <svg {...p}>
          <path d="M2 7.5L8 2.5L14 7.5V13.5H2V7.5Z" />
          <path d="M6.2 13.5V9.5H9.8V13.5" />
        </svg>
      )
    case 'shanshi':
      return <MarketStoreIcon size={14} />
    case 'arcade':
      return <ArcadeGridIcon size={14} />
    case 'archive':
      return (
        <svg {...p}>
          <rect x="2" y="2.5" width="12" height="3.2" />
          <path d="M3 5.7V13.5H13V5.7" />
          <path d="M6.2 9H9.8" />
        </svg>
      )
    case 'series':
      return (
        <svg {...p}>
          <rect x="2.5" y="2.5" width="11" height="3" />
          <rect x="2.5" y="6.8" width="11" height="3" />
          <rect x="2.5" y="11" width="7.5" height="2.5" />
        </svg>
      )
    case 'print':
      return (
        <svg {...p}>
          <path d="M4.5 6V2.5H11.5V6" />
          <rect x="2.5" y="6" width="11" height="5" />
          <path d="M4.5 9.5H11.5V13.5H4.5V9.5Z" />
        </svg>
      )
    case 'kbd':
      return (
        <svg {...p}>
          <rect x="2" y="3.5" width="12" height="9" />
          <path d="M4.5 6.5H6M7.5 6.5H9M10.5 6.5H11.5M5 9.8H11" />
        </svg>
      )
    case 'links':
      return (
        <svg {...p}>
          <path d="M6.5 9.5L9.5 6.5" />
          <path d="M9 4.5H12.5V8" />
          <path d="M7 11.5H3.5V8" />
        </svg>
      )
    case 'guestbook':
      return (
        <svg {...p}>
          <path d="M2.5 3H13.5V11H6.5L3 13.5V11H2.5V3Z" />
          <path d="M5.5 6.2H10.5M5.5 8.4H8.5" />
        </svg>
      )
    case 'domains':
      return (
        <svg {...p}>
          <rect x="2.5" y="2.5" width="4.5" height="4.5" />
          <rect x="9" y="2.5" width="4.5" height="4.5" />
          <rect x="2.5" y="9" width="4.5" height="4.5" />
          <rect x="9" y="9" width="4.5" height="4.5" fill="var(--accent)" stroke="var(--accent)" />
        </svg>
      )
    case 'globe':
      return (
        <svg {...p}>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M2.5 8H13.5M8 2.5C9.6 4.2 9.6 11.8 8 13.5M8 2.5C6.4 4.2 6.4 11.8 8 13.5" />
        </svg>
      )
    case 'theme':
      return (
        <svg {...p}>
          <rect x="2.5" y="2.5" width="11" height="11" />
          <rect x="8" y="2.5" width="5.5" height="11" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'share':
      return (
        <svg {...p}>
          <path d="M8 2.5V9.5M5 5.5L8 2.5L11 5.5" />
          <path d="M3 9.5V13.5H13V9.5" />
        </svg>
      )
    case 'rss':
      return (
        <svg {...p}>
          <rect x="3" y="11" width="2" height="2" fill="currentColor" stroke="none" />
          <path d="M3 7.5A5.5 5.5 0 0 1 8.5 13M3 3.5A9.5 9.5 0 0 1 12.5 13" />
        </svg>
      )
    default:
      return (
        <svg {...p}>
          <rect x="3" y="2" width="10" height="12" />
          <path d="M5.5 5.5H10.5M5.5 8.5H10.5M5.5 11.2H8.5" />
        </svg>
      )
  }
}

export function SearchModal({
  open,
  language,
  bootstrap,
  onToggleTheme,
  onOpenShare,
  onOpenShortcuts,
  onClose,
}: SearchModalProps) {
  const b = BLOG_I18N[language]
  const p = PALETTE_I18N[language]
  const up = UPGRADE_I18N[language]
  const { bookmarks, remove: removeBookmark, clear: clearBookmarks } = useBookmarks()
  const viewportMode = useSearchViewportMode()
  const isCompactMode = viewportMode !== 'desktop'
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  const [q, setQ] = useState('')
  const [activeCategory, setActiveCategory] = useState<string>('')
  const [results, setResults] = useState<PostSummary[]>([])
  const [circleHits, setCircleHits] = useState<CircleSummary[]>([])
  const [threadHits, setThreadHits] = useState<CircleThreadItem[]>([])
  const [totalMatches, setTotalMatches] = useState(0)
  const [loading, setLoading] = useState(false)
  const [popularPosts, setPopularPosts] = useState<PostSummary[]>([])
  const [popularLoaded, setPopularLoaded] = useState(false)
  const [recent, setRecent] = useState<string[]>(() => (typeof window !== 'undefined' ? loadRecent() : []))
  const [activeIdx, setActiveIdx] = useState(0)
  const [showAllCommands, setShowAllCommands] = useState(false)

  const rememberQuery = useCallback((term: string) => {
    const clean = term.trim()
    if (!clean) return
    setRecent(prev => {
      const next = [clean, ...prev.filter(item => item.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_RECENT)
      saveRecent(next)
      return next
    })
  }, [])

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (open) {
      if (!dlg.open) dlg.showModal()
      setActiveIdx(0)
      setShowAllCommands(false)
      requestAnimationFrame(() => inputRef.current?.focus())
    } else if (dlg.open) {
      dlg.close()
    }
  }, [open])

  // Lazily fetch popular articles once on first open
  useEffect(() => {
    if (!open || popularLoaded) return
    const controller = new AbortController()
    fetchPosts({ sort: 'popular', limit: 4 }, controller.signal)
      .then(res => {
        if (!controller.signal.aborted) {
          setPopularPosts(res.posts)
          setPopularLoaded(true)
        }
      })
      .catch(() => {
        /* ignore */
      })
    return () => controller.abort()
  }, [open, popularLoaded])

  // Live search & category filter
  const isFiltering = Boolean(q.trim() || activeCategory)

  useEffect(() => {
    if (!open) return
    const trimmed = q.trim()
    if (!trimmed && !activeCategory) {
      setResults([])
      setCircleHits([])
      setThreadHits([])
      setTotalMatches(0)
      setLoading(false)
      return
    }
    const controller = new AbortController()
    const delay = trimmed ? 160 : 0
    const timer = window.setTimeout(() => {
      setLoading(true)
      const postPromise = fetchPosts(
        {
          q: trimmed || undefined,
          category: activeCategory || undefined,
          limit: 10,
        },
        controller.signal,
      )
      const circlePromise =
        trimmed && !activeCategory
          ? searchCirclesAndThreads({ q: trimmed, limit: 5 }, controller.signal).catch(() => ({
              circles: [] as CircleSummary[],
              threads: [] as CircleThreadItem[],
            }))
          : Promise.resolve({ circles: [] as CircleSummary[], threads: [] as CircleThreadItem[] })

      Promise.all([postPromise, circlePromise])
        .then(([res, cRes]) => {
          if (!controller.signal.aborted) {
            setResults(res.posts)
            setTotalMatches(res.total)
            setCircleHits(cRes.circles || [])
            setThreadHits(cRes.threads || [])
            setActiveIdx(0)
          }
        })
        .catch(() => {
          /* ignore */
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, delay)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [open, q, activeCategory])

  // Build quick commands respecting site modules
  const quickCommands = useMemo<QuickCommand[]>(() => {
    const mods = bootstrap?.settings.navModules
    const linksEnabled = bootstrap?.settings.friendLinks?.enabled ?? true
    const go = (path: string) => () => {
      onClose()
      navigate(path)
    }

    const cmds: QuickCommand[] = [
      {
        id: 'nav-home',
        label: b.nav.blog,
        badge: '/',
        keywords: 'home index blog 首页 文章 博客',
        icon: 'home',
        group: 'nav',
        run: go('/'),
      },
    ]

    if (mods?.circles !== false) {
      cmds.push({
        id: 'nav-circles',
        label: b.nav.circles,
        badge: '/forum',
        keywords: 'forum circles community discussions boards 论坛 板块 圈子 社区 讨论',
        icon: 'links',
        group: 'nav',
        run: go('/forum'),
      })
    }

    const ecoEnabled = bootstrap?.settings.economy?.enabled !== false
    if (ecoEnabled && mods?.shanshi !== false) {
      cmds.push({
        id: 'nav-shanshi',
        label: b.nav.shanshi,
        badge: '/shanshi',
        keywords: 'shanshi market shop items frames medals uid bag 市集 商店 道具 头像框 勋章 靓号 行囊',
        icon: 'shanshi',
        group: 'nav',
        run: go('/shanshi'),
      })
    }

    if (ecoEnabled && bootstrap?.settings.economy?.games?.enabled !== false && mods?.arcade !== false) {
      cmds.push({
        id: 'nav-arcade',
        label: b.nav.arcade,
        badge: '/arcade',
        keywords: 'arcade games quarry codebreaker mines wheel blackjack hilo 游艺 游戏 盲盒 破译 探矿 转盘 21点 高低',
        icon: 'arcade',
        group: 'nav',
        run: go('/arcade'),
      })
    }

    if (mods?.archive !== false) {
      cmds.push({
        id: 'nav-archive',
        label: b.nav.archive,
        badge: '/archive',
        keywords: 'archive timeline years 归档 时间轴 目录',
        icon: 'archive',
        group: 'nav',
        run: go('/archive'),
      })
    }

    cmds.push({
      id: 'nav-series',
      label: up.seriesIndex.navLabel,
      badge: '/series',
      keywords: 'series collection monographs 专栏 连载 合集 系列',
      icon: 'series',
      group: 'nav',
      run: go('/series'),
    })

    if (linksEnabled) {
      cmds.push({
        id: 'nav-links',
        label: b.nav.links,
        badge: '/links',
        keywords: 'links friends blogroll 友链 友情链接 邻居',
        icon: 'links',
        group: 'nav',
        run: go('/links'),
      })
    }

    if (mods?.guestbook !== false) {
      cmds.push({
        id: 'nav-guestbook',
        label: b.nav.guestbook,
        badge: '/guestbook',
        keywords: 'guestbook wall messages 留言 留言墙 访客',
        icon: 'guestbook',
        group: 'nav',
        run: go('/guestbook'),
      })
    }

    if (mods?.domains !== false) {
      cmds.push({
        id: 'nav-domains',
        label: b.nav.domains,
        badge: '/domains',
        keywords: 'domains collection portfolio 域名 藏品',
        icon: 'domains',
        group: 'nav',
        run: go('/domains'),
      })
    }

    if (mods?.observatory !== false) {
      cmds.push({
        id: 'nav-observatory',
        label: b.nav.observatory,
        badge: '/observatory',
        keywords: 'observatory globe stats analytics 观测站 地球 访客 统计',
        icon: 'globe',
        group: 'nav',
        run: go('/observatory'),
      })
    }

    const aboutPage = bootstrap?.navPages.find(pg => pg.slug === 'about')
    cmds.push({
      id: 'nav-about',
      label: aboutPage && (language === 'zh' || language === 'zh-TW') ? aboutPage.title : p.cmdAbout,
      badge: '/about',
      keywords: 'about profile bio contact 关于 介绍 联系',
      icon: 'page',
      group: 'nav',
      run: go('/about'),
    })

    if (onToggleTheme) {
      cmds.push({
        id: 'act-theme',
        label: p.cmdTheme,
        badge: p.cmdThemeSub,
        keywords: 'theme dark light mode color 主题 深色 浅色 暗黑 模式',
        icon: 'theme',
        group: 'action',
        run: () => {
          onToggleTheme()
          onClose()
        },
      })
    }

    if (onOpenShare) {
      cmds.push({
        id: 'act-share',
        label: p.cmdShare,
        badge: p.cmdShareSub,
        keywords: 'share card qr og 分享 二维码 海报 卡片',
        icon: 'share',
        group: 'action',
        run: () => {
          onClose()
          window.setTimeout(() => onOpenShare(), 60)
        },
      })
    }

    cmds.push({
      id: 'act-print',
      label: up.cite.printCmd,
      badge: 'PDF',
      keywords: 'print pdf export 打印 导出',
      icon: 'print',
      group: 'action',
      desktopOnly: true,
      run: () => {
        onClose()
        window.setTimeout(() => window.print(), 80)
      },
    })

    if (onOpenShortcuts) {
      cmds.push({
        id: 'act-shortcuts',
        label: up.shortcuts.cmdLabel,
        badge: '?',
        keywords: 'shortcuts keyboard keys help 快捷键 键盘 帮助',
        icon: 'kbd',
        group: 'action',
        desktopOnly: true,
        run: () => {
          onClose()
          window.setTimeout(() => onOpenShortcuts(), 60)
        },
      })
    }

    cmds.push({
      id: 'act-rss',
      label: p.cmdRss,
      badge: '/rss.xml',
      keywords: 'rss atom feed subscribe 订阅',
      icon: 'rss',
      group: 'action',
      run: () => {
        onClose()
        window.open('/rss.xml', '_blank', 'noopener,noreferrer')
      },
    })

    return cmds
  }, [bootstrap, b.nav, language, p, up, onToggleTheme, onOpenShare, onOpenShortcuts, onClose])

  const discoveryCmdPool = useMemo(
    () => (isCompactMode ? quickCommands.filter(cmd => !cmd.desktopOnly) : quickCommands),
    [isCompactMode, quickCommands],
  )

  const COLLAPSED_DISCOVERY_COUNT = 6

  const visibleDiscoveryCommands = useMemo(() => {
    if (!isCompactMode || showAllCommands) return discoveryCmdPool
    return discoveryCmdPool.slice(0, COLLAPSED_DISCOVERY_COUNT)
  }, [isCompactMode, showAllCommands, discoveryCmdPool])

  const hiddenDiscoveryCount = isCompactMode
    ? Math.max(0, discoveryCmdPool.length - COLLAPSED_DISCOVERY_COUNT)
    : 0

  const matchedCommands = useMemo(() => {
    const trimmed = q.trim().toLowerCase()
    if (!trimmed) return []
    return quickCommands
      .filter(
        cmd =>
          cmd.label.toLowerCase().includes(trimmed) ||
          cmd.badge.toLowerCase().includes(trimmed) ||
          cmd.keywords.toLowerCase().includes(trimmed),
      )
      .slice(0, 4)
  }, [q, quickCommands])

  const isMobile = viewportMode === 'mobile'
  const visiblePopularPosts = useMemo(
    () => (isMobile ? popularPosts.slice(0, 3) : popularPosts),
    [isMobile, popularPosts],
  )
  const visibleRecent = useMemo(
    () => (isMobile ? recent.slice(0, 5) : recent),
    [isMobile, recent],
  )
  const visibleBookmarks = useMemo(
    () => (isMobile ? bookmarks.slice(0, 3) : bookmarks.slice(0, 6)),
    [isMobile, bookmarks],
  )

  // Flat list of keyboard-selectable actions in current view (strictly matches visual render order)
  const flatActions = useMemo(() => {
    const actions: Array<{ key: string; run: () => void }> = []
    if (!isFiltering) {
      const pushCommands = () => {
        for (const cmd of visibleDiscoveryCommands) {
          actions.push({ key: cmd.id, run: cmd.run })
        }
      }
      const pushPopular = () => {
        for (const post of visiblePopularPosts) {
          actions.push({
            key: `pop-${post.id}`,
            run: () => {
              onClose()
              navigate(`/posts/${encodeURIComponent(post.slug)}`)
            },
          })
        }
      }
      if (isMobile) {
        pushPopular()
      } else if (isCompactMode) {
        pushPopular()
        pushCommands()
      } else {
        pushCommands()
        pushPopular()
      }
    } else {
      for (const cmd of matchedCommands) {
        actions.push({ key: `m-${cmd.id}`, run: cmd.run })
      }
      for (const post of results) {
        actions.push({
          key: `hit-${post.id}`,
          run: () => {
            if (q.trim()) rememberQuery(q)
            onClose()
            navigate(`/posts/${encodeURIComponent(post.slug)}`)
          },
        })
      }
      for (const circle of circleHits) {
        actions.push({
          key: `cr-${circle.id}`,
          run: () => {
            if (q.trim()) rememberQuery(q)
            onClose()
            navigate(`/f/${encodeURIComponent(circle.slug)}`)
          },
        })
      }
      for (const thread of threadHits) {
        actions.push({
          key: `th-${thread.id}`,
          run: () => {
            if (q.trim()) rememberQuery(q)
            onClose()
            navigate(`/t/${encodeURIComponent(thread.id)}`)
          },
        })
      }
    }
    return actions
  }, [
    isFiltering,
    isMobile,
    isCompactMode,
    visibleDiscoveryCommands,
    visiblePopularPosts,
    matchedCommands,
    results,
    circleHits,
    threadHits,
    q,
    rememberQuery,
    onClose,
  ])

  // Keep activeIdx within bounds & scroll into view
  useEffect(() => {
    if (activeIdx >= flatActions.length) {
      setActiveIdx(flatActions.length > 0 ? 0 : -1)
    }
  }, [flatActions.length, activeIdx])

  const scrollActiveIntoView = useCallback((idx: number) => {
    requestAnimationFrame(() => {
      const el = bodyRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${idx}"]`)
      el?.scrollIntoView({ block: 'nearest' })
    })
  }, [])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!flatActions.length) return
      const next = (activeIdx + 1) % flatActions.length
      setActiveIdx(next)
      scrollActiveIntoView(next)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (!flatActions.length) return
      const next = (activeIdx - 1 + flatActions.length) % flatActions.length
      setActiveIdx(next)
      scrollActiveIntoView(next)
    } else if (e.key === 'Enter') {
      if (flatActions.length > 0 && activeIdx >= 0 && activeIdx < flatActions.length) {
        e.preventDefault()
        flatActions[activeIdx].run()
      } else if (q.trim()) {
        e.preventDefault()
        rememberQuery(q)
        onClose()
        navigate(`/?q=${encodeURIComponent(q.trim())}`)
      }
    }
  }

  const categories = bootstrap?.taxonomy.categories ?? []
  const hotTags = useMemo(() => (bootstrap?.taxonomy.tags ?? []).slice(0, 12), [bootstrap])
  const visibleHotTags = useMemo(
    () => (isMobile ? hotTags.slice(0, 6) : hotTags),
    [isMobile, hotTags],
  )
  const inputPlaceholder = viewportMode === 'mobile' ? p.mobilePlaceholder : p.placeholder

  let cmdCursor = 0

  const renderCommandBtn = (cmd: QuickCommand, highlightQuery?: string) => {
    const idx = cmdCursor++
    const isActive = activeIdx === idx
    return (
      <button
        key={cmd.id}
        type="button"
        data-cmd-idx={idx}
        className={`bl-search-cmd${cmd.group === 'action' ? ' bl-search-cmd--action' : ''}${isActive ? ' is-active' : ''}`}
        onMouseEnter={() => setActiveIdx(idx)}
        onClick={cmd.run}
      >
        <span className="bl-search-cmd-left">
          <span className="bl-search-cmd-ico">
            <CmdIcon kind={cmd.icon} />
          </span>
          <span className="bl-search-cmd-label">
            {highlightQuery ? highlightText(cmd.label, highlightQuery) : cmd.label}
          </span>
        </span>
        <span className="bl-search-cmd-badge">{cmd.badge}</span>
      </button>
    )
  }

  const renderQuickCommandsSection = () => {
    if (!isCompactMode) {
      return (
        <section className="bl-search-sec bl-search-sec--cmds">
          <div className="bl-search-sec-head">
            <span>{p.quickJump}</span>
            <span className="bl-search-sec-meta">{String(visibleDiscoveryCommands.length).padStart(2, '0')}</span>
          </div>
          <div className="bl-search-cmds">{visibleDiscoveryCommands.map(cmd => renderCommandBtn(cmd))}</div>
        </section>
      )
    }

    const navCmds = visibleDiscoveryCommands.filter(cmd => cmd.group === 'nav')
    const actionCmds = visibleDiscoveryCommands.filter(cmd => cmd.group === 'action')

    return (
      <section className="bl-search-sec bl-search-sec--cmds">
        <div className="bl-search-sec-head">
          <span>{p.quickJumpCompact}</span>
          <span className="bl-search-sec-meta">
            {String(visibleDiscoveryCommands.length).padStart(2, '0')} / {String(discoveryCmdPool.length).padStart(2, '0')}
          </span>
        </div>
        {navCmds.length > 0 && (
          <div className="bl-search-cmds bl-search-cmds--nav">{navCmds.map(cmd => renderCommandBtn(cmd))}</div>
        )}
        {actionCmds.length > 0 && (
          <div className="bl-search-cmds bl-search-cmds--actions">{actionCmds.map(cmd => renderCommandBtn(cmd))}</div>
        )}
        {hiddenDiscoveryCount > 0 && (
          <button
            type="button"
            className="bl-search-cmds-toggle"
            aria-expanded={showAllCommands}
            onClick={() => setShowAllCommands(prev => !prev)}
          >
            <span>{showAllCommands ? p.collapseCmds : p.showMoreCmds(hiddenDiscoveryCount)}</span>
            {showAllCommands ? <ChevronUpIcon size={12} /> : <ChevronDownIcon size={12} />}
          </button>
        )}
      </section>
    )
  }

  const renderPopularSection = () => {
    if (visiblePopularPosts.length === 0) return null
    return (
      <section className="bl-search-sec bl-search-sec--popular">
        <div className="bl-search-sec-head">
          <span>{p.popular}</span>
          <span className="bl-search-sec-meta">TOP {visiblePopularPosts.length}</span>
        </div>
        <div className="bl-search-list bl-search-list--popular">
          {visiblePopularPosts.map((post, i) => {
            const idx = cmdCursor++
            const isActive = activeIdx === idx
            return (
              <button
                key={post.id}
                type="button"
                data-cmd-idx={idx}
                className={`bl-search-pop${isActive ? ' is-active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  onClose()
                  navigate(`/posts/${encodeURIComponent(post.slug)}`)
                }}
              >
                <span className="bl-search-pop-rank">{String(i + 1).padStart(2, '0')}</span>
                <span className="bl-search-pop-main">
                  <span className="bl-search-pop-title">{post.title}</span>
                  <span className="bl-search-pop-meta">
                    {post.category && <span className="bl-search-hit-cat">{post.category.name}</span>}
                    <span>{b.home.minRead(post.readingMinutes)}</span>
                    <span className="bl-search-meta-sep" aria-hidden="true">/</span>
                    <span>
                      {post.viewCount} {b.post.views}
                    </span>
                  </span>
                </span>
                <span className="bl-search-arrow" aria-hidden="true">
                  <ArrowRightIcon size={12} />
                </span>
              </button>
            )
          })}
        </div>
      </section>
    )
  }

  const renderHotTagsSection = () => {
    if (visibleHotTags.length === 0) return null
    return (
      <section className="bl-search-sec bl-search-sec--tags">
        <div className="bl-search-sec-head">
          <span>{p.hotTags}</span>
          <span className="bl-search-sec-meta">#{visibleHotTags.length}</span>
        </div>
        <div className="bl-search-chips">
          {visibleHotTags.map(tag => (
            <button
              key={tag.id}
              type="button"
              className="bl-search-tag"
              onClick={() => {
                onClose()
                navigate(`/tags/${encodeURIComponent(tag.slug)}`)
              }}
            >
              <span>#{tag.name}</span>
              {typeof tag.postCount === 'number' && <span className="bl-search-tag-n">{tag.postCount}</span>}
            </button>
          ))}
        </div>
      </section>
    )
  }

  return (
    <dialog
      ref={dialogRef}
      className="ps-dialog bl-search-dialog"
      data-viewport={viewportMode}
      aria-label={b.search.title}
      onClose={onClose}
      onKeyDown={handleKeyDown}
      onClick={e => {
        if (e.target === dialogRef.current) onClose()
      }}
    >
      {/* ── Top Command Input Bar ── */}
      <div className="bl-search-head">
        <div className="bl-search-field">
          <span className="bl-search-icon" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="square"
              strokeLinejoin="miter"
            >
              <circle cx="7" cy="7" r="4.8" />
              <path d="M10.8 10.8L14 14" />
            </svg>
          </span>
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            className="bl-search-input"
            value={q}
            onChange={e => {
              setQ(e.target.value)
              setActiveIdx(0)
            }}
            placeholder={inputPlaceholder}
            aria-label={p.placeholder}
            autoComplete="off"
            spellCheck={false}
          />
          {q ? (
            <button
              type="button"
              className="bl-search-clear-btn"
              onClick={() => {
                setQ('')
                setActiveIdx(0)
                inputRef.current?.focus()
              }}
              aria-label={p.clearInput}
              title={p.clearInput}
            >
              <CloseIcon size={12} />
            </button>
          ) : (
            !isCompactMode && <kbd className="bl-kbd bl-search-esc-hint">ESC</kbd>
          )}
        </div>
        {isCompactMode ? (
          <button
            type="button"
            className="bl-search-close bl-search-close--text"
            onClick={onClose}
            aria-label={b.search.close}
          >
            {viewportMode === 'mobile' ? p.cancel : p.navClose}
          </button>
        ) : (
          <button
            type="button"
            className="ps-dialog-close bl-search-close"
            onClick={onClose}
            aria-label={b.search.close}
          >
            <CloseIcon size={14} />
          </button>
        )}
      </div>

      {/* ── Category Scope Filter Pills ── */}
      {categories.length > 0 && (
        <div className="bl-search-cats" role="tablist" aria-label={b.home.categories}>
          <button
            type="button"
            role="tab"
            aria-selected={!activeCategory}
            className={`bl-search-cat${!activeCategory ? ' is-active' : ''}`}
            onClick={() => {
              setActiveCategory('')
              setActiveIdx(0)
              inputRef.current?.focus()
            }}
          >
            {p.allCats}
          </button>
          {categories.map(cat => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat.slug}
              className={`bl-search-cat${activeCategory === cat.slug ? ' is-active' : ''}`}
              onClick={() => {
                setActiveCategory(prev => (prev === cat.slug ? '' : cat.slug))
                setActiveIdx(0)
                inputRef.current?.focus()
              }}
            >
              <span>{cat.name}</span>
              {typeof cat.postCount === 'number' && <span className="bl-search-cat-n">{cat.postCount}</span>}
            </button>
          ))}
        </div>
      )}

      {/* ── Scrollable Results / Command Discovery Body ── */}
      <div className="bl-search-body" ref={bodyRef}>
        {!isFiltering ? (
          <>
            {/* Recent Searches */}
            {visibleRecent.length > 0 && (
              <section className="bl-search-sec bl-search-sec--recent">
                <div className="bl-search-sec-head">
                  <span>{p.recent}</span>
                  <button
                    type="button"
                    className="bl-search-sec-action"
                    onClick={() => {
                      setRecent([])
                      saveRecent([])
                    }}
                  >
                    {p.clearRecent}
                  </button>
                </div>
                <div className="bl-search-chips">
                  {visibleRecent.map(term => (
                    <button
                      key={term}
                      type="button"
                      className="bl-search-chip"
                      onClick={() => {
                        setQ(term)
                        setActiveIdx(0)
                        inputRef.current?.focus()
                      }}
                    >
                      <span className="bl-search-chip-mark">
                        <HistoryIcon size={11} />
                      </span>
                      <span>{term}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Discovery Sections: Ultra-lean on Mobile (Tags + Top 3), Search-first on Tablet, Command-first on Desktop */}
            {isMobile ? (
              <>
                {renderHotTagsSection()}
                {renderPopularSection()}
              </>
            ) : isCompactMode ? (
              <>
                {renderPopularSection()}
                {renderHotTagsSection()}
                {renderQuickCommandsSection()}
              </>
            ) : (
              <>
                {renderQuickCommandsSection()}
                {renderPopularSection()}
                {renderHotTagsSection()}
              </>
            )}

            {/* Saved Reading List Bookmarks */}
            {visibleBookmarks.length > 0 && (
              <section className="bl-search-sec bl-search-sec--bookmarks">
                <div className="bl-search-sec-head">
                  <span>
                    {up.bookmark.heading} · {bookmarks.length}
                  </span>
                  <button type="button" className="bl-search-sec-action" onClick={clearBookmarks}>
                    {up.bookmark.clearAll}
                  </button>
                </div>
                <div className="bl-search-list">
                  {visibleBookmarks.map(bm => (
                    <div key={bm.slug} className="bl-search-bm-row">
                      <button
                        type="button"
                        className="bl-search-bm-open"
                        onClick={() => {
                          onClose()
                          navigate(`/posts/${encodeURIComponent(bm.slug)}`)
                        }}
                      >
                        <span className="bl-search-pop-rank" aria-hidden="true">
                          <StarIcon size={12} filled />
                        </span>
                        <span className="bl-search-pop-main">
                          <span className="bl-search-pop-title">{bm.title}</span>
                          <span className="bl-search-pop-meta">
                            {bm.categoryName && <span className="bl-search-hit-cat">{bm.categoryName}</span>}
                            <span>{b.home.minRead(bm.readingMinutes)}</span>
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="bl-search-bm-del"
                        aria-label={up.bookmark.removeAria}
                        title={up.bookmark.removeAria}
                        onClick={() => removeBookmark(bm.slug)}
                      >
                        <CloseIcon size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <>
            {/* Matched Quick Commands when typing */}
            {matchedCommands.length > 0 && (
              <section className="bl-search-sec">
                <div className="bl-search-sec-head">
                  <span>{p.matchedCmds}</span>
                </div>
                <div className="bl-search-cmds bl-search-cmds--matched">
                  {matchedCommands.map(cmd => renderCommandBtn(cmd, q))}
                </div>
              </section>
            )}

            {/* Search / Category Filtered Articles */}
            <section className="bl-search-sec">
              <div className="bl-search-sec-head">
                <span>{loading ? b.search.searching : p.matchedPosts(totalMatches)}</span>
                {(q || activeCategory) && (
                  <button
                    type="button"
                    className="bl-search-sec-action"
                    onClick={() => {
                      setQ('')
                      setActiveCategory('')
                      setActiveIdx(0)
                      inputRef.current?.focus()
                    }}
                  >
                    {p.resetFilters}
                  </button>
                )}
              </div>

              {loading && (
                <div className="bl-search-loading">
                  <span className="bl-search-pulse" />
                  <span>{b.search.searching}</span>
                </div>
              )}

              {!loading && results.length === 0 && (
                <div className="bl-search-empty">
                  <p>{b.search.noResults}</p>
                  <button
                    type="button"
                    className="ps-btn-glass"
                    onClick={() => {
                      setQ('')
                      setActiveCategory('')
                      inputRef.current?.focus()
                    }}
                  >
                    {p.resetFilters}
                  </button>
                </div>
              )}

              {!loading && results.length > 0 && (
                <div className="bl-search-list bl-search-list--hits">
                  {results.map(post => {
                    const idx = cmdCursor++
                    const isActive = activeIdx === idx
                    return (
                      <button
                        key={post.id}
                        type="button"
                        data-cmd-idx={idx}
                        className={`bl-search-hit${isActive ? ' is-active' : ''}`}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => {
                          if (q.trim()) rememberQuery(q)
                          onClose()
                          navigate(`/posts/${encodeURIComponent(post.slug)}`)
                        }}
                      >
                        <div className="bl-search-hit-top">
                          <div className="bl-search-hit-badges">
                            {post.pinned && <span className="bl-search-hit-pin">{b.home.pinned}</span>}
                            {post.category && <span className="bl-search-hit-cat">{post.category.name}</span>}
                            <span className="bl-search-hit-date">{formatCompactDate(post.publishedAt)}</span>
                          </div>
                          <span className="bl-search-hit-stat">
                            {b.home.minRead(post.readingMinutes)} · {post.viewCount} {b.post.views}
                          </span>
                        </div>
                        <strong className="bl-search-hit-title">{highlightText(post.title, q)}</strong>
                        {(post.protected || post.excerpt) && (
                          <span className="bl-search-hit-excerpt">
                            {post.protected
                              ? UTILITY_UI_I18N[language].lockedExcerpt(post.passwordHint)
                              : highlightText(post.excerpt, q)}
                          </span>
                        )}
                        {post.tags.length > 0 && (
                          <div className="bl-search-hit-tags">
                            {post.tags.slice(0, 4).map(t => (
                              <span key={t.id} className="bl-search-hit-tag">
                                #{t.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    )
                  })}
                  {q.trim() && totalMatches > results.length && (
                    <button
                      type="button"
                      className="bl-search-more-btn"
                      onClick={() => {
                        rememberQuery(q)
                        onClose()
                        navigate(`/?q=${encodeURIComponent(q.trim())}`)
                      }}
                    >
                      <span>{p.viewAllResults(totalMatches)}</span>
                      <ArrowRightIcon size={12} />
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Concurrent Circles & Threads Results */}
            {!loading && (circleHits.length > 0 || threadHits.length > 0) && (
              <section className="bl-search-sec">
                <div className="bl-search-sec-head">
                  <span>
                    {getCirclesI18n(language).directory.title} ({circleHits.length + threadHits.length})
                  </span>
                </div>
                <div className="bl-search-list bl-search-list--hits">
                  {circleHits.map(c => {
                    const idx = cmdCursor++
                    const isActive = activeIdx === idx
                    return (
                      <button
                        key={c.id}
                        type="button"
                        data-cmd-idx={idx}
                        className={`bl-search-hit${isActive ? ' is-active' : ''}`}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => {
                          if (q.trim()) rememberQuery(q)
                          onClose()
                          navigate(`/f/${encodeURIComponent(c.slug)}`)
                        }}
                      >
                        <div className="bl-search-hit-top">
                          <span className="bl-search-hit-cat">/f/{c.slug}</span>
                          <span className="bl-search-hit-stat">
                            {getCirclesI18n(language).directory.threadCount(c.threadCount)}
                          </span>
                        </div>
                        <strong className="bl-search-hit-title">{highlightText(c.name, q)}</strong>
                        {c.tagline && <span className="bl-search-hit-excerpt">{highlightText(c.tagline, q)}</span>}
                      </button>
                    )
                  })}
                  {threadHits.map(th => {
                    const idx = cmdCursor++
                    const isActive = activeIdx === idx
                    return (
                      <button
                        key={th.id}
                        type="button"
                        data-cmd-idx={idx}
                        className={`bl-search-hit${isActive ? ' is-active' : ''}`}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => {
                          if (q.trim()) rememberQuery(q)
                          onClose()
                          navigate(`/t/${encodeURIComponent(th.id)}`)
                        }}
                      >
                        <div className="bl-search-hit-top">
                          <span className="bl-search-hit-cat">/f/{th.circleSlug}</span>
                          <span className="bl-search-hit-stat">
                            {getCirclesI18n(language).thread.replyCount(th.replyCount)}
                          </span>
                        </div>
                        <strong className="bl-search-hit-title">{highlightText(th.title, q)}</strong>
                      </button>
                    )
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* ── Architectural Keyboard Legend Footer ── */}
      <div className="bl-search-foot">
        <div className="bl-search-keys">
          <span>
            <kbd className="bl-kbd bl-kbd--pair">
              <ArrowUpIcon size={9} />
              <ArrowDownIcon size={9} />
            </kbd>{' '}
            {p.navMove}
          </span>
          <span>
            <kbd className="bl-kbd">
              <EnterKeyIcon size={10} />
            </kbd>{' '}
            {p.navOpen}
          </span>
          <span>
            <kbd className="bl-kbd">ESC</kbd> {p.navClose}
          </span>
        </div>
        <div className="bl-search-foot-right">
          {typeof bootstrap?.stats?.posts === 'number' && (
            <span className="bl-search-indexed">{p.indexedPosts(bootstrap.stats.posts)}</span>
          )}
          <span className="bl-search-shortcut">⌘K / /</span>
        </div>
      </div>
    </dialog>
  )
}
