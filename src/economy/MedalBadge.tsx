import { useEffect, useState, type ReactNode } from 'react'
import type { Language } from '../utils/languages'
import { MedalGlyph, type MedalChassis, type MedalTier } from './MedalIcons'
import { useEconomyConfig, type EquippedMedalItem } from './economyApi'
import '../components/avatar-frame.css'
import './economy-badges.css'

type LocalizeMedalFn = (
  lang: Language,
  medal: { key: string; nameZh: string; nameEn: string; descZh?: string; descEn?: string },
) => { name: string; subName: string; desc: string }

let cachedLocalizeMedal: LocalizeMedalFn | null = null
let catalogLoadPromise: Promise<void> | null = null

function ensureMedalCatalog(onReady: () => void) {
  if (cachedLocalizeMedal) return
  if (!catalogLoadPromise) {
    catalogLoadPromise = import('../utils/i18n-shanshi-catalog')
      .then((mod) => {
        cachedLocalizeMedal = mod.localizeMedal
      })
      .catch(() => {})
  }
  void catalogLoadPromise.then(() => {
    if (cachedLocalizeMedal) onReady()
  })
}

const MEDAL_TIER_LABELS: Record<
  Language,
  Record<'stone' | 'ink' | 'vermilion' | 'gold', string>
> = {
  zh: { stone: '石纹', ink: '墨印', vermilion: '朱砂', gold: '鎏金' },
  'zh-TW': { stone: '石紋', ink: '墨印', vermilion: '朱砂', gold: '鎏金' },
  en: { stone: 'Stone', ink: 'Ink', vermilion: 'Vermilion', gold: 'Gold' },
  ja: { stone: '石紋', ink: '墨印', vermilion: '朱砂', gold: '鍍金' },
  ko: { stone: '석문', ink: '먹인', vermilion: '주사', gold: '도금' },
  ru: { stone: 'Камень', ink: 'Тушь', vermilion: 'Киноварь', gold: 'Золото' },
  fr: { stone: 'Pierre', ink: 'Encre', vermilion: 'Vermillon', gold: 'Or' },
  de: { stone: 'Stein', ink: 'Tusche', vermilion: 'Zinnober', gold: 'Gold' },
  es: { stone: 'Piedra', ink: 'Tinta', vermilion: 'Bermellón', gold: 'Oro' },
  pt: { stone: 'Pedra', ink: 'Tinta', vermilion: 'Vermelhão', gold: 'Ouro' },
}

export function getMedalTierLabel(
  tier: 'stone' | 'ink' | 'vermilion' | 'gold',
  language: Language,
): string {
  return (MEDAL_TIER_LABELS[language] || MEDAL_TIER_LABELS.en)[tier]
}

export function MedalEmblem({
  medalKey,
  iconKey,
  chassis = 'octagon',
  tier = 'stone',
  size = 44,
  locked = false,
}: {
  medalKey: string
  iconKey?: string
  chassis?: MedalChassis
  tier?: MedalTier
  size?: number
  locked?: boolean
}) {
  return (
    <span className={`eco-medal-emblem is-tier-${tier}${locked ? ' is-locked' : ''}`} aria-hidden="true">
      <MedalGlyph medalKey={medalKey} iconKey={iconKey} chassis={chassis} tier={tier} size={size} locked={locked} />
    </span>
  )
}

export function EquippedMedalsRow({
  medals,
  language,
  size = 'xs',
  showNames = false,
}: {
  medals?: EquippedMedalItem[] | null
  language: Language
  size?: 'xs' | 'sm'
  showNames?: boolean
}) {
  const ecoCfg = useEconomyConfig()
  const [, setCatalogTick] = useState(0)
  const needsCatalog = language !== 'zh' && language !== 'en'

  useEffect(() => {
    if (!needsCatalog || cachedLocalizeMedal || !medals || medals.length === 0) return
    let active = true
    ensureMedalCatalog(() => {
      if (active) setCatalogTick((n) => n + 1)
    })
    return () => {
      active = false
    }
  }, [needsCatalog, medals])

  if (!medals || medals.length === 0) return null
  const iconPx = size === 'sm' ? 22 : 19
  const catalogMap = ecoCfg?.medals
    ? new Map(ecoCfg.medals.map((item) => [item.key, item]))
    : null

  return (
    <span className={`eco-medals-inline is-${size}`}>
      {medals.slice(0, 3).map((m) => {
        const cfgItem = catalogMap?.get(m.key)
        const loc = cachedLocalizeMedal
          ? cachedLocalizeMedal(language, {
              key: m.key,
              nameZh: m.nameZh,
              nameEn: m.nameEn,
              descZh: cfgItem?.descZh,
              descEn: cfgItem?.descEn,
            })
          : {
              name: language === 'zh' || language === 'zh-TW' ? m.nameZh || m.nameEn : m.nameEn || m.nameZh,
              desc:
                language === 'zh' || language === 'zh-TW'
                  ? cfgItem?.descZh || cfgItem?.descEn || ''
                  : cfgItem?.descEn || cfgItem?.descZh || '',
            }
        const label = loc.name
        const desc = loc.desc
        const tierLabel = getMedalTierLabel(m.tier, language)
        const showTip = !showNames || Boolean(desc)

        return (
          <span
            key={m.key}
            className={`eco-medal-pill is-tier-${m.tier}${showNames ? ' has-name' : ''}`}
            aria-label={`${label} (${m.code})`}
            data-sw-tip={showTip ? label : undefined}
            data-sw-tip-code={showTip ? m.code : undefined}
            data-sw-tip-badge={showTip ? tierLabel : undefined}
            data-sw-tip-sub={showTip ? desc || undefined : undefined}
            data-sw-tip-tone={showTip ? m.tier : undefined}
            data-sw-tip-tap={showTip ? '1' : undefined}
          >
            <MedalGlyph
              medalKey={m.key}
              iconKey={m.iconKey || cfgItem?.iconKey}
              chassis={m.chassis || cfgItem?.chassis || 'octagon'}
              tier={m.tier}
              size={iconPx}
            />
            {showNames && <span className="eco-medal-pill-name">{label}</span>}
          </span>
        )
      })}
    </span>
  )
}

export function FramedAvatar({
  frame,
  children,
  size = 'md',
  className = '',
}: {
  frame?: string | null
  children: ReactNode
  size?: 'xs' | 'sm' | 'md'
  className?: string
}) {
  const clean = (frame || '').trim()
  if (!clean) return <>{children}</>
  const sizeCls = size === 'xs' ? ' is-xs' : size === 'sm' ? ' is-sm' : ''
  return (
    <span className={`eco-avatar-frame is-${clean}${sizeCls}${className ? ` ${className}` : ''}`}>
      {children}
      <i className="eco-af-tl" aria-hidden="true" />
      <i className="eco-af-tr" aria-hidden="true" />
      <i className="eco-af-bl" aria-hidden="true" />
      <i className="eco-af-br" aria-hidden="true" />
    </span>
  )
}
