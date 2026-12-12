import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { ArrowRightIcon, NavShieldIcon } from '../components/SwissIcons'
import {
  DEFAULT_POW_CAPTCHA_SETTINGS,
  type PowCaptchaSettings,
  type PowDifficulty,
  type PowScope,
} from '../components/powSolver'
import { adminApi, canRole, type AdminSettings, type AdminUser } from './adminApi'
import { AdminSubTabs } from './AdminSubTabs'
import { GuestbookWordsView } from './GuestbookWordsView'

export type ModerationSubTab = 'words' | 'policy'

interface ModerationPolicyViewProps {
  user: AdminUser
  activeSubTab?: ModerationSubTab
  onSubTabChange?: (next: ModerationSubTab) => void
  onNavigate?: (tab: string) => void
}

const POW_SCOPE_ITEMS: Array<{ key: PowScope; label: string; desc: string }> = [
  { key: 'register', label: '新用户注册', desc: '保护 /register 与注册弹窗，阻止自动化批量建号' },
  { key: 'forgot_password', label: '忘记密码找回', desc: '保护密码重置邮件请求接口，防止邮箱轰炸' },
  { key: 'comment', label: '文章评论提交', desc: '保护博客文章评论与回复入口' },
  { key: 'guestbook', label: '访客留言墙投递', desc: '保护全局留言墙新消息提交接口' },
  { key: 'friend_link', label: '友链自助申请', desc: '保护 /links 友链互换申请表单' },
  { key: 'domain_inquiry', label: '域名询价提交', desc: '保护藏品域名询价弹窗提交接口' },
]

function mergePowSettings(raw?: PowCaptchaSettings): PowCaptchaSettings {
  if (!raw) return { ...DEFAULT_POW_CAPTCHA_SETTINGS, scopes: { ...DEFAULT_POW_CAPTCHA_SETTINGS.scopes } }
  return {
    enabled: Boolean(raw.enabled),
    difficulty: raw.difficulty === 'low' || raw.difficulty === 'high' ? raw.difficulty : 'medium',
    scopes: {
      ...DEFAULT_POW_CAPTCHA_SETTINGS.scopes,
      ...(raw.scopes || {}),
    },
    bypassSignedIn: raw.bypassSignedIn !== undefined ? Boolean(raw.bypassSignedIn) : true,
  }
}

