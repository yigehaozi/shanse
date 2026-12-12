import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';
import {
  cleanupExpiredGeoCache,
  clearGeoMemoryCache,
  getCountryLabels,
  ipMatchesEntry,
  ipToSubnetCidr,
  isPrivateOrLoopbackIp,
  isValidIpOrCidr,
  lookupOfflineRegion,
} from './geo.mjs';

const ORIGIN = 'http://127.0.0.1:5173';
const ADMIN_PASS = 'GeoAdminPass!2026#';
const ADMIN_HASH = await hashPassword(ADMIN_PASS);

const MOCK_GEO_DB = {
  '114.114.114.114': {
    success: true,
    country_code: 'CN',
    country: 'China',
    region: 'Jiangsu',
    city: 'Nanjing',
    connection: { asn: 4134, isp: 'Chinanet', org: 'China Telecom' },
    timezone: { id: 'Asia/Shanghai' },
  },
  '203.0.113.42': {
    success: true,
    country_code: 'CN',
    country: 'China',
    region: 'Guangdong',
    city: 'Shenzhen',
    connection: { asn: 4837, isp: 'China Unicom', org: 'CU' },
    timezone: { id: 'Asia/Shanghai' },
  },
  '198.51.100.77': {
    success: true,
    country_code: 'HK',
    country: 'Hong Kong',
    region: 'Hong Kong',
    city: 'Central',
    connection: { asn: 13335, isp: 'Cloudflare', org: 'Cloudflare' },
    timezone: { id: 'Asia/Hong_Kong' },
  },
};

