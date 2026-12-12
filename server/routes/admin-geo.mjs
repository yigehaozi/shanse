import { isIP } from 'node:net';
import {
  getCountryLabels,
  getOfflineGeoStatus,
  ipToSubnetCidr,
  isPrivateOrLoopbackIp,
  isValidIpOrCidr,
  lookupIpGeo,
  matchIpAllowlist,
  syncOfflineGeoLists,
} from '../geo.mjs';
import {
  ApiError,
  escapeLike,
  fields,
  invalid,
  normalizeIp,
  pageParams,
  readJsonBody,
  text,
  writeAuditLog,
} from '../http-utils.mjs';
import { getSiteSettings, setRawSetting } from '../settings.mjs';

const BASE = '/api/admin/geo';
const APPEAL_STATUSES = ['pending', 'whitelisted', 'resolved', 'rejected'];

function formatAppeal(row) {
  return {
    id: row.id,
    ticketNo: row.ticket_no,
    ip: row.ip,
    countryCode: row.country_code || '',
    countryName: row.country_name || '',
    regionName: row.region_name || '',
    city: row.city || '',
    isp: row.isp || '',
    asn: row.asn || '',
    cfRay: row.cf_ray || '',
    detectionSource: row.detection_source || '',
    requestPath: row.request_path || '/',
    userAgent: row.user_agent || '',
    category: row.category || 'false_positive',
    email: row.email || '',
    message: row.message || '',
    status: row.status,
    adminNote: row.admin_note || '',
    whitelistedEntry: row.whitelisted_entry || '',
    handledBy: row.handled_by || null,
    handledAt: row.handled_at || null,
    createdAt: row.created_at,
  };
}

