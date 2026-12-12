import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { broadcastAuthChange, clearMemberSignedOutFlag } from '../auth/authSync'
import QRCode from 'qrcode'
import { ApiError, GuestbookAvatar } from '../guestbook/shared'
import { toast } from '../components/SwissToast'
import { ArrowUpRightIcon, ChevronDownIcon, ChevronUpIcon } from '../components/SwissIcons'
import { RoleBadge } from '../components/RoleBadge'
import { SwissPagination } from '../components/SwissPagination'
import { UidBadge } from '../components/UidBadge'
import {
  adminApi,
  canRole,
  formatAdminTime,
  formatBytes,
  type AdminUser,
  type MediaItem,
  type SessionInfo,
} from './adminApi'
import { AdminModal } from './AdminModal'
import { useAdminI18n } from './adminI18n'
import { loadWebpOptimizePref, maybeOptimizeImageToWebp } from './imageOptimize'

interface ProfileViewProps {
  user: AdminUser
  onUserUpdated: (user: AdminUser) => void
}

export function ProfileView({ user, onUserUpdated }: ProfileViewProps) {
  const { language } = useAdminI18n()
  const [displayName, setDisplayName] = useState(user.displayName)
  const [email, setEmail] = useState(user.email)
  const [avatarUrl, setAvatarUrl] = useState(user.customAvatarUrl ?? '')
  const [bio, setBio] = useState(user.bio)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [mediaOpen, setMediaOpen] = useState(false)
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([])
  const [loadingMedia, setLoadingMedia] = useState(false)
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null)

  const [curPass, setCurPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [revokeOthers, setRevokeOthers] = useState(true)

  // 2FA state
  const [setupSecret, setSetupSecret] = useState<string | null>(null)
  const [qrSvg, setQrSvg] = useState('')
  const [verifyCode, setVerifyCode] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [disablePass, setDisablePass] = useState('')

  const [sessions, setSessions] = useState<SessionInfo[]>([])
  const [sessionsExpanded, setSessionsExpanded] = useState(false)
  const [sessionsPage, setSessionsPage] = useState(1)
  const sessionsPanelRef = useRef<HTMLElement | null>(null)
  const ADMIN_SESSIONS_PAGE_SIZE = 8
  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => Number(Boolean(b.current)) - Number(Boolean(a.current))),
    [sessions],
  )
  const otherSessionsCount = Math.max(0, sortedSessions.length - 1)
  const sessionsTotalPages = Math.max(1, Math.ceil(sortedSessions.length / ADMIN_SESSIONS_PAGE_SIZE))
  const safeSessionsPage = Math.max(1, Math.min(sessionsPage, sessionsTotalPages))
  const pagedSessions = useMemo(
    () =>
      sortedSessions.slice(
        (safeSessionsPage - 1) * ADMIN_SESSIONS_PAGE_SIZE,
        safeSessionsPage * ADMIN_SESSIONS_PAGE_SIZE,
      ),
    [sortedSessions, safeSessionsPage],
  )
  const visibleSessions = sessionsExpanded ? pagedSessions : sortedSessions.slice(0, 1)
  const [busy, setBusy] = useState(false)
  const canBrowseMedia = canRole(user, ['admin', 'editor'])

  const loadSessions = (resetPage = false) => {
    void adminApi<{ sessions: SessionInfo[] }>('/profile/sessions').then(r => {
      const next = r.sessions || []
      setSessions(next)
      if (resetPage || next.length <= 1) {
        setSessionsExpanded(false)
        setSessionsPage(1)
      } else {
        const nextTotal = Math.max(1, Math.ceil(next.length / ADMIN_SESSIONS_PAGE_SIZE))
        setSessionsPage(prev => Math.max(1, Math.min(prev, nextTotal)))
      }
    })
  }

  useEffect(() => {
    loadSessions()
  }, [])

  useEffect(() => {
    setAvatarUrl(user.customAvatarUrl ?? '')
  }, [user.customAvatarUrl])

  const trimmedAvatar = avatarUrl.trim()
  const effectiveAvatarUrl = trimmedAvatar || (!user.customAvatarUrl ? user.avatarUrl : '')
  const hasCustomAvatar = Boolean(trimmedAvatar || user.customAvatarUrl)

  async function handleAvatarFileChange(e: ChangeEvent<HTMLInputElement>) {
    const rawFile = e.target.files?.[0]
    e.target.value = ''
    if (!rawFile) return
    setUploadingAvatar(true)
    try {
      const { file, savedBytes } = await maybeOptimizeImageToWebp(rawFile, loadWebpOptimizePref(), 512, 0.88)
      const form = new FormData()
      form.append('file', file)
      const res = await adminApi<{ user: AdminUser; media: MediaItem }>('/profile/avatar', {
        method: 'POST',
        body: form,
      })
      setAvatarUrl(res.user.customAvatarUrl ?? res.media.url)
      onUserUpdated(res.user)
      toast.success(
        savedBytes > 1024
          ? `头像已上传并生效（WebP 省 ${formatBytes(savedBytes)}）`
          : '头像已上传并生效',
      )
    } catch (err) {
      toast.error(
        err instanceof ApiError && err.code === 'unsupported_media_type'
          ? '仅支持 PNG / JPEG / WebP / GIF / AVIF 图片格式'
          : '头像上传失败，请检查图片格式与大小（≤ 10MB）',
      )
    } finally {
      setUploadingAvatar(false)
    }
  }

  async function openAvatarMediaPicker() {
    setMediaOpen(true)
    setLoadingMedia(true)
    try {
      const res = await adminApi<{ media: MediaItem[] }>('/media?limit=60')
      setMediaItems(res.media || [])
    } catch {
      toast.error('无法加载媒体库')
    } finally {
      setLoadingMedia(false)
    }
  }

  async function applySelectedMediaAvatar(url: string) {
    setMediaOpen(false)
    setAvatarUrl(url)
    setUploadingAvatar(true)
    try {
      const res = await adminApi<{ user: AdminUser }>('/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: url }),
      })
      onUserUpdated(res.user)
      toast.success('已应用所选头像')
    } catch {
      toast.error('应用头像失败')
    } finally {
      setUploadingAvatar(false)
    }
  }

  async function clearAvatar() {
    setAvatarUrl('')
    if (!user.customAvatarUrl) return
    setUploadingAvatar(true)
    try {
      const res = await adminApi<{ user: AdminUser }>('/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: '' }),
      })
      onUserUpdated(res.user)
      toast.info('已清除自定义头像，恢复默认头像')
    } catch {
      toast.error('恢复默认头像失败')
    } finally {
      setUploadingAvatar(false)
    }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await adminApi<{ user: AdminUser }>('/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, email, avatarUrl: trimmedAvatar, bio }),
      })
      setAvatarUrl(res.user.customAvatarUrl ?? '')
      onUserUpdated(res.user)
      toast.success('个人资料已更新')
    } catch (err) {
      toast.error(
        err instanceof ApiError && err.code === 'email_taken'
          ? '该邮箱已被其他账号占用，请更换邮箱'
          : '更新失败，请检查邮箱或头像 URL 格式',
      )
    } finally {
      setBusy(false)
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await adminApi('/profile/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass, revokeOthers }),
      })
      setCurPass('')
      setNewPass('')
      toast.success('登录密码已修改')
      loadSessions()
    } catch (err) {
      toast.error(err instanceof ApiError && err.code === 'invalid_password' ? '当前密码不正确' : '修改失败（新密码需 ≥ 8 位）')
    } finally {
      setBusy(false)
    }
  }

  async function init2FA() {
    setBusy(true)
    try {
      const res = await adminApi<{ secret: string; otpauthUrl: string }>('/profile/2fa/setup', { method: 'POST' })
      setSetupSecret(res.secret)
      const svg = await QRCode.toString(res.otpauthUrl, {
        type: 'svg',
        margin: 1,
        color: { dark: '#101010', light: '#ffffff' },
      })
      setQrSvg(svg)
    } finally {
      setBusy(false)
    }
  }

  async function enable2FA(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await adminApi<{ enabled: boolean; recoveryCodes: string[] }>('/profile/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode.trim() }),
      })
      setRecoveryCodes(res.recoveryCodes)
      setSetupSecret(null)
      setVerifyCode('')
      onUserUpdated({ ...user, totpEnabled: true })
      toast.success('TOTP 两步验证已开启，请妥善保存下方一次性恢复码', 5000)
    } catch {
      toast.error('6 位动态码校验失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  async function disable2FA(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await adminApi('/profile/2fa/disable', {
        method: 'POST',
        body: JSON.stringify({ password: disablePass }),
      })
      setDisablePass('')
      setRecoveryCodes(null)
      onUserUpdated({ ...user, totpEnabled: false })
      toast.info('TOTP 两步验证已关闭')
    } catch {
      toast.error('当前密码验证失败')
    } finally {
      setBusy(false)
    }
  }

  async function revokeSession(id: string) {
    try {
      await adminApi(`/profile/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
      toast.success(id === 'others' ? '已注销其他设备会话' : '会话已注销')
      loadSessions(id === 'others')
    } catch {
      toast.error('注销会话失败')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="ac-form-grid">
        <form className="ac-panel" onSubmit={e => void saveProfile(e)}>
          <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2>个人名片（前台作者展示）</h2>
              <RoleBadge role={user.role} language={language} />
              {user.uid ? (
                <UidBadge
                  uid={user.uid}
                  isVanity={user.isVanityUid}
                  label={user.uidLabel}
                  copyable
                />
              ) : null}
            </div>
            <button
              type="button"
              className="ac-btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  clearMemberSignedOutFlag()
                  await adminApi('/profile/community-session', { method: 'POST', body: '{}' })
                  broadcastAuthChange('login')
                  toast.success('已签发前台社区身份会话，正在打开话题广场…')
                  window.open('/forum', '_blank', 'noopener,noreferrer')
                } catch {
                  toast.error('签发社区会话失败')
                } finally {
                  setBusy(false)
                }
              }}
            >
              <span>以社区身份访问论坛</span> <ArrowUpRightIcon size={12} />
            </button>
          </div>
          <div className="ac-field">
            <label>展示昵称</label>
            <input className="ac-input" required value={displayName} onChange={e => setDisplayName(e.target.value)} />
          </div>
          <div className="ac-field">
            <label>邮箱（用于 Gravatar）</label>
            <input type="email" className="ac-input" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="ac-field">
            <label>账号头像</label>
            <div className="ac-avatar-editor">
              <button
                type="button"
                className="ac-avatar-preview-btn"
                title="点击上传新头像"
                aria-label="点击上传新头像"
                disabled={uploadingAvatar}
                onClick={() => avatarFileInputRef.current?.click()}
              >
                <GuestbookAvatar seed={user.id} avatarUrl={effectiveAvatarUrl} frame={user.avatarFrame} size={72} />
                <span className="ac-avatar-preview-overlay">{uploadingAvatar ? '上传中…' : '更换'}</span>
              </button>
              <div className="ac-avatar-controls">
                <div className="ac-actions">
                  <input
                    ref={avatarFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    hidden
                    onChange={e => void handleAvatarFileChange(e)}
                  />
                  <button
                    type="button"
                    className="ac-btn ac-btn-primary"
                    disabled={uploadingAvatar}
                    onClick={() => avatarFileInputRef.current?.click()}
                  >
                    {uploadingAvatar ? '上传中…' : '上传头像'}
                  </button>
                  {canBrowseMedia && (
                    <button
                      type="button"
                      className="ac-btn"
                      disabled={uploadingAvatar}
                      onClick={() => void openAvatarMediaPicker()}
                    >
                      媒体库选择
                    </button>
                  )}
                  {hasCustomAvatar && (
                    <button
                      type="button"
                      className="ac-btn"
                      disabled={uploadingAvatar}
                      onClick={() => void clearAvatar()}
                    >
                      恢复默认
                    </button>
                  )}
                </div>
                <div className="ac-avatar-hint">
                  <span className={`ac-badge${hasCustomAvatar ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                    {hasCustomAvatar ? '自定义头像' : '默认 / Gravatar'}
                  </span>
                  <span>支持 PNG / JPG / WebP / GIF / AVIF，≤ 10MB，上传后自动优化并生效</span>
                </div>
              </div>
            </div>
          </div>
          <div className="ac-field">
            <label>头像 URL（选填，上传后自动填入，也可粘贴外链）</label>
            <input
              className="ac-input"
              placeholder="/uploads/... 或 https://..."
              value={avatarUrl}
              onChange={e => setAvatarUrl(e.target.value)}
            />
          </div>
          <div className="ac-field">
            <label>个人简介</label>
            <textarea className="ac-textarea" rows={3} value={bio} onChange={e => setBio(e.target.value)} />
          </div>
          <div>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
              保存资料
            </button>
          </div>
        </form>

        <form className="ac-panel" onSubmit={e => void changePassword(e)}>
          <div className="ac-panel-head">
            <h2>修改登录密码</h2>
          </div>
          <div className="ac-field">
            <label>当前密码</label>
            <input
              type="password"
              className="ac-input"
              required
              value={curPass}
              onChange={e => setCurPass(e.target.value)}
            />
          </div>
          <div className="ac-field">
            <label>新密码（至少 8 位）</label>
            <input
              type="password"
              className="ac-input"
              required
              minLength={8}
              value={newPass}
              onChange={e => setNewPass(e.target.value)}
            />
          </div>
          <label className="ac-toggle-row">
            <input type="checkbox" checked={revokeOthers} onChange={e => setRevokeOthers(e.target.checked)} />
            <span>改密后同时注销其他设备的登录会话</span>
          </label>
          <div>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
              更新密码
            </button>
          </div>
        </form>
      </div>

      {/* 2FA TOTP */}
      <section className="ac-panel">
        <div className="ac-panel-head">
          <h2>TOTP 两步验证 (2FA)</h2>
          <span className={`ac-badge${user.totpEnabled ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
            {user.totpEnabled ? '已启用' : '未启用'}
          </span>
        </div>

        {!user.totpEnabled && !setupSecret && (
          <div>
            <p style={{ margin: '0 0 12px', fontSize: '0.86rem', color: 'var(--muted)' }}>
              兼容 1Password、Google Authenticator、Apple Passwords 等标准 TOTP 验证器。
            </p>
            <button type="button" className="ac-btn ac-btn-primary" disabled={busy} onClick={() => void init2FA()}>
              开始绑定 2FA
            </button>
          </div>
        )}

        {setupSecret && (
          <form onSubmit={e => void enable2FA(e)} style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center' }}>
            <div
              style={{ width: 148, height: 148, border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-control)', background: '#ffffff', padding: 6 }}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 360 }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                密钥：<strong>{setupSecret}</strong>
              </div>
              <input
                className="ac-input"
                placeholder="输入验证器显示的 6 位数字"
                required
                value={verifyCode}
                onChange={e => setVerifyCode(e.target.value)}
              />
              <div className="ac-actions">
                <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                  验证并启用
                </button>
                <button type="button" className="ac-btn" onClick={() => setSetupSecret(null)}>
                  取消
                </button>
              </div>
            </div>
          </form>
        )}

        {recoveryCodes && (
          <div className="ac-notice">
            <strong>一次性恢复码（仅展示此次，请立即离线保存）：</strong>
            <div
              style={{
                marginTop: 8,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                gap: 6,
                fontFamily: 'var(--font-mono)',
                fontSize: '0.82rem',
              }}
            >
              {recoveryCodes.map(c => (
                <code key={c}>{c}</code>
              ))}
            </div>
          </div>
        )}

        {user.totpEnabled && (
          <form onSubmit={e => void disable2FA(e)} style={{ display: 'flex', gap: 8, maxWidth: 420 }}>
            <input
              type="password"
              className="ac-input"
              required
              placeholder="输入当前登录密码以关闭 2FA"
              value={disablePass}
              onChange={e => setDisablePass(e.target.value)}
            />
            <button type="submit" className="ac-btn ac-btn-danger" disabled={busy}>
              关闭 2FA
            </button>
          </form>
        )}
      </section>

      {/* Active Sessions */}
      <section ref={sessionsPanelRef} className="ac-panel">
        <div className="ac-panel-head">
          <h2>活跃登录会话 ({sortedSessions.length})</h2>
          {otherSessionsCount > 0 && (
            <div className="ac-actions">
              {sessionsExpanded && (
                <button
                  type="button"
                  className="ac-btn"
                  onClick={() => {
                    setSessionsExpanded(false)
                    setSessionsPage(1)
                  }}
                >
                  <ChevronUpIcon size={11} />
                  <span>收起其他设备</span>
                </button>
              )}
              <button type="button" className="ac-btn ac-btn-danger" onClick={() => void revokeSession('others')}>
                踢出其他全部设备
              </button>
            </div>
          )}
        </div>
        <div className="ac-table-wrap">
          <table className="ac-table">
            <thead>
              <tr>
                <th>状态</th>
                <th>IP</th>
                <th>设备 User-Agent</th>
                <th>最近活跃</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {visibleSessions.map(s => (
                <tr key={s.id}>
                  <td>
                    {s.current ? (
                      <span className="ac-badge ac-badge-accent">当前会话</span>
                    ) : (
                      <span className="ac-badge ac-badge-muted">活跃</span>
                    )}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{s.ip || '—'}</td>
                  <td style={{ fontSize: '0.76rem', color: 'var(--muted)', maxWidth: 320 }}>{s.userAgent || '—'}</td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }}>
                    {formatAdminTime(s.lastSeenAt || s.createdAt)}
                  </td>
                  <td>
                    {!s.current && (
                      <button type="button" className="ac-btn ac-btn-danger" onClick={() => void revokeSession(s.id)}>
                        注销
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!sessionsExpanded && otherSessionsCount > 0 && (
          <button
            type="button"
            className="ac-btn"
            style={{ width: '100%', justifyContent: 'center', borderStyle: 'dashed', marginTop: 10 }}
            aria-expanded={false}
            onClick={() => {
              setSessionsExpanded(true)
              setSessionsPage(1)
            }}
          >
            <ChevronDownIcon size={11} />
            <span>展开其他 {otherSessionsCount} 台设备</span>
          </button>
        )}
        {sessionsExpanded && (
          <SwissPagination
            page={safeSessionsPage}
            pageSize={ADMIN_SESSIONS_PAGE_SIZE}
            totalItems={sortedSessions.length}
            language={language}
            scrollTargetRef={sessionsPanelRef}
            onPageChange={setSessionsPage}
          />
        )}
      </section>

      <AdminModal
        open={mediaOpen}
        title="从媒体库选择头像"
        width="min(720px, 94vw)"
        onClose={() => setMediaOpen(false)}
      >
        <div className="ac-modal-body">
          {loadingMedia ? (
            <div className="ac-empty">加载媒体库…</div>
          ) : mediaItems.length === 0 ? (
            <div className="ac-empty">媒体库暂无图片，可直接点击「上传头像」上传本地图片。</div>
          ) : (
            <div className="ac-media-grid">
              {mediaItems.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className="ac-media-card"
                  style={{ cursor: 'pointer', textAlign: 'left', padding: 0 }}
                  onClick={() => void applySelectedMediaAvatar(item.url)}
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
          )}
        </div>
      </AdminModal>
    </div>
  )
}
