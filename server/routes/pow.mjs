import { ApiError, fields, readJsonBody } from '../http-utils.mjs';
import {
  isPowRequiredForScope,
  isValidPowScope,
  issuePowChallenge,
  normalizePowCaptchaSettings,
  redeemPowChallenge,
} from '../pow.mjs';
import { getSiteSettings } from '../settings.mjs';

const BASE = '/api/pow';

export async function handlePowRoutes(ctx) {
  const { req, path, method, db, config, send, rateLimit, auth } = ctx;
  if (!path.startsWith(`${BASE}/`)) return false;

  // 1. POST /api/pow/challenge — issue a short-lived HMAC-signed PoW puzzle bound to scope
  if (method === 'POST' && path === `${BASE}/challenge`) {
    rateLimit(req, 'powChallenge');
    const input = await readJsonBody(req, 4096);
    fields(input, ['scope'], ['scope']);
    const scope = String(input.scope || '').trim();
    if (!isValidPowScope(scope)) {
      throw new ApiError(400, 'invalid_pow_scope');
    }

    const settings = getSiteSettings(db);
    const powCfg = normalizePowCaptchaSettings(settings.powCaptcha);
    const authedUser = auth?.currentUser(req, 'member') || auth?.currentUser(req, 'admin') || null;
    const required = isPowRequiredForScope(settings, scope, { authedUser });

    if (!required) {
      send(200, {
        enabled: powCfg.enabled,
        required: false,
        difficulty: powCfg.difficulty,
        challenge: null,
      });
      return true;
    }

    const challenge = issuePowChallenge({
      secret: config.encryptionSecret,
      scope,
      difficulty: powCfg.difficulty,
    });
    send(200, {
      enabled: true,
      required: true,
      difficulty: powCfg.difficulty,
      challenge,
    });
    return true;
  }

  // 2. POST /api/pow/redeem — verify solved PoW nonces, burn challenge, issue single-use powToken
  if (method === 'POST' && path === `${BASE}/redeem`) {
    rateLimit(req, 'powRedeem');
    const input = await readJsonBody(req, 16384);
    fields(input, ['challenge', 'solutions'], ['challenge', 'solutions']);
    const redeemed = redeemPowChallenge(db, {
      secret: config.encryptionSecret,
      challenge: input.challenge,
      solutions: input.solutions,
    });
    send(200, redeemed);
    return true;
  }

  return false;
}
