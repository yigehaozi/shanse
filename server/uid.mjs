import { ApiError } from './http-utils.mjs';

export const MIN_UID = 1;
export const MAX_UID = 999_999_999_999;
export const DEFAULT_AUTO_START_UID = 1000;
const MAX_SCAN_STEPS = 200_000;

export const DEFAULT_UID_RULES = [
  {
    ruleKey: 'single_digit',
    name: '单数字极短号 (A)',
    kind: 'builtin',
    pattern: 'len:1',
    description: '保留全部 1 位数字编号（1–9）',
    tierLabel: '极短单号',
    enabled: 1,
    sortOrder: 10,
  },
  {
    ruleKey: 'double_digit',
    name: '两位数短号 (AB)',
    kind: 'builtin',
    pattern: 'len:2',
    description: '保留全部 2 位数字编号（10–99）',
    tierLabel: '双位短号',
    enabled: 1,
    sortOrder: 20,
  },
  {
    ruleKey: 'triple_digit',
    name: '三位数短号 (ABC)',
    kind: 'builtin',
    pattern: 'len:3',
    description: '保留全部 3 位数字编号（100–999）',
    tierLabel: '三位短号',
    enabled: 1,
    sortOrder: 30,
  },
  {
    ruleKey: 'repdigit',
    name: '纯豹子号 (AAA / AAAA / AAAAA)',
    kind: 'builtin',
    pattern: 'all_same',
    description: '所有位完全相同的重复号码，如 666、8888、99999',
    tierLabel: '豹子号',
    enabled: 1,
    sortOrder: 40,
  },
  {
    ruleKey: 'triple_pair',
    name: '三连叠号 (AAABBB)',
    kind: 'builtin',
    pattern: 'aaabbb',
    description: '由两段及以上等长三连同字组成的叠号，如 111222、666888、11112222',
    tierLabel: 'AAABBB',
    enabled: 1,
    sortOrder: 50,
  },
  {
    ruleKey: 'double_pair',
    name: '成对叠号 (AABB / AABBCC)',
    kind: 'builtin',
    pattern: 'aabb_multi',
    description: '成对相邻重复的叠号，如 1122、6688、112233',
    tierLabel: 'AABB',
    enabled: 1,
    sortOrder: 60,
  },
  {
    ruleKey: 'alternating',
    name: '循环交替号 (ABAB / ABCABC)',
    kind: 'builtin',
    pattern: 'abab_multi',
    description: '按 2 位或 3 位周期完整循环的号码，如 1212、6868、123123',
    tierLabel: '循环号',
    enabled: 1,
    sortOrder: 70,
  },
  {
    ruleKey: 'palindrome',
    name: '对称回文号 (ABBA / ABCBA)',
    kind: 'builtin',
    pattern: 'palindrome',
    description: '4 位及以上且正反读完全一致的回文号，如 1221、8008、12321',
    tierLabel: '回文号',
    enabled: 1,
    sortOrder: 80,
  },
  {
    ruleKey: 'sequential',
    name: '连续顺子 / 倒顺子 (ABCD / DCBA)',
    kind: 'builtin',
    pattern: 'seq_any',
    description: '4 位及以上逐位递增或递减 1 的顺子号，如 1234、23456、9876',
    tierLabel: '顺子号',
    enabled: 1,
    sortOrder: 90,
  },
  {
    ruleKey: 'round_number',
    name: '整千 / 整万整数号 (X000+)',
    kind: 'builtin',
    pattern: 'round_zero',
    description: '4 位及以上首位非零其余全零的整数号，如 1000、2000、8000、10000',
    tierLabel: '整位号',
    enabled: 1,
    sortOrder: 100,
  },
  {
    ruleKey: 'lucky_tail',
    name: '三连尾号 (*AAA)',
    kind: 'builtin',
    pattern: 'tail_repeat_3',
    description: '4 位及以上且末三位相同的尾豹子号，如 1666、2888、10999（默认关闭）',
    tierLabel: '三连尾',
    enabled: 0,
    sortOrder: 110,
  },
];

