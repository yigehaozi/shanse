import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { toast } from '../components/SwissToast'
import {
  CheckIcon,
  CopyIcon,
  GitHubMarkIcon,
  GoogleMarkIcon,
  RefreshIcon,
} from '../components/SwissIcons'
import {
  adminApi,
  type AdminOAuthSettings,
  type AdminOAuthTestResult,
  type AdminSettings,
} from './adminApi'

type ProviderKey = 'github' | 'google'

const DEFAULT_OAUTH_STATE: AdminOAuthSettings = {
  allowAutoRegister: true,
  autoLinkByVerifiedEmail: true,
  syncAvatarOnRegister: true,
  github: {
    enabled: false,
    clientId: '',
    callbackUrlOverride: '',
    hasClientSecret: false,
  },
  google: {
    enabled: false,
    clientId: '',
    callbackUrlOverride: '',
    hasClientSecret: false,
  },
}

const WARNING_LABELS: Record<string, string> = {
  missing_client_id: '尚未填写 Client ID',
  invalid_client_id_format: 'Client ID 格式异常（不可含空白且至少 6 位）',
  google_client_id_suffix_hint: '提示：Google Web Client ID 通常以 .apps.googleusercontent.com 结尾',
  missing_client_secret: '尚未配置加密的 Client Secret',
  upstream_unreachable: '当前服务端网络无法连通上游 OAuth 平台接口',
}

