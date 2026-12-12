import type { Language } from '../utils/languages'
import type { LegalLocaleBundle } from './legalTypes'

const cache = new Map<Language, LegalLocaleBundle>()

/**
 * Lazy-loads only the requested language's complete legal bundle so the main homepage bundle
 * pays zero bytes for the 10-language legal texts.
 */
export async function loadLegalBundle(language: Language): Promise<LegalLocaleBundle> {
  const cached = cache.get(language)
  if (cached) return cached

  let bundle: LegalLocaleBundle
  switch (language) {
    case 'zh':
      bundle = (await import('./locales/zh')).LEGAL_DOCS_ZH
      break
    case 'zh-TW':
      bundle = (await import('./locales/zh-TW')).LEGAL_DOCS_ZH_TW
      break
    case 'ja':
      bundle = (await import('./locales/ja')).LEGAL_DOCS_JA
      break
    case 'ko':
      bundle = (await import('./locales/ko')).LEGAL_DOCS_KO
      break
    case 'ru':
      bundle = (await import('./locales/ru')).LEGAL_DOCS_RU
      break
    case 'fr':
      bundle = (await import('./locales/fr')).LEGAL_DOCS_FR
      break
    case 'de':
      bundle = (await import('./locales/de')).LEGAL_DOCS_DE
      break
    case 'es':
      bundle = (await import('./locales/es')).LEGAL_DOCS_ES
      break
    case 'pt':
      bundle = (await import('./locales/pt')).LEGAL_DOCS_PT
      break
    case 'en':
    default:
      bundle = (await import('./locales/en')).LEGAL_DOCS_EN
      break
  }

  cache.set(language, bundle)
  return bundle
}