export const DEFAULT_UID_RESERVATIONS = [
  { kind: 'range', uidStart: 1, uidEnd: 99, label: '创世短号段', note: '站长、核心团队与早期纪念编号保留区' },
  { kind: 'exact', uidStart: 520, uidEnd: 520, label: '纪念靓号', note: '固定吉祥保留号' },
  { kind: 'exact', uidStart: 666, uidEnd: 666, label: '吉祥靓号', note: '固定吉祥保留号' },
  { kind: 'exact', uidStart: 888, uidEnd: 888, label: '吉祥靓号', note: '固定吉祥保留号' },
  { kind: 'exact', uidStart: 1314, uidEnd: 1314, label: '纪念靓号', note: '固定吉祥保留号' },
  { kind: 'exact', uidStart: 2026, uidEnd: 2026, label: '年份纪念', note: '建站年份纪念保留号' },
];

export function parsePositiveUid(value) {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < MIN_UID || value > MAX_UID) return null;
    return value;
  }
  if (typeof value === 'string') {
    const clean = value.trim().replace(/^#/, '');
    if (!/^[1-9]\d{0,11}$/.test(clean)) return null;
    const n = Number(clean);
    return Number.isSafeInteger(n) && n >= MIN_UID && n <= MAX_UID ? n : null;
  }
  return null;
}

/* ── Built-in Rule Matcher ────────────────────────────────────────────────── */

export function matchBuiltinRule(uidStr, pattern) {
  const len = uidStr.length;
  switch (pattern) {
    case 'len:1':
      return len === 1;
    case 'len:2':
      return len === 2;
    case 'len:3':
      return len === 3;
    case 'all_same': {
      if (len < 2) return false;
      const first = uidStr[0];
      for (let i = 1; i < len; i++) {
        if (uidStr[i] !== first) return false;
      }
      return true;
    }
    case 'aaabbb': {
      if (len < 6) return false;
      const groups = [];
      let cur = uidStr[0];
      let count = 1;
      for (let i = 1; i < len; i++) {
        if (uidStr[i] === cur) {
          count++;
        } else {
          groups.push({ ch: cur, count });
          cur = uidStr[i];
          count = 1;
        }
      }
      groups.push({ ch: cur, count });
      if (groups.length < 2) return false;
      const firstCount = groups[0].count;
      return firstCount >= 3 && groups.every((g) => g.count === firstCount);
    }
    case 'aabb_multi': {
      if (len < 4 || len % 2 !== 0) return false;
      const distinct = new Set();
      for (let i = 0; i < len; i += 2) {
        if (uidStr[i] !== uidStr[i + 1]) return false;
        distinct.add(uidStr[i]);
      }
      return distinct.size >= 2;
    }
    case 'abab_multi': {
      if (len < 4) return false;
      for (const period of [2, 3]) {
        if (len >= period * 2 && len % period === 0) {
          const chunk = uidStr.slice(0, period);
          if (new Set(chunk).size >= 2 && chunk.repeat(len / period) === uidStr) {
            return true;
          }
        }
      }
      return false;
    }
    case 'palindrome': {
      if (len < 4) return false;
      if (new Set(uidStr).size < 2) return false;
      for (let i = 0; i < len >> 1; i++) {
        if (uidStr[i] !== uidStr[len - 1 - i]) return false;
      }
      return true;
    }
    case 'seq_any': {
      if (len < 4) return false;
      let asc = true;
      let desc = true;
      for (let i = 1; i < len; i++) {
        const diff = uidStr.charCodeAt(i) - uidStr.charCodeAt(i - 1);
        if (diff !== 1) asc = false;
        if (diff !== -1) desc = false;
        if (!asc && !desc) return false;
      }
      return asc || desc;
    }
    case 'round_zero':
      return len >= 4 && /^[1-9]0+$/.test(uidStr);
    case 'tail_repeat_3':
      return len >= 4 && uidStr[len - 1] === uidStr[len - 2] && uidStr[len - 2] === uidStr[len - 3];
    default:
      return false;
  }
}