async function createGeoEnv(extraConfig = {}) {
  clearGeoMemoryCache();
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-geo-test-'));
  let geoFetchCalls = 0;

  const geoFetchImpl = async (url) => {
    geoFetchCalls++;
    const str = String(url);
    const ip = decodeURIComponent(str.split('/').pop() || '');
    const data = MOCK_GEO_DB[ip] || {
      success: true,
      country_code: 'US',
      country: 'United States',
      region: 'California',
      city: 'San Francisco',
      connection: { asn: 13335, isp: 'Cloudflare', org: 'Cloudflare' },
      timezone: { id: 'America/Los_Angeles' },
    };
    return {
      ok: true,
      status: 200,
      async json() {
        return data;
      },
    };
  };

  const server = createSiteServer({
    dbPath: join(dir, 'test.sqlite'),
    uploadsDir: join(dir, 'uploads'),
    passwordHash: ADMIN_HASH,
    siteSecret: 'test-geo-secret-2026',
    allowedOrigins: [ORIGIN],
    trustLoopbackProxy: true,
    disableBackgroundJobs: true,
    geoFetchImpl,
    rateLimits: {
      login: [200, 60_000],
      geoAppeal: [3, 60_000],
      ...extraConfig.rateLimits,
    },
    ...extraConfig,
  });

  if (!extraConfig.keepDefaultGeoOff) {
    const geoRow = server._internals.db.prepare("SELECT value_json FROM site_settings WHERE key = 'geoAccess'").get();
    const geoCfg = geoRow ? JSON.parse(geoRow.value_json) : {};
    server._internals.db
      .prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'geoAccess'")
      .run(
        JSON.stringify({ ...geoCfg, enabled: true, mode: 'block', blockedCountries: ['CN'] }),
        new Date().toISOString(),
      );
  }
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function req(path, { method = 'GET', body, cookie, origin = ORIGIN, headers: extra = {} } = {}) {
    const headers = { ...extra };
    if (origin !== null) headers.Origin = origin;
    if (cookie) headers.Cookie = cookie;
    let payload;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}${path}`, { method, headers, body: payload });
    const setCookies = res.headers.getSetCookie?.() || [];
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
    const textBody = await res.text();
    let json = null;
    try {
      json = JSON.parse(textBody);
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, json, text: textBody, cookie: cookieHeader };
  }

  async function loginAdmin(extraHeaders = {}) {
    const res = await req('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: ADMIN_PASS },
      headers: extraHeaders,
    });
    assert.equal(res.status, 200);
    return res.cookie;
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
    clearGeoMemoryCache();
  }

  return {
    req,
    loginAdmin,
    close,
    getGeoFetchCalls: () => geoFetchCalls,
    db: server._internals.db,
  };
}

test('CIDR engine, IPv4/IPv6 matching, private IP detection, and CN/HK/MO/TW labels', () => {
  assert.equal(isValidIpOrCidr('114.114.114.114'), true);
  assert.equal(isValidIpOrCidr('203.0.113.0/24'), true);
  assert.equal(isValidIpOrCidr('2400:cb00::/32'), true);
  assert.equal(isValidIpOrCidr('203.0.113.0/33'), false);
  assert.equal(isValidIpOrCidr('not-an-ip'), false);

  assert.equal(ipMatchesEntry('203.0.113.42', '203.0.113.0/24'), true);
  assert.equal(ipMatchesEntry('::ffff:203.0.113.42', '203.0.113.0/24'), true);
  assert.equal(ipMatchesEntry('203.0.114.1', '203.0.113.0/24'), false);
  assert.equal(ipMatchesEntry('2400:cb00:2048:1::6814:55', '2400:cb00::/32'), true);
  assert.equal(ipMatchesEntry('2606:4700::1111', '2400:cb00::/32'), false);

  assert.equal(ipToSubnetCidr('114.114.114.114'), '114.114.114.0/24');
  assert.equal(ipToSubnetCidr('2400:cb00:2048:1::6814:55'), '2400:cb00:2048:1::/64');

  assert.equal(isPrivateOrLoopbackIp('127.0.0.1'), true);
  assert.equal(isPrivateOrLoopbackIp('192.168.1.10'), true);
  assert.equal(isPrivateOrLoopbackIp('::1'), true);
  assert.equal(isPrivateOrLoopbackIp('114.114.114.114'), false);

  assert.equal(getCountryLabels('CN').zh, '中国大陆');
  assert.equal(getCountryLabels('HK').zh, '中国香港特别行政区');
  assert.equal(getCountryLabels('MO').zh, '中国澳门特别行政区');
  assert.equal(getCountryLabels('TW').zh, '中国台湾');
});

test('Mainland CN returns 403 HTML/JSON with telemetry while HK/MO/TW/US return 200 with zero lookup overhead', async () => {
  const env = await createGeoEnv();
  try {
    // HK, MO, TW, US all allowed with 0 GeoIP fetches
    for (const cc of ['HK', 'MO', 'TW', 'US']) {
      const r = await env.req('/api/blog/posts', {
        headers: { 'CF-Connecting-IP': '198.51.100.77', 'CF-IPCountry': cc },
      });
      assert.equal(r.status, 200, `Expected ${cc} to be allowed`);
    }
    assert.equal(env.getGeoFetchCalls(), 0, 'Non-blocked CF traffic must not trigger external GeoIP calls');

    // CN HTML request returns self-contained 403 page with anti-cache headers & telemetry
    const htmlRes = await env.req('/', {
      headers: {
        'CF-Connecting-IP': '114.114.114.114',
        'CF-IPCountry': 'CN',
        'CF-Ray': '8f1234567890abcd-SJC',
      },
    });
    assert.equal(htmlRes.status, 403);
    assert.match(htmlRes.headers.get('content-type') || '', /text\/html/i);
    assert.match(htmlRes.headers.get('cache-control') || '', /no-store/i);
    assert.match(htmlRes.headers.get('vary') || '', /CF-IPCountry/i);
    assert.match(htmlRes.headers.get('x-robots-tag') || '', /noindex/i);
    assert.ok(htmlRes.text.includes('114.114.114.114'));
    assert.ok(htmlRes.text.includes('中国大陆'));
    assert.ok(htmlRes.text.includes('Nanjing'));
    assert.ok(htmlRes.text.includes('AS4134'));
    assert.ok(htmlRes.text.includes('8f1234567890abcd-SJC'));
    assert.ok(htmlRes.text.includes('/api/blog/geo/appeal'));
    // Brand logo uses the new 山色「叠峰双 S」emblem (not legacy .SS boxed mark) + favicons + all 10 languages
    assert.ok(htmlRes.text.includes('M5 17.5L15 7.5H24.5L14.5 17.5H5Z'));
    assert.ok(!htmlRes.text.includes('M13 13h7v5h-5v5h5v4h-7'));
    assert.ok(htmlRes.text.includes('rel="icon"'));
    for (const code of ['en', 'zh', 'zh-TW', 'ja', 'ko', 'ru', 'fr', 'de', 'es', 'pt']) {
      assert.ok(htmlRes.text.includes(`data-lang="${code}"`), `Missing language option ${code}`);
    }

    // CN API request returns 403 JSON with geo + signed appealToken (reuses cached GeoIP -> still 1 call)
    const apiRes = await env.req('/api/blog/posts', {
      headers: {
        'CF-Connecting-IP': '114.114.114.114',
        'CF-IPCountry': 'CN',
      },
    });
    assert.equal(apiRes.status, 403);
    assert.equal(apiRes.json?.error, 'geo_blocked');
    assert.equal(apiRes.json?.geo?.ip, '114.114.114.114');
    assert.equal(apiRes.json?.geo?.countryCode, 'CN');
    assert.equal(apiRes.json?.geo?.city, 'Nanjing');
    assert.ok(apiRes.json?.appealToken?.includes('.'));
    assert.equal(env.getGeoFetchCalls(), 1, 'Cached GeoIP lookup should avoid duplicate external calls');
  } finally {
    await env.close();
  }
});

test('Anti-lockout protects loopback, /api/health, /api/admin/*, and signed-in staff sessions', async () => {
  const env = await createGeoEnv();
  try {
    // Direct loopback passes
    const localRes = await env.req('/api/blog/posts');
    assert.equal(localRes.status, 200);

    // Health & admin login pass even when CF-IPCountry is CN
    const cnHeaders = { 'CF-Connecting-IP': '114.114.114.114', 'CF-IPCountry': 'CN' };
    assert.equal((await env.req('/api/health', { headers: cnHeaders })).status, 200);
    assert.equal((await env.req('/api/blog/geo/status', { headers: cnHeaders })).status, 200);

    // Admin can sign in from CN IP and then browse frontend API without getting blocked
    const adminCookie = await env.loginAdmin(cnHeaders);
    const staffBrowse = await env.req('/api/blog/posts', { cookie: adminCookie, headers: cnHeaders });
    assert.equal(staffBrowse.status, 200);
  } finally {
    await env.close();
  }
});

test('End-to-end misjudgment appeal -> rate limit -> admin whitelist -> CN IP unblocked to 200', async () => {
  const env = await createGeoEnv();
  try {
    const cnHeaders = {
      'CF-Connecting-IP': '114.114.114.114',
      'CF-IPCountry': 'CN',
      'CF-Ray': '9a00112233445566-HKG',
    };

    // 1. Blocked visitor gets 403 + signed appealToken
    const blocked = await env.req('/api/blog/posts', { headers: cnHeaders });
    assert.equal(blocked.status, 403);
    const appealToken = blocked.json.appealToken;
    assert.ok(appealToken);

    // 2. Submit real appeal through whitelisted /api/blog/geo/appeal
    const appealRes = await env.req('/api/blog/geo/appeal', {
      method: 'POST',
      headers: cnHeaders,
      body: {
        category: 'false_positive',
        email: 'hk-user@example.com',
        message: '我当前位于香港中环，但被误判为中国大陆，麻烦核实放行。',
        appealToken,
        requestPath: '/posts/hello',
      },
    });
    assert.equal(appealRes.status, 201);
    assert.match(appealRes.json.ticketNo, /^GEO-\d{8}-[A-F0-9]{4}$/);

    // 3. Honeypot submission silently returns 201 without creating DB row
    const botRes = await env.req('/api/blog/geo/appeal', {
      method: 'POST',
      headers: cnHeaders,
      body: {
        category: 'other',
        message: 'Spam bot message here',
        website: 'https://spam.invalid',
      },
    });
    assert.equal(botRes.status, 201);

    // 4. Rate limit (max 3 in test config -> 3rd succeeds, 4th returns 429)
    const third = await env.req('/api/blog/geo/appeal', {
      method: 'POST',
      headers: cnHeaders,
      body: { category: 'other', message: '补充说明：希望尽快协助查看' },
    });
    assert.equal(third.status, 201);
    const fourth = await env.req('/api/blog/geo/appeal', {
      method: 'POST',
      headers: cnHeaders,
      body: { category: 'other', message: '第四次触发限流测试消息' },
    });
    assert.equal(fourth.status, 429);

    // 5. Admin sees pending badge in dashboard and approves with addToAllowlist: 'ip'
    const adminCookie = await env.loginAdmin();
    const dash = await env.req('/api/admin/dashboard', { cookie: adminCookie });
    assert.equal(dash.status, 200);
    assert.equal(dash.json.geoAppeals.pending, 2); // honeypot was NOT inserted

    const list = await env.req('/api/admin/geo/appeals?status=pending', { cookie: adminCookie });
    assert.equal(list.status, 200);
    assert.equal(list.json.appeals.length, 2);
    const targetAppeal = list.json.appeals.find((a) => a.ticketNo === appealRes.json.ticketNo);
    assert.ok(targetAppeal);
    assert.equal(targetAppeal.ip, '114.114.114.114');
    assert.equal(targetAppeal.city, 'Nanjing');
    assert.equal(targetAppeal.cfRay, '9a00112233445566-HKG');

    const approve = await env.req(`/api/admin/geo/appeals/${targetAppeal.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { addToAllowlist: 'ip', adminNote: '核实为香港跨境漫游出口，已加白名单' },
    });
    assert.equal(approve.status, 200);
    assert.equal(approve.json.appeal.status, 'whitelisted');
    assert.equal(approve.json.appeal.whitelistedEntry, '114.114.114.114');
    assert.ok(approve.json.allowlistIps.includes('114.114.114.114'));

    // 6. Previously blocked CN IP now gets 200 immediately!
    const unblocked = await env.req('/api/blog/posts', { headers: cnHeaders });
    assert.equal(unblocked.status, 200);
  } finally {
    await env.close();
  }
});

