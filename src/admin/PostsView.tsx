import { useEffect, useState, type FormEvent } from 'react'
import type { PostSummary } from '../blog/types'
import { CommentIcon, EyeIcon, HeartIcon } from '../blog/BlogIcons'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { adminApi, formatAdminTime, type AdminCategory, type AdminUser } from './adminApi'
import { ConfirmDialog } from './AdminModal'
import { PostEditor } from './PostEditor'

interface PostsViewProps {
  user: AdminUser
  initialCreate?: boolean
  initialEditId?: string | null
  onConsumedCreate?: () => void
  onConsumedEdit?: () => void
}

type PostStatusFilter = 'all' | 'published' | 'draft' | 'scheduled' | 'archived'

export function PostsView({
  user,
  initialCreate = false,
  initialEditId = null,
  onConsumedCreate,
  onConsumedEdit,
}: PostsViewProps) {
  const [editingId, setEditingId] = useState<string | 'new' | null>(
    initialCreate ? 'new' : initialEditId || null,
  )
  const [status, setStatus] = useState<PostStatusFilter>('all')
  const [category, setCategory] = useState('')
  const [categories, setCategories] = useState<AdminCategory[]>([])
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const [posts, setPosts] = useState<PostSummary[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [counts, setCounts] = useState({ draft: 0, scheduled: 0, published: 0, archived: 0 })
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const [confirmDelete, setConfirmDelete] = useState<PostSummary | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [batchBusy, setBatchBusy] = useState(false)
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false)

  const canCreate = user.role === 'admin' || user.role === 'editor'

  useEffect(() => {
    setSelectedIds(new Set())
  }, [status, category, query, revision, editingId])

  useEffect(() => {
    void adminApi<{ categories: AdminCategory[] }>('/categories')
      .then(r => setCategories(r.categories))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (initialCreate) {
      setEditingId('new')
      onConsumedCreate?.()
    }
  }, [initialCreate, onConsumedCreate])

  useEffect(() => {
    if (initialEditId) {
      setEditingId(initialEditId)
      onConsumedEdit?.()
    }
  }, [initialEditId, onConsumedEdit])

  useEffect(() => {
    if (editingId) return
    setLoading(true)
    const qs = new URLSearchParams({ status, category, q: query, offset: String(offset), limit: '25' })
    adminApi<{ posts: PostSummary[]; counts: typeof counts; hasMore: boolean }>(`/posts?${qs}`)
      .then(res => {
        setPosts(prev => (offset === 0 ? res.posts : [...prev, ...res.posts]))
        setCounts(res.counts)
        setHasMore(res.hasMore)
      })
      .finally(() => setLoading(false))
  }, [editingId, status, category, query, offset, revision])

  async function togglePin(post: PostSummary) {
    try {
      await adminApi(`/posts/${encodeURIComponent(post.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ pinned: !post.pinned, saveRevision: false }),
      })
      toast.success(post.pinned ? '已取消文章置顶' : '文章已置顶')
      setOffset(0)
      setRevision(r => r + 1)
    } catch {
      toast.error('置顶操作失败')
    }
  }

  async function executeDelete() {
    if (!confirmDelete) return
    try {
      await adminApi(`/posts/${encodeURIComponent(confirmDelete.id)}`, { method: 'DELETE' })
      toast.success(`已删除文章《${confirmDelete.title}》`)
      setConfirmDelete(null)
      setOffset(0)
      setRevision(r => r + 1)
    } catch {
      toast.error('删除文章失败')
    }
  }

  async function copyLink(slug: string) {
    const url = `${window.location.origin}/posts/${encodeURIComponent(slug)}`
    await navigator.clipboard.writeText(url).catch(() => {})
    toast.success(`已复制文章链接：${url}`, 2200)
  }

  async function duplicatePost(post: PostSummary) {
    setBatchBusy(true)
    try {
      const res = await adminApi<{ post: PostSummary }>(`/posts/${encodeURIComponent(post.id)}/duplicate`, {
        method: 'POST',
      })
      toast.success(`已创建文章副本草稿《${res.post.title}》`)
      setOffset(0)
      setRevision(r => r + 1)
    } catch {
      toast.error('复制文章失败')
    } finally {
      setBatchBusy(false)
    }
  }

  async function runBatch(action: 'publish' | 'draft' | 'archive' | 'delete') {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return
    setBatchBusy(true)
    try {
      const res = await adminApi<{ affected: number; action: string }>('/posts/batch', {
        method: 'POST',
        body: JSON.stringify({ ids, action }),
      })
      const labels: Record<string, string> = {
        publish: '已批量发布',
        draft: '已批量转为草稿',
        archive: '已批量归档',
        delete: '已批量删除',
      }
      toast.success(`${labels[action] || '操作完成'} ${res.affected} 篇文章`)
      setConfirmBatchDelete(false)
      setSelectedIds(new Set())
      setOffset(0)
      setRevision(r => r + 1)
    } catch {
      toast.error('批量操作失败，请检查权限或重试')
    } finally {
      setBatchBusy(false)
    }
  }

  const selectablePosts = posts.filter(
    post => user.role === 'admin' || (user.role === 'editor' && post.author?.id === user.id),
  )
  const allSelected = selectablePosts.length > 0 && selectablePosts.every(p => selectedIds.has(p.id))

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(selectablePosts.map(p => p.id)))
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (editingId) {
    return (
      <PostEditor
        postId={editingId === 'new' ? null : editingId}
        onBack={() => {
          setEditingId(null)
          setOffset(0)
          setRevision(r => r + 1)
        }}
        onSaved={saved => {
          if (editingId === 'new') setEditingId(saved.id)
        }}
      />
    )
  }

  const handleSearch = (e: FormEvent) => {
    e.preventDefault()
    setOffset(0)
    setQuery(search.trim())
  }

  return (
    <div className="ac-panel">
      <div className="ac-panel-head">
        <h2>文章管理</h2>
        {canCreate && (
          <button type="button" className="ac-btn ac-btn-primary" onClick={() => setEditingId('new')}>
            + 新建文章
          </button>
        )}
      </div>

      <div className="ac-toolbar">
        <div className="ac-tabs">
          {(
            [
              ['all', `全部 ${counts.draft + counts.scheduled + counts.published + counts.archived}`],
              ['published', `已发布 ${counts.published}`],
              ['draft', `草稿 ${counts.draft}`],
              ['scheduled', `定时 ${counts.scheduled}`],
              ['archived', `归档 ${counts.archived}`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`ac-tab${status === key ? ' is-active' : ''}`}
              onClick={() => {
                setStatus(key)
                setOffset(0)
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearch} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <SwissSelect
            size="sm"
            style={{ width: 152 }}
            ariaLabel="按分类筛选"
            value={category}
            onChange={v => {
              setCategory(v)
              setOffset(0)
            }}
            options={[
              { value: '', label: '全部分类' },
              ...categories.map(c => ({ value: c.slug, label: c.name })),
            ]}
          />
          <input
            type="search"
            className="ac-input"
            style={{ width: 210 }}
            placeholder="搜索标题或 Slug…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <button type="submit" className="ac-btn">
            搜索
          </button>
        </form>
      </div>

      {selectedIds.size > 0 && (
        <div className="ac-batch-bar" role="region" aria-label="批量文章操作">
          <span className="ac-batch-count">已选 {selectedIds.size} 篇文章</span>
          <div className="ac-actions">
            <button type="button" className="ac-btn ac-btn-primary" disabled={batchBusy} onClick={() => void runBatch('publish')}>
              批量发布
            </button>
            <button type="button" className="ac-btn" disabled={batchBusy} onClick={() => void runBatch('draft')}>
              转为草稿
            </button>
            <button type="button" className="ac-btn" disabled={batchBusy} onClick={() => void runBatch('archive')}>
              归档
            </button>
            <button type="button" className="ac-btn ac-btn-danger" disabled={batchBusy} onClick={() => setConfirmBatchDelete(true)}>
              批量删除
            </button>
            <button type="button" className="ac-btn" disabled={batchBusy} onClick={() => setSelectedIds(new Set())}>
              取消选择
            </button>
          </div>
        </div>
      )}

      <div className="ac-table-wrap">
        <table className="ac-table">
          <thead>
            <tr>
              <th style={{ width: 38 }}>
                <input
                  type="checkbox"
                  aria-label="全选当前页可编辑文章"
                  checked={allSelected}
                  disabled={selectablePosts.length === 0}
                  onChange={toggleSelectAll}
                />
              </th>
              <th>标题 / Slug</th>
              <th>状态</th>
              <th>分类 / 语言</th>
              <th>作者</th>
              <th>数据</th>
              <th>更新时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading && offset === 0 && (
              <tr>
                <td colSpan={8} style={{ color: 'var(--muted)' }}>
                  加载中…
                </td>
              </tr>
            )}
            {!loading && posts.length === 0 && (
              <tr>
                <td colSpan={8} style={{ color: 'var(--muted)' }}>
                  暂无符合条件的文章。
                </td>
              </tr>
            )}
            {posts.map(post => {
              const canEdit = user.role === 'admin' || (user.role === 'editor' && post.author?.id === user.id)
              const checked = selectedIds.has(post.id)
              return (
                <tr key={post.id} className={checked ? 'is-selected' : undefined}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`选择文章 ${post.title}`}
                      checked={checked}
                      disabled={!canEdit}
                      onChange={() => toggleSelectOne(post.id)}
                    />
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {post.pinned && <span className="ac-badge ac-badge-accent">置顶</span>}
                      <strong>{post.title}</strong>
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                      /posts/{post.slug}
                    </div>
                  </td>
                  <td>
                    <span
                      className={`ac-badge${post.status === 'published' ? ' ac-badge-accent' : ' ac-badge-muted'}`}
                    >
                      {post.status === 'published'
                        ? '已发布'
                        : post.status === 'draft'
                          ? '草稿'
                          : post.status === 'scheduled'
                            ? '定时发布'
                            : '已归档'}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                    {post.category?.name || '—'} · {post.lang.toUpperCase()}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                    {post.author?.displayName || '—'}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <span className="bl-metric"><EyeIcon size={12} /> {post.viewCount}</span>
                      <span className="bl-metric"><HeartIcon size={12} /> {post.likeCount}</span>
                      <span className="bl-metric"><CommentIcon size={12} /> {post.commentCount}</span>
                    </span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                    {formatAdminTime(post.updatedAt)}
                  </td>
                  <td>
                    <div className="ac-actions">
                      {canEdit && (
                        <>
                          <button type="button" className="ac-btn" onClick={() => setEditingId(post.id)}>
                            编辑
                          </button>
                          <button type="button" className="ac-btn" onClick={() => void togglePin(post)}>
                            {post.pinned ? '取消置顶' : '置顶'}
                          </button>
                        </>
                      )}
                      {canCreate && (
                        <button
                          type="button"
                          className="ac-btn"
                          disabled={batchBusy}
                          onClick={() => void duplicatePost(post)}
                        >
                          复制
                        </button>
                      )}
                      {post.status === 'published' && (
                        <>
                          <button type="button" className="ac-btn" onClick={() => void copyLink(post.slug)}>
                            复制链接
                          </button>
                          <a
                            className="ac-btn"
                            href={`/posts/${encodeURIComponent(post.slug)}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            访问
                          </a>
                        </>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          className="ac-btn ac-btn-danger"
                          onClick={() => setConfirmDelete(post)}
                        >
                          删除
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {hasMore && !loading && (
        <div>
          <button type="button" className="ac-btn" onClick={() => setOffset(posts.length)}>
            加载更多
          </button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="确认删除文章"
        message={confirmDelete ? `确认永久删除文章《${confirmDelete.title}》及其修订历史和评论？此操作不可恢复。` : ''}
        confirmLabel="永久删除"
        onConfirm={executeDelete}
        onClose={() => setConfirmDelete(null)}
      />

      <ConfirmDialog
        open={confirmBatchDelete}
        title="确认批量删除文章"
        message={`确认永久删除已选中的 ${selectedIds.size} 篇文章及其修订历史与评论？此操作不可恢复。`}
        confirmLabel="永久删除"
        busy={batchBusy}
        onConfirm={() => void runBatch('delete')}
        onClose={() => setConfirmBatchDelete(false)}
      />
    </div>
  )
}