/* ── Human-Readable Letter Pattern Template Engine (Zero ReDoS) ───────────── */

export function validateUidTemplate(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, error: 'invalid_template' };
  }
  const normalized = raw.trim().toUpperCase();
  if (!normalized || normalized.length > 20) {
    return { valid: false, error: 'invalid_template_length' };
  }
  if (!/^[A-Z0-9?*]+$/.test(normalized)) {
    return { valid: false, error: 'invalid_template_chars' };
  }
  const hasLead = normalized.startsWith('*');
  const hasTrail = normalized.length > 1 && normalized.endsWith('*');
  const core = normalized.slice(hasLead ? 1 : 0, hasTrail ? normalized.length - 1 : normalized.length);
  if (!core || core.includes('*')) {
    return { valid: false, error: 'invalid_template_wildcard' };
  }
  // Reject degenerate catch-all templates that would block nearly every future UID
  if ((hasLead || hasTrail) && core.length === 1 && (core === '?' || /^[A-Z]$/.test(core))) {
    return { valid: false, error: 'template_too_broad' };
  }
  if (hasLead && hasTrail && core.length <= 2 && /^[?]+$/.test(core)) {
    return { valid: false, error: 'template_too_broad' };
  }
  const distinctVars = new Set([...core].filter((c) => c >= 'A' && c <= 'Z'));
  if (distinctVars.size > 10) {
    return { valid: false, error: 'template_too_many_vars' };
  }
  return { valid: true, normalized, hasLead, hasTrail, core };
}

function matchCoreSlice(sub, core) {
  const varToDigit = new Map();
  const digitToVar = new Map();
  for (let i = 0; i < core.length; i++) {
    const ch = core[i];
    const d = sub[i];
    if (ch === '?') continue;
    if (ch >= '0' && ch <= '9') {
      if (d !== ch) return false;
      continue;
    }
    const existing = varToDigit.get(ch);
    if (existing !== undefined) {
      if (existing !== d) return false;
    } else {
      if (digitToVar.has(d)) return false;
      varToDigit.set(ch, d);
      digitToVar.set(d, ch);
    }
  }
  return true;
}

export function matchUidTemplate(uidStr, template) {
  const parsed = validateUidTemplate(template);
  if (!parsed.valid) return false;
  const { hasLead, hasTrail, core } = parsed;
  if (uidStr.length < core.length) return false;
  if (!hasLead && !hasTrail) {
    return uidStr.length === core.length && matchCoreSlice(uidStr, core);
  }
  if (hasLead && !hasTrail) {
    return matchCoreSlice(uidStr.slice(uidStr.length - core.length), core);
  }
  if (!hasLead && hasTrail) {
    return matchCoreSlice(uidStr.slice(0, core.length), core);
  }
  for (let start = 0; start <= uidStr.length - core.length; start++) {
    if (matchCoreSlice(uidStr.slice(start, start + core.length), core)) return true;
  }
  return false;
}

