import {
  ECONOMY_CATEGORIES,
  exportUserLedgerCsv,
  getTargetTipSummary,
  getUserEconomySummary,
  performDailyCheckin,
  performMakeupCheckin,
  queryUserLedger,
  redeemBenefit,
  transferTip,
  upgradeCoinLevel,
} from '../economy.mjs';
import {
  activateBagItem,
  buyShopItem,
  checkAndGrantAchievementMedals,
  equipAvatarFrame,
  equipMedals,
  equipUserCosmetic,
  getMedalsCatalogForUser,
  getShopCatalogForUser,
  getUidMarketCatalog,
  getUidRulePool,
  purchaseMarketUid,
  purchaseMedal,
  quoteCustomUid,
} from '../economy-market.mjs';
import {
  actBlackjackGame,
  cashoutHiLoGame,
  cashoutMinesGame,
  getArcadeLeaderboard,
  getArcadeOverviewForUser,
  guessCodebreaker,
  guessHiLoGame,
  playQuarryDraw,
  revealMinesTile,
  skipHiLoCard,
  spinWheelGame,
  startBlackjackGame,
  startCodebreaker,
  startHiLoGame,
  startMinesGame,
} from '../economy-games.mjs';
import { resolveLedgerLang } from '../economy-i18n.mjs';
import { ApiError, fields, invalid, pageParams, readJsonBody } from '../http-utils.mjs';
import {
  claimAllOnboardingQuests,
  claimOnboardingGraduation,
  claimOnboardingQuest,
  getOnboardingQuestsStatus,
} from '../onboarding-quests.mjs';
import { claimWeeklyQuest, getWeeklyQuestsStatus } from '../weekly-quests.mjs';

const BASE = '/api/economy';

