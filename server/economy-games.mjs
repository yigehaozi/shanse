import { randomInt, randomUUID } from 'node:crypto';
import { getBizDate, resolveUserLevelState } from './economy-config.mjs';
import {
  addInventoryQtyTx,
  applyLedgerDelta,
  consumeInventoryQtyTx,
  getEconomySettings,
  getUserInventoryMap,
  withEconomyTx,
} from './economy.mjs';
import { checkAndGrantAchievementMedals, grantMedalTx } from './economy-market.mjs';
import { ApiError, gravatarAvatarUrl } from './http-utils.mjs';
import { classifyUidVanity } from './uid.mjs';

function parseState(raw) {
  try {
    const obj = JSON.parse(raw || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

function getTodayPlaysCount(db, userId, gameType, bizDate) {
  return Number(
    db
      .prepare('SELECT COUNT(*) AS c FROM economy_game_sessions WHERE user_id = ? AND game_type = ? AND biz_date = ?')
      .get(userId, gameType, bizDate)?.c || 0,
  );
}

function getArcadeLimitBonus(userRow, bizDate) {
  if (!userRow || userRow.arcade_limit_bonus_date !== bizDate) return 0;
  return Math.max(0, Number(userRow.arcade_limit_bonus_amount || 0));
}

/* ── Helper: Mines Multiplier Formula ─────────────────────────────────────── */

export function computeMinesMultiplier(mineCount, safeRevealed, houseEdgePct = 5, maxMultiplier = 12) {
  const m = Math.max(1, Math.min(20, Math.round(Number(mineCount || 5))));
  const k = Math.max(0, Math.min(25 - m, Math.round(Number(safeRevealed || 0))));
  if (k === 0) return 1;
  let survivalProb = 1;
  for (let i = 0; i < k; i++) {
    survivalProb *= (25 - m - i) / (25 - i);
  }
  if (survivalProb <= 0) return maxMultiplier;
  const edgeFactor = Math.max(0.5, (100 - Math.max(0, Math.min(35, Number(houseEdgePct || 5)))) / 100);
  const raw = (1 / survivalProb) * edgeFactor;
  const capped = Math.min(Number(maxMultiplier || 12), Math.max(1.02, raw));
  return Math.round(capped * 100) / 100;
}

/* ── 1. Quarry Blind Box (采石工坊 · 山石盲盒) ─────────────────────────────── */

function getQuarryPityCount(db, userId, pityThreshold) {
  const recent = db
    .prepare(
      `SELECT state_json FROM economy_game_sessions
       WHERE user_id = ? AND game_type = 'quarry'
       ORDER BY created_at DESC LIMIT ?`,
    )
    .all(userId, Math.max(1, pityThreshold));
  let dryStreak = 0;
  for (const r of recent) {
    const st = parseState(r.state_json);
    if (st.rarity === 'rare' || st.rarity === 'legendary') break;
    dryStreak++;
  }
  return dryStreak;
}

function weightedPick(pool) {
  const scaled = pool.map((p) => ({ item: p, w: Math.max(1, Math.round(Number(p.weight || 0) * 100)) }));
  const total = scaled.reduce((acc, x) => acc + x.w, 0);
  let roll = randomInt(0, total);
  for (const entry of scaled) {
    if (roll < entry.w) return entry.item;
    roll -= entry.w;
  }
  return scaled[scaled.length - 1].item;
}

export function playQuarryDraw(db, notify, { userId, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.quarry.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const qCfg = cfg.games.quarry;
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const user = db
      .prepare(
        "SELECT id, coin_balance, arcade_limit_bonus_date, arcade_limit_bonus_amount, quarry_pity_bonus FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const effectiveDailyMax = qCfg.dailyMaxPlays + getArcadeLimitBonus(user, bizDate);
    const todayCount = getTodayPlaysCount(db, userId, 'quarry', bizDate);
    if (todayCount >= effectiveDailyMax) {
      throw new ApiError(429, 'game_daily_limit_reached', {
        used: todayCount,
        limit: effectiveDailyMax,
      });
    }

    const pityBonus = Math.max(0, Number(user.quarry_pity_bonus || 0));
    const dryStreak = getQuarryPityCount(db, userId, qCfg.pityThreshold) + pityBonus;
    const isPityHit = dryStreak >= qCfg.pityThreshold - 1;
    const activePool = qCfg.prizes.filter((p) => p.weight > 0);
    const rarePool = activePool.filter((p) => p.rarity === 'rare' || p.rarity === 'legendary');
    const chosenPool = isPityHit && rarePool.length > 0 ? rarePool : activePool;
    const prize = weightedPick(chosenPool);

    const sessionId = randomUUID();
    const usedTicket = consumeInventoryQtyTx(db, userId, 'quarry_free_ticket', 1, nowIso);
    const actualCost = usedTicket ? 0 : qCfg.cost;
    let balanceAfter = Number(user.coin_balance || 0);
    if (actualCost > 0) {
      const betRes = applyLedgerDelta(db, {
        userId,
        delta: -actualCost,
        kind: 'game_quarry_bet',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'game_quarry',
        refId: sessionId,
        note: '采石工坊开启原石盲盒',
        meta: { sessionId, cost: actualCost },
        idempotencyKey: `quarry_bet:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = betRes.balanceAfter;
    }

    let coinsWon = 0;
    let itemWon = null;
    let medalWon = null;
    let convertedToCoins = false;

    if (prize.kind === 'coins') {
      coinsWon = Math.max(0, Math.round(Number(prize.value || prize.fallbackCoins || 0)));
    } else if (prize.kind === 'item') {
      addInventoryQtyTx(db, userId, prize.value, 1, nowIso);
      itemWon = prize.value;
    } else if (prize.kind === 'medal') {
      const grant = grantMedalTx(db, {
        userId,
        medalKey: prize.value,
        source: 'quarry',
        note: '采石工坊盲盒开出稀有勋章',
        nowIso,
      });
      if (grant.granted) {
        medalWon = prize.value;
      } else {
        convertedToCoins = true;
        coinsWon = Math.max(0, Number(prize.fallbackCoins || 100));
      }
    }

    if (coinsWon > 0) {
      const winRes = applyLedgerDelta(db, {
        userId,
        delta: coinsWon,
        kind: 'game_quarry_win',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        countEarned: false,
        bizDate,
        refType: 'game_quarry',
        refId: sessionId,
        note: convertedToCoins
          ? `采石工坊开出重复勋章折算 +${coinsWon} ${cfg.currencySymbol}`
          : `采石工坊开出「${prize.labelZh}」+${coinsWon} ${cfg.currencySymbol}`,
        meta: { sessionId, prizeKey: prize.key, rarity: prize.rarity, convertedToCoins },
        idempotencyKey: `quarry_win:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = winRes.balanceAfter;
    }

    const state = {
      prizeKey: prize.key,
      labelZh: prize.labelZh,
      labelEn: prize.labelEn,
      kind: prize.kind,
      value: prize.value,
      rarity: prize.rarity,
      coinsWon,
      itemWon,
      medalWon,
      convertedToCoins,
      isPityHit,
    };

    db.prepare(
      `INSERT INTO economy_game_sessions (
        id, user_id, game_type, status, bet_amount, payout_amount, state_json, biz_date, created_at, finished_at
      ) VALUES (?, ?, 'quarry', 'won', ?, ?, ?, ?, ?, ?)`,
    ).run(sessionId, userId, actualCost, coinsWon, JSON.stringify(state), bizDate, nowIso, nowIso);

    const hitHighRarity = prize.rarity === 'rare' || prize.rarity === 'legendary';
    if (hitHighRarity && pityBonus > 0) {
      db.prepare('UPDATE users SET quarry_pity_bonus = 0 WHERE id = ?').run(userId);
    }
    const nextDryStreak = hitHighRarity ? 0 : dryStreak + 1;

    return {
      ok: true,
      sessionId,
      cost: actualCost,
      usedTicket,
      balanceAfter,
      prize: state,
      todayUsed: todayCount + 1,
      dailyLimit: effectiveDailyMax,
      pityProgress: nextDryStreak,
      pityThreshold: qCfg.pityThreshold,
    };
  });
}

/* ── 2. Swiss Codebreaker (山色密码破译 · 4位数字精密推理) ──────────────────── */

function generateSecretCode() {
  const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  for (let i = digits.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  return digits.slice(0, 4).join('');
}

function evaluateCodeGuess(secret, guess) {
  let bulls = 0;
  let cows = 0;
  for (let i = 0; i < 4; i++) {
    if (guess[i] === secret[i]) {
      bulls++;
    } else if (secret.includes(guess[i])) {
      cows++;
    }
  }
  return { bulls, cows };
}

function sanitizeCodebreakerSession(row, cbCfg) {
  if (!row) return null;
  const st = parseState(row.state_json);
  const finished = row.status !== 'active';
  return {
    sessionId: row.id,
    status: row.status,
    betAmount: Number(row.bet_amount || 0),
    payoutAmount: Number(row.payout_amount || 0),
    maxAttempts: Number(st.maxAttempts || cbCfg.maxAttempts || 6),
    attempts: Array.isArray(st.attempts) ? st.attempts : [],
    secret: finished ? st.secret || '' : null,
    createdAt: row.created_at,
    finishedAt: row.finished_at || null,
  };
}

export function startCodebreaker(db, { userId, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.codebreaker.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const cbCfg = cfg.games.codebreaker;
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const active = db
      .prepare(
        "SELECT * FROM economy_game_sessions WHERE user_id = ? AND game_type = 'codebreaker' AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
    if (active) {
      const u = db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId);
      return {
        ok: true,
        resumed: true,
        balanceAfter: Number(u?.coin_balance || 0),
        session: sanitizeCodebreakerSession(active, cbCfg),
      };
    }

    const user = db
      .prepare(
        "SELECT id, coin_balance, arcade_limit_bonus_date, arcade_limit_bonus_amount, codebreaker_extra_attempts FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const effectiveDailyMax = cbCfg.dailyMaxPlays + getArcadeLimitBonus(user, bizDate);
    const todayCount = getTodayPlaysCount(db, userId, 'codebreaker', bizDate);
    if (todayCount >= effectiveDailyMax) {
      throw new ApiError(429, 'game_daily_limit_reached', {
        used: todayCount,
        limit: effectiveDailyMax,
      });
    }

    const sessionId = randomUUID();
    const usedTicket = consumeInventoryQtyTx(db, userId, 'codebreaker_ticket', 1, nowIso);
    const actualCost = usedTicket ? 0 : cbCfg.cost;
    let balanceAfter = Number(user.coin_balance || 0);
    if (actualCost > 0) {
      const betRes = applyLedgerDelta(db, {
        userId,
        delta: -actualCost,
        kind: 'game_codebreaker_bet',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'game_codebreaker',
        refId: sessionId,
        note: '开启山色密码破译挑战',
        meta: { sessionId, cost: actualCost },
        idempotencyKey: `cb_bet:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = betRes.balanceAfter;
    }

    const extraAttempts = Math.max(0, Math.min(4, Number(user.codebreaker_extra_attempts || 0)));
    if (extraAttempts > 0) {
      db.prepare('UPDATE users SET codebreaker_extra_attempts = 0 WHERE id = ?').run(userId);
    }

    const state = {
      secret: generateSecretCode(),
      maxAttempts: cbCfg.maxAttempts + extraAttempts,
      attempts: [],
    };
    db.prepare(
      `INSERT INTO economy_game_sessions (
        id, user_id, game_type, status, bet_amount, payout_amount, state_json, biz_date, created_at
      ) VALUES (?, ?, 'codebreaker', 'active', ?, 0, ?, ?, ?)`,
    ).run(sessionId, userId, actualCost, JSON.stringify(state), bizDate, nowIso);

    const row = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      resumed: false,
      usedTicket,
      extraAttempts,
      balanceAfter,
      session: sanitizeCodebreakerSession(row, cbCfg),
    };
  });
}

export function guessCodebreaker(db, notify, { userId, sessionId, guess, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.codebreaker.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const cbCfg = cfg.games.codebreaker;
  const clean = String(guess || '').trim();
  if (!/^\d{4}$/.test(clean) || new Set(clean).size !== 4) {
    throw new ApiError(400, 'invalid_code_guess');
  }

  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  const out = withEconomyTx(db, () => {
    const row = db
      .prepare("SELECT * FROM economy_game_sessions WHERE id = ? AND user_id = ? AND game_type = 'codebreaker'")
      .get(sessionId, userId);
    if (!row) throw new ApiError(404, 'game_session_not_found');
    if (row.status !== 'active') throw new ApiError(409, 'game_already_finished');

    const st = parseState(row.state_json);
    const maxAttempts = Number(st.maxAttempts || cbCfg.maxAttempts || 6);
    const attempts = Array.isArray(st.attempts) ? [...st.attempts] : [];
    const { bulls, cows } = evaluateCodeGuess(st.secret, clean);
    attempts.push({ step: attempts.length + 1, guess: clean, bulls, cows });
    st.attempts = attempts;

    let nextStatus = 'active';
    let payout = 0;
    let finishedAt = null;
    const u = db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId);
    let balanceAfter = Number(u?.coin_balance || 0);

    if (bulls === 4) {
      nextStatus = 'won';
      finishedAt = nowIso;
      const steps = attempts.length;
      if (steps <= 3) payout = cbCfg.rewardStep1_3;
      else if (steps === 4) payout = cbCfg.rewardStep4;
      else if (steps === 5) payout = cbCfg.rewardStep5;
      else payout = cbCfg.rewardStep6;

      if (payout > 0) {
        const winRes = applyLedgerDelta(db, {
          userId,
          delta: payout,
          kind: 'game_codebreaker_win',
          category: 'arcade_game',
          countsTowardDailyCap: false,
          countEarned: false,
          bizDate,
          refType: 'game_codebreaker',
          refId: sessionId,
          note: `密码破译成功（${steps} 步破译）+${payout} ${cfg.currencySymbol}`,
          meta: { sessionId, steps, payout },
          idempotencyKey: `cb_win:${sessionId}`,
          createdAt: nowIso,
        });
        balanceAfter = winRes.balanceAfter;
      }
    } else if (attempts.length >= maxAttempts) {
      nextStatus = 'lost';
      finishedAt = nowIso;
    }

    db.prepare(
      'UPDATE economy_game_sessions SET status = ?, payout_amount = ?, state_json = ?, finished_at = ? WHERE id = ?',
    ).run(nextStatus, payout, JSON.stringify(st), finishedAt, sessionId);

    const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      won: nextStatus === 'won',
      payout,
      balanceAfter,
      session: sanitizeCodebreakerSession(updated, cbCfg),
    };
  });

  if (out.won) {
    try {
      const medalCheck = checkAndGrantAchievementMedals(db, notify, userId, { nowDate });
      if (medalCheck.newlyGranted?.length) {
        out.newlyGrantedMedals = medalCheck.newlyGranted;
      }
    } catch {
      /* non-blocking */
    }
  }
  return out;
}

/* ── 3. Shanshi Mines (山石探矿 · 5×5 瑞士网格扫石) ────────────────────────── */

function generateMinePositions(mineCount) {
  const indices = Array.from({ length: 25 }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices.slice(0, mineCount).sort((a, b) => a - b);
}

function sanitizeMinesSession(row, mCfg) {
  if (!row) return null;
  const st = parseState(row.state_json);
  const finished = row.status !== 'active';
  const revealed = Array.isArray(st.revealed) ? st.revealed : [];
  const mineCount = Number(st.mineCount || 5);
  const betAmount = Number(row.bet_amount || 0);
  const currentMultiplier =
    row.status === 'lost'
      ? 0
      : computeMinesMultiplier(mineCount, revealed.length, mCfg.houseEdgePct, mCfg.maxPayoutMultiplier);
  const nextMultiplier =
    finished || revealed.length >= 25 - mineCount
      ? currentMultiplier
      : computeMinesMultiplier(mineCount, revealed.length + 1, mCfg.houseEdgePct, mCfg.maxPayoutMultiplier);
  const currentPayout =
    row.status === 'cashed_out' || row.status === 'won'
      ? Number(row.payout_amount || 0)
      : row.status === 'lost'
        ? 0
        : revealed.length > 0
          ? Math.floor(betAmount * currentMultiplier)
          : 0;

  return {
    sessionId: row.id,
    status: row.status,
    betAmount,
    mineCount,
    revealed,
    defusedMines: Array.isArray(st.defusedMines) ? st.defusedMines : [],
    shieldUsed: Boolean(st.shieldUsed),
    hitMine: st.hitMine !== undefined ? st.hitMine : null,
    mines: finished ? (Array.isArray(st.mines) ? st.mines : []) : null,
    currentMultiplier,
    nextMultiplier,
    currentPayout,
    payoutAmount: Number(row.payout_amount || 0),
    createdAt: row.created_at,
    finishedAt: row.finished_at || null,
  };
}

export function startMinesGame(db, { userId, betAmount, mineCount = 5, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.mines.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const mCfg = cfg.games.mines;
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const active = db
      .prepare(
        "SELECT * FROM economy_game_sessions WHERE user_id = ? AND game_type = 'mines' AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
    if (active) {
      const u = db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId);
      return {
        ok: true,
        resumed: true,
        balanceAfter: Number(u?.coin_balance || 0),
        session: sanitizeMinesSession(active, mCfg),
      };
    }

    const bet = Math.round(Number(betAmount || mCfg.betOptions[0] || 10));
    const minesNum = Math.round(Number(mineCount || mCfg.mineOptions[0] || 5));
    if (!mCfg.betOptions.includes(bet)) throw new ApiError(400, 'invalid_bet_amount');
    if (!mCfg.mineOptions.includes(minesNum)) throw new ApiError(400, 'invalid_mine_count');

    const user = db
      .prepare(
        "SELECT id, coin_balance, arcade_limit_bonus_date, arcade_limit_bonus_amount FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const effectiveDailyMax = mCfg.dailyMaxPlays + getArcadeLimitBonus(user, bizDate);
    const todayCount = getTodayPlaysCount(db, userId, 'mines', bizDate);
    if (todayCount >= effectiveDailyMax) {
      throw new ApiError(429, 'game_daily_limit_reached', {
        used: todayCount,
        limit: effectiveDailyMax,
      });
    }

    const sessionId = randomUUID();
    const betRes = applyLedgerDelta(db, {
      userId,
      delta: -bet,
      kind: 'game_mines_bet',
      category: 'arcade_game',
      countsTowardDailyCap: false,
      bizDate,
      refType: 'game_mines',
      refId: sessionId,
      note: `开启山石探矿（投入 ${bet} ${cfg.currencySymbol} · ${minesNum} 暗礁）`,
      meta: { sessionId, bet, mineCount: minesNum },
      idempotencyKey: `mines_bet:${sessionId}`,
      createdAt: nowIso,
    });

    const state = {
      mineCount: minesNum,
      mines: generateMinePositions(minesNum),
      revealed: [],
      hitMine: null,
    };

    db.prepare(
      `INSERT INTO economy_game_sessions (
        id, user_id, game_type, status, bet_amount, payout_amount, state_json, biz_date, created_at
      ) VALUES (?, ?, 'mines', 'active', ?, 0, ?, ?, ?)`,
    ).run(sessionId, userId, bet, JSON.stringify(state), bizDate, nowIso);

    const row = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      resumed: false,
      balanceAfter: betRes.balanceAfter,
      session: sanitizeMinesSession(row, mCfg),
    };
  });
}

export function revealMinesTile(db, { userId, sessionId, tileIndex, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.mines.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const mCfg = cfg.games.mines;
  const idx = Math.round(Number(tileIndex));
  if (!Number.isInteger(idx) || idx < 0 || idx > 24) {
    throw new ApiError(400, 'invalid_tile_index');
  }
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const row = db
      .prepare("SELECT * FROM economy_game_sessions WHERE id = ? AND user_id = ? AND game_type = 'mines'")
      .get(sessionId, userId);
    if (!row) throw new ApiError(404, 'game_session_not_found');
    if (row.status !== 'active') throw new ApiError(409, 'game_already_finished');

    const st = parseState(row.state_json);
    const mines = Array.isArray(st.mines) ? st.mines : [];
    const revealed = Array.isArray(st.revealed) ? [...st.revealed] : [];
    const defusedMines = Array.isArray(st.defusedMines) ? [...st.defusedMines] : [];
    if (revealed.includes(idx) || defusedMines.includes(idx)) {
      throw new ApiError(400, 'tile_already_revealed');
    }

    const u = db.prepare('SELECT coin_balance, mines_shield_charges FROM users WHERE id = ?').get(userId);
    let balanceAfter = Number(u?.coin_balance || 0);

    if (mines.includes(idx)) {
      const shieldCharges = Math.max(0, Number(u?.mines_shield_charges || 0));
      if (!st.shieldUsed && shieldCharges > 0) {
        const remainingShields = Math.max(0, shieldCharges - 1);
        db.prepare('UPDATE users SET mines_shield_charges = ?, updated_at = ? WHERE id = ?').run(
          remainingShields,
          nowIso,
          userId,
        );
        st.shieldUsed = true;
        st.defusedMines = [...defusedMines, idx];
        db.prepare('UPDATE economy_game_sessions SET state_json = ? WHERE id = ?').run(JSON.stringify(st), sessionId);
        const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
        return {
          ok: true,
          hitMine: false,
          shieldTriggered: true,
          defusedMine: idx,
          minesShieldRemaining: remainingShields,
          autoCashedOut: false,
          payout: 0,
          balanceAfter,
          session: sanitizeMinesSession(updated, mCfg),
        };
      }
      st.hitMine = idx;
      db.prepare(
        "UPDATE economy_game_sessions SET status = 'lost', payout_amount = 0, state_json = ?, finished_at = ? WHERE id = ?",
      ).run(JSON.stringify(st), nowIso, sessionId);
      const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
      return {
        ok: true,
        hitMine: true,
        shieldTriggered: false,
        payout: 0,
        balanceAfter,
        session: sanitizeMinesSession(updated, mCfg),
      };
    }

    revealed.push(idx);
    st.revealed = revealed;
    const mineCount = Number(st.mineCount || mines.length || 5);
    const safeTotal = 25 - mineCount;
    const mult = computeMinesMultiplier(mineCount, revealed.length, mCfg.houseEdgePct, mCfg.maxPayoutMultiplier);

    if (revealed.length >= safeTotal) {
      const payout = Math.floor(Number(row.bet_amount || 0) * mult);
      if (payout > 0) {
        const winRes = applyLedgerDelta(db, {
          userId,
          delta: payout,
          kind: 'game_mines_win',
          category: 'arcade_game',
          countsTowardDailyCap: false,
          countEarned: false,
          bizDate,
          refType: 'game_mines',
          refId: sessionId,
          note: `山石探矿全盘扫清（${mult}×）+${payout} ${cfg.currencySymbol}`,
          meta: { sessionId, revealedCount: revealed.length, multiplier: mult },
          idempotencyKey: `mines_win:${sessionId}`,
          createdAt: nowIso,
        });
        balanceAfter = winRes.balanceAfter;
      }
      db.prepare(
        "UPDATE economy_game_sessions SET status = 'won', payout_amount = ?, state_json = ?, finished_at = ? WHERE id = ?",
      ).run(payout, JSON.stringify(st), nowIso, sessionId);
      const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
      return {
        ok: true,
        hitMine: false,
        autoCashedOut: true,
        payout,
        balanceAfter,
        session: sanitizeMinesSession(updated, mCfg),
      };
    }

    db.prepare('UPDATE economy_game_sessions SET state_json = ? WHERE id = ?').run(JSON.stringify(st), sessionId);
    const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      hitMine: false,
      autoCashedOut: false,
      payout: 0,
      balanceAfter,
      session: sanitizeMinesSession(updated, mCfg),
    };
  });
}

export function cashoutMinesGame(db, { userId, sessionId, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.mines.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const mCfg = cfg.games.mines;
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const row = db
      .prepare("SELECT * FROM economy_game_sessions WHERE id = ? AND user_id = ? AND game_type = 'mines'")
      .get(sessionId, userId);
    if (!row) throw new ApiError(404, 'game_session_not_found');
    if (row.status !== 'active') throw new ApiError(409, 'game_already_finished');

    const st = parseState(row.state_json);
    const revealed = Array.isArray(st.revealed) ? st.revealed : [];
    if (revealed.length === 0) {
      throw new ApiError(400, 'reveal_at_least_one_tile');
    }

    const mineCount = Number(st.mineCount || 5);
    const mult = computeMinesMultiplier(mineCount, revealed.length, mCfg.houseEdgePct, mCfg.maxPayoutMultiplier);
    const payout = Math.floor(Number(row.bet_amount || 0) * mult);

    let balanceAfter = Number(db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId)?.coin_balance || 0);
    if (payout > 0) {
      const winRes = applyLedgerDelta(db, {
        userId,
        delta: payout,
        kind: 'game_mines_win',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        countEarned: false,
        bizDate,
        refType: 'game_mines',
        refId: sessionId,
        note: `山石探矿见好就收（${revealed.length} 格 · ${mult}×）+${payout} ${cfg.currencySymbol}`,
        meta: { sessionId, revealedCount: revealed.length, multiplier: mult },
        idempotencyKey: `mines_win:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = winRes.balanceAfter;
    }

    db.prepare(
      "UPDATE economy_game_sessions SET status = 'cashed_out', payout_amount = ?, finished_at = ? WHERE id = ?",
    ).run(payout, nowIso, sessionId);

    const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      payout,
      multiplier: mult,
      balanceAfter,
      session: sanitizeMinesSession(updated, mCfg),
    };
  });
}

/* ── 4. Swiss Fortune Wheel (瑞士精密大转盘 · 12 扇区物理轮盘 + 今日手气榜) ──── */

export function spinWheelGame(db, notify, { userId, betAmount, useTicket = true, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.wheel.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const wCfg = cfg.games.wheel;
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const baseOption = wCfg.betOptions[0] || 10;
    const bet = Math.round(Number(betAmount || baseOption));
    if (!wCfg.betOptions.includes(bet)) {
      throw new ApiError(400, 'invalid_bet_amount');
    }

    const user = db
      .prepare(
        "SELECT id, coin_balance, arcade_limit_bonus_date, arcade_limit_bonus_amount FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const effectiveDailyMax = wCfg.dailyMaxPlays + getArcadeLimitBonus(user, bizDate);
    const todayCount = getTodayPlaysCount(db, userId, 'wheel', bizDate);
    if (todayCount >= effectiveDailyMax) {
      throw new ApiError(429, 'game_daily_limit_reached', {
        used: todayCount,
        limit: effectiveDailyMax,
      });
    }

    const indexedPool = wCfg.segments
      .map((seg, idx) => ({ seg, idx, weight: Number(seg.weight || 0) }))
      .filter((entry) => entry.weight > 0);
    if (indexedPool.length === 0) {
      throw new ApiError(500, 'wheel_segments_empty');
    }
    const pickedEntry = weightedPick(indexedPool);
    const segmentIndex = pickedEntry.idx;
    const segment = pickedEntry.seg;

    const sessionId = randomUUID();
    const canUseTicket = useTicket !== false && bet === baseOption;
    const usedTicket = canUseTicket ? consumeInventoryQtyTx(db, userId, 'wheel_free_ticket', 1, nowIso) : false;
    const actualCost = usedTicket ? 0 : bet;
    const baseStake = bet;

    let balanceAfter = Number(user.coin_balance || 0);
    if (actualCost > 0) {
      const betRes = applyLedgerDelta(db, {
        userId,
        delta: -actualCost,
        kind: 'game_wheel_bet',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'game_wheel',
        refId: sessionId,
        note: `启动瑞士精密大转盘（投入 ${actualCost} ${cfg.currencySymbol}）`,
        meta: { sessionId, bet: actualCost },
        idempotencyKey: `wheel_bet:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = betRes.balanceAfter;
    }

    const mult = Math.max(0, Number(segment.multiplier || 0));
    const payout = Math.floor(baseStake * mult);
    if (payout > 0) {
      const winRes = applyLedgerDelta(db, {
        userId,
        delta: payout,
        kind: 'game_wheel_win',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        countEarned: false,
        bizDate,
        refType: 'game_wheel',
        refId: sessionId,
        note: `瑞士精密大转盘命中「${segment.labelZh}」（${mult}×）+${payout} ${cfg.currencySymbol}`,
        meta: {
          sessionId,
          segmentKey: segment.key,
          labelZh: segment.labelZh,
          labelEn: segment.labelEn,
          multiplier: mult,
          baseStake,
          usedTicket,
        },
        idempotencyKey: `wheel_win:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = winRes.balanceAfter;
    }

    const status = payout > 0 && (usedTicket || payout >= baseStake) ? 'won' : 'lost';
    const state = {
      segmentIndex,
      segmentKey: segment.key,
      labelZh: segment.labelZh,
      labelEn: segment.labelEn,
      multiplier: mult,
      rarity: segment.rarity,
      tone: segment.tone,
      baseStake,
      usedTicket,
    };

    db.prepare(
      `INSERT INTO economy_game_sessions (
        id, user_id, game_type, status, bet_amount, payout_amount, state_json, biz_date, created_at, finished_at
      ) VALUES (?, ?, 'wheel', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(sessionId, userId, status, actualCost, payout, JSON.stringify(state), bizDate, nowIso, nowIso);

    return {
      ok: true,
      sessionId,
      segmentIndex,
      segment,
      cost: actualCost,
      baseStake,
      usedTicket,
      payout,
      balanceAfter,
      todayUsed: todayCount + 1,
      dailyLimit: effectiveDailyMax,
    };
  });
}

export function getDailyWheelLeaderboard(db, bizDate) {
  const rows = db
    .prepare(
      `SELECT g.id, g.user_id, g.bet_amount, g.payout_amount, g.state_json, g.created_at,
              COALESCE(CAST(json_extract(g.state_json, '$.multiplier') AS REAL), 0) AS mult,
              u.username, u.display_name, u.avatar_url, u.email, u.avatar_frame, u.name_style, u.uid
       FROM economy_game_sessions g
       JOIN users u ON u.id = g.user_id
       WHERE g.game_type = 'wheel'
         AND g.biz_date = ?
         AND g.payout_amount > 0
         AND COALESCE(CAST(json_extract(g.state_json, '$.multiplier') AS REAL), 0) >= 1.5
       ORDER BY mult DESC, g.payout_amount DESC, g.created_at ASC
       LIMIT 60`,
    )
    .all(bizDate);

  const seenUsers = new Set();
  const top = [];
  for (const r of rows) {
    if (seenUsers.has(r.user_id)) continue;
    seenUsers.add(r.user_id);
    const st = parseState(r.state_json);
    const vanity = r.uid ? classifyUidVanity(db, r.uid) : { isVanityUid: false, uidLabel: '' };
    top.push({
      rank: top.length + 1,
      id: r.id,
      username: r.username,
      displayName: r.display_name || r.username,
      avatarUrl: r.avatar_url || '',
      avatarFrame: r.avatar_frame || '',
      nameStyle: r.name_style || '',
      uid: r.uid ? Number(r.uid) : null,
      isVanityUid: Boolean(vanity.isVanityUid),
      uidLabel: vanity.uidLabel || '',
      multiplier: Number(st.multiplier || r.mult || 0),
      payoutAmount: Number(r.payout_amount || 0),
      betAmount: Number(st.baseStake || r.bet_amount || 0),
      segmentKey: st.segmentKey || '',
      labelZh: st.labelZh || '',
      labelEn: st.labelEn || '',
      createdAt: r.created_at,
    });
    if (top.length >= 10) break;
  }
  return top;
}

/* ── 5. Shared Card Utilities (扑克牌组工具) ──────────────────────────────── */

const CARD_SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
const CARD_RANKS = [
  { rank: 'A', rankValue: 1, bjValue: 11 },
  { rank: '2', rankValue: 2, bjValue: 2 },
  { rank: '3', rankValue: 3, bjValue: 3 },
  { rank: '4', rankValue: 4, bjValue: 4 },
  { rank: '5', rankValue: 5, bjValue: 5 },
  { rank: '6', rankValue: 6, bjValue: 6 },
  { rank: '7', rankValue: 7, bjValue: 7 },
  { rank: '8', rankValue: 8, bjValue: 8 },
  { rank: '9', rankValue: 9, bjValue: 9 },
  { rank: '10', rankValue: 10, bjValue: 10 },
  { rank: 'J', rankValue: 11, bjValue: 10 },
  { rank: 'Q', rankValue: 12, bjValue: 10 },
  { rank: 'K', rankValue: 13, bjValue: 10 },
];

function createShuffledDeck(decks = 4) {
  const shoe = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of CARD_SUITS) {
      for (const r of CARD_RANKS) {
        shoe.push({ rank: r.rank, suit, rankValue: r.rankValue });
      }
    }
  }
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
  }
  return shoe;
}

function drawRandomCard() {
  const r = CARD_RANKS[randomInt(0, CARD_RANKS.length)];
  const suit = CARD_SUITS[randomInt(0, CARD_SUITS.length)];
  return { rank: r.rank, suit, rankValue: r.rankValue };
}

export function evaluateBlackjackHand(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards || []) {
    if (!c || c.hidden) continue;
    if (c.rank === 'A') {
      total += 11;
      aces += 1;
    } else if (c.rank === 'K' || c.rank === 'Q' || c.rank === 'J' || c.rank === '10') {
      total += 10;
    } else {
      total += Math.max(0, Number(c.rankValue || c.rank || 0));
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return {
    total,
    soft: aces > 0 && total <= 21,
    isBlackjack: Array.isArray(cards) && cards.length === 2 && total === 21,
    isBust: total > 21,
  };
}

/* ── 6. Swiss Blackjack (瑞士二十一点 · 4 副加密牌靴 + 庄家 S17) ────────────── */

function sanitizeBlackjackSession(row, bjCfg) {
  if (!row) return null;
  const st = parseState(row.state_json);
  const finished = row.status !== 'active';
  const playerCards = Array.isArray(st.playerCards) ? st.playerCards : [];
  const rawDealerCards = Array.isArray(st.dealerCards) ? st.dealerCards : [];
  const dealerCards = finished
    ? rawDealerCards
    : rawDealerCards.length > 0
      ? [rawDealerCards[0], { hidden: true }]
      : [];
  const playerEval = evaluateBlackjackHand(playerCards);
  const dealerEval = evaluateBlackjackHand(finished ? rawDealerCards : rawDealerCards.slice(0, 1));

  return {
    sessionId: row.id,
    status: row.status,
    outcome: st.outcome || null,
    betAmount: Number(row.bet_amount || 0),
    payoutAmount: Number(row.payout_amount || 0),
    doubled: Boolean(st.doubled),
    canDouble: Boolean(!finished && bjCfg.allowDouble && !st.doubled && playerCards.length === 2),
    playerCards,
    dealerCards,
    playerScore: playerEval.total,
    playerSoft: playerEval.soft,
    dealerScore: dealerEval.total,
    dealerSoft: dealerEval.soft,
    blackjackPayoutMultiplier: Number(st.blackjackPayoutMultiplier || bjCfg.blackjackPayoutMultiplier || 2.3),
    createdAt: row.created_at,
    finishedAt: row.finished_at || null,
  };
}

function settleBlackjackAgainstDealer(st, totalBet) {
  const deck = Array.isArray(st.deck) ? [...st.deck] : [];
  const dealerCards = Array.isArray(st.dealerCards) ? [...st.dealerCards] : [];
  while (evaluateBlackjackHand(dealerCards).total < 17 && deck.length > 0) {
    dealerCards.push(deck.pop());
  }
  st.deck = deck;
  st.dealerCards = dealerCards;

  const pEval = evaluateBlackjackHand(st.playerCards);
  const dEval = evaluateBlackjackHand(dealerCards);
  if (dEval.isBust) {
    st.outcome = 'dealer_bust';
    return { status: 'won', payout: totalBet * 2 };
  }
  if (pEval.total > dEval.total) {
    st.outcome = 'player_win';
    return { status: 'won', payout: totalBet * 2 };
  }
  if (pEval.total === dEval.total) {
    st.outcome = 'push';
    return { status: 'push', payout: totalBet };
  }
  st.outcome = 'dealer_win';
  return { status: 'lost', payout: 0 };
}

export function startBlackjackGame(db, { userId, betAmount, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.blackjack.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const bjCfg = cfg.games.blackjack;
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const active = db
      .prepare(
        "SELECT * FROM economy_game_sessions WHERE user_id = ? AND game_type = 'blackjack' AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
    if (active) {
      const u = db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId);
      return {
        ok: true,
        resumed: true,
        balanceAfter: Number(u?.coin_balance || 0),
        session: sanitizeBlackjackSession(active, bjCfg),
      };
    }

    const bet = Math.round(Number(betAmount || bjCfg.betOptions[0] || 10));
    if (!bjCfg.betOptions.includes(bet)) {
      throw new ApiError(400, 'invalid_bet_amount');
    }

    const user = db
      .prepare(
        "SELECT id, coin_balance, arcade_limit_bonus_date, arcade_limit_bonus_amount FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const effectiveDailyMax = bjCfg.dailyMaxPlays + getArcadeLimitBonus(user, bizDate);
    const todayCount = getTodayPlaysCount(db, userId, 'blackjack', bizDate);
    if (todayCount >= effectiveDailyMax) {
      throw new ApiError(429, 'game_daily_limit_reached', {
        used: todayCount,
        limit: effectiveDailyMax,
      });
    }

    const sessionId = randomUUID();
    const baseStake = Number(bjCfg.betOptions[0] || 10);
    const usedTicket =
      bet === baseStake ? consumeInventoryQtyTx(db, userId, 'blackjack_free_ticket', 1, nowIso) : false;
    let balanceAfter = Number(user.coin_balance || 0);
    if (!usedTicket) {
      const betRes = applyLedgerDelta(db, {
        userId,
        delta: -bet,
        kind: 'game_blackjack_bet',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'game_blackjack',
        refId: sessionId,
        note: `开启瑞士二十一点牌局（投入 ${bet} ${cfg.currencySymbol}）`,
        meta: { sessionId, bet },
        idempotencyKey: `bj_bet:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = betRes.balanceAfter;
    }

    const fullShoe = createShuffledDeck(4);
    const playerCards = [fullShoe.pop(), fullShoe.pop()];
    const dealerCards = [fullShoe.pop(), fullShoe.pop()];
    const deck = fullShoe.slice(-24);

    const pEval = evaluateBlackjackHand(playerCards);
    const dEval = evaluateBlackjackHand(dealerCards);

    let status = 'active';
    let outcome = null;
    let payout = 0;
    let finishedAt = null;

    if (pEval.isBlackjack && dEval.isBlackjack) {
      status = 'push';
      outcome = 'push';
      payout = bet;
      finishedAt = nowIso;
    } else if (pEval.isBlackjack) {
      status = 'won';
      outcome = 'blackjack';
      payout = Math.floor(bet * bjCfg.blackjackPayoutMultiplier);
      finishedAt = nowIso;
    } else if (dEval.isBlackjack) {
      status = 'lost';
      outcome = 'dealer_blackjack';
      payout = 0;
      finishedAt = nowIso;
    }

    if (payout > 0) {
      const isPush = status === 'push';
      const settleRes = applyLedgerDelta(db, {
        userId,
        delta: payout,
        kind: isPush ? 'game_blackjack_push' : 'game_blackjack_win',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        countEarned: false,
        bizDate,
        refType: 'game_blackjack',
        refId: sessionId,
        note: isPush
          ? `瑞士二十一点平局退本 +${payout} ${cfg.currencySymbol}`
          : `瑞士二十一点天生黑杰克（${bjCfg.blackjackPayoutMultiplier}×）+${payout} ${cfg.currencySymbol}`,
        meta: { sessionId, outcome, payout, multiplier: isPush ? 1 : bjCfg.blackjackPayoutMultiplier },
        idempotencyKey: isPush ? `bj_push:${sessionId}` : `bj_win:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = settleRes.balanceAfter;
    }

    const state = {
      deck,
      playerCards,
      dealerCards,
      doubled: false,
      usedTicket,
      outcome,
      blackjackPayoutMultiplier: bjCfg.blackjackPayoutMultiplier,
    };

    db.prepare(
      `INSERT INTO economy_game_sessions (
        id, user_id, game_type, status, bet_amount, payout_amount, state_json, biz_date, created_at, finished_at
      ) VALUES (?, ?, 'blackjack', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(sessionId, userId, status, bet, payout, JSON.stringify(state), bizDate, nowIso, finishedAt);

    const row = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      resumed: false,
      usedTicket,
      payout,
      balanceAfter,
      session: sanitizeBlackjackSession(row, bjCfg),
    };
  });
}

export function actBlackjackGame(db, { userId, sessionId, action, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.blackjack.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const bjCfg = cfg.games.blackjack;
  const act = String(action || '').trim().toLowerCase();
  if (!['hit', 'stand', 'double'].includes(act)) {
    throw new ApiError(400, 'invalid_action');
  }
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const row = db
      .prepare("SELECT * FROM economy_game_sessions WHERE id = ? AND user_id = ? AND game_type = 'blackjack'")
      .get(sessionId, userId);
    if (!row) throw new ApiError(404, 'game_session_not_found');
    if (row.status !== 'active') throw new ApiError(409, 'game_already_finished');

    const st = parseState(row.state_json);
    st.deck = Array.isArray(st.deck) ? [...st.deck] : [];
    st.playerCards = Array.isArray(st.playerCards) ? [...st.playerCards] : [];
    st.dealerCards = Array.isArray(st.dealerCards) ? [...st.dealerCards] : [];

    let totalBet = Number(row.bet_amount || 0);
    let balanceAfter = Number(db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId)?.coin_balance || 0);
    let nextStatus = 'active';
    let payout = 0;
    let finishedAt = null;

    if (act === 'double') {
      if (!bjCfg.allowDouble || st.doubled || st.playerCards.length !== 2) {
        throw new ApiError(400, 'double_not_allowed');
      }
      const addBet = totalBet;
      const dblRes = applyLedgerDelta(db, {
        userId,
        delta: -addBet,
        kind: 'game_blackjack_bet',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        bizDate,
        refType: 'game_blackjack',
        refId: sessionId,
        note: `瑞士二十一点加倍追加投入 ${addBet} ${cfg.currencySymbol}`,
        meta: { sessionId, bet: addBet, doubled: true },
        idempotencyKey: `bj_double:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = dblRes.balanceAfter;
      totalBet += addBet;
      st.doubled = true;

      if (st.deck.length > 0) st.playerCards.push(st.deck.pop());
      const pEval = evaluateBlackjackHand(st.playerCards);
      if (pEval.isBust) {
        nextStatus = 'lost';
        st.outcome = 'player_bust';
        payout = 0;
      } else {
        const res = settleBlackjackAgainstDealer(st, totalBet);
        nextStatus = res.status;
        payout = res.payout;
      }
      finishedAt = nowIso;
    } else if (act === 'hit') {
      if (st.deck.length > 0) st.playerCards.push(st.deck.pop());
      const pEval = evaluateBlackjackHand(st.playerCards);
      if (pEval.isBust) {
        nextStatus = 'lost';
        st.outcome = 'player_bust';
        payout = 0;
        finishedAt = nowIso;
      } else if (pEval.total === 21) {
        const res = settleBlackjackAgainstDealer(st, totalBet);
        nextStatus = res.status;
        payout = res.payout;
        finishedAt = nowIso;
      }
    } else if (act === 'stand') {
      const res = settleBlackjackAgainstDealer(st, totalBet);
      nextStatus = res.status;
      payout = res.payout;
      finishedAt = nowIso;
    }

    if (finishedAt && payout > 0) {
      const isPush = nextStatus === 'push';
      const settleRes = applyLedgerDelta(db, {
        userId,
        delta: payout,
        kind: isPush ? 'game_blackjack_push' : 'game_blackjack_win',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        countEarned: false,
        bizDate,
        refType: 'game_blackjack',
        refId: sessionId,
        note: isPush
          ? `瑞士二十一点平局退本 +${payout} ${cfg.currencySymbol}`
          : `瑞士二十一点牌局获胜 +${payout} ${cfg.currencySymbol}`,
        meta: { sessionId, outcome: st.outcome, payout, doubled: Boolean(st.doubled) },
        idempotencyKey: isPush ? `bj_push:${sessionId}` : `bj_win:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = settleRes.balanceAfter;
    }

    db.prepare(
      'UPDATE economy_game_sessions SET status = ?, bet_amount = ?, payout_amount = ?, state_json = ?, finished_at = ? WHERE id = ?',
    ).run(nextStatus, totalBet, payout, JSON.stringify(st), finishedAt, sessionId);

    const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      payout,
      balanceAfter,
      session: sanitizeBlackjackSession(updated, bjCfg),
    };
  });
}

/* ── 7. Hi-Lo Cascade (高低牌链 · 精确概率赔率 + 换牌卡续命) ───────────────── */

export function computeHiLoOptions(rankValue, houseEdgePct = 5) {
  const r = Math.max(1, Math.min(13, Math.round(Number(rankValue || 1))));
  const edge = Math.max(0.5, (100 - Math.max(0, Math.min(35, Number(houseEdgePct || 5)))) / 100);

  let highWins;
  let highMode;
  let lowWins;
  let lowMode;

  if (r === 1) {
    highWins = 12;
    highMode = 'strict_high';
    lowWins = 1;
    lowMode = 'same_only';
  } else if (r === 13) {
    highWins = 1;
    highMode = 'same_only';
    lowWins = 12;
    lowMode = 'strict_low';
  } else {
    highWins = 14 - r;
    highMode = 'gte';
    lowWins = r;
    lowMode = 'lte';
  }

  const fmt = (wins, mode) => {
    const rawStep = (13 / wins) * edge;
    const stepMultiplier = Math.round(rawStep * 1000) / 1000;
    return {
      mode,
      winCount: wins,
      probabilityPct: Math.round((wins / 13) * 1000) / 10,
      stepMultiplier,
    };
  };

  return {
    high: fmt(highWins, highMode),
    low: fmt(lowWins, lowMode),
  };
}

function isHiLoWin(mode, currentRankValue, nextRankValue) {
  if (mode === 'strict_high') return nextRankValue > currentRankValue;
  if (mode === 'strict_low') return nextRankValue < currentRankValue;
  if (mode === 'same_only') return nextRankValue === currentRankValue;
  if (mode === 'gte') return nextRankValue >= currentRankValue;
  if (mode === 'lte') return nextRankValue <= currentRankValue;
  return false;
}

function sanitizeHiLoSession(row, hlCfg) {
  if (!row) return null;
  const st = parseState(row.state_json);
  const finished = row.status !== 'active';
  const betAmount = Number(row.bet_amount || 0);
  const currentCard = st.currentCard || null;
  const streak = Number(st.streak || 0);
  const currentMultiplier = row.status === 'lost' ? 0 : Number(st.currentMultiplier || 1);
  const options = !finished && currentCard ? computeHiLoOptions(currentCard.rankValue, hlCfg.houseEdgePct) : null;
  const maxMult = Number(hlCfg.maxPayoutMultiplier || 15);
  const nextHighMultiplier = options
    ? Math.min(maxMult, Math.round(currentMultiplier * options.high.stepMultiplier * 100) / 100)
    : currentMultiplier;
  const nextLowMultiplier = options
    ? Math.min(maxMult, Math.round(currentMultiplier * options.low.stepMultiplier * 100) / 100)
    : currentMultiplier;
  const currentPayout =
    row.status === 'cashed_out' || row.status === 'won'
      ? Number(row.payout_amount || 0)
      : row.status === 'lost'
        ? 0
        : streak > 0
          ? Math.floor(betAmount * currentMultiplier)
          : 0;

  return {
    sessionId: row.id,
    status: row.status,
    betAmount,
    payoutAmount: Number(row.payout_amount || 0),
    currentCard,
    history: Array.isArray(st.history) ? st.history : [],
    streak,
    currentMultiplier,
    currentPayout,
    maxPayoutMultiplier: maxMult,
    freeSkipsLeft: Math.max(0, Number(st.freeSkipsLeft || 0)),
    skipsUsed: Math.max(0, Number(st.skipsUsed || 0)),
    options: options
      ? {
          high: { ...options.high, nextMultiplier: nextHighMultiplier },
          low: { ...options.low, nextMultiplier: nextLowMultiplier },
        }
      : null,
    lastResult: st.lastResult || null,
    createdAt: row.created_at,
    finishedAt: row.finished_at || null,
  };
}

export function startHiLoGame(db, { userId, betAmount, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.hilo.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const hlCfg = cfg.games.hilo;
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const active = db
      .prepare(
        "SELECT * FROM economy_game_sessions WHERE user_id = ? AND game_type = 'hilo' AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
    if (active) {
      const u = db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId);
      return {
        ok: true,
        resumed: true,
        balanceAfter: Number(u?.coin_balance || 0),
        session: sanitizeHiLoSession(active, hlCfg),
      };
    }

    const bet = Math.round(Number(betAmount || hlCfg.betOptions[0] || 10));
    if (!hlCfg.betOptions.includes(bet)) {
      throw new ApiError(400, 'invalid_bet_amount');
    }

    const user = db
      .prepare(
        "SELECT id, coin_balance, arcade_limit_bonus_date, arcade_limit_bonus_amount FROM users WHERE id = ? AND status = 'active'",
      )
      .get(userId);
    if (!user) throw new ApiError(404, 'user_not_found');

    const effectiveDailyMax = hlCfg.dailyMaxPlays + getArcadeLimitBonus(user, bizDate);
    const todayCount = getTodayPlaysCount(db, userId, 'hilo', bizDate);
    if (todayCount >= effectiveDailyMax) {
      throw new ApiError(429, 'game_daily_limit_reached', {
        used: todayCount,
        limit: effectiveDailyMax,
      });
    }

    const sessionId = randomUUID();
    const betRes = applyLedgerDelta(db, {
      userId,
      delta: -bet,
      kind: 'game_hilo_bet',
      category: 'arcade_game',
      countsTowardDailyCap: false,
      bizDate,
      refType: 'game_hilo',
      refId: sessionId,
      note: `开启高低牌链挑战（投入 ${bet} ${cfg.currencySymbol}）`,
      meta: { sessionId, bet },
      idempotencyKey: `hilo_bet:${sessionId}`,
      createdAt: nowIso,
    });

    const firstCard = drawRandomCard();
    const state = {
      currentCard: firstCard,
      history: [{ ...firstCard, kind: 'start' }],
      streak: 0,
      currentMultiplier: 1,
      freeSkipsLeft: hlCfg.freeSkips,
      skipsUsed: 0,
      lastResult: null,
    };

    db.prepare(
      `INSERT INTO economy_game_sessions (
        id, user_id, game_type, status, bet_amount, payout_amount, state_json, biz_date, created_at
      ) VALUES (?, ?, 'hilo', 'active', ?, 0, ?, ?, ?)`,
    ).run(sessionId, userId, bet, JSON.stringify(state), bizDate, nowIso);

    const row = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      resumed: false,
      balanceAfter: betRes.balanceAfter,
      session: sanitizeHiLoSession(row, hlCfg),
    };
  });
}

export function guessHiLoGame(db, { userId, sessionId, direction, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.hilo.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const hlCfg = cfg.games.hilo;
  const dir = String(direction || '').trim().toLowerCase();
  if (dir !== 'high' && dir !== 'low') {
    throw new ApiError(400, 'invalid_direction');
  }
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const row = db
      .prepare("SELECT * FROM economy_game_sessions WHERE id = ? AND user_id = ? AND game_type = 'hilo'")
      .get(sessionId, userId);
    if (!row) throw new ApiError(404, 'game_session_not_found');
    if (row.status !== 'active') throw new ApiError(409, 'game_already_finished');

    const st = parseState(row.state_json);
    const fromCard = st.currentCard;
    if (!fromCard) throw new ApiError(500, 'invalid_hilo_state');

    const opts = computeHiLoOptions(fromCard.rankValue, hlCfg.houseEdgePct);
    const chosen = opts[dir];
    const nextCard = drawRandomCard();
    const won = isHiLoWin(chosen.mode, fromCard.rankValue, nextCard.rankValue);

    const history = Array.isArray(st.history) ? [...st.history] : [];
    let nextStatus = 'active';
    let payout = 0;
    let autoCashedOut = false;
    let finishedAt = null;
    let balanceAfter = Number(db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId)?.coin_balance || 0);

    if (!won) {
      history.push({ ...nextCard, kind: 'loss', direction: dir });
      st.history = history.slice(-24);
      st.currentCard = nextCard;
      st.lastResult = { direction: dir, won: false, fromCard, toCard: nextCard, stepMultiplier: chosen.stepMultiplier };
      nextStatus = 'lost';
      finishedAt = nowIso;
    } else {
      const nextStreak = Number(st.streak || 0) + 1;
      const nextMult = Math.min(
        hlCfg.maxPayoutMultiplier,
        Math.round(Number(st.currentMultiplier || 1) * chosen.stepMultiplier * 100) / 100,
      );
      history.push({ ...nextCard, kind: 'win', direction: dir, multiplier: nextMult });
      st.history = history.slice(-24);
      st.streak = nextStreak;
      st.currentMultiplier = nextMult;
      st.currentCard = nextCard;
      st.lastResult = {
        direction: dir,
        won: true,
        fromCard,
        toCard: nextCard,
        stepMultiplier: chosen.stepMultiplier,
        multiplier: nextMult,
      };

      if (nextMult >= hlCfg.maxPayoutMultiplier) {
        autoCashedOut = true;
        nextStatus = 'won';
        finishedAt = nowIso;
        payout = Math.floor(Number(row.bet_amount || 0) * nextMult);
        if (payout > 0) {
          const winRes = applyLedgerDelta(db, {
            userId,
            delta: payout,
            kind: 'game_hilo_win',
            category: 'arcade_game',
            countsTowardDailyCap: false,
            countEarned: false,
            bizDate,
            refType: 'game_hilo',
            refId: sessionId,
            note: `高低牌链封顶通关（${nextStreak} 连猜 · ${nextMult}×）+${payout} ${cfg.currencySymbol}`,
            meta: { sessionId, streak: nextStreak, multiplier: nextMult, autoCashedOut: true },
            idempotencyKey: `hilo_win:${sessionId}`,
            createdAt: nowIso,
          });
          balanceAfter = winRes.balanceAfter;
        }
      }
    }

    db.prepare(
      'UPDATE economy_game_sessions SET status = ?, payout_amount = ?, state_json = ?, finished_at = ? WHERE id = ?',
    ).run(nextStatus, payout, JSON.stringify(st), finishedAt, sessionId);

    const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      won,
      autoCashedOut,
      payout,
      balanceAfter,
      session: sanitizeHiLoSession(updated, hlCfg),
    };
  });
}

export function skipHiLoCard(db, { userId, sessionId, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.hilo.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const hlCfg = cfg.games.hilo;
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();

  return withEconomyTx(db, () => {
    const row = db
      .prepare("SELECT * FROM economy_game_sessions WHERE id = ? AND user_id = ? AND game_type = 'hilo'")
      .get(sessionId, userId);
    if (!row) throw new ApiError(404, 'game_session_not_found');
    if (row.status !== 'active') throw new ApiError(409, 'game_already_finished');

    const st = parseState(row.state_json);
    let usedSkipCard = false;
    if (Number(st.freeSkipsLeft || 0) > 0) {
      st.freeSkipsLeft = Number(st.freeSkipsLeft) - 1;
    } else if (consumeInventoryQtyTx(db, userId, 'hilo_skip_card', 1, nowIso)) {
      usedSkipCard = true;
    } else {
      throw new ApiError(400, 'no_skips_left');
    }

    const prevRank = st.currentCard?.rankValue || 0;
    let nextCard = drawRandomCard();
    for (let i = 0; i < 5 && nextCard.rankValue === prevRank; i++) {
      nextCard = drawRandomCard();
    }

    const history = Array.isArray(st.history) ? [...st.history] : [];
    history.push({ ...nextCard, kind: 'skip' });
    st.history = history.slice(-24);
    st.currentCard = nextCard;
    st.skipsUsed = Number(st.skipsUsed || 0) + 1;

    db.prepare('UPDATE economy_game_sessions SET state_json = ? WHERE id = ?').run(JSON.stringify(st), sessionId);
    const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    const u = db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId);
    return {
      ok: true,
      usedSkipCard,
      balanceAfter: Number(u?.coin_balance || 0),
      session: sanitizeHiLoSession(updated, hlCfg),
    };
  });
}

export function cashoutHiLoGame(db, { userId, sessionId, nowDate = new Date() }) {
  const cfg = getEconomySettings(db);
  if (!cfg.enabled || !cfg.games.enabled || !cfg.games.hilo.enabled) {
    throw new ApiError(403, 'game_disabled');
  }
  const hlCfg = cfg.games.hilo;
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  return withEconomyTx(db, () => {
    const row = db
      .prepare("SELECT * FROM economy_game_sessions WHERE id = ? AND user_id = ? AND game_type = 'hilo'")
      .get(sessionId, userId);
    if (!row) throw new ApiError(404, 'game_session_not_found');
    if (row.status !== 'active') throw new ApiError(409, 'game_already_finished');

    const st = parseState(row.state_json);
    const streak = Number(st.streak || 0);
    if (streak < 1) {
      throw new ApiError(400, 'guess_at_least_once');
    }

    const mult = Math.min(hlCfg.maxPayoutMultiplier, Math.max(1, Number(st.currentMultiplier || 1)));
    const payout = Math.floor(Number(row.bet_amount || 0) * mult);
    let balanceAfter = Number(db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(userId)?.coin_balance || 0);

    if (payout > 0) {
      const winRes = applyLedgerDelta(db, {
        userId,
        delta: payout,
        kind: 'game_hilo_win',
        category: 'arcade_game',
        countsTowardDailyCap: false,
        countEarned: false,
        bizDate,
        refType: 'game_hilo',
        refId: sessionId,
        note: `高低牌链提石落袋（${streak} 连猜 · ${mult}×）+${payout} ${cfg.currencySymbol}`,
        meta: { sessionId, streak, multiplier: mult },
        idempotencyKey: `hilo_win:${sessionId}`,
        createdAt: nowIso,
      });
      balanceAfter = winRes.balanceAfter;
    }

    db.prepare(
      "UPDATE economy_game_sessions SET status = 'cashed_out', payout_amount = ?, finished_at = ? WHERE id = ?",
    ).run(payout, nowIso, sessionId);

    const updated = db.prepare('SELECT * FROM economy_game_sessions WHERE id = ?').get(sessionId);
    return {
      ok: true,
      payout,
      multiplier: mult,
      balanceAfter,
      session: sanitizeHiLoSession(updated, hlCfg),
    };
  });
}

/* ── 8. Arcade Overview & Admin Analytics ─────────────────────────────────── */

export function getArcadeOverviewForUser(db, userId = null, { nowDate = new Date() } = {}) {
  const cfg = getEconomySettings(db);
  const nowIso = (nowDate instanceof Date ? nowDate : new Date(nowDate)).toISOString();
  const bizDate = getBizDate(nowIso, cfg.timezone);

  const gCfg = cfg.games;
  let userStats = null;
  let activeCodebreaker = null;
  let activeMines = null;
  let activeBlackjack = null;
  let activeHiLo = null;
  let recentQuarry = [];
  let recentWheel = [];

  if (userId) {
    const userBoosts = db
      .prepare(
        `SELECT arcade_limit_bonus_date, arcade_limit_bonus_amount, quarry_pity_bonus,
                codebreaker_extra_attempts, mines_shield_charges
         FROM users WHERE id = ?`,
      )
      .get(userId);
    const limitBonus = getArcadeLimitBonus(userBoosts, bizDate);
    const pityBonus = Math.max(0, Number(userBoosts?.quarry_pity_bonus || 0));
    const inv = getUserInventoryMap(db, userId);

    const quarryToday = getTodayPlaysCount(db, userId, 'quarry', bizDate);
    const codebreakerToday = getTodayPlaysCount(db, userId, 'codebreaker', bizDate);
    const minesToday = getTodayPlaysCount(db, userId, 'mines', bizDate);
    const wheelToday = getTodayPlaysCount(db, userId, 'wheel', bizDate);
    const blackjackToday = getTodayPlaysCount(db, userId, 'blackjack', bizDate);
    const hiloToday = getTodayPlaysCount(db, userId, 'hilo', bizDate);

    const agg = db
      .prepare(
        `SELECT COUNT(*) AS totalPlays,
                SUM(CASE WHEN status IN ('won','cashed_out') AND payout_amount >= bet_amount THEN 1 ELSE 0 END) AS wins,
                COALESCE(SUM(bet_amount), 0) AS totalBet,
                COALESCE(SUM(payout_amount), 0) AS totalPayout
         FROM economy_game_sessions WHERE user_id = ?`,
      )
      .get(userId);

    userStats = {
      quarryToday,
      quarryLimit: gCfg.quarry.dailyMaxPlays + limitBonus,
      quarryPityProgress: Math.min(
        Math.max(0, gCfg.quarry.pityThreshold - 1),
        getQuarryPityCount(db, userId, gCfg.quarry.pityThreshold) + pityBonus,
      ),
      quarryPityThreshold: gCfg.quarry.pityThreshold,
      codebreakerToday,
      codebreakerLimit: gCfg.codebreaker.dailyMaxPlays + limitBonus,
      codebreakerExtraAttempts: Math.max(0, Number(userBoosts?.codebreaker_extra_attempts || 0)),
      minesToday,
      minesLimit: gCfg.mines.dailyMaxPlays + limitBonus,
      minesShieldCharges: Math.max(0, Number(userBoosts?.mines_shield_charges || 0)),
      wheelToday,
      wheelLimit: gCfg.wheel.dailyMaxPlays + limitBonus,
      wheelTickets: Math.max(0, Number(inv.wheel_free_ticket || 0)),
      blackjackToday,
      blackjackLimit: gCfg.blackjack.dailyMaxPlays + limitBonus,
      blackjackTickets: Math.max(0, Number(inv.blackjack_free_ticket || 0)),
      hiloToday,
      hiloLimit: gCfg.hilo.dailyMaxPlays + limitBonus,
      hiloSkipCards: Math.max(0, Number(inv.hilo_skip_card || 0)),
      totalPlays: Number(agg?.totalPlays || 0),
      wins: Number(agg?.wins || 0),
      totalBet: Number(agg?.totalBet || 0),
      totalPayout: Number(agg?.totalPayout || 0),
      netProfit: Number(agg?.totalPayout || 0) - Number(agg?.totalBet || 0),
    };

    const cbRow = db
      .prepare(
        "SELECT * FROM economy_game_sessions WHERE user_id = ? AND game_type = 'codebreaker' AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
    activeCodebreaker = sanitizeCodebreakerSession(cbRow, gCfg.codebreaker);

    const minesRow = db
      .prepare(
        "SELECT * FROM economy_game_sessions WHERE user_id = ? AND game_type = 'mines' AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
    activeMines = sanitizeMinesSession(minesRow, gCfg.mines);

    const bjRow = db
      .prepare(
        "SELECT * FROM economy_game_sessions WHERE user_id = ? AND game_type = 'blackjack' AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
    activeBlackjack = sanitizeBlackjackSession(bjRow, gCfg.blackjack);

    const hlRow = db
      .prepare(
        "SELECT * FROM economy_game_sessions WHERE user_id = ? AND game_type = 'hilo' AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);
    activeHiLo = sanitizeHiLoSession(hlRow, gCfg.hilo);

    recentQuarry = db
      .prepare(
        `SELECT id, bet_amount, payout_amount, state_json, created_at
         FROM economy_game_sessions
         WHERE user_id = ? AND game_type = 'quarry'
         ORDER BY created_at DESC LIMIT 8`,
      )
      .all(userId)
      .map((r) => ({
        id: r.id,
        cost: Number(r.bet_amount || 0),
        payout: Number(r.payout_amount || 0),
        prize: parseState(r.state_json),
        createdAt: r.created_at,
      }));

    recentWheel = db
      .prepare(
        `SELECT id, bet_amount, payout_amount, state_json, created_at
         FROM economy_game_sessions
         WHERE user_id = ? AND game_type = 'wheel'
         ORDER BY created_at DESC LIMIT 8`,
      )
      .all(userId)
      .map((r) => {
        const st = parseState(r.state_json);
        return {
          id: r.id,
          cost: Number(r.bet_amount || 0),
          baseStake: Number(st.baseStake || r.bet_amount || 0),
          payout: Number(r.payout_amount || 0),
          multiplier: Number(st.multiplier || 0),
          segmentKey: st.segmentKey || '',
          labelZh: st.labelZh || '',
          labelEn: st.labelEn || '',
          rarity: st.rarity || 'common',
          usedTicket: Boolean(st.usedTicket),
          createdAt: r.created_at,
        };
      });
  }

  const dailyWheelBoard = getDailyWheelLeaderboard(db, bizDate);

  // Recent notable public wins feed across all 6 arcade games
  const feedRows = db
    .prepare(
      `SELECT g.id, g.game_type, g.status, g.bet_amount, g.payout_amount, g.state_json, g.created_at,
              u.username, u.display_name
       FROM economy_game_sessions g
       JOIN users u ON u.id = g.user_id
       WHERE g.status IN ('won', 'cashed_out')
         AND (
           (g.game_type = 'quarry' AND (json_extract(g.state_json, '$.rarity') IN ('rare', 'legendary') OR g.payout_amount >= 50))
           OR (g.game_type = 'codebreaker' AND g.payout_amount > 0)
           OR (g.game_type = 'mines' AND g.payout_amount >= g.bet_amount * 1.5)
           OR (g.game_type = 'wheel' AND COALESCE(CAST(json_extract(g.state_json, '$.multiplier') AS REAL), 0) >= 2)
           OR (g.game_type = 'blackjack' AND g.payout_amount >= g.bet_amount * 2)
           OR (g.game_type = 'hilo' AND g.payout_amount >= g.bet_amount * 1.5)
         )
       ORDER BY g.created_at DESC
       LIMIT 16`,
    )
    .all();

  return {
    enabled: cfg.enabled && gCfg.enabled,
    config: gCfg,
    userStats,
    activeCodebreaker,
    activeMines,
    activeBlackjack,
    activeHiLo,
    recentQuarry,
    recentWheel,
    dailyWheelBoard,
    recentWinners: feedRows.map((r) => {
      const st = parseState(r.state_json);
      let detail = '';
      if (r.game_type === 'quarry') detail = st.labelZh || '';
      else if (r.game_type === 'codebreaker') detail = `${Array.isArray(st.attempts) ? st.attempts.length : 0} 步破译`;
      else if (r.game_type === 'mines') detail = `${Array.isArray(st.revealed) ? st.revealed.length : 0} 格安全提石`;
      else if (r.game_type === 'wheel') detail = `${st.labelZh || ''} (${Number(st.multiplier || 0)}×)`;
      else if (r.game_type === 'blackjack') detail = st.outcome === 'blackjack' ? '天生黑杰克' : '牌局获胜';
      else if (r.game_type === 'hilo') detail = `${Number(st.streak || 0)} 连猜 · ${Number(st.currentMultiplier || 0)}×`;

      return {
        id: r.id,
        gameType: r.game_type,
        username: r.username,
        displayName: r.display_name || r.username,
        betAmount: Number(r.bet_amount || 0),
        payoutAmount: Number(r.payout_amount || 0),
        detail,
        meta: {
          segmentKey: st.segmentKey || '',
          labelZh: st.labelZh || '',
          labelEn: st.labelEn || '',
          multiplier: Number(st.multiplier || st.currentMultiplier || 0),
          steps: Array.isArray(st.attempts) ? st.attempts.length : 0,
          revealedCount: Array.isArray(st.revealed) ? st.revealed.length : 0,
          outcome: st.outcome || '',
          streak: Number(st.streak || 0),
        },
        createdAt: r.created_at,
      };
    }),
  };
}

export function getAdminGamesOverview(db) {
  const cfg = getEconomySettings(db);
  const byTypeRows = db
    .prepare(
      `SELECT game_type,
              COUNT(*) AS plays,
              SUM(CASE WHEN status IN ('won','cashed_out') THEN 1 ELSE 0 END) AS wins,
              COALESCE(SUM(bet_amount), 0) AS totalBet,
              COALESCE(SUM(payout_amount), 0) AS totalPayout
       FROM economy_game_sessions
       GROUP BY game_type`,
    )
    .all();

  const map = new Map(byTypeRows.map((r) => [r.game_type, r]));
  const fmt = (k) => {
    const r = map.get(k);
    const totalBet = Number(r?.totalBet || 0);
    const totalPayout = Number(r?.totalPayout || 0);
    return {
      gameType: k,
      plays: Number(r?.plays || 0),
      wins: Number(r?.wins || 0),
      totalBet,
      totalPayout,
      netBurn: totalBet - totalPayout,
    };
  };

  const quarry = fmt('quarry');
  const codebreaker = fmt('codebreaker');
  const mines = fmt('mines');
  const wheel = fmt('wheel');
  const blackjack = fmt('blackjack');
  const hilo = fmt('hilo');
  const all = [quarry, codebreaker, mines, wheel, blackjack, hilo];
  const totalBet = all.reduce((s, g) => s + g.totalBet, 0);
  const totalPayout = all.reduce((s, g) => s + g.totalPayout, 0);

  return {
    config: cfg.games,
    totals: {
      plays: all.reduce((s, g) => s + g.plays, 0),
      totalBet,
      totalPayout,
      netBurn: totalBet - totalPayout,
      burnRatePct: totalBet > 0 ? Math.round(((totalBet - totalPayout) / totalBet) * 1000) / 10 : 0,
    },
    byGame: { quarry, codebreaker, mines, wheel, blackjack, hilo },
  };
}

/* ── 9. Multi-Dimensional Arcade Leaderboard & Hall of Fame ───────────────── */

const LEADERBOARD_GAMES = ['quarry', 'codebreaker', 'mines', 'wheel', 'blackjack', 'hilo'];
const RARITY_RANK = { legendary: 4, rare: 3, uncommon: 2, common: 1 };

function buildUserIdentity(db, cfg, uRow) {
  const vanity = uRow.uid ? classifyUidVanity(db, uRow.uid) : { isVanityUid: false, uidLabel: '' };
  const levelState = resolveUserLevelState(
    {
      coinLevel: uRow.coin_level,
      coinEarnedTotal: uRow.coin_earned_total,
      coinBalance: uRow.coin_balance,
    },
    cfg,
  );
  return {
    userId: uRow.id,
    username: uRow.username,
    displayName: uRow.display_name || uRow.username,
    avatarUrl: uRow.avatar_url || '',
    avatarFrame: uRow.avatar_frame || '',
    nameStyle: uRow.name_style || '',
    role: uRow.role || 'member',
    uid: uRow.uid ? Number(uRow.uid) : null,
    isVanityUid: Boolean(vanity.isVanityUid),
    uidLabel: vanity.uidLabel || '',
    coinLevel: levelState.level,
    coinLevelInfo: {
      level: levelState.current.level,
      nameZh: levelState.current.nameZh,
      nameEn: levelState.current.nameEn,
      badgeTone: levelState.current.badgeTone,
    },
  };
}

export function getArcadeLeaderboard(
  db,
  viewerId = null,
  { game = 'all', period = 'all', metric = 'net', limit = 30, nowDate = new Date() } = {},
) {
  const cfg = getEconomySettings(db);
  const nowObj = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const bizDate = getBizDate(nowObj, cfg.timezone);

  const safeGame = LEADERBOARD_GAMES.includes(game) ? game : 'all';
  const safePeriod = ['today', 'week', 'month', 'all'].includes(period) ? period : 'all';
  const safeMetric = ['net', 'payout', 'best', 'plays'].includes(metric) ? metric : 'net';
  const safeLimit = Math.max(1, Math.min(50, Math.round(Number(limit || 30))));

  let dateClause = '';
  const dateParams = [];
  if (safePeriod === 'today') {
    dateClause = 'AND g.biz_date = ?';
    dateParams.push(bizDate);
  } else if (safePeriod === 'week') {
    const start = getBizDate(new Date(nowObj.getTime() - 6 * 86400_000), cfg.timezone);
    dateClause = 'AND g.biz_date >= ?';
    dateParams.push(start);
  } else if (safePeriod === 'month') {
    const start = getBizDate(new Date(nowObj.getTime() - 29 * 86400_000), cfg.timezone);
    dateClause = 'AND g.biz_date >= ?';
    dateParams.push(start);
  }

  // Pull all settled sessions in the selected time period (covers overview, rankings, breakdown & 6-game Hall of Fame cleanly)
  const rawSessions = db
    .prepare(
      `SELECT g.id, g.user_id, g.game_type, g.status, g.bet_amount, g.payout_amount, g.state_json, g.biz_date, g.created_at,
              u.id AS u_id, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.name_style, u.role, u.uid,
              u.coin_level, u.coin_earned_total, u.coin_balance
       FROM economy_game_sessions g
       JOIN users u ON u.id = g.user_id
       WHERE g.status != 'active'
         AND u.status = 'active'
         ${dateClause}
       ORDER BY g.created_at DESC`,
    )
    .all(...dateParams);

  const userIdentityCache = new Map();
  const getIdentity = (r) => {
    let hit = userIdentityCache.get(r.user_id);
    if (!hit) {
      hit = buildUserIdentity(db, cfg, {
        id: r.user_id,
        username: r.username,
        display_name: r.display_name,
        avatar_url: r.avatar_url,
        avatar_frame: r.avatar_frame,
        name_style: r.name_style,
        role: r.role,
        uid: r.uid,
        coin_level: r.coin_level,
        coin_earned_total: r.coin_earned_total,
        coin_balance: r.coin_balance,
      });
      userIdentityCache.set(r.user_id, hit);
    }
    return hit;
  };

  // Per-game breakdown & Hall of Fame trackers (always computed across all 6 games for the selected period)
  const breakdownMap = new Map(
    LEADERBOARD_GAMES.map((gt) => [
      gt,
      { gameType: gt, plays: 0, wins: 0, totalBet: 0, totalPayout: 0, players: new Set() },
    ]),
  );
  const hofBest = new Map(); // gameType -> { scoreTuple, record }

  const isHigherTuple = (a, b) => {
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return false;
  };

  // Filtered per-player aggregation for selected game scope
  const userAggMap = new Map();
  let ovTotalPlays = 0;
  let ovTotalWins = 0;
  let ovTotalBet = 0;
  let ovTotalPayout = 0;
  let ovTopSinglePayout = 0;
  let ovTopSingleMultiplier = 0;
  const ovActiveUsers = new Set();

  for (const r of rawSessions) {
    const gt = r.game_type;
    const bet = Number(r.bet_amount || 0);
    const payout = Number(r.payout_amount || 0);
    const st = parseState(r.state_json);
    const isWin =
      (r.status === 'won' || r.status === 'cashed_out') &&
      (payout > 0 && (payout >= bet || Boolean(st.usedTicket)));
    const mult = Number(st.multiplier || st.currentMultiplier || 0);
    const steps = Array.isArray(st.attempts) ? st.attempts.length : 0;
    const revealed = Array.isArray(st.revealed) ? st.revealed.length : 0;
    const streak = Number(st.streak || 0);

    // 1. Update 6-game breakdown
    const bd = breakdownMap.get(gt);
    if (bd) {
      bd.plays += 1;
      if (isWin) bd.wins += 1;
      bd.totalBet += bet;
      bd.totalPayout += payout;
      bd.players.add(r.user_id);
    }

    // 2. Update 6-game Hall of Fame single-session records
    if (r.status === 'won' || r.status === 'cashed_out') {
      let candidateScore = null;
      let candidateMeta = null;

      if (gt === 'quarry') {
        const rarScore = RARITY_RANK[st.rarity] || 1;
        if (payout > 0 || rarScore >= 2) {
          candidateScore = [rarScore, payout, -Date.parse(r.created_at || 0)];
          candidateMeta = {
            rarity: st.rarity || 'common',
            prizeKind: st.kind || (st.medalWon ? 'medal' : st.itemWon ? 'item' : 'coins'),
            labelZh: st.labelZh || '',
            labelEn: st.labelEn || '',
            payoutAmount: payout,
            multiplier: 0,
            steps: 0,
            revealedCount: 0,
            streak: 0,
            outcome: '',
          };
        }
      } else if (gt === 'codebreaker' && r.status === 'won' && steps > 0) {
        candidateScore = [-steps, payout, -Date.parse(r.created_at || 0)];
        candidateMeta = {
          steps,
          payoutAmount: payout,
          multiplier: 0,
          revealedCount: 0,
          streak: 0,
          rarity: '',
          prizeKind: '',
          labelZh: '',
          labelEn: '',
          outcome: 'won',
        };
      } else if (gt === 'mines' && payout > 0) {
        const effMult = mult > 0 ? mult : bet > 0 ? Math.round((payout / bet) * 100) / 100 : 1;
        candidateScore = [effMult, payout, revealed];
        candidateMeta = {
          multiplier: effMult,
          revealedCount: revealed,
          payoutAmount: payout,
          steps: 0,
          streak: 0,
          rarity: '',
          prizeKind: '',
          labelZh: '',
          labelEn: '',
          outcome: r.status,
        };
      } else if (gt === 'wheel' && payout > 0) {
        candidateScore = [mult, payout, -Date.parse(r.created_at || 0)];
        candidateMeta = {
          multiplier: mult,
          payoutAmount: payout,
          segmentKey: st.segmentKey || '',
          labelZh: st.labelZh || '',
          labelEn: st.labelEn || '',
          rarity: st.rarity || 'common',
          prizeKind: '',
          steps: 0,
          revealedCount: 0,
          streak: 0,
          outcome: '',
        };
      } else if (gt === 'blackjack' && payout > 0) {
        const isNat = st.outcome === 'blackjack' ? 1 : 0;
        candidateScore = [payout, isNat, -Date.parse(r.created_at || 0)];
        candidateMeta = {
          payoutAmount: payout,
          outcome: st.outcome || 'win',
          multiplier: bet > 0 ? Math.round((payout / bet) * 100) / 100 : 2,
          steps: 0,
          revealedCount: 0,
          streak: 0,
          rarity: '',
          prizeKind: '',
          labelZh: '',
          labelEn: '',
        };
      } else if (gt === 'hilo' && payout > 0) {
        candidateScore = [streak, mult, payout];
        candidateMeta = {
          streak,
          multiplier: mult,
          payoutAmount: payout,
          steps: 0,
          revealedCount: 0,
          rarity: '',
          prizeKind: '',
          labelZh: '',
          labelEn: '',
          outcome: r.status,
        };
      }

      if (candidateScore && candidateMeta) {
        const prev = hofBest.get(gt);
        if (!prev || isHigherTuple(candidateScore, prev.score)) {
          hofBest.set(gt, {
            score: candidateScore,
            record: {
              gameType: gt,
              sessionId: r.id,
              player: getIdentity(r),
              betAmount: bet,
              payoutAmount: payout,
              meta: candidateMeta,
              createdAt: r.created_at,
            },
          });
        }
      }
    }

    // 3. Apply game scope filter for overview & player rankings
    if (safeGame !== 'all' && gt !== safeGame) continue;

    ovTotalPlays += 1;
    if (isWin) ovTotalWins += 1;
    ovTotalBet += bet;
    ovTotalPayout += payout;
    if (payout > ovTopSinglePayout) ovTopSinglePayout = payout;
    if (mult > ovTopSingleMultiplier) ovTopSingleMultiplier = mult;
    ovActiveUsers.add(r.user_id);

    let agg = userAggMap.get(r.user_id);
    if (!agg) {
      agg = {
        identity: getIdentity(r),
        plays: 0,
        wins: 0,
        totalBet: 0,
        totalPayout: 0,
        bestPayout: 0,
        bestMultiplier: 0,
        bestCodebreakerSteps: 0,
        bestHiLoStreak: 0,
        bestMinesRevealed: 0,
        bestGameType: gt,
        gameCounts: Object.create(null),
        lastPlayedAt: r.created_at,
      };
      userAggMap.set(r.user_id, agg);
    }

    agg.plays += 1;
    if (isWin) agg.wins += 1;
    agg.totalBet += bet;
    agg.totalPayout += payout;
    agg.gameCounts[gt] = (agg.gameCounts[gt] || 0) + 1;
    if (r.created_at > agg.lastPlayedAt) agg.lastPlayedAt = r.created_at;

    if (payout > agg.bestPayout) {
      agg.bestPayout = payout;
      agg.bestGameType = gt;
    }
    if (mult > agg.bestMultiplier) agg.bestMultiplier = mult;
    if (gt === 'codebreaker' && r.status === 'won' && steps > 0) {
      if (agg.bestCodebreakerSteps === 0 || steps < agg.bestCodebreakerSteps) {
        agg.bestCodebreakerSteps = steps;
      }
    }
    if (gt === 'hilo' && streak > agg.bestHiLoStreak) agg.bestHiLoStreak = streak;
    if (gt === 'mines' && (r.status === 'won' || r.status === 'cashed_out') && revealed > agg.bestMinesRevealed) {
      agg.bestMinesRevealed = revealed;
    }
  }

  // Finalize and sort ranked player list
  const rankedAll = Array.from(userAggMap.values()).map((agg) => {
    let favGame = safeGame !== 'all' ? safeGame : agg.bestGameType || 'quarry';
    let favCount = -1;
    for (const [k, c] of Object.entries(agg.gameCounts)) {
      if (c > favCount) {
        favCount = c;
        favGame = k;
      }
    }
    const netProfit = agg.totalPayout - agg.totalBet;
    const winRatePct = agg.plays > 0 ? Math.round((agg.wins / agg.plays) * 1000) / 10 : 0;
    const roiPct = agg.totalBet > 0 ? Math.round((agg.totalPayout / agg.totalBet) * 1000) / 10 : 0;
    return {
      ...agg.identity,
      plays: agg.plays,
      wins: agg.wins,
      winRatePct,
      totalBet: agg.totalBet,
      totalPayout: agg.totalPayout,
      netProfit,
      roiPct,
      bestPayout: agg.bestPayout,
      bestMultiplier: Math.round(agg.bestMultiplier * 100) / 100,
      bestCodebreakerSteps: agg.bestCodebreakerSteps,
      bestHiLoStreak: agg.bestHiLoStreak,
      bestMinesRevealed: agg.bestMinesRevealed,
      bestGameType: agg.bestGameType,
      favoriteGame: favGame,
      lastPlayedAt: agg.lastPlayedAt,
    };
  });

  const metricVal = (e) => {
    if (safeMetric === 'payout') return e.totalPayout;
    if (safeMetric === 'best') return e.bestPayout;
    if (safeMetric === 'plays') return e.plays;
    return e.netProfit;
  };

  rankedAll.sort((a, b) => {
    if (safeMetric === 'payout') {
      return b.totalPayout - a.totalPayout || b.netProfit - a.netProfit || b.wins - a.wins || a.username.localeCompare(b.username);
    }
    if (safeMetric === 'best') {
      return b.bestPayout - a.bestPayout || b.bestMultiplier - a.bestMultiplier || b.netProfit - a.netProfit || a.username.localeCompare(b.username);
    }
    if (safeMetric === 'plays') {
      return b.plays - a.plays || b.wins - a.wins || b.totalPayout - a.totalPayout || a.username.localeCompare(b.username);
    }
    return b.netProfit - a.netProfit || b.winRatePct - a.winRatePct || b.totalPayout - a.totalPayout || a.username.localeCompare(b.username);
  });

  const entries = rankedAll.slice(0, safeLimit).map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));

  // Compute exact viewer rank & gap to next rank above
  let me = null;
  if (viewerId) {
    const idx = rankedAll.findIndex((e) => e.userId === viewerId);
    if (idx >= 0) {
      const cur = rankedAll[idx];
      const prev = idx > 0 ? rankedAll[idx - 1] : null;
      const gapToPrev = prev ? Math.max(0, metricVal(prev) - metricVal(cur)) : 0;
      me = {
        ranked: true,
        rank: idx + 1,
        totalRanked: rankedAll.length,
        inTopList: idx < safeLimit,
        gapToPrev,
        ...cur,
      };
    } else {
      const uRow = db
        .prepare(
          'SELECT id, username, display_name, avatar_url, avatar_frame, name_style, role, uid, coin_level, coin_earned_total, coin_balance FROM users WHERE id = ?',
        )
        .get(viewerId);
      if (uRow) {
        const lastInBoard = entries.length > 0 ? entries[entries.length - 1] : null;
        me = {
          ranked: false,
          rank: null,
          totalRanked: rankedAll.length,
          inTopList: false,
          gapToPrev: lastInBoard ? Math.max(1, metricVal(lastInBoard)) : 0,
          ...buildUserIdentity(db, cfg, uRow),
          plays: 0,
          wins: 0,
          winRatePct: 0,
          totalBet: 0,
          totalPayout: 0,
          netProfit: 0,
          roiPct: 0,
          bestPayout: 0,
          bestMultiplier: 0,
          bestCodebreakerSteps: 0,
          bestHiLoStreak: 0,
          bestMinesRevealed: 0,
          bestGameType: safeGame === 'all' ? 'quarry' : safeGame,
          favoriteGame: safeGame === 'all' ? 'quarry' : safeGame,
          lastPlayedAt: '',
        };
      }
    }
  }

  // Finalize 6-game breakdown (sorted by plays desc for readability while keeping all 6 games)
  const totalPeriodPlaysAll = Array.from(breakdownMap.values()).reduce((acc, item) => acc + item.plays, 0);
  const gameBreakdown = LEADERBOARD_GAMES.map((gt) => {
    const bd = breakdownMap.get(gt);
    const plays = bd.plays;
    return {
      gameType: gt,
      plays,
      wins: bd.wins,
      winRatePct: plays > 0 ? Math.round((bd.wins / plays) * 1000) / 10 : 0,
      activePlayers: bd.players.size,
      totalBet: bd.totalBet,
      totalPayout: bd.totalPayout,
      avgPayout: plays > 0 ? Math.round(bd.totalPayout / plays) : 0,
      sharePct: totalPeriodPlaysAll > 0 ? Math.round((plays / totalPeriodPlaysAll) * 1000) / 10 : 0,
    };
  });

  const hallOfFame = LEADERBOARD_GAMES.map((gt) => {
    const hit = hofBest.get(gt);
    return hit ? hit.record : { gameType: gt, sessionId: null, player: null, betAmount: 0, payoutAmount: 0, meta: null, createdAt: '' };
  });

  return {
    enabled: cfg.enabled && cfg.games.enabled,
    filters: {
      game: safeGame,
      period: safePeriod,
      metric: safeMetric,
      limit: safeLimit,
      bizDate,
    },
    overview: {
      activePlayers: ovActiveUsers.size,
      totalPlays: ovTotalPlays,
      totalWins: ovTotalWins,
      avgWinRatePct: ovTotalPlays > 0 ? Math.round((ovTotalWins / ovTotalPlays) * 1000) / 10 : 0,
      totalBet: ovTotalBet,
      totalPayout: ovTotalPayout,
      netPayout: ovTotalPayout - ovTotalBet,
      topSinglePayout: ovTopSinglePayout,
      topSingleMultiplier: Math.round(ovTopSingleMultiplier * 100) / 100,
    },
    entries,
    me,
    hallOfFame,
    gameBreakdown,
  };
}
