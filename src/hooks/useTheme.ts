import { useState, useEffect, useLayoutEffect, useCallback, useRef, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { ensureThemeSkinsCss, isThemeSkinsCssLoaded } from '../styles/loadThemeSkins'

export type ThemeMode = 'auto' | 'dark' | 'light'
export type ResolvedTheme = 'dark' | 'light'
export type ThemeSkin = 'swiss' | 'minimal' | 'paper'

export const THEME_SKINS: readonly ThemeSkin[] = ['swiss', 'minimal', 'paper']

export interface ThemeTransitionOrigin {
  x: number
  y: number
}

const MODE_STORAGE_KEY = 'wwwss-theme'
const SKIN_STORAGE_KEY = 'wwwss-skin'
const DEFAULT_SKIN_STORAGE_KEY = 'wwwss-default-skin'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

export const THEME_META_BG: Record<ThemeSkin, Record<ResolvedTheme, string>> = {
  swiss: { dark: '#101010', light: '#FCFCFA' },
  minimal: { dark: '#0F1115', light: '#F8F9FB' },
  paper: { dark: '#171411', light: '#F6F1E7' },
}

/** Legacy compatibility map (Swiss default) */
export const THEME_BG_COLOR: Record<ResolvedTheme, string> = THEME_META_BG.swiss

export function normalizeThemeSkin(raw: unknown, fallback: ThemeSkin = 'swiss'): ThemeSkin {
  if (raw === 'swiss' || raw === 'minimal' || raw === 'paper') return raw
  return fallback
}

function readSavedMode(): ThemeMode {
  if (typeof window === 'undefined') return 'auto'
  try {
    const saved = localStorage.getItem(MODE_STORAGE_KEY)
    if (saved === 'auto' || saved === 'dark' || saved === 'light') return saved
  } catch {
    /* fallback to auto */
  }
  return 'auto'
}

function readMetaDefaultSkin(): ThemeSkin | null {
  if (typeof document === 'undefined') return null
  const meta = document.querySelector('meta[name="wwwss-default-skin"]')
  const val = meta?.getAttribute('content')
  return val === 'swiss' || val === 'minimal' || val === 'paper' ? val : null
}

function readSavedUserSkin(): ThemeSkin | null {
  if (typeof window === 'undefined') return null
  try {
    const saved = localStorage.getItem(SKIN_STORAGE_KEY)
    if (saved === 'swiss' || saved === 'minimal' || saved === 'paper') return saved
  } catch {
    /* ignore */
  }
  return null
}

function readDefaultSkin(): ThemeSkin {
  const fromMeta = readMetaDefaultSkin()
  if (fromMeta) return fromMeta
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(DEFAULT_SKIN_STORAGE_KEY)
      if (cached === 'swiss' || cached === 'minimal' || cached === 'paper') return cached
    } catch {
      /* ignore */
    }
  }
  return 'swiss'
}

function resolveEffectiveSkin(): ThemeSkin {
  return readSavedUserSkin() ?? readDefaultSkin()
}

function readSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function applyAppearanceToDom(resolved: ResolvedTheme, skin: ThemeSkin) {
  if (typeof document === 'undefined') return
  if (skin !== 'swiss') {
    void ensureThemeSkinsCss()
  }
  document.documentElement.dataset.theme = resolved
  document.documentElement.dataset.skin = skin
  const color = (THEME_META_BG[skin] ?? THEME_META_BG.swiss)[resolved]
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
    meta.setAttribute('content', color)
  })
}

/* ── Lightweight module-level pub/sub store so Navbar, AccountPage, AdminApp stay in lockstep ── */

interface ThemeStoreSnapshot {
  mode: ThemeMode
  systemTheme: ResolvedTheme
  skin: ThemeSkin
  hasExplicitSkin: boolean
}

let storeInitialized = false
let storeSnapshot: ThemeStoreSnapshot = {
  mode: 'auto',
  systemTheme: 'dark',
  skin: 'swiss',
  hasExplicitSkin: false,
}

const listeners = new Set<() => void>()

function emitStore() {
  for (const fn of listeners) fn()
}

