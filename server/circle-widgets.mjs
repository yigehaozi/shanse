import { randomUUID } from 'node:crypto';
import { STAFF_ROLES } from './auth.mjs';
import { ApiError, UUID_RE, fields, invalid, isoDateOptional, safeUrl, text } from './http-utils.mjs';
import { classifyUidVanity } from './uid.mjs';

export const THREAD_KINDS = new Set([
  'discussion',
  'question',
  'showcase',
  'announcement',
  'poll',
  'resource',
  'event',
  'debate',
]);

export const RESOURCE_CATEGORIES = new Set(['opensource', 'tool', 'design', 'docs', 'book', 'other']);
export const RESOURCE_PRICINGS = new Set(['free', 'opensource', 'freemium', 'paid', 'limited_free']);
export const EVENT_MODES = new Set(['online', 'offline', 'hybrid']);
export const EVENT_RSVP_STATUSES = new Set(['going', 'interested']);
export const DEBATE_SIDES = new Set(['pro', 'con', 'neutral']);

const OPTION_KEY_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const PRICING_TONES = new Set(['neutral', 'ok', 'accent', 'warn']);

export const DEFAULT_THREAD_TYPES_CONFIG = {
  enabledKinds: ['discussion', 'question', 'showcase', 'poll', 'resource', 'event', 'debate', 'announcement'],
  poll: {
    maxOptions: 12,
    defaultAllowChangeVote: true,
    defaultHideResultsBeforeVote: false,
    defaultAnonymous: false,
    allowAnonymousOption: true,
  },
  resource: {
    categories: [
      { key: 'opensource', labelZh: '开源项目', labelEn: 'Open Source' },
      { key: 'tool', labelZh: '效率工具', labelEn: 'Tool' },
      { key: 'design', labelZh: '设计素材', labelEn: 'Design' },
      { key: 'docs', labelZh: '文档教程', labelEn: 'Docs / Guide' },
      { key: 'book', labelZh: '书单读物', labelEn: 'Book / Reading' },
      { key: 'other', labelZh: '其他资源', labelEn: 'Other' },
    ],
    pricings: [
      { key: 'opensource', labelZh: '开源免费', labelEn: 'Open Source', tone: 'ok' },
      { key: 'free', labelZh: '免费', labelEn: 'Free', tone: 'ok' },
      { key: 'freemium', labelZh: '基础免费', labelEn: 'Freemium', tone: 'neutral' },
      { key: 'limited_free', labelZh: '限时免费', labelEn: 'Limited Free', tone: 'accent' },
      { key: 'paid', labelZh: '付费', labelEn: 'Paid', tone: 'neutral' },
    ],
    platformPresets: ['Web', 'macOS', 'Windows', 'iOS', 'Android', 'Linux', 'CLI', '跨平台'],
    showPlatform: true,
    showVersion: true,
  },
  event: {
    modes: [
      { key: 'online', labelZh: '线上活动', labelEn: 'Online', requireLocation: false },
      { key: 'offline', labelZh: '线下活动', labelEn: 'In-Person', requireLocation: true },
      { key: 'hybrid', labelZh: '线上 + 线下', labelEn: 'Hybrid', requireLocation: true },
    ],
    maxCapacity: 5000,
    defaultCapacity: 0,
    showMeetingUrl: true,
  },
  debate: {
    defaultProLabel: '',
    defaultConLabel: '',
    allowNeutral: true,
    showSummaries: true,
  },
};

function sanitizeKeyedItems(rawList, fallbackList, { maxItems, strict, extraNormalize }) {
  if (!Array.isArray(rawList)) {
    if (strict && rawList !== undefined) invalid('invalid_thread_types_config');
    return fallbackList.map((item) => ({ ...item }));
  }
  const out = [];
  const seen = new Set();
  for (const item of rawList) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      if (strict) invalid('invalid_thread_types_config');
      continue;
    }
    const key = String(item.key || '').trim().toLowerCase();
    const labelZh = String(item.labelZh || '').trim().slice(0, 32);
    const labelEn = String(item.labelEn || '').trim().slice(0, 40) || labelZh;
    if (!OPTION_KEY_RE.test(key) || !labelZh) {
      if (strict) invalid('invalid_thread_types_option');
      continue;
    }
    if (seen.has(key)) {
      if (strict) invalid('duplicate_thread_types_option_key');
      continue;
    }
    seen.add(key);
    out.push({
      key,
      labelZh,
      labelEn,
      ...(extraNormalize ? extraNormalize(item) : {}),
    });
    if (out.length >= maxItems) break;
  }
  if (out.length === 0) {
    if (strict) invalid('thread_types_options_empty');
    return fallbackList.map((item) => ({ ...item }));
  }
  return out;
}

