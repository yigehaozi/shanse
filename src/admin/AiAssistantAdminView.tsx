import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { AiAssistantAvatar, AiAssistantIcon, CheckIcon, RefreshIcon } from '../components/SwissIcons'
import { RoleBadge } from '../components/RoleBadge'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import {
  adminApi,
  formatAdminTime,
  type AdminAiConfig,
  type AdminAiConfigResponse,
  type AdminAiInvocationItem,
  type AdminAiInvocationsResponse,
  type AdminAiModelOption,
  type AdminAiModelsResult,
  type AdminAiTestResult,
  type AiProviderKind,
} from './adminApi'
import { AdminSubTabs } from './AdminSubTabs'
import { useAdminI18n } from './adminI18n'

export type AiAssistantSubTab = 'config' | 'logs'

interface AiPreset {
  id: string
  labelZh: string
  labelEn: string
  provider: AiProviderKind
  baseUrl: string
  model: string
}

const AI_PRESETS: AiPreset[] = [
  {
    id: 'zhipu-coding',
    labelZh: '智谱 Coding Plan',
    labelEn: 'Zhipu Coding Plan',
    provider: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4',
    model: 'glm-5.3-flash',
  },
  {
    id: 'openai',
    labelZh: 'OpenAI 官方',
    labelEn: 'OpenAI',
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    id: 'anthropic',
    labelZh: 'Anthropic Claude',
    labelEn: 'Anthropic Claude',
    provider: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-3-5-sonnet-latest',
  },
  {
    id: 'gemini',
    labelZh: 'Google Gemini',
    labelEn: 'Google Gemini',
    provider: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-2.5-flash',
  },
]

const PROVIDER_OPTIONS_ZH: Array<{ value: AiProviderKind; label: string }> = [
  { value: 'openai', label: 'OpenAI 兼容协议（通用标准 / 各类兼容网关）' },
  { value: 'anthropic', label: 'Anthropic Messages（Claude / 兼容端点）' },
  { value: 'gemini', label: 'Google Gemini（generateContent）' },
]

const PROVIDER_OPTIONS_EN: Array<{ value: AiProviderKind; label: string }> = [
  { value: 'openai', label: 'OpenAI Compatible (Standard / Custom Gateways)' },
  { value: 'anthropic', label: 'Anthropic Messages (Claude / Compatible)' },
  { value: 'gemini', label: 'Google Gemini (generateContent)' },
]

function formatSceneLabel(scene: string, isZh: boolean): string {
  switch (scene) {
    case 'circle_thread':
      return isZh ? '论坛主贴' : 'Forum Topic'
    case 'circle_reply':
      return isZh ? '论坛回复' : 'Forum Reply'
    case 'post_comment':
      return isZh ? '文章评论' : 'Article Comment'
    case 'guestbook':
      return isZh ? '访客留言' : 'Guestbook'
    default:
      return scene
  }
}

function formatStatusLabel(status: string, isZh: boolean): string {
  switch (status) {
    case 'completed':
      return isZh ? '已完成' : 'Completed'
    case 'generating':
      return isZh ? '生成中' : 'Generating'
    case 'pending':
      return isZh ? '排队中' : 'Queued'
    case 'failed':
      return isZh ? '失败' : 'Failed'
    case 'cancelled':
      return isZh ? '已取消' : 'Cancelled'
    default:
      return status
  }
}

function getStatusBadgeClass(status: string): string {
  if (status === 'completed') return 'ac-badge ac-badge-green'
  if (status === 'failed') return 'ac-badge ac-badge-danger'
  if (status === 'generating' || status === 'pending') return 'ac-badge ac-badge-accent'
  return 'ac-badge ac-badge-muted'
}

