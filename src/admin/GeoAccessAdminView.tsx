import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { ArrowUpRightIcon, CheckIcon, RefreshIcon } from '../components/SwissIcons'
import {
  adminApi,
  canRole,
  type AdminGeoAppeal,
  type AdminSettings,
  type AdminUser,
  type GeoAccessSettings,
  type GeoOfflineStatus,
  type GeoTestResult,
} from './adminApi'
import { AdminSubTabs } from './AdminSubTabs'
import { formatGeoSource, useAdminI18n } from './adminI18n'

export type GeoAccessSubTab = 'appeals' | 'policy'

interface GeoAccessAdminViewProps {
  user: AdminUser
  activeSubTab?: GeoAccessSubTab
  onSubTabChange?: (next: GeoAccessSubTab) => void
  onCountsChanged?: () => void
}

const CATEGORY_LABELS: Record<AdminGeoAppeal['category'], string> = {
  false_positive: '误判申诉（港澳台/海外）',
  proxy_exit: '代理 / 跨境节点出口',
  whitelist_request: '申请 IP 白名单',
  other: '其他访问问题',
}

const STATUS_LABELS: Record<AdminGeoAppeal['status'], string> = {
  pending: '待处理',
  whitelisted: '已加白名单',
  resolved: '已处理',
  rejected: '已驳回',
}

const REASON_LABELS: Record<string, string> = {
  blocked_country: '命中拦截地区策略（返回 403）',
  shadow_blocked: '命中拦截地区策略（影子观察模式，仅记录请求头）',
  exempt_country: '位于显式豁免地区（港澳台等）',
  allowlist: '命中 IP / CIDR 白名单放行',
  private_ip: '内网 / 回环地址自动放行',
  disabled: '区域拦截已关闭',
  lookup_failed: '外部 GeoIP 暂不可达且未命中内置大陆 IP 段（默认放行，请检查网络）',
  allowed: '未命中拦截规则，正常放行',
}

const DEFAULT_GEO: GeoAccessSettings = {
  enabled: true,
  mode: 'block',
  blockedCountries: ['CN'],
  exemptCountries: ['HK', 'MO', 'TW'],
  exemptAdminRoutes: true,
  bypassStaff: true,
  fallbackLookupEnabled: true,
  offlineAutoSync: true,
  offlineSyncIntervalDays: 7,
  allowlistIps: [],
  customNoticeZh: '',
  customNoticeEn: '',
  contactEmail: '',
}

