import { createHash, randomBytes } from 'node:crypto';
import { decryptSecret, encryptSecret } from './auth.mjs';
import { ApiError, PURE_DIGITS_RE, USERNAME_RE, safeUrl } from './http-utils.mjs';

export const OAUTH_PROVIDERS = ['github', 'google'];
export const OAUTH_PROVIDER_SET = new Set(OAUTH_PROVIDERS);

export const OAUTH_TX_COOKIE_NAME = 'wwwss_oauth_tx';
export const OAUTH_PENDING_COOKIE_NAME = 'wwwss_oauth_pending';
export const OAUTH_COOKIE_TTL_SEC = 600; // 10 minutes

export const DEFAULT_OAUTH_SETTINGS = {
  allowAutoRegister: true,
  autoLinkByVerifiedEmail: true,
  syncAvatarOnRegister: true,
  github: {
    enabled: false,
    clientId: '',
    callbackUrlOverride: '',
  },
  google: {
    enabled: false,
    clientId: '',
    callbackUrlOverride: '',
  },
};

function sanitizeCallbackOverride(raw) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return '';
  try {
    return safeUrl(s, { allowRelative: false, max: 512 });
  } catch {
    return '';
  }
}

export function normalizeOAuthSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const normProvider = (p) => {
    const obj = p && typeof p === 'object' ? p : {};
    return {
      enabled: Boolean(obj.enabled),
      clientId: typeof obj.clientId === 'string' ? obj.clientId.trim().slice(0, 256) : '',
      callbackUrlOverride: sanitizeCallbackOverride(obj.callbackUrlOverride),
    };
  };
  return {
    allowAutoRegister: src.allowAutoRegister !== undefined ? Boolean(src.allowAutoRegister) : true,
    autoLinkByVerifiedEmail:
      src.autoLinkByVerifiedEmail !== undefined ? Boolean(src.autoLinkByVerifiedEmail) : true,
    syncAvatarOnRegister:
      src.syncAvatarOnRegister !== undefined ? Boolean(src.syncAvatarOnRegister) : true,
    github: normProvider(src.github),
    google: normProvider(src.google),
  };
}

export function getPublicOAuthSettings(oauthSettings, hasGithubSecret, hasGoogleSecret) {
  const cfg = normalizeOAuthSettings(oauthSettings);
  return {
    github: Boolean(cfg.github.enabled && cfg.github.clientId && hasGithubSecret),
    google: Boolean(cfg.google.enabled && cfg.google.clientId && hasGoogleSecret),
    allowAutoRegister: Boolean(cfg.allowAutoRegister),
  };
}

export function isValidOAuthProvider(provider) {
  return typeof provider === 'string' && OAUTH_PROVIDER_SET.has(provider);
}

export function buildPkcePair() {
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge, method: 'S256' };
}

export function sealOAuthCookie(payload, secret, ttlMs = OAUTH_COOKIE_TTL_SEC * 1000) {
  const body = JSON.stringify({ ...payload, exp: Date.now() + ttlMs });
  const encrypted = encryptSecret(body, secret);
  return Buffer.from(encrypted, 'utf8').toString('base64url');
}

export function openOAuthCookie(raw, secret) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const encoded = Buffer.from(raw, 'base64url').toString('utf8');
    const json = decryptSecret(encoded, secret);
    if (!json) return null;
    const data = JSON.parse(json);
    if (!data || typeof data !== 'object') return null;
    if (typeof data.exp !== 'number' || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

export function parseNamedCookie(req, name) {
  const header = String(req?.headers?.cookie || '');
  if (!header) return '';
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return trimmed.slice(name.length + 1);
    }
  }
  return '';
}

export function buildOAuthCookieHeader(name, value, maxAgeSec, isProduction) {
  return `${name}=${value}; Path=/api/auth/oauth; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${isProduction ? '; Secure' : ''}`;
}

export function sanitizeReturnTo(raw, fallback = '/') {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s || s.length > 320) return fallback;
  if (!s.startsWith('/') || s.startsWith('//') || /[\r\n\\]/.test(s)) return fallback;
  if (s.startsWith('/api/') || s.startsWith('/oauth/complete')) return fallback;
  return s;
}