export function normalizeThreadTypesConfig(raw, { strict = false } = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const def = DEFAULT_THREAD_TYPES_CONFIG;

  // 1. enabledKinds ('discussion' is always kept so circles always have a fallback type)
  let enabledKinds;
  if (Array.isArray(src.enabledKinds)) {
    const picked = new Set(['discussion']);
    for (const k of src.enabledKinds) {
      if (typeof k === 'string' && THREAD_KINDS.has(k)) picked.add(k);
      else if (strict) invalid('invalid_enabled_kinds');
    }
    enabledKinds = def.enabledKinds.filter((k) => picked.has(k));
  } else {
    if (strict && src.enabledKinds !== undefined) invalid('invalid_enabled_kinds');
    enabledKinds = [...def.enabledKinds];
  }

  // 2. poll
  const rawPoll = src.poll && typeof src.poll === 'object' ? src.poll : {};
  const rawMaxOpts = rawPoll.maxOptions !== undefined ? Number(rawPoll.maxOptions) : def.poll.maxOptions;
  if (strict && (!Number.isInteger(rawMaxOpts) || rawMaxOpts < 2 || rawMaxOpts > 20)) {
    invalid('invalid_poll_max_options');
  }
  const maxOptions = Number.isInteger(rawMaxOpts) && rawMaxOpts >= 2 && rawMaxOpts <= 20 ? rawMaxOpts : def.poll.maxOptions;
  const allowAnonymousOption =
    rawPoll.allowAnonymousOption !== undefined ? Boolean(rawPoll.allowAnonymousOption) : def.poll.allowAnonymousOption;
  const poll = {
    maxOptions,
    defaultAllowChangeVote:
      rawPoll.defaultAllowChangeVote !== undefined
        ? Boolean(rawPoll.defaultAllowChangeVote)
        : def.poll.defaultAllowChangeVote,
    defaultHideResultsBeforeVote:
      rawPoll.defaultHideResultsBeforeVote !== undefined
        ? Boolean(rawPoll.defaultHideResultsBeforeVote)
        : def.poll.defaultHideResultsBeforeVote,
    defaultAnonymous: allowAnonymousOption
      ? rawPoll.defaultAnonymous !== undefined
        ? Boolean(rawPoll.defaultAnonymous)
        : def.poll.defaultAnonymous
      : false,
    allowAnonymousOption,
  };

  // 3. resource
  const rawRes = src.resource && typeof src.resource === 'object' ? src.resource : {};
  const categories = sanitizeKeyedItems(rawRes.categories, def.resource.categories, {
    maxItems: 24,
    strict,
  });
  const pricings = sanitizeKeyedItems(rawRes.pricings, def.resource.pricings, {
    maxItems: 16,
    strict,
    extraNormalize: (item) => ({
      tone: PRICING_TONES.has(item.tone) ? item.tone : 'neutral',
    }),
  });
  let platformPresets;
  if (Array.isArray(rawRes.platformPresets)) {
    const seen = new Set();
    platformPresets = [];
    for (const p of rawRes.platformPresets) {
      const clean = String(p || '').trim().slice(0, 24);
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      platformPresets.push(clean);
      if (platformPresets.length >= 20) break;
    }
  } else {
    platformPresets = [...def.resource.platformPresets];
  }
  const resource = {
    categories,
    pricings,
    platformPresets,
    showPlatform: rawRes.showPlatform !== undefined ? Boolean(rawRes.showPlatform) : def.resource.showPlatform,
    showVersion: rawRes.showVersion !== undefined ? Boolean(rawRes.showVersion) : def.resource.showVersion,
  };

  // 4. event
  const rawEv = src.event && typeof src.event === 'object' ? src.event : {};
  const modes = sanitizeKeyedItems(rawEv.modes, def.event.modes, {
    maxItems: 12,
    strict,
    extraNormalize: (item) => ({
      requireLocation: Boolean(item.requireLocation),
    }),
  });
  const rawMaxCap = rawEv.maxCapacity !== undefined ? Number(rawEv.maxCapacity) : def.event.maxCapacity;
  if (strict && (!Number.isInteger(rawMaxCap) || rawMaxCap < 10 || rawMaxCap > 50000)) {
    invalid('invalid_event_max_capacity');
  }
  const maxCapacity =
    Number.isInteger(rawMaxCap) && rawMaxCap >= 10 && rawMaxCap <= 50000 ? rawMaxCap : def.event.maxCapacity;
  const rawDefCap = rawEv.defaultCapacity !== undefined ? Number(rawEv.defaultCapacity) : def.event.defaultCapacity;
  if (strict && (!Number.isInteger(rawDefCap) || rawDefCap < 0 || rawDefCap > maxCapacity)) {
    invalid('invalid_event_default_capacity');
  }
  const defaultCapacity =
    Number.isInteger(rawDefCap) && rawDefCap >= 0 && rawDefCap <= maxCapacity ? rawDefCap : def.event.defaultCapacity;
  const event = {
    modes,
    maxCapacity,
    defaultCapacity,
    showMeetingUrl: rawEv.showMeetingUrl !== undefined ? Boolean(rawEv.showMeetingUrl) : def.event.showMeetingUrl,
  };

  // 5. debate
  const rawDeb = src.debate && typeof src.debate === 'object' ? src.debate : {};
  const debate = {
    defaultProLabel:
      typeof rawDeb.defaultProLabel === 'string'
        ? rawDeb.defaultProLabel.trim().slice(0, 48)
        : def.debate.defaultProLabel,
    defaultConLabel:
      typeof rawDeb.defaultConLabel === 'string'
        ? rawDeb.defaultConLabel.trim().slice(0, 48)
        : def.debate.defaultConLabel,
    allowNeutral: rawDeb.allowNeutral !== undefined ? Boolean(rawDeb.allowNeutral) : def.debate.allowNeutral,
    showSummaries: rawDeb.showSummaries !== undefined ? Boolean(rawDeb.showSummaries) : def.debate.showSummaries,
  };

  return {
    enabledKinds,
    poll,
    resource,
    event,
    debate,
  };
}

