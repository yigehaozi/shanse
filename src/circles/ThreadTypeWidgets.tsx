import { useEffect, useMemo, useState } from 'react'
import { UserCardTrigger } from '../blog/UserHoverCard'
import { SwissConfirmDialog } from '../components/SwissDialogs'
import {
  ArrowUpRightIcon,
  CalendarIcon,
  CheckIcon,
  ClockGaugeIcon,
  CopyIcon,
  DebateScaleIcon,
  EyeClosedIcon,
  LinkChainIcon,
  MapPinIcon,
  PollBarsIcon,
  ResourceBoxIcon,
  UserIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { ApiError, GuestbookAvatar } from '../guestbook/shared'
import { getLocaleTag, type Language } from '../utils/languages'
import {
  closeThreadPoll,
  rsvpThreadEvent,
  setThreadDebateStance,
  voteThreadPoll,
  type DebateSide,
  type ThreadDebateData,
  type ThreadEventData,
  type ThreadPollData,
  type ThreadResourceData,
  type ThreadWidgetSummary,
} from './circlesApi'
import { getThreadWidgetsI18n } from './threadWidgetsI18n'
import {
  resolveEventModeLabel,
  resolveResourceCategoryLabel,
  resolveResourcePricingMeta,
  useThreadTypesConfig,
} from './useThreadTypesConfig'

function formatDateTime(iso: string | null | undefined, language: Language): string {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString(getLocaleTag(language), {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso.slice(0, 16).replace('T', ' ')
  }
}

function formatDateRange(startIso: string, endIso: string | null, language: Language): string {
  const start = formatDateTime(startIso, language)
  if (!endIso) return start
  const sameDay = startIso.slice(0, 10) === endIso.slice(0, 10)
  if (sameDay) {
    try {
      const endTime = new Date(endIso).toLocaleTimeString(getLocaleTag(language), {
        hour: '2-digit',
        minute: '2-digit',
      })
      return `${start} – ${endTime}`
    } catch {
      return `${start} – ${formatDateTime(endIso, language)}`
    }
  }
  return `${start} – ${formatDateTime(endIso, language)}`
}

function resolveWidgetError(err: unknown, language: Language): string {
  const dict = getThreadWidgetsI18n(language)
  if (err instanceof ApiError) {
    return dict.errors[err.message] || err.message
  }
  return dict.errors.thread_locked
}

// ── 1. ThreadPollCard ──

export function ThreadPollCard({
  threadId,
  poll,
  locked,
  signedIn,
  canInteract,
  language,
  onSignIn,
  onChange,
}: {
  threadId: string
  poll: ThreadPollData
  locked: boolean
  signedIn: boolean
  canInteract: boolean
  language: Language
  onSignIn: () => void
  onChange: (next: ThreadPollData) => void
}) {
  const w = getThreadWidgetsI18n(language).poll
  const [selectedIds, setSelectedIds] = useState<string[]>(poll.myOptionIds || [])
  const [editingVote, setEditingVote] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)

  useEffect(() => {
    setSelectedIds(poll.myOptionIds || [])
    if (poll.isClosed) setEditingVote(false)
  }, [poll.myOptionIds, poll.isClosed])

  const interactiveMode = signedIn && canInteract && !poll.isClosed && !locked && (!poll.hasVoted || editingVote)

  const maxVotes = useMemo(() => {
    let top = 0
    for (const o of poll.options) {
      if (typeof o.voteCount === 'number' && o.voteCount > top) top = o.voteCount
    }
    return top
  }, [poll.options])

  const toggleOption = (optionId: string) => {
    if (!interactiveMode || busy) return
    if (!poll.multiSelect) {
      setSelectedIds([optionId])
      return
    }
    setSelectedIds((prev) => {
      if (prev.includes(optionId)) {
        return prev.filter((id) => id !== optionId)
      }
      if (prev.length >= poll.maxChoices) {
        return prev
      }
      return [...prev, optionId]
    })
  }

  const handleSubmitVote = async () => {
    if (!interactiveMode || busy || selectedIds.length === 0) return
    setBusy(true)
    try {
      const res = await voteThreadPoll(threadId, selectedIds)
      onChange(res.poll)
      setEditingVote(false)
      toast.success(w.votedToast)
    } catch (err) {
      toast.error(resolveWidgetError(err, language))
    } finally {
      setBusy(false)
    }
  }

  const handleClosePoll = async () => {
    setConfirmCloseOpen(false)
    if (busy) return
    setBusy(true)
    try {
      const res = await closeThreadPoll(threadId)
      onChange(res.poll)
      setEditingVote(false)
      toast.success(w.closedToast)
    } catch (err) {
      toast.error(resolveWidgetError(err, language))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="cr-widget cr-w-poll" aria-label={w.eyebrow}>
      <header className="cr-w-head">
        <div className="cr-w-head-left">
          <span className="cr-w-eyebrow">
            <PollBarsIcon size={13} />
            <span>{w.eyebrow}</span>
          </span>
          <span className={`cr-badge ${poll.isClosed ? '' : 'is-accent'}`}>
            {poll.isClosed ? w.statusClosed : poll.hasVoted ? w.statusVoted : w.statusOpen}
          </span>
          <span className="cr-w-meta-chip">
            {poll.multiSelect ? w.multiChoice(poll.maxChoices) : w.singleChoice}
          </span>
          {poll.anonymous && <span className="cr-w-meta-chip">{w.anonymousTag}</span>}
          {!poll.isClosed && (
            <span className="cr-w-meta-chip">{poll.allowChangeVote ? w.changeableTag : w.lockedTag}</span>
          )}
        </div>
        <div className="cr-w-head-right">
          {poll.closesAt && !poll.isClosed && (
            <span className="cr-w-deadline">
              <ClockGaugeIcon size={12} />
              <span>{w.closesAt(formatDateTime(poll.closesAt, language))}</span>
            </span>
          )}
          {poll.canClose && !poll.isClosed && (
            <button
              type="button"
              className="cr-w-btn is-compact is-quiet"
              disabled={busy}
              onClick={() => setConfirmCloseOpen(true)}
            >
              {w.closePoll}
            </button>
          )}
        </div>
      </header>

      {poll.resultsHidden && (
        <div className="cr-w-notice">
          <EyeClosedIcon size={13} />
          <span>{w.hiddenUntilVoted}</span>
        </div>
      )}

      <div className="cr-w-poll-list" role={poll.multiSelect ? 'group' : 'radiogroup'}>
        {poll.options.map((opt) => {
          const isPicked = interactiveMode ? selectedIds.includes(opt.id) : opt.selected
          const pct = typeof opt.percent === 'number' ? opt.percent : null
          const votes = typeof opt.voteCount === 'number' ? opt.voteCount : null
          const isLeader = !poll.resultsHidden && maxVotes > 0 && votes === maxVotes
          const atMultiLimit =
            interactiveMode && poll.multiSelect && !isPicked && selectedIds.length >= poll.maxChoices

          return (
            <button
              key={opt.id}
              type="button"
              className={`cr-w-poll-option${isPicked ? ' is-selected' : ''}${isLeader ? ' is-leader' : ''}${
                interactiveMode ? ' is-interactive' : ' is-result'
              }`}
              disabled={!interactiveMode || busy || atMultiLimit}
              aria-pressed={interactiveMode ? isPicked : undefined}
              onClick={() => toggleOption(opt.id)}
            >
              {pct !== null && !editingVote && (
                <span
                  className={`cr-w-poll-bar${isLeader ? ' is-leader' : ''}`}
                  style={{ width: `${pct}%` }}
                  aria-hidden="true"
                />
              )}
              <span className="cr-w-poll-opt-inner">
                <span className="cr-w-poll-opt-left">
                  <span
                    className={`cr-w-poll-check${poll.multiSelect ? ' is-multi' : ' is-single'}${
                      isPicked ? ' is-checked' : ''
                    }`}
                    aria-hidden="true"
                  >
                    {isPicked && <CheckIcon size={10} />}
                  </span>
                  <span className="cr-w-poll-opt-label">{opt.label}</span>
                </span>
                {pct !== null && votes !== null && !editingVote && (
                  <span className="cr-w-poll-opt-stat">
                    <span className="cr-w-poll-opt-votes">{w.votesCount(votes)}</span>
                    <strong className="cr-w-poll-opt-pct">{pct}%</strong>
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      <footer className="cr-w-foot">
        <div className="cr-w-foot-meta">
          <span className="cr-w-stat-pill">
            <UserIcon size={12} />
            <span>{w.votersCount(poll.totalVoters)}</span>
          </span>
          {interactiveMode && (
            <span className="cr-w-hint">
              {poll.multiSelect ? w.pickPromptMulti(poll.maxChoices) : w.pickPromptSingle}
            </span>
          )}
        </div>
        <div className="cr-w-actions">
          {!signedIn && !poll.isClosed && !locked && (
            <button type="button" className="cr-w-btn is-primary" onClick={onSignIn}>
              {w.signInToVote}
            </button>
          )}
          {interactiveMode && (
            <>
              <button
                type="button"
                className="cr-w-btn is-primary"
                disabled={busy || selectedIds.length === 0}
                onClick={handleSubmitVote}
              >
                {w.submitVote}
              </button>
              {editingVote && (
                <button
                  type="button"
                  className="cr-w-btn is-quiet"
                  disabled={busy}
                  onClick={() => {
                    setSelectedIds(poll.myOptionIds || [])
                    setEditingVote(false)
                  }}
                >
                  {w.cancelChange}
                </button>
              )}
            </>
          )}
          {signedIn &&
            canInteract &&
            !poll.isClosed &&
            !locked &&
            poll.hasVoted &&
            !editingVote &&
            poll.allowChangeVote && (
              <button
                type="button"
                className="cr-w-btn is-quiet"
                disabled={busy}
                onClick={() => {
                  setSelectedIds(poll.myOptionIds || [])
                  setEditingVote(true)
                }}
              >
                {w.changeVote}
              </button>
            )}
        </div>
      </footer>

      {!poll.anonymous && !poll.resultsHidden && poll.recentVoters.length > 0 && (
        <div className="cr-w-avatars-row">
          <span className="cr-w-avatars-label">{w.recentVoters}</span>
          <div className="cr-w-avatars-list">
            {poll.recentVoters.map((m) => (
              <UserCardTrigger
                key={m.id || m.username}
                context="circle"
                language={language}
                user={{
                  kind: m.kind === 'staff' ? 'author' : 'member',
                  handle: m.username,
                  uid: m.uid ?? null,
                  isVanityUid: m.isVanityUid,
                  uidLabel: m.uidLabel,
                  displayName: m.displayName,
                  avatarUrl: m.avatarUrl,
                  avatarFrame: m.avatarFrame,
                  seed: m.id || m.username,
                  role: m.role,
                }}
              >
                <span className="cr-w-mini-ava" aria-label={m.displayName}>
                  <GuestbookAvatar seed={m.id || m.username} avatarUrl={m.avatarUrl} frame={m.avatarFrame} size={24} />
                </span>
              </UserCardTrigger>
            ))}
          </div>
        </div>
      )}

      <SwissConfirmDialog
        open={confirmCloseOpen}
        title={w.closePoll}
        message={w.closePollConfirm}
        confirmLabel={w.closePoll}
        cancelLabel={w.cancelChange}
        danger
        onConfirm={handleClosePoll}
        onClose={() => setConfirmCloseOpen(false)}
      />
    </section>
  )
}

// ── 2. ThreadResourceCard ──

export function ThreadResourceCard({
  resource,
  language,
}: {
  resource: ThreadResourceData
  language: Language
}) {
  const w = getThreadWidgetsI18n(language).resource
  const threadTypesCfg = useThreadTypesConfig()
  const catLabel = resolveResourceCategoryLabel(resource.category, threadTypesCfg, language)
  const pricingMeta = resolveResourcePricingMeta(resource.pricing, threadTypesCfg, language)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(resource.url)
      toast.success(w.copiedToast)
    } catch {
      toast.error(resource.url)
    }
  }

  return (
    <section className="cr-widget cr-w-resource" aria-label={w.eyebrow}>
      <header className="cr-w-head">
        <div className="cr-w-head-left">
          <span className="cr-w-eyebrow">
            <ResourceBoxIcon size={13} />
            <span>{w.eyebrow}</span>
          </span>
          <span className="cr-badge">{catLabel}</span>
          <span className={`cr-badge ${pricingMeta.toneClass}`}>{pricingMeta.label}</span>
        </div>
      </header>

      <div className="cr-w-resource-body">
        <div className="cr-w-resource-info">
          <div className="cr-w-resource-host">
            <LinkChainIcon size={14} />
            <span className="cr-w-resource-host-text">{resource.host}</span>
          </div>
          <div className="cr-w-resource-url" title={resource.url}>
            {resource.url}
          </div>
          {(resource.platform || resource.version) && (
            <div className="cr-w-resource-specs">
              {resource.version && (
                <span className="cr-w-spec-kv">
                  <em>{w.versionLabel}</em>
                  <strong>{resource.version}</strong>
                </span>
              )}
              {resource.platform && (
                <span className="cr-w-spec-kv">
                  <em>{w.platformLabel}</em>
                  <strong>{resource.platform}</strong>
                </span>
              )}
            </div>
          )}
        </div>

        <div className="cr-w-actions">
          <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="cr-w-btn is-primary"
          >
            <span>{w.visitBtn}</span>
            <ArrowUpRightIcon size={13} />
          </a>
          <button type="button" className="cr-w-btn is-quiet" onClick={handleCopy}>
            <CopyIcon size={13} />
            <span>{w.copyLinkBtn}</span>
          </button>
        </div>
      </div>
    </section>
  )
}

// ── 3. ThreadEventCard ──

const EXPORT_ICS_I18N: Record<Language, string> = {
  zh: '导出日历 (.ics)',
  'zh-TW': '匯出行事曆 (.ics)',
  en: 'Add to Calendar (.ics)',
  ja: 'カレンダー追加 (.ics)',
  ko: '캘린더 추가 (.ics)',
  ru: 'В календарь (.ics)',
  fr: 'Calendrier (.ics)',
  de: 'Kalender (.ics)',
  es: 'Calendario (.ics)',
  pt: 'Calendário (.ics)',
}

export function ThreadEventCard({
  threadId,
  event,
  locked,
  signedIn,
  canInteract,
  language,
  onSignIn,
  onChange,
}: {
  threadId: string
  event: ThreadEventData
  locked: boolean
  signedIn: boolean
  canInteract: boolean
  language: Language
  onSignIn: () => void
  onChange: (next: ThreadEventData) => void
}) {
  const w = getThreadWidgetsI18n(language).event
  const threadTypesCfg = useThreadTypesConfig()
  const modeLabel = resolveEventModeLabel(event.mode, threadTypesCfg, language)
  const [busy, setBusy] = useState(false)

  const handleRsvp = async (status: 'going' | 'interested' | 'cancel') => {
    if (busy) return
    setBusy(true)
    try {
      const res = await rsvpThreadEvent(threadId, status)
      onChange(res.event)
      toast.success(status === 'cancel' ? w.rsvpCanceledToast : w.rsvpSavedToast)
    } catch (err) {
      toast.error(resolveWidgetError(err, language))
    } finally {
      setBusy(false)
    }
  }

  const statusBadge = event.isEnded
    ? { label: w.endedBadge, cls: '' }
    : event.isRsvpClosed
      ? { label: w.rsvpClosedBadge, cls: '' }
      : event.isFull
        ? { label: w.fullBadge, cls: 'is-warn' }
        : { label: w.openBadge, cls: 'is-ok' }

  const capRatio = event.capacity > 0 ? Math.min(100, Math.round((event.goingCount / event.capacity) * 100)) : 0

  return (
    <section className="cr-widget cr-w-event" aria-label={w.eyebrow}>
      <header className="cr-w-head">
        <div className="cr-w-head-left">
          <span className="cr-w-eyebrow">
            <CalendarIcon size={13} />
            <span>{w.eyebrow}</span>
          </span>
          <span className={`cr-badge ${statusBadge.cls}`}>{statusBadge.label}</span>
          <span className="cr-badge">{modeLabel}</span>
        </div>
      </header>

      <div className="cr-w-event-grid">
        <div className="cr-w-event-cell">
          <span className="cr-w-cell-label">{w.timeLabel}</span>
          <strong className="cr-w-cell-val">
            <CalendarIcon size={13} />
            <span>{formatDateRange(event.startsAt, event.endsAt, language)}</span>
          </strong>
        </div>

        <div className="cr-w-event-cell">
          <span className="cr-w-cell-label">{w.locationLabel}</span>
          <strong className="cr-w-cell-val">
            <MapPinIcon size={13} />
            <span>{event.location || modeLabel}</span>
          </strong>
        </div>

        <div className="cr-w-event-cell">
          <span className="cr-w-cell-label">{w.capacityLabel}</span>
          <div className="cr-w-cap-wrap">
            <strong className="cr-w-cell-val is-mono">
              {event.capacity > 0 ? (
                <>
                  <span>
                    {event.goingCount} / {event.capacity}
                  </span>
                  {event.spotsLeft !== null && event.spotsLeft > 0 && (
                    <span className="cr-w-cap-sub">· {w.spotsLeft(event.spotsLeft)}</span>
                  )}
                </>
              ) : (
                <span>
                  {w.goingOnly(event.goingCount)} · {w.unlimited}
                </span>
              )}
            </strong>
            {event.capacity > 0 && (
              <div className="cr-w-cap-bar" aria-hidden="true">
                <span
                  className={`cr-w-cap-fill${event.isFull ? ' is-full' : ''}`}
                  style={{ width: `${capRatio}%` }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="cr-w-event-cell">
          <span className="cr-w-cell-label">
            {event.rsvpClosesAt ? w.rsvpDeadlineLabel : w.interestedBtn}
          </span>
          <strong className="cr-w-cell-val">
            {event.rsvpClosesAt ? (
              <>
                <ClockGaugeIcon size={13} />
                <span>{formatDateTime(event.rsvpClosesAt, language)}</span>
              </>
            ) : (
              <>
                <UserIcon size={13} />
                <span>{w.interestedCount(event.interestedCount)}</span>
              </>
            )}
          </strong>
        </div>
      </div>

      <footer className="cr-w-foot">
        <div className="cr-w-foot-meta">
          {event.rsvpClosesAt && (
            <span className="cr-w-stat-pill">
              <UserIcon size={12} />
              <span>{w.interestedCount(event.interestedCount)}</span>
            </span>
          )}
        </div>
        <div className="cr-w-actions">
          {!signedIn && !event.isEnded && !locked && (
            <button type="button" className="cr-w-btn is-primary" onClick={onSignIn}>
              {w.signInToRsvp}
            </button>
          )}
          {signedIn && canInteract && !event.isEnded && !locked && (
            <>
              <button
                type="button"
                className={`cr-w-btn ${event.myStatus === 'going' ? 'is-active-ok' : 'is-primary'}`}
                disabled={
                  busy ||
                  event.isRsvpClosed ||
                  (event.isFull && event.myStatus !== 'going')
                }
                onClick={() => handleRsvp(event.myStatus === 'going' ? 'cancel' : 'going')}
              >
                {event.myStatus === 'going' && <CheckIcon size={12} />}
                <span>{event.myStatus === 'going' ? w.goingActive : w.goingBtn}</span>
              </button>
              <button
                type="button"
                className={`cr-w-btn ${event.myStatus === 'interested' ? 'is-active-accent' : 'is-quiet'}`}
                disabled={busy || event.isRsvpClosed}
                onClick={() => handleRsvp(event.myStatus === 'interested' ? 'cancel' : 'interested')}
              >
                {event.myStatus === 'interested' && <CheckIcon size={12} />}
                <span>{event.myStatus === 'interested' ? w.interestedActive : w.interestedBtn}</span>
              </button>
              {event.myStatus && (
                <button
                  type="button"
                  className="cr-w-btn is-quiet"
                  disabled={busy}
                  onClick={() => handleRsvp('cancel')}
                >
                  {w.cancelBtn}
                </button>
              )}
            </>
          )}
          {event.meetingUrl && (
            <a
              href={event.meetingUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="cr-w-btn is-quiet"
            >
              <span>{w.joinMeetingBtn}</span>
              <ArrowUpRightIcon size={13} />
            </a>
          )}
          <a
            href={`/api/threads/${encodeURIComponent(threadId)}/event.ics`}
            download
            className="cr-w-btn is-quiet"
          >
            <CalendarIcon size={12} />
            <span>{EXPORT_ICS_I18N[language] || EXPORT_ICS_I18N.en}</span>
          </a>
        </div>
      </footer>

      {event.attendees.length > 0 && (
        <div className="cr-w-avatars-row">
          <span className="cr-w-avatars-label">{w.attendeesTitle(event.goingCount)}</span>
          <div className="cr-w-avatars-list">
            {event.attendees.map((m) => (
              <UserCardTrigger
                key={m.id || m.username}
                context="circle"
                language={language}
                user={{
                  kind: m.kind === 'staff' ? 'author' : 'member',
                  handle: m.username,
                  uid: m.uid ?? null,
                  isVanityUid: m.isVanityUid,
                  uidLabel: m.uidLabel,
                  displayName: m.displayName,
                  avatarUrl: m.avatarUrl,
                  avatarFrame: m.avatarFrame,
                  seed: m.id || m.username,
                  role: m.role,
                }}
              >
                <span className="cr-w-mini-ava" aria-label={m.displayName}>
                  <GuestbookAvatar seed={m.id || m.username} avatarUrl={m.avatarUrl} frame={m.avatarFrame} size={24} />
                </span>
              </UserCardTrigger>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

// ── 4. ThreadDebateCard ──

export function ThreadDebateCard({
  threadId,
  debate,
  locked,
  signedIn,
  canInteract,
  language,
  onSignIn,
  onChange,
}: {
  threadId: string
  debate: ThreadDebateData
  locked: boolean
  signedIn: boolean
  canInteract: boolean
  language: Language
  onSignIn: () => void
  onChange: (next: ThreadDebateData) => void
}) {
  const w = getThreadWidgetsI18n(language).debate
  const threadTypesCfg = useThreadTypesConfig()
  const [busy, setBusy] = useState(false)

  const handleStance = async (side: DebateSide) => {
    if (busy) return
    const nextSide = debate.myStance === side ? 'clear' : side
    setBusy(true)
    try {
      const res = await setThreadDebateStance(threadId, nextSide)
      onChange(res.debate)
      toast.success(nextSide === 'clear' ? w.stanceClearedToast : w.stanceSavedToast)
    } catch (err) {
      toast.error(resolveWidgetError(err, language))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="cr-widget cr-w-debate" aria-label={w.eyebrow}>
      <header className="cr-w-head">
        <div className="cr-w-head-left">
          <span className="cr-w-eyebrow">
            <DebateScaleIcon size={13} />
            <span>{w.eyebrow}</span>
          </span>
          <span className="cr-w-meta-chip">{w.participants(debate.totalCount)}</span>
          {debate.neutralCount > 0 && (
            <span className="cr-w-meta-chip">{w.neutralCount(debate.neutralCount)}</span>
          )}
        </div>
      </header>

      <div className="cr-w-debate-sides">
        <div className={`cr-w-debate-side is-pro${debate.myStance === 'pro' ? ' is-mine' : ''}`}>
          <div className="cr-w-debate-side-top">
            <span className="cr-badge is-accent">{w.proBadge}</span>
            <span className="cr-w-debate-stat">
              <strong>{debate.proPercent}%</strong>
              <em>({debate.proCount})</em>
            </span>
          </div>
          <h3 className="cr-w-debate-side-title">{debate.proLabel}</h3>
          {debate.proSummary && <p className="cr-w-debate-side-desc">{debate.proSummary}</p>}
        </div>

        <div className={`cr-w-debate-side is-con${debate.myStance === 'con' ? ' is-mine' : ''}`}>
          <div className="cr-w-debate-side-top">
            <span className="cr-badge is-con">{w.conBadge}</span>
            <span className="cr-w-debate-stat">
              <strong>{debate.conPercent}%</strong>
              <em>({debate.conCount})</em>
            </span>
          </div>
          <h3 className="cr-w-debate-side-title">{debate.conLabel}</h3>
          {debate.conSummary && <p className="cr-w-debate-side-desc">{debate.conSummary}</p>}
        </div>
      </div>

      <div className="cr-w-tug-track" aria-hidden="true">
        <span className="cr-w-tug-pro" style={{ width: `${debate.proPercent}%` }} />
        <span className="cr-w-tug-con" style={{ width: `${debate.conPercent}%` }} />
      </div>

      <footer className="cr-w-foot">
        <div className="cr-w-foot-meta">
          {debate.myStance && <span className="cr-w-hint">{w.clearHint}</span>}
        </div>
        <div className="cr-w-actions cr-w-debate-actions">
          {!signedIn && !locked && (
            <button type="button" className="cr-w-btn is-primary" onClick={onSignIn}>
              {w.signInToTakeSide}
            </button>
          )}
          {signedIn && canInteract && !locked && (
            <>
              <button
                type="button"
                className={`cr-w-btn ${debate.myStance === 'pro' ? 'is-primary' : 'is-quiet'}`}
                disabled={busy}
                aria-pressed={debate.myStance === 'pro'}
                onClick={() => handleStance('pro')}
              >
                {debate.myStance === 'pro' && <CheckIcon size={12} />}
                <span>{w.supportPro}</span>
              </button>
              {threadTypesCfg.debate.allowNeutral && (
                <button
                  type="button"
                  className={`cr-w-btn ${debate.myStance === 'neutral' ? 'is-active-neutral' : 'is-quiet'}`}
                  disabled={busy}
                  aria-pressed={debate.myStance === 'neutral'}
                  onClick={() => handleStance('neutral')}
                >
                  {debate.myStance === 'neutral' && <CheckIcon size={12} />}
                  <span>{w.stayNeutral}</span>
                </button>
              )}
              <button
                type="button"
                className={`cr-w-btn ${debate.myStance === 'con' ? 'is-active-con' : 'is-quiet'}`}
                disabled={busy}
                aria-pressed={debate.myStance === 'con'}
                onClick={() => handleStance('con')}
              >
                {debate.myStance === 'con' && <CheckIcon size={12} />}
                <span>{w.supportCon}</span>
              </button>
            </>
          )}
        </div>
      </footer>
    </section>
  )
}

// ── 5. Compact Debate Stance Badge (for replies in Debate threads) ──

export function DebateStancePill({
  side,
  language,
  compact = false,
}: {
  side: DebateSide
  language: Language
  compact?: boolean
}) {
  const w = getThreadWidgetsI18n(language).debate
  const label = side === 'pro' ? w.proBadge : side === 'con' ? w.conBadge : w.neutralBadge
  const tone = side === 'pro' ? 'is-pro' : side === 'con' ? 'is-con' : 'is-neutral'
  return <span className={`cr-stance-pill ${tone}${compact ? ' is-compact' : ''}`}>{label}</span>
}

// ── 6. Feed Card Mini Preview Strip ──

export function ThreadWidgetMiniBar({
  summary,
  language,
}: {
  summary: ThreadWidgetSummary
  language: Language
}) {
  const w = getThreadWidgetsI18n(language)
  const threadTypesCfg = useThreadTypesConfig()

  if (summary.kind === 'poll') {
    return (
      <div className="cr-w-mini">
        <span className="cr-w-mini-icon">
          <PollBarsIcon size={12} />
        </span>
        <span className={`cr-w-mini-tag${summary.isClosed ? '' : ' is-accent'}`}>
          {summary.isClosed ? w.poll.statusClosed : w.poll.statusOpen}
        </span>
        <span>{w.poll.votersCount(summary.totalVoters)}</span>
        <span className="cr-w-mini-sep" aria-hidden="true">
          /
        </span>
        <span>{w.poll.optionCount(summary.optionCount)}</span>
        {summary.hasVoted && (
          <span className="cr-w-mini-voted">
            <CheckIcon size={10} />
            <span>{w.poll.statusVoted}</span>
          </span>
        )}
      </div>
    )
  }

  if (summary.kind === 'resource') {
    const catLabel = resolveResourceCategoryLabel(summary.category, threadTypesCfg, language)
    const pricingMeta = resolveResourcePricingMeta(summary.pricing, threadTypesCfg, language)
    return (
      <div className="cr-w-mini">
        <span className="cr-w-mini-icon">
          <ResourceBoxIcon size={12} />
        </span>
        <span className="cr-w-mini-tag">{catLabel}</span>
        <span className={`cr-w-mini-tag ${pricingMeta.toneClass}`}>{pricingMeta.label}</span>
        <span className="cr-w-mini-mono">{summary.host}</span>
        {summary.version && <span className="cr-w-mini-mono">{summary.version}</span>}
      </div>
    )
  }

  if (summary.kind === 'event') {
    const modeLabel = resolveEventModeLabel(summary.mode, threadTypesCfg, language)
    return (
      <div className="cr-w-mini">
        <span className="cr-w-mini-icon">
          <CalendarIcon size={12} />
        </span>
        <span className={`cr-w-mini-tag${summary.isFull ? ' is-warn' : summary.isRsvpClosed ? '' : ' is-ok'}`}>
          {summary.isRsvpClosed ? w.event.rsvpClosedBadge : summary.isFull ? w.event.fullBadge : w.event.openBadge}
        </span>
        {summary.startsAt && <span className="cr-w-mini-mono">{formatDateTime(summary.startsAt, language)}</span>}
        <span className="cr-w-mini-sep" aria-hidden="true">
          /
        </span>
        <span>{modeLabel}</span>
        <span className="cr-w-mini-sep" aria-hidden="true">
          /
        </span>
        <span className="cr-w-mini-mono">
          {summary.capacity > 0
            ? w.event.goingRatio(summary.goingCount, summary.capacity)
            : w.event.goingOnly(summary.goingCount)}
        </span>
      </div>
    )
  }

  // Debate
  return (
    <div className="cr-w-mini is-debate">
      <span className="cr-w-mini-icon">
        <DebateScaleIcon size={12} />
      </span>
      <span className="cr-w-mini-side is-pro">
        {summary.proLabel} <strong>{summary.proPercent}%</strong>
      </span>
      <span className="cr-w-mini-tug" aria-hidden="true">
        <span className="cr-w-tug-pro" style={{ width: `${summary.proPercent}%` }} />
        <span className="cr-w-tug-con" style={{ width: `${summary.conPercent}%` }} />
      </span>
      <span className="cr-w-mini-side is-con">
        <strong>{summary.conPercent}%</strong> {summary.conLabel}
      </span>
    </div>
  )
}
