import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../guestbook/shared'
import { DownloadIcon, LedgerIcon, PlusIcon, SearchIcon } from '../components/SwissIcons'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import type { CoinLedgerItem } from '../economy/economyApi'
import { getEconomyCopy } from '../utils/i18n-economy'
import { adminApi, canRole, type AdminUser } from './adminApi'
import { AdminModal } from './AdminModal'
import { useAdminI18n } from './adminI18n'

export function EconomyLedgerView({ user }: { user: AdminUser }) {
  const { language } = useAdminI18n()
  const copy = getEconomyCopy(language)
  const isAdmin = canRole(user, ['admin'])

  const [items, setItems] = useState<CoinLedgerItem[]>([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)

  const [q, setQ] = useState('')
  const [flow, setFlow] = useState('all')
  const [category, setCategory] = useState('all')

  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjustTarget, setAdjustTarget] = useState('')
  const [adjustDelta, setAdjustDelta] = useState('100')
  const [adjustReason, setAdjustReason] = useState('')
  const [adjusting, setAdjusting] = useState(false)

  const load = useCallback(
    async (offset = 0, append = false) => {
      setLoading(true)
      try {
        const qs = new URLSearchParams({ limit: '30', offset: String(offset), flow, category, lang: language })
        if (q.trim()) qs.set('q', q.trim())
        const res = await adminApi<{ items: CoinLedgerItem[]; total: number; hasMore: boolean }>(
          `/economy/ledger?${qs.toString()}`,
        )
        setItems(prev => (append ? [...prev, ...res.items] : res.items))
        setTotal(res.total)
        setHasMore(res.hasMore)
      } catch {
        toast.error('加载全站山石账本失败')
      } finally {
        setLoading(false)
      }
    },
    [q, flow, category, language],
  )

  useEffect(() => {
    void load(0, false)
  }, [load])

  async function submitAdjust() {
    const delta = Math.round(Number(adjustDelta))
    if (!adjustTarget.trim() || !Number.isFinite(delta) || delta === 0 || !adjustReason.trim()) {
      toast.error('请填写完整目标用户、非零变动数量与调账原因')
      return
    }
    setAdjusting(true)
    try {
      await adminApi('/economy/adjust', {
        method: 'POST',
        body: JSON.stringify({
          username: adjustTarget.trim(),
          delta,
          reason: adjustReason.trim(),
        }),
      })
      toast.success('已完成手动调账并通知用户')
      setAdjustOpen(false)
      setAdjustTarget('')
      setAdjustReason('')
      void load(0, false)
    } catch (err) {
      toast.error(err instanceof ApiError ? `调账失败：${err.code}` : '调账失败')
    } finally {
      setAdjusting(false)
    }
  }

  const exportQs = new URLSearchParams({ flow, category, lang: language })
  if (q.trim()) exportQs.set('q', q.trim())

  return (
    <div className="ac-panel">
      <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <LedgerIcon size={15} />
          <h2>全站山石收支账本审计</h2>
          <span className="ac-badge ac-badge-muted">共 {total} 条流水</span>
        </div>
        <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
          <a
            href={`/api/admin/economy/ledger/export?${exportQs.toString()}`}
            className="ac-btn"
            download
          >
            <DownloadIcon size={12} /> 导出 CSV
          </a>
          {isAdmin && (
            <button
              type="button"
              className="ac-btn ac-btn-primary"
              onClick={() => {
                setAdjustTarget('')
                setAdjustDelta('100')
                setAdjustReason('')
                setAdjustOpen(true)
              }}
            >
              <PlusIcon size={12} /> 手动调账
            </button>
          )}
        </div>
      </div>

      <div className="ac-toolbar ac-toolbar-start ac-eco-ledger-toolbar" style={{ marginBottom: 14 }}>
        <input
          className="ac-input ac-eco-ledger-search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="搜索用户名 / UID / 备注 / 关联 ID…"
          onKeyDown={e => {
            if (e.key === 'Enter') void load(0, false)
          }}
        />
        <SwissSelect
          size="sm"
          className="ac-eco-select-flow"
          value={flow}
          onChange={setFlow}
          ariaLabel="收支方向"
          options={[
            { value: 'all', label: '全部收支' },
            { value: 'in', label: '仅产出 (+)' },
            { value: 'out', label: '仅消耗 (−)' },
          ]}
        />
        <SwissSelect
          size="sm"
          className="ac-eco-select-cat"
          value={category}
          onChange={setCategory}
          ariaLabel="业务分类"
          options={[
            { value: 'all', label: '全部分类' },
            { value: 'checkin_bonus', label: '签到与奖励' },
            { value: 'content_interact', label: '内容与互动' },
            { value: 'tip_bounty', label: '打赏与悬赏' },
            { value: 'resource_unlock', label: '资源解锁' },
            { value: 'upgrade_item', label: '晋阶与基础权益' },
            { value: 'market_shop', label: '道具与头像标框' },
            { value: 'medals', label: '典藏勋章铸造' },
            { value: 'uid_market', label: 'UID 靓号购置' },
            { value: 'arcade_game', label: '山石游艺' },
            { value: 'governance_adjust', label: '治理与调账' },
          ]}
        />
        <button type="button" className="ac-btn ac-btn-primary" onClick={() => void load(0, false)}>
          <SearchIcon size={12} /> 查询
        </button>
      </div>

      <div className="ac-table-wrap">
        <table className="ac-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>用户</th>
              <th>类型</th>
              <th>说明</th>
              <th style={{ textAlign: 'right' }}>变动</th>
              <th style={{ textAlign: 'right' }}>结余</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>
                  {loading ? '正在检索流水…' : '暂无符合条件的流水记录'}
                </td>
              </tr>
            ) : (
              items.map(item => (
                <tr key={item.id}>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                    {item.displayTime || item.createdAt.slice(0, 16).replace('T', ' ')}
                  </td>
                  <td>
                    {item.user ? (
                      <span>
                        <strong>{item.user.displayName}</strong>{' '}
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--muted)' }}>
                          @{item.user.username}
                          {item.user.uid ? ` #${item.user.uid}` : ''}
                        </span>
                      </span>
                    ) : (
                      item.userId.slice(0, 8)
                    )}
                  </td>
                  <td>
                    <span className="ac-badge ac-badge-muted">
                      {item.displayKind || copy.kindLabels[item.kind] || item.kind}
                    </span>
                  </td>
                  <td>{item.displayNote || item.note}</td>
                  <td
                    style={{
                      textAlign: 'right',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                      color: item.delta >= 0 ? 'var(--accent)' : 'var(--ink)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.delta >= 0 ? `+${item.delta}` : item.delta} SS
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                    {item.balanceAfter.toLocaleString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {hasMore && (
        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center' }}>
          <button type="button" className="ac-btn" disabled={loading} onClick={() => void load(items.length, true)}>
            {loading ? '加载中…' : '加载更多流水'}
          </button>
        </div>
      )}

      <AdminModal
        open={adjustOpen}
        title="站长手动调账（记入审计并通知用户）"
        onClose={() => !adjusting && setAdjustOpen(false)}
        width="min(480px, 94vw)"
      >
        <div className="ac-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ac-field">
            <label>目标用户名或数字 UID</label>
            <input
              className="ac-input"
              value={adjustTarget}
              onChange={e => setAdjustTarget(e.target.value)}
              placeholder="例如：alice 或 1001"
            />
          </div>
          <div className="ac-field">
            <label>变动数量（正数增加，负数扣除 SS）</label>
            <input
              type="number"
              className="ac-input"
              value={adjustDelta}
              onChange={e => setAdjustDelta(e.target.value)}
              placeholder="100 或 -50"
            />
          </div>
          <div className="ac-field">
            <label>调账原因（必填，展示于用户账本与通知）</label>
            <input
              className="ac-input"
              value={adjustReason}
              onChange={e => setAdjustReason(e.target.value)}
              placeholder="例如：优质活动投稿奖励 / 违规刷分回撤"
            />
          </div>
        </div>
        <div className="ac-modal-foot">
          <button type="button" className="ac-btn" disabled={adjusting} onClick={() => setAdjustOpen(false)}>
            取消
          </button>
          <button type="button" className="ac-btn ac-btn-primary" disabled={adjusting} onClick={() => void submitAdjust()}>
            {adjusting ? '提交中…' : '确认调账'}
          </button>
        </div>
      </AdminModal>
    </div>
  )
}