function ensureClientStore() {
  if (storeInitialized || typeof window === 'undefined') return
  storeInitialized = true
  const savedUserSkin = readSavedUserSkin()
  storeSnapshot = {
    mode: readSavedMode(),
    systemTheme: readSystemTheme(),
    skin: savedUserSkin ?? readDefaultSkin(),
    hasExplicitSkin: savedUserSkin !== null,
  }
  if (storeSnapshot.skin !== 'swiss') {
    void ensureThemeSkinsCss()
  }

  const mq = window.matchMedia('(prefers-color-scheme: light)')
  const onSystemChange = (e: MediaQueryListEvent) => {
    const nextSys: ResolvedTheme = e.matches ? 'light' : 'dark'
    if (nextSys === storeSnapshot.systemTheme) return
    storeSnapshot = { ...storeSnapshot, systemTheme: nextSys }
    const resolved: ResolvedTheme = storeSnapshot.mode === 'auto' ? nextSys : storeSnapshot.mode
    applyAppearanceToDom(resolved, storeSnapshot.skin)
    emitStore()
  }
  mq.addEventListener('change', onSystemChange)

  const onStorage = (e: StorageEvent) => {
    if (
      e.key !== MODE_STORAGE_KEY &&
      e.key !== SKIN_STORAGE_KEY &&
      e.key !== DEFAULT_SKIN_STORAGE_KEY
    ) {
      return
    }
    const nextMode = readSavedMode()
    const userSkin = readSavedUserSkin()
    const nextSkin = userSkin ?? readDefaultSkin()
    const nextHasExplicit = userSkin !== null
    if (
      nextMode === storeSnapshot.mode &&
      nextSkin === storeSnapshot.skin &&
      nextHasExplicit === storeSnapshot.hasExplicitSkin
    ) {
      return
    }
    storeSnapshot = {
      ...storeSnapshot,
      mode: nextMode,
      skin: nextSkin,
      hasExplicitSkin: nextHasExplicit,
    }
    const resolved: ResolvedTheme = nextMode === 'auto' ? storeSnapshot.systemTheme : nextMode
    applyAppearanceToDom(resolved, nextSkin)
    emitStore()
  }
  window.addEventListener('storage', onStorage)
}