export async function handleAdminGeoRoutes(ctx) {
  const { req, url, path, method, db, config, send, auth, ip } = ctx;
  if (!path.startsWith(`${BASE}/`)) return false;

  // ── 1. List Geo Appeals ───────────────────────────────────────────────────
  if (method === 'GET' && path === `${BASE}/appeals`) {
    auth.requirePermission(req, 'settings:manage');
    const { offset, limit } = pageParams(url, 30, 100);
    const status = url.searchParams.get('status') ?? 'all';
    const q = (url.searchParams.get('q') ?? '').trim();
    if (status !== 'all' && !APPEAL_STATUSES.includes(status)) invalid();

    const where = ['1 = 1'];
    const params = [];
    if (status !== 'all') {
      where.push('status = ?');
      params.push(status);
    }
    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push(
        "(ticket_no LIKE ? ESCAPE '\\' OR ip LIKE ? ESCAPE '\\' OR country_name LIKE ? ESCAPE '\\' OR city LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR message LIKE ? ESCAPE '\\')",
      );
      params.push(like, like, like, like, like, like);
    }

    const rows = db
      .prepare(
        `SELECT * FROM geo_appeals
         WHERE ${where.join(' AND ')}
         ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END ASC, created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit + 1, offset);
    const hasMore = rows.length > limit;
    const appeals = rows.slice(0, limit).map(formatAppeal);

    const counts = { pending: 0, whitelisted: 0, resolved: 0, rejected: 0, total: 0 };
    for (const r of db.prepare('SELECT status, COUNT(*) AS c FROM geo_appeals GROUP BY status').all()) {
      counts[r.status] = r.c;
      counts.total += r.c;
    }

    send(200, { appeals, counts, hasMore });
    return true;
  }

  // ── 2. Update / Whitelist / Delete Appeal ─────────────────────────────────
  const appealMatch = /^\/api\/admin\/geo\/appeals\/([^/]+)$/.exec(path);
  if (appealMatch) {
    const admin = auth.requirePermission(req, 'settings:manage');
    const id = decodeURIComponent(appealMatch[1]);
    const existing = db.prepare('SELECT * FROM geo_appeals WHERE id = ?').get(id);
    if (!existing) throw new ApiError(404, 'not_found');

    if (method === 'PATCH') {
      const input = await readJsonBody(req, 16384);
      fields(input, ['status', 'adminNote', 'addToAllowlist'], []);

      let nextStatus = input.status ?? existing.status;
      if (!APPEAL_STATUSES.includes(nextStatus)) invalid();

      const adminNote =
        input.adminNote !== undefined
          ? text(input.adminNote, 500, { allowEmpty: true })
          : existing.admin_note || '';

      const addMode = input.addToAllowlist ?? false;
      if (addMode !== false && addMode !== 'ip' && addMode !== 'cidr24') invalid();

      let whitelistedEntry = existing.whitelisted_entry || '';
      if (addMode === 'ip' || addMode === 'cidr24') {
        const entry = addMode === 'cidr24' ? ipToSubnetCidr(existing.ip) : normalizeIp(existing.ip);
        if (!isValidIpOrCidr(entry)) throw new ApiError(400, 'invalid_ip_or_cidr');
        const settings = getSiteSettings(db);
        const curGeo = settings.geoAccess || {};
        const nextList = [...new Set([...(curGeo.allowlistIps || []), entry])];
        setRawSetting(db, 'geoAccess', { ...curGeo, allowlistIps: nextList });
        whitelistedEntry = entry;
        nextStatus = 'whitelisted';
      }

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE geo_appeals
         SET status = ?, admin_note = ?, whitelisted_entry = ?, handled_by = ?, handled_at = ?
         WHERE id = ?`,
      ).run(nextStatus, adminNote, whitelistedEntry, admin.username, now, id);

      writeAuditLog(db, {
        user: admin,
        action: addMode ? 'geo_appeal.whitelist' : 'geo_appeal.update',
        targetType: 'geo_appeal',
        targetId: id,
        detail: {
          ticketNo: existing.ticket_no,
          ip: existing.ip,
          status: nextStatus,
          whitelistedEntry: whitelistedEntry || undefined,
        },
        ip,
      });

      const updated = db.prepare('SELECT * FROM geo_appeals WHERE id = ?').get(id);
      send(200, {
        appeal: formatAppeal(updated),
        allowlistIps: getSiteSettings(db).geoAccess?.allowlistIps || [],
      });
      return true;
    }

    if (method === 'DELETE') {
      db.prepare('DELETE FROM geo_appeals WHERE id = ?').run(id);
      writeAuditLog(db, {
        user: admin,
        action: 'geo_appeal.delete',
        targetType: 'geo_appeal',
        targetId: id,
        detail: { ticketNo: existing.ticket_no, ip: existing.ip },
        ip,
      });
      send(200, { deleted: true });
      return true;
    }
  }

  // ── 3. Admin IP Policy Simulator & Diagnostic Lookup ──────────────────────
  if (method === 'POST' && path === `${BASE}/test-ip`) {
    auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 8192);
    fields(input, ['ip', 'countryCode'], ['ip']);
    const targetIp = normalizeIp(input.ip);
    if (isIP(targetIp) === 0) throw new ApiError(400, 'invalid_ip');

    const settings = getSiteSettings(db);
    const geoCfg = settings.geoAccess || {};
    const overrideCc =
      input.countryCode !== undefined && String(input.countryCode).trim()
        ? String(input.countryCode).trim().toUpperCase()
        : '';
    if (overrideCc && !/^[A-Z0-9]{2}$/.test(overrideCc)) invalid();

    const privateIp = isPrivateOrLoopbackIp(targetIp);
    const matchedAllow = matchIpAllowlist(targetIp, geoCfg.allowlistIps);
    const looked =
      overrideCc || privateIp
        ? null
        : await lookupIpGeo(targetIp, {
            db,
            fetchImpl: config.geoFetchImpl ?? config.fetchImpl ?? globalThis.fetch,
            timeoutMs: 2800,
            dataDir: config.geoDataDir,
          });

    const countryCode = overrideCc || looked?.countryCode || (privateIp ? 'LOCAL' : 'XX');
    const labels = privateIp
      ? { zh: '本地 / 内网网络', en: 'Local / Private Network' }
      : getCountryLabels(countryCode);

    const blockedSet = new Set(geoCfg.blockedCountries || ['CN']);
    const exemptSet = new Set(geoCfg.exemptCountries || ['HK', 'MO', 'TW']);

    let decision = 'allow';
    let reason = 'allowed';
    if (geoCfg.enabled === false || geoCfg.mode === 'off') {
      decision = 'allow';
      reason = 'disabled';
    } else if (privateIp && !overrideCc) {
      decision = 'allow';
      reason = 'private_ip';
    } else if (matchedAllow) {
      decision = 'allow';
      reason = 'allowlist';
    } else if (exemptSet.has(countryCode)) {
      decision = 'allow';
      reason = 'exempt_country';
    } else if (blockedSet.has(countryCode)) {
      decision = geoCfg.mode === 'shadow' ? 'shadow' : 'block';
      reason = geoCfg.mode === 'shadow' ? 'shadow_blocked' : 'blocked_country';
    } else if (countryCode === 'XX') {
      decision = 'allow';
      reason = 'lookup_failed';
    }

    send(200, {
      ip: targetIp,
      decision,
      reason,
      matchedAllow,
      mode: geoCfg.mode || 'block',
      geo: {
        ip: targetIp,
        countryCode,
        countryName: labels.zh,
        countryNameEn: labels.en,
        regionName: looked?.regionName || '',
        city: looked?.city || '',
        isp: looked?.isp || '',
        asn: looked?.asn || '',
        org: looked?.org || '',
        timezone: looked?.timezone || '',
        source: overrideCc ? 'manual_override' : privateIp ? 'local' : looked?.provider || 'unknown',
      },
    });
    return true;
  }

  // ── 4. Offline GeoIP Database Status & Manual Hot-Reload Sync ─────────────
  if (method === 'GET' && path === `${BASE}/offline-status`) {
    auth.requirePermission(req, 'settings:manage');
    send(200, { status: getOfflineGeoStatus(db, config.geoDataDir) });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/sync-offline`) {
    const admin = auth.requirePermission(req, 'settings:manage');
    const result = await syncOfflineGeoLists({
      db,
      dataDir: config.geoDataDir,
      fetchImpl: config.geoSyncFetchImpl ?? config.fetchImpl ?? globalThis.fetch,
    });
    writeAuditLog(db, {
      user: admin,
      action: 'geo_offline.sync',
      targetType: 'settings',
      targetId: 'geo_offline',
      detail: {
        ok: result.ok,
        mirror: result.mirror || undefined,
        total: result.counts?.total || 0,
        error: result.error || undefined,
      },
      ip,
    });
    if (!result.ok) {
      send(502, {
        error: 'offline_sync_failed',
        detail: result.error,
        status: result.status,
      });
      return true;
    }
    send(200, {
      synced: true,
      mirror: result.mirror,
      counts: result.counts,
      bytes: result.bytes,
      status: result.status,
    });
    return true;
  }

  return false;
}