export function parseMetaJson(raw) {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function extractHost(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function formatBriefMember(db, row) {
  const username = row.username || '';
  const role = row.role || 'member';
  const rawUid = row.uid ?? null;
  const uidMeta =
    db && rawUid != null
      ? classifyUidVanity(db, rawUid)
      : { uid: rawUid != null ? Number(rawUid) : null, isVanityUid: false, uidLabel: '' };
  const kind = STAFF_ROLES.includes(role) ? 'staff' : 'member';
  return {
    id: row.id || row.user_id || null,
    uid: uidMeta.uid,
    isVanityUid: uidMeta.isVanityUid,
    uidLabel: uidMeta.uidLabel,
    username,
    displayName: row.display_name || username || 'Member',
    avatarUrl: row.avatar_url || '',
    avatarFrame: row.avatar_frame || '',
    role,
    kind,
    profileUrl: kind === 'staff' ? `/authors/${encodeURIComponent(username)}` : `/u/${encodeURIComponent(username)}`,
  };
}

/**
 * Validate and normalize structured config payload according to thread kind and live admin settings.
 * Returns { meta, pollOptions, filterTexts }.
 */
export function normalizeThreadPayloadByKind(kind, body, threadTypesCfg = DEFAULT_THREAD_TYPES_CONFIG) {
  const cfg = normalizeThreadTypesConfig(threadTypesCfg);

  if (kind === 'poll') {
    const raw = body?.poll;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      invalid('poll_config_required');
    }
    fields(
      raw,
      ['options', 'multiSelect', 'maxChoices', 'closesAt', 'allowChangeVote', 'hideResultsBeforeVote', 'anonymous'],
      ['options'],
    );
    const maxAllowedOpts = cfg.poll.maxOptions;
    if (!Array.isArray(raw.options) || raw.options.length < 2 || raw.options.length > maxAllowedOpts) {
      throw new ApiError(400, 'poll_invalid_options_count', { maxOptions: maxAllowedOpts });
    }

    const pollOptions = [];
    const seenLabels = new Set();
    for (const item of raw.options) {
      let id = null;
      let rawLabel = '';
      if (typeof item === 'string') {
        rawLabel = item;
      } else if (item && typeof item === 'object' && !Array.isArray(item)) {
        rawLabel = item.label;
        if (item.id !== undefined && item.id !== null && item.id !== '') {
          if (typeof item.id !== 'string' || !UUID_RE.test(item.id.trim())) {
            invalid('poll_invalid_option_id');
          }
          id = item.id.trim();
        }
      } else {
        invalid('poll_invalid_option');
      }
      const label = text(rawLabel, 80, { min: 1 });
      const dedupeKey = label.toLowerCase();
      if (seenLabels.has(dedupeKey)) {
        throw new ApiError(400, 'poll_duplicate_options');
      }
      seenLabels.add(dedupeKey);
      pollOptions.push({ id, label });
    }

    const multiSelect = Boolean(raw.multiSelect);
    let maxChoices = 1;
    if (multiSelect) {
      if (raw.maxChoices === undefined || raw.maxChoices === null || raw.maxChoices === '') {
        maxChoices = pollOptions.length;
      } else {
        const parsed = Number(raw.maxChoices);
        if (!Number.isInteger(parsed) || parsed < 2 || parsed > pollOptions.length) {
          throw new ApiError(400, 'poll_invalid_max_choices');
        }
        maxChoices = parsed;
      }
    }

    const closesAt = isoDateOptional(raw.closesAt);
    const allowChangeVote =
      raw.allowChangeVote === undefined ? cfg.poll.defaultAllowChangeVote : Boolean(raw.allowChangeVote);
    const hideResultsBeforeVote =
      raw.hideResultsBeforeVote === undefined
        ? cfg.poll.defaultHideResultsBeforeVote
        : Boolean(raw.hideResultsBeforeVote);
    const requestedAnonymous = raw.anonymous === undefined ? cfg.poll.defaultAnonymous : Boolean(raw.anonymous);
    if (requestedAnonymous && !cfg.poll.allowAnonymousOption) {
      throw new ApiError(403, 'poll_anonymous_disabled');
    }
    const anonymous = requestedAnonymous;

    return {
      meta: {
        poll: {
          multiSelect,
          maxChoices,
          closesAt,
          closedAt: null,
          closedBy: null,
          allowChangeVote,
          hideResultsBeforeVote,
          anonymous,
        },
      },
      pollOptions,
      filterTexts: pollOptions.map((o) => o.label),
    };
  }

  if (kind === 'resource') {
    const raw = body?.resource;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      invalid('resource_config_required');
    }
    fields(raw, ['url', 'category', 'pricing', 'platform', 'version'], ['url']);
    const url = safeUrl(raw.url, { allowRelative: false, max: 500 });
    if (!url) invalid('resource_url_required');
    const host = extractHost(url);
    const allowedCats = new Set(cfg.resource.categories.map((c) => c.key));
    const defaultCat = cfg.resource.categories[0]?.key || 'tool';
    const category = raw.category ? String(raw.category).trim().toLowerCase() : defaultCat;
    if (!allowedCats.has(category)) invalid('resource_invalid_category');
    const allowedPricings = new Set(cfg.resource.pricings.map((p) => p.key));
    const defaultPricing = cfg.resource.pricings[0]?.key || 'free';
    const pricing = raw.pricing ? String(raw.pricing).trim().toLowerCase() : defaultPricing;
    if (!allowedPricings.has(pricing)) invalid('resource_invalid_pricing');
    const platform =
      cfg.resource.showPlatform && raw.platform !== undefined ? text(raw.platform, 60, { allowEmpty: true }) : '';
    const version =
      cfg.resource.showVersion && raw.version !== undefined ? text(raw.version, 32, { allowEmpty: true }) : '';

    return {
      meta: {
        resource: {
          url,
          host,
          category,
          pricing,
          platform,
          version,
        },
      },
      pollOptions: null,
      filterTexts: [platform, version].filter(Boolean),
    };
  }

  if (kind === 'event') {
    const raw = body?.event;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      invalid('event_config_required');
    }
    fields(raw, ['startsAt', 'endsAt', 'mode', 'location', 'meetingUrl', 'capacity', 'rsvpClosesAt'], ['startsAt']);
    const startsAt = isoDateOptional(raw.startsAt);
    if (!startsAt) invalid('event_starts_at_required');
    const endsAt = isoDateOptional(raw.endsAt);
    if (endsAt && endsAt <= startsAt) {
      throw new ApiError(400, 'event_ends_before_start');
    }
    const rsvpClosesAt = isoDateOptional(raw.rsvpClosesAt);
    const modeMap = new Map(cfg.event.modes.map((m) => [m.key, m]));
    const defaultMode = cfg.event.modes[0]?.key || 'online';
    const mode = raw.mode ? String(raw.mode).trim().toLowerCase() : defaultMode;
    const modeSpec = modeMap.get(mode);
    if (!modeSpec) invalid('event_invalid_mode');
    const location = raw.location !== undefined ? text(raw.location, 140, { allowEmpty: true }) : '';
    if (modeSpec.requireLocation && !location) {
      throw new ApiError(400, 'event_location_required');
    }
    const meetingUrl =
      cfg.event.showMeetingUrl &&
      raw.meetingUrl !== undefined &&
      raw.meetingUrl !== null &&
      raw.meetingUrl !== ''
        ? safeUrl(raw.meetingUrl, { allowRelative: false, max: 500 })
        : '';

    let capacity = cfg.event.defaultCapacity || 0;
    if (raw.capacity !== undefined && raw.capacity !== null && raw.capacity !== '') {
      const parsed = Number(raw.capacity);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > cfg.event.maxCapacity) {
        throw new ApiError(400, 'event_invalid_capacity', { maxCapacity: cfg.event.maxCapacity });
      }
      capacity = parsed;
    }

    return {
      meta: {
        event: {
          startsAt,
          endsAt,
          mode,
          location,
          meetingUrl,
          capacity,
          rsvpClosesAt,
        },
      },
      pollOptions: null,
      filterTexts: [location].filter(Boolean),
    };
  }

  if (kind === 'debate') {
    const raw = body?.debate;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      invalid('debate_config_required');
    }
    fields(raw, ['proLabel', 'conLabel', 'proSummary', 'conSummary'], ['proLabel', 'conLabel']);
    const proLabel = text(raw.proLabel, 48, { min: 2 });
    const conLabel = text(raw.conLabel, 48, { min: 2 });
    const proSummary =
      cfg.debate.showSummaries && raw.proSummary !== undefined ? text(raw.proSummary, 160, { allowEmpty: true }) : '';
    const conSummary =
      cfg.debate.showSummaries && raw.conSummary !== undefined ? text(raw.conSummary, 160, { allowEmpty: true }) : '';

    return {
      meta: {
        debate: {
          proLabel,
          conLabel,
          proSummary,
          conSummary,
        },
      },
      pollOptions: null,
      filterTexts: [proLabel, conLabel, proSummary, conSummary].filter(Boolean),
    };
  }

  return { meta: {}, pollOptions: null, filterTexts: [] };
}

