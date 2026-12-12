import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { adminApi, formatAdminTime, type AdminPageItem, type MediaItem } from './adminApi'
import { ConfirmDialog } from './AdminModal'
import { useAdminI18n } from './adminI18n'
import { SwissRichEditor } from './SwissRichEditor'
import '../blog/prose.css'

export function PagesView() {
  const { language } = useAdminI18n()
  const [pages, setPages] = useState<AdminPageItem[]>([])
  const [editing, setEditing] = useState<Partial<AdminPageItem> | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<AdminPageItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [rev, setRev] = useState(0)

  useEffect(() => {
    void adminApi<{ pages: AdminPageItem[] }>('/pages').then(res => setPages(res.pages))
  }, [rev])

  async function uploadPageImage(file: File): Promise<{ url: string; alt: string } | null> {
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('alt', file.name.replace(/\.[^.]+$/, ''))
      const res = await adminApi<{ media: MediaItem }>('/media', { method: 'POST', body: form })
      toast.success(`图片已上传：${res.media.filename}`)
      return { url: res.media.url, alt: res.media.alt || res.media.filename }
    } catch {
      toast.error('图片上传失败，请检查文件格式与大小')
      return null
    } finally {
      setUploading(false)
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      const payload = {
        slug: (editing.slug || '').trim().toLowerCase(),
        title: (editing.title || '').trim(),
        contentMd: editing.contentMd || '',
        status: editing.status || 'draft',
        showInNav: Boolean(editing.showInNav),
        navOrder: Number(editing.navOrder || 0) || 0,
        seoDescription: editing.seoDescription || '',
      }
      if (editing.id) {
        await adminApi(`/pages/${encodeURIComponent(editing.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      } else {
        await adminApi('/pages', { method: 'POST', body: JSON.stringify(payload) })
      }
      setEditing(null)
      toast.success('独立页面已保存')
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存独立页面失败')
    } finally {
      setSaving(false)
    }
  }

  async function executeDelete() {
    if (!confirmDelete) return
    try {
      await adminApi(`/pages/${encodeURIComponent(confirmDelete.id)}`, { method: 'DELETE' })
      toast.success(`已删除页面 /${confirmDelete.slug}`)
      setConfirmDelete(null)
      setRev(r => r + 1)
    } catch {
      toast.error('删除页面失败')
    }
  }

  if (editing) {
    return (
      <form className="ac-panel" onSubmit={e => void handleSave(e)}>
        <div className="ac-panel-head">
          <h2>{editing.id ? `编辑页面：/${editing.slug}` : '新建独立页面'}</h2>
          <div className="ac-actions">
            <button type="button" className="ac-btn" onClick={() => setEditing(null)}>
              取消
            </button>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={saving}>
              {saving ? '保存中…' : '保存页面'}
            </button>
          </div>
        </div>

        <div className="ac-form-grid">
          <div className="ac-field">
            <label>页面标题</label>
            <input
              className="ac-input"
              required
              value={editing.title || ''}
              onChange={e => setEditing({ ...editing, title: e.target.value })}
            />
          </div>
          <div className="ac-field">
            <label>URL Slug（如 about / links）</label>
            <input
              className="ac-input"
              required
              value={editing.slug || ''}
              onChange={e => setEditing({ ...editing, slug: e.target.value })}
            />
          </div>
          <div className="ac-field">
            <label>发布状态</label>
            <SwissSelect
              ariaLabel="页面发布状态"
              value={editing.status || 'draft'}
              onChange={v => setEditing({ ...editing, status: v as 'draft' | 'published' })}
              options={[
                { value: 'draft', label: '草稿' },
                { value: 'published', label: '公开发布' },
              ]}
            />
          </div>
          <div className="ac-field">
            <label>导航排序权重</label>
            <input
              type="number"
              className="ac-input"
              value={editing.navOrder ?? 10}
              onChange={e => setEditing({ ...editing, navOrder: Number(e.target.value) })}
            />
          </div>
          <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
            <label>SEO 描述（选填）</label>
            <input
              className="ac-input"
              value={editing.seoDescription || ''}
              onChange={e => setEditing({ ...editing, seoDescription: e.target.value })}
            />
          </div>
        </div>

        <label className="ac-toggle-row">
          <input
            type="checkbox"
            className="sw-switch"
            checked={Boolean(editing.showInNav)}
            onChange={e => setEditing({ ...editing, showInNav: e.target.checked })}
          />
          <span>发布后自动展示在全站顶部导航栏</span>
        </label>

        <SwissRichEditor
          language={language}
          value={editing.contentMd || ''}
          onChange={nextMd => setEditing(cur => (cur ? { ...cur, contentMd: nextMd } : cur))}
          uploading={uploading}
          onUploadFile={uploadPageImage}
          placeholder="开始编写独立页面内容… 默认可视化编辑，自动保存为标准 Markdown。"
          minHeight={440}
        />
      </form>
    )
  }

  return (
    <div className="ac-panel">
      <div className="ac-panel-head">
        <h2>自定义独立页面（如 /about、/links）</h2>
        <button
          type="button"
          className="ac-btn ac-btn-primary"
          onClick={() => setEditing({ status: 'draft', showInNav: true, navOrder: 10, contentMd: '' })}
        >
          + 新建页面
        </button>
      </div>
      <div className="ac-table-wrap">
        <table className="ac-table">
          <thead>
            <tr>
              <th>标题</th>
              <th>路径</th>
              <th>状态</th>
              <th>顶部导航</th>
              <th>更新于</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {pages.map(pg => (
              <tr key={pg.id}>
                <td>
                  <strong>{pg.title}</strong>
                </td>
                <td style={{ fontFamily: 'var(--font-mono)' }}>/{pg.slug}</td>
                <td>
                  <span className={`ac-badge${pg.status === 'published' ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                    {pg.status === 'published' ? '已发布' : '草稿'}
                  </span>
                </td>
                <td>{pg.showInNav ? `显示 (#${pg.navOrder})` : '隐藏'}</td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                  {formatAdminTime(pg.updatedAt)}
                </td>
                <td>
                  <div className="ac-actions">
                    <button type="button" className="ac-btn" onClick={() => setEditing(pg)}>
                      编辑
                    </button>
                    {pg.status === 'published' && (
                      <a className="ac-btn" href={`/${encodeURIComponent(pg.slug)}`} target="_blank" rel="noreferrer">
                        访问
                      </a>
                    )}
                    <button type="button" className="ac-btn ac-btn-danger" onClick={() => setConfirmDelete(pg)}>
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="确认删除独立页面"
        message={confirmDelete ? `确认永久删除页面「${confirmDelete.title}」(/${confirmDelete.slug})？` : ''}
        confirmLabel="永久删除"
        onConfirm={executeDelete}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  )
}
