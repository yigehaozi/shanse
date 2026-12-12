import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './tokens.css'
import './components/role-badge.css'
import './styles/layout.css'
import { tryAutoReloadStaleChunk } from './components/ChunkErrorBoundary'
import { isSupportedLanguage, type Language } from './utils/constants'
import App from './App.tsx'

declare global {
  interface Window {
    __WWWSS_LANG__?: Language
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', event => {
    if (tryAutoReloadStaleChunk()) {
      event.preventDefault()
    }
  })

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener(
      'load',
      () => {
        void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
          /* Ignore SW registration errors in restricted contexts */
        })
      },
      { once: true },
    )
  }
}

const rootEl = document.getElementById('root')!
const isPrerendered = rootEl.hasAttribute('data-ssr') && rootEl.childElementCount > 0
const rawSsrLang = rootEl.getAttribute('data-ssr-lang')
const ssrLang: Language | null = isSupportedLanguage(rawSsrLang) ? rawSsrLang : null
const clientLang: Language | null = isSupportedLanguage(window.__WWWSS_LANG__)
  ? window.__WWWSS_LANG__
  : null
const hasDynamicInitial = Boolean(window.__WWWSS_INITIAL__)
const isHomePath = window.location.pathname === '/' || window.location.pathname === ''
const canHydrate =
  isPrerendered &&
  isHomePath &&
  !hasDynamicInitial &&
  ssrLang !== null &&
  clientLang !== null &&
  ssrLang === clientLang

if (canHydrate) {
  hydrateRoot(
    rootEl,
    <StrictMode>
      <App ssrHydrate ssrLang={ssrLang} />
    </StrictMode>,
  )
} else {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