test('CIDR allowlist validation, shadow mode header, and IP simulator', async () => {
  const env = await createGeoEnv();
  try {
    const adminCookie = await env.loginAdmin();

    // Invalid CIDR rejected with 400
    const badCfg = await env.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { geoAccess: { allowlistIps: ['invalid-cidr/99'] } },
    });
    assert.equal(badCfg.status, 400);
    assert.equal(badCfg.json.error, 'invalid_ip_or_cidr');

    // Valid CIDR allowlist unblocks matching subnet
    const okCfg = await env.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { geoAccess: { allowlistIps: ['203.0.113.0/24', '2400:cb00::/32'] } },
    });
    assert.equal(okCfg.status, 200);

    const subnetPass = await env.req('/api/blog/posts', {
      headers: { 'CF-Connecting-IP': '203.0.113.42', 'CF-IPCountry': 'CN' },
    });
    assert.equal(subnetPass.status, 200);

    // IP Simulator checks
    const simCn = await env.req('/api/admin/geo/test-ip', {
      method: 'POST',
      cookie: adminCookie,
      body: { ip: '114.114.114.114' },
    });
    assert.equal(simCn.status, 200);
    assert.equal(simCn.json.decision, 'block');
    assert.equal(simCn.json.reason, 'blocked_country');

    const simHk = await env.req('/api/admin/geo/test-ip', {
      method: 'POST',
      cookie: adminCookie,
      body: { ip: '198.51.100.77', countryCode: 'HK' },
    });
    assert.equal(simHk.status, 200);
    assert.equal(simHk.json.decision, 'allow');
    assert.equal(simHk.json.reason, 'exempt_country');

    const simAllow = await env.req('/api/admin/geo/test-ip', {
      method: 'POST',
      cookie: adminCookie,
      body: { ip: '203.0.113.42' },
    });
    assert.equal(simAllow.status, 200);
    assert.equal(simAllow.json.decision, 'allow');
    assert.equal(simAllow.json.reason, 'allowlist');
    assert.equal(simAllow.json.matchedAllow, '203.0.113.0/24');

    // Switch to shadow mode: CN IP passes 200 with X-WWWSS-Geo-Shadow header
    const shadowCfg = await env.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { geoAccess: { mode: 'shadow' } },
    });
    assert.equal(shadowCfg.status, 200);

    const shadowHit = await env.req('/api/blog/posts', {
      headers: { 'CF-Connecting-IP': '114.114.114.114', 'CF-IPCountry': 'CN' },
    });
    assert.equal(shadowHit.status, 200);
    assert.equal(shadowHit.headers.get('x-wwwss-geo-shadow'), 'CN');
  } finally {
    await env.close();
  }
});