export function sampleTemplateMatches(template, limit = 5) {
  const parsed = validateUidTemplate(template);
  if (!parsed.valid) return [];
  const { hasLead, hasTrail, core } = parsed;
  const vars = Array.from(new Set([...core].filter((c) => c >= 'A' && c <= 'Z')));
  const digitPools = [
    ['8', '6', '9', '1', '2', '3', '5', '7', '0', '4'],
    ['6', '8', '1', '2', '3', '9', '5', '0', '7', '4'],
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['9', '0', '8', '7', '6', '5', '4', '3', '2', '1'],
    ['5', '2', '0', '1', '3', '4', '6', '7', '8', '9'],
    ['7', '3', '1', '8', '9', '2', '4', '5', '6', '0'],
  ];
  const samples = [];
  const seen = new Set();

  for (let pIdx = 0; pIdx < digitPools.length && samples.length < limit; pIdx++) {
    const pool = digitPools[pIdx];
    const map = new Map();
    const usedDigits = new Set();
    let ok = true;
    for (let vIdx = 0; vIdx < vars.length; vIdx++) {
      const ch = vars[vIdx];
      const mustBeNonZero = !hasLead && core[0] === ch;
      const pick = pool.find((d) => !usedDigits.has(d) && (!mustBeNonZero || d !== '0'));
      if (!pick) {
        ok = false;
        break;
      }
      map.set(ch, pick);
      usedDigits.add(pick);
    }
    if (!ok) continue;

    let built = '';
    for (let i = 0; i < core.length; i++) {
      const ch = core[i];
      if (ch === '?') built += String((pIdx + i + 1) % 10);
      else if (ch >= '0' && ch <= '9') built += ch;
      else built += map.get(ch);
    }
    if (hasLead) built = `${(pIdx % 9) + 1}${built}`;
    if (hasTrail) built = `${built}${(pIdx + 1) % 10}`;
    if (/^0/.test(built)) continue;
    if (!seen.has(built) && matchUidTemplate(built, template)) {
      seen.add(built);
      samples.push(Number(built));
    }
  }
  return samples;
}

export function matchUidRule(uidStr, rule) {
  if (!rule) return false;
  return rule.kind === 'builtin'
    ? matchBuiltinRule(uidStr, rule.pattern)
    : matchUidTemplate(uidStr, rule.pattern);
}

/* ── Batch Reservation Input Parser ───────────────────────────────────────── */

export function parseReservationSpec(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) throw new ApiError(400, 'invalid_uid_spec');
  const tokens = raw
    .split(/[\s,，;；\n\r]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!tokens.length || tokens.length > 200) {
    throw new ApiError(400, 'invalid_uid_spec');
  }
  const items = [];
  for (const tok of tokens) {
    const rangeMatch = /^#?([1-9]\d{0,11})\s*(?:-|~|\.\.|—|–)\s*#?([1-9]\d{0,11})$/.exec(tok);
    if (rangeMatch) {
      const start = parsePositiveUid(rangeMatch[1]);
      const end = parsePositiveUid(rangeMatch[2]);
      if (!start || !end || end < start) throw new ApiError(400, 'invalid_uid_range');
      items.push({ kind: start === end ? 'exact' : 'range', uidStart: start, uidEnd: end });
      continue;
    }
    const single = parsePositiveUid(tok);
    if (!single) throw new ApiError(400, 'invalid_uid');
    items.push({ kind: 'exact', uidStart: single, uidEnd: single });
  }
  return items;
}

/* ── Per-DB Lightweight Rule/Reservation Snapshot Cache ───────────────────── */

const snapshotCache = new WeakMap();

export function invalidateUidCache(db) {
  if (db) snapshotCache.delete(db);
}

export function getUidAutoStartNumber(db) {
  const row = db.prepare("SELECT value_json FROM site_settings WHERE key = 'uidPolicy'").get();
  if (row?.value_json) {
    try {
      const parsed = JSON.parse(row.value_json);
      const n = parsePositiveUid(parsed?.autoStartNumber);
      if (n) return n;
    } catch {
      /* fallback */
    }
  }
  return DEFAULT_AUTO_START_UID;
}

function loadUidSnapshot(db) {
  const cached = snapshotCache.get(db);
  if (cached) return cached;

  const autoStartNumber = getUidAutoStartNumber(db);
  let reserves = [];
  let releases = [];
  let rules = [];
  try {
    const allRes = db
      .prepare(
        `SELECT id, action, kind, uid_start, uid_end, label, note, enabled
         FROM uid_reservations
         WHERE enabled = 1
         ORDER BY uid_start ASC, uid_end ASC`,
      )
      .all();
    reserves = allRes.filter((r) => r.action === 'reserve');
    releases = allRes.filter((r) => r.action === 'release');
    rules = db
      .prepare(
        `SELECT id, rule_key, name, kind, pattern, description, tier_label, enabled, is_system, sort_order
         FROM uid_rules
         WHERE enabled = 1
         ORDER BY sort_order ASC, created_at ASC`,
      )
      .all();
  } catch {
    // Graceful fallback if queried prior to M7 completion
  }

  const snap = { autoStartNumber, reserves, releases, rules };
  snapshotCache.set(db, snap);
  return snap;
}

