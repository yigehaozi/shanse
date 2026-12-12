import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { MemberStatusBadge } from '../components/RoleBadge'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { ArrowRightIcon, ArrowUpRightIcon } from '../components/SwissIcons'
import { adminApi, canRole, formatAdminTime, type AdminUser } from './adminApi'
import { formatAuditTargetType, useAdminI18n } from './adminI18n'
import { broadcastAuthChange } from '../auth/authSync'
import { PromptDialog } from './AdminModal'
import { AdminSubTabs } from './AdminSubTabs'
import { ThreadTypesAdminPanel } from './ThreadTypesAdminPanel'

import { moderateThread } from '../circles/circlesApi'

interface AdminForumThreadRow {
  id: string
  circleId: string
  circleSlug: string
  circleName: string
  circleAccentColor: string
  kind: string
  title: string
  tags: string[]
  status: string
  pinned: boolean
  globalPinned: boolean
  isEssence: boolean
  locked: boolean
  replyCount: number
  viewCount: number
  author: { id: string; username: string; displayName: string }
  lastReplyAt: string | null
  createdAt: string
}

interface AdminCircleRow {
  id: string
  slug: string
  name: string
  tagline: string
  visibility: 'public' | 'restricted' | 'private'
  joinMode: 'open' | 'approval' | 'invite_only'
  status: 'active' | 'pending_approval' | 'archived'
  sectionId?: string | null
  sectionSlug?: string | null
  sectionName?: string | null
  sortOrder?: number
  accentColor?: string
  postPolicy?: 'all_members' | 'board_members' | 'staff_only'
  allowMemberThreads?: boolean
  allowNonMemberInteract?: boolean
  memberCount: number
  watcherCount?: number
  threadCount: number
  openReports: number
  creator: { username: string; displayName: string } | null
  createdAt: string
}

interface AdminCircleReport {
  id: string
  circleId: string
  circleSlug: string
  circleName: string
  targetType: string
  targetId: string
  reason: string
  detail: string
  status: 'open' | 'resolved' | 'dismissed'
  resolutionNote: string
  reporter: { username: string; displayName: string }
  createdAt: string
}

interface AdminRegInvite {
  id: string
  code: string
  codePrefix: string
  invitePath?: string
  issuerScope?: 'admin' | 'member'
  maxUses: number
  usesCount: number
  expiresAt: string | null
  revokedAt: string | null
  note: string
  creatorUid?: number | null
  creatorUsername?: string
  creatorRole?: string
  creatorName: string
  createdAt: string
}

type GovSubTab = 'circles' | 'threads' | 'reports' | 'thread_types'

