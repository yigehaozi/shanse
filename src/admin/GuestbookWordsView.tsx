import { useEffect, useState, type FormEvent } from 'react'
import { api, GuestbookAvatar, type AdminMessage, type Word } from '../guestbook/shared'
import { toast } from '../components/SwissToast'
import { formatAdminTime } from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'

type MsgStatus = 'pending' | 'published' | 'rejected'

export function GuestbookWordsView({
  initialTab = 'guestbook',
  onCountsChanged,
}: {
  initialTab?: 'guestbook' | 'words'
  onCountsChanged?: () => void
}) {
  const [subTab, setSubTab] = useState<'guestbook' | 'words'>(initialTab)
  const [status, setStatus] = useState<MsgStatus>('pending')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const [messages, setMessages] = useState<AdminMessage[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [counts, setCounts] = useState({ pending: 0, published: 0, rejected: 0 })
  const [words, setWords] = useState<Word[]>([])
  const [newWord, setNewWord] = useState('')
  const [editingMsg, setEditingMsg] = useState<AdminMessage | null>(null)
  const [editDraft, setEditDraft] = useState({ name: '', body: '' })
  const [editingWord, setEditingWord] = useState<Word | null>(null)
  const [wordDraft, setWordDraft] = useState('')
  const [confirmDel, setConfirmDel] = useState<{ kind: 'msg' | 'word'; id: string; label: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [rev, setRev] = useState(0)

  useEffect(() => {
    setSubTab(initialTab)
  }, [initialTab])

  useEffect(() => {
    if (subTab === 'guestbook') {
      const qs = new URLSearchParams({ status, q: query, offset: String(offset), limit: '30' })
      void api<{ messages: AdminMessage[]; counts: typeof counts; hasMore: boolean }>(
        `/admin/messages?${qs}`,
      ).then(res => {
        setMessages(prev => (offset === 0 ? res.messages : [...prev, ...res.messages]))
        setCounts(res.counts)
        setHasMore(res.hasMore)
      })
    } else {
      void api<{ words: Word[] }>('/admin/words').then(res => setWords(res.words))
    }
  }, [subTab, status, query, offset, rev])

  function reload() {
    setOffset(0)
    setRev(r => r + 1)
    onCountsChanged?.()
  }

  async function updateMsgStatus(id: string, next: MsgStatus) {
    setBusy(true)
    try {
      await api(`/admin/messages/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      })
      toast.success('留言审核状态已更新')
      reload()
    } catch {
      toast.error('更新留言状态失败')
    } finally {
      setBusy(false)
    }
  }

  async function saveMsgEdit(e: FormEvent) {
    e.preventDefault()
    if (!editingMsg) return
    setBusy(true)
    try {
      await api(`/admin/messages/${encodeURIComponent(editingMsg.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editDraft.name.trim(), body: editDraft.body.trim() }),
      })
      setEditingMsg(null)
      toast.success('留言已编辑并回到待审核')
      reload()
    } catch {
      toast.error('保存留言失败')
    } finally {
      setBusy(false)
    }
  }

  async function addWord(e: FormEvent) {
    e.preventDefault()
    if (!newWord.trim()) return
    setBusy(true)
    try {
      await api('/admin/words', { method: 'POST', body: JSON.stringify({ text: newWord.trim() }) })
      setNewWord('')
      toast.success('敏感词已添加（评论与留言墙共用）')
      setRev(r => r + 1)
    } catch {
      toast.error('添加敏感词失败')
    } finally {
      setBusy(false)
    }
  }

  async function saveWordEdit(e: FormEvent) {
    e.preventDefault()
    if (!editingWord || !wordDraft.trim()) return
    setBusy(true)
    try {
      await api(`/admin/words/${encodeURIComponent(editingWord.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ text: wordDraft.trim() }),
      })
      setEditingWord(null)
      toast.success('敏感词已更新')
      setRev(r => r + 1)
    } catch {
      toast.error('更新敏感词失败')
    } finally {
      setBusy(false)
    }
  }

  async function toggleWord(word: Word) {
    try {
      await api(`/admin/words/${encodeURIComponent(word.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !word.enabled }),
      })
      toast.info(word.enabled ? '已停用该敏感词' : '已启用该敏感词')
      setRev(r => r + 1)
    } catch {
      toast.error('切换敏感词状态失败')
    }
  }

  async function executeDelete() {
    if (!confirmDel) return
    setBusy(true)
    try {
      if (confirmDel.kind === 'msg') {
        await api(`/admin/messages/${encodeURIComponent(confirmDel.id)}`, { method: 'DELETE' })
        toast.success('留言已删除')
        reload()
      } else {
        await api(`/admin/words/${encodeURIComponent(confirmDel.id)}`, { method: 'DELETE' })
        toast.success('敏感词已删除')
        setRev(r => r + 1)
      }
      setConfirmDel(null)
    } catch {
      toast.error('删除失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ac-panel">
      <div className="ac-panel-head">
        <h2>{subTab === 'guestbook' ? '访客留言墙管理' : '全站敏感词库（评论 + 留言共用）'}</h2>
      </div>

      {subTab === 'guestbook' ? (
        <>
          <div className="ac-toolbar">
            <div className="ac-tabs">
              {(
                [
                  ['pending', `待审核 ${counts.pending}`],
                  ['published', `已发布 ${counts.published}`],
                  ['rejected', `已拒绝 ${counts.rejected}`],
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
                style={{ width: 220 }}
                placeholder="搜索昵称 / 邮箱 / 留言…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <button type="submit" className="ac-btn">
                搜索
              </button>
            </form>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {messages.length === 0 && <p style={{ color: 'var(--muted)' }}>暂无留言记录。</p>}
            {messages.map(msg => (
              <article
                key={msg.id}
                className="ac-mod-card"
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <GuestbookAvatar seed={msg.seed} avatarUrl={msg.avatarUrl} frame={msg.avatarFrame} size={32} />
                    <div>
                      <strong>{msg.name}</strong>{' '}
                      {msg.email && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                          &lt;{msg.email}&gt;
                        </span>
                      )}
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                        {formatAdminTime(msg.createdAt)}
                      </div>
                    </div>
                  </div>
                  <div className="ac-actions">
                    {msg.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          className="ac-btn ac-btn-primary"
                          disabled={busy}
                          onClick={() => void updateMsgStatus(msg.id, 'published')}
                        >
                          发布
                        </button>
                        <button
                          type="button"
                          className="ac-btn"
                          disabled={busy}
                          onClick={() => void updateMsgStatus(msg.id, 'rejected')}
                        >
                          拒绝
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="ac-btn"
                        disabled={busy}
                        onClick={() => void updateMsgStatus(msg.id, 'pending')}
                      >
                        {msg.status === 'published' ? '撤下' : '重新送审'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="ac-btn"
                      onClick={() => {
                        setEditingMsg(msg)
                        setEditDraft({ name: msg.name, body: msg.body })
                      }}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="ac-btn ac-btn-danger"
                      onClick={() => setConfirmDel({ kind: 'msg', id: msg.id, label: msg.name })}
                    >
                      删除
                    </button>
                  </div>
                </div>
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>{msg.body}</p>
                {msg.matches.length > 0 && (
                  <div>
                    <span className="ac-badge ac-badge-danger">命中：{msg.matches.join(' / ')}</span>
                  </div>
                )}
              </article>
            ))}
          </div>

          {hasMore && (
            <div>
              <button type="button" className="ac-btn" onClick={() => setOffset(messages.length)}>
                加载更多
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <form onSubmit={e => void addWord(e)} style={{ display: 'flex', gap: 8, maxWidth: 420 }}>
            <input
              className="ac-input"
              required
              placeholder="输入新的敏感词或短语…"
              value={newWord}
              onChange={e => setNewWord(e.target.value)}
            />
            <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
              + 添加
            </button>
          </form>

          <div className="ac-table-wrap">
            <table className="ac-table">
              <thead>
                <tr>
                  <th>词语</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {words.map(w => (
                  <tr key={w.id}>
                    <td>
                      <strong>{w.text}</strong>
                    </td>
                    <td>
                      <span className={`ac-badge${w.enabled ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                        {w.enabled ? '已启用' : '已停用'}
                      </span>
                    </td>
                    <td>
                      <div className="ac-actions">
                        <button type="button" className="ac-btn" onClick={() => void toggleWord(w)}>
                          {w.enabled ? '停用' : '启用'}
                        </button>
                        <button
                          type="button"
                          className="ac-btn"
                          onClick={() => {
                            setEditingWord(w)
                            setWordDraft(w.text)
                          }}
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          className="ac-btn ac-btn-danger"
                          onClick={() => setConfirmDel({ kind: 'word', id: w.id, label: w.text })}
                        >
                          删除
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <AdminModal open={Boolean(editingMsg)} title="编辑访客留言（保存后回到待审核）" onClose={() => setEditingMsg(null)}>
        {editingMsg && (
          <form onSubmit={e => void saveMsgEdit(e)}>
            <div className="ac-modal-body">
              <div className="ac-field">
                <label>昵称</label>
                <input
                  className="ac-input"
                  required
                  maxLength={32}
                  value={editDraft.name}
                  onChange={e => setEditDraft({ ...editDraft, name: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>留言内容</label>
                <textarea
                  className="ac-textarea"
                  required
                  rows={5}
                  maxLength={1000}
                  value={editDraft.body}
                  onChange={e => setEditDraft({ ...editDraft, body: e.target.value })}
                />
              </div>
            </div>
            <div className="ac-modal-foot">
              <button type="button" className="ac-btn" onClick={() => setEditingMsg(null)}>
                取消
              </button>
              <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                保存
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      <AdminModal open={Boolean(editingWord)} title="编辑敏感词" width="min(440px, 94vw)" onClose={() => setEditingWord(null)}>
        {editingWord && (
          <form onSubmit={e => void saveWordEdit(e)}>
            <div className="ac-modal-body">
              <div className="ac-field">
                <label>敏感词或短语</label>
                <input
                  className="ac-input"
                  required
                  maxLength={64}
                  value={wordDraft}
                  onChange={e => setWordDraft(e.target.value)}
                />
              </div>
            </div>
            <div className="ac-modal-foot">
              <button type="button" className="ac-btn" onClick={() => setEditingWord(null)}>
                取消
              </button>
              <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                保存
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      <ConfirmDialog
        open={Boolean(confirmDel)}
        title={confirmDel?.kind === 'msg' ? '确认删除留言' : '确认删除敏感词'}
        message={confirmDel ? `确认永久删除「${confirmDel.label}」？此操作不可恢复。` : ''}
        confirmLabel="永久删除"
        busy={busy}
        onConfirm={executeDelete}
        onClose={() => setConfirmDel(null)}
      />
    </div>
  )
}
