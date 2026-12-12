import { Link } from '../router'
import { SwissCheckIcon } from '../blog/BlogIcons'
import { BountyIcon, EssenceGemIcon, GlobalPinIcon, ShanshiCoinIcon } from '../components/SwissIcons'
import type { Language } from '../utils/languages'

const BOUNTY_TIP_SUB: Record<Language, { open: string; awarded: string }> = {
  zh: { open: '悬赏进行中，采纳最佳答案全额结算答主', awarded: '悬赏已全额结算给最佳答案答主' },
  'zh-TW': { open: '懸賞進行中，採納最佳答案全額結算答主', awarded: '懸賞已全額結算給最佳答案答主' },
  en: { open: 'Active bounty — awarded in full to the accepted answer', awarded: 'Bounty awarded to the accepted answer' },
  ja: { open: '懸賞受付中・ベストアンサー採択時に全額授与', awarded: 'ベストアンサーへ懸賞授与済み' },
  ko: { open: '현상금 진행 중 · 채택된 답변 작성자에게 전액 지급', awarded: '채택된 답변 작성자에게 현상금 지급 완료' },
  ru: { open: 'Награда активна — выплачивается за принятый ответ', awarded: 'Награда выплачена автору лучшего ответа' },
  fr: { open: 'Prime active — versée intégralement à la réponse acceptée', awarded: 'Prime attribuée à la réponse acceptée' },
  de: { open: 'Kopfgeld aktiv — volle Auszahlung an die akzeptierte Antwort', awarded: 'Kopfgeld an die akzeptierte Antwort ausgezahlt' },
  es: { open: 'Recompensa activa: se entrega íntegra a la respuesta aceptada', awarded: 'Recompensa entregada a la respuesta aceptada' },
  pt: { open: 'Recompensa ativa — paga integralmente à resposta aceita', awarded: 'Recompensa entregue à resposta aceita' },
}

export function getBountyTooltipSub(language: Language, awarded: boolean): string {
  const entry = BOUNTY_TIP_SUB[language] || BOUNTY_TIP_SUB.en
  return awarded ? entry.awarded : entry.open
}

export interface TopicTitleLineProps {
  to: string
  title: string
  titleClassName?: string
  globalPinnedLabel?: string | null
  prefixAccentLabel?: string | null
  essenceLabel?: string | null
  kindLabel: string
  kindIsAccentOutline?: boolean
  bountyLabel?: string | null
  bountyAwarded?: boolean
  bountyTooltip?: string | null
  unlockLabel?: string | null
  unlockTooltip?: string | null
  acceptedLabel?: string | null
  lockedLabel?: string | null
}

/**
 * Splits off the trailing 2 CJK chars (plus trailing punctuation) or final short word
 * so suffix badges (e.g. "Accepted Answer") can glue to it via `white-space: nowrap`
 * and never wrap onto an orphan line by themselves.
 */
export function splitTitleForSuffixGlue(rawTitle: string): { head: string; tail: string } {
  const title = rawTitle.trim()
  if (title.length <= 2) return { head: '', tail: title }

  const cjkMatch = /([\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]{2}[^\s\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]{0,2})$/.exec(
    title,
  )
  if (cjkMatch && cjkMatch.index > 0) {
    return {
      head: title.slice(0, cjkMatch.index),
      tail: cjkMatch[1],
    }
  }

  const wordMatch = /(\S{1,12})$/.exec(title)
  if (wordMatch && wordMatch.index > 0) {
    return {
      head: title.slice(0, wordMatch.index),
      tail: wordMatch[1],
    }
  }

  return {
    head: title.slice(0, -2),
    tail: title.slice(-2),
  }
}

export function TopicTitleLine({
  to,
  title,
  titleClassName = '',
  globalPinnedLabel,
  prefixAccentLabel,
  essenceLabel,
  kindLabel,
  kindIsAccentOutline = false,
  bountyLabel,
  bountyAwarded = false,
  bountyTooltip,
  unlockLabel,
  unlockTooltip,
  acceptedLabel,
  lockedLabel,
}: TopicTitleLineProps) {
  const hasSuffix = Boolean(acceptedLabel || lockedLabel)
  const { head, tail } = hasSuffix ? splitTitleForSuffixGlue(title) : { head: title, tail: '' }

  return (
    <div className="cr-topic-title-line">
      {globalPinnedLabel && (
        <span className="cr-inline-tag is-global-pin is-prefix">
          <GlobalPinIcon size={10} />
          <span>{globalPinnedLabel}</span>
        </span>
      )}
      {!globalPinnedLabel && prefixAccentLabel && (
        <span className="cr-inline-tag is-accent is-prefix">{prefixAccentLabel}</span>
      )}
      {essenceLabel && (
        <span className="cr-inline-tag is-essence is-prefix">
          <EssenceGemIcon size={10} />
          <span>{essenceLabel}</span>
        </span>
      )}
      <span
        className={`cr-inline-tag is-kind is-prefix${kindIsAccentOutline ? ' is-outline-accent' : ''}`}
      >
        {kindLabel}
      </span>
      {bountyLabel && (
        <span
          className={`cr-inline-tag is-bounty is-prefix${bountyAwarded ? ' is-awarded' : ''}`}
          data-sw-tip={bountyTooltip ? bountyLabel : undefined}
          data-sw-tip-code={bountyTooltip ? 'BOUNTY' : undefined}
          data-sw-tip-sub={bountyTooltip || undefined}
          data-sw-tip-tone={bountyTooltip ? (bountyAwarded ? 'stone' : 'vermilion') : undefined}
          data-sw-tip-tap={bountyTooltip ? '1' : undefined}
        >
          <BountyIcon size={10} />
          <span>{bountyLabel}</span>
        </span>
      )}
      {unlockLabel && (
        <span
          className="cr-inline-tag is-unlock is-prefix"
          data-sw-tip={unlockTooltip ? unlockLabel : undefined}
          data-sw-tip-code={unlockTooltip ? 'UNLOCK' : undefined}
          data-sw-tip-sub={unlockTooltip || undefined}
          data-sw-tip-tone={unlockTooltip ? 'vermilion' : undefined}
          data-sw-tip-tap={unlockTooltip ? '1' : undefined}
        >
          <ShanshiCoinIcon size={10} />
          <span>{unlockLabel}</span>
        </span>
      )}
      <Link
        to={to}
        className={`cr-thread-title${titleClassName ? ` ${titleClassName}` : ''}`}
      >
        {head}
        {hasSuffix && (
          <span className="cr-title-tail-glue">
            <span className="cr-title-tail-text">{tail}</span>
            {acceptedLabel && (
              <span className="cr-inline-tag is-ok is-suffix">
                <SwissCheckIcon size={10} />
                <span>{acceptedLabel}</span>
              </span>
            )}
            {lockedLabel && (
              <span className="cr-inline-tag is-muted is-suffix">{lockedLabel}</span>
            )}
          </span>
        )}
      </Link>
    </div>
  )
}
