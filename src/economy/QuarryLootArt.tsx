import { useId, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { useThemeSkin } from '../hooks/useTheme'
import {
  ArcadeGridIcon,
  BumpUpIcon,
  CheckIcon,
  CipherLockIcon,
  DewBoostIcon,
  FortuneWheelIcon,
  FrameCornerIcon,
  HiLoScaleIcon,
  LinkChainIcon,
  MinePickIcon,
  RefreshIcon,
  ResourceBoxIcon,
  SealStampIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
  UserIcon,
} from '../components/SwissIcons'
import { MedalGlyph } from './MedalIcons'
import { useEconomyConfig, type QuarryDrawResult, type QuarryPrizeConfig } from './economyApi'

function buildTicketChassisPath(r: number): string {
  // Ticket outer bounds: x=22..198 (w=176), y=16..134 (h=118), symmetric semicircular side notches at y=65..85 (r=10)
  if (r <= 0) {
    return 'M22 16H198V65C192.5 65 188 69.5 188 75C188 80.5 192.5 85 198 85V134H22V85C27.5 85 32 80.5 32 75C32 69.5 27.5 65 22 65V16Z'
  }
  const c = Math.min(r, 12)
  return `M${22 + c} 16H${198 - c}Q198 16 198 ${16 + c}V65C192.5 65 188 69.5 188 75C188 80.5 192.5 85 198 85V${134 - c}Q198 134 ${198 - c} 134H${22 + c}Q22 134 22 ${134 - c}V85C27.5 85 32 80.5 32 75C32 69.5 27.5 65 22 65V${16 + c}Q22 16 ${22 + c} 16Z`
}

function useLootPalette() {
  const skin = useThemeSkin()
  if (skin === 'minimal') {
    return {
      skin,
      accent: '#4f6ef7',
      accentBright: '#91a7ff',
      accentDeep: '#243c9e',
      cardBgA: '#18223d',
      cardBgB: '#0f1629',
      outerR: 10,
      innerR: 5,
      badgeR: 4,
      pillR: 11,
    }
  }
  if (skin === 'paper') {
    return {
      skin,
      accent: '#3e8c70',
      accentBright: '#7fd4b5',
      accentDeep: '#1e4e3f',
      cardBgA: '#242019',
      cardBgB: '#16130f',
      outerR: 6,
      innerR: 3,
      badgeR: 3,
      pillR: 4,
    }
  }
  return {
    skin,
    accent: '#ff5a14',
    accentBright: '#ff9057',
    accentDeep: '#9e2600',
    cardBgA: '#211c19',
    cardBgB: '#12100f',
    outerR: 0,
    innerR: 0,
    badgeR: 0,
    pillR: 0,
  }
}

export interface QuarryPrizeLike {
  kind: 'coins' | 'item' | 'medal'
  value?: string
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary' | string
  coinsWon?: number
  itemWon?: string | null
  medalWon?: string | null
  prizeKey?: string
  key?: string
}

function resolveItemKey(prize: QuarryPrizeLike): string {
  return (prize.itemWon || (prize.kind === 'item' ? prize.value : '') || '').trim()
}

function resolveMedalKey(prize: QuarryPrizeLike): string {
  return (prize.medalWon || (prize.kind === 'medal' ? prize.value : '') || '').trim()
}

function resolveCoinAmount(prize: QuarryPrizeLike): number {
  if (typeof prize.coinsWon === 'number' && prize.coinsWon > 0) return prize.coinsWon
  const n = Number(prize.value || 0)
  return Number.isFinite(n) && n > 0 ? n : 0
}

function splitItemLabelAndQty(raw: string): { title: string; qty: string } {
  const trimmed = String(raw || '').trim()
  const match = trimmed.match(/^(.*?)\s*[×xX]\s*(\d+)\s*$/)
  if (match && match[1].trim()) {
    return { title: match[1].trim(), qty: `×${match[2]}` }
  }
  return { title: trimmed, qty: '×1' }
}

/**
 * Hand-drawn physical collectible card artwork for real community shop items
 * (Makeup Card, Bump Pass, Vermilion Highlight Card, Wheel Ticket, Skip Card, etc.)
 */
function PhysicalItemCardArt({
  itemKey,
  rarity,
  label,
  badgeTag,
}: {
  itemKey: string
  rarity: string
  label: string
  badgeTag: string
}) {
  const uid = useId().replace(/:/g, '')
  const pal = useLootPalette()
  const cardRef = useRef<HTMLDivElement | null>(null)
  const holoGradRef = useRef<SVGRadialGradientElement | null>(null)

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = cardRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) return
    const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
    el.style.setProperty('--rx', `${((0.5 - py) * 16).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${((px - 0.5) * 18).toFixed(2)}deg`)
    const gx = `${Math.round(px * 100)}%`
    const gy = `${Math.round(py * 100)}%`
    el.style.setProperty('--gx', gx)
    el.style.setProperty('--gy', gy)
    if (holoGradRef.current) {
      holoGradRef.current.setAttribute('cx', gx)
      holoGradRef.current.setAttribute('cy', gy)
    }
  }

  const handlePointerLeave = () => {
    const el = cardRef.current
    if (!el) return
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--gx', '35%')
    el.style.setProperty('--gy', '25%')
    if (holoGradRef.current) {
      holoGradRef.current.setAttribute('cx', '35%')
      holoGradRef.current.setAttribute('cy', '25%')
    }
  }

  const isMakeup = itemKey.startsWith('makeup') || itemKey.includes('checkin')
  const isBump = itemKey.startsWith('bump')
  const isHighlight = itemKey.startsWith('highlight') || itemKey.includes('promo')
  const isWheelTicket = itemKey.startsWith('wheel')
  const isHiLoSkip = itemKey.startsWith('hilo')
  const isQuarryTicket = itemKey.startsWith('quarry')
  const isSeal = itemKey.includes('seal')
  const isFrame = itemKey.startsWith('frame_')

  const tone = isMakeup
    ? { main: '#22c55e', bright: '#86efac', deep: '#14532d', code: 'MAKEUP' }
    : isBump
      ? { main: '#38bdf8', bright: '#bae6fd', deep: '#0c4a6e', code: 'BOOST' }
      : isHighlight
        ? { main: pal.accent, bright: pal.accentBright, deep: pal.accentDeep, code: 'SPOTLIGHT' }
        : isWheelTicket
          ? { main: '#f5b82e', bright: '#fef08a', deep: '#854d0e', code: 'WHEEL' }
          : isHiLoSkip
            ? { main: '#a78bfa', bright: '#ddd6fe', deep: '#4c1d95', code: 'SKIP' }
            : rarity === 'legendary'
              ? { main: '#f5b82e', bright: '#fef08a', deep: '#854d0e', code: 'RELIC' }
              : rarity === 'rare'
                ? { main: pal.accent, bright: pal.accentBright, deep: pal.accentDeep, code: 'RARE' }
                : { main: '#34d399', bright: '#a7f3d0', deep: '#065f46', code: 'ITEM' }

  const { title: cleanTitle, qty: qtyBadge } = splitItemLabelAndQty(badgeTag)
  const displayTag = cleanTitle.length > 22 ? `${cleanTitle.slice(0, 21)}…` : cleanTitle
  const tagFontSize = displayTag.length > 16 ? 8.5 : displayTag.length > 11 ? 9.5 : 10.5
  const qtyW = Math.max(28, qtyBadge.length * 7 + 14)
  const qtyX = 172 - qtyW
  const ticketPath = buildTicketChassisPath(pal.outerR)

  return (
    <div
      ref={cardRef}
      className={`arc-loot-card-shell is-rarity-${rarity}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="arc-loot-card-3d">
        <svg
          className="arc-loot-item-svg"
          viewBox="0 0 220 156"
          fill="none"
          role="img"
          aria-label={label}
        >
        <defs>
          <clipPath id={`icClip-${uid}`}>
            <path d={ticketPath} />
          </clipPath>
          <linearGradient id={`icBg-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={pal.cardBgA} />
            <stop offset="100%" stopColor={pal.cardBgB} />
          </linearGradient>
          <linearGradient id={`icRim-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={tone.bright} />
            <stop offset="50%" stopColor={tone.main} />
            <stop offset="100%" stopColor={tone.deep} />
          </linearGradient>
          <radialGradient id={`icGlow-${uid}`} cx="50%" cy="48%" r="50%">
            <stop offset="0%" stopColor={tone.main} stopOpacity="0.42" />
            <stop offset="70%" stopColor={tone.main} stopOpacity="0.1" />
            <stop offset="100%" stopColor={tone.main} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`icSheen-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="38%" stopColor="#ffffff" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <radialGradient ref={holoGradRef} id={`icHolo-${uid}`} cx="35%" cy="25%" r="65%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="32%" stopColor="#fef08a" stopOpacity="0.12" />
            <stop offset="60%" stopColor={tone.bright} stopOpacity="0.08" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <pattern id={`icGuil-${uid}`} width="14" height="14" patternUnits="userSpaceOnUse">
            <path d="M7 0L14 7L7 14L0 7Z" stroke={tone.bright} strokeOpacity="0.09" strokeWidth="0.7" />
          </pattern>
          <filter id={`icDrop-${uid}`} x="-18%" y="-18%" width="136%" height="146%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#000000" floodOpacity="0.62" />
          </filter>
        </defs>

        {/* Ambient aura glow behind physical card */}
        <ellipse cx="110" cy="78" rx="96" ry="64" fill={`url(#icGlow-${uid})`} />

        {/* Soft contour-accurate shadow following exact notched chassis */}
        <path d={ticketPath} fill="#050608" filter={`url(#icDrop-${uid})`} />

        {/* Main Collectible Ticket / Pass Chassis Surface (clipped strictly to notched contour) */}
        <g clipPath={`url(#icClip-${uid})`}>
          <path d={ticketPath} fill={`url(#icBg-${uid})`} />

          {/* Fine Swiss Guilloché engraving inside inner frame */}
          <rect x="36" y="24" width="148" height="102" rx={pal.innerR} fill={`url(#icGuil-${uid})`} />

          {/* Diagonal holographic sheen (cleanly clipped at notches & corners) */}
          <polygon points="18,14 118,14 68,136 18,136" fill={`url(#icSheen-${uid})`} />

          {/* Pointer-reactive holographic spotlight clipped strictly inside ticket contour */}
          <rect
            className="arc-loot-holo-rect"
            x="20"
            y="14"
            width="180"
            height="122"
            fill={`url(#icHolo-${uid})`}
          />

          {/* Subtle top bevel glint & bottom thickness edge inside chassis */}
          <rect x="22" y="16" width="176" height="2" fill="#ffffff" fillOpacity="0.14" />
          <rect x="22" y="130" width="176" height="4" fill="#000000" fillOpacity="0.34" />
        </g>

        {/* Metallic Ticket Rim Stroke */}
        <path
          d={ticketPath}
          fill="none"
          stroke={`url(#icRim-${uid})`}
          strokeWidth="2.4"
        />

        {/* Inner metallic security frame (4px clear of side semicircular notches) */}
        <rect
          x="36"
          y="24"
          width="148"
          height="102"
          rx={pal.innerR}
          stroke={tone.bright}
          strokeOpacity="0.34"
          strokeWidth="1"
          strokeDasharray="4 3"
        />

        {/* Four corner precision brass micro-rivets */}
        <circle cx="41" cy="29" r="1.4" fill={tone.bright} fillOpacity="0.7" />
        <circle cx="179" cy="29" r="1.4" fill={tone.bright} fillOpacity="0.7" />
        <circle cx="41" cy="121" r="1.4" fill={tone.bright} fillOpacity="0.7" />
        <circle cx="179" cy="121" r="1.4" fill={tone.bright} fillOpacity="0.7" />

        {/* Left Top Micro-Code & Right Qty Seal (symmetrically clear of corner rivets) */}
        <text
          x="48"
          y="40"
          fill={tone.bright}
          fontSize="8.8"
          fontWeight="700"
          fontFamily="var(--font-mono)"
          letterSpacing="1.4"
        >
          {tone.code}
        </text>
        <rect
          x={qtyX}
          y="29.5"
          width={qtyW}
          height="14.5"
          rx={pal.badgeR}
          fill={tone.main}
          fillOpacity="0.22"
          stroke={tone.bright}
          strokeWidth="1"
        />
        <text
          x={qtyX + qtyW / 2}
          y="40"
          textAnchor="middle"
          fill={tone.bright}
          fontSize="8.8"
          fontWeight="700"
          fontFamily="var(--font-mono)"
        >
          {qtyBadge}
        </text>

        {/* Center Bespoke Item Artwork Emblem */}
        {isMakeup ? (
          /* Calendar Rescue Card with Checkmark Stamp */
          <g transform="translate(82, 48)">
            <rect x="4" y="8" width="48" height="44" rx="4" fill={tone.deep} stroke={tone.bright} strokeWidth="1.8" />
            <rect x="4" y="8" width="48" height="12" rx="3" fill={tone.main} />
            <line x1="16" y1="3" x2="16" y2="12" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="40" y1="3" x2="40" y2="12" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M17 34L25 42L40 26" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ) : isBump ? (
          /* Double-Chevron Rocket Bump Pass */
          <g transform="translate(82, 48)">
            <polygon points="28,4 50,24 41,24 41,50 15,50 15,24 6,24" fill={tone.deep} stroke={tone.bright} strokeWidth="1.8" />
            <path d="M17 31L28 20L39 31" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="square" />
            <path d="M17 42L28 31L39 42" stroke={tone.bright} strokeWidth="3" strokeLinecap="square" />
          </g>
        ) : isHighlight ? (
          /* Glowing 24H Spotlight Prism Card */
          <g transform="translate(82, 47)">
            <polygon points="28,3 35,20 53,27 35,34 28,51 21,34 3,27 21,20" fill={tone.main} stroke="#ffffff" strokeWidth="1.6" />
            <polygon points="28,13 33,24 44,27 33,30 28,41 23,30 12,27 23,24" fill="#ffffff" fillOpacity="0.92" />
            <circle cx="46" cy="11" r="3" fill={tone.bright} />
            <circle cx="11" cy="44" r="2.4" fill={tone.bright} />
          </g>
        ) : isWheelTicket ? (
          /* Horological Golden Wheel Free Pass */
          <g transform="translate(82, 48)">
            <circle cx="28" cy="27" r="23" fill={tone.deep} stroke={tone.bright} strokeWidth="2" />
            <circle cx="28" cy="27" r="14" stroke={tone.main} strokeWidth="1.6" strokeDasharray="4 3" />
            <line x1="28" y1="4" x2="28" y2="50" stroke={tone.bright} strokeOpacity="0.55" strokeWidth="1.2" />
            <line x1="5" y1="27" x2="51" y2="27" stroke={tone.bright} strokeOpacity="0.55" strokeWidth="1.2" />
            <polygon points="28,19 35,27 28,35 21,27" fill="#ffffff" />
          </g>
        ) : isHiLoSkip ? (
          /* Twin-Card Skip Swap Pass */
          <g transform="translate(80, 48)">
            <rect x="6" y="10" width="26" height="36" rx="3" fill={tone.deep} stroke={tone.bright} strokeWidth="1.6" transform="rotate(-10 19 28)" />
            <rect x="26" y="8" width="26" height="36" rx="3" fill={tone.main} stroke="#ffffff" strokeWidth="1.6" transform="rotate(10 39 26)" />
            <path d="M18 28H42M36 22L42 28L36 34" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ) : isQuarryTicket ? (
          /* Quarry Free Pickaxe Voucher */
          <g transform="translate(82, 48)">
            <polygon points="28,6 48,18 44,44 28,52 12,44 8,18" fill={tone.deep} stroke={tone.bright} strokeWidth="1.8" />
            <path d="M19 22C24 16 33 14 40 17M28 19L28 43" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          </g>
        ) : isSeal ? (
          /* Custom Seal Stamp Pass */
          <g transform="translate(82, 48)">
            <rect x="10" y="10" width="36" height="36" fill={tone.deep} stroke={tone.bright} strokeWidth="2" />
            <rect x="16" y="16" width="24" height="24" stroke="#ffffff" strokeWidth="1.6" />
            <polygon points="28,20 35,28 28,36 21,28" fill={tone.bright} />
          </g>
        ) : isFrame ? (
          /* Avatar Frame Corner Relic */
          <g transform="translate(82, 48)">
            <rect x="8" y="8" width="40" height="40" rx="6" fill={tone.deep} stroke={tone.bright} strokeWidth="2.4" />
            <path d="M8 20V8H20M36 8H48V20M48 36V48H36M20 48H8V36" stroke="#ffffff" strokeWidth="3.2" />
          </g>
        ) : (
          /* Generic Shanshi Supply Pass */
          <g transform="translate(82, 48)">
            <polygon points="28,5 49,17 49,39 28,51 7,39 7,17" fill={tone.deep} stroke={tone.bright} strokeWidth="2" />
            <polygon points="28,15 39,28 28,41 17,28" fill={tone.bright} />
          </g>
        )}

        {/* Bottom Item Foil Footer Bar */}
        <line x1="46" y1="107" x2="174" y2="107" stroke={tone.bright} strokeOpacity="0.28" strokeWidth="1" />
        <text
          x="110"
          y="120.5"
          textAnchor="middle"
          fill="#ffffff"
          fontSize={tagFontSize}
          fontWeight="700"
          fontFamily="var(--font-sans)"
          letterSpacing="0.3"
        >
          {displayTag}
        </text>
        </svg>
      </div>
    </div>
  )
}

/**
 * 4-Tier Visual Stone / Crystal / Crown Treasure Artwork for Coin Drops
 * (Pebble Cluster -> Polished Quartz -> Blazing Ore Cluster -> Imperial Crown Monolith)
 */
function CoinTreasureArt({
  amount,
  rarity,
  symbol,
}: {
  amount: number
  rarity: string
  symbol: string
}) {
  const uid = useId().replace(/:/g, '')
  const pal = useLootPalette()

  const tier =
    rarity === 'legendary' || amount >= 100
      ? 'legendary'
      : rarity === 'rare' || amount >= 45
        ? 'rare'
        : amount >= 18
          ? 'quartz'
          : 'pebble'

  const colors =
    tier === 'legendary'
      ? { top: '#fff7cc', mid: '#f5b82e', deep: '#92400e', rim: '#fde047' }
      : tier === 'rare'
        ? { top: '#ffffff', mid: pal.accent, deep: pal.accentDeep, rim: pal.accentBright }
        : tier === 'quartz'
          ? { top: '#e2f5ec', mid: '#5eb89b', deep: '#1e5b48', rim: '#a7f3d0' }
          : { top: '#e4e4e7', mid: '#8e8e98', deep: '#3f3f46', rim: '#d4d4d8' }

  return (
    <div className={`arc-loot-coin-shell is-tier-${tier}`}>
      <svg className="arc-loot-coin-svg" viewBox="0 0 180 156" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={`ctGlow-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={colors.rim} stopOpacity={tier === 'legendary' ? '0.52' : '0.36'} />
            <stop offset="100%" stopColor={colors.rim} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`ctBody-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={colors.top} />
            <stop offset="52%" stopColor={colors.mid} />
            <stop offset="100%" stopColor={colors.deep} />
          </linearGradient>
        </defs>

        <circle cx="90" cy="76" r="68" fill={`url(#ctGlow-${uid})`} />

        {tier === 'pebble' && (
          /* Small Scattered Pebble Shards + Subtle Coin Gleam */
          <g>
            <ellipse cx="90" cy="116" rx="48" ry="10" fill="#000000" fillOpacity="0.45" />
            <polygon points="58,108 66,86 84,82 90,104 72,114" fill={colors.deep} stroke={colors.rim} strokeWidth="1.4" />
            <polygon points="94,108 104,80 124,88 128,108 106,115" fill={colors.mid} stroke={colors.rim} strokeWidth="1.4" />
            <polygon points="74,98 90,62 110,76 104,106 82,108" fill={`url(#ctBody-${uid})`} stroke="#ffffff" strokeWidth="1.5" />
            <polygon points="90,62 84,84 100,84" fill="#ffffff" fillOpacity="0.32" />
          </g>
        )}

        {tier === 'quartz' && (
          /* Polished Faceted Quartz Stone */
          <g>
            <ellipse cx="90" cy="122" rx="44" ry="9" fill="#000000" fillOpacity="0.45" />
            <circle cx="90" cy="74" r="52" stroke={colors.rim} strokeOpacity="0.32" strokeWidth="1" strokeDasharray="5 5" />
            <polygon points="90,26 126,56 116,108 90,120 64,108 54,56" fill={`url(#ctBody-${uid})`} stroke={colors.rim} strokeWidth="2" />
            <polygon points="90,26 126,56 90,68 54,56" fill={colors.top} fillOpacity="0.55" />
            <polygon points="90,68 126,56 116,108 90,120" fill={colors.deep} fillOpacity="0.55" />
            <polygon points="90,54 101,68 90,82 79,68" fill="#ffffff" fillOpacity="0.88" />
          </g>
        )}

        {tier === 'rare' && (
          /* Blazing Multi-Spire Crystal Cluster */
          <g>
            <ellipse cx="90" cy="126" rx="54" ry="10" fill="#000000" fillOpacity="0.5" />
            <circle cx="90" cy="76" r="58" stroke={colors.rim} strokeOpacity="0.42" strokeWidth="1.2" strokeDasharray="7 5" className="arc-quarry-orbit" />
            {/* Left spire */}
            <polygon points="52,48 68,66 64,116 42,104 40,70" fill={colors.deep} stroke={colors.rim} strokeWidth="1.5" />
            {/* Right spire */}
            <polygon points="128,46 140,70 136,106 114,116 112,66" fill={colors.mid} stroke={colors.rim} strokeWidth="1.5" />
            {/* Central dominant crystal spire */}
            <polygon points="90,18 118,52 110,120 90,128 70,120 62,52" fill={`url(#ctBody-${uid})`} stroke="#ffffff" strokeWidth="1.8" />
            <polygon points="90,18 106,52 90,66 74,52" fill="#ffffff" fillOpacity="0.44" />
            <polygon points="90,52 102,68 90,84 78,68" fill="#ffffff" fillOpacity="0.92" />
          </g>
        )}

        {tier === 'legendary' && (
          /* Imperial Crown Golden Monolith with Double Star Orbit */
          <g>
            <ellipse cx="90" cy="130" rx="56" ry="10" fill="#000000" fillOpacity="0.55" />
            <circle cx="90" cy="76" r="62" stroke={colors.rim} strokeOpacity="0.52" strokeWidth="1.4" strokeDasharray="8 5" className="arc-quarry-orbit" />
            <circle cx="90" cy="76" r="50" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
            {/* Crown crest floating above monolith */}
            <polygon points="68,30 76,16 90,26 104,16 112,30 106,36 74,36" fill="#fde047" stroke="#ffffff" strokeWidth="1.3" />
            {/* Grand golden monolith */}
            <polygon points="90,34 128,62 118,116 90,130 62,116 52,62" fill={`url(#ctBody-${uid})`} stroke="#ffffff" strokeWidth="2" />
            <polygon points="90,34 128,62 90,76 52,62" fill="#fffbeb" fillOpacity="0.6" />
            <polygon points="90,76 128,62 118,116 90,130" fill={colors.deep} fillOpacity="0.46" />
            <polygon points="90,58 105,76 90,94 75,76" fill="#ffffff" />
            <polygon points="90,65 98,76 90,87 82,76" fill="#f5b82e" />
          </g>
        )}

        {/* Crisp coin amount pill floating at bottom rim */}
        {amount > 0 && (() => {
          const pillText = `+${amount} ${symbol}`
          const pillW = Math.max(84, Math.min(148, pillText.length * 8.4 + 22))
          return (
            <g transform="translate(90, 140)">
              <rect x={-pillW / 2} y="-12" width={pillW} height="22" rx={pal.pillR} fill="#0b0c10" fillOpacity="0.88" stroke={colors.rim} strokeWidth="1.3" />
              <text
                x="0"
                y="3"
                textAnchor="middle"
                fill={colors.rim}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {pillText}
              </text>
            </g>
          )
        })()}
      </svg>
    </div>
  )
}

/**
 * Hero Stage Display for Revealed Quarry Prize:
 * Renders the ACTUAL item card (Makeup Card / Bump Pass / Highlight Card / etc.),
 * ACTUAL community MedalGlyph emblem, or 4-tier Coin Treasure — never a generic rock!
 */
export function QuarryLootShowcase({
  prize,
  label,
  symbol = 'SS',
}: {
  prize: QuarryDrawResult
  label: string
  symbol?: string
}) {
  const ecoCfg = useEconomyConfig()

  if (prize.kind === 'medal' || prize.medalWon) {
    const medalKey = resolveMedalKey(prize)
    const cfgMedal = ecoCfg?.medals?.find(m => m.key === medalKey)
    return (
      <div className={`arc-loot-medal-stage is-rarity-${prize.rarity}`}>
        <div className="arc-loot-medal-halo" aria-hidden="true" />
        <div className="arc-loot-medal-ring is-outer" aria-hidden="true" />
        <div className="arc-loot-medal-ring is-inner" aria-hidden="true" />
        <div className="arc-loot-medal-pedestal">
          <MedalGlyph
            medalKey={medalKey || 'm_code_master'}
            iconKey={cfgMedal?.iconKey || medalKey || 'm_code_master'}
            chassis={cfgMedal?.chassis || 'octagon'}
            tier={cfgMedal?.tier || 'gold'}
            size={136}
          />
        </div>
      </div>
    )
  }

  if (prize.kind === 'item' || prize.itemWon) {
    const itemKey = resolveItemKey(prize)
    return (
      <PhysicalItemCardArt
        itemKey={itemKey}
        rarity={prize.rarity}
        label={label}
        badgeTag={label}
      />
    )
  }

  return (
    <CoinTreasureArt
      amount={resolveCoinAmount(prize)}
      rarity={prize.rarity}
      symbol={symbol}
    />
  )
}

/**
 * Compact 22px Prize-Specific Icon for the Quarry Odds Codex & Recent Pulls Drawer
 */
export function QuarryPrizeMiniGlyph({ prize }: { prize: QuarryPrizeConfig | QuarryDrawResult }) {
  const ecoCfg = useEconomyConfig()

  if (prize.kind === 'medal' || ('medalWon' in prize && prize.medalWon)) {
    const medalKey = resolveMedalKey(prize)
    const cfgMedal = ecoCfg?.medals?.find(m => m.key === medalKey)
    return (
      <span className="arc-codex-mini-icon is-medal" aria-hidden="true">
        <MedalGlyph
          medalKey={medalKey || 'm_code_master'}
          iconKey={cfgMedal?.iconKey || medalKey || 'm_code_master'}
          chassis={cfgMedal?.chassis || 'octagon'}
          tier={cfgMedal?.tier || 'gold'}
          size={20}
        />
      </span>
    )
  }

  if (prize.kind === 'item' || ('itemWon' in prize && prize.itemWon)) {
    const itemKey = resolveItemKey(prize)
    const icon =
      itemKey.startsWith('frame_') ? <FrameCornerIcon size={13} />
      : itemKey.startsWith('bump') ? <BumpUpIcon size={13} />
      : itemKey.startsWith('highlight') || itemKey.includes('promo') ? <SparkHighlightIcon size={13} />
      : itemKey.startsWith('makeup') || itemKey.includes('checkin') ? <CheckIcon size={13} />
      : itemKey.includes('double_checkin') || itemKey.includes('cap_boost') ? <DewBoostIcon size={13} />
      : itemKey.includes('seal') ? <SealStampIcon size={13} />
      : itemKey.startsWith('quarry') ? <MinePickIcon size={13} />
      : itemKey.startsWith('wheel') ? <FortuneWheelIcon size={13} />
      : itemKey.startsWith('hilo') ? <HiLoScaleIcon size={13} />
      : itemKey.startsWith('codebreaker') ? <CipherLockIcon size={13} />
      : itemKey.includes('arcade') ? <ArcadeGridIcon size={13} />
      : itemKey.includes('reset') ? <RefreshIcon size={13} />
      : itemKey.includes('invite') ? <LinkChainIcon size={13} />
      : itemKey.includes('username') ? <UserIcon size={13} />
      : <ResourceBoxIcon size={13} />

    return (
      <span className={`arc-codex-mini-icon is-item is-rarity-${prize.rarity}`} aria-hidden="true">
        {icon}
      </span>
    )
  }

  return (
    <span className={`arc-codex-mini-icon is-coins is-rarity-${prize.rarity}`} aria-hidden="true">
      <ShanshiCoinIcon size={13} />
    </span>
  )
}
