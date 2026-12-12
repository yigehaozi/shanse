import type { Language } from '../utils/languages'
import { formatLevelTitle } from '../utils/i18n-level-titles'
import { LevelRealmEmblem, SealStampIcon, ShanshiCoinIcon } from '../components/SwissIcons'
import './economy-badges.css'
import './cosmetics.css'

export interface PublicCoinLevelInfo {
  level: number
  nameZh: string
  nameEn: string
  badgeTone?: string
}

const LEVEL_FALLBACK_TITLE: Record<Language, (lv: number) => string> = {
  zh: lv => `山石等级 ${lv}`,
  'zh-TW': lv => `山石等級 ${lv}`,
  en: lv => `Shanshi Level ${lv}`,
  ja: lv => `山石レベル ${lv}`,
  ko: lv => `산석 등급 ${lv}`,
  ru: lv => `Уровень ${lv}`,
  fr: lv => `Niveau ${lv}`,
  de: lv => `Stufe ${lv}`,
  es: lv => `Nivel ${lv}`,
  pt: lv => `Nível ${lv}`,
}

export function CoinLevelBadge({
  level,
  levelInfo,
  lang,
  compact = false,
  showTitle = false,
  hideTitle = false,
}: {
  level?: number
  levelInfo?: PublicCoinLevelInfo | null
  lang: Language
  compact?: boolean
  showTitle?: boolean
  hideTitle?: boolean
}) {
  const effectiveLevel = levelInfo?.level ?? level
  if (!effectiveLevel) return null
  const tone = levelInfo?.badgeTone || 'stone'
  const title = levelInfo ? formatLevelTitle(lang, levelInfo) : ''
  const shouldShowTitle = Boolean(title) && !hideTitle && (showTitle || !compact)
  const fallbackTitle = LEVEL_FALLBACK_TITLE[lang] || LEVEL_FALLBACK_TITLE.en
  const tipTone =
    tone === 'gold'
      ? 'gold'
      : tone === 'vermilion'
        ? 'vermilion'
        : tone === 'ink'
          ? 'ink'
          : 'stone'
  // Only show tooltip when the level name is hidden (compact `LV.N` badge); avoid echoing `LV.1 初石`
  const showTip = !shouldShowTitle
  const realmStep = ((Math.max(1, effectiveLevel) - 1) % 5) + 1
  const gaugePct = realmStep * 20
  const isApexLv30 = effectiveLevel >= 30
  const iconSize = compact ? 10 : 11
  return (
    <span
      className={`eco-level-badge eco-tone-${tone}${compact ? ' is-compact' : ''}${shouldShowTitle ? ' has-title' : ''}${isApexLv30 ? ' is-lv30' : ''}`}
      aria-label={title ? `LV.${effectiveLevel} ${title}` : `LV.${effectiveLevel}`}
      data-sw-tip={showTip ? title || fallbackTitle(effectiveLevel) : undefined}
      data-sw-tip-code={showTip ? `LV.${effectiveLevel}` : undefined}
      data-sw-tip-tone={showTip ? tipTone : undefined}
      data-sw-tip-tap={showTip ? '1' : undefined}
    >
      <span className="eco-level-code">
        <LevelRealmEmblem tone={tone} level={effectiveLevel} size={iconSize} className="eco-level-ico" />
        <span className="eco-level-badge-lv">LV.{effectiveLevel}</span>
      </span>
      {shouldShowTitle && <span className="eco-level-badge-name">{title}</span>}
      <span className="eco-level-gauge" aria-hidden="true">
        <i style={{ width: `${gaugePct}%` }} />
      </span>
    </span>
  )
}

export function CustomSealBadge({
  seal,
  tone = 'vermilion',
  compact = false,
}: {
  seal?: string | null
  tone?: string
  compact?: boolean
}) {
  const text = String(seal || '').trim()
  if (!text) return null
  return (
    <span
      className={`eco-seal-badge eco-seal-${tone}${compact ? ' is-compact' : ''}`}
      aria-label={text}
    >
      <SealStampIcon size={compact ? 10 : 11} />
      <span>{text}</span>
    </span>
  )
}

export function CoinBalancePill({
  balance,
  symbol = 'SS',
  compact = false,
}: {
  balance: number
  symbol?: string
  compact?: boolean
}) {
  return (
    <span className={`eco-balance-pill${compact ? ' is-compact' : ''}`}>
      <ShanshiCoinIcon size={compact ? 12 : 13} />
      <span className="eco-num">{balance.toLocaleString()}</span>
      <span className="eco-sym">{symbol}</span>
    </span>
  )
}
