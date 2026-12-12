import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { SwissSelect } from '../components/SwissSelect'
import { SwissDateTimePicker } from '../components/SwissDateTimePicker'
import { toast } from '../components/SwissToast'
import { ArrowUpRightIcon, PlusIcon } from '../components/SwissIcons'
import { adminApi, canRole, formatAdminTime, type AdminAnnouncement, type AdminUser } from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'
import { useAdminI18n } from './adminI18n'

interface AnnouncementsViewProps {
  user: AdminUser
}

const EMPTY_FORM = {
  id: '',
  title: '公告',
  content: '',
  linkUrl: '',
  linkLabel: '',
  level: 'accent' as 'accent' | 'info' | 'warning',
  pinned: false,
  enabled: true,
  dismissible: true,
  startsAt: '',
  endsAt: '',
  sortOrder: 10,
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromLocalDateTimeInput(val: string): string | null {
  if (!val.trim()) return null
  const d = new Date(val)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function getLiveStatus(item: AdminAnnouncement): { label: string; cls: string } {
  if (!item.enabled) return { label: '已停用', cls: 'ac-badge ac-badge-muted' }
  const now = Date.now()
  if (item.startsAt && new Date(item.startsAt).getTime() > now) {
    return { label: '定时待生效', cls: 'ac-badge' }
  }
  if (item.endsAt && new Date(item.endsAt).getTime() <= now) {
    return { label: '已过期', cls: 'ac-badge ac-badge-muted' }
  }
  return { label: '前台生效中', cls: 'ac-badge ac-badge-accent' }
}

const LEVEL_META: Record<'accent' | 'info' | 'warning', { label: string; cls: string }> = {
  accent: { label: '重点 · 朱红', cls: 'ac-badge ac-badge-accent' },
  info: { label: '常规 · 炭黑', cls: 'ac-badge' },
  warning: { label: '警示 · 告警', cls: 'ac-badge ac-badge-danger' },
}

export function AnnouncementsView({ user }: AnnouncementsViewProps) {
  const { language } = useAdminI18n()
  const canManage = canRole(user, ['admin', 'editor'])
  const [items, setItems] = useState<AdminAnnouncement[]>([])
  const [loading, setLoading] = useState(true)
  const [rev, setRev] = useState(0)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AdminAnnouncement | null>(null)

  useEffect(() => {
    setLoading(true)
    void adminApi<{ announcements: AdminAnnouncement[] }>('/announcements')
      .then(res => setItems(res.announcements))
      .catch(() => toast.error('无法加载公告列表'))
      .finally(() => setLoading(false))
  }, [rev])

  function openCreate() {
    setForm({ ...EMPTY_FORM })
    setModalOpen(true)
  }

  function openEdit(item: AdminAnnouncement) {
    setForm({
      id: item.id,
      title: item.title,
      content: item.content,
      linkUrl: item.linkUrl,
      linkLabel: item.linkLabel,
      level: item.level,
      pinned: item.pinned,
      enabled: item.enabled,
      dismissible: item.dismissible,
      startsAt: toLocalDateTimeInput(item.startsAt),
      endsAt: toLocalDateTimeInput(item.endsAt),
      sortOrder: item.sortOrder,
    })
    setModalOpen(true)
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!form.content.trim()) return
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        content: form.content.trim(),
        linkUrl: form.linkUrl.trim(),
        linkLabel: form.linkLabel.trim(),
        level: form.level,
        pinned: form.pinned,
        enabled: form.enabled,
        dismissible: form.dismissible,
        startsAt: fromLocalDateTimeInput(form.startsAt),
        endsAt: fromLocalDateTimeInput(form.endsAt),
        sortOrder: Number(form.sortOrder) || 0,
      }
      if (form.id) {
        await adminApi(`/announcements/${encodeURIComponent(form.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        toast.success('公告已更新')
      } else {
        await adminApi('/announcements', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        toast.success('新公告已发布')
      }
      setModalOpen(false)
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存公告失败，请检查字段格式')
    } finally {
      setSaving(false)
    }
  }

  async function quickPatch(item: AdminAnnouncement, patch: Record<string, unknown>, msg: string) {
    try {
      await adminApi(`/announcements/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      toast.success(msg)
      setRev(r => r + 1)
    } catch {
      toast.error('更新公告状态失败')
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await adminApi(`/announcements/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' })
      toast.success('公告已删除')
      setDeleteTarget(null)
      setRev(r => r + 1)
    } catch {
      toast.error('删除公告失败')
    }
  }

  const activeCount = items.filter(item => getLiveStatus(item).label === '前台生效中').length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="ac-panel">
        <div className="ac-panel-head">
          <div>
            <h2>站内多公告与轮播排期管理</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
              当前共 {items.length} 条公告，其中 <strong>{activeCount}</strong> 条正在前台生效；支持多条自动轮播、置顶优先、跳转按钮与定时上下线窗口。
            </p>
          </div>
          <div className="ac-actions">
            <a className="ac-btn" href="/" target="_blank" rel="noreferrer">
              <span>预览前台</span> <ArrowUpRightIcon size={12} />
            </a>
            {canManage && (
              <button type="button" className="ac-btn ac-btn-primary" onClick={openCreate}>
                <PlusIcon size={12} /> <span>新增公告</span>
              </button>
            )}
          </div>
        </div>

        <div className="ac-table-wrap">
          <table className="ac-table">
            <thead>
              <tr>
                <th>启用</th>
                <th>徽章 / 级别</th>
                <th>公告正文与链接</th>
                <th>生效窗口</th>
                <th>状态 / 排序</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--muted)' }}>
                    加载中…
                  </td>
                </tr>
              )}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--muted)' }}>
                    暂无公告。点击右上角「+ 新增公告」创建第一条站点通知。
                  </td>
                </tr>
              )}
              {items.map(item => {
                const live = getLiveStatus(item)
                const lv = LEVEL_META[item.level] || LEVEL_META.accent
                return (
                  <tr key={item.id}>
                    <td>
                      <input
                        type="checkbox"
                        className="sw-switch"
                        checked={item.enabled}
                        disabled={!canManage}
                        aria-label={`启用公告 ${item.title || item.content.slice(0, 12)}`}
                        onChange={e =>
                          void quickPatch(
                            item,
                            { enabled: e.target.checked },
                            e.target.checked ? '公告已启用' : '公告已停用',
                          )
                        }
                      />
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' }}>
                        <span className={lv.cls}>{item.title || '公告'}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--muted)' }}>
                          {lv.label}
                        </span>
                      </div>
                    </td>
                    <td style={{ maxWidth: 420 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {item.pinned && <span className="ac-badge ac-badge-accent">置顶</span>}
                        <span style={{ fontWeight: 500, color: 'var(--ink)' }}>{item.content}</span>
                      </div>
                      {item.linkUrl && (
                        <div style={{ marginTop: 4, fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                          {item.linkLabel ? `[${item.linkLabel}] ` : ''}
                          {item.linkUrl}
                        </div>
                      )}
                      {!item.dismissible && (
                        <div style={{ marginTop: 3, fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--faint)' }}>
                          常驻显示（不可关闭）
                        </div>
                      )}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                      {item.startsAt || item.endsAt ? (
                        <div>
                          <div>起：{item.startsAt ? formatAdminTime(item.startsAt) : '立即'}</div>
                          <div>止：{item.endsAt ? formatAdminTime(item.endsAt) : '长期'}</div>
                        </div>
                      ) : (
                        '长期有效'
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                        <span className={live.cls}>{live.label}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--muted)' }}>
                          排序 #{item.sortOrder}
                        </span>
                      </div>
                    </td>
                    <td>
                      {canManage && (
                        <div className="ac-actions">
                          <button
                            type="button"
                            className="ac-btn"
                            onClick={() =>
                              void quickPatch(
                                item,
                                { pinned: !item.pinned },
                                item.pinned ? '已取消公告置顶' : '公告已置顶优先展示',
                              )
                            }
                          >
                            {item.pinned ? '取消置顶' : '置顶'}
                          </button>
                          <button type="button" className="ac-btn" onClick={() => openEdit(item)}>
                            编辑
                          </button>
                          <button type="button" className="ac-btn ac-btn-danger" onClick={() => setDeleteTarget(item)}>
                            删除
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <AdminModal
        open={modalOpen}
        title={form.id ? '编辑公告' : '新增站点公告'}
        width="min(660px, 94vw)"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={e => void handleSave(e)}>
          <div className="ac-modal-body">
            <div className="ac-form-grid">
              <div className="ac-field">
                <label>左侧徽章标签</label>
                <input
                  className="ac-input"
                  maxLength={40}
                  placeholder="公告 / 更新 / 维护"
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>样式级别</label>
                <SwissSelect
                  ariaLabel="公告级别"
                  value={form.level}
                  onChange={v => setForm({ ...form, level: v as typeof form.level })}
                  options={[
                    { value: 'accent', label: '重点通知（朱红）', hint: '新功能发布、重要动态' },
                    { value: 'info', label: '常规提示（炭黑）', hint: '使用技巧、温和提醒' },
                    { value: 'warning', label: '维护告警（警示红）', hint: '停机维护、紧急通知' },
                  ]}
                />
              </div>
            </div>

            <div className="ac-field">
              <label>公告正文内容 * ({form.content.length}/400)</label>
              <textarea
                className="ac-textarea"
                style={{ minHeight: 86 }}
                required
                maxLength={400}
                placeholder="例如：全新友链交换通道与多阅读宽度模式现已上线，欢迎体验与申请。"
                value={form.content}
                onChange={e => setForm({ ...form, content: e.target.value })}
              />
            </div>

            <div className="ac-form-grid">
              <div className="ac-field">
                <label>跳转链接（选填）</label>
                <input
                  className="ac-input"
                  maxLength={300}
                  placeholder="/links 或 https://example.com"
                  value={form.linkUrl}
                  onChange={e => setForm({ ...form, linkUrl: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>跳转按钮文字（选填）</label>
                <input
                  className="ac-input"
                  maxLength={40}
                  placeholder="查看详情"
                  value={form.linkLabel}
                  onChange={e => setForm({ ...form, linkLabel: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>定时生效时间（留空立即生效）</label>
                <SwissDateTimePicker
                  language={language}
                  ariaLabel="定时生效时间"
                  placeholder="留空即立即生效"
                  value={form.startsAt}
                  onChange={next => setForm({ ...form, startsAt: next })}
                />
              </div>
              <div className="ac-field">
                <label>定时下线时间（留空长期有效）</label>
                <SwissDateTimePicker
                  language={language}
                  ariaLabel="定时下线时间"
                  placeholder="留空即长期有效"
                  value={form.endsAt}
                  onChange={next => setForm({ ...form, endsAt: next })}
                />
              </div>
              <div className="ac-field">
                <label>排序权重（越小越靠前）</label>
                <input
                  type="number"
                  className="ac-input"
                  value={form.sortOrder}
                  onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="ac-toggle-group">
              <label className="ac-toggle-row">
                <input
                  type="checkbox"
                  className="sw-switch"
                  checked={form.enabled}
                  onChange={e => setForm({ ...form, enabled: e.target.checked })}
                />
                <span>立即启用</span>
              </label>
              <label className="ac-toggle-row">
                <input
                  type="checkbox"
                  className="sw-switch"
                  checked={form.pinned}
                  onChange={e => setForm({ ...form, pinned: e.target.checked })}
                />
                <span>置顶优先显示</span>
              </label>
              <label className="ac-toggle-row">
                <input
                  type="checkbox"
                  className="sw-switch"
                  checked={form.dismissible}
                  onChange={e => setForm({ ...form, dismissible: e.target.checked })}
                />
                <span>允许访客手动关闭此公告</span>
              </label>
            </div>
          </div>

          <div className="ac-modal-foot">
            <button type="button" className="ac-btn" onClick={() => setModalOpen(false)}>
              取消
            </button>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={saving}>
              {saving ? '保存中…' : '保存公告'}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="删除公告"
        message={deleteTarget ? `确认永久删除公告「${deleteTarget.content.slice(0, 40)}」？` : ''}
        danger
        confirmLabel="确认删除"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
