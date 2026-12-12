import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { MemberStatusBadge, RoleBadge } from '../components/RoleBadge'
import { SwissActionMenu, type SwissActionMenuItem } from '../components/SwissActionMenu'
import { SwissConfirmDialog, SwissPromptDialog } from '../components/SwissDialogs'
import { toast } from '../components/SwissToast'
import { ArrowLeftIcon } from '../components/SwissIcons'
import { ApiError } from '../guestbook/shared'
import { Link } from '../router'
import {
  getCirclesI18n,
  localizeCircleModAction,
  localizeCircleRole,
  localizeCircleTargetType,
} from '../utils/i18n-circles'
import { getLocaleTag, type Language } from '../utils/languages'
import { CircleWorkspaceShell } from './CircleWorkspaceShell'
import { beginAjaxActivity } from '../utils/ajaxCache'
import {
  createCircleInvite,
  fetchCircleDetail,
  fetchCircleInvites,
  fetchCircleJoinRequests,
  fetchCircleMembers,
  fetchCircleModLogs,
  fetchCircleReports,
  getCachedCircleDetail,
  handleCircleJoinRequest,
  resolveCircleReport,
  revokeCircleInvite,
  setCachedCircleDetail,
  updateCircleMember,
  type CircleDetailResponse,
} from './circlesApi'
import '../auth/auth.css'
import './circles.css'

type ModTab = 'requests' | 'members' | 'invites' | 'reports' | 'logs'

const MOD_TABLE_I18N: Record<
  Language,
  {
    user: string
    note: string
    date: string
    actions: string
    member: string
    role: string
    status: string
    code: string
    usage: string
    created: string
    target: string
    reason: string
    reporter: string
    action: string
    actor: string
    revoked: string
    roles: Record<'owner' | 'moderator' | 'member', string>
    statuses: Record<'active' | 'muted' | 'banned', string>
  }
