import { useState, useEffect, useLayoutEffect, useCallback } from 'react'
import {
  TRANSLATIONS,
  detectBrowserLanguage,
  getLocaleTag,
  isSupportedLanguage,
  resolveLanguage,
  type Language,
  type LanguagePreference,
} from '../utils/constants'

const STORAGE_KEY = 'wwwss-lang'
const COOKIE_KEY = 'wwwss_lang'
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

function syncLangCookie(pref: LanguagePreference) {
  if (typeof document === 'undefined') return
  try {
    const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : ''
    if (pref === 'auto') {
      document.cookie = `${COOKIE_KEY}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
    } else {
      document.cookie = `${COOKIE_KEY}=${encodeURIComponent(pref)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
    }
  } catch {
    /* ignore cookie failures in restricted contexts */
  }
}

function readSavedPreference(): LanguagePreference {
  if (typeof window === 'undefined') return 'auto'
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved || saved === 'auto') return 'auto'
    if (isSupportedLanguage(saved)) return saved
    return resolveLanguage(saved) ?? 'auto'
  } catch {
    return 'auto'
  }
}

function ensureHarmonyFontsLoaded(lang: Language) {
  if (typeof document === 'undefined') return
  if (lang !== 'zh' && lang !== 'en') return
  const head = document.head
  if (!head) return
  const sheets: Array<[string, string]> = [
    ['wwwss-font-sans', '/fonts/harmonyos/sans.css'],
    ['wwwss-font-sc', '/fonts/harmonyos/sc.css'],
  ]
  for (const [id, href] of sheets) {
    if (document.getElementById(id)) continue
    const link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = href
    head.appendChild(link)
  }
}

export function useLanguage(ssrHydrate = false, ssrLang: Language = 'en') {
  const [preference, setPreference] = useState<LanguagePreference>(() =>
    ssrHydrate || typeof window === 'undefined' ? 'auto' : readSavedPreference(),
  )
  const [detectedLanguage, setDetectedLanguage] = useState<Language>(() =>
    ssrHydrate || typeof window === 'undefined' ? ssrLang : detectBrowserLanguage(),
  )

  useIsomorphicLayoutEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-foul-guard')
    }
    if (!ssrHydrate) return
    const savedPref = readSavedPreference()
    setPreference(savedPref)
    setDetectedLanguage(detectBrowserLanguage())
    syncLangCookie(savedPref)
  }, [ssrHydrate])

  useEffect(() => {
    if (typeof window === 'undefined') return

    syncLangCookie(preference)

    const handleLanguageChange = () => {
      setDetectedLanguage(detectBrowserLanguage())
    }
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        const nextPref = readSavedPreference()
        setPreference(nextPref)
        syncLangCookie(nextPref)
      }
    }

    window.addEventListener('languagechange', handleLanguageChange)
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener('languagechange', handleLanguageChange)
      window.removeEventListener('storage', handleStorage)
    }
  }, [preference])

  const language: Language = preference === 'auto' ? detectedLanguage : preference
  const isAuto = preference === 'auto'

  useEffect(() => {
    document.documentElement.lang = getLocaleTag(language)
    document.documentElement.dataset.lang = language
    ensureHarmonyFontsLoaded(language)
    const desc = document.querySelector('meta[name="description"]')
    if (desc) desc.setAttribute('content', TRANSLATIONS[language].description)
  }, [language])

  const setLanguage = useCallback((next: LanguagePreference): Language => {
    if (next === 'auto') {
      try {
        localStorage.removeItem(STORAGE_KEY)
      } catch {
        /* ignore storage failures */
      }
      syncLangCookie('auto')
      const detected = detectBrowserLanguage()
      setDetectedLanguage(detected)
      setPreference('auto')
      return detected
    }

    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* ignore storage failures */
    }
    syncLangCookie(next)
    setPreference(next)
    return next
  }, [])

  return { language, preference, isAuto, detectedLanguage, setLanguage }
}