/* ── UID Evaluation & Vanity Classification ───────────────────────────────── */

function matchSnapshot(snap, uid) {
  const uidStr = String(uid);
  const matchedRelease = snap.releases.find((r) => uid >= r.uid_start && uid <= r.uid_end) || null;
  const matchedReservation = snap.reserves.find((r) => uid >= r.uid_start && uid <= r.uid_end) || null;
  const matchedRules = [];
  for (const rule of snap.rules) {
    if (matchUidRule(uidStr, rule)) matchedRules.push(rule);
  }
  const reservedForAuto = !matchedRelease && Boolean(matchedReservation || matchedRules.length > 0);
  const isVanity = Boolean(matchedReservation || matchedRules.length > 0);
  const uidLabel = matchedReservation?.label || matchedRules[0]?.tier_label || '';
  return {
    uid,
    reservedForAuto,
    isVanity,
    uidLabel,
    releasedOverride: Boolean(matchedRelease),
    matchedRelease,
    matchedReservation,
    matchedRules,
  };
}

/** Fast O(rules) vanity classifier for profile cards, hover cards, posters & listings */
export function classifyUidVanity(db, uid) {
  const num = parsePositiveUid(uid);
  if (!num || !db) return { uid: num, isVanityUid: false, uidLabel: '' };
  const snap = loadUidSnapshot(db);
  const res = matchSnapshot(snap, num);
  return {
    uid: num,
    isVanityUid: res.isVanity,
    uidLabel: res.uidLabel,
  };
}

/** Full evaluation for Admin UID Checker & Vault UI */
export function evaluateUid(db, uidInput) {
  const uid = parsePositiveUid(uidInput);
  if (!uid) throw new ApiError(400, 'invalid_uid');
  const snap = loadUidSnapshot(db);
  const evalRes = matchSnapshot(snap, uid);
  const holderRow = db
    .prepare('SELECT id, username, display_name, role, status, avatar_url FROM users WHERE uid = ? LIMIT 1')
    .get(uid);

  return {
    uid,
    availableForAuto: !holderRow && !evalRes.reservedForAuto,
    availableForAdminAssign: !holderRow,
    reservedForAuto: evalRes.reservedForAuto,
    isVanityUid: evalRes.isVanity,
    uidLabel: evalRes.uidLabel,
    releasedOverride: evalRes.releasedOverride,
    holder: holderRow
      ? {
          id: holderRow.id,
          username: holderRow.username,
          displayName: holderRow.display_name,
          role: holderRow.role,
          status: holderRow.status,
          avatarUrl: holderRow.avatar_url || '',
        }
      : null,
    matchedReservation: evalRes.matchedReservation
      ? {
          id: evalRes.matchedReservation.id,
          kind: evalRes.matchedReservation.kind,
          uidStart: evalRes.matchedReservation.uid_start,
          uidEnd: evalRes.matchedReservation.uid_end,
          label: evalRes.matchedReservation.label,
          note: evalRes.matchedReservation.note,
        }
      : null,
    matchedRelease: evalRes.matchedRelease
      ? {
          id: evalRes.matchedRelease.id,
          uidStart: evalRes.matchedRelease.uid_start,
          uidEnd: evalRes.matchedRelease.uid_end,
          note: evalRes.matchedRelease.note,
        }
      : null,
    matchedRules: evalRes.matchedRules.map((r) => ({
      id: r.id,
      ruleKey: r.rule_key,
      name: r.name,
      kind: r.kind,
      pattern: r.pattern,
      tierLabel: r.tier_label,
    })),
  };
}

/* ── Atomic Auto-Incrementing UID Allocator & Preview ─────────────────────── */