function fmtTime(iso: string | null) {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function GeoAccessAdminView({
  user,
  activeSubTab = 'appeals',
  onSubTabChange,
  onCountsChanged,
}: GeoAccessAdminViewProps) {
  const { language } = useAdminI18n()
  const isAdmin = canRole(user, ['admin'])
  const [subTab, setSubTab] = useState<GeoAccessSubTab>(activeSubTab === 'policy' ? 'policy' : 'appeals')

  // Appeals state
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'whitelisted' | 'resolved' | 'rejected'>('all')
  const [searchInput, setSearchInput] = useState('')
  const [queryText, setQueryText] = useState('')
  const [appeals, setAppeals] = useState<AdminGeoAppeal[]>([])
  const [counts, setCounts] = useState({ pending: 0, whitelisted: 0, resolved: 0, rejected: 0, total: 0 })
  const [hasMore, setHasMore] = useState(false)
  const [loadingAppeals, setLoadingAppeals] = useState(true)
  const [busyAppealId, setBusyAppealId] = useState<string | null>(null)
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})

  // Policy state
  const [policyLoaded, setPolicyLoaded] = useState(false)
  const [savingPolicy, setSavingPolicy] = useState(false)
  const [mode, setMode] = useState<'block' | 'shadow' | 'off'>('block')
  const [blockedText, setBlockedText] = useState('CN')
  const [exemptText, setExemptText] = useState('HK, MO, TW')
  const [exemptAdminRoutes, setExemptAdminRoutes] = useState(true)
  const [bypassStaff, setBypassStaff] = useState(true)
  const [fallbackLookupEnabled, setFallbackLookupEnabled] = useState(true)
  const [offlineAutoSync, setOfflineAutoSync] = useState(true)
  const [offlineSyncIntervalDays, setOfflineSyncIntervalDays] = useState(7)
  const [allowlistText, setAllowlistText] = useState('')
  const [customNoticeZh, setCustomNoticeZh] = useState('')
  const [customNoticeEn, setCustomNoticeEn] = useState('')
  const [contactEmail, setContactEmail] = useState('')

  // Offline GeoIP status & manual hot-reload sync
  const [offlineStatus, setOfflineStatus] = useState<GeoOfflineStatus | null>(null)
  const [offlineLoading, setOfflineLoading] = useState(false)
  const [offlineSyncing, setOfflineSyncing] = useState(false)

  // IP Diagnostic Simulator state
  const [simIp, setSimIp] = useState('')
  const [simCountry, setSimCountry] = useState('')
  const [simBusy, setSimBusy] = useState(false)
  const [simResult, setSimResult] = useState<GeoTestResult | null>(null)

  useEffect(() => {
    setSubTab(activeSubTab === 'policy' ? 'policy' : 'appeals')
  }, [activeSubTab])

  const switchTab = (next: GeoAccessSubTab) => {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  const loadAppeals = useCallback(
    async (offset = 0, append = false) => {
      setLoadingAppeals(true)
      try {
        const qs = new URLSearchParams({ status: statusFilter, limit: '30', offset: String(offset) })
        if (queryText.trim()) qs.set('q', queryText.trim())
        const res = await adminApi<{
          appeals: AdminGeoAppeal[]
          counts: { pending: number; whitelisted: number; resolved: number; rejected: number; total: number }
          hasMore: boolean
        }>(`/geo/appeals?${qs.toString()}`)
        setAppeals((prev) => (append ? [...prev, ...res.appeals] : res.appeals))
        setCounts(res.counts)
        setHasMore(res.hasMore)
      } catch (err) {
        toast.error(err instanceof ApiError ? `加载申诉失败：${err.code}` : '无法加载地区误判申诉列表')
      } finally {
        setLoadingAppeals(false)
      }
    },
    [statusFilter, queryText],
  )

  const applyGeoSettings = (geo: GeoAccessSettings | undefined) => {
    const g = { ...DEFAULT_GEO, ...(geo || {}) }
    setMode(g.enabled === false ? 'off' : g.mode || 'block')
    setBlockedText((g.blockedCountries || ['CN']).join(', '))
    setExemptText((g.exemptCountries || ['HK', 'MO', 'TW']).join(', '))
    setExemptAdminRoutes(g.exemptAdminRoutes !== false)
    setBypassStaff(g.bypassStaff !== false)
    setFallbackLookupEnabled(g.fallbackLookupEnabled !== false)
    setOfflineAutoSync(g.offlineAutoSync !== false)
    setOfflineSyncIntervalDays(Number(g.offlineSyncIntervalDays ?? 7) || 7)
    setAllowlistText((g.allowlistIps || []).join('\n'))
    setCustomNoticeZh(g.customNoticeZh || '')
    setCustomNoticeEn(g.customNoticeEn || '')
    setContactEmail(g.contactEmail || '')
    setPolicyLoaded(true)
  }

  const loadOfflineStatus = useCallback(async () => {
    if (!isAdmin) return
    setOfflineLoading(true)
    try {
      const res = await adminApi<{ status: GeoOfflineStatus }>('/geo/offline-status')
      setOfflineStatus(res.status)
    } catch {
      /* non-fatal */
    } finally {
      setOfflineLoading(false)
    }
  }, [isAdmin])

  const loadPolicy = useCallback(async () => {
    if (!isAdmin) return
    try {
      const res = await adminApi<{ settings: AdminSettings }>('/settings')
      applyGeoSettings(res.settings.geoAccess)
    } catch {
      toast.error('无法加载地区拦截策略配置')
    }
  }, [isAdmin])

  useEffect(() => {
    if (!isAdmin) return
    void loadAppeals(0, false)
  }, [isAdmin, loadAppeals])

  useEffect(() => {
    if (!isAdmin || policyLoaded) return
    void loadPolicy()
    void loadOfflineStatus()
  }, [isAdmin, policyLoaded, loadPolicy, loadOfflineStatus])

  if (!isAdmin) {
    return (
      <section className="ac-panel">
        <p style={{ color: 'var(--muted)', fontSize: '0.86rem' }}>仅站点超级管理员可配置地区拦截策略与处理申诉工单。</p>
      </section>
    )
  }

  const handleUpdateAppeal = async (
    item: AdminGeoAppeal,
    payload: { status?: AdminGeoAppeal['status']; addToAllowlist?: 'ip' | 'cidr24' | false },
  ) => {
    setBusyAppealId(item.id)
    try {
      const adminNote = noteDrafts[item.id] !== undefined ? noteDrafts[item.id] : item.adminNote
      const res = await adminApi<{ appeal: AdminGeoAppeal; allowlistIps: string[] }>(
        `/geo/appeals/${encodeURIComponent(item.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ ...payload, adminNote }),
        },
      )
      setAppeals((prev) => prev.map((a) => (a.id === item.id ? res.appeal : a)))
      if (Array.isArray(res.allowlistIps)) {
        setAllowlistText(res.allowlistIps.join('\n'))
      }
      if (payload.addToAllowlist) {
        toast.success(`已将 ${res.appeal.whitelistedEntry || item.ip} 加入放行白名单`)
      } else {
        toast.success(`工单 ${item.ticketNo} 已更新为「${STATUS_LABELS[res.appeal.status]}」`)
      }
      void loadAppeals(0, false)
      onCountsChanged?.()
    } catch (err) {
      toast.error(err instanceof ApiError ? `操作失败：${err.code}` : '更新申诉状态失败')
    } finally {
      setBusyAppealId(null)
    }
  }

  const handleDeleteAppeal = async (item: AdminGeoAppeal) => {
    if (!window.confirm(`确定删除申诉工单 ${item.ticketNo}（IP: ${item.ip}）？此操作不可撤销。`)) return
    setBusyAppealId(item.id)
    try {
      await adminApi(`/geo/appeals/${encodeURIComponent(item.id)}`, { method: 'DELETE' })
      toast.success(`已删除工单 ${item.ticketNo}`)
      void loadAppeals(0, false)
      onCountsChanged?.()
    } catch (err) {
      toast.error(err instanceof ApiError ? `删除失败：${err.code}` : '删除工单失败')
    } finally {
      setBusyAppealId(null)
    }
  }

  const handleSavePolicy = async (e: FormEvent) => {
    e.preventDefault()
    setSavingPolicy(true)
    try {
      const blockedCountries = blockedText
        .split(/[\s,;，；]+/)
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean)
      const exemptCountries = exemptText
        .split(/[\s,;，；]+/)
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean)
      const allowlistIps = allowlistText
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith('#'))

      const res = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          geoAccess: {
            enabled: mode !== 'off',
            mode,
            blockedCountries,
            exemptCountries,
            exemptAdminRoutes,
            bypassStaff,
            fallbackLookupEnabled,
            offlineAutoSync,
            offlineSyncIntervalDays,
            allowlistIps,
            customNoticeZh,
            customNoticeEn,
            contactEmail,
          },
        }),
      })
      applyGeoSettings(res.settings.geoAccess)
      void loadOfflineStatus()
      toast.success('地区访问拦截策略已保存并实时生效')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invalid_ip_or_cidr') {
        toast.error('白名单中存在无效的 IP 或 CIDR 网段格式，请检查后重试')
      } else if (err instanceof ApiError && err.code === 'invalid_country_code') {
        toast.error('国家/地区代码必须为 2 位 ISO 代码（例如 CN、HK、MO、TW）')
      } else {
        toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存地区拦截策略失败')
      }
    } finally {
      setSavingPolicy(false)
    }
  }

  const handleSyncOfflineGeo = async () => {
    setOfflineSyncing(true)
    try {
      const res = await adminApi<{
        synced: boolean
        mirror?: string
        counts?: { total: number }
        status: GeoOfflineStatus
      }>('/geo/sync-offline', { method: 'POST' })
      setOfflineStatus(res.status)
      toast.success(
        `离线双栈库热更新成功（来源 ${res.mirror || 'Loyalsoldier/geoip'}，共 ${res.counts?.total?.toLocaleString() || res.status.counts.total.toLocaleString()} 条 CIDR）`,
      )
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? `离线库同步失败：${err.detail || err.code}（已保留原有离线库）`
          : '离线库同步失败（已保留原有离线库）',
      )
      void loadOfflineStatus()
    } finally {
      setOfflineSyncing(false)
    }
  }

  const handleSimulateIp = async (e: FormEvent) => {
    e.preventDefault()
    const target = simIp.trim()
    if (!target) {
      toast.error('请输入要检测的 IPv4 或 IPv6 地址')
      return
    }
    setSimBusy(true)
    try {
      const res = await adminApi<GeoTestResult>('/geo/test-ip', {
        method: 'POST',
        body: JSON.stringify({
          ip: target,
          ...(simCountry ? { countryCode: simCountry } : {}),
        }),
      })
      setSimResult(res)
    } catch (err) {
      toast.error(err instanceof ApiError ? `检测失败：${err.code}` : 'IP 策略模拟检测失败')
    } finally {
      setSimBusy(false)
    }
  }

  const errorPreviewLinks = [
    { href: '/_error/403', label: '403 地区拦截页' },
    { href: '/_error/403?variant=permission', label: '403 权限不足页' },
    { href: '/_error/404', label: '404 页面未找到' },
    { href: '/_error/401', label: '401 未登录认证' },
    { href: '/_error/429', label: '429 频率受限' },
    { href: '/_error/500', label: '500 运行异常' },
    { href: '/_error/502', label: '502 网关异常' },
    { href: '/_error/503', label: '503 维护中' },
    { href: '/?_geo_test=CN', label: '模拟 CN 实测拦截' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <AdminSubTabs
        ariaLabel="地区拦截与申诉子视图"
        active={subTab}
        onChange={switchTab}
        items={[
          { id: 'appeals', label: '误判申诉工单', badge: counts.pending },
          { id: 'policy', label: '拦截策略与测试' },
        ]}
      />

      {subTab === 'appeals' && (
        <section className="ac-panel">
          <div className="ac-panel-head">
            <h2>地区拦截误判申诉队列</h2>
            <button
              type="button"
              className="ac-btn"
              onClick={() => void loadAppeals(0, false)}
              disabled={loadingAppeals}
            >
              <RefreshIcon size={13} />
              <span>刷新队列</span>
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: 10,
              marginBottom: 14,
            }}
          >
            <div style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-control)', padding: '10px 12px', background: 'var(--bg)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}>待处理</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.35rem', fontWeight: 800, color: counts.pending > 0 ? 'var(--accent)' : 'var(--ink)' }}>
                {counts.pending}
              </div>
            </div>
            <div style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-control)', padding: '10px 12px', background: 'var(--bg)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}>已加白名单</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.35rem', fontWeight: 800 }}>{counts.whitelisted}</div>
            </div>
            <div style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-control)', padding: '10px 12px', background: 'var(--bg)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}>已处理</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.35rem', fontWeight: 800 }}>{counts.resolved}</div>
            </div>
            <div style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-control)', padding: '10px 12px', background: 'var(--bg)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}>已驳回</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.35rem', fontWeight: 800 }}>{counts.rejected}</div>
            </div>
          </div>

          <form
            className="ac-toolbar ac-toolbar-start"
            onSubmit={(e) => {
              e.preventDefault()
              setQueryText(searchInput)
            }}
          >
            <div style={{ minWidth: 150, maxWidth: 190 }}>
              <SwissSelect
                size="sm"
                ariaLabel="按工单状态筛选"
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as typeof statusFilter)}
                options={[
                  { value: 'all', label: `全部状态 (${counts.total})` },
                  { value: 'pending', label: `待处理 (${counts.pending})` },
                  { value: 'whitelisted', label: `已加白名单 (${counts.whitelisted})` },
                  { value: 'resolved', label: `已处理 (${counts.resolved})` },
                  { value: 'rejected', label: `已驳回 (${counts.rejected})` },
                ]}
              />
            </div>
            <input
              type="search"
              className="ac-input"
              style={{ flex: '1 1 220px', maxWidth: 340 }}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="搜索工单号 / IP / 地区 / 邮箱 / 说明…"
            />
            <button type="submit" className="ac-btn ac-btn-primary">
              筛选
            </button>
            {queryText && (
              <button
                type="button"
                className="ac-btn"
                onClick={() => {
                  setSearchInput('')
                  setQueryText('')
                }}
              >
                清除
              </button>
            )}
          </form>

          {loadingAppeals && appeals.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: '0.85rem', padding: '20px 0' }}>正在加载申诉工单…</p>
          ) : appeals.length === 0 ? (
            <div className="ac-notice" style={{ marginTop: 12 }}>
              当前筛选条件下暂无地区误判申诉工单。所有被 403 拦截页面的访客提交的问题都会自动出现在此队列，并同步触发通知。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
              {appeals.map((item) => {
                const isBusy = busyAppealId === item.id
                const loc = [item.regionName, item.city].filter(Boolean).join(' · ')
                const net = [item.asn, item.isp].filter(Boolean).join(' · ')
                const draftNote = noteDrafts[item.id] ?? item.adminNote
                return (
                  <article
                    key={item.id}
                    className={`ac-mod-card${item.status === 'pending' ? ' is-accent-edge' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.88rem' }}>{item.ticketNo}</strong>
                        <span
                          className={`ac-badge ${
                            item.status === 'pending'
                              ? 'ac-badge-accent'
                              : item.status === 'whitelisted'
                                ? 'ac-badge-ok'
                                : 'ac-badge-muted'
                          }`}
                        >
                          {STATUS_LABELS[item.status]}
                        </span>
                        <span className="ac-badge ac-badge-muted">
                          {CATEGORY_LABELS[item.category] || item.category}
                        </span>
                        {item.whitelistedEntry && (
                          <span className="ac-badge ac-badge-ok" style={{ fontFamily: 'var(--font-mono)' }}>
                            <CheckIcon size={10} /> {item.whitelistedEntry}
                          </span>
                        )}
                      </div>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                        {fmtTime(item.createdAt)}
                        {item.handledBy ? ` · 处理人 ${item.handledBy}` : ''}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                        gap: 8,
                        padding: '9px 11px',
                        border: '1px solid var(--line)',
                        borderRadius: 'var(--radius-control)',
                        background: 'var(--surface)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.76rem',
                      }}
                    >
                      <div>
                        <span style={{ color: 'var(--muted)' }}>IP: </span>
                        <strong>{item.ip}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--muted)' }}>地区: </span>
                        <span>{item.countryName || item.countryCode || '—'} ({item.countryCode || 'XX'})</span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--muted)' }}>省市: </span>
                        <span>{loc || '—'}</span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--muted)' }}>网络: </span>
                        <span>{net || '—'}</span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--muted)' }}>路径: </span>
                        <span style={{ wordBreak: 'break-all' }}>{item.requestPath}</span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--muted)' }}>来源/Ray: </span>
                        <span>{[item.detectionSource, item.cfRay].filter(Boolean).join(' · ') || '—'}</span>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.88rem', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {item.message}
                    </div>

                    {item.email && (
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--muted)' }}>
                        联系邮箱：<a href={`mailto:${item.email}`} style={{ color: 'var(--ink)' }}>{item.email}</a>
                      </div>
                    )}

                    <div className="ac-toolbar ac-toolbar-start" style={{ marginBottom: 0 }}>
                      <input
                        type="text"
                        className="ac-input"
                        style={{ flex: '1 1 200px', maxWidth: 320 }}
                        value={draftNote}
                        onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="处理备注（选填）…"
                        maxLength={500}
                      />
                      <button
                        type="button"
                        className="ac-btn ac-btn-primary"
                        disabled={isBusy}
                        onClick={() => void handleUpdateAppeal(item, { addToAllowlist: 'ip' })}
                      >
                        批准并加 IP 白名单
                      </button>
                      <button
                        type="button"
                        className="ac-btn"
                        disabled={isBusy}
                        onClick={() => void handleUpdateAppeal(item, { addToAllowlist: 'cidr24' })}
                      >
                        加 /24 网段
                      </button>
                      {item.status !== 'resolved' && (
                        <button
                          type="button"
                          className="ac-btn"
                          disabled={isBusy}
                          onClick={() => void handleUpdateAppeal(item, { status: 'resolved' })}
                        >
                          标记已处理
                        </button>
                      )}
                      {item.status !== 'rejected' && (
                        <button
                          type="button"
                          className="ac-btn"
                          disabled={isBusy}
                          onClick={() => void handleUpdateAppeal(item, { status: 'rejected' })}
                        >
                          驳回
                        </button>
                      )}
                      <button
                        type="button"
                        className="ac-btn ac-btn-danger"
                        disabled={isBusy}
                        onClick={() => void handleDeleteAppeal(item)}
                      >
                        删除
                      </button>
                    </div>
                  </article>
                )
              })}

              {hasMore && (
                <div>
                  <button
                    type="button"
                    className="ac-btn"
                    disabled={loadingAppeals}
                    onClick={() => void loadAppeals(appeals.length, true)}
                  >
                    加载更多工单
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {subTab === 'policy' && (
        <>
          <form onSubmit={(e) => void handleSavePolicy(e)}>
            <section className="ac-panel">
              <div className="ac-panel-head">
                <h2>区域访问拦截策略（默认拦截中国大陆，放行港澳台及海外）</h2>
                <button type="submit" className="ac-btn ac-btn-primary" disabled={savingPolicy || !policyLoaded}>
                  {savingPolicy ? '保存中…' : '保存拦截策略'}
                </button>
              </div>

              {!policyLoaded ? (
                <p style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>正在加载拦截策略…</p>
              ) : (
                <div className="ac-form-grid">
                  <div className="ac-field">
                    <label>执行模式</label>
                    <SwissSelect
                      ariaLabel="区域拦截执行模式"
                      value={mode}
                      onChange={(v) => setMode(v as 'block' | 'shadow' | 'off')}
                      options={[
                        { value: 'block', label: '正式拦截 (403)', hint: '命中规则立即返回 HTTP 403 诊断与申诉页' },
                        { value: 'shadow', label: '影子观察模式', hint: '不阻断访问，仅附带 X-WWWSS-Geo-Shadow 响应头' },
                        { value: 'off', label: '关闭区域拦截', hint: '全部国家/地区放行' },
                      ]}
                    />
                  </div>

                  <div className="ac-field">
                    <label>备用联系邮箱（选填，显示于 403 申诉页底部）</label>
                    <input
                      type="email"
                      className="ac-input"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="admin@example.com"
                    />
                  </div>

                  <div className="ac-field">
                    <label>拦截地区代码（ISO 2 位，逗号分隔）</label>
                    <input
                      type="text"
                      className="ac-input"
                      value={blockedText}
                      onChange={(e) => setBlockedText(e.target.value)}
                      placeholder="CN"
                    />
                    <span className="ac-help">Cloudflare / GeoIP 中 CN 仅代表中国大陆，不含港澳台。</span>
                  </div>

                  <div className="ac-field">
                    <label>显式放行特区/地区代码（最高优先级豁免）</label>
                    <input
                      type="text"
                      className="ac-input"
                      value={exemptText}
                      onChange={(e) => setExemptText(e.target.value)}
                      placeholder="HK, MO, TW"
                    />
                    <span className="ac-help">默认 HK（香港特区）、MO（澳门特区）、TW（台湾）永久豁免放行。</span>
                  </div>

                  <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                    <label>防误锁保护与兜底查询开关</label>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                        gap: 10,
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 9,
                          padding: '10px 12px',
                          border: '1px solid var(--line)',
                          borderRadius: 'var(--radius-control)',
                          background: 'var(--bg)',
                          cursor: 'pointer',
                          fontSize: '0.82rem',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={exemptAdminRoutes}
                          onChange={(e) => setExemptAdminRoutes(e.target.checked)}
                          style={{ marginTop: 2 }}
                        />
                        <span>
                          <strong>始终放行管理后台与接口</strong>
                          <br />
                          <span style={{ color: 'var(--muted)' }}>/admin/* 与 /api/admin/* 永不被拦截</span>
                        </span>
                      </label>

                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 9,
                          padding: '10px 12px',
                          border: '1px solid var(--line)',
                          borderRadius: 'var(--radius-control)',
                          background: 'var(--bg)',
                          cursor: 'pointer',
                          fontSize: '0.82rem',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={bypassStaff}
                          onChange={(e) => setBypassStaff(e.target.checked)}
                          style={{ marginTop: 2 }}
                        />
                        <span>
                          <strong>已登录站长/编辑免拦截</strong>
                          <br />
                          <span style={{ color: 'var(--muted)' }}>登录后台后直接访问前台页面不受限制</span>
                        </span>
                      </label>

                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 9,
                          padding: '10px 12px',
                          border: '1px solid var(--line)',
                          borderRadius: 'var(--radius-control)',
                          background: 'var(--bg)',
                          cursor: 'pointer',
                          fontSize: '0.82rem',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={fallbackLookupEnabled}
                          onChange={(e) => setFallbackLookupEnabled(e.target.checked)}
                          style={{ marginTop: 2 }}
                        />
                        <span>
                          <strong>启用 GeoIP 补全与兜底查询</strong>
                          <br />
                          <span style={{ color: 'var(--muted)' }}>补全 403 页省市/运营商/ASN，24h SQLite 缓存</span>
                        </span>
                      </label>

                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 9,
                          padding: '10px 12px',
                          border: '1px solid var(--line)',
                          borderRadius: 'var(--radius-control)',
                          background: 'var(--bg)',
                          cursor: 'pointer',
                          fontSize: '0.82rem',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={offlineAutoSync}
                          onChange={(e) => setOfflineAutoSync(e.target.checked)}
                          style={{ marginTop: 2 }}
                        />
                        <span>
                          <strong>离线库定时自动热更新</strong>
                          <br />
                          <span style={{ color: 'var(--muted)' }}>按周期同步 Loyalsoldier/geoip 并零停机刷新内存表</span>
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="ac-field">
                    <label>离线双栈 IP 库自动同步周期</label>
                    <SwissSelect
                      ariaLabel="离线库自动同步周期"
                      value={String(offlineSyncIntervalDays)}
                      onChange={(v) => setOfflineSyncIntervalDays(Number(v) || 7)}
                      disabled={!offlineAutoSync}
                      options={[
                        { value: '3', label: '每 3 天自动同步', hint: '高频同步上游最新网段调整' },
                        { value: '7', label: '每 7 天自动同步（推荐）', hint: '匹配 Loyalsoldier/geoip 每周四发版周期' },
                        { value: '14', label: '每 14 天自动同步', hint: '双周自动热更新' },
                        { value: '30', label: '每 30 天自动同步', hint: '月度自动热更新' },
                      ]}
                    />
                  </div>

                  <div className="ac-field">
                    <label>当前生效离线库模式</label>
                    <div
                      className="ac-input"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.78rem',
                        background: 'var(--bg-elevated)',
                      }}
                    >
                      <span>
                        {offlineStatus?.storage === 'runtime'
                          ? '持久化热更新库 (data/geoip)'
                          : '镜像内置基线快照 (server/data)'}
                      </span>
                      <span style={{ color: 'var(--muted)' }}>
                        {offlineStatus ? `${offlineStatus.counts.total.toLocaleString()} CIDR` : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                    <label>IP / CIDR 放行白名单（每行一条，支持 IPv4 / IPv6 单 IP 或 CIDR 网段）</label>
                    <textarea
                      className="ac-textarea"
                      rows={5}
                      style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                      value={allowlistText}
                      onChange={(e) => setAllowlistText(e.target.value)}
                      placeholder={'203.0.113.8\n198.51.100.0/24\n2400:cb00::/32'}
                    />
                    <span className="ac-help">在「误判申诉工单」中点击「批准并加 IP 白名单」会自动追加到此列表。</span>
                  </div>

                  <div className="ac-field">
                    <label>403 拦截页自定义中文公告（选填）</label>
                    <textarea
                      className="ac-textarea"
                      rows={3}
                      value={customNoticeZh}
                      onChange={(e) => setCustomNoticeZh(e.target.value)}
                      placeholder="留空将使用默认海外节点服务范围说明文案…"
                      maxLength={600}
                    />
                  </div>

                  <div className="ac-field">
                    <label>403 拦截页自定义英文公告（选填）</label>
                    <textarea
                      className="ac-textarea"
                      rows={3}
                      value={customNoticeEn}
                      onChange={(e) => setCustomNoticeEn(e.target.value)}
                      placeholder="Leave empty to use default notice…"
                      maxLength={600}
                    />
                  </div>
                </div>
              )}
            </section>
          </form>

          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>离线双栈 IP 库与热更新状态（Loyalsoldier/geoip）</h2>
              <div className="ac-toolbar ac-toolbar-start" style={{ marginBottom: 0 }}>
                <button
                  type="button"
                  className="ac-btn"
                  disabled={offlineLoading || offlineSyncing}
                  onClick={() => void loadOfflineStatus()}
                >
                  <RefreshIcon size={13} />
                  <span>刷新状态</span>
                </button>
                <button
                  type="button"
                  className="ac-btn ac-btn-primary"
                  disabled={offlineSyncing}
                  onClick={() => void handleSyncOfflineGeo()}
                >
                  {offlineSyncing ? '同步校验中…' : '立即同步最新离线库'}
                </button>
              </div>
            </div>

            {offlineStatus ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: 10,
                  }}
                >
                  {(
                    [
                      { code: 'CN', label: 'CN · 中国大陆' },
                      { code: 'HK', label: 'HK · 中国香港特区' },
                      { code: 'MO', label: 'MO · 中国澳门特区' },
                      { code: 'TW', label: 'TW · 中国台湾' },
                    ] as const
                  ).map((item) => {
                    const d = offlineStatus.details[item.code]
                    return (
                      <div
                        key={item.code}
                        style={{
                          border: item.code === 'CN' ? '1px solid var(--line-strong)' : '1px solid var(--line)',
                          borderRadius: 'var(--radius-control)',
                          padding: '10px 12px',
                          background: 'var(--bg)',
                        }}
                      >
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--muted)' }}>
                          {item.label}
                        </div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.2rem', fontWeight: 800, marginTop: 2 }}>
                          {(d?.total ?? offlineStatus.counts[item.code]).toLocaleString()}
                        </div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--muted)', marginTop: 2 }}>
                          IPv4 {(d?.v4 ?? 0).toLocaleString()} · IPv6 {(d?.v6 ?? 0).toLocaleString()}
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: 8,
                    padding: '10px 12px',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--radius-control)',
                    background: 'var(--bg)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.75rem',
                    color: 'var(--ink-soft)',
                  }}
                >
                  <div>
                    生效存储：
                    <strong>{offlineStatus.storage === 'runtime' ? '持久化热更新库' : '镜像内置基线'}</strong>
                  </div>
                  <div>同步镜像：{offlineStatus.sourceMirror || '—'}</div>
                  <div>上次成功同步：{fmtTime(offlineStatus.lastSyncedAt || offlineStatus.fileUpdatedAt)}</div>
                  <div>
                    自动周更：
                    {offlineStatus.autoSync
                      ? `已开启（每 ${offlineStatus.intervalDays} 天）`
                      : '已暂停'}
                  </div>
                </div>

                {offlineStatus.lastError && (
                  <div className="ac-notice is-error">
                    最近一次同步失败（已自动保留现有离线库）：<code>{offlineStatus.lastError}</code>
                  </div>
                )}
              </div>
            ) : (
              <p style={{ color: 'var(--muted)', fontSize: '0.84rem', margin: 0 }}>正在读取离线库状态…</p>
            )}
          </section>

          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>IP 策略模拟检测工具</h2>
            </div>
            <form className="ac-toolbar ac-toolbar-start" onSubmit={(e) => void handleSimulateIp(e)}>
              <input
                type="text"
                className="ac-input"
                style={{ flex: '1 1 220px', maxWidth: 320, fontFamily: 'var(--font-mono)' }}
                value={simIp}
                onChange={(e) => setSimIp(e.target.value)}
                placeholder="输入 IPv4 / IPv6，例如 114.114.114.114"
              />
              <div style={{ minWidth: 180, maxWidth: 220 }}>
                <SwissSelect
                  size="sm"
                  ariaLabel="模拟地区代码"
                  value={simCountry}
                  onChange={setSimCountry}
                  options={[
                    { value: '', label: '自动查询 GeoIP' },
                    { value: 'CN', label: '模拟 CN · 中国大陆' },
                    { value: 'HK', label: '模拟 HK · 中国香港特区' },
                    { value: 'MO', label: '模拟 MO · 中国澳门特区' },
                    { value: 'TW', label: '模拟 TW · 中国台湾' },
                    { value: 'US', label: '模拟 US · 美国' },
                    { value: 'JP', label: '模拟 JP · 日本' },
                    { value: 'SG', label: '模拟 SG · 新加坡' },
                  ]}
                />
              </div>
              <button type="submit" className="ac-btn ac-btn-primary" disabled={simBusy}>
                {simBusy ? '检测中…' : '检测命中结果'}
              </button>
            </form>

            {simResult && (
              <div
                className={`ac-geo-sim-result${simResult.decision === 'block' ? ' is-block' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span
                    className={`ac-badge ${
                      simResult.decision === 'block'
                        ? 'ac-badge-accent'
                        : simResult.decision === 'allow'
                          ? 'ac-badge-ok'
                          : 'ac-badge-muted'
                    }`}
                  >
                    {simResult.decision === 'block'
                      ? '拦截 · HTTP 403'
                      : simResult.decision === 'shadow'
                        ? '影子观察 · 放行并标记'
                        : '放行 · HTTP 200'}
                  </span>
                  <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.86rem' }}>{simResult.ip}</strong>
                  <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                    {REASON_LABELS[simResult.reason] || simResult.reason}
                    {simResult.matchedAllow ? `（规则：${simResult.matchedAllow}）` : ''}
                  </span>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                    gap: 8,
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.76rem',
                    color: 'var(--ink-soft)',
                  }}
                >
                  <div>地区：{simResult.geo.countryName} ({simResult.geo.countryCode})</div>
                  <div>省市：{[simResult.geo.regionName, simResult.geo.city].filter(Boolean).join(' · ') || '—'}</div>
                  <div>运营商/ASN：{[simResult.geo.asn, simResult.geo.isp].filter(Boolean).join(' · ') || '—'}</div>
                  <div>数据源：{formatGeoSource(simResult.geo.source, language)}</div>
                </div>
              </div>
            )}
          </section>

          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>全站错误页实时预览</h2>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: 'var(--muted)' }}>
              直接在新标签页检视全站统一瑞士工业错误页体系及真实后端自包含 403 拦截响应（本地与管理员会话支持安全模拟）。
            </p>
            <div className="ac-toolbar ac-toolbar-start" style={{ marginBottom: 0 }}>
              {errorPreviewLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="ac-btn"
                >
                  <span>{item.label}</span>
                  <ArrowUpRightIcon size={11} />
                </a>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