test('Open-source offline Loyalsoldier/geoip IPv4+IPv6 fallback catches CN even when all HTTP APIs return 429', async () => {
  // Direct dual-stack offline accuracy checks
  assert.equal(lookupOfflineRegion('114.114.114.114')?.countryCode, 'CN');
  assert.equal(lookupOfflineRegion('223.5.5.5')?.countryCode, 'CN');
  assert.equal(lookupOfflineRegion('2400:3200::1')?.countryCode, 'CN');
  assert.equal(lookupOfflineRegion('203.80.96.10')?.countryCode, 'HK');
  assert.equal(lookupOfflineRegion('202.175.3.8')?.countryCode, 'MO');
  assert.equal(lookupOfflineRegion('168.95.1.1')?.countryCode, 'TW');
  assert.equal(lookupOfflineRegion('1.1.1.1'), null);

  // Simulate every external HTTP GeoIP provider returning 429 Rate Limited
  const env = await createGeoEnv({
    geoFetchImpl: async () => ({
      ok: false,
      status: 429,
      async json() {
        return { success: false, message: 'Rate limit exceeded' };
      },
    }),
  });
  try {
    const adminCookie = await env.loginAdmin();

    // Without CF-IPCountry header, CN IP 114.114.114.114 is STILL blocked 403 via offline CIDR
    const cnRes = await env.req('/api/blog/posts', {
      headers: { 'CF-Connecting-IP': '114.114.114.114' },
    });
    assert.equal(cnRes.status, 403);
    assert.equal(cnRes.json.error, 'geo_blocked');
    assert.equal(cnRes.json.geo.countryCode, 'CN');

    // HK / MO / TW pass 200 with zero HTTP dependency
    for (const ip of ['203.80.96.10', '202.175.3.8', '168.95.1.1']) {
      const ok = await env.req('/api/blog/posts', { headers: { 'CF-Connecting-IP': ip } });
      assert.equal(ok.status, 200, `Expected ${ip} to be exempted offline`);
    }

    // Admin IP simulator also catches 114.114.114.114 as CN block even under 429
    const simCn = await env.req('/api/admin/geo/test-ip', {
      method: 'POST',
      cookie: adminCookie,
      body: { ip: '114.114.114.114' },
    });
    assert.equal(simCn.status, 200);
    assert.equal(simCn.json.decision, 'block');
    assert.equal(simCn.json.geo.countryCode, 'CN');
    assert.equal(simCn.json.geo.source, 'loyalsoldier-geoip');

    // Unknown overseas IP under total 429 reports lookup_failed honestly
    const simUnknown = await env.req('/api/admin/geo/test-ip', {
      method: 'POST',
      cookie: adminCookie,
      body: { ip: '1.1.1.1' },
    });
    assert.equal(simUnknown.status, 200);
    assert.equal(simUnknown.json.reason, 'lookup_failed');
  } finally {
    await env.close();
  }
});