/**
 * Validate and prepare widget updates on PATCH /api/threads/:id.
 * Protects polls that already received votes from structural tampering.
 */
export function prepareThreadWidgetUpdate(db, threadRow, nextKind, body, threadTypesCfg = DEFAULT_THREAD_TYPES_CONFIG) {
  const existingMeta = parseMetaJson(threadRow.meta_json);
  const kindChanged = nextKind !== threadRow.kind;

  // Guard changing kind away from poll with votes
  if (threadRow.kind === 'poll' && kindChanged) {
    const voters = db
      .prepare('SELECT COUNT(DISTINCT user_id) AS c FROM circle_poll_votes WHERE thread_id = ?')
      .get(threadRow.id).c;
    if (voters > 0) {
      throw new ApiError(409, 'poll_locked_after_votes');
    }
  }

  const hasWidgetInput =
    (nextKind === 'poll' && body.poll !== undefined) ||
    (nextKind === 'resource' && body.resource !== undefined) ||
    (nextKind === 'event' && body.event !== undefined) ||
    (nextKind === 'debate' && body.debate !== undefined);

  if (!kindChanged && !hasWidgetInput) {
    return {
      meta: existingMeta,
      pollOptions: null,
      syncPoll: false,
      cleanupKinds: [],
      filterTexts: [],
    };
  }

  const cleanupKinds = [];
  if (kindChanged) {
    if (threadRow.kind === 'poll') cleanupKinds.push('poll');
    if (threadRow.kind === 'event') cleanupKinds.push('event');
    if (threadRow.kind === 'debate') cleanupKinds.push('debate');
  }

  if (!['poll', 'resource', 'event', 'debate'].includes(nextKind)) {
    return {
      meta: {},
      pollOptions: null,
      syncPoll: false,
      cleanupKinds,
      filterTexts: [],
    };
  }

  const normalized = normalizeThreadPayloadByKind(nextKind, body, threadTypesCfg);

  if (nextKind === 'poll') {
    const existingPoll = existingMeta.poll || {};
    if (!kindChanged) {
      normalized.meta.poll.closedAt = existingPoll.closedAt || null;
      normalized.meta.poll.closedBy = existingPoll.closedBy || null;

      const existingOptions = db
        .prepare(
          `SELECT o.id, o.label, COUNT(v.user_id) AS votes
           FROM circle_poll_options o
           LEFT JOIN circle_poll_votes v ON v.option_id = o.id
           WHERE o.thread_id = ?
           GROUP BY o.id
           ORDER BY o.sort_order ASC`,
        )
        .all(threadRow.id);
      const totalVotes = existingOptions.reduce((acc, o) => acc + Number(o.votes || 0), 0);

      // Attach existing IDs when incoming option matches by id or exact label
      const existingById = new Map(existingOptions.map((o) => [o.id, o]));
      const existingByLabel = new Map(existingOptions.map((o) => [o.label.toLowerCase(), o]));
      const usedExistingIds = new Set();

      const resolvedOptions = normalized.pollOptions.map((opt) => {
        if (opt.id && existingById.has(opt.id) && !usedExistingIds.has(opt.id)) {
          usedExistingIds.add(opt.id);
          return { id: opt.id, label: opt.label };
        }
        const byLabel = existingByLabel.get(opt.label.toLowerCase());
        if (byLabel && !usedExistingIds.has(byLabel.id)) {
          usedExistingIds.add(byLabel.id);
          return { id: byLabel.id, label: opt.label };
        }
        return { id: null, label: opt.label };
      });

      if (totalVotes > 0) {
        if (
          Boolean(existingPoll.multiSelect) !== normalized.meta.poll.multiSelect ||
          Number(existingPoll.maxChoices || 1) !== normalized.meta.poll.maxChoices ||
          Boolean(existingPoll.anonymous) !== normalized.meta.poll.anonymous
        ) {
          throw new ApiError(409, 'poll_structure_locked');
        }
        for (const ex of existingOptions) {
          if (Number(ex.votes || 0) > 0) {
            const matched = resolvedOptions.find((o) => o.id === ex.id);
            if (!matched || matched.label !== ex.label) {
              throw new ApiError(409, 'poll_option_locked_after_votes');
            }
          }
        }
      }

      return {
        meta: normalized.meta,
        pollOptions: resolvedOptions,
        syncPoll: true,
        cleanupKinds,
        filterTexts: normalized.filterTexts,
      };
    }

    return {
      meta: normalized.meta,
      pollOptions: normalized.pollOptions,
      syncPoll: true,
      cleanupKinds,
      filterTexts: normalized.filterTexts,
    };
  }

  if (nextKind === 'event' && !kindChanged && normalized.meta.event.capacity > 0) {
    const goingCount = db
      .prepare("SELECT COUNT(*) AS c FROM circle_event_rsvps WHERE thread_id = ? AND status = 'going'")
      .get(threadRow.id).c;
    if (normalized.meta.event.capacity < goingCount) {
      throw new ApiError(400, 'event_capacity_below_going', { goingCount });
    }
  }

  return {
    meta: normalized.meta,
    pollOptions: null,
    syncPoll: false,
    cleanupKinds,
    filterTexts: normalized.filterTexts,
  };
}

