/**
 * Shared server-side language negotiation matching src/utils/languages.ts.
 * Priority: explicit `wwwss_lang` preference cookie -> `Accept-Language` header (q-weighted)
 * -> optional country fallback (for standalone Geo 403 without Accept-Language) -> fallback ('en').
 */

export const LANG_COOKIE_NAME = 'wwwss_lang';

export const SUPPORTED_LANG_BCP47 = {
  en: 'en',
  zh: 'zh-CN',
  'zh-TW': 'zh-TW',
  ja: 'ja',
  ko: 'ko',
  ru: 'ru',
  fr: 'fr',
  de: 'de',
  es: 'es',
  pt: 'pt',
};

export function isSupportedLanguage(value) {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SUPPORTED_LANG_BCP47, value);
}

export function getLangBcp47(lang) {
  return SUPPORTED_LANG_BCP47[lang] || 'en';
}

export function resolveLanguageTag(tag) {
  if (!tag || typeof tag !== 'string') return null;
  const normalized = tag.trim().toLowerCase().replace(/_/g, '-');
  if (!normalized || normalized === '*') return null;

  const parts = normalized.split('-');
  const primary = parts[0];

  if (primary === 'zh') {
    const hasTraditional = parts.some(
      (p) => p === 'hant' || p === 'tw' || p === 'hk' || p === 'mo',
    );
    return hasTraditional ? 'zh-TW' : 'zh';
  }

  return isSupportedLanguage(primary) ? primary : null;
}

export function parseCookieLang(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== 'string') return null;
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    if (key !== LANG_COOKIE_NAME) continue;
    let raw = part.slice(eq + 1).trim();
    try {
      raw = decodeURIComponent(raw);
    } catch {
      /* ignore malformed percent encoding */
    }
    if (!raw || raw === 'auto') return null;
    if (isSupportedLanguage(raw)) return raw;
    return resolveLanguageTag(raw);
  }
  return null;
}

export function parseAcceptLanguage(headerValue) {
  if (!headerValue || typeof headerValue !== 'string') return null;
  const entries = headerValue
    .split(',')
    .map((item, idx) => {
      const segments = item.trim().split(';');
      const tag = segments[0]?.trim() || '';
      let q = 1;
      for (let i = 1; i < segments.length; i += 1) {
        const kv = segments[i].trim().split('=');
        if (kv[0]?.trim().toLowerCase() === 'q') {
          const parsed = Number.parseFloat(kv[1]);
          if (Number.isFinite(parsed)) q = Math.max(0, Math.min(1, parsed));
        }
      }
      return { tag, q, idx };
    })
    .filter((entry) => entry.tag && entry.q > 0)
    .sort((a, b) => (b.q !== a.q ? b.q - a.q : a.idx - b.idx));

  for (const entry of entries) {
    const hit = resolveLanguageTag(entry.tag);
    if (hit) return hit;
  }
  return null;
}

export function detectRequestLanguage(req, { fallback = 'en', countryCode = '' } = {}) {
  const headers = req?.headers || {};
  const fromCookie = parseCookieLang(headers.cookie);
  if (fromCookie) return fromCookie;

  const fromAccept = parseAcceptLanguage(headers['accept-language']);
  if (fromAccept) return fromAccept;

  const cc = String(countryCode || '').trim().toUpperCase();
  if (cc === 'CN') return 'zh';
  if (cc === 'TW' || cc === 'HK' || cc === 'MO') return 'zh-TW';

  return isSupportedLanguage(fallback) ? fallback : 'en';
}
