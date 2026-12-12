import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarIcon,
  CheckIcon,
  CloseIcon,
  DebateScaleIcon,
  PlusIcon,
  PollBarsIcon,
  RefreshIcon,
  ResourceBoxIcon,
} from '../components/SwissIcons'
import {
  DEFAULT_THREAD_TYPES_CONFIG,
  type EventModeConfig,
  type ResourceCategoryConfig,
  type ResourcePricingConfig,
  type ResourcePricingTone,
  type ThreadKind,
  type ThreadTypesConfig,
} from '../circles/circlesApi'
import { primeThreadTypesConfig } from '../circles/useThreadTypesConfig'
import { adminApi, type AdminSettings } from './adminApi'

const KIND_META: Array<{
  key: ThreadKind
  label: string
  desc: string
  required?: boolean
}> = [
  { key: 'discussion', label: '讨论', desc: '通用 Markdown 图文讨论帖（保底常驻）', required: true },
  { key: 'question', label: '问答', desc: '支持采纳最佳答案的提问帖' },
  { key: 'showcase', label: '作品展示', desc: '项目、界面与摄影作品分享' },
  { key: 'poll', label: '投票', desc: '单/多选、截止时间、投前隐藏与匿名投票' },
  { key: 'resource', label: '资源分享', desc: '外链直达、自定义分类/费用与适用平台' },
  { key: 'event', label: '活动报名', desc: '日程、地点、原子名额防超卖与报名墙' },
  { key: 'debate', label: '观点辩论', desc: '正反方 PK 拔河条与楼层立场徽标' },
  { key: 'announcement', label: '公告', desc: '仅总版主、版主与站务可发布的置顶公告' },
]

const TONE_OPTIONS: Array<{ value: ResourcePricingTone; label: string }> = [
  { value: 'neutral', label: '默认中性' },
  { value: 'ok', label: '语义绿（免费/开源）' },
  { value: 'accent', label: '朱砂高亮（限免/推荐）' },
  { value: 'warn', label: '琥珀提示' },
]

function makeUniqueKey(prefix: string, existing: string[]): string {
  const used = new Set(existing.map((s) => s.toLowerCase()))
  let n = existing.length + 1
  while (used.has(`${prefix}_${n}`)) n += 1
  return `${prefix}_${n}`
}

function moveArrayItem<T>(list: T[], idx: number, delta: -1 | 1): T[] {
  const target = idx + delta
  if (target < 0 || target >= list.length) return list
  const next = [...list]
  const [item] = next.splice(idx, 1)
  next.splice(target, 0, item)
  return next
}

