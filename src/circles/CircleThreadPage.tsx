import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import { consumeInitialRouteData } from '../blog/api'
import { CommentIcon, QuoteCiteIcon, ReactionIcon, SwissCheckIcon } from '../blog/BlogIcons'
import { CiteDialog } from '../blog/CiteDialog'
import { ImageLightbox, type LightboxState } from '../blog/ImageLightbox'
import { enhanceProseDom, renderClientCommentMarkdown } from '../blog/markdown'
import {
  captureReadingPosition,
  computeRestoreY,
  findActiveHeadingId,
  getThreadReadPosKey,
  hasSignificantPosition,
  readSessionPosition,
  readStoredLongFormPosition,
  registerBeforeRouteLeaveFlush,
  releaseScrollRestoreShield,
  resolveHashTargetY,
  shouldAutoRestoreScroll,
  startStabilizedRestore,
  useIsomorphicLayoutEffect,
  writeSessionPosition,
  writeStoredLongFormPosition,
  type ReadingPositionSnapshot,
} from '../blog/readingPosition'
import { UserCardTrigger } from '../blog/UserHoverCard'
import { CircleAuthorBadges, RoleBadge } from '../components/RoleBadge'
import { AiThinkingCard, useAiInvocationPoller } from '../components/AiThinkingCard'
import { getAiUiCopy, resolveAiTriggerFeedback } from '../utils/i18n-ai'
import { getRealtimeAiCopy } from '../utils/i18n-realtime'
import { SwissActionMenu, type SwissActionMenuItem } from '../components/SwissActionMenu'
import { SwissConfirmDialog } from '../components/SwissDialogs'
import { SwissEmojiPopover } from '../components/SwissEmojiPopover'
import {
  AiAssistantAvatar,
  AiAssistantIcon,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ArrowUpRightIcon,
  BellWatchIcon,
  BookmarkFlagIcon,
  BountyIcon,
  BumpUpIcon,
  CloseIcon,
  EditPencilIcon,
  EnterKeyIcon,
  EssenceGemIcon,
  GlobalPinIcon,
  LinkChainIcon,
  MarketStoreIcon,
  QuoteMarksIcon,
  RefreshIcon,
  ReplyCornerIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
  UploadIcon,
  VaultLockIcon,
} from '../components/SwissIcons'
import { SwissPagination } from '../components/SwissPagination'
import {
  addThreadBountyApi,
  bumpThreadApi,
  emitEconomyToast,
  emitRewardToast,
  highlightThreadApi,
  notifyEconomyChanged,
  unlockThreadResourceApi,
  useEconomyConfig,
  type HighlightCardKey,
} from '../economy/economyApi'
import { TipStoneDialog } from '../economy/TipStoneDialog'
import { FramedAvatar } from '../economy/MedalBadge'
import {
  getFloorStyleClass,
  getHighlightStyleClass,
  StyledUserName,
} from '../economy/UserCosmetics'
import { getCosmeticsUiCopy, getHighlightStampLabel } from '../utils/i18n-cosmetics'
import { formatCurrencyName, getEconomyCopy, getThreadEcoRailCopy, resolveEconomyError } from '../utils/i18n-economy'
import { getUtilityItemsCopy } from '../utils/i18n-utility-items'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { ErrorPage } from '../components/ErrorPage'
import { ApiError, GuestbookAvatar } from '../guestbook/shared'
import { hydrateSwissEmojisInHtml } from '../guestbook/swissEmojis'
import { hydrateKnownMentionsInHtml, rememberMentionCandidate } from '../blog/mentionRegistry'
import { Link, navigate } from '../router'
import { BLOG_I18N } from '../utils/i18n-blog'
import { getCirclesI18n, getCirclesUiExtras, localizeCircleRole } from '../utils/i18n-circles'
import { POST_EXTRAS_I18N } from '../utils/i18n-features'
import { UTILITY_UI_I18N } from '../utils/i18n-identity'
import { PAGES_I18N } from '../utils/i18n-pages'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { getBrandDisplayName, getLocaleTag, type Language } from '../utils/languages'
import { CircleMoveDialog } from './CircleMoveDialog'
import { CircleWorkspaceShell } from './CircleWorkspaceShell'
import { FloorQuotePopover, type QuoteSelectionPayload } from './FloorQuotePopover'
import { ReplyMarkdownToolbar, handleReplyMarkdownShortcut } from './ReplyMarkdownToolbar'
import { ThreadTimelineScrubber } from './ThreadTimelineScrubber'
import { getForumCopy } from './forumI18n'
import { getBountyTooltipSub } from './TopicTitleLine'
import { beginAjaxActivity } from '../utils/ajaxCache'
import {
  acceptThreadReply,
  buildThreadDetailCacheKey,
  createThreadReply,
  deleteReply,
  deleteThread,
  fetchReplyChildren,
  fetchThreadDetail,
  getCachedThreadDetail,
  markThreadRead,
  moderateThread,
  searchCircleMentionCandidates,
  setCachedThreadDetail,
  submitCircleReport,
  toggleCircleReaction,
  toggleThreadBookmark,
  toggleThreadWatch,
  updateReply,
  uploadCircleImage,
  type CircleMentionCandidate,
  type CircleReactionKind,
  type CircleReplyItem,
  type CircleSummary,
  type CircleThreadDetailResponse,
  type ReportReason,
} from './circlesApi'
import { getThreadStudioI18n } from './threadStudioI18n'
import {
  DebateStancePill,
  ThreadDebateCard,
  ThreadEventCard,
  ThreadPollCard,
  ThreadResourceCard,
} from './ThreadTypeWidgets'
import '../blog/prose.css'
import '../auth/auth.css'
import './circles.css'

const REACTION_KINDS: CircleReactionKind[] = ['insight', 'spoton', 'useful', 'cheers']
const REPLY_PAGE_SIZE = 20

function parseInitialThreadLocation() {
  if (typeof window === 'undefined') {
    return { page: 1, sort: 'asc' as const, onlyAuthor: false, locateFloor: 0 }
  }
  const qs = new URLSearchParams(window.location.search)
  const pageRaw = Number(qs.get('page') || 1)
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1
  const rawSort = (qs.get('sort') || 'asc').toLowerCase()
  const sort: 'asc' | 'desc' | 'top' = rawSort === 'desc' || rawSort === 'top' ? rawSort : 'asc'
  const onlyAuthor = qs.get('onlyAuthor') === '1' || qs.get('onlyAuthor') === 'true'
  let locateFloor = Math.max(0, Math.round(Number(qs.get('locateFloor') || 0) || 0))
  if (!locateFloor && window.location.hash) {
    const hm = /^#floor-(\d+)$/i.exec(window.location.hash)
    if (hm) locateFloor = Math.max(1, Number(hm[1]))
  }
  return { page, sort, onlyAuthor, locateFloor }
}

