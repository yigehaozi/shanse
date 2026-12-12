import { useEffect, useRef, useState } from 'react'
import { getBrandDisplayName, getLocaleTag, type Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { formatPostStatusLabel, POST_EXTRAS_I18N } from '../utils/i18n-features'
import { localizeDefaultAuthorBio, UTILITY_UI_I18N } from '../utils/i18n-identity'
import { COMMON_UI_I18N, MOBILE_UI_I18N, PAGES_I18N } from '../utils/i18n-pages'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { Link, navigate } from '../router'
import { GuestbookAvatar } from '../guestbook/shared'
import { ShareIcon } from '../components/ShareIcon'
import { toast } from '../components/SwissToast'
import { ErrorPage } from '../components/ErrorPage'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ArrowUpRightIcon,
  ChevronDownIcon,
  CloseIcon,
  EyeClosedIcon,
  EyeOpenIcon,
  ShanshiCoinIcon,
  StatusDotIcon,
  VaultLockIcon,
} from '../components/SwissIcons'
import { useAuth } from '../auth/AuthContext'
import { getSyncLibraryCopy } from '../utils/i18n-sync'
import { TipStoneDialog } from '../economy/TipStoneDialog'
import { getEconomyCopy } from '../utils/i18n-economy'
import {
  BookmarkOutlineIcon,
  CommentIcon,
  DownloadExportIcon,
  EyeIcon,
  HeartIcon,
  ListIcon,
  MarkdownDocIcon,
  PrinterIcon,
  QuoteCiteIcon,
  ReactionIcon,
} from './BlogIcons'
import { useBookmarks } from './bookmarks'
import { CiteDialog } from './CiteDialog'
import { FloatingRail } from './FloatingRail'
import { ImageLightbox, type LightboxImageItem, type LightboxState } from './ImageLightbox'
import { NewsletterBox } from './NewsletterBox'
import { SiteFooter } from './SiteFooter'
import {
  consumeInitialRouteData,
  fetchPostBySlug,
  getStoredUnlockToken,
  recordPostView,
  togglePostLike,
  togglePostReaction,
  unlockProtectedPost,
} from './api'
import { renderArticleSharePoster } from './articlePoster'
import type { SharePayload } from '../components/ShareDialog'
import { usePosterAppearance } from '../utils/posterTheme'
import { PostComments } from './PostComments'
import {
  captureReadingPosition,
  computeRestoreY,
  findActiveHeadingId,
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
} from './readingPosition'
import { SelectionToolbar } from './SelectionToolbar'
import { UserCardTrigger } from './UserHoverCard'
import { RoleBadge } from '../components/RoleBadge'
import { UidBadge } from '../components/UidBadge'
import { beginAjaxActivity, getAjaxCache, setAjaxCache } from '../utils/ajaxCache'
import type { BlogBootstrap, PostDetail, ReactionKind, ReadingFontSize, ReadingWidthMode } from './types'
import './prose.css'
import './blog.css'

interface PostDetailPageProps {
  slug: string
  language: Language
  bootstrap: BlogBootstrap | null
  readingWidth: ReadingWidthMode
  onChangeReadingWidth: (mode: ReadingWidthMode) => void
  onCycleReadingWidth: () => void
  readingFont: ReadingFontSize
  onCycleReadingFont: () => void
  onOpenShare: (payload: SharePayload) => void
  onRegisterRouteShare?: (payload: SharePayload | null) => void
  onOpenSearch?: () => void
  onCopyEmail: () => void
  onCopyWechat: () => void
}

