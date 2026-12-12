import { randomUUID } from 'node:crypto';
import { dispatchCircleNotification } from '../circles-notify.mjs';
import { ApiError, fields, invalid, readJsonBody, text, writeAuditLog } from '../http-utils.mjs';
import { setRawSetting } from '../settings.mjs';
import {
  assertTemplateLeavesAvailablePool,
  classifyUidVanity,
  evaluateUid,
  getNextUidCursor,
  getUidAutoStartNumber,
  invalidateUidCache,
  parsePositiveUid,
  parseReservationSpec,
  previewNextAvailableUids,
  sampleTemplateMatches,
  validateUidTemplate,
} from '../uid.mjs';

const BASE = '/api/admin/uids';

const BUILTIN_SAMPLES = {
  'len:1': [1, 6, 8, 9],
  'len:2': [10, 66, 88, 99],
  'len:3': [100, 520, 666, 888],
  all_same: [666, 8888, 99999, 666666],
  aaabbb: [111222, 666888, 888999, 11112222],
  aabb_multi: [1122, 6688, 112233, 889900],
  abab_multi: [1212, 6868, 123123, 520520],
  palindrome: [1221, 8008, 12321, 123321],
  seq_any: [1234, 23456, 9876, 65432],
  round_zero: [1000, 2000, 8000, 10000],
  tail_repeat_3: [1666, 2888, 5999, 10888],
};