export function ThreadTypesAdminPanel() {
  const [circles, setCircles] = useState<NonNullable<AdminSettings['circles']> | null>(null)
  const [cfg, setCfg] = useState<ThreadTypesConfig>(DEFAULT_THREAD_TYPES_CONFIG)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [newPlatform, setNewPlatform] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    void adminApi<{ settings: AdminSettings }>('/settings')
      .then((res) => {
        if (!active) return
        if (res.settings.circles) {
          setCircles(res.settings.circles)
          if (res.settings.circles.threadTypes) {
            setCfg(res.settings.circles.threadTypes)
          }
        }
      })
      .catch(() => {
        if (active) toast.error('无法加载帖子类型配置')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const toggleKind = (kind: ThreadKind) => {
    if (kind === 'discussion') return
    setCfg((prev) => {
      const has = prev.enabledKinds.includes(kind)
      const next = has
        ? prev.enabledKinds.filter((k) => k !== kind)
        : [...prev.enabledKinds, kind]
      return { ...prev, enabledKinds: next }
    })
  }

  const handleAddPlatform = () => {
    const clean = newPlatform.trim().slice(0, 24)
    if (!clean) return
    if (cfg.resource.platformPresets.some((p) => p.toLowerCase() === clean.toLowerCase())) {
      setNewPlatform('')
      return
    }
    if (cfg.resource.platformPresets.length >= 20) {
      toast.error('最多设置 20 个常用平台标签')
      return
    }
    setCfg((prev) => ({
      ...prev,
      resource: {
        ...prev.resource,
        platformPresets: [...prev.resource.platformPresets, clean],
      },
    }))
    setNewPlatform('')
  }

  const handleResetDefaults = () => {
    setCfg(structuredClone(DEFAULT_THREAD_TYPES_CONFIG))
    toast.success('已还原为默认配置，点击「保存配置」生效')
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (saving || !circles) return

    // Client-side sanity checks before API submit
    const checkList = (
      items: Array<{ key: string; labelZh: string }>,
      name: string,
    ): string | null => {
      if (items.length === 0) return `${name}至少保留 1 项`
      const seen = new Set<string>()
      for (const it of items) {
        const k = it.key.trim().toLowerCase()
        if (!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(k)) {
          return `${name}键值「${it.key}」仅支持小写字母、数字、下划线或短横线`
        }
        if (!it.labelZh.trim()) return `${name}中键值「${k}」的中文名称不能为空`
        if (seen.has(k)) return `${name}存在重复键值「${k}」`
        seen.add(k)
      }
      return null
    }

    const errCat = checkList(cfg.resource.categories, '资源分类')
    if (errCat) return toast.error(errCat)
    const errPr = checkList(cfg.resource.pricings, '授权/费用')
    if (errPr) return toast.error(errPr)
    const errMode = checkList(cfg.event.modes, '活动形式')
    if (errMode) return toast.error(errMode)

    setSaving(true)
    try {
      const res = await adminApi<{ settings: AdminSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          circles: {
            ...circles,
            threadTypes: cfg,
          },
        }),
      })
      if (res.settings.circles) {
        setCircles(res.settings.circles)
        if (res.settings.circles.threadTypes) {
          setCfg(res.settings.circles.threadTypes)
          primeThreadTypesConfig(res.settings.circles.threadTypes)
        }
      }
      toast.success('帖子类型与自定义字段配置已保存，前台立即生效')
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存配置失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="ac-panel-body" style={{ padding: 24, color: 'var(--muted)' }}>
        正在加载帖子类型与字段配置…
      </div>
    )
  }

  return (
    <form className="ac-tt-form" onSubmit={(e) => void handleSave(e)}>
      <div className="ac-tt-topbar">
        <div className="ac-tt-intro">
          <h3>论坛帖子类型总开关与结构化字段配置</h3>
          <p>
            可按站点定位自由启停帖子类型，并自定义资源分享分类/费用与常用平台、投票规则、活动形式与辩论立场。保存后前台发帖页、展示卡片及后端校验同步生效；停用或删改选项不会破坏历史帖子展示。
          </p>
        </div>
        <div className="ac-tt-top-actions">
          <button type="button" className="ac-btn" onClick={handleResetDefaults} disabled={saving}>
            <RefreshIcon size={12} />
            <span>恢复默认</span>
          </button>
          <button type="submit" className="ac-btn ac-btn-primary" disabled={saving}>
            <CheckIcon size={12} />
            <span>{saving ? '保存中…' : '保存配置'}</span>
          </button>
        </div>
      </div>

      {/* 1. Enabled Kinds Matrix */}
      <section className="ac-tt-section">
        <header className="ac-tt-sec-head">
          <strong>01 // 全站启用的帖子类型</strong>
          <span>已启用 {cfg.enabledKinds.length} / {KIND_META.length} 种</span>
        </header>
        <div className="ac-tt-kinds-grid">
          {KIND_META.map((item) => {
            const active = cfg.enabledKinds.includes(item.key)
            return (
              <button
                key={item.key}
                type="button"
                className={`ac-tt-kind-card${active ? ' is-active' : ''}`}
                disabled={item.required}
                onClick={() => toggleKind(item.key)}
              >
                <div className="ac-tt-kind-top">
                  <span className="ac-tt-kind-title">
                    {item.key === 'poll' && <PollBarsIcon size={13} />}
                    {item.key === 'resource' && <ResourceBoxIcon size={13} />}
                    {item.key === 'event' && <CalendarIcon size={13} />}
                    {item.key === 'debate' && <DebateScaleIcon size={13} />}
                    <strong>{item.label}</strong>
                  </span>
                  <span className={`ac-tt-state-tag${active ? ' is-on' : ''}`}>
                    {item.required ? '常驻' : active ? '已启用' : '已停用'}
                  </span>
                </div>
                <span className="ac-tt-kind-desc">{item.desc}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* 2. Resource Share Configurable Fields */}
      <section className="ac-tt-section">
        <header className="ac-tt-sec-head">
          <strong className="ac-tt-sec-title">
            <ResourceBoxIcon size={14} />
            <span>02 // 资源分享（Resource）字段与下拉选项</span>
          </strong>
          <span>支持增删改排序与徽标色调</span>
        </header>

        {/* 2a. Resource Categories */}
        <div className="ac-tt-subblock">
          <div className="ac-tt-subhead">
            <span className="ac-tt-sublabel">资源分类（{cfg.resource.categories.length}/24）</span>
            <button
              type="button"
              className="ac-btn ac-btn-sm"
              disabled={cfg.resource.categories.length >= 24}
              onClick={() =>
                setCfg((prev) => ({
                  ...prev,
                  resource: {
                    ...prev.resource,
                    categories: [
                      ...prev.resource.categories,
                      {
                        key: makeUniqueKey(
                          'cat',
                          prev.resource.categories.map((c) => c.key),
                        ),
                        labelZh: '新分类',
                        labelEn: 'New Category',
                      },
                    ],
                  },
                }))
              }
            >
              <PlusIcon size={11} />
              <span>添加分类</span>
            </button>
          </div>
          <div className="ac-tt-list">
            {cfg.resource.categories.map((cat, idx) => (
              <div key={`rcat-${idx}`} className="ac-tt-row is-cat">
                <input
                  type="text"
                  className="ac-tt-input is-mono"
                  value={cat.key}
                  maxLength={32}
                  placeholder="键值 (如 ai_tool)"
                  aria-label="分类键值"
                  onChange={(e) => {
                    const val = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '')
                    setCfg((prev) => ({
                      ...prev,
                      resource: {
                        ...prev.resource,
                        categories: prev.resource.categories.map((c, i) =>
                          i === idx ? { ...c, key: val } : c,
                        ),
                      },
                    }))
                  }}
                />
                <input
                  type="text"
                  className="ac-tt-input"
                  value={cat.labelZh}
                  maxLength={32}
                  placeholder="中文名称"
                  aria-label="分类中文名称"
                  onChange={(e) =>
                    setCfg((prev) => ({
                      ...prev,
                      resource: {
                        ...prev.resource,
                        categories: prev.resource.categories.map((c, i) =>
                          i === idx ? { ...c, labelZh: e.target.value } : c,
                        ),
                      },
                    }))
                  }
                />
                <input
                  type="text"
                  className="ac-tt-input"
                  value={cat.labelEn}
                  maxLength={40}
                  placeholder="English Label"
                  aria-label="分类英文名称"
                  onChange={(e) =>
                    setCfg((prev) => ({
                      ...prev,
                      resource: {
                        ...prev.resource,
                        categories: prev.resource.categories.map((c, i) =>
                          i === idx ? { ...c, labelEn: e.target.value } : c,
                        ),
                      },
                    }))
                  }
                />
                <div className="ac-tt-row-ops">
                  <button
                    type="button"
                    className="ac-tt-ico-btn"
                    disabled={idx === 0}
                    title="上移"
                    aria-label="上移"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        resource: {
                          ...prev.resource,
                          categories: moveArrayItem<ResourceCategoryConfig>(prev.resource.categories, idx, -1),
                        },
                      }))
                    }
                  >
                    <ArrowUpIcon size={12} />
                  </button>
                  <button
                    type="button"
                    className="ac-tt-ico-btn"
                    disabled={idx === cfg.resource.categories.length - 1}
                    title="下移"
                    aria-label="下移"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        resource: {
                          ...prev.resource,
                          categories: moveArrayItem<ResourceCategoryConfig>(prev.resource.categories, idx, 1),
                        },
                      }))
                    }
                  >
                    <ArrowDownIcon size={12} />
                  </button>
                  <button
                    type="button"
                    className="ac-tt-ico-btn is-danger"
                    disabled={cfg.resource.categories.length <= 1}
                    title="删除"
                    aria-label="删除"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        resource: {
                          ...prev.resource,
                          categories: prev.resource.categories.filter((_, i) => i !== idx),
                        },
                      }))
                    }
                  >
                    <CloseIcon size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2b. Resource Pricings */}
        <div className="ac-tt-subblock">
          <div className="ac-tt-subhead">
            <span className="ac-tt-sublabel">授权 / 费用（{cfg.resource.pricings.length}/16）</span>
            <button
              type="button"
              className="ac-btn ac-btn-sm"
              disabled={cfg.resource.pricings.length >= 16}
              onClick={() =>
                setCfg((prev) => ({
                  ...prev,
                  resource: {
                    ...prev.resource,
                    pricings: [
                      ...prev.resource.pricings,
                      {
                        key: makeUniqueKey(
                          'tier',
                          prev.resource.pricings.map((p) => p.key),
                        ),
                        labelZh: '新授权项',
                        labelEn: 'Custom Tier',
                        tone: 'neutral',
                      },
                    ],
                  },
                }))
              }
            >
              <PlusIcon size={11} />
              <span>添加费用项</span>
            </button>
          </div>
          <div className="ac-tt-list">
            {cfg.resource.pricings.map((pr, idx) => (
              <div key={`rpr-${idx}`} className="ac-tt-row is-pricing">
                <input
                  type="text"
                  className="ac-tt-input is-mono"
                  value={pr.key}
                  maxLength={32}
                  placeholder="键值 (如 one_time)"
                  aria-label="费用键值"
                  onChange={(e) => {
                    const val = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '')
                    setCfg((prev) => ({
                      ...prev,
                      resource: {
                        ...prev.resource,
                        pricings: prev.resource.pricings.map((p, i) => (i === idx ? { ...p, key: val } : p)),
                      },
                    }))
                  }}
                />
                <input
                  type="text"
                  className="ac-tt-input"
                  value={pr.labelZh}
                  maxLength={32}
                  placeholder="中文名称"
                  aria-label="费用中文名称"
                  onChange={(e) =>
                    setCfg((prev) => ({
                      ...prev,
                      resource: {
                        ...prev.resource,
                        pricings: prev.resource.pricings.map((p, i) =>
                          i === idx ? { ...p, labelZh: e.target.value } : p,
                        ),
                      },
                    }))
                  }
                />
                <input
                  type="text"
                  className="ac-tt-input"
                  value={pr.labelEn}
                  maxLength={40}
                  placeholder="English Label"
                  aria-label="费用英文名称"
                  onChange={(e) =>
                    setCfg((prev) => ({
                      ...prev,
                      resource: {
                        ...prev.resource,
                        pricings: prev.resource.pricings.map((p, i) =>
                          i === idx ? { ...p, labelEn: e.target.value } : p,
                        ),
                      },
                    }))
                  }
                />
                <SwissSelect
                  ariaLabel="徽标色调"
                  value={pr.tone}
                  onChange={(v) =>
                    setCfg((prev) => ({
                      ...prev,
                      resource: {
                        ...prev.resource,
                        pricings: prev.resource.pricings.map((p, i) =>
                          i === idx ? { ...p, tone: v as ResourcePricingTone } : p,
                        ),
                      },
                    }))
                  }
                  options={TONE_OPTIONS}
                />
                <div className="ac-tt-row-ops">
                  <button
                    type="button"
                    className="ac-tt-ico-btn"
                    disabled={idx === 0}
                    title="上移"
                    aria-label="上移"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        resource: {
                          ...prev.resource,
                          pricings: moveArrayItem<ResourcePricingConfig>(prev.resource.pricings, idx, -1),
                        },
                      }))
                    }
                  >
                    <ArrowUpIcon size={12} />
                  </button>
                  <button
                    type="button"
                    className="ac-tt-ico-btn"
                    disabled={idx === cfg.resource.pricings.length - 1}
                    title="下移"
                    aria-label="下移"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        resource: {
                          ...prev.resource,
                          pricings: moveArrayItem<ResourcePricingConfig>(prev.resource.pricings, idx, 1),
                        },
                      }))
                    }
                  >
                    <ArrowDownIcon size={12} />
                  </button>
                  <button
                    type="button"
                    className="ac-tt-ico-btn is-danger"
                    disabled={cfg.resource.pricings.length <= 1}
                    title="删除"
                    aria-label="删除"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        resource: {
                          ...prev.resource,
                          pricings: prev.resource.pricings.filter((_, i) => i !== idx),
                        },
                      }))
                    }
                  >
                    <CloseIcon size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2c. Platform Presets & Optional Field Toggles */}
        <div className="ac-tt-subblock">
          <span className="ac-tt-sublabel">适用平台快捷预设标签（发帖时点击快速填入）</span>
          <div className="ac-tt-chips">
            {cfg.resource.platformPresets.map((plat, idx) => (
              <span key={`${plat}-${idx}`} className="ac-tt-chip">
                <span>{plat}</span>
                <button
                  type="button"
                  className="ac-tt-chip-del"
                  aria-label={`移除 ${plat}`}
                  onClick={() =>
                    setCfg((prev) => ({
                      ...prev,
                      resource: {
                        ...prev.resource,
                        platformPresets: prev.resource.platformPresets.filter((_, i) => i !== idx),
                      },
                    }))
                  }
                >
                  <CloseIcon size={10} />
                </button>
              </span>
            ))}
          </div>
          <div className="ac-tt-inline-add">
            <input
              type="text"
              className="ac-tt-input"
              value={newPlatform}
              maxLength={24}
              placeholder="新增平台标签，如 Docker / Figma / 微信小程序"
              onChange={(e) => setNewPlatform(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddPlatform()
                }
              }}
            />
            <button type="button" className="ac-btn" onClick={handleAddPlatform}>
              <PlusIcon size={12} />
              <span>添加标签</span>
            </button>
          </div>
        </div>

        <div className="ac-tt-checks">
          <label className="ac-tt-check">
            <input
              type="checkbox"
              checked={cfg.resource.showPlatform}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  resource: { ...prev.resource, showPlatform: e.target.checked },
                }))
              }
            />
            <span>发帖与卡片展示「适用平台」字段</span>
          </label>
          <label className="ac-tt-check">
            <input
              type="checkbox"
              checked={cfg.resource.showVersion}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  resource: { ...prev.resource, showVersion: e.target.checked },
                }))
              }
            />
            <span>发帖与卡片展示「版本」字段</span>
          </label>
        </div>
      </section>

      {/* 3. Poll Rules */}
      <section className="ac-tt-section">
        <header className="ac-tt-sec-head">
          <strong className="ac-tt-sec-title">
            <PollBarsIcon size={14} />
            <span>03 // 投票（Poll）选项上限与默认规则</span>
          </strong>
        </header>
        <div className="ac-tt-fields-grid">
          <label className="ac-tt-field">
            <span>单个投票最大允许选项数（2–20）</span>
            <input
              type="number"
              min={2}
              max={20}
              className="ac-tt-input"
              value={cfg.poll.maxOptions}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10)
                if (Number.isFinite(n)) {
                  setCfg((prev) => ({
                    ...prev,
                    poll: { ...prev.poll, maxOptions: Math.max(2, Math.min(20, n)) },
                  }))
                }
              }}
            />
          </label>
        </div>
        <div className="ac-tt-checks">
          <label className="ac-tt-check">
            <input
              type="checkbox"
              checked={cfg.poll.allowAnonymousOption}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  poll: {
                    ...prev.poll,
                    allowAnonymousOption: e.target.checked,
                    defaultAnonymous: e.target.checked ? prev.poll.defaultAnonymous : false,
                  },
                }))
              }
            />
            <span>允许成员发起匿名投票</span>
          </label>
          <label className="ac-tt-check">
            <input
              type="checkbox"
              checked={cfg.poll.defaultAllowChangeVote}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  poll: { ...prev.poll, defaultAllowChangeVote: e.target.checked },
                }))
              }
            />
            <span>新建投票默认允许改票</span>
          </label>
          <label className="ac-tt-check">
            <input
              type="checkbox"
              checked={cfg.poll.defaultHideResultsBeforeVote}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  poll: { ...prev.poll, defaultHideResultsBeforeVote: e.target.checked },
                }))
              }
            />
            <span>新建投票默认勾选「投票前隐藏结果」</span>
          </label>
          <label className="ac-tt-check">
            <input
              type="checkbox"
              checked={cfg.poll.defaultAnonymous}
              disabled={!cfg.poll.allowAnonymousOption}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  poll: { ...prev.poll, defaultAnonymous: e.target.checked },
                }))
              }
            />
            <span>新建投票默认勾选「匿名投票」</span>
          </label>
        </div>
      </section>

      {/* 4. Event Modes & Capacity */}
      <section className="ac-tt-section">
        <header className="ac-tt-sec-head">
          <strong className="ac-tt-sec-title">
            <CalendarIcon size={14} />
            <span>04 // 活动报名（Event）形式与名额策略</span>
          </strong>
        </header>

        <div className="ac-tt-subblock">
          <div className="ac-tt-subhead">
            <span className="ac-tt-sublabel">活动形式选项（{cfg.event.modes.length}/12）</span>
            <button
              type="button"
              className="ac-btn ac-btn-sm"
              disabled={cfg.event.modes.length >= 12}
              onClick={() =>
                setCfg((prev) => ({
                  ...prev,
                  event: {
                    ...prev.event,
                    modes: [
                      ...prev.event.modes,
                      {
                        key: makeUniqueKey(
                          'mode',
                          prev.event.modes.map((m) => m.key),
                        ),
                        labelZh: '新活动形式',
                        labelEn: 'Custom Mode',
                        requireLocation: false,
                      },
                    ],
                  },
                }))
              }
            >
              <PlusIcon size={11} />
              <span>添加形式</span>
            </button>
          </div>
          <div className="ac-tt-list">
            {cfg.event.modes.map((m, idx) => (
              <div key={`emode-${idx}`} className="ac-tt-row is-mode">
                <input
                  type="text"
                  className="ac-tt-input is-mono"
                  value={m.key}
                  maxLength={32}
                  placeholder="键值 (如 livestream)"
                  aria-label="活动形式键值"
                  onChange={(e) => {
                    const val = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '')
                    setCfg((prev) => ({
                      ...prev,
                      event: {
                        ...prev.event,
                        modes: prev.event.modes.map((it, i) => (i === idx ? { ...it, key: val } : it)),
                      },
                    }))
                  }}
                />
                <input
                  type="text"
                  className="ac-tt-input"
                  value={m.labelZh}
                  maxLength={32}
                  placeholder="中文名称"
                  aria-label="活动形式中文名称"
                  onChange={(e) =>
                    setCfg((prev) => ({
                      ...prev,
                      event: {
                        ...prev.event,
                        modes: prev.event.modes.map((it, i) =>
                          i === idx ? { ...it, labelZh: e.target.value } : it,
                        ),
                      },
                    }))
                  }
                />
                <input
                  type="text"
                  className="ac-tt-input"
                  value={m.labelEn}
                  maxLength={40}
                  placeholder="English Label"
                  aria-label="活动形式英文名称"
                  onChange={(e) =>
                    setCfg((prev) => ({
                      ...prev,
                      event: {
                        ...prev.event,
                        modes: prev.event.modes.map((it, i) =>
                          i === idx ? { ...it, labelEn: e.target.value } : it,
                        ),
                      },
                    }))
                  }
                />
                <label className="ac-tt-check is-inline">
                  <input
                    type="checkbox"
                    checked={m.requireLocation}
                    onChange={(e) =>
                      setCfg((prev) => ({
                        ...prev,
                        event: {
                          ...prev.event,
                          modes: prev.event.modes.map((it, i) =>
                            i === idx ? { ...it, requireLocation: e.target.checked } : it,
                          ),
                        },
                      }))
                    }
                  />
                  <span>必填地点</span>
                </label>
                <div className="ac-tt-row-ops">
                  <button
                    type="button"
                    className="ac-tt-ico-btn"
                    disabled={idx === 0}
                    title="上移"
                    aria-label="上移"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        event: {
                          ...prev.event,
                          modes: moveArrayItem<EventModeConfig>(prev.event.modes, idx, -1),
                        },
                      }))
                    }
                  >
                    <ArrowUpIcon size={12} />
                  </button>
                  <button
                    type="button"
                    className="ac-tt-ico-btn"
                    disabled={idx === cfg.event.modes.length - 1}
                    title="下移"
                    aria-label="下移"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        event: {
                          ...prev.event,
                          modes: moveArrayItem<EventModeConfig>(prev.event.modes, idx, 1),
                        },
                      }))
                    }
                  >
                    <ArrowDownIcon size={12} />
                  </button>
                  <button
                    type="button"
                    className="ac-tt-ico-btn is-danger"
                    disabled={cfg.event.modes.length <= 1}
                    title="删除"
                    aria-label="删除"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        event: {
                          ...prev.event,
                          modes: prev.event.modes.filter((_, i) => i !== idx),
                        },
                      }))
                    }
                  >
                    <CloseIcon size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="ac-tt-fields-grid">
          <label className="ac-tt-field">
            <span>单场名额上限最大值（10–50000）</span>
            <input
              type="number"
              min={10}
              max={50000}
              className="ac-tt-input"
              value={cfg.event.maxCapacity}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10)
                if (Number.isFinite(n)) {
                  const clamped = Math.max(10, Math.min(50000, n))
                  setCfg((prev) => ({
                    ...prev,
                    event: {
                      ...prev.event,
                      maxCapacity: clamped,
                      defaultCapacity: Math.min(prev.event.defaultCapacity, clamped),
                    },
                  }))
                }
              }}
            />
          </label>
          <label className="ac-tt-field">
            <span>新建活动默认名额（0 表示不限）</span>
            <input
              type="number"
              min={0}
              max={cfg.event.maxCapacity}
              className="ac-tt-input"
              value={cfg.event.defaultCapacity}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10)
                if (Number.isFinite(n)) {
                  setCfg((prev) => ({
                    ...prev,
                    event: {
                      ...prev.event,
                      defaultCapacity: Math.max(0, Math.min(prev.event.maxCapacity, n)),
                    },
                  }))
                }
              }}
            />
          </label>
        </div>

        <div className="ac-tt-checks">
          <label className="ac-tt-check">
            <input
              type="checkbox"
              checked={cfg.event.showMeetingUrl}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  event: { ...prev.event, showMeetingUrl: e.target.checked },
                }))
              }
            />
            <span>展示「会议 / 直播链接」字段</span>
          </label>
        </div>
      </section>

      {/* 5. Debate Settings */}
      <section className="ac-tt-section">
        <header className="ac-tt-sec-head">
          <strong className="ac-tt-sec-title">
            <DebateScaleIcon size={14} />
            <span>05 // 观点辩论（Debate）默认立场与规则</span>
          </strong>
        </header>
        <div className="ac-tt-fields-grid">
          <label className="ac-tt-field">
            <span>新建默认正方观点预填（选填）</span>
            <input
              type="text"
              maxLength={48}
              className="ac-tt-input"
              placeholder="留空则由发帖人自由输入，如「支持」"
              value={cfg.debate.defaultProLabel}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  debate: { ...prev.debate, defaultProLabel: e.target.value },
                }))
              }
            />
          </label>
          <label className="ac-tt-field">
            <span>新建默认反方观点预填（选填）</span>
            <input
              type="text"
              maxLength={48}
              className="ac-tt-input"
              placeholder="留空则由发帖人自由输入，如「反对」"
              value={cfg.debate.defaultConLabel}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  debate: { ...prev.debate, defaultConLabel: e.target.value },
                }))
              }
            />
          </label>
        </div>
        <div className="ac-tt-checks">
          <label className="ac-tt-check">
            <input
              type="checkbox"
              checked={cfg.debate.allowNeutral}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  debate: { ...prev.debate, allowNeutral: e.target.checked },
                }))
              }
            />
            <span>开启「保持中立」站队按钮（关闭后仅保留正/反方二元对决）</span>
          </label>
          <label className="ac-tt-check">
            <input
              type="checkbox"
              checked={cfg.debate.showSummaries}
              onChange={(e) =>
                setCfg((prev) => ({
                  ...prev,
                  debate: { ...prev.debate, showSummaries: e.target.checked },
                }))
              }
            />
            <span>发帖时展示正/反方论点简述输入框</span>
          </label>
        </div>
      </section>
    </form>
  )
}
