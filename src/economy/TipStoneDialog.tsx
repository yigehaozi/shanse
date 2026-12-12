import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from '../router'
import { CloseIcon, ShanshiCoinIcon } from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import type { Language } from '../utils/languages'
import { formatCurrencyName, getEconomyCopy, resolveEconomyError } from '../utils/i18n-economy'
import { getCosmeticsUiCopy } from '../utils/i18n-cosmetics'
import {
  emitEconomyToast,
  fetchTargetTips,
  sendTipApi,
  type EconomyConfig,
  type TipSummary,
} from './economyApi'
import './economy.css'

interface TipStoneDialogProps {
  open: boolean
  onClose: () => void
  lang: Language
  targetType: 'post' | 'thread' | 'reply'
  targetId: string
  targetTitle: string
  economyConfig?: EconomyConfig | null
  userBalance?: number | null
  isLoggedIn: boolean
  onTipped?: (summary: TipSummary, newBalance: number) => void
}

export function TipStoneDialog({
  open,
  onClose,
  lang,
  targetType,
  targetId,
  targetTitle,
  economyConfig,
  userBalance,
  isLoggedIn,
  onTipped,
}: TipStoneDialogProps) {
  const copy = useMemo(() => getEconomyCopy(lang), [lang])
  const symbol = economyConfig?.currencySymbol || 'SS'
  const currencyName = formatCurrencyName(lang, economyConfig)
  const presets = economyConfig?.sinks?.tipPresets?.length ? economyConfig.sinks.tipPresets : [5, 10, 20, 50]
  const tipMin = economyConfig?.sinks?.tipMin ?? 1
  const tipMax = economyConfig?.sinks?.tipMaxDefault ?? 500
  const burnPct = economyConfig?.sinks?.tipBurnRatePct ?? 0

  const [amount, setAmount] = useState<number>(presets[1] ?? presets[0] ?? 10)
  const [customVal, setCustomVal] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [tips, setTips] = useState<TipSummary | null>(null)

  useEffect(() => {
    if (!open) return
    setMessage('')
    setCustomVal('')
    setAmount(presets[1] ?? presets[0] ?? 10)
    let alive = true
    fetchTargetTips(targetType, targetId)
      .then(data => {
        if (alive) setTips(data)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [open, targetType, targetId])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  const effectiveAmount = customVal.trim() ? Math.round(Number(customVal)) : amount
  const validAmount = Number.isFinite(effectiveAmount) && effectiveAmount >= tipMin

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validAmount || submitting) return
    setSubmitting(true)
    try {
      const res = await sendTipApi({
        targetType,
        targetId,
        amount: effectiveAmount,
        message: message.trim(),
      })
      setTips(res.targetStats)
      onTipped?.(res.targetStats, res.senderBalanceAfter)
      const baseMsg = copy.tipSuccess(effectiveAmount, currencyName)
      emitEconomyToast(
        res.usedTipWaiver ? `${baseMsg} · ${getCosmeticsUiCopy(lang).tipWaiverUsedTag}` : baseMsg,
        'accent',
      )
      onClose()
    } catch (err: unknown) {
      const code = err instanceof Error ? err.message : 'tip_failed'
      toast.error(resolveEconomyError(lang, code))
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <div className="eco-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="eco-modal"
        role="dialog"
        aria-modal="true"
        aria-label={copy.tipDialogTitle(targetTitle)}
        onClick={e => e.stopPropagation()}
      >
        <div className="eco-modal-head">
          <div>
            <h3 className="eco-modal-title">{copy.tipDialogTitle(targetTitle.slice(0, 48))}</h3>
          </div>
          <button type="button" className="eco-icon-btn" onClick={onClose} aria-label={copy.cancel}>
            <CloseIcon size={14} />
          </button>
        </div>

        <div className="eco-modal-body">
          {!isLoggedIn ? (
            <div className="eco-login-notice">
              <p>{copy.tipLoginPrompt}</p>
              <Link to="/login" className="eco-btn eco-btn-accent" onClick={onClose}>
                {copy.confirm}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="eco-tip-form">
              {typeof userBalance === 'number' && (
                <div className="eco-balance-row">
                  <span>{copy.balanceLabel}</span>
                  <strong className="eco-num">
                    <ShanshiCoinIcon size={13} /> {userBalance.toLocaleString()} {symbol}
                  </strong>
                </div>
              )}

              <label className="eco-field-label">{copy.tipAmountLabel}</label>
              <div className="eco-preset-row">
                {presets.map(val => {
                  const active = !customVal.trim() && amount === val
                  return (
                    <button
                      key={val}
                      type="button"
                      className={`eco-preset-btn${active ? ' is-active' : ''}`}
                      onClick={() => {
                        setAmount(val)
                        setCustomVal('')
                      }}
                    >
                      <ShanshiCoinIcon size={12} />
                      <span className="eco-num">{val}</span>
                    </button>
                  )
                })}
                <input
                  type="number"
                  min={tipMin}
                  max={tipMax}
                  step={1}
                  value={customVal}
                  onChange={e => setCustomVal(e.target.value)}
                  placeholder={copy.tipCustomPlaceholder}
                  className="eco-input eco-preset-custom"
                  aria-label={copy.tipCustomPlaceholder}
                />
              </div>

              {burnPct > 0 && <p className="eco-hint">{copy.tipBurnHint(burnPct)}</p>}

              <label className="eco-field-label" htmlFor="eco-tip-msg">
                {copy.tipMessageLabel}
              </label>
              <input
                id="eco-tip-msg"
                type="text"
                maxLength={120}
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder={copy.tipMessagePlaceholder}
                className="eco-input"
              />

              <div className="eco-modal-actions">
                <button type="button" className="eco-btn" onClick={onClose}>
                  {copy.cancel}
                </button>
                <button
                  type="submit"
                  className="eco-btn eco-btn-accent"
                  disabled={!validAmount || submitting}
                >
                  <ShanshiCoinIcon size={13} />
                  <span>
                    {submitting ? copy.saving : copy.tipSubmitBtn(validAmount ? effectiveAmount : 0, symbol)}
                  </span>
                </button>
              </div>
            </form>
          )}

          {tips && tips.count > 0 && (
            <div className="eco-tip-recent">
              <div className="eco-tip-recent-head">
                <span>{copy.tipRecentHeading(tips.count)}</span>
                <strong className="eco-num">
                  {tips.totalAmount.toLocaleString()} {symbol}
                </strong>
              </div>
              <ul className="eco-tip-recent-list">
                {tips.recent.slice(0, 6).map(item => (
                  <li key={item.id} className="eco-tip-recent-item">
                    <span className="eco-tip-recent-who">
                      {item.sender ? item.sender.displayName : 'Member'}
                    </span>
                    {item.message && <span className="eco-tip-recent-msg">“{item.message}”</span>}
                    <span className="eco-tip-recent-amt eco-num">
                      +{item.amount} {symbol}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
