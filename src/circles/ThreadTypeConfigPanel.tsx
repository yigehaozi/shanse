import { useMemo } from 'react'
import { SwissDateTimePicker } from '../components/SwissDateTimePicker'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarIcon,
  CloseIcon,
  DebateScaleIcon,
  PlusIcon,
  PollBarsIcon,
  ResourceBoxIcon,
} from '../components/SwissIcons'
import { SwissSelect } from '../components/SwissSelect'
import type { Language } from '../utils/languages'
import type {
  EventMode,
  ResourceCategory,
  ResourcePricing,
  ThreadDebateData,
  ThreadEventData,
  ThreadKind,
  ThreadPollData,
  ThreadResourceData,
  ThreadTypesConfig,
} from './circlesApi'
import { DEFAULT_THREAD_TYPES_CONFIG } from './circlesApi'
import { getThreadWidgetsI18n } from './threadWidgetsI18n'
import {
  resolveEventModeLabel,
  resolveResourceCategoryLabel,
  resolveResourcePricingMeta,
} from './useThreadTypesConfig'

export interface PollOptionDraft {
  id?: string
  label: string
  locked?: boolean
}

export interface PollDraftState {
  options: PollOptionDraft[]
  multiSelect: boolean
  maxChoices: number
  closesAtLocal: string
  allowChangeVote: boolean
  hideResultsBeforeVote: boolean
  anonymous: boolean
}

export interface ResourceDraftState {
  url: string
  category: ResourceCategory
  pricing: ResourcePricing
  platform: string
  version: string
}

export interface EventDraftState {
  startsAtLocal: string
  endsAtLocal: string
  mode: EventMode
  location: string
  meetingUrl: string
  capacity: string
  rsvpClosesAtLocal: string
}

export interface DebateDraftState {
  proLabel: string
  conLabel: string
  proSummary: string
  conSummary: string
}

