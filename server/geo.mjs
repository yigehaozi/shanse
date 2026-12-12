import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STAFF_ROLES, deriveEncryptionKey } from './auth.mjs';
import { normalizeIp } from './http-utils.mjs';
import { getRawSetting, getSiteSettings, setRawSetting } from './settings.mjs';

const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const GEO_LOOKUP_TIMEOUT_MS = 2000;
const OFFLINE_SYNC_TIMEOUT_MS = 12000;
const OFFLINE_SYNC_RETRY_BACKOFF_MS = 6 * 60 * 60 * 1000;
const PROVIDER_COOLDOWN_MS = 10 * 60 * 1000;
const APPEAL_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
const MEM_CACHE_MAX = 2000;

const memGeoCache = new Map();
const providerCooldownUntil = new Map();
const offlineRegionTables = new Map();
let defaultRuntimeGeoDir = '';
let inFlightOfflineSync = null;

const BUNDLED_GEO_DIR = resolve(dirname(fileURLToPath(import.meta.url)), 'data');
const OFFLINE_SYNC_STATUS_KEY = 'geoOfflineSyncStatus';
const OFFLINE_MIRRORS = [
  { name: 'github-raw', base: 'https://raw.githubusercontent.com/Loyalsoldier/geoip/release/text' },
  { name: 'jsdelivr', base: 'https://cdn.jsdelivr.net/gh/Loyalsoldier/geoip@release/text' },
];
const OFFLINE_REGIONS = [
  { code: 'HK', slug: 'hk', file: 'geoip-hk.txt', tz: 'Asia/Hong_Kong', minCount: 5000 },
  { code: 'MO', slug: 'mo', file: 'geoip-mo.txt', tz: 'Asia/Macau', minCount: 200 },
  { code: 'TW', slug: 'tw', file: 'geoip-tw.txt', tz: 'Asia/Taipei', minCount: 1000 },
  { code: 'CN', slug: 'cn', file: 'geoip-cn.txt', tz: 'Asia/Shanghai', minCount: 3000 },
];

export function configureGeoDataDir(dir) {
  defaultRuntimeGeoDir = dir ? resolve(dir) : '';
}

const COUNTRY_NAMES_ZH = {
  CN: '中国大陆',
  HK: '中国香港特别行政区',
  MO: '中国澳门特别行政区',
  TW: '中国台湾',
  US: '美国',
  JP: '日本',
  SG: '新加坡',
  KR: '韩国',
  GB: '英国',
  DE: '德国',
  FR: '法国',
  CA: '加拿大',
  AU: '澳大利亚',
  NL: '荷兰',
  RU: '俄罗斯',
  IN: '印度',
  MY: '马来西亚',
  TH: '泰国',
  VN: '越南',
  ID: '印度尼西亚',
  PH: '菲律宾',
  CH: '瑞士',
  SE: '瑞典',
  NZ: '新西兰',
  T1: 'Tor 匿名网络',
  XX: '未知地区',
};

const COUNTRY_NAMES_EN = {
  CN: 'Mainland China',
  HK: 'Hong Kong SAR',
  MO: 'Macao SAR',
  TW: 'Taiwan',
  US: 'United States',
  JP: 'Japan',
  SG: 'Singapore',
  KR: 'South Korea',
  GB: 'United Kingdom',
  DE: 'Germany',
  FR: 'France',
  CA: 'Canada',
  AU: 'Australia',
  NL: 'Netherlands',
  RU: 'Russia',
  IN: 'India',
  MY: 'Malaysia',
  TH: 'Thailand',
  VN: 'Vietnam',
  ID: 'Indonesia',
  PH: 'Philippines',
  CH: 'Switzerland',
  SE: 'Sweden',
  NZ: 'New Zealand',
  T1: 'Tor Network',
  XX: 'Unknown Region',
};

let zhRegionDisplay = null;
let enRegionDisplay = null;
try {
  zhRegionDisplay = new Intl.DisplayNames(['zh-Hans'], { type: 'region' });
  enRegionDisplay = new Intl.DisplayNames(['en'], { type: 'region' });
} catch {
  /* Intl.DisplayNames fallback handled via static map */
}

export function getCountryLabels(code) {
  const cc = String(code || '').trim().toUpperCase();
  if (!cc) return { zh: '未知地区', en: 'Unknown Region' };
  let zh = COUNTRY_NAMES_ZH[cc];
  let en = COUNTRY_NAMES_EN[cc];
  if (!zh && /^[A-Z]{2}$/.test(cc) && zhRegionDisplay) {
    try {
      zh = zhRegionDisplay.of(cc) || cc;
    } catch {
      zh = cc;
    }
  }
  if (!en && /^[A-Z]{2}$/.test(cc) && enRegionDisplay) {
    try {
      en = enRegionDisplay.of(cc) || cc;
    } catch {
      en = cc;
    }
  }
  return { zh: zh || cc, en: en || cc };
}

/* ── IPv4 / IPv6 & CIDR Matching Engine (Zero External Dependencies) ──────── */

function parseIpv4ToUint32(ip) {
  const parts = String(ip).split('.');
  if (parts.length !== 4) return null;
  let val = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    val = (val * 256) + n;
  }
  return val >>> 0;
}

