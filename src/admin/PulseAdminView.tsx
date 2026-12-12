import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { ReactionIcon } from '../blog/BlogIcons'
import { toast } from '../components/SwissToast'
import { ArrowRightIcon, ArrowUpRightIcon, CloseIcon } from '../components/SwissIcons'
import {
  adminApi,
  canRole,
  formatAdminTime,
  formatBytes,
  type AdminPost,
  type AdminPulseNote,
  type AdminUser,
  type MediaItem,
} from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'
import { loadWebpOptimizePref, maybeOptimizeImageToWebp } from './imageOptimize'
import '../blog/prose.css'

interface PulseAdminViewProps {
  user: AdminUser
  onOpenPostEditor: (postId: string) => void
}

export function PulseAdminView({ user, onOpenPostEditor }: PulseAdminViewProps) {
  const canManage = canRole(user, ['admin', 'editor'])

  // Quick composer state
  const [contentMd, setContentMd] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [tagsText, setTagsText] = useState('')
  const [pinned, setPinned] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // List & filter state
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all')
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState<AdminPulseNote[]>([])
  const [counts, setCounts] = useState({ published: 0, draft: 0, total: 0 })
  const [loading, setLoading] = useState(true)
  const [rev, setRev] = useState(0)

  // Edit modal & media picker & delete confirm
  const [editNote, setEditNote] = useState<AdminPulseNote | null>(null)
  const [editContent, setEditContent] = useState('')
  const [editTags, setEditTags] = useState('')
  const [editImages, setEditImages] = useState<string[]>([])
  const [editStatus, setEditStatus] = useState<'published' | 'draft'>('published')
  const [editPinned, setEditPinned] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)

  const [mediaTarget, setMediaTarget] = useState<'composer' | 'edit' | null>(null)
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([])
  const [deleteTarget, setDeleteTarget] = useState<AdminPulseNote | null>(null)

  useEffect(() => {
    setLoading(true)
    const qs = new URLSearchParams({ status: statusFilter })
    if (query) qs.set('q', query)
    void adminApi<{ notes: AdminPulseNote[]; counts: typeof counts }>(`/notes?${qs.toString()}`)
      .then(res => {
        setNotes(res.notes)
        setCounts(res.counts)
      })
      .catch(() => toast.error('无法加载脉冲短动态列表'))
      .finally(() => setLoading(false))
  }, [statusFilter, query, rev])

  async function uploadSingleFile(rawFile: File, target: 'composer' | 'edit') {
    setUploading(true)
    try {
      const { file, savedBytes } = await maybeOptimizeImageToWebp(rawFile, loadWebpOptimizePref())
      const form = new FormData()
      form.append('file', file)
      form.append('alt', rawFile.name.replace(/\.[^.]+$/, ''))
      const res = await adminApi<{ media: MediaItem }>('/media', { method: 'POST', body: form })
      if (target === 'composer') {
        setImages(prev => (prev.length < 4 ? [...prev, res.media.url] : prev))
      } else {
        setEditImages(prev => (prev.length < 4 ? [...prev, res.media.url] : prev))
      }
      toast.success(
        savedBytes > 1024
          ? `配图已上传（WebP 省 ${formatBytes(savedBytes)}）`
          : '配图已上传',
      )
    } catch {
      toast.error('图片上传失败，请检查格式或大小')
    } finally {
      setUploading(false)
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>, target: 'composer' | 'edit') {
    const files = Array.from(e.clipboardData?.files ?? []).filter(f => f.type.startsWith('image/'))
    if (!files.length) return
    e.preventDefault()
    for (const f of files.slice(0, 4)) {
      void uploadSingleFile(f, target)
    }
  }

  async function submitComposer(status: 'published' | 'draft') {
    if (!contentMd.trim() || publishing) return
    setPublishing(true)
    try {
      const tags = tagsText
        .split(/[,，\s]+/)
        .map(t => t.replace(/^#+/, '').trim())
        .filter(Boolean)
      await adminApi('/notes', {
        method: 'POST',
        body: JSON.stringify({
          contentMd: contentMd.trim(),
          images,
          tags,
          pinned,
          status,
        }),
      })
      setContentMd('')
      setImages([])
      setTagsText('')
      setPinned(false)
      setRev(r => r + 1)
      toast.success(status === 'published' ? '脉冲已发布上线！' : '已保存为脉冲草稿')
    } catch (err) {
      toast.error(err instanceof ApiError ? `发布失败：${err.code}` : '发布失败')
    } finally {
      setPublishing(false)
    }
  }

  function openEdit(item: AdminPulseNote) {
    setEditNote(item)
    setEditContent(item.contentMd)
    setEditTags(item.tags.join(', '))
    setEditImages([...item.images])
    setEditStatus(item.status)
    setEditPinned(item.pinned)
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault()
    if (!editNote || !editContent.trim()) return
    setSavingEdit(true)
    try {
      const tags = editTags
        .split(/[,，\s]+/)
        .map(t => t.replace(/^#+/, '').trim())
        .filter(Boolean)
      await adminApi(`/notes/${encodeURIComponent(editNote.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          contentMd: editContent.trim(),
          images: editImages,
          tags,
          pinned: editPinned,
          status: editStatus,
        }),
      })
      setEditNote(null)
      setRev(r => r + 1)
      toast.success('脉冲动态已更新')
    } catch {
      toast.error('更新失败')
    } finally {
      setSavingEdit(false)
    }
  }

  async function togglePinQuick(item: AdminPulseNote) {
    try {
      await adminApi(`/notes/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ pinned: !item.pinned }),
      })
      setRev(r => r + 1)
      toast.success(item.pinned ? '已取消置顶' : '已置顶该脉冲')
    } catch {
      toast.error('操作失败')
    }
  }

  async function convertToPost(item: AdminPulseNote) {
    try {
      const res = await adminApi<{ post: AdminPost }>(`/notes/${encodeURIComponent(item.id)}/to-post`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
      toast.success('已生成长文草稿，正在打开文章编辑器…')
      onOpenPostEditor(res.post.id)
    } catch {
      toast.error('转为长文草稿失败')
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await adminApi(`/notes/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' })
      setDeleteTarget(null)
      setRev(r => r + 1)
      toast.success('已删除该条脉冲')
    } catch {
      toast.error('删除失败')
    }
  }

  async function openMediaPicker(target: 'composer' | 'edit') {
    setMediaTarget(target)
    try {
      const res = await adminApi<{ media: MediaItem[] }>('/media?limit=48')
      setMediaItems(res.media || [])
    } catch {
      toast.error('加载媒体库失败')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {canManage && (
        <section className="ac-panel">
          <div className="ac-panel-head">
            <div>
              <h2>极速发布台 · 脉冲短动态 (/notes)</h2>
              <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
                支持标准 Markdown、行内自动识别 #话题、剪贴板粘贴图片自动 WebP 压缩上传，按 ⌘Enter 秒发。
              </p>
            </div>
            <a className="ac-btn" href="/notes" target="_blank" rel="noreferrer">
              <span>预览前台 /notes</span> <ArrowUpRightIcon size={12} />
            </a>
          </div>

          <textarea
            className="ac-textarea"
            rows={4}
            placeholder="写下此刻灵感、折腾手记或新收域名信号… 支持直接粘贴截图，或输入 #话题 自动归类（⌘/Ctrl + Enter 立即发布）"
            value={contentMd}
            onChange={e => setContentMd(e.target.value)}
            onPaste={e => handlePaste(e, 'composer')}
            onKeyDown={e => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault()
                void submitComposer('published')
              }
            }}
          />

          {images.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {images.map((src, idx) => (
                <div
                  key={`${src}-${idx}`}
                  style={{ position: 'relative', width: 88, height: 88, border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-control)', overflow: 'hidden' }}
                >
                  <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <button
                    type="button"
                    className="ac-btn ac-btn-danger"
                    style={{ position: 'absolute', top: 2, right: 2, minHeight: 20, height: 20, padding: '0 6px', borderRadius: 'var(--radius-sm)' }}
                    onClick={() => setImages(prev => prev.filter((_, i) => i !== idx))}
                  >
                    <CloseIcon size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="ac-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                style={{ display: 'none' }}
                onChange={e => {
                  const files = Array.from(e.target.files ?? [])
                  for (const f of files.slice(0, Math.max(0, 4 - images.length))) {
                    void uploadSingleFile(f, 'composer')
                  }
                  e.target.value = ''
                }}
              />
              <button
                type="button"
                className="ac-btn"
                disabled={uploading || images.length >= 4}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? '上传中…' : `+ 上传配图 (${images.length}/4)`}
              </button>
              <button
                type="button"
                className="ac-btn"
                disabled={images.length >= 4}
                onClick={() => void openMediaPicker('composer')}
              >
                媒体库选图
              </button>
              <input
                type="text"
                className="ac-input"
                style={{ width: 210 }}
                placeholder="附加话题（如：域名藏品, 架构）"
                value={tagsText}
                onChange={e => setTagsText(e.target.value)}
              />
              <label className="ac-toggle-row">
                <input
                  type="checkbox"
                  className="sw-switch"
                  checked={pinned}
                  onChange={e => setPinned(e.target.checked)}
                />
                <span>置顶</span>
              </label>
            </div>

            <div className="ac-actions">
              <button
                type="button"
                className="ac-btn"
                disabled={publishing || !contentMd.trim()}
                onClick={() => void submitComposer('draft')}
              >
                存为草稿
              </button>
              <button
                type="button"
                className="ac-btn ac-btn-primary"
                disabled={publishing || uploading || !contentMd.trim()}
                onClick={() => void submitComposer('published')}
              >
                {publishing ? '发布中…' : '立即发布脉冲 (⌘↵)'}
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="ac-panel">
        <div className="ac-toolbar">
          <div className="ac-tabs">
            {(
              [
                ['all', `全部 ${counts.total}`],
                ['published', `已发布 ${counts.published}`],
                ['draft', `草稿 ${counts.draft}`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`ac-tab${statusFilter === k ? ' is-active' : ''}`}
                onClick={() => setStatusFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <form
            onSubmit={e => {
              e.preventDefault()
              setQuery(searchInput.trim())
            }}
            style={{ display: 'flex', gap: 6 }}
          >
            <input
              className="ac-input"
              placeholder="搜索脉冲内容或话题…"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
            />
            <button type="submit" className="ac-btn">
              搜索
            </button>
          </form>
        </div>

        <div className="ac-table-wrap">
          <table className="ac-table">
            <thead>
              <tr>
                <th>状态 / 时间</th>
                <th>脉冲内容与配图</th>
                <th>话题</th>
                <th>点亮</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {!loading && notes.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--muted)' }}>
                    暂无脉冲动态记录。
                  </td>
                </tr>
              )}
              {notes.map(item => (
                <tr key={item.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
                      <span className={`ac-badge${item.status === 'published' ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                        {item.status === 'published' ? '已发布' : '草稿'}
                      </span>
                      {item.pinned && <span className="ac-badge ac-badge-accent">置顶</span>}
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                      {formatAdminTime(item.createdAt)}
                    </div>
                  </td>
                  <td style={{ maxWidth: 440 }}>
                    <div
                      className="md-prose"
                      style={{ fontSize: '0.86rem', maxHeight: 110, overflow: 'hidden' }}
                      dangerouslySetInnerHTML={{ __html: item.contentHtml }}
                    />
                    {item.images.length > 0 && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        {item.images.map((u, i) => (
                          <img
                            key={i}
                            src={u}
                            alt=""
                            style={{ width: 42, height: 42, objectFit: 'cover', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)' }}
                          />
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {item.tags.map(t => (
                        <span key={t} className="ac-badge ac-badge-muted">
                          #{t}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <ReactionIcon kind="insight" size={12} /> {item.likeCount}
                    </span>
                  </td>
                  <td>
                    {canManage && (
                      <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
                        <button type="button" className="ac-btn" onClick={() => openEdit(item)}>
                          编辑
                        </button>
                        <button type="button" className="ac-btn" onClick={() => void togglePinQuick(item)}>
                          {item.pinned ? '取消置顶' : '置顶'}
                        </button>
                        <button
                          type="button"
                          className="ac-btn"
                          title="将此脉冲内容与配图一键扩写为正式长文草稿"
                          onClick={() => void convertToPost(item)}
                        >
                          <span>转长文草稿</span> <ArrowRightIcon size={12} />
                        </button>
                        <button type="button" className="ac-btn ac-btn-danger" onClick={() => setDeleteTarget(item)}>
                          删除
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <AdminModal
        open={Boolean(editNote)}
        title="编辑脉冲短动态"
        width="min(680px, 95vw)"
        onClose={() => setEditNote(null)}
      >
        <form onSubmit={e => void saveEdit(e)}>
          <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="ac-field">
              <label>Markdown 内容</label>
              <textarea
                className="ac-textarea"
                rows={5}
                required
                value={editContent}
                onChange={e => setEditContent(e.target.value)}
                onPaste={e => handlePaste(e, 'edit')}
              />
            </div>

            <div className="ac-field">
              <label>配图 ({editImages.length}/4)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {editImages.map((src, idx) => (
                  <div
                    key={`${src}-${idx}`}
                    style={{ position: 'relative', width: 72, height: 72, border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-control)', overflow: 'hidden' }}
                  >
                    <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <button
                      type="button"
                      className="ac-btn ac-btn-danger"
                      style={{ position: 'absolute', top: 2, right: 2, minHeight: 18, height: 18, padding: '0 5px', borderRadius: 'var(--radius-sm)' }}
                      onClick={() => setEditImages(prev => prev.filter((_, i) => i !== idx))}
                    >
                      <CloseIcon size={10} />
                    </button>
                  </div>
                ))}
                {editImages.length < 4 && (
                  <button type="button" className="ac-btn" onClick={() => void openMediaPicker('edit')}>
                    + 媒体库选图
                  </button>
                )}
              </div>
            </div>

            <div className="ac-form-grid">
              <div className="ac-field">
                <label>话题标签（逗号或空格分隔）</label>
                <input
                  className="ac-input"
                  value={editTags}
                  onChange={e => setEditTags(e.target.value)}
                />
              </div>
              <div className="ac-field">
                <label>状态</label>
                <select
                  className="ac-input"
                  value={editStatus}
                  onChange={e => setEditStatus(e.target.value as 'published' | 'draft')}
                >
                  <option value="published">公开发布</option>
                  <option value="draft">草稿隐藏</option>
                </select>
              </div>
            </div>

            <label className="ac-toggle-row">
              <input
                type="checkbox"
                className="sw-switch"
                checked={editPinned}
                onChange={e => setEditPinned(e.target.checked)}
              />
              <span>置顶该条脉冲</span>
            </label>
          </div>
          <div className="ac-modal-foot">
            <button type="button" className="ac-btn" onClick={() => setEditNote(null)}>
              取消
            </button>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={savingEdit}>
              {savingEdit ? '保存中…' : '保存修改'}
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal
        open={Boolean(mediaTarget)}
        title="从媒体库选择脉冲配图"
        width="min(780px, 95vw)"
        onClose={() => setMediaTarget(null)}
      >
        <div className="ac-modal-body">
          <div className="ac-media-grid">
            {mediaItems.map(item => (
              <button
                key={item.id}
                type="button"
                className="ac-media-card"
                style={{ textAlign: 'left', cursor: 'pointer' }}
                onClick={() => {
                  if (mediaTarget === 'composer') {
                    setImages(prev => (prev.length < 4 ? [...prev, item.url] : prev))
                  } else if (mediaTarget === 'edit') {
                    setEditImages(prev => (prev.length < 4 ? [...prev, item.url] : prev))
                  }
                  setMediaTarget(null)
                }}
              >
                <div className="ac-media-thumb">
                  <img src={item.url} alt={item.alt || item.filename} />
                </div>
                <div className="ac-media-info">
                  <strong>{item.filename}</strong>
                </div>
              </button>
            ))}
          </div>
        </div>
      </AdminModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="删除脉冲动态"
        message="确认永久删除该条脉冲短动态吗？此操作不可撤销。"
        confirmLabel="确认删除"
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