export async function handleEconomyRoutes(ctx) {
  const { req, res, url, path, method, db, config, send, auth, notify } = ctx;
  const siteUrl = config?.siteUrl || 'https://example.com';
  if (path !== BASE && !path.startsWith(`${BASE}/`)) return false;

  // 1. Public target tip summary (GET /api/economy/tips?targetType=post|thread|reply&targetId=...)
  if (method === 'GET' && path === `${BASE}/tips`) {
    const targetType = String(url.searchParams.get('targetType') || '').trim();
    const targetId = String(url.searchParams.get('targetId') || '').trim();
    if (!['post', 'thread', 'reply'].includes(targetType) || !targetId || targetId.length > 128) {
      invalid();
    }
    send(200, getTargetTipSummary(db, targetType, targetId));
    return true;
  }

  // 2. Public-browsable catalogs (optionally enriched when logged in)
  if (method === 'GET' && path === `${BASE}/shop`) {
    const viewer = auth.currentMember(req);
    send(200, getShopCatalogForUser(db, viewer?.id || null));
    return true;
  }

  if (method === 'GET' && path === `${BASE}/medals`) {
    const viewer = auth.currentMember(req);
    send(200, getMedalsCatalogForUser(db, viewer?.id || null));
    return true;
  }

  if (method === 'GET' && path === `${BASE}/uids`) {
    const viewer = auth.currentMember(req);
    const category = String(url.searchParams.get('category') || 'all').trim();
    const digitsRaw = String(url.searchParams.get('digits') || 'all').trim();
    const digits = ['all', 'short', '4', 'long'].includes(digitsRaw) ? digitsRaw : 'all';
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 24);
    const noFour = url.searchParams.get('noFour') === '1' || url.searchParams.get('noFour') === 'true';
    const priceBandRaw = String(url.searchParams.get('priceBand') || 'all').trim();
    const priceBand = ['all', 'lte400', '401_800', 'gt800'].includes(priceBandRaw) ? priceBandRaw : 'all';
    const affordableOnly =
      url.searchParams.get('affordableOnly') === '1' || url.searchParams.get('affordableOnly') === 'true';
    const sortRaw = String(url.searchParams.get('sort') || 'featured').trim();
    const sort = ['featured', 'price_asc', 'price_desc', 'uid_asc', 'digits_asc'].includes(sortRaw)
      ? sortRaw
      : 'featured';
    const offset = Number(url.searchParams.get('offset') || 0);
    const limit = Number(url.searchParams.get('limit') || 24);

    send(
      200,
      getUidMarketCatalog(db, viewer?.id || null, {
        category,
        digits,
        q,
        noFour,
        priceBand,
        affordableOnly,
        sort,
        offset,
        limit,
      }),
    );
    return true;
  }

  if (method === 'GET' && path === `${BASE}/uids/pool`) {
    const ruleId = String(url.searchParams.get('ruleId') || '').trim();
    const digitsRaw = String(url.searchParams.get('digits') || 'all').trim();
    const digits = ['all', 'short', '4', 'long'].includes(digitsRaw) ? digitsRaw : 'all';
    const seed = Number(url.searchParams.get('seed') || 0);
    const limit = Number(url.searchParams.get('limit') || 18);
    send(200, getUidRulePool(db, { ruleId, digits, seed, limit }));
    return true;
  }

  if (method === 'GET' && path === `${BASE}/uids/quote`) {
    const rawUid = String(url.searchParams.get('uid') || '').trim();
    send(200, quoteCustomUid(db, rawUid));
    return true;
  }

  if (method === 'GET' && path === `${BASE}/games`) {
    const viewer = auth.currentMember(req);
    send(200, getArcadeOverviewForUser(db, viewer?.id || null));
    return true;
  }

  if (method === 'GET' && path === `${BASE}/games/leaderboard`) {
    const viewer = auth.currentMember(req);
    send(
      200,
      getArcadeLeaderboard(db, viewer?.id || null, {
        game: String(url.searchParams.get('game') || 'all').toLowerCase(),
        period: String(url.searchParams.get('period') || 'all').toLowerCase(),
        metric: String(url.searchParams.get('metric') || 'net').toLowerCase(),
        limit: Number(url.searchParams.get('limit') || 30),
      }),
    );
    return true;
  }

  // 1b. Public/Member Weekly Quests status (GET /api/economy/quests)
  if (method === 'GET' && path === `${BASE}/quests`) {
    const viewer = auth.currentMember(req);
    send(200, getWeeklyQuestsStatus(db, viewer?.id || null));
    return true;
  }

  // 1c. Public/Member Onboarding Quests status (GET /api/economy/onboarding)
  if (method === 'GET' && path === `${BASE}/onboarding`) {
    const viewer = auth.currentMember(req);
    send(200, getOnboardingQuestsStatus(db, viewer?.id || null));
    return true;
  }

  // All remaining /api/economy/* routes require an authenticated member (or staff acting as member)
  const user = auth.requireMember(req);

  // 2b. Claim completed Weekly Quest reward (POST /api/economy/quests/claim)
  if (method === 'POST' && path === `${BASE}/quests/claim`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['questKey'], ['questKey']);
    const result = claimWeeklyQuest(db, notify, {
      userId: user.id,
      questKey: String(input.questKey || '').trim(),
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
    });
    return true;
  }

  // 2c. Claim Onboarding Quest step(s) (POST /api/economy/onboarding/claim)
  if (method === 'POST' && path === `${BASE}/onboarding/claim`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['questKey', 'claimAll'], []);
    const result = input.claimAll
      ? claimAllOnboardingQuests(db, notify, { userId: user.id })
      : claimOnboardingQuest(db, notify, {
          userId: user.id,
          questKey: String(input.questKey || '').trim(),
        });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id, { silent: true });
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
    });
    return true;
  }

  // 2d. Claim Onboarding Graduation Grand Reward (POST /api/economy/onboarding/claim-graduation)
  if (method === 'POST' && path === `${BASE}/onboarding/claim-graduation`) {
    const input = await readJsonBody(req, 4096);
    fields(input, [], []);
    const result = claimOnboardingGraduation(db, notify, { userId: user.id });
    // Silent check so meta-medals (e.g. m_frames_1 / m_medals_5) unlock atomically without double inbox spam
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id, { silent: true });
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
    });
    return true;
  }

  // 3. Personal wallet summary (GET /api/economy/summary)
  if (method === 'GET' && path === `${BASE}/summary`) {
    send(200, getUserEconomySummary(db, user.id));
    return true;
  }

  // 4. Daily check-in (POST /api/economy/checkin)
  if (method === 'POST' && path === `${BASE}/checkin`) {
    const input = await readJsonBody(req, 4096);
    fields(input, [], []);
    const result = performDailyCheckin(db, user.id);
    // L1 daily check-in returns newlyGrantedMedals inline for toast without adding inbox noise
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id, { silent: true });
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      summary: getUserEconomySummary(db, user.id),
    });
    return true;
  }

  // 5. Makeup check-in stone (POST /api/economy/checkin/makeup)
  if (method === 'POST' && path === `${BASE}/checkin/makeup`) {
    const input = await readJsonBody(req, 4096);
    fields(input, [], []);
    const result = performMakeupCheckin(db, user.id);
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      summary: getUserEconomySummary(db, user.id),
    });
    return true;
  }

  // 6. Active spend-to-ascend level up (POST /api/economy/level-up)
  if (method === 'POST' && path === `${BASE}/level-up`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['useDiscountVoucher'], []);
    const result = upgradeCoinLevel(db, notify, user.id, {
      useDiscountVoucher: Boolean(input.useDiscountVoucher),
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, { ...result, newlyGrantedMedals: medalsCheck.newlyGranted, summary: getUserEconomySummary(db, user.id) });
    return true;
  }

  // 7. Paginated & filterable personal ledger (GET /api/economy/ledger)
  if (method === 'GET' && path === `${BASE}/ledger`) {
    const { offset, limit } = pageParams(url, 25);
    const period = String(url.searchParams.get('period') || 'month');
    const flow = String(url.searchParams.get('flow') || 'all');
    const category = String(url.searchParams.get('category') || 'all');
    if (!['month', '30d', '7d', 'all'].includes(period)) invalid();
    if (!['all', 'in', 'out'].includes(flow)) invalid();
    if (category !== 'all' && !ECONOMY_CATEGORIES.has(category)) invalid();

    const lang = resolveLedgerLang(req, url, 'en');
    send(200, queryUserLedger(db, user.id, { period, flow, category, limit, offset, lang, siteUrl }));
    return true;
  }

  // 8. CSV Export of personal ledger (GET /api/economy/ledger/export)
  if (method === 'GET' && path === `${BASE}/ledger/export`) {
    const period = String(url.searchParams.get('period') || 'all');
    const flow = String(url.searchParams.get('flow') || 'all');
    const category = String(url.searchParams.get('category') || 'all');
    if (!['month', '30d', '7d', 'all'].includes(period)) invalid();
    if (!['all', 'in', 'out'].includes(flow)) invalid();
    if (category !== 'all' && !ECONOMY_CATEGORIES.has(category)) invalid();

    const lang = resolveLedgerLang(req, url, 'en');
    const csv = exportUserLedgerCsv(db, user.id, { period, flow, category, lang, siteUrl });
    const buf = Buffer.from(csv, 'utf8');
    const filename = `shanshi-ledger-${user.username}-${period}-${lang}.csv`;
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Length': String(buf.length),
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(buf);
    return true;
  }

  // 9. Tip creator (POST /api/economy/tip)
  if (method === 'POST' && path === `${BASE}/tip`) {
    const input = await readJsonBody(req, 8192);
    fields(input, ['targetType', 'targetId', 'amount', 'message'], ['targetType', 'targetId', 'amount']);
    const result = transferTip(db, notify, {
      senderId: user.id,
      targetType: String(input.targetType || '').trim(),
      targetId: String(input.targetId || '').trim(),
      amount: Number(input.amount),
      message: typeof input.message === 'string' ? input.message : '',
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    if (result.recipientId && result.recipientId !== user.id) {
      checkAndGrantAchievementMedals(db, notify, result.recipientId);
    }
    send(200, { ...result, newlyGrantedMedals: medalsCheck.newlyGranted });
    return true;
  }

  // 10. Redeem account privileges (POST /api/economy/redeem)
  if (method === 'POST' && path === `${BASE}/redeem`) {
    const input = await readJsonBody(req, 8192);
    fields(input, ['kind', 'text', 'enabled', 'username'], ['kind']);
    const kind = String(input.kind || '').trim();
    const result = redeemBenefit(db, {
      userId: user.id,
      kind,
      payload: {
        text: input.text,
        enabled: input.enabled,
        username: input.username,
      },
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      shop: getShopCatalogForUser(db, user.id),
      summary: getUserEconomySummary(db, user.id),
    });
    return true;
  }

  // 11. Shop & Bag mutations
  if (method === 'POST' && path === `${BASE}/shop/buy`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['itemKey', 'quantity', 'useCoupon'], ['itemKey']);
    const result = buyShopItem(db, {
      userId: user.id,
      itemKey: String(input.itemKey || '').trim(),
      quantity: input.quantity !== undefined ? Number(input.quantity) : 1,
      useCoupon: Boolean(input.useCoupon),
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      shop: getShopCatalogForUser(db, user.id),
      summary: getUserEconomySummary(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/bag/use`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['itemKey'], ['itemKey']);
    const result = activateBagItem(db, {
      userId: user.id,
      itemKey: String(input.itemKey || '').trim(),
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      shop: getShopCatalogForUser(db, user.id),
      summary: getUserEconomySummary(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/bag/equip-frame`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['frameKey'], []);
    const result = equipAvatarFrame(db, {
      userId: user.id,
      frameKey: typeof input.frameKey === 'string' ? input.frameKey : '',
    });
    send(200, {
      ...result,
      shop: getShopCatalogForUser(db, user.id),
      summary: getUserEconomySummary(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/bag/equip-cosmetic`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['slot', 'itemKey'], ['slot']);
    const result = equipUserCosmetic(db, {
      userId: user.id,
      slot: String(input.slot || '').trim(),
      itemKey: typeof input.itemKey === 'string' ? input.itemKey : '',
    });
    send(200, {
      ...result,
      shop: getShopCatalogForUser(db, user.id),
      summary: getUserEconomySummary(db, user.id),
    });
    return true;
  }

  // 12. Medals mutations
  if (method === 'POST' && path === `${BASE}/medals/check`) {
    const input = await readJsonBody(req, 4096);
    fields(input, [], []);
    const resCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ok: true,
      newlyGranted: resCheck.newlyGranted,
      catalog: getMedalsCatalogForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/medals/buy`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['medalKey'], ['medalKey']);
    const result = purchaseMedal(db, notify, {
      userId: user.id,
      medalKey: String(input.medalKey || '').trim(),
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      catalog: getMedalsCatalogForUser(db, user.id),
      summary: getUserEconomySummary(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/medals/equip`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['medalKeys'], ['medalKeys']);
    const result = equipMedals(db, {
      userId: user.id,
      medalKeys: input.medalKeys,
    });
    send(200, {
      ...result,
      catalog: getMedalsCatalogForUser(db, user.id),
    });
    return true;
  }

  // 13. UID Market purchase
  if (method === 'POST' && path === `${BASE}/uids/buy`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['uid'], ['uid']);
    const result = purchaseMarketUid(db, notify, {
      userId: user.id,
      targetUid: input.uid,
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      market: getUidMarketCatalog(db, user.id),
      summary: getUserEconomySummary(db, user.id),
    });
    return true;
  }

  // 14. Arcade Games mutations
  if (method === 'POST' && path === `${BASE}/games/quarry/draw`) {
    const input = await readJsonBody(req, 4096);
    fields(input, [], []);
    const result = playQuarryDraw(db, notify, { userId: user.id });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/codebreaker/start`) {
    const input = await readJsonBody(req, 4096);
    fields(input, [], []);
    const result = startCodebreaker(db, { userId: user.id });
    send(200, {
      ...result,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/codebreaker/guess`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['sessionId', 'guess'], ['sessionId', 'guess']);
    const result = guessCodebreaker(db, notify, {
      userId: user.id,
      sessionId: String(input.sessionId || '').trim(),
      guess: String(input.guess || '').trim(),
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/mines/start`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['betAmount', 'mineCount'], ['betAmount', 'mineCount']);
    const result = startMinesGame(db, {
      userId: user.id,
      betAmount: Number(input.betAmount),
      mineCount: Number(input.mineCount),
    });
    send(200, {
      ...result,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/mines/reveal`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['sessionId', 'tileIndex'], ['sessionId', 'tileIndex']);
    const result = revealMinesTile(db, {
      userId: user.id,
      sessionId: String(input.sessionId || '').trim(),
      tileIndex: Number(input.tileIndex),
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/mines/cashout`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['sessionId'], ['sessionId']);
    const result = cashoutMinesGame(db, {
      userId: user.id,
      sessionId: String(input.sessionId || '').trim(),
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/wheel/spin`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['betAmount', 'useTicket'], []);
    const result = spinWheelGame(db, notify, {
      userId: user.id,
      betAmount: input.betAmount !== undefined ? Number(input.betAmount) : undefined,
      useTicket: input.useTicket !== undefined ? Boolean(input.useTicket) : true,
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/blackjack/start`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['betAmount'], ['betAmount']);
    const result = startBlackjackGame(db, {
      userId: user.id,
      betAmount: Number(input.betAmount),
    });
    const medalsCheck =
      result.session?.status !== 'active' ? checkAndGrantAchievementMedals(db, notify, user.id) : { newlyGranted: [] };
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/blackjack/action`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['sessionId', 'action'], ['sessionId', 'action']);
    const result = actBlackjackGame(db, {
      userId: user.id,
      sessionId: String(input.sessionId || '').trim(),
      action: String(input.action || '').trim(),
    });
    const medalsCheck =
      result.session?.status !== 'active' ? checkAndGrantAchievementMedals(db, notify, user.id) : { newlyGranted: [] };
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/hilo/start`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['betAmount'], ['betAmount']);
    const result = startHiLoGame(db, {
      userId: user.id,
      betAmount: Number(input.betAmount),
    });
    send(200, {
      ...result,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/hilo/guess`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['sessionId', 'direction'], ['sessionId', 'direction']);
    const result = guessHiLoGame(db, {
      userId: user.id,
      sessionId: String(input.sessionId || '').trim(),
      direction: String(input.direction || '').trim(),
    });
    const medalsCheck =
      result.session?.status !== 'active' ? checkAndGrantAchievementMedals(db, notify, user.id) : { newlyGranted: [] };
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/hilo/skip`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['sessionId'], ['sessionId']);
    const result = skipHiLoCard(db, {
      userId: user.id,
      sessionId: String(input.sessionId || '').trim(),
    });
    send(200, {
      ...result,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/games/hilo/cashout`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['sessionId'], ['sessionId']);
    const result = cashoutHiLoGame(db, {
      userId: user.id,
      sessionId: String(input.sessionId || '').trim(),
    });
    const medalsCheck = checkAndGrantAchievementMedals(db, notify, user.id);
    send(200, {
      ...result,
      newlyGrantedMedals: medalsCheck.newlyGranted,
      arcade: getArcadeOverviewForUser(db, user.id),
    });
    return true;
  }

  throw new ApiError(404, 'not_found');
}