> = {
  zh: {
    user: '申请用户',
    note: '附言',
    date: '时间',
    actions: '操作',
    member: '成员',
    role: '身份',
    status: '状态',
    code: '邀请码',
    usage: '已用 / 上限',
    created: '创建时间',
    target: '对象',
    reason: '原因',
    reporter: '举报人',
    action: '动作',
    actor: '执行人',
    revoked: '已吊销',
    roles: { owner: '总版主', moderator: '版主', member: '成员' },
    statuses: { active: '正常', muted: '禁言中', banned: '已封禁' },
  },
  'zh-TW': {
    user: '申請用戶',
    note: '附言',
    date: '時間',
    actions: '操作',
    member: '成員',
    role: '身分',
    status: '狀態',
    code: '邀請碼',
    usage: '已用 / 上限',
    created: '建立時間',
    target: '對象',
    reason: '原因',
    reporter: '檢舉人',
    action: '動作',
    actor: '執行人',
    revoked: '已撤銷',
    roles: { owner: '總版主', moderator: '版主', member: '成員' },
    statuses: { active: '正常', muted: '禁言中', banned: '已封鎖' },
  },
  en: {
    user: 'User',
    note: 'Note',
    date: 'Date',
    actions: 'Actions',
    member: 'Member',
    role: 'Role',
    status: 'Status',
    code: 'Code',
    usage: 'Usage',
    created: 'Created',
    target: 'Target',
    reason: 'Reason',
    reporter: 'Reporter',
    action: 'Action',
    actor: 'Actor',
    revoked: 'Revoked',
    roles: { owner: 'Lead Mod', moderator: 'Moderator', member: 'Member' },
    statuses: { active: 'Active', muted: 'Muted', banned: 'Banned' },
  },
  ja: {
    user: '申請者',
    note: 'メモ',
    date: '日時',
    actions: '操作',
    member: 'メンバー',
    role: '役割',
    status: '状態',
    code: '招待コード',
    usage: '使用数',
    created: '作成日',
    target: '対象',
    reason: '理由',
    reporter: '通報者',
    action: '操作内容',
    actor: '実行者',
    revoked: '失効済み',
    roles: { owner: '総モデレーター', moderator: 'モデレーター', member: 'メンバー' },
    statuses: { active: '有効', muted: 'ミュート中', banned: 'BAN済み' },
  },
  ko: {
    user: '신청자',
    note: '메모',
    date: '날짜',
    actions: '작업',
    member: '멤버',
    role: '역할',
    status: '상태',
    code: '초대 코드',
    usage: '사용량',
    created: '생성일',
    target: '대상',
    reason: '사유',
    reporter: '신고자',
    action: '동작',
    actor: '실행자',
    revoked: '폐기됨',
    roles: { owner: '총괄 운영자', moderator: '운영진', member: '멤버' },
    statuses: { active: '정상', muted: '음소거', banned: '차단됨' },
  },
  ru: {
    user: 'Пользователь',
    note: 'Заметка',
    date: 'Дата',
    actions: 'Действия',
    member: 'Участник',
    role: 'Роль',
    status: 'Статус',
    code: 'Код',
    usage: 'Исп.',
    created: 'Создан',
    target: 'Объект',
    reason: 'Причина',
    reporter: 'Автор жалобы',
    action: 'Действие',
    actor: 'Исполнитель',
    revoked: 'Отозван',
    roles: { owner: 'Гл. модератор', moderator: 'Модератор', member: 'Участник' },
    statuses: { active: 'Активен', muted: 'Заглушен', banned: 'Забанен' },
  },
  fr: {
    user: 'Utilisateur',
    note: 'Note',
    date: 'Date',
    actions: 'Actions',
    member: 'Membre',
    role: 'Rôle',
    status: 'Statut',
    code: 'Code',
    usage: 'Utilisation',
    created: 'Créé le',
    target: 'Cible',
    reason: 'Motif',
    reporter: 'Signalé par',
    action: 'Action',
    actor: 'Auteur',
    revoked: 'Révoqué',
    roles: { owner: 'Modérateur chef', moderator: 'Modérateur', member: 'Membre' },
    statuses: { active: 'Actif', muted: 'Muet', banned: 'Banni' },
  },
  de: {
    user: 'Nutzer',
    note: 'Hinweis',
    date: 'Datum',
    actions: 'Aktionen',
    member: 'Mitglied',
    role: 'Rolle',
    status: 'Status',
    code: 'Code',
    usage: 'Nutzung',
    created: 'Erstellt',
    target: 'Ziel',
    reason: 'Grund',
    reporter: 'Melder',
    action: 'Aktion',
    actor: 'Akteur',
    revoked: 'Widerrufen',
    roles: { owner: 'Hauptmoderator', moderator: 'Moderator', member: 'Mitglied' },
    statuses: { active: 'Aktiv', muted: 'Stumm', banned: 'Gesperrt' },
  },
  es: {
    user: 'Usuario',
    note: 'Nota',
    date: 'Fecha',
    actions: 'Acciones',
    member: 'Miembro',
    role: 'Rol',
    status: 'Estado',
    code: 'Código',
    usage: 'Uso',
    created: 'Creado',
    target: 'Objetivo',
    reason: 'Motivo',
    reporter: 'Reportado por',
    action: 'Acción',
    actor: 'Responsable',
    revoked: 'Revocado',
    roles: { owner: 'Mod. jefe', moderator: 'Moderador', member: 'Miembro' },
    statuses: { active: 'Activo', muted: 'Silenciado', banned: 'Baneado' },
  },
  pt: {
    user: 'Usuário',
    note: 'Nota',
    date: 'Data',
    actions: 'Ações',
    member: 'Membro',
    role: 'Função',
    status: 'Status',
    code: 'Código',
    usage: 'Uso',
    created: 'Criado em',
    target: 'Alvo',
    reason: 'Motivo',
    reporter: 'Denunciante',
    action: 'Ação',
    actor: 'Autor',
    revoked: 'Revogado',
    roles: { owner: 'Mod. chefe', moderator: 'Moderador', member: 'Membro' },
    statuses: { active: 'Ativo', muted: 'Silenciado', banned: 'Banido' },
  },
}