/**
 * Sync poll options inside an active transaction, preserving IDs of kept options.
 */
export function syncPollOptions(db, threadId, pollOptions, nowIso) {
  const existing = db.prepare('SELECT id FROM circle_poll_options WHERE thread_id = ?').all(threadId);
  const existingIds = new Set(existing.map((r) => r.id));
  const keepIds = new Set();

  const updateStmt = db.prepare(
    'UPDATE circle_poll_options SET label = ?, sort_order = ? WHERE id = ? AND thread_id = ?',
  );
  const insertStmt = db.prepare(
    'INSERT INTO circle_poll_options (id, thread_id, label, sort_order, created_at) VALUES (?, ?, ?, ?, ?)',
  );

  pollOptions.forEach((opt, idx) => {
    if (opt.id && existingIds.has(opt.id)) {
      keepIds.add(opt.id);
      updateStmt.run(opt.label, idx, opt.id, threadId);
    } else {
      const id = randomUUID();
      keepIds.add(id);
      insertStmt.run(id, threadId, opt.label, idx, nowIso);
    }
  });

  const delStmt = db.prepare('DELETE FROM circle_poll_options WHERE id = ? AND thread_id = ?');
  for (const oldId of existingIds) {
    if (!keepIds.has(oldId)) {
      delStmt.run(oldId, threadId);
    }
  }
}

export function cleanupThreadWidgetTables(db, threadId, cleanupKinds) {
  for (const k of cleanupKinds) {
    if (k === 'poll') {
      db.prepare('DELETE FROM circle_poll_votes WHERE thread_id = ?').run(threadId);
      db.prepare('DELETE FROM circle_poll_options WHERE thread_id = ?').run(threadId);
    } else if (k === 'event') {
      db.prepare('DELETE FROM circle_event_rsvps WHERE thread_id = ?').run(threadId);
    } else if (k === 'debate') {
      db.prepare('DELETE FROM circle_debate_stances WHERE thread_id = ?').run(threadId);
    }
  }
}

/**
 * Batch load lightweight widget summaries for feed lists (zero N+1).
 */
export function getThreadWidgetSummaries(db, threadRows, viewerId = null) {
  const map = new Map();
  if (!threadRows || threadRows.length === 0) return map;

  const nowIso = new Date().toISOString();
  const pollRows = [];
  const eventRows = [];
  const debateRows = [];

  for (const row of threadRows) {
    if (row.kind === 'resource') {
      const res = parseMetaJson(row.meta_json).resource;
      if (res && res.url) {
        map.set(row.id, {
          kind: 'resource',
          url: res.url,
          host: res.host || extractHost(res.url),
          category: res.category || 'tool',
          pricing: res.pricing || 'free',
          platform: res.platform || '',
          version: res.version || '',
        });
      }
    } else if (row.kind === 'poll') {
      pollRows.push(row);
    } else if (row.kind === 'event') {
      eventRows.push(row);
    } else if (row.kind === 'debate') {
      debateRows.push(row);
    }
  }

  // 1. Poll summaries
  if (pollRows.length > 0) {
    const ids = pollRows.map((r) => r.id);
    const ph = ids.map(() => '?').join(',');
    const optCounts = new Map(
      db
        .prepare(`SELECT thread_id, COUNT(*) AS c FROM circle_poll_options WHERE thread_id IN (${ph}) GROUP BY thread_id`)
        .all(...ids)
        .map((r) => [r.thread_id, Number(r.c || 0)]),
    );
    const voterCounts = new Map(
      db
        .prepare(
          `SELECT thread_id, COUNT(DISTINCT user_id) AS c FROM circle_poll_votes WHERE thread_id IN (${ph}) GROUP BY thread_id`,
        )
        .all(...ids)
        .map((r) => [r.thread_id, Number(r.c || 0)]),
    );
    const votedSet = new Set();
    if (viewerId) {
      const votedRows = db
        .prepare(`SELECT DISTINCT thread_id FROM circle_poll_votes WHERE user_id = ? AND thread_id IN (${ph})`)
        .all(viewerId, ...ids);
      for (const r of votedRows) votedSet.add(r.thread_id);
    }

    for (const row of pollRows) {
      const p = parseMetaJson(row.meta_json).poll || {};
      const isClosed = Boolean(p.closedAt) || Boolean(p.closesAt && p.closesAt <= nowIso);
      map.set(row.id, {
        kind: 'poll',
        optionCount: optCounts.get(row.id) || 0,
        totalVoters: voterCounts.get(row.id) || 0,
        multiSelect: Boolean(p.multiSelect),
        maxChoices: Number(p.maxChoices || 1),
        closesAt: p.closesAt || null,
        isClosed,
        hasVoted: votedSet.has(row.id),
      });
    }
  }

  // 2. Event summaries
  if (eventRows.length > 0) {
    const ids = eventRows.map((r) => r.id);
    const ph = ids.map(() => '?').join(',');
    const countsByThread = new Map();
    const statRows = db
      .prepare(
        `SELECT thread_id, status, COUNT(*) AS c FROM circle_event_rsvps WHERE thread_id IN (${ph}) GROUP BY thread_id, status`,
      )
      .all(...ids);
    for (const r of statRows) {
      const entry = countsByThread.get(r.thread_id) || { going: 0, interested: 0 };
      entry[r.status] = Number(r.c || 0);
      countsByThread.set(r.thread_id, entry);
    }
    const myStatusMap = new Map();
    if (viewerId) {
      const mine = db
        .prepare(`SELECT thread_id, status FROM circle_event_rsvps WHERE user_id = ? AND thread_id IN (${ph})`)
        .all(viewerId, ...ids);
      for (const r of mine) myStatusMap.set(r.thread_id, r.status);
    }

    for (const row of eventRows) {
      const e = parseMetaJson(row.meta_json).event || {};
      const counts = countsByThread.get(row.id) || { going: 0, interested: 0 };
      const cap = Number(e.capacity || 0);
      const isRsvpClosed =
        Boolean(e.rsvpClosesAt && e.rsvpClosesAt <= nowIso) || Boolean(e.endsAt && e.endsAt <= nowIso);
      map.set(row.id, {
        kind: 'event',
        startsAt: e.startsAt || null,
        endsAt: e.endsAt || null,
        mode: e.mode || 'online',
        location: e.location || '',
        capacity: cap,
        goingCount: counts.going,
        interestedCount: counts.interested,
        isFull: cap > 0 && counts.going >= cap,
        isRsvpClosed,
        myStatus: myStatusMap.get(row.id) || null,
      });
    }
  }

  // 3. Debate summaries
  if (debateRows.length > 0) {
    const ids = debateRows.map((r) => r.id);
    const ph = ids.map(() => '?').join(',');
    const countsByThread = new Map();
    const stanceRows = db
      .prepare(
        `SELECT thread_id, side, COUNT(*) AS c FROM circle_debate_stances WHERE thread_id IN (${ph}) GROUP BY thread_id, side`,
      )
      .all(...ids);
    for (const r of stanceRows) {
      const entry = countsByThread.get(r.thread_id) || { pro: 0, con: 0, neutral: 0 };
      entry[r.side] = Number(r.c || 0);
      countsByThread.set(r.thread_id, entry);
    }
    const mySideMap = new Map();
    if (viewerId) {
      const mine = db
        .prepare(`SELECT thread_id, side FROM circle_debate_stances WHERE user_id = ? AND thread_id IN (${ph})`)
        .all(viewerId, ...ids);
      for (const r of mine) mySideMap.set(r.thread_id, r.side);
    }

    for (const row of debateRows) {
      const d = parseMetaJson(row.meta_json).debate || {};
      const c = countsByThread.get(row.id) || { pro: 0, con: 0, neutral: 0 };
      const sideTotal = c.pro + c.con;
      const proPercent = sideTotal > 0 ? Math.round((c.pro / sideTotal) * 100) : 50;
      const conPercent = sideTotal > 0 ? 100 - proPercent : 50;
      map.set(row.id, {
        kind: 'debate',
        proLabel: d.proLabel || '',
        conLabel: d.conLabel || '',
        proCount: c.pro,
        conCount: c.con,
        neutralCount: c.neutral,
        totalCount: c.pro + c.con + c.neutral,
        proPercent,
        conPercent,
        myStance: mySideMap.get(row.id) || null,
      });
    }
  }

  return map;
}