export function isoToLocalPicker(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function localPickerToIso(local: string): string | null {
  const trimmed = local.trim()
  if (!trimmed) return null
  const d = new Date(trimmed)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

export function createDefaultPollDraft(cfg: ThreadTypesConfig = DEFAULT_THREAD_TYPES_CONFIG): PollDraftState {
  return {
    options: [{ label: '' }, { label: '' }],
    multiSelect: false,
    maxChoices: 2,
    closesAtLocal: '',
    allowChangeVote: cfg.poll.defaultAllowChangeVote,
    hideResultsBeforeVote: cfg.poll.defaultHideResultsBeforeVote,
    anonymous: cfg.poll.allowAnonymousOption ? cfg.poll.defaultAnonymous : false,
  }
}

export function pollDraftFromData(poll: ThreadPollData | null | undefined): PollDraftState {
  if (!poll) return createDefaultPollDraft()
  return {
    options:
      poll.options.length >= 2
        ? poll.options.map((o) => ({
            id: o.id,
            label: o.label,
            locked: typeof o.voteCount === 'number' && o.voteCount > 0,
          }))
        : [{ label: '' }, { label: '' }],
    multiSelect: poll.multiSelect,
    maxChoices: poll.multiSelect ? Math.max(2, poll.maxChoices) : 2,
    closesAtLocal: isoToLocalPicker(poll.closesAt),
    allowChangeVote: poll.allowChangeVote,
    hideResultsBeforeVote: poll.hideResultsBeforeVote,
    anonymous: poll.anonymous,
  }
}

export function createDefaultResourceDraft(cfg: ThreadTypesConfig = DEFAULT_THREAD_TYPES_CONFIG): ResourceDraftState {
  return {
    url: '',
    category: cfg.resource.categories[0]?.key || 'tool',
    pricing: cfg.resource.pricings[0]?.key || 'opensource',
    platform: '',
    version: '',
  }
}

export function resourceDraftFromData(res: ThreadResourceData | null | undefined): ResourceDraftState {
  if (!res) return createDefaultResourceDraft()
  return {
    url: res.url || '',
    category: res.category || 'tool',
    pricing: res.pricing || 'free',
    platform: res.platform || '',
    version: res.version || '',
  }
}

export function createDefaultEventDraft(cfg: ThreadTypesConfig = DEFAULT_THREAD_TYPES_CONFIG): EventDraftState {
  return {
    startsAtLocal: '',
    endsAtLocal: '',
    mode: cfg.event.modes[0]?.key || 'online',
    location: '',
    meetingUrl: '',
    capacity: cfg.event.defaultCapacity > 0 ? String(cfg.event.defaultCapacity) : '',
    rsvpClosesAtLocal: '',
  }
}

export function eventDraftFromData(ev: ThreadEventData | null | undefined): EventDraftState {
  if (!ev) return createDefaultEventDraft()
  return {
    startsAtLocal: isoToLocalPicker(ev.startsAt),
    endsAtLocal: isoToLocalPicker(ev.endsAt),
    mode: ev.mode || 'online',
    location: ev.location || '',
    meetingUrl: ev.meetingUrl || '',
    capacity: ev.capacity > 0 ? String(ev.capacity) : '',
    rsvpClosesAtLocal: isoToLocalPicker(ev.rsvpClosesAt),
  }
}

export function createDefaultDebateDraft(cfg: ThreadTypesConfig = DEFAULT_THREAD_TYPES_CONFIG): DebateDraftState {
  return {
    proLabel: cfg.debate.defaultProLabel || '',
    conLabel: cfg.debate.defaultConLabel || '',
    proSummary: '',
    conSummary: '',
  }
}

export function debateDraftFromData(deb: ThreadDebateData | null | undefined): DebateDraftState {
  if (!deb) return createDefaultDebateDraft()
  return {
    proLabel: deb.proLabel || '',
    conLabel: deb.conLabel || '',
    proSummary: deb.proSummary || '',
    conSummary: deb.conSummary || '',
  }
}

interface ThreadTypeConfigPanelProps {
  kind: ThreadKind
  language: Language
  config?: ThreadTypesConfig
  pollLockedAfterVotes: boolean
  pollDraft: PollDraftState
  onPollChange: (next: PollDraftState) => void
  resourceDraft: ResourceDraftState
  onResourceChange: (next: ResourceDraftState) => void
  eventDraft: EventDraftState
  onEventChange: (next: EventDraftState) => void
  debateDraft: DebateDraftState
  onDebateChange: (next: DebateDraftState) => void
}

export function ThreadTypeConfigPanel({
  kind,
  language,
  config = DEFAULT_THREAD_TYPES_CONFIG,
  pollLockedAfterVotes,
  pollDraft,
  onPollChange,
  resourceDraft,
  onResourceChange,
  eventDraft,
  onEventChange,
  debateDraft,
  onDebateChange,
}: ThreadTypeConfigPanelProps) {
  const w = getThreadWidgetsI18n(language)
  const maxPollOptions = config.poll.maxOptions || 12

  const maxChoiceOptions = useMemo(() => {
    const count = Math.max(2, pollDraft.options.length)
    return Array.from({ length: count - 1 }, (_, idx) => {
      const n = idx + 2
      return { value: String(n), label: String(n) }
    })
  }, [pollDraft.options.length])

  const resourceCategoryOptions = useMemo(
    () =>
      config.resource.categories.map((c) => ({
        value: c.key,
        label: resolveResourceCategoryLabel(c.key, config, language),
      })),
    [config, language],
  )

  const resourcePricingOptions = useMemo(
    () =>
      config.resource.pricings.map((p) => ({
        value: p.key,
        label: resolveResourcePricingMeta(p.key, config, language).label,
      })),
    [config, language],
  )

  const eventModeOptions = useMemo(
    () =>
      config.event.modes.map((m) => ({
        value: m.key,
        label: resolveEventModeLabel(m.key, config, language),
      })),
    [config, language],
  )

  if (kind === 'poll') {
    const updateOption = (index: number, label: string) => {
      const next = pollDraft.options.map((opt, idx) => (idx === index ? { ...opt, label } : opt))
      onPollChange({ ...pollDraft, options: next })
    }
    const moveOption = (index: number, delta: -1 | 1) => {
      const target = index + delta
      if (target < 0 || target >= pollDraft.options.length) return
      const next = [...pollDraft.options]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      onPollChange({ ...pollDraft, options: next })
    }
    const removeOption = (index: number) => {
      if (pollDraft.options.length <= 2) return
      if (pollDraft.options[index]?.locked) return
      const next = pollDraft.options.filter((_, idx) => idx !== index)
      onPollChange({
        ...pollDraft,
        options: next,
        maxChoices: Math.min(pollDraft.maxChoices, next.length),
      })
    }
    const addOption = () => {
      if (pollDraft.options.length >= maxPollOptions) return
      onPollChange({ ...pollDraft, options: [...pollDraft.options, { label: '' }] })
    }

    return (
      <section className="cr-studio-config" aria-label={w.poll.editorTitle}>
        <header className="cr-studio-config-head">
          <PollBarsIcon size={14} />
          <span>{w.poll.editorTitle}</span>
        </header>

        {pollLockedAfterVotes && <div className="cr-w-notice is-warn">{w.poll.editLockedNotice}</div>}

        <div className="cr-studio-config-block">
          <span className="cr-studio-field-label">
            {w.poll.optionsLabel.replace('12', String(maxPollOptions))}
          </span>
          <div className="cr-studio-poll-opts">
            {pollDraft.options.map((opt, idx) => (
              <div key={opt.id || `opt-${idx}`} className="cr-studio-poll-opt-row">
                <span className="cr-studio-poll-idx">{String(idx + 1).padStart(2, '0')}</span>
                <input
                  type="text"
                  className="cr-studio-input"
                  value={opt.label}
                  maxLength={80}
                  readOnly={Boolean(opt.locked)}
                  placeholder={w.poll.optionPlaceholder(idx + 1)}
                  onChange={(e) => updateOption(idx, e.target.value)}
                />
                <button
                  type="button"
                  className="cr-studio-icon-btn"
                  disabled={idx === 0}
                  aria-label={w.poll.moveUp}
                  title={w.poll.moveUp}
                  onClick={() => moveOption(idx, -1)}
                >
                  <ArrowUpIcon size={12} />
                </button>
                <button
                  type="button"
                  className="cr-studio-icon-btn"
                  disabled={idx === pollDraft.options.length - 1}
                  aria-label={w.poll.moveDown}
                  title={w.poll.moveDown}
                  onClick={() => moveOption(idx, 1)}
                >
                  <ArrowDownIcon size={12} />
                </button>
                <button
                  type="button"
                  className="cr-studio-icon-btn is-danger"
                  disabled={pollDraft.options.length <= 2 || Boolean(opt.locked)}
                  aria-label={w.poll.removeOption}
                  title={w.poll.removeOption}
                  onClick={() => removeOption(idx)}
                >
                  <CloseIcon size={12} />
                </button>
              </div>
            ))}
          </div>
          {pollDraft.options.length < maxPollOptions && (
            <button type="button" className="cr-w-btn is-quiet cr-studio-add-opt" onClick={addOption}>
              <PlusIcon size={12} />
              <span>{w.poll.addOption}</span>
            </button>
          )}
        </div>

        <div className="cr-studio-config-grid">
          <div className="cr-studio-field">
            <span className="cr-studio-field-label">{w.poll.modeLabel}</span>
            <div className="cr-studio-seg">
              <button
                type="button"
                className={`cr-studio-seg-btn${!pollDraft.multiSelect ? ' is-active' : ''}`}
                disabled={pollLockedAfterVotes}
                onClick={() => onPollChange({ ...pollDraft, multiSelect: false, maxChoices: 1 })}
              >
                {w.poll.modeSingle}
              </button>
              <button
                type="button"
                className={`cr-studio-seg-btn${pollDraft.multiSelect ? ' is-active' : ''}`}
                disabled={pollLockedAfterVotes}
                onClick={() =>
                  onPollChange({
                    ...pollDraft,
                    multiSelect: true,
                    maxChoices: Math.max(2, Math.min(pollDraft.maxChoices || 2, pollDraft.options.length)),
                  })
                }
              >
                {w.poll.modeMulti}
              </button>
            </div>
          </div>

          {pollDraft.multiSelect && (
            <div className="cr-studio-field">
              <span className="cr-studio-field-label">{w.poll.maxChoicesLabel}</span>
              <SwissSelect
                ariaLabel={w.poll.maxChoicesLabel}
                value={String(Math.max(2, Math.min(pollDraft.maxChoices, pollDraft.options.length)))}
                disabled={pollLockedAfterVotes}
                onChange={(v) => onPollChange({ ...pollDraft, maxChoices: Number(v) || 2 })}
                options={maxChoiceOptions}
              />
            </div>
          )}

          <div className="cr-studio-field">
            <span className="cr-studio-field-label">{w.poll.closesAtLabel}</span>
            <SwissDateTimePicker
              value={pollDraft.closesAtLocal}
              onChange={(closesAtLocal) => onPollChange({ ...pollDraft, closesAtLocal })}
              language={language}
              placeholder={w.poll.closesAtPlaceholder}
              ariaLabel={w.poll.closesAtLabel}
            />
          </div>
        </div>

        <div className="cr-studio-checks">
          <label className="cr-studio-check-item">
            <input
              type="checkbox"
              checked={pollDraft.allowChangeVote}
              onChange={(e) => onPollChange({ ...pollDraft, allowChangeVote: e.target.checked })}
            />
            <span>{w.poll.allowChangeLabel}</span>
          </label>
          <label className="cr-studio-check-item">
            <input
              type="checkbox"
              checked={pollDraft.hideResultsBeforeVote}
              onChange={(e) => onPollChange({ ...pollDraft, hideResultsBeforeVote: e.target.checked })}
            />
            <span>{w.poll.hideResultsLabel}</span>
          </label>
          {config.poll.allowAnonymousOption && (
            <label className="cr-studio-check-item">
              <input
                type="checkbox"
                checked={pollDraft.anonymous}
                disabled={pollLockedAfterVotes}
                onChange={(e) => onPollChange({ ...pollDraft, anonymous: e.target.checked })}
              />
              <span>{w.poll.anonymousLabel}</span>
            </label>
          )}
        </div>
      </section>
    )
  }

  if (kind === 'resource') {
    const togglePlatformPreset = (preset: string) => {
      const parts = resourceDraft.platform
        .split(/\s*\/\s*/)
        .map((s) => s.trim())
        .filter(Boolean)
      const existsIdx = parts.findIndex((p) => p.toLowerCase() === preset.toLowerCase())
      const next =
        existsIdx >= 0 ? parts.filter((_, i) => i !== existsIdx) : [...parts, preset]
      onResourceChange({ ...resourceDraft, platform: next.join(' / ').slice(0, 60) })
    }

    const activePlatformSet = new Set(
      resourceDraft.platform
        .split(/\s*\/\s*/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    )

    return (
      <section className="cr-studio-config" aria-label={w.resource.editorTitle}>
        <header className="cr-studio-config-head">
          <ResourceBoxIcon size={14} />
          <span>{w.resource.editorTitle}</span>
        </header>

        <div className="cr-studio-field">
          <label htmlFor="cr-res-url" className="cr-studio-field-label">
            {w.resource.urlLabel}
          </label>
          <input
            id="cr-res-url"
            type="url"
            className="cr-studio-input"
            value={resourceDraft.url}
            maxLength={500}
            placeholder={w.resource.urlPlaceholder}
            onChange={(e) => onResourceChange({ ...resourceDraft, url: e.target.value })}
          />
        </div>

        <div className="cr-studio-config-grid">
          <div className="cr-studio-field">
            <span className="cr-studio-field-label">{w.resource.categoryLabel}</span>
            <SwissSelect
              ariaLabel={w.resource.categoryLabel}
              value={resourceDraft.category}
              onChange={(v) => onResourceChange({ ...resourceDraft, category: v as ResourceCategory })}
              options={resourceCategoryOptions}
            />
          </div>

          <div className="cr-studio-field">
            <span className="cr-studio-field-label">{w.resource.pricingLabel}</span>
            <SwissSelect
              ariaLabel={w.resource.pricingLabel}
              value={resourceDraft.pricing}
              onChange={(v) => onResourceChange({ ...resourceDraft, pricing: v as ResourcePricing })}
              options={resourcePricingOptions}
            />
          </div>

          {config.resource.showPlatform && (
            <div className="cr-studio-field">
              <label htmlFor="cr-res-platform" className="cr-studio-field-label">
                {w.resource.platformLabel}
              </label>
              <input
                id="cr-res-platform"
                type="text"
                className="cr-studio-input"
                value={resourceDraft.platform}
                maxLength={60}
                placeholder={w.resource.platformPlaceholder}
                onChange={(e) => onResourceChange({ ...resourceDraft, platform: e.target.value })}
              />
              {config.resource.platformPresets.length > 0 && (
                <div className="cr-studio-presets">
                  {config.resource.platformPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`cr-studio-preset-chip${
                        activePlatformSet.has(preset.toLowerCase()) ? ' is-active' : ''
                      }`}
                      onClick={() => togglePlatformPreset(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {config.resource.showVersion && (
            <div className="cr-studio-field">
              <label htmlFor="cr-res-version" className="cr-studio-field-label">
                {w.resource.versionLabel}
              </label>
              <input
                id="cr-res-version"
                type="text"
                className="cr-studio-input"
                value={resourceDraft.version}
                maxLength={32}
                placeholder={w.resource.versionPlaceholder}
                onChange={(e) => onResourceChange({ ...resourceDraft, version: e.target.value })}
              />
            </div>
          )}
        </div>
      </section>
    )
  }

  if (kind === 'event') {
    return (
      <section className="cr-studio-config" aria-label={w.event.editorTitle}>
        <header className="cr-studio-config-head">
          <CalendarIcon size={14} />
          <span>{w.event.editorTitle}</span>
        </header>

        <div className="cr-studio-config-grid">
          <div className="cr-studio-field">
            <span className="cr-studio-field-label">{w.event.startsAtLabel}</span>
            <SwissDateTimePicker
              value={eventDraft.startsAtLocal}
              onChange={(startsAtLocal) => onEventChange({ ...eventDraft, startsAtLocal })}
              language={language}
              placeholder={w.event.datePlaceholder}
              ariaLabel={w.event.startsAtLabel}
            />
          </div>

          <div className="cr-studio-field">
            <span className="cr-studio-field-label">{w.event.endsAtLabel}</span>
            <SwissDateTimePicker
              value={eventDraft.endsAtLocal}
              onChange={(endsAtLocal) => onEventChange({ ...eventDraft, endsAtLocal })}
              language={language}
              placeholder={w.event.datePlaceholder}
              ariaLabel={w.event.endsAtLabel}
            />
          </div>

          <div className="cr-studio-field">
            <span className="cr-studio-field-label">{w.event.modeLabel}</span>
            <SwissSelect
              ariaLabel={w.event.modeLabel}
              value={eventDraft.mode}
              onChange={(v) => onEventChange({ ...eventDraft, mode: v as EventMode })}
              options={eventModeOptions}
            />
          </div>

          <div className="cr-studio-field">
            <label htmlFor="cr-ev-cap" className="cr-studio-field-label">
              {w.event.capacityLabel}
            </label>
            <input
              id="cr-ev-cap"
              type="number"
              min={0}
              max={config.event.maxCapacity}
              className="cr-studio-input"
              value={eventDraft.capacity}
              placeholder={w.event.capacityPlaceholder}
              onChange={(e) => onEventChange({ ...eventDraft, capacity: e.target.value })}
            />
          </div>

          <div className="cr-studio-field">
            <label htmlFor="cr-ev-loc" className="cr-studio-field-label">
              {w.event.locationLabel}
            </label>
            <input
              id="cr-ev-loc"
              type="text"
              className="cr-studio-input"
              value={eventDraft.location}
              maxLength={140}
              placeholder={w.event.locationPlaceholder}
              onChange={(e) => onEventChange({ ...eventDraft, location: e.target.value })}
            />
          </div>

          <div className="cr-studio-field">
            <span className="cr-studio-field-label">{w.event.rsvpClosesAtLabel}</span>
            <SwissDateTimePicker
              value={eventDraft.rsvpClosesAtLocal}
              onChange={(rsvpClosesAtLocal) => onEventChange({ ...eventDraft, rsvpClosesAtLocal })}
              language={language}
              placeholder={w.event.datePlaceholder}
              ariaLabel={w.event.rsvpClosesAtLabel}
            />
          </div>
        </div>

        {config.event.showMeetingUrl && (
          <div className="cr-studio-field">
            <label htmlFor="cr-ev-url" className="cr-studio-field-label">
              {w.event.meetingUrlLabel}
            </label>
            <input
              id="cr-ev-url"
              type="url"
              className="cr-studio-input"
              value={eventDraft.meetingUrl}
              maxLength={500}
              placeholder={w.event.meetingUrlPlaceholder}
              onChange={(e) => onEventChange({ ...eventDraft, meetingUrl: e.target.value })}
            />
          </div>
        )}
      </section>
    )
  }

  if (kind === 'debate') {
    return (
      <section className="cr-studio-config" aria-label={w.debate.editorTitle}>
        <header className="cr-studio-config-head">
          <DebateScaleIcon size={14} />
          <span>{w.debate.editorTitle}</span>
        </header>

        <div className="cr-studio-config-grid is-debate">
          <div className="cr-studio-debate-col is-pro">
            <div className="cr-studio-field">
              <label htmlFor="cr-deb-pro" className="cr-studio-field-label">
                {w.debate.proLabelField}
              </label>
              <input
                id="cr-deb-pro"
                type="text"
                className="cr-studio-input"
                value={debateDraft.proLabel}
                maxLength={48}
                placeholder={w.debate.proLabelPlaceholder}
                onChange={(e) => onDebateChange({ ...debateDraft, proLabel: e.target.value })}
              />
            </div>
            {config.debate.showSummaries && (
              <div className="cr-studio-field">
                <label htmlFor="cr-deb-pro-sum" className="cr-studio-field-label">
                  {w.debate.proSummaryField}
                </label>
                <textarea
                  id="cr-deb-pro-sum"
                  rows={2}
                  className="cr-studio-textarea"
                  value={debateDraft.proSummary}
                  maxLength={160}
                  placeholder={w.debate.proSummaryPlaceholder}
                  onChange={(e) => onDebateChange({ ...debateDraft, proSummary: e.target.value })}
                />
              </div>
            )}
          </div>

          <div className="cr-studio-debate-col is-con">
            <div className="cr-studio-field">
              <label htmlFor="cr-deb-con" className="cr-studio-field-label">
                {w.debate.conLabelField}
              </label>
              <input
                id="cr-deb-con"
                type="text"
                className="cr-studio-input"
                value={debateDraft.conLabel}
                maxLength={48}
                placeholder={w.debate.conLabelPlaceholder}
                onChange={(e) => onDebateChange({ ...debateDraft, conLabel: e.target.value })}
              />
            </div>
            {config.debate.showSummaries && (
              <div className="cr-studio-field">
                <label htmlFor="cr-deb-con-sum" className="cr-studio-field-label">
                  {w.debate.conSummaryField}
                </label>
                <textarea
                  id="cr-deb-con-sum"
                  rows={2}
                  className="cr-studio-textarea"
                  value={debateDraft.conSummary}
                  maxLength={160}
                  placeholder={w.debate.conSummaryPlaceholder}
                  onChange={(e) => onDebateChange({ ...debateDraft, conSummary: e.target.value })}
                />
              </div>
            )}
          </div>
        </div>
      </section>
    )
  }

  return null
}
