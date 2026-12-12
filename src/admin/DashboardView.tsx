import { useCallback, useEffect, useState } from 'react'
import { CommentIcon, EyeIcon, HeartIcon } from '../blog/BlogIcons'
import { ArrowRightIcon, DownloadIcon, RefreshIcon, ReplyCornerIcon, ShanshiCoinIcon } from '../components/SwissIcons'
import { GuestbookAvatar } from '../guestbook/shared'
import { renderTextWithSwissEmojis } from '../guestbook/swissEmojis'
import {
  adminApi,
  canRole,
  formatAdminTime,
  formatAuditAction,
  formatBytes,
  type AdminUser,
  type DashboardData,
} from './adminApi'
import { formatAuditTargetType, formatWebhookPreset, useAdminI18n } from './adminI18n'
import { CommunityTrendPanel } from './AdminTrendCharts'

interface DashboardViewProps {
  user: AdminUser
  onNavigate: (tab: string) => void
  onNewPost: () => void
  onEditPost: (postId: string) => void
  canCreatePost: boolean
}

function formatWords(count: number): string {
  if (!count || count <= 0) return '0 字'
  if (count >= 10000) return `${(count / 10000).toFixed(1)} 万字`
  return `${count.toLocaleString()} 字`
}

function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${mi}`
}

function formatClock(iso: string | null | undefined): string {
  if (!iso) return '--:--'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '--:--'
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const LANG_LABELS: Record<string, string> = {
  zh: '简体中文',
  'zh-TW': '繁體中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  ru: 'Русский',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
  pt: 'Português',
}

export function DashboardView({
  user,
  onNavigate,
  onNewPost,
  onEditPost,
  canCreatePost,
}: DashboardViewProps) {
  const { language } = useAdminI18n()
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [trendRev, setTrendRev] = useState(0)
  const [activeChartIdx, setActiveChartIdx] = useState(0)

  const loadDashboard = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true)
      setTrendRev(r => r + 1)
    }
    try {
      const next = await adminApi<DashboardData>('/dashboard')
      setData(next)
      setError(null)
    } catch {
      setError('无法加载仪表盘统计数据，请检查后端服务状态。')
    } finally {
      if (isManual) setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard(false)
  }, [loadDashboard])

  if (error && !data) return <div className="ac-notice is-error">{error}</div>
  if (!data) {
    return (
      <div className="ac-dash-skeleton" aria-busy="true">
        <div className="ac-panel">正在同步控制台遥测数据…</div>
      </div>
    )
  }

  const isAdmin = canRole(user, ['admin'])
  const canModerateGb = canRole(user, ['admin', 'moderator'])

  const pendingComments = data.comments.pending
  const pendingGuestbook = data.guestbook.pending
  const pendingLinks = data.links?.pending ?? 0
  const totalPending = pendingComments + pendingGuestbook + pendingLinks
  const totalInteractions = data.comments.published + data.guestbook.published

  const avgViews =
    data.posts.published > 0 ? Math.round(data.views / data.posts.published) : 0
  const likeRate =
    data.views > 0 ? ((data.likes / data.views) * 100).toFixed(1) : '0.0'

  const firstPendingTab =
    pendingComments > 0
      ? 'comments'
      : pendingGuestbook > 0 && canModerateGb
        ? 'guestbook'
        : pendingLinks > 0
          ? 'links'
          : 'comments'

  const statusTone =
    data.failedNotifications > 0
      ? 'danger'
      : totalPending > 0
        ? 'accent'
        : 'ok'
  const statusText =
    data.failedNotifications > 0
      ? `投递异常 · ${data.failedNotifications} 项`
      : totalPending > 0
        ? `待审队列 · ${totalPending} 项`
        : '系统运行正常'

  // SVG chart metrics for Top 6 published posts
  const chartPosts = data.topPosts.slice(0, 6)
  const safeActiveIdx =
    chartPosts.length > 0 ? Math.min(activeChartIdx, chartPosts.length - 1) : 0
  const activePost = chartPosts[safeActiveIdx] || null
  const maxViews = Math.max(1, ...chartPosts.map(p => p.viewCount))
  const maxEngage = Math.max(
    1,
    ...chartPosts.map(p => p.likeCount + (p.commentCount ?? 0)),
  )

  const SVG_W = 540
  const SVG_H = 166
  const PAD_L = 40
  const PAD_R = 32
  const PAD_T = 16
  const PAD_B = 26
  const PLOT_W = SVG_W - PAD_L - PAD_R
  const PLOT_H = SVG_H - PAD_T - PAD_B
  const slotCount = Math.max(1, chartPosts.length)
  const slotW = PLOT_W / slotCount

  const postTotalForBar = Math.max(1, data.posts.total)
  const categories = (data.categories || []).filter(c => c.count > 0)
  const maxCatCount = Math.max(1, ...categories.map(c => c.count))
  const totalPublishedForCat = Math.max(1, data.posts.published)
  const langs = data.langs || []
  const totalLangPosts = Math.max(
    1,
    langs.reduce((s, x) => s + x.count, 0),
  )

  const recentInteractions = (data.recentInteractions || []).slice(0, 5)
  const scheduledPosts = data.scheduledPosts || []
  const sys = data.system

  return (
    <div className="ac-dash">
      {/* ── Band A: Operational Command Strip ── */}
      <section className={`ac-dash-cmd is-${statusTone}`}>
        <div className="ac-dash-cmd-left">
          <div className="ac-dash-status-row">
            <span className={`ac-dash-pulse is-${statusTone}`} aria-hidden="true" />
            <span className="ac-dash-status-label">{statusText}</span>
            <span className="ac-dash-sep" aria-hidden="true">/</span>
            <span className="ac-dash-clock">
              同步于 {formatClock(sys?.serverTime)}
            </span>
          </div>
          <div className="ac-dash-greeting">
            <strong>{user.displayName}</strong>
            <span>
              已发布 {data.posts.published} 篇文章 · 累计 {formatWords(data.words ?? 0)} ·{' '}
              {data.pages?.published ?? 0} 个独立页
            </span>
          </div>
        </div>

        <div className="ac-dash-cmd-actions">
          {canCreatePost && (
            <>
              <button type="button" className="ac-btn ac-btn-primary" onClick={onNewPost}>
                + 写新文章
              </button>
              <button
                type="button"
                className="ac-btn"
                onClick={() => onNavigate('announcements')}
              >
                发布公告
              </button>
              <button type="button" className="ac-btn" onClick={() => onNavigate('media')}>
                媒体库
              </button>
            </>
          )}
          <button
            type="button"
            className="ac-btn"
            disabled={refreshing}
            onClick={() => void loadDashboard(true)}
            title="重新拉取最新统计数据"
          >
            {refreshing ? '同步中…' : (
              <>
                <RefreshIcon size={12} /> <span>刷新</span>
              </>
            )}
          </button>
        </div>
      </section>

      {data.failedNotifications > 0 && (
        <div className="ac-notice is-error ac-dash-alert">
          <span>
            检测到 <strong>{data.failedNotifications}</strong> 条邮件或 Webhook 通知投递失败，请排查发信配置或手动重试。
          </span>
          {isAdmin && (
            <button
              type="button"
              className="ac-btn ac-btn-danger"
              onClick={() => onNavigate('notifications/logs')}
            >
              <span>查看投递日志</span> <ArrowRightIcon size={12} />
            </button>
          )}
        </div>
      )}

      {/* ── Band B: Asymmetric Hero Telemetry Bento ── */}
      {data.economy && (
        <section
          className="ac-panel"
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
            padding: '14px 18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.88rem' }}>
              <ShanshiCoinIcon size={15} />
              <span>山石经济遥测</span>
            </span>
            <span className="ac-badge ac-badge-accent" style={{ fontFamily: 'var(--font-mono)', height: 26, display: 'inline-flex', alignItems: 'center' }}>
              流通 {data.economy.circulatingBalance.toLocaleString()} {data.economy.currencySymbol}
            </span>
            <span className="ac-badge ac-badge-muted" style={{ fontFamily: 'var(--font-mono)', height: 26, display: 'inline-flex', alignItems: 'center' }}>
              今日 +{data.economy.todayMinted} / −{data.economy.todaySpent}
            </span>
            <span className="ac-badge ac-badge-muted" style={{ fontFamily: 'var(--font-mono)', height: 26, display: 'inline-flex', alignItems: 'center' }}>
              签到 {data.economy.checkinsToday} · 勋章 {data.economy.medalsOwned} · 在售靓号 {data.economy.uidsForSale} · 游艺 {data.economy.gamesPlayed} 局
            </span>
          </div>
          <div className="ac-actions" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="ac-btn" onClick={() => onNavigate('economy-overview')}>
              <span>经济大盘</span> <ArrowRightIcon size={11} />
            </button>
            <button type="button" className="ac-btn" onClick={() => onNavigate('economy-market')}>
              道具与勋章
            </button>
            <button type="button" className="ac-btn" onClick={() => onNavigate('economy-games')}>
              游艺配置
            </button>
          </div>
        </section>
      )}

      <section className="ac-dash-hero" aria-label="核心流量与运营矩阵">
        {/* Left: Traffic & Engagement Telemetry + Architectural Bar Chart */}
        <div className="ac-dash-telemetry">
          <div className="ac-dash-pane-head">
            <div>
              <h2>内容阅读与互动遥测</h2>
            </div>
            <div className="ac-dash-legend" aria-hidden="true">
              <span>
                <i className="ac-dash-swatch is-ink" />
                阅读量
              </span>
              <span>
                <i className="ac-dash-swatch is-accent" />
                互动（赞 + 评）
              </span>
            </div>
          </div>

          <div className="ac-dash-hero-kpis">
            <div className="ac-dash-hero-kpi">
              <span className="ac-dash-kpi-tag">累计阅读</span>
              <strong className="ac-dash-kpi-num">{data.views.toLocaleString()}</strong>
              <span className="ac-dash-kpi-meta">篇均 {avgViews.toLocaleString()} 次</span>
            </div>
            <div className="ac-dash-hero-kpi">
              <span className="ac-dash-kpi-tag">累计赞赏</span>
              <strong className="ac-dash-kpi-num">{data.likes.toLocaleString()}</strong>
              <span className="ac-dash-kpi-meta">转化率 {likeRate}%</span>
            </div>
            <div className="ac-dash-hero-kpi">
              <span className="ac-dash-kpi-tag">公开互动</span>
              <strong className="ac-dash-kpi-num">{totalInteractions.toLocaleString()}</strong>
              <span className="ac-dash-kpi-meta">
                评论 {data.comments.published} · 留言 {data.guestbook.published}
              </span>
            </div>
          </div>

          {chartPosts.length > 0 ? (
            <div className="ac-dash-chart-wrap">
              <svg
                className="ac-dash-svg"
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                role="img"
                aria-label="热门文章阅读与互动对比柱状图"
              >
                {/* Horizontal Swiss hairlines & Dual-Axis Y ticks (Views left / Engagement right) */}
                {[0, 0.5, 1].map(ratio => {
                  const y = PAD_T + PLOT_H * (1 - ratio)
                  const tickVal = Math.round(maxViews * ratio)
                  const engTick = Math.round(maxEngage * ratio)
                  return (
                    <g key={ratio}>
                      <line
                        x1={PAD_L}
                        x2={SVG_W - PAD_R}
                        y1={y}
                        y2={y}
                        className={ratio === 0 ? 'ac-dash-axis-base' : 'ac-dash-axis-grid'}
                      />
                      <text x={PAD_L - 8} y={y + 3.5} textAnchor="end" className="ac-dash-axis-tick">
                        {tickVal >= 1000 ? `${(tickVal / 1000).toFixed(1)}k` : tickVal}
                      </text>
                      <text
                        x={SVG_W - PAD_R + 8}
                        y={y + 3.5}
                        textAnchor="start"
                        className="ac-dash-axis-tick is-accent"
                      >
                        {engTick}
                      </text>
                    </g>
                  )
                })}

                {/* Twin sharp bars per post */}
                {chartPosts.map((p, idx) => {
                  const x0 = PAD_L + idx * slotW
                  const cx = x0 + slotW / 2
                  const isActive = idx === safeActiveIdx
                  const engage = p.likeCount + (p.commentCount ?? 0)
                  const barW = Math.min(26, Math.max(14, slotW * 0.34))
                  const subW = Math.max(7, Math.round(barW * 0.38))
                  const gap = 3
                  const totalGroupW = barW + gap + subW
                  const viewH = Math.max(3, (p.viewCount / maxViews) * (PLOT_H - 6))
                  const engH =
                    engage > 0 ? Math.max(3, (engage / maxEngage) * (PLOT_H - 6)) : 0
                  const gx = cx - totalGroupW / 2

                  return (
                    <g
                      key={p.id}
                      className={`ac-dash-bar-slot${isActive ? ' is-active' : ''}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`NO.${String(idx + 1).padStart(2, '0')} ${p.title}: ${p.viewCount} 阅读, ${p.likeCount} 赞赏, ${p.commentCount ?? 0} 评论`}
                      onMouseEnter={() => setActiveChartIdx(idx)}
                      onFocus={() => setActiveChartIdx(idx)}
                      onClick={() => {
                        setActiveChartIdx(idx)
                        if (canCreatePost) onEditPost(p.id)
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          if (canCreatePost) onEditPost(p.id)
                        }
                      }}
                    >
                      <rect
                        x={x0 + 3}
                        y={PAD_T}
                        width={Math.max(10, slotW - 6)}
                        height={PLOT_H}
                        className="ac-dash-slot-bg"
                      />
                      <rect
                        x={gx}
                        y={PAD_T + PLOT_H - viewH}
                        width={barW}
                        height={viewH}
                        className="ac-dash-bar-views"
                      />
                      {engH > 0 && (
                        <rect
                          x={gx + barW + gap}
                          y={PAD_T + PLOT_H - engH}
                          width={subW}
                          height={engH}
                          className="ac-dash-bar-engage"
                        />
                      )}
                      <text
                        x={cx}
                        y={SVG_H - 8}
                        textAnchor="middle"
                        className={`ac-dash-bar-idx${isActive ? ' is-active' : ''}`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </text>
                    </g>
                  )
                })}
              </svg>

              {activePost && (
                <div className="ac-dash-chart-readout">
                  <span className="ac-dash-readout-idx">
                    {String(safeActiveIdx + 1).padStart(2, '0')}
                  </span>
                  <span className="ac-dash-readout-title" title={activePost.title}>
                    {activePost.title}
                  </span>
                  <span className="ac-dash-readout-stats">
                    <span>{activePost.viewCount.toLocaleString()} 阅读</span>
                    <span>{activePost.likeCount} 赞</span>
                    <span>{activePost.commentCount ?? 0} 评</span>
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="ac-dash-empty-box">发布首篇文章后，这里将实时绘制阅读与互动遥测图。</div>
          )}
        </div>

        {/* Right: 2×2 Operational Matrix */}
        <div className="ac-dash-matrix">
          <button
            type="button"
            className={`ac-dash-cell${totalPending > 0 ? ' is-alert' : ''}`}
            onClick={() => onNavigate(firstPendingTab)}
          >
            <div className="ac-dash-cell-top">
              <span className="ac-dash-cell-label">待审队列</span>
              <span className="ac-dash-cell-arrow" aria-hidden="true"><ArrowRightIcon size={12} /></span>
            </div>
            <div className="ac-dash-cell-main">
              <strong className={totalPending > 0 ? 'is-accent' : undefined}>
                {totalPending}
              </strong>
              <span className={`ac-dash-mini-pill${totalPending > 0 ? ' is-accent' : ' is-ok'}`}>
                {totalPending > 0 ? '需处理' : '已清零'}
              </span>
            </div>
            <div className="ac-dash-cell-sub">
              评论 {pendingComments} · 留言 {pendingGuestbook} · 友链 {pendingLinks}
            </div>
          </button>

          <button
            type="button"
            className="ac-dash-cell"
            onClick={() => onNavigate('posts')}
          >
            <div className="ac-dash-cell-top">
              <span className="ac-dash-cell-label">内容资产</span>
              <span className="ac-dash-cell-arrow" aria-hidden="true"><ArrowRightIcon size={12} /></span>
            </div>
            <div className="ac-dash-cell-main">
              <strong>{data.posts.published}</strong>
              <span className="ac-dash-cell-denom">/ {data.posts.total} 篇</span>
            </div>
            <div className="ac-dash-seg-bar" aria-hidden="true">
              <span
                className="is-pub"
                style={{ width: `${(data.posts.published / postTotalForBar) * 100}%` }}
              />
              {data.posts.scheduled > 0 && (
                <span
                  className="is-sched"
                  style={{ width: `${(data.posts.scheduled / postTotalForBar) * 100}%` }}
                />
              )}
              {data.posts.draft > 0 && (
                <span
                  className="is-draft"
                  style={{ width: `${(data.posts.draft / postTotalForBar) * 100}%` }}
                />
              )}
              {data.posts.archived > 0 && (
                <span
                  className="is-arch"
                  style={{ width: `${(data.posts.archived / postTotalForBar) * 100}%` }}
                />
              )}
            </div>
            <div className="ac-dash-cell-sub">
              草稿 {data.posts.draft} · 定时 {data.posts.scheduled} · 归档 {data.posts.archived}
            </div>
          </button>

          <button
            type="button"
            className="ac-dash-cell"
            onClick={() => onNavigate(pendingLinks > 0 ? 'links' : 'announcements')}
          >
            <div className="ac-dash-cell-top">
              <span className="ac-dash-cell-label">友链与公告</span>
              <span className="ac-dash-cell-arrow" aria-hidden="true"><ArrowRightIcon size={12} /></span>
            </div>
            <div className="ac-dash-cell-main">
              <strong>{data.links?.approved ?? 0}</strong>
              <span className="ac-dash-cell-denom">
                友链 · {data.announcements?.active ?? 0} 条公告生效
              </span>
            </div>
            <div className="ac-dash-cell-sub">
              待审友链 {pendingLinks} · 公告总计 {data.announcements?.total ?? 0}
            </div>
          </button>

          <button
            type="button"
            className="ac-dash-cell"
            onClick={() => onNavigate(canCreatePost ? 'media' : 'posts')}
          >
            <div className="ac-dash-cell-top">
              <span className="ac-dash-cell-label">媒体与语料</span>
              <span className="ac-dash-cell-arrow" aria-hidden="true"><ArrowRightIcon size={12} /></span>
            </div>
            <div className="ac-dash-cell-main">
              <strong>{formatBytes(data.media.bytes)}</strong>
            </div>
            <div className="ac-dash-cell-sub">
              {data.media.count} 个媒体文件 · {formatWords(data.words ?? 0)}
            </div>
          </button>
        </div>
      </section>

      {/* ── Band B2: 14-Day Community & Economy SVG Trend Telemetry ── */}
      <CommunityTrendPanel refreshKey={trendRev} />

      {/* ── Band C: Top Content Ranking + Live Visitor Feed & Taxonomy ── */}
      <section className="ac-dash-mid">
        {/* Left: Ranked Top Posts */}
        <div className="ac-dash-card">
          <div className="ac-dash-card-head">
            <div>
              <h3>热门文章排行</h3>
            </div>
            <button type="button" className="ac-dash-link-btn" onClick={() => onNavigate('posts')}>
              <span>全部文章 ({data.posts.total})</span> <ArrowRightIcon size={11} />
            </button>
          </div>

          {data.topPosts.length === 0 ? (
            <div className="ac-dash-empty-box">暂无已发布文章。</div>
          ) : (
            <ol className="ac-dash-rank-list">
              {data.topPosts.map((post, idx) => {
                const sharePct = Math.max(4, Math.round((post.viewCount / maxViews) * 100))
                return (
                  <li
                    key={post.id}
                    className={`ac-dash-rank-row${idx === safeActiveIdx ? ' is-linked' : ''}`}
                    onMouseEnter={() => setActiveChartIdx(idx)}
                  >
                    <span className={`ac-dash-rank-num${idx === 0 ? ' is-top' : ''}`}>
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <div className="ac-dash-rank-body">
                      <div className="ac-dash-rank-title-row">
                        <a
                          className="ac-dash-rank-title"
                          href={`/posts/${encodeURIComponent(post.slug)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {post.title}
                        </a>
                        <div className="ac-dash-rank-tags">
                          {post.pinned && <span className="ac-badge ac-badge-accent">置顶</span>}
                          {post.categoryName && (
                            <span className="ac-badge ac-badge-muted">{post.categoryName}</span>
                          )}
                          {post.lang && (
                            <span className="ac-dash-lang-chip">{post.lang.toUpperCase()}</span>
                          )}
                        </div>
                      </div>

                      <div className="ac-dash-rank-bar-track" aria-hidden="true">
                        <span
                          className={`ac-dash-rank-bar-fill${idx === 0 ? ' is-top' : ''}`}
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>

                      <div className="ac-dash-rank-meta">
                        <div className="ac-dash-rank-metrics">
                          <span title="阅读量">
                            <EyeIcon size={12} />
                            {post.viewCount.toLocaleString()}
                          </span>
                          <span title="赞赏">
                            <HeartIcon size={12} />
                            {post.likeCount}
                          </span>
                          <span title="评论">
                            <CommentIcon size={12} />
                            {post.commentCount ?? 0}
                          </span>
                        </div>
                        <div className="ac-dash-rank-ops">
                          <span className="ac-dash-rank-date">
                            {formatShortTime(post.publishedAt)}
                          </span>
                          {canCreatePost && (
                            <button
                              type="button"
                              className="ac-dash-inline-edit"
                              onClick={() => onEditPost(post.id)}
                            >
                              编辑
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>

        {/* Right Stack: Recent Interactions + Taxonomy Distribution */}
        <div className="ac-dash-side-stack">
          <div className="ac-dash-card">
            <div className="ac-dash-card-head">
              <div>
                <h3>最新评论与留言</h3>
              </div>
              <div className="ac-dash-head-links">
                <button
                  type="button"
                  className="ac-dash-link-btn"
                  onClick={() => onNavigate('comments')}
                >
                  评论
                </button>
                {canModerateGb && (
                  <button
                    type="button"
                    className="ac-dash-link-btn"
                    onClick={() => onNavigate('guestbook')}
                  >
                    <span>留言墙</span> <ArrowRightIcon size={11} />
                  </button>
                )}
              </div>
            </div>

            {recentInteractions.length === 0 ? (
              <div className="ac-dash-empty-box">暂无访客评论或留言记录。</div>
            ) : (
              <ul className="ac-dash-feed">
                {recentInteractions.map(item => (
                  <li key={`${item.kind}-${item.id}`} className="ac-dash-feed-item">
                    <button
                      type="button"
                      className="ac-dash-feed-btn"
                      onClick={() =>
                        onNavigate(
                          item.kind === 'guestbook' && canModerateGb ? 'guestbook' : 'comments',
                        )
                      }
                    >
                      <GuestbookAvatar seed={item.seed} avatarUrl={item.avatarUrl} frame={item.avatarFrame} size={28} />
                      <div className="ac-dash-feed-main">
                        <div className="ac-dash-feed-top">
                          <strong className="ac-dash-feed-name">{item.name}</strong>
                          <span className="ac-dash-feed-kind">
                            {item.isAdminReply ? '官方回复' : item.kind === 'comment' ? '评论' : '留言'}
                          </span>
                          {item.status === 'pending' && (
                            <span className="ac-dash-mini-pill is-accent">待审</span>
                          )}
                          {item.status === 'rejected' && (
                            <span className="ac-dash-mini-pill is-muted">已拒</span>
                          )}
                          <span className="ac-dash-feed-time">
                            {formatShortTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="ac-dash-feed-body">{renderTextWithSwissEmojis(item.body)}</p>
                        {item.kind === 'comment' && item.postTitle && (
                          <span className="ac-dash-feed-target"><ReplyCornerIcon size={11} /> {item.postTitle}</span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="ac-dash-card">
            <div className="ac-dash-card-head">
              <div>
                <h3>分类密度与语种构成</h3>
              </div>
              {canCreatePost && (
                <button
                  type="button"
                  className="ac-dash-link-btn"
                  onClick={() => onNavigate('taxonomy')}
                >
                  <span>管理分类</span> <ArrowRightIcon size={11} />
                </button>
              )}
            </div>

            {categories.length === 0 ? (
              <div className="ac-dash-empty-box">暂无已分配分类的文章。</div>
            ) : (
              <ul className="ac-dash-cat-bars">
                {categories.slice(0, 6).map((cat, idx) => {
                  const pct = Math.max(6, Math.round((cat.count / maxCatCount) * 100))
                  const share = Math.round((cat.count / totalPublishedForCat) * 100)
                  return (
                    <li key={cat.id} className="ac-dash-cat-row">
                      <div className="ac-dash-cat-meta">
                        <span className="ac-dash-cat-name">{cat.name}</span>
                        <span className="ac-dash-cat-val">
                          {cat.count} 篇 <em>{share}%</em>
                        </span>
                      </div>
                      <div className="ac-dash-cat-track" aria-hidden="true">
                        <span
                          className={idx === 0 ? 'is-primary' : undefined}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}

            {langs.length > 0 && (
              <div className="ac-dash-lang-summary">
                <div className="ac-dash-lang-bar" aria-hidden="true">
                  {langs.map((item, idx) => (
                    <span
                      key={item.lang}
                      className={idx === 0 ? 'is-primary' : 'is-secondary'}
                      style={{ width: `${(item.count / totalLangPosts) * 100}%` }}
                    />
                  ))}
                </div>
                <div className="ac-dash-lang-legend">
                  {langs.map((item, idx) => (
                    <span key={item.lang}>
                      <i className={idx === 0 ? 'is-primary' : 'is-secondary'} />
                      {LANG_LABELS[item.lang] || item.lang.toUpperCase()} · {item.count}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── Band D: Audit Ledger + System Readiness & Quick Ops ── */}
      <section className="ac-dash-foot">
        {data.recentAudit.length > 0 && (
          <div className="ac-dash-card">
            <div className="ac-dash-card-head">
              <div>
                <h3>近期后台操作记录</h3>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  className="ac-dash-link-btn"
                  onClick={() => onNavigate('ops/audit')}
                >
                  <span>全部日志</span> <ArrowRightIcon size={11} />
                </button>
              )}
            </div>

            <ul className="ac-dash-audit-list">
              {data.recentAudit.map(log => {
                const isDanger =
                  log.action.includes('delete') || log.action.includes('reject')
                const isHighlight =
                  log.action.includes('create') ||
                  log.action.includes('publish') ||
                  log.action.includes('approve')
                return (
                  <li key={log.id} className="ac-dash-audit-row">
                    <span
                      className={`ac-dash-audit-tick${
                        isDanger ? ' is-danger' : isHighlight ? ' is-accent' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span className="ac-badge ac-badge-muted" title={log.action}>
                      {formatAuditAction(log.action, language)}
                    </span>
                    <span className="ac-dash-audit-user">@{log.username}</span>
                    <span className="ac-dash-audit-target" title={log.targetType}>
                      {formatAuditTargetType(log.targetType, language)}
                      {log.targetId ? ` · ${log.targetId.slice(0, 6)}` : ''}
                    </span>
                    <span
                      className="ac-dash-audit-time"
                      title={formatAdminTime(log.createdAt)}
                    >
                      {formatShortTime(log.createdAt)}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <div className="ac-dash-card">
          <div className="ac-dash-card-head">
            <div>
              <h3>安全配置与快捷备份</h3>
            </div>
            {isAdmin && (
              <button
                type="button"
                className="ac-dash-link-btn"
                onClick={() => onNavigate('site-config/general')}
              >
                <span>站点设置</span> <ArrowRightIcon size={11} />
              </button>
            )}
          </div>

          {sys && (
            <div className="ac-dash-health-grid">
              <button
                type="button"
                className="ac-dash-health-item"
                onClick={() => onNavigate('profile')}
              >
                <span className="ac-dash-health-name">
                  <i className={`ac-dash-led ${sys.totpEnabled ? 'is-ok' : 'is-warn'}`} />
                  双重验证 (2FA)
                </span>
                <span className="ac-dash-health-val">
                  {sys.totpEnabled ? '已启用' : '建议开启'}
                </span>
              </button>

              <button
                type="button"
                className="ac-dash-health-item"
                disabled={!isAdmin}
                onClick={() => isAdmin && onNavigate('moderation-policy/policy')}
              >
                <span className="ac-dash-health-name">
                  <i className={`ac-dash-led ${sys.commentModeration === 'pre_moderated' ? 'is-ok' : 'is-warn'}`} />
                  评论审核策略
                </span>
                <span className="ac-dash-health-val">
                  {sys.commentModeration === 'pre_moderated' ? '先审后发' : '自动公开'}
                </span>
              </button>

              <button
                type="button"
                className="ac-dash-health-item"
                disabled={!isAdmin}
                onClick={() => isAdmin && onNavigate('notifications/channels')}
              >
                <span className="ac-dash-health-name">
                  <i className={`ac-dash-led ${sys.smtpEnabled ? 'is-ok' : 'is-idle'}`} />
                  邮件发信 (SMTP)
                </span>
                <span className="ac-dash-health-val">
                  {sys.smtpEnabled ? '已启用' : '未配置'}
                </span>
              </button>

              <button
                type="button"
                className="ac-dash-health-item"
                disabled={!isAdmin}
                onClick={() => isAdmin && onNavigate('notifications/channels')}
              >
                <span className="ac-dash-health-name">
                  <i className={`ac-dash-led ${sys.webhookEnabled ? 'is-ok' : 'is-idle'}`} />
                  Webhook 推送
                </span>
                <span className="ac-dash-health-val">
                  {sys.webhookEnabled ? formatWebhookPreset(sys.webhookPreset, language) : '未配置'}
                </span>
              </button>

              <button
                type="button"
                className="ac-dash-health-item"
                disabled={!isAdmin}
                onClick={() => isAdmin && onNavigate('moderation-policy/policy')}
              >
                <span className="ac-dash-health-name">
                  <i className={`ac-dash-led ${sys.guestbookModeration === 'pre_moderated' ? 'is-ok' : 'is-warn'}`} />
                  留言审核策略
                </span>
                <span className="ac-dash-health-val">
                  {sys.guestbookModeration === 'pre_moderated' ? '先审后发' : '自动公开'}
                </span>
              </button>

              <button
                type="button"
                className="ac-dash-health-item"
                disabled={!canModerateGb}
                onClick={() => canModerateGb && onNavigate('moderation-policy/words')}
              >
                <span className="ac-dash-health-name">
                  <i className={`ac-dash-led ${sys.activeWords > 0 ? 'is-ok' : 'is-idle'}`} />
                  敏感词词库
                </span>
                <span className="ac-dash-health-val">{sys.activeWords} 条生效</span>
              </button>
            </div>
          )}

          {scheduledPosts.length > 0 && (
            <div className="ac-dash-sched-box">
              <div className="ac-dash-sched-head">
                <span>定时发布排期</span>
                <span>{scheduledPosts.length} 篇待发布</span>
              </div>
              <ul>
                {scheduledPosts.map(sp => (
                  <li key={sp.id}>
                    <button
                      type="button"
                      className="ac-dash-sched-btn"
                      onClick={() => onEditPost(sp.id)}
                    >
                      <span>{sp.title}</span>
                      <time>{formatShortTime(sp.scheduledAt)}</time>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {isAdmin && (
            <div className="ac-dash-ops-bar">
              <a className="ac-btn" href="/api/admin/backup/sqlite" download>
                <DownloadIcon size={12} /> <span>SQLite 热备份</span>
              </a>
              <a className="ac-btn" href="/api/admin/export/markdown" download>
                <DownloadIcon size={12} /> <span>导出 Markdown ZIP</span>
              </a>
              <button
                type="button"
                className="ac-dash-link-btn"
                onClick={() => onNavigate('ops/backup')}
              >
                <span>导入与备份中心</span> <ArrowRightIcon size={11} />
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
