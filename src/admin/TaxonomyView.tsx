import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { ArrowRightIcon, ArrowUpRightIcon, CloseIcon } from '../components/SwissIcons'
import { adminApi, type AdminCategory, type AdminSeries, type AdminTag, type AdminUser } from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'

export function TaxonomyView({ user }: { user: AdminUser }) {
  const isAdmin = user.role === 'admin'
  const [categories, setCategories] = useState<AdminCategory[]>([])
  const [tags, setTags] = useState<AdminTag[]>([])
  const [seriesList, setSeriesList] = useState<AdminSeries[]>([])
  const [catName, setCatName] = useState('')
  const [catSlug, setCatSlug] = useState('')
  const [catDesc, setCatDesc] = useState('')
  const [catOrder, setCatOrder] = useState(0)
  const [tagName, setTagName] = useState('')
  const [mergeSrc, setMergeSrc] = useState('')
  const [mergeDst, setMergeDst] = useState('')
  const [serTitle, setSerTitle] = useState('')
  const [serSlug, setSerSlug] = useState('')
  const [serDesc, setSerDesc] = useState('')
  const [editingCat, setEditingCat] = useState<AdminCategory | null>(null)
  const [editingTag, setEditingTag] = useState<AdminTag | null>(null)
  const [editingSeries, setEditingSeries] = useState<AdminSeries | null>(null)
  const [confirmDel, setConfirmDel] = useState<{ kind: 'cat' | 'tag' | 'series'; id: string; name: string } | null>(null)
  const [rev, setRev] = useState(0)

  useEffect(() => {
    void adminApi<{ categories: AdminCategory[] }>('/categories').then(r => setCategories(r.categories))
    void adminApi<{ tags: AdminTag[] }>('/tags').then(r => setTags(r.tags))
    void adminApi<{ series: AdminSeries[] }>('/series').then(r => setSeriesList(r.series))
  }, [rev])

  async function addCategory(e: FormEvent) {
    e.preventDefault()
    if (!catName.trim()) return
    try {
      await adminApi('/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: catName.trim(),
          ...(catSlug.trim() ? { slug: catSlug.trim() } : {}),
          description: catDesc.trim(),
          sortOrder: Number(catOrder) || 0,
        }),
      })
      setCatName('')
      setCatSlug('')
      setCatDesc('')
      setCatOrder(0)
      toast.success('分类已创建')
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `创建失败：${err.code}` : '创建失败')
    }
  }

  async function saveCategoryEdit(e: FormEvent) {
    e.preventDefault()
    if (!editingCat) return
    try {
      await adminApi(`/categories/${encodeURIComponent(editingCat.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingCat.name.trim(),
          slug: editingCat.slug.trim(),
          description: editingCat.description.trim(),
          sortOrder: Number(editingCat.sortOrder) || 0,
        }),
      })
      setEditingCat(null)
      toast.success('分类已更新')
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `更新失败：${err.code}` : '更新失败')
    }
  }

  async function addTag(e: FormEvent) {
    e.preventDefault()
    if (!tagName.trim()) return
    try {
      await adminApi('/tags', { method: 'POST', body: JSON.stringify({ name: tagName.trim() }) })
      setTagName('')
      toast.success('标签已创建')
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `创建失败：${err.code}` : '创建失败')
    }
  }

  async function saveTagEdit(e: FormEvent) {
    e.preventDefault()
    if (!editingTag) return
    try {
      await adminApi(`/tags/${encodeURIComponent(editingTag.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editingTag.name.trim(), slug: editingTag.slug.trim() }),
      })
      setEditingTag(null)
      toast.success('标签已重命名')
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `重命名失败：${err.code}` : '重命名失败')
    }
  }

  async function addSeries(e: FormEvent) {
    e.preventDefault()
    if (!serTitle.trim()) return
    try {
      await adminApi('/series', {
        method: 'POST',
        body: JSON.stringify({
          title: serTitle.trim(),
          ...(serSlug.trim() ? { slug: serSlug.trim() } : {}),
          description: serDesc.trim(),
          status: 'published',
        }),
      })
      setSerTitle('')
      setSerSlug('')
      setSerDesc('')
      toast.success('专栏连载已创建')
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `创建失败：${err.code}` : '创建失败')
    }
  }

  async function saveSeriesEdit(e: FormEvent) {
    e.preventDefault()
    if (!editingSeries) return
    try {
      await adminApi(`/series/${encodeURIComponent(editingSeries.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editingSeries.title.trim(),
          slug: editingSeries.slug.trim(),
          description: editingSeries.description.trim(),
          status: editingSeries.status,
          sortOrder: Number(editingSeries.sortOrder) || 0,
        }),
      })
      setEditingSeries(null)
      toast.success('专栏连载已更新')
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `更新失败：${err.code}` : '更新失败')
    }
  }

  async function executeDelete() {
    if (!confirmDel) return
    try {
      const endpoint =
        confirmDel.kind === 'cat' ? 'categories' : confirmDel.kind === 'series' ? 'series' : 'tags'
      await adminApi(`/${endpoint}/${encodeURIComponent(confirmDel.id)}`, { method: 'DELETE' })
      toast.success(`已删除「${confirmDel.name}」`)
      setConfirmDel(null)
      setRev(r => r + 1)
    } catch {
      toast.error('删除失败')
    }
  }

  async function mergeTags(e: FormEvent) {
    e.preventDefault()
    if (!mergeSrc || !mergeDst || mergeSrc === mergeDst) return
    try {
      await adminApi('/tags/merge', {
        method: 'POST',
        body: JSON.stringify({ sourceId: mergeSrc, targetId: mergeDst }),
      })
      setMergeSrc('')
      setMergeDst('')
      toast.success('标签已合并')
      setRev(r => r + 1)
    } catch {
      toast.error('合并标签失败')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="ac-panel">
        <div className="ac-panel-head">
          <h2>分类管理 ({categories.length})</h2>
        </div>

        {isAdmin && (
          <form onSubmit={e => void addCategory(e)} className="ac-form-grid">
            <input
              className="ac-input"
              placeholder="分类名称（如：工程架构）"
              required
              value={catName}
              onChange={e => setCatName(e.target.value)}
            />
            <input
              className="ac-input"
              placeholder="Slug（选填，如 engineering）"
              value={catSlug}
              onChange={e => setCatSlug(e.target.value)}
            />
            <input
              className="ac-input"
              placeholder="简介说明（选填）"
              value={catDesc}
              onChange={e => setCatDesc(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="number"
                className="ac-input"
                style={{ width: 96 }}
                placeholder="排序"
                value={catOrder}
                onChange={e => setCatOrder(Number(e.target.value))}
              />
              <button type="submit" className="ac-btn ac-btn-primary">
                + 添加分类
              </button>
            </div>
          </form>
        )}

        <div className="ac-table-wrap">
          <table className="ac-table">
            <thead>
              <tr>
                <th>排序</th>
                <th>名称</th>
                <th>Slug</th>
                <th>文章数</th>
                <th>描述</th>
                {isAdmin && <th>操作</th>}
              </tr>
            </thead>
            <tbody>
              {categories.map(c => (
                <tr key={c.id}>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{c.sortOrder}</td>
                  <td>
                    <strong>{c.name}</strong>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{c.slug}</td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{c.postCount}</td>
                  <td style={{ color: 'var(--muted)' }}>{c.description || '—'}</td>
                  {isAdmin && (
                    <td>
                      <div className="ac-actions">
                        <button type="button" className="ac-btn" onClick={() => setEditingCat(c)}>
                          编辑
                        </button>
                        <button
                          type="button"
                          className="ac-btn ac-btn-danger"
                          onClick={() => setConfirmDel({ kind: 'cat', id: c.id, name: c.name })}
                        >
                          删除
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ac-panel">
        <div className="ac-panel-head">
          <h2>标签管理 ({tags.length})</h2>
        </div>

        <form onSubmit={e => void addTag(e)} style={{ display: 'flex', gap: 8, maxWidth: 420 }}>
          <input
            className="ac-input"
            placeholder="新增标签名…"
            required
            value={tagName}
            onChange={e => setTagName(e.target.value)}
          />
          <button type="submit" className="ac-btn ac-btn-primary">
            + 添加
          </button>
        </form>

        {isAdmin && tags.length >= 2 && (
          <form onSubmit={e => void mergeTags(e)} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
              合并重复标签：
            </span>
            <SwissSelect
              style={{ width: 200 }}
              ariaLabel="选择源标签"
              placeholder="选择源标签（将被移除）"
              value={mergeSrc}
              onChange={setMergeSrc}
              options={[
                { value: '', label: '选择源标签（将被移除）' },
                ...tags.map(t => ({ value: t.id, label: `#${t.name} (${t.postCount})` })),
              ]}
            />
            <span style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--muted)' }} aria-hidden="true">
              <ArrowRightIcon size={13} />
            </span>
            <SwissSelect
              style={{ width: 200 }}
              ariaLabel="选择目标标签"
              placeholder="合并到目标标签"
              value={mergeDst}
              onChange={setMergeDst}
              options={[
                { value: '', label: '合并到目标标签' },
                ...tags.map(t => ({ value: t.id, label: `#${t.name} (${t.postCount})` })),
              ]}
            />
            <button type="submit" className="ac-btn" disabled={!mergeSrc || !mergeDst || mergeSrc === mergeDst}>
              执行合并
            </button>
          </form>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {tags.map(t => (
            <div
              key={t.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 10px',
                border: '1px solid var(--line-strong)',
                borderRadius: 'var(--radius-control)',
                background: 'var(--bg-elevated)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.78rem',
              }}
            >
              <span>
                #{t.name} ({t.postCount})
              </span>
              {isAdmin && (
                <>
                  <button
                    type="button"
                    style={{ color: 'var(--muted)', cursor: 'pointer', border: 0, fontSize: '0.72rem' }}
                    onClick={() => setEditingTag(t)}
                  >
                    改
                  </button>
                  <button
                    type="button"
                    style={{ color: 'var(--danger)', cursor: 'pointer', border: 0 }}
                    aria-label={`Delete ${t.name}`}
                    onClick={() => setConfirmDel({ kind: 'tag', id: t.id, name: `#${t.name}` })}
                  >
                    <CloseIcon size={11} />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Series / Collections Management Panel */}
      <div className="ac-panel">
        <div className="ac-panel-head">
          <h2>专栏连载 Series ({seriesList.length})</h2>
        </div>

        {isAdmin && (
          <form
            onSubmit={e => void addSeries(e)}
            className="ac-taxonomy-add-bar"
          >
            <input
              className="ac-input"
              placeholder="新专栏标题（如 SQLite 架构全解）*"
              required
              value={serTitle}
              onChange={e => setSerTitle(e.target.value)}
            />
            <input
              className="ac-input"
              placeholder="Slug（选填）"
              value={serSlug}
              onChange={e => setSerSlug(e.target.value)}
            />
            <input
              className="ac-input"
              placeholder="专栏导读简介（选填）"
              value={serDesc}
              onChange={e => setSerDesc(e.target.value)}
            />
            <button type="submit" className="ac-btn ac-btn-primary">
              + 创建专栏
            </button>
          </form>
        )}

        <div className="ac-table-wrap">
          <table className="ac-table">
            <thead>
              <tr>
                <th>专栏标题</th>
                <th>Slug</th>
                <th>简介</th>
                <th>收录篇数</th>
                {isAdmin && <th>操作</th>}
              </tr>
            </thead>
            <tbody>
              {seriesList.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 5 : 4} style={{ color: 'var(--muted)' }}>
                    暂无专栏连载，创建后可在文章编辑页将多篇文章编排成有序合集。
                  </td>
                </tr>
              ) : (
                seriesList.map(s => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.title}</strong>
                    </td>
                    <td>
                      <a href={`/series/${encodeURIComponent(s.slug)}`} target="_blank" rel="noreferrer">
                        <code>/series/{s.slug}</code> <ArrowUpRightIcon size={11} />
                      </a>
                    </td>
                    <td style={{ color: 'var(--muted)', maxWidth: 320 }}>{s.description || '—'}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{s.postCount}</td>
                    {isAdmin && (
                      <td>
                        <div className="ac-actions">
                          <button type="button" className="ac-btn" onClick={() => setEditingSeries(s)}>
                            编辑
                          </button>
                          <button
                            type="button"
                            className="ac-btn ac-btn-danger"
                            onClick={() => setConfirmDel({ kind: 'series', id: s.id, name: s.title })}
                          >
                            删除
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Series Modal */}
      <AdminModal
        open={Boolean(editingSeries)}
        title="编辑专栏连载"
        width="min(500px, 94vw)"
        onClose={() => setEditingSeries(null)}
      >
        {editingSeries && (
          <form onSubmit={e => void saveSeriesEdit(e)}>
            <div className="ac-modal-body">
              <div className="ac-field">
                <label>专栏标题</label>
                <input
                  className="ac-input"
                  required
                  value={editingSeries.title}
                  onChange={e => setEditingSeries({ ...editingSeries, title: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>Slug</label>
                <input
                  className="ac-input"
                  required
                  value={editingSeries.slug}
                  onChange={e => setEditingSeries({ ...editingSeries, slug: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>导读简介</label>
                <textarea
                  className="ac-textarea"
                  rows={3}
                  value={editingSeries.description}
                  onChange={e => setEditingSeries({ ...editingSeries, description: e.target.value })}
                />
              </div>
            </div>
            <div className="ac-modal-foot">
              <button type="button" className="ac-btn" onClick={() => setEditingSeries(null)}>
                取消
              </button>
              <button type="submit" className="ac-btn ac-btn-primary">
                保存
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Edit Category Modal */}
      <AdminModal open={Boolean(editingCat)} title="编辑分类" width="min(480px, 94vw)" onClose={() => setEditingCat(null)}>
        {editingCat && (
          <form onSubmit={e => void saveCategoryEdit(e)}>
            <div className="ac-modal-body">
              <div className="ac-field">
                <label>名称</label>
                <input
                  className="ac-input"
                  required
                  value={editingCat.name}
                  onChange={e => setEditingCat({ ...editingCat, name: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>Slug</label>
                <input
                  className="ac-input"
                  required
                  value={editingCat.slug}
                  onChange={e => setEditingCat({ ...editingCat, slug: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>排序权重</label>
                <input
                  type="number"
                  className="ac-input"
                  value={editingCat.sortOrder}
                  onChange={e => setEditingCat({ ...editingCat, sortOrder: Number(e.target.value) })}
                />
              </div>
              <div className="ac-field">
                <label>描述</label>
                <input
                  className="ac-input"
                  value={editingCat.description}
                  onChange={e => setEditingCat({ ...editingCat, description: e.target.value })}
                />
              </div>
            </div>
            <div className="ac-modal-foot">
              <button type="button" className="ac-btn" onClick={() => setEditingCat(null)}>
                取消
              </button>
              <button type="submit" className="ac-btn ac-btn-primary">
                保存
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Edit Tag Modal */}
      <AdminModal open={Boolean(editingTag)} title="编辑标签" width="min(440px, 94vw)" onClose={() => setEditingTag(null)}>
        {editingTag && (
          <form onSubmit={e => void saveTagEdit(e)}>
            <div className="ac-modal-body">
              <div className="ac-field">
                <label>标签名</label>
                <input
                  className="ac-input"
                  required
                  value={editingTag.name}
                  onChange={e => setEditingTag({ ...editingTag, name: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>Slug</label>
                <input
                  className="ac-input"
                  required
                  value={editingTag.slug}
                  onChange={e => setEditingTag({ ...editingTag, slug: e.target.value })}
                />
              </div>
            </div>
            <div className="ac-modal-foot">
              <button type="button" className="ac-btn" onClick={() => setEditingTag(null)}>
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
        open={Boolean(confirmDel)}
        title="确认删除"
        message={
          confirmDel
            ? confirmDel.kind === 'cat'
              ? `删除分类「${confirmDel.name}」不会删除其下文章，仅设为未分类。继续？`
              : confirmDel.kind === 'series'
                ? `删除专栏「${confirmDel.name}」不会删除其下文章，仅解除专栏归属。继续？`
                : `确认删除标签「${confirmDel.name}」？`
            : ''
        }
        confirmLabel="确认删除"
        onConfirm={executeDelete}
        onClose={() => setConfirmDel(null)}
      />
    </div>
  )
}
