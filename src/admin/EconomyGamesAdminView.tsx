import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../guestbook/shared'
import { ArcadeGridIcon, RefreshIcon } from '../components/SwissIcons'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import type { GamesConfig, QuarryPrizeConfig, WheelSegmentConfig } from '../economy/economyApi'
import { adminApi } from './adminApi'
import { AdminSubTabs } from './AdminSubTabs'

export type EconomyGamesSubTab = 'quarry' | 'codebreaker' | 'mines' | 'wheel' | 'blackjack' | 'hilo'

interface AdminGameMetrics {
  gameType: string
  plays: number
  wins: number
  totalBet: number
  totalPayout: number
  netBurn: number
}

interface AdminGamesOverviewData {
  config: GamesConfig
  totals: {
    plays: number
    totalBet: number
    totalPayout: number
    netBurn: number
    burnRatePct: number
  }
  byGame: Record<EconomyGamesSubTab, AdminGameMetrics>
}

const WHEEL_TONE_OPTIONS: Array<{ value: WheelSegmentConfig['tone']; label: string }> = [
  { value: 'paper', label: '纸白' },
  { value: 'stone', label: '浅灰' },
  { value: 'muted', label: '碳灰' },
  { value: 'ink', label: '墨黑' },
  { value: 'vermilion', label: '朱砂' },
  { value: 'gold', label: '朱砂金' },
]

function parseIntList(raw: string, fallback: number[], maxVal = 100_000): number[] {
  const nums = raw
    .split(/[,，\s]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= maxVal)
    .map((n) => Math.round(n))
  return nums.length > 0 ? Array.from(new Set(nums)).sort((a, b) => a - b) : fallback
}

