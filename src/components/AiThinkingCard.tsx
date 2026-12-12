import { useEffect, useRef, useState } from 'react'
import { AiAssistantAvatar, AiAssistantIcon, AlertTriangleIcon, CloseIcon } from './SwissIcons'
import { RoleBadge } from './RoleBadge'
import { toast } from './SwissToast'
import {
  fetchAiInvocationStatus,
  getAiUiCopy,
  type AiInvocationPollResponse,
  type PendingAiInvocation,
} from '../utils/i18n-ai'
import type { Language } from '../utils/languages'

/**
 * Lightweight 2.5s poller for active `@ai` invocations visible on the current page.
 * Ignores already-failed cards, avoids duplicate toasts, and stops after completion, failure, or safety cap.
 */
export function useAiInvocationPoller(
  invocations: PendingAiInvocation[],
  language: Language,
  onResolved: (
    invocationId: string,
    status: 'completed' | 'failed',
    detail?: AiInvocationPollResponse['invocation'],
  ) => void,
  symbol = 'SS',
) {
  const onResolvedRef = useRef(onResolved)
  onResolvedRef.current = onResolved
  const notifiedIdsRef = useRef<Set<string>>(new Set())

  const activeKey = invocations
    .filter((i) => i.status === 'pending' || i.status === 'generating')
    .map((i) => i.id)
    .sort()
    .join(',')

  useEffect(() => {
    if (!activeKey) return
    const ids = activeKey.split(',').filter(Boolean)
    let stopped = false
    let ticks = 0
    const MAX_TICKS = 52 // ~130s max (covers up to 120s backend timeout)

    const pollOnce = async () => {
      if (stopped) return
      ticks += 1
      if (ticks > MAX_TICKS) return
      for (const id of ids) {
        if (stopped) return
        const res = await fetchAiInvocationStatus(id)
        const inv = res?.invocation
        if (!inv) continue
        if (inv.status === 'completed') {
          if (!notifiedIdsRef.current.has(id)) {
            notifiedIdsRef.current.add(id)
            onResolvedRef.current(id, 'completed', inv)
          }
        } else if (inv.status === 'failed' || inv.status === 'cancelled') {
          if (!notifiedIdsRef.current.has(id)) {
            notifiedIdsRef.current.add(id)
            const copy = getAiUiCopy(language)
            const reason = copy.failedReason(inv.errorCode)
            if (inv.coinRefunded && inv.coinCost > 0) {
              toast.warning(copy.toastFailedRefundedWithReason(reason, inv.coinCost, symbol), 7000, `ai-fail-${id}`)
            } else {
              toast.warning(copy.toastFailedWithReason(reason), 7000, `ai-fail-${id}`)
            }
            onResolvedRef.current(id, 'failed', inv)
          }
        }
      }
    }

    const firstTimer = window.setTimeout(() => {
      void pollOnce()
    }, 1200)
    const timer = window.setInterval(() => {
      void pollOnce()
    }, 2500)

    return () => {
      stopped = true
      window.clearTimeout(firstTimer)
      window.clearInterval(timer)
    }
  }, [activeKey, language, symbol])
}

