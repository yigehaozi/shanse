import { useEffect, useState, type FormEvent } from 'react'
import { GuestbookAvatar } from '../guestbook/shared'
import { toast } from '../components/SwissToast'
import { ArrowRightIcon } from '../components/SwissIcons'
import { adminApi, formatAdminTime, type AdminCommentItem, type AdminUser } from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'

type CommentStatus = 'pending' | 'published' | 'rejected' | 'all'

export function CommentsView({
  user,
  onCountsChanged,
}: {
  user: AdminUser
  onCountsChanged?: () => void
}) {
  const canModerate = user.role === 'admin' || user.role === 'moderator'
  const [status, setStatus] = useState<CommentStatus>('pending')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const [comments, setComments] = useState<AdminCommentItem[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [counts, setCounts] = useState({ pending: 0, published: 0, rejected: 0 })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [replying, setReplying] = useState<AdminCommentItem | null>(null)
  const [replyBody, setReplyBody] = useState('')
  const [editing, setEditing] = useState<AdminCommentItem | null>(null)
  const [editDraft, setEditDraft] = useState({ name: '', body: '' })
  const [confirmDelete, setConfirmDelete] = useState<AdminCommentItem | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false)
  const [rev, setRev] = useState(0)

  useEffect(() => {
    setSelectedIds(new Set())
  }, [status, query, rev])

  useEffect(() => {
    setLoading(true)
    const qs = new URLSearchParams({ status, q: query, offset: String(offset), limit: '30' })
    adminApi<{ comments: AdminCommentItem[]; counts: typeof counts; hasMore: boolean }>(`/comments?${qs}`)
      .then(res => {
        setComments(prev => (offset === 0 ? res.comments : [...prev, ...res.comments]))
        setCounts(res.counts)
        setHasMore(res.hasMore)
      })
      .finally(() => setLoading(false))
  }, [status, query, offset, rev])

  function reload() {
    setOffset(0)
    setRev(r => r + 1)
    onCountsChanged?.()
  }

  async function setCommentStatus(id: string, nextStatus: 'pending' | 'published' | 'rejected') {
    setBusy(true)
    try {
      await adminApi(`/comments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      })
      toast.success('评论审核状态已更新')
      reload()
    } catch {
      toast.error('更新评论状态失败')
    } finally {
      setBusy(false)
    }
  }

  async function saveCommentEdit(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    setBusy(true)
    try {
      await adminApi(`/comments/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editDraft.name.trim(), body: editDraft.body.trim() }),
      })
      setEditing(null)
      toast.success('评论内容已更新')
      reload()
    } catch {
      toast.error('保存评论失败')
    } finally {
      setBusy(false)
    }
  }

  async function executeDelete() {
    if (!confirmDelete) return
    setBusy(true)
    try {
      await adminApi(`/comments/${encodeURIComponent(confirmDelete.id)}`, { method: 'DELETE' })
      setConfirmDelete(null)
      toast.success('评论已删除')
      reload()
    } catch {
      toast.error('删除评论失败')
    } finally {
      setBusy(false)
    }
  }

  async function submitOfficialReply(e: FormEvent) {
    e.preventDefault()
    if (!replying || !replyBody.trim()) return
    setBusy(true)
    try {
      await adminApi(`/comments/${encodeURIComponent(replying.id)}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: replyBody.trim() }),
      })
      setReplying(null)
      setReplyBody('')
      toast.success('官方回复已发布（若订阅了提醒，邮件已入队）')
      reload()
    } catch {
      toast.error('回复发布失败')
    } finally {
      setBusy(false)
    }
  }

  async function runBatch(action: 'publish' | 'reject' | 'delete') {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return
    setBusy(true)
    try {
      const res = await adminApi<{ affected: number }>('/comments/batch', {
        method: 'POST',
        body: JSON.stringify({ ids, action }),
      })
      const labels: Record<string, string> = {
        publish: '已批量通过',
        reject: '已批量拒绝',
        delete: '已批量删除',
      }
      toast.success(`${labels[action] || '操作完成'} ${res.affected} 条评论`)
      setConfirmBatchDelete(false)
      setSelectedIds(new Set())
      reload()
    } catch {
      toast.error('批量审核评论失败')
    } finally {
      setBusy(false)
    }
  }

  const allSelected = comments.length > 0 && comments.every(c => selectedIds.has(c.id))

  function toggleSelectAll() {
    if (allSelected) setSelectedIds(new Set())
    else setSelectedIds(new Set(comments.map(c => c.id)))
  }

  function toggleSelectOne(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="ac-panel">
      <div className="ac-panel-head">
        <h2>文章评论审核与官方回复</h2>
      </div>

      <div className="ac-toolbar">
        <div className="ac-tabs">
          {(
            [
              ['pending', `待审核 ${counts.pending}`],
              ['published', `已发布 ${counts.published}`],
              ['rejected', `已拒绝 ${counts.rejected}`],
              ['all', '全部'],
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
            style={{ width: 230 }}
            placeholder="搜索昵称 / 邮箱 / 评论 / 文章…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <button type="submit" className="ac-btn">
            搜索
          </button>
        </form>
      </div>

      {canModerate && comments.length > 0 && (
        <div className="ac-batch-bar" role="region" aria-label="批量评论操作">
          <label className="ac-toggle-row" style={{ fontSize: '0.78rem' }}>
            <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} />
            <span>{selectedIds.size > 0 ? `已选 ${selectedIds.size} 条评论` : '全选本页评论'}</span>
          </label>
          {selectedIds.size > 0 && (
            <div className="ac-actions">
              <button type="button" className="ac-btn ac-btn-primary" disabled={busy} onClick={() => void runBatch('publish')}>
                批量通过
              </button>
              <button type="button" className="ac-btn" disabled={busy} onClick={() => void runBatch('reject')}>
                批量拒绝
              </button>
              <button type="button" className="ac-btn ac-btn-danger" disabled={busy} onClick={() => setConfirmBatchDelete(true)}>
                批量删除
              </button>
              <button type="button" className="ac-btn" disabled={busy} onClick={() => setSelectedIds(new Set())}>
                取消
              </button>
            </div>
          )}
        </div>
      )}

      {loading && offset === 0 ? (
        <p style={{ color: 'var(--muted)' }}>加载中…</p>
      ) : comments.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>当前列表暂无评论。</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {comments.map(c => (
            <article
              key={c.id}
              className={`ac-mod-card${selectedIds.has(c.id) ? ' is-selected' : ''}`}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {canModerate && (
                    <input
                      type="checkbox"
                      aria-label={`选择评论 ${c.name}`}
                      checked={selectedIds.has(c.id)}
                      onChange={() => toggleSelectOne(c.id)}
                    />
                  )}
                  <GuestbookAvatar seed={c.seed} avatarUrl={c.avatarUrl} frame={c.avatarFrame} size={32} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong>{c.name}</strong>
                      {c.isAdminReply && <span className="ac-badge ac-badge-accent">官方回复</span>}
                      {c.replyToName && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <ArrowRightIcon size={10} /> @{c.replyToName}
                        </span>
                      )}
                      {c.email && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                          &lt;{c.email}&gt;
                        </span>
                      )}
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                      文章：《
                      <a href={`/posts/${encodeURIComponent(c.postSlug)}`} target="_blank" rel="noreferrer">
                        {c.postTitle}
                      </a>
                      》 · {formatAdminTime(c.createdAt)}
                    </div>
                  </div>
                </div>

                <div className="ac-actions">
                  {canModerate && c.status !== 'published' && (
                    <button
                      type="button"
                      className="ac-btn ac-btn-primary"
                      disabled={busy}
                      onClick={() => void setCommentStatus(c.id, 'published')}
                    >
                      通过发布
                    </button>
                  )}
                  {canModerate && c.status === 'pending' && (
                    <button
                      type="button"
                      className="ac-btn"
                      disabled={busy}
                      onClick={() => void setCommentStatus(c.id, 'rejected')}
                    >
                      拒绝
                    </button>
                  )}
                  {canModerate && c.status === 'published' && (
                    <button
                      type="button"
                      className="ac-btn"
                      disabled={busy}
                      onClick={() => void setCommentStatus(c.id, 'pending')}
                    >
                      撤回待审
                    </button>
                  )}
                  <button
                    type="button"
                    className="ac-btn"
                    disabled={busy}
                    onClick={() => {
                      setReplying(c)
                      setReplyBody('')
                    }}
                  >
                    官方回复
                  </button>
                  {canModerate && (
                    <>
                      <button
                        type="button"
                        className="ac-btn"
                        disabled={busy}
                        onClick={() => {
                          setEditing(c)
                          setEditDraft({ name: c.name, body: c.body })
                        }}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className="ac-btn ac-btn-danger"
                        disabled={busy}
                        onClick={() => setConfirmDelete(c)}
                      >
                        删除
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: '0.92rem' }}>{c.body}</div>

              {c.matches.length > 0 && (
                <div>
                  <span className="ac-badge ac-badge-danger">命中敏感词：{c.matches.join(' / ')}</span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {hasMore && !loading && (
        <div>
          <button type="button" className="ac-btn" onClick={() => setOffset(comments.length)}>
            加载更多
          </button>
        </div>
      )}

      {/* Official Reply Modal */}
      <AdminModal
        open={Boolean(replying)}
        title={replying ? `以「${user.displayName}」官方身份回复 @${replying.name}` : ''}
        onClose={() => setReplying(null)}
      >
        {replying && (
          <form onSubmit={e => void submitOfficialReply(e)}>
            <div className="ac-modal-body">
              <div className="ac-notice" style={{ fontSize: '0.82rem' }}>
                原评论：{replying.body.slice(0, 180)}
              </div>
              <div className="ac-field">
                <label>回复内容（支持基础 Markdown，直接公开发布）</label>
                <textarea
                  className="ac-textarea"
                  rows={5}
                  required
                  autoFocus
                  value={replyBody}
                  onChange={e => setReplyBody(e.target.value)}
                />
              </div>
            </div>
            <div className="ac-modal-foot">
              <button type="button" className="ac-btn" onClick={() => setReplying(null)}>
                取消
              </button>
              <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                发送官方回复
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Edit Comment Modal */}
      <AdminModal open={Boolean(editing)} title="编辑评论" onClose={() => setEditing(null)}>
        {editing && (
          <form onSubmit={e => void saveCommentEdit(e)}>
            <div className="ac-modal-body">
              <div className="ac-field">
                <label>评论者昵称</label>
                <input
                  className="ac-input"
                  required
                  maxLength={32}
                  value={editDraft.name}
                  onChange={e => setEditDraft({ ...editDraft, name: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>评论正文</label>
                <textarea
                  className="ac-textarea"
                  required
                  rows={5}
                  maxLength={2000}
                  value={editDraft.body}
                  onChange={e => setEditDraft({ ...editDraft, body: e.target.value })}
                />
              </div>
            </div>
            <div className="ac-modal-foot">
              <button type="button" className="ac-btn" onClick={() => setEditing(null)}>
                取消
              </button>
              <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                保存修改
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="确认删除评论"
        message={confirmDelete ? `确认永久删除 @${confirmDelete.name} 的评论（含其子回复）？` : ''}
        confirmLabel="永久删除"
        busy={busy}
        onConfirm={executeDelete}
        onClose={() => setConfirmDelete(null)}
      />

      <ConfirmDialog
        open={confirmBatchDelete}
        title="确认批量删除评论"
        message={`确认永久删除已选中的 ${selectedIds.size} 条评论（含关联子回复）？此操作不可恢复。`}
        confirmLabel="永久删除"
        busy={busy}
        onConfirm={() => void runBatch('delete')}
        onClose={() => setConfirmBatchDelete(false)}
      />
    </div>
  )
}
