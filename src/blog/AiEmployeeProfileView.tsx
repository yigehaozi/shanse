import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from '../router'
import {
  AiAssistantAvatar,
  AiAssistantIcon,
  ArrowRightIcon,
  CirclesQuadIcon,
  CopyIcon,
  InfoSquareIcon,
  NavContentIcon,
  NavShieldIcon,
  ShanshiCoinIcon,
  StatusDotIcon,
} from '../components/SwissIcons'
import { CommentIcon } from './BlogIcons'
import { RoleBadge } from '../components/RoleBadge'
import { SwissPagination } from '../components/SwissPagination'
import { toast } from '../components/SwissToast'
import { hydrateSwissEmojisInHtml } from '../guestbook/swissEmojis'
import { getLocaleTag, type Language } from '../utils/languages'
import { getAiProfileCopy } from '../utils/i18n-ai-profile'
import type { AiAssistantActivityItem, AiAssistantProfileData } from './types'

type ActivityFilter = 'all' | 'circle' | 'comment' | 'guestbook'

const ACTIVITIES_PAGE_SIZE = 8

const LOAD_PAGE_ERROR_I18N: Record<Language, string> = {
  zh: '加载协助记录失败，请稍后重试',
  'zh-TW': '載入協助紀錄失敗，請稍後重試',
  en: 'Failed to load assistance history. Please try again.',
  ja: 'サポート履歴の読み込みに失敗しました',
  ko: '지원 기록을 불러오지 못했습니다',
  ru: 'Не удалось загрузить историю ответов',
  fr: 'Échec du chargement de l’historique d’assistance',
  de: 'Verlauf konnte nicht geladen werden',
  es: 'No se pudo cargar el historial de asistencia',
  pt: 'Falha ao carregar o histórico de assistência',
}

function fmtIsoDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return String(iso).slice(0, 10)
}

function fmtDateTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(iso))
  } catch {
    return String(iso).slice(0, 16)
  }
}

