import { randomUUID } from 'node:crypto';
import { sha256Hex } from './auth.mjs';

export const UUID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$/;
export const USERNAME_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;
export const PURE_DIGITS_RE = /^\d+$/;
export const POSITIVE_UID_RE = /^[1-9]\d{0,11}$/;
export const GUESTBOOK_STATUSES = ['pending', 'published', 'rejected'];
export const POST_STATUSES = ['draft', 'scheduled', 'published', 'archived'];
export const PAGE_STATUSES = ['draft', 'published'];
export const COMMENT_STATUSES = ['pending', 'published', 'rejected'];
export const SUPPORTED_POST_LANGS = ['zh', 'en', 'zh-TW', 'ja', 'ko', 'ru', 'fr', 'de', 'es', 'pt'];

export class ApiError extends Error {
  constructor(status, code, extra = undefined) {
    super(code);
    this.status = status;
    this.extra = extra;
  }
}

export function invalid(code = 'invalid_input') {
  throw new ApiError(400, code);
}

export function fields(value, allowed, required = allowed) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowed.includes(key)) ||
    required.some((key) => !(key in value))
  ) {
    invalid();
  }
}

export function text(value, max, { allowEmpty = false, min = 1 } = {}) {
  if (typeof value !== 'string') invalid();
  const normalized = value.trim();
  if (normalized.includes('\0')) invalid();
  const len = [...normalized].length;
  if (!allowEmpty && len < min) invalid();
  if (len > max) invalid();
  return normalized;
}

export function rawText(value, max, { allowEmpty = false } = {}) {
  if (typeof value !== 'string') invalid();
  if (value.includes('\0')) invalid();
  const len = [...value].length;
  if (!allowEmpty && !value.trim()) invalid();
  if (len > max) invalid();
  return value;
}

export function email(value = '') {
  if (typeof value !== 'string') invalid();
  const normalized = value.trim().toLowerCase();
  if (normalized.length > 254 || (normalized && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized))) {
    invalid();
  }
  return normalized;
}

export function safeUrl(value = '', { allowRelative = true, max = 512 } = {}) {
  if (typeof value !== 'string') invalid();
  const normalized = value.trim();
  if (!normalized) return '';
  if (normalized.length > max || normalized.includes('\0')) invalid();
  if (allowRelative && normalized.startsWith('/') && !normalized.startsWith('//')) {
    return normalized;
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') invalid();
    return parsed.toString();
  } catch {
    invalid();
  }
}

export function normalizeSlug(value, fallbackPrefix = 'item') {
  if (typeof value !== 'string') invalid();
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '-')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  if (cleaned && SLUG_RE.test(cleaned)) return cleaned;
  return `${fallbackPrefix}-${randomUUID().slice(0, 8)}`;
}

export function strictSlug(value) {
  if (typeof value !== 'string') invalid();
  const cleaned = value.trim().toLowerCase();
  if (!SLUG_RE.test(cleaned)) invalid();
  return cleaned;
}

export function isoDateOptional(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') invalid();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) invalid();
  return date.toISOString();
}

export function gravatarAvatarUrl(address) {
  return address ? `https://www.gravatar.com/avatar/${sha256Hex(address.trim().toLowerCase())}?s=96&d=404` : null;
}

export async function readJsonBody(req, maxBytes = 16384) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new ApiError(415, 'invalid_input');
  }
  const raw = await readRawBody(req, maxBytes);
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    invalid();
  }
}

export async function readRawBody(req, maxBytes = 16384) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      size += chunk.length;
      if (size > maxBytes) {
        aborted = true;
        chunks.length = 0;
        reject(new ApiError(413, 'invalid_input'));
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => {
      if (!aborted) resolveBody(Buffer.concat(chunks));
    });
    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

export function pageParams(url, defaultLimit = 20, maxLimit = 100) {
  const offset = url.searchParams.get('offset') ?? '0';
  const limit = url.searchParams.get('limit') ?? String(defaultLimit);
  if (
    !/^\d+$/.test(offset) ||
    !/^\d+$/.test(limit) ||
    Number(offset) > 1000000 ||
    Number(limit) < 1 ||
    Number(limit) > maxLimit
  ) {
    invalid();
  }
  return { offset: Number(offset), limit: Number(limit) };
}

export function normalizeIp(raw) {
  let ip = String(raw || '').trim();
  if (!ip) return 'unknown';
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx > 0) ip = ip.slice(0, zoneIdx);
  return ip;
}

export function clientIp(req, trustLoopbackProxy = false) {
  let ip = req.socket?.remoteAddress || 'unknown';
  if (trustLoopbackProxy && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip)) {
    const cfIp = req.headers['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim()) {
      return normalizeIp(cfIp);
    }
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      ip = forwarded.split(',').at(-1).trim();
    }
  }
  return normalizeIp(ip);
}

export function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

export function computeWordMatches(textParts, enabledWords) {
  const haystack = textParts.filter(Boolean).join('\n').toLowerCase();
  if (!haystack) return [];
  return enabledWords
    .filter((word) => word.enabled && haystack.includes(word.text.toLowerCase()))
    .map((word) => word.text);
}

export function writeAuditLog(db, { user, action, targetType, targetId = '', detail = {}, ip = '' }) {
  try {
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, username, action, target_type, target_id, detail_json, ip, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(),
      user?.id ?? null,
      user?.username ?? 'system',
      action,
      targetType,
      String(targetId || ''),
      JSON.stringify(detail),
      ip,
      new Date().toISOString(),
    );
  } catch {
    // Audit logging must not crash primary business transactions.
  }
}