/**
 * Load full widget detail for a single thread (with server-side poll redaction).
 */
export function getThreadWidgetDetail(db, threadRow, viewer = null, { isMod = false } = {}) {
  const nowIso = new Date().toISOString();
  const meta = parseMetaJson(threadRow.meta_json);

  if (threadRow.kind === 'poll') {
    const p = meta.poll || {};
    const options = db
      .prepare('SELECT id, label, sort_order FROM circle_poll_options WHERE thread_id = ? ORDER BY sort_order ASC')
      .all(threadRow.id);

    const voteCounts = new Map(
      db
        .prepare('SELECT option_id, COUNT(*) AS c FROM circle_poll_votes WHERE thread_id = ? GROUP BY option_id')
        .all(threadRow.id)
        .map((r) => [r.option_id, Number(r.c || 0)]),
    );
    const totalVotes = [...voteCounts.values()].reduce((a, b) => a + b, 0);
    const totalVoters = Number(
      db
        .prepare('SELECT COUNT(DISTINCT user_id) AS c FROM circle_poll_votes WHERE thread_id = ?')
        .get(threadRow.id)?.c || 0,
    );

    const myOptionIds = viewer
      ? db
          .prepare('SELECT option_id FROM circle_poll_votes WHERE thread_id = ? AND user_id = ?')
          .all(threadRow.id, viewer.id)
          .map((r) => r.option_id)
      : [];
    const mySet = new Set(myOptionIds);
    const hasVoted = myOptionIds.length > 0;
    const isClosed = Boolean(p.closedAt) || Boolean(p.closesAt && p.closesAt <= nowIso);
    const isAuthor = Boolean(viewer && viewer.id === threadRow.author_id);
    const hideResultsBeforeVote = Boolean(p.hideResultsBeforeVote);
    const canSeeResults = !hideResultsBeforeVote || hasVoted || isClosed || isMod || isAuthor;
    const resultsHidden = !canSeeResults;

    let recentVoters = [];
    if (canSeeResults && !p.anonymous && totalVoters > 0) {
      const voterRows = db
        .prepare(
          `SELECT u.id, u.uid, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.role, MAX(v.created_at) AS voted_at
           FROM circle_poll_votes v
           JOIN users u ON u.id = v.user_id
           WHERE v.thread_id = ?
           GROUP BY u.id
           ORDER BY voted_at DESC
           LIMIT 16`,
        )
        .all(threadRow.id);
      recentVoters = voterRows.map((r) => formatBriefMember(db, r));
    }

    const formattedOptions = options.map((opt) => {
      const count = voteCounts.get(opt.id) || 0;
      return {
        id: opt.id,
        label: opt.label,
        sortOrder: Number(opt.sort_order || 0),
        voteCount: resultsHidden ? null : count,
        percent: resultsHidden ? null : totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0,
        selected: mySet.has(opt.id),
      };
    });

    return {
      poll: {
        multiSelect: Boolean(p.multiSelect),
        maxChoices: Number(p.maxChoices || 1),
        closesAt: p.closesAt || null,
        closedAt: p.closedAt || null,
        isClosed,
        allowChangeVote: p.allowChangeVote === undefined ? true : Boolean(p.allowChangeVote),
        hideResultsBeforeVote,
        anonymous: Boolean(p.anonymous),
        resultsHidden,
        totalVotes: resultsHidden ? null : totalVotes,
        totalVoters,
        myOptionIds,
        hasVoted,
        canClose: Boolean(viewer && !isClosed && (isMod || isAuthor)),
        options: formattedOptions,
        recentVoters,
      },
    };
  }

  if (threadRow.kind === 'resource') {
    const r = meta.resource || {};
    if (!r.url) return {};
    return {
      resource: {
        url: r.url,
        host: r.host || extractHost(r.url),
        category: r.category || 'tool',
        pricing: r.pricing || 'free',
        platform: r.platform || '',
        version: r.version || '',
      },
    };
  }

  if (threadRow.kind === 'event') {
    const e = meta.event || {};
    if (!e.startsAt) return {};
    const statRows = db
      .prepare('SELECT status, COUNT(*) AS c FROM circle_event_rsvps WHERE thread_id = ? GROUP BY status')
      .all(threadRow.id);
    let goingCount = 0;
    let interestedCount = 0;
    for (const r of statRows) {
      if (r.status === 'going') goingCount = Number(r.c || 0);
      else if (r.status === 'interested') interestedCount = Number(r.c || 0);
    }

    const myRow = viewer
      ? db
          .prepare('SELECT status, note FROM circle_event_rsvps WHERE thread_id = ? AND user_id = ?')
          .get(threadRow.id, viewer.id)
      : null;

    const attendeeRows = db
      .prepare(
        `SELECT u.id, u.uid, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.role
         FROM circle_event_rsvps r
         JOIN users u ON u.id = r.user_id
         WHERE r.thread_id = ? AND r.status = 'going'
         ORDER BY r.updated_at DESC
         LIMIT 16`,
      )
      .all(threadRow.id);

    const cap = Number(e.capacity || 0);
    const isEnded = Boolean(e.endsAt ? e.endsAt <= nowIso : e.startsAt <= nowIso);
    const isRsvpClosed = Boolean(e.rsvpClosesAt && e.rsvpClosesAt <= nowIso) || Boolean(e.endsAt && e.endsAt <= nowIso);

    return {
      event: {
        startsAt: e.startsAt,
        endsAt: e.endsAt || null,
        mode: e.mode || 'online',
        location: e.location || '',
        meetingUrl: e.meetingUrl || '',
        capacity: cap,
        rsvpClosesAt: e.rsvpClosesAt || null,
        goingCount,
        interestedCount,
        spotsLeft: cap > 0 ? Math.max(0, cap - goingCount) : null,
        isFull: cap > 0 && goingCount >= cap,
        isRsvpClosed,
        isEnded,
        myStatus: myRow?.status || null,
        myNote: myRow?.note || '',
        attendees: attendeeRows.map((r) => formatBriefMember(db, r)),
      },
    };
  }

  if (threadRow.kind === 'debate') {
    const d = meta.debate || {};
    if (!d.proLabel && !d.conLabel) return {};
    const statRows = db
      .prepare('SELECT side, COUNT(*) AS c FROM circle_debate_stances WHERE thread_id = ? GROUP BY side')
      .all(threadRow.id);
    let proCount = 0;
    let conCount = 0;
    let neutralCount = 0;
    for (const r of statRows) {
      if (r.side === 'pro') proCount = Number(r.c || 0);
      else if (r.side === 'con') conCount = Number(r.c || 0);
      else if (r.side === 'neutral') neutralCount = Number(r.c || 0);
    }
    const sideTotal = proCount + conCount;
    const proPercent = sideTotal > 0 ? Math.round((proCount / sideTotal) * 100) : 50;
    const conPercent = sideTotal > 0 ? 100 - proPercent : 50;

    const myRow = viewer
      ? db
          .prepare('SELECT side FROM circle_debate_stances WHERE thread_id = ? AND user_id = ?')
          .get(threadRow.id, viewer.id)
      : null;

    return {
      debate: {
        proLabel: d.proLabel || '',
        conLabel: d.conLabel || '',
        proSummary: d.proSummary || '',
        conSummary: d.conSummary || '',
        proCount,
        conCount,
        neutralCount,
        totalCount: proCount + conCount + neutralCount,
        proPercent,
        conPercent,
        myStance: myRow?.side || null,
      },
    };
  }

  return {};
}