export function CircleThreadPage({
  slug,
  threadId,
  language,
}: {
  slug?: string
  threadId: string
  language: Language
}) {
  const dict = getCirclesI18n(language)
  const t = dict.thread
  const fT = getForumCopy(language)
  const compT = dict.composer
  const govT = dict.governance
  const st = getThreadStudioI18n(language)
  const up = UPGRADE_I18N[language]
  const ex = POST_EXTRAS_I18N[language]
  const readingCopy = PAGES_I18N[language].reading
  const ecoCfg = useEconomyConfig()
  const ecoCopy = getEconomyCopy(language)
  const ecoSym = ecoCfg?.currencySymbol || 'SS'
  const { user, authReady, aiConfig, openAuthModal, refreshUnread, refreshSession } = useAuth()
  const aiCopy = getAiUiCopy(language)

  // CRITICAL HYDRATION RULE: Never short-circuit on SSR notFound; always call authenticated API on mount!
  const ssrInit = (consumeInitialRouteData(`/t/${threadId}`)?.circleThread ||
    (slug ? consumeInitialRouteData(`/c/${slug}/t/${threadId}`)?.circleThread : undefined)) as
    | Pick<CircleThreadDetailResponse, 'thread' | 'circle'>
    | undefined

  const initialThreadLoc = parseInitialThreadLocation()
  const initialCachedThread = getCachedThreadDetail(
    buildThreadDetailCacheKey(
      threadId,
      { page: initialThreadLoc.page, sort: initialThreadLoc.sort, onlyAuthor: initialThreadLoc.onlyAuthor },
      user?.id,
    ),
  )

  const [data, setData] = useState<CircleThreadDetailResponse | null>(
    () =>
      initialCachedThread ||
      (ssrInit
        ? {
            thread: ssrInit.thread,
            circle: ssrInit.circle,
            canReply: false,
            canModerate: false,
            canEdit: false,
            replies: [],
            totalReplies: ssrInit.thread.replyCount,
            offset: 0,
            limit: 20,
            hasMore: false,
          }
        : null),
  )
  const [loading, setLoading] = useState(() => !initialCachedThread && !ssrInit)
  const [notFound, setNotFound] = useState(false)
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const [citeOpen, setCiteOpen] = useState(false)
  const [tipTarget, setTipTarget] = useState<{
    targetType: 'thread' | 'reply'
    targetId: string
    targetTitle: string
  } | null>(null)
  const [ecoBusy, setEcoBusy] = useState('')
  const [selectedHighlightCard, setSelectedHighlightCard] = useState<HighlightCardKey | ''>('')
  const [bountyAddOpen, setBountyAddOpen] = useState(false)
  const [bountyAddInput, setBountyAddInput] = useState('')
  const [toc, setToc] = useState<Array<{ id: string; level: number; text: string }>>([])
  const [activeHeading, setActiveHeading] = useState('')
  const proseRef = useRef<HTMLDivElement | null>(null)
  const titleRef = useRef<HTMLHeadingElement | null>(null)
  const restoringScrollRef = useRef(false)
  const prevThreadIdRef = useRef(threadId)
  const resumeFlashTimerRef = useRef<number | null>(null)
  const [dockScrolled, setDockScrolled] = useState(false)
  const [readProgress, setReadProgress] = useState(0)
  const [repliesHydratedForId, setRepliesHydratedForId] = useState('')
  const [resumeSnap, setResumeSnap] = useState<ReadingPositionSnapshot | null>(null)

  // Reply composer state
  const [replyBody, setReplyBody] = useState('')
  const [replyTarget, setReplyTarget] = useState<{ id: string; name: string } | null>(null)
  const [quoteMeta, setQuoteMeta] = useState<{ replyId?: string; floorNum?: number } | null>(null)
  const [replyImages, setReplyImages] = useState<Array<{ url: string; alt: string }>>([])
  const [replyTab, setReplyTab] = useState<'write' | 'preview'>('write')
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null)

  // Forum deep floor experience state (sort, OP-only, pagination, elevator, inline reply edit, bookmark/watch, unread divider, timeline)
  const initLoc = parseInitialThreadLocation()
  const [replyPage, setReplyPage] = useState<number>(initLoc.page)
  const [replySort, setReplySort] = useState<'asc' | 'desc' | 'top'>(initLoc.sort)
  const [onlyAuthor, setOnlyAuthor] = useState<boolean>(initLoc.onlyAuthor)
  const [pendingLocateFloor, setPendingLocateFloor] = useState<number>(initLoc.locateFloor)
  const [elevatorInput, setElevatorInput] = useState('')
  const [activeFloorNum, setActiveFloorNum] = useState<number>(1)
  const [highlightedFloorNum, setHighlightedFloorNum] = useState<number | null>(null)
  const [unreadDividerFloor, setUnreadDividerFloor] = useState<number | null>(null)
  const [bookmarkBusy, setBookmarkBusy] = useState(false)
  const [watchBusy, setWatchBusy] = useState(false)
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null)
  const [editingReplyBody, setEditingReplyBody] = useState('')
  const [editingReplySaving, setEditingReplySaving] = useState(false)
  const editReplyTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const replyLinkPopRef = useRef<(() => void) | null>(null)
  const editLinkPopRef = useRef<(() => void) | null>(null)
  const threadStageRef = useRef<HTMLDivElement | null>(null)
  const repliesTopRef = useRef<HTMLElement | null>(null)
  const maxSeenFloorRef = useRef<number>(1)
  const readReportTimerRef = useRef<number | null>(null)
  const initialUnreadCapturedRef = useRef<string>('')
  const expandedFloorIdsRef = useRef<Set<string>>(new Set())
  const [dismissedAiIds, setDismissedAiIds] = useState<Record<string, true>>({})
  const [pendingNewReplies, setPendingNewReplies] = useState(0)
  const [aiStreamMap, setAiStreamMap] = useState<Record<string, string>>({})
  const [aiSummary, setAiSummary] = useState<{
    summaryHtml: string
    model: string
    replyCountSnapshot: number
    updatedAt: string
  } | null>(null)
  const [aiSummaryEligible, setAiSummaryEligible] = useState(false)
  const [aiSummaryBusy, setAiSummaryBusy] = useState(false)
  const [replyMention, setReplyMention] = useState<{
    query: string
    from: number
    to: number
    selectedIdx: number
  } | null>(null)
  const [replyMentionItems, setReplyMentionItems] = useState<CircleMentionCandidate[]>([])
  const [replyMentionLoading, setReplyMentionLoading] = useState(false)
  const replyMentionReqRef = useRef(0)

  const detectReplyMention = useCallback((text: string, caret: number) => {
    const before = text.slice(0, caret)
    const m = /(?:^|[\s(（[【,，。.;；:：!！?？])@([a-zA-Z0-9_\u4e00-\u9fa5-]{0,32})$/.exec(before)
    if (!m) {
      setReplyMention(null)
      return
    }
    const query = m[1] || ''
    setReplyMention((prev) => ({
      query,
      from: caret - (query.length + 1),
      to: caret,
      selectedIdx: prev && prev.query === query ? prev.selectedIdx : 0,
    }))
  }, [])

  useEffect(() => {
    const circleSlug = data?.circle.slug || slug
    if (!replyMention || !circleSlug) return
    const reqId = ++replyMentionReqRef.current
    setReplyMentionLoading(true)
    const delay = replyMention.query ? 90 : 0
    const timer = window.setTimeout(() => {
      void searchCircleMentionCandidates(circleSlug, replyMention.query, 8)
        .then((res) => {
          if (replyMentionReqRef.current === reqId) setReplyMentionItems(res.candidates || [])
        })
        .catch(() => {
          if (replyMentionReqRef.current === reqId) setReplyMentionItems([])
        })
        .finally(() => {
          if (replyMentionReqRef.current === reqId) setReplyMentionLoading(false)
        })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [replyMention?.query, Boolean(replyMention), data?.circle.slug, slug])

  const insertReplyMention = (cand: CircleMentionCandidate) => {
    if (!replyMention) return
    rememberMentionCandidate({
      id: cand.id,
      username: cand.username,
      displayName: cand.displayName,
      avatarUrl: cand.avatarUrl,
      role: cand.role,
    })
    const token = `@${cand.username} `
    const next = replyBody.slice(0, replyMention.from) + token + replyBody.slice(replyMention.to)
    const pos = replyMention.from + token.length
    setReplyBody(next)
    setReplyMention(null)
    requestAnimationFrame(() => {
      const ta = replyTextareaRef.current
      if (ta) {
        ta.focus()
        ta.setSelectionRange(pos, pos)
      }
    })
  }

  const handleReplyKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (replyMention) {
      if (e.key === 'Escape') {
        e.preventDefault()
        setReplyMention(null)
        return
      }
      if (replyMentionItems.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          setReplyMention((prev) =>
            prev ? { ...prev, selectedIdx: (prev.selectedIdx + 1) % replyMentionItems.length } : null,
          )
          return
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault()
          setReplyMention((prev) =>
            prev
              ? {
                  ...prev,
                  selectedIdx: (prev.selectedIdx - 1 + replyMentionItems.length) % replyMentionItems.length,
                }
              : null,
          )
          return
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault()
          const chosen = replyMentionItems[replyMention.selectedIdx % replyMentionItems.length]
          if (chosen) insertReplyMention(chosen)
          return
        }
      }
    }

    handleReplyMarkdownShortcut(e, {
      value: replyBody,
      language,
      onChange: setReplyBody,
      onAfterEdit: detectReplyMention,
      onOpenLink: () => replyLinkPopRef.current?.(),
      onSubmit: () => {
        if (!submitting && !uploading && replyBody.trim()) {
          e.currentTarget.form?.requestSubmit()
        }
      },
    })
  }

  // Report dialog state
  const [reportTarget, setReportTarget] = useState<{ type: 'thread' | 'reply'; id: string } | null>(null)
  const [reportReason, setReportReason] = useState<ReportReason>('spam')
  const [reportDetail, setReportDetail] = useState('')
  const reportDialogRef = useRef<HTMLDialogElement | null>(null)

  // Move thread & delete confirm dialogs
  const [moveOpen, setMoveOpen] = useState(false)
  const [confirmState, setConfirmState] = useState<
    | { kind: 'deleteThread' }
    | { kind: 'deleteReply'; replyId: string }
    | null
  >(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  useEffect(() => {
    const dlg = reportDialogRef.current
    if (!reportTarget || !dlg) return
    if (!dlg.open) {
      try {
        dlg.showModal()
      } catch {
        /* ignore */
      }
    }
    const onCancel = (e: Event) => {
      e.preventDefault()
      setReportTarget(null)
    }
    dlg.addEventListener('cancel', onCancel)
    return () => dlg.removeEventListener('cancel', onCancel)
  }, [reportTarget])

  const scrollToFloorDom = useCallback((floorNum: number) => {
    window.setTimeout(() => {
      const el =
        floorNum <= 1
          ? document.getElementById('floor-1')
          : document.getElementById(`floor-${floorNum}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        setHighlightedFloorNum(floorNum)
        window.setTimeout(() => {
          setHighlightedFloorNum((cur) => (cur === floorNum ? null : cur))
        }, 2200)
      }
    }, 60)
  }, [])

  const load = useCallback(
    async (
      signal?: AbortSignal,
      override?: { page?: number; sort?: 'asc' | 'desc' | 'top'; onlyAuthor?: boolean; locateFloor?: number },
    ) => {
      const targetPage = override?.page ?? replyPage
      const targetSort = override?.sort ?? replySort
      const targetOnlyAuthor = override?.onlyAuthor ?? onlyAuthor
      const targetLocate = override?.locateFloor ?? pendingLocateFloor
      const cacheKey = buildThreadDetailCacheKey(
        threadId,
        { page: targetPage, sort: targetSort, onlyAuthor: targetOnlyAuthor },
        user?.id,
      )
      if (!targetLocate) {
        const cached = getCachedThreadDetail(cacheKey)
        if (cached) {
          setData(cached)
          setRepliesHydratedForId(cached.thread.id)
          setLoading(false)
          setNotFound(false)
        }
      }
      setNotFound(false)
      const doneAjax = beginAjaxActivity()
      try {
        const res = await fetchThreadDetail(
          threadId,
          {
            page: targetPage,
            pageSize: REPLY_PAGE_SIZE,
            sort: targetSort,
            onlyAuthor: targetOnlyAuthor,
            ...(targetLocate > 0 ? { locateFloor: targetLocate } : {}),
          },
          signal,
        )
        if (signal?.aborted) return
        let hydratedRes = res
        const expanded = expandedFloorIdsRef.current
        if (expanded.size > 0 && res.replies.some((r) => expanded.has(r.id) && r.hasMoreChildren)) {
          const updatedReplies = await Promise.all(
            res.replies.map(async (r) => {
              if (!expanded.has(r.id) || !r.hasMoreChildren) return r
              try {
                const more = await fetchReplyChildren(r.id, {
                  offset: r.children?.length || 0,
                  limit: 100,
                })
                const existing = r.children || []
                const seen = new Set(existing.map((c) => c.id))
                const merged = [...existing, ...more.replies.filter((c) => !seen.has(c.id))]
                return {
                  ...r,
                  children: merged,
                  hasMoreChildren: more.hasMore,
                }
              } catch {
                return r
              }
            }),
          )
          if (signal?.aborted) return
          hydratedRes = { ...res, replies: updatedReplies }
        }
        const resolvedCacheKey = buildThreadDetailCacheKey(
          threadId,
          { page: hydratedRes.resolvedPage || targetPage, sort: targetSort, onlyAuthor: targetOnlyAuthor },
          user?.id,
        )
        setCachedThreadDetail(resolvedCacheKey, hydratedRes)
        setData(hydratedRes)
        setRepliesHydratedForId(hydratedRes.thread.id)
        if (hydratedRes.resolvedPage && hydratedRes.resolvedPage !== targetPage) {
          setReplyPage(hydratedRes.resolvedPage)
        }
        if (initialUnreadCapturedRef.current !== res.thread.id) {
          initialUnreadCapturedRef.current = res.thread.id
          const firstUnread = res.thread.readState?.firstUnreadFloor ?? null
          setUnreadDividerFloor(firstUnread && firstUnread > 1 ? firstUnread : null)
        }
        if (targetLocate > 0) {
          setPendingLocateFloor(0)
          scrollToFloorDom(res.locatedFloor || targetLocate)
        }
        if (res.clearedNotifications && res.clearedNotifications > 0) {
          void refreshUnread({ broadcast: true })
        }
      } catch (err) {
        const apiErr = err as ApiError
        if (signal?.aborted || apiErr.name === 'AbortError') return
        setNotFound(true)
        setData(null)
      } finally {
        doneAjax()
        if (!signal?.aborted) setLoading(false)
      }
    },
    [threadId, replyPage, replySort, onlyAuthor, pendingLocateFloor, refreshUnread, scrollToFloorDom, user?.id],
  )

  useEffect(() => {
    if (!authReady) return
    const ac = new AbortController()
    if (prevThreadIdRef.current !== threadId) {
      prevThreadIdRef.current = threadId
      const loc = parseInitialThreadLocation()
      setReplyPage(loc.page)
      setReplySort(loc.sort)
      setOnlyAuthor(loc.onlyAuthor)
      setPendingLocateFloor(loc.locateFloor)
      setUnreadDividerFloor(null)
      initialUnreadCapturedRef.current = ''
      expandedFloorIdsRef.current.clear()
      maxSeenFloorRef.current = 1
      setResumeSnap(null)
      setRepliesHydratedForId('')
      setPendingNewReplies(0)
      setAiStreamMap({})
      setAiSummary(null)
      setAiSummaryEligible(false)
    }
    setLoading(true)
    setNotFound(false)
    void load(ac.signal)
    return () => ac.abort()
  }, [authReady, load, threadId, user?.id])

  // Load cached AI thread summary eligibility whenever thread loads or reply count changes
  useEffect(() => {
    const activeThreadId = data?.thread?.id
    if (!activeThreadId || !aiConfig?.enabled) {
      setAiSummary(null)
      setAiSummaryEligible(false)
      return
    }
    const ac = new AbortController()
    fetch(`/api/ai/threads/${encodeURIComponent(activeThreadId)}/summary`, {
      credentials: 'same-origin',
      signal: ac.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (ac.signal.aborted || !res) return
        setAiSummary(res.summary || null)
        setAiSummaryEligible(Boolean(res.eligible))
      })
      .catch(() => {})
    return () => ac.abort()
  }, [data?.thread?.id, data?.thread?.replyCount, aiConfig?.enabled])

  const handleGenerateAiSummary = useCallback(
    async (refresh = false) => {
      if (!data?.thread?.id || aiSummaryBusy) return
      if (!user) {
        openAuthModal('login')
        return
      }
      setAiSummaryBusy(true)
      try {
        const res = await fetch(`/api/ai/threads/${encodeURIComponent(data.thread.id)}/summary`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh }),
        })
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(json?.error || 'summary_failed')
        }
        if (json?.summary) {
          setAiSummary(json.summary)
        }
      } catch {
        toast.error(getRealtimeAiCopy(language).aiSummaryFailed)
      } finally {
        setAiSummaryBusy(false)
      }
    },
    [data?.thread?.id, aiSummaryBusy, user, openAuthModal, language],
  )

  // Native SSE live stream for this thread: instant new-reply banner & @ai token streaming
  useEffect(() => {
    const activeThreadId = data?.thread?.id
    if (!activeThreadId || typeof window === 'undefined' || typeof window.EventSource !== 'function') {
      return
    }
    let es: EventSource | null = null
    try {
      es = new EventSource(`/api/events/stream?threadId=${encodeURIComponent(activeThreadId)}`)
      es.addEventListener('new_reply', (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(String(ev.data || '{}')) as {
            authorId?: string
            replyId?: string
          }
          if (payload.authorId && user?.id && payload.authorId === user.id) return
          setPendingNewReplies((n) => n + 1)
        } catch {
          /* ignore */
        }
      })
      es.addEventListener('ai_delta', (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(String(ev.data || '{}')) as {
            invocationId?: string
            text?: string
            delta?: string
          }
          const invId = payload.invocationId
          if (!invId) return
          setAiStreamMap((prev) => ({
            ...prev,
            [invId]:
              typeof payload.text === 'string'
                ? payload.text
                : `${prev[invId] || ''}${payload.delta || ''}`,
          }))
        } catch {
          /* ignore */
        }
      })
      es.addEventListener('ai_done', (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(String(ev.data || '{}')) as {
            invocationId?: string
            status?: string
          }
          if (payload.invocationId) {
            setAiStreamMap((prev) => {
              if (!(payload.invocationId! in prev)) return prev
              const next = { ...prev }
              delete next[payload.invocationId!]
              return next
            })
          }
          void load()
        } catch {
          /* ignore */
        }
      })
    } catch {
      /* EventSource unavailable */
    }
    return () => {
      try {
        es?.close()
      } catch {
        /* ignore */
      }
    }
  }, [data?.thread?.id, user?.id, load])

  // Live floor visibility observer + debounced monotonic reading progress report
  const scheduleReadReport = useCallback(
    (floorNum: number) => {
      if (!user || !data?.thread?.id) return
      if (floorNum <= maxSeenFloorRef.current && floorNum > 1) return
      maxSeenFloorRef.current = Math.max(maxSeenFloorRef.current, floorNum)
      if (readReportTimerRef.current) window.clearTimeout(readReportTimerRef.current)
      readReportTimerRef.current = window.setTimeout(() => {
        void markThreadRead(data.thread.id, maxSeenFloorRef.current).catch(() => {})
      }, 900)
    },
    [user, data?.thread?.id],
  )

  useEffect(() => {
    if (!data?.thread?.id) return
    // Mark at least floor #1 read once thread opens
    if (user) {
      scheduleReadReport(1)
    }
    if (typeof IntersectionObserver === 'undefined') return
    const root = threadStageRef.current
    if (!root) return
    const floorEls = Array.from(root.querySelectorAll<HTMLElement>('[data-floor]'))
    if (floorEls.length === 0) return
    const obs = new IntersectionObserver(
      (entries) => {
        let bestFloor = 0
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const fl = Number((entry.target as HTMLElement).dataset.floor || 0)
            if (fl > bestFloor) bestFloor = fl
          }
        }
        if (bestFloor > 0) {
          setActiveFloorNum(bestFloor)
          if (user) scheduleReadReport(bestFloor)
        }
      },
      { rootMargin: '-96px 0px -30% 0px', threshold: 0.15 },
    )
    floorEls.forEach((el) => obs.observe(el))
    return () => {
      obs.disconnect()
      if (readReportTimerRef.current) window.clearTimeout(readReportTimerRef.current)
    }
  }, [data?.thread?.id, data?.replies, user, scheduleReadReport])

  const handleJumpFloor = useCallback(
    (targetFloor: number) => {
      const maxF = Math.max(1, data?.thread.lastFloorNum || 1)
      const n = Math.round(targetFloor)
      if (!Number.isFinite(n) || n < 1 || n > maxF) {
        toast.warning(fT.elevatorInvalid(maxF))
        return
      }
      if (n === 1) {
        scrollToFloorDom(1)
        return
      }
      const inCurrentDom = document.getElementById(`floor-${n}`)
      if (inCurrentDom) {
        scrollToFloorDom(n)
        return
      }
      void load(undefined, { locateFloor: n })
    },
    [data?.thread.lastFloorNum, fT, load, scrollToFloorDom],
  )

  const handleElevatorSubmit = (e: FormEvent) => {
    e.preventDefault()
    const n = Number(elevatorInput.trim())
    handleJumpFloor(n)
    setElevatorInput('')
  }

  const handleCopyFloorLink = async (floorNum: number) => {
    if (!data) return
    const link = `${window.location.origin}/t/${encodeURIComponent(data.thread.id)}#floor-${floorNum}`
    try {
      await navigator.clipboard.writeText(link)
      toast.success(fT.floorLinkCopied(floorNum))
    } catch {
      toast.error(dict.auth.errors.generic)
    }
  }

  const handleInsertQuote = useCallback(
    (payload: QuoteSelectionPayload) => {
      if (!user) {
        openAuthModal('login')
        return
      }
      const cleanExcerpt = payload.excerpt.replace(/\r?\n+/g, '\n> ').slice(0, 280)
      const header = payload.authorUsername
        ? `> #${payload.floorNum} @${payload.authorUsername} (${payload.authorName})：`
        : `> #${payload.floorNum}：`
      const block = `${header}\n> ${cleanExcerpt}\n\n`
      setReplyTab('write')
      setReplyBody((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${block}` : block))
      setQuoteMeta({ replyId: payload.replyId, floorNum: payload.floorNum })
      toast.info(fT.quoteInserted(payload.floorNum), 2000)
      requestAnimationFrame(() => {
        const el = document.getElementById('reply-composer')
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        replyTextareaRef.current?.focus()
      })
    },
    [user, openAuthModal, fT],
  )

  const handleToggleBookmark = async () => {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (!data || bookmarkBusy) return
    setBookmarkBusy(true)
    try {
      const res = await toggleThreadBookmark(data.thread.id)
      setData((prev) =>
        prev
          ? {
              ...prev,
              thread: { ...prev.thread, bookmarked: res.bookmarked, bookmarkCount: res.bookmarkCount },
            }
          : prev,
      )
      toast.success(res.bookmarked ? fT.bookmarkAddedToast : fT.bookmarkRemovedToast)
    } catch {
      toast.error(dict.auth.errors.generic)
    } finally {
      setBookmarkBusy(false)
    }
  }

  const handleToggleWatch = async () => {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (!data || watchBusy) return
    setWatchBusy(true)
    try {
      const res = await toggleThreadWatch(data.thread.id)
      setData((prev) =>
        prev
          ? {
              ...prev,
              thread: {
                ...prev.thread,
                watching: res.watching,
                watchLevel: res.watchLevel,
                watcherCount: res.watcherCount,
              },
            }
          : prev,
      )
      toast.success(res.watching ? fT.watchThreadOnToast : fT.watchThreadOffToast)
    } catch {
      toast.error(dict.auth.errors.generic)
    } finally {
      setWatchBusy(false)
    }
  }

  const handleSaveReplyEdit = async (replyId: string) => {
    const clean = editingReplyBody.trim()
    if (!clean || editingReplySaving) return
    setEditingReplySaving(true)
    try {
      const res = await updateReply(replyId, { bodyMd: clean })
      setData((prev) =>
        prev
          ? {
              ...prev,
              replies: prev.replies.map((r) =>
                r.id === replyId
                  ? { ...r, ...res.reply, children: r.children, childrenCount: r.childrenCount, hasMoreChildren: r.hasMoreChildren }
                  : {
                      ...r,
                      children: r.children?.map((c) => (c.id === replyId ? { ...c, ...res.reply } : c)),
                    },
              ),
            }
          : prev,
      )
      setEditingReplyId(null)
      setEditingReplyBody('')
      toast.success(fT.replySavedToast)
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    } finally {
      setEditingReplySaving(false)
    }
  }

  useEffect(() => {
    if (!data?.thread || !data?.circle) return
    document.title = `${data.thread.title} · ${data.circle.name} — ${getBrandDisplayName(undefined, language)}`
  }, [data?.thread?.title, data?.circle?.name, language])

  useEffect(() => {
    const el = proseRef.current
    if (!el || !data?.thread.contentHtml) {
      setToc([])
      return
    }
    const postCopy = BLOG_I18N[language].post
    el.querySelectorAll<HTMLButtonElement>('.md-code-copy').forEach((btn) => {
      if (!btn.classList.contains('is-copied')) btn.textContent = postCopy.copyCode
    })
    enhanceProseDom(
      el,
      {
        copy: postCopy.copyCode,
        copied: postCopy.copiedCode,
        copyHeadingAria: readingCopy.copyHeadingAria,
        footnoteLabel: UTILITY_UI_I18N[language].footnoteLabel,
        detailsFallback: UTILITY_UI_I18N[language].detailsFallback,
        wrap: up.code.wrap,
        unwrap: up.code.unwrap,
        expandLines: up.code.expandLines,
        collapseLines: up.code.collapseLines,
        diagramTab: up.code.diagramTab,
        sourceTab: up.code.sourceTab,
        diagramBadge: up.code.diagramBadge,
      },
      (_src, _alt, idx, all) => setLightbox({ items: all, index: idx }),
      () => toast.info(readingCopy.anchorCopied, 2000),
    )

    const headings = Array.from(el.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]'))
    const items = headings
      .map((h) => ({
        id: h.id,
        level: Number(h.tagName.slice(1)) || 2,
        text: (h.textContent || '').replace(/#\s*$/, '').trim(),
      }))
      .filter((item) => Boolean(item.id && item.text))
    setToc(items)
    if (items.length > 0) setActiveHeading(items[0].id)

    if (items.length < 2 || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveHeading(entry.target.id)
        }
      },
      { rootMargin: '-84px 0px -65% 0px', threshold: 0.1 },
    )
    headings.forEach((h) => observer.observe(h))
    return () => observer.disconnect()
  }, [data?.thread.contentHtml, language, readingCopy, up.code])

  const handleReactThread = async (kind: CircleReactionKind) => {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (!data) return
    try {
      const res = await toggleCircleReaction('threads', data.thread.id, kind)
      setData((prev) =>
        prev
          ? {
              ...prev,
              thread: {
                ...prev.thread,
                reactions: res.reactions,
                reactionCount: res.total,
                myReactions: res.myReactions,
              },
            }
          : prev,
      )
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    }
  }

  const handleReactReply = async (replyId: string, kind: CircleReactionKind) => {
    if (!user) {
      openAuthModal('login')
      return
    }
    try {
      const res = await toggleCircleReaction('replies', replyId, kind)
      setData((prev) => {
        if (!prev) return prev
        const patch = (r: CircleReplyItem): CircleReplyItem => {
          const updatedChildren = r.children?.map(patch)
          if (r.id === replyId) {
            return {
              ...r,
              reactions: res.reactions,
              reactionCount: res.total,
              myReactions: res.myReactions,
              children: updatedChildren,
            }
          }
          return updatedChildren ? { ...r, children: updatedChildren } : r
        }
        return { ...prev, replies: prev.replies.map(patch) }
      })
    } catch {
      /* ignore */
    }
  }

  const handleUploadReplyImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const res = await uploadCircleImage(file, slug)
      setReplyImages((prev) => [...prev, { url: res.url, alt: file.name }])
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handlePostReply = async (e: FormEvent) => {
    e.preventDefault()
    if (!data || !replyBody.trim()) return
    setSubmitting(true)
    try {
      const replyRes = await createThreadReply(data.thread.id, {
        bodyMd: replyBody,
        ...(replyTarget ? { replyToId: replyTarget.id } : {}),
        ...(quoteMeta?.replyId ? { quoteReplyId: quoteMeta.replyId } : {}),
        ...(quoteMeta?.floorNum ? { quoteFloorNum: quoteMeta.floorNum } : {}),
        images: replyImages,
        requestId: crypto.randomUUID(),
      })
      setReplyBody('')
      setReplyTarget(null)
      setQuoteMeta(null)
      setReplyImages([])
      if (replyRes.coinReward?.awarded && replyRes.coinReward.delta > 0) {
        emitRewardToast({
          message: compT.submitReply,
          delta: replyRes.coinReward.delta,
          unit: formatCurrencyName(language, ecoCfg),
          icon: 'coin',
        })
        notifyEconomyChanged()
      } else {
        toast.success(compT.submitReply)
      }
      const aiFeedback = resolveAiTriggerFeedback(replyRes.aiTrigger, language, ecoSym)
      if (aiFeedback) {
        if (aiFeedback.kind === 'info') toast.info(aiFeedback.message)
        else toast.warning(aiFeedback.message)
      }
      if (replyRes.aiTrigger?.coinCost && replyRes.aiTrigger.coinCost > 0) {
        notifyEconomyChanged()
      }
      const submittedFloorId = replyRes.reply?.parentId || replyRes.reply?.id || null
      if (submittedFloorId) {
        expandedFloorIdsRef.current.add(submittedFloorId)
      }
      await load()
    } catch (err) {
      const msg = (err as ApiError).message || dict.auth.errors.generic
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDismissAiCard = useCallback((id: string) => {
    setDismissedAiIds((prev) => ({ ...prev, [id]: true }))
  }, [])

  const handleAiResolved = useCallback(
    (invocationId: string, status: 'completed' | 'failed') => {
      if (status === 'completed') {
        const matched = (data?.pendingAiInvocations || []).find((i) => i.id === invocationId)
        if (matched?.parentId) {
          expandedFloorIdsRef.current.add(matched.parentId)
        }
      }
      void load()
      void refreshUnread()
      notifyEconomyChanged()
    },
    [data?.pendingAiInvocations, load, refreshUnread],
  )

  useAiInvocationPoller(data?.pendingAiInvocations || [], language, handleAiResolved, ecoSym)

  const handleDeleteReply = (replyId: string) => {
    setConfirmState({ kind: 'deleteReply', replyId })
  }

  const handleLoadMoreChildren = async (parentId: string, currentLen: number) => {
    expandedFloorIdsRef.current.add(parentId)
    try {
      const res = await fetchReplyChildren(parentId, { offset: currentLen, limit: 30 })
      setData((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          replies: prev.replies.map((r) =>
            r.id === parentId
              ? {
                  ...r,
                  children: [...(r.children || []), ...res.replies],
                  hasMoreChildren: res.hasMore,
                }
              : r,
          ),
        }
      })
    } catch {
      /* ignore */
    }
  }

  const handleModAction = async (
    action: 'pin' | 'unpin' | 'global_pin' | 'global_unpin' | 'essence' | 'unessence' | 'lock' | 'unlock' | 'hide' | 'move',
  ) => {
    if (!data) return
    if (action === 'move') {
      setMoveOpen(true)
      return
    }
    try {
      await moderateThread(data.thread.id, { action })
      if (action === 'hide') {
        toast.success(t.hideAction)
        navigate(`/f/${encodeURIComponent(data.circle.slug)}`)
      } else {
        toast.success(dict.profile.saved)
        await load()
      }
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    }
  }

  const handleConfirmMove = async (target: CircleSummary, reason: string) => {
    if (!data) return
    await moderateThread(data.thread.id, {
      action: 'move',
      targetCircleId: target.id,
      targetCircleSlug: target.slug,
      ...(reason ? { reason } : {}),
    })
    setMoveOpen(false)
    toast.success(t.moveAction)
    navigate(`/t/${encodeURIComponent(data.thread.id)}`, {
      replace: true,
    })
    await load()
  }

  const handleCopyMarkdown = async () => {
    if (!data) return
    const { thread: th, circle: cir } = data
    const frontmatter = [
      '---',
      `title: ${JSON.stringify(th.title)}`,
      `circle: ${JSON.stringify(cir.slug)}`,
      `kind: ${JSON.stringify(th.kind)}`,
      `author: ${JSON.stringify(th.author.displayName)}`,
      `createdAt: ${JSON.stringify(th.createdAt)}`,
      '---',
      '',
      th.contentMd || '',
      '',
    ].join('\n')
    try {
      await navigator.clipboard.writeText(frontmatter)
      toast.success(ex.mdCopied)
    } catch {
      toast.error(dict.auth.errors.generic)
    }
  }

  const handleDeleteThread = () => {
    if (!data) return
    setConfirmState({ kind: 'deleteThread' })
  }

  const handleConfirmDestructive = async () => {
    if (!confirmState || !data) return
    setConfirmBusy(true)
    try {
      if (confirmState.kind === 'deleteThread') {
        await deleteThread(data.thread.id)
        setConfirmState(null)
        toast.success(t.deleteAction)
        navigate(`/f/${encodeURIComponent(data.circle.slug)}`)
      } else {
        await deleteReply(confirmState.replyId)
        setConfirmState(null)
        toast.success(t.deleteAction)
        await load()
      }
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    } finally {
      setConfirmBusy(false)
    }
  }

  const handleAccept = async (replyId: string | null) => {
    if (!data) return
    try {
      await acceptThreadReply(data.thread.id, replyId)
      toast.success(replyId ? t.acceptedAnswer : t.unmarkAccepted)
      await load()
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    }
  }

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault()
    if (!data || !reportTarget) return
    try {
      await submitCircleReport(data.circle.slug, {
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        reason: reportReason,
        detail: reportDetail.trim(),
      })
      setReportTarget(null)
      setReportDetail('')
      toast.success(t.reportSubmitted)
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    }
  }

  const getThreadAnchorOffset = useCallback(() => {
    const dock = document.querySelector<HTMLElement>('.cr-thread-dock')
    if (dock) {
      const bottom = Math.round(dock.getBoundingClientRect().bottom)
      if (bottom > 40 && bottom < 220) return bottom + 14
    }
    return 120
  }, [])

  // Auto-restore reading position synchronously before first paint on reload / back-forward & persist continuous thread reading progress
  useIsomorphicLayoutEffect(() => {
    if (notFound) {
      releaseScrollRestoreShield()
      return
    }
    const activeThread = data?.thread
    if (!activeThread || repliesHydratedForId !== activeThread.id) return

    const threadRouteKey = `/c/t/${activeThread.id}`
    const storedKey = getThreadReadPosKey(activeThread.id)
    const mountedPathname = window.location.pathname
    const replyCountSnapshot = data.replies.length
    const contentLenSnapshot = activeThread.contentMd?.length || 0
    const prevRestoration =
      typeof window !== 'undefined' && 'scrollRestoration' in window.history
        ? window.history.scrollRestoration
        : null
    if (prevRestoration && prevRestoration !== 'manual') {
      try {
        window.history.scrollRestoration = 'manual'
      } catch {
        /* ignore */
      }
    }

    let saveLongTimer: number | null = null
    let saveSessionTimer: number | null = null

    const isPersistableThread = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      return scrollable >= 360 || contentLenSnapshot >= 500 || replyCountSnapshot >= 3
    }

    const captureCurrent = () =>
      captureReadingPosition(proseRef.current, '#thread-replies', {
        anchorTopOffset: getThreadAnchorOffset(),
        replySelector: '.cr-reply-card[id^="reply-"]',
      })

    const syncDockVisuals = () => {
      const titleEl = titleRef.current
      if (titleEl) {
        setDockScrolled(titleEl.getBoundingClientRect().bottom < 104)
      } else {
        setDockScrolled(window.scrollY > 140)
      }
      const doc = document.documentElement
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight)
      setReadProgress(Math.min(1, Math.max(0, window.scrollY / maxScroll)))
    }

    const flushCurrentPosition = () => {
      if (restoringScrollRef.current) return
      if (window.location.pathname !== mountedPathname) return
      const snap = captureCurrent()
      writeSessionPosition(threadRouteKey, snap)
      if (isPersistableThread()) {
        if (snap.ratio > 0.94) writeStoredLongFormPosition(storedKey, null)
        else if (snap.y >= 160 && (snap.ratio >= 0.12 || Boolean(snap.replyId))) {
          writeStoredLongFormPosition(storedKey, snap)
        }
      }
    }

    const sessionSnap = readSessionPosition(threadRouteKey)
    const storedSnap = readStoredLongFormPosition(storedKey)
    const currentHash = window.location.hash || ''
    const canAutoRestore = shouldAutoRestoreScroll(sessionSnap)
    const restoreCandidate = hasSignificantPosition(sessionSnap)
      ? sessionSnap
      : canAutoRestore && hasSignificantPosition(storedSnap)
        ? storedSnap
        : null

    const hasExplicitDifferentHash = Boolean(
      currentHash && (!restoreCandidate || (restoreCandidate.hash || '') !== currentHash),
    )

    let stopRestore: (() => void) | null = null

    if (hasExplicitDifferentHash) {
      setResumeSnap(null)
      restoringScrollRef.current = true
      stopRestore = startStabilizedRestore({
        getTargetY: () => resolveHashTargetY(currentHash, getThreadAnchorOffset()),
        proseEl: proseRef.current,
        onApplied: () => {
          releaseScrollRestoreShield()
          syncDockVisuals()
          const headingId = findActiveHeadingId(proseRef.current)
          if (headingId) setActiveHeading(headingId)
        },
        onEnd: () => {
          restoringScrollRef.current = false
        },
      })
      releaseScrollRestoreShield()
    } else if (canAutoRestore && restoreCandidate) {
      setResumeSnap(null)
      restoringScrollRef.current = true
      stopRestore = startStabilizedRestore({
        getTargetY: () =>
          computeRestoreY(restoreCandidate, proseRef.current, '#thread-replies', {
            anchorTopOffset: getThreadAnchorOffset(),
          }),
        proseEl: proseRef.current,
        onApplied: () => {
          releaseScrollRestoreShield()
          syncDockVisuals()
          const headingId = findActiveHeadingId(proseRef.current)
          if (headingId) setActiveHeading(headingId)
        },
        onEnd: () => {
          restoringScrollRef.current = false
        },
      })
      releaseScrollRestoreShield()
    } else {
      releaseScrollRestoreShield()
      if (
        !currentHash &&
        window.scrollY < 160 &&
        storedSnap &&
        isPersistableThread() &&
        document.documentElement.scrollHeight - window.innerHeight >= 240 &&
        storedSnap.ratio <= 0.92 &&
        (storedSnap.ratio >= 0.12 || Boolean(storedSnap.replyId))
      ) {
        setResumeSnap(storedSnap)
      } else {
        setResumeSnap(null)
      }
    }

    const onScroll = () => {
      if (restoringScrollRef.current) return

      if (saveSessionTimer) window.clearTimeout(saveSessionTimer)
      saveSessionTimer = window.setTimeout(() => {
        writeSessionPosition(threadRouteKey, captureCurrent())
      }, 120)

      if (isPersistableThread()) {
        if (saveLongTimer) window.clearTimeout(saveLongTimer)
        saveLongTimer = window.setTimeout(() => {
          const snap = captureCurrent()
          if (snap.ratio > 0.94) writeStoredLongFormPosition(storedKey, null)
          else if (snap.y >= 160 && (snap.ratio >= 0.12 || Boolean(snap.replyId))) {
            writeStoredLongFormPosition(storedKey, snap)
          }
        }, 280)
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushCurrentPosition()
    }

    const unregisterLeaveFlush = registerBeforeRouteLeaveFlush(flushCurrentPosition)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', flushCurrentPosition)
    window.addEventListener('beforeunload', flushCurrentPosition)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      unregisterLeaveFlush()
      flushCurrentPosition()
      stopRestore?.()
      restoringScrollRef.current = false
      if (saveLongTimer) window.clearTimeout(saveLongTimer)
      if (saveSessionTimer) window.clearTimeout(saveSessionTimer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', flushCurrentPosition)
      window.removeEventListener('beforeunload', flushCurrentPosition)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (prevRestoration && 'scrollRestoration' in window.history) {
        try {
          window.history.scrollRestoration = prevRestoration
        } catch {
          /* ignore */
        }
      }
    }
  }, [data?.thread.id, repliesHydratedForId, notFound, getThreadAnchorOffset])

  useEffect(() => {
    return () => {
      if (resumeFlashTimerRef.current) {
        window.clearTimeout(resumeFlashTimerRef.current)
      }
    }
  }, [])

  const handleResumeReading = () => {
    if (!resumeSnap) return
    const targetSnap = resumeSnap
    setResumeSnap(null)
    window.requestAnimationFrame(() => {
      const targetY = computeRestoreY(targetSnap, proseRef.current, '#thread-replies', {
        anchorTopOffset: getThreadAnchorOffset(),
      })
      if (targetY > 0) {
        window.scrollTo({ top: targetY, behavior: 'smooth' })
      }
      if (targetSnap.replyId) {
        const targetEl = document.getElementById(targetSnap.replyId)
        if (targetEl) {
          targetEl.classList.remove('is-resume-flash')
          void targetEl.offsetWidth
          targetEl.classList.add('is-resume-flash')
          if (resumeFlashTimerRef.current) window.clearTimeout(resumeFlashTimerRef.current)
          resumeFlashTimerRef.current = window.setTimeout(() => {
            targetEl.classList.remove('is-resume-flash')
          }, 1800)
        }
      }
    })
  }

  const handleDismissResume = () => {
    if (data?.thread.id) {
      writeStoredLongFormPosition(getThreadReadPosKey(data.thread.id), null)
    }
    setResumeSnap(null)
  }

  useEffect(() => {
    const updateScroll = () => {
      const titleEl = titleRef.current
      if (titleEl) {
        const rect = titleEl.getBoundingClientRect()
        setDockScrolled(rect.bottom < 104)
      } else {
        setDockScrolled(window.scrollY > 140)
      }
      const doc = document.documentElement
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight)
      const pct = Math.min(1, Math.max(0, window.scrollY / maxScroll))
      setReadProgress(pct)
    }
    updateScroll()
    window.addEventListener('scroll', updateScroll, { passive: true })
    window.addEventListener('resize', updateScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', updateScroll)
      window.removeEventListener('resize', updateScroll)
    }
  }, [data?.thread.id])

  const scrollToRepliesOrComposer = () => {
    const composer = document.getElementById('reply-composer')
    if (composer) {
      composer.scrollIntoView({ behavior: 'smooth', block: 'start' })
      window.setTimeout(() => replyTextareaRef.current?.focus({ preventScroll: true }), 320)
      return
    }
    const repliesEl = document.getElementById('thread-replies')
    if (repliesEl) {
      repliesEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const locale = getLocaleTag(language)

  if ((!authReady && !data) || (loading && !data)) {
    return (
      <CircleWorkspaceShell language={language} activeSlug={slug} activeNav="circle">
        <div className="fm-stage-inner" aria-busy="true">
          <div className="fm-skeleton-list">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="fm-skeleton-row">
                <span className="fm-skel-ava" />
                <div className="fm-skel-lines">
                  <span className="fm-skel-line is-title" />
                  <span className="fm-skel-line is-meta" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </CircleWorkspaceShell>
    )
  }

  if (notFound || !data) {
    return (
      <main id="main-content" className="bl-page">
        <div className="bl-container">
          <ErrorPage
            code={404}
            language={language}
            requestPath={slug ? `/f/${slug}/t/${threadId}` : `/t/${threadId}`}
            extraSlot={
              <div className="er-actions">
                {!user && (
                  <button
                    type="button"
                    className="er-btn is-primary"
                    onClick={() => openAuthModal('login')}
                  >
                    {dict.nav.login}
                  </button>
                )}
                <Link to={slug ? `/f/${encodeURIComponent(slug)}` : '/forum'} className="er-btn">
                  <ArrowLeftIcon size={12} /> <span>{slug ? `/f/${slug}` : fT.forumTitle}</span>
                </Link>
              </div>
            }
          />
        </div>
      </main>
    )
  }

  const { thread, circle, canReply, canModerate, canEdit, replies } = data
  const isSiteMod = user?.role === 'admin' || user?.role === 'moderator'
  const canAccept =
    thread.kind === 'question' &&
    Boolean(user && (canModerate || (thread.author.id === user.id && circle.membership?.status === 'active')))

  const railCopy = getThreadEcoRailCopy(language)
  const canAddBounty = Boolean(
    thread.kind === 'question' &&
      !thread.acceptedReplyId &&
      thread.bountyStatus !== 'awarded' &&
      user &&
      thread.author.id === user.id &&
      ecoCfg?.enabled !== false &&
      ecoCfg?.sinks?.bountyEnabled !== false,
  )
  const canUseThreadProps = Boolean(
    ecoCfg?.enabled !== false &&
      user &&
      (thread.author.id === user.id || canModerate) &&
      thread.status === 'published',
  )
  const showBountyBlock = Boolean(
    ecoCfg?.enabled !== false &&
      ecoCfg?.sinks?.bountyEnabled !== false &&
      thread.kind === 'question' &&
      (Number(thread.bountyAmount || 0) > 0 || canAddBounty),
  )

  const userLevelDisc =
    ecoCfg?.levels?.find((l) => l.level === (user?.coinLevel ?? 1))?.itemDiscountPct ?? 0
  const bumpVoucherCount = Number(user?.inventory?.bump_pass || 0)
  const bumpResetCount = Number(user?.inventory?.bump_cd_reset || 0)
  const bumpCooldownMs = Math.max(1, ecoCfg?.sinks?.bumpThreadCooldownHours ?? 24) * 3600 * 1000
  const lastBumpedMs = thread.lastBumpedAt ? Date.parse(thread.lastBumpedAt) : 0
  const isBumpOnCooldown = Boolean(
    Number.isFinite(lastBumpedMs) && lastBumpedMs > 0 && Date.now() - lastBumpedMs < bumpCooldownMs,
  )
  const canUseBumpReset = isBumpOnCooldown && bumpResetCount > 0
  const utilCopy = getUtilityItemsCopy(language)
  const bumpBaseCost = ecoCfg?.sinks?.bumpThreadCost ?? 15
  const bumpEffCost =
    bumpBaseCost === 0 ? 0 : userLevelDisc > 0 ? Math.max(1, Math.round((bumpBaseCost * (100 - userLevelDisc)) / 100)) : bumpBaseCost
  const cosUi = getCosmeticsUiCopy(language)
  const ownedHighlightCards: Array<{ key: HighlightCardKey; qty: number; label: string; tone: string }> = (
    [
      { key: 'highlight_card_24h' as const, label: `${cosUi.highlightStampVermilion} · 24h`, tone: 'vermilion' },
      { key: 'highlight_emerald_48h' as const, label: `${cosUi.highlightStampEmerald} · 48h`, tone: 'emerald' },
      { key: 'highlight_card_72h' as const, label: `${cosUi.highlightStampVermilion} · 72h`, tone: 'vermilion' },
      { key: 'highlight_gold_72h' as const, label: `${cosUi.highlightStampGold} · 72h`, tone: 'gold' },
      { key: 'highlight_aurora_72h' as const, label: `${cosUi.highlightStampAurora} · 72h`, tone: 'aurora' },
      { key: 'highlight_card_7d' as const, label: `${cosUi.highlightStampVermilion} · 7d`, tone: 'vermilion' },
    ]
      .map((entry) => ({ ...entry, qty: Number(user?.inventory?.[entry.key] || 0) }))
      .filter((entry) => entry.qty > 0)
  )
  const highlightVoucherCount = ownedHighlightCards.reduce((sum, entry) => sum + entry.qty, 0)
  const activeHighlightCardKey: HighlightCardKey | '' =
    selectedHighlightCard && ownedHighlightCards.some((c) => c.key === selectedHighlightCard)
      ? selectedHighlightCard
      : ownedHighlightCards[0]?.key || ''
  const highlightBaseCost = ecoCfg?.sinks?.highlightThreadCost ?? 50
  const highlightEffCost =
    highlightBaseCost === 0
      ? 0
      : userLevelDisc > 0
        ? Math.max(1, Math.round((highlightBaseCost * (100 - userLevelDisc)) / 100))
        : highlightBaseCost
  const highlightHours = ecoCfg?.sinks?.highlightDurationHours ?? 24
  const bountyPresets =
    ecoCfg?.sinks?.bountyPresets && ecoCfg.sinks.bountyPresets.length > 0
      ? ecoCfg.sinks.bountyPresets.slice(0, 4)
      : [10, 20, 50]

  const shanshiRailCard =
    showBountyBlock || canUseThreadProps ? (
      <section className="cr-side-box cr-eco-rail-box">
        <div className="cr-side-head-row cr-eco-rail-head">
          <h2 className="cr-side-title">
            {canUseThreadProps ? railCopy.cardTitleBoosts : railCopy.cardTitleBounty}
          </h2>
          {user && canUseThreadProps && (
            <span className="cr-eco-rail-bal">
              <ShanshiCoinIcon size={11} />
              <span>{(user.coinBalance ?? 0).toLocaleString()} {ecoSym}</span>
            </span>
          )}
        </div>

        {showBountyBlock && (
          <div className="cr-eco-rail-block">
            <div className="cr-eco-rail-prop-head">
              <span className="cr-eco-rail-prop-name">
                <BountyIcon size={13} />
                <span>{railCopy.bountyPoolLabel}</span>
              </span>
              <span
                className={`cr-eco-rail-tag${thread.bountyStatus === 'awarded' ? '' : Number(thread.bountyAmount || 0) > 0 ? ' is-accent' : ''}`}
              >
                {thread.bountyStatus === 'awarded'
                  ? railCopy.bountyAwarded(Number(thread.bountyAmount || 0), ecoSym)
                  : Number(thread.bountyAmount || 0) > 0
                    ? `${Number(thread.bountyAmount)} ${ecoSym}`
                    : railCopy.bountyNone}
              </span>
            </div>
            <p className="cr-eco-rail-desc">
              {thread.bountyStatus === 'awarded' ? railCopy.bountyAwardedDesc : railCopy.bountyOpenDesc}
            </p>

            {canAddBounty &&
              (!bountyAddOpen ? (
                <button
                  type="button"
                  className="cr-eco-rail-btn is-accent"
                  onClick={() => {
                    setBountyAddInput(String(bountyPresets[0] ?? ecoCfg?.sinks?.bountyMin ?? 10))
                    setBountyAddOpen(true)
                  }}
                >
                  <BountyIcon size={13} />
                  <span>{ecoCopy.bountyAddBtn}</span>
                </button>
              ) : (
                <div className="cr-eco-bounty-editor">
                  <div className="cr-eco-preset-row">
                    {bountyPresets.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        className={`cr-eco-preset-chip${Number(bountyAddInput) === amt ? ' is-active' : ''}`}
                        onClick={() => setBountyAddInput(String(amt))}
                      >
                        +{amt} {ecoSym}
                      </button>
                    ))}
                  </div>
                  <div className="cr-eco-bounty-form">
                    <input
                      type="number"
                      min={ecoCfg?.sinks?.bountyMin ?? 10}
                      max={ecoCfg?.sinks?.bountyMax ?? 5000}
                      value={bountyAddInput}
                      onChange={(e) => setBountyAddInput(e.target.value)}
                      className="cr-eco-bounty-input"
                      placeholder={ecoCopy.tipCustomPlaceholder}
                      aria-label={ecoCopy.bountyAddPrompt}
                    />
                    <button
                      type="button"
                      className="cr-eco-rail-btn is-accent is-inline"
                      disabled={ecoBusy === 'bounty_add'}
                      onClick={() => {
                        const addNum = Math.round(Number(bountyAddInput))
                        if (!addNum || addNum <= 0) {
                          toast.error(railCopy.bountyInvalidAmount)
                          return
                        }
                        setEcoBusy('bounty_add')
                        void addThreadBountyApi(thread.id, addNum)
                          .then((res) => {
                            setData((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    thread: {
                                      ...prev.thread,
                                      bountyAmount: res.bountyAmount,
                                      bountyStatus: 'open',
                                    },
                                  }
                                : prev,
                            )
                            setBountyAddOpen(false)
                            emitEconomyToast(ecoCopy.bountyAddSuccess(res.bountyAmount, ecoSym), 'accent')
                            void refreshSession()
                          })
                          .catch((err: unknown) => {
                            toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'failed'))
                          })
                          .finally(() => setEcoBusy(''))
                      }}
                    >
                      {ecoBusy === 'bounty_add' ? ecoCopy.saving : ecoCopy.confirm}
                    </button>
                    <button
                      type="button"
                      className="cr-eco-rail-icon-btn"
                      onClick={() => setBountyAddOpen(false)}
                      aria-label={ecoCopy.cancel}
                      title={ecoCopy.cancel}
                    >
                      <CloseIcon size={12} />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}

        {canUseThreadProps && (
          <>
            <div className="cr-eco-rail-block">
              <div className="cr-eco-rail-prop-head">
                <span className="cr-eco-rail-prop-name">
                  <BumpUpIcon size={13} />
                  <span>{railCopy.bumpTitle}</span>
                </span>
                <span className={`cr-eco-rail-tag${bumpVoucherCount > 0 ? ' is-accent' : ''}`}>
                  {bumpVoucherCount > 0
                    ? railCopy.bumpVoucherBadge(bumpVoucherCount)
                    : `−${bumpEffCost} ${ecoSym}`}
                </span>
              </div>
              <p className="cr-eco-rail-desc">
                {canUseBumpReset
                  ? utilCopy.bumpCooldownResetDesc
                  : bumpVoucherCount > 0
                    ? railCopy.bumpVoucherDesc
                    : railCopy.bumpDirectDesc}
              </p>
              <button
                type="button"
                className="cr-eco-rail-btn"
                disabled={ecoBusy === 'bump'}
                onClick={() => {
                  setEcoBusy('bump')
                  void bumpThreadApi(thread.id, true, { bypassCooldown: canUseBumpReset })
                    .then((res) => {
                      emitEconomyToast(
                        res.usedCooldownReset ? utilCopy.bumpCooldownResetToast : ecoCopy.bumpSuccess,
                        'accent',
                      )
                      void refreshSession()
                      void load()
                    })
                    .catch((err: unknown) => {
                      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'failed'))
                    })
                    .finally(() => setEcoBusy(''))
                }}
              >
                {canUseBumpReset ? <RefreshIcon size={13} /> : <BumpUpIcon size={13} />}
                <span>
                  {ecoBusy === 'bump'
                    ? ecoCopy.saving
                    : canUseBumpReset
                      ? utilCopy.bumpCooldownResetBtn(bumpResetCount)
                      : bumpVoucherCount > 0
                        ? ecoCopy.useBumpVoucherBtn(bumpVoucherCount)
                        : ecoCopy.bumpBtn(bumpEffCost, ecoSym)}
                </span>
              </button>
            </div>

            <div className="cr-eco-rail-block">
              <div className="cr-eco-rail-prop-head">
                <span className="cr-eco-rail-prop-name">
                  <SparkHighlightIcon size={13} />
                  <span>{railCopy.highlightTitle(highlightHours)}</span>
                </span>
                <span
                  className={`cr-eco-rail-tag${thread.isHighlighted || highlightVoucherCount > 0 ? ' is-accent' : ''}`}
                >
                  {thread.isHighlighted
                    ? railCopy.highlightActiveTag
                    : highlightVoucherCount > 0
                      ? railCopy.highlightVoucherBadge(highlightVoucherCount)
                      : `−${highlightEffCost} ${ecoSym}`}
                </span>
              </div>
              <p className="cr-eco-rail-desc">
                {highlightVoucherCount > 0
                  ? railCopy.highlightVoucherDesc
                  : railCopy.highlightDirectDesc(highlightHours)}
              </p>
              {ownedHighlightCards.length > 1 && (
                <div className="cr-eco-hl-picker" role="radiogroup" aria-label={cosUi.highlightPickerTitle}>
                  {ownedHighlightCards.map((card) => (
                    <button
                      key={card.key}
                      type="button"
                      role="radio"
                      aria-checked={activeHighlightCardKey === card.key}
                      className={`cr-eco-hl-chip is-hl-${card.tone}${activeHighlightCardKey === card.key ? ' is-active' : ''}`}
                      onClick={() => setSelectedHighlightCard(card.key)}
                    >
                      <span>{card.label}</span>
                      <span className="eco-num">×{card.qty}</span>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="cr-eco-rail-btn"
                disabled={ecoBusy === 'highlight'}
                onClick={() => {
                  setEcoBusy('highlight')
                  void highlightThreadApi(
                    thread.id,
                    activeHighlightCardKey ? { useVoucher: true, cardKey: activeHighlightCardKey } : { useVoucher: true },
                  )
                    .then((res) => {
                      setData((prev) =>
                        prev
                          ? {
                              ...prev,
                              thread: {
                                ...prev.thread,
                                highlightedUntil: res.highlightedUntil,
                                isHighlighted: true,
                                highlightStyle: res.highlightStyle || prev.thread.highlightStyle || 'vermilion',
                              },
                            }
                          : prev,
                      )
                      emitEconomyToast(ecoCopy.highlightSuccess, 'accent')
                      void refreshSession()
                    })
                    .catch((err: unknown) => {
                      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'failed'))
                    })
                    .finally(() => setEcoBusy(''))
                }}
              >
                <SparkHighlightIcon size={13} />
                <span>
                  {ecoBusy === 'highlight'
                    ? ecoCopy.saving
                    : highlightVoucherCount > 0
                      ? ecoCopy.useHighlightVoucherBtn(highlightVoucherCount)
                      : ecoCopy.highlightBtn(highlightEffCost, highlightHours, ecoSym)}
                </span>
              </button>
            </div>

            <Link to="/shanshi" className="cr-eco-rail-market-link">
              <MarketStoreIcon size={12} />
              <span>{railCopy.marketShortcut}</span>
              <ArrowUpRightIcon size={11} />
            </Link>
          </>
        )}
      </section>
    ) : null

  const asidePanel = (
    <>
      <section className="cr-side-box">
        <h2 className="cr-side-title">/F/{circle.slug.toUpperCase()}</h2>
        <div className="cr-card-top" style={{ marginBottom: 12 }}>
          {circle.avatarUrl ? (
            <img src={circle.avatarUrl} alt={circle.name} className="cr-avatar is-sm" />
          ) : (
            <div className="cr-avatar is-sm">{circle.name.slice(0, 1).toUpperCase()}</div>
          )}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="cr-card-name">{circle.name}</div>
            <div className="cr-card-slug">
              {dict.directory.memberCount(circle.memberCount)} · {dict.directory.threadCount(circle.threadCount)}
            </div>
          </div>
        </div>
        {circle.tagline && (
          <p className="cr-tagline" style={{ fontSize: 12.5, marginBottom: 12 }}>
            {circle.tagline}
          </p>
        )}
        <Link to={`/f/${encodeURIComponent(circle.slug)}`} className="auth-btn" style={{ width: '100%' }}>
          <ArrowLeftIcon size={12} /> <span>{circle.name}</span>
        </Link>
      </section>

      <section className="cr-side-box">
        <h2 className="cr-side-title">{t.kinds[thread.kind]}</h2>
        <div className="cr-stage-metrics" style={{ width: '100%', marginBottom: 12 }}>
          <div className="cr-stage-metric" style={{ flex: 1 }}>
            <span>{t.replyAction}</span>
            <strong className="is-accent">{thread.replyCount}</strong>
          </div>
          <div className="cr-stage-metric" style={{ flex: 1 }}>
            <span>{t.viewsCount(thread.viewCount).replace(/\d+\s*/g, '').trim() || 'VIEWS'}</span>
            <strong>{thread.viewCount}</strong>
          </div>
        </div>
        {canReply && (
          <a href="#reply-composer" className="auth-btn is-primary" style={{ width: '100%' }}>
            <span>{compT.submitReply}</span> <ArrowDownIcon size={12} />
          </a>
        )}
      </section>

      <ThreadTimelineScrubber
        currentFloor={activeFloorNum}
        maxFloor={Math.max(1, thread.lastFloorNum || 1)}
        floorAnchors={data.floorAnchors || []}
        threadCreatedAt={thread.createdAt}
        canReply={canReply}
        language={language}
        onJumpFloor={handleJumpFloor}
        onFocusComposer={scrollToRepliesOrComposer}
      />

      {shanshiRailCard}

      {(aiSummary || aiSummaryEligible) && (
        <section className="fm-ai-summary-card" aria-label={getRealtimeAiCopy(language).aiSummaryTitle}>
          <div className="fm-ai-summary-head">
            <span className="fm-ai-summary-title">
              <AiAssistantIcon size={13} />
              <span>{getRealtimeAiCopy(language).aiSummaryTitle}</span>
            </span>
            {aiSummary && aiSummary.replyCountSnapshot < thread.replyCount && user && (
              <button
                type="button"
                className="auth-btn fm-ai-summary-btn"
                disabled={aiSummaryBusy}
                onClick={() => void handleGenerateAiSummary(true)}
              >
                {aiSummaryBusy ? getRealtimeAiCopy(language).aiSummaryGenerating : getRealtimeAiCopy(language).aiSummaryRefresh}
              </button>
            )}
          </div>
          {aiSummary ? (
            <>
              <div
                className="fm-ai-summary-body md-prose"
                dangerouslySetInnerHTML={{ __html: aiSummary.summaryHtml }}
              />
              <div className="fm-ai-summary-meta">
                <span>{getRealtimeAiCopy(language).aiSummaryCachedAt(aiSummary.replyCountSnapshot)}</span>
                {aiSummary.model && <code>{aiSummary.model}</code>}
              </div>
            </>
          ) : (
            <>
              <p className="fm-ai-summary-body" style={{ margin: 0 }}>
                {getRealtimeAiCopy(language).aiSummaryEmpty}
              </p>
              <button
                type="button"
                className="auth-btn is-primary fm-ai-summary-btn"
                disabled={aiSummaryBusy}
                onClick={() => void handleGenerateAiSummary(false)}
              >
                {aiSummaryBusy
                  ? getRealtimeAiCopy(language).aiSummaryGenerating
                  : getRealtimeAiCopy(language).aiSummaryBtn}
              </button>
            </>
          )}
        </section>
      )}

      {toc.length >= 2 && (
        <nav className="cr-side-box" aria-label={st.tocTitle}>
          <h2 className="cr-side-title">{st.tocTitle}</h2>
          <ul className="cr-toc-list">
            {toc.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`cr-toc-link lvl-${item.level}${activeHeading === item.id ? ' is-active' : ''}`}
                  onClick={() => {
                    const target = document.getElementById(item.id)
                    if (target) {
                      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      setActiveHeading(item.id)
                    }
                  }}
                >
                  {item.text}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  )

  return (
    <>
      <CircleWorkspaceShell
        language={language}
        activeNav="circle"
        activeSlug={circle.slug}
        aside={asidePanel}
        hideMobileRail
        hideAsideOnMobile
      >
        <div ref={threadStageRef} className="fm-thread-stage">
          <FloorQuotePopover
            containerRef={threadStageRef}
            enabled={Boolean(canReply && !thread.locked)}
            language={language}
            onQuote={handleInsertQuote}
          />
        <header className={`cr-thread-dock${dockScrolled ? ' is-scrolled' : ''}`}>
          <div className="cr-thread-dock-inner">
            <nav className="cr-dock-trail" aria-label={fT.forumTitle}>
              <Link
                to="/forum"
                className="cr-dock-back"
                title={fT.forumTitle}
                aria-label={fT.forumTitle}
              >
                <ArrowLeftIcon size={12} />
                <span className="cr-dock-back-label">{fT.forumTitle}</span>
              </Link>
              <span className="cr-dock-slash" aria-hidden="true">/</span>
              <Link
                to={`/f/${encodeURIComponent(circle.slug)}`}
                className="cr-dock-circle"
                title={circle.name}
              >
                <span className="cr-dock-circle-name">{circle.name}</span>
              </Link>
            </nav>

            <div className={`cr-dock-title${dockScrolled ? ' is-visible' : ''}`} title={thread.title}>
              {thread.title}
            </div>

            <div className="cr-dock-actions">
              <button
                type="button"
                className="cr-dock-btn"
                onClick={scrollToRepliesOrComposer}
                title={canReply ? compT.submitReply : t.replyCount(thread.replyCount)}
                aria-label={canReply ? compT.submitReply : t.replyCount(thread.replyCount)}
              >
                <CommentIcon size={12} />
                <span className="cr-dock-btn-label">{t.replyAction}</span>
                <span className="cr-dock-count">{thread.replyCount}</span>
              </button>
              <div
                className={`cr-dock-top-slot${dockScrolled ? ' is-open' : ''}`}
                aria-hidden={!dockScrolled}
              >
                <div className="cr-dock-top-slot-inner">
                  <button
                    type="button"
                    className="cr-dock-btn cr-dock-top-btn"
                    onClick={(e) => {
                      e.currentTarget.blur()
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                    title={readingCopy.backToTop}
                    aria-label={readingCopy.backToTop}
                    tabIndex={dockScrolled ? 0 : -1}
                  >
                    <ArrowUpIcon size={12} />
                    <span className="cr-dock-btn-label">{readingCopy.backToTop}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
          <span
            className="cr-dock-progress"
            aria-hidden="true"
            style={{ transform: `scaleX(${readProgress.toFixed(4)})` }}
          />
        </header>

        <article
          id="floor-1"
          data-floor={1}
          className={[
            'cr-thread-card',
            thread.isHighlighted ? 'eco-thread-highlighted' : '',
            thread.isHighlighted ? getHighlightStyleClass(thread.highlightStyle) : '',
            getFloorStyleClass(thread.author?.floorStyle),
            highlightedFloorNum === 1 ? 'fm-floor-flash' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {thread.isHighlighted && (
            <span
              className={`eco-corner-stamp is-detail${getHighlightStyleClass(thread.highlightStyle) ? ` ${getHighlightStyleClass(thread.highlightStyle)}` : ''}`}
            >
              <SparkHighlightIcon size={10} />
              <span>{getHighlightStampLabel(thread.highlightStyle, language)}</span>
            </span>
          )}
          <div className="cr-floor-bar">
            <div className="cr-badges">
              <button
                type="button"
                className="cr-floor-num is-op fm-floor-copy-btn"
                title={fT.copyFloorLink}
                onClick={() => void handleCopyFloorLink(1)}
              >
                <span>{getCirclesUiExtras(language).opBadge}</span>
              </button>
              {thread.globalPinned && (
                <span className="cr-badge is-global-pin">
                  <GlobalPinIcon size={10} />
                  <span>{fT.badgeGlobalPin}</span>
                </span>
              )}
              {thread.pinned && <span className="cr-badge is-accent">{t.pinned}</span>}
              {(thread.isEssence || thread.featured) && (
                <span className="cr-badge is-essence">
                  <EssenceGemIcon size={10} />
                  <span>{fT.badgeEssence}</span>
                </span>
              )}
              <span className="cr-badge">{t.kinds[thread.kind]}</span>
              {Number(thread.bountyAmount || 0) > 0 && (
                <span
                  className={`eco-bounty-badge${thread.bountyStatus === 'awarded' ? ' is-awarded' : ''}`}
                  data-sw-tip={ecoCopy.bountyBadge(
                    Number(thread.bountyAmount),
                    ecoSym,
                    thread.bountyStatus === 'awarded',
                  )}
                  data-sw-tip-code="BOUNTY"
                  data-sw-tip-sub={getBountyTooltipSub(language, thread.bountyStatus === 'awarded')}
                  data-sw-tip-tone={thread.bountyStatus === 'awarded' ? 'stone' : 'vermilion'}
                  data-sw-tip-tap="1"
                >
                  <BountyIcon size={11} />
                  <span>
                    {ecoCopy.bountyBadge(
                      Number(thread.bountyAmount),
                      ecoSym,
                      thread.bountyStatus === 'awarded',
                    )}
                  </span>
                </span>
              )}
              {thread.acceptedReplyId && (
                <span className="cr-badge is-ok">
                  <SwissCheckIcon size={11} />
                  <span>{t.acceptedAnswer}</span>
                </span>
              )}
              {thread.locked && <span className="cr-badge">{t.locked}</span>}
            </div>
            <time className="cr-floor-time" dateTime={thread.createdAt}>
              {new Date(thread.createdAt).toLocaleString(locale)}
            </time>
          </div>

          <h1 ref={titleRef} className="cr-title" style={{ marginBottom: thread.tags?.length ? 8 : 12 }}>
            {thread.title}
          </h1>
          {thread.tags && thread.tags.length > 0 && (
            <div className="fm-thread-tags-row">
              {thread.tags.map((tg) => (
                <Link
                  key={tg}
                  to={`/forum/tag/${encodeURIComponent(tg.toLowerCase())}`}
                  className="fm-tag-chip"
                >
                  #{tg}
                </Link>
              ))}
            </div>
          )}
          <div className="cr-author-row">
            <UserCardTrigger
              context="circle"
              language={language}
              user={{
                kind: thread.author.kind === 'staff' ? 'author' : 'member',
                handle: thread.author.username,
                uid: thread.author.uid ?? null,
                isVanityUid: thread.author.isVanityUid,
                uidLabel: thread.author.uidLabel,
                displayName: thread.author.displayName,
                avatarUrl: thread.author.avatarUrl,
                avatarFrame: thread.author.avatarFrame,
                nameStyle: thread.author.nameStyle,
                cardTheme: thread.author.cardTheme,
                sealStyle: thread.author.sealStyle,
                seed: thread.author.id || thread.author.username,
                role: thread.author.role,
              }}
            >
              <Link to={thread.author.profileUrl} className="cr-author-row" style={{ textDecoration: 'none' }}>
                <FramedAvatar frame={thread.author.avatarFrame}>
                  <GuestbookAvatar
                    seed={thread.author.id || thread.author.username}
                    avatarUrl={thread.author.avatarUrl}
                    size={36}
                  />
                </FramedAvatar>
                <span style={{ fontWeight: 700, color: 'var(--ink)' }}>
                  <StyledUserName name={thread.author.displayName} nameStyle={thread.author.nameStyle} />
                </span>
              </Link>
            </UserCardTrigger>
            <div className="cr-thread-meta">
              <CircleAuthorBadges author={thread.author} language={language} />
              <span className="cr-meta-views">{t.viewsCount(thread.viewCount)}</span>
              <span>{t.replyCount(thread.replyCount)}</span>
            </div>
          </div>

          {resumeSnap !== null && (
            <div className="cr-resume-bar" role="region" aria-label={ex.resumeAriaLabel}>
              <span className="cr-resume-text">
                {resumeSnap.replyFloor && resumeSnap.replyFloor >= 2
                  ? ex.resumeTextFloor(Math.round(resumeSnap.ratio * 100), resumeSnap.replyFloor)
                  : ex.resumeText(Math.round(resumeSnap.ratio * 100))}
              </span>
              <div className="cr-resume-actions">
                <button type="button" className="cr-resume-btn is-primary" onClick={handleResumeReading}>
                  <span>{ex.resumeContinue}</span>
                  <ArrowRightIcon size={11} />
                </button>
                <button
                  type="button"
                  className="cr-resume-btn is-icon"
                  aria-label={ex.resumeDismissAria}
                  title={ex.resumeDismissAria}
                  onClick={handleDismissResume}
                >
                  <CloseIcon size={11} />
                </button>
              </div>
            </div>
          )}

          {thread.kind === 'poll' && thread.poll && (
            <ThreadPollCard
              threadId={thread.id}
              poll={thread.poll}
              locked={thread.locked}
              signedIn={Boolean(user)}
              canInteract={Boolean(data.canInteract ?? canReply)}
              language={language}
              onSignIn={() => openAuthModal('login')}
              onChange={(nextPoll) =>
                setData((prev) =>
                  prev ? { ...prev, thread: { ...prev.thread, poll: nextPoll } } : prev,
                )
              }
            />
          )}

          {thread.kind === 'resource' && thread.resource && (
            <ThreadResourceCard resource={thread.resource} language={language} />
          )}

          {thread.kind === 'event' && thread.event && (
            <ThreadEventCard
              threadId={thread.id}
              event={thread.event}
              locked={thread.locked}
              signedIn={Boolean(user)}
              canInteract={Boolean(data.canInteract ?? canReply)}
              language={language}
              onSignIn={() => openAuthModal('login')}
              onChange={(nextEvent) =>
                setData((prev) =>
                  prev ? { ...prev, thread: { ...prev.thread, event: nextEvent } } : prev,
                )
              }
            />
          )}

          {thread.kind === 'debate' && thread.debate && (
            <ThreadDebateCard
              threadId={thread.id}
              debate={thread.debate}
              locked={thread.locked}
              signedIn={Boolean(user)}
              canInteract={Boolean(data.canInteract ?? canReply)}
              language={language}
              onSignIn={() => openAuthModal('login')}
              onChange={(nextDebate) =>
                setData((prev) => {
                  if (!prev) return prev
                  const myId = user?.id
                  const patchAuthor = (r: CircleReplyItem): CircleReplyItem => ({
                    ...r,
                    author:
                      r.author && myId && r.author.id === myId
                        ? { ...r.author, debateStance: nextDebate.myStance }
                        : r.author,
                    children: r.children ? r.children.map(patchAuthor) : r.children,
                  })
                  return {
                    ...prev,
                    thread: { ...prev.thread, debate: nextDebate },
                    replies: prev.replies.map(patchAuthor),
                  }
                })
              }
            />
          )}

          {thread.contentHtml.trim() && (
            <div
              ref={proseRef}
              className="md-prose cr-thread-body"
              data-quote-floor={1}
              data-quote-author={thread.author.displayName}
              data-quote-username={thread.author.username}
              dangerouslySetInnerHTML={{ __html: hydrateSwissEmojisInHtml(thread.contentHtml, language) }}
            />
          )}

          {thread.hasLockedContent && Number(thread.unlockPrice || 0) > 0 && (
            <div className="eco-locked-block">
              <div className="eco-locked-head">
                <span className="eco-locked-title">
                  <VaultLockIcon size={14} />
                  <span>{ecoCopy.unlockGateTitle}</span>
                </span>
                {thread.isUnlocked ? (
                  <span className="eco-unlock-badge">
                    <ShanshiCoinIcon size={11} />
                    <span>{ecoCopy.unlockUnlockedBadge(Number(thread.unlockCount || 0))}</span>
                  </span>
                ) : (
                  <span className="eco-unlock-badge">
                    <ShanshiCoinIcon size={11} />
                    <span>
                      {thread.unlockPrice} {ecoSym}
                    </span>
                  </span>
                )}
              </div>
              {thread.isUnlocked && thread.lockedContentHtml ? (
                <div
                  className="md-prose eco-locked-content"
                  dangerouslySetInnerHTML={{ __html: hydrateSwissEmojisInHtml(thread.lockedContentHtml, language) }}
                />
              ) : (
                <div className="eco-locked-gate">
                  <span className="eco-muted-line" style={{ margin: 0 }}>
                    {ecoCopy.unlockGateDesc(
                      Number(thread.unlockPrice),
                      ecoSym,
                      Number(thread.unlockCount || 0),
                    )}
                  </span>
                  <button
                    type="button"
                    className="eco-btn eco-btn-sm eco-btn-accent"
                    disabled={ecoBusy === 'unlock'}
                    onClick={() => {
                      if (!user) {
                        openAuthModal('login')
                        return
                      }
                      setEcoBusy('unlock')
                      void unlockThreadResourceApi(thread.id)
                        .then((res) => {
                          setData((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  thread: {
                                    ...prev.thread,
                                    isUnlocked: true,
                                    lockedContentHtml: res.lockedContentHtml,
                                    unlockCount:
                                      Number(prev.thread.unlockCount || 0) + (res.alreadyUnlocked ? 0 : 1),
                                  },
                                }
                              : prev,
                          )
                          emitEconomyToast(ecoCopy.unlockSuccess, 'accent')
                        })
                        .catch((err: unknown) => {
                          toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'failed'))
                        })
                        .finally(() => setEcoBusy(''))
                    }}
                  >
                    <ShanshiCoinIcon size={12} />
                    <span>
                      {ecoBusy === 'unlock'
                        ? ecoCopy.saving
                        : ecoCopy.unlockBtn(Number(thread.unlockPrice), ecoSym)}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {thread.images.length > 0 && (
            <div className="cr-img-grid">
              {thread.images.map((img, idx) => (
                <img
                  key={img.url}
                  src={img.url}
                  alt={img.alt || thread.title}
                  className="cr-img-thumb"
                  onClick={() =>
                    setLightbox({
                      items: thread.images.map((i) => ({ src: i.url, alt: i.alt || thread.title })),
                      index: idx,
                    })
                  }
                />
              ))}
            </div>
          )}

          <div className="cr-reactions">
            <div className="cr-reactions-group">
              {REACTION_KINDS.map((kind) => {
                const active = thread.myReactions.includes(kind)
                return (
                  <button
                    key={kind}
                    type="button"
                    className={`cr-react-btn${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => void handleReactThread(kind)}
                  >
                    <ReactionIcon kind={kind} active={active} size={14} />
                    <span>{t.reactions[kind]}</span>
                    <span className="cr-react-num">{thread.reactions[kind] || 0}</span>
                  </button>
                )
              })}
            </div>

            <div className="cr-footer-actions">
              {ecoCfg?.enabled !== false && ecoCfg?.sinks?.tipEnabled !== false && (!user || thread.author.id !== user.id) && (
                <button
                  type="button"
                  className={`cr-tool-chip${(thread.tipSummary?.totalAmount ?? 0) > 0 ? ' is-accent' : ''}`}
                  onClick={() =>
                    setTipTarget({
                      targetType: 'thread',
                      targetId: thread.id,
                      targetTitle: thread.title,
                    })
                  }
                >
                  <ShanshiCoinIcon size={13} />
                  <span>
                    {(thread.tipSummary?.totalAmount ?? 0) > 0
                      ? `${ecoCopy.tipBtn} · ${thread.tipSummary!.totalAmount} ${ecoSym}`
                      : ecoCopy.tipBtn}
                  </span>
                </button>
              )}
              <button
                type="button"
                className={`cr-tool-chip${thread.bookmarked ? ' is-accent' : ''}`}
                disabled={bookmarkBusy}
                aria-pressed={Boolean(thread.bookmarked)}
                onClick={() => void handleToggleBookmark()}
              >
                <BookmarkFlagIcon size={13} filled={Boolean(thread.bookmarked)} />
                <span>{thread.bookmarked ? fT.bookmarkSaved : fT.bookmarkAdd}</span>
                {(thread.bookmarkCount ?? 0) > 0 && <span className="cr-react-num">{thread.bookmarkCount}</span>}
              </button>
              <button
                type="button"
                className={`cr-tool-chip${thread.watching ? ' is-accent' : ''}`}
                disabled={watchBusy}
                aria-pressed={Boolean(thread.watching)}
                onClick={() => void handleToggleWatch()}
              >
                <BellWatchIcon size={13} filled={Boolean(thread.watching)} />
                <span>{thread.watching ? fT.watchingThread : fT.watchThread}</span>
              </button>
              {canEdit && (
                <Link
                  to={`/t/${encodeURIComponent(thread.id)}/edit`}
                  className="cr-tool-chip"
                >
                  <span>{t.editAction}</span>
                </Link>
              )}
              <button
                type="button"
                className="cr-tool-chip"
                onClick={() => setCiteOpen(true)}
                title={up.cite.button}
              >
                <QuoteCiteIcon size={13} />
                <span>{up.cite.button}</span>
              </button>
              <SwissActionMenu
                compact
                ariaLabel={t.editAction}
                items={([
                  {
                    key: 'copy-md',
                    label: st.copyMarkdown,
                    onSelect: () => void handleCopyMarkdown(),
                  },
                  {
                    key: 'print',
                    label: st.printThread,
                    onSelect: () => window.print(),
                  },
                  ...(canModerate
                    ? [
                        {
                          key: 'essence',
                          label: thread.isEssence || thread.featured ? fT.unessenceAction : fT.essenceAction,
                          dividerBefore: true,
                          onSelect: () =>
                            void handleModAction(thread.isEssence || thread.featured ? 'unessence' : 'essence'),
                        },
                        ...(isSiteMod
                          ? [
                              {
                                key: 'global-pin',
                                label: thread.globalPinned ? fT.globalUnpinAction : fT.globalPinAction,
                                onSelect: () =>
                                  void handleModAction(thread.globalPinned ? 'global_unpin' : 'global_pin'),
                              },
                            ]
                          : []),
                        {
                          key: 'pin',
                          label: thread.pinned ? t.unpinAction : t.pinAction,
                          onSelect: () => void handleModAction(thread.pinned ? 'unpin' : 'pin'),
                        },
                        {
                          key: 'lock',
                          label: thread.locked ? t.unlockAction : t.lockAction,
                          onSelect: () => void handleModAction(thread.locked ? 'unlock' : 'lock'),
                        },
                        {
                          key: 'hide',
                          label: t.hideAction,
                          onSelect: () => void handleModAction('hide'),
                        },
                        ...(isSiteMod
                          ? [
                              {
                                key: 'move',
                                label: t.moveAction,
                                onSelect: () => void handleModAction('move'),
                              },
                            ]
                          : []),
                      ]
                    : []),
                  ...(user
                    ? [
                        {
                          key: 'report',
                          label: t.reportAction,
                          dividerBefore: true,
                          onSelect: () => setReportTarget({ type: 'thread', id: thread.id }),
                        },
                      ]
                    : []),
                  ...(canEdit || canModerate
                    ? [
                        {
                          key: 'delete',
                          label: t.deleteAction,
                          danger: true,
                          dividerBefore: true,
                          onSelect: () => void handleDeleteThread(),
                        },
                      ]
                    : []),
                ] as SwissActionMenuItem[])}
              />
            </div>
          </div>
        </article>

        {shanshiRailCard && (
          <div className="cr-mobile-eco-dock">{shanshiRailCard}</div>
        )}

        {/* Forum Floor Control Bar (Sort + OP Only + Elevator Jump) */}
        <div className="fm-floor-toolbar">
          <div className="fm-floor-toolbar-left">
            <span className="fm-floor-total">
              <CommentIcon size={13} />
              <span>{t.replyCount(thread.replyCount)}</span>
            </span>
            <div className="fm-seg-group is-sm" role="tablist">
              {(
                [
                  ['asc', fT.floorSortAsc],
                  ['desc', fT.floorSortDesc],
                  ['top', fT.floorSortTop],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  role="tab"
                  aria-selected={replySort === val}
                  className={`fm-seg-btn${replySort === val ? ' is-active' : ''}`}
                  onClick={() => {
                    setReplySort(val)
                    setReplyPage(1)
                    void load(undefined, { sort: val, page: 1 })
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`fm-op-filter-btn${onlyAuthor ? ' is-active' : ''}`}
              aria-pressed={onlyAuthor}
              onClick={() => {
                const next = !onlyAuthor
                setOnlyAuthor(next)
                setReplyPage(1)
                void load(undefined, { onlyAuthor: next, page: 1 })
              }}
            >
              {fT.onlyAuthor}
            </button>
          </div>

          <form className="fm-elevator-form" onSubmit={handleElevatorSubmit}>
            <input
              type="number"
              min={1}
              max={Math.max(1, thread.lastFloorNum || 1)}
              className="fm-elev-input"
              value={elevatorInput}
              onChange={(e) => setElevatorInput(e.target.value)}
              placeholder={fT.elevatorPlaceholder}
              aria-label={fT.elevatorPlaceholder}
            />
            <button type="submit" className="auth-btn fm-elev-go">
              {fT.elevatorGo}
            </button>
          </form>
        </div>

        {/* Replies Stream (2-level flattened with permanent #floor_num) */}
        <section id="thread-replies" ref={repliesTopRef} className="cr-reply-list" aria-label="Replies">
          {pendingNewReplies > 0 && (
            <div className="fm-live-reply-banner" role="status" aria-live="polite">
              <span className="fm-live-reply-dot" aria-hidden="true" />
              <span className="fm-live-reply-text">
                {getRealtimeAiCopy(language).newRepliesBanner(pendingNewReplies)}
              </span>
              <button
                type="button"
                className="auth-btn fm-live-reply-btn"
                onClick={() => {
                  setPendingNewReplies(0)
                  void load()
                }}
              >
                {getRealtimeAiCopy(language).loadNewReplies}
              </button>
            </div>
          )}
          {(data.pendingAiInvocations || [])
            .filter((inv) => !dismissedAiIds[inv.id] && (inv.scene === 'circle_thread' || !inv.parentId))
            .map((inv) => (
              <AiThinkingCard
                key={inv.id}
                invocation={inv}
                language={language}
                variant="circle"
                symbol={ecoSym}
                streamText={aiStreamMap[inv.id]}
                onDismiss={handleDismissAiCard}
              />
            ))}
          {replies.length === 0 &&
          (data.pendingAiInvocations || []).filter(
            (inv) => !dismissedAiIds[inv.id] && (inv.scene === 'circle_thread' || !inv.parentId),
          ).length === 0 ? (
            <div className="acc-panel">
              <div className="auth-hint">{t.noReplies}</div>
            </div>
          ) : (
            replies.map((reply, floorIdx) => {
              const floorNum = reply.floorNum && reply.floorNum > 0 ? reply.floorNum : floorIdx + 2
              const showUnreadDivider = Boolean(unreadDividerFloor && floorNum === unreadDividerFloor)
              const isAiReply = Boolean(reply.author?.isAi || reply.author?.role === 'ai')
              const floorPendingAi = (data.pendingAiInvocations || []).filter(
                (inv) => !dismissedAiIds[inv.id] && inv.scene === 'circle_reply' && inv.parentId === reply.id,
              )
              const isAccepted = thread.acceptedReplyId === reply.id
              const isDeleted = reply.status === 'deleted'
              const canDelReply = Boolean(
                !isDeleted && user && (canModerate || reply.author?.id === user.id),
              )
              const canEditReply = Boolean(
                !isDeleted && !isAiReply && user && (canModerate || (reply.author?.id === user.id && !thread.locked)),
              )
              const replyMenuItems: SwissActionMenuItem[] = [
                {
                  key: 'copy-floor',
                  label: fT.copyFloorLink,
                  onSelect: () => void handleCopyFloorLink(floorNum),
                },
                ...(user
                  ? [
                      {
                        key: 'report',
                        label: t.reportAction,
                        onSelect: () => setReportTarget({ type: 'reply', id: reply.id }),
                      },
                    ]
                  : []),
                ...(canDelReply
                  ? [
                      {
                        key: 'delete',
                        label: t.deleteAction,
                        danger: true,
                        dividerBefore: true,
                        onSelect: () => void handleDeleteReply(reply.id),
                      },
                    ]
                  : []),
              ]
              return (
                <div key={reply.id} className="fm-floor-unit">
                  {showUnreadDivider && (
                    <div className="fm-unread-divider" role="separator">
                      <span>{fT.unreadDivider}</span>
                    </div>
                  )}
                  <div
                    id={`floor-${floorNum}`}
                    data-reply-id={reply.id}
                    data-floor={floorNum}
                    className={[
                      'cr-reply-card',
                      isAccepted ? 'is-accepted' : '',
                      isDeleted ? 'is-deleted' : '',
                      isAiReply ? 'is-ai-reply' : '',
                      !isDeleted && !isAiReply ? getFloorStyleClass(reply.author?.floorStyle) : '',
                      highlightedFloorNum === floorNum ? 'fm-floor-flash' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                  {isDeleted ? (
                    <div>{t.deletedPlaceholder}</div>
                  ) : (
                    <>
                      <div className="cr-floor-bar" style={{ marginBottom: 10 }}>
                        <div className="cr-author-row">
                          {reply.author && isAiReply ? (
                            <UserCardTrigger
                              language={language}
                              context="circle"
                              user={{
                                kind: 'member',
                                handle: 'ai',
                                displayName: reply.author.displayName,
                                role: 'ai',
                                seed: 'system-ai-assistant',
                              }}
                            >
                              <Link
                                to="/u/ai"
                                className="cr-author-row"
                                style={{ textDecoration: 'none', color: 'inherit' }}
                              >
                                <AiAssistantAvatar size={30} />
                                <span style={{ fontWeight: 700, color: 'var(--ink)', fontSize: 13 }}>
                                  {reply.author.displayName}
                                </span>
                              </Link>
                            </UserCardTrigger>
                          ) : reply.author ? (
                            <UserCardTrigger
                              context="circle"
                              language={language}
                              user={{
                                kind: reply.author.kind === 'staff' ? 'author' : 'member',
                                handle: reply.author.username,
                                uid: reply.author.uid ?? null,
                                isVanityUid: reply.author.isVanityUid,
                                uidLabel: reply.author.uidLabel,
                                displayName: reply.author.displayName,
                                avatarUrl: reply.author.avatarUrl,
                                avatarFrame: reply.author.avatarFrame,
                                nameStyle: reply.author.nameStyle,
                                cardTheme: reply.author.cardTheme,
                                sealStyle: reply.author.sealStyle,
                                seed: reply.author.id || reply.author.username,
                                role: reply.author.role,
                              }}
                            >
                              <Link
                                to={reply.author.profileUrl}
                                className="cr-author-row"
                                style={{ textDecoration: 'none' }}
                              >
                                <FramedAvatar frame={reply.author.avatarFrame}>
                                  <GuestbookAvatar
                                    seed={reply.author.id || reply.author.username}
                                    avatarUrl={reply.author.avatarUrl}
                                    size={30}
                                  />
                                </FramedAvatar>
                                <span style={{ fontWeight: 700, color: 'var(--ink)', fontSize: 13 }}>
                                  <StyledUserName name={reply.author.displayName} nameStyle={reply.author.nameStyle} />
                                </span>
                              </Link>
                            </UserCardTrigger>
                          ) : null}
                          <div className="cr-thread-meta">
                            {reply.author && (
                              <CircleAuthorBadges
                                author={reply.author}
                                language={language}
                                isOp={Boolean(thread.author.id && reply.author.id === thread.author.id)}
                              />
                            )}
                            {isAiReply && reply.aiModel && (
                              <span className="ai-model-chip">{reply.aiModel}</span>
                            )}
                            {thread.kind === 'debate' && reply.author?.debateStance && (
                              <DebateStancePill side={reply.author.debateStance} language={language} />
                            )}
                            {isAccepted && (
                              <span className="cr-badge is-ok">
                                <SwissCheckIcon size={11} />
                                <span>{t.acceptedAnswer}</span>
                              </span>
                            )}
                            <span>{new Date(reply.createdAt).toLocaleString(locale)}</span>
                            {reply.editedAt && (
                              <span
                                className="fm-edited-tag"
                                title={new Date(reply.editedAt).toLocaleString(locale)}
                              >
                                {fT.replyEditedTag}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="cr-floor-num fm-floor-copy-btn"
                          title={fT.copyFloorLink}
                          onClick={() => void handleCopyFloorLink(floorNum)}
                        >
                          <LinkChainIcon size={10} />
                          <span>#{floorNum}</span>
                        </button>
                      </div>

                      {editingReplyId === reply.id ? (
                        <div className="fm-inline-edit-box">
                          <div className="cr-editor-box is-inline-edit">
                            <ReplyMarkdownToolbar
                              textareaRef={editReplyTextareaRef}
                              value={editingReplyBody}
                              onChange={setEditingReplyBody}
                              language={language}
                              compact
                              linkPopoverTriggerRef={editLinkPopRef}
                            />
                            <textarea
                              ref={editReplyTextareaRef}
                              className="fm-inline-edit-ta cr-editor-textarea"
                              rows={5}
                              value={editingReplyBody}
                              onChange={(e) => setEditingReplyBody(e.target.value)}
                              onKeyDown={(e) => {
                                handleReplyMarkdownShortcut(e, {
                                  value: editingReplyBody,
                                  language,
                                  onChange: setEditingReplyBody,
                                  onOpenLink: () => editLinkPopRef.current?.(),
                                  onSubmit: () => {
                                    if (!editingReplySaving && editingReplyBody.trim()) {
                                      void handleSaveReplyEdit(reply.id)
                                    }
                                  },
                                })
                              }}
                              maxLength={8000}
                            />
                          </div>
                          <div className="fm-inline-edit-actions">
                            <button
                              type="button"
                              className="auth-btn is-primary"
                              disabled={editingReplySaving || !editingReplyBody.trim()}
                              onClick={() => void handleSaveReplyEdit(reply.id)}
                            >
                              {editingReplySaving ? dict.composer.submitting : fT.saveEdit}
                            </button>
                            <button
                              type="button"
                              className="auth-btn"
                              disabled={editingReplySaving}
                              onClick={() => {
                                setEditingReplyId(null)
                                setEditingReplyBody('')
                              }}
                            >
                              {fT.cancelEdit}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className="md-prose md-prose-comment"
                          style={{ fontSize: 14 }}
                          data-quote-floor={floorNum}
                          data-quote-reply-id={reply.id}
                          data-quote-author={reply.author?.displayName || ''}
                          data-quote-username={reply.author?.username || ''}
                          dangerouslySetInnerHTML={{ __html: hydrateSwissEmojisInHtml(reply.bodyHtml, language) }}
                        />
                      )}

                      {reply.images.length > 0 && (
                        <div className="cr-img-grid">
                          {reply.images.map((img, idx) => (
                            <img
                              key={img.url}
                              src={img.url}
                              alt={img.alt || 'reply'}
                              className="cr-img-thumb"
                              onClick={() =>
                                setLightbox({
                                  items: reply.images.map((i) => ({ src: i.url, alt: i.alt || '' })),
                                  index: idx,
                                })
                              }
                            />
                          ))}
                        </div>
                      )}

                      <div className="cr-reply-footer">
                        <div className="cr-reactions-group">
                          {REACTION_KINDS.map((kind) => {
                            const active = reply.myReactions.includes(kind)
                            return (
                              <button
                                key={kind}
                                type="button"
                                className={`cr-react-btn${active ? ' is-active' : ''}`}
                                aria-pressed={active}
                                aria-label={t.reactions[kind]}
                                title={t.reactions[kind]}
                                onClick={() => void handleReactReply(reply.id, kind)}
                              >
                                <ReactionIcon kind={kind} active={active} size={13} />
                                <span className="cr-react-num">{reply.reactions[kind] || 0}</span>
                              </button>
                            )
                          })}
                        </div>
                        <div className="cr-footer-actions">
                          {ecoCfg?.enabled !== false &&
                            ecoCfg?.sinks?.tipEnabled !== false &&
                            reply.author &&
                            (!user || reply.author.id !== user.id) && (
                              <button
                                type="button"
                                className={`cr-tool-chip${(reply.tipSummary?.totalAmount ?? 0) > 0 ? ' is-accent' : ''}`}
                                onClick={() =>
                                  setTipTarget({
                                    targetType: 'reply',
                                    targetId: reply.id,
                                    targetTitle: `${reply.author?.displayName || ''} · ${thread.title}`,
                                  })
                                }
                              >
                                <ShanshiCoinIcon size={12} />
                                <span>
                                  {(reply.tipSummary?.totalAmount ?? 0) > 0
                                    ? `${reply.tipSummary!.totalAmount} ${ecoSym}`
                                    : ecoCopy.tipBtn}
                                </span>
                              </button>
                            )}
                          {canReply && reply.author && (
                            <button
                              type="button"
                              className="cr-tool-chip"
                              onClick={() =>
                                handleInsertQuote({
                                  floorNum,
                                  replyId: reply.id,
                                  authorName: reply.author?.displayName || '',
                                  authorUsername: reply.author?.username || '',
                                  excerpt: (reply.bodyMd || '').replace(/\s+/g, ' ').trim().slice(0, 140),
                                })
                              }
                            >
                              <QuoteMarksIcon size={12} />
                              <span>{fT.quoteFloor}</span>
                            </button>
                          )}
                          {canEditReply && (
                            <button
                              type="button"
                              className="cr-tool-chip"
                              onClick={() => {
                                setEditingReplyId(reply.id)
                                setEditingReplyBody(reply.bodyMd || '')
                              }}
                            >
                              <EditPencilIcon size={12} />
                              <span>{fT.editReply}</span>
                            </button>
                          )}
                          {canReply && reply.author && (
                            <button
                              type="button"
                              className="cr-tool-chip"
                              onClick={() => {
                                setReplyTarget({ id: reply.id, name: reply.author?.displayName || '' })
                                if (isAiReply && aiConfig?.scenes.circles && !replyBody.trim()) {
                                  setReplyBody('@ai ')
                                }
                                requestAnimationFrame(() => replyTextareaRef.current?.focus())
                              }}
                            >
                              <ReplyCornerIcon size={12} />
                              <span>{t.replyAction}</span>
                            </button>
                          )}
                          {canAccept && (
                            <button
                              type="button"
                              className={`cr-tool-chip is-success${isAccepted ? ' is-filled' : ''}`}
                              onClick={() => void handleAccept(isAccepted ? null : reply.id)}
                            >
                              <SwissCheckIcon size={12} />
                              <span>{isAccepted ? t.unmarkAccepted : t.markAccepted}</span>
                            </button>
                          )}
                          <SwissActionMenu compact items={replyMenuItems} ariaLabel={t.reportAction} />
                        </div>
                      </div>
                    </>
                  )}

                  {/* 2nd-level flattened child replies + live AI thinking placeholder */}
                  {((reply.children && reply.children.length > 0) || floorPendingAi.length > 0) && (
                    <div className="cr-reply-children">
                      {(reply.children || []).map((child) => {
                        const canDelChild = Boolean(
                          user && (canModerate || child.author?.id === user.id),
                        )
                        const childMenuItems: SwissActionMenuItem[] = [
                          ...(user
                            ? [
                                {
                                  key: 'report',
                                  label: t.reportAction,
                                  onSelect: () => setReportTarget({ type: 'reply', id: child.id }),
                                },
                              ]
                            : []),
                          ...(canDelChild
                            ? [
                                {
                                  key: 'delete',
                                  label: t.deleteAction,
                                  danger: true,
                                  dividerBefore: Boolean(user),
                                  onSelect: () => void handleDeleteReply(child.id),
                                },
                              ]
                            : []),
                        ]
                        const childIsAi = Boolean(child.author?.isAi || child.author?.role === 'ai')
                        return (
                          <div key={child.id} id={`reply-${child.id}`} className={`cr-child-reply${childIsAi ? ' is-ai-reply' : ''}`}>
                            <div className="cr-floor-bar" style={{ marginBottom: 6 }}>
                              <div className="cr-thread-meta">
                                {child.author && childIsAi ? (
                                  <>
                                    <UserCardTrigger
                                      language={language}
                                      context="circle"
                                      user={{
                                        kind: 'member',
                                        handle: 'ai',
                                        displayName: child.author.displayName,
                                        role: 'ai',
                                        seed: 'system-ai-assistant',
                                      }}
                                    >
                                      <Link
                                        to="/u/ai"
                                        className="cr-author-row"
                                        style={{ textDecoration: 'none', color: 'inherit', gap: 6 }}
                                      >
                                        <AiAssistantAvatar size={20} />
                                        <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{child.author.displayName}</span>
                                      </Link>
                                    </UserCardTrigger>
                                    <RoleBadge role="ai" language={language} compact />
                                    {child.aiModel && <span className="ai-model-chip">{child.aiModel}</span>}
                                  </>
                                ) : child.author ? (
                                  <>
                                    <UserCardTrigger
                                      context="circle"
                                      language={language}
                                      user={{
                                        kind: child.author.kind === 'staff' ? 'author' : 'member',
                                        handle: child.author.username,
                                        uid: child.author.uid ?? null,
                                        isVanityUid: child.author.isVanityUid,
                                        uidLabel: child.author.uidLabel,
                                        displayName: child.author.displayName,
                                        avatarUrl: child.author.avatarUrl,
                                        avatarFrame: child.author.avatarFrame,
                                        nameStyle: child.author.nameStyle,
                                        cardTheme: child.author.cardTheme,
                                        sealStyle: child.author.sealStyle,
                                        seed: child.author.id || child.author.username,
                                        role: child.author.role,
                                      }}
                                    >
                                      <Link to={child.author.profileUrl}>
                                        <StyledUserName name={child.author.displayName} nameStyle={child.author.nameStyle} />
                                      </Link>
                                    </UserCardTrigger>
                                    <CircleAuthorBadges
                                      author={child.author}
                                      language={language}
                                      isOp={Boolean(thread.author.id && child.author.id === thread.author.id)}
                                      compact
                                    />
                                    {thread.kind === 'debate' && child.author.debateStance && (
                                      <DebateStancePill side={child.author.debateStance} language={language} compact />
                                    )}
                                  </>
                                ) : null}
                                {child.replyToName && (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                    <ArrowRightIcon size={10} /> @{child.replyToName}
                                  </span>
                                )}
                                <span>{new Date(child.createdAt).toLocaleString(locale)}</span>
                              </div>
                              <div className="cr-footer-actions">
                                {canReply && child.author && (
                                  <button
                                    type="button"
                                    className="cr-tool-chip is-compact"
                                    onClick={() => {
                                      setReplyTarget({
                                        id: child.id,
                                        name: child.author?.displayName || '',
                                      })
                                      if (childIsAi && aiConfig?.scenes.circles && !replyBody.trim()) {
                                        setReplyBody('@ai ')
                                      }
                                      requestAnimationFrame(() => replyTextareaRef.current?.focus())
                                    }}
                                  >
                                    <ReplyCornerIcon size={11} />
                                    <span>{t.replyAction}</span>
                                  </button>
                                )}
                                <SwissActionMenu compact items={childMenuItems} ariaLabel={t.reportAction} />
                              </div>
                            </div>
                            <div
                              className="md-prose md-prose-comment"
                              style={{ fontSize: 13 }}
                              dangerouslySetInnerHTML={{ __html: hydrateSwissEmojisInHtml(child.bodyHtml, language) }}
                            />
                          </div>
                        )
                      })}
                      {floorPendingAi.map((inv) => (
                        <AiThinkingCard
                          key={inv.id}
                          invocation={inv}
                          language={language}
                          variant="circle"
                          symbol={ecoSym}
                          streamText={aiStreamMap[inv.id]}
                          onDismiss={handleDismissAiCard}
                        />
                      ))}
                      {reply.hasMoreChildren && (
                        <button
                          type="button"
                          className="auth-btn"
                          onClick={() =>
                            void handleLoadMoreChildren(reply.id, reply.children?.length || 0)
                          }
                        >
                          {t.showMoreReplies(
                            Math.max(1, (reply.childrenCount || 0) - (reply.children?.length || 0)),
                          )}
                        </button>
                      )}
                    </div>
                  )}
                  </div>
                </div>
              )
            })
          )}
          {data.totalReplies > REPLY_PAGE_SIZE && (
            <div className="fm-pagination-wrap">
              <SwissPagination
                page={replyPage}
                pageSize={REPLY_PAGE_SIZE}
                totalItems={data.totalReplies}
                language={language}
                scrollTargetRef={repliesTopRef}
                onPageChange={(nextP) => {
                  setReplyPage(nextP)
                  void load(undefined, { page: nextP })
                }}
              />
            </div>
          )}
        </section>

        {/* Bottom Reply Composer */}
        {thread.locked ? (
          <div className="auth-alert">{t.lockedNotice}</div>
        ) : !user ? (
          <div className="acc-panel">
            <div className="auth-actions" style={{ marginTop: 0 }}>
              <span>{t.signInToReply}</span>
              <button
                type="button"
                className="auth-btn is-primary"
                onClick={() => openAuthModal('login')}
              >
                {dict.nav.login}
              </button>
            </div>
          </div>
        ) : !canReply ? (
          circle.status !== 'active' ? (
            <div className="auth-alert">{dict.circle.archivedNotice}</div>
          ) : circle.membership?.status === 'muted' ? (
            <div className="auth-alert">
              {dict.circle.mutedBanner(
                circle.membership.mutedUntil
                  ? new Date(circle.membership.mutedUntil).toLocaleString(locale)
                  : '—',
              )}
            </div>
          ) : (
            <div className="acc-panel">
              <div className="auth-actions" style={{ marginTop: 0 }}>
                <span>{t.joinToReply}</span>
                <Link to={`/f/${encodeURIComponent(circle.slug)}`} className="auth-btn is-primary">
                  {dict.circle.join}
                </Link>
              </div>
            </div>
          )
        ) : (
          <form id="reply-composer" className="cr-composer" onSubmit={handlePostReply}>
            {replyTarget && (
              <div className="cr-composer-bar">
                <span className="cr-badge is-outline-accent">{t.replyingTo(replyTarget.name)}</span>
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={() => setReplyTarget(null)}
                >
                  {compT.cancel}
                </button>
              </div>
            )}
            <div className="cr-composer-bar">
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`cr-pill${replyTab === 'write' ? ' is-active' : ''}`}
                  onClick={() => setReplyTab('write')}
                >
                  {compT.writeTab}
                </button>
                <button
                  type="button"
                  className={`cr-pill${replyTab === 'preview' ? ' is-active' : ''}`}
                  onClick={() => setReplyTab('preview')}
                >
                  {compT.previewTab}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {aiConfig?.scenes.circles && (
                  <button
                    type="button"
                    className="cr-composer-btn ai-quick-btn"
                    title={
                      aiConfig.coinCost > 0
                        ? aiCopy.quickBtnTipPaid(aiConfig.displayName, aiConfig.coinCost, ecoSym)
                        : aiCopy.quickBtnTipFree(aiConfig.displayName)
                    }
                    onClick={() => {
                      const token = '@ai '
                      const ta = replyTextareaRef.current
                      if (ta && replyTab === 'write') {
                        const start = ta.selectionStart ?? replyBody.length
                        const end = ta.selectionEnd ?? replyBody.length
                        const next = replyBody.slice(0, start) + token + replyBody.slice(end)
                        setReplyBody(next)
                        requestAnimationFrame(() => {
                          ta.focus()
                          const pos = start + token.length
                          ta.setSelectionRange(pos, pos)
                        })
                      } else {
                        setReplyTab('write')
                        setReplyBody((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`)
                        requestAnimationFrame(() => replyTextareaRef.current?.focus())
                      }
                    }}
                  >
                    <AiAssistantIcon size={13} />
                    <span>{aiCopy.quickBtn}</span>
                  </button>
                )}
                <SwissEmojiPopover
                  language={language}
                  onSelect={(val) => {
                    const ta = replyTextareaRef.current
                    if (ta && replyTab === 'write') {
                      const start = ta.selectionStart ?? replyBody.length
                      const end = ta.selectionEnd ?? replyBody.length
                      const next = replyBody.slice(0, start) + val + replyBody.slice(end)
                      setReplyBody(next)
                      requestAnimationFrame(() => {
                        ta.focus()
                        const pos = start + val.length
                        ta.setSelectionRange(pos, pos)
                      })
                    } else {
                      setReplyTab('write')
                      setReplyBody((prev) => `${prev}${val}`)
                      requestAnimationFrame(() => replyTextareaRef.current?.focus())
                    }
                  }}
                />
                <label className="cr-composer-btn" style={{ cursor: 'pointer' }}>
                  <UploadIcon size={13} />
                  <span>{uploading ? compT.uploading : compT.uploadImage}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    style={{ display: 'none' }}
                    disabled={uploading || replyImages.length >= 4}
                    onChange={handleUploadReplyImage}
                  />
                </label>
              </div>
            </div>

            <div className="cr-editor-box">
              <ReplyMarkdownToolbar
                textareaRef={replyTextareaRef}
                value={replyBody}
                onChange={setReplyBody}
                language={language}
                isPreview={replyTab === 'preview'}
                onSwitchToWrite={() => setReplyTab('write')}
                onAfterEdit={detectReplyMention}
                linkPopoverTriggerRef={replyLinkPopRef}
              />

              {replyTab === 'write' ? (
                <div className="cr-reply-mention-wrap">
                  <textarea
                    ref={replyTextareaRef}
                    className="auth-textarea cr-editor-textarea"
                    style={{ minHeight: 120 }}
                    required
                    maxLength={8000}
                    value={replyBody}
                    onChange={(e) => {
                      setReplyBody(e.target.value)
                      detectReplyMention(e.target.value, e.target.selectionStart ?? e.target.value.length)
                    }}
                    onClick={(e) => {
                      const ta = e.currentTarget
                      detectReplyMention(ta.value, ta.selectionStart ?? ta.value.length)
                    }}
                    onKeyUp={(e) => {
                      if (['ArrowUp', 'ArrowDown', 'Enter', 'Escape', 'Tab'].includes(e.key)) return
                      const ta = e.currentTarget
                      detectReplyMention(ta.value, ta.selectionStart ?? ta.value.length)
                    }}
                    onKeyDown={handleReplyKeyDown}
                    placeholder={compT.replyPlaceholder}
                  />
                  {replyMention && (
                    <div className="cr-mention-popover" role="listbox" aria-label="Mention">
                      <div className="cr-mention-head">
                        <span>{st.mentionPrompt}</span>
                        <span className="cr-mention-kbd">
                          <ArrowUpIcon size={10} />
                          <ArrowDownIcon size={10} />
                          <EnterKeyIcon size={10} />
                        </span>
                      </div>
                      {replyMentionLoading && replyMentionItems.length === 0 ? (
                        <div className="cr-mention-empty">…</div>
                      ) : replyMentionItems.length === 0 ? (
                        <div className="cr-mention-empty">—</div>
                      ) : (
                        replyMentionItems.map((cand, idx) => (
                          <button
                            key={cand.id}
                            type="button"
                            role="option"
                            aria-selected={idx === replyMention.selectedIdx % replyMentionItems.length}
                            className={`cr-mention-item${idx === replyMention.selectedIdx % replyMentionItems.length ? ' is-active' : ''}`}
                            onMouseDown={(e) => {
                              e.preventDefault()
                              insertReplyMention(cand)
                            }}
                          >
                            {cand.isAi || cand.siteRole === 'ai' ? (
                              <AiAssistantAvatar size={22} />
                            ) : (
                              <GuestbookAvatar
                                seed={cand.id || cand.username}
                                avatarUrl={cand.avatarUrl}
                                frame={cand.avatarFrame}
                                size={22}
                              />
                            )}
                            <span className="cr-mention-meta">
                              <strong>{cand.displayName}</strong>
                              <small>@{cand.username}</small>
                            </span>
                            {cand.isAi || cand.siteRole === 'ai' ? (
                              <span className="cr-mention-role is-ai">
                                {cand.aiCoinCost && cand.aiCoinCost > 0
                                  ? aiCopy.mentionTagPaid(cand.aiCoinCost, ecoSym)
                                  : aiCopy.mentionTagFree}
                              </span>
                            ) : cand.circleRole ? (
                              <span className="cr-mention-role">
                                {localizeCircleRole(cand.circleRole, language)}
                              </span>
                            ) : null}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className="md-prose md-prose-comment cr-editor-preview"
                  style={{ minHeight: 120 }}
                  dangerouslySetInnerHTML={{
                    __html: hydrateKnownMentionsInHtml(
                      hydrateSwissEmojisInHtml(renderClientCommentMarkdown(replyBody || '...'), language),
                    ),
                  }}
                />
              )}
            </div>

            {replyImages.length > 0 && (
              <div className="cr-attach-chips">
                {replyImages.map((img, i) => (
                  <div key={img.url} className="cr-attach-chip">
                    <img src={img.url} alt={img.alt} />
                    <button
                      type="button"
                      className="cr-attach-remove"
                      onClick={() => setReplyImages((prev) => prev.filter((_, idx) => idx !== i))}
                    >
                      <CloseIcon size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="auth-actions">
              <span className="auth-hint">{compT.uploadLimitHint(3, 4)}</span>
              <button
                type="submit"
                className="auth-btn is-primary"
                disabled={submitting || uploading}
              >
                {submitting ? compT.submitting : compT.submitReply}
              </button>
            </div>
          </form>
        )}
        </div>
      </CircleWorkspaceShell>

      {/* Report Modal */}
      {reportTarget && (
        <dialog
          ref={reportDialogRef}
          className="auth-dialog"
          aria-label={t.reportTitle}
          onClick={(e) => {
            if (e.target === reportDialogRef.current) setReportTarget(null)
          }}
        >
          <div className="auth-dialog-head">
            <h2 className="auth-dialog-title">{t.reportTitle}</h2>
            <button
              type="button"
              className="auth-dialog-close"
              onClick={() => setReportTarget(null)}
            >
              <CloseIcon size={14} />
            </button>
          </div>
          <form className="auth-dialog-body" onSubmit={handleSubmitReport}>
            <SwissSelect
              ariaLabel={t.reportTitle}
              value={reportReason}
              onChange={(v) => setReportReason(v as ReportReason)}
              options={(['spam', 'harassment', 'offtopic', 'nsfw', 'impersonation', 'other'] as ReportReason[]).map(
                (r) => ({ value: r, label: govT.reportReasons[r] }),
              )}
            />
            <textarea
              className="auth-textarea"
              value={reportDetail}
              onChange={(e) => setReportDetail(e.target.value)}
              placeholder={t.reportDetailPlaceholder}
              maxLength={500}
            />
            <div className="auth-actions">
              <button type="button" className="auth-btn" onClick={() => setReportTarget(null)}>
                {compT.cancel}
              </button>
              <button type="submit" className="auth-btn is-primary">
                {t.reportAction}
              </button>
            </div>
          </form>
        </dialog>
      )}

      <CircleMoveDialog
        open={moveOpen}
        language={language}
        currentCircle={circle}
        threadTitle={thread.title}
        onConfirm={handleConfirmMove}
        onClose={() => setMoveOpen(false)}
      />

      <SwissConfirmDialog
        open={Boolean(confirmState)}
        title={t.deleteAction}
        message={
          confirmState?.kind === 'deleteThread'
            ? t.deleteThreadConfirm
            : t.deleteReplyConfirm
        }
        confirmLabel={t.deleteAction}
        cancelLabel={compT.cancel}
        danger
        busy={confirmBusy}
        onConfirm={handleConfirmDestructive}
        onClose={() => setConfirmState(null)}
      />

      <CiteDialog
        open={citeOpen}
        language={language}
        title={thread.title}
        slug={`${circle.slug}_${thread.id.slice(0, 8)}`}
        authorName={thread.author.displayName}
        siteTitle={`${getBrandDisplayName(undefined, language)} · ${circle.name}`}
        url={
          typeof window !== 'undefined'
            ? `${window.location.origin}/t/${encodeURIComponent(thread.id)}`
            : `/t/${encodeURIComponent(thread.id)}`
        }
        publishedAt={thread.createdAt}
        onClose={() => setCiteOpen(false)}
      />

      <TipStoneDialog
        open={Boolean(tipTarget)}
        onClose={() => setTipTarget(null)}
        lang={language}
        targetType={tipTarget?.targetType || 'thread'}
        targetId={tipTarget?.targetId || ''}
        targetTitle={tipTarget?.targetTitle || thread.title}
        economyConfig={ecoCfg}
        userBalance={user?.coinBalance ?? null}
        isLoggedIn={Boolean(user)}
        onTipped={(summary) => {
          if (!tipTarget) return
          if (tipTarget.targetType === 'thread') {
            setData((prev) =>
              prev ? { ...prev, thread: { ...prev.thread, tipSummary: summary } } : prev,
            )
          } else {
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    replies: prev.replies.map((r) =>
                      r.id === tipTarget.targetId
                        ? { ...r, tipSummary: { count: summary.count, totalAmount: summary.totalAmount } }
                        : r,
                    ),
                  }
                : prev,
            )
          }
        }}
      />

      <ImageLightbox
        state={lightbox}
        language={language}
        fallbackLabel={thread.title}
        onChangeIndex={(nextIdx) =>
          setLightbox((prev) => (prev ? { ...prev, index: nextIdx } : prev))
        }
        onClose={() => setLightbox(null)}
      />
    </>
  )
}
