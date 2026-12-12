import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import type { FriendLinksSettings } from '../blog/types'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { ArrowUpRightIcon, CloseIcon, StatusDotIcon } from '../components/SwissIcons'
import {
  adminApi,
  canRole,
  formatAdminTime,
  type AdminFriendLink,
  type AdminSettings,
  type AdminUser,
  type MediaItem,
} from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'
import { AdminSubTabs } from './AdminSubTabs'
import '../blog/prose.css'

interface LinksViewProps {
  user: AdminUser
  mode?: 'directory' | 'config'
  activeSubTab?: 'directory' | 'config'
  onSubTabChange?: (next: 'directory' | 'config') => void
  onCountsChanged: () => void
}

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected'

const EMPTY_FORM = {
  id: '',
  name: '',
  url: '',
  logoUrl: '',
  description: '',
  category: '',
  rssUrl: '',
  contactEmail: '',
  note: '',
  status: 'approved' as 'pending' | 'approved' | 'rejected',
  sortOrder: 10,
  featured: false,
}

export function LinksView({
  user,
  mode = 'directory',
  activeSubTab,
  onSubTabChange,
  onCountsChanged,
}: LinksViewProps) {
  const isAdmin = canRole(user, ['admin'])
  const canManage = canRole(user, ['admin', 'moderator'])

  const resolvedInitial: 'directory' | 'config' =
    (activeSubTab ?? mode) === 'config' && isAdmin ? 'config' : 'directory'
  const [subTab, setSubTab] = useState<'directory' | 'config'>(resolvedInitial)

  useEffect(() => {
    const next = (activeSubTab ?? mode) === 'config' && isAdmin ? 'config' : 'directory'
    setSubTab(next)
  }, [activeSubTab, mode, isAdmin])

  function switchTab(next: 'directory' | 'config') {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  const effectiveMode = subTab

  const [status, setStatus] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [links, setLinks] = useState<AdminFriendLink[]>([])
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0, total: 0 })
  const [loading, setLoading] = useState(true)
  const [rev, setRev] = useState(0)

  const [flConfig, setFlConfig] = useState<FriendLinksSettings | null>(null)
  const [catsInput, setCatsInput] = useState('')
  const [guidelinesPreview, setGuidelinesPreview] = useState('')
  const [savingConfig, setSavingConfig] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [savingLink, setSavingLink] = useState(false)
  const [checkingHealth, setCheckingHealth] = useState(false)
  const [syncingFeeds, setSyncingFeeds] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AdminFriendLink | null>(null)

  const [mediaOpen, setMediaOpen] = useState(false)
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([])

  useEffect(() => {
    setLoading(true)
    const qs = new URLSearchParams({ status })
    if (query) qs.set('q', query)
    void adminApi<{ links: AdminFriendLink[]; counts: typeof counts }>(`/links?${qs.toString()}`)
      .then(res => {
        setLinks(res.links)
        setCounts(res.counts)
      })
      .catch(() => toast.error('无法加载友链列表'))
      .finally(() => setLoading(false))
  }, [status, query, rev])

  useEffect(() => {
    if (!isAdmin) return
    void adminApi<{ settings: AdminSettings }>('/settings')
      .then(res => {
        setFlConfig(res.settings.friendLinks)
        setCatsInput((res.settings.friendLinks.categories || []).join(', '))
      })
      .catch(() => {})
  }, [isAdmin, rev])

  useEffect(() => {
    if (!flConfig?.guidelinesMd) {
      setGuidelinesPreview('')
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      void import('../blog/markdown').then(m => {
        if (!cancelled) setGuidelinesPreview(m.renderClientMarkdown(flConfig.guidelinesMd).html)
      })
    }, 120)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [flConfig?.guidelinesMd])

  function openCreate() {
    setForm({
      ...EMPTY_FORM,
      category: flConfig?.categories?.[0] || '工程与架构',
    })
    setModalOpen(true)
  }

  function openEdit(item: AdminFriendLink) {
    setForm({
      id: item.id,
      name: item.name,
      url: item.url,
      logoUrl: item.logoUrl,
      description: item.description,
      category: item.category,
      rssUrl: item.rssUrl,
      contactEmail: item.contactEmail,
      note: item.note,
      status: item.status,
      sortOrder: item.sortOrder,
      featured: item.featured,
    })
    setModalOpen(true)
  }

  async function saveLink(e: FormEvent) {
    e.preventDefault()
    setSavingLink(true)
    try {
      const payload = {
        name: form.name.trim(),
        url: form.url.trim(),
        logoUrl: form.logoUrl.trim(),
        description: form.description.trim(),
        category: form.category.trim(),
        rssUrl: form.rssUrl.trim(),
        contactEmail: form.contactEmail.trim(),
        note: form.note.trim(),
        status: form.status,
        sortOrder: Number(form.sortOrder) || 0,
        featured: form.featured,
      }
      if (form.id) {
        await adminApi(`/links/${encodeURIComponent(form.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        toast.success(`已更新友链「${payload.name}」`)
      } else {
        await adminApi('/links', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        toast.success(`已添加友链「${payload.name}」`)
      }
      setModalOpen(false)
      setRev(r => r + 1)
      onCountsChanged()
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存失败，请检查网址与字段')
    } finally {
      setSavingLink(false)
    }
  }

  async function quickPatch(id: string, patch: Record<string, unknown>, message: string) {
    try {
      await adminApi(`/links/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      toast.success(message)
      setRev(r => r + 1)
      onCountsChanged()
    } catch (err) {
      toast.error(err instanceof ApiError ? `操作失败：${err.code}` : '操作失败')
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await adminApi(`/links/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' })
      toast.success(`已删除友链「${deleteTarget.name}」`)
      setDeleteTarget(null)
      setRev(r => r + 1)
      onCountsChanged()
    } catch (err) {
      toast.error(err instanceof ApiError ? `删除失败：${err.code}` : '删除失败')
    }
  }

  async function openMediaPicker() {
    setMediaOpen(true)
    try {
      const res = await adminApi<{ media: MediaItem[] }>('/media?limit=60')
      setMediaItems(res.media || [])
    } catch {
      toast.error('无法加载媒体库')
    }
  }

  async function saveConfig(e: FormEvent) {
    e.preventDefault()
    if (!flConfig) return
    setSavingConfig(true)
    try {
      const categories = catsInput
        .split(/[,，\n]/)
        .map(s => s.trim())
        .filter(Boolean)
      const res = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          friendLinks: {
            ...flConfig,
            categories: categories.length ? categories : ['工程与架构', '设计与视觉', '独立创作者'],
          },
        }),
      })
      setFlConfig(res.settings.friendLinks)
      setCatsInput(res.settings.friendLinks.categories.join(', '))
      toast.success('友链页面与申请须知配置已保存生效')
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存配置失败：${err.code}` : '保存配置失败')
    } finally {
      setSavingConfig(false)
    }
  }

  async function runHealthPatrol() {
    setCheckingHealth(true)
    try {
      const res = await adminApi<{ results: Array<{ id: string; healthStatus: string }> }>('/links/health-check', {
        method: 'POST',
        body: JSON.stringify({}),
      })
      const ok = res.results.filter(r => r.healthStatus === 'healthy').length
      const bad = res.results.length - ok
      toast.success(
        bad > 0
          ? `巡检完成：${ok} 个正常，${bad} 个站点响应异常`
          : `巡检完成：全部 ${ok} 个已上线友链均可正常访问`,
      )
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `友链存活巡检失败：${err.code}` : '友链存活巡检失败')
    } finally {
      setCheckingHealth(false)
    }
  }

  async function runSyncFriendFeeds() {
    setSyncingFeeds(true)
    try {
      const res = await adminApi<{
        syncedLinks: number
        totalItems: number
        failedLinks?: number
        failures?: Array<{ name: string; reason: string }>
      }>('/links/sync-feeds', {
        method: 'POST',
        body: JSON.stringify({}),
      })
      const failures = res.failures ?? []
      const failBrief = failures
        .slice(0, 2)
        .map(f => `${f.name} (${f.reason})`)
        .join('、')
      if (res.syncedLinks === 0 && failures.length > 0) {
        toast.error(`友站文章同步失败：${failBrief}`)
      } else if (res.syncedLinks > 0 && failures.length > 0) {
        toast.info(`同步完成：成功 ${res.syncedLinks} 个友站（${res.totalItems} 篇），失败 ${failures.length} 个：${failBrief}`)
      } else if (res.syncedLinks === 0) {
        toast.info('当前暂无配置 RSS 地址的已上线友链')
      } else {
        toast.success(`友站文章同步完成：成功拉取 ${res.syncedLinks} 个友站，更新 ${res.totalItems} 篇文章`)
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? `同步友站 RSS 文章失败：${err.code}` : '同步友站 RSS 文章失败')
    } finally {
      setSyncingFeeds(false)
    }
  }

  const categoryOptions = (flConfig?.categories?.length ? flConfig.categories : ['工程与架构', '设计与视觉', '独立创作者', '数字邻里'])
    .map(c => ({ value: c, label: c }))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {isAdmin && (
        <AdminSubTabs
          ariaLabel="友情链接子视图"
          active={effectiveMode}
          onChange={switchTab}
          items={[
            { id: 'directory', label: '友链名录与审核', badge: counts.pending },
            { id: 'config', label: '友链页与须知配置' },
          ]}
          rightSlot={
            <a className="ac-btn" href="/links" target="_blank" rel="noreferrer">
              <span>预览前台 /links</span> <ArrowUpRightIcon size={12} />
            </a>
          }
        />
      )}

      <div className="ac-panel">
        <div className="ac-panel-head">
          <h2>{effectiveMode === 'directory' ? `友情链接名录与审核 (${counts.total})` : '友链页面文案、申请须知与本站交换卡片'}</h2>
          <div className="ac-actions">
            {!isAdmin && (
              <a className="ac-btn" href="/links" target="_blank" rel="noreferrer">
                <span>预览前台 /links</span> <ArrowUpRightIcon size={12} />
              </a>
            )}
            {canManage && effectiveMode === 'directory' && (
              <>
                <button
                  type="button"
                  className="ac-btn"
                  disabled={syncingFeeds}
                  onClick={() => void runSyncFriendFeeds()}
                >
                  {syncingFeeds ? '同步中…' : '同步友站文章'}
                </button>
                <button
                  type="button"
                  className="ac-btn"
                  disabled={checkingHealth}
                  onClick={() => void runHealthPatrol()}
                >
                  {checkingHealth ? '巡检中…' : '一键存活巡检'}
                </button>
              </>
            )}
            {canManage && effectiveMode === 'directory' && (
              <button type="button" className="ac-btn ac-btn-primary" onClick={openCreate}>
                + 新增友链
              </button>
            )}
          </div>
        </div>

        {effectiveMode === 'directory' && (
          <>
            <div className="ac-toolbar">
              <div className="ac-tabs">
                {(
                  [
                    ['all', `全部 ${counts.total}`],
                    ['pending', `待审核 ${counts.pending}`],
                    ['approved', `已上线 ${counts.approved}`],
                    ['rejected', `已拒绝 ${counts.rejected}`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`ac-tab${status === key ? ' is-active' : ''}`}
                    onClick={() => setStatus(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <form
                onSubmit={e => {
                  e.preventDefault()
                  setQuery(search.trim())
                }}
                style={{ display: 'flex', gap: 6 }}
              >
                <input
                  type="search"
                  className="ac-input"
                  style={{ width: 220 }}
                  placeholder="搜索站点名 / 域名 / 分类…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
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
                    <th>站点信息</th>
                    <th>简介 / 申请附言</th>
                    <th>分组 / 排序</th>
                    <th>状态</th>
                    <th>提交时间</th>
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
                  {!loading && links.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ color: 'var(--muted)' }}>
                        暂无符合条件的友情链接。
                      </td>
                    </tr>
                  )}
                  {links.map(item => (
                    <tr key={item.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span
                            style={{
                              width: 38,
                              height: 38,
                              flexShrink: 0,
                              border: '1px solid var(--line-strong)',
                              borderRadius: 'var(--radius-control)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: item.logoUrl ? 'var(--surface)' : 'var(--invert-bg)',
                              color: 'var(--invert-ink)',
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 700,
                              overflow: 'hidden',
                            }}
                          >
                            {item.logoUrl ? (
                              <img
                                src={item.logoUrl}
                                alt={item.name}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                            ) : (
                              Array.from(item.name.trim())[0]?.toUpperCase() || '?'
                            )}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong>{item.name}</strong>
                              {item.featured && <span className="ac-badge ac-badge-accent">精选</span>}
                            </div>
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}
                            >
                              <span>{item.url}</span> <ArrowUpRightIcon size={11} />
                            </a>
                            {item.contactEmail && (
                              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--faint)' }}>
                                {item.contactEmail}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td style={{ maxWidth: 320 }}>
                        <div style={{ fontSize: '0.84rem', color: 'var(--ink-soft)' }}>{item.description || '—'}</div>
                        {item.note && (
                          <div
                            style={{
                              marginTop: 4,
                              padding: '3px 7px',
                              borderLeft: '2px solid var(--accent)',
                              background: 'var(--bg-elevated)',
                              fontSize: '0.74rem',
                              color: 'var(--muted)',
                            }}
                          >
                            附言：{item.note}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span className="ac-badge ac-badge-muted">{item.category || '未分组'}</span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}>
                            排序 #{item.sortOrder}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' }}>
                          <span
                            className={`ac-badge${
                              item.status === 'approved'
                                ? ' ac-badge-accent'
                                : item.status === 'rejected'
                                  ? ' ac-badge-danger'
                                  : ' ac-badge-muted'
                            }`}
                          >
                            {item.status === 'pending' ? '待审核' : item.status === 'approved' ? '已上线' : '已拒绝'}
                          </span>
                          {item.healthStatus && (
                            <span
                              className={`ac-badge${
                                item.healthStatus === 'healthy' ? ' ac-badge-muted' : ' ac-badge-danger'
                              }`}
                              title={item.healthCheckedAt ? `最近检测：${formatAdminTime(item.healthCheckedAt)}` : ''}
                            >
                              {item.healthStatus === 'healthy' ? (
                                <>
                                  <StatusDotIcon size={7} />{' '}
                                  <span>{item.healthCode || 200} · {item.healthLatencyMs ?? 0}ms</span>
                                </>
                              ) : item.healthCode ? (
                                <>
                                  <CloseIcon size={9} /> <span>HTTP {item.healthCode}</span>
                                </>
                              ) : (
                                <>
                                  <CloseIcon size={9} /> <span>不可达</span>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                        {formatAdminTime(item.createdAt)}
                      </td>
                      <td>
                        {canManage && (
                          <div className="ac-actions">
                            {item.status !== 'approved' && (
                              <button
                                type="button"
                                className="ac-btn ac-btn-primary"
                                onClick={() => void quickPatch(item.id, { status: 'approved' }, `已通过并上线「${item.name}」。`)}
                              >
                                通过上线
                              </button>
                            )}
                            {item.status === 'pending' && (
                              <button
                                type="button"
                                className="ac-btn"
                                onClick={() => void quickPatch(item.id, { status: 'rejected' }, `已拒绝「${item.name}」。`)}
                              >
                                拒绝
                              </button>
                            )}
                            <button
                              type="button"
                              className="ac-btn"
                              onClick={() =>
                                void quickPatch(
                                  item.id,
                                  { featured: !item.featured },
                                  item.featured ? `已取消「${item.name}」精选。` : `已将「${item.name}」设为精选。`,
                                )
                              }
                            >
                              {item.featured ? '取消精选' : '精选'}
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
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {effectiveMode === 'config' && isAdmin && !flConfig && (
          <p style={{ color: 'var(--muted)', fontSize: '0.86rem' }}>正在加载友链页面配置…</p>
        )}

        {effectiveMode === 'config' && isAdmin && flConfig && (
          <form onSubmit={e => void saveConfig(e)} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="ac-toggle-group">
              <label className="ac-toggle-row">
                <input
                  type="checkbox"
                  className="sw-switch"
                  checked={flConfig.enabled}
                  onChange={e => setFlConfig({ ...flConfig, enabled: e.target.checked })}
                />
                <span>启用友情链接页面 (/links)</span>
              </label>
              <label className="ac-toggle-row">
                <input
                  type="checkbox"
                  className="sw-switch"
                  checked={flConfig.allowApplications}
                  onChange={e => setFlConfig({ ...flConfig, allowApplications: e.target.checked })}
                />
                <span>开放访客自助提交友链申请表单</span>
              </label>
            </div>

            <div className="ac-form-grid">
              <div className="ac-field">
                <label>友链页标题</label>
                <input
                  className="ac-input"
                  required
                  value={flConfig.pageTitle}
                  onChange={e => setFlConfig({ ...flConfig, pageTitle: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>可选友链分组（逗号分隔）</label>
                <input
                  className="ac-input"
                  value={catsInput}
                  placeholder="工程与架构, 设计与视觉, 独立创作者"
                  onChange={e => setCatsInput(e.target.value)}
                />
              </div>
              <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                <label>页面副标题说明</label>
                <input
                  className="ac-input"
                  value={flConfig.pageSubtitle}
                  onChange={e => setFlConfig({ ...flConfig, pageSubtitle: e.target.value })}
                />
              </div>
            </div>

            <div className="ac-field">
              <label>申请注意事项 / 交换规则（支持 Markdown，实时显示在申请区左侧）</label>
              <div className="ac-split-panes">
                <textarea
                  className="ac-md-textarea"
                  style={{ minHeight: 220 }}
                  value={flConfig.guidelinesMd}
                  onChange={e => setFlConfig({ ...flConfig, guidelinesMd: e.target.value })}
                  placeholder="### 交换与申请须知&#10;&#10;- 站点需使用 HTTPS..."
                />
                <div
                  className="ac-md-preview md-prose"
                  style={{ minHeight: 220 }}
                  dangerouslySetInnerHTML={{
                    __html: guidelinesPreview || '<p style="color:var(--muted)">申请须知实时预览</p>',
                  }}
                />
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '0.92rem' }}>本站友链交换卡片（前台支持访客一键复制）</h3>
              <div className="ac-form-grid">
                <div className="ac-field">
                  <label>本站名称</label>
                  <input
                    className="ac-input"
                    value={flConfig.mySiteInfo.name}
                    onChange={e =>
                      setFlConfig({ ...flConfig, mySiteInfo: { ...flConfig.mySiteInfo, name: e.target.value } })
                    }
                  />
                </div>
                <div className="ac-field">
                  <label>本站网址</label>
                  <input
                    type="url"
                    className="ac-input"
                    value={flConfig.mySiteInfo.url}
                    onChange={e =>
                      setFlConfig({ ...flConfig, mySiteInfo: { ...flConfig.mySiteInfo, url: e.target.value } })
                    }
                  />
                </div>
                <div className="ac-field">
                  <label>本站 Logo URL</label>
                  <input
                    className="ac-input"
                    value={flConfig.mySiteInfo.logoUrl}
                    onChange={e =>
                      setFlConfig({ ...flConfig, mySiteInfo: { ...flConfig.mySiteInfo, logoUrl: e.target.value } })
                    }
                  />
                </div>
                <div className="ac-field">
                  <label>本站 RSS URL</label>
                  <input
                    className="ac-input"
                    value={flConfig.mySiteInfo.rssUrl}
                    onChange={e =>
                      setFlConfig({ ...flConfig, mySiteInfo: { ...flConfig.mySiteInfo, rssUrl: e.target.value } })
                    }
                  />
                </div>
                <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                  <label>本站一句话简介</label>
                  <input
                    className="ac-input"
                    value={flConfig.mySiteInfo.description}
                    onChange={e =>
                      setFlConfig({
                        ...flConfig,
                        mySiteInfo: { ...flConfig.mySiteInfo, description: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="ac-actions">
              <button type="submit" className="ac-btn ac-btn-primary" disabled={savingConfig}>
                {savingConfig ? '保存中…' : '保存友链页与申请配置'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Add / Edit Friend Link Modal */}
      <AdminModal
        open={modalOpen}
        title={form.id ? '编辑友情链接' : '新增友情链接'}
        width="min(680px, 94vw)"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={e => void saveLink(e)}>
          <div className="ac-modal-body">
            <div className="ac-form-grid">
              <div className="ac-field">
                <label>站点名称 *</label>
                <input
                  className="ac-input"
                  required
                  maxLength={60}
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>站点链接 *</label>
                <input
                  type="url"
                  className="ac-input"
                  required
                  maxLength={300}
                  placeholder="https://example.com"
                  value={form.url}
                  onChange={e => setForm({ ...form, url: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>Logo / 头像链接</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="ac-input"
                    placeholder="https://example.com/logo.svg 或 /uploads/..."
                    value={form.logoUrl}
                    onChange={e => setForm({ ...form, logoUrl: e.target.value })}
                  />
                  <button type="button" className="ac-btn" onClick={() => void openMediaPicker()}>
                    选图
                  </button>
                </div>
              </div>
              <div className="ac-field">
                <label>所属分组</label>
                <SwissSelect
                  ariaLabel="选择分组"
                  value={form.category}
                  onChange={v => setForm({ ...form, category: v })}
                  options={
                    categoryOptions.some(o => o.value === form.category) || !form.category
                      ? categoryOptions
                      : [{ value: form.category, label: form.category }, ...categoryOptions]
                  }
                />
              </div>
              <div className="ac-field">
                <label>审核状态</label>
                <SwissSelect
                  ariaLabel="审核状态"
                  value={form.status}
                  onChange={v => setForm({ ...form, status: v as typeof form.status })}
                  options={[
                    { value: 'approved', label: '已上线' },
                    { value: 'pending', label: '待审核' },
                    { value: 'rejected', label: '已拒绝' },
                  ]}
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
              <div className="ac-field">
                <label>RSS 订阅地址（选填）</label>
                <input
                  type="url"
                  className="ac-input"
                  placeholder="https://example.com/rss.xml"
                  value={form.rssUrl}
                  onChange={e => setForm({ ...form, rssUrl: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>站长联系邮箱（仅后台可见）</label>
                <input
                  type="email"
                  className="ac-input"
                  placeholder="hello@example.com"
                  value={form.contactEmail}
                  onChange={e => setForm({ ...form, contactEmail: e.target.value })}
                />
              </div>
            </div>

            <div className="ac-field">
              <label>站点简介</label>
              <textarea
                className="ac-textarea"
                style={{ minHeight: 72 }}
                maxLength={200}
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="ac-field">
              <label>备注 / 申请附言（仅后台可见）</label>
              <input
                className="ac-input"
                maxLength={400}
                value={form.note}
                onChange={e => setForm({ ...form, note: e.target.value })}
              />
            </div>

            <label className="ac-toggle-row">
              <input
                type="checkbox"
                className="sw-switch"
                checked={form.featured}
                onChange={e => setForm({ ...form, featured: e.target.checked })}
              />
              <span>设为精选推荐友链（置顶展示并带朱红徽章）</span>
            </label>
          </div>

          <div className="ac-modal-foot">
            <button type="button" className="ac-btn" onClick={() => setModalOpen(false)}>
              取消
            </button>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={savingLink}>
              {savingLink ? '保存中…' : '保存友链'}
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal open={mediaOpen} title="从媒体库选择 Logo" width="min(720px, 94vw)" onClose={() => setMediaOpen(false)}>
        <div className="ac-modal-body">
          <div className="ac-media-grid">
            {mediaItems.map(item => (
              <button
                key={item.id}
                type="button"
                className="ac-media-card"
                style={{ cursor: 'pointer', textAlign: 'left', padding: 0 }}
                onClick={() => {
                  setForm(prev => ({ ...prev, logoUrl: item.url }))
                  setMediaOpen(false)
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
        title="永久删除友情链接"
        message={deleteTarget ? `确认删除「${deleteTarget.name}」(${deleteTarget.url})？` : ''}
        confirmLabel="永久删除"
        danger
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
