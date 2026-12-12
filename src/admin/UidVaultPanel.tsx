import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../guestbook/shared'
import { UidBadge } from '../components/UidBadge'
import { toast } from '../components/SwissToast'
import {
  CheckIcon,
  HashIdIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SlidersIcon,
  VanityDiamondIcon,
} from '../components/SwissIcons'
import {
  adminApi,
  type AdminUser,
  type UidCheckResult,
  type UidOverviewResponse,
  type UidReservationItem,
  type UidRuleItem,
} from './adminApi'
import { AdminModal, ConfirmDialog } from './AdminModal'

export interface AssignUidTargetUser {
  id: string
  username: string
  displayName: string
  uid?: number | null
  isVanityUid?: boolean
  role?: string
}

interface AssignUidModalProps {
  open: boolean
  initialUid?: string
  lockedUser?: AssignUidTargetUser | null
  onClose: () => void
  onAssigned: (updatedUser?: { id: string; uid: number }) => void
}

const UID_ERROR_TEXT: Record<string, string> = {
  invalid_uid: '请输入有效的正整数 UID（1 ~ 999999999）',
  uid_taken: '该 UID 已被其他账号占用，请先调整原持有人编号或更换号码',
  user_not_found: '未找到目标账号，请核对用户名或重新选择',
  target_user_required: '请选择或输入要指派的目标账号',
  invalid_uid_spec: '号码或号段格式无效（支持如 66, 88, 520, 100-199）',
  invalid_uid_range: '号段起始值不能大于结束值',
  invalid_template: '模板格式无效，仅支持大写字母 A-Z、数字 0-9、? 及首尾通配符 *',
  invalid_template_length: '模板长度需在 1 ~ 20 个字符之间',
  invalid_template_chars: '模板仅支持大写字母 A-Z、数字 0-9、? 及首尾 *',
  invalid_template_wildcard: '通配符 * 只能出现在模板最前或最后，且不能只有 *',
  template_too_broad: '该模板过于宽泛（会拦截绝大多数自然号段），请增加长度或数字约束',
  template_too_many_vars: '模板中不同的变量字母不能超过 10 个',
  rule_pattern_exists: '相同表达式的自定义规则已存在',
  system_rule_protected: '系统内置规则不可删除，可直接切换为停用',
}

function mapUidErr(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    return UID_ERROR_TEXT[err.code] || err.detail || `${fallback}（${err.code}）`
  }
  return fallback
}

function renderCheckReasons(res: UidCheckResult) {
  const tags: Array<{ key: string; text: string }> = []
  if (res.matchedRelease) {
    tags.push({
      key: `rel-${res.matchedRelease.id}`,
      text: `释放例外${res.matchedRelease.note ? `：${res.matchedRelease.note}` : ''}`,
    })
  }
  if (res.matchedReservation) {
    const r = res.matchedReservation
    const rangeTxt = r.kind === 'range' ? ` (${r.uidStart}–${r.uidEnd})` : ''
    tags.push({
      key: `res-${r.id}`,
      text: `固定保留：${r.label || (r.kind === 'range' ? '保留号段' : '固定靓号')}${rangeTxt}`,
    })
  }
  for (const rule of res.matchedRules || []) {
    tags.push({
      key: `rule-${rule.id}`,
      text: `逻辑规则：${rule.name} (${rule.pattern})`,
    })
  }
  if (tags.length === 0) return null
  return (
    <div className="ac-uid-reasons">
      {tags.map(t => (
        <span key={t.key} className="ac-badge ac-badge-muted">
          {t.text}
        </span>
      ))}
    </div>
  )
}

