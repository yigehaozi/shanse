import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../guestbook/shared'
import { PlusIcon, RefreshIcon, SlidersIcon, TrashIcon } from '../components/SwissIcons'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import type { EconomyBadgeTone, EconomyConfig, EconomyLevelTier } from '../economy/economyApi'
import { adminApi } from './adminApi'
import { ConfirmDialog } from './AdminModal'
import { AdminSubTabs } from './AdminSubTabs'

export type EconomyRulesSubTab = 'faucets' | 'sinks' | 'levels'

const MAX_ECONOMY_LEVELS = 50

const BADGE_TONE_OPTIONS: Array<{ value: EconomyBadgeTone; label: string }> = [
  { value: 'stone', label: '素石' },
  { value: 'mist', label: '精钛银' },
  { value: 'ridge', label: '陨铁朱缝' },
  { value: 'summit', label: '锻造赤铜' },
  { value: 'ink', label: '玄墨朱砂' },
  { value: 'vermilion', label: '朱砂孤印' },
  { value: 'gold', label: '鎏金山色' },
]

function normalizeDisplayTone(tone?: string): EconomyBadgeTone {
  if (tone === 'gold') return 'gold'
  if (tone === 'vermilion') return 'vermilion'
  if (tone === 'ink') return 'ink'
  if (tone === 'summit') return 'summit'
  if (tone === 'ridge') return 'ridge'
  if (tone === 'mist' || tone === 'pine') return 'mist'
  return 'stone'
}

