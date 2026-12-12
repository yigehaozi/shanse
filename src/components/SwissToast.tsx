import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getLocaleTag, isSupportedLanguage, resolveLanguage, type Language } from '../utils/languages'
import {
  CloseIcon,
  MedalRibbonIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
  VanityDiamondIcon,
} from './SwissIcons'
import './SwissToast.css'

export type ToastKind = 'success' | 'info' | 'warning' | 'error' | 'reward'

export type ToastRewardIcon = 'coin' | 'medal' | 'level' | 'uid' | 'spark'

export interface ToastRewardPayload {
  /** Action / reason shown under the prominent reward badge */
  message: string
  /** Numeric Shanshi earned (e.g. 4 -> renders "+4 山石") */
  delta?: number
  /** Currency unit or symbol paired with delta */
  unit?: string
  /** Non-numeric hero pill label when delta is omitted (e.g. "LV.2", "UID 520") */
  badge?: string
  /** Optional equal-height secondary chip beside delta/badge (e.g. streak or multiplier) */
  meta?: string
  /** Handcrafted SwissIcons vector emblem on the left (default: 'coin') */
  icon?: ToastRewardIcon
  durationMs?: number
  key?: string
}

export interface ToastItem {
  id: number
  key?: string
  kind: ToastKind
  message: string
  durationMs: number
  reward?: {
    delta?: number
    unit?: string
    badge?: string
    meta?: string
    icon: ToastRewardIcon
  }
}

type Listener = (items: ToastItem[]) => void

let nextId = 1
let queue: ToastItem[] = []
const listeners = new Set<Listener>()
const timers = new Map<number, number>()

function emit() {
  const snapshot = [...queue]
  listeners.forEach(fn => fn(snapshot))
}

export function dismissToast(id: number) {
  const t = timers.get(id)
  if (t) {
    window.clearTimeout(t)
    timers.delete(id)
  }
  queue = queue.filter(item => item.id !== id)
  emit()
}

function push(
  kind: ToastKind,
  message: string,
  durationMs?: number,
  dedupeKey?: string,
  reward?: ToastItem['reward'],
) {
  const text = String(message || '').trim()
  if (!text && !reward?.badge && !(reward?.delta && reward.delta > 0)) return 0
  const defaultMs = kind === 'reward' ? 4200 : kind === 'error' || kind === 'warning' ? 4600 : 3000
  const ms = durationMs ?? defaultMs

  // Replace any active toast sharing the same semantic key or identical message + reward signature
  const rewardSig = reward ? `${reward.icon}:${reward.delta ?? ''}:${reward.unit ?? ''}:${reward.badge ?? ''}:${reward.meta ?? ''}` : ''
  const matchIdx = queue.findIndex(item => {
    if (dedupeKey) return item.key === dedupeKey
    const itemSig = item.reward
      ? `${item.reward.icon}:${item.reward.delta ?? ''}:${item.reward.unit ?? ''}:${item.reward.badge ?? ''}:${item.reward.meta ?? ''}`
      : ''
    return item.kind === kind && item.message === text && itemSig === rewardSig
  })
  if (matchIdx !== -1) {
    const old = queue[matchIdx]
    const oldTimer = timers.get(old.id)
    if (oldTimer) {
      window.clearTimeout(oldTimer)
      timers.delete(old.id)
    }
    queue = queue.filter((_, idx) => idx !== matchIdx)
  }

  const id = nextId++
  queue = [...queue.slice(-3), { id, key: dedupeKey, kind, message: text, durationMs: ms, reward }]
  emit()
  if (typeof window !== 'undefined' && ms > 0) {
    const timer = window.setTimeout(() => dismissToast(id), ms)
    timers.set(id, timer)
  }
  return id
}

export const toast = {
  success: (message: string, durationMs?: number, key?: string) => push('success', message, durationMs, key),
  info: (message: string, durationMs?: number, key?: string) => push('info', message, durationMs, key),
  warning: (message: string, durationMs?: number, key?: string) => push('warning', message, durationMs, key),
  error: (message: string, durationMs?: number, key?: string) => push('error', message, durationMs, key),
  reward: (payload: ToastRewardPayload) =>
    push('reward', payload.message, payload.durationMs, payload.key, {
      delta: payload.delta,
      unit: payload.unit,
      badge: payload.badge,
      meta: payload.meta,
      icon: payload.icon ?? 'coin',
    }),
  dismiss: dismissToast,
}

interface ToastUiCopy {
  regionLabel: string
  closeLabel: string
  tags: Record<Exclude<ToastKind, 'reward'>, string>
}

const TOAST_COPY: Record<Language, ToastUiCopy> = {
  en: {
    regionLabel: 'Notifications',
    closeLabel: 'Close',
    tags: { success: 'OK', info: 'INFO', warning: 'WARN', error: 'ERR' },
  },
  zh: {
    regionLabel: '消息提示',
    closeLabel: '关闭',
    tags: { success: '成功', info: '提示', warning: '警告', error: '错误' },
  },
  'zh-TW': {
    regionLabel: '訊息提示',
    closeLabel: '關閉',
    tags: { success: '成功', info: '提示', warning: '警告', error: '錯誤' },
  },
  ja: {
    regionLabel: '通知',
    closeLabel: '閉じる',
    tags: { success: '完了', info: '案内', warning: '注意', error: 'エラー' },
  },
  ko: {
    regionLabel: '알림',
    closeLabel: '닫기',
    tags: { success: '성공', info: '안내', warning: '주의', error: '오류' },
  },
  ru: {
    regionLabel: 'Уведомления',
    closeLabel: 'Закрыть',
    tags: { success: 'ГОТОВО', info: 'ИНФО', warning: 'ВНИМ.', error: 'ОШИБКА' },
  },
  fr: {
    regionLabel: 'Notifications',
    closeLabel: 'Fermer',
    tags: { success: 'OK', info: 'INFO', warning: 'ALERTE', error: 'ERREUR' },
  },
  de: {
    regionLabel: 'Benachrichtigungen',
    closeLabel: 'Schließen',
    tags: { success: 'OK', info: 'INFO', warning: 'WARNUNG', error: 'FEHLER' },
  },
  es: {
    regionLabel: 'Notificaciones',
    closeLabel: 'Cerrar',
    tags: { success: 'LISTO', info: 'INFO', warning: 'AVISO', error: 'ERROR' },
  },
  pt: {
    regionLabel: 'Notificações',
    closeLabel: 'Fechar',
    tags: { success: 'OK', info: 'INFO', warning: 'AVISO', error: 'ERRO' },
  },
}