export function AssignUidModal({
  open,
  initialUid = '',
  lockedUser = null,
  onClose,
  onAssigned,
}: AssignUidModalProps) {
  const [uidInput, setUidInput] = useState(initialUid)
  const [userInput, setUserInput] = useState('')
  const [selectedUserId, setSelectedUserId] = useState('')
  const [candidates, setCandidates] = useState<AssignUidTargetUser[]>([])
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [checkResult, setCheckResult] = useState<UidCheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setUidInput(initialUid)
    setCheckResult(null)
    if (lockedUser) {
      setSelectedUserId(lockedUser.id)
      setUserInput(lockedUser.username)
      return
    }
    setSelectedUserId('')
    setUserInput('')
    let cancelled = false
    setLoadingUsers(true)
    Promise.all([
      adminApi<{ users: AdminUser[] }>('/users').catch(() => ({ users: [] })),
      adminApi<{ members: AssignUidTargetUser[] }>('/members?limit=100').catch(() => ({ members: [] })),
    ])
      .then(([staffRes, memRes]) => {
        if (cancelled) return
        const byId = new Map<string, AssignUidTargetUser>()
        for (const u of staffRes.users || []) {
          byId.set(u.id, {
            id: u.id,
            username: u.username,
            displayName: u.displayName,
            uid: u.uid,
            isVanityUid: u.isVanityUid,
            role: u.role,
          })
        }
        for (const m of memRes.members || []) {
          if (!byId.has(m.id)) {
            byId.set(m.id, {
              id: m.id,
              username: m.username,
              displayName: m.displayName,
              uid: m.uid,
              isVanityUid: m.isVanityUid,
              role: 'member',
            })
          }
        }
        setCandidates(Array.from(byId.values()))
      })
      .finally(() => {
        if (!cancelled) setLoadingUsers(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, initialUid, lockedUser])

  const runCheck = useCallback(async (raw: string) => {
    const clean = raw.trim().replace(/^#/, '')
    if (!/^[1-9]\d{0,8}$/.test(clean)) {
      setCheckResult(null)
      return
    }
    setChecking(true)
    try {
      const res = await adminApi<{ result: UidCheckResult }>('/uids/check', {
        method: 'POST',
        body: JSON.stringify({ uid: Number(clean) }),
      })
      setCheckResult(res.result || null)
    } catch {
      setCheckResult(null)
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      void runCheck(uidInput)
    }, 240)
    return () => window.clearTimeout(timer)
  }, [open, uidInput, runCheck])

  const filteredCandidates = candidates.filter(c => {
    const q = userInput.trim().toLowerCase()
    if (!q) return true
    return (
      c.username.toLowerCase().includes(q) ||
      c.displayName.toLowerCase().includes(q) ||
      (c.uid && String(c.uid).includes(q.replace(/^#/, '')))
    )
  })

  const takenByOther = Boolean(checkResult?.holder && checkResult.holder.id !== lockedUser?.id)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const cleanUid = uidInput.trim().replace(/^#/, '')
    if (!/^[1-9]\d{0,8}$/.test(cleanUid)) {
      toast.error(UID_ERROR_TEXT.invalid_uid)
      return
    }
    const payload: Record<string, unknown> = { uid: Number(cleanUid) }
    if (lockedUser) {
      payload.userId = lockedUser.id
    } else if (selectedUserId) {
      payload.userId = selectedUserId
    } else if (userInput.trim()) {
      payload.username = userInput.trim().replace(/^@/, '')
    } else {
      toast.error('请选择或输入要指派的目标账号')
      return
    }

    setSubmitting(true)
    try {
      const res = await adminApi<{ user: { id: string; username: string; uid: number; isVanityUid?: boolean } }>(
        '/uids/assign',
        { method: 'POST', body: JSON.stringify(payload) },
      )
      toast.success(`已将 UID ${res.user.uid} 指派给 @${res.user.username}`)
      onAssigned(res.user)
      onClose()
    } catch (err) {
      toast.error(mapUidErr(err, '指派 UID 失败'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AdminModal
      open={open}
      title={lockedUser ? `更改 @${lockedUser.username} 的数字 UID` : '指派 / 授予数字 UID'}
      onClose={onClose}
      width="min(520px, 94vw)"
    >
      <form onSubmit={e => void handleSubmit(e)}>
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {lockedUser ? (
            <div className="ac-uid-assign-target">
              <div>
                <strong>{lockedUser.displayName}</strong>
                <span className="ac-uid-mono-muted">@{lockedUser.username}</span>
              </div>
              {lockedUser.uid ? (
                <UidBadge uid={lockedUser.uid} isVanity={lockedUser.isVanityUid} size="sm" />
              ) : null}
            </div>
          ) : (
            <div className="ac-field">
              <label>目标账号（输入用户名 / 昵称 / 当前 UID 筛选，或直接点选）</label>
              <input
                className="ac-input"
                placeholder="输入用户名，如 alice 或 1002…"
                value={userInput}
                onChange={e => {
                  setUserInput(e.target.value)
                  setSelectedUserId('')
                }}
              />
              <div className="ac-uid-candidate-list">
                {loadingUsers ? (
                  <span className="ac-uid-mono-muted" style={{ padding: 8 }}>
                    正在加载账号清单…
                  </span>
                ) : filteredCandidates.length === 0 ? (
                  <span className="ac-uid-mono-muted" style={{ padding: 8 }}>
                    未匹配到候选账号（可直接提交准确用户名）
                  </span>
                ) : (
                  filteredCandidates.slice(0, 8).map(c => (
                    <button
                      key={c.id}
                      type="button"
                      className={`ac-uid-candidate-row${selectedUserId === c.id ? ' is-selected' : ''}`}
                      onClick={() => {
                        setSelectedUserId(c.id)
                        setUserInput(c.username)
                      }}
                    >
                      <span className="ac-uid-candidate-main">
                        <strong>{c.displayName}</strong>
                        <span className="ac-uid-mono-muted">@{c.username}</span>
                      </span>
                      <span className="ac-uid-candidate-right">
                        {c.uid ? <UidBadge uid={c.uid} isVanity={c.isVanityUid} size="sm" /> : null}
                        {selectedUserId === c.id && <CheckIcon size={12} />}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="ac-field">
            <label>目标数字 UID（可直接授予保留靓号，不可与其他用户冲突）</label>
            <input
              className="ac-input"
              inputMode="numeric"
              required
              placeholder="例如 888、6666、1024"
              value={uidInput}
              onChange={e => setUidInput(e.target.value)}
            />
          </div>

          {checking ? (
            <div className="ac-uid-check-inline">正在检索号池状态…</div>
          ) : checkResult ? (
            <div
              className={`ac-uid-check-inline${
                takenByOther ? ' is-danger' : checkResult.isVanityUid ? ' is-vanity' : ' is-ok'
              }`}
            >
              <div className="ac-uid-check-inline-head">
                <UidBadge
                  uid={checkResult.uid}
                  isVanity={checkResult.isVanityUid}
                  label={checkResult.uidLabel}
                  showLabel={checkResult.isVanityUid}
                />
                {checkResult.holder ? (
                  checkResult.holder.id === lockedUser?.id ? (
                    <span className="ac-badge ac-badge-muted">当前已由本账号持有</span>
                  ) : (
                    <span className="ac-badge ac-badge-danger">
                      已被 @{checkResult.holder.username} 占用
                    </span>
                  )
                ) : checkResult.reservedForAuto ? (
                  <span className="ac-badge ac-badge-accent">保留靓号 · 管理员可直接授予</span>
                ) : (
                  <span className="ac-badge">可用普通号</span>
                )}
              </div>
              {renderCheckReasons(checkResult)}
            </div>
          ) : null}
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" disabled={submitting} onClick={onClose}>
            取消
          </button>
          <button
            type="submit"
            className="ac-btn ac-btn-primary"
            disabled={submitting || takenByOther}
          >
            {submitting ? '提交中…' : '确认指派 UID'}
          </button>
        </div>
      </form>
    </AdminModal>
  )
}

interface UidVaultPanelProps {
  onMutated?: () => void
}

export function UidVaultPanel({ onMutated }: UidVaultPanelProps) {
  const [overview, setOverview] = useState<UidOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)

  // Pool config form
  const [autoStartInput, setAutoStartInput] = useState('1000')
  const [nextUidInput, setNextUidInput] = useState('1000')

  // Quick UID Checker
  const [checkQuery, setCheckQuery] = useState('')
  const [checkRes, setCheckRes] = useState<UidCheckResult | null>(null)
  const [checking, setChecking] = useState(false)

  // Batch reservation form
  const [resSpec, setResSpec] = useState('')
  const [resLabel, setResLabel] = useState('VIP 保留靓号')
  const [resNote, setResNote] = useState('')
  const [resCoinPrice, setResCoinPrice] = useState('')

  // Custom pattern template form
  const [ruleName, setRuleName] = useState('')
  const [rulePattern, setRulePattern] = useState('')
  const [ruleDesc, setRuleDesc] = useState('')

  // Modals
  const [assignModalUid, setAssignModalUid] = useState<string | null>(null)
  const [deleteResTarget, setDeleteResTarget] = useState<UidReservationItem | null>(null)
  const [deleteRuleTarget, setDeleteRuleTarget] = useState<UidRuleItem | null>(null)
  const [priceResTarget, setPriceResTarget] = useState<UidReservationItem | null>(null)
  const [priceResForSale, setPriceResForSale] = useState(true)
  const [priceResVal, setPriceResVal] = useState('500')
  const [priceRuleTarget, setPriceRuleTarget] = useState<UidRuleItem | null>(null)
  const [priceRuleAllow, setPriceRuleAllow] = useState(true)
  const [priceRuleVal, setPriceRuleVal] = useState('380')

  const applyOverview = useCallback((data: UidOverviewResponse) => {
    setOverview(data)
    setAutoStartInput(String(data.config.autoStartNumber))
    setNextUidInput(String(data.config.nextUid))
  }, [])

  const loadOverview = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const data = await adminApi<UidOverviewResponse>('/uids/overview')
      applyOverview(data)
    } catch (err) {
      const msg = mapUidErr(err, '加载号池总览失败')
      setLoadError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [applyOverview])

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  async function savePoolConfig(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const data = await adminApi<UidOverviewResponse>('/uids/config', {
        method: 'PATCH',
        body: JSON.stringify({
          autoStartNumber: Number(autoStartInput),
          nextUid: Number(nextUidInput),
        }),
      })
      applyOverview(data)
      toast.success('发号起点与游标已更新')
    } catch (err) {
      toast.error(mapUidErr(err, '更新发号策略失败'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCheckUid(e?: FormEvent, override?: string) {
    e?.preventDefault()
    const raw = (override ?? checkQuery).trim().replace(/^#/, '')
    if (!/^[1-9]\d{0,8}$/.test(raw)) {
      toast.error(UID_ERROR_TEXT.invalid_uid)
      return
    }
    setChecking(true)
    try {
      const data = await adminApi<{ result: UidCheckResult }>('/uids/check', {
        method: 'POST',
        body: JSON.stringify({ uid: Number(raw) }),
      })
      setCheckRes(data.result || null)
    } catch (err) {
      toast.error(mapUidErr(err, '检测 UID 失败'))
    } finally {
      setChecking(false)
    }
  }

  async function quickReserveUid(uid: number) {
    setBusy(true)
    try {
      const res = await adminApi<{ createdCount: number; overview: UidOverviewResponse }>(
        '/uids/reservations',
        {
          method: 'POST',
          body: JSON.stringify({ spec: String(uid), label: '手动保留靓号', note: '号池检测台快速锁定' }),
        },
      )
      if (res.overview) applyOverview(res.overview)
      toast.success(`已锁定固定靓号 UID ${uid}`)
      await handleCheckUid(undefined, String(uid))
    } catch (err) {
      toast.error(mapUidErr(err, '锁定靓号失败'))
    } finally {
      setBusy(false)
    }
  }

  async function quickReleaseUid(uid: number) {
    setBusy(true)
    try {
      const res = await adminApi<{ evaluation: UidCheckResult; overview: UidOverviewResponse }>(
        '/uids/release',
        {
          method: 'POST',
          body: JSON.stringify({ uid }),
        },
      )
      if (res.overview) applyOverview(res.overview)
      if (res.evaluation) setCheckRes(res.evaluation)
      toast.success(`已释放 UID ${uid}，自动注册将可分配该号码`)
    } catch (err) {
      toast.error(mapUidErr(err, '释放靓号失败'))
    } finally {
      setBusy(false)
    }
  }

  async function addReservations(e: FormEvent) {
    e.preventDefault()
    if (!resSpec.trim()) {
      toast.error('请输入要保留的号码或号段，例如 66, 88, 520, 100-199')
      return
    }
    setBusy(true)
    try {
      const parsedPrice = Math.max(0, Math.round(Number(resCoinPrice || 0)))
      const res = await adminApi<{ createdCount: number; overview: UidOverviewResponse }>(
        '/uids/reservations',
        {
          method: 'POST',
          body: JSON.stringify({
            spec: resSpec.trim(),
            label: resLabel.trim() || '保留靓号',
            note: resNote.trim(),
            forSale: parsedPrice > 0,
            coinPrice: parsedPrice,
          }),
        },
      )
      if (res.overview) applyOverview(res.overview)
      toast.success(
        parsedPrice > 0
          ? `已添加 ${res.createdCount} 条记录并上架山石靓号阁（${parsedPrice} SS）`
          : `已批量添加 ${res.createdCount} 条保留记录`,
      )
      setResSpec('')
      setResNote('')
      setResCoinPrice('')
    } catch (err) {
      toast.error(mapUidErr(err, '添加保留靓号失败'))
    } finally {
      setBusy(false)
    }
  }

  async function saveReservationPrice() {
    if (!priceResTarget) return
    setBusy(true)
    try {
      const coinPrice = Math.max(0, Math.round(Number(priceResVal || 0)))
      const res = await adminApi<{ overview: UidOverviewResponse }>(
        `/uids/reservations/${encodeURIComponent(priceResTarget.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ forSale: priceResForSale && coinPrice > 0, coinPrice }),
        },
      )
      if (res.overview) applyOverview(res.overview)
      toast.success(
        priceResForSale && coinPrice > 0
          ? `UID ${priceResTarget.uidStart} 已上架山石靓号阁（${coinPrice} SS）`
          : `UID ${priceResTarget.uidStart} 已下架停售`,
      )
      setPriceResTarget(null)
    } catch (err) {
      toast.error(mapUidErr(err, '更新靓号售价失败'))
    } finally {
      setBusy(false)
    }
  }

  async function saveRulePrice() {
    if (!priceRuleTarget) return
    setBusy(true)
    try {
      const salePrice = Math.max(0, Math.round(Number(priceRuleVal || 0)))
      const res = await adminApi<{ overview: UidOverviewResponse }>(
        `/uids/rules/${encodeURIComponent(priceRuleTarget.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ allowSelfPick: priceRuleAllow && salePrice > 0, salePrice }),
        },
      )
      if (res.overview) applyOverview(res.overview)
      toast.success(
        priceRuleAllow && salePrice > 0
          ? `规则「${priceRuleTarget.name}」已开放自助选号（${salePrice} SS）`
          : `规则「${priceRuleTarget.name}」已关闭自助选号`,
      )
      setPriceRuleTarget(null)
    } catch (err) {
      toast.error(mapUidErr(err, '更新规则自助定价失败'))
    } finally {
      setBusy(false)
    }
  }

  async function toggleReservation(item: UidReservationItem) {
    try {
      const res = await adminApi<{ overview: UidOverviewResponse }>(
        `/uids/reservations/${encodeURIComponent(item.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ enabled: !item.enabled }),
        },
      )
      if (res.overview) applyOverview(res.overview)
      toast.success(item.enabled ? '已暂停该保留规则' : '已启用该保留规则')
    } catch (err) {
      toast.error(mapUidErr(err, '更新保留项失败'))
    }
  }

  async function executeDeleteReservation() {
    if (!deleteResTarget) return
    try {
      const res = await adminApi<{ overview: UidOverviewResponse }>(
        `/uids/reservations/${encodeURIComponent(deleteResTarget.id)}`,
        { method: 'DELETE' },
      )
      if (res.overview) applyOverview(res.overview)
      toast.success('已删除该保留/释放记录')
      setDeleteResTarget(null)
    } catch (err) {
      toast.error(mapUidErr(err, '删除保留项失败'))
    }
  }

  async function toggleRule(rule: UidRuleItem) {
    try {
      const res = await adminApi<{ overview: UidOverviewResponse }>(
        `/uids/rules/${encodeURIComponent(rule.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ enabled: !rule.enabled }),
        },
      )
      if (res.overview) applyOverview(res.overview)
      toast.success(`${rule.name} 已${rule.enabled ? '停用' : '启用'}`)
    } catch (err) {
      toast.error(mapUidErr(err, '切换规则状态失败'))
    }
  }

  async function createCustomRule(e: FormEvent) {
    e.preventDefault()
    if (!rulePattern.trim()) {
      toast.error('请输入字母模板表达式，例如 AAABBB 或 *888')
      return
    }
    setBusy(true)
    try {
      const res = await adminApi<{ rule: UidRuleItem; overview: UidOverviewResponse }>('/uids/rules', {
        method: 'POST',
        body: JSON.stringify({
          name: ruleName.trim() || `自定义模板 ${rulePattern.trim().toUpperCase()}`,
          pattern: rulePattern.trim().toUpperCase(),
          description: ruleDesc.trim(),
        }),
      })
      if (res.overview) applyOverview(res.overview)
      toast.success(`已添加自定义靓号规则 ${res.rule.pattern}`)
      setRuleName('')
      setRulePattern('')
      setRuleDesc('')
    } catch (err) {
      toast.error(mapUidErr(err, '创建自定义模板失败'))
    } finally {
      setBusy(false)
    }
  }

  async function executeDeleteRule() {
    if (!deleteRuleTarget) return
    try {
      const res = await adminApi<{ overview: UidOverviewResponse }>(
        `/uids/rules/${encodeURIComponent(deleteRuleTarget.id)}`,
        { method: 'DELETE' },
      )
      if (res.overview) applyOverview(res.overview)
      toast.success(`已删除自定义规则「${deleteRuleTarget.name}」`)
      setDeleteRuleTarget(null)
    } catch (err) {
      toast.error(mapUidErr(err, '删除规则失败'))
    }
  }

  if (loading && !overview) {
    return (
      <div className="ac-uid-loading">
        <span>正在读取数字号池与靓号保留规则…</span>
      </div>
    )
  }

  if (!overview) {
    return (
      <div className="ac-uid-loading" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <strong style={{ color: 'var(--danger, #c42b1c)' }}>{loadError || '无法加载数字号池数据'}</strong>
        <span style={{ maxWidth: 460, lineHeight: 1.6 }}>
          若刚更新了服务端代码，请确认本地后端 API 进程（默认端口 8788）已重启并完成 Migration 7 数据库迁移。
        </span>
        <button type="button" className="ac-btn ac-btn-primary" onClick={() => void loadOverview()}>
          <RefreshIcon size={12} /> 重新加载
        </button>
      </div>
    )
  }

  const previewList = overview.config.nextAvailablePreview || []
  const totalRulesCount = overview.rules.length

  return (
    <div className="ac-uid-vault">
      {/* 1. KPI Summary Strip */}
      <div className="ac-uid-kpi-grid">
        <div className="ac-uid-kpi">
          <span className="ac-uid-kpi-label">已发号账号</span>
          <strong className="ac-uid-kpi-val">{overview.stats.totalUsers}</strong>
        </div>
        <div className="ac-uid-kpi">
          <span className="ac-uid-kpi-label">
            <VanityDiamondIcon size={11} /> 已持靓号账号
          </span>
          <strong className="ac-uid-kpi-val is-accent">{overview.stats.assignedVanityCount}</strong>
        </div>
        <div className="ac-uid-kpi">
          <span className="ac-uid-kpi-label">生效固定保留项</span>
          <strong className="ac-uid-kpi-val">
            {overview.stats.fixedReservedCount}
            {overview.stats.releaseExceptionCount > 0 && (
              <em className="ac-uid-kpi-sub"> · {overview.stats.releaseExceptionCount} 释放例外</em>
            )}
          </strong>
        </div>
        <div className="ac-uid-kpi">
          <span className="ac-uid-kpi-label">靓号阁在售 / 山石已售</span>
          <strong className="ac-uid-kpi-val is-accent">
            {overview.stats.forSaleExactCount ?? 0}
            <em className="ac-uid-kpi-sub"> · 已售 {overview.stats.uidsSoldCount ?? 0} · 规则 {overview.stats.activeRulesCount}/{totalRulesCount}</em>
          </strong>
        </div>
      </div>

      {/* 2. Pool Floor Config & Real-Time Preview + Quick Checker */}
      <div className="ac-uid-top-grid">
        <section className="ac-uid-card">
          <div className="ac-uid-card-head">
            <span className="ac-uid-card-title">
              <SlidersIcon size={13} />
              <span>自动发号策略 & 下批次预览</span>
            </span>
            <button
              type="button"
              className="ac-btn"
              onClick={() => void loadOverview()}
              disabled={loading}
              aria-label="刷新号池数据"
            >
              <RefreshIcon size={12} /> 刷新
            </button>
          </div>
          <form className="ac-uid-config-form" onSubmit={e => void savePoolConfig(e)}>
            <div className="ac-field">
              <label>普通注册起步号段（下限）</label>
              <input
                type="number"
                min={1}
                max={999999999}
                className="ac-input"
                value={autoStartInput}
                onChange={e => setAutoStartInput(e.target.value)}
              />
            </div>
            <div className="ac-field">
              <label>当前发号游标（下次起扫值）</label>
              <input
                type="number"
                min={1}
                max={999999999}
                className="ac-input"
                value={nextUidInput}
                onChange={e => setNextUidInput(e.target.value)}
              />
            </div>
            <div className="ac-uid-config-submit">
              <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
                保存策略
              </button>
            </div>
          </form>

          <div className="ac-uid-preview-box">
            <span className="ac-uid-preview-label">下 {previewList.length} 位自动注册将依次获得：</span>
            <div className="ac-uid-preview-chips">
              {previewList.map(uid => (
                <UidBadge key={uid} uid={uid} size="sm" />
              ))}
            </div>
          </div>
        </section>

        <section className="ac-uid-card">
          <div className="ac-uid-card-head">
            <span className="ac-uid-card-title">
              <SearchIcon size={13} />
              <span>单号实时检视 & 一键释放 / 授予</span>
            </span>
            <button
              type="button"
              className="ac-btn ac-btn-primary"
              onClick={() => setAssignModalUid(checkRes ? String(checkRes.uid) : '')}
            >
              <HashIdIcon size={12} /> 手动指派 UID
            </button>
          </div>

          <form className="ac-uid-checker-bar" onSubmit={e => void handleCheckUid(e)}>
            <input
              className="ac-input"
              inputMode="numeric"
              placeholder="输入任意数字 UID 检测，如 1、888、1001、1314…"
              value={checkQuery}
              onChange={e => setCheckQuery(e.target.value)}
            />
            <button type="submit" className="ac-btn ac-btn-primary" disabled={checking}>
              {checking ? '检测中…' : '检测'}
            </button>
          </form>

          {checkRes ? (
            <div className="ac-uid-check-result">
              <div className="ac-uid-check-top">
                <UidBadge
                  uid={checkRes.uid}
                  isVanity={checkRes.isVanityUid}
                  label={checkRes.uidLabel}
                  showLabel={checkRes.isVanityUid}
                />
                {checkRes.holder ? (
                  <span className="ac-badge ac-badge-danger">
                    已由 @{checkRes.holder.username} ({checkRes.holder.displayName}) 持有
                  </span>
                ) : checkRes.releasedOverride ? (
                  <span className="ac-badge">已显式释放 · 允许自动发号</span>
                ) : checkRes.reservedForAuto ? (
                  <span className="ac-badge ac-badge-accent">保留中 · 自动注册跳过</span>
                ) : (
                  <span className="ac-badge">空闲普通号 · 可自动注册</span>
                )}
              </div>

              {renderCheckReasons(checkRes)}

              <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
                {!checkRes.holder && (
                  <button
                    type="button"
                    className="ac-btn ac-btn-primary"
                    onClick={() => setAssignModalUid(String(checkRes.uid))}
                  >
                    指派给用户
                  </button>
                )}
                {!checkRes.holder && !checkRes.reservedForAuto && (
                  <button
                    type="button"
                    className="ac-btn"
                    disabled={busy}
                    onClick={() => void quickReserveUid(checkRes.uid)}
                  >
                    锁定为固定靓号
                  </button>
                )}
                {!checkRes.holder && checkRes.reservedForAuto && (
                  <button
                    type="button"
                    className="ac-btn ac-btn-danger"
                    disabled={busy}
                    onClick={() => void quickReleaseUid(checkRes.uid)}
                  >
                    一键释放靓号
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="ac-uid-hint">
              支持快速检视任意数字是否已被用户占用、命中哪条固定号段或字母模板规则，并可直接「指派给用户」或「一键释放」（释放处于规则/号段内的号码会自动创建释放例外）。
            </p>
          )}
        </section>
      </div>

      {/* 3. Fixed Reservations & Ranges Table */}
      <section className="ac-uid-card">
        <div className="ac-uid-card-head">
          <span className="ac-uid-card-title">
            <VanityDiamondIcon size={13} />
            <span>固定靓号、保留号段与释放例外</span>
          </span>
          <span className="ac-uid-mono-muted">共 {overview.reservations.length} 条</span>
        </div>

        <form className="ac-uid-add-bar is-5col" onSubmit={e => void addReservations(e)}>
          <div className="ac-field">
            <label>批量号码 / 号段表达式（逗号或换行分隔）</label>
            <input
              className="ac-input"
              placeholder="例如：66, 88, 520, 100-199, 2027"
              value={resSpec}
              onChange={e => setResSpec(e.target.value)}
            />
          </div>
          <div className="ac-field">
            <label>靓号标签</label>
            <input
              className="ac-input"
              placeholder="如 VIP 保留 / 吉祥靓号"
              value={resLabel}
              onChange={e => setResLabel(e.target.value)}
            />
          </div>
          <div className="ac-field">
            <label>备注（选填）</label>
            <input
              className="ac-input"
              placeholder="用途或预留说明"
              value={resNote}
              onChange={e => setResNote(e.target.value)}
            />
          </div>
          <div className="ac-field">
            <label>山石售价 (SS，填 0 不上架)</label>
            <input
              type="number"
              min={0}
              className="ac-input"
              placeholder="如 880"
              value={resCoinPrice}
              onChange={e => setResCoinPrice(e.target.value)}
            />
          </div>
          <div className="ac-uid-add-submit">
            <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
              <PlusIcon size={12} /> 添加保留
            </button>
          </div>
        </form>

        <div className="ac-table-wrap">
          <table className="ac-table">
            <thead>
              <tr>
                <th>号码 / 号段</th>
                <th>类型</th>
                <th>标签 / 备注</th>
                <th>持有状态</th>
                <th>山石市集定价</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {overview.reservations.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 20, color: 'var(--muted)' }}>
                    暂无固定保留记录
                  </td>
                </tr>
              ) : (
                overview.reservations.map(item => {
                  const isRelease = item.action === 'release'
                  const isRange = item.kind === 'range'
                  return (
                    <tr key={item.id}>
                      <td>
                        {isRange ? (
                          <span className="ac-uid-range-pill">
                            UID {item.uidStart} — {item.uidEnd}
                          </span>
                        ) : (
                          <UidBadge
                            uid={item.uidStart}
                            isVanity={!isRelease && item.enabled}
                            size="sm"
                          />
                        )}
                      </td>
                      <td>
                        <span
                          className={`ac-badge${
                            isRelease ? ' ac-badge-muted' : !isRange ? ' ac-badge-accent' : ''
                          }`}
                        >
                          {isRelease ? '释放例外' : isRange ? '保留号段' : '固定单号'}
                        </span>
                      </td>
                      <td>
                        <strong>{item.label || '—'}</strong>
                        {item.note && (
                          <div className="ac-uid-mono-muted" style={{ fontSize: '0.72rem' }}>
                            {item.note}
                          </div>
                        )}
                      </td>
                      <td>
                        {item.holder ? (
                          <span className="ac-uid-mono-muted">
                            <strong style={{ color: 'var(--ink)' }}>{item.holder.displayName}</strong>{' '}
                            @{item.holder.username}
                          </span>
                        ) : isRelease ? (
                          <span className="ac-badge ac-badge-muted">允许自动注册</span>
                        ) : isRange && item.heldCount > 0 ? (
                          <span className="ac-uid-mono-muted">段内已占用 {item.heldCount} 个</span>
                        ) : (
                          <span className="ac-badge ac-badge-muted">待分配</span>
                        )}
                      </td>
                      <td>
                        {isRelease || isRange ? (
                          <span className="ac-uid-mono-muted">—</span>
                        ) : item.holder ? (
                          <span className="ac-badge ac-badge-muted">
                            {item.soldAt ? `已售 (${item.coinPrice || 0} SS)` : '已占用'}
                          </span>
                        ) : item.forSale && (item.coinPrice ?? 0) > 0 ? (
                          <span className="ac-badge ac-badge-accent" style={{ fontFamily: 'var(--font-mono)' }}>
                            在售 {item.coinPrice} SS
                          </span>
                        ) : (
                          <span className="ac-badge ac-badge-muted">未上架</span>
                        )}
                      </td>
                      <td>
                        <span className={`ac-badge${item.enabled ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                          {item.enabled ? '生效中' : '已暂停'}
                        </span>
                      </td>
                      <td>
                        <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
                          {!isRelease && !isRange && !item.holder && (
                            <>
                              <button
                                type="button"
                                className="ac-btn ac-btn-primary"
                                onClick={() => setAssignModalUid(String(item.uidStart))}
                              >
                                派号
                              </button>
                              <button
                                type="button"
                                className="ac-btn"
                                onClick={() => {
                                  setPriceResTarget(item)
                                  setPriceResForSale(item.forSale ? true : true)
                                  setPriceResVal(String(item.coinPrice && item.coinPrice > 0 ? item.coinPrice : 500))
                                }}
                              >
                                {item.forSale ? '改价/下架' : '上架售卖'}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="ac-btn"
                            onClick={() => void toggleReservation(item)}
                          >
                            {item.enabled ? '暂停' : '启用'}
                          </button>
                          <button
                            type="button"
                            className="ac-btn ac-btn-danger"
                            onClick={() => setDeleteResTarget(item)}
                          >
                            {isRelease ? '撤销释放' : '移除'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Built-in & Custom Letter Pattern Rules */}
      <section className="ac-uid-card">
        <div className="ac-uid-card-head">
          <span className="ac-uid-card-title">
            <HashIdIcon size={13} />
            <span>自动靓号逻辑规则 & 自定义字母模板</span>
          </span>
          <span className="ac-uid-mono-muted">
            {overview.stats.activeRulesCount} / {totalRulesCount} 已启用
          </span>
        </div>

        <form className="ac-uid-add-bar" onSubmit={e => void createCustomRule(e)}>
          <div className="ac-field">
            <label>自定义模板表达式（如 AAAAA / AAABBB / *888 / 1314*）</label>
            <input
              className="ac-input"
              placeholder="例如：*888、AAABBB、ABBA、*520*"
              value={rulePattern}
              onChange={e => setRulePattern(e.target.value)}
            />
          </div>
          <div className="ac-field">
            <label>规则名称</label>
            <input
              className="ac-input"
              placeholder="例如：888 尾号靓号"
              value={ruleName}
              onChange={e => setRuleName(e.target.value)}
            />
          </div>
          <div className="ac-field">
            <label>说明（选填）</label>
            <input
              className="ac-input"
              placeholder="规则用途简述"
              value={ruleDesc}
              onChange={e => setRuleDesc(e.target.value)}
            />
          </div>
          <div className="ac-uid-add-submit">
            <button type="submit" className="ac-btn ac-btn-primary" disabled={busy}>
              <PlusIcon size={12} /> 新增模板
            </button>
          </div>
        </form>

        <p className="ac-uid-hint">
          模板语法：大写字母 <code>A–Z</code> 表示互不相同的变量数字（同字母相同数字，如 <code>AAAAA</code>、<code>AAABBB</code>、<code>ABAB</code>）；数字 <code>0–9</code> 精确匹配；<code>?</code> 匹配任意 1 位；首/尾 <code>*</code> 匹配任意前缀或后缀（如 <code>*888</code>、<code>1314*</code>、<code>*520*</code>）。系统自动拦截过宽模板以防耗尽号池。
        </p>

        <div className="ac-table-wrap">
          <table className="ac-table">
            <thead>
              <tr>
                <th>规则名称</th>
                <th>表达式 / 类型</th>
                <th>命中示例</th>
                <th>自助选号定价</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {overview.rules.map(rule => (
                <tr key={rule.id}>
                  <td>
                    <strong>{rule.name}</strong>
                    {rule.description && (
                      <div className="ac-uid-mono-muted" style={{ fontSize: '0.72rem' }}>
                        {rule.description}
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <code className="ac-uid-code-chip">{rule.pattern}</code>
                      <span className="ac-badge ac-badge-muted">
                        {rule.isSystem ? '内置逻辑' : '自定义模板'}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="ac-uid-example-list">
                      {(rule.samples || []).slice(0, 4).map(ex => (
                        <span key={ex} className="ac-uid-example-chip">
                          {ex}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    {rule.allowSelfPick && (rule.salePrice ?? 0) > 0 ? (
                      <span className="ac-badge ac-badge-accent" style={{ fontFamily: 'var(--font-mono)' }}>
                        自助 {rule.salePrice} SS
                      </span>
                    ) : (
                      <span className="ac-badge ac-badge-muted">仅拦截保留</span>
                    )}
                  </td>
                  <td>
                    <span className={`ac-badge${rule.enabled ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                      {rule.enabled ? '自动拦截' : '已停用'}
                    </span>
                  </td>
                  <td>
                    <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="ac-btn"
                        onClick={() => {
                          setPriceRuleTarget(rule)
                          setPriceRuleAllow(Boolean(rule.allowSelfPick))
                          setPriceRuleVal(String(rule.salePrice && rule.salePrice > 0 ? rule.salePrice : 400))
                        }}
                      >
                        自助定价
                      </button>
                      <button
                        type="button"
                        className={`ac-btn${rule.enabled ? '' : ' ac-btn-primary'}`}
                        onClick={() => void toggleRule(rule)}
                      >
                        {rule.enabled ? '停用' : '启用'}
                      </button>
                      {!rule.isSystem && (
                        <button
                          type="button"
                          className="ac-btn ac-btn-danger"
                          onClick={() => setDeleteRuleTarget(rule)}
                        >
                          删除
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <AssignUidModal
        open={assignModalUid !== null}
        initialUid={assignModalUid || ''}
        onClose={() => setAssignModalUid(null)}
        onAssigned={() => {
          void loadOverview()
          if (checkRes) void handleCheckUid(undefined, String(checkRes.uid))
          onMutated?.()
        }}
      />

      <AdminModal
        open={Boolean(priceResTarget)}
        title={priceResTarget ? `山石靓号阁定价 · UID ${priceResTarget.uidStart}` : ''}
        onClose={() => !busy && setPriceResTarget(null)}
        width="min(440px, 94vw)"
      >
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={priceResForSale}
              onChange={e => setPriceResForSale(e.target.checked)}
            />
            <span>上架至前台「山石市集 · 靓号阁」允许会员使用山石购买</span>
          </label>
          <div className="ac-field">
            <label>山石售价 (SS)</label>
            <input
              type="number"
              min={0}
              className="ac-input"
              value={priceResVal}
              onChange={e => setPriceResVal(e.target.value)}
            />
          </div>
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" onClick={() => setPriceResTarget(null)}>
            取消
          </button>
          <button type="button" className="ac-btn ac-btn-primary" disabled={busy} onClick={() => void saveReservationPrice()}>
            {busy ? '保存中…' : '保存定价'}
          </button>
        </div>
      </AdminModal>

      <AdminModal
        open={Boolean(priceRuleTarget)}
        title={priceRuleTarget ? `规则自助选号定价 · ${priceRuleTarget.name}` : ''}
        onClose={() => !busy && setPriceRuleTarget(null)}
        width="min(460px, 94vw)"
      >
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={priceRuleAllow}
              onChange={e => setPriceRuleAllow(e.target.checked)}
            />
            <span>开放前台「定制查号台」按此规则自动报价并自助购买</span>
          </label>
          <div className="ac-field">
            <label>命中该规则时的统一定价 (SS)</label>
            <input
              type="number"
              min={0}
              className="ac-input"
              value={priceRuleVal}
              onChange={e => setPriceRuleVal(e.target.value)}
            />
          </div>
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" onClick={() => setPriceRuleTarget(null)}>
            取消
          </button>
          <button type="button" className="ac-btn ac-btn-primary" disabled={busy} onClick={() => void saveRulePrice()}>
            {busy ? '保存中…' : '保存规则定价'}
          </button>
        </div>
      </AdminModal>

      <ConfirmDialog
        open={Boolean(deleteResTarget)}
        title={deleteResTarget?.action === 'release' ? '撤销释放例外' : '确认移除保留项'}
        message={
          deleteResTarget
            ? deleteResTarget.kind === 'range'
              ? `确认移除保留号段 UID ${deleteResTarget.uidStart} — ${deleteResTarget.uidEnd}（${deleteResTarget.label}）？移除后未命中其他规则的号码将开放自动发号。`
              : `确认移除 UID ${deleteResTarget.uidStart}（${deleteResTarget.label}）记录？`
            : ''
        }
        confirmLabel="确认移除"
        onConfirm={executeDeleteReservation}
        onClose={() => setDeleteResTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteRuleTarget)}
        title="确认删除自定义靓号模板"
        message={
          deleteRuleTarget
            ? `确认删除自定义规则「${deleteRuleTarget.name}」(${deleteRuleTarget.pattern})？`
            : ''
        }
        confirmLabel="确认删除"
        onConfirm={executeDeleteRule}
        onClose={() => setDeleteRuleTarget(null)}
      />
    </div>
  )
}
