import { useEffect, useState } from 'react'
import { toast } from '../components/SwissToast'
import { CalendarIcon, CheckIcon, DownloadIcon, InboxIcon, RefreshIcon } from '../components/SwissIcons'
import { SwissSelect } from '../components/SwissSelect'
import { adminApi, formatAdminTime, type AdminSubscriber } from './adminApi'
import { ConfirmDialog } from './AdminModal'

interface WeeklyDigestConfig {
  enabled: boolean
  dayOfWeek: number
  hour: number
  timezone: string
  subjectPrefix: string
  maxPosts: number
  maxThreads: number
  lastSentWeek: string
  lastSentAt: string
  lastSentCount: number
  lastSentSubject: string
}

interface WeeklyDigestCompiled {
  weekKey: string
  periodLabel: string
  subject: string
  totalItems: number
  posts: Array<{ id: string; slug: string; title: string; url: string; readingMinutes: number; viewCount: number }>
  threads: Array<{ id: string; title: string; circleName: string; authorName: string; replyCount: number; featured: boolean; url: string }>
}

interface WeeklyDigestResponse {
  config: WeeklyDigestConfig
  compiled: WeeklyDigestCompiled
  activeSubscribers: number
  smtpEnabled: boolean
}

const WEEKDAY_OPTIONS = [
  { value: '1', label: '每周一' },
  { value: '2', label: '每周二' },
  { value: '3', label: '每周三' },
  { value: '4', label: '每周四' },
  { value: '5', label: '每周五' },
  { value: '6', label: '每周六' },
  { value: '7', label: '每周日' },
]

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({
  value: String(h),
  label: `${String(h).padStart(2, '0')}:00 (UTC+8)`,
}))