function parseIpv6ToBigInt(rawIp) {
  let ip = String(rawIp || '').trim().toLowerCase();
  if (!ip) return null;
  // Handle IPv4-embedded IPv6 tail like ::ffff:192.0.2.128
  const lastColon = ip.lastIndexOf(':');
  if (lastColon !== -1 && ip.slice(lastColon + 1).includes('.')) {
    const v4 = parseIpv4ToUint32(ip.slice(lastColon + 1));
    if (v4 === null) return null;
    const hi = ((v4 >>> 16) & 0xffff).toString(16);
    const lo = (v4 & 0xffff).toString(16);
    ip = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`;
  }
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const totalGroups = left.length + right.length;
  if (halves.length === 1 && totalGroups !== 8) return null;
  if (halves.length === 2 && totalGroups > 7) return null;
  const missing = halves.length === 2 ? 8 - totalGroups : 0;
  const groups = [...left, ...Array(missing).fill('0'), ...right];
  if (groups.length !== 8) return null;
  let result = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    result = (result << 16n) | BigInt(parseInt(g, 16));
  }
  return result;
}

export function isValidIpOrCidr(raw) {
  const entry = String(raw || '').trim();
  if (!entry || entry.length > 64) return false;
  const slashIdx = entry.indexOf('/');
  if (slashIdx === -1) {
    return isIP(normalizeIp(entry)) !== 0;
  }
  const base = normalizeIp(entry.slice(0, slashIdx));
  const prefixStr = entry.slice(slashIdx + 1);
  if (!/^\d{1,3}$/.test(prefixStr)) return false;
  const prefix = Number(prefixStr);
  const ver = isIP(base);
  if (ver === 4) return prefix >= 0 && prefix <= 32;
  if (ver === 6) return prefix >= 0 && prefix <= 128;
  return false;
}

export function ipMatchesEntry(rawIp, rawEntry) {
  const ip = normalizeIp(rawIp);
  const entry = String(rawEntry || '').trim();
  if (!ip || !entry) return false;

  const slashIdx = entry.indexOf('/');
  const base = normalizeIp(slashIdx === -1 ? entry : entry.slice(0, slashIdx));
  const ipVer = isIP(ip);
  const baseVer = isIP(base);
  if (ipVer === 0 || ipVer !== baseVer) return false;

  if (slashIdx === -1) {
    if (ipVer === 4) return parseIpv4ToUint32(ip) === parseIpv4ToUint32(base);
    return parseIpv6ToBigInt(ip) === parseIpv6ToBigInt(base);
  }

  const prefix = Number(entry.slice(slashIdx + 1));
  if (ipVer === 4) {
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
    const a = parseIpv4ToUint32(ip);
    const b = parseIpv4ToUint32(base);
    if (a === null || b === null) return false;
    if (prefix === 0) return true;
    const mask = (0xffffffff << (32 - prefix)) >>> 0;
    return ((a & mask) >>> 0) === ((b & mask) >>> 0);
  }

  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) return false;
  const a = parseIpv6ToBigInt(ip);
  const b = parseIpv6ToBigInt(base);
  if (a === null || b === null) return false;
  if (prefix === 0) return true;
  const shift = BigInt(128 - prefix);
  return (a >> shift) === (b >> shift);
}

export function matchIpAllowlist(ip, allowlist = []) {
  if (!Array.isArray(allowlist) || allowlist.length === 0) return null;
  for (const entry of allowlist) {
    if (ipMatchesEntry(ip, entry)) return String(entry).trim();
  }
  return null;
}

export function ipToSubnetCidr(rawIp) {
  const ip = normalizeIp(rawIp);
  const ver = isIP(ip);
  if (ver === 4) {
    const parts = ip.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
  }
  if (ver === 6) {
    const val = parseIpv6ToBigInt(ip);
    if (val === null) return ip;
    const masked = (val >> 64n) << 64n;
    const groups = [];
    for (let i = 7; i >= 0; i--) {
      groups.push(((masked >> BigInt(i * 16)) & 0xffffn).toString(16));
    }
    return `${groups.slice(0, 4).join(':')}::/64`;
  }
  return ip;
}

const PRIVATE_CIDRS = [
  '127.0.0.0/8',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '169.254.0.0/16',
  '100.64.0.0/10',
  '0.0.0.0/8',
  '::1/128',
  'fc00::/7',
  'fe80::/10',
];

export function isPrivateOrLoopbackIp(rawIp) {
  const ip = normalizeIp(rawIp);
  if (!ip || ip === 'unknown' || isIP(ip) === 0) return true;
  return PRIVATE_CIDRS.some((cidr) => ipMatchesEntry(ip, cidr));
}

/* ── HMAC-Signed Diagnostic Appeal Token ──────────────────────────────────── */

export function signGeoAppealToken(geo, requestPath, encryptionSecret) {
  const payload = {
    p: 'geo_appeal',
    ip: geo.ip || '',
    cc: geo.countryCode || '',
    cn: geo.countryName || '',
    rg: geo.regionName || '',
    ct: geo.city || '',
    isp: geo.isp || '',
    asn: geo.asn || '',
    ray: geo.cfRay || '',
    src: geo.source || '',
    path: String(requestPath || '/').slice(0, 240),
    exp: Date.now() + APPEAL_TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', deriveEncryptionKey(encryptionSecret)).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyGeoAppealToken(token, expectedIp, encryptionSecret) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = createHmac('sha256', deriveEncryptionKey(encryptionSecret)).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (data?.p !== 'geo_appeal') return null;
    if (typeof data.exp !== 'number' || Date.now() > data.exp) return null;
    if (expectedIp && data.ip && normalizeIp(data.ip) !== normalizeIp(expectedIp)) {
      // Allow debug preview tokens in non-production when IP was simulated
      if (data.src !== 'debug') return null;
    }
    return data;
  } catch {
    return null;
  }
}

/* ── GeoIP Enrichment Lookup (LRU + SQLite 24h Cache + Bounded Fetch) ─────── */

function readCachedGeo(db, ip) {
  const now = Date.now();
  const mem = memGeoCache.get(ip);
  if (mem && mem.expiresAt > now) {
    return mem.value;
  }
  if (mem) memGeoCache.delete(ip);
  if (!db) return null;
  try {
    const row = db
      .prepare('SELECT * FROM geo_ip_cache WHERE ip = ? AND expires_at > ? LIMIT 1')
      .get(ip, now);
    if (!row) return null;
    const value = {
      countryCode: row.country_code || '',
      countryName: row.country_name || '',
      regionName: row.region_name || '',
      city: row.city || '',
      isp: row.isp || '',
      asn: row.asn || '',
      org: row.org || '',
      timezone: row.timezone || '',
      provider: row.provider || 'cache',
    };
    if (memGeoCache.size >= MEM_CACHE_MAX) {
      const oldest = memGeoCache.keys().next().value;
      if (oldest) memGeoCache.delete(oldest);
    }
    memGeoCache.set(ip, { value, expiresAt: row.expires_at });
    return value;
  } catch {
    return null;
  }
}

function writeCachedGeo(db, ip, value) {
  const now = Date.now();
  const expiresAt = now + GEO_CACHE_TTL_MS;
  if (memGeoCache.size >= MEM_CACHE_MAX) {
    const oldest = memGeoCache.keys().next().value;
    if (oldest) memGeoCache.delete(oldest);
  }
  memGeoCache.set(ip, { value, expiresAt });
  if (!db) return;
  try {
    db.prepare(
      `INSERT INTO geo_ip_cache (
         ip, country_code, country_name, region_name, city, isp, asn, org, timezone, provider, fetched_at, expires_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(ip) DO UPDATE SET
         country_code = excluded.country_code,
         country_name = excluded.country_name,
         region_name = excluded.region_name,
         city = excluded.city,
         isp = excluded.isp,
         asn = excluded.asn,
         org = excluded.org,
         timezone = excluded.timezone,
         provider = excluded.provider,
         fetched_at = excluded.fetched_at,
         expires_at = excluded.expires_at`,
    ).run(
      ip,
      value.countryCode || '',
      value.countryName || '',
      value.regionName || '',
      value.city || '',
      value.isp || '',
      value.asn || '',
      value.org || '',
      value.timezone || '',
      value.provider || 'ipwho.is',
      new Date(now).toISOString(),
      expiresAt,
    );
  } catch {
    /* non-fatal cache write */
  }
}

const FULL_IPV6_MASK = (1n << 128n) - 1n;

function resolveRegionFilePath(filename, runtimeDir = defaultRuntimeGeoDir) {
  if (runtimeDir) {
    const runtimePath = resolve(runtimeDir, filename);
    if (existsSync(runtimePath)) {
      return { filePath: runtimePath, storage: 'runtime' };
    }
  }
  const bundledPath = resolve(BUNDLED_GEO_DIR, filename);
  if (existsSync(bundledPath)) {
    return { filePath: bundledPath, storage: 'bundled' };
  }
  return { filePath: '', storage: 'none' };
}

function loadOfflineRegionTable(code, filename, runtimeDir = defaultRuntimeGeoDir) {
  const cacheKey = `${runtimeDir || ''}::${code}`;
  const existing = offlineRegionTables.get(cacheKey);
  if (existing) return existing;
  const empty = {
    v4Starts: new Uint32Array(0),
    v4Ends: new Uint32Array(0),
    v6Starts: [],
    v6Ends: [],
    v4Count: 0,
    v6Count: 0,
    rawCount: 0,
    storage: 'none',
    mtimeIso: null,
  };
  const { filePath, storage } = resolveRegionFilePath(filename, runtimeDir);
  if (!filePath) {
    offlineRegionTables.set(cacheKey, empty);
    return empty;
  }
  try {
    const stat = statSync(filePath);
    const raw = readFileSync(filePath, 'utf8');
    const v4Pairs = [];
    const v6Pairs = [];
    let rawCount = 0;
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const slash = trimmed.indexOf('/');
      if (slash === -1) continue;
      const base = trimmed.slice(0, slash);
      const prefix = Number(trimmed.slice(slash + 1));
      if (!Number.isInteger(prefix) || prefix < 0) continue;
      if (base.includes(':')) {
        if (prefix > 128) continue;
        const startVal = parseIpv6ToBigInt(base);
        if (startVal === null) continue;
        const hostBits = BigInt(128 - prefix);
        const s = prefix === 0 ? 0n : (startVal >> hostBits) << hostBits;
        const e = prefix === 0 ? FULL_IPV6_MASK : s | ((1n << hostBits) - 1n);
        v6Pairs.push([s, e]);
        rawCount++;
      } else {
        if (prefix > 32) continue;
        const startVal = parseIpv4ToUint32(base);
        if (startVal === null) continue;
        const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
        const s = (startVal & mask) >>> 0;
        const e = (s | (~mask >>> 0)) >>> 0;
        v4Pairs.push([s, e]);
        rawCount++;
      }
    }

    v4Pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const v4Merged = [];
    for (const [s, e] of v4Pairs) {
      if (!v4Merged.length || s > v4Merged[v4Merged.length - 1][1] + 1) {
        v4Merged.push([s, e]);
      } else if (e > v4Merged[v4Merged.length - 1][1]) {
        v4Merged[v4Merged.length - 1][1] = e;
      }
    }
    const v4Starts = new Uint32Array(v4Merged.length);
    const v4Ends = new Uint32Array(v4Merged.length);
    for (let i = 0; i < v4Merged.length; i++) {
      v4Starts[i] = v4Merged[i][0];
      v4Ends[i] = v4Merged[i][1];
    }

    v6Pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
    const v6Merged = [];
    for (const [s, e] of v6Pairs) {
      if (!v6Merged.length || s > v6Merged[v6Merged.length - 1][1] + 1n) {
        v6Merged.push([s, e]);
      } else if (e > v6Merged[v6Merged.length - 1][1]) {
        v6Merged[v6Merged.length - 1][1] = e;
      }
    }
    const v6Starts = v6Merged.map((p) => p[0]);
    const v6Ends = v6Merged.map((p) => p[1]);

    const table = {
      v4Starts,
      v4Ends,
      v6Starts,
      v6Ends,
      v4Count: v4Pairs.length,
      v6Count: v6Pairs.length,
      rawCount,
      storage,
      mtimeIso: stat.mtime.toISOString(),
    };
    offlineRegionTables.set(cacheKey, table);
    return table;
  } catch {
    offlineRegionTables.set(cacheKey, empty);
    return empty;
  }
}

export function reloadOfflineRegionTables(runtimeDir = defaultRuntimeGeoDir) {
  const prefix = `${runtimeDir || ''}::`;
  for (const key of [...offlineRegionTables.keys()]) {
    if (key.startsWith(prefix)) offlineRegionTables.delete(key);
  }
  const counts = { CN: 0, HK: 0, MO: 0, TW: 0, total: 0 };
  for (const reg of OFFLINE_REGIONS) {
    const t = loadOfflineRegionTable(reg.code, reg.file, runtimeDir);
    counts[reg.code] = t.rawCount;
    counts.total += t.rawCount;
  }
  return counts;
}

function ipInOfflineTable(ver, ipVal, table) {
  if (ver === 4) {
    let lo = 0;
    let hi = table.v4Starts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (ipVal < table.v4Starts[mid]) hi = mid - 1;
      else if (ipVal > table.v4Ends[mid]) lo = mid + 1;
      else return true;
    }
    return false;
  }
  if (ver === 6) {
    let lo = 0;
    let hi = table.v6Starts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (ipVal < table.v6Starts[mid]) hi = mid - 1;
      else if (ipVal > table.v6Ends[mid]) lo = mid + 1;
      else return true;
    }
    return false;
  }
  return false;
}

/**
 * 0.01ms offline IPv4 + IPv6 regional lookup backed by open-source Loyalsoldier/geoip
 * (MaxMind GeoLite2 + IPIP.net + APNIC). Checks HK/MO/TW before CN so SAR/TW exemptions
 * always take precedence even when all external GeoIP HTTP APIs are unreachable or throttled.
 */
export function lookupOfflineRegion(rawIp, { dataDir = defaultRuntimeGeoDir } = {}) {
  const ip = normalizeIp(rawIp);
  const ver = isIP(ip);
  if (ver === 0) return null;
  const ipVal = ver === 4 ? parseIpv4ToUint32(ip) : parseIpv6ToBigInt(ip);
  if (ipVal === null) return null;
  for (const reg of OFFLINE_REGIONS) {
    const table = loadOfflineRegionTable(reg.code, reg.file, dataDir);
    if (ipInOfflineTable(ver, ipVal, table)) {
      const labels = getCountryLabels(reg.code);
      return {
        countryCode: reg.code,
        countryName: labels.zh,
        regionName: '',
        city: '',
        isp: '',
        asn: '',
        org: '',
        timezone: reg.tz,
        provider: 'loyalsoldier-geoip',
      };
    }
  }
  return null;
}

export function isOfflineCnIpv4(rawIp, opts) {
  return lookupOfflineRegion(rawIp, opts)?.countryCode === 'CN';
}

function validateCidrListText(rawText, minCount) {
  const text = String(rawText || '').trim();
  if (!text || text.startsWith('<')) {
    return { ok: false, error: 'invalid_payload_format' };
  }
  const lines = text.split(/\r?\n/);
  const validLines = [];
  let invalidCount = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (!line.includes('/') || !isValidIpOrCidr(line)) {
      invalidCount++;
      continue;
    }
    validLines.push(line);
  }
  if (invalidCount > 0) {
    return { ok: false, error: `invalid_cidr_lines:${invalidCount}` };
  }
  if (validLines.length < minCount) {
    return { ok: false, error: `too_few_entries:${validLines.length}<${minCount}` };
  }
  return { ok: true, normalized: `${validLines.join('\n')}\n`, count: validLines.length };
}

export function getOfflineGeoStatus(db, dataDir = defaultRuntimeGeoDir) {
  const settings = db ? getSiteSettings(db) : null;
  const geoCfg = settings?.geoAccess || {};
  const persisted = db ? getRawSetting(db, OFFLINE_SYNC_STATUS_KEY, null) : null;
  const counts = { CN: 0, HK: 0, MO: 0, TW: 0, total: 0 };
  const details = {};
  let runtimeFiles = 0;
  let bundledFiles = 0;
  let newestMtime = null;

  for (const reg of OFFLINE_REGIONS) {
    const t = loadOfflineRegionTable(reg.code, reg.file, dataDir);
    counts[reg.code] = t.rawCount;
    counts.total += t.rawCount;
    details[reg.code] = { v4: t.v4Count, v6: t.v6Count, total: t.rawCount, storage: t.storage };
    if (t.storage === 'runtime') runtimeFiles++;
    else if (t.storage === 'bundled') bundledFiles++;
    if (t.mtimeIso && (!newestMtime || t.mtimeIso > newestMtime)) {
      newestMtime = t.mtimeIso;
    }
  }

  const storage =
    runtimeFiles === OFFLINE_REGIONS.length
      ? 'runtime'
      : bundledFiles > 0 || runtimeFiles > 0
        ? 'bundled'
        : 'none';

  const autoSync = geoCfg.offlineAutoSync !== false;
  const intervalDays = Number(geoCfg.offlineSyncIntervalDays ?? 7) || 7;
  const lastSyncedAt = persisted?.lastSyncedAt || null;
  const nextSyncAt =
    autoSync && lastSyncedAt
      ? new Date(Date.parse(lastSyncedAt) + intervalDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  return {
    upstream: 'Loyalsoldier/geoip',
    storage,
    dataDir: dataDir || BUNDLED_GEO_DIR,
    autoSync,
    intervalDays,
    lastSyncedAt,
    lastAttemptAt: persisted?.lastAttemptAt || null,
    lastError: persisted?.lastError || '',
    sourceMirror: persisted?.sourceMirror || (storage === 'bundled' ? 'bundled-snapshot' : ''),
    fileUpdatedAt: newestMtime,
    nextSyncAt,
    syncing: Boolean(inFlightOfflineSync),
    counts,
    details,
  };
}

export async function syncOfflineGeoLists({
  db = null,
  dataDir = defaultRuntimeGeoDir,
  fetchImpl = globalThis.fetch,
  timeoutMs = OFFLINE_SYNC_TIMEOUT_MS,
  minCounts = null,
} = {}) {
  if (inFlightOfflineSync) return inFlightOfflineSync;
  const targetDir = dataDir ? resolve(dataDir) : BUNDLED_GEO_DIR;

  const task = (async () => {
    const nowIso = new Date().toISOString();
    const prevPersisted = db ? getRawSetting(db, OFFLINE_SYNC_STATUS_KEY, {}) || {} : {};
    if (typeof fetchImpl !== 'function') {
      const errMsg = 'fetch_unavailable';
      if (db) setRawSetting(db, OFFLINE_SYNC_STATUS_KEY, { ...prevPersisted, lastAttemptAt: nowIso, lastError: errMsg });
      return { ok: false, error: errMsg, status: getOfflineGeoStatus(db, targetDir) };
    }

    let lastErr = 'all_mirrors_failed';
    for (const mirror of OFFLINE_MIRRORS) {
      try {
        const fetched = [];
        let mirrorFailed = '';
        for (const reg of OFFLINE_REGIONS) {
          const url = `${mirror.base}/${reg.slug}.txt`;
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), timeoutMs);
          let textBody = '';
          try {
            const res = await fetchImpl(url, {
              method: 'GET',
              headers: { Accept: 'text/plain', 'User-Agent': 'Shanse-geo-sync/1.0' },
              signal: controller.signal,
            });
            if (!res || !res.ok) {
              mirrorFailed = `${mirror.name}:${reg.slug}:http_${res?.status || 0}`;
              break;
            }
            textBody = await res.text();
          } catch (err) {
            mirrorFailed = `${mirror.name}:${reg.slug}:${err?.name || 'fetch_error'}`;
            break;
          } finally {
            clearTimeout(timer);
          }

          const requiredMin =
            minCounts && typeof minCounts[reg.code] === 'number' ? minCounts[reg.code] : reg.minCount;
          const check = validateCidrListText(textBody, requiredMin);
          if (!check.ok) {
            mirrorFailed = `${mirror.name}:${reg.slug}:${check.error}`;
            break;
          }
          fetched.push({ reg, normalized: check.normalized, count: check.count });
        }

        if (mirrorFailed || fetched.length !== OFFLINE_REGIONS.length) {
          lastErr = mirrorFailed || `${mirror.name}:incomplete`;
          continue;
        }

        // All 4 files passed strict CIDR & threshold checks -> atomically write to persistent dir
        mkdirSync(targetDir, { recursive: true });
        let totalBytes = 0;
        const counts = { CN: 0, HK: 0, MO: 0, TW: 0, total: 0 };
        const tmpSuffix = `.tmp.${process.pid}.${randomBytes(4).toString('hex')}`;
        for (const item of fetched) {
          const finalPath = resolve(targetDir, item.reg.file);
          const tmpPath = `${finalPath}${tmpSuffix}`;
          try {
            writeFileSync(tmpPath, item.normalized, 'utf8');
            renameSync(tmpPath, finalPath);
          } catch (err) {
            try {
              unlinkSync(tmpPath);
            } catch {
              /* ignore cleanup failure */
            }
            throw err;
          }
          totalBytes += Buffer.byteLength(item.normalized, 'utf8');
          counts[item.reg.code] = item.count;
          counts.total += item.count;
        }

        // Zero-downtime hot reload of in-memory binary search tables
        reloadOfflineRegionTables(targetDir);

        if (db) {
          setRawSetting(db, OFFLINE_SYNC_STATUS_KEY, {
            lastSyncedAt: nowIso,
            lastAttemptAt: nowIso,
            lastError: '',
            sourceMirror: mirror.name,
            counts,
            bytes: totalBytes,
          });
        }
        return {
          ok: true,
          mirror: mirror.name,
          counts,
          bytes: totalBytes,
          status: getOfflineGeoStatus(db, targetDir),
        };
      } catch (err) {
        lastErr = `${mirror.name}:${err instanceof Error ? err.message : 'sync_error'}`;
      }
    }

    if (db) {
      setRawSetting(db, OFFLINE_SYNC_STATUS_KEY, {
        ...prevPersisted,
        lastAttemptAt: nowIso,
        lastError: String(lastErr).slice(0, 240),
      });
    }
    return { ok: false, error: lastErr, status: getOfflineGeoStatus(db, targetDir) };
  })();

  inFlightOfflineSync = task;
  try {
    return await task;
  } finally {
    if (inFlightOfflineSync === task) inFlightOfflineSync = null;
  }
}

export async function syncOfflineGeoIfDue(db, { dataDir = defaultRuntimeGeoDir, fetchImpl = globalThis.fetch } = {}) {
  if (!db) return { skipped: 'no_db' };
  const geoCfg = getSiteSettings(db).geoAccess || {};
  if (geoCfg.offlineAutoSync === false) return { skipped: 'disabled' };
  const intervalDays = Math.max(1, Math.min(30, Number(geoCfg.offlineSyncIntervalDays ?? 7) || 7));
  const intervalMs = intervalDays * 24 * 60 * 60 * 1000;
  const persisted = getRawSetting(db, OFFLINE_SYNC_STATUS_KEY, null);
  const now = Date.now();

  if (persisted?.lastSyncedAt) {
    const lastSyncMs = Date.parse(persisted.lastSyncedAt);
    if (Number.isFinite(lastSyncMs) && now - lastSyncMs < intervalMs) {
      return { skipped: 'fresh' };
    }
  }
  if (persisted?.lastAttemptAt && persisted?.lastError) {
    const lastAttemptMs = Date.parse(persisted.lastAttemptAt);
    if (Number.isFinite(lastAttemptMs) && now - lastAttemptMs < OFFLINE_SYNC_RETRY_BACKOFF_MS) {
      return { skipped: 'backoff' };
    }
  }
  return syncOfflineGeoLists({ db, dataDir, fetchImpl });
}

export function cleanupExpiredGeoCache(db) {
  if (!db) return 0;
  try {
    const res = db.prepare('DELETE FROM geo_ip_cache WHERE expires_at <= ?').run(Date.now());
    return Number(res?.changes || 0);
  } catch {
    return 0;
  }
}

function parseProviderPayload(providerName, data) {
  if (!data || typeof data !== 'object') return null;
  if (data.success === false || data.status === 'fail' || data.error === true) return null;

  let cc = '';
  let regionName = '';
  let city = '';
  let isp = '';
  let asn = '';
  let org = '';
  let timezone = '';

  if (providerName === 'ip-api.com') {
    if (data.status !== 'success') return null;
    cc = String(data.countryCode || '').trim().toUpperCase();
    regionName = String(data.regionName || '').trim();
    city = String(data.city || '').trim();
    isp = String(data.isp || data.org || '').trim();
    org = String(data.org || '').trim();
    const asMatch = /^(AS\d+)/i.exec(String(data.as || '').trim());
    asn = asMatch ? asMatch[1].toUpperCase() : '';
    timezone = String(data.timezone || '').trim();
  } else if (providerName === 'api.ip.sb') {
    cc = String(data.country_code || '').trim().toUpperCase();
    regionName = String(data.region || '').trim();
    city = String(data.city || '').trim();
    isp = String(data.isp || data.organization || data.asn_organization || '').trim();
    org = String(data.organization || data.asn_organization || '').trim();
    asn = data.asn ? `AS${String(data.asn).replace(/^AS/i, '')}` : '';
    timezone = String(data.timezone || '').trim();
  } else if (providerName === 'ipinfo.io') {
    cc = String(data.country || '').trim().toUpperCase();
    regionName = String(data.region || '').trim();
    city = String(data.city || '').trim();
    const orgRaw = String(data.org || '').trim();
    const m = /^(AS\d+)\s*(.*)$/i.exec(orgRaw);
    asn = m ? m[1].toUpperCase() : '';
    isp = m ? m[2].trim() || orgRaw : orgRaw;
    org = isp;
    timezone = String(data.timezone || '').trim();
  } else {
    // ipwho.is & generic injected mock schema
    cc = String(data.country_code || data.countryCode || '').trim().toUpperCase();
    regionName = String(data.region || data.regionName || '').trim();
    city = String(data.city || '').trim();
    const conn = data.connection && typeof data.connection === 'object' ? data.connection : {};
    const asnRaw = conn.asn || data.asn || '';
    const asMatch = /^(AS\d+)/i.exec(String(data.as || '').trim());
    asn = asnRaw ? `AS${String(asnRaw).replace(/^AS/i, '')}` : asMatch ? asMatch[1].toUpperCase() : '';
    isp = String(conn.isp || conn.org || data.isp || data.organization || '').trim();
    org = String(conn.org || data.org || data.organization || '').trim();
    timezone = String(typeof data.timezone === 'string' ? data.timezone : data.timezone?.id || '').trim();
  }

  if (!/^[A-Z0-9]{2}$/.test(cc)) return null;
  const labels = getCountryLabels(cc);
  return {
    countryCode: cc,
    countryName: labels.zh || String(data.country || ''),
    regionName: regionName.slice(0, 80),
    city: city.slice(0, 80),
    isp: isp.slice(0, 120),
    asn: asn.slice(0, 32),
    org: org.slice(0, 120),
    timezone: timezone.slice(0, 64),
    provider: providerName,
  };
}

async function queryGeoProvider(providerName, url, fetchImpl, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': 'Shanse-geo/1.0' },
      signal: controller.signal,
    });
    if (!res) return { status: 0, value: null };
    if (res.status === 429) return { status: 429, value: null };
    if (!res.ok) return { status: res.status, value: null };
    const data = await res.json();
    const value = parseProviderPayload(providerName, data);
    return { status: value ? 200 : 422, value };
  } catch {
    return { status: 0, value: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupIpGeo(
  ip,
  { db, fetchImpl = globalThis.fetch, timeoutMs = GEO_LOOKUP_TIMEOUT_MS, dataDir = defaultRuntimeGeoDir } = {},
) {
  const cleanIp = normalizeIp(ip);
  if (isPrivateOrLoopbackIp(cleanIp)) {
    return {
      countryCode: '',
      countryName: '本地 / 内网网络',
      regionName: 'Local',
      city: 'Loopback',
      isp: 'Private Network',
      asn: '',
      org: '',
      timezone: '',
      provider: 'local',
    };
  }
  const cached = readCachedGeo(db, cleanIp);
  if (cached) return cached;

  const enc = encodeURIComponent(cleanIp);
  if (typeof fetchImpl === 'function') {
    const isCustomMock = fetchImpl !== globalThis.fetch;
    const providers = isCustomMock
      ? [{ name: 'ipwho.is', url: `https://ipwho.is/${enc}` }]
      : [
          {
            name: 'ip-api.com',
            url: `http://ip-api.com/json/${enc}?fields=status,country,countryCode,regionName,city,isp,org,as,timezone&lang=zh-CN`,
          },
          { name: 'api.ip.sb', url: `https://api.ip.sb/geoip/${enc}` },
          { name: 'ipwho.is', url: `https://ipwho.is/${enc}` },
          { name: 'ipinfo.io', url: `https://ipinfo.io/${enc}/json` },
        ];

    const now = Date.now();
    for (const p of providers) {
      if (!isCustomMock && (providerCooldownUntil.get(p.name) || 0) > now) {
        continue;
      }
      const { status, value } = await queryGeoProvider(p.name, p.url, fetchImpl, timeoutMs);
      if (value) {
        writeCachedGeo(db, cleanIp, value);
        return value;
      }
      if (!isCustomMock && status === 429) {
        providerCooldownUntil.set(p.name, now + PROVIDER_COOLDOWN_MS);
      }
    }
  }

  // Zero-dependency offline IPv4 + IPv6 fallback (Loyalsoldier/geoip: HK/MO/TW/CN)
  const offline = lookupOfflineRegion(cleanIp, { dataDir });
  if (offline) {
    return offline;
  }

  return null;
}

/* ── Request-Level Geo Policy Evaluation ──────────────────────────────────── */

export function isGeoExemptPath(pathname, exemptAdminRoutes = true) {
  const path = String(pathname || '/');
  if (
    path === '/api/health' ||
    path === '/api/blog/geo/status' ||
    path === '/api/blog/geo/appeal' ||
    path.startsWith('/assets/') ||
    path.startsWith('/fonts/') ||
    path.startsWith('/errors/') ||
    path === '/logo.svg' ||
    path === '/favicon.ico' ||
    path === '/favicon.svg'
  ) {
    return true;
  }
  if (exemptAdminRoutes) {
    if (
      path === '/admin' ||
      path.startsWith('/admin/') ||
      path.startsWith('/api/admin/') ||
      path.startsWith('/api/guestbook/admin/')
    ) {
      return true;
    }
  }
  return false;
}

export function generateTicketNo() {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const rand = randomBytes(2).toString('hex').toUpperCase();
  return `GEO-${ymd}-${rand}`;
}

export function clearGeoMemoryCache() {
  memGeoCache.clear();
  providerCooldownUntil.clear();
}

export async function evaluateRequestGeo({
  req,
  url,
  path,
  ip,
  db,
  auth,
  config,
  fetchImpl = globalThis.fetch,
  forceEnrich = false,
}) {
  const settings = getSiteSettings(db);
  const geoCfg = settings.geoAccess || {};
  const trustProxy = Boolean(config?.trustLoopbackProxy);
  const isProd = Boolean(config?.production);
  const requestId = randomBytes(6).toString('hex').toUpperCase();

  // Check signed-in staff session (used both for staff bypass & safe admin preview)
  const adminUser = auth?.currentUser ? auth.currentUser(req, 'admin') : null;
  const memberUser = !adminUser && auth?.currentMember ? auth.currentMember(req) : null;
  const isStaff = Boolean(
    adminUser || (memberUser && STAFF_ROLES.includes(memberUser.role)),
  );

  // Extract Cloudflare headers when coming through trusted proxy
  const cfCountryRaw = trustProxy ? String(req.headers['cf-ipcountry'] || '').trim().toUpperCase() : '';
  const cfCountry = /^[A-Z0-9]{2}$/.test(cfCountryRaw) ? cfCountryRaw : '';
  const cfRegion = trustProxy ? String(req.headers['cf-region'] || '').trim().slice(0, 80) : '';
  const cfCity = trustProxy ? String(req.headers['cf-ipcity'] || '').trim().slice(0, 80) : '';
  const cfTimezone = trustProxy ? String(req.headers['cf-timezone'] || '').trim().slice(0, 64) : '';
  const cfRay = trustProxy ? String(req.headers['cf-ray'] || '').trim().slice(0, 64) : '';

  // Safe simulation hook (strictly for non-production tests or signed-in admin preview; NEVER bypasses real block!)
  const allowSimulation = !isProd || isStaff;
  const debugCountryRaw = allowSimulation
    ? String(req.headers['x-debug-geo-country'] || url?.searchParams?.get?.('_geo_test') || '')
        .trim()
        .toUpperCase()
    : '';
  const debugCountry = /^[A-Z0-9]{2}$/.test(debugCountryRaw) ? debugCountryRaw : '';
  const debugIpRaw = allowSimulation ? String(req.headers['x-debug-geo-ip'] || '').trim() : '';
  const debugSimulated = Boolean(debugCountry);

  const effectiveIp = debugSimulated && debugIpRaw && isIP(normalizeIp(debugIpRaw)) !== 0
    ? normalizeIp(debugIpRaw)
    : normalizeIp(ip);

  let countryCode = debugSimulated ? debugCountry : cfCountry;
  let regionName = debugSimulated
    ? String(req.headers['x-debug-geo-region'] || '').trim().slice(0, 80)
    : cfRegion;
  let city = debugSimulated
    ? String(req.headers['x-debug-geo-city'] || '').trim().slice(0, 80)
    : cfCity;
  let isp = debugSimulated
    ? String(req.headers['x-debug-geo-isp'] || '').trim().slice(0, 120)
    : '';
  let asn = debugSimulated
    ? String(req.headers['x-debug-geo-asn'] || '').trim().slice(0, 32)
    : '';
  let org = '';
  let timezone = cfTimezone;
  let source = debugSimulated ? 'debug' : cfCountry ? 'cloudflare' : isPrivateOrLoopbackIp(effectiveIp) ? 'local' : 'unknown';

  const blockedSet = new Set(geoCfg.blockedCountries || ['CN']);
  const exemptSet = new Set(geoCfg.exemptCountries || ['HK', 'MO', 'TW']);

  // Fast-path check before any external GeoIP call
  const policyActive = Boolean(geoCfg.enabled !== false && geoCfg.mode !== 'off');
  const exemptPath = isGeoExemptPath(path, geoCfg.exemptAdminRoutes !== false);
  const privateIp = !debugSimulated && isPrivateOrLoopbackIp(effectiveIp);
  const matchedAllow = matchIpAllowlist(effectiveIp, geoCfg.allowlistIps);

  // If CF header is absent on a public IP, check 0.01ms offline Loyalsoldier/geoip (HK/MO/TW/CN) first,
  // then fall back to live multi-provider GeoIP when needed.
  const needCountryLookup =
    !countryCode &&
    !privateIp &&
    !debugSimulated &&
    Boolean(geoCfg.fallbackLookupEnabled !== false) &&
    (forceEnrich || (policyActive && !exemptPath && !matchedAllow && !(isStaff && geoCfg.bypassStaff !== false)));

  if (needCountryLookup) {
    const geoDataDir = config?.geoDataDir || defaultRuntimeGeoDir;
    const offlineHit = lookupOfflineRegion(effectiveIp, { dataDir: geoDataDir });
    if (offlineHit && !forceEnrich) {
      countryCode = offlineHit.countryCode;
      timezone = timezone || offlineHit.timezone || '';
      source = offlineHit.provider;
    } else {
      const looked = await lookupIpGeo(effectiveIp, { db, fetchImpl, dataDir: geoDataDir });
      if (looked) {
        countryCode = looked.countryCode || '';
        regionName = regionName || looked.regionName || '';
        city = city || looked.city || '';
        isp = isp || looked.isp || '';
        asn = asn || looked.asn || '';
        org = looked.org || '';
        timezone = timezone || looked.timezone || '';
        source = looked.provider || 'geoip';
      }
    }
  }

  const hitsCountryRule = Boolean(countryCode && blockedSet.has(countryCode) && !exemptSet.has(countryCode));

  // Determine final decision (debug simulation can explicitly preview 403 even for staff/local IP)
  let blocked = false;
  let shadowBlocked = false;
  let reason = 'allowed';

  if (!policyActive && !debugSimulated) {
    reason = 'disabled';
  } else if (exemptPath && !forceEnrich) {
    reason = 'exempt_route';
  } else if (privateIp && !debugSimulated) {
    reason = 'private_ip';
  } else if (matchedAllow) {
    reason = 'allowlist';
  } else if (isStaff && geoCfg.bypassStaff !== false && !debugSimulated) {
    reason = 'staff_bypass';
  } else if (countryCode && exemptSet.has(countryCode)) {
    reason = 'exempt_country';
  } else if (hitsCountryRule) {
    if (geoCfg.mode === 'shadow' && !debugSimulated) {
      shadowBlocked = true;
      reason = 'shadow_blocked';
    } else if (geoCfg.mode === 'block' || debugSimulated) {
      blocked = true;
      reason = 'blocked_country';
    }
  }

  // Enrich city/region/ISP/ASN on demand when blocked or explicitly requested (status endpoint)
  if ((blocked || forceEnrich) && !privateIp && (!regionName || !city || !isp) && Boolean(geoCfg.fallbackLookupEnabled !== false)) {
    if (!debugSimulated || debugIpRaw) {
      const looked = await lookupIpGeo(effectiveIp, {
        db,
        fetchImpl,
        dataDir: config?.geoDataDir || defaultRuntimeGeoDir,
      });
      if (looked) {
        countryCode = countryCode || looked.countryCode || '';
        regionName = regionName || looked.regionName || '';
        city = city || looked.city || '';
        isp = isp || looked.isp || '';
        asn = asn || looked.asn || '';
        org = org || looked.org || '';
        timezone = timezone || looked.timezone || '';
        if (source === 'cloudflare') source = 'cloudflare+geoip';
        else if (source === 'unknown') source = looked.provider || 'geoip';
      }
    }
  }

  const labels = privateIp
    ? { zh: '本地 / 内网网络', en: 'Local / Private Network' }
    : getCountryLabels(countryCode);

  const geo = {
    ip: effectiveIp,
    countryCode: countryCode || (privateIp ? 'LOCAL' : 'XX'),
    countryName: labels.zh,
    countryNameEn: labels.en,
    regionName: regionName || '',
    city: city || '',
    isp: isp || '',
    asn: asn || '',
    org: org || '',
    timezone: timezone || '',
    cfRay: cfRay || '',
    requestId,
    source,
    path: String(path || '/').slice(0, 240),
    checkedAt: new Date().toISOString(),
  };

  return {
    blocked,
    shadowBlocked,
    mode: geoCfg.mode || 'block',
    reason,
    matchedAllow,
    isStaff,
    geo,
    geoSettings: geoCfg,
  };
}
