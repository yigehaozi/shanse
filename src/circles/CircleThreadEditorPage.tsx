import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react'
import { loadWebpOptimizePref, maybeOptimizeImageToWebp } from '../admin/imageOptimize'
import {
  SwissRichEditor,
  type EditorMentionCandidate,
  type SwissRichEditorHandle,
} from '../admin/SwissRichEditor'
import { useAuth } from '../auth/AuthContext'
import '../auth/auth.css'
import '../blog/prose.css'
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  CloseIcon,
  PlusIcon,
  ShanshiCoinIcon,
  BountyIcon,
  UploadIcon,
} from '../components/SwissIcons'
import { emitEconomyToast, emitRewardToast, notifyEconomyChanged, useEconomyConfig } from '../economy/economyApi'
import { formatCurrencyName, getEconomyCopy, resolveEconomyError } from '../utils/i18n-economy'
import { resolveAiTriggerFeedback } from '../utils/i18n-ai'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { ApiError } from '../guestbook/shared'
import { Link, navigate } from '../router'
import { getCirclesI18n, localizeCircleRole } from '../utils/i18n-circles'
import { getBrandDisplayName, getLocaleTag, type Language } from '../utils/languages'
import { rememberMentionCandidate } from '../blog/mentionRegistry'
import { CircleWorkspaceShell } from './CircleWorkspaceShell'
import { beginAjaxActivity } from '../utils/ajaxCache'
import {
  createCircleThread,
  fetchCircleDetail,
  fetchForumSections,
  fetchForumTags,
  fetchThreadDetail,
  getCachedCircleDetail,
  getCachedForumSections,
  joinCircle,
  searchCircleMentionCandidates,
  setCachedCircleDetail,
  setCachedForumSections,
  updateThread,
  uploadCircleImage,
  type CircleDetailResponse,
  type CircleSummary,
  type ForumBoardTreeItem,
  type ForumHotTag,
  type ThreadDebateInput,
  type ThreadEventInput,
  type ThreadKind,
  type ThreadPollInput,
  type ThreadResourceInput,
} from './circlesApi'
import { getForumCopy } from './forumI18n'
import './circles.css'
import { getThreadStudioI18n } from './threadStudioI18n'
import {
  ThreadTypeConfigPanel,
  createDefaultDebateDraft,
  createDefaultEventDraft,
  createDefaultPollDraft,
  createDefaultResourceDraft,
  debateDraftFromData,
  eventDraftFromData,
  localPickerToIso,
  pollDraftFromData,
  resourceDraftFromData,
  type DebateDraftState,
  type EventDraftState,
  type PollDraftState,
  type ResourceDraftState,
} from './ThreadTypeConfigPanel'
import { getThreadWidgetsI18n } from './threadWidgetsI18n'
import { useThreadTypesConfig } from './useThreadTypesConfig'

interface CircleThreadEditorPageProps {
  mode: 'create' | 'edit'
  slug?: string
  threadId?: string
  language: Language
}

interface StoredThreadDraft {
  title: string
  kind: ThreadKind
  tags?: string[]
  contentMd: string
  images: Array<{ url: string; alt: string }>
  pollDraft?: PollDraftState
  resourceDraft?: ResourceDraftState
  eventDraft?: EventDraftState
  debateDraft?: DebateDraftState
  savedAt: number
}

const VALID_KINDS: ThreadKind[] = [
  'discussion',
  'question',
  'showcase',
  'poll',
  'resource',
  'event',
  'debate',
  'announcement',
]

function isValidThreadKind(val: unknown): val is ThreadKind {
  return typeof val === 'string' && VALID_KINDS.includes(val as ThreadKind)
}

const MAX_TITLE_LEN = 160
const MAX_CONTENT_LEN = 20000
const MAX_GALLERY_IMAGES = 9
const DRAFT_PREFIX = 'wwwss-circle-thread-draft:'

