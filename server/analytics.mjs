import { ApiError, text } from './http-utils.mjs';
import { getRawSetting, getSecretSetting, getSiteSettings, setRawSetting } from './settings.mjs';

const STATS_CACHE_KEY = 'cache:analytics_stats_snapshot';
const UMAMI_START_AT = 1000000000000;
const MAX_SAFE_INT = Number.MAX_SAFE_INTEGER;

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseSafeCount(value) {
  let n = value;
  if (typeof n === 'string' && /^[0-9]+$/.test(n)) {
    n = Number(n);
  }
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0 || n > MAX_SAFE_INT) {
    throw new Error('统计数值必须是非负安全整数');
  }
  return n;
}

function parseCountryCode(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^[A-Za-z]{2}$/.test(value)) {
    throw new Error('国家/地区代码无效');
  }
  return value.toUpperCase();
}

/**
 * 与 scripts/refresh-stats.py 和 src/hooks/useStats.ts 保持 100% 一致的严格整数与合计校验契约。
 */
export function buildStatsPayload(summary, countries, active, breakdown, nowMs = Date.now()) {
  if (!summary || typeof summary !== 'object' || !Array.isArray(countries) || !Array.isArray(breakdown)) {
    throw new Error('Umami 响应结构无效');
  }
  const visitors = parseSafeCount(summary.visitors);
  const pageviews = parseSafeCount(summary.pageviews);
  let activeVal = active;
  if (activeVal && typeof activeVal === 'object') {
    activeVal = 'count' in activeVal ? activeVal.count : activeVal.visitors;
  }
  const activeCount = parseSafeCount(activeVal ?? 0);

  const totals = new Map();
  for (const row of breakdown) {
    if (!row || typeof row !== 'object') {
      throw new Error('地区明细结构无效');
    }
    const code = parseCountryCode(row.country);
    const prev = totals.get(code) ?? 0;
    totals.set(code, parseSafeCount(prev + parseSafeCount(row.views)));
  }

  let sum = 0;
  for (const v of totals.values()) sum += v;
  if (sum !== pageviews) {
    throw new Error(`地区浏览量合计 (${sum}) 与总浏览量 (${pageviews}) 不一致`);
  }

  const countryViews = [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] ?? '').localeCompare(b[0] ?? ''))
    .map(([code, views]) => ({ code, views }));

  return {
    active: activeCount,
    visitors,
    countries: parseSafeCount(countries.length),
    pageviews,
    updatedAt: Math.floor(nowMs / 1000),
    countryViews,
  };
}

export function isValidCachedStats(d) {
  if (!d || typeof d !== 'object') return false;
  if (![d.visitors, d.countries, d.pageviews].every((v) => Number.isSafeInteger(v) && v >= 0)) {
    return false;
  }
  if (d.updatedAt !== null && (!Number.isSafeInteger(d.updatedAt) || d.updatedAt <= 0)) {
    return false;
  }
  if (!Array.isArray(d.countryViews)) return false;
  let sum = 0;
  const seen = new Set();
  for (const row of d.countryViews) {
    if (!row || typeof row !== 'object') return false;
    if (row.code !== null && (typeof row.code !== 'string' || !/^[A-Z]{2}$/.test(row.code))) return false;
    if (!Number.isSafeInteger(row.views) || row.views < 0 || seen.has(row.code)) return false;
    seen.add(row.code);
    sum += row.views;
  }
  return sum === d.pageviews;
}

export function normalizeScriptUrl(raw, max = 512) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.length > max || /[\u0000-\u001f\u007f"'<>\s]/.test(s)) {
    throw new ApiError(400, 'invalid_analytics_url');
  }
  if (s.startsWith('/') && !s.startsWith('//')) {
    return s;
  }
  try {
    const parsed = new URL(s);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new ApiError(400, 'invalid_analytics_url');
    }
    return parsed.toString();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, 'invalid_analytics_url');
  }
}

export function normalizeApiBaseUrl(raw, max = 512) {
  const s = String(raw ?? '').trim().replace(/\/+$/, '');
  if (!s) return '';
  if (s.length > max || /[\u0000-\u001f\u007f]/.test(s)) {
    throw new ApiError(400, 'invalid_umami_api_base');
  }
  try {
    const parsed = new URL(s);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new ApiError(400, 'invalid_umami_api_base');
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, 'invalid_umami_api_base');
  }
}

function normalizeWebsiteId(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.length > 128 || /[\u0000-\u001f\u007f"'<>`\s]/.test(s)) {
    throw new ApiError(400, 'invalid_website_id');
  }
  return s;
}

function normalizeDomains(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.length > 256 || /[\u0000-\u001f\u007f"'<>`\s]/.test(s)) {
    throw new ApiError(400, 'invalid_domains');
  }
  return s;
}

