import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { toast } from '../components/SwissToast'
import { adminApi, formatBytes, type MediaItem } from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'
import {
  loadWebpOptimizePref,
  maybeOptimizeImageToWebp,
  saveWebpOptimizePref,
} from './imageOptimize'

export function MediaView() {
  const [items, setItems] = useState<MediaItem[]>([])
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [unusedOnly, setUnusedOnly] = useState(false)
  const [autoWebp, setAutoWebp] = useState(loadWebpOptimizePref)
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [editingAlt, setEditingAlt] = useState<MediaItem | null>(null)
  const [altDraft, setAltDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<MediaItem | null>(null)
  const [cleanupPreview, setCleanupPreview] = useState<{ count: number; freedBytes: number } | null>(null)
  const [cleaning, setCleaning] = useState(false)
  const [rev, setRev] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const qs = new URLSearchParams({ q: query, offset: String(offset), limit: '30' })
    void adminApi<{ media: MediaItem[]; hasMore: boolean }>(`/media?${qs}`).then(r => {
      setItems(prev => (offset === 0 ? r.media : [...prev, ...r.media]))
      setHasMore(r.hasMore)
    })
  }, [query, offset, rev])

  async function uploadFiles(files: FileList | File[]) {
    setUploading(true)
    let okCount = 0
    let totalSaved = 0
    try {
      for (const rawFile of Array.from(files)) {
        const { file, savedBytes } = await maybeOptimizeImageToWebp(rawFile, autoWebp)
        totalSaved += savedBytes
        const form = new FormData()
        form.append('file', file)
        form.append('alt', rawFile.name.replace(/\.[^.]+$/, ''))
        await adminApi('/media', { method: 'POST', body: form })
        okCount += 1
      }
      toast.success(
        totalSaved > 1024
          ? `成功上传 ${okCount} 张图片（WebP 已自动瘦身 ${formatBytes(totalSaved)}）`
          : `成功上传 ${okCount} 张图片`,
      )
      setOffset(0)
      setRev(r => r + 1)
    } catch (err) {
      toast.error(
        err instanceof ApiError && err.code === 'unsupported_media_type'
          ? '仅允许上传 PNG / JPEG / WebP / GIF / AVIF 图片'
          : '上传失败，单文件不可超过 10MB',
      )
    } finally {
      setUploading(false)
    }
  }

  async function copyText(val: string, label: string) {
    try {
      await navigator.clipboard.writeText(val)
      toast.success(`已复制 ${label}`, 2000)
    } catch {
      toast.error('剪贴板写入失败')
    }
  }

  async function saveAlt(e: FormEvent) {
    e.preventDefault()
    if (!editingAlt) return
    try {
      await adminApi(`/media/${encodeURIComponent(editingAlt.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ alt: altDraft.trim() }),
      })
      setEditingAlt(null)
      toast.success('图片 Alt 描述已更新')
      setOffset(0)
      setRev(r => r + 1)
    } catch {
      toast.error('更新 Alt 描述失败')
    }
  }

  async function executeDelete() {
    if (!confirmDelete) return
    try {
      await adminApi(`/media/${encodeURIComponent(confirmDelete.id)}`, { method: 'DELETE' })
      setConfirmDelete(null)
      toast.success('媒体文件已删除')
      setOffset(0)
      setRev(r => r + 1)
    } catch {
      toast.error('删除媒体文件失败')
    }
  }

  async function inspectUnusedCleanup() {
    setCleaning(true)
    try {
      const res = await adminApi<{ count: number; freedBytes: number }>('/media/cleanup-unused', {
        method: 'POST',
        body: JSON.stringify({ dryRun: true }),
      })
      if (res.count === 0) {
        toast.info('当前媒体库没有可清理的未引用图片')
      } else {
        setCleanupPreview({ count: res.count, freedBytes: res.freedBytes })
      }
    } catch {
      toast.error('扫描未引用媒体失败')
    } finally {
      setCleaning(false)
    }
  }

  async function executeUnusedCleanup() {
    setCleaning(true)
    try {
      const res = await adminApi<{ deleted: number; freedBytes: number }>('/media/cleanup-unused', {
        method: 'POST',
        body: JSON.stringify({}),
      })
      setCleanupPreview(null)
      toast.success(`已清理 ${res.deleted} 张未引用图片，释放 ${formatBytes(res.freedBytes)} 空间`)
      setOffset(0)
      setRev(r => r + 1)
    } catch {
      toast.error('清理未引用图片失败')
    } finally {
      setCleaning(false)
    }
  }

  const displayed = unusedOnly ? items.filter(i => i.refCount === 0) : items

  return (
    <div className="ac-panel">
      <div className="ac-panel-head">
        <h2>本地媒体库 ({displayed.length})</h2>
        <div className="ac-actions">
          <label className="ac-toggle-row" style={{ marginRight: 6 }} title="上传 PNG/JPEG 时自动转为高质量 WebP（≤2400px）">
            <input
              type="checkbox"
              className="sw-switch"
              checked={autoWebp}
              onChange={e => {
                setAutoWebp(e.target.checked)
                saveWebpOptimizePref(e.target.checked)
              }}
            />
            <span>自动优化 WebP</span>
          </label>
          <button
            type="button"
            className="ac-btn ac-btn-danger"
            disabled={cleaning || uploading}
            onClick={() => void inspectUnusedCleanup()}
          >
            {cleaning ? '扫描中…' : '一键清理未引用'}
          </button>
          <button
            type="button"
            className="ac-btn ac-btn-primary"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? '上传中…' : '+ 上传图片'}
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            hidden
            onChange={e => {
              if (e.target.files?.length) void uploadFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
      </div>

      <div className="ac-toolbar">
        <div className="ac-tabs">
          <button
            type="button"
            className={`ac-tab${!unusedOnly ? ' is-active' : ''}`}
            onClick={() => setUnusedOnly(false)}
          >
            全部图片 ({items.length})
          </button>
          <button
            type="button"
            className={`ac-tab${unusedOnly ? ' is-active' : ''}`}
            onClick={() => setUnusedOnly(true)}
          >
            仅看未引用 ({items.filter(i => i.refCount === 0).length})
          </button>
        </div>

        <form
          onSubmit={e => {
            e.preventDefault()
            setOffset(0)
            setQuery(search.trim())
          }}
          style={{ display: 'flex', gap: 6 }}
        >
          <input
            type="search"
            className="ac-input"
            style={{ width: 220 }}
            placeholder="搜索文件名或 Alt 描述…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <button type="submit" className="ac-btn">
            搜索
          </button>
        </form>
      </div>

      <div
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault()
          if (e.dataTransfer.files?.length) void uploadFiles(e.dataTransfer.files)
        }}
        style={{
          padding: 16,
          border: '1px dashed var(--line-strong)',
          borderRadius: 'var(--radius-control)',
          background: 'var(--bg-elevated)',
          textAlign: 'center',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.76rem',
          color: 'var(--muted)',
        }}
      >
        将图片拖拽至此区域即可上传（支持 PNG / JPEG / WebP / GIF / AVIF，单张 ≤ 10MB，自动魔数安全校验）
      </div>

      {displayed.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>暂无匹配的图片。</p>
      ) : (
        <div className="ac-media-grid">
          {displayed.map(item => (
            <div key={item.id} className="ac-media-card">
              <div className="ac-media-thumb">
                <img src={item.url} alt={item.alt || item.filename} loading="lazy" />
              </div>
              <div className="ac-media-info">
                <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.filename}
                </strong>
                {item.alt && (
                  <span style={{ fontSize: '0.74rem', color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    ALT: {item.alt}
                  </span>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--muted)' }}>
                  <span>
                    {item.width && item.height
                      ? `${item.width}×${item.height}`
                      : item.mimeType.replace('image/', '').toUpperCase()}{' '}
                    · {formatBytes(item.sizeBytes)}
                  </span>
                  <span className={`ac-badge${item.refCount > 0 ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                    {item.refCount > 0 ? `引用 ${item.refCount}` : '未引用'}
                  </span>
                </div>
                <div className="ac-actions">
                  <button type="button" className="ac-btn" onClick={() => void copyText(item.url, 'URL')}>
                    URL
                  </button>
                  <button
                    type="button"
                    className="ac-btn"
                    onClick={() => void copyText(`![${item.alt || item.filename}](${item.url})`, 'Markdown')}
                  >
                    MD
                  </button>
                  <button
                    type="button"
                    className="ac-btn"
                    onClick={() => {
                      setEditingAlt(item)
                      setAltDraft(item.alt || '')
                    }}
                  >
                    ALT
                  </button>
                  <button type="button" className="ac-btn ac-btn-danger" onClick={() => setConfirmDelete(item)}>
                    删
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {hasMore && (
        <div>
          <button type="button" className="ac-btn" onClick={() => setOffset(items.length)}>
            加载更多
          </button>
        </div>
      )}

      <AdminModal open={Boolean(editingAlt)} title="编辑图片 Alt 描述" width="min(460px, 94vw)" onClose={() => setEditingAlt(null)}>
        {editingAlt && (
          <form onSubmit={e => void saveAlt(e)}>
            <div className="ac-modal-body">
              <div className="ac-field">
                <label>替代文本 (Alt，提升无障碍与 SEO)</label>
                <input
                  className="ac-input"
                  maxLength={240}
                  autoFocus
                  value={altDraft}
                  onChange={e => setAltDraft(e.target.value)}
                />
              </div>
            </div>
            <div className="ac-modal-foot">
              <button type="button" className="ac-btn" onClick={() => setEditingAlt(null)}>
                取消
              </button>
              <button type="submit" className="ac-btn ac-btn-primary">
                保存
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="确认删除媒体文件"
        message={
          confirmDelete
            ? confirmDelete.refCount > 0
              ? `图片「${confirmDelete.filename}」正被 ${confirmDelete.refCount} 处文章/页面引用！删除后前台图片将无法加载，仍要继续？`
              : `确认永久删除图片「${confirmDelete.filename}」？`
            : ''
        }
        confirmLabel="永久删除"
        onConfirm={executeDelete}
        onClose={() => setConfirmDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(cleanupPreview)}
        title="确认一键清理未引用图片"
        message={
          cleanupPreview
            ? `扫描发现 ${cleanupPreview.count} 张未被任何文章、页面、专栏、动态、友链或头像引用的图片，共可释放 ${formatBytes(cleanupPreview.freedBytes)} 磁盘空间。确认永久删除？`
            : ''
        }
        confirmLabel="确认清理"
        busy={cleaning}
        onConfirm={() => void executeUnusedCleanup()}
        onClose={() => setCleanupPreview(null)}
      />
    </div>
  )
}
