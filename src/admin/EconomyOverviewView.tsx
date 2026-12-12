import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../guestbook/shared'
import {
  ArcadeGridIcon,
  MarketStoreIcon,
  MedalRibbonIcon,
  PlusIcon,
  RefreshIcon,
  ShanshiCoinIcon,
  SlidersIcon,
  VanityDiamondIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { CoinLevelBadge, CustomSealBadge } from '../economy/CoinLevelBadge'
import type { EconomyConfig } from '../economy/economyApi'
import { adminApi, canRole, type AdminUser } from './adminApi'
import { AdminModal } from './AdminModal'
import { useAdminI18n } from './adminI18n'
import { EconomyMintBurnSvgChart } from './AdminTrendCharts'

interface AdminEconomyOverviewData {
  enabled: boolean
  todayBizDate: string
  totals: {
    circulatingBalance: number
    totalEarnedAllTime: number
    totalSpentAllTime: number
    holdersCount: number
    todayMinted: number
    todaySpent: number
    todayTxCount: number
    checkinsToday: number
    activeUsers7d: number
  }
  ecosystemStats?: {
    medalsOwnedTotal: number
    inventoryItemsTotal: number
    uidsForSaleCount: number
    uidsSoldCount: number
    gamesPlayedTotal: number
    gamesTotalBet: number
    gamesTotalPayout: number
  }
  channelBreakdown?: Array<{
    category: string
    totalIn: number
    totalOut: number
    txCount: number
  }>
  trend14d: Array<{ date: string; inflow: number; outflow: number; txCount: number }>
  topUsers: Array<{
    id: string
    uid: number | null
    username: string
    displayName: string
    balance: number
    earnedTotal: number
    spentTotal: number
    level: number
    levelNameZh: string
    levelNameEn: string
    levelBadgeTone?: string
    customSeal: string
  }>
  config: EconomyConfig
}

const CHANNEL_LABELS: Record<string, string> = {
  checkin_bonus: '签到与成长奖励',
  content_interact: '发帖与互动激励',
  tip_bounty: '打赏与问答悬赏',
  resource_unlock: '资源帖付费解锁',
  upgrade_item: '晋阶与基础权益',
  market_shop: '道具工坊与标框',
  medals: '典藏勋章铸造',
  uid_market: 'UID 靓号购置',
  arcade_game: '山石游艺挑战',
  governance_adjust: '治理冲正与调账',
}

export function EconomyOverviewView({
  user,
  onNavigate,
}: {
  user: AdminUser
  onNavigate: (tab: string) => void
}) {
  const { language } = useAdminI18n()
  const isAdmin = canRole(user, ['admin'])

  const [overview, setOverview] = useState<AdminEconomyOverviewData | null>(null)
  const [loading, setLoading] = useState(true)

  // Quick manual balance adjust modal
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjustTarget, setAdjustTarget] = useState('')
  const [adjustDelta, setAdjustDelta] = useState('100')
  const [adjustReason, setAdjustReason] = useState('')
  const [adjusting, setAdjusting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await adminApi<AdminEconomyOverviewData>('/economy/overview')
      setOverview(data)
    } catch {
      toast.error('加载山石经济大盘失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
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
      void load()
    } catch (err) {
      toast.error(err instanceof ApiError ? `调账失败：${err.code}` : '调账失败')
    } finally {
      setAdjusting(false)
    }
  }

  const symbol = overview?.config?.currencySymbol || 'SS'
  const ecoStats = overview?.ecosystemStats

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header Panel */}
      <section className="ac-panel">
        <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShanshiCoinIcon size={16} />
            <h2>山石经济大盘与生态流向</h2>
            {overview && (
              <span className={`ac-badge${overview.enabled ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
                {overview.enabled ? '运行中' : '已暂停'}
              </span>
            )}
          </div>
          <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="ac-btn" onClick={() => void load()} disabled={loading}>
              <RefreshIcon size={12} /> 刷新数据
            </button>
            {isAdmin && (
              <>
                <button type="button" className="ac-btn" onClick={() => onNavigate('economy-rules')}>
                  <SlidersIcon size={12} /> 产耗规则与等级
                </button>
                <button type="button" className="ac-btn" onClick={() => onNavigate('economy-market')}>
                  <MarketStoreIcon size={12} /> 道具与勋章
                </button>
                <button type="button" className="ac-btn" onClick={() => onNavigate('economy-games')}>
                  <ArcadeGridIcon size={12} /> 游艺配置
                </button>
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
              </>
            )}
          </div>
        </div>

        {loading && !overview ? (
          <p style={{ color: 'var(--muted)', padding: '16px 0' }}>正在加载经济遥测数据…</p>
        ) : overview ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Row 1: Core Currency KPIs */}
            <div className="ac-uid-kpi-grid">
              <div className="ac-uid-kpi">
                <span className="ac-uid-kpi-label">全站流通总余额</span>
                <strong className="ac-uid-kpi-val is-accent">
                  {overview.totals.circulatingBalance.toLocaleString()} {symbol}
                </strong>
              </div>
              <div className="ac-uid-kpi">
                <span className="ac-uid-kpi-label">历史累计产出 / 今日产出</span>
                <strong className="ac-uid-kpi-val">
                  +{overview.totals.totalEarnedAllTime.toLocaleString()}
                  <em className="ac-uid-kpi-sub"> · 今日 +{overview.totals.todayMinted}</em>
                </strong>
              </div>
              <div className="ac-uid-kpi">
                <span className="ac-uid-kpi-label">历史累计消耗 / 今日消耗</span>
                <strong className="ac-uid-kpi-val">
                  −{overview.totals.totalSpentAllTime.toLocaleString()}
                  <em className="ac-uid-kpi-sub"> · 今日 −{overview.totals.todaySpent}</em>
                </strong>
              </div>
              <div className="ac-uid-kpi">
                <span className="ac-uid-kpi-label">今日签到 / 7日活跃 / 持石人</span>
                <strong className="ac-uid-kpi-val">
                  {overview.totals.checkinsToday} / {overview.totals.activeUsers7d}
                  <em className="ac-uid-kpi-sub"> · {overview.totals.holdersCount} 户</em>
                </strong>
              </div>
            </div>

            {/* Row 2: Ecosystem 2.0 Channel KPIs */}
            {ecoStats && (
              <div className="ac-uid-kpi-grid">
                <div className="ac-uid-kpi" style={{ cursor: 'pointer' }} onClick={() => onNavigate('economy-market')}>
                  <span className="ac-uid-kpi-label">
                    <MarketStoreIcon size={11} /> 会员行囊道具库存
                  </span>
                  <strong className="ac-uid-kpi-val">{ecoStats.inventoryItemsTotal.toLocaleString()} 件</strong>
                </div>
                <div className="ac-uid-kpi" style={{ cursor: 'pointer' }} onClick={() => onNavigate('economy-market')}>
                  <span className="ac-uid-kpi-label">
                    <MedalRibbonIcon size={11} /> 全站已授勋章总数
                  </span>
                  <strong className="ac-uid-kpi-val">{ecoStats.medalsOwnedTotal.toLocaleString()} 枚</strong>
                </div>
                <div className="ac-uid-kpi" style={{ cursor: 'pointer' }} onClick={() => onNavigate('uid-vault')}>
                  <span className="ac-uid-kpi-label">
                    <VanityDiamondIcon size={11} /> 靓号阁在售 / 已售
                  </span>
                  <strong className="ac-uid-kpi-val">
                    {ecoStats.uidsForSaleCount}
                    <em className="ac-uid-kpi-sub"> · 已售 {ecoStats.uidsSoldCount}</em>
                  </strong>
                </div>
                <div className="ac-uid-kpi" style={{ cursor: 'pointer' }} onClick={() => onNavigate('economy-games')}>
                  <span className="ac-uid-kpi-label">
                    <ArcadeGridIcon size={11} /> 游艺总局数 / 净回收
                  </span>
                  <strong className="ac-uid-kpi-val">
                    {ecoStats.gamesPlayedTotal}
                    <em className="ac-uid-kpi-sub">
                      {' '}
                      · {ecoStats.gamesTotalBet - ecoStats.gamesTotalPayout >= 0 ? '回收' : '净发'}{' '}
                      {Math.abs(ecoStats.gamesTotalBet - ecoStats.gamesTotalPayout)} {symbol}
                    </em>
                  </strong>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* 14-Day Mint vs Burn Trend + Channel Breakdown */}
      {overview && (
        <div className="ac-uid-top-grid">
          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>近 14 日产出 vs 消耗趋势</h2>
              <span className="ac-badge ac-badge-muted">{overview.todayBizDate}</span>
            </div>
            <EconomyMintBurnSvgChart trend14d={overview.trend14d} symbol={symbol} />
          </section>

          <section className="ac-panel">
            <div className="ac-panel-head">
              <h2>全渠道收支结构拆解</h2>
              <button type="button" className="ac-btn" onClick={() => onNavigate('economy-ledger')}>
                查看全部流水
              </button>
            </div>
            <div className="ac-table-wrap">
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>业务渠道</th>
                    <th style={{ textAlign: 'right' }}>笔数</th>
                    <th style={{ textAlign: 'right' }}>累计收入</th>
                    <th style={{ textAlign: 'right' }}>累计消耗</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview.channelBreakdown || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--muted)', padding: 18 }}>
                        暂无流水统计
                      </td>
                    </tr>
                  ) : (
                    (overview.channelBreakdown || []).map(ch => (
                      <tr key={ch.category}>
                        <td>{CHANNEL_LABELS[ch.category] || ch.category}</td>
                        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{ch.txCount}</td>
                        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>
                          +{ch.totalIn.toLocaleString()}
                        </td>
                        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                          −{ch.totalOut.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Top 15 Leaderboard */}
      {overview && (
        <section className="ac-panel">
          <div className="ac-panel-head">
            <h2>山石持有排行 Top 15</h2>
            <span className="ac-badge ac-badge-muted">活跃成员实时核算</span>
          </div>
          <div className="ac-table-wrap">
            <table className="ac-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>用户</th>
                  <th>境界 / 方印</th>
                  <th style={{ textAlign: 'right' }}>可用余额</th>
                  <th style={{ textAlign: 'right' }}>累计获石</th>
                  <th style={{ textAlign: 'right' }}>累计消耗</th>
                  {isAdmin && <th>操作</th>}
                </tr>
              </thead>
              <tbody>
                {overview.topUsers.map((u, idx) => (
                  <tr key={u.id}>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{idx + 1}</td>
                    <td>
                      <strong>{u.displayName}</strong>{' '}
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--muted)' }}>
                        @{u.username}
                        {u.uid ? ` #${u.uid}` : ''}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <CoinLevelBadge
                          level={u.level}
                          levelInfo={{
                            level: u.level,
                            nameZh: u.levelNameZh,
                            nameEn: u.levelNameEn,
                            badgeTone: u.levelBadgeTone,
                          }}
                          lang={language}
                          showTitle
                          compact
                        />
                        {u.customSeal && <CustomSealBadge seal={u.customSeal} compact />}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      {u.balance.toLocaleString()} {symbol}
                    </td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>
                      +{u.earnedTotal.toLocaleString()}
                    </td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                      −{u.spentTotal.toLocaleString()}
                    </td>
                    {isAdmin && (
                      <td>
                        <button
                          type="button"
                          className="ac-btn"
                          onClick={() => {
                            setAdjustTarget(u.username)
                            setAdjustDelta('50')
                            setAdjustReason('')
                            setAdjustOpen(true)
                          }}
                        >
                          调账
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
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
            <label>变动数量（正数增加，负数扣除 {symbol}）</label>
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