export function sanitizeAnalyticsSettings(input, current) {
  const cur = current || {};
  const provider = input.provider !== undefined ? String(input.provider) : cur.provider || 'umami';
  if (!['umami', 'custom', 'none'].includes(provider)) {
    throw new ApiError(400, 'invalid_analytics_provider');
  }
  const statsMode = input.statsMode !== undefined ? String(input.statsMode) : cur.statsMode || 'static_json';
  if (!['static_json', 'umami_api'].includes(statsMode)) {
    throw new ApiError(400, 'invalid_stats_mode');
  }
  const syncIntervalSeconds =
    input.syncIntervalSeconds !== undefined
      ? Number(input.syncIntervalSeconds)
      : Number(cur.syncIntervalSeconds ?? 60);
  if (!Number.isInteger(syncIntervalSeconds) || syncIntervalSeconds < 30 || syncIntervalSeconds > 3600) {
    throw new ApiError(400, 'invalid_sync_interval');
  }

  return {
    enabled: Boolean(input.enabled ?? cur.enabled ?? true),
    provider,
    scriptUrl: input.scriptUrl !== undefined ? normalizeScriptUrl(input.scriptUrl) : cur.scriptUrl || '',
    websiteId: input.websiteId !== undefined ? normalizeWebsiteId(input.websiteId) : cur.websiteId || '',
    recorderEnabled: Boolean(input.recorderEnabled ?? cur.recorderEnabled ?? false),
    recorderUrl: input.recorderUrl !== undefined ? normalizeScriptUrl(input.recorderUrl) : cur.recorderUrl || '',
    domains: input.domains !== undefined ? normalizeDomains(input.domains) : cur.domains || '',
    customHeadHtml:
      input.customHeadHtml !== undefined
        ? String(input.customHeadHtml ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 8000)
        : cur.customHeadHtml || '',
    respectAdminIgnore: Boolean(input.respectAdminIgnore ?? cur.respectAdminIgnore ?? false),
    statsMode,
    umamiApiBase: input.umamiApiBase !== undefined ? normalizeApiBaseUrl(input.umamiApiBase) : cur.umamiApiBase || '',
    umamiApiWebsiteId:
      input.umamiApiWebsiteId !== undefined
        ? normalizeWebsiteId(input.umamiApiWebsiteId)
        : cur.umamiApiWebsiteId || '',
    syncIntervalSeconds,
  };
}

function buildUmamiTagList(analytics) {
  const tags = [];
  if (analytics.provider === 'umami' && analytics.websiteId) {
    if (analytics.scriptUrl) {
      const attrs = {
        src: analytics.scriptUrl,
        'data-website-id': analytics.websiteId,
      };
      if (analytics.domains) attrs['data-domains'] = analytics.domains;
      tags.push(attrs);
    }
    if (analytics.recorderEnabled && analytics.recorderUrl) {
      tags.push({
        src: analytics.recorderUrl,
        'data-website-id': analytics.websiteId,
      });
    }
  }
  return tags;
}

function renderScriptTag(attrs) {
  const parts = Object.entries(attrs).map(([k, v]) => `${k}="${escapeAttr(v)}"`);
  return `<script defer ${parts.join(' ')}></script>`;
}

/**
 * 构建要注入 HTML <body> 尾部的统计脚本片段。
 * 当启用 respectAdminIgnore 时，通过极简内联守卫跳过已登录管理员浏览器的探针加载。
 */
export function buildAnalyticsInjectHtml(analytics) {
  if (!analytics || !analytics.enabled || analytics.provider === 'none') {
    return '';
  }

  const umamiTags = buildUmamiTagList(analytics);
  const customHtml = String(analytics.customHeadHtml || '').trim();
  if (!umamiTags.length && !customHtml) {
    return '';
  }

  if (!analytics.respectAdminIgnore) {
    return [...umamiTags.map(renderScriptTag), customHtml].filter(Boolean).join('\n    ');
  }

  // Respect admin browser opt-out: dynamically mount Umami scripts only when localStorage marker is absent.
  const chunks = [];
  if (umamiTags.length) {
    const payload = JSON.stringify(umamiTags).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
    chunks.push(
      `<script>(function(){try{if(localStorage.getItem('wwwss-admin-browser')==='1'||localStorage.getItem('umami.disabled')==='1')return;}catch(e){}` +
        `var list=${payload};for(var i=0;i<list.length;i++){var s=document.createElement('script');s.defer=true;` +
        `var item=list[i];for(var k in item){s.setAttribute(k,item[k]);}document.body.appendChild(s);}})();</script>`,
    );
  }
  if (customHtml) {
    chunks.push(customHtml);
  }
  return chunks.join('\n    ');
}