export function PostDetailPage({
  slug,
  language,
  bootstrap,
  readingWidth,
  onChangeReadingWidth,
  onCycleReadingWidth,
  readingFont,
  onCycleReadingFont,
  onOpenShare,
  onRegisterRouteShare,
  onOpenSearch,
  onCopyEmail,
  onCopyWechat,
}: PostDetailPageProps) {
  const b = BLOG_I18N[language]
  const ex = POST_EXTRAS_I18N[language]
  const r = PAGES_I18N[language].reading
  const cu = COMMON_UI_I18N[language]
  const mui = MOBILE_UI_I18N[language]
  const up = UPGRADE_I18N[language]
  const ecoCopy = getEconomyCopy(language)
  const { user: authUser, openAuthModal } = useAuth()
  const ecoCfg = bootstrap?.settings.economy ?? null
  const locale = getLocaleTag(language)
  const routeKey = `/posts/${slug}`
  const { has: hasBookmark, toggle: toggleBookmarkItem } = useBookmarks()
  const { skin: posterSkin, theme: posterTheme } = usePosterAppearance()

  const [post, setPost] = useState<PostDetail | null>(() => {
    const initial = consumeInitialRouteData(routeKey)
    if (initial?.post) {
      setAjaxCache(`blog:post:${slug}`, initial.post, 120_000)
      return initial.post
    }
    return getAjaxCache<PostDetail>(`blog:post:${slug}`, { allowStale: true })
  })
  const [loading, setLoading] = useState(!post)
  const [notFound, setNotFound] = useState(false)
  const [activeHeading, setActiveHeading] = useState('')
  const [liking, setLiking] = useState(false)
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const [articlePosterUrl, setArticlePosterUrl] = useState<string>('')
  const [resumeSnap, setResumeSnap] = useState<ReadingPositionSnapshot | null>(null)
  const [seriesExpanded, setSeriesExpanded] = useState(false)
  const [quoteReq, setQuoteReq] = useState<{ id: number; text: string } | null>(null)
  const [unlockPass, setUnlockPass] = useState('')
  const [showVaultPass, setShowVaultPass] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [reactingKind, setReactingKind] = useState<ReactionKind | null>(null)
  const [tocDrawerOpen, setTocDrawerOpen] = useState(false)
  const [hudVisible, setHudVisible] = useState(false)
  const [hudProgress, setHudProgress] = useState(0)
  const [citeOpen, setCiteOpen] = useState(false)
  const [tipOpen, setTipOpen] = useState(false)
  const [exportMenuOpen, setExportMenuOpen] = useState(false)

  const proseRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef<HTMLDivElement>(null)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const quoteIdRef = useRef(0)
  const restoringScrollRef = useRef(false)
  const postRef = useRef(post)
  postRef.current = post

  useEffect(() => {
    if (!exportMenuOpen) return
    const onDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [exportMenuOpen])

  const openArticleLightbox = (proseIndex: number, proseItems?: LightboxImageItem[]) => {
    const cur = postRef.current
    const bodyItems: LightboxImageItem[] =
      proseItems ??
      Array.from(proseRef.current?.querySelectorAll<HTMLImageElement>('img') ?? []).map(el => ({
        src: el.currentSrc || el.getAttribute('src') || el.src,
        alt: el.alt || '',
      }))
    const hasCover = Boolean(cur?.coverUrl)
    const items: LightboxImageItem[] = hasCover
      ? [{ src: cur!.coverUrl!, alt: cur!.title }, ...bodyItems]
      : bodyItems
    if (!items.length) return
    const index = proseIndex < 0 ? 0 : hasCover ? proseIndex + 1 : proseIndex
    setLightbox({ items, index: Math.max(0, Math.min(index, items.length - 1)) })
  }

  useEffect(() => {
    setActiveHeading('')
    setSeriesExpanded(false)
    setResumeSnap(null)
    setTocDrawerOpen(false)
    setHudVisible(typeof window !== 'undefined' && window.innerWidth <= 767)
    setHudProgress(0)
    setUnlockPass('')
    setShowVaultPass(false)
    const previewToken =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('preview') || '' : ''
    if (post && post.slug === slug && !previewToken && !(post.locked && getStoredUnlockToken(slug))) {
      setLoading(false)
      setNotFound(false)
      return
    }
    const cached = !previewToken ? getAjaxCache<PostDetail>(`blog:post:${slug}`, { allowStale: true }) : null
    if (cached && !(cached.locked && getStoredUnlockToken(slug))) {
      setPost(cached)
      setLoading(false)
      setNotFound(false)
    } else if (!post) {
      setLoading(true)
    }
    const controller = new AbortController()
    const doneAjax = beginAjaxActivity()
    setNotFound(false)
    fetchPostBySlug(slug, controller.signal, previewToken || undefined)
      .then(res => {
        if (!controller.signal.aborted) {
          if (!previewToken) setAjaxCache(`blog:post:${slug}`, res.post, 120_000)
          setPost(res.post)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPost(null)
          setNotFound(true)
        }
      })
      .finally(() => {
        doneAjax()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [slug])

  useEffect(() => {
    if (!post) return
    const siteName = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    document.title = `${post.seoTitle || post.title} · ${siteName}`
    if (!post.isPreview) {
      void recordPostView(post.slug)
        .then(res => {
          setPost(cur => (cur && cur.slug === post.slug ? { ...cur, viewCount: res.viewCount } : cur))
        })
        .catch(() => {})
    }
  }, [post?.slug, post?.isPreview, bootstrap?.settings.siteTitle, language])

  useEffect(() => {
    if (!post) {
      onRegisterRouteShare?.(null)
      return
    }
    const siteName = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    // Generate bespoke 1200x630 themed Share Poster for this article (reacts to skin & theme switches)
    let cancelled = false
    const postUrl = `${window.location.origin}/posts/${encodeURIComponent(post.slug)}`
    const renderPoster = (app: { skin: typeof posterSkin; theme: typeof posterTheme }) =>
      renderArticleSharePoster({
        post,
        siteTitle: siteName,
        origin: window.location.origin,
        language,
        skin: app.skin,
        theme: app.theme,
      })

    void renderPoster({ skin: posterSkin, theme: posterTheme }).then(poster => {
      if (cancelled) return
      setArticlePosterUrl(poster)
      onRegisterRouteShare?.({
        url: postUrl,
        title: post.title,
        description: post.excerpt,
        coverUrl: poster,
        variant: 'post',
        renderPoster,
      })
    })
    return () => {
      cancelled = true
      onRegisterRouteShare?.(null)
    }
  }, [post?.slug, post?.title, post?.excerpt, post?.coverUrl, post?.locked, bootstrap?.settings.siteTitle, language, posterSkin, posterTheme, onRegisterRouteShare])

  // Auto-restore reading position synchronously before first paint on reload / back-forward & persist continuous reading progress
  useIsomorphicLayoutEffect(() => {
    if (notFound || post?.locked) {
      releaseScrollRestoreShield()
      return
    }
    if (!post) return
    const isLongForm = post.readingMinutes >= 3 || post.wordCount >= 600
    const postRouteKey = `/posts/${post.slug}`
    const mountedPathname = window.location.pathname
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
    let lastScrollY = window.scrollY
    let lastPct = -1

    const syncProgressVisuals = () => {
      const el = progressRef.current
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      const y = window.scrollY
      const ratio = scrollable > 0 ? Math.max(0, Math.min(1, y / scrollable)) : 0
      if (el) el.style.transform = `scaleX(${ratio})`

      const pct = Math.round(ratio * 100)
      if (pct !== lastPct) {
        lastPct = pct
        setHudProgress(pct)
      }
      return { y, scrollable, ratio }
    }

    const flushCurrentPosition = () => {
      if (restoringScrollRef.current) return
      if (window.location.pathname !== mountedPathname) return
      const snap = captureReadingPosition(proseRef.current, '#comments')
      writeSessionPosition(postRouteKey, snap)
      if (isLongForm) {
        if (snap.ratio > 0.94) writeStoredLongFormPosition(post.slug, null)
        else if (snap.ratio >= 0.12) writeStoredLongFormPosition(post.slug, snap)
      }
    }

    const sessionSnap = readSessionPosition(postRouteKey)
    const storedLongSnap = readStoredLongFormPosition(post.slug)
    const currentHash = window.location.hash || ''
    const canAutoRestore = shouldAutoRestoreScroll(sessionSnap)
    const restoreCandidate = hasSignificantPosition(sessionSnap)
      ? sessionSnap
      : canAutoRestore && hasSignificantPosition(storedLongSnap)
        ? storedLongSnap
        : null

    const hasExplicitDifferentHash = Boolean(
      currentHash && (!restoreCandidate || (restoreCandidate.hash || '') !== currentHash),
    )

    let stopRestore: (() => void) | null = null

    if (hasExplicitDifferentHash) {
      restoringScrollRef.current = true
      stopRestore = startStabilizedRestore({
        getTargetY: () => resolveHashTargetY(currentHash),
        proseEl: proseRef.current,
        onApplied: () => {
          releaseScrollRestoreShield()
          const { y } = syncProgressVisuals()
          lastScrollY = y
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
        getTargetY: () => computeRestoreY(restoreCandidate, proseRef.current, '#comments'),
        proseEl: proseRef.current,
        onApplied: () => {
          releaseScrollRestoreShield()
          const { y } = syncProgressVisuals()
          lastScrollY = y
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
        isLongForm &&
        !currentHash &&
        window.scrollY < 160 &&
        storedLongSnap &&
        storedLongSnap.ratio >= 0.15 &&
        storedLongSnap.ratio <= 0.92
      ) {
        setResumeSnap(storedLongSnap)
      }
    }

    const onScroll = () => {
      const { y, scrollable, ratio } = syncProgressVisuals()

      const delta = y - lastScrollY
      const nearBottom = scrollable - y < 180
      const isMobileVw = window.innerWidth <= 767
      if (isMobileVw) {
        if (y < 120 || nearBottom || delta < -8) {
          setHudVisible(true)
        } else if (delta > 16) {
          setHudVisible(false)
        }
      } else if (y < 220) {
        setHudVisible(false)
      } else if (nearBottom || delta < -8) {
        setHudVisible(true)
      } else if (delta > 16) {
        setHudVisible(false)
      }
      lastScrollY = y

      if (restoringScrollRef.current) return

      if (saveSessionTimer) window.clearTimeout(saveSessionTimer)
      saveSessionTimer = window.setTimeout(() => {
        const snap = captureReadingPosition(proseRef.current, '#comments')
        writeSessionPosition(postRouteKey, snap)
      }, 120)

      if (isLongForm) {
        if (saveLongTimer) window.clearTimeout(saveLongTimer)
        saveLongTimer = window.setTimeout(() => {
          if (ratio > 0.94) writeStoredLongFormPosition(post.slug, null)
          else if (ratio >= 0.12) {
            const snap = captureReadingPosition(proseRef.current, '#comments')
            writeStoredLongFormPosition(post.slug, snap)
          }
        }, 280)
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushCurrentPosition()
    }

    syncProgressVisuals()
    if (window.innerWidth <= 767) setHudVisible(true)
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
  }, [post?.slug, post?.locked, post?.readingMinutes, post?.wordCount, notFound])

  useEffect(() => {
    if (!tocDrawerOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTocDrawerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [tocDrawerOpen])

  useEffect(() => {
    const el = proseRef.current
    if (!el || !post) return
    let cancelled = false
    void import('./markdown').then(m => {
      if (cancelled || !proseRef.current) return
      // Sync existing copy button labels on language change
      proseRef.current.querySelectorAll<HTMLButtonElement>('.md-code-copy').forEach(btn => {
        if (!btn.classList.contains('is-copied')) btn.textContent = b.post.copyCode
      })
      m.enhanceProseDom(
        proseRef.current,
        {
          copy: b.post.copyCode,
          copied: b.post.copiedCode,
          copyHeadingAria: r.copyHeadingAria,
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
        (_src, _alt, index, all) => openArticleLightbox(index, all),
        () => toast.info(r.anchorCopied, 2000),
      )
    })

    const headings = Array.from(el.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]'))
    if (!headings.length) return () => { cancelled = true }

    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveHeading(entry.target.id)
        }
      },
      { rootMargin: '-72px 0px -70% 0px', threshold: 0 },
    )
    headings.forEach(h => observer.observe(h))
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [post?.slug, post?.contentHtml, language, b.post.copyCode, b.post.copiedCode, r.copyHeadingAria, r.anchorCopied, up.code])

  // Article reading shortcuts: '[' previous post, ']' next post, 'b' bookmark toggle
  useEffect(() => {
    if (!post) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable ||
        document.querySelector('dialog[open]')
      ) {
        return
      }
      if (e.key === '[' && post.prevPost) {
        e.preventDefault()
        navigate(`/posts/${encodeURIComponent(post.prevPost.slug)}`)
      } else if (e.key === ']' && post.nextPost) {
        e.preventDefault()
        navigate(`/posts/${encodeURIComponent(post.nextPost.slug)}`)
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault()
        const saved = toggleBookmarkItem({
          slug: post.slug,
          title: post.title,
          categoryName: post.category?.name,
          readingMinutes: post.readingMinutes,
        })
        toast.info(saved ? up.bookmark.addedToast : up.bookmark.removedToast, 2000, 'bookmark')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [post, toggleBookmarkItem, up.bookmark.addedToast, up.bookmark.removedToast])

  const handleLike = async () => {
    if (!post || liking) return
    setLiking(true)
    try {
      const res = await togglePostLike(post.slug)
      setPost(cur => (cur ? { ...cur, liked: res.liked, likeCount: res.likeCount } : cur))
    } finally {
      setLiking(false)
    }
  }

  useEffect(() => {
    if (notFound) {
      document.title = `404 · ${getBrandDisplayName(bootstrap?.settings.siteTitle, language)}`
    }
  }, [notFound, bootstrap?.settings.siteTitle, language])

  if (loading) {
    return (
      <main className="bl-page">
        <div className="bl-container" data-read-width={readingWidth}>
          <div className="bl-skeleton-row" style={{ paddingBlock: 48 }}>
            <div className="bl-skel-bar" style={{ width: '25%' }} />
            <div className="bl-skel-bar" style={{ width: '68%', height: 34 }} />
            <div className="bl-skel-bar" style={{ width: '90%' }} />
            <div className="bl-skel-bar" style={{ width: '82%' }} />
            <div className="bl-skel-bar" style={{ width: '76%' }} />
          </div>
        </div>
      </main>
    )
  }

  if (notFound || !post) {
    return (
      <main id="main-content" className="bl-page">
        <div className="bl-container">
          <ErrorPage
            code={404}
            language={language}
            siteTitle={bootstrap?.settings.siteTitle}
            titleOverride={b.post.notFoundTitle}
            descOverride={b.post.notFoundDesc}
            requestPath={`/posts/${slug}`}
            onOpenSearch={onOpenSearch}
          />
          <SiteFooter
            language={language}
            bootstrap={bootstrap}
            onCopyEmail={onCopyEmail}
            onCopyWechat={onCopyWechat}
          />
        </div>
      </main>
    )
  }

  const fmtDate = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
          new Date(iso),
        )
      : ''

  const widthOptions: Array<{ value: ReadingWidthMode; label: string }> = [
    { value: 'focused', label: r.widthFocused },
    { value: 'default', label: r.widthDefault },
    { value: 'wide', label: r.widthWide },
    { value: 'full', label: r.widthFull },
  ]
  const fontCode = readingFont === 'sm' ? 'A-' : readingFont === 'lg' ? 'A+' : 'A'

  const handleSelectWidth = (mode: ReadingWidthMode) => {
    if (mode === readingWidth) return
    onChangeReadingWidth(mode)
  }

  const handleCycleWidth = () => {
    onCycleReadingWidth()
  }

  const postCanonicalUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://example.com'}/posts/${encodeURIComponent(post.slug)}`

  const openArticleShare = () => {
    const siteName = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    onOpenShare({
      url: postCanonicalUrl,
      title: post.title,
      description: post.excerpt,
      coverUrl: articlePosterUrl || post.coverUrl || '/og/post.png',
      variant: 'post',
      renderPoster: app =>
        renderArticleSharePoster({
          post,
          siteTitle: siteName,
          origin: window.location.origin,
          language,
          skin: app.skin,
          theme: app.theme,
        }),
    })
  }

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!unlockPass.trim() || unlocking) return
    setUnlocking(true)
    try {
      const res = await unlockProtectedPost(post.slug, unlockPass.trim())
      setPost(res.post)
      setUnlockPass('')
      toast.success(ex.vaultUnlockedToast, 2400)
    } catch {
      toast.error(ex.vaultWrongPass)
    } finally {
      setUnlocking(false)
    }
  }

  const handleToggleReaction = async (kind: ReactionKind) => {
    if (reactingKind) return
    setReactingKind(kind)
    try {
      const res = await togglePostReaction(post.slug, kind)
      setPost(cur => (cur && cur.slug === post.slug ? { ...cur, reactions: res.reactions } : cur))
    } catch {
      /* ignore transient error */
    } finally {
      setReactingKind(null)
    }
  }

  const reactionItems: Array<{ kind: ReactionKind; label: string }> = [
    { kind: 'insight', label: ex.reactions.insight },
    { kind: 'spoton', label: ex.reactions.spoton },
    { kind: 'useful', label: ex.reactions.useful },
    { kind: 'cheers', label: ex.reactions.cheers },
  ]

  const handleShareQuote = async (quoteText: string) => {
    const siteName = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    const renderPoster = (app: { skin: typeof posterSkin; theme: typeof posterTheme }) =>
      renderArticleSharePoster({
        post,
        siteTitle: siteName,
        origin: window.location.origin,
        language,
        quoteText,
        skin: app.skin,
        theme: app.theme,
      })
    const poster = await renderPoster({ skin: posterSkin, theme: posterTheme })
    onOpenShare({
      url: postCanonicalUrl,
      title: `${post.title} · ${ex.selCard}`,
      description: `“${quoteText}”`,
      coverUrl: poster,
      variant: 'post',
      renderPoster,
    })
  }

  const handleCopyQuote = (quoteText: string) => {
    const formatted = `> ${quoteText}\n\n——《${post.title}》(${postCanonicalUrl})`
    void navigator.clipboard.writeText(formatted).then(() => {
      toast.success(ex.quoteCopied, 2000)
    })
  }

  const handleCopyMarkdown = () => {
    const header = `---\ntitle: "${post.title.replace(/"/g, '\\"')}"\nsource: "${postCanonicalUrl}"\ndate: "${String(post.publishedAt || post.createdAt).slice(0, 10)}"\n---\n\n# ${post.title}\n\n`
    void navigator.clipboard.writeText(`${header}${post.contentMd}`).then(() => {
      toast.success(ex.mdCopied, 2200)
    })
  }

  const handleResumeReading = () => {
    if (!resumeSnap) return
    const targetY = computeRestoreY(resumeSnap, proseRef.current, '#comments')
    if (targetY > 0) {
      window.scrollTo({ top: targetY, behavior: 'smooth' })
    }
    setResumeSnap(null)
  }

  const handleDismissResume = () => {
    writeStoredLongFormPosition(post.slug, null)
    setResumeSnap(null)
  }

  const isSaved = hasBookmark(post.slug)

  const handleToggleBookmark = () => {
    const saved = toggleBookmarkItem({
      slug: post.slug,
      title: post.title,
      categoryName: post.category?.name,
      readingMinutes: post.readingMinutes,
    })
    toast.info(saved ? up.bookmark.addedToast : up.bookmark.removedToast, 2000, 'bookmark')
  }

  const isSwitchingPost = Boolean(post && post.slug !== slug)

  return (
    <main id="main-content" className="bl-page">
      <div className="bl-read-progress-rail" aria-hidden="true">
        <div className="bl-read-progress-track" data-read-width={readingWidth}>
          <div className="bl-read-progress" ref={progressRef} />
        </div>
      </div>

      <FloatingRail
        language={language}
        backTo="/"
        backLabel={b.post.backToBlog}
        shareLabel={b.post.share}
        readingWidth={readingWidth}
        onSelectWidth={handleSelectWidth}
        onCycleWidth={handleCycleWidth}
        readingFont={readingFont}
        onCycleFont={onCycleReadingFont}
        onShare={openArticleShare}
        like={{
          liked: post.liked,
          count: post.likeCount,
          busy: liking,
          label: b.post.like,
          likedLabel: b.post.liked,
          onToggle: () => void handleLike(),
        }}
        comments={{
          count: post.commentCount,
          label: b.comments.heading,
        }}
        bookmark={{
          saved: isSaved,
          label: up.bookmark.save,
          savedLabel: up.bookmark.saved,
          onToggle: handleToggleBookmark,
        }}
      />

      <div className={`bl-container${isSwitchingPost ? ' is-ajax-refreshing' : ''}`} data-read-width={readingWidth}>
        <header className="bl-article-head">
          <div className="bl-article-head-top bl-inline-only">
            <Link className="bl-back-link" to="/">
              <ArrowLeftIcon size={12} /> <span>{b.post.backToBlog}</span>
            </Link>

            <div className="bl-read-prefs-bar" role="group" aria-label={r.widthLabel}>
              <div className="bl-read-seg">
                {widthOptions.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`bl-read-seg-btn${readingWidth === opt.value ? ' is-active' : ''}`}
                    aria-pressed={readingWidth === opt.value}
                    onClick={() => handleSelectWidth(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`bl-read-seg-btn bl-read-font-btn${readingFont !== 'md' ? ' is-active' : ''}`}
                title={r.fontLabel}
                aria-label={r.fontLabel}
                onClick={onCycleReadingFont}
              >
                {fontCode}
              </button>
              <button
                type="button"
                className={`bl-read-seg-btn bl-read-font-btn bl-head-like-btn${post.liked ? ' is-liked' : ''}`}
                title={post.liked ? b.post.liked : b.post.like}
                aria-label={post.liked ? b.post.liked : b.post.like}
                disabled={liking}
                onClick={() => void handleLike()}
              >
                <HeartIcon size={12} filled={post.liked} /> <span>{post.likeCount}</span>
              </button>
              <button
                type="button"
                className="bl-read-seg-btn bl-read-font-btn bl-head-share-btn"
                title={b.post.share}
                aria-label={b.post.share}
                onClick={openArticleShare}
              >
                <ArrowUpRightIcon size={12} />
              </button>
            </div>
          </div>

          <div className="bl-post-meta">
            {post.category && (
              <Link className="bl-badge bl-badge-accent" to={`/categories/${encodeURIComponent(post.category.slug)}`}>
                {post.category.name}
              </Link>
            )}
            {post.author && (
              <UserCardTrigger
                language={language}
                user={{
                  kind: 'author',
                  handle: post.author.username,
                  uid: post.author.uid ?? null,
                  isVanityUid: post.author.isVanityUid,
                  displayName: post.author.displayName,
                  avatarUrl: post.author.avatarUrl,
                  seed: post.author.id,
                  role: post.author.role,
                  bio: post.author.bio || bootstrap?.settings.defaultAuthorBio,
                }}
              >
                <Link
                  to={`/authors/${encodeURIComponent(post.author.username)}`}
                  style={{ fontWeight: 700, color: 'var(--ink)' }}
                >
                  @{post.author.displayName}
                </Link>
              </UserCardTrigger>
            )}
            <span>
              {b.post.publishedAt} {fmtDate(post.publishedAt || post.createdAt)}
            </span>
            <span className="bl-meta-secondary">· {b.home.words(post.wordCount)}</span>
            <span>· {b.home.minRead(post.readingMinutes)}</span>
            <span className="bl-metric bl-meta-secondary">
              <EyeIcon /> {post.viewCount}
            </span>
            <a href="#comments" className="bl-metric bl-meta-secondary" style={{ color: 'var(--ink)' }}>
              <CommentIcon /> {post.commentCount}
            </a>
          </div>

          <h1 className="bl-article-title">{post.title}</h1>

          {!post.locked && post.excerpt && (
            <p className="bl-article-excerpt">{post.excerpt}</p>
          )}

          {post.coverUrl && (
            <div className="bl-article-cover">
              <img
                src={post.coverUrl}
                alt={post.title}
                onClick={() => openArticleLightbox(-1)}
                style={{ cursor: 'zoom-in' }}
              />
            </div>
          )}
        </header>

        <div className="bl-article-grid">
          <article className="bl-article-main">
            {post.isPreview && (
              <div className="bl-preview-banner" role="status">
                <span><StatusDotIcon size={7} /> {ex.previewBanner}</span>
                {post.status && (
                  <span className="bl-badge bl-badge-accent">
                    {formatPostStatusLabel(post.status, language)}
                  </span>
                )}
              </div>
            )}

            {resumeSnap !== null && (
              <div className="bl-resume-bar" role="region" aria-label={ex.resumeAriaLabel}>
                <span>{ex.resumeText(Math.round(resumeSnap.ratio * 100))}</span>
                <div className="bl-resume-actions">
                  <button type="button" className="bl-resume-btn is-primary" onClick={handleResumeReading}>
                    <span>{ex.resumeContinue}</span> <ArrowRightIcon size={11} />
                  </button>
                  <button
                    type="button"
                    className="bl-resume-btn"
                    aria-label={ex.resumeDismissAria}
                    title={ex.resumeDismissAria}
                    onClick={handleDismissResume}
                  >
                    <CloseIcon size={11} />
                  </button>
                </div>
              </div>
            )}

            {post.series && post.series.chapters.length > 0 && (
              <section className="bl-series-box" aria-label={post.series.title}>
                <div className="bl-series-head">
                  <div className="bl-series-title-group">
                    <span className="bl-series-eyebrow">
                      <i aria-hidden="true" />
                      <span>
                        {ex.seriesCollection} ·{' '}
                        {String(post.series.currentIndex).padStart(2, '0')} /{' '}
                        {String(post.series.totalCount).padStart(2, '0')}
                      </span>
                    </span>
                    <Link
                      className="bl-series-name"
                      to={`/series/${encodeURIComponent(post.series.slug)}`}
                    >
                      {post.series.title}
                    </Link>
                  </div>
                  <div className="bl-resume-actions">
                    <Link
                      className="bl-resume-btn"
                      to={`/series/${encodeURIComponent(post.series.slug)}`}
                      style={{ textDecoration: 'none' }}
                    >
                      <span>{ex.seriesAllChapters}</span> <ArrowRightIcon size={11} />
                    </Link>
                    {post.series.chapters.length > 3 && (
                      <button
                        type="button"
                        className="bl-resume-btn"
                        onClick={() => setSeriesExpanded(v => !v)}
                      >
                        {seriesExpanded
                          ? ex.seriesCollapse
                          : ex.seriesExpand(post.series.totalCount)}
                      </button>
                    )}
                  </div>
                </div>
                <div className="bl-series-list">
                  {(seriesExpanded || post.series.chapters.length <= 3
                    ? post.series.chapters
                    : post.series.chapters.filter(
                        (_, idx) => Math.abs(idx + 1 - post.series!.currentIndex) <= 1,
                      )
                  ).map((ch, idx) => {
                    const realIdx = post.series!.chapters.findIndex(c => c.id === ch.id) + 1
                    const isCurrent = ch.slug === post.slug
                    return (
                      <Link
                        key={ch.id}
                        to={`/posts/${encodeURIComponent(ch.slug)}`}
                        className={`bl-series-item${isCurrent ? ' is-current' : ''}`}
                      >
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <span className="bl-series-idx">{String(realIdx || idx + 1).padStart(2, '0')}</span>
                          <span>{ch.title}</span>
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)', flexShrink: 0 }}>
                          {isCurrent
                            ? ex.seriesReading
                            : b.home.minRead(ch.readingMinutes)}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              </section>
            )}

            {post.toc.length > 0 && (
              <details className="bl-mobile-toc">
                <summary>
                  <span className="bl-mobile-toc-title">
                    <ListIcon size={13} />
                    <span>
                      {b.post.toc} ({post.toc.length})
                    </span>
                  </span>
                  <ChevronDownIcon size={11} className="bl-mobile-toc-chevron" strokeWidth={1.9} />
                </summary>
                <div className="bl-mobile-toc-body">
                  {post.toc.map(item => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      data-level={item.level}
                      className={`bl-toc-link${activeHeading === item.id ? ' is-active' : ''}`}
                      onClick={e => {
                        e.preventDefault()
                        document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        setActiveHeading(item.id)
                      }}
                    >
                      {item.text}
                    </a>
                  ))}
                </div>
              </details>
            )}

            {post.locked ? (
              <section className="bl-vault-card" aria-label={ex.vaultTitle}>
                <header className="bl-vault-rail">
                  <div className="bl-vault-rail-left">
                    <span className="bl-vault-dot" aria-hidden="true" />
                    <span className="bl-vault-kicker">{ex.lockedBadge}</span>
                    <span className="bl-vault-sep" aria-hidden="true">//</span>
                    <span className="bl-vault-meta-tag">{ex.vaultTag}</span>
                  </div>
                  <span className="bl-vault-code">{ex.vaultProtocol}</span>
                </header>

                <div className="bl-vault-body">
                  <div className="bl-vault-seal" aria-hidden="true">
                    <VaultLockIcon size={26} strokeWidth={1.55} />
                  </div>

                  <div className="bl-vault-main">
                    <div className="bl-vault-copy">
                      <h2 className="bl-vault-title">{ex.vaultTitle}</h2>
                      <p className="bl-vault-desc">{ex.vaultDesc}</p>
                    </div>

                    {post.passwordHint && (
                      <div className="bl-vault-hint">
                        <span className="bl-vault-hint-lbl">{ex.vaultHint}</span>
                        <span className="bl-vault-hint-sep" aria-hidden="true" />
                        <strong className="bl-vault-hint-val">{post.passwordHint}</strong>
                      </div>
                    )}

                    <form className="bl-vault-form" onSubmit={e => void handleUnlockSubmit(e)}>
                      <div className="bl-vault-input-wrap">
                        <input
                          type={showVaultPass ? 'text' : 'password'}
                          className="bl-vault-input"
                          placeholder={ex.vaultPlaceholder}
                          aria-label={ex.vaultAria}
                          autoComplete="off"
                          value={unlockPass}
                          onChange={e => setUnlockPass(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="bl-vault-eye"
                          aria-label={showVaultPass ? 'Hide password' : 'Show password'}
                          aria-pressed={showVaultPass}
                          onClick={() => setShowVaultPass(v => !v)}
                        >
                          {showVaultPass ? <EyeClosedIcon size={14} /> : <EyeOpenIcon size={14} />}
                        </button>
                      </div>
                      <button type="submit" className="ps-btn-primary bl-vault-btn" disabled={unlocking}>
                        {unlocking ? ex.vaultVerifying : (
                          <>
                            <span>{ex.vaultUnlock}</span>
                            <ArrowRightIcon size={12} />
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              </section>
            ) : (
              <>
                <div
                  ref={proseRef}
                  className="md-prose"
                  data-font={readingFont}
                  dangerouslySetInnerHTML={{ __html: post.contentHtml }}
                />
              </>
            )}

            {/* Unified Compact Swiss Editorial Colophon (Reactions + Tags/Tools + Author/Newsletter Split) */}
            <section className="bl-colophon" aria-label={ex.reactionsAria}>
              {!post.locked && (
                <div className="bl-colophon-reactions" role="group" aria-label={ex.reactionsAria}>
                  <span className="bl-colophon-kicker">{ex.reactionsLabel}</span>
                  <div className="bl-reactions-grid">
                    {reactionItems.map(item => {
                      const cnt = post.reactions?.counts?.[item.kind] ?? 0
                      const active = post.reactions?.viewer?.includes(item.kind) ?? false
                      return (
                        <button
                          key={item.kind}
                          type="button"
                          className={`bl-reaction-btn${active ? ' is-active' : ''}`}
                          aria-pressed={active}
                          disabled={reactingKind === item.kind}
                          onClick={() => void handleToggleReaction(item.kind)}
                        >
                          <span className="bl-reaction-glyph" aria-hidden="true">
                            <ReactionIcon kind={item.kind} active={active} size={14} />
                          </span>
                          <span className="bl-reaction-name">{item.label}</span>
                          <strong className="bl-reaction-num">{cnt}</strong>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="bl-colophon-meta">
                <div className="bl-tag-row">
                  {post.tags.map(tag => (
                    <Link key={tag.id} className="bl-tag-chip" to={`/tags/${encodeURIComponent(tag.slug)}`}>
                      #{tag.name}
                    </Link>
                  ))}
                </div>

                {!post.locked && (
                  <div className="bl-colophon-tools-wrap">
                    <div className="bl-colophon-tools" role="group" aria-label={up.cite.title}>
                      <button
                        type="button"
                        className={`bl-tool-seg${isSaved ? ' is-accent' : ''}`}
                        aria-pressed={isSaved}
                        onClick={handleToggleBookmark}
                      >
                        <BookmarkOutlineIcon size={12} filled={isSaved} />
                        <span>{isSaved ? up.bookmark.saved : up.bookmark.save}</span>
                      </button>

                      {ecoCfg?.enabled !== false && ecoCfg?.sinks?.tipEnabled !== false && (
                        <button
                          type="button"
                          className={`bl-tool-seg${(post.tipSummary?.totalAmount ?? 0) > 0 ? ' is-accent' : ''}`}
                          onClick={() => setTipOpen(true)}
                        >
                          <ShanshiCoinIcon size={12} />
                          <span>
                            {(post.tipSummary?.totalAmount ?? 0) > 0
                              ? `${ecoCopy.tipBtn} · ${post.tipSummary!.totalAmount} ${ecoCfg?.currencySymbol || 'SS'}`
                              : ecoCopy.tipBtn}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="bl-tool-seg bl-tool-cite-desktop"
                        onClick={() => setCiteOpen(true)}
                      >
                        <QuoteCiteIcon size={12} />
                        <span>{up.cite.button}</span>
                      </button>

                      <div className="bl-colophon-export-wrap" ref={exportMenuRef}>
                        <button
                          type="button"
                          className={`bl-tool-seg${exportMenuOpen ? ' is-open' : ''}`}
                          aria-expanded={exportMenuOpen}
                          aria-haspopup="menu"
                          onClick={() => setExportMenuOpen(v => !v)}
                        >
                          <DownloadExportIcon size={12} />
                          <span className="bl-export-lbl-desktop">{up.cite.exportBtn}</span>
                          <span className="bl-export-lbl-mobile">{mui.exportAndCite}</span>
                          <span className="bl-tool-caret" aria-hidden="true"><ChevronDownIcon size={10} /></span>
                        </button>

                        {exportMenuOpen && (
                          <div className="bl-colophon-popover" role="menu">
                            <button
                              type="button"
                              role="menuitem"
                              className="bl-colophon-pop-item bl-colophon-pop-cite-mobile"
                              onClick={() => {
                                setExportMenuOpen(false)
                                setCiteOpen(true)
                              }}
                            >
                              <QuoteCiteIcon size={13} />
                              <span>{up.cite.button}</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              className="bl-colophon-pop-item"
                              onClick={() => {
                                setExportMenuOpen(false)
                                window.print()
                              }}
                            >
                              <PrinterIcon size={13} />
                              <span>{up.cite.printBtn}</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              className="bl-colophon-pop-item"
                              onClick={() => {
                                setExportMenuOpen(false)
                                handleCopyMarkdown()
                              }}
                            >
                              <MarkdownDocIcon size={13} />
                              <span>{ex.copyMdLabel}</span>
                            </button>
                            {!post.protected && (
                              <a
                                role="menuitem"
                                className="bl-colophon-pop-item"
                                href={`/posts/${encodeURIComponent(post.slug)}.md`}
                                target="_blank"
                                rel="noreferrer"
                                onClick={() => setExportMenuOpen(false)}
                              >
                                <MarkdownDocIcon size={13} />
                                <span>{ex.rawMdLabel}</span>
                                <ArrowUpRightIcon size={11} />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="bl-inline-only bl-colophon-inline-social">
                      <button
                        type="button"
                        className={`bl-tool-seg${post.liked ? ' is-accent' : ''}`}
                        disabled={liking}
                        onClick={() => void handleLike()}
                      >
                        <HeartIcon size={12} filled={post.liked} />
                        <span>{post.likeCount}</span>
                      </button>
                      <button
                        type="button"
                        className="bl-tool-seg"
                        aria-label={b.post.share}
                        onClick={openArticleShare}
                      >
                        <ShareIcon size={12} />
                        <span>{b.post.share}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {(post.author || bootstrap?.settings.newsletterEnabled !== false) && (
                <div
                  className="bl-colophon-dock"
                  data-cols={post.author && bootstrap?.settings.newsletterEnabled !== false ? '2' : '1'}
                >
                  {post.author && (
                    <div className="bl-colophon-author">
                      <UserCardTrigger
                        language={language}
                        user={{
                          kind: 'author',
                          handle: post.author.username,
                          displayName: post.author.displayName,
                          avatarUrl: post.author.avatarUrl,
                          avatarFrame: post.author.avatarFrame,
                          seed: post.author.id,
                          role: post.author.role,
                          bio: post.author.bio || bootstrap?.settings.defaultAuthorBio,
                        }}
                      >
                        <Link
                          to={`/authors/${encodeURIComponent(post.author.username)}`}
                          aria-label={post.author.displayName}
                          className="bl-colophon-avatar-link"
                        >
                          <GuestbookAvatar
                            seed={post.author.id}
                            avatarUrl={post.author.avatarUrl}
                            frame={post.author.avatarFrame}
                            size={40}
                          />
                        </Link>
                      </UserCardTrigger>
                      <div className="bl-colophon-author-body">
                        <div className="bl-colophon-author-head">
                          <UserCardTrigger
                            language={language}
                            user={{
                              kind: 'author',
                              handle: post.author.username,
                              uid: post.author.uid ?? null,
                              isVanityUid: post.author.isVanityUid,
                              uidLabel: post.author.uidLabel,
                              displayName: post.author.displayName,
                              avatarUrl: post.author.avatarUrl,
                              seed: post.author.id,
                              role: post.author.role,
                              bio: post.author.bio || bootstrap?.settings.defaultAuthorBio,
                            }}
                          >
                            <Link
                              to={`/authors/${encodeURIComponent(post.author.username)}`}
                              className="bl-colophon-author-name"
                            >
                              {post.author.displayName}
                            </Link>
                          </UserCardTrigger>
                          <RoleBadge role={post.author.role} language={language} compact />
                          {post.author.uid ? (
                            <UidBadge
                              uid={post.author.uid}
                              isVanity={post.author.isVanityUid}
                              label={post.author.uidLabel}
                              language={language}
                              size="sm"
                              copyable
                            />
                          ) : null}
                          <Link
                            className="bl-colophon-profile-link"
                            to={`/authors/${encodeURIComponent(post.author.username)}`}
                          >
                            <span>{ex.profileCardBtn}</span> <ArrowRightIcon size={11} />
                          </Link>
                        </div>
                        <p className="bl-colophon-author-bio">
                          {localizeDefaultAuthorBio(post.author.bio || bootstrap?.settings.defaultAuthorBio, language)}
                        </p>
                      </div>
                    </div>
                  )}

                  {bootstrap?.settings.newsletterEnabled !== false && (
                    <div className="bl-colophon-sub">
                      <NewsletterBox language={language} variant="compact" />
                    </div>
                  )}
                </div>
              )}
            </section>

            {(post.prevPost || post.nextPost) && (
              <nav className="bl-prev-next" aria-label="Adjacent posts">
                {post.prevPost ? (
                  <Link className="bl-pn-link" to={`/posts/${encodeURIComponent(post.prevPost.slug)}`}>
                    <span className="bl-pn-label"><ArrowLeftIcon size={11} /> <span>{b.post.prevPost}</span></span>
                    <span className="bl-pn-title">{post.prevPost.title}</span>
                  </Link>
                ) : (
                  <div className="bl-pn-link bl-pn-placeholder" aria-hidden="true" />
                )}
                {post.nextPost ? (
                  <Link
                    className="bl-pn-link bl-pn-next"
                    to={`/posts/${encodeURIComponent(post.nextPost.slug)}`}
                  >
                    <span className="bl-pn-label"><span>{b.post.nextPost}</span> <ArrowRightIcon size={11} /></span>
                    <span className="bl-pn-title">{post.nextPost.title}</span>
                  </Link>
                ) : (
                  <div className="bl-pn-link bl-pn-placeholder" aria-hidden="true" />
                )}
              </nav>
            )}

            {post.relatedPosts && post.relatedPosts.length > 0 && (
              <section className="bl-related" aria-labelledby="related-heading">
                <div className="bl-eyebrow" style={{ marginBottom: 14 }}>
                  <i aria-hidden="true" />
                  <span id="related-heading">{r.relatedHeading}</span>
                </div>
                <div className="bl-related-grid">
                  {post.relatedPosts.map(rel => (
                    <Link key={rel.id} className="bl-related-card" to={`/posts/${encodeURIComponent(rel.slug)}`}>
                      <div className="bl-related-meta">
                        {rel.category && <span className="bl-badge">{rel.category.name}</span>}
                        <span>{fmtDate(rel.publishedAt)}</span>
                      </div>
                      <h3 className="bl-related-title">{rel.title}</h3>
                      <div className="bl-related-foot">
                        <span>{b.home.minRead(rel.readingMinutes)}</span>
                        <ArrowRightIcon size={12} />
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {!post.locked && (
              <PostComments
                slug={post.slug}
                language={language}
                allowComments={post.allowComments}
                commentModeration={bootstrap?.settings.commentModeration || 'pre_moderated'}
                quoteRequest={quoteReq}
              />
            )}
          </article>

          {post.toc.length > 0 && (
            <aside className="bl-toc-aside" aria-label={b.post.toc}>
              <h2 className="bl-aside-title">{b.post.toc}</h2>
              <nav className="bl-toc-list">
                {post.toc.map(item => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    data-level={item.level}
                    className={`bl-toc-link${activeHeading === item.id ? ' is-active' : ''}`}
                    onClick={e => {
                      e.preventDefault()
                      document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      setActiveHeading(item.id)
                    }}
                  >
                    {item.text}
                  </a>
                ))}
              </nav>
            </aside>
          )}
        </div>

        <SiteFooter
          language={language}
          bootstrap={bootstrap}
          onCopyEmail={onCopyEmail}
          onCopyWechat={onCopyWechat}
        />
      </div>

      {/* Smart Mobile & Tablet Floating Reading HUD (< 1280px) */}
      <div
        className={`bl-read-hud bl-inline-only${hudVisible && !tocDrawerOpen ? ' is-visible' : ''}`}
        role="toolbar"
        aria-label={r.progressLabel}
      >
        {post.toc.length > 0 && (
          <button
            type="button"
            className="bl-read-hud-btn bl-read-hud-toc"
            aria-label={b.post.toc}
            aria-expanded={tocDrawerOpen}
            onClick={() => setTocDrawerOpen(true)}
          >
            <ListIcon size={14} />
            <span className="bl-read-hud-lbl">{b.post.toc}</span>
          </button>
        )}
        <span className="bl-read-hud-pct" aria-label={r.progressLabel}>
          {String(hudProgress).padStart(2, '0')}%
        </span>
        <button
          type="button"
          className={`bl-read-hud-btn bl-read-hud-font${readingFont !== 'md' ? ' is-accent' : ''}`}
          aria-label={r.fontLabel}
          onClick={onCycleReadingFont}
        >
          {fontCode}
        </button>
        <button
          type="button"
          className={`bl-read-hud-btn${post.liked ? ' is-liked' : ''}`}
          disabled={liking}
          aria-pressed={post.liked}
          aria-label={`${post.liked ? b.post.liked : b.post.like} · ${post.likeCount}`}
          onClick={() => void handleLike()}
        >
          <HeartIcon size={13} filled={post.liked} />
          <span>{post.likeCount}</span>
        </button>
        <a
          href="#comments"
          className="bl-read-hud-btn"
          aria-label={`${b.comments.heading} · ${post.commentCount}`}
          onClick={e => {
            e.preventDefault()
            document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }}
        >
          <CommentIcon size={13} />
          <span>{post.commentCount}</span>
        </a>
        <button
          type="button"
          className={`bl-read-hud-btn${isSaved ? ' is-accent' : ''}`}
          aria-pressed={isSaved}
          aria-label={isSaved ? up.bookmark.saved : up.bookmark.save}
          onClick={handleToggleBookmark}
        >
          <BookmarkOutlineIcon size={13} filled={isSaved} />
        </button>
        <button
          type="button"
          className="bl-read-hud-btn bl-read-hud-share"
          aria-label={b.post.share}
          onClick={openArticleShare}
        >
          <ShareIcon size={13} />
        </button>
        <button
          type="button"
          className="bl-read-hud-btn"
          aria-label={r.backToTop}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <ArrowUpIcon size={13} />
        </button>
      </div>

      {/* Mobile & Tablet Slide-Over / Bottom-Sheet TOC Drawer */}
      {tocDrawerOpen && post.toc.length > 0 && (
        <>
          <div
            className="bl-toc-drawer-backdrop"
            aria-hidden="true"
            onClick={() => setTocDrawerOpen(false)}
          />
          <aside className="bl-toc-drawer" role="dialog" aria-label={b.post.toc}>
            <div className="bl-toc-drawer-head">
              <span className="bl-mobile-toc-title">
                <ListIcon size={14} />
                <span>
                  {b.post.toc} · {String(post.toc.length).padStart(2, '0')}
                </span>
              </span>
              <button
                type="button"
                className="ps-dialog-close"
                aria-label="Close"
                onClick={() => setTocDrawerOpen(false)}
              >
                <CloseIcon size={14} />
              </button>
            </div>
            <nav className="bl-toc-drawer-list">
              {post.toc.map(item => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  data-level={item.level}
                  className={`bl-toc-link${activeHeading === item.id ? ' is-active' : ''}`}
                  onClick={e => {
                    e.preventDefault()
                    setTocDrawerOpen(false)
                    document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    setActiveHeading(item.id)
                  }}
                >
                  {item.text}
                </a>
              ))}
            </nav>
          </aside>
        </>
      )}

      <SelectionToolbar
        containerRef={proseRef}
        language={language}
        onShareQuote={txt => void handleShareQuote(txt)}
        onQuoteComment={
          post.allowComments
            ? txt => {
                quoteIdRef.current += 1
                setQuoteReq({ id: quoteIdRef.current, text: txt })
              }
            : undefined
        }
        onSaveHighlight={txt => {
          const sc = getSyncLibraryCopy(language)
          if (!authUser) {
            toast.info(sc.loginToSaveHighlight, 2800, 'highlight-auth')
            openAuthModal('login')
            return
          }
          void fetch('/api/me/highlights', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              postSlug: post.slug,
              postTitle: post.title,
              quoteText: txt,
            }),
          })
            .then(async r => {
              const json = await r.json().catch(() => ({}))
              if (!r.ok) throw new Error(json?.error || 'failed')
              toast.success(json?.deduplicated ? sc.highlightDupToast : sc.highlightSavedToast, 2600, 'highlight-save')
            })
            .catch(() => {
              toast.error(sc.loadError)
            })
        }}
        onCopyQuote={handleCopyQuote}
      />

      <CiteDialog
        open={citeOpen}
        language={language}
        title={post.title}
        slug={post.slug}
        authorName={post.author?.displayName || bootstrap?.settings.defaultAuthorName || getBrandDisplayName(bootstrap?.settings.siteTitle, language)}
        siteTitle={getBrandDisplayName(bootstrap?.settings.siteTitle, language)}
        url={postCanonicalUrl}
        publishedAt={post.publishedAt || post.createdAt}
        onClose={() => setCiteOpen(false)}
      />

      <TipStoneDialog
        open={tipOpen}
        onClose={() => setTipOpen(false)}
        lang={language}
        targetType="post"
        targetId={post.id}
        targetTitle={post.title}
        economyConfig={ecoCfg}
        userBalance={authUser?.coinBalance ?? null}
        isLoggedIn={Boolean(authUser)}
        onTipped={summary => {
          setPost(cur => (cur ? { ...cur, tipSummary: summary } : cur))
        }}
      />

      <ImageLightbox
        state={lightbox}
        language={language}
        fallbackLabel={cu.imagePreview}
        onChangeIndex={next => setLightbox(cur => (cur ? { ...cur, index: next } : cur))}
        onClose={() => setLightbox(null)}
      />
    </main>
  )
}
