import { DEFAULT_ECONOMY_CONFIG } from '../economy-config.mjs';
import {
  ECONOMY_CATEGORIES,
  adminAdjustBalance,
  exportAdminLedgerCsv,
  getAdminEconomyOverview,
  getEconomySettings,
  queryAdminLedger,
  saveEconomySettings,
} from '../economy.mjs';
import { resolveLedgerLang } from '../economy-i18n.mjs';
import {
  adminGrantAvatarFrame,
  adminGrantCosmetic,
  adminGrantMedal,
  adminRevokeMedal,
  adminSyncAllAchievementMedals,
  getAdminMarketOverview,
} from '../economy-market.mjs';
import { getAdminGamesOverview } from '../economy-games.mjs';
import { ApiError, fields, invalid, pageParams, readJsonBody, writeAuditLog } from '../http-utils.mjs';

const BASE = '/api/admin/economy';

function syncSinksWithShopItems(sinks, shopItems) {
  if (!Array.isArray(shopItems)) return sinks;
  const next = { ...sinks };
  const map = new Map(shopItems.map((i) => [i.key, i]));
  if (map.has('bump_pass')) next.bumpThreadCost = map.get('bump_pass').price;
  if (map.has('highlight_card_24h')) next.highlightThreadCost = map.get('highlight_card_24h').price;
  if (map.has('makeup_card')) next.makeupCheckinCost = map.get('makeup_card').price;
  if (map.has('custom_seal')) next.customSealCost = map.get('custom_seal').price;
  if (map.has('seal_voucher')) next.customSealRenameCost = map.get('seal_voucher').price;
  if (map.has('invite_quota')) {
    next.redeemInviteQuotaCost = map.get('invite_quota').price;
    if (map.get('invite_quota').monthlyLimit !== undefined) {
      next.redeemInviteQuotaMonthlyMax = Math.max(0, Math.round(Number(map.get('invite_quota').monthlyLimit || 0)));
    }
  }
  if (map.has('circle_quota')) {
    next.redeemCircleQuotaCost = map.get('circle_quota').price;
    if (map.get('circle_quota').monthlyLimit !== undefined) {
      next.redeemCircleQuotaMonthlyMax = Math.max(0, Math.round(Number(map.get('circle_quota').monthlyLimit || 0)));
    }
  }
  if (map.has('change_username')) next.changeUsernameCost = map.get('change_username').price;
  return next;
}

function syncShopItemsWithSinks(shopItems, sinks) {
  if (!Array.isArray(shopItems) || !sinks) return shopItems;
  return shopItems.map((item) => {
    if (item.key === 'bump_pass' && sinks.bumpThreadCost !== undefined) return { ...item, price: sinks.bumpThreadCost };
    if (item.key === 'highlight_card_24h' && sinks.highlightThreadCost !== undefined) {
      return { ...item, price: sinks.highlightThreadCost };
    }
    if (item.key === 'makeup_card' && sinks.makeupCheckinCost !== undefined) {
      return { ...item, price: sinks.makeupCheckinCost };
    }
    if (item.key === 'custom_seal' && sinks.customSealCost !== undefined) return { ...item, price: sinks.customSealCost };
    if (item.key === 'seal_voucher' && sinks.customSealRenameCost !== undefined) {
      return { ...item, price: sinks.customSealRenameCost };
    }
    if (item.key === 'invite_quota' && sinks.redeemInviteQuotaCost !== undefined) {
      return {
        ...item,
        price: sinks.redeemInviteQuotaCost,
        monthlyLimit: sinks.redeemInviteQuotaMonthlyMax ?? item.monthlyLimit,
      };
    }
    if (item.key === 'circle_quota' && sinks.redeemCircleQuotaCost !== undefined) {
      return {
        ...item,
        price: sinks.redeemCircleQuotaCost,
        monthlyLimit: sinks.redeemCircleQuotaMonthlyMax ?? item.monthlyLimit,
      };
    }
    if (item.key === 'change_username' && sinks.changeUsernameCost !== undefined) {
      return { ...item, price: sinks.changeUsernameCost };
    }
    return item;
  });
}