export function EconomyRulesView({
  activeSubTab = 'faucets',
  onSubTabChange,
}: {
  activeSubTab?: EconomyRulesSubTab
  onSubTabChange?: (next: EconomyRulesSubTab) => void
}) {
  const [subTab, setSubTab] = useState<EconomyRulesSubTab>(activeSubTab)
  const [draft, setDraft] = useState<EconomyConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  useEffect(() => {
    setSubTab(activeSubTab)
  }, [activeSubTab])

  function switchTab(next: EconomyRulesSubTab) {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminApi<{ economy: EconomyConfig }>('/economy/settings')
      setDraft(res.economy)
    } catch {
      toast.error('加载产耗规则与等级配置失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function setReward<K extends keyof EconomyConfig['rewards']>(key: K, val: number) {
    setDraft(prev => (prev ? { ...prev, rewards: { ...prev.rewards, [key]: val } } : prev))
  }

  function setOnboardingField(patch: Partial<NonNullable<EconomyConfig['onboarding']>>) {
    setDraft(prev => {
      if (!prev) return prev
      const cur = prev.onboarding || {
        enabled: true,
        graduationBonus: 60,
        rewards: {
          onb_profile: 30,
          onb_checkin: 30,
          onb_blog_library: 30,
          onb_guestbook: 30,
          onb_forum_follow: 30,
          onb_forum_thread: 30,
          onb_shanshi_identity: 30,
          onb_arcade_play: 30,
        },
      }
      return {
        ...prev,
        onboarding: {
          ...cur,
          ...patch,
          rewards: { ...cur.rewards, ...(patch.rewards || {}) },
        },
      }
    })
  }

  function setOnboardingQuestReward(questKey: string, val: number) {
    setDraft(prev => {
      if (!prev) return prev
      const cur = prev.onboarding || { enabled: true, graduationBonus: 60, rewards: {} }
      return {
        ...prev,
        onboarding: {
          ...cur,
          rewards: { ...cur.rewards, [questKey]: val },
        },
      }
    })
  }

  function setSink<K extends keyof EconomyConfig['sinks']>(key: K, val: EconomyConfig['sinks'][K]) {
    setDraft(prev => (prev ? { ...prev, sinks: { ...prev.sinks, [key]: val } } : prev))
  }

  function setNotif<K extends keyof EconomyConfig['notifications']>(
    key: K,
    val: EconomyConfig['notifications'][K],
  ) {
    setDraft(prev => (prev ? { ...prev, notifications: { ...prev.notifications, [key]: val } } : prev))
  }

  function setUidMarket<K extends keyof NonNullable<EconomyConfig['uidMarket']>>(
    key: K,
    val: NonNullable<EconomyConfig['uidMarket']>[K],
  ) {
    setDraft(prev =>
      prev
        ? {
            ...prev,
            uidMarket: {
              enabled: prev.uidMarket?.enabled ?? true,
              minLevel: prev.uidMarket?.minLevel ?? 1,
              cooldownDays: prev.uidMarket?.cooldownDays ?? 7,
              allowSelfPickGlobal: prev.uidMarket?.allowSelfPickGlobal ?? true,
              [key]: val,
            },
          }
        : prev,
    )
  }

  function updateLevel(idx: number, patch: Partial<EconomyLevelTier>) {
    setDraft(prev => {
      if (!prev) return prev
      const next = prev.levels.map((lvl, i) => (i === idx ? { ...lvl, ...patch } : lvl))
      return { ...prev, levels: next }
    })
  }

  function addLevelTier() {
    setDraft(prev => {
      if (!prev || prev.levels.length >= MAX_ECONOMY_LEVELS) return prev
      const last = prev.levels[prev.levels.length - 1]
      const nextLv: EconomyLevelTier = {
        level: prev.levels.length + 1,
        nameZh: `新境${prev.levels.length + 1}`,
        nameEn: `Tier ${prev.levels.length + 1}`,
        minEarned: (last?.minEarned ?? 0) + 50000,
        upgradeCost: (last?.upgradeCost ?? 0) + 5000,
        dailyCap: (last?.dailyCap ?? 550) + 25,
        itemDiscountPct: Math.min(50, (last?.itemDiscountPct ?? 50)),
        tipMaxAmount: (last?.tipMaxAmount ?? 100000) + 10000,
        bonusInviteQuota: 1,
        bonusCircleQuota: 0,
        freeMakeupsPerMonth: last?.freeMakeupsPerMonth ?? 5,
        waiveTipBurn: true,
        customSealEligible: true,
        badgeTone: 'gold',
      }
      return { ...prev, levels: [...prev.levels, nextLv] }
    })
  }

  function removeLevelTier(idx: number) {
    setDraft(prev => {
      if (!prev || prev.levels.length <= 1 || idx === 0) return prev
      return { ...prev, levels: prev.levels.filter((_, i) => i !== idx) }
    })
  }

  async function save() {
    if (!draft) return
    setSaving(true)
    try {
      const res = await adminApi<{ economy: EconomyConfig }>('/economy/settings', {
        method: 'PUT',
        body: JSON.stringify({
          economy: {
            enabled: draft.enabled,
            currencyNameZh: draft.currencyNameZh,
            currencyNameEn: draft.currencyNameEn,
            currencySymbol: draft.currencySymbol,
            currencyUnitZh: draft.currencyUnitZh,
            timezone: draft.timezone,
            rewards: draft.rewards,
            sinks: draft.sinks,
            notifications: draft.notifications,
            uidMarket: draft.uidMarket,
            onboarding: draft.onboarding,
            levels: draft.levels,
          },
        }),
      })
      setDraft(res.economy)
      toast.success('山石产耗规则与等级阶梯已保存并即时热生效')
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function resetDefaults() {
    setSaving(true)
    try {
      const res = await adminApi<{ economy: EconomyConfig }>('/economy/settings', {
        method: 'PUT',
        body: JSON.stringify({ reset: true }),
      })
      setDraft(res.economy)
      setResetOpen(false)
      toast.success('已恢复全套山石经济默认参数')
    } catch {
      toast.error('恢复默认失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !draft) {
    return (
      <div className="ac-panel">
        <p style={{ color: 'var(--muted)' }}>正在加载动态规则配置…</p>
      </div>
    )
  }

  if (!draft) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="ac-panel">
        <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <SlidersIcon size={15} />
            <h2>产耗规则与成长等级动态热配</h2>
            <span className="ac-badge ac-badge-muted">全参数零硬编码</span>
          </div>
          <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="ac-btn" onClick={() => setResetOpen(true)} disabled={saving}>
              <RefreshIcon size={12} /> 恢复默认
            </button>
            <button type="button" className="ac-btn ac-btn-primary" onClick={() => void save()} disabled={saving}>
              {saving ? '保存中…' : '保存并立即生效'}
            </button>
          </div>
        </div>

        <AdminSubTabs
          active={subTab}
          onChange={switchTab}
          ariaLabel="规则配置分区"
          items={[
            { id: 'faucets', label: '基础与产出水龙头' },
            { id: 'sinks', label: '互动消耗、靓号策略与通知' },
            { id: 'levels', label: `成长等级阶梯 (LV.1–LV.${draft.levels.length})` },
          ]}
        />

        {/* SUBTAB 1: BASE & FAUCETS */}
        {subTab === 'faucets' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 16 }}>
            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.9rem' }}>基础货币定义与系统总控</h3>
              <div className="ac-form-grid">
                <div className="ac-field ac-field-full">
                  <label>系统总开关</label>
                  <label className={`ac-check-box${draft.enabled ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={e => setDraft({ ...draft, enabled: e.target.checked })}
                    />
                    <span>{draft.enabled ? '已启用山石经济体系' : '已全局暂停'}</span>
                  </label>
                </div>
                <div className="ac-field">
                  <label>货币中文名</label>
                  <input
                    className="ac-input"
                    value={draft.currencyNameZh}
                    onChange={e => setDraft({ ...draft, currencyNameZh: e.target.value })}
                  />
                </div>
                <div className="ac-field">
                  <label>货币英文名</label>
                  <input
                    className="ac-input"
                    value={draft.currencyNameEn}
                    onChange={e => setDraft({ ...draft, currencyNameEn: e.target.value })}
                  />
                </div>
                <div className="ac-field">
                  <label>缩写符号</label>
                  <input
                    className="ac-input"
                    value={draft.currencySymbol}
                    onChange={e => setDraft({ ...draft, currencySymbol: e.target.value.toUpperCase() })}
                  />
                </div>
                <div className="ac-field">
                  <label>中文量词</label>
                  <input
                    className="ac-input"
                    value={draft.currencyUnitZh}
                    onChange={e => setDraft({ ...draft, currencyUnitZh: e.target.value })}
                  />
                </div>
                <div className="ac-field ac-field-full">
                  <label>结算业务时区 (IANA)</label>
                  <input
                    className="ac-input"
                    value={draft.timezone}
                    onChange={e => setDraft({ ...draft, timezone: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div style={{ paddingTop: 14, borderTop: '1px solid var(--line)' }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.9rem' }}>产出激励规则与反刷单限额</h3>
              <div className="ac-form-grid">
                {(
                  [
                    ['registerBonus', '新用户激活欢迎礼'],
                    ['checkinDay1_2', '签到（连签 1–2 天）'],
                    ['checkinDay3_6', '签到（连签 3–6 天）'],
                    ['checkinDay7', '签到（满 7 天周期）'],
                    ['postComment', '博客评论奖励'],
                    ['postCommentMinChars', '评论最少有效字数'],
                    ['postCommentDailyMax', '评论每日奖励次数'],
                    ['postCommentPerPostMax', '单篇评论奖励次数'],
                    ['circleThread', '论坛发主题奖励'],
                    ['circleThreadMinChars', '发帖最少有效字数'],
                    ['circleThreadDailyMax', '发帖每日奖励次数'],
                    ['circleReply', '论坛回复奖励'],
                    ['circleReplyMinChars', '回复最少有效字数'],
                    ['circleReplyDailyMax', '回复每日奖励次数'],
                    ['circleReplyPerThreadMax', '单帖回复奖励次数'],
                    ['replyReceived', '主题被回复奖励'],
                    ['replyReceivedPerThreadCap', '单帖被回复上限'],
                    ['reactionReceived', '内容获表态奖励'],
                    ['reactionReceivedDailyCap', '获表态每日上限'],
                    ['qaAccepted', '问答被采纳奖励'],
                    ['threadFeatured', '主题被加精奖励'],
                    ['guestbookPost', '留言墙有效留言'],
                    ['guestbookWeeklyMax', '留言每周奖励次数'],
                    ['inviteInviter', '邀友成功（邀请人）'],
                    ['inviteInvitee', '邀友成功（受邀人）'],
                    ['defaultDailyEarnedCap', '基础日互动获石上限'],
                  ] as Array<[keyof EconomyConfig['rewards'], string]>
                ).map(([key, label]) => (
                  <div className="ac-field" key={key}>
                    <label>{label}</label>
                    <input
                      type="number"
                      className="ac-input"
                      value={draft.rewards[key]}
                      onChange={e => setReward(key, Number(e.target.value))}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div style={{ paddingTop: 14, borderTop: '1px solid var(--line)' }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.9rem' }}>
                全站新手启程任务（每项一次性奖励，不占每日获石上限；全通关颁授专属 3D 勋章与动态头像框）
              </h3>
              <div className="ac-form-grid">
                <div className="ac-field">
                  <label>开启新手启程任务</label>
                  <label className={`ac-check-box${(draft.onboarding?.enabled ?? true) ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.onboarding?.enabled ?? true}
                      onChange={e => setOnboardingField({ enabled: e.target.checked })}
                    />
                    <span>{(draft.onboarding?.enabled ?? true) ? '已开启' : '已暂停'}</span>
                  </label>
                </div>
                <div className="ac-field">
                  <label>全通关毕业加赠山石（SS）</label>
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    className="ac-input"
                    value={draft.onboarding?.graduationBonus ?? 60}
                    onChange={e => setOnboardingField({ graduationBonus: Number(e.target.value) })}
                  />
                </div>
                {(
                  [
                    ['onb_profile', '01 完善个人名片'],
                    ['onb_checkin', '02 首次每日签到'],
                    ['onb_blog_library', '03 专栏书签或评论'],
                    ['onb_guestbook', '04 留言墙留痕'],
                    ['onb_forum_follow', '05 关注板块或创作者'],
                    ['onb_forum_thread', '06 发表首篇主题'],
                    ['onb_shanshi_identity', '07 佩戴勋章或市集首兑'],
                    ['onb_arcade_play', '08 初探山石游艺'],
                  ] as Array<[string, string]>
                ).map(([qKey, qLabel]) => (
                  <div className="ac-field" key={qKey}>
                    <label>{qLabel}</label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      className="ac-input"
                      value={draft.onboarding?.rewards?.[qKey] ?? 30}
                      onChange={e => setOnboardingQuestReward(qKey, Number(e.target.value))}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 2: SINKS, UID MARKET POLICY & NOTIFICATIONS */}
        {subTab === 'sinks' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 16 }}>
            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.9rem' }}>社区流通与互动消耗（道具售价与「道具市集」双向同步）</h3>
              <div className="ac-switch-grid ac-switch-grid-3">
                <div className="ac-field">
                  <label>开启「赠山石」打赏</label>
                  <label className={`ac-check-box${draft.sinks.tipEnabled ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.sinks.tipEnabled}
                      onChange={e => setSink('tipEnabled', e.target.checked)}
                    />
                    <span>{draft.sinks.tipEnabled ? '已开启' : '已关闭'}</span>
                  </label>
                </div>
                <div className="ac-field">
                  <label>开启问答悬赏</label>
                  <label className={`ac-check-box${draft.sinks.bountyEnabled ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.sinks.bountyEnabled}
                      onChange={e => setSink('bountyEnabled', e.target.checked)}
                    />
                    <span>{draft.sinks.bountyEnabled ? '已开启' : '已关闭'}</span>
                  </label>
                </div>
                <div className="ac-field">
                  <label>开启资源帖付费解锁</label>
                  <label className={`ac-check-box${draft.sinks.resourceUnlockEnabled ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.sinks.resourceUnlockEnabled}
                      onChange={e => setSink('resourceUnlockEnabled', e.target.checked)}
                    />
                    <span>{draft.sinks.resourceUnlockEnabled ? '已开启' : '已关闭'}</span>
                  </label>
                </div>
              </div>

              <div className="ac-form-grid">
                <div className="ac-field">
                  <label>打赏通缩销毁率 (%)</label>
                  <input
                    type="number"
                    className="ac-input"
                    value={draft.sinks.tipBurnRatePct}
                    onChange={e => setSink('tipBurnRatePct', Number(e.target.value))}
                  />
                </div>
                <div className="ac-field">
                  <label>资源创作者分成 (%)</label>
                  <input
                    type="number"
                    className="ac-input"
                    value={draft.sinks.resourceUnlockCreatorSharePct}
                    onChange={e => setSink('resourceUnlockCreatorSharePct', Number(e.target.value))}
                  />
                </div>
                <div className="ac-field">
                  <label>悬赏最小额 / 最大额</label>
                  <div className="ac-range-row">
                    <input
                      type="number"
                      className="ac-input"
                      value={draft.sinks.bountyMin}
                      onChange={e => setSink('bountyMin', Number(e.target.value))}
                    />
                    <input
                      type="number"
                      className="ac-input"
                      value={draft.sinks.bountyMax}
                      onChange={e => setSink('bountyMax', Number(e.target.value))}
                    />
                  </div>
                </div>
                <div className="ac-field">
                  <label>资源解锁最低 / 最高价</label>
                  <div className="ac-range-row">
                    <input
                      type="number"
                      className="ac-input"
                      value={draft.sinks.resourceUnlockMin}
                      onChange={e => setSink('resourceUnlockMin', Number(e.target.value))}
                    />
                    <input
                      type="number"
                      className="ac-input"
                      value={draft.sinks.resourceUnlockMax}
                      onChange={e => setSink('resourceUnlockMax', Number(e.target.value))}
                    />
                  </div>
                </div>
                <div className="ac-field">
                  <label>擦亮冷却（小时）</label>
                  <input
                    type="number"
                    className="ac-input"
                    value={draft.sinks.bumpThreadCooldownHours}
                    onChange={e => setSink('bumpThreadCooldownHours', Number(e.target.value))}
                  />
                </div>
                <div className="ac-field">
                  <label>高亮默认持续（小时）</label>
                  <input
                    type="number"
                    className="ac-input"
                    value={draft.sinks.highlightDurationHours}
                    onChange={e => setSink('highlightDurationHours', Number(e.target.value))}
                  />
                </div>
                <div className="ac-field">
                  <label>每月付费补签上限</label>
                  <input
                    type="number"
                    className="ac-input"
                    value={draft.sinks.makeupCheckinMonthlyMax}
                    onChange={e => setSink('makeupCheckinMonthlyMax', Number(e.target.value))}
                  />
                </div>
                <div className="ac-field">
                  <label>用户名修改冷却（天）</label>
                  <input
                    type="number"
                    className="ac-input"
                    value={draft.sinks.changeUsernameCooldownDays}
                    onChange={e => setSink('changeUsernameCooldownDays', Number(e.target.value))}
                  />
                </div>
                <div className="ac-field ac-field-full">
                  <label>印章字数范围（最少 / 最多）</label>
                  <div className="ac-range-row">
                    <input
                      type="number"
                      className="ac-input"
                      value={draft.sinks.customSealMinChars}
                      onChange={e => setSink('customSealMinChars', Number(e.target.value))}
                    />
                    <input
                      type="number"
                      className="ac-input"
                      value={draft.sinks.customSealMaxChars}
                      onChange={e => setSink('customSealMaxChars', Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div style={{ paddingTop: 14, borderTop: '1px solid var(--line)' }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.9rem' }}>UID 靓号阁全局准入策略（具体号码标价请在「UID 靓号库」配置）</h3>
              <div className="ac-switch-grid">
                <div className="ac-field">
                  <label>开放前台「UID 靓号阁」</label>
                  <label className={`ac-check-box${draft.uidMarket?.enabled !== false ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.uidMarket?.enabled ?? true}
                      onChange={e => setUidMarket('enabled', e.target.checked)}
                    />
                    <span>{draft.uidMarket?.enabled !== false ? '已开放购号' : '已暂停'}</span>
                  </label>
                </div>
                <div className="ac-field">
                  <label>开放「规则自助选号」查号台</label>
                  <label className={`ac-check-box${draft.uidMarket?.allowSelfPickGlobal !== false ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.uidMarket?.allowSelfPickGlobal ?? true}
                      onChange={e => setUidMarket('allowSelfPickGlobal', e.target.checked)}
                    />
                    <span>{draft.uidMarket?.allowSelfPickGlobal !== false ? '已开放' : '仅售精选货架'}</span>
                  </label>
                </div>
              </div>
              <div className="ac-form-grid">
                <div className="ac-field">
                  <label>购置靓号最低境界等级 (LV)</label>
                  <input
                    type="number"
                    min={1}
                    max={MAX_ECONOMY_LEVELS}
                    className="ac-input"
                    value={draft.uidMarket?.minLevel ?? 1}
                    onChange={e => setUidMarket('minLevel', Number(e.target.value))}
                  />
                </div>
                <div className="ac-field">
                  <label>再次购买换号冷却（天，0 不限）</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    className="ac-input"
                    value={draft.uidMarket?.cooldownDays ?? 7}
                    onChange={e => setUidMarket('cooldownDays', Number(e.target.value))}
                  />
                </div>
              </div>
            </div>

            <div style={{ paddingTop: 14, borderTop: '1px solid var(--line)' }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.9rem' }}>邮件防轰炸与周一账单周报</h3>
              <div className="ac-switch-grid">
                <div className="ac-field">
                  <label>高价值收石即时邮件</label>
                  <label className={`ac-check-box${draft.notifications.emailInstantEnabled ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.notifications.emailInstantEnabled}
                      onChange={e => setNotif('emailInstantEnabled', e.target.checked)}
                    />
                    <span>{draft.notifications.emailInstantEnabled ? '已启用' : '已关闭'}</span>
                  </label>
                </div>
                <div className="ac-field">
                  <label>周一山石账单摘要邮件</label>
                  <label className={`ac-check-box${draft.notifications.emailWeeklyDigestEnabled ? ' is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.notifications.emailWeeklyDigestEnabled}
                      onChange={e => setNotif('emailWeeklyDigestEnabled', e.target.checked)}
                    />
                    <span>{draft.notifications.emailWeeklyDigestEnabled ? '已启用' : '已关闭'}</span>
                  </label>
                </div>
              </div>
              <div className="ac-form-grid">
                <div className="ac-field">
                  <label>即时邮件触发最低额 ({draft.currencySymbol})</label>
                  <input
                    type="number"
                    className="ac-input"
                    value={draft.notifications.emailInstantMinAmount}
                    onChange={e => setNotif('emailInstantMinAmount', Number(e.target.value))}
                  />
                </div>
                <div className="ac-field">
                  <label>即时邮件冷却间隔（分钟）</label>
                  <input
                    type="number"
                    className="ac-input"
                    value={draft.notifications.emailInstantCooldownMinutes}
                    onChange={e => setNotif('emailInstantCooldownMinutes', Number(e.target.value))}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 3: DYNAMIC LEVEL LADDER */}
        {subTab === 'levels' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <span style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                支持自由增删等级（1–{MAX_ECONOMY_LEVELS} 级）、修改称号、徽章风格、累计修为门槛、主动耗石晋阶成本与每级特权。保存后自动按修为排序生效。
              </span>
              <button type="button" className="ac-btn" onClick={addLevelTier} disabled={draft.levels.length >= MAX_ECONOMY_LEVELS}>
                <PlusIcon size={12} /> 新增等级
              </button>
            </div>
            <div className="ac-table-wrap ac-eco-levels-wrap">
              <table className="ac-table ac-eco-levels-table">
                <thead>
                  <tr>
                    <th>LV</th>
                    <th>中文称号</th>
                    <th>英文称号</th>
                    <th>徽章风格</th>
                    <th>累计门槛</th>
                    <th>晋阶消耗</th>
                    <th>日上限</th>
                    <th>道具折%</th>
                    <th>打赏上限</th>
                    <th>删</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.levels.map((lvl, idx) => (
                    <tr key={`${lvl.level}-${idx}`}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, whiteSpace: 'nowrap' }}>LV.{idx + 1}</td>
                      <td>
                        <input
                          className="ac-input"
                          style={{ width: 82 }}
                          value={lvl.nameZh}
                          onChange={e => updateLevel(idx, { nameZh: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          className="ac-input"
                          style={{ width: 92 }}
                          value={lvl.nameEn}
                          onChange={e => updateLevel(idx, { nameEn: e.target.value })}
                        />
                      </td>
                      <td>
                        <div style={{ width: 108 }}>
                          <SwissSelect
                            size="sm"
                            value={normalizeDisplayTone(lvl.badgeTone)}
                            options={BADGE_TONE_OPTIONS}
                            onChange={val => updateLevel(idx, { badgeTone: val as EconomyBadgeTone })}
                            ariaLabel={`LV.${idx + 1} 徽章风格`}
                          />
                        </div>
                      </td>
                      <td>
                        <input
                          type="number"
                          className="ac-input"
                          style={{ width: 92 }}
                          disabled={idx === 0}
                          value={lvl.minEarned}
                          onChange={e => updateLevel(idx, { minEarned: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="ac-input"
                          style={{ width: 86 }}
                          disabled={idx === 0}
                          value={lvl.upgradeCost}
                          onChange={e => updateLevel(idx, { upgradeCost: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="ac-input"
                          style={{ width: 72 }}
                          value={lvl.dailyCap}
                          onChange={e => updateLevel(idx, { dailyCap: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="ac-input"
                          style={{ width: 64 }}
                          value={lvl.itemDiscountPct}
                          onChange={e => updateLevel(idx, { itemDiscountPct: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="ac-input"
                          style={{ width: 86 }}
                          value={lvl.tipMaxAmount}
                          onChange={e => updateLevel(idx, { tipMaxAmount: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        {idx > 0 ? (
                          <button
                            type="button"
                            className="ac-btn ac-btn-danger"
                            onClick={() => removeLevelTier(idx)}
                            aria-label="删除等级"
                          >
                            <TrashIcon size={12} />
                          </button>
                        ) : (
                          <span style={{ color: 'var(--muted)', fontSize: '0.75rem' }}>锚点</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={resetOpen}
        title="恢复山石经济全部默认规则？"
        message="此操作会将所有产出分值、消耗定价、商品货架、勋章参数、游艺概率与成长等级阶梯重置为出厂默认值，不影响已有用户的历史余额与账本。"
        confirmLabel="确认恢复默认"
        danger
        onClose={() => setResetOpen(false)}
        onConfirm={() => void resetDefaults()}
      />
    </div>
  )
}
