export const LANGUAGE_CODES = [
  'en',
  'zh',
  'zh-TW',
  'ja',
  'ko',
  'ru',
  'fr',
  'de',
  'es',
  'pt',
] as const

export type Language = (typeof LANGUAGE_CODES)[number]
export type LanguagePreference = Language | 'auto'

export interface LanguageMeta {
  readonly code: Language
  /** Compact mono code shown in topbar button and menu index column */
  readonly shortLabel: string
  /** Endonym displayed in its own script so every visitor recognizes their language immediately */
  readonly nativeName: string
  /** Canonical BCP-47 tag for <html lang>, Intl.DisplayNames, and number formatting */
  readonly bcp47: string
}

export const LANGUAGE_LIST: readonly LanguageMeta[] = [
  { code: 'en', shortLabel: 'EN', nativeName: 'English', bcp47: 'en' },
  { code: 'zh', shortLabel: 'ZH', nativeName: '简体中文', bcp47: 'zh-CN' },
  { code: 'zh-TW', shortLabel: 'ZH-TW', nativeName: '繁體中文', bcp47: 'zh-TW' },
  { code: 'ja', shortLabel: 'JA', nativeName: '日本語', bcp47: 'ja' },
  { code: 'ko', shortLabel: 'KO', nativeName: '한국어', bcp47: 'ko' },
  { code: 'ru', shortLabel: 'RU', nativeName: 'Русский', bcp47: 'ru' },
  { code: 'fr', shortLabel: 'FR', nativeName: 'Français', bcp47: 'fr' },
  { code: 'de', shortLabel: 'DE', nativeName: 'Deutsch', bcp47: 'de' },
  { code: 'es', shortLabel: 'ES', nativeName: 'Español', bcp47: 'es' },
  { code: 'pt', shortLabel: 'PT', nativeName: 'Português', bcp47: 'pt' },
] as const

export const LANGUAGE_META: Record<Language, LanguageMeta> = LANGUAGE_LIST.reduce(
  (acc, item) => {
    acc[item.code] = item
    return acc
  },
  {} as Record<Language, LanguageMeta>,
)

export function isSupportedLanguage(value: string | null | undefined): value is Language {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LANGUAGE_META, value)
}

export function getLocaleTag(language: Language): string {
  return LANGUAGE_META[language].bcp47
}

/**
 * Resolve localized display brand name for 山色 (Shanse · Shanse).
 * - If admin customized `siteTitle` to a non-default name, preserve it verbatim.
 * - For the default brand ('山色' / legacy 'Shanse' / empty): return '山色' in zh/zh-TW/ja, and 'Shanse' in other locales.
 */
export function getBrandDisplayName(rawSiteTitle: string | null | undefined, language: Language): string {
  const clean = (rawSiteTitle || '').trim()
  const isDefaultBrand = !clean || clean === '山色' || clean.toLowerCase() === 'Shanse' || clean.toLowerCase() === 'shanse'
  if (!isDefaultBrand) return clean
  return language === 'zh' || language === 'zh-TW' || language === 'ja' ? '山色' : 'Shanse'
}

/**
 * Resolve an arbitrary BCP-47 language tag (e.g. "ru-RU", "ko-KR", "ja", "zh-HK", "zh-Hant-TW")
 * to one of our supported Language codes, or null if unsupported.
 */
export function resolveLanguage(tag: string | null | undefined): Language | null {
  if (!tag || typeof tag !== 'string') return null
  const normalized = tag.trim().toLowerCase().replace(/_/g, '-')
  if (!normalized) return null

  const parts = normalized.split('-')
  const primary = parts[0]

  if (primary === 'zh') {
    const hasTraditional = parts.some(
      p => p === 'hant' || p === 'tw' || p === 'hk' || p === 'mo',
    )
    return hasTraditional ? 'zh-TW' : 'zh'
  }

  switch (primary) {
    case 'en':
      return 'en'
    case 'ja':
      return 'ja'
    case 'ko':
      return 'ko'
    case 'ru':
      return 'ru'
    case 'fr':
      return 'fr'
    case 'de':
      return 'de'
    case 'es':
      return 'es'
    case 'pt':
      return 'pt'
    default:
      return null
  }
}

/**
 * Automatically detect the best supported language from the browser's preferred language list.
 * Checks navigator.languages in priority order before falling back to navigator.language and 'en'.
 */
export function detectBrowserLanguage(): Language {
  if (typeof navigator === 'undefined') return 'en'

  const candidates: string[] = []
  if (Array.isArray(navigator.languages)) {
    for (const item of navigator.languages) {
      if (typeof item === 'string' && item) candidates.push(item)
    }
  }
  if (typeof navigator.language === 'string' && navigator.language) {
    candidates.push(navigator.language)
  }
  const legacyLang = (navigator as unknown as { userLanguage?: string }).userLanguage
  if (typeof legacyLang === 'string' && legacyLang) {
    candidates.push(legacyLang)
  }

  for (const candidate of candidates) {
    const matched = resolveLanguage(candidate)
    if (matched) return matched
  }
  return 'en'
}
