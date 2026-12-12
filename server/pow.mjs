import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { ApiError } from './http-utils.mjs';

export const POW_SCOPES = [
  'register',
  'forgot_password',
  'comment',
  'guestbook',
  'friend_link',
  'domain_inquiry',
];

const POW_SCOPE_SET = new Set(POW_SCOPES);

export const POW_DIFFICULTY_PRESETS = {
  low: { count: 24, bits: 14 },
  medium: { count: 40, bits: 15 },
  high: { count: 56, bits: 16 },
};

export const VALID_POW_DIFFICULTIES = Object.keys(POW_DIFFICULTY_PRESETS);

export const DEFAULT_POW_CAPTCHA_SETTINGS = {
  enabled: true,
  difficulty: 'medium',
  scopes: {
    register: true,
    forgot_password: false,
    comment: false,
    guestbook: false,
    friend_link: false,
    domain_inquiry: false,
  },
  bypassSignedIn: true,
};

const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_NONCE_VALUE = 50_000_000;

export function normalizePowCaptchaSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const rawScopes = s.scopes && typeof s.scopes === 'object' ? s.scopes : {};
  const difficulty = VALID_POW_DIFFICULTIES.includes(s.difficulty)
    ? s.difficulty
    : DEFAULT_POW_CAPTCHA_SETTINGS.difficulty;

  const scopes = {};
  for (const sc of POW_SCOPES) {
    scopes[sc] =
      rawScopes[sc] !== undefined
        ? Boolean(rawScopes[sc])
        : Boolean(DEFAULT_POW_CAPTCHA_SETTINGS.scopes[sc]);
  }

  return {
    enabled: s.enabled !== undefined ? Boolean(s.enabled) : DEFAULT_POW_CAPTCHA_SETTINGS.enabled,
    difficulty,
    scopes,
    bypassSignedIn:
      s.bypassSignedIn !== undefined
        ? Boolean(s.bypassSignedIn)
        : DEFAULT_POW_CAPTCHA_SETTINGS.bypassSignedIn,
  };
}

export function isValidPowScope(scope) {
  return typeof scope === 'string' && POW_SCOPE_SET.has(scope);
}

export function isPowRequiredForScope(settings, scope, { authedUser = null } = {}) {
  if (!isValidPowScope(scope)) return false;
  const cfg = normalizePowCaptchaSettings(settings?.powCaptcha);
  if (!cfg.enabled) return false;
  if (!cfg.scopes[scope]) return false;
  if (cfg.bypassSignedIn && authedUser && (scope === 'comment' || scope === 'guestbook')) {
    return false;
  }
  return true;
}

