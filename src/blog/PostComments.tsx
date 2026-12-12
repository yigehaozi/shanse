import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { type Language } from '../utils/constants'
import { BLOG_I18N } from '../utils/i18n-blog'
import { api, ApiError, GuestbookAvatar } from '../guestbook/shared'
import { useAuth } from '../auth/AuthContext'
import { emitRewardToast, notifyEconomyChanged, useEconomyConfig } from '../economy/economyApi'
import { getFloorStyleClass, StyledUserName } from '../economy/UserCosmetics'
import { formatCurrencyName } from '../utils/i18n-economy'
import { RoleBadge } from '../components/RoleBadge'
import { UidBadge } from '../components/UidBadge'
import { toast } from '../components/SwissToast'
import { SwissPowCaptcha, type SwissPowCaptchaHandle } from '../components/SwissPowCaptcha'
import { isPowScopeRequired } from '../components/powSolver'
import { getPowUiCopy, isPowErrorCode, translatePowError } from '../components/powUiI18n'
import { AiAssistantAvatar, AiAssistantIcon, ArrowRightIcon, ArrowUpRightIcon, UserIcon } from '../components/SwissIcons'
import { AiThinkingCard, useAiInvocationPoller } from '../components/AiThinkingCard'
import { getAiUiCopy, resolveAiTriggerFeedback, type PendingAiInvocation } from '../utils/i18n-ai'
import EmojiPicker from '../guestbook/EmojiPicker'
import { hydrateSwissEmojisInHtml } from '../guestbook/swissEmojis'
import { Link } from '../router'
import { fetchPostComments, submitPostComment } from './api'
import { UserCardTrigger, type UserCardTarget } from './UserHoverCard'
import type { PublicComment } from './types'

const COMMENTER_STORAGE_KEY = 'wwwss-commenter-v1'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface SignedCommentCopy {
  memberHint: string
  staffInstant: string
  accountLink: string
  guestPrompt: string
  signInBtn: string
}

const SIGNED_COMMENT_COPY: Record<Language, SignedCommentCopy> = {
  zh: {
    memberHint: '已自动复用当前登录身份',
    staffInstant: '员工身份 · 发送后直接展示',
    accountLink: '个人中心',
    guestPrompt: '可直接游客留言，或登录账号以社区身份回复',
    signInBtn: '登录账号',
  },
  'zh-TW': {
    memberHint: '已自動使用目前登入身分',
    staffInstant: '團隊身分 · 送出後直接顯示',
    accountLink: '個人中心',
    guestPrompt: '可直接以訪客留言，或登入帳號以社群身分回覆',
    signInBtn: '登入帳號',
  },
  en: {
    memberHint: 'Posting with your signed-in account',
    staffInstant: 'Staff identity · publishes immediately',
    accountLink: 'Account',
    guestPrompt: 'Comment as a guest below, or sign in to use your profile',
    signInBtn: 'Sign in',
  },
  ja: {
    memberHint: 'ログイン中のアカウント情報を使用します',
    staffInstant: 'スタッフ権限 · 投稿後すぐに表示',
    accountLink: 'アカウント',
    guestPrompt: 'ゲストとして投稿するか、ログインしてプロフィールで返信できます',
    signInBtn: 'ログイン',
  },
  ko: {
    memberHint: '로그인한 계정 정보를 자동으로 사용합니다',
    staffInstant: '운영진 권한 · 작성 즉시 표시',
    accountLink: '내 계정',
    guestPrompt: '게스트로 작성하거나 로그인하여 프로필로 댓글을 남길 수 있습니다',
    signInBtn: '로그인',
  },
  ru: {
    memberHint: 'Используется ваш текущий аккаунт',
    staffInstant: 'Команда · публикуется сразу',
    accountLink: 'Профиль',
    guestPrompt: 'Можно написать как гость или войти под своим аккаунтом',
    signInBtn: 'Войти',
  },
  fr: {
    memberHint: 'Publication avec votre compte connecté',
    staffInstant: 'Équipe · publication immédiate',
    accountLink: 'Compte',
    guestPrompt: 'Commentez en tant qu’invité ou connectez-vous avec votre profil',
    signInBtn: 'Connexion',
  },
  de: {
    memberHint: 'Verwendet dein angemeldetes Konto',
    staffInstant: 'Team · erscheint sofort',
    accountLink: 'Konto',
    guestPrompt: 'Als Gast kommentieren oder mit deinem Konto anmelden',
    signInBtn: 'Anmelden',
  },
  es: {
    memberHint: 'Publicando con tu cuenta iniciada',
    staffInstant: 'Equipo · se publica al instante',
    accountLink: 'Cuenta',
    guestPrompt: 'Comenta como invitado o inicia sesión con tu perfil',
    signInBtn: 'Iniciar sesión',
  },
  pt: {
    memberHint: 'Publicando com sua conta conectada',
    staffInstant: 'Equipe · publicado imediatamente',
    accountLink: 'Conta',
    guestPrompt: 'Comente como visitante ou entre para usar seu perfil',
    signInBtn: 'Entrar',
  },
}