function nextCandidateAfterReserve(snap, candidate, reserve) {
  // If any explicit 'release' sits inside (candidate, reserve.uid_end], jump to it instead of skipping past it
  let earliestRelease = null;
  for (const rel of snap.releases) {
    if (rel.uid_end <= candidate) continue;
    if (rel.uid_start > reserve.uid_end) break;
    const hit = Math.max(candidate + 1, rel.uid_start);
    if (hit <= reserve.uid_end && (earliestRelease === null || hit < earliestRelease)) {
      earliestRelease = hit;
    }
  }
  return earliestRelease !== null ? earliestRelease : reserve.uid_end + 1;
}

export function getNextUidCursor(db) {
  const row = db.prepare('SELECT next_uid FROM uid_sequence WHERE id = 1').get();
  const autoStart = getUidAutoStartNumber(db);
  const stored = row ? Number(row.next_uid) : autoStart;
  return Math.max(autoStart, stored);
}

/**
 * Finds the next available non-reserved UID starting from `startFrom` without mutating DB.
 */
export function findNextAvailableUid(db, startFrom = null, { extraSkipSet = null, maxSteps = MAX_SCAN_STEPS } = {}) {
  const snap = loadUidSnapshot(db);
  let candidate = Math.max(MIN_UID, startFrom ?? getNextUidCursor(db));
  const checkTakenStmt = db.prepare('SELECT 1 FROM users WHERE uid = ? LIMIT 1');

  for (let step = 0; step < maxSteps; step++) {
    if (candidate > MAX_UID) {
      throw new ApiError(409, 'uid_pool_exhausted');
    }
    if (extraSkipSet && extraSkipSet.has(candidate)) {
      candidate++;
      continue;
    }
    const res = matchSnapshot(snap, candidate);
    if (res.reservedForAuto) {
      if (res.matchedReservation) {
        candidate = nextCandidateAfterReserve(snap, candidate, res.matchedReservation);
      } else {
        candidate++;
      }
      continue;
    }
    if (checkTakenStmt.get(candidate)) {
      candidate++;
      continue;
    }
    return candidate;
  }
  throw new ApiError(409, 'uid_pool_exhausted');
}

/**
 * Atomically allocates the next non-reserved UID and advances uid_sequence.next_uid.
 * Call inside an active BEGIN IMMEDIATE transaction (or standalone for single-threaded migration).
 */
export function allocateNextUid(db) {
  const uid = findNextAvailableUid(db);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO uid_sequence (id, next_uid, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET next_uid = MAX(uid_sequence.next_uid, excluded.next_uid), updated_at = excluded.updated_at`,
  ).run(uid + 1, now);
  return uid;
}

/**
 * Previews the next `count` UIDs that will be auto-allocated to normal registrations.
 */
export function previewNextAvailableUids(db, count = 6) {
  const out = [];
  const skip = new Set();
  let cursor = getNextUidCursor(db);
  for (let i = 0; i < count; i++) {
    try {
      const next = findNextAvailableUid(db, cursor, { extraSkipSet: skip, maxSteps: 25_000 });
      out.push(next);
      skip.add(next);
      cursor = next + 1;
    } catch {
      break;
    }
  }
  return out;
}

/**
 * Verifies that adding/enabling a custom template does not exhaust the auto-allocation pool.
 */
export function assertTemplateLeavesAvailablePool(db, template) {
  const snap = loadUidSnapshot(db);
  const tempSnap = {
    ...snap,
    rules: [
      ...snap.rules,
      { id: '__probe__', kind: 'template', pattern: template, enabled: 1, tier_label: 'probe' },
    ],
  };
  let candidate = getNextUidCursor(db);
  for (let step = 0; step < 10_000; step++) {
    if (candidate > MAX_UID) break;
    const res = matchSnapshot(tempSnap, candidate);
    if (!res.reservedForAuto) return true;
    candidate = res.matchedReservation
      ? nextCandidateAfterReserve(tempSnap, candidate, res.matchedReservation)
      : candidate + 1;
  }
  throw new ApiError(400, 'template_blocks_all_uids');
}