function runWithViewTransition(
  shouldAnimate: boolean,
  origin: ThemeTransitionOrigin | undefined,
  commit: () => void,
) {
  if (typeof document === 'undefined' || !shouldAnimate) {
    commit()
    return
  }
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void> }
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!doc.startViewTransition || reduced) {
    commit()
    return
  }

  const x = origin?.x ?? window.innerWidth - 36
  const y = origin?.y ?? 28
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  )

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        commit()
      })
    })
    void transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxRadius}px at ${x}px ${y}px)`],
          },
          {
            duration: 500,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        )
      })
      .catch(() => {
        /* keep updated state */
      })
  } catch {
    commit()
  }
}

export function syncSiteDefaultSkin(serverDefaultSkin: unknown) {
  if (typeof window === 'undefined') return
  ensureClientStore()
  const normalized = normalizeThemeSkin(serverDefaultSkin, 'swiss')
  try {
    localStorage.setItem(DEFAULT_SKIN_STORAGE_KEY, normalized)
  } catch {
    /* ignore */
  }
  if (!storeSnapshot.hasExplicitSkin && storeSnapshot.skin !== normalized) {
    storeSnapshot = { ...storeSnapshot, skin: normalized }
    const resolved: ResolvedTheme =
      storeSnapshot.mode === 'auto' ? storeSnapshot.systemTheme : storeSnapshot.mode
    applyAppearanceToDom(resolved, normalized)
    emitStore()
  }
}

export function setThemeModeGlobal(nextMode: ThemeMode, origin?: ThemeTransitionOrigin) {
  if (typeof window === 'undefined') return
  ensureClientStore()
  const prevResolved: ResolvedTheme =
    storeSnapshot.mode === 'auto' ? storeSnapshot.systemTheme : storeSnapshot.mode
  const nextResolved: ResolvedTheme = nextMode === 'auto' ? storeSnapshot.systemTheme : nextMode

  try {
    localStorage.setItem(MODE_STORAGE_KEY, nextMode)
  } catch {
    /* ignore */
  }

  runWithViewTransition(prevResolved !== nextResolved, origin, () => {
    storeSnapshot = { ...storeSnapshot, mode: nextMode }
    applyAppearanceToDom(nextResolved, storeSnapshot.skin)
    emitStore()
  })
}

export function setThemeSkinGlobal(nextSkin: ThemeSkin, origin?: ThemeTransitionOrigin) {
  if (typeof window === 'undefined') return
  ensureClientStore()
  const normalized = normalizeThemeSkin(nextSkin, 'swiss')
  const prevSkin = storeSnapshot.skin

  try {
    localStorage.setItem(SKIN_STORAGE_KEY, normalized)
  } catch {
    /* ignore */
  }

  const commitSkin = () => {
    const resolved: ResolvedTheme =
      storeSnapshot.mode === 'auto' ? storeSnapshot.systemTheme : storeSnapshot.mode
    runWithViewTransition(prevSkin !== normalized, origin, () => {
      storeSnapshot = { ...storeSnapshot, skin: normalized, hasExplicitSkin: true }
      applyAppearanceToDom(resolved, normalized)
      emitStore()
    })
  }

  if (normalized !== 'swiss' && !isThemeSkinsCssLoaded()) {
    void ensureThemeSkinsCss().then(commitSkin)
    return
  }
  commitSkin()
}

export function cycleThemeModeGlobal(origin?: ThemeTransitionOrigin) {
  if (typeof window === 'undefined') return
  ensureClientStore()
  const prevMode = storeSnapshot.mode
  const nextMode: ThemeMode = prevMode === 'auto' ? 'light' : prevMode === 'light' ? 'dark' : 'auto'
  setThemeModeGlobal(nextMode, origin)
}

export function useTheme(ssrHydrate = false) {
  const [snap, setSnap] = useState<ThemeStoreSnapshot>(() => {
    if (ssrHydrate || typeof window === 'undefined') {
      return {
        mode: 'auto',
        systemTheme: 'dark',
        skin: 'swiss',
        hasExplicitSkin: false,
      }
    }
    ensureClientStore()
    return storeSnapshot
  })

  const readyRef = useRef(!ssrHydrate)

  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined') return
    ensureClientStore()
    readyRef.current = true
    setSnap(prev =>
      prev.mode === storeSnapshot.mode &&
      prev.systemTheme === storeSnapshot.systemTheme &&
      prev.skin === storeSnapshot.skin &&
      prev.hasExplicitSkin === storeSnapshot.hasExplicitSkin
        ? prev
        : storeSnapshot,
    )
    const resolved: ResolvedTheme =
      storeSnapshot.mode === 'auto' ? storeSnapshot.systemTheme : storeSnapshot.mode
    applyAppearanceToDom(resolved, storeSnapshot.skin)
  }, [ssrHydrate])

  useEffect(() => {
    if (typeof window === 'undefined') return
    ensureClientStore()
    const listener = () => {
      setSnap(storeSnapshot)
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  const resolved: ResolvedTheme = snap.mode === 'auto' ? snap.systemTheme : snap.mode

  useEffect(() => {
    if (!readyRef.current) return
    applyAppearanceToDom(resolved, snap.skin)
  }, [resolved, snap.skin])

  const setMode = useCallback((m: ThemeMode, origin?: ThemeTransitionOrigin) => {
    setThemeModeGlobal(m, origin)
  }, [])

  const setSkin = useCallback((s: ThemeSkin, origin?: ThemeTransitionOrigin) => {
    setThemeSkinGlobal(s, origin)
  }, [])

  const cycleTheme = useCallback((origin?: ThemeTransitionOrigin) => {
    cycleThemeModeGlobal(origin)
  }, [])

  return {
    mode: snap.mode,
    resolved,
    skin: snap.skin,
    hasExplicitSkin: snap.hasExplicitSkin,
    setMode,
    setSkin,
    cycleTheme,
    syncSiteDefaultSkin,
  }
}

function subscribeThemeStore(listener: () => void) {
  if (typeof window === 'undefined') return () => {}
  ensureClientStore()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSkinSnapshot(): ThemeSkin {
  if (typeof window === 'undefined') return 'swiss'
  ensureClientStore()
  return storeSnapshot.skin
}

function getResolvedThemeSnapshot(): ResolvedTheme {
  if (typeof window === 'undefined') return 'dark'
  ensureClientStore()
  return storeSnapshot.mode === 'auto' ? storeSnapshot.systemTheme : storeSnapshot.mode
}

/** Zero-side-effect read-only hook for lightweight components (e.g. geometric avatars) */
export function useThemeSkin(): ThemeSkin {
  return useSyncExternalStore(subscribeThemeStore, getSkinSnapshot, () => 'swiss')
}

/** Zero-side-effect read-only hook returning the active resolved polarity ('light' | 'dark') */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribeThemeStore, getResolvedThemeSnapshot, () => 'dark')
}

export { resolveEffectiveSkin }