export async function fetchUmamiStats({ apiBase, websiteId, token, fetchImpl = globalThis.fetch, nowMs = Date.now() }) {
  const cleanBase = normalizeApiBaseUrl(apiBase);
  const cleanId = normalizeWebsiteId(websiteId);
  const cleanToken = String(token ?? '').trim();
  if (!cleanBase) throw new Error('请先填写 Umami API 根地址');
  if (!cleanId) throw new Error('请先填写 Website ID');
  if (!cleanToken || /[\r\n]/.test(cleanToken)) throw new Error('请先填写有效的 Umami API Token');

  const parsed = new URL(cleanBase);
  const isCloud = parsed.hostname === 'api.umami.is' || parsed.hostname.endsWith('.umami.is');
  const headers = isCloud
    ? { 'x-umami-api-key': cleanToken, Accept: 'application/json' }
    : { Authorization: `Bearer ${cleanToken}`, Accept: 'application/json' };

  const siteBase = `${cleanBase}/api/websites/${encodeURIComponent(cleanId)}`;
  const period = new URLSearchParams({
    startAt: String(UMAMI_START_AT),
    endAt: String(nowMs),
  });

  async function fetchJson(endpoint, extraParams = null) {
    const qs = extraParams ? `?${new URLSearchParams(extraParams).toString()}` : '';
    const targetUrl = `${siteBase}${endpoint}${qs}`;
    let response;
    try {
      response = await fetchImpl(targetUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8000),
      });
    } catch (err) {
      throw new Error(`无法连接 Umami 服务（${parsed.host}）：${String(err?.message || 'network_error')}`);
    }
    if (!response.ok) {
      throw new Error(`Umami API 返回 HTTP ${response.status}（${endpoint}）`);
    }
    try {
      return await response.json();
    } catch {
      throw new Error(`Umami API 响应不是合法 JSON（${endpoint}）`);
    }
  }

  const [summary, countries, active, breakdown] = await Promise.all([
    fetchJson('/stats', period),
    fetchJson('/metrics', { startAt: String(UMAMI_START_AT), endAt: String(nowMs), type: 'country' }),
    fetchJson('/active'),
    fetchJson('/breakdown', {
      startAt: String(UMAMI_START_AT),
      endAt: String(nowMs),
      fields: JSON.stringify(['country']),
    }),
  ]);

  return buildStatsPayload(summary, countries, active, breakdown, nowMs);
}

export function createAnalyticsService({ db, encryptionSecret, fetchImpl = null }) {
  let cachedStats = null;
  let lastSyncedAt = null;
  let lastAttemptAt = 0;
  let lastError = null;
  let inflight = null;

  // Hydrate last known valid snapshot from SQLite on boot
  const savedSnapshot = getRawSetting(db, STATS_CACHE_KEY, null);
  if (savedSnapshot && isValidCachedStats(savedSnapshot)) {
    cachedStats = savedSnapshot;
    lastSyncedAt = savedSnapshot.updatedAt ? new Date(savedSnapshot.updatedAt * 1000).toISOString() : null;
  }

  function resolveEffectiveConfig(override = null) {
    const saved = getSiteSettings(db).analytics;
    const savedToken = getSecretSetting(db, 'umamiApiToken', encryptionSecret);
    if (!override) {
      return {
        apiBase: saved.umamiApiBase,
        websiteId: saved.umamiApiWebsiteId || saved.websiteId,
        token: savedToken,
      };
    }
    return {
      apiBase: override.umamiApiBase !== undefined ? override.umamiApiBase : saved.umamiApiBase,
      websiteId:
        (override.umamiApiWebsiteId !== undefined ? override.umamiApiWebsiteId : saved.umamiApiWebsiteId) ||
        (override.websiteId !== undefined ? override.websiteId : saved.websiteId),
      token: typeof override.apiToken === 'string' && override.apiToken.trim() ? override.apiToken.trim() : savedToken,
    };
  }

  async function syncNow(override = null) {
    if (inflight && !override) return inflight;
    const run = (async () => {
      const started = Date.now();
      lastAttemptAt = started;
      const cfg = resolveEffectiveConfig(override);
      try {
        const stats = await fetchUmamiStats({
          apiBase: cfg.apiBase,
          websiteId: cfg.websiteId,
          token: cfg.token,
          fetchImpl: fetchImpl || globalThis.fetch,
          nowMs: Date.now(),
        });
        cachedStats = stats;
        lastSyncedAt = new Date().toISOString();
        lastError = null;
        setRawSetting(db, STATS_CACHE_KEY, stats, false);
        return { stats, latencyMs: Date.now() - started };
      } catch (err) {
        const msg = text(String(err?.message || 'sync_failed'), 240, { allowEmpty: true }) || 'sync_failed';
        lastError = msg;
        throw err;
      } finally {
        if (!override) inflight = null;
      }
    })();
    if (!override) inflight = run;
    return run;
  }

  function syncIfDue() {
    const analytics = getSiteSettings(db).analytics;
    if (!analytics || analytics.statsMode !== 'umami_api') return;
    if (!analytics.umamiApiBase || !(analytics.umamiApiWebsiteId || analytics.websiteId)) return;
    const intervalMs = Math.max(30, Number(analytics.syncIntervalSeconds) || 60) * 1000;
    if (Date.now() - lastAttemptAt < intervalMs) return;
    void syncNow().catch(() => {});
  }

  function getCachedStats() {
    return cachedStats;
  }

  function getStatus() {
    return {
      lastSyncedAt,
      lastError,
      cachedSummary: cachedStats
        ? {
            visitors: cachedStats.visitors,
            pageviews: cachedStats.pageviews,
            countries: cachedStats.countries,
            active: cachedStats.active ?? 0,
            updatedAt: cachedStats.updatedAt,
          }
        : null,
    };
  }

  return {
    syncNow,
    syncIfDue,
    getCachedStats,
    getStatus,
  };
}
