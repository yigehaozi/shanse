import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { toast } from '../components/SwissToast'
import { ArrowRightIcon, CheckIcon, LinkChainIcon } from '../components/SwissIcons'
import type { EconomyConfig, ShopItemConfig } from '../economy/economyApi'
import { adminApi, type AdminSettings, type AdminUser } from './adminApi'
import { AdminSubTabs } from './AdminSubTabs'
import { CirclesAdminView } from './CirclesAdminView'
import { OAuthAdminPanel } from './OAuthAdminPanel'

type RegChannel = 'open' | 'approval' | 'invite_only' | 'member_invite'

export type CommunityAccessSubTab = 'policy' | 'invites' | 'oauth'

interface CommunityAccessViewProps {
  user: AdminUser
  activeSubTab?: CommunityAccessSubTab
  onSubTabChange?: (next: CommunityAccessSubTab) => void
  onNavigate?: (tab: string) => void
}

const CHANNELS: Array<{
  key: RegChannel
  title: string
  tag: string
  desc: string
}> = [
  {
    key: 'open',
    title: '开放直接注册',
    tag: '直接开放',
    desc: '访客无需邀请码即可直接注册激活（与「人工审批」二选一）',
  },
  {
    key: 'approval',
    title: '人工审批申请',
    tag: '人工审核',
    desc: '无邀请码提交后进入待审队列；若同时勾选下方邀请通道，持码可免审直通',
  },
  {
    key: 'invite_only',
    title: '管理员邀请码',
    tag: '官方邀请码',
    desc: '凭后台团队发放的 REG- 邀请码注册（组合审批时自动跳过人工审批）',
  },
  {
    key: 'member_invite',
    title: '会员邀请链接',
    tag: '会员专属链',
    desc: '已注册会员可在个人中心生成 /i/INV- 专属短链邀请好友并记录推荐归因',
  },
]

function deriveLegacyMode(list: RegChannel[]) {
  if (list.length === 0) return 'closed' as const
  if (list.includes('open')) return 'open' as const
  if (list.includes('approval')) return 'approval' as const
  if (list.includes('member_invite')) return 'member_invite' as const
  return 'invite_only' as const
}

function summarizeModes(activeModes: RegChannel[]): string {
  const hasOpen = activeModes.includes('open')
  const hasApproval = activeModes.includes('approval')
  const hasAdminInv = activeModes.includes('invite_only')
  const hasMemberInv = activeModes.includes('member_invite')

  if (activeModes.length === 0) return '当前生效：暂停所有新用户注册'
  if (hasOpen && hasMemberInv && hasAdminInv) {
    return '当前生效：开放直接注册 + 管理员码 / 会员邀请链接（无码可直接注册，持链注册记录推荐归因）'
  }
  if (hasOpen && hasMemberInv) {
    return '当前生效：开放直接注册 + 会员邀请链接（无码可直接注册，会员可发专属短链并记录推荐归因）'
  }
  if (hasOpen && hasAdminInv) {
    return '当前生效：开放直接注册 + 管理员邀请码（无码与官方邀请码均可直接注册）'
  }
  if (hasOpen) return '当前生效：仅开放直接注册（已关闭会员自助发链与邀请码通道）'
  if (hasApproval && hasMemberInv && hasAdminInv) {
    return '当前生效：人工审批 + 双通道邀请直通（无码提交需站长审批；管理员码或会员链接可免审激活）'
  }
  if (hasApproval && hasMemberInv) {
    return '当前生效：人工审批 + 会员邀请直通（无码提交需站长审批；凭会员邀请链接可免审直接激活）'
  }
  if (hasApproval && hasAdminInv) {
    return '当前生效：人工审批 + 管理员邀请码直通（无码提交需审批；凭管理员码免审激活，关闭会员发链）'
  }
  if (hasApproval) return '当前生效：仅人工审批申请（所有新注册均需站长审批，邀请通道关闭）'
  if (hasAdminInv && hasMemberInv) {
    return '当前生效：纯邀请制 · 管理员码 + 会员邀请双通道（无码不可注册，双方链接均有效）'
  }
  if (hasMemberInv) return '当前生效：会员邀请制（无码不可注册，活跃会员与站长可生成邀请短链）'
  return '当前生效：仅管理员邀请码制（无码不可注册，仅接受后台发放的官方邀请码）'
}

