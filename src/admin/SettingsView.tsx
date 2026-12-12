import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { patchCachedNavSnapshot } from '../blog/api'
import type { NavItemConfig } from '../blog/types'
import { SwissSelect } from '../components/SwissSelect'
import { SkinMiniSwatch } from '../components/ThemeMenu'
import { toast } from '../components/SwissToast'
import { ArrowDownIcon, ArrowRightIcon, ArrowUpIcon, CheckIcon } from '../components/SwissIcons'
import { syncSiteDefaultSkin, THEME_SKINS, type ThemeSkin } from '../hooks/useTheme'
import { getThemeUiCopy } from '../utils/i18n-theme'
import {
  adminApi,
  formatAdminTime,
  type AdminPageItem,
  type AdminSettings,
  type NotificationJob,
} from './adminApi'
import { AdminSubTabs } from './AdminSubTabs'
import { formatNotifyChannel, formatNotifyEvent, formatNotifyStatus, useAdminI18n } from './adminI18n'

const BUILTIN_LABELS: Record<string, string> = {
  blog: '首页（随语言切换）',
  circles: '论坛（随语言切换）',
  shanshi: '市集（随语言切换）',
  arcade: '游艺（随语言切换）',
  notes: '脉冲（随语言切换）',
  archive: '归档（随语言切换）',
  links: '友链（随语言切换）',
  guestbook: '留言（随语言切换）',
  domains: '藏品（随语言切换）',
  observatory: '观测站（随语言切换）',
}

const DEFAULT_NAV_ORDER: NavItemConfig[] = [
  { id: 'blog', kind: 'builtin', key: 'blog', to: '/', label: '', enabled: true, external: false },
  { id: 'circles', kind: 'builtin', key: 'circles', to: '/forum', label: '', enabled: true, external: false },
  { id: 'shanshi', kind: 'builtin', key: 'shanshi', to: '/shanshi', label: '', enabled: true, external: false },
  { id: 'arcade', kind: 'builtin', key: 'arcade', to: '/arcade', label: '', enabled: true, external: false },
  { id: 'notes', kind: 'builtin', key: 'notes', to: '/notes', label: '', enabled: true, external: false },
  { id: 'archive', kind: 'builtin', key: 'archive', to: '/archive', label: '', enabled: true, external: false },
  { id: 'links', kind: 'builtin', key: 'links', to: '/links', label: '', enabled: true, external: false },
  { id: 'guestbook', kind: 'builtin', key: 'guestbook', to: '/guestbook', label: '', enabled: true, external: false },
  { id: 'domains', kind: 'builtin', key: 'domains', to: '/domains', label: '', enabled: true, external: false },
  { id: 'observatory', kind: 'builtin', key: 'observatory', to: '/observatory', label: '', enabled: true, external: false },
  { id: 'page-about', kind: 'page', key: 'about', to: '/about', label: '', enabled: true, external: false },
]

export type SettingsSection = 'general' | 'nav' | 'analytics' | 'notify' | 'logs'

interface SettingsViewProps {
  group?: 'site' | 'notifications'
  section?: SettingsSection
  activeSubTab?: string
  onSubTabChange?: (next: string) => void
  failedNotifications?: number
  onCountsChanged?: () => void
  onNavigate?: (tab: string) => void
}

function buildAnalyticsPreviewHtml(a: AdminSettings['analytics']): string {
  if (!a.enabled || a.provider === 'none') {
    return '<!-- 已停用统计埋点：页面不注入任何追踪脚本 -->'
  }
  const lines: string[] = []
  if (a.provider === 'umami' && a.websiteId.trim()) {
    if (a.scriptUrl.trim()) {
      const domAttr = a.domains.trim() ? ` data-domains="${a.domains.trim()}"` : ''
      lines.push(`<script defer src="${a.scriptUrl.trim()}" data-website-id="${a.websiteId.trim()}"${domAttr}></script>`)
    }
    if (a.recorderEnabled && a.recorderUrl.trim()) {
      lines.push(`<script defer src="${a.recorderUrl.trim()}" data-website-id="${a.websiteId.trim()}"></script>`)
    }
  }
  if (a.customHeadHtml.trim()) {
    lines.push(a.customHeadHtml.trim())
  }
  if (!lines.length) {
    return '<!-- 尚未配置有效的脚本地址或自定义代码 -->'
  }
  if (a.respectAdminIgnore) {
    lines.unshift('<!-- 已开启管理员本机忽略：检测到本地标记时自动跳过加载 -->')
  }
  return lines.join('\n')
}

function resolveSettingsSection(
  group: 'site' | 'notifications' | undefined,
  activeSubTab: string | undefined,
  fallback: SettingsSection,
): SettingsSection {
  if (group === 'site') {
    if (activeSubTab === 'nav' || activeSubTab === 'analytics' || activeSubTab === 'general') {
      return activeSubTab
    }
    return fallback === 'nav' || fallback === 'analytics' ? fallback : 'general'
  }
  if (group === 'notifications') {
    if (activeSubTab === 'logs') return 'logs'
    if (activeSubTab === 'channels' || activeSubTab === 'notify') return 'notify'
    return fallback === 'logs' ? 'logs' : 'notify'
  }
  return fallback
}