export function AiAssistantAdminView({
  activeSubTab = 'config',
  onSubTabChange,
}: {
  activeSubTab?: AiAssistantSubTab
  onSubTabChange?: (next: AiAssistantSubTab) => void
}) {
  const { language, s } = useAdminI18n()
  const isZh = language === 'zh' || language === 'zh-TW'

  const [subTab, setSubTab] = useState<AiAssistantSubTab>(activeSubTab)
  useEffect(() => {
    setSubTab(activeSubTab)
  }, [activeSubTab])

  function switchSubTab(next: AiAssistantSubTab) {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  // ── Config state ──
  const [config, setConfig] = useState<AdminAiConfig | null>(null)
  const [defaults, setDefaults] = useState<AdminAiConfigResponse['defaults'] | null>(null)
  const [loadingConfig, setLoadingConfig] = useState(true)
  const [configError, setConfigError] = useState(false)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<AdminAiTestResult | null>(null)
  const [fetchingModels, setFetchingModels] = useState(false)
  const [discoveredModels, setDiscoveredModels] = useState<AdminAiModelOption[]>([])

  // ── Logs state ──
  const [logsData, setLogsData] = useState<AdminAiInvocationsResponse | null>(null)
  const [logItems, setLogItems] = useState<AdminAiInvocationItem[]>([])
  const [loadingLogs, setLoadingLogs] = useState(false)
  const [logsError, setLogsError] = useState(false)
  const [sceneFilter, setSceneFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const loadConfig = useCallback(async () => {
    setLoadingConfig(true)
    setConfigError(false)
    try {
      const res = await adminApi<AdminAiConfigResponse>('/ai/config')
      setConfig(res.config)
      setDefaults(res.defaults)
    } catch {
      setConfigError(true)
      toast.error(isZh ? '加载 AI 助手配置失败' : 'Failed to load AI assistant config')
    } finally {
      setLoadingConfig(false)
    }
  }, [isZh])

  const loadLogs = useCallback(
    async (offset = 0, append = false) => {
      setLoadingLogs(true)
      setLogsError(false)
      try {
        const qs = new URLSearchParams({ limit: '25', offset: String(offset) })
        if (sceneFilter !== 'all') qs.set('scene', sceneFilter)
        if (statusFilter !== 'all') qs.set('status', statusFilter)
        const res = await adminApi<AdminAiInvocationsResponse>(`/ai/invocations?${qs.toString()}`)
        setLogsData(res)
        setLogItems((prev) => (append ? [...prev, ...res.items] : res.items))
      } catch {
        setLogsError(true)
        toast.error(isZh ? '加载 AI 调用日志失败' : 'Failed to load AI invocation logs')
      } finally {
        setLoadingLogs(false)
      }
    },
    [sceneFilter, statusFilter, isZh],
  )

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  useEffect(() => {
    if (subTab === 'logs') {
      void loadLogs(0, false)
    }
  }, [subTab, loadLogs])

  function applyPreset(preset: AiPreset) {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            provider: preset.provider,
            baseUrl: preset.baseUrl,
            model: preset.model,
          }
        : prev,
    )
    setTestResult(null)
    setDiscoveredModels([])
    toast.info(
      isZh
        ? `已填入「${preset.labelZh}」协议模板，可自由修改地址与模型`
        : `Loaded ${preset.labelEn} template. Feel free to customize URL or model.`,
    )
  }

  async function fetchProviderModels() {
    if (!config) return
    if (!apiKeyInput.trim() && !config.hasApiKey) {
      toast.warning(isZh ? '请先输入或保存 API 密钥后再拉取模型' : 'Enter or save an API key first')
      return
    }
    setFetchingModels(true)
    try {
      const res = await adminApi<AdminAiModelsResult>('/ai/models', {
        method: 'POST',
        body: JSON.stringify({
          provider: config.provider,
          baseUrl: config.baseUrl.trim(),
          ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
        }),
      })
      if (res.ok && res.models.length > 0) {
        setDiscoveredModels(res.models)
        toast.success(
          isZh
            ? `已从当前接口拉取 ${res.models.length} 个可用模型`
            : `Fetched ${res.models.length} models from endpoint`,
        )
      } else if (res.ok) {
        setDiscoveredModels([])
        toast.info(
          isZh
            ? '当前接口返回空模型列表，可直接手动输入 Model ID'
            : 'Endpoint returned no models; enter Model ID manually',
        )
      } else {
        toast.warning(
          isZh
            ? `当前端点未返回模型列表（${res.error || res.errorCode || '不支持 /models'}），请直接手动填写 Model ID`
            : `Endpoint did not return models (${res.error || res.errorCode}); enter Model ID manually`,
          4600,
        )
      }
    } catch (err) {
      const detail = err instanceof ApiError ? err.detail || err.code : 'fetch_failed'
      toast.error(isZh ? `拉取模型失败：${detail}` : `Failed to fetch models: ${detail}`)
    } finally {
      setFetchingModels(false)
    }
  }

  function handleProviderChange(nextProvider: string) {
    const prov = (nextProvider as AiProviderKind) || 'openai'
    setConfig((prev) => {
      if (!prev) return prev
      const oldDefaultUrl = defaults?.providerUrls?.[prev.provider] || ''
      const oldDefaultModel = defaults?.providerModels?.[prev.provider] || ''
      const nextUrl =
        !prev.baseUrl.trim() || prev.baseUrl.trim() === oldDefaultUrl
          ? defaults?.providerUrls?.[prov] || prev.baseUrl
          : prev.baseUrl
      const nextModel =
        !prev.model.trim() || prev.model.trim() === oldDefaultModel
          ? defaults?.providerModels?.[prov] || prev.model
          : prev.model
      return {
        ...prev,
        provider: prov,
        baseUrl: nextUrl,
        model: nextModel,
      }
    })
    setTestResult(null)
    setDiscoveredModels([])
  }

  async function saveConfig(e: FormEvent) {
    e.preventDefault()
    if (!config) return
    if (!config.baseUrl.trim()) {
      toast.warning(isZh ? '请填写 API Base URL' : 'Please enter an API Base URL')
      return
    }
    if (!config.model.trim()) {
      toast.warning(isZh ? '请填写模型名称' : 'Please enter a model name')
      return
    }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        enabled: config.enabled,
        provider: config.provider,
        baseUrl: config.baseUrl.trim(),
        model: config.model.trim(),
        displayName: config.displayName.trim(),
        bio: config.bio.trim(),
        systemPrompt: config.systemPrompt.trim(),
        temperature: Number(config.temperature),
        maxTokens: Math.round(Number(config.maxTokens)),
        timeoutSec: Math.round(Number(config.timeoutSec)),
        maxContextChars: Math.round(Number(config.maxContextChars)),
        maxHistoryTurns: Math.round(Number(config.maxHistoryTurns)),
        showModelBadge: config.showModelBadge,
        scenes: config.scenes,
        access: {
          minLevel: Math.round(Number(config.access.minLevel)),
          staffExempt: config.access.staffExempt,
          cooldownSeconds: Math.round(Number(config.access.cooldownSeconds)),
          dailyUserLimit: Math.round(Number(config.access.dailyUserLimit)),
          dailyGlobalLimit: Math.round(Number(config.access.dailyGlobalLimit)),
          coinCost: Math.round(Number(config.access.coinCost)),
        },
      }
      if (apiKeyInput.trim()) {
        payload.apiKey = apiKeyInput.trim()
      }
      const res = await adminApi<{ config: AdminAiConfig }>('/ai/config', {
        method: 'PUT',
        body: JSON.stringify(payload),
      })
      setConfig(res.config)
      setApiKeyInput('')
      toast.success(isZh ? 'AI 助手配置与密钥已加密保存生效' : 'AI assistant config saved')
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'save_failed'
      toast.error(isZh ? `保存失败：${code}` : `Save failed: ${code}`)
    } finally {
      setSaving(false)
    }
  }

  async function clearApiKey() {
    if (!config?.hasApiKey) return
    setSaving(true)
    try {
      const res = await adminApi<{ config: AdminAiConfig }>('/ai/config', {
        method: 'PUT',
        body: JSON.stringify({ clearApiKey: true }),
      })
      setConfig(res.config)
      setApiKeyInput('')
      setTestResult(null)
      toast.info(isZh ? '已清除加密存储的 API 密钥' : 'Stored API key cleared')
    } catch {
      toast.error(isZh ? '清除 API 密钥失败' : 'Failed to clear API key')
    } finally {
      setSaving(false)
    }
  }

  async function runConnectionTest() {
    if (!config) return
    if (!apiKeyInput.trim() && !config.hasApiKey) {
      toast.warning(isZh ? '请先输入 API 密钥再测试连通性' : 'Enter an API key before testing')
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const res = await adminApi<AdminAiTestResult>('/ai/test', {
        method: 'POST',
        body: JSON.stringify({
          provider: config.provider,
          baseUrl: config.baseUrl.trim(),
          model: config.model.trim(),
          timeoutSec: Number(config.timeoutSec) || 30,
          ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
        }),
      })
      setTestResult(res)
      if (res.ok) {
        toast.success(
          isZh
            ? `连通成功 · ${res.model}（${res.latencyMs ?? 0} ms）`
            : `Connected · ${res.model} (${res.latencyMs ?? 0} ms)`,
        )
      } else {
        toast.error(
          isZh
            ? `连通失败：${res.error || res.errorCode || '请检查配置'}`
            : `Connection failed: ${res.error || res.errorCode || 'check config'}`,
          5200,
        )
      }
    } catch (err) {
      const detail = err instanceof ApiError ? err.detail || err.code : 'test_failed'
      setTestResult({
        ok: false,
        provider: config.provider,
        model: config.model,
        errorCode: detail,
        error: detail,
      })
      toast.error(isZh ? `连通测试失败：${detail}` : `Connection test failed: ${detail}`, 5200)
    } finally {
      setTesting(false)
    }
  }

  const subTabsBar = (
    <AdminSubTabs
      ariaLabel={s.tabs.aiAssistant}
      active={subTab}
      onChange={switchSubTab}
      items={[
        { id: 'config', label: isZh ? '模型与策略配置' : 'Model & Policy' },
        { id: 'logs', label: isZh ? '调用日志与用量' : 'Usage & Logs' },
      ]}
    />
  )

  if (subTab === 'logs') {
    const sum = logsData?.summary
    return (
      <div className="ac-ai-stack">
        {subTabsBar}

        {sum && (
          <div className="ac-kpi-grid">
            <div className="ac-kpi-card">
              <span className="ac-kpi-label">{isZh ? '今日调用次数' : 'Calls Today'}</span>
              <strong className="ac-kpi-val">{sum.todayTotal}</strong>
              <span className="ac-kpi-sub">
                {isZh
                  ? `成功 ${sum.todayCompleted} · 失败 ${sum.todayFailed}`
                  : `${sum.todayCompleted} ok · ${sum.todayFailed} failed`}
              </span>
            </div>
            <div className="ac-kpi-card">
              <span className="ac-kpi-label">{isZh ? '近 7 日成功率' : '7d Success Rate'}</span>
              <strong className="ac-kpi-val">{sum.weekSuccessRate}%</strong>
              <span className="ac-kpi-sub">
                {isZh
                  ? `共 ${sum.weekTotal} 次 · 均耗 ${sum.weekAvgLatencyMs} ms`
                  : `${sum.weekTotal} calls · avg ${sum.weekAvgLatencyMs} ms`}
              </span>
            </div>
            <div className="ac-kpi-card">
              <span className="ac-kpi-label">{isZh ? '近 7 日 Token' : '7d Tokens'}</span>
              <strong className="ac-kpi-val">{sum.weekTokens.toLocaleString()}</strong>
              <span className="ac-kpi-sub">
                {isZh
                  ? `累计 ${sum.allTimeTotal} 次 / ${sum.allTimeTokens.toLocaleString()} tok`
                  : `All-time ${sum.allTimeTotal} / ${sum.allTimeTokens.toLocaleString()}`}
              </span>
            </div>
            <div className="ac-kpi-card">
              <span className="ac-kpi-label">{isZh ? '近 7 日净收山石' : '7d Net Shanshi'}</span>
              <strong className="ac-kpi-val">{sum.weekNetCoins} SS</strong>
              <span className="ac-kpi-sub">
                {isZh ? `失败自动退还 ${sum.weekRefundedCoins} SS` : `Refunded ${sum.weekRefundedCoins} SS`}
              </span>
            </div>
          </div>
        )}

        <section className="ac-panel">
          <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="ac-ai-head-title">
              <AiAssistantIcon size={15} />
              <h2>{isZh ? '@ai 调用审计日志' : '@ai Invocation Logs'}</h2>
              {logsData && (
                <span className="ac-badge ac-badge-muted">
                  {isZh ? `共 ${logsData.total} 条` : `${logsData.total} total`}
                </span>
              )}
            </div>
            <button type="button" className="ac-btn" onClick={() => void loadLogs(0, false)} disabled={loadingLogs}>
              <RefreshIcon size={12} />
              <span>{s.common.refresh}</span>
            </button>
          </div>

          <div className="ac-toolbar ac-toolbar-start" style={{ marginBottom: 14 }}>
            <SwissSelect
              size="sm"
              className="ac-ai-filter-select"
              value={sceneFilter}
              onChange={setSceneFilter}
              ariaLabel={isZh ? '触发场景' : 'Scene'}
              options={[
                { value: 'all', label: isZh ? '全部场景' : 'All Scenes' },
                { value: 'circle_thread', label: isZh ? '论坛主贴' : 'Forum Topic' },
                { value: 'circle_reply', label: isZh ? '论坛回复' : 'Forum Reply' },
                { value: 'post_comment', label: isZh ? '文章评论' : 'Article Comment' },
                { value: 'guestbook', label: isZh ? '访客留言' : 'Guestbook' },
              ]}
            />
            <SwissSelect
              size="sm"
              className="ac-ai-filter-select"
              value={statusFilter}
              onChange={setStatusFilter}
              ariaLabel={isZh ? '执行状态' : 'Status'}
              options={[
                { value: 'all', label: isZh ? '全部状态' : 'All Statuses' },
                { value: 'completed', label: isZh ? '已完成' : 'Completed' },
                { value: 'generating', label: isZh ? '生成中' : 'Generating' },
                { value: 'pending', label: isZh ? '排队中' : 'Queued' },
                { value: 'failed', label: isZh ? '失败' : 'Failed' },
              ]}
            />
          </div>

          {logsError && !logItems.length ? (
            <div className="ac-ai-empty-state">
              <p>{isZh ? '加载调用日志失败，请重试。' : 'Failed to load invocation logs.'}</p>
              <button type="button" className="ac-btn ac-btn-primary" onClick={() => void loadLogs(0, false)}>
                {s.common.retry}
              </button>
            </div>
          ) : (
            <div className="ac-table-wrap">
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>{isZh ? '时间' : 'Time'}</th>
                    <th>{isZh ? '触发成员' : 'Member'}</th>
                    <th>{isZh ? '场景 / 来源' : 'Scene'}</th>
                    <th>{isZh ? '模型 / 状态' : 'Model & Status'}</th>
                    <th>{isZh ? '提问摘要' : 'Prompt Excerpt'}</th>
                    <th>{isZh ? 'Token / 延迟' : 'Tokens / Latency'}</th>
                    <th>{isZh ? '山石' : 'Shanshi'}</th>
                  </tr>
                </thead>
                <tbody>
                  {logItems.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ color: 'var(--muted)' }}>
                        {loadingLogs
                          ? s.common.loading
                          : isZh
                            ? '当前条件下暂无 @ai 调用记录。'
                            : 'No @ai invocation records yet.'}
                      </td>
                    </tr>
                  )}
                  {logItems.map((item) => {
                    const totalTokens = item.promptTokens + item.completionTokens
                    return (
                      <tr key={item.id}>
                        <td className="ac-mono" style={{ whiteSpace: 'nowrap' }}>
                          {formatAdminTime(item.createdAt)}
                        </td>
                        <td>
                          {item.triggerUser ? (
                            <div className="ac-ai-cell-stack">
                              <strong>{item.triggerUser.displayName}</strong>
                              <span className="ac-mono ac-ai-sub-muted">
                                @{item.triggerUser.username}
                                {item.triggerUser.uid ? ` · #${item.triggerUser.uid}` : ''}
                              </span>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <div className="ac-ai-cell-stack">
                            <span className="ac-badge ac-badge-muted">{formatSceneLabel(item.scene, isZh)}</span>
                            <a
                              href={item.linkUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="ac-ai-link"
                            >
                              {isZh ? '查看原处' : 'Open'}
                            </a>
                          </div>
                        </td>
                        <td>
                          <div className="ac-ai-cell-stack">
                            <span className={getStatusBadgeClass(item.status)}>
                              {formatStatusLabel(item.status, isZh)}
                            </span>
                            <span className="ac-mono ac-ai-sub-muted">{item.model || item.provider}</span>
                            {item.errorCode && (
                              <span className="ac-mono ac-ai-err-code" title={item.errorMessage || item.errorCode}>
                                {item.errorCode}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="ac-ai-excerpt-cell">
                          <span>{item.promptExcerpt || '—'}</span>
                        </td>
                        <td className="ac-mono" style={{ whiteSpace: 'nowrap' }}>
                          <div className="ac-ai-cell-stack">
                            <span>{totalTokens > 0 ? `${totalTokens} tok` : '—'}</span>
                            <span className="ac-ai-sub-muted">
                              {item.latencyMs > 0 ? `${item.latencyMs} ms` : '—'}
                            </span>
                          </div>
                        </td>
                        <td className="ac-mono" style={{ whiteSpace: 'nowrap' }}>
                          {item.coinCost > 0 ? (
                            <span className={item.coinRefunded ? 'ac-ai-sub-muted' : ''}>
                              {item.coinRefunded
                                ? isZh
                                  ? `${item.coinCost} SS（已退）`
                                  : `${item.coinCost} SS (refunded)`
                                : `-${item.coinCost} SS`}
                            </span>
                          ) : (
                            <span className="ac-ai-sub-muted">{isZh ? '免费' : 'Free'}</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {logsData?.hasMore && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
              <button
                type="button"
                className="ac-btn"
                disabled={loadingLogs}
                onClick={() => void loadLogs(logItems.length, true)}
              >
                {loadingLogs ? s.common.loading : s.common.loadMore}
              </button>
            </div>
          )}
        </section>
      </div>
    )
  }

  // ── Config sub-tab ──
  if (loadingConfig && !config) {
    return (
      <div className="ac-ai-stack">
        {subTabsBar}
        <section className="ac-panel">
          <p style={{ margin: 0, color: 'var(--muted)' }}>{s.common.loading}</p>
        </section>
      </div>
    )
  }

  if (configError || !config) {
    return (
      <div className="ac-ai-stack">
        {subTabsBar}
        <section className="ac-panel ac-ai-empty-state">
          <p>{isZh ? '无法读取 AI 助手配置，请稍后重试。' : 'Failed to load AI configuration.'}</p>
          <button type="button" className="ac-btn ac-btn-primary" onClick={() => void loadConfig()}>
            {s.common.retry}
          </button>
        </section>
      </div>
    )
  }

  return (
    <form className="ac-ai-stack" onSubmit={(e) => void saveConfig(e)}>
      {subTabsBar}

      {/* Panel 1: Master Switch & Scene Controls */}
      <section className="ac-panel">
        <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="ac-ai-head-title">
            <AiAssistantIcon size={15} />
            <h2>{isZh ? '总开关与生效场景' : 'Master Switch & Scenes'}</h2>
            <span className={`ac-badge ${config.enabled ? 'ac-badge-green' : 'ac-badge-muted'}`}>
              {config.enabled ? (isZh ? '已启用' : 'Enabled') : isZh ? '已停用' : 'Disabled'}
            </span>
            <span className={`ac-badge ac-ai-key-badge ${config.hasApiKey ? 'ac-badge-accent' : 'ac-badge-muted'}`}>
              {config.hasApiKey
                ? `${isZh ? '已存密钥' : 'Key'} ${config.apiKeyPreview}`
                : isZh
                  ? '未配置密钥'
                  : 'No API Key'}
            </span>
          </div>
          <div className="ac-actions">
            <button
              type="button"
              className="ac-btn"
              disabled={testing || saving}
              onClick={() => void runConnectionTest()}
            >
              {testing ? (isZh ? '测试中…' : 'Testing…') : isZh ? '测试连通性' : 'Test Connection'}
            </button>
            <button type="submit" className="ac-btn ac-btn-primary" disabled={saving}>
              <CheckIcon size={12} />
              <span>{saving ? s.common.saving : s.common.save}</span>
            </button>
          </div>
        </div>

        <div className="ac-toggle-group">
          <label className="ac-toggle-row">
            <input
              type="checkbox"
              className="sw-switch"
              checked={config.enabled}
              onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
            />
            <span>
              <strong>{isZh ? '启用全站 @ai 社区智能助手' : 'Enable Global @ai Community Assistant'}</strong>
              <small>
                {isZh
                  ? '开启后，登录成员在已开启场景的发布/回复中提及 @ai 即可触发异步回答与多轮追问。'
                  : 'When enabled, signed-in members can mention @ai in enabled scenes for async multi-turn replies.'}
              </small>
            </span>
          </label>

          <label className="ac-toggle-row">
            <input
              type="checkbox"
              className="sw-switch"
              checked={config.scenes.circles}
              onChange={(e) =>
                setConfig({ ...config, scenes: { ...config.scenes, circles: e.target.checked } })
              }
            />
            <span>
              <strong>{isZh ? '论坛主题与楼中楼回复' : 'Forum Topics & Nested Replies'}</strong>
              <small>
                {isZh
                  ? '支持发帖与回帖中 @ai，回复 AI 楼层时支持结合同楼历史多轮追问（自动排除付费隐藏内容）。'
                  : 'Supports @ai in threads and nested replies with multi-turn context (paid locked content is always excluded).'}
              </small>
            </span>
          </label>

          <label className="ac-toggle-row">
            <input
              type="checkbox"
              className="sw-switch"
              checked={config.scenes.comments}
              onChange={(e) =>
                setConfig({ ...config, scenes: { ...config.scenes, comments: e.target.checked } })
              }
            />
            <span>
              <strong>{isZh ? '文章评论区问答' : 'Article Comments Q&A'}</strong>
              <small>
                {isZh
                  ? '自动携带当前文章摘要与评论上下文回答读者提问；若开启先审后发，审核通过后自动补触发。'
                  : 'Answers reader questions with current article excerpt & comment thread context.'}
              </small>
            </span>
          </label>

          <label className="ac-toggle-row">
            <input
              type="checkbox"
              className="sw-switch"
              checked={config.scenes.guestbook}
              onChange={(e) =>
                setConfig({ ...config, scenes: { ...config.scenes, guestbook: e.target.checked } })
              }
            />
            <span>
              <strong>{isZh ? '访客留言墙附评' : 'Guestbook Attached AI Reply'}</strong>
              <small>
                {isZh
                  ? '在提及 @ai 的留言卡片内嵌生成一条简短友好的助手回应，不打乱瀑布流排序。'
                  : 'Attaches a concise AI reply inside the guestbook entry card when @ai is mentioned.'}
              </small>
            </span>
          </label>

          <label className="ac-toggle-row">
            <input
              type="checkbox"
              className="sw-switch"
              checked={config.showModelBadge}
              onChange={(e) => setConfig({ ...config, showModelBadge: e.target.checked })}
            />
            <span>
              <strong>{isZh ? '在前台 AI 回复旁展示模型标识' : 'Show Model Badge Next to AI Replies'}</strong>
              <small>
                {isZh
                  ? '展示上游接口实际返回的模型名微章，换模型后自动更新，无需手动修改。'
                  : 'Displays the live model name returned by the upstream API next to each AI reply.'}
              </small>
            </span>
          </label>
        </div>
      </section>

      {/* Panel 2: Provider Protocol & Model Parameters */}
      <section className="ac-panel">
        <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <h2>{isZh ? '大模型协议与接口配置' : 'Model Provider & Endpoint'}</h2>
          <div className="ac-ai-presets" role="group" aria-label={isZh ? '快捷协议预设' : 'Provider Presets'}>
            {AI_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="ac-btn ac-ai-preset-btn"
                onClick={() => applyPreset(preset)}
              >
                {isZh ? preset.labelZh : preset.labelEn}
              </button>
            ))}
          </div>
        </div>

        <div className="ac-form-grid is-top-aligned">
          <div className="ac-field">
            <label>{isZh ? '接口协议类型' : 'Protocol'}</label>
            <SwissSelect
              value={config.provider}
              onChange={handleProviderChange}
              ariaLabel={isZh ? '接口协议类型' : 'Protocol'}
              options={isZh ? PROVIDER_OPTIONS_ZH : PROVIDER_OPTIONS_EN}
            />
            <span className="ac-field-hint">
              {isZh
                ? '支持 OpenAI 兼容、Anthropic Messages 与 Google Gemini 三大主流协议自由切换。'
                : 'Supports OpenAI-compatible, Anthropic Messages, and Google Gemini APIs.'}
            </span>
          </div>

          <div className="ac-field">
            <label htmlFor="ac-ai-model">{isZh ? '模型名称（Model ID）' : 'Model ID'}</label>
            <div className="ac-ai-model-row">
              <input
                id="ac-ai-model"
                list="ac-ai-models-datalist"
                className="ac-input ac-mono"
                value={config.model}
                onChange={(e) => setConfig({ ...config, model: e.target.value })}
                placeholder="gpt-4o-mini / claude-sonnet-4 / gemini-2.5-flash"
                required
              />
              <button
                type="button"
                className="ac-btn"
                disabled={fetchingModels || (!apiKeyInput.trim() && !config.hasApiKey)}
                onClick={() => void fetchProviderModels()}
              >
                <RefreshIcon size={13} />
                <span>
                  {fetchingModels
                    ? isZh
                      ? '拉取中…'
                      : 'Fetching…'
                    : isZh
                      ? '拉取模型'
                      : 'Fetch Models'}
                </span>
              </button>
            </div>
            {discoveredModels.length > 0 && (
              <datalist id="ac-ai-models-datalist">
                {discoveredModels.map((m) => (
                  <option key={m.id} value={m.id} />
                ))}
              </datalist>
            )}
            <span className="ac-field-hint">
              {isZh
                ? '支持自由输入任意模型 ID，或点击「拉取模型」实时获取当前接口支持的模型列表；更换模型立即生效。'
                : 'Enter any Model ID manually or click Fetch Models to discover models live from the configured endpoint.'}
            </span>
            {discoveredModels.length > 0 && (
              <div className="ac-ai-discovered-models">
                <div className="ac-ai-discovered-head">
                  <span>
                    {isZh
                      ? `已从接口实时获取 ${discoveredModels.length} 个模型（点击即选）：`
                      : `${discoveredModels.length} models fetched from endpoint (click to select):`}
                  </span>
                </div>
                <div className="ac-ai-model-chips">
                  {discoveredModels.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`ac-ai-model-chip${config.model.trim() === m.id ? ' is-active' : ''}`}
                      onClick={() => setConfig({ ...config, model: m.id })}
                    >
                      {m.id}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="ac-field ac-field-full">
            <label htmlFor="ac-ai-baseurl">{isZh ? 'API Base URL（接口根地址）' : 'API Base URL'}</label>
            <input
              id="ac-ai-baseurl"
              className="ac-input ac-mono"
              value={config.baseUrl}
              onChange={(e) => {
                setConfig({ ...config, baseUrl: e.target.value })
                if (discoveredModels.length > 0) setDiscoveredModels([])
              }}
              placeholder="https://api.openai.com/v1"
              required
            />
            <span className="ac-field-hint">
              {isZh
                ? 'OpenAI 兼容模式会自动追加 /chat/completions（不会强拼 /v1），原生兼容各类官方接口、中转网关与私有端点。'
                : 'OpenAI mode appends /chat/completions directly without forcing /v1.'}
            </span>
          </div>

          <div className="ac-field ac-field-full">
            <label htmlFor="ac-ai-key">
              {isZh ? 'API 密钥（AES-256-GCM 加密存储，永不回传前端）' : 'API Key (Encrypted at Rest)'}
            </label>
            <div className="ac-ai-key-row">
              <input
                id="ac-ai-key"
                type="password"
                autoComplete="new-password"
                className="ac-input ac-mono"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  config.hasApiKey
                    ? isZh
                      ? `已加密保存（${config.apiKeyPreview}），留空则保持不变`
                      : `Encrypted key saved (${config.apiKeyPreview}); leave blank to keep`
                    : isZh
                      ? '输入服务商 API Key…'
                      : 'Paste provider API key…'
                }
              />
              {config.hasApiKey && (
                <button
                  type="button"
                  className="ac-btn ac-btn-danger"
                  disabled={saving}
                  onClick={() => void clearApiKey()}
                >
                  {isZh ? '清除已存密钥' : 'Clear Key'}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="ac-form-grid ac-form-grid-3 is-top-aligned" style={{ marginTop: 14 }}>
          <div className="ac-field">
            <label htmlFor="ac-ai-temp">{isZh ? '温度（Temperature）' : 'Temperature'}</label>
            <input
              id="ac-ai-temp"
              type="number"
              step="0.05"
              min="0"
              max="2"
              className="ac-input ac-mono"
              value={config.temperature}
              onChange={(e) => setConfig({ ...config, temperature: Number(e.target.value) })}
            />
          </div>
          <div className="ac-field">
            <label htmlFor="ac-ai-maxtokens">{isZh ? '最大输出 Token' : 'Max Output Tokens'}</label>
            <input
              id="ac-ai-maxtokens"
              type="number"
              min="128"
              max="16384"
              step="64"
              className="ac-input ac-mono"
              value={config.maxTokens}
              onChange={(e) => setConfig({ ...config, maxTokens: Number(e.target.value) })}
            />
          </div>
          <div className="ac-field">
            <label htmlFor="ac-ai-timeout">{isZh ? '单次请求超时（秒）' : 'Timeout (sec)'}</label>
            <input
              id="ac-ai-timeout"
              type="number"
              min="5"
              max="120"
              className="ac-input ac-mono"
              value={config.timeoutSec}
              onChange={(e) => setConfig({ ...config, timeoutSec: Number(e.target.value) })}
            />
          </div>
          <div className="ac-field">
            <label htmlFor="ac-ai-ctx">{isZh ? '上下文最大字符数' : 'Max Context Chars'}</label>
            <input
              id="ac-ai-ctx"
              type="number"
              min="1000"
              max="24000"
              step="500"
              className="ac-input ac-mono"
              value={config.maxContextChars}
              onChange={(e) => setConfig({ ...config, maxContextChars: Number(e.target.value) })}
            />
          </div>
          <div className="ac-field">
            <label htmlFor="ac-ai-turns">{isZh ? '多轮追问历史轮数' : 'Max History Turns'}</label>
            <input
              id="ac-ai-turns"
              type="number"
              min="1"
              max="16"
              className="ac-input ac-mono"
              value={config.maxHistoryTurns}
              onChange={(e) => setConfig({ ...config, maxHistoryTurns: Number(e.target.value) })}
            />
          </div>
        </div>

        {testResult && (
          <div className={`ac-ai-test-banner ${testResult.ok ? 'is-ok' : 'is-err'}`} role="status">
            <div className="ac-ai-test-banner-head">
              <strong>
                {testResult.ok
                  ? isZh
                    ? `连通测试通过 · ${testResult.model}`
                    : `Connected · ${testResult.model}`
                  : isZh
                    ? `连通测试失败 · ${testResult.errorCode || 'ERROR'}`
                    : `Connection Failed · ${testResult.errorCode || 'ERROR'}`}
              </strong>
              {testResult.ok && (
                <span className="ac-mono">
                  {testResult.latencyMs ?? 0} ms
                  {(testResult.promptTokens || testResult.completionTokens)
                    ? ` · ${(testResult.promptTokens || 0) + (testResult.completionTokens || 0)} tok`
                    : ''}
                </span>
              )}
            </div>
            <p className="ac-ai-test-banner-body">
              {testResult.ok ? testResult.reply || 'OK' : testResult.error || testResult.errorCode}
            </p>
          </div>
        )}
      </section>

      {/* Panel 3: Persona & Identity */}
      <section className="ac-panel">
        <div className="ac-panel-head">
          <h2>{isZh ? '助手身份与系统人设' : 'Assistant Identity & System Prompt'}</h2>
        </div>

        <div className="ac-ai-identity-preview">
          <AiAssistantAvatar size={36} />
          <div className="ac-ai-identity-meta">
            <div className="ac-ai-identity-row">
              <strong>{config.displayName || (isZh ? '知山' : 'Zhishan')}</strong>
              <span className="ac-mono ac-ai-sub-muted">@ai</span>
              <RoleBadge role="ai" language={language} compact />
              {config.showModelBadge && config.model && (
                <span className="ai-model-chip">{config.model}</span>
              )}
            </div>
            <span className="ac-ai-sub-muted">{config.bio}</span>
          </div>
        </div>

        <div className="ac-form-grid is-top-aligned" style={{ marginTop: 14 }}>
          <div className="ac-field">
            <label htmlFor="ac-ai-name">{isZh ? '助手显示名称' : 'Display Name'}</label>
            <input
              id="ac-ai-name"
              className="ac-input"
              maxLength={40}
              value={config.displayName}
              onChange={(e) => setConfig({ ...config, displayName: e.target.value })}
            />
          </div>
          <div className="ac-field">
            <label htmlFor="ac-ai-bio">{isZh ? '助手简介' : 'Short Bio'}</label>
            <input
              id="ac-ai-bio"
              className="ac-input"
              maxLength={240}
              value={config.bio}
              onChange={(e) => setConfig({ ...config, bio: e.target.value })}
            />
          </div>
          <div className="ac-field ac-field-full">
            <label htmlFor="ac-ai-prompt">{isZh ? '系统提示词（System Prompt）' : 'System Prompt'}</label>
            <textarea
              id="ac-ai-prompt"
              className="ac-textarea"
              rows={5}
              maxLength={4000}
              value={config.systemPrompt}
              onChange={(e) => setConfig({ ...config, systemPrompt: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* Panel 4: Quota, Rate Limit & Economy */}
      <section className="ac-panel">
        <div className="ac-panel-head">
          <h2>{isZh ? '权限、防刷限流与山石计费' : 'Access, Rate Limits & Shanshi Billing'}</h2>
        </div>

        <div className="ac-form-grid ac-form-grid-3 is-top-aligned">
          <div className="ac-field">
            <label htmlFor="ac-ai-cost">{isZh ? '单次调用消耗山石（SS）' : 'Shanshi Cost / Call'}</label>
            <input
              id="ac-ai-cost"
              type="number"
              min="0"
              max="500"
              className="ac-input ac-mono"
              value={config.access.coinCost}
              onChange={(e) =>
                setConfig({
                  ...config,
                  access: { ...config.access, coinCost: Number(e.target.value) },
                })
              }
            />
            <span className="ac-field-hint">
              {isZh
                ? '默认 1 SS；填 0 表示免费，上游调用失败自动原路全额退还。'
                : 'Default 1 SS; 0 = free, automatically refunded on failure.'}
            </span>
          </div>

          <div className="ac-field">
            <label htmlFor="ac-ai-cooldown">{isZh ? '单用户冷却间隔（秒）' : 'Cooldown (sec)'}</label>
            <input
              id="ac-ai-cooldown"
              type="number"
              min="0"
              max="3600"
              className="ac-input ac-mono"
              value={config.access.cooldownSeconds}
              onChange={(e) =>
                setConfig({
                  ...config,
                  access: { ...config.access, cooldownSeconds: Number(e.target.value) },
                })
              }
            />
            <span className="ac-field-hint">
              {isZh ? '单次成功调用后的最短间隔，失败不计冷却。' : 'Min gap after a successful call; failures do not trigger cooldown.'}
            </span>
          </div>

          <div className="ac-field">
            <label htmlFor="ac-ai-minlv">{isZh ? '最低允许等级（LV）' : 'Minimum Level'}</label>
            <input
              id="ac-ai-minlv"
              type="number"
              min="1"
              max="30"
              className="ac-input ac-mono"
              value={config.access.minLevel}
              onChange={(e) =>
                setConfig({
                  ...config,
                  access: { ...config.access, minLevel: Number(e.target.value) },
                })
              }
            />
            <span className="ac-field-hint">
              {isZh ? '填 1 表示全部登录成员可用，最高可设为 LV.30。' : '1 allows all signed-in members; up to LV.30.'}
            </span>
          </div>

          <div className="ac-field">
            <label htmlFor="ac-ai-user-daily">{isZh ? '单用户每日上限（次）' : 'User Daily Limit'}</label>
            <input
              id="ac-ai-user-daily"
              type="number"
              min="1"
              max="500"
              className="ac-input ac-mono"
              value={config.access.dailyUserLimit}
              onChange={(e) =>
                setConfig({
                  ...config,
                  access: { ...config.access, dailyUserLimit: Number(e.target.value) },
                })
              }
            />
            <span className="ac-field-hint">
              {isZh ? '按站点结算时区每日 00:00 自动重置。' : 'Resets daily at 00:00 in site timezone.'}
            </span>
          </div>

          <div className="ac-field">
            <label htmlFor="ac-ai-site-daily">{isZh ? '全站每日总上限（次）' : 'Site Daily Total Limit'}</label>
            <input
              id="ac-ai-site-daily"
              type="number"
              min="1"
              max="10000"
              className="ac-input ac-mono"
              value={config.access.dailyGlobalLimit}
              onChange={(e) =>
                setConfig({
                  ...config,
                  access: { ...config.access, dailyGlobalLimit: Number(e.target.value) },
                })
              }
            />
            <span className="ac-field-hint">
              {isZh ? '全站共享的每日总调用熔断上限，防止算力超支。' : 'Site-wide daily safety cap across all members.'}
            </span>
          </div>
        </div>

        <div className="ac-toggle-group" style={{ marginTop: 14 }}>
          <label className="ac-toggle-row">
            <input
              type="checkbox"
              className="sw-switch"
              checked={config.access.staffExempt}
              onChange={(e) =>
                setConfig({
                  ...config,
                  access: { ...config.access, staffExempt: e.target.checked },
                })
              }
            />
            <span>
              <strong>{isZh ? '站务团队豁免冷却、限额与扣石' : 'Exempt Staff from Cooldown, Quotas & Fee'}</strong>
              <small>
                {isZh
                  ? '站长、编辑与审稿员账号在调试与社区运营时免受普通冷却/日上限和单次山石扣除限制。'
                  : 'Admins, editors, and moderators bypass per-user cooldowns, quotas, and fees.'}
              </small>
            </span>
          </label>
        </div>

        <div className="ac-ai-foot-actions">
          <button
            type="button"
            className="ac-btn"
            disabled={testing || saving}
            onClick={() => void runConnectionTest()}
          >
            {testing ? (isZh ? '测试中…' : 'Testing…') : isZh ? '测试接口连通性' : 'Test Connection'}
          </button>
          <button type="submit" className="ac-btn ac-btn-primary" disabled={saving}>
            <CheckIcon size={12} />
            <span>{saving ? s.common.saving : isZh ? '保存 AI 助手配置' : 'Save AI Config'}</span>
          </button>
        </div>
      </section>
    </form>
  )
}