export function SubscribersView() {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'unsubscribed'>('all')
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [subscribers, setSubscribers] = useState<AdminSubscriber[]>([])
  const [counts, setCounts] = useState({ active: 0, pending: 0, unsubscribed: 0, total: 0 })
  const [loading, setLoading] = useState(true)
  const [rev, setRev] = useState(0)
  const [deleteTarget, setDeleteTarget] = useState<AdminSubscriber | null>(null)

  // Automated Weekly Digest schedule state
  const [digestData, setDigestData] = useState<WeeklyDigestResponse | null>(null)
  const [digestLoading, setDigestLoading] = useState(true)
  const [digestSaving, setDigestSaving] = useState(false)
  const [digestEnabled, setDigestEnabled] = useState(false)
  const [digestDay, setDigestDay] = useState('1')
  const [digestHour, setDigestHour] = useState('9')
  const [digestPrefix, setDigestPrefix] = useState('山色周刊')
  const [digestMaxPosts, setDigestMaxPosts] = useState('5')
  const [digestMaxThreads, setDigestMaxThreads] = useState('6')
  const [testEmail, setTestEmail] = useState('')
  const [sendingTest, setSendingTest] = useState(false)

  const syncDigestForm = (res: WeeklyDigestResponse) => {
    setDigestData(res)
    setDigestEnabled(res.config.enabled)
    setDigestDay(String(res.config.dayOfWeek))
    setDigestHour(String(res.config.hour))
    setDigestPrefix(res.config.subjectPrefix)
    setDigestMaxPosts(String(res.config.maxPosts))
    setDigestMaxThreads(String(res.config.maxThreads))
  }

  async function loadDigest(silent = false) {
    if (!silent) setDigestLoading(true)
    try {
      const res = await adminApi<WeeklyDigestResponse>('/subscribers/weekly-digest')
      syncDigestForm(res)
    } catch {
      if (!silent) toast.error('无法加载自动周刊配置')
    } finally {
      setDigestLoading(false)
    }
  }

  useEffect(() => {
    void loadDigest(false)
  }, [])

  async function saveDigestConfig(e: React.FormEvent) {
    e.preventDefault()
    setDigestSaving(true)
    try {
      const res = await adminApi<WeeklyDigestResponse>('/subscribers/weekly-digest', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: digestEnabled,
          dayOfWeek: Number(digestDay),
          hour: Number(digestHour),
          subjectPrefix: digestPrefix.trim() || '山色周刊',
          maxPosts: Number(digestMaxPosts) || 5,
          maxThreads: Number(digestMaxThreads) || 6,
        }),
      })
      syncDigestForm(res)
      toast.success(res.config.enabled ? '已保存并启用每周自动周刊推送计划' : '已保存周刊推送配置（当前暂停）')
    } catch {
      toast.error('保存周刊自动推送配置失败')
    } finally {
      setDigestSaving(false)
    }
  }

  async function sendDigestTest(e: React.FormEvent) {
    e.preventDefault()
    const target = testEmail.trim()
    if (!target || !target.includes('@')) {
      toast.error('请输入有效的测试接收邮箱')
      return
    }
    setSendingTest(true)
    try {
      await adminApi('/subscribers/weekly-digest/test', {
        method: 'POST',
        body: JSON.stringify({ email: target }),
      })
      toast.success(`已向 ${target} 发送本周周刊预览测试邮件`)
    } catch {
      toast.error('测试邮件发送失败，请检查系统设置中的 SMTP 发信配置')
    } finally {
      setSendingTest(false)
    }
  }

  useEffect(() => {
    setLoading(true)
    const qs = new URLSearchParams({ status: statusFilter })
    if (query) qs.set('q', query)
    void adminApi<{ subscribers: AdminSubscriber[]; counts: typeof counts }>(`/subscribers?${qs.toString()}`)
      .then(res => {
        setSubscribers(res.subscribers)
        setCounts(res.counts)
      })
      .catch(() => toast.error('无法加载订阅读者列表'))
      .finally(() => setLoading(false))
  }, [statusFilter, query, rev])

  async function patchStatus(item: AdminSubscriber, status: 'active' | 'unsubscribed') {
    try {
      await adminApi(`/subscribers/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setRev(r => r + 1)
      toast.success(`已将 ${item.email} 更新为${status === 'active' ? '活跃订阅' : '已退订'}`)
    } catch {
      toast.error('更新状态失败')
    }
  }

  function exportCsv() {
    const activeRows = subscribers.filter(s => statusFilter !== 'all' || s.status === 'active')
    const rows = [
      ['email', 'name', 'status', 'created_at', 'confirmed_at'],
      ...activeRows.map(s => [
        s.email,
        (s.name || '').replace(/"/g, '""'),
        s.status,
        s.createdAt,
        s.confirmedAt || '',
      ]),
    ]
    const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `wwwss-subscribers-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(`已导出 ${activeRows.length} 条订阅记录 CSV`)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className="ac-panel ac-digest-panel">
        <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <CalendarIcon size={15} />
              <h2>每周自动周刊定时推送</h2>
              <span className={`ac-badge${digestEnabled ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                {digestEnabled ? '自动计划已启用' : '未启用'}
              </span>
              {digestData && !digestData.smtpEnabled && (
                <span className="ac-badge ac-badge-muted">未开启 SMTP 发信</span>
              )}
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
              无需手动群发：系统每周按设定时间自动汇总过去 7 天的新发布长文与社区热议讨论，仅向已确认邮箱的「活跃订阅」读者自动投递并附带一键退订链接（同一周自动去重不重发）。
            </p>
          </div>
          <button
            type="button"
            className="ac-btn"
            disabled={digestLoading}
            onClick={() => void loadDigest(false)}
          >
            <RefreshIcon size={12} /> <span>刷新本周预览</span>
          </button>
        </div>

        <form className="ac-digest-form" onSubmit={e => void saveDigestConfig(e)}>
          <label className="ac-digest-toggle">
            <input
              type="checkbox"
              checked={digestEnabled}
              onChange={e => setDigestEnabled(e.target.checked)}
            />
            <span>启用每周自动编译与定时推送</span>
          </label>

          <div className="ac-digest-grid">
            <div className="ac-digest-field">
              <span className="ac-digest-label">每周发送日</span>
              <SwissSelect
                size="sm"
                value={digestDay}
                onChange={setDigestDay}
                ariaLabel="每周发送日"
                options={WEEKDAY_OPTIONS}
              />
            </div>

            <div className="ac-digest-field">
              <span className="ac-digest-label">推送时段</span>
              <SwissSelect
                size="sm"
                value={digestHour}
                onChange={setDigestHour}
                ariaLabel="推送时段"
                options={HOUR_OPTIONS}
              />
            </div>

            <div className="ac-digest-field">
              <span className="ac-digest-label">周刊标题前缀</span>
              <input
                className="ac-input"
                maxLength={48}
                value={digestPrefix}
                onChange={e => setDigestPrefix(e.target.value)}
                placeholder="山色周刊"
              />
            </div>

            <div className="ac-digest-field">
              <span className="ac-digest-label">收录上限（文章 / 讨论）</span>
              <div className="ac-digest-pair">
                <input
                  type="number"
                  min={1}
                  max={15}
                  className="ac-input"
                  value={digestMaxPosts}
                  onChange={e => setDigestMaxPosts(e.target.value)}
                  aria-label="最多收录文章篇数"
                />
                <span className="ac-digest-sep">/</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  className="ac-input"
                  value={digestMaxThreads}
                  onChange={e => setDigestMaxThreads(e.target.value)}
                  aria-label="最多收录论坛讨论条数"
                />
              </div>
            </div>
          </div>

          <div className="ac-digest-actions-row">
            <button type="submit" className="ac-btn ac-btn-primary" disabled={digestSaving}>
              <CheckIcon size={12} /> <span>{digestSaving ? '保存中…' : '保存自动推送计划'}</span>
            </button>
            {digestData?.config.lastSentAt ? (
              <span className="ac-digest-meta">
                上次自动投递：{digestData.config.lastSentWeek} · {formatAdminTime(digestData.config.lastSentAt)} · 共{' '}
                {digestData.config.lastSentCount} 位读者
              </span>
            ) : (
              <span className="ac-digest-meta">
                当前活跃订阅读者 {digestData?.activeSubscribers ?? counts.active} 位 · 尚未执行过自动周刊投递
              </span>
            )}
          </div>
        </form>

        {digestData && (
          <div className="ac-digest-preview">
            <div className="ac-digest-preview-head">
              <div>
                <strong>本周自动汇总实时预览 · {digestData.compiled.weekKey}</strong>
                <span className="ac-digest-meta">
                  统计窗口：{digestData.compiled.periodLabel} · 已收录 {digestData.compiled.posts.length} 篇长文 +{' '}
                  {digestData.compiled.threads.length} 条公开讨论
                </span>
              </div>
              <form className="ac-digest-test-form" onSubmit={e => void sendDigestTest(e)}>
                <input
                  type="email"
                  className="ac-input"
                  placeholder="输入测试邮箱发送预览…"
                  value={testEmail}
                  onChange={e => setTestEmail(e.target.value)}
                />
                <button type="submit" className="ac-btn" disabled={sendingTest || digestData.compiled.totalItems === 0}>
                  <InboxIcon size={12} /> <span>{sendingTest ? '发送中…' : '发测试预览'}</span>
                </button>
              </form>
            </div>

            {digestData.compiled.totalItems === 0 ? (
              <p className="ac-digest-empty">最近 7 天暂无新公开文章或论坛主题，若当前到点将自动跳过空刊。</p>
            ) : (
              <div className="ac-digest-preview-cols">
                <div className="ac-digest-preview-col">
                  <h4>长文精选 ({digestData.compiled.posts.length})</h4>
                  {digestData.compiled.posts.length === 0 ? (
                    <p className="ac-digest-empty">近 7 天暂无新发长文</p>
                  ) : (
                    <ul>
                      {digestData.compiled.posts.map(p => (
                        <li key={p.id}>
                          <a href={p.url} target="_blank" rel="noreferrer">
                            {p.title}
                          </a>
                          <span>{p.readingMinutes} 分钟 · {p.viewCount} 阅</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="ac-digest-preview-col">
                  <h4>论坛热议 ({digestData.compiled.threads.length})</h4>
                  {digestData.compiled.threads.length === 0 ? (
                    <p className="ac-digest-empty">近 7 天暂无公开讨论</p>
                  ) : (
                    <ul>
                      {digestData.compiled.threads.map(t => (
                        <li key={t.id}>
                          <a href={t.url} target="_blank" rel="noreferrer">
                            {t.featured ? '[精选] ' : ''}
                            {t.title}
                          </a>
                          <span>{t.circleName} · {t.replyCount} 回复</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="ac-panel">
        <div className="ac-panel-head">
          <div>
            <h2>读者邮件订阅通讯 (Newsletter Double Opt-in)</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
              访客提交邮箱后需点击邮件确认链接才转为「活跃订阅」，确认后可自动接收上方定时周刊及单篇新文推送。
            </p>
          </div>
          <button
            type="button"
            className="ac-btn"
            disabled={subscribers.length === 0}
            onClick={exportCsv}
          >
            <DownloadIcon size={12} /> <span>导出 CSV</span>
          </button>
        </div>

        <div className="ac-toolbar">
          <div className="ac-tabs">
            {(
              [
                ['all', `全部 ${counts.total}`],
                ['active', `活跃订阅 ${counts.active}`],
                ['pending', `待邮件确认 ${counts.pending}`],
                ['unsubscribed', `已退订 ${counts.unsubscribed}`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`ac-tab${statusFilter === k ? ' is-active' : ''}`}
                onClick={() => setStatusFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <form
            onSubmit={e => {
              e.preventDefault()
              setQuery(searchInput.trim())
            }}
            style={{ display: 'flex', gap: 6 }}
          >
            <input
              className="ac-input"
              placeholder="搜索订阅邮箱…"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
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
                <th>订阅邮箱</th>
                <th>状态</th>
                <th>发起时间</th>
                <th>确认 / 退订时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {!loading && subscribers.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--muted)' }}>
                    暂无订阅读者记录。
                  </td>
                </tr>
              )}
              {subscribers.map(sub => (
                <tr key={sub.id}>
                  <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{sub.email}</td>
                  <td>
                    <span
                      className={`ac-badge${
                        sub.status === 'active'
                          ? ' ac-badge-accent'
                          : ' ac-badge-muted'
                      }`}
                    >
                      {sub.status === 'active' ? '活跃订阅' : sub.status === 'pending' ? '待确认' : '已退订'}
                    </span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                    {formatAdminTime(sub.createdAt)}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                    {formatAdminTime(sub.unsubscribedAt || sub.confirmedAt)}
                  </td>
                  <td>
                    <div className="ac-actions">
                      {sub.status !== 'active' ? (
                        <button
                          type="button"
                          className="ac-btn"
                          onClick={() => void patchStatus(sub, 'active')}
                        >
                          设为活跃
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="ac-btn"
                          onClick={() => void patchStatus(sub, 'unsubscribed')}
                        >
                          设为退订
                        </button>
                      )}
                      <button
                        type="button"
                        className="ac-btn ac-btn-danger"
                        onClick={() => setDeleteTarget(sub)}
                      >
                        移除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="移除订阅读者"
        message={`确认从订阅名录中永久移除 ${deleteTarget?.email} 吗？`}
        confirmLabel="确认移除"
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return
          await adminApi(`/subscribers/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' })
          setDeleteTarget(null)
          setRev(r => r + 1)
          toast.success('已移除该订阅读者')
        }}
      />
    </div>
  )
}
