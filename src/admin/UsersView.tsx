import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ApiError, GuestbookAvatar } from '../guestbook/shared'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { MemberStatusBadge } from '../components/RoleBadge'
import { UidBadge } from '../components/UidBadge'
import { CoinLevelBadge, CustomSealBadge } from '../economy/CoinLevelBadge'
import { EquippedMedalsRow } from '../economy/MedalBadge'
import type { EquippedMedalItem, MedalConfig } from '../economy/economyApi'
import { adminApi, formatAdminTime, formatBytes, type AdminUser, type MediaItem, type Role } from './adminApi'
import { format2faBadge, useAdminI18n } from './adminI18n'
import { AdminModal, ConfirmDialog, PromptDialog } from './AdminModal'
import { AssignUidModal, UidVaultPanel, type AssignUidTargetUser } from './UidVaultPanel'
import { loadWebpOptimizePref, maybeOptimizeImageToWebp } from './imageOptimize'

interface UsersViewProps {
  currentUser: AdminUser
  mode?: 'staff' | 'members' | 'uids'
  onCurrentUserUpdated?: (user: AdminUser) => void
  onCountsChanged?: () => void
}

interface CommunityMemberRow {
  id: string
  uid?: number | null
  isVanityUid?: boolean
  uidLabel?: string
  username: string
  displayName: string
  email: string
  avatarUrl: string
  status: 'active' | 'disabled' | 'pending_verification' | 'pending_approval' | 'suspended'
  emailVerifiedAt: string | null
  circleQuota: number
  inviteQuota?: number | null
  effectiveInviteQuota?: number
  inviteExpireDays?: number | null
  effectiveInviteExpireDays?: number
  invitedCount?: number
  invitedBy?: {
    uid: number | null
    username: string
    displayName: string
  } | null
  circlesJoined: number
  threadsCount: number
  repliesCount: number
  coinBalance?: number
  coinEarnedTotal?: number
  coinLevel?: number
  coinLevelInfo?: { level: number; nameZh: string; nameEn: string; badgeTone?: string } | null
  customSeal?: string
  avatarFrame?: string
  equippedMedals?: EquippedMedalItem[]
  ownedMedalsCount?: number
  createdAt: string
  lastLoginAt: string | null
}