test('Offline GeoIP hot-reload sync rejects poisoned payloads, fails over to jsDelivr mirror, and cleans expired cache', async () => {
  const buildFakeCidrs = (firstOctet, count, extra = []) => {
    const out = [...extra];
    for (let i = 0; out.length < count; i++) {
      const b = Math.floor(i / 256) % 256;
      const c = i % 256;
      out.push(`${firstOctet}.${b}.${c}.0/24`);
    }
    return `${out.join('\n')}\n`;
  };

  let mode = 'poison';
  const syncFetchImpl = async (url) => {
    const str = String(url);
    if (mode === 'poison') {
      return { ok: true, status: 200, async text() { return '<!DOCTYPE html><html>502 Bad Gateway</html>'; } };
    }
    // Simulate primary GitHub Raw returning 500 -> must fail over to jsDelivr mirror!
    if (str.includes('raw.githubusercontent.com')) {
      return { ok: false, status: 500, async text() { return 'upstream error'; } };
    }
    if (str.endsWith('/cn.txt')) {
      return { ok: true, status: 200, async text() { return buildFakeCidrs(36, 3100, ['198.18.99.0/24', '2400:3200::/32']); } };
    }
    if (str.endsWith('/hk.txt')) {
      return { ok: true, status: 200, async text() { return buildFakeCidrs(45, 5100, ['203.80.96.0/24']); } };
    }
    if (str.endsWith('/mo.txt')) {
      return { ok: true, status: 200, async text() { return buildFakeCidrs(60, 220, ['202.175.3.0/24']); } };
    }
    if (str.endsWith('/tw.txt')) {
      return { ok: true, status: 200, async text() { return buildFakeCidrs(61, 1050, ['168.95.1.0/24']); } };
    }
    return { ok: false, status: 404, async text() { return ''; } };
  };

  const env = await createGeoEnv({
    geoSyncFetchImpl: syncFetchImpl,
    geoFetchImpl: async () => ({ ok: false, status: 429, async json() { return {}; } }),
  });
  try {
    const adminCookie = await env.loginAdmin();

    // 1. Initial offline status uses bundled snapshot
    const initSt = await env.req('/api/admin/geo/offline-status', { cookie: adminCookie });
    assert.equal(initSt.status, 200);
    assert.equal(initSt.json.status.storage, 'bundled');
    assert.ok(initSt.json.status.counts.CN > 5000);

    // 2. Poisoned HTML response is rejected (502) and bundled table stays intact
    const badSync = await env.req('/api/admin/geo/sync-offline', { method: 'POST', cookie: adminCookie });
    assert.equal(badSync.status, 502);
    assert.equal(badSync.json.error, 'offline_sync_failed');
    assert.equal(badSync.json.status.storage, 'bundled');
    assert.ok(badSync.json.status.lastError.includes('invalid_payload_format'));

    // 3. Valid sync fails over from github-raw (500) -> jsdelivr (200) and hot-reloads memory tables!
    mode = 'failover';
    const okSync = await env.req('/api/admin/geo/sync-offline', { method: 'POST', cookie: adminCookie });
    assert.equal(okSync.status, 200);
    assert.equal(okSync.json.synced, true);
    assert.equal(okSync.json.mirror, 'jsdelivr');
    assert.equal(okSync.json.status.storage, 'runtime');
    assert.equal(okSync.json.status.counts.CN, 3100);
    assert.equal(okSync.json.status.lastError, '');

    // Verify hot-reloaded synthetic CN subnet 198.18.99.55 now blocks immediately without restart!
    const hotHit = await env.req('/api/blog/posts', { headers: { 'CF-Connecting-IP': '198.18.99.55' } });
    assert.equal(hotHit.status, 403);
    assert.equal(hotHit.json.geo.countryCode, 'CN');

    // 4. Setting offlineSyncIntervalDays validation & persistence
    const badInterval = await env.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { geoAccess: { offlineSyncIntervalDays: 99 } },
    });
    assert.equal(badInterval.status, 400);

    const okInterval = await env.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { geoAccess: { offlineAutoSync: true, offlineSyncIntervalDays: 14 } },
    });
    assert.equal(okInterval.status, 200);
    assert.equal(okInterval.json.settings.geoAccess.offlineSyncIntervalDays, 14);

    // 5. Expired geo_ip_cache cleanup preserves fresh entries and removes stale ones
    const now = Date.now();
    env.db
      .prepare(
        `INSERT INTO geo_ip_cache (ip, country_code, country_name, region_name, city, isp, asn, org, timezone, provider, fetched_at, expires_at)
         VALUES (?, 'US', '美国', '', '', '', '', '', '', 'test', ?, ?),
                (?, 'JP', '日本', '', '', '', '', '', '', 'test', ?, ?)`,
      )
      .run('8.8.8.8', new Date(now).toISOString(), now - 1000, '8.8.4.4', new Date(now).toISOString(), now + 60_000);
    const removed = cleanupExpiredGeoCache(env.db);
    assert.equal(removed, 1);
    const remain = env.db.prepare('SELECT ip FROM geo_ip_cache').all().map((r) => r.ip);
    assert.deepEqual(remain, ['8.8.4.4']);
  } finally {
    await env.close();
  }
});
