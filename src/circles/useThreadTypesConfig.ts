import { useEffect, useState } from 'react'
import { readInitialState } from '../blog/api'
import type { Language } from '../utils/languages'
import {
  DEFAULT_THREAD_TYPES_CONFIG,
  fetchThreadTypesConfig,
  type ResourcePricingTone,
  type ThreadTypesConfig,
} from './circlesApi'
import { getThreadWidgetsI18n } from './threadWidgetsI18n'

let cachedConfig: ThreadTypesConfig | null = null
let lastFetchedAt = 0
let inflight: Promise<ThreadTypesConfig> | null = null
const listeners = new Set<(cfg: ThreadTypesConfig) => void>()

function getSeedConfig(): ThreadTypesConfig {
  if (cachedConfig) return cachedConfig
  const fromSsr = readInitialState()?.bootstrap?.settings?.circles?.threadTypes
  if (fromSsr && Array.isArray(fromSsr.enabledKinds)) {
    cachedConfig = fromSsr
    return fromSsr
  }
  return DEFAULT_THREAD_TYPES_CONFIG
}

function broadcast(next: ThreadTypesConfig) {
  cachedConfig = next
  lastFetchedAt = Date.now()
  for (const fn of listeners) fn(next)
}

export function primeThreadTypesConfig(cfg: ThreadTypesConfig | undefined | null) {
  if (cfg && Array.isArray(cfg.enabledKinds)) {
    broadcast(cfg)
  }
}

export function useThreadTypesConfig({ forceRefresh = false }: { forceRefresh?: boolean } = {}) {
  const [config, setConfig] = useState<ThreadTypesConfig>(() => getSeedConfig())

  useEffect(() => {
    listeners.add(setConfig)
    const stale = forceRefresh || !cachedConfig || Date.now() - lastFetchedAt > 15_000
    if (stale) {
      if (!inflight) {
        inflight = fetchThreadTypesConfig()
          .then((res) => {
            if (res.threadTypes) broadcast(res.threadTypes)
            return res.threadTypes || getSeedConfig()
          })
          .catch(() => getSeedConfig())
          .finally(() => {
            inflight = null
          })
      }
      void inflight.then((next) => setConfig(next))
    }
    return () => {
      listeners.delete(setConfig)
    }
  }, [forceRefresh])

  return config
}

const DEFAULT_CAT_MAP = new Map(DEFAULT_THREAD_TYPES_CONFIG.resource.categories.map((c) => [c.key, c]))
const DEFAULT_PRICING_MAP = new Map(DEFAULT_THREAD_TYPES_CONFIG.resource.pricings.map((p) => [p.key, p]))
const DEFAULT_MODE_MAP = new Map(DEFAULT_THREAD_TYPES_CONFIG.event.modes.map((m) => [m.key, m]))

function isChineseLang(language: Language): boolean {
  return language === 'zh' || language === 'zh-TW'
}

export function resolveResourceCategoryLabel(
  key: string,
  cfg: ThreadTypesConfig,
  language: Language,
): string {
  const w = getThreadWidgetsI18n(language).resource.categories
  const found = cfg.resource.categories.find((c) => c.key === key)
  if (found) {
    const def = DEFAULT_CAT_MAP.get(key)
    const isUnmodifiedDefault = def && found.labelZh === def.labelZh && found.labelEn === def.labelEn
    if (isUnmodifiedDefault && w[key]) return w[key]
    return isChineseLang(language) ? found.labelZh : found.labelEn || found.labelZh
  }
  return w[key] || key
}

export function toneToBadgeClass(tone: ResourcePricingTone | undefined): string {
  if (tone === 'ok') return 'is-ok'
  if (tone === 'accent') return 'is-accent'
  if (tone === 'warn') return 'is-warn'
  return ''
}

export function resolveResourcePricingMeta(
  key: string,
  cfg: ThreadTypesConfig,
  language: Language,
): { label: string; toneClass: string } {
  const w = getThreadWidgetsI18n(language).resource.pricings
  const found = cfg.resource.pricings.find((p) => p.key === key)
  if (found) {
    const def = DEFAULT_PRICING_MAP.get(key)
    const isUnmodifiedDefault = def && found.labelZh === def.labelZh && found.labelEn === def.labelEn
    const label = isUnmodifiedDefault && w[key]
      ? w[key]
      : isChineseLang(language)
        ? found.labelZh
        : found.labelEn || found.labelZh
    return { label, toneClass: toneToBadgeClass(found.tone) }
  }
  const fallbackTone: ResourcePricingTone =
    key === 'opensource' || key === 'free' ? 'ok' : key === 'limited_free' ? 'accent' : 'neutral'
  return { label: w[key] || key, toneClass: toneToBadgeClass(fallbackTone) }
}

export function resolveEventModeLabel(
  key: string,
  cfg: ThreadTypesConfig,
  language: Language,
): string {
  const w = getThreadWidgetsI18n(language).event.modes
  const found = cfg.event.modes.find((m) => m.key === key)
  if (found) {
    const def = DEFAULT_MODE_MAP.get(key)
    const isUnmodifiedDefault = def && found.labelZh === def.labelZh && found.labelEn === def.labelEn
    if (isUnmodifiedDefault && w[key]) return w[key]
    return isChineseLang(language) ? found.labelZh : found.labelEn || found.labelZh
  }
  return w[key] || key
}
