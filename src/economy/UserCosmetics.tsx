import './cosmetics.css'
import { GuestbookAvatar } from '../guestbook/shared'
import { CustomSealBadge } from './CoinLevelBadge'

export const VALID_NAME_STYLE_KEYS = new Set([
  // 12 Solid Swatches
  'name_vermilion',
  'name_cobalt',
  'name_celadon',
  'name_amber',
  'name_plum',
  'name_violet',
  'name_cinnabar_ink',
  'name_pine_ink',
  'name_terracotta',
  'name_glacier_blue',
  'name_rose_copper',
  'name_ochre_bronze',
  // 13 Static Gradients
  'name_sunset_grad',
  'name_mist_jade',
  'name_ocean_prism',
  'name_obsidian_gold',
  'name_sakura_quartz',
  'name_dawn_mist',
  'name_ink_silver',
  'name_emerald_gold',
  'name_cobalt_cyan',
  'name_crimson_obsidian',
  'name_lavender_sky',
  'name_bronze_patina',
  'name_amber_flame',
  // 11 Animated Kinetic Shimmers
  'name_aurora_flow',
  'name_solar_gold',
  'name_cyber_neon',
  'name_vermilion_pulse',
  'name_rainbow_prism',
  'name_liquid_chrome',
  'name_plasma_wave',
  'name_matrix_phosphor',
  'name_starlight_shimmer',
  'name_celadon_ripple',
  'name_phoenix_ember',
])

export const GRADIENT_NAME_STYLE_KEYS = new Set([
  'name_sunset_grad',
  'name_mist_jade',
  'name_ocean_prism',
  'name_obsidian_gold',
  'name_sakura_quartz',
  'name_dawn_mist',
  'name_ink_silver',
  'name_emerald_gold',
  'name_cobalt_cyan',
  'name_crimson_obsidian',
  'name_lavender_sky',
  'name_bronze_patina',
  'name_amber_flame',
  'name_aurora_flow',
  'name_solar_gold',
  'name_cyber_neon',
  'name_vermilion_pulse',
  'name_rainbow_prism',
  'name_liquid_chrome',
  'name_plasma_wave',
  'name_matrix_phosphor',
  'name_starlight_shimmer',
  'name_celadon_ripple',
  'name_phoenix_ember',
])

export const VALID_CARD_THEME_KEYS = new Set([
  // 12 Static Themes
  'card_blueprint',
  'card_ink_mountain',
  'card_celadon_glaze',
  'card_cinnabar_gold',
  'card_swiss_grid',
  'card_bauhaus_blocks',
  'card_terracotta_warm',
  'card_bamboo_scroll',
  'card_rose_quartz',
  'card_emerald_vault',
  'card_monolith_slate',
  'card_winter_plum',
  // 12 Animated Themes
  'card_obsidian_bullion',
  'card_cyber_grid',
  'card_starfield',
  'card_aurora_veil',
  'card_sunset_horizon',
  'card_liquid_mercury',
  'card_radar_ops',
  'card_solar_corona',
  'card_holo_foil',
  'card_frost_aurora',
  'card_sakura_drift',
  'card_retro_crt',
])

export const VALID_SEAL_STYLE_KEYS = new Set([
  // 13 Static Finishes
  'seal_cinnabar',
  'seal_ink_reverse',
  'seal_cobalt',
  'seal_jade',
  'seal_obsidian_gold',
  'seal_pine_ink',
  'seal_amber_wax',
  'seal_plum_crimson',
  'seal_violet_enamel',
  'seal_silver_etched',
  'seal_bronze_patina',
  'seal_terracotta',
  'seal_rose_gold',
  // 7 Animated Finishes
  'seal_gilded_sheen',
  'seal_holo_prism',
  'seal_aurora_rim',
  'seal_vermilion_pulse',
  'seal_cyber_cyan',
  'seal_obsidian_sweep',
  'seal_starlight_indigo',
])

export const VALID_FLOOR_STYLE_KEYS = new Set([
  // 6 Static Spines
  'floor_vermilion_rail',
  'floor_cobalt_draft',
  'floor_celadon_ink',
  'floor_obsidian_gold',
  'floor_terracotta',
  'floor_plum_mist',
  // 6 Animated Spines
  'floor_aurora_ribbon',
  'floor_solar_sheen',
  'floor_cyber_scan',
  'floor_vermilion_wave',
  'floor_starlight_beam',
  'floor_prism_flux',
])

export type ThreadHighlightStyle = 'vermilion' | 'emerald' | 'gold' | 'aurora'

export function normalizeHighlightStyle(style?: string | null): ThreadHighlightStyle {
  if (style === 'emerald' || style === 'gold' || style === 'aurora') return style
  return 'vermilion'
}