function fmtLatency(ms: number): string {
  if (!ms || ms <= 0) return '—'
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

export function AiEmployeeProfileView({
  profile,
  qrDataUrl,
  language,
}: {
  profile: AiAssistantProfileData
  qrDataUrl: string
  language: Language
}) {
  const cp = getAiProfileCopy(language)
  const locale = getLocaleTag(language)
  const { ai, stats, recentActivities, activitiesPagination } = profile
  const pageSize = activitiesPagination?.limit ?? ACTIVITIES_PAGE_SIZE

  const [filter, setFilter] = useState<ActivityFilter>('all')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<AiAssistantActivityItem[]>(recentActivities)
  const [totalItems, setTotalItems] = useState<number>(activitiesPagination?.total ?? stats.totalReplies)
  const [loadingPage, setLoadingPage] = useState(false)
  const reqSeqRef = useRef(0)
  const activitySectionRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    reqSeqRef.current += 1
    setFilter('all')
    setPage(1)
    setItems(recentActivities)
    setTotalItems(activitiesPagination?.total ?? stats.totalReplies)
    setLoadingPage(false)
  }, [recentActivities, activitiesPagination?.total, stats.totalReplies])

  const loadActivitiesPage = useCallback(
    async (nextScene: ActivityFilter, nextPage: number) => {
      if (nextScene === 'all' && nextPage === 1) {
        reqSeqRef.current += 1
        setFilter('all')
        setPage(1)
        setItems(recentActivities)
        setTotalItems(activitiesPagination?.total ?? stats.totalReplies)
        setLoadingPage(false)
        return
      }
      const seq = ++reqSeqRef.current
      setFilter(nextScene)
      setPage(nextPage)
      setLoadingPage(true)
      try {
        const qs = new URLSearchParams({
          scene: nextScene,
          page: String(nextPage),
          limit: String(pageSize),
        })
        const res = await fetch(`/api/ai/activities?${qs.toString()}`, {
          headers: { Accept: 'application/json' },
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = (await res.json()) as {
          items?: AiAssistantActivityItem[]
          page?: number
          total?: number
        }
        if (seq !== reqSeqRef.current) return
        setItems(Array.isArray(data.items) ? data.items : [])
        setPage(typeof data.page === 'number' ? data.page : nextPage)
        setTotalItems(typeof data.total === 'number' ? data.total : 0)
      } catch {
        if (seq !== reqSeqRef.current) return
        toast.error(LOAD_PAGE_ERROR_I18N[language] || LOAD_PAGE_ERROR_I18N.en)
      } finally {
        if (seq === reqSeqRef.current) setLoadingPage(false)
      }
    },
    [recentActivities, activitiesPagination?.total, stats.totalReplies, pageSize, language],
  )

  const costText =
    ai.policy.coinCost > 0
      ? cp.costPerCall(ai.policy.coinCost, ai.policy.currencySymbol)
      : cp.costFree

  const copyMentionHandle = () => {
    void navigator.clipboard.writeText('@ai ').then(() => {
      toast.success(cp.copiedHandleToast, 2600)
    })
  }

  const hostLabel =
    typeof window !== 'undefined' && window.location?.host
      ? `${window.location.host}${profile.profileUrl}`
      : `Shanse${profile.profileUrl}`

  return (
    <div className="up-ai-workspace">
      {/* ── 1. Dedicated AI Employee Digital Dossier Pass ── */}
      <section className="up-pass is-ai-employee" aria-label={cp.shareTitle(ai.displayName)}>
        <div className="up-pass-main">
          <div className="up-pass-serial-bar">
            <span className="up-serial-left">
              <i aria-hidden="true" />
              <span>{cp.protocol}</span>
              <span>·</span>
              <span>{profile.serial}</span>
            </span>
            <span className={`up-status-stamp ${ai.online ? 'is-ai-online' : 'is-ai-standby'}`}>
              <StatusDotIcon size={7} />
              <span>{ai.online ? cp.statusOnline : cp.statusStandby}</span>
            </span>
          </div>

          <div className="up-hero-lockup">
            <div className="up-avatar-box is-ai">
              <AiAssistantAvatar size={68} />
            </div>
            <div className="up-hero-titles">
              <div className="up-hero-name-row">
                <h1 className="up-hero-name">{ai.displayName}</h1>
                <div className="up-hero-badges up-ai-hero-badges">
                  <RoleBadge role="ai" language={language} />
                  {ai.model && (
                    <span className="up-ai-spec-chip">{ai.model}</span>
                  )}
                  <span className="up-ai-spec-chip is-rate">
                    <ShanshiCoinIcon size={11} />
                    <span>{costText}</span>
                  </span>
                </div>
              </div>
              <div className="up-hero-handle">
                <span className="up-hero-username">@{ai.username}</span>
                <span className="up-hero-sep" aria-hidden="true">·</span>
                <span>{cp.staffSubtitle}</span>
                <span className="up-hero-sep" aria-hidden="true">·</span>
                <span>
                  {cp.sinceLabel} {fmtIsoDate(ai.joinedAt)}
                </span>
              </div>
            </div>
          </div>

          {ai.bio && <p className="up-pass-bio">{ai.bio}</p>}

          <div className="up-ai-hero-actions">
            <button
              type="button"
              className="up-ai-action-btn is-primary"
              onClick={copyMentionHandle}
            >
              <CopyIcon size={13} />
              <span>{cp.copyHandleBtn}</span>
            </button>
            {ai.scenes.circles && (
              <Link to="/forum" className="up-ai-action-btn">
                <CirclesQuadIcon size={13} />
                <span>{cp.tryCirclesBtn}</span>
              </Link>
            )}
            {ai.scenes.guestbook && (
              <Link to="/guestbook" className="up-ai-action-btn">
                <CommentIcon size={13} />
                <span>{cp.tryGuestbookBtn}</span>
              </Link>
            )}
          </div>
        </div>

        <div className="up-pass-side">
          <div className="up-stat-grid is-six">
            <div className="up-stat-cell">
              <span className="up-stat-label-row">
                <span className="up-stat-label">{cp.statTotalReplies}</span>
              </span>
              <span className="up-stat-val-line">
                <strong className="up-stat-val is-accent">{stats.totalReplies.toLocaleString()}</strong>
              </span>
              <span className="up-stat-sub">{cp.statTodaySub(stats.todayReplies)}</span>
            </div>

            <div className="up-stat-cell">
              <span className="up-stat-label-row">
                <span className="up-stat-label">{cp.statLatency}</span>
              </span>
              <span className="up-stat-val-line">
                <strong className="up-stat-val">{fmtLatency(stats.avgLatencyMs)}</strong>
              </span>
              <span className="up-stat-sub">{cp.statSuccessSub(stats.successRate)}</span>
            </div>

            <div className="up-stat-cell">
              <span className="up-stat-label-row">
                <span className="up-stat-label">{cp.statCircleReplies}</span>
              </span>
              <span className="up-stat-val-line">
                <strong className="up-stat-val">{stats.circleReplies.toLocaleString()}</strong>
              </span>
              <span className="up-stat-sub">{cp.statActiveCirclesSub(stats.activeCircles)}</span>
            </div>

            <div className="up-stat-cell">
              <span className="up-stat-label-row">
                <span className="up-stat-label">{cp.statCommentGb}</span>
              </span>
              <span className="up-stat-val-line">
                <strong className="up-stat-val">
                  {(stats.commentReplies + stats.guestbookReplies).toLocaleString()}
                </strong>
              </span>
              <span className="up-stat-sub">
                {cp.statCommentGbSub(stats.commentReplies, stats.guestbookReplies)}
              </span>
            </div>

            <div className="up-stat-cell">
              <span className="up-stat-label-row">
                <span className="up-stat-label">{cp.statMemory}</span>
              </span>
              <span className="up-stat-val-line">
                <strong className="up-stat-val">{cp.statMemoryVal(ai.policy.maxHistoryTurns)}</strong>
              </span>
              <span className="up-stat-sub">{cp.statMemorySub}</span>
            </div>

            <div className="up-stat-cell">
              <span className="up-stat-label-row">
                <span className="up-stat-label">{cp.statFee}</span>
              </span>
              <span className="up-stat-val-line">
                <strong className="up-stat-val">
                  {ai.policy.coinCost > 0
                    ? `${ai.policy.coinCost} ${ai.policy.currencySymbol}`
                    : cp.costFree}
                </strong>
              </span>
              <span className="up-stat-sub">
                {ai.policy.coinCost > 0 ? cp.statFeeRefundSub : cp.statFeeFreeSub}
              </span>
            </div>
          </div>

          <div className="up-qr-strip">
            <div className="up-qr-box">
              {qrDataUrl && <img src={qrDataUrl} alt={cp.qrTitle} />}
            </div>
            <div className="up-qr-meta">
              <span className="up-qr-title">{cp.qrTitle}</span>
              <span className="up-qr-uri">{hostLabel}</span>
              <span className="up-qr-sub">{cp.qrSub}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. Duty Stations & Capabilities Matrix ── */}
      <section className="up-ai-section" aria-labelledby="up-ai-stations-title">
        <div className="up-ai-section-head">
          <div>
            <h2 id="up-ai-stations-title" className="up-ai-section-title">
              <AiAssistantIcon size={15} />
              <span>{cp.stationsHeading}</span>
            </h2>
            <p className="up-ai-section-sub">{cp.stationsSub}</p>
          </div>
        </div>

        <div className="up-ai-stations-grid">
          <article className={`up-ai-station-card${ai.scenes.circles ? ' is-active' : ' is-paused'}`}>
            <div className="up-ai-station-head">
              <span className="up-ai-station-ico" aria-hidden="true">
                <CirclesQuadIcon size={16} />
              </span>
              <h3>{cp.stationCirclesTitle}</h3>
              <span className={`up-ai-state-pill ${ai.scenes.circles ? 'is-on' : 'is-off'}`}>
                {ai.scenes.circles ? cp.stationActive : cp.stationPaused}
              </span>
            </div>
            <p className="up-ai-station-desc">{cp.stationCirclesDesc}</p>
            <div className="up-ai-station-foot">
              <span className="up-ai-station-stat">{stats.circleReplies.toLocaleString()}</span>
              <Link to="/forum" className="up-ai-station-link">
                <span>{cp.stationCirclesCta}</span>
                <ArrowRightIcon size={11} />
              </Link>
            </div>
          </article>

          <article className={`up-ai-station-card${ai.scenes.comments ? ' is-active' : ' is-paused'}`}>
            <div className="up-ai-station-head">
              <span className="up-ai-station-ico" aria-hidden="true">
                <NavContentIcon size={16} />
              </span>
              <h3>{cp.stationCommentsTitle}</h3>
              <span className={`up-ai-state-pill ${ai.scenes.comments ? 'is-on' : 'is-off'}`}>
                {ai.scenes.comments ? cp.stationActive : cp.stationPaused}
              </span>
            </div>
            <p className="up-ai-station-desc">{cp.stationCommentsDesc}</p>
            <div className="up-ai-station-foot">
              <span className="up-ai-station-stat">{stats.commentReplies.toLocaleString()}</span>
              <Link to="/" className="up-ai-station-link">
                <span>{cp.stationCommentsCta}</span>
                <ArrowRightIcon size={11} />
              </Link>
            </div>
          </article>

          <article className={`up-ai-station-card${ai.scenes.guestbook ? ' is-active' : ' is-paused'}`}>
            <div className="up-ai-station-head">
              <span className="up-ai-station-ico" aria-hidden="true">
                <CommentIcon size={16} />
              </span>
              <h3>{cp.stationGuestbookTitle}</h3>
              <span className={`up-ai-state-pill ${ai.scenes.guestbook ? 'is-on' : 'is-off'}`}>
                {ai.scenes.guestbook ? cp.stationActive : cp.stationPaused}
              </span>
            </div>
            <p className="up-ai-station-desc">{cp.stationGuestbookDesc}</p>
            <div className="up-ai-station-foot">
              <span className="up-ai-station-stat">{stats.guestbookReplies.toLocaleString()}</span>
              <Link to="/guestbook" className="up-ai-station-link">
                <span>{cp.stationGuestbookCta}</span>
                <ArrowRightIcon size={11} />
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* ── 3. Service Protocol & Privacy Boundaries ── */}
      <section className="up-ai-section" aria-labelledby="up-ai-specs-title">
        <div className="up-ai-section-head">
          <h2 id="up-ai-specs-title" className="up-ai-section-title">
            <NavShieldIcon size={15} />
            <span>{cp.specsHeading}</span>
          </h2>
        </div>

        <div className="up-ai-specs-grid">
          <div className="up-ai-spec-card">
            <div className="up-ai-spec-head">
              <InfoSquareIcon size={14} />
              <strong>{cp.specTriggerTitle}</strong>
            </div>
            <p>{cp.specTriggerBody}</p>
          </div>
          <div className="up-ai-spec-card">
            <div className="up-ai-spec-head">
              <ShanshiCoinIcon size={14} />
              <strong>{cp.specQuotaTitle}</strong>
            </div>
            <p>
              {cp.specQuotaBody(
                ai.policy.cooldownSeconds,
                ai.policy.dailyUserLimit,
                ai.policy.minLevel,
                costText,
              )}
            </p>
          </div>
          <div className="up-ai-spec-card">
            <div className="up-ai-spec-head">
              <NavShieldIcon size={14} />
              <strong>{cp.specPrivacyTitle}</strong>
            </div>
            <p>{cp.specPrivacyBody}</p>
          </div>
        </div>
      </section>

      {/* ── 4. Paginated Public Assistance Log ── */}
      <section
        ref={activitySectionRef}
        className="up-ai-section"
        aria-labelledby="up-ai-activity-title"
      >
        <div className="up-ai-activity-bar">
          <h2 id="up-ai-activity-title" className="up-ai-section-title">
            <AiAssistantIcon size={15} />
            <span>{cp.activityHeading}</span>
          </h2>

          <div className="up-ai-filter-tabs" role="tablist" aria-label={cp.activityHeading}>
            {(
              [
                ['all', cp.tabAll, stats.totalReplies],
                ['circle', cp.tabCircles, stats.circleReplies],
                ['comment', cp.tabComments, stats.commentReplies],
                ['guestbook', cp.tabGuestbook, stats.guestbookReplies],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={filter === id}
                className={`up-ai-tab-btn${filter === id ? ' is-active' : ''}`}
                onClick={() => void loadActivitiesPage(id, 1)}
              >
                <span>{label}</span>
                <span className="up-ai-tab-count">{count}</span>
              </button>
            ))}
          </div>
        </div>

        {items.length === 0 && !loadingPage ? (
          <div className="up-ai-empty">
            <AiAssistantAvatar size={44} />
            <strong>{cp.emptyActivityTitle}</strong>
            <p>{cp.emptyActivitySub}</p>
          </div>
        ) : (
          <>
            <div className={`up-ai-ledger${loadingPage ? ' is-loading' : ''}`} aria-busy={loadingPage}>
              {items.map((item) => {
                const sceneLabel =
                  item.scene === 'circle'
                    ? cp.sceneCircle
                    : item.scene === 'comment'
                      ? cp.sceneComment
                      : cp.sceneGuestbook
                return (
                  <article key={item.id} className="up-ai-log-card">
                    <div className="up-ai-log-head">
                      <div className="up-ai-log-meta">
                        <span className="up-ai-scene-tag">{sceneLabel}</span>
                        {item.circleName && (
                          <span className="up-ai-circle-chip">{item.circleName}</span>
                        )}
                        {item.model && <span className="ai-model-chip">{item.model}</span>}
                      </div>
                      <time className="up-ai-log-time" dateTime={item.createdAt}>
                        {fmtDateTime(item.createdAt, locale)}
                      </time>
                    </div>

                    <Link to={item.linkUrl} className="up-ai-log-target">
                      <span>{item.targetTitle}</span>
                      <ArrowRightIcon size={12} />
                    </Link>

                    <div
                      className="up-ai-log-excerpt md-prose md-prose-comment"
                      dangerouslySetInnerHTML={{
                        __html: hydrateSwissEmojisInHtml(item.bodyHtml, language),
                      }}
                    />

                    <div className="up-ai-log-foot">
                      <Link to={item.linkUrl} className="up-ai-station-link">
                        <span>{cp.openSource}</span>
                        <ArrowRightIcon size={11} />
                      </Link>
                    </div>
                  </article>
                )
              })}
            </div>
            <SwissPagination
              page={page}
              pageSize={pageSize}
              totalItems={totalItems}
              onPageChange={(nextPage) => void loadActivitiesPage(filter, nextPage)}
              language={language}
              scrollTargetRef={activitySectionRef}
              className="up-ai-pagination"
            />
          </>
        )}
      </section>
    </div>
  )
}