const commentTime = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function safeRandomUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function loadSavedCommenter(): { name: string; email: string; website: string } {
  try {
    const raw = localStorage.getItem(COMMENTER_STORAGE_KEY)
    if (!raw) return { name: '', email: '', website: '' }
    const parsed = JSON.parse(raw)
    return {
      name: typeof parsed?.name === 'string' ? parsed.name.slice(0, 32) : '',
      email: typeof parsed?.email === 'string' ? parsed.email.slice(0, 254) : '',
      website: typeof parsed?.website === 'string' ? parsed.website.slice(0, 256) : '',
    }
  } catch {
    return { name: '', email: '', website: '' }
  }
}

interface PostCommentsProps {
  slug: string
  language: Language
  allowComments: boolean
  commentModeration: 'pre_moderated' | 'auto_publish'
  quoteRequest?: { id: number; text: string } | null
}

export function PostComments({
  slug,
  language,
  allowComments,
  commentModeration,
  quoteRequest,
}: PostCommentsProps) {
  const b = BLOG_I18N[language].comments
  const sc = SIGNED_COMMENT_COPY[language] || SIGNED_COMMENT_COPY.en
  const ecoCfg = useEconomyConfig()
  const ecoSym = ecoCfg?.currencySymbol || 'SS'
  const aiCopy = getAiUiCopy(language)
  const { user, powCaptcha, aiConfig, openAuthModal, refreshUnread } = useAuth()
  const isStaffUser = Boolean(user && user.role !== 'member')
  const powRequired = isPowScopeRequired(powCaptcha, 'comment', Boolean(user))
  const powRef = useRef<SwissPowCaptchaHandle | null>(null)
  const [powToken, setPowToken] = useState<string | null>(null)
  const [powHighlight, setPowHighlight] = useState(false)
  const [comments, setComments] = useState<PublicComment[]>([])
  const [pendingAi, setPendingAi] = useState<PendingAiInvocation[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [highlightId, setHighlightId] = useState<string>('')
  const [replyTarget, setReplyTarget] = useState<{ id: string; parentId: string | null; name: string } | null>(
    null,
  )

  const initialSaved = useRef(loadSavedCommenter())
  const [name, setName] = useState(initialSaved.current.name)
  const [email, setEmail] = useState(initialSaved.current.email)
  const [website, setWebsite] = useState(initialSaved.current.website)
  const [body, setBody] = useState('')
  const [notifyReplies, setNotifyReplies] = useState(false)
  const [hp, setHp] = useState('')
  const [seed, setSeed] = useState(safeRandomUUID)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [profileHint, setProfileHint] = useState('')
  const [previewMode, setPreviewMode] = useState(false)
  const [previewHtml, setPreviewHtml] = useState('')
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [revision, setRevision] = useState(0)

  const handTypedName = useRef(Boolean(initialSaved.current.name))
  const reqRef = useRef({ fingerprint: '', id: '' })
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const emojiWrapRef = useRef<HTMLDivElement>(null)
  const lastQuoteIdRef = useRef(0)

  useEffect(() => {
    if (!quoteRequest || quoteRequest.id === lastQuoteIdRef.current || !allowComments) return
    lastQuoteIdRef.current = quoteRequest.id
    setPreviewMode(false)
    const quoted = quoteRequest.text
      .split('\n')
      .map(l => `> ${l}`)
      .join('\n')
    setBody(prev => (prev.trim() ? `${prev.trimEnd()}\n\n${quoted}\n\n` : `${quoted}\n\n`))
    window.setTimeout(() => {
      textareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      textareaRef.current?.focus()
    }, 60)
  }, [quoteRequest, allowComments])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    fetchPostComments(slug, controller.signal)
      .then(res => {
        if (controller.signal.aborted) return
        setComments(res.comments)
        setPendingAi(res.pendingAiInvocations || [])
        setTotal(res.total)
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [slug, revision])

  // Deep-link #comment-<id> highlight & smooth scroll
  useEffect(() => {
    if (loading || !comments.length) return
    const hash = window.location.hash
    if (!hash.startsWith('#comment-')) return
    const id = hash.slice('#comment-'.length)
    const el = document.getElementById(`comment-${id}`)
    if (el) {
      setHighlightId(id)
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [loading, comments.length])

  // Close emoji picker on outside click or Escape
  useEffect(() => {
    if (!emojiOpen) return
    const onDown = (e: PointerEvent) => {
      if (!emojiWrapRef.current?.contains(e.target as Node)) setEmojiOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEmojiOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [emojiOpen])

  const effectiveName = user ? [...(user.displayName || user.username)].slice(0, 32).join('') : name.trim()
  const effectiveEmail = user ? (user.email || '').trim() : email.trim()
  const effectiveSeed = user && UUID_RE.test(user.id) ? user.id : seed

  // Gravatar profile lookup (guest only)
  useEffect(() => {
    if (user) return
    setAvatarUrl(null)
    setProfileHint('')
    const trimmed = email.trim()
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const res = await api<{ name: string | null; avatarUrl: string | null }>('/profile', {
          method: 'POST',
          body: JSON.stringify({ email: trimmed }),
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setAvatarUrl(res.avatarUrl)
        if (!handTypedName.current && res.name) {
          setName(res.name)
          setProfileHint(`Gravatar · ${res.name}`)
        }
      } catch {
        /* optional */
      }
    }, 500)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [email, user])

  useEffect(() => {
    if (!previewMode) return
    let cancelled = false
    void import('./markdown').then(m => {
      if (!cancelled) setPreviewHtml(hydrateSwissEmojisInHtml(m.renderClientCommentMarkdown(body), language))
    })
    return () => {
      cancelled = true
    }
  }, [previewMode, body])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (sending) return

    const cleanName = effectiveName
    const cleanEmail = effectiveEmail
    const cleanWebsite = user ? '' : website.trim()
    const cleanBody = body.trim()

    if (!cleanName || [...cleanName].length > 32) {
      toast.error(b.invalidName)
      return
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.error(b.invalidEmail)
      return
    }
    if (cleanWebsite && !/^https?:\/\//i.test(cleanWebsite)) {
      toast.error(b.invalidWebsite)
      return
    }
    if (!cleanBody || [...cleanBody].length > 2000) {
      toast.error(b.invalidBody)
      return
    }
    if (powRequired && powToken === null) {
      toast.warning(getPowUiCopy(language).toastRequired, undefined, 'pow-req')
      setPowHighlight(true)
      window.setTimeout(() => setPowHighlight(false), 900)
      return
    }

    const payload = {
      name: cleanName,
      email: cleanEmail,
      website: cleanWebsite,
      body: cleanBody,
      seed: effectiveSeed,
      parentId: replyTarget ? replyTarget.parentId || replyTarget.id : null,
      replyToId: replyTarget ? replyTarget.id : null,
      notifyReplies: Boolean(notifyReplies && cleanEmail),
      hp,
    }
    const fp = JSON.stringify(payload)
    if (reqRef.current.fingerprint !== fp) {
      reqRef.current = { fingerprint: fp, id: safeRandomUUID() }
    }

    setSending(true)
    setEmojiOpen(false)
    try {
      const result = await submitPostComment(slug, {
        ...payload,
        requestId: reqRef.current.id,
        ...(powToken ? { powToken } : {}),
      })
      powRef.current?.reset()
      if (!user) {
        try {
          localStorage.setItem(
            COMMENTER_STORAGE_KEY,
            JSON.stringify({ name: cleanName, email: cleanEmail, website: cleanWebsite }),
          )
        } catch {
          /* ignore */
        }
      }
      setBody('')
      setPreviewMode(false)
      setReplyTarget(null)
      if (!user) setSeed(safeRandomUUID())
      reqRef.current = { fingerprint: '', id: '' }
      if (result.status === 'published') {
        if (result.coinReward?.awarded && result.coinReward.delta > 0) {
          emitRewardToast({
            message: b.postedPublished,
            delta: result.coinReward.delta,
            unit: formatCurrencyName(language, ecoCfg),
            icon: 'coin',
          })
          notifyEconomyChanged()
        } else {
          toast.success(b.postedPublished)
        }
        const aiFb = resolveAiTriggerFeedback(result.aiTrigger, language, ecoSym)
        if (aiFb) {
          if (aiFb.kind === 'info') toast.info(aiFb.message)
          else toast.warning(aiFb.message)
        }
        if ((result.aiTrigger?.coinCost || 0) > 0) {
          notifyEconomyChanged()
        }
        setRevision(r => r + 1)
      } else {
        toast.info(b.postedPending, 4200)
      }
    } catch (err) {
      powRef.current?.reset()
      if (err instanceof ApiError && isPowErrorCode(err.code)) {
        toast.error(translatePowError(language, err.code))
      } else {
        toast.error(err instanceof ApiError && err.code === 'rate_limited' ? b.rateLimited : b.failed)
      }
    } finally {
      setSending(false)
    }
  }

  const [dismissedAiIds, setDismissedAiIds] = useState<Record<string, true>>({})
  const handleDismissCommentAi = useCallback((id: string) => {
    setDismissedAiIds((prev) => ({ ...prev, [id]: true }))
  }, [])

  const handleCommentAiResolved = useCallback(() => {
    setRevision(r => r + 1)
    void refreshUnread()
    notifyEconomyChanged()
  }, [refreshUnread])

  useAiInvocationPoller(pendingAi, language, handleCommentAiResolved, ecoSym)

  const startReply = (c: PublicComment) => {
    setReplyTarget({ id: c.id, parentId: c.parentId, name: c.name })
    if ((c.isAiReply || c.authorKind === 'ai') && aiConfig?.scenes.comments && !body.trim()) {
      setBody('@ai ')
    }
    textareaRef.current?.focus()
    textareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <section className="bl-comments" id="comments" aria-labelledby="comments-heading">
      <div className="bl-comments-head">
        <h2 id="comments-heading">{b.heading}</h2>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--muted)' }}>
          {b.count(total)}
        </span>
      </div>

      {allowComments ? (
        <form className="bl-comment-form rr-block" onSubmit={e => void handleSubmit(e)}>
          {replyTarget && (
            <div className="bl-form-bar" style={{ paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
              <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--accent)' }}>
                {b.replyingTo(replyTarget.name)}
              </strong>
              <button type="button" className="bl-tag-chip" onClick={() => setReplyTarget(null)}>
                {b.cancelReply}
              </button>
            </div>
          )}

          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            className="bl-hp"
            value={hp}
            onChange={e => setHp(e.target.value)}
            aria-hidden="true"
          />

          {user ? (
            <div className="bl-comment-identity">
              <div className="bl-comment-ident-left">
                <GuestbookAvatar seed={effectiveSeed} avatarUrl={user.avatarUrl || null} frame={user.avatarFrame} size={34} />
                <div className="bl-comment-ident-info">
                  <div className="bl-comment-ident-row">
                    <strong className="bl-comment-ident-name">{effectiveName}</strong>
                    <RoleBadge role={user.role} language={language} compact />
                    {user.uid ? (
                      <UidBadge
                        uid={user.uid}
                        isVanity={user.isVanityUid}
                        label={user.uidLabel}
                        size="sm"
                        language={language}
                      />
                    ) : null}
                  </div>
                  <div className="bl-comment-ident-sub">
                    <span>@{user.username}</span>
                    <span aria-hidden="true">·</span>
                    <span>{isStaffUser ? sc.staffInstant : sc.memberHint}</span>
                  </div>
                </div>
              </div>
              <Link to="/me" className="bl-comment-ident-link">
                <span>{sc.accountLink}</span>
                <ArrowUpRightIcon size={11} />
              </Link>
            </div>
          ) : (
            <>
              <div className="bl-comment-guest-bar">
                <span className="bl-comment-guest-hint">{sc.guestPrompt}</span>
                <button
                  type="button"
                  className="bl-comment-ident-link"
                  onClick={() => openAuthModal('login')}
                >
                  <UserIcon size={12} />
                  <span>{sc.signInBtn}</span>
                </button>
              </div>
              <div className="bl-comment-fields">
                <label className="bl-field">
                  <span>
                    {b.nameLabel} * {profileHint && <em style={{ color: 'var(--accent)', fontStyle: 'normal' }}>· {profileHint}</em>}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <GuestbookAvatar seed={seed} avatarUrl={avatarUrl} size={36} />
                    <input
                      type="text"
                      className="bl-input"
                      required
                      maxLength={32}
                      value={name}
                      placeholder={b.namePlaceholder}
                      onChange={e => {
                        handTypedName.current = true
                        setName(e.target.value)
                      }}
                    />
                  </div>
                </label>
                <label className="bl-field">
                  <span>{b.emailLabel}</span>
                  <input
                    type="email"
                    className="bl-input"
                    maxLength={254}
                    value={email}
                    placeholder={b.emailPlaceholder}
                    onChange={e => setEmail(e.target.value)}
                  />
                </label>
                <label className="bl-field">
                  <span>{b.websiteLabel}</span>
                  <input
                    type="url"
                    className="bl-input"
                    maxLength={256}
                    value={website}
                    placeholder={b.websitePlaceholder}
                    onChange={e => setWebsite(e.target.value)}
                  />
                </label>
              </div>
            </>
          )}

          <div className="bl-form-bar" ref={emojiWrapRef}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className={`bl-tag-chip${!previewMode ? ' is-active' : ''}`}
                onClick={() => setPreviewMode(false)}
              >
                {b.edit}
              </button>
              <button
                type="button"
                className={`bl-tag-chip${previewMode ? ' is-active' : ''}`}
                onClick={() => setPreviewMode(true)}
              >
                {b.preview}
              </button>
              <button
                type="button"
                className={`bl-tag-chip${emojiOpen ? ' is-active' : ''}`}
                onClick={() => setEmojiOpen(v => !v)}
                aria-expanded={emojiOpen}
                aria-label="Emoji"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" aria-hidden="true">
                  <rect x="1.5" y="1.5" width="13" height="13" />
                  <path d="M5.5 6v.5M10.5 6v.5M5 10.2c.9.9 2 .3 3 .3s2.1.6 3-.3" />
                </svg>
              </button>
              {aiConfig?.scenes.comments && (
                <button
                  type="button"
                  className="bl-tag-chip ai-quick-btn"
                  title={
                    !user
                      ? aiCopy.quickBtnLoginTip
                      : aiConfig.coinCost > 0
                        ? aiCopy.quickBtnTipPaid(aiConfig.displayName, aiConfig.coinCost, ecoSym)
                        : aiCopy.quickBtnTipFree(aiConfig.displayName)
                  }
                  onClick={() => {
                    if (!user) {
                      toast.info(aiCopy.quickBtnLoginTip)
                      openAuthModal('login')
                      return
                    }
                    const token = '@ai '
                    setPreviewMode(false)
                    const ta = textareaRef.current
                    if (ta) {
                      const start = ta.selectionStart ?? body.length
                      const end = ta.selectionEnd ?? body.length
                      const next = body.slice(0, start) + token + body.slice(end)
                      setBody(next)
                      requestAnimationFrame(() => {
                        ta.focus()
                        const pos = start + token.length
                        ta.setSelectionRange(pos, pos)
                      })
                    } else {
                      setBody(prev => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`)
                    }
                  }}
                >
                  <AiAssistantIcon size={12} />
                  <span>{aiCopy.quickBtn}</span>
                </button>
              )}
            </div>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--muted)' }}>
              {b.markdownHint} · {[...body].length}/2000
            </span>
            {emojiOpen && (
              <div className="bl-comment-emoji-layer">
                <EmojiPicker
                  language={language}
                  onSelect={val => {
                    setBody(prev => prev + val)
                    setEmojiOpen(false)
                    textareaRef.current?.focus()
                  }}
                />
              </div>
            )}
          </div>

          {previewMode ? (
            <div
              className="md-prose md-prose-comment"
              style={{
                minHeight: 112,
                padding: '10px 12px',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-control)',
                background: 'var(--surface)',
              }}
              dangerouslySetInnerHTML={{ __html: previewHtml || '<p>—</p>' }}
            />
          ) : (
            <textarea
              ref={textareaRef}
              className="bl-textarea"
              required
              maxLength={2000}
              value={body}
              placeholder={b.writePlaceholder}
              onChange={e => setBody(e.target.value)}
              onKeyDown={e => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  void handleSubmit(e as unknown as FormEvent)
                }
              }}
            />
          )}

          {powRequired && (
            <SwissPowCaptcha
              ref={powRef}
              scope="comment"
              lang={language}
              compact
              disabled={sending}
              highlighted={powHighlight}
              onTokenChange={setPowToken}
            />
          )}

          <div className="bl-form-bar">
            <label className="bl-check">
              <input
                type="checkbox"
                checked={notifyReplies}
                disabled={!effectiveEmail}
                onChange={e => setNotifyReplies(e.target.checked)}
              />
              <span>{b.notifyLabel}</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {commentModeration === 'pre_moderated' && !isStaffUser && (
                <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{b.reviewPending}</span>
              )}
              <button type="submit" className="ps-btn-primary" disabled={sending}>
                {sending ? b.sending : b.submit}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="bl-notice">{b.closed}</div>
      )}

      {loading && comments.length === 0 ? (
        <div className="bl-skeleton-row" style={{ padding: '16px 0' }}>
          <div className="bl-skel-bar" style={{ width: '40%' }} />
          <div className="bl-skel-bar" style={{ width: '85%' }} />
        </div>
      ) : comments.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>{b.empty}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {comments.map(comment => {
            const isAi = Boolean(comment.isAiReply || comment.authorKind === 'ai')
            const isStaff = !isAi && (comment.isAdminReply || comment.authorKind === 'staff')
            const isMember = !isAi && !isStaff && comment.authorKind === 'member' && Boolean(comment.authorUsername)
            const threadPendingAi = pendingAi.filter(inv => inv.parentId === comment.id || inv.sourceId === comment.id)
            const commentTarget: UserCardTarget = isStaff
              ? {
                  kind: 'author',
                  handle: comment.authorUsername || comment.staffUsername || 'admin',
                  uid: comment.authorUid ?? null,
                  isVanityUid: comment.authorIsVanityUid,
                  displayName: comment.name,
                  avatarUrl: comment.avatarUrl,
                  seed: comment.seed,
                  role: comment.staffRole || 'admin',
                  website: comment.website,
                }
              : isMember
                ? {
                    kind: 'member',
                    handle: comment.authorUsername!,
                    uid: comment.authorUid ?? null,
                    isVanityUid: comment.authorIsVanityUid,
                    displayName: comment.name,
                    avatarUrl: comment.avatarUrl,
                    seed: comment.seed,
                    role: 'member',
                    website: comment.website,
                  }
                : {
                    kind: 'visitor',
                    handle: comment.name,
                    scope: 'visitor',
                    displayName: comment.name,
                    avatarUrl: comment.avatarUrl,
                    seed: comment.seed,
                    website: comment.website,
                  }
            const commentCardUrl = isStaff
              ? `/authors/${encodeURIComponent(comment.authorUsername || comment.staffUsername || 'admin')}`
              : isMember
                ? `/u/${encodeURIComponent(comment.authorUsername!)}`
                : `/u/${encodeURIComponent(comment.name)}?scope=visitor`

            return (
              <article
                key={comment.id}
                id={`comment-${comment.id}`}
                className={[
                  'bl-comment-item',
                  highlightId === comment.id ? 'is-target' : '',
                  isAi ? 'is-ai-reply' : '',
                  !isAi ? getFloorStyleClass(comment.floorStyle) : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <header className="bl-comment-head">
                  <div className="bl-comment-author">
                    {isAi ? (
                      <UserCardTrigger
                        language={language}
                        user={{
                          kind: 'member',
                          handle: 'ai',
                          displayName: comment.name,
                          role: 'ai',
                          seed: 'system-ai-assistant',
                        }}
                      >
                        <Link to="/u/ai" aria-label={comment.name} style={{ display: 'inline-flex', lineHeight: 0 }}>
                          <AiAssistantAvatar size={32} />
                        </Link>
                      </UserCardTrigger>
                    ) : (
                      <UserCardTrigger user={commentTarget} language={language}>
                        <Link
                          to={commentCardUrl}
                          aria-label={comment.name}
                          style={{ display: 'inline-flex', lineHeight: 0 }}
                        >
                          <GuestbookAvatar seed={comment.seed} avatarUrl={comment.avatarUrl} frame={comment.avatarFrame} size={32} />
                        </Link>
                      </UserCardTrigger>
                    )}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {isAi ? (
                          <UserCardTrigger
                            language={language}
                            user={{
                              kind: 'member',
                              handle: 'ai',
                              displayName: comment.name,
                              role: 'ai',
                              seed: 'system-ai-assistant',
                            }}
                          >
                            <Link
                              to="/u/ai"
                              style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink)' }}
                            >
                              {comment.name}
                            </Link>
                          </UserCardTrigger>
                        ) : (
                          <UserCardTrigger user={commentTarget} language={language}>
                            <Link
                              to={commentCardUrl}
                              style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink)' }}
                            >
                              <StyledUserName name={comment.name} nameStyle={comment.nameStyle} />
                            </Link>
                          </UserCardTrigger>
                        )}
                        {!isAi && comment.website && (
                          <a
                            href={comment.website}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="bl-badge is-compact"
                            title={comment.website}
                          >
                            <ArrowUpRightIcon size={11} />
                          </a>
                        )}
                        {isAi && <RoleBadge role="ai" language={language} compact />}
                        {isAi && comment.aiModel && <span className="ai-model-chip">{comment.aiModel}</span>}
                        {isStaff && (
                          <RoleBadge role={comment.staffRole || 'admin'} language={language} compact />
                        )}
                        {isMember && (
                          <RoleBadge role="member" language={language} compact />
                        )}
                      </div>
                      <time
                        dateTime={comment.createdAt}
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}
                      >
                        {commentTime.format(new Date(comment.createdAt))}
                      </time>
                    </div>
                  </div>
                  {allowComments && (
                    <button type="button" className="bl-tag-chip" onClick={() => startReply(comment)}>
                      {b.reply}
                    </button>
                  )}
                </header>

                <div
                  className="md-prose md-prose-comment"
                  dangerouslySetInnerHTML={{ __html: hydrateSwissEmojisInHtml(comment.bodyHtml, language) }}
                />

                {(comment.replies.length > 0 || threadPendingAi.length > 0) && (
                  <div className="bl-comment-replies">
                    {comment.replies.map(reply => {
                      const replyIsAi = Boolean(reply.isAiReply || reply.authorKind === 'ai')
                      const replyIsStaff = !replyIsAi && (reply.isAdminReply || reply.authorKind === 'staff')
                      const replyIsMember = !replyIsAi && !replyIsStaff && reply.authorKind === 'member' && Boolean(reply.authorUsername)
                      const replyTargetCard: UserCardTarget = replyIsStaff
                        ? {
                            kind: 'author',
                            handle: reply.authorUsername || reply.staffUsername || 'admin',
                            uid: reply.authorUid ?? null,
                            isVanityUid: reply.authorIsVanityUid,
                            displayName: reply.name,
                            avatarUrl: reply.avatarUrl,
                            seed: reply.seed,
                            role: reply.staffRole || 'admin',
                            website: reply.website,
                          }
                        : replyIsMember
                          ? {
                              kind: 'member',
                              handle: reply.authorUsername!,
                              uid: reply.authorUid ?? null,
                              isVanityUid: reply.authorIsVanityUid,
                              displayName: reply.name,
                              avatarUrl: reply.avatarUrl,
                              seed: reply.seed,
                              role: 'member',
                              website: reply.website,
                            }
                          : {
                              kind: 'visitor',
                              handle: reply.name,
                              scope: 'visitor',
                              displayName: reply.name,
                              avatarUrl: reply.avatarUrl,
                              seed: reply.seed,
                              website: reply.website,
                            }
                      const replyCardUrl = replyIsStaff
                        ? `/authors/${encodeURIComponent(reply.authorUsername || reply.staffUsername || 'admin')}`
                        : replyIsMember
                          ? `/u/${encodeURIComponent(reply.authorUsername!)}`
                          : `/u/${encodeURIComponent(reply.name)}?scope=visitor`

                      return (
                        <div
                          key={reply.id}
                          id={`comment-${reply.id}`}
                          className={`bl-comment-reply-card${highlightId === reply.id ? ' is-target' : ''}${replyIsAi ? ' is-ai-reply' : ''}`}
                        >
                          <header className="bl-comment-head">
                            <div className="bl-comment-author">
                              {replyIsAi ? (
                                <UserCardTrigger
                                  language={language}
                                  user={{
                                    kind: 'member',
                                    handle: 'ai',
                                    displayName: reply.name,
                                    role: 'ai',
                                    seed: 'system-ai-assistant',
                                  }}
                                >
                                  <Link to="/u/ai" aria-label={reply.name} style={{ display: 'inline-flex', lineHeight: 0 }}>
                                    <AiAssistantAvatar size={26} />
                                  </Link>
                                </UserCardTrigger>
                              ) : (
                                <UserCardTrigger user={replyTargetCard} language={language}>
                                  <Link
                                    to={replyCardUrl}
                                    aria-label={reply.name}
                                    style={{ display: 'inline-flex', lineHeight: 0 }}
                                  >
                                    <GuestbookAvatar seed={reply.seed} avatarUrl={reply.avatarUrl} frame={reply.avatarFrame} size={26} />
                                  </Link>
                                </UserCardTrigger>
                              )}
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  {replyIsAi ? (
                                    <UserCardTrigger
                                      language={language}
                                      user={{
                                        kind: 'member',
                                        handle: 'ai',
                                        displayName: reply.name,
                                        role: 'ai',
                                        seed: 'system-ai-assistant',
                                      }}
                                    >
                                      <Link
                                        to="/u/ai"
                                        style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink)' }}
                                      >
                                        {reply.name}
                                      </Link>
                                    </UserCardTrigger>
                                  ) : (
                                    <UserCardTrigger user={replyTargetCard} language={language}>
                                      <Link
                                        to={replyCardUrl}
                                        style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink)' }}
                                      >
                                        {reply.name}
                                      </Link>
                                    </UserCardTrigger>
                                  )}
                                  {!replyIsAi && reply.website && (
                                    <a
                                      href={reply.website}
                                      target="_blank"
                                      rel="noopener noreferrer nofollow"
                                      className="bl-badge is-compact"
                                      title={reply.website}
                                    >
                                      <ArrowUpRightIcon size={10} />
                                    </a>
                                  )}
                                  {replyIsAi && <RoleBadge role="ai" language={language} compact />}
                                  {replyIsAi && reply.aiModel && <span className="ai-model-chip">{reply.aiModel}</span>}
                                  {replyIsStaff && (
                                    <RoleBadge role={reply.staffRole || 'admin'} language={language} compact />
                                  )}
                                  {replyIsMember && (
                                    <RoleBadge role="member" language={language} compact />
                                  )}
                                  {reply.replyToName && (() => {
                                    const rtIsAi = reply.replyToAuthorKind === 'ai'
                                    const rtIsStaff = !rtIsAi && reply.replyToAuthorKind === 'staff' && Boolean(reply.replyToAuthorUsername)
                                    const rtIsMember = !rtIsAi && reply.replyToAuthorKind === 'member' && Boolean(reply.replyToAuthorUsername)
                                    const rtHref = rtIsStaff
                                      ? `/authors/${encodeURIComponent(reply.replyToAuthorUsername!)}`
                                      : rtIsMember
                                        ? `/u/${encodeURIComponent(reply.replyToAuthorUsername!)}`
                                        : `/u/${encodeURIComponent(reply.replyToName)}?scope=visitor`
                                    return (
                                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                        <ArrowRightIcon size={10} />{' '}
                                        {rtIsAi ? (
                                          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>@{reply.replyToName}</span>
                                        ) : (
                                          <UserCardTrigger
                                            language={language}
                                            user={
                                              rtIsStaff
                                                ? { kind: 'author', handle: reply.replyToAuthorUsername!, displayName: reply.replyToName }
                                                : rtIsMember
                                                  ? { kind: 'member', handle: reply.replyToAuthorUsername!, displayName: reply.replyToName }
                                                  : { kind: 'visitor', handle: reply.replyToName, scope: 'visitor', displayName: reply.replyToName }
                                            }
                                          >
                                            <Link
                                              to={rtHref}
                                              style={{ color: 'var(--ink-soft)', fontWeight: 600 }}
                                            >
                                              @{reply.replyToName}
                                            </Link>
                                          </UserCardTrigger>
                                        )}
                                      </span>
                                    )
                                  })()}
                                </div>
                                <time
                                  dateTime={reply.createdAt}
                                  style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--muted)' }}
                                >
                                  {commentTime.format(new Date(reply.createdAt))}
                                </time>
                              </div>
                            </div>
                            {allowComments && (
                              <button type="button" className="bl-tag-chip" onClick={() => startReply(reply)}>
                                {b.reply}
                              </button>
                            )}
                          </header>
                          <div
                            className="md-prose md-prose-comment"
                            dangerouslySetInnerHTML={{ __html: hydrateSwissEmojisInHtml(reply.bodyHtml, language) }}
                          />
                        </div>
                      )
                    })}
                    {threadPendingAi
                      .filter(inv => !dismissedAiIds[inv.id])
                      .map(inv => (
                        <AiThinkingCard
                          key={inv.id}
                          invocation={inv}
                          language={language}
                          variant="comment"
                          symbol={ecoSym}
                          onDismiss={handleDismissCommentAi}
                        />
                      ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