export function getHighlightStyleClass(style?: string | null): string {
  const s = normalizeHighlightStyle(style)
  return s === 'vermilion' ? '' : `is-hl-${s}`
}

export function getNameStyleClass(nameStyle?: string | null): string {
  const key = String(nameStyle || '').trim()
  if (!key || !VALID_NAME_STYLE_KEYS.has(key)) return ''
  return `eco-name-style eco-ns-${key}${GRADIENT_NAME_STYLE_KEYS.has(key) ? ' is-gradient' : ''}`
}

export function getCardThemeClass(cardTheme?: string | null): string {
  const key = String(cardTheme || '').trim()
  if (!key || !VALID_CARD_THEME_KEYS.has(key)) return ''
  return `eco-card-theme eco-ct-${key}`
}

export function getFloorStyleClass(floorStyle?: string | null): string {
  const key = String(floorStyle || '').trim()
  if (!key || !VALID_FLOOR_STYLE_KEYS.has(key)) return ''
  return `eco-floor-style eco-fs-${key}`
}

export function resolveSealTone(sealStyle?: string | null, fallback = 'vermilion'): string {
  const key = String(sealStyle || '').trim()
  if (key && VALID_SEAL_STYLE_KEYS.has(key)) return key
  return fallback
}

export function StyledUserName({
  name,
  nameStyle,
  as = 'span',
  className = '',
  title,
}: {
  name: string
  nameStyle?: string | null
  as?: 'span' | 'strong' | 'h1' | 'h2' | 'b'
  className?: string
  title?: string
}) {
  const styleCls = getNameStyleClass(nameStyle)
  const merged = [className, styleCls].filter(Boolean).join(' ')
  if (as === 'strong') return <strong className={merged || undefined} title={title}>{name}</strong>
  if (as === 'h1') return <h1 className={merged || undefined} title={title}>{name}</h1>
  if (as === 'h2') return <h2 className={merged || undefined} title={title}>{name}</h2>
  if (as === 'b') return <b className={merged || undefined} title={title}>{name}</b>
  return <span className={merged || undefined} title={title}>{name}</span>
}

export function CosmeticPreviewStage({
  kind,
  itemKey,
  sampleName,
  sampleHandle,
  sampleSeal,
  avatarSeed,
  avatarUrl,
  avatarFrame,
  serialLabel = 'SHANSE // PASS',
}: {
  kind: 'name_style' | 'card_theme' | 'seal_style' | 'floor_style'
  itemKey: string
  sampleName: string
  sampleHandle?: string
  sampleSeal?: string
  avatarSeed?: string
  avatarUrl?: string | null
  avatarFrame?: string | null
  serialLabel?: string
}) {
  if (kind === 'name_style') {
    return (
      <div className="eco-cosmetic-stage is-name">
        <StyledUserName name={sampleName} nameStyle={itemKey} className="eco-cosmetic-name-specimen" />
        {sampleHandle ? <span className="eco-cosmetic-handle-specimen">@{sampleHandle}</span> : null}
      </div>
    )
  }

  if (kind === 'card_theme') {
    return (
      <div className={`eco-ct-preview-card ${getCardThemeClass(itemKey)}`}>
        <div className="eco-ct-preview-strip">
          <span className="eco-ct-preview-strip-left">
            <i className="eco-ct-preview-dot" aria-hidden="true" />
            <span>{serialLabel}</span>
          </span>
          <span>SS</span>
        </div>
        <div className="eco-ct-preview-body">
          <GuestbookAvatar
            seed={avatarSeed || sampleName}
            avatarUrl={avatarUrl || undefined}
            frame={avatarFrame || undefined}
            size={28}
          />
          <div className="eco-ct-preview-meta">
            <span className="eco-ct-preview-name">{sampleName}</span>
            {sampleHandle ? <span className="eco-ct-preview-sub">@{sampleHandle}</span> : null}
          </div>
        </div>
      </div>
    )
  }

  if (kind === 'floor_style') {
    return (
      <div className={`eco-fs-preview-card ${getFloorStyleClass(itemKey)}`}>
        <div className="eco-fs-preview-head">
          <span className="eco-fs-preview-author">{sampleName}</span>
          <span className="eco-fs-preview-floor">#2F</span>
        </div>
        <div className="eco-fs-preview-lines" aria-hidden="true">
          <span className="eco-fs-preview-line is-long" />
          <span className="eco-fs-preview-line is-short" />
        </div>
      </div>
    )
  }

  return (
    <div className="eco-cosmetic-stage is-seal">
      <CustomSealBadge seal={sampleSeal || '山色'} tone={resolveSealTone(itemKey)} />
    </div>
  )
}
