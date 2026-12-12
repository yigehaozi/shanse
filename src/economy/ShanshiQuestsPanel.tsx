import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import {
  ArcadeGridIcon,
  ArrowUpRightIcon,
  BookmarkFlagIcon,
  CalendarIcon,
  CheckIcon,
  EditPencilIcon,
  IdCardIcon,
  InboxIcon,
  MedalRibbonIcon,
  QuestFlagIcon,
  RadarCompassIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { GuestbookAvatar } from '../guestbook/shared'
import { Link } from '../router'
import {
  beginAjaxActivity,
  getAjaxCache,
  setAjaxCache,
  userCacheScope,
} from '../utils/ajaxCache'
import { getOnboardingCopy, type OnboardingQuestKey } from '../utils/i18n-onboarding'
import { localizeMedal, localizeShopItem } from '../utils/i18n-shanshi-catalog'
import { getSocialQuestsCopy } from '../utils/i18n-social'
import { resolveEconomyError } from '../utils/i18n-economy'
import { getUtilityItemsCopy } from '../utils/i18n-utility-items'
import type { Language } from '../utils/languages'
import { FramedAvatar } from './MedalBadge'
import { MedalGlyph } from './MedalIcons'
import {
  activateBagItemApi,
  claimAllOnboardingQuestsApi,
  claimOnboardingGraduationApi,
  claimOnboardingQuestApi,
  emitEconomyToast,
  fetchOnboardingQuests,
  notifyEconomyChanged,
  subscribeEconomyChange,
  type OnboardingQuestItem,
  type OnboardingQuestsPayload,
} from './economyApi'

interface WeeklyQuestItem {
  key: string
  progress: number
  target: number
  baseReward?: number
  reward: number
  completed: boolean
  claimed: boolean
  claimedAt: string | null
}

interface WeeklyQuestsPayload {
  weekKey: string
  currencySymbol: string
  boostActive?: boolean
  boostMultiplier?: number
  boostVoucherCount?: number
  quests: WeeklyQuestItem[]
  totalReward: number
  claimedCount: number
  claimableCount: number
}

type QuestsSubMode = 'onboarding' | 'weekly'

function OnboardingChannelIcon({ channel, size = 15 }: { channel: string; size?: number }) {
  switch (channel) {
    case 'profile':
      return <IdCardIcon size={size} />
    case 'checkin':
      return <CalendarIcon size={size} />
    case 'blog':
      return <BookmarkFlagIcon size={size} />
    case 'guestbook':
      return <InboxIcon size={size} />
    case 'follow':
      return <RadarCompassIcon size={size} />
    case 'forum':
      return <EditPencilIcon size={size} />
    case 'shanshi':
      return <MedalRibbonIcon size={size} />
    case 'arcade':
      return <ArcadeGridIcon size={size} />
    default:
      return <QuestFlagIcon size={size} />
  }
}

export function ShanshiQuestsPanel({ language }: { language: Language }) {
  const copy = getSocialQuestsCopy(language)
  const onbCopy = getOnboardingCopy(language)
  const { user, openAuthModal, refreshSession } = useAuth()
  const scope = userCacheScope(user?.id)
  const weeklyCacheKey = `eco:quests:weekly:${scope}`
  const onbCacheKey = `eco:quests:onboarding:${scope}`

  const [weeklyData, setWeeklyData] = useState<WeeklyQuestsPayload | null>(() =>
    getAjaxCache<WeeklyQuestsPayload>(weeklyCacheKey, { allowStale: true }),
  )
  const [onbData, setOnbData] = useState<OnboardingQuestsPayload | null>(() =>
    getAjaxCache<OnboardingQuestsPayload>(onbCacheKey, { allowStale: true }),
  )
  const [loading, setLoading] = useState(() => !weeklyData && !onbData)
  const [refreshing, setRefreshing] = useState(false)
  const [mode, setMode] = useState<QuestsSubMode>(() => {
    const cached = getAjaxCache<OnboardingQuestsPayload>(onbCacheKey, { allowStale: true })
    if (cached && (!cached.enabled || cached.graduation.claimed)) return 'weekly'
    return 'onboarding'
  })
  const userToggledModeRef = useRef(false)
  const [claimingKey, setClaimingKey] = useState('')

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      const hasCached = Boolean(
        getAjaxCache<OnboardingQuestsPayload>(onbCacheKey, { allowStale: true }) ||
          getAjaxCache<WeeklyQuestsPayload>(weeklyCacheKey, { allowStale: true }),
      )
      if (!hasCached) setLoading(true)
      else setRefreshing(true)
      const endActivity = beginAjaxActivity()
      try {
        const [onbRes, weeklyRes] = await Promise.all([
          fetchOnboardingQuests(signal).catch(() => null),
          fetch('/api/economy/quests', { credentials: 'same-origin', signal })
            .then((r) => (r.ok ? (r.json() as Promise<WeeklyQuestsPayload>) : null))
            .catch(() => null),
        ])
        if (signal?.aborted) return
        if (onbRes) {
          setOnbData(onbRes)
          setAjaxCache(onbCacheKey, onbRes, 60_000)
          if (!userToggledModeRef.current && (!onbRes.enabled || onbRes.graduation.claimed)) {
            setMode('weekly')
          }
        }
        if (weeklyRes) {
          setWeeklyData(weeklyRes)
          setAjaxCache(weeklyCacheKey, weeklyRes, 60_000)
        }
      } finally {
        endActivity()
        if (!signal?.aborted) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [onbCacheKey, weeklyCacheKey],
  )

  useEffect(() => {
    // Hydrate cache immediately on user scope change without flashing blank
    const cachedOnb = getAjaxCache<OnboardingQuestsPayload>(onbCacheKey, { allowStale: true })
    const cachedWeekly = getAjaxCache<WeeklyQuestsPayload>(weeklyCacheKey, { allowStale: true })
    if (cachedOnb) setOnbData(cachedOnb)
    if (cachedWeekly) setWeeklyData(cachedWeekly)

    const ac = new AbortController()
    void loadAll(ac.signal)
    return () => ac.abort()
  }, [loadAll, onbCacheKey, weeklyCacheKey])

  useEffect(() => {
    return subscribeEconomyChange(() => {
      const ac = new AbortController()
      void loadAll(ac.signal)
    })
  }, [loadAll])

  const handleSelectMode = (next: QuestsSubMode) => {
    userToggledModeRef.current = true
    setMode(next)
  }

  const handleActivateWeeklyBoost = async () => {
    if (!user || claimingKey) return
    setClaimingKey('w:boost')
    try {
      const res = await activateBagItemApi('quest_bonus_card')
      const uCopy = getUtilityItemsCopy(language)
      emitEconomyToast(uCopy.toastWeeklyBoostActivated(res.weeklyQuestBoostWeek || weeklyData?.weekKey || ''), 'accent')
      await refreshSession()
    } catch (err) {
      toast.error(resolveEconomyError(language, err instanceof Error ? err.message : 'action_failed'))
    } finally {
      setClaimingKey('')
    }
  }

  const handleClaimWeekly = async (quest: WeeklyQuestItem) => {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (claimingKey || !quest.completed || quest.claimed) return
    setClaimingKey(`w:${quest.key}`)
    try {
      const r = await fetch('/api/economy/quests/claim', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questKey: quest.key }),
      })
      const json = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(json?.error || 'claim_failed')
      if (json?.quests) {
        setWeeklyData(json.quests)
        setAjaxCache(weeklyCacheKey, json.quests, 60_000)
      }
      const sym = weeklyData?.currencySymbol || 'SS'
      emitEconomyToast(copy.questClaimedToast(quest.reward, sym), 'accent')
      notifyEconomyChanged()
      void refreshSession()
    } catch {
      toast.error(copy.questInProgressTag)
    } finally {
      setClaimingKey('')
    }
  }

  const handleClaimOnbStep = async (quest: OnboardingQuestItem) => {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (claimingKey || !quest.completed || quest.claimed) return
    userToggledModeRef.current = true
    setClaimingKey(`o:${quest.key}`)
    try {
      const res = await claimOnboardingQuestApi(quest.key)
      if (res.onboarding) {
        setOnbData(res.onboarding)
        setAjaxCache(onbCacheKey, res.onboarding, 60_000)
      }
      const sym = onbData?.currencySymbol || 'SS'
      emitEconomyToast(onbCopy.stepClaimedToast(res.reward, sym), 'accent')
      void refreshSession()
    } catch {
      toast.error(onbCopy.claimErrorToast)
    } finally {
      setClaimingKey('')
    }
  }

  const handleClaimAllOnb = async () => {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (claimingKey || !onbData || onbData.claimableCount <= 0) return
    userToggledModeRef.current = true
    setClaimingKey('o:all')
    try {
      const res = await claimAllOnboardingQuestsApi()
      if (res.onboarding) {
        setOnbData(res.onboarding)
        setAjaxCache(onbCacheKey, res.onboarding, 60_000)
      }
      const sym = onbData.currencySymbol || 'SS'
      emitEconomyToast(onbCopy.allClaimedToast(res.claimedCount, res.totalReward, sym), 'accent')
      void refreshSession()
    } catch {
      toast.error(onbCopy.claimErrorToast)
    } finally {
      setClaimingKey('')
    }
  }

  const handleClaimGraduation = async () => {
    if (!user) {
      openAuthModal('login')
      return
    }
    if (claimingKey || !onbData || !onbData.graduation.unlocked || onbData.graduation.claimed) return
    userToggledModeRef.current = true
    setClaimingKey('o:grad')
    try {
      const res = await claimOnboardingGraduationApi()
      if (res.onboarding) {
        setOnbData(res.onboarding)
        setAjaxCache(onbCacheKey, res.onboarding, 60_000)
      }
      const sym = onbData.currencySymbol || 'SS'
      const baseToast = onbCopy.gradClaimedToast(res.totalAwarded, sym)
      emitEconomyToast(
        res.frameAutoEquipped ? `${baseToast}${onbCopy.gradAutoEquipNote}` : baseToast,
        'accent',
      )
      void refreshSession()
    } catch {
      toast.error(onbCopy.claimErrorToast)
    } finally {
      setClaimingKey('')
    }
  }

  const sym = onbData?.currencySymbol || weeklyData?.currencySymbol || 'SS'
  const onbPct =
    onbData && onbData.totalCount > 0
      ? Math.min(100, Math.round((onbData.completedCount / onbData.totalCount) * 100))
      : 0

  const grad = onbData?.graduation
  const locGradMedal = grad
    ? localizeMedal(language, {
        key: grad.medal.key,
        nameZh: grad.medal.nameZh,
        nameEn: grad.medal.nameEn,
        descZh: '',
        descEn: '',
      })
    : null
  const locGradFrame = grad
    ? localizeShopItem(language, {
        key: grad.frame.key,
        nameZh: grad.frame.nameZh,
        nameEn: grad.frame.nameEn,
        descZh: '',
        descEn: '',
      })
    : null

  const gradTotalPending = onbData
    ? onbData.graduation.bonusReward + onbData.claimableRewardSum
    : 0
  const remainingCount = onbData
    ? Math.max(0, onbData.totalCount - onbData.completedCount)
    : 8

  return (
    <div className={`eco-hub-section eco-quests-section${refreshing ? ' is-ajax-refreshing' : ''}`}>
      {/* Compact single-row sub-mode switcher + live counter */}
      <div className="eco-quests-mode-bar">
        <div className="eco-quests-mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'onboarding'}
            className={`eco-quests-mode-btn${mode === 'onboarding' ? ' is-active' : ''}`}
            onClick={() => handleSelectMode('onboarding')}
          >
            <SparkHighlightIcon size={13} />
            <span>{onbCopy.tabOnboarding}</span>
            {onbData && (
              <span className="eco-quests-mode-count eco-num">
                {onbData.graduation.claimed
                  ? onbCopy.gradCompletedTag
                  : `${onbData.completedCount}/${onbData.totalCount}`}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'weekly'}
            className={`eco-quests-mode-btn${mode === 'weekly' ? ' is-active' : ''}`}
            onClick={() => handleSelectMode('weekly')}
          >
            <CalendarIcon size={13} />
            <span>{onbCopy.tabWeekly}</span>
            {weeklyData && (
              <span className="eco-quests-mode-count eco-num">
                {weeklyData.claimedCount}/{weeklyData.quests.length}
              </span>
            )}
          </button>
        </div>

        <div className="eco-quests-mode-meta">
          {mode === 'onboarding' && onbData ? (
            <span className={`eco-quests-status-pill eco-num${onbData.graduation.claimed ? ' is-claimed' : ''}`}>
              {onbData.graduation.claimed ? (
                <>
                  <CheckIcon size={12} />
                  <span>{onbCopy.gradCompletedTag}</span>
                </>
              ) : (
                <span>{onbCopy.progressTag(onbData.completedCount, onbData.totalCount)}</span>
              )}
            </span>
          ) : weeklyData?.weekKey ? (
            <span className="eco-quests-status-pill eco-num">
              {copy.questWeekTag(weeklyData.weekKey)}
            </span>
          ) : null}
        </div>
      </div>

      {loading && !onbData && !weeklyData ? (
        <div className="eco-loading">...</div>
      ) : mode === 'onboarding' ? (
        onbData && !onbData.enabled ? (
          <div className="eco-panel eco-onb-disabled">
            <h3 className="eco-quests-heading">{onbCopy.disabledTitle}</h3>
            <p className="eco-quests-subtitle">{onbCopy.disabledDesc}</p>
          </div>
        ) : (
          <>
            {/* Graduation Grand Reward Hero Showcase */}
            <section className={`eco-panel eco-onb-hero${grad?.claimed ? ' is-graduated' : ''}`}>
              <div className="eco-onb-hero-main">
                <div className="eco-quests-hero-copy">
                  <span className="eco-quests-eyebrow">{onbCopy.eyebrow}</span>
                  <h2 className="eco-quests-heading">{onbCopy.title}</h2>
                  <p className="eco-quests-subtitle">{onbCopy.subtitle}</p>
                </div>

                {onbData && (
                  <div className="eco-onb-progress-block">
                    <div className="eco-quest-progress-row">
                      <div className="eco-progress-bar" aria-hidden="true">
                        <span style={{ width: `${onbPct}%` }} />
                      </div>
                      <span className="eco-num eco-quest-ratio">
                        {onbData.completedCount} / {onbData.totalCount}
                      </span>
                    </div>
                    <div className="eco-onb-hero-actions">
                      <span className="eco-onb-total-hint eco-num">
                        <ShanshiCoinIcon size={12} />
                        <span>{onbCopy.totalRewardHint(onbData.totalPossibleReward, sym)}</span>
                      </span>

                      <div className="eco-onb-btn-group">
                        {!user ? (
                          <button
                            type="button"
                            className="eco-btn eco-btn-accent eco-onb-action-btn"
                            onClick={() => openAuthModal('login')}
                          >
                            <ShanshiCoinIcon size={13} />
                            <span>{onbCopy.loginBtn}</span>
                          </button>
                        ) : grad?.claimed ? (
                          <span className="eco-onb-grad-badge is-done">
                            <CheckIcon size={13} />
                            <span>{onbCopy.gradCompletedTag}</span>
                          </span>
                        ) : grad?.unlocked ? (
                          <button
                            type="button"
                            className="eco-btn eco-btn-accent eco-onb-action-btn"
                            disabled={claimingKey === 'o:grad'}
                            onClick={() => void handleClaimGraduation()}
                          >
                            <SparkHighlightIcon size={13} />
                            <span>
                              {claimingKey === 'o:grad'
                                ? onbCopy.claimingBtn
                                : onbData.claimableCount > 0
                                  ? onbCopy.gradClaimAllAndGradBtn(gradTotalPending, sym)
                                  : onbCopy.gradClaimBtn(grad.bonusReward, sym)}
                            </span>
                          </button>
                        ) : (
                          <>
                            {onbData.claimableCount > 0 && (
                              <button
                                type="button"
                                className="eco-btn eco-btn-accent eco-onb-action-btn"
                                disabled={claimingKey === 'o:all'}
                                onClick={() => void handleClaimAllOnb()}
                              >
                                <ShanshiCoinIcon size={13} />
                                <span>
                                  {claimingKey === 'o:all'
                                    ? onbCopy.claimingBtn
                                    : onbCopy.claimAllBtn(
                                        onbData.claimableCount,
                                        onbData.claimableRewardSum,
                                        sym,
                                      )}
                                </span>
                              </button>
                            )}
                            <span className="eco-onb-grad-badge">
                              <span>{onbCopy.gradLockedBtn(remainingCount)}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Live Collectible Preview (Real 3D Medal + Real Animated Frame on User Avatar) */}
              {grad && (
                <div className="eco-onb-showcase">
                  <div className="eco-onb-showcase-head">
                    <span className="eco-onb-showcase-label">{onbCopy.gradSectionLabel}</span>
                    {grad.bonusReward > 0 && (
                      <span className="eco-balance-pill eco-onb-bonus-pill">
                        <ShanshiCoinIcon size={11} />
                        <span className="eco-num">{onbCopy.gradBonusTag(grad.bonusReward, sym)}</span>
                      </span>
                    )}
                  </div>
                  <div className="eco-onb-collectibles">
                    <div className="eco-onb-collectible">
                      <div className="eco-onb-collectible-visual">
                        <MedalGlyph
                          medalKey={grad.medal.key}
                          iconKey={grad.medal.iconKey}
                          chassis={grad.medal.chassis}
                          tier={grad.medal.tier}
                          size={48}
                        />
                      </div>
                      <div className="eco-onb-collectible-copy">
                        <span className="eco-meta-tag is-onboarding">{onbCopy.gradMedalTag}</span>
                        <strong className="eco-onb-collectible-name">
                          {locGradMedal?.name || grad.medal.nameZh}
                        </strong>
                      </div>
                    </div>

                    <div className="eco-onb-collectible">
                      <div className="eco-onb-collectible-visual">
                        <FramedAvatar frame={grad.frame.key}>
                          <GuestbookAvatar
                            seed={user?.id || 'shanse-voyager'}
                            avatarUrl={user?.avatarUrl}
                            size={40}
                          />
                        </FramedAvatar>
                      </div>
                      <div className="eco-onb-collectible-copy">
                        <span className="eco-meta-tag is-animated">{onbCopy.gradFrameTag}</span>
                        <strong className="eco-onb-collectible-name">
                          {locGradFrame?.name || grad.frame.nameZh}
                        </strong>
                      </div>
                    </div>
                  </div>
                  {grad.claimed && (
                    <p className="eco-onb-grad-note">{onbCopy.gradCompletedSub}</p>
                  )}
                </div>
              )}
            </section>

            {/* 8 Site-Wide Onboarding Quest Cards (Strict 4×2 desktop/tablet grid, 1-col mobile) */}
            <div className="eco-quests-grid">
              {(onbData?.quests || []).map((q, idx) => {
                const meta = onbCopy.quests[q.key as OnboardingQuestKey] || {
                  title: q.key,
                  desc: '',
                  channelLabel: q.channel,
                }
                const pct = q.target > 0 ? Math.min(100, Math.round((q.progress / q.target) * 100)) : 0
                const isClaimingThis = claimingKey === `o:${q.key}`
                return (
                  <article
                    key={q.key}
                    className={`eco-panel eco-quest-card eco-onb-card${q.claimed ? ' is-claimed' : q.completed ? ' is-ready' : ''}`}
                  >
                    <div className="eco-quest-head">
                      <div className="eco-onb-card-lead">
                        <span className="eco-quest-ico" aria-hidden="true">
                          <OnboardingChannelIcon channel={q.channel} size={15} />
                        </span>
                        <div className="eco-quest-title-wrap">
                          <div className="eco-onb-card-kicker-row">
                            <span className="eco-onb-step-num eco-num">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="eco-onb-channel-tag">{meta.channelLabel}</span>
                          </div>
                          <h3 className="eco-quest-title">{meta.title}</h3>
                        </div>
                      </div>
                      <span className="eco-balance-pill eco-quest-reward-pill">
                        <ShanshiCoinIcon size={12} />
                        <span className="eco-num">+{q.reward}</span>
                        <span className="eco-sym">{sym}</span>
                      </span>
                    </div>

                    <p className="eco-quest-desc">{meta.desc}</p>

                    <div className="eco-onb-card-foot">
                      <div className="eco-quest-progress-row eco-onb-card-progress">
                        <div className="eco-progress-bar" aria-hidden="true">
                          <span style={{ width: `${pct}%` }} />
                        </div>
                        <span className="eco-num eco-quest-ratio">
                          {q.progress} / {q.target}
                        </span>
                      </div>

                      {q.claimed ? (
                        <span className="eco-quest-state-pill is-claimed">
                          <CheckIcon size={12} />
                          <span>{onbCopy.claimedTag}</span>
                        </span>
                      ) : q.completed && user ? (
                        <button
                          type="button"
                          className="eco-btn eco-btn-accent eco-quest-claim-btn"
                          disabled={isClaimingThis || Boolean(claimingKey)}
                          onClick={() => void handleClaimOnbStep(q)}
                        >
                          <ShanshiCoinIcon size={13} />
                          <span>
                            {isClaimingThis ? onbCopy.claimingBtn : onbCopy.claimBtn(q.reward, sym)}
                          </span>
                        </button>
                      ) : !user ? (
                        <button
                          type="button"
                          className="eco-btn eco-quest-go-btn"
                          onClick={() => openAuthModal('login')}
                        >
                          <span>{onbCopy.goBtn}</span>
                          <ArrowUpRightIcon size={12} />
                        </button>
                      ) : (
                        <Link to={q.route} className="eco-btn eco-quest-go-btn">
                          <span>{onbCopy.goBtn}</span>
                          <ArrowUpRightIcon size={12} />
                        </Link>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        )
      ) : (
        /* Weekly Quests Sub-Tab */
        <>
          <div className="eco-panel eco-quests-hero">
            <div className="eco-quests-hero-copy">
              <span className="eco-quests-eyebrow">{copy.questsEyebrow}</span>
              <h2 className="eco-quests-heading">{copy.questsTitle}</h2>
              <p className="eco-quests-subtitle">{copy.questsSubtitle}</p>
            </div>
            <div className="eco-quests-hero-tags">
              {weeklyData?.boostActive ? (
                <span className="eco-inline-boost-pill is-quest eco-num">
                  <QuestFlagIcon size={11} />
                  <span>{getUtilityItemsCopy(language).weeklyBoostBanner}</span>
                </span>
              ) : user && Number(weeklyData?.boostVoucherCount || 0) > 0 ? (
                <button
                  type="button"
                  className="eco-btn eco-btn-sm eco-btn-accent"
                  disabled={claimingKey === 'w:boost'}
                  onClick={() => void handleActivateWeeklyBoost()}
                >
                  <QuestFlagIcon size={12} />
                  <span>{getUtilityItemsCopy(language).weeklyBoostActivateBtn(Number(weeklyData?.boostVoucherCount || 0))}</span>
                </button>
              ) : null}
              {weeklyData?.weekKey && (
                <span className="eco-meta-tag">{copy.questWeekTag(weeklyData.weekKey)}</span>
              )}
            </div>
          </div>

          {!user && (
            <div className="eco-panel eco-quests-guest-bar">
              <span>{copy.questLoginHint}</span>
              <button type="button" className="eco-btn eco-btn-accent" onClick={() => openAuthModal('login')}>
                <ShanshiCoinIcon size={13} />
                <span>{onbCopy.loginBtn}</span>
              </button>
            </div>
          )}

          <div className="eco-quests-grid">
            {(weeklyData?.quests || []).map((q) => {
              const meta = copy.quests[q.key] || { title: q.key, desc: '' }
              const pct = q.target > 0 ? Math.min(100, Math.round((q.progress / q.target) * 100)) : 0
              return (
                <article key={q.key} className={`eco-panel eco-quest-card${q.claimed ? ' is-claimed' : ''}`}>
                  <div className="eco-quest-head">
                    <div className="eco-quest-title-wrap">
                      <h3 className="eco-quest-title">{meta.title}</h3>
                      <p className="eco-quest-desc">{meta.desc}</p>
                    </div>
                    <span className="eco-balance-pill eco-quest-reward-pill">
                      <ShanshiCoinIcon size={12} />
                      <span className="eco-num">+{q.reward}</span>
                      <span className="eco-sym">{sym}</span>
                    </span>
                  </div>

                  <div className="eco-onb-card-foot">
                    <div className="eco-quest-progress-row eco-onb-card-progress">
                      <div className="eco-progress-bar" aria-hidden="true">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                      <span className="eco-num eco-quest-ratio">
                        {q.progress} / {q.target}
                      </span>
                    </div>

                    {q.claimed ? (
                      <span className="eco-quest-state-pill is-claimed">
                        <CheckIcon size={12} />
                        <span>{copy.questClaimedTag}</span>
                      </span>
                    ) : q.completed && user ? (
                      <button
                        type="button"
                        className="eco-btn eco-btn-accent eco-quest-claim-btn"
                        disabled={claimingKey === `w:${q.key}`}
                        onClick={() => void handleClaimWeekly(q)}
                      >
                        <ShanshiCoinIcon size={13} />
                        <span>{copy.questClaimBtn(q.reward, sym)}</span>
                      </button>
                    ) : (
                      <span className="eco-quest-state-pill">
                        <span>{copy.questInProgressTag}</span>
                      </span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