function parseModTabFromSearch(search = ''): ModTab | null {
  const raw = new URLSearchParams(search || '').get('tab')
  if (raw === 'requests' || raw === 'members' || raw === 'invites' || raw === 'reports' || raw === 'logs') {
    return raw
  }
  return null
}

export function CircleModPage({
  slug,
  language,
  search = '',
}: {
  slug: string
  language: Language
  search?: string
}) {
  const dict = getCirclesI18n(language)
  const t = dict.governance
  const tbl = MOD_TABLE_I18N[language] || MOD_TABLE_I18N.en
  const { user, authReady, openAuthModal, refreshUnread } = useAuth()

  const [detail, setDetail] = useState<CircleDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<ModTab>(() => parseModTabFromSearch(search) || 'reports')
  const [pendingCounts, setPendingCounts] = useState({ requests: 0, reports: 0 })

  useEffect(() => {
    const parsed = parseModTabFromSearch(search)
    if (parsed) setTab(parsed)
  }, [search])

  const [requests, setRequests] = useState<
    Array<{ id: string; username: string; displayName: string; message: string; createdAt: string }>
  >([])
  const [members, setMembers] = useState<
    Array<{
      userId: string
      username: string
      displayName: string
      role: 'owner' | 'moderator' | 'member'
      status: 'active' | 'muted' | 'banned'
      mutedUntil: string | null
      joinedAt: string
    }>
  >([])
  const [invites, setInvites] = useState<
    Array<{ id: string; code?: string; codePrefix: string; maxUses: number; usesCount: number; revokedAt: string | null; createdAt: string }>
  >([])
  const [newInviteCode, setNewInviteCode] = useState('')
  const [maxUses, setMaxUses] = useState(10)
  const [reports, setReports] = useState<
    Array<{
      id: string
      targetType: string
      targetId: string
      reason: keyof typeof t.reportReasons
      detail: string
      reporter: { displayName: string }
      createdAt: string
    }>
  >([])
  const [logs, setLogs] = useState<
    Array<{ id: string; action: string; targetType: string; targetId: string; reason: string; actor: { displayName: string }; createdAt: string }>
  >([])
  const [transferTargetUserId, setTransferTargetUserId] = useState<string | null>(null)
  const [reportPrompt, setReportPrompt] = useState<{
    repId: string
    status: 'resolved' | 'dismissed'
  } | null>(null)
  const [dialogBusy, setDialogBusy] = useState(false)

  const loadTabData = useCallback(
    async (activeTab: ModTab) => {
      try {
        if (activeTab === 'requests') {
          const r = await fetchCircleJoinRequests(slug, 'pending')
          setRequests(r.requests || [])
          setPendingCounts((prev) => ({ ...prev, requests: Number(r.total ?? (r.requests || []).length) }))
          if (r.clearedNotifications && r.clearedNotifications > 0) {
            void refreshUnread({ broadcast: true })
          }
        } else if (activeTab === 'members') {
          const m = await fetchCircleMembers(slug, 'all')
          setMembers(m.members || [])
        } else if (activeTab === 'invites') {
          const inv = await fetchCircleInvites(slug)
          setInvites(inv.invites || [])
        } else if (activeTab === 'reports') {
          const rep = await fetchCircleReports(slug, 'open')
          setReports(rep.reports || [])
          setPendingCounts((prev) => ({ ...prev, reports: Number(rep.total ?? (rep.reports || []).length) }))
          if (rep.clearedNotifications && rep.clearedNotifications > 0) {
            void refreshUnread({ broadcast: true })
          }
        } else if (activeTab === 'logs') {
          const l = await fetchCircleModLogs(slug)
          setLogs(l.logs || [])
        }
      } catch (err) {
        toast.error((err as ApiError).message || dict.auth.errors.generic)
      }
    },
    [slug, dict.auth.errors.generic, refreshUnread],
  )

  useEffect(() => {
    if (!authReady) return
    const cached = getCachedCircleDetail(slug, user?.id)
    if (cached) {
      setDetail(cached)
      setLoading(false)
    } else if (!detail) {
      setLoading(true)
    }
    const ac = new AbortController()
    const doneAjax = beginAjaxActivity()
    fetchCircleDetail(slug, ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return
        setCachedCircleDetail(slug, res, user?.id)
        setDetail(res)
        if (res.modPending) {
          setPendingCounts({
            requests: Number(res.modPending.requests || 0),
            reports: Number(res.modPending.reports || 0),
          })
        }
        if (res.clearedNotifications && res.clearedNotifications > 0) {
          void refreshUnread({ broadcast: true })
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) setDetail(null)
      })
      .finally(() => {
        doneAjax()
        if (!ac.signal.aborted) setLoading(false)
      })
    return () => ac.abort()
  }, [authReady, slug, user?.id, refreshUnread])

  useEffect(() => {
    if (detail?.canModerate) void loadTabData(tab)
  }, [tab, detail?.canModerate, loadTabData])

  const locale = getLocaleTag(language)

  if (!authReady || (loading && !detail)) {
    return (
      <CircleWorkspaceShell language={language} activeSlug={slug} activeNav="mod">
        <div className="fm-stage-inner" aria-busy="true">
          <div className="fm-skeleton-list">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="fm-skeleton-row">
                <span className="fm-skel-ava" />
                <div className="fm-skel-lines">
                  <span className="fm-skel-line is-title" />
                  <span className="fm-skel-line is-meta" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </CircleWorkspaceShell>
    )
  }

  if (!user) {
    return (
      <div className="bl-page">
        <div className="bl-container">
          <div className="acc-panel">
            <h2>{t.title}</h2>
            <button type="button" className="auth-btn is-primary" onClick={() => openAuthModal('login')}>
              {dict.nav.login}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!detail || !detail.canModerate) {
    return (
      <div className="bl-page">
        <div className="bl-container">
          <div className="acc-panel">
            <h2>{t.title}</h2>
            <Link to={`/f/${encodeURIComponent(slug)}`} className="auth-btn">
              <ArrowLeftIcon size={12} /> <span>/f/{slug}</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const isOwnerOrAdmin = detail.canManageSettings

  const handleRequestAction = async (reqId: string, action: 'approve' | 'reject') => {
    try {
      await handleCircleJoinRequest(slug, reqId, action)
      toast.success(action === 'approve' ? t.approve : t.reject)
      await loadTabData('requests')
      void refreshUnread({ broadcast: true })
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    }
  }

  const handleMemberPatch = async (
    userId: string,
    payload: { role?: 'owner' | 'moderator' | 'member'; status?: 'active' | 'muted' | 'banned'; muteHours?: number },
  ) => {
    if (payload.role === 'owner') {
      setTransferTargetUserId(userId)
      return
    }
    try {
      await updateCircleMember(slug, userId, payload)
      toast.success(dict.profile.saved)
      await loadTabData('members')
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    }
  }

  const handleTransferOwnerConfirmed = async () => {
    if (!transferTargetUserId) return
    setDialogBusy(true)
    try {
      await updateCircleMember(slug, transferTargetUserId, { role: 'owner' })
      setTransferTargetUserId(null)
      toast.success(dict.profile.saved)
      await loadTabData('members')
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    } finally {
      setDialogBusy(false)
    }
  }

  const handleCreateInvite = async () => {
    try {
      const res = await createCircleInvite(slug, maxUses)
      setNewInviteCode(res.invite.code)
      toast.success(t.createInvite)
      await loadTabData('invites')
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    }
  }

  const handleCopyInvite = () => {
    const link = `${window.location.origin}/f/${encodeURIComponent(slug)}?invite=${encodeURIComponent(newInviteCode)}`
    void navigator.clipboard?.writeText(link)
    toast.success(t.copied)
  }

  const handleRevokeInvite = async (invId: string) => {
    try {
      await revokeCircleInvite(slug, invId)
      toast.success(t.revokeInvite)
      await loadTabData('invites')
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    }
  }

  const handleReport = (repId: string, status: 'resolved' | 'dismissed') => {
    setReportPrompt({ repId, status })
  }

  const handleReportSubmitted = async (note: string) => {
    if (!reportPrompt) return
    setDialogBusy(true)
    try {
      await resolveCircleReport(slug, reportPrompt.repId, reportPrompt.status, note)
      toast.success(reportPrompt.status === 'resolved' ? t.resolveReport : t.dismissReport)
      setReportPrompt(null)
      await loadTabData('reports')
      void refreshUnread({ broadcast: true })
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    } finally {
      setDialogBusy(false)
    }
  }

  return (
    <>
    <CircleWorkspaceShell language={language} activeNav="mod" activeSlug={slug} wideMain hideMobileRail>
        <header className="cr-stage-bar cr-mod-stage-bar">
          <div className="cr-stage-bar-left">
            <h1 className="cr-title">
              {t.title} · {detail.circle.name}
            </h1>
          </div>
          <div className="cr-hero-actions">
            <Link to={`/f/${encodeURIComponent(slug)}`} className="auth-btn">
              <ArrowLeftIcon size={12} /> <span>{detail.circle.name}</span>
            </Link>
          </div>
        </header>

        <div className="cr-toolbar">
          <div className="cr-tabs-strip" role="tablist">
            {(() => {
              const isOpenPublicBoard =
                detail.circle.visibility === 'public' && detail.circle.joinMode === 'open'
              const visibleTabs: ModTab[] = [
                'reports',
                'members',
                'logs',
                ...(!isOpenPublicBoard || pendingCounts.requests > 0 ? (['requests'] as ModTab[]) : []),
                ...(!isOpenPublicBoard || invites.length > 0 ? (['invites'] as ModTab[]) : []),
              ]
              return visibleTabs.map((k) => {
                const badgeCount =
                  k === 'requests' ? pendingCounts.requests : k === 'reports' ? pendingCounts.reports : 0
                return (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    className={`cr-pill${tab === k ? ' is-active' : ''}`}
                    onClick={() => setTab(k)}
                  >
                    <span>{t.tabs[k]}</span>
                    {badgeCount > 0 && (
                      <span className="notif-pill-count is-accent">
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                  </button>
                )
              })
            })()}
          </div>
        </div>

        {tab === 'requests' && (
          <div className="ac-table-wrap">
            {requests.length === 0 ? (
              <div style={{ padding: 18 }} className="auth-hint">
                {t.empty}
              </div>
            ) : (
              <table className="cr-mod-table">
                <thead>
                  <tr>
                    <th>{tbl.user}</th>
                    <th>{tbl.note}</th>
                    <th>{tbl.date}</th>
                    <th>{tbl.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <strong>{r.displayName}</strong> (@{r.username})
                      </td>
                      <td>{r.message || '—'}</td>
                      <td>{new Date(r.createdAt).toLocaleDateString(locale)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="auth-btn is-primary"
                            onClick={() => void handleRequestAction(r.id, 'approve')}
                          >
                            {t.approve}
                          </button>
                          <button
                            type="button"
                            className="auth-btn is-danger"
                            onClick={() => void handleRequestAction(r.id, 'reject')}
                          >
                            {t.reject}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'members' && (
          <div className="ac-table-wrap">
            <table className="cr-mod-table">
              <thead>
                <tr>
                  <th>{tbl.member}</th>
                  <th>{tbl.role}</th>
                  <th>{tbl.status}</th>
                  <th>{tbl.actions}</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const rowMenu: SwissActionMenuItem[] = []
                  if (m.role !== 'owner' && (m.role === 'member' || isOwnerOrAdmin)) {
                    if (m.status === 'muted') {
                      rowMenu.push({
                        key: 'unmute',
                        label: t.unmute,
                        onSelect: () => void handleMemberPatch(m.userId, { status: 'active' }),
                      })
                    } else {
                      rowMenu.push(
                        {
                          key: 'mute1h',
                          label: `${t.mute} (${t.muteDurations.h1})`,
                          onSelect: () => void handleMemberPatch(m.userId, { status: 'muted', muteHours: 1 }),
                        },
                        {
                          key: 'mute24h',
                          label: `${t.mute} (${t.muteDurations.h24})`,
                          onSelect: () => void handleMemberPatch(m.userId, { status: 'muted', muteHours: 24 }),
                        },
                        {
                          key: 'mute7d',
                          label: `${t.mute} (${t.muteDurations.d7})`,
                          onSelect: () => void handleMemberPatch(m.userId, { status: 'muted', muteHours: 168 }),
                        },
                      )
                    }
                    rowMenu.push(
                      m.status === 'banned'
                        ? {
                            key: 'unban',
                            label: t.unban,
                            dividerBefore: true,
                            onSelect: () => void handleMemberPatch(m.userId, { status: 'active' }),
                          }
                        : {
                            key: 'ban',
                            label: t.ban,
                            danger: true,
                            dividerBefore: true,
                            onSelect: () => void handleMemberPatch(m.userId, { status: 'banned' }),
                          },
                    )
                  }
                  if (isOwnerOrAdmin && m.role === 'member' && m.status === 'active') {
                    rowMenu.push({
                      key: 'setmod',
                      label: t.setModerator,
                      accent: true,
                      dividerBefore: rowMenu.length > 0,
                      onSelect: () => void handleMemberPatch(m.userId, { role: 'moderator' }),
                    })
                  }
                  if (isOwnerOrAdmin && m.role === 'moderator') {
                    rowMenu.push(
                      {
                        key: 'rmmod',
                        label: t.removeModerator,
                        dividerBefore: rowMenu.length > 0,
                        onSelect: () => void handleMemberPatch(m.userId, { role: 'member' }),
                      },
                      {
                        key: 'transfer',
                        label: t.transferOwner,
                        accent: true,
                        onSelect: () => void handleMemberPatch(m.userId, { role: 'owner' }),
                      },
                    )
                  }
                  return (
                    <tr key={m.userId}>
                      <td>
                        <strong>{m.displayName}</strong> (@{m.username})
                      </td>
                      <td>
                        <RoleBadge
                          role={
                            m.role === 'owner'
                              ? 'owner'
                              : m.role === 'moderator'
                                ? 'circle_mod'
                                : 'member'
                          }
                          language={language}
                          label={localizeCircleRole(m.role, language)}
                        />
                      </td>
                      <td>
                        <MemberStatusBadge
                          status={m.status}
                          label={tbl.statuses[m.status] || m.status}
                        />
                      </td>
                      <td>
                        {rowMenu.length > 0 ? (
                          <SwissActionMenu compact items={rowMenu} ariaLabel={m.displayName} />
                        ) : (
                          <span className="auth-hint">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'invites' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="acc-panel">
              <div className="auth-actions" style={{ marginTop: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <label className="auth-label" style={{ whiteSpace: 'nowrap' }}>
                    {t.maxUsesLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    className="auth-input"
                    style={{ width: 84, fontVariantNumeric: 'tabular-nums' }}
                    value={maxUses}
                    onChange={(e) => setMaxUses(Number(e.target.value) || 1)}
                  />
                </div>
                <button type="button" className="auth-btn is-primary" onClick={handleCreateInvite}>
                  + {t.createInvite}
                </button>
              </div>
              {newInviteCode && (
                <div className="auth-alert is-ok" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
                  <code>{newInviteCode}</code>
                  <button type="button" className="auth-btn" onClick={handleCopyInvite}>
                    {t.copyInviteLink}
                  </button>
                </div>
              )}
            </div>

            <div className="ac-table-wrap">
              {invites.length === 0 ? (
                <div style={{ padding: 18 }} className="auth-hint">
                  {t.empty}
                </div>
              ) : (
                <table className="cr-mod-table">
                  <thead>
                    <tr>
                      <th>{tbl.code}</th>
                      <th>{tbl.usage}</th>
                      <th>{tbl.created}</th>
                      <th>{tbl.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invites.map((inv) => (
                      <tr key={inv.id}>
                        <td>
                          {inv.code ? (
                            <code style={{ userSelect: 'all', fontWeight: 700 }}>{inv.code}</code>
                          ) : (
                            <code>{inv.codePrefix}…</code>
                          )}
                        </td>
                        <td>
                          {inv.usesCount} / {inv.maxUses}
                        </td>
                        <td>{new Date(inv.createdAt).toLocaleDateString(locale)}</td>
                        <td>
                          {inv.revokedAt ? (
                            <span className="cr-badge">{tbl.revoked}</span>
                          ) : (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {inv.code && (
                                <button
                                  type="button"
                                  className="auth-btn"
                                  onClick={() => {
                                    const link = `${window.location.origin}/f/${encodeURIComponent(slug)}?invite=${encodeURIComponent(inv.code || '')}`
                                    void navigator.clipboard?.writeText(link)
                                    toast.success(t.copied)
                                  }}
                                >
                                  {t.copyInviteLink}
                                </button>
                              )}
                              <button
                                type="button"
                                className="auth-btn is-danger"
                                onClick={() => void handleRevokeInvite(inv.id)}
                              >
                                {t.revokeInvite}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {tab === 'reports' && (
          <div className="ac-table-wrap">
            {reports.length === 0 ? (
              <div style={{ padding: 18 }} className="auth-hint">
                {t.empty}
              </div>
            ) : (
              <table className="cr-mod-table">
                <thead>
                  <tr>
                    <th>{tbl.target}</th>
                    <th>{tbl.reason}</th>
                    <th>{tbl.reporter}</th>
                    <th>{tbl.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((rep) => (
                    <tr key={rep.id}>
                      <td>
                        <span className="cr-badge">
                          {localizeCircleTargetType(rep.targetType, language)}
                        </span>{' '}
                        {rep.targetId.slice(0, 8)}
                      </td>
                      <td>
                        <strong>{t.reportReasons[rep.reason] || rep.reason}</strong>
                        {rep.detail && <div className="auth-hint">{rep.detail}</div>}
                      </td>
                      <td>{rep.reporter.displayName}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="auth-btn is-primary"
                            onClick={() => void handleReport(rep.id, 'resolved')}
                          >
                            {t.resolveReport}
                          </button>
                          <button
                            type="button"
                            className="auth-btn"
                            onClick={() => void handleReport(rep.id, 'dismissed')}
                          >
                            {t.dismissReport}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'logs' && (
          <div className="ac-table-wrap">
            {logs.length === 0 ? (
              <div style={{ padding: 18 }} className="auth-hint">
                {t.empty}
              </div>
            ) : (
              <table className="cr-mod-table">
                <thead>
                  <tr>
                    <th>{tbl.action}</th>
                    <th>{tbl.actor}</th>
                    <th>{tbl.target}</th>
                    <th>{tbl.reason}</th>
                    <th>{tbl.date}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <span className="cr-badge">
                          {localizeCircleModAction(l.action, language)}
                        </span>
                      </td>
                      <td>{l.actor.displayName}</td>
                      <td>
                        {localizeCircleTargetType(l.targetType, language)}:{l.targetId.slice(0, 8)}
                      </td>
                      <td>{l.reason || '—'}</td>
                      <td>{new Date(l.createdAt).toLocaleString(locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
    </CircleWorkspaceShell>

    <SwissConfirmDialog
      open={Boolean(transferTargetUserId)}
      title={t.transferOwner}
      message={t.transferOwnerConfirm}
      confirmLabel={t.transferOwner}
      cancelLabel={dict.composer.cancel}
      danger
      busy={dialogBusy}
      onConfirm={handleTransferOwnerConfirmed}
      onClose={() => setTransferTargetUserId(null)}
    />

    <SwissPromptDialog
      open={Boolean(reportPrompt)}
      title={reportPrompt?.status === 'dismissed' ? t.dismissReport : t.resolveReport}
      label={tbl.note}
      placeholder={t.resolutionPlaceholder}
      required={false}
      multiline
      confirmLabel={reportPrompt?.status === 'dismissed' ? t.dismissReport : t.resolveReport}
      cancelLabel={dict.composer.cancel}
      busy={dialogBusy}
      onSubmit={handleReportSubmitted}
      onClose={() => setReportPrompt(null)}
    />
    </>
  )
}