export function EconomyGamesAdminView({
  activeSubTab = 'quarry',
  onSubTabChange,
}: {
  activeSubTab?: EconomyGamesSubTab
  onSubTabChange?: (next: EconomyGamesSubTab) => void
}) {
  const [subTab, setSubTab] = useState<EconomyGamesSubTab>(activeSubTab)
  const [data, setData] = useState<AdminGamesOverviewData | null>(null)
  const [draft, setDraft] = useState<GamesConfig | null>(null)
  const [betOptsStr, setBetOptsStr] = useState('10, 20, 50')
  const [mineOptsStr, setMineOptsStr] = useState('3, 5, 8')
  const [wheelBetOptsStr, setWheelBetOptsStr] = useState('10, 20, 50')
  const [bjBetOptsStr, setBjBetOptsStr] = useState('10, 20, 50')
  const [hiloBetOptsStr, setHiloBetOptsStr] = useState('10, 20, 50')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setSubTab(activeSubTab)
  }, [activeSubTab])

  function switchTab(next: EconomyGamesSubTab) {
    setSubTab(next)
    onSubTabChange?.(next)
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminApi<AdminGamesOverviewData>('/economy/games')
      const normalizedCfg: GamesConfig = {
        ...res.config,
        wheel: res.config.wheel ?? { enabled: true, dailyMaxPlays: 15, betOptions: [10, 20, 50], segments: [] },
        blackjack: res.config.blackjack ?? {
          enabled: true,
          dailyMaxPlays: 15,
          betOptions: [10, 20, 50],
          blackjackPayoutMultiplier: 2.3,
          allowDouble: true,
        },
        hilo: res.config.hilo ?? {
          enabled: true,
          dailyMaxPlays: 12,
          betOptions: [10, 20, 50],
          houseEdgePct: 5,
          maxPayoutMultiplier: 15,
          freeSkips: 2,
        },
      }
      setData({ ...res, config: normalizedCfg })
      setDraft(normalizedCfg)
      setBetOptsStr((normalizedCfg.mines.betOptions || [10, 20, 50]).join(', '))
      setMineOptsStr((normalizedCfg.mines.mineOptions || [3, 5, 8]).join(', '))
      setWheelBetOptsStr((normalizedCfg.wheel.betOptions || [10, 20, 50]).join(', '))
      setBjBetOptsStr((normalizedCfg.blackjack.betOptions || [10, 20, 50]).join(', '))
      setHiloBetOptsStr((normalizedCfg.hilo.betOptions || [10, 20, 50]).join(', '))
    } catch {
      toast.error('加载山石游艺配置失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function patchPrize(idx: number, patch: Partial<QuarryPrizeConfig>) {
    setDraft(prev => {
      if (!prev) return prev
      const nextPrizes = prev.quarry.prizes.map((p, i) => (i === idx ? { ...p, ...patch } : p))
      return { ...prev, quarry: { ...prev.quarry, prizes: nextPrizes } }
    })
  }

  function patchWheelSegment(idx: number, patch: Partial<WheelSegmentConfig>) {
    setDraft(prev => {
      if (!prev) return prev
      const nextSegs = prev.wheel.segments.map((s, i) => (i === idx ? { ...s, ...patch } : s))
      return { ...prev, wheel: { ...prev.wheel, segments: nextSegs } }
    })
  }

  async function save() {
    if (!draft) return
    const nextGames: GamesConfig = {
      ...draft,
      mines: {
        ...draft.mines,
        betOptions: parseIntList(betOptsStr, draft.mines.betOptions),
        mineOptions: parseIntList(mineOptsStr, draft.mines.mineOptions, 20),
      },
      wheel: {
        ...draft.wheel,
        betOptions: parseIntList(wheelBetOptsStr, draft.wheel.betOptions),
      },
      blackjack: {
        ...draft.blackjack,
        betOptions: parseIntList(bjBetOptsStr, draft.blackjack.betOptions),
      },
      hilo: {
        ...draft.hilo,
        betOptions: parseIntList(hiloBetOptsStr, draft.hilo.betOptions),
      },
    }
    setSaving(true)
    try {
      await adminApi('/economy/settings', {
        method: 'PUT',
        body: JSON.stringify({ economy: { games: nextGames } }),
      })
      toast.success('山石游艺参数、开关与概率表已保存热生效')
      void load()
    } catch (err) {
      toast.error(err instanceof ApiError ? `保存失败：${err.code}` : '保存游艺配置失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !draft) {
    return (
      <div className="ac-panel">
        <p style={{ color: 'var(--muted)' }}>正在加载游艺大盘与动态配置…</p>
      </div>
    )
  }
  if (!draft || !data) return null

  const totalWeight = draft.quarry.prizes.reduce((acc, p) => acc + Math.max(0, Number(p.weight || 0)), 0) || 1
  const wheelTotalWeight = draft.wheel.segments.reduce((acc, s) => acc + Math.max(0, Number(s.weight || 0)), 0) || 1
  const wheelRtpPct =
    draft.wheel.segments.reduce(
      (acc, s) => acc + (Math.max(0, Number(s.weight || 0)) / wheelTotalWeight) * Math.max(0, Number(s.multiplier || 0)),
      0,
    ) * 100
  const wheelBurnPct = 100 - wheelRtpPct

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* KPI & Global Toggle */}
      <section className="ac-panel">
        <div className="ac-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ArcadeGridIcon size={15} />
            <h2>山石游艺厅风控大盘与热配</h2>
            <span className={`ac-badge${draft.enabled ? ' ac-badge-accent' : ' ac-badge-muted'}`}>
              {draft.enabled ? '已开放' : '已暂停'}
            </span>
          </div>
          <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
            <label className="ac-toolbar-check">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={e => setDraft({ ...draft, enabled: e.target.checked })}
              />
              <span>开放游艺总开关</span>
            </label>
            <button type="button" className="ac-btn" onClick={() => void load()} disabled={loading}>
              <RefreshIcon size={12} /> 刷新
            </button>
            <button type="button" className="ac-btn ac-btn-primary" onClick={() => void save()} disabled={saving}>
              {saving ? '保存中…' : '保存游艺配置'}
            </button>
          </div>
        </div>

        <div className="ac-uid-kpi-grid" style={{ marginBottom: 14 }}>
          <div className="ac-uid-kpi">
            <span className="ac-uid-kpi-label">全站游艺总对局</span>
            <strong className="ac-uid-kpi-val">{data.totals.plays.toLocaleString()} 局</strong>
          </div>
          <div className="ac-uid-kpi">
            <span className="ac-uid-kpi-label">玩家累计投入</span>
            <strong className="ac-uid-kpi-val">{data.totals.totalBet.toLocaleString()} SS</strong>
          </div>
          <div className="ac-uid-kpi">
            <span className="ac-uid-kpi-label">系统累计派奖</span>
            <strong className="ac-uid-kpi-val">{data.totals.totalPayout.toLocaleString()} SS</strong>
          </div>
          <div className="ac-uid-kpi">
            <span className="ac-uid-kpi-label">净回收（销毁率）</span>
            <strong className="ac-uid-kpi-val is-accent">
              {data.totals.netBurn >= 0 ? `+${data.totals.netBurn}` : data.totals.netBurn} SS
              <em className="ac-uid-kpi-sub"> ({data.totals.burnRatePct}%)</em>
            </strong>
          </div>
        </div>

        <AdminSubTabs
          active={subTab}
          onChange={switchTab}
          ariaLabel="游艺项目切换"
          items={[
            { id: 'quarry', label: `采石盲盒 · ${data.byGame.quarry.plays}` },
            { id: 'codebreaker', label: `密码破译 · ${data.byGame.codebreaker.plays}` },
            { id: 'mines', label: `山石探矿 · ${data.byGame.mines.plays}` },
            { id: 'wheel', label: `幸运大转盘 · ${data.byGame.wheel?.plays ?? 0}` },
            { id: 'blackjack', label: `二十一点 · ${data.byGame.blackjack?.plays ?? 0}` },
            { id: 'hilo', label: `高低牌链 · ${data.byGame.hilo?.plays ?? 0}` },
          ]}
        />

        {/* SUBTAB 1: QUARRY */}
        {subTab === 'quarry' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 14 }}>
            <div className="ac-form-grid ac-form-grid-3">
              <div className="ac-field ac-field-full">
                <label>采石盲盒开关</label>
                <label className={`ac-check-box${draft.quarry.enabled ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={draft.quarry.enabled}
                    onChange={e => setDraft({ ...draft, quarry: { ...draft.quarry, enabled: e.target.checked } })}
                  />
                  <span>{draft.quarry.enabled ? '开放中' : '已关闭'}</span>
                </label>
              </div>
              <div className="ac-field">
                <label>单次开石成本 (SS)</label>
                <input
                  type="number"
                  min={1}
                  className="ac-input"
                  value={draft.quarry.cost}
                  onChange={e => setDraft({ ...draft, quarry: { ...draft.quarry, cost: Number(e.target.value) } })}
                />
              </div>
              <div className="ac-field">
                <label>每日限抽次数（防沉迷）</label>
                <input
                  type="number"
                  min={1}
                  className="ac-input"
                  value={draft.quarry.dailyMaxPlays}
                  onChange={e =>
                    setDraft({ ...draft, quarry: { ...draft.quarry, dailyMaxPlays: Number(e.target.value) } })
                  }
                />
              </div>
              <div className="ac-field">
                <label>保底阈值（每 N 抽必出稀有+）</label>
                <input
                  type="number"
                  min={2}
                  className="ac-input"
                  value={draft.quarry.pityThreshold}
                  onChange={e =>
                    setDraft({ ...draft, quarry: { ...draft.quarry, pityThreshold: Number(e.target.value) } })
                  }
                />
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>透明奖池与权重热配（前台自动换算百分比展示）</h3>
              <div className="ac-table-wrap">
                <table className="ac-table">
                  <thead>
                    <tr>
                      <th>奖品中文名</th>
                      <th>类型</th>
                      <th>数值 / 道具键</th>
                      <th>重复折算(SS)</th>
                      <th>权重</th>
                      <th style={{ textAlign: 'right' }}>实时概率</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.quarry.prizes.map((p, idx) => (
                      <tr key={p.key}>
                        <td>
                          <input
                            className="ac-input"
                            style={{ width: 148 }}
                            value={p.labelZh}
                            onChange={e => patchPrize(idx, { labelZh: e.target.value })}
                          />
                        </td>
                        <td>
                          <span className="ac-badge ac-badge-muted">{p.kind}</span>
                        </td>
                        <td>
                          <input
                            className="ac-input"
                            style={{ width: 156 }}
                            value={p.value}
                            onChange={e => patchPrize(idx, { value: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            className="ac-input"
                            style={{ width: 84 }}
                            value={p.fallbackCoins}
                            onChange={e => patchPrize(idx, { fallbackCoins: Number(e.target.value) })}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            className="ac-input"
                            style={{ width: 78 }}
                            value={p.weight}
                            onChange={e => patchPrize(idx, { weight: Number(e.target.value) })}
                          />
                        </td>
                        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                          {((Math.max(0, Number(p.weight || 0)) / totalWeight) * 100).toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 2: CODEBREAKER */}
        {subTab === 'codebreaker' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
            <div className="ac-form-grid ac-form-grid-3">
              <div className="ac-field ac-field-full">
                <label>密码破译开关</label>
                <label className={`ac-check-box${draft.codebreaker.enabled ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={draft.codebreaker.enabled}
                    onChange={e =>
                      setDraft({ ...draft, codebreaker: { ...draft.codebreaker, enabled: e.target.checked } })
                    }
                  />
                  <span>{draft.codebreaker.enabled ? '开放中' : '已关闭'}</span>
                </label>
              </div>
              <div className="ac-field">
                <label>单局入场费 (SS)</label>
                <input
                  type="number"
                  min={1}
                  className="ac-input"
                  value={draft.codebreaker.cost}
                  onChange={e =>
                    setDraft({ ...draft, codebreaker: { ...draft.codebreaker, cost: Number(e.target.value) } })
                  }
                />
              </div>
              <div className="ac-field">
                <label>每日限玩局数</label>
                <input
                  type="number"
                  min={1}
                  className="ac-input"
                  value={draft.codebreaker.dailyMaxPlays}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      codebreaker: { ...draft.codebreaker, dailyMaxPlays: Number(e.target.value) },
                    })
                  }
                />
              </div>
              <div className="ac-field">
                <label>最大推理步数</label>
                <input
                  type="number"
                  min={4}
                  max={10}
                  className="ac-input"
                  value={draft.codebreaker.maxAttempts}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      codebreaker: { ...draft.codebreaker, maxAttempts: Number(e.target.value) },
                    })
                  }
                />
              </div>
            </div>
            <div className="ac-form-grid">
              <div className="ac-field">
                <label>1–3 步破译奖励 (SS)</label>
                <input
                  type="number"
                  className="ac-input"
                  value={draft.codebreaker.rewardStep1_3}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      codebreaker: { ...draft.codebreaker, rewardStep1_3: Number(e.target.value) },
                    })
                  }
                />
              </div>
              <div className="ac-field">
                <label>4 步破译奖励 (SS)</label>
                <input
                  type="number"
                  className="ac-input"
                  value={draft.codebreaker.rewardStep4}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      codebreaker: { ...draft.codebreaker, rewardStep4: Number(e.target.value) },
                    })
                  }
                />
              </div>
              <div className="ac-field">
                <label>5 步破译奖励 (SS)</label>
                <input
                  type="number"
                  className="ac-input"
                  value={draft.codebreaker.rewardStep5}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      codebreaker: { ...draft.codebreaker, rewardStep5: Number(e.target.value) },
                    })
                  }
                />
              </div>
              <div className="ac-field">
                <label>6 步破译奖励 (SS)</label>
                <input
                  type="number"
                  className="ac-input"
                  value={draft.codebreaker.rewardStep6}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      codebreaker: { ...draft.codebreaker, rewardStep6: Number(e.target.value) },
                    })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 3: MINES */}
        {subTab === 'mines' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
            <div className="ac-form-grid ac-form-grid-3">
              <div className="ac-field ac-field-full">
                <label>山石探矿开关</label>
                <label className={`ac-check-box${draft.mines.enabled ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={draft.mines.enabled}
                    onChange={e => setDraft({ ...draft, mines: { ...draft.mines, enabled: e.target.checked } })}
                  />
                  <span>{draft.mines.enabled ? '开放中' : '已关闭'}</span>
                </label>
              </div>
              <div className="ac-field">
                <label>每日限玩局数</label>
                <input
                  type="number"
                  min={1}
                  className="ac-input"
                  value={draft.mines.dailyMaxPlays}
                  onChange={e =>
                    setDraft({ ...draft, mines: { ...draft.mines, dailyMaxPlays: Number(e.target.value) } })
                  }
                />
              </div>
              <div className="ac-field">
                <label>经济回收边际 (%)</label>
                <input
                  type="number"
                  min={0}
                  max={35}
                  className="ac-input"
                  value={draft.mines.houseEdgePct}
                  onChange={e =>
                    setDraft({ ...draft, mines: { ...draft.mines, houseEdgePct: Number(e.target.value) } })
                  }
                />
              </div>
              <div className="ac-field">
                <label>单局封顶倍率 (×)</label>
                <input
                  type="number"
                  step="0.5"
                  min={1.5}
                  max={100}
                  className="ac-input"
                  value={draft.mines.maxPayoutMultiplier}
                  onChange={e =>
                    setDraft({ ...draft, mines: { ...draft.mines, maxPayoutMultiplier: Number(e.target.value) } })
                  }
                />
              </div>
            </div>
            <div className="ac-form-grid">
              <div className="ac-field">
                <label>可选投注档位（逗号分隔）</label>
                <input
                  className="ac-input"
                  value={betOptsStr}
                  onChange={e => setBetOptsStr(e.target.value)}
                  placeholder="10, 20, 50"
                />
              </div>
              <div className="ac-field">
                <label>可选暗礁数量（1–20，逗号分隔）</label>
                <input
                  className="ac-input"
                  value={mineOptsStr}
                  onChange={e => setMineOptsStr(e.target.value)}
                  placeholder="3, 5, 8"
                />
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 4: SWISS FORTUNE WHEEL */}
        {subTab === 'wheel' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 14 }}>
            <div className="ac-form-grid ac-form-grid-3">
              <div className="ac-field ac-field-full">
                <label>瑞士精密大转盘开关</label>
                <label className={`ac-check-box${draft.wheel.enabled ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={draft.wheel.enabled}
                    onChange={e => setDraft({ ...draft, wheel: { ...draft.wheel, enabled: e.target.checked } })}
                  />
                  <span>{draft.wheel.enabled ? '开放中' : '已关闭'}</span>
                </label>
              </div>
              <div className="ac-field">
                <label>每日限转次数（防沉迷）</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  className="ac-input"
                  value={draft.wheel.dailyMaxPlays}
                  onChange={e =>
                    setDraft({ ...draft, wheel: { ...draft.wheel, dailyMaxPlays: Number(e.target.value) } })
                  }
                />
              </div>
              <div className="ac-field">
                <label>可选押注档位（逗号分隔）</label>
                <input
                  className="ac-input"
                  value={wheelBetOptsStr}
                  onChange={e => setWheelBetOptsStr(e.target.value)}
                  placeholder="10, 20, 50"
                />
              </div>
              <div className="ac-field">
                <label>当前理论回报率 / 预计回收</label>
                <div
                  className="ac-input"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 700,
                    color: wheelRtpPct > 100 ? 'var(--danger, #c62828)' : 'var(--accent)',
                  }}
                >
                  <span>RTP {wheelRtpPct.toFixed(1)}%</span>
                  <span>回收 {wheelBurnPct >= 0 ? `+${wheelBurnPct.toFixed(1)}%` : `${wheelBurnPct.toFixed(1)}%`}</span>
                </div>
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>
                12 扇区倍率、权重与色档热配（修改即实时重算 RTP，建议控制在 92%–96%）
              </h3>
              <div className="ac-table-wrap">
                <table className="ac-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>中文名</th>
                      <th>英文名</th>
                      <th>倍率 (×)</th>
                      <th>权重</th>
                      <th>表盘色档</th>
                      <th style={{ textAlign: 'right' }}>命中率</th>
                      <th style={{ textAlign: 'right' }}>期望贡献</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.wheel.segments.map((seg, idx) => {
                      const prob = Math.max(0, Number(seg.weight || 0)) / wheelTotalWeight
                      const ev = prob * Math.max(0, Number(seg.multiplier || 0)) * 100
                      return (
                        <tr key={`${seg.key}-${idx}`}>
                          <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--muted)' }}>
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td>
                            <input
                              className="ac-input"
                              style={{ width: 126 }}
                              value={seg.labelZh}
                              onChange={e => patchWheelSegment(idx, { labelZh: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              className="ac-input"
                              style={{ width: 126 }}
                              value={seg.labelEn}
                              onChange={e => patchWheelSegment(idx, { labelEn: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              max={100}
                              className="ac-input"
                              style={{ width: 76 }}
                              value={seg.multiplier}
                              onChange={e => patchWheelSegment(idx, { multiplier: Number(e.target.value) })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              max={1000}
                              className="ac-input"
                              style={{ width: 78 }}
                              value={seg.weight}
                              onChange={e => patchWheelSegment(idx, { weight: Number(e.target.value) })}
                            />
                          </td>
                          <td style={{ minWidth: 108 }}>
                            <SwissSelect
                              size="sm"
                              value={seg.tone}
                              options={WHEEL_TONE_OPTIONS}
                              onChange={v => patchWheelSegment(idx, { tone: v as WheelSegmentConfig['tone'] })}
                              ariaLabel={`扇区 ${idx + 1} 色档`}
                            />
                          </td>
                          <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                            {(prob * 100).toFixed(1)}%
                          </td>
                          <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                            {ev.toFixed(2)}%
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 5: SWISS BLACKJACK */}
        {subTab === 'blackjack' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
            <div className="ac-form-grid ac-form-grid-3">
              <div className="ac-field ac-field-full">
                <label>瑞士二十一点开关</label>
                <label className={`ac-check-box${draft.blackjack.enabled ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={draft.blackjack.enabled}
                    onChange={e =>
                      setDraft({ ...draft, blackjack: { ...draft.blackjack, enabled: e.target.checked } })
                    }
                  />
                  <span>{draft.blackjack.enabled ? '开放中' : '已关闭'}</span>
                </label>
              </div>
              <div className="ac-field">
                <label>每日限玩局数</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  className="ac-input"
                  value={draft.blackjack.dailyMaxPlays}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      blackjack: { ...draft.blackjack, dailyMaxPlays: Number(e.target.value) },
                    })
                  }
                />
              </div>
              <div className="ac-field">
                <label>自然 21 点赔付倍率（2.0–2.5×）</label>
                <input
                  type="number"
                  step="0.05"
                  min={2.0}
                  max={2.5}
                  className="ac-input"
                  value={draft.blackjack.blackjackPayoutMultiplier}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      blackjack: { ...draft.blackjack, blackjackPayoutMultiplier: Number(e.target.value) },
                    })
                  }
                />
              </div>
              <div className="ac-field">
                <label>允许起手加倍 (Double)</label>
                <label className={`ac-check-box${draft.blackjack.allowDouble ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={draft.blackjack.allowDouble}
                    onChange={e =>
                      setDraft({ ...draft, blackjack: { ...draft.blackjack, allowDouble: e.target.checked } })
                    }
                  />
                  <span>{draft.blackjack.allowDouble ? '允许加倍' : '已禁用'}</span>
                </label>
              </div>
            </div>
            <div className="ac-form-grid">
              <div className="ac-field">
                <label>可选押注档位（逗号分隔）</label>
                <input
                  className="ac-input"
                  value={bjBetOptsStr}
                  onChange={e => setBjBetOptsStr(e.target.value)}
                  placeholder="10, 20, 50"
                />
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 6: HI-LO CASCADE */}
        {subTab === 'hilo' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
            <div className="ac-form-grid ac-form-grid-3">
              <div className="ac-field ac-field-full">
                <label>高低牌链开关</label>
                <label className={`ac-check-box${draft.hilo.enabled ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={draft.hilo.enabled}
                    onChange={e => setDraft({ ...draft, hilo: { ...draft.hilo, enabled: e.target.checked } })}
                  />
                  <span>{draft.hilo.enabled ? '开放中' : '已关闭'}</span>
                </label>
              </div>
              <div className="ac-field">
                <label>每日限玩局数</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  className="ac-input"
                  value={draft.hilo.dailyMaxPlays}
                  onChange={e =>
                    setDraft({ ...draft, hilo: { ...draft.hilo, dailyMaxPlays: Number(e.target.value) } })
                  }
                />
              </div>
              <div className="ac-field">
                <label>经济回收边际 (%)</label>
                <input
                  type="number"
                  min={0}
                  max={35}
                  className="ac-input"
                  value={draft.hilo.houseEdgePct}
                  onChange={e =>
                    setDraft({ ...draft, hilo: { ...draft.hilo, houseEdgePct: Number(e.target.value) } })
                  }
                />
              </div>
              <div className="ac-field">
                <label>单局封顶倍率 (×)</label>
                <input
                  type="number"
                  step="0.5"
                  min={1.5}
                  max={100}
                  className="ac-input"
                  value={draft.hilo.maxPayoutMultiplier}
                  onChange={e =>
                    setDraft({
                      ...draft,
                      hilo: { ...draft.hilo, maxPayoutMultiplier: Number(e.target.value) },
                    })
                  }
                />
              </div>
            </div>
            <div className="ac-form-grid">
              <div className="ac-field">
                <label>每局免费跳过次数 (0–5)</label>
                <input
                  type="number"
                  min={0}
                  max={5}
                  className="ac-input"
                  value={draft.hilo.freeSkips}
                  onChange={e =>
                    setDraft({ ...draft, hilo: { ...draft.hilo, freeSkips: Number(e.target.value) } })
                  }
                />
              </div>
              <div className="ac-field">
                <label>可选押注档位（逗号分隔）</label>
                <input
                  className="ac-input"
                  value={hiloBetOptsStr}
                  onChange={e => setHiloBetOptsStr(e.target.value)}
                  placeholder="10, 20, 50"
                />
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
