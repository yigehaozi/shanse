import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { CheckIcon, NavShieldIcon, RefreshIcon } from './SwissIcons'
import { toast } from './SwissToast'
import {
  PowApiError,
  redeemPowSolutions,
  requestPowChallenge,
  solvePowChallenge,
  type PowScope,
} from './powSolver'
import { getPowUiCopy, translatePowError } from './powUiI18n'
import type { Language } from '../utils/languages'
import './pow-captcha.css'

export type PowWidgetState = 'idle' | 'solving' | 'verified' | 'expired' | 'error'

export interface SwissPowCaptchaHandle {
  reset: () => void
  verify: () => Promise<string | null>
}

export interface SwissPowCaptchaProps {
  scope: PowScope
  lang: Language
  disabled?: boolean
  compact?: boolean
  highlighted?: boolean
  onTokenChange: (token: string | null) => void
  className?: string
}

/**
 * Shanse · Self-Hosted Privacy-First Human Verification Widget
 * Zero third-party scripts, zero cookies, zero tracking. Solves SHA-256 puzzles
 * quietly in a background Web Worker pool and exchanges them for a single-use token.
 */
export const SwissPowCaptcha = forwardRef<SwissPowCaptchaHandle, SwissPowCaptchaProps>(
  function SwissPowCaptcha(
    { scope, lang, disabled = false, compact = false, highlighted = false, onTokenChange, className },
    ref,
  ) {
    const copy = getPowUiCopy(lang)
    const [state, setState] = useState<PowWidgetState>('idle')
    const [progress, setProgress] = useState(0)

    const abortRef = useRef<AbortController | null>(null)
    const expireTimerRef = useRef<number | null>(null)
    const onTokenChangeRef = useRef(onTokenChange)
    onTokenChangeRef.current = onTokenChange
    const solvingRef = useRef(false)

    const clearPending = useCallback(() => {
      if (abortRef.current) {
        abortRef.current.abort()
        abortRef.current = null
      }
      if (expireTimerRef.current !== null) {
        window.clearTimeout(expireTimerRef.current)
        expireTimerRef.current = null
      }
      solvingRef.current = false
    }, [])

    const reset = useCallback(() => {
      clearPending()
      setState('idle')
      setProgress(0)
      onTokenChangeRef.current(null)
    }, [clearPending])

    useEffect(() => {
      return () => {
        clearPending()
      }
    }, [clearPending])

    // Reset if scope switches dynamically (e.g., Login ↔ Register ↔ Forgot Password)
    const prevScopeRef = useRef(scope)
    useEffect(() => {
      if (prevScopeRef.current !== scope) {
        prevScopeRef.current = scope
        reset()
      }
    }, [scope, reset])

    const verify = useCallback(async (): Promise<string | null> => {
      if (disabled || solvingRef.current) return null
      clearPending()
      solvingRef.current = true
      const ctrl = new AbortController()
      abortRef.current = ctrl

      setState('solving')
      setProgress(4)
      onTokenChangeRef.current(null)

      try {
        const res = await requestPowChallenge(scope, ctrl.signal)
        if (ctrl.signal.aborted) return null

        if (!res.required || !res.challenge) {
          solvingRef.current = false
          setProgress(100)
          setState('verified')
          // Server says verification is not currently required for this scope
          onTokenChangeRef.current('')
          return ''
        }

        const challenge = res.challenge
        const solutions = await solvePowChallenge(challenge, {
          signal: ctrl.signal,
          onProgress: (solved, total) => {
            if (!ctrl.signal.aborted && total > 0) {
              // Map 0..total into 8%..92% so request & redeem phases feel continuous
              const pct = Math.min(92, Math.max(8, Math.round(8 + (solved / total) * 84)))
              setProgress(pct)
            }
          },
        })
        if (ctrl.signal.aborted) return null

        setProgress(96)
        const redeemed = await redeemPowSolutions(challenge, solutions, ctrl.signal)
        if (ctrl.signal.aborted) return null

        solvingRef.current = false
        setProgress(100)
        setState('verified')
        onTokenChangeRef.current(redeemed.token)

        // Expire widget 15s before server TTL so user sees clear retry cue
        const ttlMs = Math.max(15_000, redeemed.expiresAt - Date.now() - 15_000)
        expireTimerRef.current = window.setTimeout(() => {
          expireTimerRef.current = null
          setState('expired')
          setProgress(0)
          onTokenChangeRef.current(null)
        }, ttlMs)

        return redeemed.token
      } catch (err) {
        solvingRef.current = false
        if ((err as { name?: string })?.name === 'AbortError' || ctrl.signal.aborted) {
          return null
        }
        setProgress(0)
        onTokenChangeRef.current(null)

        if (err instanceof PowApiError) {
          if (err.code === 'pow_expired') {
            setState('expired')
            toast.warning(translatePowError(lang, err.code), undefined, 'pow-err')
          } else {
            setState('error')
            toast.error(translatePowError(lang, err.code), undefined, 'pow-err')
          }
        } else {
          setState('error')
          toast.error(copy.toastNetwork, undefined, 'pow-err')
        }
        return null
      }
    }, [clearPending, copy.toastNetwork, disabled, lang, scope])

    useImperativeHandle(ref, () => ({ reset, verify }), [reset, verify])

    const handleTriggerClick = () => {
      if (disabled || state === 'solving') return
      if (state === 'verified') return
      void verify()
    }

    const handleReverifyClick = (e: React.MouseEvent) => {
      e.stopPropagation()
      if (disabled || state === 'solving') return
      void verify()
    }

    const statusLabel =
      state === 'solving'
        ? `${copy.solving} ${progress}%`
        : state === 'verified'
          ? copy.verified
          : state === 'expired'
            ? copy.expired
            : state === 'error'
              ? copy.failed
              : copy.idle

    const rootClasses = [
      'sw-pow',
      `is-${state}`,
      compact ? 'is-compact' : '',
      highlighted && state !== 'verified' ? 'is-highlight' : '',
      disabled ? 'is-disabled' : '',
      className || '',
    ]
      .filter(Boolean)
      .join(' ')

    return (
      <div className={rootClasses} data-pow-scope={scope} data-pow-state={state}>
        <button
          type="button"
          className="sw-pow-trigger"
          onClick={handleTriggerClick}
          disabled={disabled || state === 'solving'}
          aria-live="polite"
          aria-busy={state === 'solving'}
          aria-pressed={state === 'verified'}
        >
          <span className="sw-pow-box" aria-hidden="true">
            {state === 'solving' && <span className="sw-pow-spinner" />}
            {state === 'verified' && <CheckIcon size={12} strokeWidth={2.2} />}
            {(state === 'error' || state === 'expired') && <RefreshIcon size={12} strokeWidth={1.9} />}
          </span>

          <span className="sw-pow-body">
            <span className="sw-pow-label">{statusLabel}</span>
          </span>
        </button>

        <div className="sw-pow-aside">
          {state === 'verified' && !disabled && (
            <button
              type="button"
              className="sw-pow-retry-btn"
              onClick={handleReverifyClick}
              aria-label={copy.reverifyAria}
              data-sw-tip={copy.reverifyAria}
            >
              <RefreshIcon size={11} strokeWidth={1.8} />
            </button>
          )}
          <span
            className="sw-pow-shield"
            data-sw-tip={copy.privacyTip}
            tabIndex={0}
            aria-label={copy.privacyTip}
          >
            <NavShieldIcon size={12} strokeWidth={1.65} />
          </span>
        </div>

        <span
          className="sw-pow-progress"
          aria-hidden="true"
          style={{ transform: `scaleX(${state === 'solving' ? Math.max(0.04, progress / 100) : state === 'verified' ? 1 : 0})` }}
        />
      </div>
    )
  },
)