export function AiThinkingCard({
  invocation,
  language,
  variant = 'circle',
  symbol = 'SS',
  streamText,
  onDismiss,
}: {
  invocation: PendingAiInvocation
  language: Language
  variant?: 'circle' | 'comment' | 'guestbook'
  symbol?: string
  streamText?: string
  onDismiss?: (id: string) => void
}) {
  const copy = getAiUiCopy(language)
  const isFailed = invocation.status === 'failed' || invocation.status === 'cancelled'
  const streamBoxRef = useRef<HTMLDivElement | null>(null)
  const autoFollowRef = useRef(true)
  const lastScrollTopRef = useRef(0)
  const [elapsedSec, setElapsedSec] = useState(() => {
    const startMs = Date.parse(invocation.createdAt || '')
    return Number.isFinite(startMs) ? Math.max(0, Math.floor((Date.now() - startMs) / 1000)) : 0
  })

  useEffect(() => {
    if (isFailed) return
    const startMs = Date.parse(invocation.createdAt || '') || Date.now()
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)))
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [invocation.createdAt, isFailed])

  useEffect(() => {
    if (!streamText) {
      autoFollowRef.current = true
      lastScrollTopRef.current = 0
      return
    }
    const el = streamBoxRef.current
    if (el && autoFollowRef.current) {
      el.scrollTop = el.scrollHeight
      lastScrollTopRef.current = el.scrollTop
    }
  }, [streamText])

  const handleStreamScroll = () => {
    const el = streamBoxRef.current
    if (!el) return
    const curTop = el.scrollTop
    const distanceToBottom = el.scrollHeight - curTop - el.clientHeight
    if (curTop < lastScrollTopRef.current - 4 && distanceToBottom > 28) {
      // User explicitly scrolled upward to read earlier lines — pause auto-follow
      autoFollowRef.current = false
    } else if (distanceToBottom <= 28) {
      // User returned near the bottom — resume auto-follow
      autoFollowRef.current = true
    }
    lastScrollTopRef.current = curTop
  }

  const displayName = invocation.displayName || copy.assistantTitle

  if (isFailed) {
    const reasonText = copy.failedReason(invocation.errorCode)
    const subText =
      invocation.coinRefunded && Number(invocation.coinCost || 0) > 0
        ? copy.failedRefundNote(Number(invocation.coinCost), symbol)
        : copy.failedRetryHint
    return (
      <div
        className={`ai-thinking-card is-${variant} is-failed`}
        role="status"
        aria-live="polite"
        aria-label={`${displayName}: ${copy.failedTitle}`}
      >
        <div className="ai-thinking-head">
          <AiAssistantAvatar size={variant === 'guestbook' ? 22 : 28} />
          <strong className="ai-thinking-name">{displayName}</strong>
          <RoleBadge role="ai" language={language} compact />
          {invocation.model && <span className="ai-model-chip">{invocation.model}</span>}
          {onDismiss && (
            <button
              type="button"
              className="ai-thinking-dismiss"
              onClick={() => onDismiss(invocation.id)}
              aria-label={copy.failedDismiss}
              title={copy.failedDismiss}
            >
              <CloseIcon size={11} />
            </button>
          )}
        </div>
        <div className="ai-thinking-body">
          <span className="ai-thinking-alert-icon" aria-hidden="true">
            <AlertTriangleIcon size={13} />
          </span>
          <div className="ai-thinking-copy">
            <span className="ai-thinking-main">
              {copy.failedTitle} · {reasonText}
            </span>
            <span className="ai-thinking-sub">{subText}</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`ai-thinking-card is-${variant}`}
      role="status"
      aria-live="polite"
      aria-label={`${displayName}: ${copy.thinkingLabel}`}
    >
      <div className="ai-thinking-head">
        <AiAssistantAvatar size={variant === 'guestbook' ? 22 : 28} />
        <strong className="ai-thinking-name">{displayName}</strong>
        <RoleBadge role="ai" language={language} compact />
        {invocation.model && (
          <span className="ai-model-chip">{invocation.model}</span>
        )}
      </div>
      <div className={`ai-thinking-body${streamText ? ' is-streaming' : ''}`}>
        <span className="ai-thinking-pulse" aria-hidden="true">
          <AiAssistantIcon size={13} />
        </span>
        <div className="ai-thinking-copy">
          <span className="ai-thinking-main">{copy.thinkingLabel}</span>
          {streamText ? (
            <div
              ref={streamBoxRef}
              className="ai-stream-preview"
              onScroll={handleStreamScroll}
            >
              {streamText}
              <span className="ai-stream-caret" aria-hidden="true" />
            </div>
          ) : (
            <span className="ai-thinking-sub">{copy.thinkingSub(elapsedSec)}</span>
          )}
        </div>
      </div>
    </div>
  )
}
