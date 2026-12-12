let skinsLoaded = false
let skinsPromise: Promise<void> | null = null

export function isThemeSkinsCssLoaded(): boolean {
  if (typeof window === 'undefined' || skinsLoaded) return true
  const existing = document.getElementById('wwwss-theme-skins-css') as HTMLLinkElement | null
  if (existing && (existing.dataset.loaded === '1' || Boolean(existing.sheet))) {
    skinsLoaded = true
    return true
  }
  return false
}

export function ensureThemeSkinsCss(): Promise<void> {
  if (typeof window === 'undefined' || skinsLoaded) return Promise.resolve()
  const existing = document.getElementById('wwwss-theme-skins-css') as HTMLLinkElement | null
  if (existing) {
    if (existing.dataset.loaded === '1' || existing.sheet) {
      skinsLoaded = true
      return Promise.resolve()
    }
    if (!skinsPromise) {
      skinsPromise = new Promise<void>((resolve) => {
        const done = () => {
          skinsLoaded = true
          resolve()
        }
        existing.addEventListener('load', done, { once: true })
        existing.addEventListener('error', done, { once: true })
        window.setTimeout(done, 1500)
      })
    }
    return skinsPromise
  }
  if (!skinsPromise) {
    skinsPromise = import('./theme-skins.css')
      .then(() => {
        skinsLoaded = true
      })
      .catch(() => {
        skinsPromise = null
      })
  }
  return skinsPromise
}