export function CommunityAccessView({
  user,
  activeSubTab = 'policy',
  onSubTabChange,
  onNavigate,
}: CommunityAccessViewProps) {
  const [subTab, setSubTab] = useState<CommunityAccessSubTab>(activeSubTab)
  const [circles, setCircles] = useState<NonNullable<AdminSettings['circles']> | null>(null)
  const [economyCfg, setEconomyCfg] = useState<EconomyConfig | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setSubTab(activeSubTab)
  }, [activeSubTab])

  useEffect(() => {
    if (subTab !== 'policy') return
    void adminApi<{ settings: AdminSettings }>('/settings')
      .then(res => {
        if (res.settings.circles) setCircles(res.settings.circles)
      })
      .catch(() => toast.error('无法加载社区准入策略'))
    void adminApi<{ economy: EconomyConfig }>('/economy/market')
      .then(res => {
        if (res.economy) setEconomyCfg(res.economy)
      })
      .catch(() => {
        /* non-blocking for roles without economy access */
      })
  }, [subTab])

  function switchTab(next: CommunityAccessSubTab) {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  async function savePolicy(e: FormEvent) {
    e.preventDefault()
    if (!circles) return
    setBusy(true)
    try {
      const res = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({ circles: { ...circles, creationPolicy: 'staff_only' } }),
      })
      if (res.settings.circles) setCircles(res.settings.circles)
      toast.success('社区注册准入与邀请策略已保存生效')
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存策略失败')
    } finally {
      setBusy(false)
    }
  }

  const activeModes: RegChannel[] = !circles
    ? []
    : Array.isArray(circles.registrationModes)
      ? circles.registrationModes
      : circles.registrationMode === 'closed'
        ? []
        : circles.registrationMode === 'approval'
          ? ['approval']
          : circles.registrationMode === 'invite_only'
            ? ['invite_only']
            : circles.registrationMode === 'member_invite'
              ? ['member_invite']
              : ['open', 'member_invite']

  function setModes(nextList: RegChannel[]) {
    if (!circles) return
    const order: RegChannel[] = ['open', 'approval', 'invite_only', 'member_invite']
    const deduped = order.filter(ch => nextList.includes(ch))
    setCircles({
      ...circles,
      registrationModes: deduped,
      registrationMode: deriveLegacyMode(deduped),
    })
  }

  function toggleChannel(ch: RegChannel) {
    const exists = activeModes.includes(ch)
    let next = exists ? activeModes.filter(x => x !== ch) : [...activeModes, ch]
    if (!exists && ch === 'open') next = next.filter(x => x !== 'approval')
    if (!exists && ch === 'approval') next = next.filter(x => x !== 'open')
    setModes(next)
  }

  const ecoSymbol = economyCfg?.currencySymbol || 'SS'
  const ecoEnabled = economyCfg?.enabled !== false
  const inviteVoucherItem: ShopItemConfig | undefined = economyCfg?.shopItems?.find(
    i => i.key === 'invite_quota',
  )
  const isPureInviteVoucherMode =
    activeModes.includes('member_invite') &&
    Number(circles?.defaultMemberInviteQuota ?? 5) === 0

  function applyPureInviteVoucherPreset() {
    if (!circles) return
    const nextModes: RegChannel[] = activeModes.includes('member_invite')
      ? activeModes
      : [...activeModes, 'member_invite']
    const order: RegChannel[] = ['open', 'approval', 'invite_only', 'member_invite']
    const deduped = order.filter(ch => nextModes.includes(ch))
    setCircles({
      ...circles,
      registrationModes: deduped,
      registrationMode: deriveLegacyMode(deduped),
      defaultMemberInviteQuota: 0,
    })
    toast.info('已开启会员邀请并将默认配额设为 0（纯凭山石邀请名额发链），请点击「保存准入策略」生效')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <AdminSubTabs
        ariaLabel="邀请与准入子视图"
        active={subTab}
        onChange={switchTab}
        items={[
          { id: 'policy', label: '注册与邀请策略' },
          { id: 'invites', label: '邀请码与会员短链' },
          { id: 'oauth', label: '第三方登录' },
        ]}
        rightSlot={
          onNavigate && (
            <button type="button" className="ac-btn" onClick={() => onNavigate('members')}>
              <span>查看社区会员</span> <ArrowRightIcon size={12} />
            </button>
          )
        }
      />

      {subTab === 'policy' && (
        <form onSubmit={e => void savePolicy(e)}>
          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>社区注册准入通道与邀请配额</h2>
              <button type="submit" className="ac-btn ac-btn-primary" disabled={busy || !circles}>
                {busy ? '保存中…' : '保存准入策略'}
              </button>
            </div>

            {!circles ? (
              <p style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>加载策略配置中…</p>
            ) : (
              <div className="ac-form-grid is-top-aligned">
                <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                  <label className="ac-toggle-row">
                    <input
                      type="checkbox"
                      className="sw-switch"
                      checked={circles.enabled}
                      onChange={e => setCircles({ ...circles, enabled: e.target.checked })}
                    />
                    <span>启用「论坛（Forum）」社区功能</span>
                  </label>
                </div>

                <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                  <div className="ac-reg-box">
                    <div className="ac-reg-head">
                      <label style={{ margin: 0 }}>社区注册准入通道（支持多选组合兼容）</label>
                      <div className="ac-reg-presets">
                        <button type="button" className="ac-btn" onClick={() => setModes(['open', 'member_invite'])}>
                          开放 + 会员邀请
                        </button>
                        <button
                          type="button"
                          className="ac-btn"
                          onClick={() => setModes(['approval', 'member_invite'])}
                        >
                          审批 + 会员直通
                        </button>
                        <button
                          type="button"
                          className="ac-btn"
                          onClick={() => setModes(['invite_only', 'member_invite'])}
                        >
                          双通道纯邀请
                        </button>
                        <button type="button" className="ac-btn ac-btn-danger" onClick={() => setModes([])}>
                          暂停注册
                        </button>
                      </div>
                    </div>

                    <div className="ac-reg-matrix" role="group" aria-label="社区注册准入通道多选">
                      {CHANNELS.map(ch => {
                        const checked = activeModes.includes(ch.key)
                        return (
                          <button
                            key={ch.key}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            className={`ac-reg-card${checked ? ' is-checked' : ''}`}
                            onClick={() => toggleChannel(ch.key)}
                          >
                            <span className="ac-reg-check" aria-hidden="true">
                              {checked && <CheckIcon size={11} strokeWidth={2.2} />}
                            </span>
                            <span className="ac-reg-card-body">
                              <span className="ac-reg-card-top">
                                <strong>{ch.title}</strong>
                                <span className="ac-reg-tag">{ch.tag}</span>
                              </span>
                              <span className="ac-reg-card-desc">{ch.desc}</span>
                            </span>
                          </button>
                        )
                      })}
                    </div>

                    <div className={`ac-reg-summary${activeModes.length === 0 ? ' is-closed' : ''}`}>
                      {summarizeModes(activeModes)}
                    </div>
                  </div>
                </div>

                <div className="ac-field">
                  <label>默认会员邀请配额（人 · 0 = 纯凭邀请名额/券）</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    className="ac-input"
                    value={circles.defaultMemberInviteQuota ?? 5}
                    onChange={e =>
                      setCircles({
                        ...circles,
                        defaultMemberInviteQuota: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                      })
                    }
                  />
                  <span className="ac-field-hint">
                    未单独设额度的会员实时继承此值；设为 0 即需在山石市集兑换或晋阶获得名额。
                  </span>
                </div>

                <div className="ac-field">
                  <label>会员邀请链接有效天数（0 = 长期有效）</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    className="ac-input"
                    value={circles.memberInviteExpireDays ?? 7}
                    onChange={e =>
                      setCircles({
                        ...circles,
                        memberInviteExpireDays: Math.max(0, Math.min(365, Number(e.target.value) || 0)),
                      })
                    }
                  />
                </div>

                <div className="ac-field">
                  <label>单条链接可用人数上限（1–100）</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    className="ac-input"
                    value={circles.memberInviteMaxUsesPerLink ?? 10}
                    onChange={e =>
                      setCircles({
                        ...circles,
                        memberInviteMaxUsesPerLink: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                      })
                    }
                  />
                </div>

                <div className="ac-field">
                  <label>会员同时生效链接上限（1–100 条）</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    className="ac-input"
                    value={circles.memberInviteMaxActiveLinks ?? 20}
                    onChange={e =>
                      setCircles({
                        ...circles,
                        memberInviteMaxActiveLinks: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                      })
                    }
                  />
                </div>

                <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                  <label className="ac-toggle-row">
                    <input
                      type="checkbox"
                      className="sw-switch"
                      checked={circles.requireEmailVerification}
                      onChange={e =>
                        setCircles({ ...circles, requireEmailVerification: e.target.checked })
                      }
                    />
                    <span>强制邮箱验证（仅在 SMTP 启用时生效；未配置 SMTP 自动优雅降级）</span>
                  </label>
                </div>

                <div className="ac-field" style={{ gridColumn: '1 / -1' }}>
                  <div className="ac-voucher-section">
                    <div className="ac-voucher-section-head">
                      <label style={{ margin: 0 }}>
                        山石市集 · 邀请名额券联动状态
                      </label>
                      {onNavigate && (
                        <button
                          type="button"
                          className="ac-btn ac-voucher-head-btn"
                          onClick={() => onNavigate('economy-market/items')}
                        >
                          <span>前往道具市集货架</span> <ArrowRightIcon size={12} />
                        </button>
                      )}
                    </div>
                    <div className="ac-voucher-grid" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
                      {/* Invite Quota Voucher Card */}
                      <div className="ac-voucher-card">
                        <div className="ac-voucher-card-top">
                          <span className="ac-voucher-title">
                            <LinkChainIcon size={13} />
                            <strong>注册邀请名额 +1（邀请券）</strong>
                          </span>
                          <div className="ac-voucher-badges">
                            {inviteVoucherItem ? (
                              <>
                                <span
                                  className={`ac-voucher-badge${ecoEnabled && inviteVoucherItem.enabled ? ' is-accent' : ''}`}
                                >
                                  {ecoEnabled && inviteVoucherItem.enabled
                                    ? `已上架 · ${inviteVoucherItem.price} ${ecoSymbol}`
                                    : !ecoEnabled
                                      ? '经济系统已关闭'
                                      : '市集已下架'}
                                </span>
                                <span className="ac-voucher-badge">
                                  {inviteVoucherItem.monthlyLimit > 0
                                    ? `月限 ${inviteVoucherItem.monthlyLimit} 次`
                                    : '月不限购'}
                                </span>
                              </>
                            ) : (
                              <span className="ac-voucher-badge">invite_quota</span>
                            )}
                          </div>
                        </div>

                        <div
                          className={`ac-voucher-status${activeModes.length === 0 || !activeModes.includes('member_invite') ? ' is-locked' : ''}`}
                        >
                          {activeModes.length === 0 || !activeModes.includes('member_invite')
                            ? '当前未开启「会员邀请链接」注册通道：前台山石市集已自动锁止会员购买邀请名额，防止误扣山石。'
                            : (circles.defaultMemberInviteQuota ?? 5) === 0
                              ? `纯凭邀请券发链已就绪：会员默认 0 名额，需兑换/晋阶后在「我的邀请」生成 /i/ 链接；好友激活后邀友奖 +${economyCfg?.rewards?.inviteInviter ?? 30} / 受邀 +${economyCfg?.rewards?.inviteInvitee ?? 15} ${ecoSymbol}。`
                              : `邀请链路已闭环：会员默认拥有 ${circles.defaultMemberInviteQuota ?? 5} 个名额，用尽可在市集兑换；好友激活后邀友奖 +${economyCfg?.rewards?.inviteInviter ?? 30} / 受邀 +${economyCfg?.rewards?.inviteInvitee ?? 15} ${ecoSymbol}。`}
                        </div>

                        <div className="ac-voucher-actions">
                          <button
                            type="button"
                            className={`ac-btn${isPureInviteVoucherMode ? ' ac-btn-primary' : ''}`}
                            disabled={isPureInviteVoucherMode}
                            onClick={applyPureInviteVoucherPreset}
                          >
                            {isPureInviteVoucherMode
                              ? '当前已为纯凭邀请券模式 (默认=0)'
                              : '一键设为纯凭邀请券发链 (默认=0)'}
                          </button>
                          {onNavigate && (
                            <button
                              type="button"
                              className="ac-btn"
                              onClick={() => onNavigate('economy-market/items')}
                            >
                              <span>调整券价与上架</span> <ArrowRightIcon size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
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
                    <span>论坛、评论与留言墙的敏感词命中处置策略已统一收归「互动与风控 · 敏感词与审核」。</span>
                    <button
                      type="button"
                      className="ac-btn"
                      onClick={() => onNavigate('moderation-policy/policy')}
                    >
                      <span>前往审核策略</span> <ArrowRightIcon size={12} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </form>
      )}

      {subTab === 'invites' && <CirclesAdminView user={user} mode="invites" />}

      {subTab === 'oauth' && <OAuthAdminPanel />}
    </div>
  )
}