export function CirclesAdminView({
  user,
  mode = 'governance',
  activeSubTab,
  onSubTabChange,
  onNavigate,
  onCountsChanged,
}: {
  user: AdminUser
  mode?: 'governance' | 'invites'
  activeSubTab?: GovSubTab
  onSubTabChange?: (next: GovSubTab) => void
  onNavigate?: (tab: string) => void
  onCountsChanged?: () => void
}) {
  const { language } = useAdminI18n()
  const isAdmin = canRole(user, ['admin'])
  const canModerate = canRole(user, ['admin', 'moderator'])

  const [localSubTab, setLocalSubTab] = useState<GovSubTab>(
    activeSubTab === 'threads' && canModerate
      ? 'threads'
      : activeSubTab === 'reports' && canModerate
        ? 'reports'
        : activeSubTab === 'thread_types' && isAdmin
          ? 'thread_types'
          : 'circles',
  )
  const subTab: GovSubTab | 'invites' =
    mode === 'invites'
      ? 'invites'
      : activeSubTab === 'threads' && canModerate
        ? 'threads'
        : activeSubTab === 'reports' && canModerate
          ? 'reports'
          : activeSubTab === 'thread_types' && isAdmin
            ? 'thread_types'
            : activeSubTab === 'circles'
              ? 'circles'
              : localSubTab

  function switchGovTab(next: GovSubTab) {
    setLocalSubTab(next)
    onSubTabChange?.(next)
  }
  const [forumThreads, setForumThreads] = useState<AdminForumThreadRow[]>([])
  const [threadQ, setThreadQ] = useState('')
  const [threadFilter, setThreadFilter] = useState('')
  const [circles, setCircles] = useState<AdminCircleRow[]>([])
  const [stats, setStats] = useState({
    totalCircles: 0,
    activeCircles: 0,
    pendingCircles: 0,
    totalThreads: 0,
    totalReplies: 0,
    openReports: 0,
  })
  const [statusFilter, setStatusFilter] = useState('')
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({
    slug: '',
    name: '',
    tagline: '',
    accentColor: '#FF4D00',
    sortOrder: 50,
    postPolicy: 'all_members' as 'all_members' | 'board_members' | 'staff_only',
    visibility: 'public' as 'public' | 'restricted' | 'private',
    joinMode: 'open' as 'open' | 'approval' | 'invite_only',
    allowMemberThreads: true,
    allowNonMemberInteract: true,
  })

  const [reports, setReports] = useState<AdminCircleReport[]>([])
  const [reportStatus, setReportStatus] = useState<'open' | 'resolved' | 'dismissed' | 'all'>('open')

  const [invites, setInvites] = useState<AdminRegInvite[]>([])
  const [inviteScope, setInviteScope] = useState<'all' | 'admin' | 'member'>('all')
  const [inviteMaxUses, setInviteMaxUses] = useState(5)
  const [inviteExpireDays, setInviteExpireDays] = useState('0')
  const [inviteNote, setInviteNote] = useState('')
  const [latestCode, setLatestCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AdminCircleRow | null>(null)
  const [reportModal, setReportModal] = useState<{
    rep: AdminCircleReport
    status: 'resolved' | 'dismissed'
    contentAction: 'none' | 'hide' | 'delete'
  } | null>(null)
  const [modalBusy, setModalBusy] = useState(false)

  const loadForumThreads = useCallback(async () => {
    if (!canModerate) return
    const qs = new URLSearchParams()
    if (threadFilter) qs.set('filter', threadFilter)
    if (threadQ.trim()) qs.set('q', threadQ.trim())
    const res = await adminApi<{ threads: AdminForumThreadRow[] }>(
      `/forum/threads${qs.toString() ? `?${qs.toString()}` : ''}`,
    )
    setForumThreads(res.threads || [])
  }, [canModerate, threadFilter, threadQ])

  const loadCircles = useCallback(async () => {
    const qs = new URLSearchParams()
    if (statusFilter) qs.set('status', statusFilter)
    if (q.trim()) qs.set('q', q.trim())
    const res = await adminApi<{ circles: AdminCircleRow[]; stats: typeof stats }>(
      `/circles${qs.toString() ? `?${qs.toString()}` : ''}`,
    )
    setCircles(res.circles || [])
    if (res.stats) setStats(res.stats)
  }, [statusFilter, q])

  const loadReports = useCallback(async () => {
    if (!canModerate) return
    const res = await adminApi<{ reports: AdminCircleReport[] }>(
      `/circles/reports?status=${encodeURIComponent(reportStatus)}`,
    )
    setReports(res.reports || [])
  }, [canModerate, reportStatus])

  const loadInvites = useCallback(async () => {
    if (!isAdmin) return
    const res = await adminApi<{ invites: AdminRegInvite[] }>(
      `/reg-invites?scope=${encodeURIComponent(inviteScope)}`,
    )
    setInvites(res.invites || [])
  }, [isAdmin, inviteScope])

  useEffect(() => {
    if (subTab === 'circles') {
      void loadCircles().catch(() => {})
    } else if (subTab === 'threads') {
      void loadForumThreads().catch(() => {})
    } else if (subTab === 'reports') {
      void loadReports().catch(() => {})
      void loadCircles().catch(() => {})
    } else if (subTab === 'thread_types') {
      void loadCircles().catch(() => {})
    } else if (subTab === 'invites') void loadInvites().catch(() => {})
  }, [subTab, loadCircles, loadForumThreads, loadReports, loadInvites])

  async function handleAdminModerateThread(
    threadId: string,
    action: 'global_pin' | 'global_unpin' | 'essence' | 'unessence' | 'pin' | 'unpin' | 'lock' | 'unlock' | 'hide' | 'publish',
    msg: string,
  ) {
    try {
      await moderateThread(threadId, { action })
      toast.success(msg)
      await loadForumThreads()
    } catch (err) {
      toast.error(err instanceof ApiError ? `操作失败：${err.message}` : '操作失败')
    }
  }

  async function handleCreateCircle(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await adminApi('/circles', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          allowMemberThreads: form.postPolicy !== 'staff_only',
        }),
      })
      setForm({
        slug: '',
        name: '',
        tagline: '',
        accentColor: '#FF4D00',
        sortOrder: 50,
        postPolicy: 'all_members',
        visibility: 'public',
        joinMode: 'open',
        allowMemberThreads: true,
        allowNonMemberInteract: true,
      })
      setCreating(false)
      toast.success('新论坛板块已创建')
      await loadCircles()
      onCountsChanged?.()
    } catch (err) {
      toast.error(err instanceof ApiError ? `创建失败：${err.code}` : '创建板块失败')
    } finally {
      setBusy(false)
    }
  }

  async function handlePatchCircle(id: string, patch: Record<string, unknown>, msg: string) {
    try {
      await adminApi(`/circles/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      toast.success(msg)
      await loadCircles()
      onCountsChanged?.()
    } catch (err) {
      toast.error(err instanceof ApiError ? `操作失败：${err.code}` : '操作失败')
    }
  }

  function handleDeleteCircle(c: AdminCircleRow) {
    setDeleteTarget(c)
  }

  async function confirmDeleteCircle(typed: string) {
    if (!deleteTarget) return
    if (typed.trim().toLowerCase() !== deleteTarget.slug) return
    setModalBusy(true)
    try {
      await adminApi(`/circles/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmSlug: deleteTarget.slug }),
      })
      toast.success(`板块 /f/${deleteTarget.slug} 已删除`)
      setDeleteTarget(null)
      await loadCircles()
      onCountsChanged?.()
    } catch (err) {
      toast.error(err instanceof ApiError ? `删除失败：${err.code}` : '删除失败')
    } finally {
      setModalBusy(false)
    }
  }

  function handleReportAction(
    rep: AdminCircleReport,
    status: 'resolved' | 'dismissed',
    contentAction: 'none' | 'hide' | 'delete' = 'none',
  ) {
    setReportModal({ rep, status, contentAction })
  }

  async function confirmReportAction(note: string) {
    if (!reportModal) return
    setModalBusy(true)
    try {
      await adminApi(`/circles/reports/${encodeURIComponent(reportModal.rep.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: reportModal.status,
          resolutionNote: note.trim(),
          contentAction: reportModal.contentAction,
        }),
      })
      toast.success('举报已处理')
      setReportModal(null)
      await loadReports()
      await loadCircles()
      onCountsChanged?.()
      broadcastAuthChange('notifications')
    } catch (err) {
      toast.error(err instanceof ApiError ? `处理失败：${err.code}` : '处理失败')
    } finally {
      setModalBusy(false)
    }
  }

  async function handleCreateRegInvite(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await adminApi<{ invite: { code: string } }>('/reg-invites', {
        method: 'POST',
        body: JSON.stringify({
          maxUses: inviteMaxUses,
          expireDays: Number(inviteExpireDays) || 0,
          note: inviteNote.trim(),
        }),
      })
      setLatestCode(res.invite.code)
      setInviteNote('')
      toast.success('注册邀请码已生成，请及时复制保存')
      await loadInvites()
    } catch (err) {
      toast.error(err instanceof ApiError ? `生成失败：${err.code}` : '生成失败')
    } finally {
      setBusy(false)
    }
  }

  async function handleRevokeRegInvite(id: string) {
    try {
      await adminApi(`/reg-invites/${encodeURIComponent(id)}`, { method: 'DELETE' })
      toast.success('邀请码已作废')
      await loadInvites()
    } catch (err) {
      toast.error(err instanceof ApiError ? `操作失败：${err.code}` : '操作失败')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {mode === 'governance' && (
        <div className="ac-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
          <div className="ac-kpi-card">
            <span className="ac-kpi-label">板块总数</span>
            <strong className="ac-kpi-val">{stats.totalCircles}</strong>
          </div>
          <div className="ac-kpi-card">
            <span className="ac-kpi-label">运行中板块</span>
            <strong className="ac-kpi-val">{stats.activeCircles}</strong>
          </div>
          <div className="ac-kpi-card">
            <span className="ac-kpi-label">主题帖 / 回复</span>
            <strong className="ac-kpi-val">
              {stats.totalThreads} / {stats.totalReplies}
            </strong>
          </div>
          <div className="ac-kpi-card">
            <span className="ac-kpi-label">待处理举报</span>
            <strong className="ac-kpi-val" style={{ color: stats.openReports > 0 ? '#d92d20' : undefined }}>
              {stats.openReports}
            </strong>
          </div>
        </div>
      )}

      {mode === 'governance' && (
        <AdminSubTabs
          ariaLabel="论坛治理子视图"
          active={subTab === 'invites' ? 'circles' : subTab}
          onChange={switchGovTab}
          items={[
            { id: 'circles', label: '板块目录与策略' },
            { id: 'threads', label: '置顶与精华', visible: canModerate },
            { id: 'reports', label: '全站举报队列', badge: stats.openReports, visible: canModerate },
            { id: 'thread_types', label: '帖子类型与字段', visible: isAdmin },
          ]}
          rightSlot={
            <>
              {isAdmin && onNavigate && (
                <button
                  type="button"
                  className="ac-btn"
                  onClick={() => onNavigate('community-access/policy')}
                >
                  <span>邀请与准入策略</span> <ArrowRightIcon size={12} />
                </button>
              )}
              {isAdmin && subTab === 'circles' && (
                <button type="button" className="ac-btn ac-btn-primary" onClick={() => setCreating(v => !v)}>
                  {creating ? '收起表单' : '+ 新建板块'}
                </button>
              )}
            </>
          }
        />
      )}

      <div className="ac-panel">
        {mode === 'invites' && (
          <div className="ac-panel-head">
            <h2>管理员注册邀请码与会员邀请短链</h2>
          </div>
        )}

        {subTab === 'threads' && canModerate && (
          <>
            <div className="ac-toolbar ac-toolbar-start" style={{ marginBottom: 14 }}>
              <input
                className="ac-input"
                style={{ maxWidth: 260 }}
                placeholder="搜索主题标题 / 板块 / 作者…"
                value={threadQ}
                onChange={e => setThreadQ(e.target.value)}
              />
              <SwissSelect
                size="sm"
                style={{ width: 170 }}
                ariaLabel="主题筛选"
                value={threadFilter}
                onChange={setThreadFilter}
                options={[
                  { value: '', label: '全部主题' },
                  { value: 'global_pinned', label: '全站置顶' },
                  { value: 'essence', label: '精华帖' },
                  { value: 'pinned', label: '板块置顶' },
                  { value: 'locked', label: '已锁帖' },
                ]}
              />
            </div>
            <div className="ac-table-wrap">
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>主题 / 板块</th>
                    <th>状态标记</th>
                    <th>作者</th>
                    <th>回复 / 浏览</th>
                    <th>治理操作</th>
                  </tr>
                </thead>
                <tbody>
                  {forumThreads.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)', padding: 24 }}>
                        暂无匹配主题
                      </td>
                    </tr>
                  ) : (
                    forumThreads.map(th => (
                      <tr key={th.id}>
                        <td>
                          <a
                            href={`/t/${encodeURIComponent(th.id)}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{ fontWeight: 700, color: 'var(--ink)' }}
                          >
                            {th.title}
                          </a>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)', marginTop: 2 }}>
                            /f/{th.circleSlug} · {th.circleName}
                            {th.tags.length > 0 ? ` · ${th.tags.map(tg => `#${tg}`).join(' ')}` : ''}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {th.globalPinned && <span className="ac-badge">全站置顶</span>}
                            {th.isEssence && <span className="ac-badge">精华</span>}
                            {th.pinned && <span className="ac-badge ac-badge-muted">板块置顶</span>}
                            {th.locked && <span className="ac-badge ac-badge-muted">已锁</span>}
                            {th.status !== 'published' && <span className="ac-badge ac-badge-muted">{th.status}</span>}
                          </div>
                        </td>
                        <td>@{th.author.username}</td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>
                          {th.replyCount} / {th.viewCount}
                        </td>
                        <td>
                          <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="ac-btn"
                              onClick={() =>
                                void handleAdminModerateThread(
                                  th.id,
                                  th.globalPinned ? 'global_unpin' : 'global_pin',
                                  th.globalPinned ? '已取消全站置顶' : '已设为全站置顶',
                                )
                              }
                            >
                              {th.globalPinned ? '撤全站置顶' : '全站置顶'}
                            </button>
                            <button
                              type="button"
                              className="ac-btn"
                              onClick={() =>
                                void handleAdminModerateThread(
                                  th.id,
                                  th.isEssence ? 'unessence' : 'essence',
                                  th.isEssence ? '已取消精华' : '已设为精华帖',
                                )
                              }
                            >
                              {th.isEssence ? '取消精华' : '设为精华'}
                            </button>
                            <button
                              type="button"
                              className="ac-btn"
                              onClick={() =>
                                void handleAdminModerateThread(
                                  th.id,
                                  th.locked ? 'unlock' : 'lock',
                                  th.locked ? '已解锁主题' : '已锁定主题',
                                )
                              }
                            >
                              {th.locked ? '解锁' : '锁帖'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {subTab === 'thread_types' && isAdmin && <ThreadTypesAdminPanel />}

        {subTab === 'circles' && (
          <>
            {creating && isAdmin && (
              <form
                onSubmit={e => void handleCreateCircle(e)}
                style={{
                  padding: 16,
                  border: '1px solid var(--line-strong)',
                  borderRadius: 'var(--radius-control)',
                  background: 'var(--bg-elevated)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  marginBottom: 14,
                }}
              >
                <div className="ac-form-grid">
                  <div className="ac-field">
                    <label>板块 Slug（小写字母/数字/短横线）</label>
                    <input
                      className="ac-input"
                      required
                      value={form.slug}
                      onChange={e => setForm({ ...form, slug: e.target.value })}
                      placeholder="systems"
                    />
                  </div>
                  <div className="ac-field">
                    <label>板块名称</label>
                    <input
                      className="ac-input"
                      required
                      value={form.name}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                    <label>简介标语</label>
                    <input
                      className="ac-input"
                      value={form.tagline}
                      onChange={e => setForm({ ...form, tagline: e.target.value })}
                    />
                  </div>
                  <div className="ac-field">
                    <label>发帖权限策略</label>
                    <SwissSelect
                      ariaLabel="发帖权限策略"
                      value={form.postPolicy}
                      onChange={v =>
                        setForm({
                          ...form,
                          postPolicy: v as 'all_members' | 'board_members' | 'staff_only',
                          allowMemberThreads: v !== 'staff_only',
                        })
                      }
                      options={[
                        { value: 'all_members', label: '开放自由发帖（登录即可发帖）' },
                        { value: 'board_members', label: '仅限板块成员发帖' },
                        { value: 'staff_only', label: '仅版主与管理员可发帖' },
                      ]}
                    />
                  </div>
                  <div className="ac-field">
                    <label>排序权重</label>
                    <input
                      type="number"
                      className="ac-input"
                      value={form.sortOrder}
                      onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="ac-field">
                    <label>板块标识色</label>
                    <input
                      className="ac-input"
                      placeholder="#FF4D00"
                      value={form.accentColor}
                      onChange={e => setForm({ ...form, accentColor: e.target.value })}
                    />
                  </div>
                  <div className="ac-field">
                    <label>可见性</label>
                    <SwissSelect
                      ariaLabel="可见性"
                      value={form.visibility}
                      onChange={v => setForm({ ...form, visibility: v as 'public' | 'restricted' | 'private' })}
                      options={[
                        { value: 'public', label: '公开板块 (Public)' },
                        { value: 'restricted', label: '受限板块 (Restricted)' },
                        { value: 'private', label: '私密板块 (Private)' },
                      ]}
                    />
                  </div>
                  <div className="ac-field">
                    <label>加入方式</label>
                    <SwissSelect
                      ariaLabel="加入方式"
                      value={form.joinMode}
                      onChange={v => setForm({ ...form, joinMode: v as 'open' | 'approval' | 'invite_only' })}
                      options={[
                        { value: 'open', label: '开放访问 (Open)' },
                        { value: 'approval', label: '入版审批 (Approval)' },
                        { value: 'invite_only', label: '仅限邀请 (Invite Only)' },
                      ]}
                    />
                  </div>
                  <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                    <label className="ac-toggle-row">
                      <input
                        type="checkbox"
                        className="sw-switch"
                        checked={form.allowMemberThreads}
                        onChange={e => setForm({ ...form, allowMemberThreads: e.target.checked })}
                      />
                      <span>允许普通成员发起新主题帖（关闭后仅总版主/版主与站务可发公告或主题）</span>
                    </label>
                  </div>
                  <div
                    className="ac-field"
                    style={{
                      gridColumn: '1 / -1',
                      opacity: form.visibility === 'public' ? 1 : 0.62,
                    }}
                  >
                    <label className="ac-toggle-row">
                      <input
                        type="checkbox"
                        className="sw-switch"
                        disabled={form.visibility !== 'public'}
                        checked={form.visibility === 'public' && form.allowNonMemberInteract}
                        onChange={e => setForm({ ...form, allowNonMemberInteract: e.target.checked })}
                      />
                      <span>
                        允许所有登录用户直接回复与互动（仅公开板块生效；开启后无需申请即可直接回复、点赞、投票与报名）
                      </span>
                    </label>
                  </div>
                </div>
                <div>
                  <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                    确认创建
                  </button>
                </div>
              </form>
            )}

            <div className="ac-toolbar ac-toolbar-start" style={{ marginBottom: 14 }}>
              <input
                className="ac-input"
                style={{ maxWidth: 240 }}
                placeholder="搜索板块名称或 slug…"
                value={q}
                onChange={e => setQ(e.target.value)}
              />
              <SwissSelect
                size="sm"
                style={{ width: 160 }}
                ariaLabel="状态筛选"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: '', label: '全部状态' },
                  { value: 'active', label: '运行中' },
                  { value: 'archived', label: '已归档' },
                ]}
              />
            </div>

            <div className="ac-table-wrap">
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>板块</th>
                    <th>可见 / 策略</th>
                    <th>状态</th>
                    <th>关注 / 主题</th>
                    <th>创建者</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {circles.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: 'var(--muted)', textAlign: 'center', padding: 24 }}>
                        暂无板块记录
                      </td>
                    </tr>
                  ) : (
                    circles.map(c => (
                      <tr key={c.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span
                              style={{
                                width: 8,
                                height: 8,
                                background: c.accentColor || 'var(--accent)',
                                display: 'inline-block',
                                flexShrink: 0,
                              }}
                            />
                            <strong>{c.name}</strong>
                          </div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                            <a
                              href={`/f/${encodeURIComponent(c.slug)}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}
                            >
                              <span>/f/{c.slug}</span> <ArrowUpRightIcon size={11} />
                            </a>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            <span className="ac-badge">
                              {c.visibility === 'public'
                                ? '公开'
                                : c.visibility === 'restricted'
                                  ? '仅成员可见'
                                  : '私密'}
                            </span>
                            <span className="ac-badge ac-badge-muted">
                              {c.postPolicy === 'staff_only'
                                ? '仅版主发帖'
                                : c.postPolicy === 'board_members'
                                  ? '成员发帖'
                                  : '开放发帖'}
                            </span>
                          </div>
                        </td>
                        <td>
                          {c.status === 'active' ? (
                            <MemberStatusBadge status="active" label="已上线" />
                          ) : c.status === 'pending_approval' ? (
                            <MemberStatusBadge status="muted" label="待审批" />
                          ) : (
                            <span className="ac-badge ac-badge-muted">已归档</span>
                          )}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>
                          {c.memberCount} / {c.threadCount}
                        </td>
                        <td>{c.creator ? `@${c.creator.username}` : '—'}</td>
                        <td>
                          {isAdmin && (
                            <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
                              {c.status === 'pending_approval' && (
                                <button
                                  type="button"
                                  className="ac-btn ac-btn-primary"
                                  onClick={() => void handlePatchCircle(c.id, { status: 'active' }, '已批准板块上线')}
                                >
                                  批准上线
                                </button>
                              )}
                              {c.visibility === 'public' && (
                                <button
                                  type="button"
                                  className="ac-btn"
                                  onClick={() =>
                                    void handlePatchCircle(
                                      c.id,
                                      { allowNonMemberInteract: c.allowNonMemberInteract === false },
                                      c.allowNonMemberInteract === false
                                        ? '已开启公开直接互动（登录用户可直接发帖、回复与点赞）'
                                        : '已关闭公开直接互动（需具备板块权限方可互动）',
                                    )
                                  }
                                >
                                  {c.allowNonMemberInteract !== false ? '关公开互动' : '开公开互动'}
                                </button>
                              )}
                              {c.status === 'active' ? (
                                <button
                                  type="button"
                                  className="ac-btn"
                                  onClick={() => void handlePatchCircle(c.id, { status: 'archived' }, '已归档')}
                                >
                                  归档
                                </button>
                              ) : c.status === 'archived' ? (
                                <button
                                  type="button"
                                  className="ac-btn"
                                  onClick={() => void handlePatchCircle(c.id, { status: 'active' }, '已恢复运行')}
                                >
                                  恢复
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="ac-btn ac-btn-danger"
                                onClick={() => void handleDeleteCircle(c)}
                              >
                                删除
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {subTab === 'reports' && (
          <>
            <div className="ac-toolbar ac-toolbar-start" style={{ marginBottom: 14 }}>
              <div className="ac-tabs">
                {(
                  [
                    ['open', '待处理'],
                    ['resolved', '已结案'],
                    ['dismissed', '已驳回'],
                    ['all', '全部'],
                  ] as const
                ).map(([st, label]) => (
                  <button
                    key={st}
                    type="button"
                    className={`ac-tab${reportStatus === st ? ' is-active' : ''}`}
                    onClick={() => setReportStatus(st)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="ac-table-wrap">
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>板块</th>
                    <th>目标</th>
                    <th>原因 / 详情</th>
                    <th>举报人</th>
                    <th>时间</th>
                    <th>处置</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: 'var(--muted)', textAlign: 'center', padding: 24 }}>
                        当前筛选下暂无举报记录
                      </td>
                    </tr>
                  ) : (
                    reports.map(r => (
                      <tr key={r.id}>
                        <td>/f/{r.circleSlug}</td>
                        <td>
                          <span className="ac-badge">
                            {r.targetType === 'thread' ? '话题' : r.targetType === 'reply' ? '回复' : '用户'}
                          </span>{' '}
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                            {r.targetId.slice(0, 8)}
                          </span>
                        </td>
                        <td>
                          <strong>{r.reason}</strong>
                          {r.detail && <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{r.detail}</div>}
                        </td>
                        <td>@{r.reporter.username}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>
                          {formatAdminTime(r.createdAt)}
                        </td>
                        <td>
                          {r.status === 'open' ? (
                            <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="ac-btn ac-btn-primary"
                                onClick={() => void handleReportAction(r, 'resolved', 'none')}
                              >
                                仅处理
                              </button>
                              {(r.targetType === 'thread' || r.targetType === 'reply') && (
                                <button
                                  type="button"
                                  className="ac-btn ac-btn-danger"
                                  onClick={() => void handleReportAction(r, 'resolved', 'hide')}
                                >
                                  隐藏内容
                                </button>
                              )}
                              <button
                                type="button"
                                className="ac-btn"
                                onClick={() => void handleReportAction(r, 'dismissed', 'none')}
                              >
                                驳回
                              </button>
                            </div>
                          ) : r.status === 'resolved' ? (
                            <MemberStatusBadge status="active" label="已处理" />
                          ) : (
                            <span className="ac-badge ac-badge-muted">已驳回</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {subTab === 'invites' && isAdmin && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            <form
              onSubmit={e => void handleCreateRegInvite(e)}
              style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}
            >
              <div className="ac-field" style={{ flex: '0 0 auto' }}>
                <label>可用次数</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  className="ac-input"
                  style={{ width: 96 }}
                  value={inviteMaxUses}
                  onChange={e => setInviteMaxUses(Number(e.target.value) || 1)}
                />
              </div>
              <div className="ac-field" style={{ flex: '0 0 auto' }}>
                <label>有效期</label>
                <SwissSelect
                  ariaLabel="注册邀请码有效期"
                  style={{ width: 132 }}
                  value={inviteExpireDays}
                  onChange={setInviteExpireDays}
                  options={[
                    { value: '0', label: '长期有效' },
                    { value: '1', label: '1 天' },
                    { value: '7', label: '7 天' },
                    { value: '14', label: '14 天' },
                    { value: '30', label: '30 天' },
                    { value: '90', label: '90 天' },
                  ]}
                />
              </div>
              <div className="ac-field" style={{ flex: '1 1 200px', minWidth: 0 }}>
                <label>备注（选填）</label>
                <input
                  className="ac-input"
                  style={{ width: '100%' }}
                  value={inviteNote}
                  onChange={e => setInviteNote(e.target.value)}
                  placeholder="例如：内测首批邀请"
                />
              </div>
              <button
                type="submit"
                className="ac-btn ac-btn-primary"
                disabled={busy}
              >
                + 生成注册邀请码
              </button>
            </form>

            {latestCode && (
              <div className="ac-inline-highlight-box">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>最新生成邀请码：</span>
                  <code
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                      fontSize: '0.95rem',
                      padding: '3px 8px',
                      border: '1px solid var(--line-strong)',
                      borderRadius: 'var(--radius-badge)',
                      background: 'var(--surface)',
                      userSelect: 'all',
                    }}
                  >
                    {latestCode}
                  </code>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="ac-btn ac-btn-primary"
                    onClick={() => {
                      void navigator.clipboard?.writeText(latestCode)
                      toast.success('已复制邀请码')
                    }}
                  >
                    复制邀请码
                  </button>
                  <button
                    type="button"
                    className="ac-btn"
                    onClick={() => {
                      const url = `${window.location.origin}/i/${encodeURIComponent(latestCode)}`
                      void navigator.clipboard?.writeText(url)
                      toast.success('已复制专属邀请短链')
                    }}
                  >
                    复制注册短链
                  </button>
                </div>
              </div>
            )}

            <div className="ac-toolbar ac-toolbar-start">
              <div className="ac-tabs">
                {(
                  [
                    ['all', '全部邀请码'],
                    ['admin', '团队发码'],
                    ['member', '会员发码'],
                  ] as const
                ).map(([sc, label]) => (
                  <button
                    key={sc}
                    type="button"
                    className={`ac-tab${inviteScope === sc ? ' is-active' : ''}`}
                    onClick={() => setInviteScope(sc)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ac-table-wrap">
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>邀请码</th>
                    <th>来源 / 发起人</th>
                    <th>已用 / 上限</th>
                    <th>备注</th>
                    <th>创建 / 有效期</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {invites.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: 24 }}>
                        暂无符合条件的注册邀请码
                      </td>
                    </tr>
                  ) : (
                    invites.map(inv => (
                      <tr key={inv.id}>
                        <td>
                          {inv.code ? (
                            <code
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 700,
                                padding: '2px 6px',
                                border: '1px solid var(--line)',
                                borderRadius: 'var(--radius-badge)',
                                background: 'var(--bg-elevated)',
                                userSelect: 'all',
                              }}
                            >
                              {inv.code}
                            </code>
                          ) : (
                            <div>
                              <code>{inv.codePrefix}…</code>
                              <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 2 }}>
                                旧记录仅存前缀，请新生成查看完整码
                              </div>
                            </div>
                          )}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span
                              className={`ac-badge${inv.issuerScope === 'member' ? ' ac-badge-accent' : ' ac-badge-muted'}`}
                            >
                              {inv.issuerScope === 'member' ? '会员' : '团队'}
                            </span>
                            <span>{inv.creatorUsername ? `@${inv.creatorUsername}` : inv.creatorName || '—'}</span>
                            {inv.creatorUid ? (
                              <span style={{ color: 'var(--muted)' }}>UID {inv.creatorUid}</span>
                            ) : null}
                          </div>
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
                          {inv.usesCount} / {inv.maxUses}
                        </td>
                        <td>{inv.note || '—'}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          <div>{formatAdminTime(inv.createdAt)}</div>
                          {inv.expiresAt && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--muted)', marginTop: 2 }}>
                              到期 {formatAdminTime(inv.expiresAt)}
                            </div>
                          )}
                        </td>
                        <td>
                          {inv.revokedAt ? (
                            <span className="ac-badge ac-badge-muted">已作废</span>
                          ) : (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {inv.code && (
                                <>
                                  <button
                                    type="button"
                                    className="ac-btn"
                                    onClick={() => {
                                      void navigator.clipboard?.writeText(inv.code)
                                      toast.success('已复制邀请码')
                                    }}
                                  >
                                    复制码
                                  </button>
                                  <button
                                    type="button"
                                    className="ac-btn"
                                    onClick={() => {
                                      const path = inv.invitePath || `/i/${encodeURIComponent(inv.code)}`
                                      const url = `${window.location.origin}${path}`
                                      void navigator.clipboard?.writeText(url)
                                      toast.success('已复制专属邀请短链')
                                    }}
                                  >
                                    复制短链
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                className="ac-btn ac-btn-danger"
                                onClick={() => void handleRevokeRegInvite(inv.id)}
                              >
                                作废
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <PromptDialog
        open={Boolean(deleteTarget)}
        title="永久删除板块"
        description={
          deleteTarget
            ? `永久删除板块「${deleteTarget.name}」(/f/${deleteTarget.slug}) 将同时清除其全部主题帖与回复，且不可恢复。`
            : undefined
        }
        label={deleteTarget ? `请输入板块 slug (${deleteTarget.slug}) 确认` : '确认 slug'}
        placeholder={deleteTarget?.slug}
        matchValue={deleteTarget?.slug}
        confirmLabel="永久删除"
        danger
        busy={modalBusy}
        onSubmit={confirmDeleteCircle}
        onClose={() => setDeleteTarget(null)}
      />

      <PromptDialog
        open={Boolean(reportModal)}
        title={
          reportModal?.status === 'dismissed'
            ? '驳回举报'
            : reportModal?.contentAction === 'delete'
              ? '删除目标内容并结案'
              : reportModal?.contentAction === 'hide'
                ? '隐藏目标内容并结案'
                : '结案处理举报'
        }
        description={
          reportModal
            ? `板块：${reportModal.rep.circleName} (/f/${reportModal.rep.circleSlug}) · 对象：${formatAuditTargetType(reportModal.rep.targetType, language)}`
            : undefined
        }
        label="处置说明（选填）"
        placeholder="填写处理备注或留空直接确认…"
        required={false}
        confirmLabel="确认提交"
        danger={reportModal?.contentAction === 'delete'}
        busy={modalBusy}
        onSubmit={confirmReportAction}
        onClose={() => setReportModal(null)}
      />
    </div>
  )
}