export function ModerationPolicyView({
  user,
  activeSubTab = 'words',
  onSubTabChange,
  onNavigate,
}: ModerationPolicyViewProps) {
  const isAdmin = canRole(user, ['admin'])
  const effectiveDefault: ModerationSubTab = activeSubTab === 'policy' && isAdmin ? 'policy' : 'words'
  const [subTab, setSubTab] = useState<ModerationSubTab>(effectiveDefault)
  const [commentModeration, setCommentModeration] = useState<'pre_moderated' | 'auto_publish'>('pre_moderated')
  const [guestbookModeration, setGuestbookModeration] = useState<'pre_moderated' | 'auto_publish'>('pre_moderated')
  const [wordFilterAction, setWordFilterAction] = useState<'block' | 'review'>('block')
  const [powCaptcha, setPowCaptcha] = useState<PowCaptchaSettings>(() => mergePowSettings())
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setSubTab(activeSubTab === 'policy' && isAdmin ? 'policy' : 'words')
  }, [activeSubTab, isAdmin])

  useEffect(() => {
    if (subTab !== 'policy' || !isAdmin) return
    void adminApi<{ settings: AdminSettings }>('/settings')
      .then(res => {
        setCommentModeration(res.settings.commentModeration || 'pre_moderated')
        setGuestbookModeration(res.settings.guestbookModeration || 'pre_moderated')
        setWordFilterAction(res.settings.circles?.wordFilterAction || 'block')
        setPowCaptcha(mergePowSettings(res.settings.powCaptcha))
        setLoaded(true)
      })
      .catch(() => toast.error('无法加载审核与风控策略配置'))
  }, [subTab, isAdmin])

  function switchTab(next: ModerationSubTab) {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  function togglePowScope(scope: PowScope, checked: boolean) {
    setPowCaptcha(prev => ({
      ...prev,
      scopes: {
        ...prev.scopes,
        [scope]: checked,
      },
    }))
  }

  async function savePolicy(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          commentModeration,
          guestbookModeration,
          circles: { wordFilterAction },
          powCaptcha,
        }),
      })
      setCommentModeration(res.settings.commentModeration)
      setGuestbookModeration(res.settings.guestbookModeration)
      if (res.settings.circles?.wordFilterAction) {
        setWordFilterAction(res.settings.circles.wordFilterAction)
      }
      if (res.settings.powCaptcha) {
        setPowCaptcha(mergePowSettings(res.settings.powCaptcha))
      }
      toast.success('全站内容审核与人机验证策略已保存生效')
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存审核策略失败')
    } finally {
      setBusy(false)
    }
  }

  const activeScopeCount = POW_SCOPE_ITEMS.filter(item => powCaptcha.scopes[item.key]).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <AdminSubTabs
        ariaLabel="敏感词与审核策略子视图"
        active={subTab}
        onChange={switchTab}
        items={[
          { id: 'words', label: '全站敏感词库' },
          { id: 'policy', label: '内容审核与风控策略', visible: isAdmin },
        ]}
      />

      {subTab === 'words' && <GuestbookWordsView initialTab="words" />}

      {subTab === 'policy' && isAdmin && (
        <form onSubmit={e => void savePolicy(e)} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>全站互动内容审核策略</h2>
              <button type="submit" className="ac-btn ac-btn-primary" disabled={busy || !loaded}>
                {busy ? '保存中…' : '保存全部策略'}
              </button>
            </div>

            {!loaded ? (
              <p style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>加载审核策略中…</p>
            ) : (
              <div className="ac-form-grid">
                <div className="ac-field">
                  <label>文章评论审核策略</label>
                  <SwissSelect
                    ariaLabel="文章评论审核策略"
                    value={commentModeration}
                    onChange={v => setCommentModeration(v as 'pre_moderated' | 'auto_publish')}
                    options={[
                      { value: 'pre_moderated', label: '先审后发', hint: '所有游客评论先进入待审队列' },
                      { value: 'auto_publish', label: '直接发布', hint: '仅命中敏感词的评论自动转待审' },
                    ]}
                  />
                </div>

                <div className="ac-field">
                  <label>访客留言墙审核策略</label>
                  <SwissSelect
                    ariaLabel="访客留言墙审核策略"
                    value={guestbookModeration}
                    onChange={v => setGuestbookModeration(v as 'pre_moderated' | 'auto_publish')}
                    options={[
                      { value: 'pre_moderated', label: '先审后发（推荐）', hint: '保持原站点默认审核策略' },
                      { value: 'auto_publish', label: '直接发布', hint: '仅命中敏感词的留言转待审' },
                    ]}
                  />
                </div>

                <div className="ac-field">
                  <label>论坛发帖与回复敏感词处置</label>
                  <SwissSelect
                    ariaLabel="论坛敏感词处置方式"
                    value={wordFilterAction}
                    onChange={v => setWordFilterAction(v as 'block' | 'review')}
                    options={[
                      { value: 'block', label: '直接拦截提示', hint: '命中词库时即时拒绝提交' },
                      { value: 'review', label: '转入待审队列', hint: '允许提交但需版主或站长放行' },
                    ]}
                  />
                </div>

                {onNavigate && (
                  <div
                    className="ac-notice"
                    style={{
                      gridColumn: '1 / -1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>以上 3 项策略均与「全站敏感词库」实时联动生效；如需处理待审内容，可前往评论或留言队列。</span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="button" className="ac-btn" onClick={() => onNavigate('comments')}>
                        <span>文章评论队列</span> <ArrowRightIcon size={12} />
                      </button>
                      <button type="button" className="ac-btn" onClick={() => onNavigate('guestbook')}>
                        <span>留言墙队列</span> <ArrowRightIcon size={12} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <NavShieldIcon size={14} />
                <span>自建 PoW 人机验证（防自动化脚本）</span>
              </h2>
              <span
                className={`ac-pill ${powCaptcha.enabled && activeScopeCount > 0 ? 'is-published' : 'is-draft'}`}
              >
                {powCaptcha.enabled && activeScopeCount > 0
                  ? `已启用 · ${activeScopeCount} 个场景`
                  : '未启用'}
              </span>
            </div>

            {!loaded ? (
              <p style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>加载人机验证配置中…</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="ac-form-grid">
                  <div className="ac-field">
                    <label>总开关与免校验策略</label>
                    <div className="ac-toggle-group" style={{ marginTop: 2 }}>
                      <label className="ac-toggle-row">
                        <input
                          type="checkbox"
                          checked={powCaptcha.enabled}
                          onChange={e => setPowCaptcha(prev => ({ ...prev, enabled: e.target.checked }))}
                        />
                        <span>启用自建 PoW 人机验证（本地 SHA-256 算力证明）</span>
                      </label>
                      <label
                        className="ac-toggle-row"
                        style={!powCaptcha.enabled ? { opacity: 0.55 } : undefined}
                      >
                        <input
                          type="checkbox"
                          disabled={!powCaptcha.enabled}
                          checked={powCaptcha.bypassSignedIn}
                          onChange={e =>
                            setPowCaptcha(prev => ({ ...prev, bypassSignedIn: e.target.checked }))
                          }
                        />
                        <span>已登录社区成员免校验文章评论与留言墙（仅拦匿名游客）</span>
                      </label>
                    </div>
                  </div>

                  <div className="ac-field">
                    <label>算力防护强度</label>
                    <SwissSelect
                      ariaLabel="PoW 人机验证算力强度"
                      value={powCaptcha.difficulty}
                      onChange={v =>
                        setPowCaptcha(prev => ({ ...prev, difficulty: v as PowDifficulty }))
                      }
                      options={[
                        { value: 'low', label: '轻度防护（24 × 14-bit）', hint: '约 0.1–0.3s，无感校验' },
                        {
                          value: 'medium',
                          label: '标准防护 · 推荐（40 × 15-bit）',
                          hint: '约 0.2–0.7s，兼顾拦截成本与流畅度',
                        },
                        {
                          value: 'high',
                          label: '严格防护（56 × 16-bit）',
                          hint: '约 0.5–1.8s，应对高强度注册/灌水攻击',
                        },
                      ]}
                    />
                  </div>
                </div>

                <div className="ac-field">
                  <label>开启防护的业务场景（支持按需随时勾选）</label>
                  <div
                    className="ac-form-grid"
                    style={{
                      marginTop: 4,
                      opacity: powCaptcha.enabled ? 1 : 0.55,
                    }}
                  >
                    {POW_SCOPE_ITEMS.map(item => (
                      <label
                        key={item.key}
                        className="ac-toggle-row"
                        style={{
                          padding: '10px 12px',
                          border: '1px solid var(--line)',
                          borderRadius: 'var(--radius-control)',
                          background: powCaptcha.scopes[item.key] ? 'var(--accent-soft)' : 'var(--surface)',
                          borderColor: powCaptcha.scopes[item.key] ? 'var(--line-accent)' : 'var(--line)',
                          alignItems: 'flex-start',
                        }}
                      >
                        <input
                          type="checkbox"
                          disabled={!powCaptcha.enabled}
                          checked={Boolean(powCaptcha.scopes[item.key])}
                          onChange={e => togglePowScope(item.key, e.target.checked)}
                          style={{ marginTop: 2 }}
                        />
                        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <strong style={{ fontSize: '0.84rem', color: 'var(--ink)' }}>{item.label}</strong>
                          <span style={{ fontSize: '0.74rem', color: 'var(--muted)', lineHeight: 1.4 }}>
                            {item.desc}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="ac-notice">
                  自建工作量证明完全在访客浏览器本地 Web Worker 完成计算，<strong>不接入任何第三方验证码服务、不写入追踪 Cookie、不采集设备指纹</strong>；后端对每个题单与一次核销票据进行 HMAC-SHA256 签名与 SQLite 原子防重放销毁，并叠加接口频控共同防御自动化脚本。
                </div>
              </div>
            )}
          </section>
        </form>
      )}
    </div>
  )
}