export function resolveOAuthOrigin(req, config) {
  const fallback = String(config?.siteUrl || 'https://example.com').replace(/\/+$/, '');
  const allowed = config?.allowedOrigins instanceof Set ? config.allowedOrigins : null;
  const isLoopbackOrigin = (origin) => {
    try {
      const u = new URL(origin);
      return (
        (u.protocol === 'http:' || u.protocol === 'https:') &&
        (u.hostname === '127.0.0.1' || u.hostname === 'localhost')
      );
    } catch {
      return false;
    }
  };
  const acceptCandidate = (candidate) => {
    if (!candidate) return '';
    if (allowed && allowed.has(candidate)) return candidate;
    if (!config?.production && isLoopbackOrigin(candidate)) return candidate;
    return '';
  };

  // 1. Prefer exact browser Origin / Referer (handles Vite dev proxy rewriting Host -> 127.0.0.1:8788)
  for (const headerVal of [req?.headers?.origin, req?.headers?.referer]) {
    if (typeof headerVal === 'string' && headerVal.trim()) {
      try {
        const origin = new URL(headerVal.trim()).origin;
        const ok = acceptCandidate(origin);
        if (ok) return ok;
      } catch {
        /* ignore malformed header */
      }
    }
  }

  // 2. Fall back to X-Forwarded-Host (trusted proxy or non-prod) and Host header
  const hosts = [];
  if (config?.trustLoopbackProxy || !config?.production) {
    const xfh = String(req?.headers?.['x-forwarded-host'] || '')
      .split(',')[0]
      .trim();
    if (xfh && !/[\s/\\]/.test(xfh)) hosts.push(xfh);
  }
  const host = String(req?.headers?.host || '')
    .split(',')[0]
    .trim();
  if (host && !/[\s/\\]/.test(host)) hosts.push(host);

  const rawProto = String(
    (config?.trustLoopbackProxy || !config?.production ? req?.headers?.['x-forwarded-proto'] : '') ||
      '',
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  for (const rawHost of hosts) {
    const isLoopback = /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(rawHost);
    const proto =
      rawProto === 'http' || rawProto === 'https'
        ? rawProto
        : isLoopback
          ? 'http'
          : config?.production
            ? 'https'
            : 'http';
    const ok1 = acceptCandidate(`${proto}://${rawHost}`);
    if (ok1) return ok1;
    const alt = `${proto === 'https' ? 'http' : 'https'}://${rawHost}`;
    const ok2 = acceptCandidate(alt);
    if (ok2) return ok2;
  }

  return fallback;
}

export function resolveOAuthCallbackUrl({ provider, req, config, oauthCfg }) {
  const override = sanitizeCallbackOverride(oauthCfg?.[provider]?.callbackUrlOverride);
  if (override) return override;
  const origin = resolveOAuthOrigin(req, config);
  return `${origin}/api/auth/oauth/${provider}/callback`;
}

export function buildAuthorizeUrl({ provider, clientId, redirectUri, state, codeChallenge }) {
  if (provider === 'github') {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: 'read:user user:email',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }
  if (provider === 'google') {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }
  throw new ApiError(400, 'invalid_oauth_provider');
}

function safeProviderAvatarUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return '';
    return u.toString().slice(0, 500);
  } catch {
    return '';
  }
}

export async function exchangeOAuthProfile({
  provider,
  code,
  codeVerifier,
  redirectUri,
  clientId,
  clientSecret,
  fetchImpl,
}) {
  const doFetch = fetchImpl || globalThis.fetch;
  const timeoutSignal = () =>
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(12_000)
      : undefined;

  if (provider === 'github') {
    const tokenRes = await doFetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'shanse-oauth/1.0',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }),
      signal: timeoutSignal(),
    });
    if (!tokenRes.ok) throw new ApiError(502, 'oauth_token_exchange_failed');
    const tokenJson = await tokenRes.json().catch(() => null);
    const accessToken = typeof tokenJson?.access_token === 'string' ? tokenJson.access_token : '';
    if (!accessToken) throw new ApiError(502, 'oauth_token_exchange_failed');

    const ghHeaders = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'shanse-oauth/1.0',
    };

    const [userRes, emailsRes] = await Promise.all([
      doFetch('https://api.github.com/user', { headers: ghHeaders, signal: timeoutSignal() }),
      doFetch('https://api.github.com/user/emails', { headers: ghHeaders, signal: timeoutSignal() }).catch(
        () => null,
      ),
    ]);
    if (!userRes.ok) throw new ApiError(502, 'oauth_profile_fetch_failed');
    const userJson = await userRes.json().catch(() => null);
    if (!userJson || (userJson.id === undefined || userJson.id === null)) {
      throw new ApiError(502, 'oauth_profile_fetch_failed');
    }

    let resolvedEmail = '';
    let emailVerified = false;
    if (emailsRes && emailsRes.ok) {
      const emailsJson = await emailsRes.json().catch(() => null);
      if (Array.isArray(emailsJson)) {
        const primaryVerified = emailsJson.find(
          (item) => item && item.primary === true && item.verified === true && typeof item.email === 'string',
        );
        const anyVerified = emailsJson.find(
          (item) => item && item.verified === true && typeof item.email === 'string',
        );
        const chosen = primaryVerified || anyVerified;
        if (chosen) {
          resolvedEmail = String(chosen.email).trim().toLowerCase();
          emailVerified = true;
        }
      }
    }
    if (!resolvedEmail && typeof userJson.email === 'string' && userJson.email.trim()) {
      resolvedEmail = userJson.email.trim().toLowerCase();
      emailVerified = false;
    }

    const login = typeof userJson.login === 'string' ? userJson.login.trim() : '';
    const displayName = String(userJson.name || login || '').trim().slice(0, 48);

    return {
      provider: 'github',
      providerUserId: String(userJson.id),
      providerUsername: login.slice(0, 64),
      displayName: displayName || `gh_${String(userJson.id).slice(0, 8)}`,
      email: resolvedEmail,
      emailVerified,
      avatarUrl: safeProviderAvatarUrl(userJson.avatar_url),
    };
  }

  if (provider === 'google') {
    const form = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
      grant_type: 'authorization_code',
    });
    const tokenRes = await doFetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: form.toString(),
      signal: timeoutSignal(),
    });
    if (!tokenRes.ok) throw new ApiError(502, 'oauth_token_exchange_failed');
    const tokenJson = await tokenRes.json().catch(() => null);
    const accessToken = typeof tokenJson?.access_token === 'string' ? tokenJson.access_token : '';
    if (!accessToken) throw new ApiError(502, 'oauth_token_exchange_failed');

    const infoRes = await doFetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: timeoutSignal(),
    });
    if (!infoRes.ok) throw new ApiError(502, 'oauth_profile_fetch_failed');
    const info = await infoRes.json().catch(() => null);
    if (!info || typeof info.sub !== 'string' || !info.sub.trim()) {
      throw new ApiError(502, 'oauth_profile_fetch_failed');
    }

    const addr = typeof info.email === 'string' ? info.email.trim().toLowerCase() : '';
    const emailVerified = Boolean(addr && info.email_verified === true);
    const localPart = addr ? addr.split('@')[0] : '';
    const displayName = String(info.name || info.given_name || localPart || '').trim().slice(0, 48);

    return {
      provider: 'google',
      providerUserId: info.sub.trim(),
      providerUsername: (localPart || info.sub.trim().slice(0, 12)).slice(0, 64),
      displayName: displayName || `user_${info.sub.trim().slice(0, 6)}`,
      email: addr,
      emailVerified,
      avatarUrl: safeProviderAvatarUrl(info.picture),
    };
  }

  throw new ApiError(400, 'invalid_oauth_provider');
}

