import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { LANGUAGE_LIST } from '../utils/languages'
import { SwissSelect } from '../components/SwissSelect'
import { SwissDateTimePicker } from '../components/SwissDateTimePicker'
import { toast } from '../components/SwissToast'
import { ArrowLeftIcon, ArrowRightIcon, ArrowUpRightIcon, StatusDotIcon } from '../components/SwissIcons'
import {
  adminApi,
  formatAdminTime,
  formatBytes,
  type AdminCategory,
  type AdminPost,
  type AdminSeries,
  type AdminTag,
  type MediaItem,
  type PostRevision,
} from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'
import { useAdminI18n } from './adminI18n'
import { loadWebpOptimizePref, maybeOptimizeImageToWebp } from './imageOptimize'
import { SwissRichEditor, type SwissRichEditorHandle } from './SwissRichEditor'
import '../blog/prose.css'

interface PostEditorProps {
  postId: string | null
  onBack: () => void
  onSaved: (post: AdminPost) => void
}

const DRAFT_KEY_PREFIX = 'wwwss-post-draft:'

function toLocalDatetimeInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function computeLiveMetrics(md: string) {
  const clean = md.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_~\-|`]/g, ' ')
  const cjk = (clean.match(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]/g) || []).length
  const latin = (clean.replace(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length
  return { words: cjk + latin, minutes: Math.max(1, Math.ceil(cjk / 320 + latin / 220)) }
}

/** LCS-based line-level diff between a historical revision and the current editor text */
function buildLineDiff(oldText: string, newText: string) {
  const a = oldText.split('\n')
  const b = newText.split('\n')
  const n = a.length
  const m = b.length
  const out: Array<{ kind: 'same' | 'del' | 'add'; text: string }> = []

  // Guard against quadratic blowup on huge posts (> 600 lines each)
  if (n * m > 360000) {
    const max = Math.max(n, m)
    for (let i = 0; i < max; i++) {
      if (a[i] === b[i]) out.push({ kind: 'same', text: `  ${a[i] ?? ''}` })
      else {
        if (a[i] !== undefined) out.push({ kind: 'del', text: `- ${a[i]}` })
        if (b[i] !== undefined) out.push({ kind: 'add', text: `+ ${b[i]}` })
      }
    }
    return out
  }

  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: `  ${a[i]}` })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: 'del', text: `- ${a[i]}` })
      i++
    } else {
      out.push({ kind: 'add', text: `+ ${b[j]}` })
      j++
    }
  }
  while (i < n) out.push({ kind: 'del', text: `- ${a[i++]}` })
  while (j < m) out.push({ kind: 'add', text: `+ ${b[j++]}` })
  return out
}

export function PostEditor({ postId, onBack, onSaved }: PostEditorProps) {
  const { language } = useAdminI18n()
  const [loading, setLoading] = useState(Boolean(postId))
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [categories, setCategories] = useState<AdminCategory[]>([])
  const [seriesList, setSeriesList] = useState<AdminSeries[]>([])
  const [existingTags, setExistingTags] = useState<AdminTag[]>([])

  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [excerpt, setExcerpt] = useState('')
  const [contentMd, setContentMd] = useState('')
  const [coverUrl, setCoverUrl] = useState('')
  const [lang, setLang] = useState('zh')
  const [status, setStatus] = useState<'draft' | 'scheduled' | 'published' | 'archived'>('draft')
  const [scheduledLocal, setScheduledLocal] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [seriesId, setSeriesId] = useState('')
  const [seriesOrder, setSeriesOrder] = useState(1)
  const [tagsText, setTagsText] = useState('')
  const [pinned, setPinned] = useState(false)
  const [allowComments, setAllowComments] = useState(true)
  const [seoTitle, setSeoTitle] = useState('')
  const [seoDescription, setSeoDescription] = useState('')
  const [hasAccessPassword, setHasAccessPassword] = useState(false)
  const [accessPassword, setAccessPassword] = useState('')
  const [clearAccessPassword, setClearAccessPassword] = useState(false)
  const [passwordHint, setPasswordHint] = useState('')
  const [newsletterSentAt, setNewsletterSentAt] = useState<string | null>(null)
  const [broadcastConfirmOpen, setBroadcastConfirmOpen] = useState(false)
  const [broadcasting, setBroadcasting] = useState(false)
  const [activeSubCount, setActiveSubCount] = useState<number | null>(null)
  const [revisionSummary, setRevisionSummary] = useState('')
  const [draftRestorable, setDraftRestorable] = useState<string | null>(null)

  const [revisionsOpen, setRevisionsOpen] = useState(false)
  const [revisions, setRevisions] = useState<PostRevision[]>([])
  const [selectedRev, setSelectedRev] = useState<PostRevision | null>(null)
  const [revViewMode, setRevViewMode] = useState<'diff' | 'raw'>('diff')
  const [mediaOpen, setMediaOpen] = useState<'body' | 'cover' | null>(null)
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([])
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false)

  const formRef = useRef<HTMLFormElement>(null)
  const editorRef = useRef<SwissRichEditorHandle>(null)
  const draftKey = `${DRAFT_KEY_PREFIX}${postId || 'new'}`

  const metrics = useMemo(() => computeLiveMetrics(contentMd), [contentMd])

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        title,
        slug,
        excerpt,
        contentMd,
        coverUrl,
        lang,
        status,
        scheduledLocal,
        categoryId,
        seriesId,
        seriesOrder,
        tagsText,
        pinned,
        allowComments,
        seoTitle,
        seoDescription,
        accessPassword,
        clearAccessPassword,
        passwordHint,
      }),
    [
      title,
      slug,
      excerpt,
      contentMd,
      coverUrl,
      lang,
      status,
      scheduledLocal,
      categoryId,
      seriesId,
      seriesOrder,
      tagsText,
      pinned,
      allowComments,
      seoTitle,
      seoDescription,
      accessPassword,
      clearAccessPassword,
      passwordHint,
    ],
  )

  const [savedSnapshot, setSavedSnapshot] = useState<string>(currentSnapshot)
  const isDirty = !loading && currentSnapshot !== savedSnapshot

  useEffect(() => {
    if (!isDirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [isDirty])

  useEffect(() => {
    void adminApi<{ categories: AdminCategory[] }>('/categories')
      .then(res => setCategories(res.categories))
      .catch(() => {})
    void adminApi<{ series: AdminSeries[] }>('/series')
      .then(res => setSeriesList(res.series))
      .catch(() => {})
    void adminApi<{ tags: AdminTag[] }>('/tags')
      .then(res => setExistingTags(res.tags))
      .catch(() => {})
  }, [])

  // Cmd/Ctrl + S quick save shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        formRef.current?.requestSubmit()
      } else if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [fullscreen])

  useEffect(() => {
    if (!postId) {
      setLoading(false)
      const saved = localStorage.getItem(draftKey)
      if (saved) setDraftRestorable(saved)
      return
    }
    setLoading(true)
    adminApi<{ post: AdminPost }>(`/posts/${encodeURIComponent(postId)}`)
      .then(({ post }) => {
        setTitle(post.title)
        setSlug(post.slug)
        setExcerpt(post.excerpt)
        setContentMd(post.contentMd)
        setCoverUrl(post.coverUrl || '')
        setLang(post.lang || 'zh')
        setStatus(post.status)
        setScheduledLocal(toLocalDatetimeInput(post.scheduledAt))
        setCategoryId(post.category?.id || '')
        setSeriesId(post.seriesId || '')
        setSeriesOrder(post.seriesOrder || 1)
        setTagsText(post.tags.map(t => t.name).join(', '))
        setPinned(post.pinned)
        setAllowComments(post.allowComments)
        setSeoTitle(post.seoTitle || '')
        setSeoDescription(post.seoDescription || '')
        setHasAccessPassword(Boolean(post.hasAccessPassword || post.protected))
        setAccessPassword('')
        setClearAccessPassword(false)
        setPasswordHint(post.passwordHint || '')
        setNewsletterSentAt(post.newsletterSentAt || null)
        setSavedSnapshot(
          JSON.stringify({
            title: post.title,
            slug: post.slug,
            excerpt: post.excerpt,
            contentMd: post.contentMd,
            coverUrl: post.coverUrl || '',
            lang: post.lang || 'zh',
            status: post.status,
            scheduledLocal: toLocalDatetimeInput(post.scheduledAt),
            categoryId: post.category?.id || '',
            seriesId: post.seriesId || '',
            seriesOrder: post.seriesOrder || 1,
            tagsText: post.tags.map(t => t.name).join(', '),
            pinned: post.pinned,
            allowComments: post.allowComments,
            seoTitle: post.seoTitle || '',
            seoDescription: post.seoDescription || '',
            accessPassword: '',
            clearAccessPassword: false,
            passwordHint: post.passwordHint || '',
          }),
        )
        const saved = localStorage.getItem(draftKey)
        if (saved && saved !== post.contentMd) setDraftRestorable(saved)
      })
      .catch(() => toast.error('加载文章失败'))
      .finally(() => setLoading(false))
  }, [postId, draftKey])

  useEffect(() => {
    if (loading || !contentMd.trim()) return
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(draftKey, contentMd)
      } catch {
        /* ignore */
      }
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [contentMd, draftKey, loading])

  function appendTagChip(tagName: string) {
    const list = tagsText
      .split(/[,，]/)
      .map(s => s.trim())
      .filter(Boolean)
    if (list.some(item => item.toLowerCase() === tagName.toLowerCase())) return
    setTagsText([...list, tagName].join(', '))
  }

  async function uploadImageFile(
    rawFile: File,
    target: 'body' | 'cover' = 'body',
  ): Promise<{ url: string; alt: string } | null> {
    setUploading(true)
    try {
      const { file, savedBytes } = await maybeOptimizeImageToWebp(rawFile, loadWebpOptimizePref())
      const form = new FormData()
      form.append('file', file)
      form.append('alt', rawFile.name.replace(/\.[^.]+$/, ''))
      const res = await adminApi<{ media: MediaItem }>('/media', { method: 'POST', body: form })
      if (target === 'cover') setCoverUrl(res.media.url)
      toast.success(
        savedBytes > 1024
          ? `图片已上传：${res.media.filename}（WebP 省 ${formatBytes(savedBytes)}）`
          : `图片已上传：${res.media.filename}`,
      )
      return { url: res.media.url, alt: res.media.alt || res.media.filename }
    } catch (err) {
      toast.error(
        err instanceof ApiError && err.code === 'unsupported_media_type'
          ? '仅支持 PNG / JPEG / WebP / GIF / AVIF 图片格式'
          : '图片上传失败，请检查文件大小（≤ 10MB）',
      )
      return null
    } finally {
      setUploading(false)
    }
  }

  async function openMediaPicker(target: 'body' | 'cover') {
    setMediaOpen(target)
    try {
      const res = await adminApi<{ media: MediaItem[] }>('/media?limit=48')
      setMediaItems(res.media)
    } catch {
      /* ignore */
    }
  }

  async function openRevisions() {
    if (!postId) return
    setRevisionsOpen(true)
    try {
      const res = await adminApi<{ revisions: PostRevision[] }>(`/posts/${encodeURIComponent(postId)}/revisions`)
      setRevisions(res.revisions)
      setSelectedRev(res.revisions[0] || null)
    } catch {
      /* ignore */
    }
  }

  async function restoreRevision(revId: string) {
    if (!postId) return
    setSaving(true)
    try {
      const res = await adminApi<{ post: AdminPost }>(
        `/posts/${encodeURIComponent(postId)}/revisions/${encodeURIComponent(revId)}/restore`,
        { method: 'POST' },
      )
      setTitle(res.post.title)
      setExcerpt(res.post.excerpt)
      setContentMd(res.post.contentMd)
      setCoverUrl(res.post.coverUrl || '')
      setSavedSnapshot(
        JSON.stringify({
          title: res.post.title,
          slug: res.post.slug,
          excerpt: res.post.excerpt,
          contentMd: res.post.contentMd,
          coverUrl: res.post.coverUrl || '',
          lang: res.post.lang || 'zh',
          status: res.post.status,
          scheduledLocal: toLocalDatetimeInput(res.post.scheduledAt),
          categoryId: res.post.category?.id || '',
          seriesId: res.post.seriesId || '',
          seriesOrder: res.post.seriesOrder || 1,
          tagsText: res.post.tags.map(t => t.name).join(', '),
          pinned: res.post.pinned,
          allowComments: res.post.allowComments,
          seoTitle: res.post.seoTitle || '',
          seoDescription: res.post.seoDescription || '',
          accessPassword: '',
          clearAccessPassword: false,
          passwordHint: res.post.passwordHint || '',
        }),
      )
      setRevisionsOpen(false)
      toast.success('已回滚到所选历史版本')
      onSaved(res.post)
    } catch {
      toast.error('回滚历史版本失败')
    } finally {
      setSaving(false)
    }
  }

  async function copyPreviewLink() {
    if (!postId) return
    try {
      const res = await adminApi<{ previewPath: string; expiresAt: string }>(
        `/posts/${encodeURIComponent(postId)}/preview-token`,
        { method: 'POST' },
      )
      const fullUrl = `${window.location.origin}${res.previewPath}`
      await navigator.clipboard.writeText(fullUrl)
      toast.success('已复制 24 小时免登录加密预览链接（支持手机实机打开）', 2600)
    } catch {
      toast.error('生成预览链接失败，请先保存文章')
    }
  }

  async function openBroadcastConfirm() {
    if (!postId) return
    setBroadcastConfirmOpen(true)
    try {
      const res = await adminApi<{ counts: { active: number } }>('/subscribers?status=active')
      setActiveSubCount(res.counts.active)
    } catch {
      setActiveSubCount(null)
    }
  }

  async function handleBroadcastNewsletter() {
    if (!postId) return
    setBroadcasting(true)
    try {
      const res = await adminApi<{ queued: number; activeSubscribers: number; newsletterSentAt: string }>(
        `/posts/${encodeURIComponent(postId)}/broadcast`,
        {
          method: 'POST',
          body: JSON.stringify({ force: Boolean(newsletterSentAt) }),
        },
      )
      setNewsletterSentAt(res.newsletterSentAt)
      setBroadcastConfirmOpen(false)
      toast.success(`已为 ${res.queued} 位活跃订阅读者加入异步邮件投递队列`, 3600)
    } catch (err) {
      toast.error(err instanceof ApiError ? `群发失败：${err.code}` : '群发失败')
    } finally {
      setBroadcasting(false)
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !contentMd.trim()) {
      toast.warning('标题和正文不能为空')
      return
    }
    if (status === 'scheduled' && !scheduledLocal) {
      toast.warning('定时发布必须设置发布时间')
      return
    }

    setSaving(true)
    try {
      const tags = tagsText
        .split(/[,，]/)
        .map(s => s.trim())
        .filter(Boolean)
      const payload = {
        title: title.trim(),
        ...(slug.trim() ? { slug: slug.trim() } : {}),
        excerpt: excerpt.trim(),
        contentMd,
        coverUrl: coverUrl.trim(),
        lang,
        status,
        scheduledAt: status === 'scheduled' ? new Date(scheduledLocal).toISOString() : null,
        categoryId: categoryId || null,
        seriesId: seriesId || null,
        seriesOrder: seriesId ? Number(seriesOrder) || 1 : 0,
        tags,
        pinned,
        allowComments,
        seoTitle: seoTitle.trim(),
        seoDescription: seoDescription.trim(),
        passwordHint: passwordHint.trim(),
        ...(accessPassword.trim() ? { accessPassword: accessPassword.trim() } : {}),
        ...(postId && clearAccessPassword ? { clearAccessPassword: true } : {}),
        revisionSummary: revisionSummary.trim(),
      }
      const res = postId
        ? await adminApi<{ post: AdminPost }>(`/posts/${encodeURIComponent(postId)}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await adminApi<{ post: AdminPost }>('/posts', {
            method: 'POST',
            body: JSON.stringify(payload),
          })

      localStorage.removeItem(draftKey)
      setDraftRestorable(null)
      setRevisionSummary('')
      setSlug(res.post.slug)
      setHasAccessPassword(Boolean(res.post.hasAccessPassword || res.post.protected))
      setAccessPassword('')
      setClearAccessPassword(false)
      setNewsletterSentAt(res.post.newsletterSentAt || null)
      setSavedSnapshot(
        JSON.stringify({
          title: title.trim(),
          slug: res.post.slug,
          excerpt: excerpt.trim(),
          contentMd,
          coverUrl: coverUrl.trim(),
          lang,
          status,
          scheduledLocal,
          categoryId,
          seriesId,
          seriesOrder,
          tagsText,
          pinned,
          allowComments,
          seoTitle: seoTitle.trim(),
          seoDescription: seoDescription.trim(),
          accessPassword: '',
          clearAccessPassword: false,
          passwordHint: passwordHint.trim(),
        }),
      )
      const statusLabels: Record<string, string> = {
        published: '已发布',
        draft: '草稿',
        scheduled: '定时发布',
        archived: '已归档',
      }
      toast.success(`文章已保存（${statusLabels[res.post.status] || res.post.status}）`)
      onSaved(res.post)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slug_exists') {
        toast.error('Slug 已被占用，请更换一个唯一的 URL Slug')
      } else {
        toast.error('保存失败，请检查表单字段后重试')
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="ac-panel">正在加载文章…</div>

  const diffLines = selectedRev ? buildLineDiff(selectedRev.contentMd, contentMd) : []

  return (
    <form
      ref={formRef}
      onSubmit={e => void handleSave(e)}
      className={fullscreen ? 'ac-editor-fullscreen' : undefined}
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <div className="ac-toolbar">
        <div className="ac-actions">
          <button
            type="button"
            className="ac-btn"
            onClick={() => {
              if (isDirty) setConfirmLeaveOpen(true)
              else onBack()
            }}
          >
            <ArrowLeftIcon size={12} /> <span>返回文章列表</span>
          </button>
          <button type="button" className="ac-btn" onClick={() => setFullscreen(v => !v)}>
            {fullscreen ? '退出全屏 (ESC)' : '专注全屏'}
          </button>
          {postId && (
            <button type="button" className="ac-btn" onClick={() => void openRevisions()}>
              修订历史
            </button>
          )}
          {postId && (
            <button
              type="button"
              className="ac-btn"
              title="生成 24 小时有效、免登录的实机排版预览链接"
              onClick={() => void copyPreviewLink()}
            >
              复制预览链接
            </button>
          )}
          {slug && status === 'published' && (
            <a className="ac-btn" href={`/posts/${encodeURIComponent(slug)}`} target="_blank" rel="noreferrer">
              <span>查看前台</span> <ArrowUpRightIcon size={12} />
            </a>
          )}
          {postId && status === 'published' && !(hasAccessPassword && !clearAccessPassword) && !accessPassword.trim() && (
            <button
              type="button"
              className="ac-btn"
              disabled={broadcasting}
              onClick={() => void openBroadcastConfirm()}
            >
              {newsletterSentAt ? '已推送通讯（再次群发）' : '推送邮件通讯'}
            </button>
          )}
        </div>

        <div className="ac-actions">
          <input
            type="text"
            className="ac-input"
            style={{ width: 210 }}
            placeholder="本次修订备注（选填）"
            value={revisionSummary}
            onChange={e => setRevisionSummary(e.target.value)}
          />
          {isDirty && (
            <span className="ac-badge ac-badge-accent" title="存在尚未保存的更改">
              <StatusDotIcon size={7} /> <span>未保存</span>
            </span>
          )}
          <button type="submit" className="ac-btn ac-btn-primary" disabled={saving || uploading}>
            {saving ? '保存中…' : '保存文章 (⌘S)'}
          </button>
        </div>
      </div>

      {draftRestorable && (
        <div className="ac-notice" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>检测到本地未保存的草稿缓存，是否恢复？</span>
          <div className="ac-actions">
            <button
              type="button"
              className="ac-btn ac-btn-primary"
              onClick={() => {
                setContentMd(draftRestorable)
                setDraftRestorable(null)
              }}
            >
              恢复草稿
            </button>
            <button
              type="button"
              className="ac-btn"
              onClick={() => {
                localStorage.removeItem(draftKey)
                setDraftRestorable(null)
              }}
            >
              丢弃
            </button>
          </div>
        </div>
      )}

      <div className="ac-editor-layout" style={fullscreen ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <input
            type="text"
            className="ac-input"
            style={{ fontSize: '1.25rem', fontWeight: 700, padding: '12px 14px' }}
            placeholder="输入文章标题…"
            required
            value={title}
            onChange={e => setTitle(e.target.value)}
          />

          <SwissRichEditor
            ref={editorRef}
            language={language}
            value={contentMd}
            onChange={setContentMd}
            uploading={uploading}
            onUploadFile={file => uploadImageFile(file, 'body')}
            onRequestMediaPicker={() => void openMediaPicker('body')}
            statusLeft={`字数 ${metrics.words.toLocaleString()} · 预计阅读 ${metrics.minutes} 分钟 · 标准 Markdown 存储`}
          />
        </div>

        {!fullscreen && (
          <aside className="ac-panel" style={{ gap: 14 }}>
            <h3 style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.78rem', textTransform: 'uppercase' }}>
              发布属性 & SEO
            </h3>

            <div className="ac-field">
              <label>发布状态</label>
              <SwissSelect
                ariaLabel="发布状态"
                value={status}
                onChange={v => setStatus(v as typeof status)}
                options={[
                  { value: 'draft', label: '草稿' },
                  { value: 'published', label: '公开发布' },
                  { value: 'scheduled', label: '定时发布' },
                  { value: 'archived', label: '归档隐藏' },
                ]}
              />
            </div>

            {status === 'scheduled' && (
              <div className="ac-field">
                <label>定时发布时间</label>
                <SwissDateTimePicker
                  language={language}
                  ariaLabel="定时发布时间"
                  placeholder="选择定时发布时间"
                  value={scheduledLocal}
                  onChange={setScheduledLocal}
                />
              </div>
            )}

            <div className="ac-field">
              <label>URL Slug（留空自动生成）</label>
              <input
                type="text"
                className="ac-input"
                placeholder="my-article-slug"
                value={slug}
                onChange={e => setSlug(e.target.value)}
              />
            </div>

            <div className="ac-field">
              <label>分类</label>
              <SwissSelect
                ariaLabel="文章分类"
                value={categoryId}
                onChange={setCategoryId}
                options={[
                  { value: '', label: '未分类' },
                  ...categories.map(c => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>

            <div className="ac-field">
              <label>专栏连载（Series 合集）</label>
              <div style={{ display: 'grid', gridTemplateColumns: seriesId ? '1fr 82px' : '1fr', gap: 8 }}>
                <SwissSelect
                  ariaLabel="专栏连载"
                  value={seriesId}
                  onChange={setSeriesId}
                  options={[
                    { value: '', label: '不归入专栏连载' },
                    ...seriesList.map(s => ({ value: s.id, label: s.title })),
                  ]}
                />
                {seriesId && (
                  <input
                    type="number"
                    min={1}
                    className="ac-input"
                    title="章节序号（从小到大排列）"
                    placeholder="序号"
                    value={seriesOrder}
                    onChange={e => setSeriesOrder(Math.max(1, Number(e.target.value) || 1))}
                  />
                )}
              </div>
            </div>

            <div className="ac-field">
              <label>标签（逗号分隔）</label>
              <input
                type="text"
                className="ac-input"
                placeholder="Architecture, SQLite, Design"
                value={tagsText}
                onChange={e => setTagsText(e.target.value)}
              />
              {existingTags.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                  {existingTags.slice(0, 12).map(t => (
                    <button
                      key={t.id}
                      type="button"
                      className="ac-md-btn"
                      style={{ fontSize: '0.64rem', minHeight: 22 }}
                      onClick={() => appendTagChip(t.name)}
                    >
                      +{t.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ac-field">
              <label>文章语言</label>
              <SwissSelect
                ariaLabel="文章语言"
                value={lang}
                onChange={setLang}
                options={LANGUAGE_LIST.map(l => ({
                  value: l.code,
                  label: `${l.shortLabel} · ${l.nativeName}`,
                }))}
              />
            </div>

            <div className="ac-field">
              <label>封面图 URL</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  className="ac-input"
                  placeholder="/uploads/... 或 https://..."
                  value={coverUrl}
                  onChange={e => setCoverUrl(e.target.value)}
                />
                <button type="button" className="ac-btn" onClick={() => void openMediaPicker('cover')}>
                  选图
                </button>
              </div>
              {coverUrl && (
                <img
                  src={coverUrl}
                  alt="Cover preview"
                  style={{ width: '100%', maxHeight: 120, objectFit: 'cover', border: '1px solid var(--line)', borderRadius: 'var(--radius-control)', marginTop: 4 }}
                />
              )}
            </div>

            <div className="ac-field">
              <label>文章摘要（留空自动提取）</label>
              <textarea
                className="ac-textarea"
                rows={3}
                value={excerpt}
                onChange={e => setExcerpt(e.target.value)}
              />
            </div>

            <label className="ac-toggle-row">
              <input type="checkbox" className="sw-switch" checked={pinned} onChange={e => setPinned(e.target.checked)} />
              <span>置顶该文章</span>
            </label>

            <label className="ac-toggle-row">
              <input
                type="checkbox"
                className="sw-switch"
                checked={allowComments}
                onChange={e => setAllowComments(e.target.checked)}
              />
              <span>允许访客评论</span>
            </label>

            <div
              className="ac-field"
              style={{
                padding: '10px 12px',
                border: '1px solid var(--line-strong)',
                borderRadius: 'var(--radius-control)',
                background: 'var(--bg-elevated)',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <label style={{ margin: 0 }}>阅读口令保护（半私密）</label>
                {hasAccessPassword && !clearAccessPassword && (
                  <button
                    type="button"
                    className="ac-md-btn"
                    style={{ fontSize: '0.66rem', minHeight: 22 }}
                    onClick={() => setClearAccessPassword(true)}
                  >
                    解除口令锁
                  </button>
                )}
                {clearAccessPassword && (
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--accent)' }}>
                    保存后恢复公开
                  </span>
                )}
              </div>
              <input
                type="password"
                className="ac-input"
                placeholder={
                  hasAccessPassword && !clearAccessPassword
                    ? '已启用口令锁（留空保持原口令）'
                    : '留空公开，填写则启用加密锁'
                }
                value={accessPassword}
                onChange={e => {
                  setAccessPassword(e.target.value)
                  if (e.target.value.trim()) setClearAccessPassword(false)
                }}
              />
              <input
                type="text"
                className="ac-input"
                placeholder="口令提示语（如：站长微信号后四位）"
                value={passwordHint}
                onChange={e => setPasswordHint(e.target.value)}
              />
            </div>

            <div className="ac-field">
              <label>SEO 标题（选填）</label>
              <input
                type="text"
                className="ac-input"
                value={seoTitle}
                onChange={e => setSeoTitle(e.target.value)}
              />
            </div>

            <div className="ac-field">
              <label>SEO 描述（选填）</label>
              <textarea
                className="ac-textarea"
                rows={2}
                value={seoDescription}
                onChange={e => setSeoDescription(e.target.value)}
              />
            </div>

            {(() => {
              const effTitle = `${(seoTitle.trim() || title.trim() || '文章标题预览').trim()} · 山色`
              const rawFallbackDesc = (excerpt.trim() || contentMd.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_~\-|`[\]()]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 180)
              const effDesc = seoDescription.trim() || rawFallbackDesc || '输入文章摘要或 SEO 描述后，将在此实时模拟搜索引擎结果卡片…'
              const effUrl = `https://example.com / posts / ${slug.trim() || 'article-slug'}`
              const titleWarn = effTitle.length > 60
              const descWarn = effDesc.length > 160
              return (
                <div className="ac-serp-card" aria-label="搜索引擎 SERP 实时预览">
                  <div className="ac-serp-head">
                    <span>搜索结果预览</span>
                    <span className="ac-serp-meters">
                      <em className={titleWarn ? 'is-warn' : undefined}>T {effTitle.length}/60</em>
                      <em className={descWarn ? 'is-warn' : undefined}>D {effDesc.length}/160</em>
                    </span>
                  </div>
                  <div className="ac-serp-url">{effUrl}</div>
                  <div className="ac-serp-title">{effTitle}</div>
                  <p className="ac-serp-desc">{effDesc}</p>
                </div>
              )
            })()}
          </aside>
        )}
      </div>

      {/* Revisions History Modal (with real backdrop + LCS line-diff comparison) */}
      <AdminModal
        open={revisionsOpen}
        title={`文章修订历史（${revisions.length} 条）`}
        width="min(960px, 95vw)"
        onClose={() => setRevisionsOpen(false)}
      >
        <div className="ac-modal-body ac-rev-layout">
          <div className="ac-rev-list" role="listbox" aria-label="修订版本列表">
            {revisions.length === 0 ? (
              <div className="ac-rev-empty">暂无历史修订记录</div>
            ) : (
              revisions.map((rev, idx) => {
                const versionNum = revisions.length - idx
                const isActive = selectedRev?.id === rev.id
                return (
                  <button
                    key={rev.id}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    className={`ac-rev-item${isActive ? ' is-active' : ''}`}
                    onClick={() => setSelectedRev(rev)}
                  >
                    <div className="ac-rev-item-head">
                      <span className="ac-rev-ver">V{versionNum}</span>
                      <span className="ac-rev-time">{formatAdminTime(rev.createdAt)}</span>
                    </div>
                    <div className="ac-rev-meta">
                      {rev.editorName}
                      {rev.summary ? ` · ${rev.summary}` : ''}
                    </div>
                  </button>
                )
              })
            )}
          </div>

          <div className="ac-rev-pane">
            {selectedRev ? (
              <>
                <div className="ac-rev-head">
                  <div className="ac-rev-title-group">
                    <strong>{selectedRev.title}</strong>
                    {revViewMode === 'diff' && (() => {
                      const adds = diffLines.filter(l => l.kind === 'add').length
                      const dels = diffLines.filter(l => l.kind === 'del').length
                      return (
                        <div className="ac-rev-stats">
                          <span className="ac-rev-stat is-add">+{adds} 行</span>
                          <span className="ac-rev-stat is-del">-{dels} 行</span>
                          {adds === 0 && dels === 0 && (
                            <span className="ac-rev-stat">与当前编辑内容一致</span>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                  <div className="ac-tabs">
                    <button
                      type="button"
                      className={`ac-tab${revViewMode === 'diff' ? ' is-active' : ''}`}
                      onClick={() => setRevViewMode('diff')}
                    >
                      差异对比
                    </button>
                    <button
                      type="button"
                      className={`ac-tab${revViewMode === 'raw' ? ' is-active' : ''}`}
                      onClick={() => setRevViewMode('raw')}
                    >
                      历史全文
                    </button>
                  </div>
                </div>
                {revViewMode === 'diff' ? (
                  <div className="ac-diff-box">
                    {diffLines.map((line, i) => (
                      <div
                        key={i}
                        className={`ac-diff-line${line.kind === 'add' ? ' ac-diff-add' : line.kind === 'del' ? ' ac-diff-del' : ''}`}
                      >
                        {line.text || ' '}
                      </div>
                    ))}
                  </div>
                ) : (
                  <pre className="ac-diff-box" style={{ whiteSpace: 'pre-wrap' }}>
                    {selectedRev.contentMd}
                  </pre>
                )}
                <div className="ac-rev-foot">
                  <span className="ac-rev-foot-hint">
                    <span>当前对比：所选历史版本</span> <ArrowRightIcon size={11} /> <span>编辑器当前草稿</span>
                  </span>
                  <button
                    type="button"
                    className="ac-btn ac-btn-primary"
                    disabled={saving}
                    onClick={() => void restoreRevision(selectedRev.id)}
                  >
                    一键回滚到此版本
                  </button>
                </div>
              </>
            ) : (
              <div className="ac-rev-empty">暂无历史修订记录。</div>
            )}
          </div>
        </div>
      </AdminModal>

      {/* Media Picker Modal */}
      <AdminModal
        open={Boolean(mediaOpen)}
        title={mediaOpen === 'cover' ? '选择文章封面图' : '从媒体库插入图片'}
        width="min(800px, 95vw)"
        onClose={() => setMediaOpen(null)}
      >
        <div className="ac-modal-body">
          {mediaItems.length === 0 ? (
            <p style={{ color: 'var(--muted)' }}>媒体库暂无图片，请先上传。</p>
          ) : (
            <div className="ac-media-grid">
              {mediaItems.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className="ac-media-card"
                  style={{ textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => {
                    if (mediaOpen === 'cover') setCoverUrl(item.url)
                    else editorRef.current?.insertImage(item.url, item.alt || item.filename)
                    setMediaOpen(null)
                  }}
                >
                  <div className="ac-media-thumb">
                    <img src={item.url} alt={item.alt || item.filename} />
                  </div>
                  <div className="ac-media-info">
                    <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.filename}
                    </strong>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </AdminModal>

      <ConfirmDialog
        open={broadcastConfirmOpen}
        title="向活跃读者推送邮件通讯"
        message={
          newsletterSentAt
            ? `本文曾于 ${formatAdminTime(newsletterSentAt)} 推送过邮件通讯。确认再次向全部 ${activeSubCount ?? '…'} 位活跃订阅读者发送吗？`
            : `确认将《${title}》推送至全部 ${activeSubCount ?? '…'} 位已双重确认的活跃订阅读者邮箱吗？（每封邮件均含独立一键退订链接）`
        }
        confirmLabel="确认群发"
        danger={false}
        busy={broadcasting}
        onClose={() => setBroadcastConfirmOpen(false)}
        onConfirm={() => void handleBroadcastNewsletter()}
      />
      <ConfirmDialog
        open={confirmLeaveOpen}
        title="放弃未保存的改动？"
        message="当前文章存在尚未保存的编辑内容。如果现在返回列表，未保存的更改将仅保留在本地浏览器草稿缓存中。确认离开吗？"
        confirmLabel="放弃改动并返回"
        onClose={() => setConfirmLeaveOpen(false)}
        onConfirm={() => {
          setConfirmLeaveOpen(false)
          onBack()
        }}
      />
    </form>
  )
}