function hmacHex(secret, message) {
  return createHmac('sha256', String(secret || 'wwwss-pow-fallback')).update(message).digest('hex');
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  try {
    return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

export function hasLeadingZeroBits(digestBuf, bits) {
  const fullBytes = bits >> 3;
  const remBits = bits & 7;
  for (let i = 0; i < fullBytes; i++) {
    if (digestBuf[i] !== 0) return false;
  }
  if (remBits > 0) {
    const mask = (0xff << (8 - remBits)) & 0xff;
    if ((digestBuf[fullBytes] & mask) !== 0) return false;
  }
  return true;
}

function challengeSignPayload({ id, salt, scope, count, bits, exp }) {
  return `pow:c:v1|${id}|${salt}|${scope}|${count}|${bits}|${exp}`;
}

function tokenSignPayload({ jti, scope, exp }) {
  return `pow:t:v1|${jti}|${scope}|${exp}`;
}

export function issuePowChallenge({ secret, scope, difficulty = 'medium', now = Date.now() }) {
  if (!isValidPowScope(scope)) {
    throw new ApiError(400, 'invalid_pow_scope');
  }
  const preset = POW_DIFFICULTY_PRESETS[difficulty] || POW_DIFFICULTY_PRESETS.medium;
  const id = randomUUID();
  const salt = randomBytes(16).toString('hex');
  const exp = now + CHALLENGE_TTL_MS;
  const challenge = {
    id,
    salt,
    scope,
    count: preset.count,
    bits: preset.bits,
    exp,
  };
  return {
    ...challenge,
    sig: hmacHex(secret, challengeSignPayload(challenge)),
  };
}

function consumeSingleUseKey(db, key, expiresAt, now) {
  db.prepare('DELETE FROM pow_consumed WHERE expires_at <= ?').run(now);
  const res = db
    .prepare('INSERT OR IGNORE INTO pow_consumed (token_key, expires_at) VALUES (?, ?)')
    .run(key, expiresAt);
  return Number(res?.changes || 0) === 1;
}

export function redeemPowChallenge(db, { secret, challenge, solutions, now = Date.now() }) {
  if (!challenge || typeof challenge !== 'object' || !Array.isArray(solutions)) {
    throw new ApiError(400, 'pow_invalid');
  }
  const id = typeof challenge.id === 'string' ? challenge.id.trim() : '';
  const salt = typeof challenge.salt === 'string' ? challenge.salt.trim() : '';
  const scope = typeof challenge.scope === 'string' ? challenge.scope.trim() : '';
  const count = Number(challenge.count);
  const bits = Number(challenge.bits);
  const exp = Number(challenge.exp);
  const sig = typeof challenge.sig === 'string' ? challenge.sig.trim() : '';

  if (
    !id ||
    id.length > 64 ||
    !/^[a-f0-9]{32}$/.test(salt) ||
    !isValidPowScope(scope) ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 128 ||
    !Number.isInteger(bits) ||
    bits < 8 ||
    bits > 24 ||
    !Number.isFinite(exp) ||
    !/^[a-f0-9]{64}$/.test(sig)
  ) {
    throw new ApiError(400, 'pow_invalid');
  }

  const expectedSig = hmacHex(secret, challengeSignPayload({ id, salt, scope, count, bits, exp }));
  if (!safeEqualHex(sig, expectedSig)) {
    throw new ApiError(400, 'pow_invalid');
  }
  if (exp <= now) {
    throw new ApiError(400, 'pow_expired');
  }
  if (solutions.length !== count) {
    throw new ApiError(400, 'pow_invalid');
  }

  for (let i = 0; i < count; i++) {
    const nonce = solutions[i];
    if (!Number.isInteger(nonce) || nonce < 0 || nonce > MAX_NONCE_VALUE) {
      throw new ApiError(400, 'pow_invalid');
    }
    const digest = createHash('sha256').update(`${salt}:${i}:${nonce}`).digest();
    if (!hasLeadingZeroBits(digest, bits)) {
      throw new ApiError(400, 'pow_invalid');
    }
  }

  const burned = consumeSingleUseKey(db, `c:${id}`, exp, now);
  if (!burned) {
    throw new ApiError(400, 'pow_replayed');
  }

  const jti = randomUUID().replace(/-/g, '');
  const tokenExp = now + TOKEN_TTL_MS;
  const tokenSig = hmacHex(secret, tokenSignPayload({ jti, scope, exp: tokenExp }));
  return {
    token: `v1.${jti}.${scope}.${tokenExp}.${tokenSig}`,
    expiresAt: tokenExp,
    scope,
  };
}

export function verifyAndConsumePowToken(db, { secret, token, expectedScope, now = Date.now() }) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new ApiError(400, 'pow_required');
  }
  const parts = token.trim().split('.');
  if (parts.length !== 5 || parts[0] !== 'v1') {
    throw new ApiError(400, 'pow_invalid');
  }
  const [, jti, scope, expStr, sig] = parts;
  const exp = Number(expStr);
  if (
    !/^[a-f0-9]{32}$/.test(jti) ||
    !isValidPowScope(scope) ||
    scope !== expectedScope ||
    !Number.isFinite(exp) ||
    !/^[a-f0-9]{64}$/.test(sig)
  ) {
    throw new ApiError(400, 'pow_invalid');
  }

  const expectedSig = hmacHex(secret, tokenSignPayload({ jti, scope, exp }));
  if (!safeEqualHex(sig, expectedSig)) {
    throw new ApiError(400, 'pow_invalid');
  }
  if (exp <= now) {
    throw new ApiError(400, 'pow_expired');
  }

  const burned = consumeSingleUseKey(db, `t:${jti}`, exp, now);
  if (!burned) {
    throw new ApiError(400, 'pow_replayed');
  }
  return { jti, scope, expiresAt: exp };
}

export function requirePowIfEnabled(db, { settings, secret, scope, token, authedUser = null, now = Date.now() }) {
  if (!isPowRequiredForScope(settings, scope, { authedUser })) {
    return { required: false };
  }
  const verified = verifyAndConsumePowToken(db, { secret, token, expectedScope: scope, now });
  return { required: true, ...verified };
}

/**
 * Synchronous Node.js solver helper (used by automated tests & CLI diagnostics).
 */
export function solvePowChallengeSync(challenge) {
  const { salt, count, bits } = challenge;
  const solutions = new Array(count);
  for (let i = 0; i < count; i++) {
    let nonce = 0;
    for (;;) {
      const digest = createHash('sha256').update(`${salt}:${i}:${nonce}`).digest();
      if (hasLeadingZeroBits(digest, bits)) {
        solutions[i] = nonce;
        break;
      }
      nonce++;
    }
  }
  return solutions;
}