export function suggestOAuthUsername(db, rawLogin, emailAddr, reservedSet) {
  const candidates = [];
  const cleanCandidate = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^[^a-z]+/, '')
      .replace(/[_-]+$/, '')
      .slice(0, 20);

  const fromLogin = cleanCandidate(rawLogin);
  const fromEmail = cleanCandidate(String(emailAddr || '').split('@')[0]);
  if (fromLogin.length >= 3) candidates.push(fromLogin);
  if (fromEmail.length >= 3 && fromEmail !== fromLogin) candidates.push(fromEmail);
  candidates.push(`u_${randomBytes(3).toString('hex')}`);

  const isFree = (name) => {
    if (!USERNAME_RE.test(name)) return false;
    if (PURE_DIGITS_RE.test(name)) return false;
    if (reservedSet && reservedSet.has(name)) return false;
    return !db.prepare('SELECT 1 FROM users WHERE LOWER(username) = LOWER(?)').get(name);
  };

  for (const base of candidates) {
    if (isFree(base)) return base;
    for (let i = 1; i <= 20; i++) {
      const suffixed = `${base.slice(0, 20)}_${i}`;
      if (isFree(suffixed)) return suffixed;
    }
  }
  return `m_${randomBytes(4).toString('hex')}`;
}

export async function testOAuthProviderConnectivity({
  provider,
  clientId,
  hasClientSecret,
  callbackUrl,
  fetchImpl,
}) {
  if (!isValidOAuthProvider(provider)) {
    throw new ApiError(400, 'invalid_oauth_provider');
  }
  const warnings = [];
  const trimmedId = String(clientId || '').trim();
  const clientIdOk = trimmedId.length >= 6 && !/\s/.test(trimmedId);
  if (!trimmedId) {
    warnings.push('missing_client_id');
  } else if (!clientIdOk) {
    warnings.push('invalid_client_id_format');
  } else if (provider === 'google' && !trimmedId.endsWith('.apps.googleusercontent.com')) {
    warnings.push('google_client_id_suffix_hint');
  }
  if (!hasClientSecret) {
    warnings.push('missing_client_secret');
  }

  const doFetch = fetchImpl || globalThis.fetch;
  const probeUrl =
    provider === 'google'
      ? 'https://accounts.google.com/.well-known/openid-configuration'
      : 'https://api.github.com/meta';

  const startedAt = Date.now();
  let upstreamReachable = false;
  let upstreamStatus = 0;
  try {
    const res = await doFetch(probeUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'shanse-oauth/1.0',
      },
      signal:
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(8_000)
          : undefined,
    });
    upstreamStatus = res.status;
    upstreamReachable = res.ok;
  } catch {
    upstreamReachable = false;
  }
  const latencyMs = Date.now() - startedAt;
  if (!upstreamReachable) {
    warnings.push('upstream_unreachable');
  }

  return {
    ok: clientIdOk && Boolean(hasClientSecret) && upstreamReachable,
    provider,
    clientIdOk,
    hasClientSecret: Boolean(hasClientSecret),
    upstreamReachable,
    upstreamStatus,
    latencyMs,
    callbackUrl,
    warnings,
  };
}