export function OAuthAdminPanel() {
  const [oauth, setOAuth] = useState<AdminOAuthSettings | null>(null)
  const [secrets, setSecrets] = useState<Record<ProviderKey, string>>({ github: '', google: '' })
  const [clearFlags, setClearFlags] = useState<Record<ProviderKey, boolean>>({
    github: false,
    google: false,
  })
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState<ProviderKey | null>(null)
  const [testResults, setTestResults] = useState<Partial<Record<ProviderKey, AdminOAuthTestResult>>>(
    {},
  )

  useEffect(() => {
    void adminApi<{ settings: AdminSettings }>('/settings')
      .then((res) => {
        setOAuth(res.settings.oauth ?? DEFAULT_OAUTH_STATE)
      })
      .catch(() => toast.error('无法加载第三方登录配置'))
  }, [])

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://example.com'
  const prodOrigin = 'https://example.com'
  const isLocalOrigin = currentOrigin !== prodOrigin

  function copyText(value: string, label: string) {
    void navigator.clipboard?.writeText(value)
    toast.success(`已复制${label}`)
  }

  function updateProvider(
    provider: ProviderKey,
    patch: Partial<AdminOAuthSettings['github']>,
  ) {
    setOAuth((prev) =>
      prev
        ? {
            ...prev,
            [provider]: {
              ...prev[provider],
              ...patch,
            },
          }
        : prev,
    )
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!oauth) return
    setSaving(true)
    try {
      const payload = {
        oauth: {
          allowAutoRegister: oauth.allowAutoRegister,
          autoLinkByVerifiedEmail: oauth.autoLinkByVerifiedEmail,
          syncAvatarOnRegister: oauth.syncAvatarOnRegister,
          github: {
            enabled: oauth.github.enabled,
            clientId: oauth.github.clientId.trim(),
            callbackUrlOverride: oauth.github.callbackUrlOverride.trim(),
            ...(secrets.github.trim() ? { clientSecret: secrets.github.trim() } : {}),
            ...(clearFlags.github ? { clearClientSecret: true } : {}),
          },
          google: {
            enabled: oauth.google.enabled,
            clientId: oauth.google.clientId.trim(),
            callbackUrlOverride: oauth.google.callbackUrlOverride.trim(),
            ...(secrets.google.trim() ? { clientSecret: secrets.google.trim() } : {}),
            ...(clearFlags.google ? { clearClientSecret: true } : {}),
          },
        },
      }
      const res = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      if (res.settings.oauth) setOAuth(res.settings.oauth)
      setSecrets({ github: '', google: '' })
      setClearFlags({ github: false, google: false })
      toast.success('第三方登录配置已加密保存生效')
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存第三方登录配置失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleTest(provider: ProviderKey) {
    if (!oauth) return
    setTesting(provider)
    try {
      const cfg = oauth[provider]
      const res = await adminApi<AdminOAuthTestResult>('/settings/test-oauth', {
        method: 'POST',
        body: JSON.stringify({
          provider,
          clientId: cfg.clientId.trim(),
          ...(secrets[provider].trim() ? { clientSecret: secrets[provider].trim() } : {}),
          ...(cfg.callbackUrlOverride.trim()
            ? { callbackUrlOverride: cfg.callbackUrlOverride.trim() }
            : {}),
        }),
      })
      setTestResults((prev) => ({ ...prev, [provider]: res }))
      if (res.ok) {
        toast.success(
          `${provider === 'github' ? 'GitHub' : 'Google'} 配置校验通过（上游响应 ${res.latencyMs}ms）`,
        )
      } else {
        const firstWarn = res.warnings[0] ? WARNING_LABELS[res.warnings[0]] || res.warnings[0] : '配置未就绪'
        toast.warning(`${provider === 'github' ? 'GitHub' : 'Google'} 自检未通过：${firstWarn}`)
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? `测试失败：${err.code}` : '配置自检失败')
    } finally {
      setTesting(null)
    }
  }

  if (!oauth) {
    return (
      <section className="ac-panel">
        <p style={{ color: 'var(--muted)', fontSize: '0.84rem', margin: 0 }}>
          加载第三方登录配置中…
        </p>
      </section>
    )
  }

  const providers: Array<{
    key: ProviderKey
    name: string
    consoleUrl: string
    consoleLabel: string
    tip: string
  }> = [
    {
      key: 'github',
      name: 'GitHub',
      consoleUrl: 'https://github.com/settings/apps',
      consoleLabel: 'GitHub Developer Settings',
      tip: '推荐使用 GitHub App（仅开启 Account Email 只读权限），一套凭据支持同时配置本地与生产多个回调地址；若使用传统 OAuth App，每个应用仅支持 1 个回调地址。',
    },
    {
      key: 'google',
      name: 'Google',
      consoleUrl: 'https://console.cloud.google.com/apis/credentials',
      consoleLabel: 'Google Cloud Console',
      tip: '在 Google Cloud「凭据」中创建 Web 应用类型 OAuth 2.0 客户端，可将本地与生产回调地址同时加入 Authorized redirect URIs。',
    },
  ]

  return (
    <form onSubmit={(e) => void handleSave(e)} className="ac-oauth-form">
      <section className="ac-panel">
        <div className="ac-panel-head">
          <h2>第三方登录（GitHub / Google OAuth 2.0）</h2>
          <button type="submit" className="ac-btn ac-btn-primary" disabled={saving}>
            {saving ? '保存中…' : '保存第三方登录配置'}
          </button>
        </div>

        <div className="ac-oauth-policy-grid">
          <label className="ac-toggle-row">
            <input
              type="checkbox"
              className="sw-switch"
              checked={oauth.allowAutoRegister}
              onChange={(e) => setOAuth({ ...oauth, allowAutoRegister: e.target.checked })}
            />
            <span>
              <strong>允许未注册用户通过第三方快捷注册</strong>
              <small>首次授权后仍须经 1 步确认页核对用户名、遵守邀请/审批准入策略并勾选服务条款</small>
            </span>
          </label>

          <label className="ac-toggle-row">
            <input
              type="checkbox"
              className="sw-switch"
              checked={oauth.autoLinkByVerifiedEmail}
              onChange={(e) => setOAuth({ ...oauth, autoLinkByVerifiedEmail: e.target.checked })}
            />
            <span>
              <strong>双边已验证同邮箱自动关联（仅限普通会员）</strong>
              <small>仅当第三方邮箱与本站已有账号邮箱均已验证时自动关联；站长/编辑/版主仍需登录后手动绑定</small>
            </span>
          </label>

          <label className="ac-toggle-row">
            <input
              type="checkbox"
              className="sw-switch"
              checked={oauth.syncAvatarOnRegister}
              onChange={(e) => setOAuth({ ...oauth, syncAvatarOnRegister: e.target.checked })}
            />
            <span>
              <strong>首次第三方注册默认导入头像</strong>
              <small>用户可在 1 步完成页自行选择是否使用 GitHub / Google 头像</small>
            </span>
          </label>
        </div>

        <div className="ac-oauth-grid">
          {providers.map((meta) => {
            const cfg = oauth[meta.key]
            const hasEffectiveSecret =
              Boolean(secrets[meta.key].trim()) || (cfg.hasClientSecret && !clearFlags[meta.key])
            const ready = Boolean(cfg.enabled && cfg.clientId.trim() && hasEffectiveSecret)
            const prodCallback = `${prodOrigin}/api/auth/oauth/${meta.key}/callback`
            const localCallback = `${currentOrigin}/api/auth/oauth/${meta.key}/callback`
            const testRes = testResults[meta.key]

            return (
              <div key={meta.key} className="ac-oauth-card">
                <div className="ac-oauth-card-head">
                  <div className="ac-oauth-brand">
                    <span className="ac-oauth-brand-ico" aria-hidden="true">
                      {meta.key === 'github' ? (
                        <GitHubMarkIcon size={16} />
                      ) : (
                        <GoogleMarkIcon size={16} />
                      )}
                    </span>
                    <div>
                      <h3>{meta.name} 登录</h3>
                      <a
                        href={meta.consoleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ac-oauth-console-link"
                      >
                        打开 {meta.consoleLabel} ↗
                      </a>
                    </div>
                  </div>
                  <div className="ac-oauth-head-right">
                    <span
                      className={`ac-oauth-pill${ready ? ' is-ok' : cfg.enabled ? ' is-warn' : ''}`}
                    >
                      {ready ? '已就绪' : cfg.enabled ? '凭据未完整' : '未启用'}
                    </span>
                    <input
                      type="checkbox"
                      className="sw-switch"
                      aria-label={`启用 ${meta.name} 登录`}
                      checked={cfg.enabled}
                      onChange={(e) => updateProvider(meta.key, { enabled: e.target.checked })}
                    />
                  </div>
                </div>

                <p className="ac-oauth-tip">{meta.tip}</p>

                <div className="ac-field">
                  <label htmlFor={`ac-oauth-${meta.key}-id`}>Client ID</label>
                  <input
                    id={`ac-oauth-${meta.key}-id`}
                    type="text"
                    className="ac-input"
                    value={cfg.clientId}
                    onChange={(e) => updateProvider(meta.key, { clientId: e.target.value })}
                    placeholder={
                      meta.key === 'github'
                        ? '例如 Iv23li... 或 Ov23li...'
                        : '例如 1234567890-xxxx.apps.googleusercontent.com'
                    }
                    autoComplete="off"
                  />
                </div>

                <div className="ac-field">
                  <div className="ac-oauth-secret-label">
                    <label htmlFor={`ac-oauth-${meta.key}-secret`}>Client Secret（AES-GCM 加密存储）</label>
                    {cfg.hasClientSecret && (
                      <label className="ac-oauth-clear-chk">
                        <input
                          type="checkbox"
                          checked={clearFlags[meta.key]}
                          onChange={(e) =>
                            setClearFlags((prev) => ({ ...prev, [meta.key]: e.target.checked }))
                          }
                        />
                        <span>清空已存密钥</span>
                      </label>
                    )}
                  </div>
                  <input
                    id={`ac-oauth-${meta.key}-secret`}
                    type="password"
                    className="ac-input"
                    value={secrets[meta.key]}
                    disabled={clearFlags[meta.key]}
                    onChange={(e) =>
                      setSecrets((prev) => ({ ...prev, [meta.key]: e.target.value }))
                    }
                    placeholder={
                      cfg.hasClientSecret
                        ? '已安全加密存储 · 留空则保持不变，输入新值可覆盖'
                        : '输入第三方平台生成的 Client Secret'
                    }
                    autoComplete="new-password"
                  />
                </div>

                <div className="ac-field">
                  <label>授权回调地址（Callback / Redirect URI）</label>
                  <div className="ac-oauth-cb-stack">
                    <div className="ac-oauth-cb-row">
                      <code title={prodCallback}>{prodCallback}</code>
                      <button
                        type="button"
                        className="ac-btn ac-oauth-copy-btn"
                        onClick={() => copyText(prodCallback, `${meta.name} 生产回调地址`)}
                      >
                        <CopyIcon size={12} />
                        <span>复制生产</span>
                      </button>
                    </div>
                    {isLocalOrigin && (
                      <div className="ac-oauth-cb-row">
                        <code title={localCallback}>{localCallback}</code>
                        <button
                          type="button"
                          className="ac-btn ac-oauth-copy-btn"
                          onClick={() => copyText(localCallback, `${meta.name} 本地回调地址`)}
                        >
                          <CopyIcon size={12} />
                          <span>复制本地</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="ac-field">
                  <label htmlFor={`ac-oauth-${meta.key}-override`}>
                    自定义回调地址覆盖（可选 · 留空自动按当前域名推导）
                  </label>
                  <input
                    id={`ac-oauth-${meta.key}-override`}
                    type="url"
                    className="ac-input"
                    value={cfg.callbackUrlOverride}
                    onChange={(e) =>
                      updateProvider(meta.key, { callbackUrlOverride: e.target.value })
                    }
                    placeholder={prodCallback}
                  />
                </div>

                <div className="ac-oauth-card-foot">
                  <button
                    type="button"
                    className="ac-btn"
                    disabled={testing === meta.key}
                    onClick={() => void handleTest(meta.key)}
                  >
                    <RefreshIcon size={12} />
                    <span>{testing === meta.key ? '正在自检…' : '测试配置与连通性'}</span>
                  </button>
                  {testRes && (
                    <span className={`ac-oauth-test-badge${testRes.ok ? ' is-ok' : ' is-warn'}`}>
                      {testRes.ok ? (
                        <>
                          <CheckIcon size={11} />
                          <span>通过 · {testRes.latencyMs}ms</span>
                        </>
                      ) : (
                        <span>
                          {WARNING_LABELS[testRes.warnings[0]] || testRes.warnings.join(', ')}
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </form>
  )
}