export function SettingsView({
  group,
  section: propSection = 'general',
  activeSubTab,
  onSubTabChange,
  failedNotifications = 0,
  onCountsChanged,
  onNavigate,
}: SettingsViewProps) {
  const { language, s } = useAdminI18n()
  const [localSection, setLocalSection] = useState<SettingsSection>(() =>
    resolveSettingsSection(group, activeSubTab, propSection),
  )

  useEffect(() => {
    setLocalSection(resolveSettingsSection(group, activeSubTab, propSection))
  }, [group, activeSubTab, propSection])

  const section = localSection

  function switchSection(next: SettingsSection) {
    setLocalSection(next)
    onSubTabChange?.(next === 'notify' ? 'channels' : next)
  }

  const [settings, setSettings] = useState<AdminSettings | null>(null)
  const [pages, setPages] = useState<AdminPageItem[]>([])
  const [customNavLabel, setCustomNavLabel] = useState('')
  const [customNavUrl, setCustomNavUrl] = useState('')
  const [smtpPassword, setSmtpPassword] = useState('')
  const [webhookUrl, setWebhookUrl] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [analyticsApiToken, setAnalyticsApiToken] = useState('')
  const [analyticsTestError, setAnalyticsTestError] = useState<string | null>(null)
  const [localAdminExempt, setLocalAdminExempt] = useState<boolean>(() => {
    try {
      return localStorage.getItem('wwwss-admin-browser') === '1'
    } catch {
      return false
    }
  })
  const [testEmailTo, setTestEmailTo] = useState('')
  const [smtpTestError, setSmtpTestError] = useState<string | null>(null)
  const [jobs, setJobs] = useState<NotificationJob[]>([])
  const [busy, setBusy] = useState(false)
  const [rev, setRev] = useState(0)

  useEffect(() => {
    if (section !== 'logs') {
      void adminApi<{ settings: AdminSettings }>('/settings').then(r => {
        setSettings(r.settings)
        setTestEmailTo(prev => prev || r.settings.smtp.notifyAdminEmail || '')
      })
    }
    if (section === 'nav') {
      void adminApi<{ pages: AdminPageItem[] }>('/pages')
        .then(r => setPages(r.pages))
        .catch(() => {})
    }
    if (section === 'logs') {
      void adminApi<{ jobs: NotificationJob[] }>('/notifications?limit=40').then(r => setJobs(r.jobs))
    }
  }, [section, rev])

  function moveNavItem(idx: number, dir: -1 | 1) {
    if (!settings) return
    const next = [...(settings.navItems || [])]
    const target = idx + dir
    if (target < 0 || target >= next.length) return
    ;[next[idx], next[target]] = [next[target], next[idx]]
    setSettings({ ...settings, navItems: next })
  }

  function updateNavItem(idx: number, patch: Partial<NavItemConfig>) {
    if (!settings) return
    const next = (settings.navItems || []).map((item, i) => (i === idx ? { ...item, ...patch } : item))
    setSettings({ ...settings, navItems: next })
  }

  function removeNavItem(idx: number) {
    if (!settings) return
    const next = (settings.navItems || []).filter((_, i) => i !== idx)
    setSettings({ ...settings, navItems: next })
  }

  function addPageNavItem(pg: AdminPageItem) {
    if (!settings) return
    const list = settings.navItems || []
    if (list.some(i => i.kind === 'page' && i.key === pg.slug)) return
    setSettings({
      ...settings,
      navItems: [
        ...list,
        {
          id: `page-${pg.slug}`,
          kind: 'page',
          key: pg.slug,
          to: `/${pg.slug}`,
          label: pg.title,
          enabled: true,
          external: false,
        },
      ],
    })
  }

  function addCustomNavItem() {
    if (!settings) return
    const label = customNavLabel.trim()
    const to = customNavUrl.trim()
    if (!label || !to) return
    const external = /^https?:\/\//i.test(to)
    const normalizedTo = external ? to : to.startsWith('/') ? to : `/${to}`
    setSettings({
      ...settings,
      navItems: [
        ...(settings.navItems || []),
        {
          id: `custom-${Date.now().toString(36)}`,
          kind: 'custom',
          key: '',
          to: normalizedTo,
          label,
          enabled: true,
          external,
        },
      ],
    })
    setCustomNavLabel('')
    setCustomNavUrl('')
  }

  async function saveAll(e: FormEvent) {
    e.preventDefault()
    if (!settings) return
    setBusy(true)
    try {
      const payload =
        section === 'general'
          ? {
              siteTitle: settings.siteTitle,
              siteSubtitle: settings.siteSubtitle,
              siteDescription: settings.siteDescription,
              defaultAuthorName: settings.defaultAuthorName,
              defaultAuthorBio: settings.defaultAuthorBio,
              contactEmail: settings.contactEmail ?? '',
              contactWechat: settings.contactWechat ?? '',
              newsletterEnabled: settings.newsletterEnabled !== false,
              defaultThemeSkin: settings.defaultThemeSkin || 'swiss',
              postsPerPage: settings.postsPerPage,
            }
          : section === 'nav'
            ? {
                navItems: settings.navItems,
              }
            : section === 'analytics'
              ? {
                  analytics: {
                    enabled: settings.analytics.enabled,
                    provider: settings.analytics.provider,
                    scriptUrl: settings.analytics.scriptUrl,
                    websiteId: settings.analytics.websiteId,
                    recorderEnabled: settings.analytics.recorderEnabled,
                    recorderUrl: settings.analytics.recorderUrl,
                    domains: settings.analytics.domains,
                    customHeadHtml: settings.analytics.customHeadHtml,
                    respectAdminIgnore: settings.analytics.respectAdminIgnore,
                    statsMode: settings.analytics.statsMode,
                    umamiApiBase: settings.analytics.umamiApiBase,
                    umamiApiWebsiteId: settings.analytics.umamiApiWebsiteId,
                    syncIntervalSeconds: Number(settings.analytics.syncIntervalSeconds) || 60,
                    ...(analyticsApiToken.trim() ? { apiToken: analyticsApiToken.trim() } : {}),
                  },
                }
              : {
                  smtp: {
                    enabled: settings.smtp.enabled,
                    host: settings.smtp.host,
                    port: Number(settings.smtp.port),
                    secure: settings.smtp.secure,
                    user: settings.smtp.user,
                    fromName: settings.smtp.fromName,
                    fromEmail: settings.smtp.fromEmail,
                    notifyAdminEmail: settings.smtp.notifyAdminEmail,
                    notifyOnComment: settings.smtp.notifyOnComment,
                    notifyOnGuestbook: settings.smtp.notifyOnGuestbook,
                    notifyVisitorReply: settings.smtp.notifyVisitorReply,
                    ...(smtpPassword ? { password: smtpPassword } : {}),
                  },
                  webhook: {
                    enabled: settings.webhook.enabled,
                    preset: settings.webhook.preset,
                    telegramChatId: settings.webhook.telegramChatId,
                    notifyOnComment: settings.webhook.notifyOnComment,
                    notifyOnGuestbook: settings.webhook.notifyOnGuestbook,
                    ...(webhookUrl ? { url: webhookUrl } : {}),
                    ...(webhookSecret ? { secret: webhookSecret } : {}),
                  },
                }
      const res = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      setSettings(res.settings)
      patchCachedNavSnapshot({
        siteTitle: res.settings.siteTitle,
        defaultThemeSkin: res.settings.defaultThemeSkin,
        navModules: res.settings.navModules,
        navItems: res.settings.navItems,
      })
      if (res.settings.defaultThemeSkin) {
        syncSiteDefaultSkin(res.settings.defaultThemeSkin)
      }
      setSmtpPassword('')
      setWebhookUrl('')
      setWebhookSecret('')
      setAnalyticsApiToken('')
      toast.success(
        section === 'nav'
          ? '顶部导航排序与显隐已保存生效'
          : section === 'analytics'
            ? '统计埋点与观测站配置已保存并即时生效'
            : section === 'notify'
              ? 'SMTP 与 Webhook 配置已加密保存'
              : '站点基础信息已保存生效',
      )
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存失败')
    } finally {
      setBusy(false)
    }
  }

  async function clearSecret(kind: 'smtpPassword' | 'webhookUrl' | 'webhookSecret' | 'umamiApiToken') {
    setBusy(true)
    try {
      const patch =
        kind === 'smtpPassword'
          ? { smtp: { clearPassword: true } }
          : kind === 'webhookUrl'
            ? { webhook: { clearUrl: true } }
            : kind === 'umamiApiToken'
              ? { analytics: { clearApiToken: true } }
              : { webhook: { clearSecret: true } }
      const res = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      setSettings(res.settings)
      patchCachedNavSnapshot({
        siteTitle: res.settings.siteTitle,
        defaultThemeSkin: res.settings.defaultThemeSkin,
        navModules: res.settings.navModules,
        navItems: res.settings.navItems,
      })
      if (res.settings.defaultThemeSkin) {
        syncSiteDefaultSkin(res.settings.defaultThemeSkin)
      }
      toast.info('已清除对应的加密密钥')
    } finally {
      setBusy(false)
    }
  }

  function toggleLocalAdminExempt() {
    const next = !localAdminExempt
    try {
      if (next) {
        localStorage.setItem('wwwss-admin-browser', '1')
        localStorage.setItem('umami.disabled', '1')
      } else {
        localStorage.removeItem('wwwss-admin-browser')
        localStorage.removeItem('umami.disabled')
      }
      setLocalAdminExempt(next)
      toast.info(next ? '已标记本机浏览器免统计' : '已取消本机浏览器免统计（将恢复上报）')
    } catch {
      toast.error('无法读写浏览器 localStorage')
    }
  }

  async function testAnalyticsSync() {
    if (!settings) return
    setBusy(true)
    setAnalyticsTestError(null)
    try {
      const saved = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          analytics: {
            enabled: settings.analytics.enabled,
            provider: settings.analytics.provider,
            scriptUrl: settings.analytics.scriptUrl,
            websiteId: settings.analytics.websiteId,
            recorderEnabled: settings.analytics.recorderEnabled,
            recorderUrl: settings.analytics.recorderUrl,
            domains: settings.analytics.domains,
            customHeadHtml: settings.analytics.customHeadHtml,
            respectAdminIgnore: settings.analytics.respectAdminIgnore,
            statsMode: settings.analytics.statsMode,
            umamiApiBase: settings.analytics.umamiApiBase,
            umamiApiWebsiteId: settings.analytics.umamiApiWebsiteId,
            syncIntervalSeconds: Number(settings.analytics.syncIntervalSeconds) || 60,
            ...(analyticsApiToken.trim() ? { apiToken: analyticsApiToken.trim() } : {}),
          },
        }),
      })
      setSettings(saved.settings)
      setAnalyticsApiToken('')

      const res = await adminApi<{
        ok: boolean
        latencyMs: number
        stats: { visitors: number; pageviews: number; countries: number; active: number }
        status: AdminSettings['analytics']['status']
      }>('/settings/test-analytics', {
        method: 'POST',
        body: JSON.stringify({}),
      })
      setSettings(prev =>
        prev
          ? {
              ...prev,
              analytics: {
                ...prev.analytics,
                status: res.status ?? prev.analytics.status,
              },
            }
          : prev,
      )
      toast.success(
        `Umami API 连通成功（${res.latencyMs}ms）：累计 ${res.stats.visitors} 访客 · ${res.stats.pageviews} 浏览 · ${res.stats.countries} 国家/地区`,
        4800,
      )
    } catch (err) {
      const detail = err instanceof ApiError ? err.detail || err.code : err instanceof Error ? err.message : '同步失败'
      setAnalyticsTestError(detail)
      toast.error(`Umami 同步失败：${detail}`, 5200)
    } finally {
      setBusy(false)
    }
  }

  function formatSmtpHint(detail: string): string {
    const low = detail.toLowerCase()
    if (
      low.includes('disconnected before secure tls') ||
      low.includes('connection closed unexpectedly') ||
      low.includes('econnreset')
    ) {
      return '连接在握手阶段被远端直接断开：常见原因是当前代理/机场节点或服务器防火墙封禁了 SMTP 端口（465/587），或端口与 SSL/TLS 开关不匹配。'
    }
    if (low.includes('535') || low.includes('invalid login') || low.includes('username and password not accepted')) {
      return '认证被拒：请确认 SMTP 用户名填写完整邮箱地址，且密码为开启两步验证后生成的「应用专用密码 / 授权码」。'
    }
    if (low.includes('etimedout') || low.includes('timeout')) {
      return '连接超时：请检查 SMTP Host、端口及服务器出站网络是否可达。'
    }
    if (low.includes('wrong version number') || low.includes('ssl routines')) {
      return 'TLS 协议不匹配：465 端口需勾选「使用 SSL/TLS」，587 端口（STARTTLS）请取消勾选。'
    }
    return ''
  }

  async function testEmail() {
    if (!testEmailTo.trim() || !settings) return
    setBusy(true)
    setSmtpTestError(null)
    try {
      // Save current SMTP fields first so test always reflects what is shown on screen
      const saved = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          smtp: {
            enabled: settings.smtp.enabled,
            host: settings.smtp.host.trim(),
            port: Number(settings.smtp.port),
            secure: settings.smtp.secure,
            user: settings.smtp.user.trim(),
            fromName: settings.smtp.fromName,
            fromEmail: settings.smtp.fromEmail,
            notifyAdminEmail: settings.smtp.notifyAdminEmail,
            notifyOnComment: settings.smtp.notifyOnComment,
            notifyOnGuestbook: settings.smtp.notifyOnGuestbook,
            notifyVisitorReply: settings.smtp.notifyVisitorReply,
            ...(smtpPassword ? { password: smtpPassword } : {}),
          },
        }),
      })
      setSettings(saved.settings)
      setSmtpPassword('')

      await adminApi('/settings/test-email', {
        method: 'POST',
        body: JSON.stringify({ to: testEmailTo.trim() }),
      })
      toast.success(`测试邮件已发送至 ${testEmailTo.trim()}`)
    } catch (err) {
      const detail = err instanceof ApiError ? err.detail || err.code : err instanceof Error ? err.message : '请检查配置'
      const hint = formatSmtpHint(detail)
      setSmtpTestError(hint ? `${hint}（原始错误：${detail}）` : detail)
      toast.error(`SMTP 发送失败：${hint || detail}`, 5200)
    } finally {
      setBusy(false)
    }
  }

  async function testWebhook() {
    setBusy(true)
    try {
      await adminApi('/settings/test-webhook', { method: 'POST' })
      toast.success('测试 Webhook 推送成功')
    } catch (err) {
      const detail = err instanceof ApiError ? err.detail || err.code : err instanceof Error ? err.message : '请检查 URL'
      toast.error(`Webhook 推送失败：${detail}`, 4500)
    } finally {
      setBusy(false)
    }
  }

  async function retryJob(id: string) {
    try {
      await adminApi(`/notifications/${encodeURIComponent(id)}/retry`, { method: 'POST' })
      toast.info('已重新加入异步发信队列')
      setRev(r => r + 1)
      onCountsChanged?.()
    } catch {
      toast.error('重试入队失败')
    }
  }

  async function dismissJob(id: string) {
    try {
      await adminApi(`/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' })
      toast.success('已清除该条投递日志')
      setJobs(prev => prev.filter(item => item.id !== id))
      setRev(r => r + 1)
      onCountsChanged?.()
    } catch {
      toast.error('清除日志失败')
    }
  }

  async function clearFailedJobs() {
    try {
      const res = await adminApi<{ deleted: number }>('/notifications/clear-failed', {
        method: 'POST',
        body: '{}',
      })
      toast.success(`已清除 ${res.deleted || 0} 条失败投递记录`)
      setJobs(prev => prev.filter(item => item.status !== 'failed'))
      setRev(r => r + 1)
      onCountsChanged?.()
    } catch {
      toast.error('清空失败记录失败')
    }
  }

  const subTabsBar =
    group === 'site' ? (
      <AdminSubTabs
        ariaLabel="站点设置子视图"
        active={section === 'nav' || section === 'analytics' ? section : 'general'}
        onChange={next => switchSection(next)}
        items={[
          { id: 'general', label: '基础信息' },
          { id: 'nav', label: '顶部导航编排' },
          { id: 'analytics', label: '统计与观测站' },
        ]}
      />
    ) : group === 'notifications' ? (
      <AdminSubTabs
        ariaLabel={s.tabs.notifications}
        active={section === 'logs' ? 'logs' : 'notify'}
        onChange={next => switchSection(next)}
        items={[
          { id: 'notify', label: s.notifyLogs.subTabChannels },
          { id: 'logs', label: s.notifyLogs.subTabLogs, badge: failedNotifications },
        ]}
      />
    ) : null

  if (section === 'logs') {
    const hasFailedJobs = failedNotifications > 0 || jobs.some(j => j.status === 'failed')
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {subTabsBar}
        <section className="ac-panel">
          <div className="ac-panel-head">
            <h2>{s.notifyLogs.title}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {hasFailedJobs && (
                <button type="button" className="ac-btn ac-btn-danger" onClick={() => void clearFailedJobs()}>
                  {s.notifyLogs.clearFailed}
                </button>
              )}
              <button type="button" className="ac-btn" onClick={() => setRev(r => r + 1)}>
                {s.common.refresh}
              </button>
            </div>
          </div>
          <div className="ac-table-wrap">
            <table className="ac-table">
              <thead>
                <tr>
                  <th>{s.notifyLogs.colChannelEvent}</th>
                  <th>{s.notifyLogs.colRecipient}</th>
                  <th>{s.notifyLogs.colStatus}</th>
                  <th>{s.notifyLogs.colAttempts}</th>
                  <th>{s.notifyLogs.colError}</th>
                  <th>{s.notifyLogs.colTime}</th>
                  <th>{s.notifyLogs.colActions}</th>
                </tr>
              </thead>
              <tbody>
                {jobs.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ color: 'var(--muted)' }}>
                      {s.notifyLogs.empty}
                    </td>
                  </tr>
                )}
                {jobs.map(j => (
                  <tr key={j.id}>
                    <td title={`${j.channel} · ${j.eventType}`}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="ac-badge ac-badge-muted">
                          {formatNotifyChannel(j.channel, language)}
                        </span>
                        <span style={{ fontSize: '0.82rem', fontWeight: 500 }}>
                          {formatNotifyEvent(j.eventType, language)}
                        </span>
                      </div>
                    </td>
                    <td>{j.recipient}</td>
                    <td>
                      <span
                        className={`ac-badge${
                          j.status === 'sent'
                            ? ' ac-badge-accent'
                            : j.status === 'failed'
                              ? ' ac-badge-danger'
                              : ' ac-badge-muted'
                        }`}
                      >
                        {formatNotifyStatus(j.status, language)}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>
                      {j.attempts}/{j.maxAttempts}
                    </td>
                    <td style={{ color: 'var(--danger)', fontSize: '0.78rem', maxWidth: 240 }}>
                      {j.lastError || '—'}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                      {formatAdminTime(j.sentAt || j.createdAt)}
                    </td>
                    <td>
                      {j.status === 'failed' && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <button type="button" className="ac-btn" onClick={() => void retryJob(j.id)}>
                            {s.common.retry}
                          </button>
                          <button type="button" className="ac-btn" onClick={() => void dismissJob(j.id)}>
                            {s.common.ignore}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    )
  }

  if (!settings) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {subTabsBar}
        <div className="ac-panel">正在加载站点配置…</div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {subTabsBar}
      <form onSubmit={e => void saveAll(e)} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {section === 'general' && (
          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>站点基础信息与默认作者</h2>
              <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                {busy ? '保存中…' : '保存基础信息'}
              </button>
            </div>
            <div className="ac-form-grid">
              <div className="ac-field">
                <label>站点标题</label>
                <input
                  className="ac-input"
                  value={settings.siteTitle}
                  onChange={e => setSettings({ ...settings, siteTitle: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>每页文章数量 (3–50)</label>
                <input
                  type="number"
                  min={3}
                  max={50}
                  className="ac-input"
                  value={settings.postsPerPage}
                  onChange={e => setSettings({ ...settings, postsPerPage: Number(e.target.value) })}
                />
              </div>
              <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                <label>副标题 / 标语（留空则隐藏首页主标语）</label>
                <input
                  className="ac-input"
                  value={settings.siteSubtitle}
                  placeholder="留空则不显示首页公告上方的主标语"
                  onChange={e => setSettings({ ...settings, siteSubtitle: e.target.value })}
                />
              </div>
              <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                <label>站点 SEO 描述（Meta Description & RSS Description）</label>
                <input
                  className="ac-input"
                  value={settings.siteDescription}
                  onChange={e => setSettings({ ...settings, siteDescription: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>默认作者署名（兜底）</label>
                <input
                  className="ac-input"
                  value={settings.defaultAuthorName}
                  onChange={e => setSettings({ ...settings, defaultAuthorName: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>默认作者简介（兜底）</label>
                <input
                  className="ac-input"
                  value={settings.defaultAuthorBio}
                  onChange={e => setSettings({ ...settings, defaultAuthorBio: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>公开联系邮箱（页脚 / 侧栏 / 关于页一键复制，留空则隐藏）</label>
                <input
                  className="ac-input"
                  value={settings.contactEmail ?? ''}
                  placeholder="name@example.com"
                  onChange={e => setSettings({ ...settings, contactEmail: e.target.value })}
                />
              </div>
              <div className="ac-field">
                <label>公开微信号（页脚 / 侧栏 / 关于页一键复制，留空则隐藏）</label>
                <input
                  className="ac-input"
                  value={settings.contactWechat ?? ''}
                  placeholder="留空则隐藏微信入口"
                  onChange={e => setSettings({ ...settings, contactWechat: e.target.value })}
                />
              </div>
              <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                <label>{getThemeUiCopy(language).adminSettingLabel}</label>
                <div className="sw-theme-body is-inline" style={{ marginTop: 4 }}>
                  <div
                    className="sw-theme-skin-list"
                    role="radiogroup"
                    aria-label={getThemeUiCopy(language).adminSettingLabel}
                  >
                    {THEME_SKINS.map((skinId: ThemeSkin) => {
                      const active = (settings.defaultThemeSkin || 'swiss') === skinId
                      const skinCopy = getThemeUiCopy(language).skins[skinId]
                      return (
                        <button
                          key={skinId}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`sw-theme-skin-opt${active ? ' is-selected' : ''}`}
                          onClick={() => setSettings({ ...settings, defaultThemeSkin: skinId })}
                        >
                          <SkinMiniSwatch skin={skinId} />
                          <span className="sw-theme-skin-copy">
                            <strong className="sw-theme-skin-name">{skinCopy.name}</strong>
                            <em className="sw-theme-skin-desc">{skinCopy.desc}</em>
                          </span>
                          <span className="sw-theme-skin-mark" aria-hidden="true">
                            {active && <CheckIcon size={12} />}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.76rem', color: 'var(--muted)' }}>
                  {getThemeUiCopy(language).adminSettingHint}
                </p>
              </div>
              <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                <label className="ac-toggle-row">
                  <input
                    type="checkbox"
                    className="sw-switch"
                    checked={settings.newsletterEnabled !== false}
                    onChange={e => setSettings({ ...settings, newsletterEnabled: e.target.checked })}
                  />
                  <span>启用读者新长文邮件订阅通讯（Newsletter Double Opt-in，首页侧栏与文末展示订阅框）</span>
                </label>
              </div>
            </div>

            {onNavigate && (
              <div
                className="ac-notice"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <span>公告轮播、全站审核策略与社区注册准入已拆分至对应业务模块，可一键直达：</span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="ac-btn" onClick={() => onNavigate('announcements')}>
                    <span>站点公告</span> <ArrowRightIcon size={12} />
                  </button>
                  <button
                    type="button"
                    className="ac-btn"
                    onClick={() => onNavigate('moderation-policy/policy')}
                  >
                    <span>内容审核策略</span> <ArrowRightIcon size={12} />
                  </button>
                  <button
                    type="button"
                    className="ac-btn"
                    onClick={() => onNavigate('community-access/policy')}
                  >
                    <span>邀请与准入策略</span> <ArrowRightIcon size={12} />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Flexible Top Navigation Builder: Order, Visibility & Custom Links */}
        {section === 'nav' && (
          <section className="ac-panel">
          <div className="ac-panel-head">
            <div>
              <h2>顶部导航栏显隐与排序编排</h2>
              <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
                自由调整显示顺序、隐藏/开启任意入口，或覆盖自定义名称（内置项留空即自动随界面语言翻译）。
              </p>
            </div>
            <div className="ac-actions">
              <button
                type="button"
                className="ac-btn"
                onClick={() => setSettings({ ...settings, navItems: DEFAULT_NAV_ORDER.map(i => ({ ...i })) })}
              >
                恢复默认顺序
              </button>
              <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                {busy ? '保存中…' : '保存导航'}
              </button>
            </div>
          </div>

          <div className="ac-nav-builder-list">
            {(settings.navItems || []).map((item, idx, arr) => (
              <div key={item.id} className={`ac-nav-builder-row${item.enabled ? '' : ' is-disabled'}`}>
                <span className="ac-nav-builder-idx">{String(idx + 1).padStart(2, '0')}</span>
                <div className="ac-nav-builder-sort">
                  <button
                    type="button"
                    className="ac-md-btn"
                    disabled={idx === 0}
                    aria-label="上移"
                    title="上移"
                    onClick={() => moveNavItem(idx, -1)}
                  >
                    <ArrowUpIcon size={12} />
                  </button>
                  <button
                    type="button"
                    className="ac-md-btn"
                    disabled={idx === arr.length - 1}
                    aria-label="下移"
                    title="下移"
                    onClick={() => moveNavItem(idx, 1)}
                  >
                    <ArrowDownIcon size={12} />
                  </button>
                </div>

                <label className="ac-toggle-row" title={item.enabled ? '当前显示' : '当前隐藏'}>
                  <input
                    type="checkbox"
                    className="sw-switch"
                    checked={item.enabled}
                    onChange={e => updateNavItem(idx, { enabled: e.target.checked })}
                  />
                </label>

                <span className={`ac-badge${item.kind === 'builtin' ? ' ac-badge-muted' : ' ac-badge-accent'}`}>
                  {item.kind === 'builtin' ? '内置' : item.kind === 'page' ? '页面' : '自定义'}
                </span>

                <input
                  className="ac-input"
                  style={{ maxWidth: 210 }}
                  placeholder={
                    item.kind === 'builtin'
                      ? BUILTIN_LABELS[item.key] || item.key
                      : item.kind === 'page'
                        ? pages.find(p => p.slug === item.key)?.title || item.key
                        : '显示名称'
                  }
                  value={item.label}
                  onChange={e => updateNavItem(idx, { label: e.target.value })}
                />

                {item.kind === 'custom' ? (
                  <input
                    className="ac-input"
                    style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}
                    value={item.to}
                    onChange={e =>
                      updateNavItem(idx, {
                        to: e.target.value,
                        external: /^https?:\/\//i.test(e.target.value.trim()),
                      })
                    }
                  />
                ) : (
                  <code className="ac-nav-builder-path">{item.to}</code>
                )}

                {item.kind !== 'builtin' ? (
                  <button
                    type="button"
                    className="ac-btn ac-btn-danger"
                    onClick={() => removeNavItem(idx)}
                  >
                    移除
                  </button>
                ) : (
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--faint)' }}>
                    核心
                  </span>
                )}
              </div>
            ))}
          </div>

          {pages.filter(p => p.status === 'published' && p.slug !== 'links' && !(settings.navItems || []).some(n => n.kind === 'page' && n.key === p.slug)).length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                快速添加已发布独立页：
              </span>
              {pages
                .filter(
                  p =>
                    p.status === 'published' &&
                    p.slug !== 'links' &&
                    !(settings.navItems || []).some(n => n.kind === 'page' && n.key === p.slug),
                )
                .map(pg => (
                  <button
                    key={pg.id}
                    type="button"
                    className="ac-md-btn"
                    onClick={() => addPageNavItem(pg)}
                  >
                    + {pg.title} (/{pg.slug})
                  </button>
                ))}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', paddingTop: 10, borderTop: '1px dashed var(--line)' }}>
            <input
              className="ac-input"
              style={{ width: 170 }}
              placeholder="自定义名称（如 GitHub）"
              value={customNavLabel}
              onChange={e => setCustomNavLabel(e.target.value)}
            />
            <input
              className="ac-input"
              style={{ width: 260, fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
              placeholder="/path 或 https://example.com/..."
              value={customNavUrl}
              onChange={e => setCustomNavUrl(e.target.value)}
            />
            <button
              type="button"
              className="ac-btn"
              disabled={!customNavLabel.trim() || !customNavUrl.trim()}
              onClick={addCustomNavItem}
            >
              + 添加导航项
            </button>
          </div>
        </section>
        )}

        {/* Analytics & Observatory Data Source */}
        {section === 'analytics' && (
          <>
            <section className="ac-panel">
              <div className="ac-panel-head" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                  <h2>前台访问统计埋点（SSR 动态注入 · 即时生效）</h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--muted)' }}>
                    由服务端在输出前台页面 HTML 时实时注入，无需修改源码或重新构建；管理后台{' '}
                    <code style={{ fontFamily: 'var(--font-mono)' }}>/admin/</code> 始终不加载任何前台统计探针。
                  </p>
                </div>
                <label className="ac-toggle-row" style={{ flexShrink: 0, paddingTop: 2 }}>
                  <input
                    type="checkbox"
                    className="sw-switch"
                    checked={settings.analytics.enabled}
                    onChange={e =>
                      setSettings({
                        ...settings,
                        analytics: { ...settings.analytics, enabled: e.target.checked },
                      })
                    }
                  />
                  <span>启用统计埋点</span>
                </label>
              </div>

              <div className="ac-form-grid">
                <div className="ac-field">
                  <label>统计引擎方案</label>
                  <SwissSelect
                    ariaLabel="统计引擎方案"
                    value={settings.analytics.provider}
                    onChange={v =>
                      setSettings({
                        ...settings,
                        analytics: {
                          ...settings.analytics,
                          provider: v as AdminSettings['analytics']['provider'],
                        },
                      })
                    }
                    options={[
                      { value: 'umami', label: 'Umami（自部署 / 云端）' },
                      { value: 'custom', label: '自定义统计代码（GA4 / Plausible / Cloudflare 等）' },
                      { value: 'none', label: '停用前台统计' },
                    ]}
                  />
                </div>

                {settings.analytics.provider === 'umami' && (
                  <>
                    <div className="ac-field">
                      <label>Website ID</label>
                      <input
                        className="ac-input"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}
                        placeholder="00000000-0000-0000-0000-000000000000"
                        value={settings.analytics.websiteId}
                        onChange={e =>
                          setSettings({
                            ...settings,
                            analytics: { ...settings.analytics, websiteId: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="ac-field">
                      <label>统计脚本 URL（script.js）</label>
                      <input
                        className="ac-input"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}
                        placeholder="https://analytics.example.com/script.js"
                        value={settings.analytics.scriptUrl}
                        onChange={e =>
                          setSettings({
                            ...settings,
                            analytics: { ...settings.analytics, scriptUrl: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="ac-field">
                      <label>限定统计域名（data-domains，可选，逗号分隔）</label>
                      <input
                        className="ac-input"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}
                        placeholder="example.com（留空则不限制域名）"
                        value={settings.analytics.domains}
                        onChange={e =>
                          setSettings({
                            ...settings,
                            analytics: { ...settings.analytics, domains: e.target.value },
                          })
                        }
                      />
                    </div>
                  </>
                )}
              </div>

              {settings.analytics.provider === 'umami' && (
                <div
                  style={{
                    display: 'grid',
                    gap: 10,
                    padding: '12px 14px',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--radius-control)',
                    background: 'var(--bg-elevated)',
                  }}
                >
                  <label className="ac-toggle-row">
                    <input
                      type="checkbox"
                      className="sw-switch"
                      checked={settings.analytics.recorderEnabled}
                      onChange={e =>
                        setSettings({
                          ...settings,
                          analytics: { ...settings.analytics, recorderEnabled: e.target.checked },
                        })
                      }
                    />
                    <span>同时加载会话录屏脚本（recorder.js）</span>
                  </label>
                  {settings.analytics.recorderEnabled && (
                    <div className="ac-field">
                      <label>录屏脚本 URL（recorder.js）</label>
                      <input
                        className="ac-input"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}
                        placeholder="https://analytics.example.com/recorder.js"
                        value={settings.analytics.recorderUrl}
                        onChange={e =>
                          setSettings({
                            ...settings,
                            analytics: { ...settings.analytics, recorderUrl: e.target.value },
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="ac-toggle-group" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="ac-toggle-row">
                  <input
                    type="checkbox"
                    checked={settings.analytics.respectAdminIgnore}
                    onChange={e =>
                      setSettings({
                        ...settings,
                        analytics: { ...settings.analytics, respectAdminIgnore: e.target.checked },
                      })
                    }
                  />
                  <span>忽略已登录过后台的管理员本机访问（避免自己编辑预览刷高数据）</span>
                </label>
                <button type="button" className="ac-btn" onClick={toggleLocalAdminExempt}>
                  {localAdminExempt ? '本机已免统计（点此恢复上报）' : '将本机标记为免统计'}
                </button>
              </div>

              <div className="ac-field">
                <label>
                  {settings.analytics.provider === 'custom'
                    ? '自定义统计代码（粘贴 <script> 片段，仅超级管理员可改）'
                    : '附加第三方统计代码（可选，可与 Umami 同时注入如 Cloudflare / Plausible / GA4）'}
                </label>
                <textarea
                  className="ac-textarea"
                  rows={4}
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', lineHeight: 1.55 }}
                  placeholder={'<!-- 示例：Cloudflare Web Analytics / Plausible / GA4 -->\n<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon=\'{"token":"..."}\'></script>'}
                  value={settings.analytics.customHeadHtml}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      analytics: { ...settings.analytics, customHeadHtml: e.target.value },
                    })
                  }
                />
              </div>

              <div className="ac-field">
                <label>当前配置将注入前台 HTML 的实时预览</label>
                <pre
                  style={{
                    margin: 0,
                    padding: '10px 12px',
                    border: '1px dashed var(--line-strong)',
                    borderRadius: 'var(--radius-control)',
                    background: 'var(--bg-elevated)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.74rem',
                    lineHeight: 1.55,
                    color: 'var(--muted)',
                    overflowX: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                  }}
                >
                  {buildAnalyticsPreviewHtml(settings.analytics)}
                </pre>
              </div>

              <div className="ac-actions">
                <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                  {busy ? '保存中…' : '保存统计埋点配置'}
                </button>
              </div>
            </section>

            <section className="ac-panel">
              <div className="ac-panel-head" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                  <h2>全球访客观测站（/observatory 3D 地球与地区统计）数据源</h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--muted)' }}>
                    兼容现有静态 <code style={{ fontFamily: 'var(--font-mono)' }}>/stats.json</code> 定时任务，也支持切换为后台直连 Umami API 自动拉取并持久化缓存（Token 使用 AES-256-GCM 加密存库）。
                  </p>
                </div>
                <span className="ac-badge" style={{ flexShrink: 0 }}>
                  {settings.analytics.statsMode === 'umami_api' ? 'LIVE // UMAMI API' : 'STATIC // /STATS.JSON'}
                </span>
              </div>

              <div className="ac-form-grid">
                <div className="ac-field">
                  <label>观测站数据获取模式</label>
                  <SwissSelect
                    ariaLabel="观测站数据获取模式"
                    value={settings.analytics.statsMode}
                    onChange={v =>
                      setSettings({
                        ...settings,
                        analytics: {
                          ...settings.analytics,
                          statsMode: v as AdminSettings['analytics']['statsMode'],
                        },
                      })
                    }
                    options={[
                      { value: 'static_json', label: '静态文件模式（读取 /stats.json · 兼容服务器 cron）' },
                      { value: 'umami_api', label: '后台直连 Umami API（定时拉取并缓存 · 无需服务器 cron）' },
                    ]}
                  />
                </div>

                {settings.analytics.statsMode === 'umami_api' && (
                  <>
                    <div className="ac-field">
                      <label>自动刷新周期（秒，30–3600）</label>
                      <input
                        type="number"
                        min={30}
                        max={3600}
                        className="ac-input"
                        value={settings.analytics.syncIntervalSeconds}
                        onChange={e =>
                          setSettings({
                            ...settings,
                            analytics: {
                              ...settings.analytics,
                              syncIntervalSeconds: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </div>
                    <div className="ac-field">
                      <label>Umami API 根地址（支持内网地址或 Umami Cloud）</label>
                      <input
                        className="ac-input"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}
                        placeholder="http://127.0.0.1:3300 或 https://analytics.example.com 或 https://api.umami.is"
                        value={settings.analytics.umamiApiBase}
                        onChange={e =>
                          setSettings({
                            ...settings,
                            analytics: { ...settings.analytics, umamiApiBase: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="ac-field">
                      <label>
                        Umami API Token {settings.analytics.hasApiToken ? '（已加密保存，留空保持不变）' : '（必填）'}
                      </label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          type="password"
                          className="ac-input"
                          placeholder={settings.analytics.hasApiToken ? '••••••••（留空不修改）' : '输入 Bearer Token 或 Umami Cloud API Key'}
                          value={analyticsApiToken}
                          onChange={e => setAnalyticsApiToken(e.target.value)}
                        />
                        {settings.analytics.hasApiToken && (
                          <button
                            type="button"
                            className="ac-btn ac-btn-danger"
                            disabled={busy}
                            onClick={() => void clearSecret('umamiApiToken')}
                          >
                            清除
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="ac-field">
                      <label>观测站 Website ID（可选，留空默认沿用上方埋点 Website ID）</label>
                      <input
                        className="ac-input"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}
                        placeholder={settings.analytics.websiteId || '留空沿用上方 Website ID'}
                        value={settings.analytics.umamiApiWebsiteId}
                        onChange={e =>
                          setSettings({
                            ...settings,
                            analytics: { ...settings.analytics, umamiApiWebsiteId: e.target.value },
                          })
                        }
                      />
                    </div>
                  </>
                )}
              </div>

              {settings.analytics.statsMode === 'umami_api' && (
                <div
                  style={{
                    display: 'grid',
                    gap: 8,
                    padding: '12px 14px',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--radius-control)',
                    background: 'var(--bg-elevated)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.76rem',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
                    <span>
                      最近同步：
                      <strong>
                        {settings.analytics.status?.lastSyncedAt
                          ? formatAdminTime(settings.analytics.status.lastSyncedAt)
                          : '尚未同步'}
                      </strong>
                    </span>
                    {settings.analytics.status?.cachedSummary && (
                      <>
                        <span>
                          访客：<strong>{settings.analytics.status.cachedSummary.visitors}</strong>
                        </span>
                        <span>
                          浏览：<strong>{settings.analytics.status.cachedSummary.pageviews}</strong>
                        </span>
                        <span>
                          国家/地区：<strong>{settings.analytics.status.cachedSummary.countries}</strong>
                        </span>
                      </>
                    )}
                  </div>
                  {(analyticsTestError || settings.analytics.status?.lastError) && (
                    <div
                      role="alert"
                      style={{
                        color: 'var(--accent)',
                        borderTop: '1px dashed var(--line)',
                        paddingTop: 8,
                        fontFamily: 'var(--font-sans)',
                      }}
                    >
                      上次拉取异常：{analyticsTestError || settings.analytics.status?.lastError}
                    </div>
                  )}
                </div>
              )}

              <div className="ac-actions">
                {settings.analytics.statsMode === 'umami_api' && (
                  <button type="button" className="ac-btn" disabled={busy} onClick={() => void testAnalyticsSync()}>
                    {busy ? '同步中…' : '保存并测试连通 / 立即同步'}
                  </button>
                )}
                <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                  {busy ? '保存中…' : '保存观测站配置'}
                </button>
              </div>
            </section>
          </>
        )}

        {/* SMTP Email & Webhook */}
        {section === 'notify' && (
          <>
            <section className="ac-panel">
          <div className="ac-panel-head">
            <h2>SMTP 邮件通知配置（密码 AES-256-GCM 加密存库）</h2>
            <label className="ac-toggle-row">
              <input
                type="checkbox"
                className="sw-switch"
                checked={settings.smtp.enabled}
                onChange={e => setSettings({ ...settings, smtp: { ...settings.smtp, enabled: e.target.checked } })}
              />
              <span>启用 SMTP 发信</span>
            </label>
          </div>
          <div className="ac-form-grid">
            <div className="ac-field">
              <label>SMTP 服务器 Host</label>
              <input
                className="ac-input"
                placeholder="smtp.resend.com / smtp.gmail.com"
                value={settings.smtp.host}
                onChange={e => setSettings({ ...settings, smtp: { ...settings.smtp, host: e.target.value } })}
              />
            </div>
            <div className="ac-field">
              <label>端口（465 SSL / 587 STARTTLS）</label>
              <input
                type="number"
                className="ac-input"
                value={settings.smtp.port}
                onChange={e => {
                  const nextPort = Number(e.target.value)
                  const autoSecure = nextPort === 465 ? true : nextPort === 587 ? false : settings.smtp.secure
                  setSettings({ ...settings, smtp: { ...settings.smtp, port: nextPort, secure: autoSecure } })
                }}
              />
            </div>
            <div className="ac-field">
              <label>SMTP 用户名（通常为完整邮箱）</label>
              <input
                className="ac-input"
                placeholder="name@gmail.com（Gmail / QQ 等需填完整邮箱）"
                value={settings.smtp.user}
                onChange={e => setSettings({ ...settings, smtp: { ...settings.smtp, user: e.target.value } })}
              />
            </div>
            <div className="ac-field">
              <label>SMTP 密码 / 授权码 {settings.smtp.hasPassword ? '（已加密保存）' : ''}</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="password"
                  className="ac-input"
                  placeholder={settings.smtp.hasPassword ? '留空保持不变' : '输入密码'}
                  value={smtpPassword}
                  onChange={e => setSmtpPassword(e.target.value)}
                />
                {settings.smtp.hasPassword && (
                  <button
                    type="button"
                    className="ac-btn ac-btn-danger"
                    onClick={() => void clearSecret('smtpPassword')}
                  >
                    清除
                  </button>
                )}
              </div>
            </div>
            <div className="ac-field">
              <label>发件人显示名</label>
              <input
                className="ac-input"
                value={settings.smtp.fromName}
                onChange={e => setSettings({ ...settings, smtp: { ...settings.smtp, fromName: e.target.value } })}
              />
            </div>
            <div className="ac-field">
              <label>发件人邮箱</label>
              <input
                type="email"
                className="ac-input"
                value={settings.smtp.fromEmail}
                onChange={e => setSettings({ ...settings, smtp: { ...settings.smtp, fromEmail: e.target.value } })}
              />
            </div>
            <div className="ac-field">
              <label>站长接收提醒邮箱</label>
              <input
                type="email"
                className="ac-input"
                value={settings.smtp.notifyAdminEmail}
                onChange={e =>
                  setSettings({ ...settings, smtp: { ...settings.smtp, notifyAdminEmail: e.target.value } })
                }
              />
            </div>
          </div>

          <div className="ac-toggle-group">
            <label className="ac-toggle-row">
              <input
                type="checkbox"
                checked={settings.smtp.secure}
                onChange={e => setSettings({ ...settings, smtp: { ...settings.smtp, secure: e.target.checked } })}
              />
              <span>使用 SSL/TLS (465)</span>
            </label>
            <label className="ac-toggle-row">
              <input
                type="checkbox"
                checked={settings.smtp.notifyOnComment}
                onChange={e =>
                  setSettings({ ...settings, smtp: { ...settings.smtp, notifyOnComment: e.target.checked } })
                }
              />
              <span>新文章评论通知站长</span>
            </label>
            <label className="ac-toggle-row">
              <input
                type="checkbox"
                checked={settings.smtp.notifyOnGuestbook}
                onChange={e =>
                  setSettings({ ...settings, smtp: { ...settings.smtp, notifyOnGuestbook: e.target.checked } })
                }
              />
              <span>新留言墙通知站长</span>
            </label>
            <label className="ac-toggle-row">
              <input
                type="checkbox"
                checked={settings.smtp.notifyVisitorReply}
                onChange={e =>
                  setSettings({ ...settings, smtp: { ...settings.smtp, notifyVisitorReply: e.target.checked } })
                }
              />
              <span>启用访客订阅的回复邮件提醒</span>
            </label>
          </div>

          {/(?:gmail|googlemail|qq|163|126|outlook|office365|icloud|foxmail)\./i.test(settings.smtp.host) &&
            settings.smtp.user.trim() &&
            !settings.smtp.user.includes('@') && (
              <div className="ac-notice">
                提示：<code>{settings.smtp.host}</code> 的 <strong>SMTP 用户名</strong> 需要填写完整邮箱地址（例如{' '}
                <code>{settings.smtp.fromEmail || 'name@example.com'}</code>），站点名称请填在「发件人显示名」。
              </div>
            )}

          {((settings.smtp.port === 465 && !settings.smtp.secure) ||
            (settings.smtp.port === 587 && settings.smtp.secure)) && (
            <div className="ac-notice">
              提示：端口 <code>{settings.smtp.port}</code> 通常对应{' '}
              {settings.smtp.port === 465 ? '勾选「使用 SSL/TLS (465)」' : '取消勾选「使用 SSL/TLS (465)」（587 使用 STARTTLS）'}。
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, maxWidth: 460 }}>
            <input
              type="email"
              className="ac-input"
              placeholder="测试收件人邮箱…"
              value={testEmailTo}
              onChange={e => setTestEmailTo(e.target.value)}
            />
            <button type="button" className="ac-btn" disabled={busy || !testEmailTo.trim()} onClick={() => void testEmail()}>
              发送测试邮件
            </button>
          </div>

          {smtpTestError && <div className="ac-notice is-error">{smtpTestError}</div>}
        </section>

        {/* Webhook */}
        <section className="ac-panel">
          <div className="ac-panel-head">
            <h2>Webhook 即时通知</h2>
            <label className="ac-toggle-row">
              <input
                type="checkbox"
                className="sw-switch"
                checked={settings.webhook.enabled}
                onChange={e =>
                  setSettings({ ...settings, webhook: { ...settings.webhook, enabled: e.target.checked } })
                }
              />
              <span>启用 Webhook</span>
            </label>
          </div>
          <div className="ac-form-grid">
            <div className="ac-field">
              <label>预设格式</label>
              <SwissSelect
                ariaLabel="Webhook 预设格式"
                value={settings.webhook.preset}
                onChange={v =>
                  setSettings({
                    ...settings,
                    webhook: { ...settings.webhook, preset: v as AdminSettings['webhook']['preset'] },
                  })
                }
                options={[
                  { value: 'generic', label: '通用 JSON Webhook', hint: '附带 X-WWWSS-Signature HMAC-SHA256 签名' },
                  { value: 'telegram', label: 'Telegram Bot', hint: '标准 sendMessage 接口格式' },
                  { value: 'feishu', label: '飞书机器人', hint: 'Feishu Interactive/Text 卡片' },
                  { value: 'wecom', label: '企业微信机器人', hint: 'WeCom Markdown 通知' },
                ]}
              />
            </div>
            <div className="ac-field">
              <label>Webhook URL {settings.webhook.hasUrl ? '（已加密保存）' : ''}</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="url"
                  className="ac-input"
                  placeholder={settings.webhook.hasUrl ? '留空保持不变' : 'https://...'}
                  value={webhookUrl}
                  onChange={e => setWebhookUrl(e.target.value)}
                />
                {settings.webhook.hasUrl && (
                  <button
                    type="button"
                    className="ac-btn ac-btn-danger"
                    onClick={() => void clearSecret('webhookUrl')}
                  >
                    清除
                  </button>
                )}
              </div>
            </div>
            <div className="ac-field">
              <label>签名密钥 Secret {settings.webhook.hasSecret ? '（已设置）' : '（选填）'}</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="password"
                  className="ac-input"
                  value={webhookSecret}
                  onChange={e => setWebhookSecret(e.target.value)}
                />
                {settings.webhook.hasSecret && (
                  <button
                    type="button"
                    className="ac-btn ac-btn-danger"
                    onClick={() => void clearSecret('webhookSecret')}
                  >
                    清除
                  </button>
                )}
              </div>
            </div>
            {settings.webhook.preset === 'telegram' && (
              <div className="ac-field">
                <label>Telegram Chat ID</label>
                <input
                  className="ac-input"
                  value={settings.webhook.telegramChatId}
                  onChange={e =>
                    setSettings({ ...settings, webhook: { ...settings.webhook, telegramChatId: e.target.value } })
                  }
                />
              </div>
            )}
          </div>
          <div className="ac-toggle-group">
            <label className="ac-toggle-row">
              <input
                type="checkbox"
                checked={settings.webhook.notifyOnComment}
                onChange={e =>
                  setSettings({ ...settings, webhook: { ...settings.webhook, notifyOnComment: e.target.checked } })
                }
              />
              <span>新文章评论触发 Webhook</span>
            </label>
            <label className="ac-toggle-row">
              <input
                type="checkbox"
                checked={settings.webhook.notifyOnGuestbook}
                onChange={e =>
                  setSettings({ ...settings, webhook: { ...settings.webhook, notifyOnGuestbook: e.target.checked } })
                }
              />
              <span>新访客留言触发 Webhook</span>
            </label>
          </div>
          <div className="ac-actions">
            <button type="button" className="ac-btn" disabled={busy} onClick={() => void testWebhook()}>
              发送测试 Webhook
            </button>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
              保存 SMTP / Webhook 设置
            </button>
          </div>
        </section>
          </>
        )}
      </form>
    </div>
  )
}