export function UsersView({
  currentUser,
  mode = 'staff',
  onCurrentUserUpdated,
  onCountsChanged,
}: UsersViewProps) {
  const { language, s } = useAdminI18n()
  const viewMode = mode
  const [users, setUsers] = useState<AdminUser[]>([])
  const [members, setMembers] = useState<CommunityMemberRow[]>([])
  const [defaultMemberInviteQuota, setDefaultMemberInviteQuota] = useState(5)
  const [defaultMemberInviteExpireDays, setDefaultMemberInviteExpireDays] = useState(7)
  const [memberStatusFilter, setMemberStatusFilter] = useState('')
  const [memberQuery, setMemberQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({
    username: '',
    displayName: '',
    email: '',
    role: 'editor' as Role,
    password: '',
    uid: '',
  })
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null)
  const [assignUidTarget, setAssignUidTarget] = useState<AssignUidTargetUser | null>(null)
  const [coinTarget, setCoinTarget] = useState<CommunityMemberRow | null>(null)
  const [coinDelta, setCoinDelta] = useState('50')
  const [coinReason, setCoinReason] = useState('')
  const [medalTarget, setMedalTarget] = useState<CommunityMemberRow | null>(null)
  const [medalChoices, setMedalChoices] = useState<MedalConfig[]>([])
  const [selectedMedalKey, setSelectedMedalKey] = useState('m_genesis_pillar')
  const [medalNote, setMedalNote] = useState('')
  const [ecoModalBusy, setEcoModalBusy] = useState(false)
  const [uploadingUserId, setUploadingUserId] = useState<string | null>(null)
  const avatarTargetRef = useRef<AdminUser | null>(null)
  const avatarInputRef = useRef<HTMLInputElement | null>(null)
  const [rev, setRev] = useState(0)

  useEffect(() => {
    if (viewMode === 'staff') {
      void adminApi<{ users: AdminUser[] }>('/users').then(r => {
        const staffOnly = (r.users || []).filter(u =>
          ['admin', 'editor', 'moderator'].includes(u.role),
        )
        setUsers(staffOnly)
        const self = staffOnly.find(u => u.id === currentUser.id)
        if (self && self.uid !== currentUser.uid) {
          onCurrentUserUpdated?.(self)
        }
      })
    } else if (viewMode === 'members') {
      const qs = new URLSearchParams()
      if (memberStatusFilter) qs.set('status', memberStatusFilter)
      if (memberQuery.trim()) qs.set('q', memberQuery.trim())
      void adminApi<{
        members: CommunityMemberRow[]
        defaultMemberInviteQuota?: number
        defaultMemberInviteExpireDays?: number
      }>(
        `/members${qs.toString() ? `?${qs.toString()}` : ''}`,
      ).then(r => {
        setMembers(r.members || [])
        if (typeof r.defaultMemberInviteQuota === 'number') {
          setDefaultMemberInviteQuota(r.defaultMemberInviteQuota)
        }
        if (typeof r.defaultMemberInviteExpireDays === 'number') {
          setDefaultMemberInviteExpireDays(r.defaultMemberInviteExpireDays)
        }
      })
    }
  }, [rev, viewMode, memberStatusFilter, memberQuery, currentUser.id, currentUser.uid, onCurrentUserUpdated])

  async function patchMember(id: string, patch: Record<string, unknown>, msg = '社区会员状态已更新') {
    try {
      await adminApi(`/members/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      toast.success(msg)
      setRev(r => r + 1)
      onCountsChanged?.()
    } catch (err) {
      toast.error(err instanceof ApiError ? `操作失败：${err.code}` : '更新会员失败')
    }
  }

  async function createUser(e: FormEvent) {
    e.preventDefault()
    try {
      const cleanUid = form.uid.trim().replace(/^#/, '')
      const payload: Record<string, unknown> = {
        username: form.username,
        displayName: form.displayName,
        email: form.email,
        role: form.role,
        password: form.password,
      }
      if (cleanUid) {
        if (!/^[1-9]\d{0,8}$/.test(cleanUid)) {
          toast.error('指定 UID 必须为正整数')
          return
        }
        payload.uid = Number(cleanUid)
      }
      const res = await adminApi<{ user?: AdminUser }>('/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      setForm({ username: '', displayName: '', email: '', role: 'editor', password: '', uid: '' })
      setCreating(false)
      toast.success(res.user?.uid ? `新后台账号已创建（UID ${res.user.uid}）` : '新后台账号已创建')
      setRev(r => r + 1)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'uid_taken') {
        toast.error('指定的 UID 已被占用，请换一个号码或留空自动发号')
      } else if (err instanceof ApiError && err.code === 'username_numeric_not_allowed') {
        toast.error('用户名不能为纯数字（请包含字母或符号）')
      } else if (err instanceof ApiError && err.code === 'email_taken') {
        toast.error('该邮箱已被其他账号使用，请更换邮箱')
      } else if (err instanceof ApiError && err.code === 'username_exists') {
        toast.error('用户名已存在，请换一个用户名')
      } else {
        toast.error(err instanceof ApiError ? `创建失败：${err.code}` : '创建账号失败')
      }
    }
  }

  async function updateUser(id: string, patch: Record<string, unknown>, successMsg = '账号信息已更新') {
    try {
      const res = await adminApi<{ user: AdminUser }>(`/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      if (id === currentUser.id && res.user) {
        onCurrentUserUpdated?.(res.user)
      }
      toast.success(successMsg)
      setRev(r => r + 1)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'cannot_disable_self') {
        toast.error('不能停用当前登录的管理员账号')
      } else if (err instanceof ApiError && err.code === 'last_admin_protected') {
        toast.error('系统至少保留一位正常状态的超级管理员')
      } else if (err instanceof ApiError && err.code === 'email_taken') {
        toast.error('该邮箱已被其他账号使用')
      } else {
        toast.error(err instanceof ApiError ? `操作被拒绝：${err.code}` : '更新账号失败')
      }
    }
  }

  function triggerUserAvatarUpload(target: AdminUser) {
    avatarTargetRef.current = target
    avatarInputRef.current?.click()
  }

  async function handleUserAvatarFileChange(e: ChangeEvent<HTMLInputElement>) {
    const rawFile = e.target.files?.[0]
    e.target.value = ''
    const target = avatarTargetRef.current
    avatarTargetRef.current = null
    if (!rawFile || !target) return
    setUploadingUserId(target.id)
    try {
      const { file, savedBytes } = await maybeOptimizeImageToWebp(rawFile, loadWebpOptimizePref(), 512, 0.88)
      const form = new FormData()
      form.append('file', file)
      form.append('alt', `${target.displayName || target.username} avatar`)
      const uploaded = await adminApi<{ media: MediaItem }>('/media', { method: 'POST', body: form })
      await updateUser(
        target.id,
        { avatarUrl: uploaded.media.url },
        savedBytes > 1024
          ? `已更新 @${target.username} 头像（WebP 省 ${formatBytes(savedBytes)}）`
          : `已更新 @${target.username} 头像`,
      )
    } catch (err) {
      toast.error(
        err instanceof ApiError && err.code === 'unsupported_media_type'
          ? '仅支持 PNG / JPEG / WebP / GIF / AVIF 图片格式'
          : '上传头像失败，请检查文件格式与大小（≤ 10MB）',
      )
    } finally {
      setUploadingUserId(null)
    }
  }

  async function submitMemberCoinAdjust() {
    if (!coinTarget) return
    const delta = Math.round(Number(coinDelta))
    if (!Number.isFinite(delta) || delta === 0 || !coinReason.trim()) {
      toast.error('请填写非零山石变动与调账原因')
      return
    }
    setEcoModalBusy(true)
    try {
      await adminApi('/economy/adjust', {
        method: 'POST',
        body: JSON.stringify({ userId: coinTarget.id, delta, reason: coinReason.trim() }),
      })
      toast.success(`已调整 @${coinTarget.username} 山石余额 (${delta > 0 ? `+${delta}` : delta} SS)`)
      setCoinTarget(null)
      setCoinReason('')
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `调账失败：${err.code}` : '调账失败')
    } finally {
      setEcoModalBusy(false)
    }
  }

  async function openMedalGrantModal(m: CommunityMemberRow) {
    setMedalTarget(m)
    setMedalNote('')
    if (medalChoices.length === 0) {
      try {
        const res = await adminApi<{ medals: MedalConfig[] }>('/economy/market')
        if (res.medals?.length) {
          setMedalChoices(res.medals)
          setSelectedMedalKey(res.medals.find(x => x.key === 'm_genesis_pillar')?.key || res.medals[0].key)
        }
      } catch {
        /* fallback */
      }
    }
  }

  async function submitMemberMedalGrant() {
    if (!medalTarget || !selectedMedalKey) return
    setEcoModalBusy(true)
    try {
      await adminApi('/economy/medals/grant', {
        method: 'POST',
        body: JSON.stringify({
          target: medalTarget.username,
          medalKey: selectedMedalKey,
          note: medalNote.trim() || '站长特别颁授',
        }),
      })
      toast.success(`已向 @${medalTarget.username} 颁授勋章`)
      setMedalTarget(null)
      setRev(r => r + 1)
    } catch (err) {
      toast.error(err instanceof ApiError ? `颁授失败：${err.code}` : '颁授失败')
    } finally {
      setEcoModalBusy(false)
    }
  }

  async function executeResetPassword(newPassword: string) {
    if (!resetTarget) return
    await updateUser(resetTarget.id, { password: newPassword })
    setResetTarget(null)
  }

  async function executeDelete() {
    if (!deleteTarget) return
    try {
      await adminApi(`/users/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' })
      toast.success(`账号 ${deleteTarget.username} 已删除`)
      setDeleteTarget(null)
      setRev(r => r + 1)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'user_has_community_content') {
        toast.error('该账号拥有活跃板块或社区发帖/回复记录，禁止硬删除；请使用「停用」或「封禁」替代。', 5000)
      } else {
        toast.error(err instanceof ApiError ? `删除失败：${err.code}` : '删除账号失败')
      }
    }
  }

  const panelTitle =
    viewMode === 'members'
      ? '社区注册会员与审批队列'
      : viewMode === 'uids'
        ? 'UID 号池、保留号段与靓号规则'
        : '后台站务团队与 RBAC 权限'

  return (
    <div className="ac-panel">
      <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
        <h2>{panelTitle}</h2>
        {viewMode === 'staff' && (
          <button type="button" className="ac-btn ac-btn-primary" onClick={() => setCreating(v => !v)}>
            {creating ? '收起表单' : '+ 创建员工账号'}
          </button>
        )}
      </div>

      {viewMode === 'uids' && <UidVaultPanel onMutated={() => setRev(r => r + 1)} />}

      {viewMode === 'members' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="ac-toolbar ac-toolbar-start">
            <input
              className="ac-input"
              style={{ maxWidth: 260 }}
              placeholder="搜索 UID / 用户名 / 昵称 / 邮箱…"
              value={memberQuery}
              onChange={e => setMemberQuery(e.target.value)}
            />
            <SwissSelect
              size="sm"
              style={{ width: 170 }}
              ariaLabel="会员状态筛选"
              value={memberStatusFilter}
              onChange={setMemberStatusFilter}
              options={[
                { value: '', label: '全部状态' },
                { value: 'pending_approval', label: '待审核注册' },
                { value: 'pending_verification', label: '待邮箱验证' },
                { value: 'active', label: '正常活跃' },
                { value: 'suspended', label: '已封禁' },
                { value: 'disabled', label: '已停用' },
              ]}
            />
          </div>

          <div className="ac-table-wrap">
            <table className="ac-table" style={{ fontSize: '0.82rem' }}>
              <thead>
                <tr>
                  <th>会员与身份</th>
                  <th>山石 / 境界 / 勋章</th>
                  <th>互动与邀请</th>
                  <th>邀请配额 / 有效期</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {members.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>
                      暂无符合条件的社区注册会员
                    </td>
                  </tr>
                ) : (
                  members.map(m => (
                    <tr key={m.id}>
                      <td style={{ padding: '10px 8px', minWidth: 168 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                          <UidBadge
                            uid={m.uid}
                            isVanity={m.isVanityUid}
                            label={m.uidLabel}
                            size="sm"
                            copyable
                          />
                          <strong>{m.displayName}</strong>
                        </div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)', marginBottom: 5 }}>
                          @{m.username} · {m.email}
                        </div>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                          <MemberStatusBadge
                            status={
                              m.status === 'active'
                                ? 'active'
                                : m.status === 'pending_approval' || m.status === 'pending_verification'
                                  ? 'muted'
                                  : 'banned'
                            }
                            label={
                              m.status === 'active'
                                ? '正常'
                                : m.status === 'pending_approval'
                                  ? '待审批'
                                  : m.status === 'pending_verification'
                                    ? '待验证'
                                    : m.status === 'suspended'
                                      ? '已停权'
                                      : '已禁用'
                            }
                          />
                          <span className="ac-badge ac-badge-muted">
                            {m.emailVerifiedAt ? '邮箱已验' : '未验'}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px', minWidth: 148 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                            <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                              {(m.coinBalance ?? 0).toLocaleString()} SS
                            </strong>
                            {m.coinLevelInfo && (
                              <CoinLevelBadge levelInfo={m.coinLevelInfo} lang={language} compact />
                            )}
                            {m.customSeal && <CustomSealBadge seal={m.customSeal} compact />}
                          </div>
                          {(m.ownedMedalsCount ?? 0) > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <EquippedMedalsRow medals={m.equippedMedals} language={language} size="xs" />
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}>
                                ({m.ownedMedalsCount}枚)
                              </span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px', fontFamily: 'var(--font-mono)', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
                        <div>
                          版 {m.circlesJoined} · 帖 {m.threadsCount} · 回 {m.repliesCount}
                        </div>
                        <div style={{ color: 'var(--muted)', marginTop: 3 }}>
                          {m.invitedBy ? (
                            <>由 @{m.invitedBy.username}{m.invitedBy.uid ? ` (#${m.invitedBy.uid})` : ''}</>
                          ) : (
                            '自主注册'
                          )}
                          {' · '}已邀 {m.invitedCount ?? 0}
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'nowrap' }}>
                          <input
                            key={`${m.id}-iq-${m.inviteQuota ?? 'default'}`}
                            type="number"
                            min={0}
                            max={999}
                            className="ac-input"
                            style={{ width: 58, height: 28, minHeight: 28, padding: '0 5px', fontSize: '0.76rem' }}
                            placeholder={`邀(${defaultMemberInviteQuota})`}
                            defaultValue={m.inviteQuota != null ? String(m.inviteQuota) : ''}
                            title="邀请配额（留空继承全局默认，填 0 禁用发码）"
                            onBlur={e => {
                              const raw = e.target.value.trim()
                              if (raw === '') {
                                if (m.inviteQuota != null) {
                                  void patchMember(
                                    m.id,
                                    { inviteQuota: null },
                                    `已恢复 @${m.username} 继承全局邀请配额`,
                                  )
                                }
                                return
                              }
                              const next = Number(raw)
                              if (Number.isInteger(next) && next >= 0 && next <= 999 && next !== m.inviteQuota) {
                                void patchMember(
                                  m.id,
                                  { inviteQuota: next },
                                  `已更新 @${m.username} 邀请配额为 ${next}`,
                                )
                              }
                            }}
                          />
                          <input
                            key={`${m.id}-ied-${m.inviteExpireDays ?? 'default'}`}
                            type="number"
                            min={0}
                            max={365}
                            className="ac-input"
                            style={{ width: 58, height: 28, minHeight: 28, padding: '0 5px', fontSize: '0.76rem' }}
                            placeholder={defaultMemberInviteExpireDays === 0 ? '长期' : `${defaultMemberInviteExpireDays}天`}
                            defaultValue={m.inviteExpireDays != null ? String(m.inviteExpireDays) : ''}
                            title="邀请链接有效天数上限（留空继承全局；0=长期；1-365天）"
                            onBlur={e => {
                              const raw = e.target.value.trim()
                              if (raw === '') {
                                if (m.inviteExpireDays != null) {
                                  void patchMember(
                                    m.id,
                                    { inviteExpireDays: null },
                                    `已恢复 @${m.username} 继承全局链接有效期`,
                                  )
                                }
                                return
                              }
                              const next = Number(raw)
                              if (Number.isInteger(next) && next >= 0 && next <= 365 && next !== m.inviteExpireDays) {
                                void patchMember(
                                  m.id,
                                  { inviteExpireDays: next },
                                  next === 0
                                    ? `已开放 @${m.username} 生成长期有效邀请链接`
                                    : `已更新 @${m.username} 邀请链接有效期上限为 ${next} 天`,
                                )
                              }
                            }}
                          />
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <div className="ac-actions" style={{ flexWrap: 'wrap', gap: 5 }}>
                          <button
                            type="button"
                            className="ac-btn"
                            onClick={() =>
                              setAssignUidTarget({
                                id: m.id,
                                username: m.username,
                                displayName: m.displayName,
                                uid: m.uid,
                                isVanityUid: m.isVanityUid,
                                role: 'member',
                              })
                            }
                          >
                            改号
                          </button>
                          <button
                            type="button"
                            className="ac-btn"
                            onClick={() => {
                              setCoinTarget(m)
                              setCoinDelta('50')
                              setCoinReason('')
                            }}
                          >
                            调账
                          </button>
                          <button
                            type="button"
                            className="ac-btn"
                            onClick={() => void openMedalGrantModal(m)}
                          >
                            授勋
                          </button>
                          {m.status === 'pending_approval' && (
                            <button
                              type="button"
                              className="ac-btn ac-btn-primary"
                              onClick={() => void patchMember(m.id, { status: 'active' }, `已批准 @${m.username}`)}
                            >
                              批准通过
                            </button>
                          )}
                          {m.status === 'active' ? (
                            <button
                              type="button"
                              className="ac-btn ac-btn-danger"
                              onClick={() => void patchMember(m.id, { status: 'suspended' }, `已封禁 @${m.username}`)}
                            >
                              封禁
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="ac-btn"
                              onClick={() => void patchMember(m.id, { status: 'active' }, `已恢复 @${m.username}`)}
                            >
                              恢复活跃
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewMode === 'staff' && creating && (
        <form
          onSubmit={e => void createUser(e)}
          style={{
            padding: 16,
            border: '1px solid var(--line-strong)',
            borderRadius: 'var(--radius-control)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div className="ac-form-grid">
            <div className="ac-field">
              <label>登录用户名（小写字母/数字/-/_）</label>
              <input
                className="ac-input"
                required
                value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
              />
            </div>
            <div className="ac-field">
              <label>展示昵称</label>
              <input
                className="ac-input"
                required
                value={form.displayName}
                onChange={e => setForm({ ...form, displayName: e.target.value })}
              />
            </div>
            <div className="ac-field">
              <label>邮箱（选填）</label>
              <input
                type="email"
                className="ac-input"
                value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="ac-field">
              <label>角色权限</label>
              <SwissSelect
                ariaLabel="选择角色权限"
                value={form.role}
                onChange={v => setForm({ ...form, role: v as Role })}
                options={[
                  { value: 'editor', label: s.roles.editor, hint: '撰写与管理本人文章 / 媒体 / 回复评论' },
                  { value: 'moderator', label: s.roles.moderator, hint: '审核文章评论 / 访客留言 / 敏感词' },
                  { value: 'admin', label: s.roles.admin, hint: '系统设置 / 账号权限 / 全局所有权限' },
                ]}
              />
            </div>
            <div className="ac-field">
              <label>初始密码（≥ 8 位）</label>
              <input
                type="password"
                className="ac-input"
                required
                minLength={8}
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <div className="ac-field">
              <label>指定数字 UID（选填，留空自动发号）</label>
              <input
                className="ac-input"
                inputMode="numeric"
                placeholder="例如 2、66、888"
                value={form.uid}
                onChange={e => setForm({ ...form, uid: e.target.value })}
              />
            </div>
          </div>
          <div>
            <button type="submit" className="ac-btn ac-btn-primary">
              确认创建
            </button>
          </div>
        </form>
      )}

      <input
        ref={avatarInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        hidden
        onChange={e => void handleUserAvatarFileChange(e)}
      />

      {viewMode === 'staff' && (
      <div className="ac-table-wrap">
        <table className="ac-table">
          <thead>
            <tr>
              <th>UID</th>
              <th>账号 / 昵称</th>
              <th>角色</th>
              <th>状态 / 2FA</th>
              <th>最近登录</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => {
              const isSelf = u.id === currentUser.id
              const activeAdminCount = users.filter(x => x.role === 'admin' && x.status === 'active').length
              const roleLocked = isSelf && u.role === 'admin' && activeAdminCount <= 1
              return (
              <tr key={u.id}>
                <td>
                  <UidBadge
                    uid={u.uid}
                    isVanity={u.isVanityUid}
                    label={u.uidLabel}
                    size="sm"
                    copyable
                  />
                </td>
                <td>
                  <div className="ac-user-cell">
                    <button
                      type="button"
                      className="ac-user-avatar-btn"
                      title={`点击上传 @${u.username} 头像`}
                      aria-label={`上传 @${u.username} 头像`}
                      disabled={uploadingUserId === u.id}
                      onClick={() => triggerUserAvatarUpload(u)}
                    >
                      <GuestbookAvatar seed={u.id} avatarUrl={u.avatarUrl} frame={u.avatarFrame} size={34} />
                    </button>
                    <div className="ac-user-ident">
                      <div className="ac-user-name-row">
                        <strong>{u.displayName}</strong>
                        {isSelf && <span className="ac-badge ac-badge-accent">当前</span>}
                      </div>
                      <span className="ac-user-handle">@{u.username}</span>
                    </div>
                  </div>
                </td>
                <td>
                  <SwissSelect
                    size="sm"
                    style={{ width: 136 }}
                    disabled={roleLocked}
                    ariaLabel={`修改 ${u.username} 的角色`}
                    value={u.role}
                    onChange={v => void updateUser(u.id, { role: v })}
                    options={[
                      { value: 'admin', label: s.roles.admin },
                      { value: 'editor', label: s.roles.editor },
                      { value: 'moderator', label: s.roles.moderator },
                    ]}
                  />
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {u.status === 'active' ? (
                      <MemberStatusBadge status="active" label="正常" />
                    ) : (
                      <MemberStatusBadge status="banned" label="已停用" />
                    )}
                    <span className="ac-badge ac-badge-muted">{format2faBadge(u.totpEnabled, language)}</span>
                  </div>
                </td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                  {formatAdminTime(u.lastLoginAt)}
                </td>
                <td>
                  <div className="ac-actions">
                    <button
                      type="button"
                      className="ac-btn"
                      disabled={uploadingUserId === u.id}
                      onClick={() => triggerUserAvatarUpload(u)}
                    >
                      {uploadingUserId === u.id ? '上传中…' : '上传头像'}
                    </button>
                    {u.customAvatarUrl && (
                      <button
                        type="button"
                        className="ac-btn"
                        disabled={uploadingUserId === u.id}
                        onClick={() => void updateUser(u.id, { avatarUrl: '' }, `已清除 @${u.username} 自定义头像`)}
                      >
                        清除头像
                      </button>
                    )}
                    {!isSelf && (
                      <button
                        type="button"
                        className="ac-btn"
                        onClick={() =>
                          void updateUser(u.id, { status: u.status === 'active' ? 'disabled' : 'active' })
                        }
                      >
                        {u.status === 'active' ? '停用' : '启用'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="ac-btn"
                      onClick={() =>
                        setAssignUidTarget({
                          id: u.id,
                          username: u.username,
                          displayName: u.displayName,
                          uid: u.uid,
                          isVanityUid: u.isVanityUid,
                          role: u.role,
                        })
                      }
                    >
                      改号
                    </button>
                    <button type="button" className="ac-btn" onClick={() => setResetTarget(u)}>
                      改密
                    </button>
                    {!isSelf && (
                      <button type="button" className="ac-btn ac-btn-danger" onClick={() => setDeleteTarget(u)}>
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
      )}

      <PromptDialog
        open={Boolean(resetTarget)}
        title={resetTarget ? `重置账号 @${resetTarget.username} 密码` : ''}
        label="新密码（至少 8 位，提交后将自动注销该账号既有会话）"
        inputType="password"
        minLength={8}
        placeholder="输入至少 8 位新密码"
        confirmLabel="确认重置"
        onSubmit={executeResetPassword}
        onClose={() => setResetTarget(null)}
      />

      <AssignUidModal
        open={Boolean(assignUidTarget)}
        lockedUser={assignUidTarget}
        initialUid={assignUidTarget?.uid ? String(assignUidTarget.uid) : ''}
        onClose={() => setAssignUidTarget(null)}
        onAssigned={() => setRev(r => r + 1)}
      />

      <AdminModal
        open={Boolean(coinTarget)}
        title={coinTarget ? `调整 @${coinTarget.username} 山石余额` : ''}
        onClose={() => !ecoModalBusy && setCoinTarget(null)}
        width="min(440px, 94vw)"
      >
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--muted)' }}>
            当前余额：{coinTarget?.coinBalance ?? 0} SS
          </div>
          <div className="ac-field">
            <label>变动数量（正数增加，负数扣除）</label>
            <input
              type="number"
              className="ac-input"
              value={coinDelta}
              onChange={e => setCoinDelta(e.target.value)}
            />
          </div>
          <div className="ac-field">
            <label>调账原因（必填）</label>
            <input
              className="ac-input"
              value={coinReason}
              onChange={e => setCoinReason(e.target.value)}
              placeholder="例如：社区优质反馈奖励"
            />
          </div>
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" onClick={() => setCoinTarget(null)}>
            取消
          </button>
          <button type="button" className="ac-btn ac-btn-primary" disabled={ecoModalBusy} onClick={() => void submitMemberCoinAdjust()}>
            {ecoModalBusy ? '提交中…' : '确认调账'}
          </button>
        </div>
      </AdminModal>

      <AdminModal
        open={Boolean(medalTarget)}
        title={medalTarget ? `向 @${medalTarget.username} 颁授荣誉勋章` : ''}
        onClose={() => !ecoModalBusy && setMedalTarget(null)}
        width="min(440px, 94vw)"
      >
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ac-field">
            <label>选择勋章</label>
            <SwissSelect
              size="sm"
              value={selectedMedalKey}
              onChange={setSelectedMedalKey}
              ariaLabel="选择勋章"
              options={
                medalChoices.length > 0
                  ? medalChoices.map(m => ({ value: m.key, label: `${m.code} · ${m.nameZh}` }))
                  : [{ value: 'm_genesis_pillar', label: 'M-14 · 山色元老' }]
              }
            />
          </div>
          <div className="ac-field">
            <label>颁授寄语（选填）</label>
            <input
              className="ac-input"
              value={medalNote}
              onChange={e => setMedalNote(e.target.value)}
              placeholder="例如：核心共建者特别荣誉"
            />
          </div>
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" onClick={() => setMedalTarget(null)}>
            取消
          </button>
          <button type="button" className="ac-btn ac-btn-primary" disabled={ecoModalBusy} onClick={() => void submitMemberMedalGrant()}>
            {ecoModalBusy ? '提交中…' : '确认颁授'}
          </button>
        </div>
      </AdminModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="确认删除账号"
        message={
          deleteTarget
            ? `确认删除账号 @${deleteTarget.username}？其名下全部文章将自动划归当前超级管理员。`
            : ''
        }
        confirmLabel="确认删除"
        onConfirm={executeDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}