function readDocumentLanguage(): Language {
  if (typeof document === 'undefined') return 'en'
  const raw = document.documentElement.dataset.lang || document.documentElement.lang
  if (isSupportedLanguage(raw)) return raw
  return resolveLanguage(raw) ?? 'en'
}

function renderRewardIcon(icon: ToastRewardIcon) {
  switch (icon) {
    case 'medal':
      return <MedalRibbonIcon size={22} strokeWidth={1.65} />
    case 'uid':
      return <VanityDiamondIcon size={21} strokeWidth={1.65} />
    case 'level':
    case 'spark':
      return <SparkHighlightIcon size={22} strokeWidth={1.65} />
    case 'coin':
    default:
      return <ShanshiCoinIcon size={23} strokeWidth={1.65} />
  }
}

export interface SwissToasterProps {
  language?: Language
}

/**
 * Renders in the browser Top Layer via `popover="manual"` so toasts ALWAYS paint
 * above open `<dialog showModal()>` backdrops (ShareDialog, AdminModal, SearchModal).
 */
export function SwissToaster({ language }: SwissToasterProps = {}) {
  const [items, setItems] = useState<ToastItem[]>(queue)
  const [docLang, setDocLang] = useState<Language>(() => language ?? readDocumentLanguage())
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    listeners.add(setItems)
    return () => {
      listeners.delete(setItems)
    }
  }, [])

  useEffect(() => {
    if (language || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
    setDocLang(readDocumentLanguage())
    const observer = new MutationObserver(() => {
      setDocLang(readDocumentLanguage())
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-lang', 'lang'],
    })
    return () => observer.disconnect()
  }, [language])

  const activeLang: Language = language ?? docLang
  const copy = TOAST_COPY[activeLang] ?? TOAST_COPY.en
  const localeTag = getLocaleTag(activeLang)

  const latestId = items.length ? items[items.length - 1].id : 0

  useLayoutEffect(() => {
    const el = hostRef.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null
    if (!el || typeof el.showPopover !== 'function') return
    if (items.length > 0) {
      // Re-showing manual popover guarantees it sits ABOVE any <dialog showModal()> opened beforehand
      try {
        el.hidePopover?.()
      } catch {
        /* not open yet */
      }
      try {
        el.showPopover()
      } catch {
        /* ignore fallback */
      }
    } else {
      try {
        el.hidePopover?.()
      } catch {
        /* already hidden */
      }
    }
  }, [items.length, latestId])

  return (
    <div
      ref={hostRef}
      popover="manual"
      className={`sw-toaster${items.length ? ' is-active' : ''}`}
      role="region"
      aria-label={copy.regionLabel}
      aria-live="polite"
    >
      {items.map(item => {
        if (item.kind === 'reward' && item.reward) {
          const { delta, unit, badge, meta, icon } = item.reward
          const heroText =
            typeof delta === 'number' && delta > 0
              ? `+${delta.toLocaleString(localeTag)}${unit ? ` ${unit}` : ''}`
              : badge || ''
          return (
            <div key={item.id} className="sw-toast sw-toast-reward" role="status">
              <span className="sw-toast-emblem" aria-hidden="true">
                {renderRewardIcon(icon)}
              </span>
              <div className="sw-toast-reward-body">
                {(heroText || meta) && (
                  <div className="sw-toast-reward-head">
                    {heroText && <span className="sw-toast-delta">{heroText}</span>}
                    {meta && <span className="sw-toast-meta-chip">{meta}</span>}
                  </div>
                )}
                {item.message && <span className="sw-toast-reward-sub">{item.message}</span>}
              </div>
              <button
                type="button"
                className="sw-toast-close"
                aria-label={copy.closeLabel}
                onClick={() => dismissToast(item.id)}
              >
                <CloseIcon size={12} />
              </button>
              <span
                className="sw-toast-life"
                style={{ animationDuration: `${item.durationMs}ms` }}
                aria-hidden="true"
              />
            </div>
          )
        }
        return (
          <div
            key={item.id}
            className={`sw-toast sw-toast-${item.kind}`}
            role={item.kind === 'error' ? 'alert' : 'status'}
          >
            <span className="sw-toast-tag">{copy.tags[item.kind as Exclude<ToastKind, 'reward'>]}</span>
            <span className="sw-toast-msg">{item.message}</span>
            <button
              type="button"
              className="sw-toast-close"
              aria-label={copy.closeLabel}
              onClick={() => dismissToast(item.id)}
            >
              <CloseIcon size={12} />
            </button>
            <span
              className="sw-toast-life"
              style={{ animationDuration: `${item.durationMs}ms` }}
              aria-hidden="true"
            />
          </div>
        )
      })}
    </div>
  )
}