function computeLiveMetrics(md: string) {
  const clean = md.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_~\-|`]/g, ' ')
  const cjk = (clean.match(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]/g) || []).length
  const latin = (
    clean
      .replace(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]/g, ' ')
      .match(/[A-Za-z0-9]+/g) || []
  ).length
  return { words: cjk + latin, minutes: Math.max(1, Math.ceil(cjk / 320 + latin / 220)) }
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

function formatDraftTime(ts: number, language: Language): string {
  try {
    return new Date(ts).toLocaleTimeString(getLocaleTag(language), {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function readStoredDraft(key: string): StoredThreadDraft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredThreadDraft>
    if (typeof parsed !== 'object' || !parsed) return null
    const kind: ThreadKind = isValidThreadKind(parsed.kind) ? parsed.kind : 'discussion'
    const images = Array.isArray(parsed.images)
      ? parsed.images
          .filter(
            (img): img is { url: string; alt: string } =>
              Boolean(img && typeof img.url === 'string' && typeof img.alt === 'string'),
          )
          .slice(0, MAX_GALLERY_IMAGES)
      : []
    return {
      title: typeof parsed.title === 'string' ? parsed.title.slice(0, MAX_TITLE_LEN) : '',
      kind,
      contentMd: typeof parsed.contentMd === 'string' ? parsed.contentMd.slice(0, MAX_CONTENT_LEN) : '',
      images,
      pollDraft: parsed.pollDraft,
      resourceDraft: parsed.resourceDraft,
      eventDraft: parsed.eventDraft,
      debateDraft: parsed.debateDraft,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    }
  } catch {
    return null
  }
}

interface EditBountyCopy {
  panelTitle: string
  addHint: (current: number, min: number, remMax: number, sym: string) => string
  settledWithBounty: (amount: number, sym: string) => string
  settledNoBounty: string
  authorOnlyHint: string
  maxReachedHint: (max: number, sym: string) => string
  totalAfterSave: (total: number, sym: string) => string
}

const EDIT_BOUNTY_I18N: Record<Language, EditBountyCopy> = {
  zh: {
    panelTitle: '问答悬赏',
    addHint: (cur, min, rem, s) =>
      `当前已冻结 ${cur} ${s}（不可撤回）；可追加 ${min}–${rem} ${s}，保存修改后即时生效。`,
    settledWithBounty: (amt, s) => `已采纳最佳答案，${amt} ${s} 悬赏已全额结算给答主，不可修改。`,
    settledNoBounty: '该问答已采纳最佳答案，无法再设置悬赏。',
    authorOnlyHint: '仅提问作者本人可设置或追加悬赏。',
    maxReachedHint: (max, s) => `当前悬赏已达单帖上限 ${max} ${s}。`,
    totalAfterSave: (total, s) => `保存后总悬赏：${total} ${s}`,
  },
  'zh-TW': {
    panelTitle: '問答懸賞',
    addHint: (cur, min, rem, s) =>
      `目前已凍結 ${cur} ${s}（不可撤回）；可追加 ${min}–${rem} ${s}，儲存修改後即時生效。`,
    settledWithBounty: (amt, s) => `已採納最佳答案，${amt} ${s} 懸賞已全額結算給答主，不可修改。`,
    settledNoBounty: '該問答已採納最佳答案，無法再設定懸賞。',
    authorOnlyHint: '僅提問作者本人可設定或追加懸賞。',
    maxReachedHint: (max, s) => `目前懸賞已達單帖上限 ${max} ${s}。`,
    totalAfterSave: (total, s) => `儲存後總懸賞：${total} ${s}`,
  },
  en: {
    panelTitle: 'Q&A Bounty',
    addHint: (cur, min, rem, s) =>
      `${cur} ${s} currently escrowed (non-refundable). Add ${min}–${rem} ${s} on save.`,
    settledWithBounty: (amt, s) => `Best answer accepted; ${amt} ${s} bounty has been settled and is locked.`,
    settledNoBounty: 'Best answer already accepted; bounties can no longer be added.',
    authorOnlyHint: 'Only the thread author can set or add a bounty.',
    maxReachedHint: (max, s) => `Bounty has reached the per-thread maximum of ${max} ${s}.`,
    totalAfterSave: (total, s) => `Total bounty after save: ${total} ${s}`,
  },
  ja: {
    panelTitle: 'Q&A 懸賞',
    addHint: (cur, min, rem, s) =>
      `現在 ${cur} ${s} を預託中（取消不可）。保存時に ${min}〜${rem} ${s} を追加できます。`,
    settledWithBounty: (amt, s) => `ベストアンサー採択済み。${amt} ${s} の懸賞は精算済みのため変更できません。`,
    settledNoBounty: 'ベストアンサー採択済みのため懸賞を設定できません。',
    authorOnlyHint: '懸賞の設定・追加は質問の作成者本人のみ可能です。',
    maxReachedHint: (max, s) => `懸賞額が上限 ${max} ${s} に達しています。`,
    totalAfterSave: (total, s) => `保存後の合計懸賞：${total} ${s}`,
  },
  ko: {
    panelTitle: 'Q&A 현상금',
    addHint: (cur, min, rem, s) =>
      `현재 ${cur} ${s} 예치됨(철회 불가). 저장 시 ${min}~${rem} ${s}를 추가할 수 있습니다.`,
    settledWithBounty: (amt, s) => `베스트 답변 채택 완료. ${amt} ${s} 현상금이 정산되어 변경할 수 없습니다.`,
    settledNoBounty: '베스트 답변이 이미 채택되어 현상금을 설정할 수 없습니다.',
    authorOnlyHint: '현상금 설정 및 추가는 질문 작성자만 가능합니다.',
    maxReachedHint: (max, s) => `현상금이 게시글 한도 ${max} ${s}에 도달했습니다.`,
    totalAfterSave: (total, s) => `저장 후 총 현상금: ${total} ${s}`,
  },
  ru: {
    panelTitle: 'Награда Q&A',
    addHint: (cur, min, rem, s) =>
      `Зарезервировано ${cur} ${s} (без отзыва). Можно добавить ${min}–${rem} ${s} при сохранении.`,
    settledWithBounty: (amt, s) => `Лучший ответ выбран; награда ${amt} ${s} выплачена и зафиксирована.`,
    settledNoBounty: 'Лучший ответ уже выбран; назначить награду нельзя.',
    authorOnlyHint: 'Назначать или увеличивать награду может только автор темы.',
    maxReachedHint: (max, s) => `Достигнут лимит награды на тему: ${max} ${s}.`,
    totalAfterSave: (total, s) => `Итоговая награда после сохранения: ${total} ${s}`,
  },
  fr: {
    panelTitle: 'Prime Q&R',
    addHint: (cur, min, rem, s) =>
      `${cur} ${s} engagés (non remboursables). Ajoutez ${min}–${rem} ${s} lors de l’enregistrement.`,
    settledWithBounty: (amt, s) => `Meilleure réponse retenue ; la prime de ${amt} ${s} est déjà réglée.`,
    settledNoBounty: 'Meilleure réponse déjà retenue ; impossible d’ajouter une prime.',
    authorOnlyHint: 'Seul l’auteur du sujet peut définir ou augmenter la prime.',
    maxReachedHint: (max, s) => `La prime a atteint le plafond de ${max} ${s}.`,
    totalAfterSave: (total, s) => `Prime totale après enregistrement : ${total} ${s}`,
  },
  de: {
    panelTitle: 'Q&A-Kopfgeld',
    addHint: (cur, min, rem, s) =>
      `Aktuell ${cur} ${s} hinterlegt (nicht erstattbar). Beim Speichern ${min}–${rem} ${s} erhöhen.`,
    settledWithBounty: (amt, s) => `Beste Antwort akzeptiert; ${amt} ${s} wurden ausgezahlt und gesperrt.`,
    settledNoBounty: 'Beste Antwort bereits akzeptiert; kein Kopfgeld mehr möglich.',
    authorOnlyHint: 'Nur der Autor kann ein Kopfgeld festlegen oder erhöhen.',
    maxReachedHint: (max, s) => `Maximales Kopfgeld von ${max} ${s} erreicht.`,
    totalAfterSave: (total, s) => `Gesamtkopfgeld nach Speichern: ${total} ${s}`,
  },
  es: {
    panelTitle: 'Recompensa Q&A',
    addHint: (cur, min, rem, s) =>
      `${cur} ${s} retenidos (no reembolsables). Puedes añadir ${min}–${rem} ${s} al guardar.`,
    settledWithBounty: (amt, s) => `Mejor respuesta aceptada; la recompensa de ${amt} ${s} ya fue liquidada.`,
    settledNoBounty: 'La mejor respuesta ya fue aceptada; no se puede añadir recompensa.',
    authorOnlyHint: 'Solo el autor del hilo puede fijar o ampliar la recompensa.',
    maxReachedHint: (max, s) => `Se alcanzó el límite de recompensa de ${max} ${s}.`,
    totalAfterSave: (total, s) => `Recompensa total al guardar: ${total} ${s}`,
  },
  pt: {
    panelTitle: 'Recompensa Q&A',
    addHint: (cur, min, rem, s) =>
      `${cur} ${s} retidos (não reembolsáveis). Adicione ${min}–${rem} ${s} ao salvar.`,
    settledWithBounty: (amt, s) => `Melhor resposta aceita; a recompensa de ${amt} ${s} já foi liquidada.`,
    settledNoBounty: 'Melhor resposta já aceita; não é mais possível definir recompensa.',
    authorOnlyHint: 'Apenas o autor do tópico pode definir ou ampliar a recompensa.',
    maxReachedHint: (max, s) => `A recompensa atingiu o limite de ${max} ${s}.`,
    totalAfterSave: (total, s) => `Recompensa total ao salvar: ${total} ${s}`,
  },
}

export function CircleThreadEditorPage({ mode, slug, threadId, language }: CircleThreadEditorPageProps) {
  const dict = getCirclesI18n(language)
  const st = getThreadStudioI18n(language)
  const wt = getThreadWidgetsI18n(language)
  const threadTypesCfg = useThreadTypesConfig({ forceRefresh: true })
  const ecoCfg = useEconomyConfig()
  const ecoCopy = getEconomyCopy(language)
  const ecoSym = ecoCfg?.currencySymbol || 'SS'
  const { user, loading: authLoading, authReady, openAuthModal } = useAuth()

  const initialCachedSections = mode === 'create' ? getCachedForumSections(user?.id) : null
  const initialBoardOptions = useMemo(
    () => (initialCachedSections?.boards || []).filter((b) => b.canPost || !user),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const initialPreferredSlug = (() => {
    if (slug) return slug
    if (mode !== 'create' || initialBoardOptions.length === 0) return ''
    try {
      const lastUsed = window.localStorage.getItem('wwwss-forum-last-board') || ''
      const preferred = initialBoardOptions.find((b) => b.slug === lastUsed) || initialBoardOptions[0]
      return preferred?.slug || ''
    } catch {
      return initialBoardOptions[0]?.slug || ''
    }
  })()
  const initialCachedDetail =
    mode === 'create' && initialPreferredSlug
      ? getCachedCircleDetail(initialPreferredSlug, user?.id)
      : null

  const [loading, setLoading] = useState(!initialCachedDetail)
  const [boardSwitching, setBoardSwitching] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [circle, setCircle] = useState<CircleSummary | null>(() => initialCachedDetail?.circle ?? null)
  const [circleMeta, setCircleMeta] = useState<CircleDetailResponse | null>(() => initialCachedDetail)
  const [canPost, setCanPost] = useState(() => Boolean(initialCachedDetail?.canPost))
  const [canEdit, setCanEdit] = useState(() => Boolean(initialCachedDetail?.canPost))
  const [canModerate, setCanModerate] = useState(() => Boolean(initialCachedDetail?.canModerate))
  const [threadLocked, setThreadLocked] = useState(false)
  const [pollLockedAfterVotes, setPollLockedAfterVotes] = useState(false)
  const [existingBountyAmount, setExistingBountyAmount] = useState<number>(0)
  const [existingBountyStatus, setExistingBountyStatus] = useState<'none' | 'open' | 'awarded' | 'refunded'>('none')
  const [hasAcceptedReply, setHasAcceptedReply] = useState(false)
  const [threadAuthorId, setThreadAuthorId] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [selectedSlug, setSelectedSlug] = useState<string>(initialPreferredSlug)
  const [boardOptions, setBoardOptions] = useState<ForumBoardTreeItem[]>(initialBoardOptions)
  const createInitializedRef = useRef(false)
  const hasCircleRef = useRef(Boolean(initialCachedDetail))
  const selectedSlugRef = useRef(selectedSlug)
  selectedSlugRef.current = selectedSlug
  const [tags, setTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [tagSuggestions, setTagSuggestions] = useState<ForumHotTag[]>([])
  const [tagFocus, setTagFocus] = useState(false)
  const fT = getForumCopy(language)
  const [kind, setKind] = useState<ThreadKind>(() => {
    if (mode === 'create' && typeof window !== 'undefined') {
      const qk = new URLSearchParams(window.location.search).get('kind')
      if (isValidThreadKind(qk) && qk !== 'announcement') return qk
    }
    return 'discussion'
  })
  const [contentMd, setContentMd] = useState('')
  const [images, setImages] = useState<Array<{ url: string; alt: string }>>([])
  const [pollDraft, setPollDraft] = useState<PollDraftState>(createDefaultPollDraft)
  const [resourceDraft, setResourceDraft] = useState<ResourceDraftState>(createDefaultResourceDraft)
  const [eventDraft, setEventDraft] = useState<EventDraftState>(createDefaultEventDraft)
  const [debateDraft, setDebateDraft] = useState<DebateDraftState>(createDefaultDebateDraft)
  const [bountyAmount, setBountyAmount] = useState<number>(0)
  const [unlockPrice, setUnlockPrice] = useState<number>(0)
  const [lockedContentMd, setLockedContentMd] = useState<string>('')
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    JSON.stringify({
      title: '',
      kind: 'discussion',
      contentMd: '',
      images: [],
      pollDraft: createDefaultPollDraft(),
      resourceDraft: createDefaultResourceDraft(),
      eventDraft: createDefaultEventDraft(),
      debateDraft: createDefaultDebateDraft(),
      bountyAmount: 0,
    }),
  )

  const [fullscreen, setFullscreen] = useState(false)
  const [uploadingInline, setUploadingInline] = useState(false)
  const [uploadingGallery, setUploadingGallery] = useState(false)
  const [galleryDragOver, setGalleryDragOver] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [joining, setJoining] = useState(false)
  const [restorableDraft, setRestorableDraft] = useState<StoredThreadDraft | null>(null)
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false)

  const formRef = useRef<HTMLFormElement>(null)
  const editorRef = useRef<SwissRichEditorHandle>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const leaveDialogRef = useRef<HTMLDialogElement>(null)
  const requestIdRef = useRef<string>(makeUuid())

  const activeSlug = circle?.slug || selectedSlug || slug || ''
  const draftKey = `${DRAFT_PREFIX}${activeSlug || 'forum'}:${mode === 'edit' && threadId ? threadId : 'new'}`
  const backUrl =
    mode === 'edit' && threadId
      ? `/t/${encodeURIComponent(threadId)}`
      : activeSlug
        ? `/f/${encodeURIComponent(activeSlug)}`
        : '/forum'

  // Sync URL prop slug if route changes
  useEffect(() => {
    if (slug) setSelectedSlug(slug)
  }, [slug])

  // Load postable forum boards in create mode (for direct /forum/new & inline board switching)
  useEffect(() => {
    if (mode !== 'create' || !authReady) return
    const cached = getCachedForumSections(user?.id)
    if (cached?.boards?.length) {
      const postable = cached.boards.filter((b) => b.canPost || !user)
      setBoardOptions(postable)
      if (!selectedSlugRef.current && !slug && postable.length > 0) {
        const lastUsed = (() => {
          try {
            return window.localStorage.getItem('wwwss-forum-last-board') || ''
          } catch {
            return ''
          }
        })()
        const preferred = postable.find((b) => b.slug === lastUsed) || postable[0]
        if (preferred) setSelectedSlug(preferred.slug)
      }
    }
    const ac = new AbortController()
    void fetchForumSections(ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return
        setCachedForumSections(res, user?.id)
        const postable = (res.boards || []).filter((b) => b.canPost || !user)
        setBoardOptions(postable)
        if (!selectedSlugRef.current && !slug && postable.length > 0) {
          const lastUsed = (() => {
            try {
              return window.localStorage.getItem('wwwss-forum-last-board') || ''
            } catch {
              return ''
            }
          })()
          const preferred = postable.find((b) => b.slug === lastUsed) || postable[0]
          if (preferred) setSelectedSlug(preferred.slug)
        }
      })
      .catch(() => {})
    return () => ac.abort()
  }, [mode, authReady, user?.id, slug])

  // Tag suggestions autocomplete
  useEffect(() => {
    if (!tagFocus) return
    const ac = new AbortController()
    const timer = window.setTimeout(() => {
      void fetchForumTags(tagInput.trim(), 10, ac.signal)
        .then((res) => {
          if (!ac.signal.aborted) {
            setTagSuggestions(
              (res.tags || []).filter((t) => !tags.some((x) => x.toLowerCase() === t.tag.toLowerCase())),
            )
          }
        })
        .catch(() => {})
    }, 120)
    return () => {
      window.clearTimeout(timer)
      ac.abort()
    }
  }, [tagFocus, tagInput, tags])

  const addTagValue = (raw: string) => {
    const cleaned = raw.trim().replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 24)
    if (!cleaned) return
    if (tags.length >= 5) return
    if (tags.some((x) => x.toLowerCase() === cleaned.toLowerCase())) {
      setTagInput('')
      return
    }
    setTags((prev) => [...prev, cleaned].slice(0, 5))
    setTagInput('')
  }

  const metrics = useMemo(() => computeLiveMetrics(contentMd), [contentMd])
  const charCount = contentMd.length
  const quotaRatio = Math.min(100, Math.round((charCount / MAX_CONTENT_LEN) * 100))

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        title,
        kind,
        contentMd,
        images,
        pollDraft,
        resourceDraft,
        eventDraft,
        debateDraft,
        bountyAmount,
      }),
    [title, kind, contentMd, images, pollDraft, resourceDraft, eventDraft, debateDraft, bountyAmount],
  )
  const isDirty = !loading && currentSnapshot !== savedSnapshot

  // Load circle (create mode) or thread + circle (edit mode) — Zero-flicker in-place AJAX board swap!
  const loadTarget = useCallback(
    async (signal?: AbortSignal) => {
      const targetBoardSlug = selectedSlug || slug || ''
      const isInPlaceBoardSwitch = mode === 'create' && hasCircleRef.current

      if (mode === 'create' && targetBoardSlug) {
        const cached = getCachedCircleDetail(targetBoardSlug, user?.id)
        if (cached) {
          hasCircleRef.current = true
          setCircle(cached.circle)
          setCircleMeta(cached)
          setCanPost(cached.canPost)
          setCanEdit(cached.canPost)
          setCanModerate(cached.canModerate)
          setNotFound(false)
          setLoading(false)
          if (!cached.canModerate) {
            setKind((prev) => (prev === 'announcement' ? 'discussion' : prev))
          }
          if (!createInitializedRef.current) {
            createInitializedRef.current = true
            const qk =
              typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('kind') : null
            const initKind: ThreadKind =
              isValidThreadKind(qk) &&
              threadTypesCfg.enabledKinds.includes(qk) &&
              (qk !== 'announcement' || cached.canModerate)
                ? qk
                : 'discussion'
            const defPoll = createDefaultPollDraft(threadTypesCfg)
            const defRes = createDefaultResourceDraft(threadTypesCfg)
            const defEv = createDefaultEventDraft(threadTypesCfg)
            const defDeb = createDefaultDebateDraft(threadTypesCfg)
            setKind(initKind)
            setPollDraft(defPoll)
            setResourceDraft(defRes)
            setEventDraft(defEv)
            setDebateDraft(defDeb)
            setSavedSnapshot(
              JSON.stringify({
                title: '',
                kind: initKind,
                contentMd: '',
                images: [],
                pollDraft: defPoll,
                resourceDraft: defRes,
                eventDraft: defEv,
                debateDraft: defDeb,
                bountyAmount: 0,
              }),
            )
            const localDraft = readStoredDraft(draftKey)
            if (localDraft && (localDraft.title.trim() || localDraft.contentMd.trim() || localDraft.images.length > 0)) {
              setRestorableDraft(localDraft)
            } else {
              setRestorableDraft(null)
            }
          }
        }
      }

      if (isInPlaceBoardSwitch) {
        if (!getCachedCircleDetail(targetBoardSlug, user?.id)) {
          setBoardSwitching(true)
        }
      } else if (!hasCircleRef.current) {
        setLoading(true)
      }
      setNotFound(false)
      const doneAjax = beginAjaxActivity()
      try {
        if (mode === 'edit' && threadId) {
          const detail = await fetchThreadDetail(threadId, { limit: 1 }, signal)
          if (signal?.aborted) return
          hasCircleRef.current = true
          setCircle(detail.circle)
          setCanEdit(detail.canEdit)
          setCanModerate(detail.canModerate)
          setCanPost(detail.canEdit)
          setThreadLocked(detail.thread.locked)
          setPollLockedAfterVotes(
            detail.thread.kind === 'poll' && Number(detail.thread.poll?.totalVoters || 0) > 0,
          )
          setExistingBountyAmount(Number(detail.thread.bountyAmount || 0))
          setExistingBountyStatus(detail.thread.bountyStatus || 'none')
          setHasAcceptedReply(Boolean(detail.thread.acceptedReplyId))
          setThreadAuthorId(detail.thread.author?.id || null)
          setBountyAmount(0)

          const initTitle = detail.thread.title || ''
          const initKind = detail.thread.kind || 'discussion'
          const initTags = Array.isArray(detail.thread.tags) ? detail.thread.tags : []
          const initContent = detail.thread.contentMd || ''
          const initImages = Array.isArray(detail.thread.images) ? detail.thread.images : []
          const initPoll = pollDraftFromData(detail.thread.poll)
          const initResource = resourceDraftFromData(detail.thread.resource)
          const initEvent = eventDraftFromData(detail.thread.event)
          const initDebate = debateDraftFromData(detail.thread.debate)

          setTitle(initTitle)
          setKind(initKind)
          setTags(initTags)
          setSelectedSlug(detail.circle.slug)
          setContentMd(initContent)
          setImages(initImages)
          setPollDraft(initPoll)
          setResourceDraft(initResource)
          setEventDraft(initEvent)
          setDebateDraft(initDebate)
          setSavedSnapshot(
            JSON.stringify({
              title: initTitle,
              kind: initKind,
              contentMd: initContent,
              images: initImages,
              pollDraft: initPoll,
              resourceDraft: initResource,
              eventDraft: initEvent,
              debateDraft: initDebate,
              bountyAmount: 0,
            }),
          )

          const localDraft = readStoredDraft(draftKey)
          if (
            localDraft &&
            (localDraft.title !== initTitle ||
              localDraft.contentMd !== initContent ||
              localDraft.kind !== initKind ||
              JSON.stringify(localDraft.images) !== JSON.stringify(initImages))
          ) {
            setRestorableDraft(localDraft)
          } else {
            setRestorableDraft(null)
          }
        } else {
          if (!targetBoardSlug) {
            setLoading(false)
            return
          }
          const detail = await fetchCircleDetail(targetBoardSlug, signal)
          if (signal?.aborted) return
          setCachedCircleDetail(targetBoardSlug, detail, user?.id)
          hasCircleRef.current = true
          setCircle(detail.circle)
          setCircleMeta(detail)
          setCanPost(detail.canPost)
          setCanEdit(detail.canPost)
          setCanModerate(detail.canModerate)
          setThreadLocked(false)
          setPollLockedAfterVotes(false)
          setExistingBountyAmount(0)
          setExistingBountyStatus('none')
          setHasAcceptedReply(false)
          setThreadAuthorId(null)
          setBountyAmount(0)

          if (createInitializedRef.current) {
            // In-place board switch: preserve ALL user input (title, tags, body, kind, structured drafts)
            if (!detail.canModerate) {
              setKind((prev) => (prev === 'announcement' ? 'discussion' : prev))
            }
          } else {
            createInitializedRef.current = true
            const qk =
              typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('kind') : null
            const initKind: ThreadKind =
              isValidThreadKind(qk) &&
              threadTypesCfg.enabledKinds.includes(qk) &&
              (qk !== 'announcement' || detail.canModerate)
                ? qk
                : 'discussion'
            const defPoll = createDefaultPollDraft(threadTypesCfg)
            const defRes = createDefaultResourceDraft(threadTypesCfg)
            const defEv = createDefaultEventDraft(threadTypesCfg)
            const defDeb = createDefaultDebateDraft(threadTypesCfg)
            setKind(initKind)
            setPollDraft(defPoll)
            setResourceDraft(defRes)
            setEventDraft(defEv)
            setDebateDraft(defDeb)
            const emptySnap = JSON.stringify({
              title: '',
              kind: initKind,
              contentMd: '',
              images: [],
              pollDraft: defPoll,
              resourceDraft: defRes,
              eventDraft: defEv,
              debateDraft: defDeb,
              bountyAmount: 0,
            })
            setSavedSnapshot(emptySnap)

            const localDraft = readStoredDraft(draftKey)
            if (localDraft && (localDraft.title.trim() || localDraft.contentMd.trim() || localDraft.images.length > 0)) {
              setRestorableDraft(localDraft)
            } else {
              setRestorableDraft(null)
            }
          }
        }
      } catch (err) {
        if (signal?.aborted) return
        if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
          if (!isInPlaceBoardSwitch) setNotFound(true)
          else toast.error(dict.auth.errors.generic)
        } else {
          toast.error(dict.auth.errors.generic)
        }
      } finally {
        doneAjax()
        if (!signal?.aborted) {
          setLoading(false)
          setBoardSwitching(false)
        }
      }
    },
    [mode, slug, selectedSlug, threadId, draftKey, dict.auth.errors.generic, user?.id],
  )

  useEffect(() => {
    if (!authReady) return
    const ac = new AbortController()
    void loadTarget(ac.signal)
    return () => ac.abort()
  }, [authReady, loadTarget, user?.id])

  useEffect(() => {
    if (mode !== 'create') return
    setResourceDraft((prev) => {
      const catValid = threadTypesCfg.resource.categories.some((c) => c.key === prev.category)
      const prValid = threadTypesCfg.resource.pricings.some((p) => p.key === prev.pricing)
      if (catValid && prValid) return prev
      return {
        ...prev,
        category: catValid ? prev.category : threadTypesCfg.resource.categories[0]?.key || prev.category,
        pricing: prValid ? prev.pricing : threadTypesCfg.resource.pricings[0]?.key || prev.pricing,
      }
    })
    setEventDraft((prev) => {
      const modeValid = threadTypesCfg.event.modes.some((m) => m.key === prev.mode)
      if (modeValid) return prev
      return { ...prev, mode: threadTypesCfg.event.modes[0]?.key || prev.mode }
    })
  }, [mode, threadTypesCfg])

  // Sync browser page title
  useEffect(() => {
    if (!circle) return
    const verb = mode === 'edit' ? st.saveBtn : dict.circle.newThread
    document.title = `${verb} · ${circle.name} — ${getBrandDisplayName(undefined, language)}`
  }, [circle, mode, st.saveBtn, dict.circle.newThread, language])

  // Browser unload protection when unsaved changes exist
  useEffect(() => {
    if (!isDirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [isDirty])

  // Debounced auto-save local & cloud draft
  useEffect(() => {
    if (!isDirty) return
    if (!title.trim() && !contentMd.trim() && images.length === 0) return
    const timer = window.setTimeout(() => {
      const payload: StoredThreadDraft = {
        title,
        kind,
        contentMd,
        images,
        pollDraft,
        resourceDraft,
        eventDraft,
        debateDraft,
        savedAt: Date.now(),
      }
      try {
        localStorage.setItem(draftKey, JSON.stringify(payload))
      } catch {
        // Ignore quota errors
      }
      if (user) {
        void fetch('/api/me/drafts', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            draftKey,
            scope: 'thread',
            title: title.trim() || activeSlug || '',
            payload,
          }),
        }).catch(() => {})
      }
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [isDirty, title, kind, contentMd, images, pollDraft, resourceDraft, eventDraft, debateDraft, draftKey, user, activeSlug])

  // Check cloud draft when signed in and no newer local draft is already staged
  useEffect(() => {
    if (!user || mode === 'edit' || isDirty) return
    const ac = new AbortController()
    fetch(`/api/me/drafts?key=${encodeURIComponent(draftKey)}`, {
      credentials: 'same-origin',
      signal: ac.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (ac.signal.aborted || !res?.draft?.payload) return
        const cloud = res.draft.payload as StoredThreadDraft
        if (!cloud || (!cloud.title?.trim() && !cloud.contentMd?.trim())) return
        const cloudTs = Number(cloud.savedAt || Date.parse(res.draft.updatedAt || '') || 0)
        setRestorableDraft((prev) => {
          if (prev && prev.savedAt >= cloudTs) return prev
          return { ...cloud, savedAt: cloudTs || Date.now() }
        })
      })
      .catch(() => {})
    return () => ac.abort()
  }, [user, mode, draftKey, isDirty])

  // Lock background page scroll while in focus fullscreen
  useEffect(() => {
    if (!fullscreen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [fullscreen])

  // @mention candidate search callback for SwissRichEditor
  const handleSearchMentions = useCallback(
    async (query: string): Promise<EditorMentionCandidate[]> => {
      if (!activeSlug) return []
      try {
        const res = await searchCircleMentionCandidates(activeSlug, query, 8)
        return (res.candidates || []).map((c) => {
          rememberMentionCandidate({
            id: c.id,
            username: c.username,
            displayName: c.displayName,
            avatarUrl: c.avatarUrl,
            role: c.role,
          })
          return {
            id: c.id,
            username: c.username,
            displayName: c.displayName,
            avatarUrl: c.avatarUrl,
            avatarFrame: c.avatarFrame,
            roleLabel: c.circleRole
              ? localizeCircleRole(c.circleRole, language)
              : c.inCircle
                ? undefined
                : dict.profile.memberBadge,
          }
        })
      } catch {
        return []
      }
    },
    [activeSlug, language, dict.profile.memberBadge],
  )

  // Keyboard shortcuts: Cmd/Ctrl+S submit, ESC exit focus fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!submitting && formRef.current) {
          formRef.current.requestSubmit()
        }
      } else if (e.key === 'Escape' && fullscreen && !confirmLeaveOpen) {
        setFullscreen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [fullscreen, submitting, confirmLeaveOpen])

  // Sync confirm-leave <dialog>
  useEffect(() => {
    const dialog = leaveDialogRef.current
    if (!dialog) return
    if (confirmLeaveOpen && !dialog.open) dialog.showModal()
    else if (!confirmLeaveOpen && dialog.open) dialog.close()
  }, [confirmLeaveOpen])

  const handleBackClick = () => {
    if (isDirty) {
      setConfirmLeaveOpen(true)
      return
    }
    navigate(backUrl)
  }

  const handleDiscardAndLeave = () => {
    setConfirmLeaveOpen(false)
    try {
      localStorage.removeItem(draftKey)
      if (user) {
        void fetch(`/api/me/drafts/${encodeURIComponent(draftKey)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
        }).catch(() => {})
      }
    } catch {
      // ignore
    }
    setSavedSnapshot(currentSnapshot)
    navigate(backUrl)
  }

  const handleRestoreDraft = () => {
    if (!restorableDraft) return
    setTitle(restorableDraft.title)
    if (!pollLockedAfterVotes) {
      setKind(
        restorableDraft.kind === 'announcement' && !canModerate ? 'discussion' : restorableDraft.kind,
      )
    }
    setContentMd(restorableDraft.contentMd)
    setImages(restorableDraft.images)
    if (restorableDraft.pollDraft && !pollLockedAfterVotes) setPollDraft(restorableDraft.pollDraft)
    if (restorableDraft.resourceDraft) setResourceDraft(restorableDraft.resourceDraft)
    if (restorableDraft.eventDraft) setEventDraft(restorableDraft.eventDraft)
    if (restorableDraft.debateDraft) setDebateDraft(restorableDraft.debateDraft)
    setRestorableDraft(null)
  }

  const handleDiscardDraft = () => {
    setRestorableDraft(null)
    try {
      localStorage.removeItem(draftKey)
      if (user) {
        void fetch(`/api/me/drafts/${encodeURIComponent(draftKey)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
        }).catch(() => {})
      }
    } catch {
      // ignore
    }
  }

  const handleInlineImageUpload = useCallback(
    async (file: File): Promise<{ url: string; alt: string } | null> => {
      setUploadingInline(true)
      try {
        const optimized = await maybeOptimizeImageToWebp(file, loadWebpOptimizePref())
        const res = await uploadCircleImage(optimized.file, activeSlug)
        const cleanAlt = file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'image'
        return { url: res.url, alt: cleanAlt }
      } catch (err) {
        const msg = err instanceof ApiError && err.status === 413 ? st.uploadFailed : st.uploadFailed
        toast.error(msg)
        return null
      } finally {
        setUploadingInline(false)
      }
    },
    [activeSlug, st.uploadFailed],
  )

  const uploadGalleryFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'))
    if (list.length === 0) return
    const remaining = Math.max(0, MAX_GALLERY_IMAGES - images.length)
    const batch = list.slice(0, remaining)
    if (batch.length === 0) return

    setUploadingGallery(true)
    try {
      const uploaded: Array<{ url: string; alt: string }> = []
      for (const file of batch) {
        const optimized = await maybeOptimizeImageToWebp(file, loadWebpOptimizePref())
        const res = await uploadCircleImage(optimized.file, activeSlug)
        uploaded.push({ url: res.url, alt: file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'image' })
      }
      if (uploaded.length > 0) {
        setImages((prev) => [...prev, ...uploaded].slice(0, MAX_GALLERY_IMAGES))
      }
    } catch {
      toast.error(st.uploadFailed)
    } finally {
      setUploadingGallery(false)
      if (galleryInputRef.current) galleryInputRef.current.value = ''
    }
  }

  const handleGalleryInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void uploadGalleryFiles(e.target.files)
    }
  }

  const handleGalleryDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setGalleryDragOver(false)
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      void uploadGalleryFiles(e.dataTransfer.files)
    }
  }

  const handleQuickJoin = async () => {
    if (!circle) return
    setJoining(true)
    try {
      await joinCircle(circle.slug, {})
      await loadTarget()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : dict.auth.errors.generic)
    } finally {
      setJoining(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    const cleanTitle = title.trim()
    if (cleanTitle.length < 2) {
      toast.error(st.titleTooShort)
      return
    }
    if (contentMd.length > MAX_CONTENT_LEN) {
      toast.error(st.contentTooLong)
      return
    }

    let pollPayload: ThreadPollInput | undefined
    let resourcePayload: ThreadResourceInput | undefined
    let eventPayload: ThreadEventInput | undefined
    let debatePayload: ThreadDebateInput | undefined

    if (kind === 'poll') {
      const cleanedOpts = pollDraft.options
        .map((o) => ({ ...(o.id ? { id: o.id } : {}), label: o.label.trim() }))
        .filter((o) => o.label.length > 0)
      if (cleanedOpts.length < 2) {
        toast.error(wt.poll.validationOptions)
        return
      }
      const uniq = new Set(cleanedOpts.map((o) => o.label.toLowerCase()))
      if (uniq.size !== cleanedOpts.length) {
        toast.error(wt.poll.validationDuplicate)
        return
      }
      pollPayload = {
        options: cleanedOpts,
        multiSelect: pollDraft.multiSelect,
        maxChoices: pollDraft.multiSelect
          ? Math.max(2, Math.min(pollDraft.maxChoices || 2, cleanedOpts.length))
          : 1,
        closesAt: localPickerToIso(pollDraft.closesAtLocal),
        allowChangeVote: pollDraft.allowChangeVote,
        hideResultsBeforeVote: pollDraft.hideResultsBeforeVote,
        anonymous: pollDraft.anonymous,
      }
    } else if (kind === 'resource') {
      const cleanUrl = resourceDraft.url.trim()
      if (!/^https?:\/\/\S+/i.test(cleanUrl)) {
        toast.error(wt.resource.validationUrl)
        return
      }
      resourcePayload = {
        url: cleanUrl,
        category: resourceDraft.category,
        pricing: resourceDraft.pricing,
        platform: resourceDraft.platform.trim(),
        version: resourceDraft.version.trim(),
      }
    } else if (kind === 'event') {
      const startsAt = localPickerToIso(eventDraft.startsAtLocal)
      if (!startsAt) {
        toast.error(wt.event.validationStart)
        return
      }
      const endsAt = localPickerToIso(eventDraft.endsAtLocal)
      if (endsAt && endsAt <= startsAt) {
        toast.error(wt.event.validationEnd)
        return
      }
      const cleanLoc = eventDraft.location.trim()
      const modeSpec = threadTypesCfg.event.modes.find((m) => m.key === eventDraft.mode)
      if (modeSpec?.requireLocation && !cleanLoc) {
        toast.error(wt.event.validationLocation)
        return
      }
      const capNum = eventDraft.capacity.trim() ? Number.parseInt(eventDraft.capacity.trim(), 10) : 0
      eventPayload = {
        startsAt,
        endsAt,
        mode: eventDraft.mode,
        location: cleanLoc,
        meetingUrl: eventDraft.meetingUrl.trim(),
        capacity: Number.isFinite(capNum) && capNum > 0 ? capNum : 0,
        rsvpClosesAt: localPickerToIso(eventDraft.rsvpClosesAtLocal),
      }
    } else if (kind === 'debate') {
      const proLabel = debateDraft.proLabel.trim()
      const conLabel = debateDraft.conLabel.trim()
      if (proLabel.length < 2 || conLabel.length < 2) {
        toast.error(wt.debate.validationLabels)
        return
      }
      debatePayload = {
        proLabel,
        conLabel,
        proSummary: debateDraft.proSummary.trim(),
        conSummary: debateDraft.conSummary.trim(),
      }
    }

    const bountyMin = ecoCfg?.sinks?.bountyMin ?? 10
    const bountyMax = ecoCfg?.sinks?.bountyMax ?? 5000
    if (kind === 'question' && bountyAmount > 0) {
      if (bountyAmount < bountyMin) {
        toast.error(resolveEconomyError(language, 'invalid_bounty_amount'))
        return
      }
      if ((mode === 'edit' ? existingBountyAmount : 0) + bountyAmount > bountyMax) {
        toast.error(resolveEconomyError(language, 'bounty_exceeds_max'))
        return
      }
    }

    setSubmitting(true)
    try {
      const widgetFields = {
        ...(pollPayload ? { poll: pollPayload } : {}),
        ...(resourcePayload ? { resource: resourcePayload } : {}),
        ...(eventPayload ? { event: eventPayload } : {}),
        ...(debatePayload ? { debate: debatePayload } : {}),
      }
      if (mode === 'edit' && threadId) {
        const canSendBountyAdd =
          kind === 'question' &&
          bountyAmount > 0 &&
          Boolean(user?.id && threadAuthorId && user.id === threadAuthorId) &&
          !hasAcceptedReply &&
          existingBountyStatus !== 'awarded'
        await updateThread(threadId, {
          title: cleanTitle,
          kind,
          tags,
          contentMd,
          images,
          ...widgetFields,
          ...(canSendBountyAdd ? { bountyAdd: bountyAmount } : {}),
        })
        try {
          localStorage.removeItem(draftKey)
      if (user) {
        void fetch(`/api/me/drafts/${encodeURIComponent(draftKey)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
        }).catch(() => {})
      }
        } catch {
          // ignore
        }
        setSavedSnapshot(currentSnapshot)
        if (canSendBountyAdd) {
          emitEconomyToast(ecoCopy.bountyAddSuccess(existingBountyAmount + bountyAmount, ecoSym), 'accent')
          notifyEconomyChanged()
        } else {
          toast.success(st.updatedToast)
        }
        navigate(`/t/${encodeURIComponent(threadId)}`)
      } else {
        if (!activeSlug) {
          toast.error(fT.boardRequiredToast)
          setSubmitting(false)
          return
        }
        const res = await createCircleThread(activeSlug, {
          title: cleanTitle,
          kind,
          tags,
          contentMd,
          images,
          requestId: requestIdRef.current,
          ...widgetFields,
          ...(kind === 'question' && bountyAmount > 0 ? { bountyAmount } : {}),
          ...(kind === 'resource' && unlockPrice > 0 && lockedContentMd.trim()
            ? { unlockPrice, lockedContentMd: lockedContentMd.trim() }
            : {}),
        })
        try {
          window.localStorage.setItem('wwwss-forum-last-board', activeSlug)
        } catch {
          /* ignore */
        }
        requestIdRef.current = makeUuid()
        try {
          localStorage.removeItem(draftKey)
      if (user) {
        void fetch(`/api/me/drafts/${encodeURIComponent(draftKey)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
        }).catch(() => {})
      }
        } catch {
          // ignore
        }
        setSavedSnapshot(currentSnapshot)
        if (!res.pendingReview && res.coinReward?.awarded && res.coinReward.delta > 0) {
          emitRewardToast({
            message: st.publishedToast,
            delta: res.coinReward.delta,
            unit: formatCurrencyName(language, ecoCfg),
            icon: 'coin',
          })
        } else {
          toast.success(res.pendingReview ? st.pendingReviewToast : st.publishedToast)
        }
        if (res.coinReward?.awarded || bountyAmount > 0 || (res.aiTrigger?.coinCost || 0) > 0) {
          notifyEconomyChanged()
        }
        const aiFb = resolveAiTriggerFeedback(res.aiTrigger, language, ecoSym)
        if (aiFb) {
          if (aiFb.kind === 'info') toast.info(aiFb.message)
          else toast.warning(aiFb.message)
        }
        navigate(`/t/${encodeURIComponent(res.thread.id)}`)
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.message === 'rate_limited') toast.error(dict.auth.errors.rateLimited)
        else if (err.message === 'invalid_title') toast.error(st.titleTooShort)
        else if (err.message === 'content_too_long') toast.error(st.contentTooLong)
        else if (wt.errors[err.message]) toast.error(wt.errors[err.message])
        else if (ecoCopy.errors[err.message]) toast.error(resolveEconomyError(language, err.message))
        else toast.error(err.message || dict.auth.errors.generic)
      } else {
        toast.error(dict.auth.errors.generic)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const kindOptions = useMemo(() => {
    const enabledSet = new Set(threadTypesCfg.enabledKinds)
    const all: Array<{ value: ThreadKind; label: string }> = [
      { value: 'discussion', label: dict.thread.kinds.discussion },
      { value: 'question', label: dict.thread.kinds.question },
      { value: 'showcase', label: dict.thread.kinds.showcase },
      { value: 'poll', label: dict.thread.kinds.poll },
      { value: 'resource', label: dict.thread.kinds.resource },
      { value: 'event', label: dict.thread.kinds.event },
      { value: 'debate', label: dict.thread.kinds.debate },
    ]
    if (canModerate || kind === 'announcement') {
      all.push({ value: 'announcement', label: dict.thread.kinds.announcement })
    }
    return all.filter((opt) => enabledSet.has(opt.value) || opt.value === kind)
  }, [dict.thread.kinds, canModerate, kind, threadTypesCfg.enabledKinds])

  // Render gate states (loading / 404 / unauthenticated / unauthorized)
  const renderGate = () => {
    if (!authReady || (!circle && (loading || authLoading))) {
      return (
        <div className="cr-stage">
          <div className="cr-empty" style={{ minHeight: 240 }}>
            LOADING STUDIO…
          </div>
        </div>
      )
    }

    if (notFound || !circle) {
      return (
        <div className="cr-stage">
          <div className="cr-studio-gate">
            <h1 className="cr-title" style={{ fontSize: '1.5rem' }}>
              {st.notFoundTitle}
            </h1>
            <div className="cr-studio-gate-actions">
              <Link to="/forum" className="auth-btn is-primary">
                <ArrowLeftIcon size={13} />
                <span>{fT.forumTitle}</span>
              </Link>
            </div>
          </div>
        </div>
      )
    }

    if (!user) {
      return (
        <div className="cr-stage">
          <div className="cr-studio-gate">
            <h1 className="cr-title" style={{ fontSize: '1.5rem' }}>
              {st.signInTitle}
            </h1>
            <p className="cr-subtitle">{st.signInDesc}</p>
            <div className="cr-studio-gate-actions">
              <button type="button" className="auth-btn is-primary" onClick={() => openAuthModal('login')}>
                {dict.nav.login}
              </button>
              <Link to={backUrl} className="auth-btn is-quiet">
                <ArrowLeftIcon size={13} />
                <span>{mode === 'edit' ? st.backToThread : st.backToCircle}</span>
              </Link>
            </div>
          </div>
        </div>
      )
    }

    const allowed = mode === 'edit' ? canEdit : canPost
    if (!allowed) {
      const canQuickJoin =
        mode === 'create' &&
        circle.status === 'active' &&
        circle.joinMode === 'open' &&
        !circle.membership &&
        Boolean(circleMeta)
      return (
        <div className="cr-stage">
          <div className="cr-studio-gate">
            <h1 className="cr-title" style={{ fontSize: '1.5rem' }}>
              {mode === 'edit' ? st.cannotEditTitle : st.cannotPostTitle}
            </h1>
            <p className="cr-subtitle">
              {mode === 'edit'
                ? threadLocked
                  ? dict.thread.lockedNotice
                  : st.cannotEditDesc
                : st.cannotPostJoinHint}
            </p>
            <div className="cr-studio-gate-actions">
              {canQuickJoin && (
                <button
                  type="button"
                  className="auth-btn is-primary"
                  disabled={joining}
                  onClick={handleQuickJoin}
                >
                  {joining ? dict.composer.submitting : dict.circle.join}
                </button>
              )}
              <Link to={backUrl} className="auth-btn is-quiet">
                <ArrowLeftIcon size={13} />
                <span>{mode === 'edit' ? st.backToThread : st.backToCircle}</span>
              </Link>
            </div>
          </div>
        </div>
      )
    }

    return null
  }

  const gateContent = renderGate()

  const workspaceInner = circle && !gateContent && (
    <>
      {/* Draft Recovery Notice */}
      {restorableDraft && (
        <div className="cr-studio-draft-banner" role="status">
          <span>{st.draftBanner(formatDraftTime(restorableDraft.savedAt, language))}</span>
          <div className="cr-studio-draft-actions">
            <button type="button" className="auth-btn is-primary cr-studio-draft-btn" onClick={handleRestoreDraft}>
              {st.restoreDraft}
            </button>
            <button type="button" className="auth-btn is-quiet cr-studio-draft-btn" onClick={handleDiscardDraft}>
              {st.discardDraft}
            </button>
          </div>
        </div>
      )}

      {/* Main 2-Column Studio Grid (1-Column Full Height in Fullscreen or <= 1180px) */}
      <div className={`cr-studio-layout${fullscreen ? ' is-fullscreen' : ''}`}>
        {/* Left: Unified Studio Sheet (Kind Strip + Document Title + Embedded Type Configs + Rich Editor) */}
        <div className="cr-studio-main">
          <div className="cr-studio-sheet">
            {/* 1. Full-Width Thread Kind Switcher Bar (All 8 kinds visible cleanly on 1 row) */}
            <div className="cr-studio-meta-bar">
              <div className="cr-studio-kind-bar" role="radiogroup" aria-label={dict.composer.kindLabel}>
                {kindOptions.map((opt) => {
                  const active = kind === opt.value
                  const bountyLockedKind =
                    mode === 'edit' &&
                    existingBountyAmount > 0 &&
                    (existingBountyStatus === 'open' || existingBountyStatus === 'awarded')
                  const lockedOut =
                    (pollLockedAfterVotes && opt.value !== 'poll') ||
                    (bountyLockedKind && opt.value !== 'question')
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={lockedOut}
                      className={`cr-studio-kind-pill${active ? ' is-active' : ''}`}
                      onClick={() => setKind(opt.value)}
                    >
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 2. Unified Editorial Document Header (Title + Inline #Tags on one calm surface) */}
            <div className="cr-studio-doc-head">
              <div className="cr-studio-title-band">
                <input
                  id="cr-studio-title-input"
                  className="cr-studio-title-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={MAX_TITLE_LEN}
                  placeholder={dict.composer.threadTitlePlaceholder}
                  aria-label={st.titleLabel}
                  required
                  autoFocus={mode === 'create'}
                />
                <span
                  className={`cr-studio-counter${title.length >= MAX_TITLE_LEN - 15 ? ' is-warn' : ''}`}
                  aria-live="polite"
                >
                  {title.length} / {MAX_TITLE_LEN}
                </span>
              </div>

              {/* Inline #Tags Row (max 5 tags with autocomplete) */}
              <div className="fm-studio-tags-bar">
                <span className="fm-studio-tag-hash" aria-hidden="true">#</span>
                <div className="fm-tags-input-wrap">
                  {tags.map((tg) => (
                    <span key={tg} className="fm-tag-edit-pill">
                      <span>#{tg}</span>
                      <button
                        type="button"
                        className="fm-tag-edit-del"
                        aria-label={tg}
                        onClick={() => setTags((prev) => prev.filter((x) => x !== tg))}
                      >
                        <CloseIcon size={10} />
                      </button>
                    </span>
                  ))}
                  {tags.length < 5 && (
                    <input
                      type="text"
                      className="fm-tags-raw-input"
                      value={tagInput}
                      maxLength={24}
                      aria-label={fT.tagsLabel}
                      placeholder={tags.length === 0 ? fT.tagsPlaceholder : '#…'}
                      onFocus={() => setTagFocus(true)}
                      onBlur={() => window.setTimeout(() => setTagFocus(false), 180)}
                      onChange={(e) => {
                        const v = e.target.value
                        if (v.endsWith(',') || v.endsWith('，')) {
                          addTagValue(v.slice(0, -1))
                        } else {
                          setTagInput(v)
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addTagValue(tagInput)
                        } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
                          setTags((prev) => prev.slice(0, -1))
                        }
                      }}
                    />
                  )}
                  {tagFocus && tagSuggestions.length > 0 && tags.length < 5 && (
                    <div className="fm-tag-suggest-pop">
                      {tagSuggestions.map((s) => (
                        <button
                          key={s.tag}
                          type="button"
                          className="fm-tag-suggest-item"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            addTagValue(s.displayTag)
                          }}
                        >
                          <span>#{s.displayTag}</span>
                          <span className="fm-hot-tag-n">{s.count}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <span className="fm-studio-tags-cnt">{tags.length}/5</span>
              </div>
            </div>

            <ThreadTypeConfigPanel
              kind={kind}
              language={language}
              config={threadTypesCfg}
              pollLockedAfterVotes={pollLockedAfterVotes}
              pollDraft={pollDraft}
              onPollChange={setPollDraft}
              resourceDraft={resourceDraft}
              onResourceChange={setResourceDraft}
              eventDraft={eventDraft}
              onEventChange={setEventDraft}
              debateDraft={debateDraft}
              onDebateChange={setDebateDraft}
            />

            {kind === 'question' &&
              ((ecoCfg?.enabled !== false && ecoCfg?.sinks?.bountyEnabled !== false) ||
                (mode === 'edit' && existingBountyAmount > 0)) && (() => {
                const editBountyCopy = EDIT_BOUNTY_I18N[language] || EDIT_BOUNTY_I18N.en
                const isEdit = mode === 'edit'
                const isAuthor = !isEdit || Boolean(user?.id && threadAuthorId && user.id === threadAuthorId)
                const bountySettled = isEdit && (existingBountyStatus === 'awarded' || hasAcceptedReply)
                const bountyMin = ecoCfg?.sinks?.bountyMin ?? 10
                const bountyMax = ecoCfg?.sinks?.bountyMax ?? 5000
                const remainingCap = isEdit ? Math.max(0, bountyMax - existingBountyAmount) : bountyMax
                const canConfigureBounty =
                  ecoCfg?.enabled !== false &&
                  ecoCfg?.sinks?.bountyEnabled !== false &&
                  isAuthor &&
                  !bountySettled &&
                  remainingCap >= bountyMin
                const isAddingExtra = isEdit && existingBountyAmount > 0
                const presets = (ecoCfg?.sinks?.bountyPresets || [20, 50, 100, 200]).filter(
                  (val) => val >= bountyMin && val <= remainingCap,
                )

                let hintText: string
                if (bountySettled) {
                  hintText =
                    existingBountyAmount > 0
                      ? editBountyCopy.settledWithBounty(existingBountyAmount, ecoSym)
                      : editBountyCopy.settledNoBounty
                } else if (!isAuthor) {
                  hintText = editBountyCopy.authorOnlyHint
                } else if (remainingCap < bountyMin) {
                  hintText = editBountyCopy.maxReachedHint(bountyMax, ecoSym)
                } else if (isAddingExtra) {
                  hintText = editBountyCopy.addHint(existingBountyAmount, bountyMin, remainingCap, ecoSym)
                } else {
                  hintText = ecoCopy.bountyInputHint(bountyMin, bountyMax, ecoSym)
                }

                return (
                  <section
                    className="cr-studio-config cr-studio-eco-band"
                    aria-label={isAddingExtra ? editBountyCopy.panelTitle : ecoCopy.bountyInputLabel}
                  >
                    <header className="cr-studio-config-head cr-studio-eco-head">
                      <div className="cr-studio-eco-title-group">
                        <div className="cr-studio-eco-title-row">
                          <BountyIcon size={14} />
                          <span>{isAddingExtra ? editBountyCopy.panelTitle : ecoCopy.bountyInputLabel}</span>
                          {isEdit && existingBountyAmount > 0 && (
                            <span
                              className={`eco-bounty-badge${existingBountyStatus === 'awarded' ? ' is-awarded' : ''}`}
                            >
                              <BountyIcon size={10} />
                              <span>
                                {ecoCopy.bountyBadge(
                                  existingBountyAmount,
                                  ecoSym,
                                  existingBountyStatus === 'awarded',
                                )}
                              </span>
                            </span>
                          )}
                        </div>
                        <p className="cr-studio-eco-hint">{hintText}</p>
                      </div>
                      {canConfigureBounty && typeof user?.coinBalance === 'number' && (
                        <span className="eco-balance-pill">
                          <ShanshiCoinIcon size={12} />
                          <span className="eco-num">{user.coinBalance.toLocaleString()}</span>
                          <span className="eco-sym">{ecoSym}</span>
                        </span>
                      )}
                    </header>
                    {canConfigureBounty && (
                      <>
                        <div className="eco-preset-row">
                          <button
                            type="button"
                            className={`eco-preset-btn${bountyAmount === 0 ? ' is-active' : ''}`}
                            onClick={() => setBountyAmount(0)}
                          >
                            {isAddingExtra ? `+0 ${ecoSym}` : `0 ${ecoSym}`}
                          </button>
                          {presets.map((val) => (
                            <button
                              key={val}
                              type="button"
                              className={`eco-preset-btn${bountyAmount === val ? ' is-active' : ''}`}
                              onClick={() => setBountyAmount(val)}
                            >
                              <ShanshiCoinIcon size={12} />
                              <span className="eco-num">{isAddingExtra ? `+${val}` : val}</span>
                            </button>
                          ))}
                          <input
                            type="number"
                            min={0}
                            max={remainingCap}
                            step={1}
                            value={bountyAmount || ''}
                            onChange={(e) =>
                              setBountyAmount(Math.max(0, Math.round(Number(e.target.value) || 0)))
                            }
                            placeholder={ecoCopy.tipCustomPlaceholder}
                            className="eco-input eco-preset-custom"
                          />
                        </div>
                        {isAddingExtra && bountyAmount > 0 && (
                          <p className="cr-studio-eco-total">
                            {editBountyCopy.totalAfterSave(existingBountyAmount + bountyAmount, ecoSym)}
                          </p>
                        )}
                      </>
                    )}
                  </section>
                )
              })()}

            {mode === 'create' &&
              kind === 'resource' &&
              ecoCfg?.enabled !== false &&
              ecoCfg?.sinks?.resourceUnlockEnabled !== false && (
                <section
                  className="cr-studio-config cr-studio-eco-band is-sub-band"
                  aria-label={ecoCopy.unlockSectionTitle}
                >
                  <header className="cr-studio-config-head cr-studio-eco-head">
                    <div className="cr-studio-eco-title-group">
                      <div className="cr-studio-eco-title-row">
                        <ShanshiCoinIcon size={14} />
                        <span>{ecoCopy.unlockSectionTitle}</span>
                      </div>
                      <p className="cr-studio-eco-hint">
                        {ecoCopy.unlockSectionHint(
                          ecoCfg?.sinks?.resourceUnlockMin ?? 5,
                          ecoCfg?.sinks?.resourceUnlockMax ?? 100,
                          ecoCfg?.sinks?.resourceUnlockCreatorSharePct ?? 90,
                          ecoSym,
                        )}
                      </p>
                    </div>
                  </header>
                  <div className="cr-studio-unlock-body">
                    <div className="cr-studio-unlock-price-row">
                      <label className="cr-studio-field-label" htmlFor="eco-unlock-price">
                        {ecoCopy.unlockPriceLabel}
                      </label>
                      <input
                        id="eco-unlock-price"
                        type="number"
                        min={0}
                        max={ecoCfg?.sinks?.resourceUnlockMax ?? 100}
                        step={1}
                        value={unlockPrice || ''}
                        onChange={(e) => setUnlockPrice(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                        placeholder="0"
                        className="cr-studio-input cr-studio-unlock-input"
                      />
                    </div>
                    {unlockPrice > 0 && (
                      <div className="cr-studio-field">
                        <label className="cr-studio-field-label" htmlFor="eco-locked-md">
                          {ecoCopy.unlockContentLabel}
                        </label>
                        <textarea
                          id="eco-locked-md"
                          className="cr-studio-textarea"
                          rows={4}
                          value={lockedContentMd}
                          onChange={(e) => setLockedContentMd(e.target.value)}
                          placeholder={ecoCopy.unlockContentPlaceholder}
                        />
                      </div>
                    )}
                  </div>
                </section>
              )}

            <div className="cr-studio-editor-wrap">
              <SwissRichEditor
                ref={editorRef}
                value={contentMd}
                onChange={setContentMd}
                language={language}
                placeholder={st.editorPlaceholder}
                uploading={uploadingInline}
                onUploadFile={handleInlineImageUpload}
                onSearchMentions={handleSearchMentions}
                statusLeft={st.statusSummary(metrics.words, metrics.minutes, charCount, MAX_CONTENT_LEN)}
              />
            </div>
          </div>
        </div>

        {/* Right: Inspector Rail (Optimized Writer Priority Order — Hidden in Focus Fullscreen) */}
        {!fullscreen && (
          <aside className="cr-studio-side">
            {/* 1. Core Publish Properties: Circle + Kind + Live Writing Meter */}
            <section className="cr-side-box cr-studio-card cr-studio-props-card">
              <h2 className="cr-side-title">{st.propertiesTitle}</h2>

              <div className={`cr-studio-club-mini${boardSwitching ? ' is-ajax-refreshing' : ''}`}>
                {circle.avatarUrl ? (
                  <img src={circle.avatarUrl} alt={circle.name} className="cr-studio-club-ava" />
                ) : (
                  <span className="cr-studio-club-ava is-mono">
                    {circle.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="cr-studio-club-info">
                  <strong>{circle.name}</strong>
                  <span>
                    /f/{circle.slug} · {dict.circle.visibility[circle.visibility]}
                  </span>
                </div>
              </div>

              <div className="cr-studio-metrics">
                <div className="cr-studio-metric">
                  <strong>{metrics.words}</strong>
                  <span>{st.wordsLabel}</span>
                </div>
                <div className="cr-studio-metric">
                  <strong>{st.readTimeLabel(metrics.minutes)}</strong>
                  <span>{st.readLabel}</span>
                </div>
                <div className="cr-studio-metric">
                  <strong>{quotaRatio}%</strong>
                  <span>{st.quotaLabel}</span>
                </div>
              </div>
              <div className="cr-studio-quota-bar" aria-hidden="true">
                <div
                  className={`cr-studio-quota-fill${
                    quotaRatio >= 95 ? ' is-danger' : quotaRatio >= 80 ? ' is-warn' : ''
                  }`}
                  style={{ width: `${quotaRatio}%` }}
                />
              </div>
            </section>

            {/* 2. Circle Rules (Right after properties so writers see guidelines first) */}
            {circle.rulesMd && (
              <section className="cr-side-box cr-studio-card">
                <h2 className="cr-side-title">{dict.circle.rulesTitle}</h2>
                <div className="cr-studio-rules">{circle.rulesMd}</div>
              </section>
            )}

            {/* 3. Optional Bottom Gallery Attachments */}
            <section
              className={`cr-side-box cr-studio-card${galleryDragOver ? ' is-drop-active' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setGalleryDragOver(true)
              }}
              onDragLeave={() => setGalleryDragOver(false)}
              onDrop={handleGalleryDrop}
            >
              <div className="cr-studio-card-head">
                <h2 className="cr-side-title" style={{ margin: 0, borderBottom: 0, paddingBottom: 0 }}>
                  {st.galleryTitle(images.length, MAX_GALLERY_IMAGES)}
                </h2>
                {images.length < MAX_GALLERY_IMAGES && (
                  <label className="cr-studio-upload-trigger">
                    <PlusIcon size={11} />
                    <span>{uploadingGallery ? dict.composer.uploading : st.galleryUpload}</span>
                    <input
                      ref={galleryInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      multiple
                      hidden
                      disabled={uploadingGallery}
                      onChange={handleGalleryInputChange}
                    />
                  </label>
                )}
              </div>
              <p className="cr-studio-hint">{st.galleryHint}</p>

              {images.length > 0 ? (
                <div className="cr-studio-gallery">
                  {images.map((img, idx) => (
                    <div key={`${img.url}-${idx}`} className="cr-studio-gal-item">
                      <img src={img.url} alt={img.alt} loading="lazy" />
                      <div className="cr-studio-gal-bar">
                        <button
                          type="button"
                          className="cr-studio-gal-btn"
                          onClick={() => {
                            editorRef.current?.insertImage(img.url, img.alt)
                            toast.success(st.insertedToast)
                          }}
                        >
                          {st.insertIntoBody}
                        </button>
                        <button
                          type="button"
                          className="cr-studio-gal-btn is-del"
                          aria-label={st.removeImage}
                          onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <CloseIcon size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  className="cr-studio-dropzone"
                  disabled={uploadingGallery}
                  onClick={() => galleryInputRef.current?.click()}
                >
                  <span className="cr-studio-dropzone-label">
                    <UploadIcon size={13} />
                    <span>{uploadingGallery ? dict.composer.uploading : st.galleryUpload}</span>
                  </span>
                  <small>{dict.composer.uploadLimitHint(3, MAX_GALLERY_IMAGES)}</small>
                </button>
              )}
            </section>

            {/* 4. Quick Syntax Reference (Compact Collapsible Drawer — Collapsed by Default) */}
            <details className="cr-side-box cr-studio-syntax-details">
              <summary className="cr-studio-syntax-summary">
                <div className="cr-studio-syntax-head">
                  <span className="cr-studio-field-label">{st.syntaxTitle}</span>
                  <span className="cr-studio-syntax-preview">/ · @ · mermaid · $$</span>
                </div>
                <ChevronDownIcon size={12} className="cr-studio-syntax-chev" />
              </summary>
              <ul className="cr-studio-syntax">
                {st.syntaxItems.map((item) => (
                  <li key={item.code}>
                    <code>{item.code}</code>
                    <span>{item.desc}</span>
                  </li>
                ))}
              </ul>
            </details>
          </aside>
        )}
      </div>
    </>
  )

  const studioBody = circle && !gateContent && (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className={fullscreen ? 'cr-studio-fullscreen' : 'cr-stage cr-studio-stage'}
    >
      {/* Top Swiss Studio Action Bar */}
      <div className="cr-studio-bar">
        <div className="cr-studio-bar-left">
          <button
            type="button"
            className="auth-btn is-quiet cr-studio-back-btn"
            aria-label={mode === 'edit' ? st.backToThread : st.backToCircle}
            onClick={handleBackClick}
          >
            <ArrowLeftIcon size={13} />
            <span className="cr-studio-back-lbl">{mode === 'edit' ? st.backToThread : st.backToCircle}</span>
          </button>
          <span className="cr-studio-bar-sep" aria-hidden="true" />
          {mode === 'create' && boardOptions.length > 0 ? (
            <div className="fm-studio-board-select">
              <SwissSelect
                size="sm"
                value={activeSlug}
                options={boardOptions.map((b) => ({
                  value: b.slug,
                  label: b.name,
                }))}
                onChange={(nextSlug) => {
                  setSelectedSlug(nextSlug)
                  try {
                    window.localStorage.setItem('wwwss-forum-last-board', nextSlug)
                  } catch {
                    /* ignore */
                  }
                }}
                ariaLabel={fT.selectBoardLabel}
              />
            </div>
          ) : (
            <div className="cr-studio-crumb">
              <span className="cr-studio-circle-tag">
                {circle.name}
                <span className="cr-studio-circle-slug"> /f/{circle.slug}</span>
              </span>
            </div>
          )}
        </div>

        <div className="cr-studio-bar-right">
          {isDirty && (
            <span className="cr-studio-dirty" role="status">
              <span className="cr-studio-dirty-dot" aria-hidden="true" />
              {st.unsavedBadge}
            </span>
          )}
          <button
            type="button"
            className={`auth-btn is-quiet cr-studio-focus-btn${fullscreen ? ' is-accent-outline' : ''}`}
            onClick={() => setFullscreen((f) => !f)}
          >
            {fullscreen ? st.exitFocus : st.focusMode}
          </button>
          <button
            type="submit"
            className="auth-btn is-primary cr-studio-submit-btn"
            disabled={submitting || uploadingInline || uploadingGallery || title.trim().length < 2}
          >
            {submitting ? (
              dict.composer.submitting
            ) : (
              <>
                <span>{mode === 'edit' ? st.saveBtn : st.publishBtn}</span>
                <span className="cr-studio-kbd"> (⌘S)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {fullscreen ? (
        <div className="cr-studio-fullscreen-body">
          <div className="cr-studio-fullscreen-inner">{workspaceInner}</div>
        </div>
      ) : (
        workspaceInner
      )}
    </form>
  )

  return (
    <>
      {fullscreen && studioBody ? (
        studioBody
      ) : (
        <CircleWorkspaceShell language={language} activeSlug={activeSlug} activeNav="circle" wideMain hideMobileRail>
          {gateContent || studioBody}
        </CircleWorkspaceShell>
      )}

      {/* Unsaved Changes Dirty Guard Dialog */}
      <dialog
        ref={leaveDialogRef}
        className="cr-dialog cr-studio-confirm"
        onCancel={(e) => {
          e.preventDefault()
          setConfirmLeaveOpen(false)
        }}
        onClick={(e) => {
          if (e.target === leaveDialogRef.current) setConfirmLeaveOpen(false)
        }}
      >
        <div className="auth-dialog-head">
          <h2 className="auth-dialog-title">{st.leaveTitle}</h2>
          <button
            type="button"
            className="auth-dialog-close"
            aria-label={dict.composer.cancel}
            onClick={() => setConfirmLeaveOpen(false)}
          >
            <CloseIcon size={14} />
          </button>
        </div>
        <div className="auth-dialog-body">
          <p className="cr-subtitle" style={{ margin: 0 }}>
            {st.leaveDesc}
          </p>
          <div className="auth-actions" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="auth-btn is-quiet"
              onClick={() => setConfirmLeaveOpen(false)}
            >
              {st.keepEditing}
            </button>
            <button type="button" className="auth-btn is-danger" onClick={handleDiscardAndLeave}>
              {st.discardAndLeave}
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
