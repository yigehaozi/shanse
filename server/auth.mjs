import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const HASH_FORMAT = /^scrypt\$16384\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{128})$/;

export const STAFF_ROLES = ['admin', 'editor', 'moderator'];
export const ROLES = ['admin', 'editor', 'moderator', 'member'];

export function validPasswordHash(value) {
  return typeof value === 'string' && HASH_FORMAT.test(value);
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt}$${hash.toString('hex')}`;
}

export async function verifyPassword(password, encoded) {
  const match = HASH_FORMAT.exec(encoded);
  if (!match) return false;
  const hash = await derive(password, match[1], 64, { N: 16384, r: 8, p: 1 });
  return timingSafeEqual(hash, Buffer.from(match[2], 'hex'));
}

export function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function deriveEncryptionKey(secret) {
  return createHash('sha256').update(`Shanse:enc:v1:${secret}`).digest();
}

export function encryptSecret(plaintext, secret) {
  if (!plaintext) return '';
  const key = deriveEncryptionKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(encoded, secret) {
  if (!encoded || typeof encoded !== 'string') return '';
  const parts = encoded.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return '';
  try {
    const key = deriveEncryptionKey(secret);
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const data = Buffer.from(parts[3], 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

/* ── RFC 4648 Base32 & RFC 6238 TOTP (2FA) ────────────────────────────────── */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/=+$/, '').replace(/[\s-]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret() {
  return base32Encode(randomBytes(20));
}

export function totpOtpAuthUrl({ secret, username, issuer = '山色 (Shanse)' }) {
  const label = encodeURIComponent(`${issuer}:${username}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function generateTotpToken(secret, timeMs = Date.now(), stepOffset = 0) {
  const counter = Math.floor(timeMs / 1000 / 30) + stepOffset;
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac('sha1', base32Decode(secret)).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpToken(secret, code, timeMs = Date.now(), window = 1) {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const expectedBuf = Buffer.from(normalized, 'utf8');
  for (let delta = -window; delta <= window; delta++) {
    const candidate = Buffer.from(generateTotpToken(secret, timeMs, delta), 'utf8');
    if (timingSafeEqual(expectedBuf, candidate)) return true;
  }
  return false;
}

export function generateRecoveryCodes(count = 8) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    const raw = randomBytes(5).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5)}`);
  }
  return codes;
}

export function hashRecoveryCode(code) {
  return sha256Hex(String(code || '').trim().toUpperCase());
}

/* ── Signed Unsubscribe Token ─────────────────────────────────────────────── */

export function signUnsubscribeToken(commentId, secret) {
  const payload = Buffer.from(JSON.stringify({ cid: commentId, v: 1 }), 'utf8').toString('base64url');
  const sig = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyUnsubscribeToken(token, secret) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof data?.cid === 'string' && data.cid ? data.cid : null;
  } catch {
    return null;
  }
}

/* ── Signed Time-Limited Draft Preview Token ──────────────────────────────── */

export function signPostPreviewToken(postId, secret, ttlMs = 24 * 60 * 60 * 1000) {
  const exp = Date.now() + ttlMs;
  const payload = Buffer.from(JSON.stringify({ pid: postId, exp, typ: 'preview', v: 1 }), 'utf8').toString('base64url');
  const sig = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyPostPreviewToken(token, expectedPostId, secret) {
  if (typeof token !== 'string' || !expectedPostId) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data?.typ !== 'preview' || data?.pid !== expectedPostId) return false;
    if (typeof data?.exp !== 'number' || Date.now() > data.exp) return false;
    return true;
  } catch {
    return false;
  }
}

/* ── Signed Newsletter Subscriber & Protected-Post Unlock Tokens ──────────── */

export function signSubscriberToken(subscriberId, action, secret) {
  const payload = Buffer.from(JSON.stringify({ sid: subscriberId, act: action, v: 1 }), 'utf8').toString('base64url');
  const sig = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySubscriberToken(token, expectedAction, secret) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data?.act !== expectedAction || typeof data?.sid !== 'string' || !data.sid) return null;
    return data.sid;
  } catch {
    return null;
  }
}

export function signPostUnlockToken(postId, passwordHash, secret) {
  const fingerprint = sha256Hex(`${postId}:${passwordHash}`).slice(0, 16);
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ pid: postId, fp: fingerprint, exp, v: 1 }), 'utf8').toString('base64url');
  const sig = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyPostUnlockToken(token, postId, passwordHash, secret) {
  if (typeof token !== 'string' || !postId || !passwordHash) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const expectedFp = sha256Hex(`${postId}:${passwordHash}`).slice(0, 16);
    if (data?.pid !== postId || data?.fp !== expectedFp) return false;
    if (typeof data?.exp !== 'number' || Date.now() > data.exp) return false;
    return true;
  } catch {
    return false;
  }
}

/* ── RBAC Permission Matrix ───────────────────────────────────────────────── */

const PERMISSIONS = {
  'dashboard:view': ['admin', 'editor', 'moderator'],
  'profile:manage': ['admin', 'editor', 'moderator'],

  'posts:read': ['admin', 'editor', 'moderator'],
  'posts:create': ['admin', 'editor'],
  'posts:manage_all': ['admin'],
  'posts:manage_own': ['admin', 'editor'],

  'taxonomy:read': ['admin', 'editor', 'moderator'],
  'taxonomy:create_tag': ['admin', 'editor'],
  'taxonomy:manage': ['admin'],

  'pages:read': ['admin'],
  'pages:manage': ['admin'],

  'links:read': ['admin', 'editor', 'moderator'],
  'links:manage': ['admin', 'moderator'],

  'announcements:read': ['admin', 'editor', 'moderator'],
  'announcements:manage': ['admin', 'editor'],

  'pulse:read': ['admin', 'editor', 'moderator'],
  'pulse:manage': ['admin', 'editor'],

  'domains:read': ['admin', 'editor', 'moderator'],
  'domains:manage': ['admin'],

  'subscribers:manage': ['admin'],

  'media:read': ['admin', 'editor'],
  'media:upload': ['admin', 'editor'],
  'media:manage_all': ['admin'],
  'media:manage_own': ['admin', 'editor'],

  'comments:read': ['admin', 'editor', 'moderator'],
  'comments:reply': ['admin', 'editor', 'moderator'],
  'comments:moderate': ['admin', 'moderator'],

  'circles:read': ['admin', 'editor', 'moderator'],
  'circles:moderate': ['admin', 'moderator'],
  'circles:manage': ['admin'],

  'guestbook:moderate': ['admin', 'moderator'],
  'words:manage': ['admin', 'moderator'],

  'users:manage': ['admin'],
  'settings:manage': ['admin'],
  'notifications:manage': ['admin'],
  'data:ops': ['admin'],
  'audit:read': ['admin'],
};

export function can(user, permission) {
  if (!user || user.status !== 'active') return false;
  const allowed = PERMISSIONS[permission];
  return Array.isArray(allowed) && allowed.includes(user.role);
}

/* ── Circle Email Notification One-Click Unsubscribe HMAC Token ───────────── */

export function signCircleNotifyUnsubToken(userId, secret) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, p: 'circle_unsub' }), 'utf8').toString('base64url');
  const sig = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyCircleNotifyUnsubToken(token, secret) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac('sha256', deriveEncryptionKey(secret)).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data?.p !== 'circle_unsub' || typeof data?.uid !== 'string' || !data.uid) return null;
    return data.uid;
  } catch {
    return null;
  }
}

/* ── Persistent Namespace-Isolated Auth Lockout (Brute-Force Protection) ─── */

const LOCKOUT_WINDOW_MS = 60 * 60 * 1000;

export function checkAuthLockout(db, keys) {
  const now = Date.now();
  let maxUntil = 0;
  for (const key of keys) {
    if (!key) continue;
    const row = db.prepare('SELECT locked_until FROM auth_lockouts WHERE key = ?').get(key);
    if (row && row.locked_until > now && row.locked_until > maxUntil) {
      maxUntil = row.locked_until;
    }
  }
  return maxUntil > now ? { locked: true, retryAfterMs: maxUntil - now, lockedUntil: maxUntil } : { locked: false, retryAfterMs: 0, lockedUntil: 0 };
}

export function recordAuthFailure(db, keys) {
  const now = Date.now();
  for (const key of keys) {
    if (!key) continue;
    const row = db.prepare('SELECT * FROM auth_lockouts WHERE key = ?').get(key);
    let failCount = 1;
    let windowStart = now;
    if (row && now - row.window_start_at <= LOCKOUT_WINDOW_MS) {
      failCount = row.fail_count + 1;
      windowStart = row.window_start_at;
    }
    let lockedUntil = 0;
    if (failCount >= 15) lockedUntil = now + 2 * 60 * 60 * 1000;
    else if (failCount >= 10) lockedUntil = now + 30 * 60 * 1000;
    else if (failCount >= 5) lockedUntil = now + 5 * 60 * 1000;
    db.prepare(
      `INSERT INTO auth_lockouts (key, fail_count, window_start_at, locked_until, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         fail_count = excluded.fail_count,
         window_start_at = excluded.window_start_at,
         locked_until = MAX(auth_lockouts.locked_until, excluded.locked_until),
         updated_at = excluded.updated_at`,
    ).run(key, failCount, windowStart, lockedUntil, now);
  }
}

export function clearAuthLockout(db, keys) {
  for (const key of keys) {
    if (!key) continue;
    db.prepare('DELETE FROM auth_lockouts WHERE key = ?').run(key);
  }
}