export async function handleAdminEconomyRoutes(ctx) {
  const { req, res, url, path, method, db, config, send, auth, notify, ip } = ctx;
  const siteUrl = config?.siteUrl || 'https://example.com';
  if (path !== BASE && !path.startsWith(`${BASE}/`)) return false;

  // 1. Overview & leaderboard (GET /api/admin/economy/overview)
  if (method === 'GET' && path === `${BASE}/overview`) {
    auth.requirePermission(req, 'dashboard:view');
    send(200, getAdminEconomyOverview(db));
    return true;
  }

  // 2. Market items & medals overview (GET /api/admin/economy/market)
  if (method === 'GET' && path === `${BASE}/market`) {
    auth.requirePermission(req, 'dashboard:view');
    send(200, {
      ...getAdminMarketOverview(db),
      economy: getEconomySettings(db),
      defaults: DEFAULT_ECONOMY_CONFIG,
    });
    return true;
  }

  // 3. Arcade games overview (GET /api/admin/economy/games)
  if (method === 'GET' && path === `${BASE}/games`) {
    auth.requirePermission(req, 'dashboard:view');
    send(200, {
      ...getAdminGamesOverview(db),
      defaults: DEFAULT_ECONOMY_CONFIG.games,
    });
    return true;
  }

  // 4. Get full dynamic economy settings (GET /api/admin/economy/settings)
  if (method === 'GET' && path === `${BASE}/settings`) {
    auth.requirePermission(req, 'settings:manage');
    send(200, {
      economy: getEconomySettings(db),
      defaults: DEFAULT_ECONOMY_CONFIG,
    });
    return true;
  }

  // 5. Hot-update dynamic economy settings (rewards, sinks, notifications, levels[], shopItems[], medals[], uidMarket, games)
  if (method === 'PUT' && path === `${BASE}/settings`) {
    const adminUser = auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 524288);
    if (!input || typeof input !== 'object' || Array.isArray(input)) invalid();

    let next;
    if (input.reset === true) {
      next = saveEconomySettings(db, DEFAULT_ECONOMY_CONFIG);
      writeAuditLog(db, {
        user: adminUser,
        action: 'economy.settings_reset',
        targetType: 'settings',
        targetId: 'economy',
        detail: { reset: true },
        ip,
      });
    } else {
      const candidate = input.economy && typeof input.economy === 'object' ? input.economy : input;
      const prev = getEconomySettings(db);
      let nextSinks = {
        ...prev.sinks,
        ...(candidate.sinks && typeof candidate.sinks === 'object' ? candidate.sinks : {}),
      };
      let nextShopItems = Array.isArray(candidate.shopItems) ? candidate.shopItems : prev.shopItems;

      // Keep shared prices cleanly synchronized whichever panel saved
      if (Array.isArray(candidate.shopItems) && !candidate.sinks) {
        nextSinks = syncSinksWithShopItems(nextSinks, candidate.shopItems);
      } else if (candidate.sinks && !Array.isArray(candidate.shopItems)) {
        nextShopItems = syncShopItemsWithSinks(nextShopItems, candidate.sinks);
      }

      const candGames = candidate.games && typeof candidate.games === 'object' ? candidate.games : null;
      const nextGames = candGames
        ? {
            ...prev.games,
            ...candGames,
            quarry: {
              ...prev.games.quarry,
              ...(candGames.quarry && typeof candGames.quarry === 'object' ? candGames.quarry : {}),
            },
            codebreaker: {
              ...prev.games.codebreaker,
              ...(candGames.codebreaker && typeof candGames.codebreaker === 'object' ? candGames.codebreaker : {}),
            },
            mines: {
              ...prev.games.mines,
              ...(candGames.mines && typeof candGames.mines === 'object' ? candGames.mines : {}),
            },
          }
        : prev.games;

      const merged = {
        ...prev,
        ...candidate,
        rewards: { ...prev.rewards, ...(candidate.rewards && typeof candidate.rewards === 'object' ? candidate.rewards : {}) },
        sinks: nextSinks,
        notifications: {
          ...prev.notifications,
          ...(candidate.notifications && typeof candidate.notifications === 'object' ? candidate.notifications : {}),
        },
        levels: Array.isArray(candidate.levels) ? candidate.levels : prev.levels,
        shopItems: nextShopItems,
        medals: Array.isArray(candidate.medals) ? candidate.medals : prev.medals,
        uidMarket: {
          ...prev.uidMarket,
          ...(candidate.uidMarket && typeof candidate.uidMarket === 'object' ? candidate.uidMarket : {}),
        },
        onboarding: {
          ...prev.onboarding,
          ...(candidate.onboarding && typeof candidate.onboarding === 'object' ? candidate.onboarding : {}),
          rewards: {
            ...(prev.onboarding?.rewards || {}),
            ...(candidate.onboarding?.rewards && typeof candidate.onboarding.rewards === 'object'
              ? candidate.onboarding.rewards
              : {}),
          },
        },
        games: nextGames,
      };
      next = saveEconomySettings(db, merged);
      writeAuditLog(db, {
        user: adminUser,
        action: 'economy.settings_update',
        targetType: 'settings',
        targetId: 'economy',
        detail: {
          enabled: next.enabled,
          levelsCount: next.levels.length,
          shopItemsCount: next.shopItems.length,
          medalsCount: next.medals.length,
          gamesEnabled: next.games.enabled,
        },
        ip,
      });
    }

    send(200, { ok: true, economy: next });
    return true;
  }

  // 6. Global ledger search & audit (GET /api/admin/economy/ledger)
  if (method === 'GET' && path === `${BASE}/ledger`) {
    auth.requirePermission(req, 'audit:read');
    const { offset, limit } = pageParams(url, 30);
    const q = String(url.searchParams.get('q') || '').trim();
    const kind = String(url.searchParams.get('kind') || 'all').trim();
    const category = String(url.searchParams.get('category') || 'all').trim();
    const flow = String(url.searchParams.get('flow') || 'all').trim();
    const userId = String(url.searchParams.get('userId') || '').trim();
    if (!['all', 'in', 'out'].includes(flow)) invalid();
    if (category !== 'all' && !ECONOMY_CATEGORIES.has(category)) invalid();

    const lang = resolveLedgerLang(req, url, 'zh');
    send(200, queryAdminLedger(db, { q, kind, category, flow, userId, limit, offset, lang, siteUrl }));
    return true;
  }

  // 7. Admin CSV ledger export (GET /api/admin/economy/ledger/export)
  if (method === 'GET' && path === `${BASE}/ledger/export`) {
    auth.requirePermission(req, 'audit:read');
    const q = String(url.searchParams.get('q') || '').trim();
    const kind = String(url.searchParams.get('kind') || 'all').trim();
    const category = String(url.searchParams.get('category') || 'all').trim();
    const flow = String(url.searchParams.get('flow') || 'all').trim();
    if (!['all', 'in', 'out'].includes(flow)) invalid();
    if (category !== 'all' && !ECONOMY_CATEGORIES.has(category)) invalid();

    const lang = resolveLedgerLang(req, url, 'zh');
    const csv = exportAdminLedgerCsv(db, { q, kind, category, flow, lang, siteUrl });
    const buf = Buffer.from(csv, 'utf8');
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Length': String(buf.length),
      'Content-Disposition': `attachment; filename="shanshi-global-ledger-${lang}.csv"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(buf);
    return true;
  }

  // 8. Manual admin balance adjustment (POST /api/admin/economy/adjust)
  if (method === 'POST' && path === `${BASE}/adjust`) {
    const adminUser = auth.requirePermission(req, 'users:manage');
    const input = await readJsonBody(req, 8192);
    fields(input, ['userId', 'username', 'delta', 'reason'], ['delta', 'reason']);

    let targetUserId = typeof input.userId === 'string' ? input.userId.trim() : '';
    if (!targetUserId && typeof input.username === 'string' && input.username.trim()) {
      const lookup = input.username.trim().replace(/^@/, '');
      const row = /^\d+$/.test(lookup)
        ? db.prepare('SELECT id FROM users WHERE uid = ?').get(Number(lookup))
        : db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(lookup);
      if (!row) throw new ApiError(404, 'user_not_found');
      targetUserId = row.id;
    }
    if (!targetUserId) invalid('target_user_required');

    const result = adminAdjustBalance(db, notify, {
      adminUser,
      targetUserId,
      delta: Number(input.delta),
      reason: String(input.reason || ''),
      ip,
    });
    send(200, result);
    return true;
  }

  // 9. Admin grant / revoke medal
  if (method === 'POST' && path === `${BASE}/medals/grant`) {
    const adminUser = auth.requirePermission(req, 'users:manage');
    const input = await readJsonBody(req, 8192);
    fields(input, ['target', 'medalKey', 'note'], ['target', 'medalKey']);
    const result = adminGrantMedal(db, notify, {
      actor: adminUser,
      targetQuery: String(input.target || ''),
      medalKey: String(input.medalKey || '').trim(),
      note: typeof input.note === 'string' ? input.note : '',
      ip,
    });
    send(200, result);
    return true;
  }

  if (method === 'POST' && path === `${BASE}/medals/revoke`) {
    const adminUser = auth.requirePermission(req, 'users:manage');
    const input = await readJsonBody(req, 4096);
    fields(input, ['userId', 'medalKey'], ['userId', 'medalKey']);
    const result = adminRevokeMedal(db, notify, {
      actor: adminUser,
      userId: String(input.userId || '').trim(),
      medalKey: String(input.medalKey || '').trim(),
      ip,
    });
    send(200, result);
    return true;
  }

  if (method === 'POST' && path === `${BASE}/medals/sync-all`) {
    const adminUser = auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 4096);
    fields(input, [], []);
    const result = adminSyncAllAchievementMedals(db, notify, { actor: adminUser, ip });
    send(200, result);
    return true;
  }

  // 10. Admin grant avatar frame (including exclusive founding_member frame)
  if (method === 'POST' && path === `${BASE}/frames/grant`) {
    const adminUser = auth.requirePermission(req, 'users:manage');
    const input = await readJsonBody(req, 8192);
    fields(input, ['target', 'frameKey', 'note'], ['target', 'frameKey']);
    const result = adminGrantAvatarFrame(db, notify, {
      actor: adminUser,
      targetQuery: String(input.target || ''),
      frameKey: String(input.frameKey || '').trim(),
      note: typeof input.note === 'string' ? input.note : '',
      ip,
    });
    send(200, result);
    return true;
  }

  // 11. Admin grant identity style cosmetic (name_style / card_theme / seal_style)
  if (method === 'POST' && path === `${BASE}/cosmetics/grant`) {
    const adminUser = auth.requirePermission(req, 'users:manage');
    const input = await readJsonBody(req, 8192);
    fields(input, ['target', 'itemKey', 'note'], ['target', 'itemKey']);
    const result = adminGrantCosmetic(db, notify, {
      actor: adminUser,
      targetQuery: String(input.target || ''),
      itemKey: String(input.itemKey || '').trim(),
      note: typeof input.note === 'string' ? input.note : '',
      ip,
    });
    send(200, result);
    return true;
  }

  throw new ApiError(404, 'not_found');
}