export function getDebateAuthorStancesMap(db, threadId, userIds = []) {
  const map = new Map();
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (!threadId || uniqueIds.length === 0) return map;
  const ph = uniqueIds.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT user_id, side FROM circle_debate_stances WHERE thread_id = ? AND user_id IN (${ph})`)
    .all(threadId, ...uniqueIds);
  for (const r of rows) {
    map.set(r.user_id, r.side);
  }
  return map;
}

export function castPollVote(db, { threadRow, user, optionIds, isMod = false }) {
  if (threadRow.kind !== 'poll') throw new ApiError(400, 'not_a_poll_thread');
  if (threadRow.locked) throw new ApiError(403, 'thread_locked');

  const meta = parseMetaJson(threadRow.meta_json);
  const pollMeta = meta.poll || {};
  const nowIso = new Date().toISOString();
  if (pollMeta.closedAt || (pollMeta.closesAt && pollMeta.closesAt <= nowIso)) {
    throw new ApiError(409, 'poll_closed');
  }

  if (!Array.isArray(optionIds) || optionIds.length === 0) {
    throw new ApiError(400, 'poll_option_required');
  }
  const uniqueIds = [...new Set(optionIds.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean))];
  if (uniqueIds.length === 0) throw new ApiError(400, 'poll_option_required');

  const multiSelect = Boolean(pollMeta.multiSelect);
  const maxChoices = multiSelect ? Number(pollMeta.maxChoices || 12) : 1;
  if (!multiSelect && uniqueIds.length !== 1) {
    throw new ApiError(400, 'poll_single_choice_only');
  }
  if (uniqueIds.length > maxChoices) {
    throw new ApiError(400, 'poll_max_choices_exceeded', { maxChoices });
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const validOptions = db
      .prepare('SELECT id FROM circle_poll_options WHERE thread_id = ?')
      .all(threadRow.id)
      .map((r) => r.id);
    const validSet = new Set(validOptions);
    if (uniqueIds.some((id) => !validSet.has(id))) {
      throw new ApiError(400, 'poll_invalid_option');
    }

    const existingCount = db
      .prepare('SELECT COUNT(*) AS c FROM circle_poll_votes WHERE thread_id = ? AND user_id = ?')
      .get(threadRow.id, user.id).c;
    const allowChangeVote = pollMeta.allowChangeVote === undefined ? true : Boolean(pollMeta.allowChangeVote);
    if (existingCount > 0 && !allowChangeVote) {
      throw new ApiError(409, 'poll_change_not_allowed');
    }

    db.prepare('DELETE FROM circle_poll_votes WHERE thread_id = ? AND user_id = ?').run(threadRow.id, user.id);
    const insert = db.prepare(
      'INSERT INTO circle_poll_votes (thread_id, option_id, user_id, created_at) VALUES (?, ?, ?, ?)',
    );
    for (const optId of uniqueIds) {
      insert.run(threadRow.id, optId, user.id, nowIso);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getThreadWidgetDetail(db, threadRow, user, { isMod }).poll;
}

export function closePollEarly(db, { threadRow, user, isMod = false }) {
  if (threadRow.kind !== 'poll') throw new ApiError(400, 'not_a_poll_thread');
  if (!isMod && threadRow.author_id !== user.id) throw new ApiError(403, 'forbidden');

  const meta = parseMetaJson(threadRow.meta_json);
  const pollMeta = meta.poll || {};
  const nowIso = new Date().toISOString();
  if (!pollMeta.closedAt) {
    const nextMeta = {
      ...meta,
      poll: {
        ...pollMeta,
        closedAt: nowIso,
        closedBy: user.id,
      },
    };
    const nextMetaJson = JSON.stringify(nextMeta);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE circle_threads SET meta_json = ?, updated_at = ? WHERE id = ?').run(
        nextMetaJson,
        nowIso,
        threadRow.id,
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    threadRow = { ...threadRow, meta_json: nextMetaJson };
  }

  return getThreadWidgetDetail(db, threadRow, user, { isMod }).poll;
}

export function updateEventRsvp(db, { threadRow, user, status, note = '' }) {
  if (threadRow.kind !== 'event') throw new ApiError(400, 'not_an_event_thread');
  if (threadRow.locked) throw new ApiError(403, 'thread_locked');
  if (!['going', 'interested', 'cancel'].includes(status)) invalid('event_invalid_rsvp_status');

  const cleanNote = note !== undefined && note !== null ? text(String(note), 160, { allowEmpty: true }) : '';
  const meta = parseMetaJson(threadRow.meta_json);
  const eventMeta = meta.event || {};
  const nowIso = new Date().toISOString();
  const isRsvpClosed =
    Boolean(eventMeta.rsvpClosesAt && eventMeta.rsvpClosesAt <= nowIso) ||
    Boolean(eventMeta.endsAt && eventMeta.endsAt <= nowIso);

  if (status !== 'cancel' && isRsvpClosed) {
    throw new ApiError(409, 'event_rsvp_closed');
  }

  const cap = Number(eventMeta.capacity || 0);

  db.exec('BEGIN IMMEDIATE');
  try {
    if (status === 'cancel') {
      db.prepare('DELETE FROM circle_event_rsvps WHERE thread_id = ? AND user_id = ?').run(threadRow.id, user.id);
    } else {
      const existing = db
        .prepare('SELECT status FROM circle_event_rsvps WHERE thread_id = ? AND user_id = ?')
        .get(threadRow.id, user.id);

      if (status === 'going' && existing?.status !== 'going' && cap > 0) {
        const goingCount = db
          .prepare("SELECT COUNT(*) AS c FROM circle_event_rsvps WHERE thread_id = ? AND status = 'going'")
          .get(threadRow.id).c;
        if (goingCount >= cap) {
          throw new ApiError(409, 'event_full');
        }
      }

      if (existing) {
        db.prepare(
          'UPDATE circle_event_rsvps SET status = ?, note = ?, updated_at = ? WHERE thread_id = ? AND user_id = ?',
        ).run(status, cleanNote, nowIso, threadRow.id, user.id);
      } else {
        db.prepare(
          'INSERT INTO circle_event_rsvps (thread_id, user_id, status, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(threadRow.id, user.id, status, cleanNote, nowIso, nowIso);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getThreadWidgetDetail(db, threadRow, user).event;
}

export function updateDebateStance(db, { threadRow, user, side, threadTypesCfg = DEFAULT_THREAD_TYPES_CONFIG }) {
  if (threadRow.kind !== 'debate') throw new ApiError(400, 'not_a_debate_thread');
  if (threadRow.locked) throw new ApiError(403, 'thread_locked');
  if (!['pro', 'con', 'neutral', 'clear'].includes(side)) invalid('debate_invalid_stance');
  const cfg = normalizeThreadTypesConfig(threadTypesCfg);
  if (side === 'neutral' && !cfg.debate.allowNeutral) {
    throw new ApiError(400, 'debate_neutral_disabled');
  }

  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    if (side === 'clear') {
      db.prepare('DELETE FROM circle_debate_stances WHERE thread_id = ? AND user_id = ?').run(threadRow.id, user.id);
    } else {
      db.prepare(
        `INSERT INTO circle_debate_stances (thread_id, user_id, side, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(thread_id, user_id) DO UPDATE SET side = excluded.side, updated_at = excluded.updated_at`,
      ).run(threadRow.id, user.id, side, nowIso, nowIso);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getThreadWidgetDetail(db, threadRow, user).debate;
}

/**
 * Build an informative plain-text summary for SSR meta description / noscript.
 */
export function buildWidgetSsrSnippet(db, threadRow) {
  const meta = parseMetaJson(threadRow.meta_json);
  if (threadRow.kind === 'poll') {
    const optCount = db
      .prepare('SELECT COUNT(*) AS c FROM circle_poll_options WHERE thread_id = ?')
      .get(threadRow.id).c;
    return optCount > 0 ? `[投票 · ${optCount} 个选项]` : '[投票]';
  }
  if (threadRow.kind === 'resource' && meta.resource?.host) {
    return `[资源 · ${meta.resource.host}]`;
  }
  if (threadRow.kind === 'event' && meta.event?.startsAt) {
    const day = String(meta.event.startsAt).slice(0, 10);
    return `[活动 · ${day}${meta.event.location ? ` · ${meta.event.location}` : ''}]`;
  }
  if (threadRow.kind === 'debate' && meta.debate?.proLabel && meta.debate?.conLabel) {
    return `[辩论 · ${meta.debate.proLabel} vs ${meta.debate.conLabel}]`;
  }
  return '';
}