function formatRuleRow(r) {
  return {
    id: r.id,
    ruleKey: r.rule_key || null,
    name: r.name,
    kind: r.kind,
    pattern: r.pattern,
    description: r.description || '',
    tierLabel: r.tier_label || '靓号',
    enabled: Boolean(r.enabled),
    allowSelfPick: Boolean(r.allow_self_pick),
    salePrice: Number(r.sale_price || 0),
    isSystem: Boolean(r.is_system),
    sortOrder: Number(r.sort_order ?? 100),
    samples: r.kind === 'builtin' ? BUILTIN_SAMPLES[r.pattern] || [] : sampleTemplateMatches(r.pattern, 5),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function buildOverview(db) {
  const autoStartNumber = getUidAutoStartNumber(db);
  const nextUid = getNextUidCursor(db);
  const nextAvailablePreview = previewNextAvailableUids(db, 6);

  const reservationsRaw = db
    .prepare(
      `SELECT r.*, u.username AS creator_username
       FROM uid_reservations r
       LEFT JOIN users u ON u.id = r.created_by
       ORDER BY CASE WHEN r.action = 'reserve' THEN 0 ELSE 1 END, r.uid_start ASC, r.uid_end ASC, r.created_at DESC`,
    )
    .all();

  const exactHolderStmt = db.prepare(
    'SELECT id, username, display_name, role, status FROM users WHERE uid = ? LIMIT 1',
  );
  const rangeHolderCountStmt = db.prepare(
    'SELECT COUNT(*) AS c FROM users WHERE uid >= ? AND uid <= ?',
  );

  const reservations = reservationsRaw.map((r) => {
    let holder = null;
    let heldCount = 0;
    if (r.kind === 'exact') {
      const h = exactHolderStmt.get(r.uid_start);
      if (h) {
        holder = {
          id: h.id,
          username: h.username,
          displayName: h.display_name,
          role: h.role,
          status: h.status,
        };
        heldCount = 1;
      }
    } else {
      heldCount = Number(rangeHolderCountStmt.get(r.uid_start, r.uid_end).c || 0);
    }
    return {
      id: r.id,
      action: r.action,
      kind: r.kind,
      uidStart: Number(r.uid_start),
      uidEnd: Number(r.uid_end),
      label: r.label || '',
      note: r.note || '',
      enabled: Boolean(r.enabled),
      forSale: Boolean(r.for_sale),
      coinPrice: Number(r.coin_price || 0),
      soldAt: r.sold_at || null,
      soldTo: r.sold_to || null,
      holder,
      heldCount,
      creatorUsername: r.creator_username || '',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });

  const rulesRaw = db
    .prepare('SELECT * FROM uid_rules ORDER BY sort_order ASC, created_at ASC')
    .all();
  const rules = rulesRaw.map(formatRuleRow);

  const allUserUids = db.prepare('SELECT uid FROM users WHERE uid IS NOT NULL').all();
  let assignedVanityCount = 0;
  for (const row of allUserUids) {
    if (classifyUidVanity(db, row.uid).isVanityUid) assignedVanityCount++;
  }
  const activeReserves = reservations.filter((r) => r.enabled && r.action === 'reserve');
  const activeReleases = reservations.filter((r) => r.enabled && r.action === 'release');
  const uidsSoldCount = Number(
    db.prepare("SELECT COUNT(*) AS c FROM coin_ledger WHERE kind = 'uid_purchase'").get()?.c || 0,
  );

  return {
    config: {
      autoStartNumber,
      nextUid,
      nextAvailablePreview,
    },
    stats: {
      totalUsers: allUserUids.length,
      assignedVanityCount,
      fixedReservedCount: activeReserves.length,
      availableExactCount: activeReserves.filter((r) => r.kind === 'exact' && !r.holder).length,
      forSaleExactCount: activeReserves.filter((r) => r.kind === 'exact' && !r.holder && r.forSale && r.coinPrice > 0).length,
      uidsSoldCount,
      releaseExceptionCount: activeReleases.length,
      activeRulesCount: rules.filter((r) => r.enabled).length,
    },
    reservations,
    rules,
  };
}

export async function handleAdminUidRoutes(ctx) {
  const { req, path, method, db, send, auth, notify, ip } = ctx;
  if (!path.startsWith(BASE)) return false;

  const admin = auth.requirePermission(req, 'users:manage');

  // 1. GET /api/admin/uids/overview
  if (method === 'GET' && path === `${BASE}/overview`) {
    send(200, buildOverview(db));
    return true;
  }

  // 2. PATCH /api/admin/uids/config
  if (method === 'PATCH' && path === `${BASE}/config`) {
    const input = await readJsonBody(req, 8192);
    fields(input, ['autoStartNumber', 'nextUid'], []);

    const currentStart = getUidAutoStartNumber(db);
    const nextStart =
      input.autoStartNumber !== undefined ? parsePositiveUid(input.autoStartNumber) : currentStart;
    if (!nextStart) invalid('invalid_uid');

    let nextCursor = null;
    if (input.nextUid !== undefined && input.nextUid !== null && input.nextUid !== '') {
      nextCursor = parsePositiveUid(input.nextUid);
      if (!nextCursor) invalid('invalid_uid');
    }

    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      setRawSetting(db, 'uidPolicy', { autoStartNumber: nextStart });
      if (nextCursor !== null) {
        db.prepare(
          `INSERT INTO uid_sequence (id, next_uid, updated_at)
           VALUES (1, ?, ?)
           ON CONFLICT(id) DO UPDATE SET next_uid = excluded.next_uid, updated_at = excluded.updated_at`,
        ).run(nextCursor, now);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    invalidateUidCache(db);
    writeAuditLog(db, {
      user: admin,
      action: 'uid.config_update',
      targetType: 'uid_policy',
      targetId: 'uidPolicy',
      detail: { autoStartNumber: nextStart, nextUid: nextCursor },
      ip,
    });
    send(200, buildOverview(db));
    return true;
  }

  // 3. POST /api/admin/uids/check (single or batch dry-run checker)
  if (method === 'POST' && path === `${BASE}/check`) {
    const input = await readJsonBody(req, 8192);
    fields(input, ['uid', 'uids'], []);
    const list = [];
    if (input.uid !== undefined) {
      const parsed = parsePositiveUid(input.uid);
      if (!parsed) invalid('invalid_uid');
      list.push(parsed);
    } else if (Array.isArray(input.uids)) {
      if (input.uids.length === 0 || input.uids.length > 50) invalid('invalid_uid');
      for (const raw of input.uids) {
        const parsed = parsePositiveUid(raw);
        if (!parsed) invalid('invalid_uid');
        list.push(parsed);
      }
    } else {
      invalid('invalid_uid');
    }

    const results = list.map((n) => evaluateUid(db, n));
    send(200, { result: results[0], results });
    return true;
  }

  // 4. POST /api/admin/uids/reservations (single, batch spec, or range)
  if (method === 'POST' && path === `${BASE}/reservations`) {
    const input = await readJsonBody(req, 16384);
    fields(input, ['action', 'spec', 'uidStart', 'uidEnd', 'label', 'note', 'forSale', 'coinPrice'], []);
    const action = input.action === 'release' ? 'release' : 'reserve';
    const label = input.label !== undefined ? text(input.label, 32, { allowEmpty: true }) : '';
    const note = input.note !== undefined ? text(input.note, 200, { allowEmpty: true }) : '';
    const coinPrice = Math.max(0, Math.min(10_000_000, Math.round(Number(input.coinPrice || 0))));
    const forSale = action === 'reserve' && input.forSale && coinPrice > 0 ? 1 : 0;

    let entries = [];
    if (typeof input.spec === 'string' && input.spec.trim()) {
      entries = parseReservationSpec(input.spec);
    } else if (input.uidStart !== undefined) {
      const start = parsePositiveUid(input.uidStart);
      const end = input.uidEnd !== undefined && input.uidEnd !== '' ? parsePositiveUid(input.uidEnd) : start;
      if (!start || !end || end < start) invalid('invalid_uid_range');
      entries = [{ kind: start === end ? 'exact' : 'range', uidStart: start, uidEnd: end }];
    } else {
      invalid('invalid_uid_spec');
    }

    const now = new Date().toISOString();
    const createdIds = [];
    db.exec('BEGIN IMMEDIATE');
    try {
      const findDup = db.prepare(
        'SELECT id FROM uid_reservations WHERE action = ? AND kind = ? AND uid_start = ? AND uid_end = ? LIMIT 1',
      );
      const updateDup = db.prepare(
        'UPDATE uid_reservations SET enabled = 1, label = ?, note = ?, for_sale = ?, coin_price = ?, updated_at = ? WHERE id = ?',
      );
      const insertStmt = db.prepare(
        `INSERT INTO uid_reservations (
          id, action, kind, uid_start, uid_end, label, note, enabled, for_sale, coin_price, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
      );
      for (const item of entries) {
        const itemForSale = item.kind === 'exact' ? forSale : 0;
        const itemPrice = item.kind === 'exact' ? coinPrice : 0;
        const dup = findDup.get(action, item.kind, item.uidStart, item.uidEnd);
        if (dup) {
          updateDup.run(
            label || (action === 'reserve' ? '固定靓号' : '手动释放'),
            note,
            itemForSale,
            itemPrice,
            now,
            dup.id,
          );
          createdIds.push(dup.id);
        } else {
          const id = randomUUID();
          insertStmt.run(
            id,
            action,
            item.kind,
            item.uidStart,
            item.uidEnd,
            label || (action === 'reserve' ? (item.kind === 'range' ? '保留号段' : '固定靓号') : '手动释放'),
            note,
            itemForSale,
            itemPrice,
            admin.id,
            now,
            now,
          );
          createdIds.push(id);
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    invalidateUidCache(db);
    writeAuditLog(db, {
      user: admin,
      action: action === 'release' ? 'uid.release_create' : 'uid.reservation_create',
      targetType: 'uid_reservation',
      targetId: createdIds[0] || '',
      detail: { action, count: entries.length, entries: entries.slice(0, 20), label },
      ip,
    });
    send(201, { createdCount: createdIds.length, overview: buildOverview(db) });
    return true;
  }

  // 5. PATCH / DELETE /api/admin/uids/reservations/:id
  const resMatch = /^\/api\/admin\/uids\/reservations\/([^/]+)$/.exec(path);
  if (resMatch) {
    const id = decodeURIComponent(resMatch[1]);
    const existing = db.prepare('SELECT * FROM uid_reservations WHERE id = ?').get(id);
    if (!existing) throw new ApiError(404, 'not_found');

    if (method === 'PATCH') {
      const input = await readJsonBody(req, 8192);
      fields(input, ['enabled', 'label', 'note', 'forSale', 'coinPrice'], []);
      const enabled = 'enabled' in input ? (input.enabled ? 1 : 0) : existing.enabled;
      const label = 'label' in input ? text(input.label, 32, { allowEmpty: true }) : existing.label;
      const note = 'note' in input ? text(input.note, 200, { allowEmpty: true }) : existing.note;
      const coinPrice =
        'coinPrice' in input
          ? Math.max(0, Math.min(10_000_000, Math.round(Number(input.coinPrice || 0))))
          : Number(existing.coin_price || 0);
      const rawForSale = 'forSale' in input ? Boolean(input.forSale) : Boolean(existing.for_sale);
      const forSale = existing.action === 'reserve' && existing.kind === 'exact' && rawForSale && coinPrice > 0 ? 1 : 0;
      db.prepare(
        'UPDATE uid_reservations SET enabled = ?, label = ?, note = ?, for_sale = ?, coin_price = ?, updated_at = ? WHERE id = ?',
      ).run(enabled, label, note, forSale, coinPrice, new Date().toISOString(), id);
      invalidateUidCache(db);
      writeAuditLog(db, {
        user: admin,
        action: 'uid.reservation_update',
        targetType: 'uid_reservation',
        targetId: id,
        detail: {
          uidStart: existing.uid_start,
          uidEnd: existing.uid_end,
          enabled: Boolean(enabled),
          forSale: Boolean(forSale),
          coinPrice,
          label,
        },
        ip,
      });
      send(200, { ok: true, overview: buildOverview(db) });
      return true;
    }

    if (method === 'DELETE') {
      if ((req.headers['content-type'] || '').includes('application/json')) {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
      }
      db.prepare('DELETE FROM uid_reservations WHERE id = ?').run(id);
      invalidateUidCache(db);
      writeAuditLog(db, {
        user: admin,
        action: 'uid.reservation_delete',
        targetType: 'uid_reservation',
        targetId: id,
        detail: { action: existing.action, uidStart: existing.uid_start, uidEnd: existing.uid_end },
        ip,
      });
      send(200, { deleted: true, overview: buildOverview(db) });
      return true;
    }
  }

  // 6. POST /api/admin/uids/release (One-click release a vanity UID back to auto pool)
  if (method === 'POST' && path === `${BASE}/release`) {
    const input = await readJsonBody(req, 8192);
    fields(input, ['uid', 'note'], ['uid']);
    const uid = parsePositiveUid(input.uid);
    if (!uid) invalid('invalid_uid');
    const note = input.note !== undefined ? text(input.note, 200, { allowEmpty: true }) : '后台一键释放';

    const now = new Date().toISOString();
    let removedExact = 0;
    let addedReleaseOverride = false;

    db.exec('BEGIN IMMEDIATE');
    try {
      // Remove any exact reservation targeting this UID
      const del = db
        .prepare("DELETE FROM uid_reservations WHERE action = 'reserve' AND kind = 'exact' AND uid_start = ? AND uid_end = ?")
        .run(uid, uid);
      removedExact = del.changes;

      invalidateUidCache(db);
      const afterCheck = evaluateUid(db, uid);
      // If still blocked by a range reservation or pattern rule, insert an explicit release exception
      if (afterCheck.reservedForAuto) {
        const existingRel = db
          .prepare("SELECT id FROM uid_reservations WHERE action = 'release' AND kind = 'exact' AND uid_start = ? AND uid_end = ?")
          .get(uid, uid);
        if (existingRel) {
          db.prepare('UPDATE uid_reservations SET enabled = 1, note = ?, updated_at = ? WHERE id = ?').run(
            note,
            now,
            existingRel.id,
          );
        } else {
          db.prepare(
            `INSERT INTO uid_reservations (
              id, action, kind, uid_start, uid_end, label, note, enabled, created_by, created_at, updated_at
            ) VALUES (?, 'release', 'exact', ?, ?, '已释放', ?, 1, ?, ?, ?)`,
          ).run(randomUUID(), uid, uid, note, admin.id, now, now);
        }
        addedReleaseOverride = true;
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    invalidateUidCache(db);
    writeAuditLog(db, {
      user: admin,
      action: 'uid.release',
      targetType: 'uid',
      targetId: String(uid),
      detail: { uid, removedExact, addedReleaseOverride, note },
      ip,
    });
    send(200, {
      ok: true,
      uid,
      removedExact,
      addedReleaseOverride,
      evaluation: evaluateUid(db, uid),
      overview: buildOverview(db),
    });
    return true;
  }

  // 7. POST /api/admin/uids/assign (Assign a UID—including reserved vanity UIDs—to a user)
  if (method === 'POST' && path === `${BASE}/assign`) {
    const input = await readJsonBody(req, 8192);
    fields(input, ['uid', 'userId', 'username'], ['uid']);
    const uid = parsePositiveUid(input.uid);
    if (!uid) invalid('invalid_uid');

    let target = null;
    if (typeof input.userId === 'string' && input.userId.trim()) {
      target = db.prepare('SELECT * FROM users WHERE id = ?').get(input.userId.trim());
    } else if (typeof input.username === 'string' && input.username.trim()) {
      const clean = input.username.trim().replace(/^@/, '');
      target = db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1').get(clean);
    } else {
      invalid('target_user_required');
    }
    if (!target) throw new ApiError(404, 'user_not_found');

    const prevUid = target.uid != null ? Number(target.uid) : null;
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      const holder = db.prepare('SELECT id, username FROM users WHERE uid = ? AND id != ? LIMIT 1').get(uid, target.id);
      if (holder) {
        throw new ApiError(409, 'uid_taken', { heldBy: holder.username });
      }
      db.prepare('UPDATE users SET uid = ?, updated_at = ? WHERE id = ?').run(uid, now, target.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    invalidateUidCache(db);
    writeAuditLog(db, {
      user: admin,
      action: 'uid.assign',
      targetType: 'user',
      targetId: target.id,
      detail: { username: target.username, prevUid, nextUid: uid },
      ip,
    });
    const uidMeta = classifyUidVanity(db, uid);
    if (prevUid !== uid) {
      dispatchCircleNotification(db, notify, {
        recipientId: target.id,
        actorId: admin.id,
        type: 'account_notice',
        title: `你的专属数字 ID 已变更为 UID #${uid}`,
        excerpt: prevUid != null
          ? `管理员已将你的账号数字 ID 由 #${prevUid} 更新为 #${uid}${uidMeta.uidLabel ? `（${uidMeta.uidLabel}）` : ''}。`
          : `管理员已为你指派数字 ID #${uid}${uidMeta.uidLabel ? `（${uidMeta.uidLabel}）` : ''}。`,
        linkUrl: '/me',
      });
    }
    send(200, {
      ok: true,
      user: {
        id: target.id,
        username: target.username,
        displayName: target.display_name,
        uid,
        isVanityUid: uidMeta.isVanityUid,
        uidLabel: uidMeta.uidLabel,
      },
      overview: buildOverview(db),
    });
    return true;
  }

  // 8. POST /api/admin/uids/rules (Add custom pattern template rule)
  if (method === 'POST' && path === `${BASE}/rules`) {
    const input = await readJsonBody(req, 8192);
    fields(input, ['name', 'pattern', 'tierLabel', 'description', 'enabled'], ['name', 'pattern']);
    const name = text(input.name, 64);
    const tierLabel = input.tierLabel !== undefined ? text(input.tierLabel, 24, { allowEmpty: true }) : '自定义靓号';
    const description = input.description !== undefined ? text(input.description, 200, { allowEmpty: true }) : '';
    const enabled = input.enabled === false ? 0 : 1;

    const checked = validateUidTemplate(input.pattern);
    if (!checked.valid) invalid(checked.error);
    if (enabled) {
      assertTemplateLeavesAvailablePool(db, checked.normalized);
    }

    const dup = db.prepare("SELECT id FROM uid_rules WHERE kind = 'template' AND pattern = ? LIMIT 1").get(checked.normalized);
    if (dup) throw new ApiError(409, 'rule_pattern_exists');

    const id = randomUUID();
    const now = new Date().toISOString();
    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 100) AS m FROM uid_rules').get().m;
    db.prepare(
      `INSERT INTO uid_rules (
        id, rule_key, name, kind, pattern, description, tier_label, enabled, is_system, sort_order, created_at, updated_at
      ) VALUES (?, NULL, ?, 'template', ?, ?, ?, ?, 0, ?, ?, ?)`,
    ).run(id, name, checked.normalized, description, tierLabel || '自定义靓号', enabled, Number(maxOrder) + 10, now, now);

    invalidateUidCache(db);
    writeAuditLog(db, {
      user: admin,
      action: 'uid.rule_create',
      targetType: 'uid_rule',
      targetId: id,
      detail: { name, pattern: checked.normalized, tierLabel, enabled: Boolean(enabled) },
      ip,
    });
    const created = db.prepare('SELECT * FROM uid_rules WHERE id = ?').get(id);
    send(201, { rule: formatRuleRow(created), overview: buildOverview(db) });
    return true;
  }

  // 9. PATCH / DELETE /api/admin/uids/rules/:id
  const ruleMatch = /^\/api\/admin\/uids\/rules\/([^/]+)$/.exec(path);
  if (ruleMatch) {
    const id = decodeURIComponent(ruleMatch[1]);
    const existing = db.prepare('SELECT * FROM uid_rules WHERE id = ?').get(id);
    if (!existing) throw new ApiError(404, 'not_found');

    if (method === 'PATCH') {
      const input = await readJsonBody(req, 8192);
      fields(input, ['enabled', 'name', 'pattern', 'tierLabel', 'description', 'allowSelfPick', 'salePrice'], []);
      const enabled = 'enabled' in input ? (input.enabled ? 1 : 0) : existing.enabled;
      const name = 'name' in input ? text(input.name, 64) : existing.name;
      const tierLabel =
        'tierLabel' in input ? text(input.tierLabel, 24, { allowEmpty: true }) : existing.tier_label;
      const description =
        'description' in input ? text(input.description, 200, { allowEmpty: true }) : existing.description;
      const salePrice =
        'salePrice' in input
          ? Math.max(0, Math.min(10_000_000, Math.round(Number(input.salePrice || 0))))
          : Number(existing.sale_price || 0);
      const rawSelfPick = 'allowSelfPick' in input ? Boolean(input.allowSelfPick) : Boolean(existing.allow_self_pick);
      const allowSelfPick = rawSelfPick && salePrice > 0 ? 1 : 0;

      let pattern = existing.pattern;
      if ('pattern' in input && !existing.is_system) {
        const checked = validateUidTemplate(input.pattern);
        if (!checked.valid) invalid(checked.error);
        pattern = checked.normalized;
        const dup = db
          .prepare("SELECT id FROM uid_rules WHERE kind = 'template' AND pattern = ? AND id != ? LIMIT 1")
          .get(pattern, id);
        if (dup) throw new ApiError(409, 'rule_pattern_exists');
      }
      if (enabled && existing.kind === 'template') {
        assertTemplateLeavesAvailablePool(db, pattern);
      }

      db.prepare(
        `UPDATE uid_rules
         SET name = ?, pattern = ?, tier_label = ?, description = ?, enabled = ?, allow_self_pick = ?, sale_price = ?, updated_at = ?
         WHERE id = ?`,
      ).run(name, pattern, tierLabel, description, enabled, allowSelfPick, salePrice, new Date().toISOString(), id);

      invalidateUidCache(db);
      writeAuditLog(db, {
        user: admin,
        action: 'uid.rule_update',
        targetType: 'uid_rule',
        targetId: id,
        detail: { name, pattern, enabled: Boolean(enabled), allowSelfPick: Boolean(allowSelfPick), salePrice },
        ip,
      });
      send(200, { ok: true, overview: buildOverview(db) });
      return true;
    }

    if (method === 'DELETE') {
      if ((req.headers['content-type'] || '').includes('application/json')) {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
      }
      if (existing.is_system) throw new ApiError(409, 'system_rule_protected');
      db.prepare('DELETE FROM uid_rules WHERE id = ?').run(id);
      invalidateUidCache(db);
      writeAuditLog(db, {
        user: admin,
        action: 'uid.rule_delete',
        targetType: 'uid_rule',
        targetId: id,
        detail: { name: existing.name, pattern: existing.pattern },
        ip,
      });
      send(200, { deleted: true, overview: buildOverview(db) });
      return true;
    }
  }

  return false;
}
