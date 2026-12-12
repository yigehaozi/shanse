import { useId } from 'react'
import { useThemeSkin } from '../hooks/useTheme'

/**
 * 100% bespoke Swiss geometric SVG artwork for the 6 Shanshi Arcade cabinets.
 * Dynamically adapts its accent palette to all 3 site skins (`swiss`, `minimal`, `paper`).
 * Zero third-party icons, zero emoji, zero Unicode pseudo-icons.
 */

function useArcadePalette() {
  const skin = useThemeSkin()
  if (skin === 'minimal') {
    return {
      bright: '#91a7ff',
      mid: '#5c7cfa',
      deep: '#364fc7',
      glow: 'rgba(116, 143, 252, 0.42)',
      gemTop: '#a5d8ff',
      gemMid: '#4dabf7',
      gemDeep: '#1971c2',
    }
  }
  if (skin === 'paper') {
    return {
      bright: '#74d0af',
      mid: '#409c7e',
      deep: '#245e4b',
      glow: 'rgba(88, 179, 146, 0.4)',
      gemTop: '#96f2d7',
      gemMid: '#38a883',
      gemDeep: '#1b5a45',
    }
  }
  return {
    bright: '#ff8a50',
    mid: '#ff4d00',
    deep: '#b83200',
    glow: 'rgba(255, 77, 0, 0.44)',
    gemTop: '#ffd166',
    gemMid: '#ff6b2b',
    gemDeep: '#c83400',
  }
}

/** Multi-faceted Ore Monolith / Treasure Crystal for Quarry Blind Box */
export function QuarryCrystalArt({
  size = 148,
  rarity,
  hintRarity,
  crackStage = 0,
  cracking = false,
  opened = false,
}: {
  size?: number
  rarity?: 'common' | 'uncommon' | 'rare' | 'legendary' | string
  hintRarity?: 'common' | 'uncommon' | 'rare' | 'legendary' | string
  crackStage?: 0 | 1 | 2 | 3
  cracking?: boolean
  opened?: boolean
}) {
  const uid = useId().replace(/:/g, '')
  const pal = useArcadePalette()

  const tier =
    rarity === 'legendary'
      ? { top: '#fff1b8', mid: '#f5b82e', deep: '#9e6204', rim: '#ffe07d' }
      : rarity === 'rare'
        ? { top: '#c5d8ff', mid: pal.mid, deep: pal.deep, rim: pal.bright }
        : rarity === 'uncommon'
          ? { top: '#b2f2bb', mid: '#2f9e44', deep: '#175924', rim: '#69db7c' }
          : opened
            ? { top: '#e4e4e7', mid: '#9ca3af', deep: '#4b5563', rim: '#d4d4d8' }
            : { top: '#52525b', mid: '#27272a', deep: '#121215', rim: pal.mid }

  // Anticipation light leaking out through cracks on strike 2+
  const leakColor =
    hintRarity === 'legendary'
      ? '#fde047'
      : hintRarity === 'rare'
        ? pal.bright
        : hintRarity === 'uncommon'
          ? '#6ee7b7'
          : '#e4e4e7'

  return (
    <svg
      className={`arc-quarry-art${cracking ? ' is-cracking' : ''}${opened ? ' is-opened' : ''}${
        crackStage > 0 ? ` is-crack-${crackStage}` : ''
      }`}
      width={size}
      height={size}
      viewBox="0 0 132 132"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`qTop-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={tier.top} />
          <stop offset="100%" stopColor={tier.mid} />
        </linearGradient>
        <linearGradient id={`qRight-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={tier.mid} />
          <stop offset="100%" stopColor={tier.deep} />
        </linearGradient>
        <radialGradient id={`qAura-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={tier.rim} stopOpacity={opened ? '0.45' : '0.26'} />
          <stop offset="100%" stopColor={tier.rim} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ambient radial spotlight */}
      <circle cx="66" cy="66" r="58" fill={`url(#qAura-${uid})`} />
      {/* Precision orbital scanner ring */}
      <circle
        cx="66"
        cy="66"
        r="52"
        stroke={tier.rim}
        strokeOpacity="0.34"
        strokeWidth="1"
        strokeDasharray="6 6"
        className="arc-quarry-orbit"
      />
      <circle cx="66" cy="66" r="44" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />

      {/* Four cardinal calibration ticks */}
      <line x1="66" y1="7" x2="66" y2="16" stroke={tier.rim} strokeWidth="1.5" />
      <line x1="66" y1="116" x2="66" y2="125" stroke={tier.rim} strokeWidth="1.5" />
      <line x1="7" y1="66" x2="16" y2="66" stroke={tier.rim} strokeWidth="1.5" />
      <line x1="116" y1="66" x2="125" y2="66" stroke={tier.rim} strokeWidth="1.5" />

      {/* Main Faceted Geometric Monolith */}
      <g className="arc-quarry-gem">
        {/* Top crown facets */}
        <polygon points="66,22 98,46 66,58 34,46" fill={`url(#qTop-${uid})`} />
        {/* Left mid facet */}
        <polygon points="34,46 66,58 66,108 40,86" fill={tier.mid} />
        {/* Right deep facet */}
        <polygon points="98,46 92,86 66,108 66,58" fill={`url(#qRight-${uid})`} />
        {/* Specular highlight triangle */}
        <polygon points="66,22 50,46 66,58" fill="#ffffff" fillOpacity={opened ? '0.28' : '0.12'} />
        {/* Outer architectural wireframe */}
        <polygon
          points="66,22 98,46 92,86 66,108 40,86 34,46"
          stroke={tier.rim}
          strokeWidth="1.6"
          strokeLinejoin="miter"
        />
        <polyline
          points="34,46 66,58 98,46"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.2"
          strokeLinejoin="miter"
        />
        <line x1="66" y1="58" x2="66" y2="108" stroke="rgba(255,255,255,0.34)" strokeWidth="1.2" />

        {/* Glowing energy core fissure + progressive crack propagation */}
        {!opened ? (
          <g>
            <polygon
              points="66,46 75,58 66,70 57,58"
              fill={crackStage >= 2 ? leakColor : pal.mid}
              stroke="#ffffff"
              strokeWidth="1"
            />
            <polyline
              points="52,65 57,58 66,70 75,58 80,68"
              stroke={crackStage >= 2 ? leakColor : pal.bright}
              strokeWidth={crackStage >= 2 ? '2.1' : '1.3'}
              strokeOpacity="0.92"
            />
            {crackStage >= 1 && (
              <g stroke={crackStage >= 2 ? leakColor : '#ffffff'} strokeWidth="1.8" strokeLinecap="square">
                <polyline points="66,26 60,39 67,48 56,56 44,50" />
                <polyline points="64,70 55,82 47,89" />
              </g>
            )}
            {crackStage >= 2 && (
              <g stroke={leakColor} strokeWidth="2.2" strokeLinecap="square">
                <polyline points="72,32 82,44 74,57 88,63 94,58" />
                <polyline points="68,68 79,79 86,87" />
                {/* Anticipation light rays peeking out from internal fissures */}
                <line x1="66" y1="58" x2="26" y2="38" strokeOpacity="0.48" strokeWidth="3" />
                <line x1="66" y1="58" x2="106" y2="42" strokeOpacity="0.48" strokeWidth="3" />
                <line x1="66" y1="58" x2="66" y2="12" strokeOpacity="0.55" strokeWidth="3.5" />
              </g>
            )}
          </g>
        ) : (
          <g>
            <polygon points="66,42 78,58 66,74 54,58" fill="#ffffff" fillOpacity="0.88" />
            <polygon points="66,48 73,58 66,68 59,58" fill={tier.mid} />
          </g>
        )}
      </g>

      {/* Energy shards on open or strike */}
      {(opened || cracking || crackStage >= 1) && (
        <g className="arc-quarry-shards" fill={opened ? tier.rim : crackStage >= 2 ? leakColor : tier.rim}>
          <polygon points="24,28 31,32 26,37" />
          <polygon points="108,28 101,33 106,38" />
          <polygon points="22,98 30,94 27,103" />
          <polygon points="110,98 102,94 105,103" />
        </g>
      )}
    </svg>
  )
}

/** Faceted Luminous Shanshi Crystal for Safe Mines Tile (Evolves across 3 visual tiers as streak grows) */
export function MineGemArt({ size = 28, tier = 1 }: { size?: number; tier?: 1 | 2 | 3 }) {
  const uid = useId().replace(/:/g, '')
  const pal = useArcadePalette()
  const top = tier === 3 ? '#fff7cc' : pal.gemTop
  const mid = tier === 3 ? '#f5b82e' : tier === 2 ? pal.bright : pal.gemMid
  const deep = tier === 3 ? '#92400e' : pal.gemDeep

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={`arc-mine-gem-svg is-tier-${tier}`}>
      <defs>
        <linearGradient id={`mgA-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={top} />
          <stop offset="55%" stopColor={mid} />
          <stop offset="100%" stopColor={deep} />
        </linearGradient>
      </defs>
      {tier >= 2 && (
        <>
          <polygon points="7,11 11,16 9,26 4,21" fill={deep} stroke={top} strokeWidth="0.9" strokeOpacity="0.7" />
          <polygon points="25,11 28,21 23,26 21,16" fill={mid} stroke={top} strokeWidth="0.9" strokeOpacity="0.7" />
        </>
      )}
      <polygon points="16,3 27,12 22,28 10,28 5,12" fill={`url(#mgA-${uid})`} stroke="#ffffff" strokeWidth="1.2" strokeLinejoin="miter" />
      <polygon points="16,3 22,12 16,17 10,12" fill="#ffffff" fillOpacity="0.36" />
      <polyline points="5,12 16,17 27,12" stroke="rgba(255,255,255,0.65)" strokeWidth="1.1" />
      <line x1="16" y1="17" x2="16" y2="28" stroke="rgba(255,255,255,0.48)" strokeWidth="1.1" />
      <polygon points="16,10.5 19.2,14 16,17.5 12.8,14" fill="#ffffff" fillOpacity="0.92" />
      {tier === 3 && (
        <g stroke="#fde047" strokeWidth="1.2">
          <line x1="16" y1="0.8" x2="16" y2="2.4" />
          <line x1="27.5" y1="6.5" x2="29.5" y2="5" />
          <line x1="4.5" y1="6.5" x2="2.5" y2="5" />
        </g>
      )}
    </svg>
  )
}

/** Spiked Naval / Tactical Mine Glyph for Mines Hazard Tile */
export function MineBombArt({ size = 28, detonated = false }: { size?: number; detonated?: boolean }) {
  const core = detonated ? '#ffffff' : '#f87171'
  const shell = detonated ? '#1c0a0a' : '#27272a'
  const spike = detonated ? '#ffe066' : '#ef4444'
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="arc-mine-bomb-svg">
      {/* 8 cardinal & diagonal spikes */}
      <g stroke={spike} strokeWidth="2.2" strokeLinecap="square">
        <line x1="16" y1="3" x2="16" y2="8" />
        <line x1="16" y1="24" x2="16" y2="29" />
        <line x1="3" y1="16" x2="8" y2="16" />
        <line x1="24" y1="16" x2="29" y2="16" />
        <line x1="6.8" y1="6.8" x2="10.4" y2="10.4" />
        <line x1="21.6" y1="21.6" x2="25.2" y2="25.2" />
        <line x1="25.2" y1="6.8" x2="21.6" y2="10.4" />
        <line x1="10.4" y1="21.6" x2="6.8" y2="25.2" />
      </g>
      {/* Armored octagonal casing */}
      <polygon
        points="12,7 20,7 25,12 25,20 20,25 12,25 7,20 7,12"
        fill={shell}
        stroke={spike}
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      {/* Glowing detonator core */}
      <polygon points="16,11.5 20.5,16 16,20.5 11.5,16" fill={core} />
      {detonated && <circle cx="16" cy="16" r="14" stroke="#ffe066" strokeWidth="1" strokeDasharray="3 3" />}
    </svg>
  )
}

/** Tactile Directional Wing Arrow for Hi-Lo Arena (Zero Unicode Arrows) */
export function HiLoWingArrow({ dir, size = 20 }: { dir: 'up' | 'down'; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="arc-hilo-arrow-svg"
    >
      {dir === 'up' ? (
        <>
          <polygon points="10,2.5 17.5,11 13,11 13,17.5 7,17.5 7,11 2.5,11" fill="currentColor" />
        </>
      ) : (
        <>
          <polygon points="10,17.5 17.5,9 13,9 13,2.5 7,2.5 7,9 2.5,9" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

/** Precision Backspace Vector Glyph for Codebreaker Mechanical Keypad */
export function KeypadBackspaceGlyph({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M5.5 3.5H14V12.5H5.5L2 8L5.5 3.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      <path
        d="M7.8 6L11.2 10M11.2 6L7.8 10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
    </svg>
  )
}

/** Precision Poker Chip Emblem for Bet Controls */
export function ChipEmblem({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="8" cy="8" r="3.4" stroke="currentColor" strokeWidth="1.1" strokeDasharray="2 1.8" />
      <line x1="8" y1="1.5" x2="8" y2="3.5" stroke="currentColor" strokeWidth="1.5" />
      <line x1="8" y1="12.5" x2="8" y2="14.5" stroke="currentColor" strokeWidth="1.5" />
      <line x1="1.5" y1="8" x2="3.5" y2="8" stroke="currentColor" strokeWidth="1.5" />
      <line x1="12.5" y1="8" x2="14.5" y2="8" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

/** Enter Fullscreen Four-Corner Expand Glyph */
export function FullscreenEnterIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2.5 6V2.5H6M10 2.5H13.5V6M13.5 10V13.5H10M6 13.5H2.5V10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  )
}

/** Exit Fullscreen Four-Corner Collapse Glyph */
export function FullscreenExitIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10H13.5M2.5 10H6V13.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  )
}

/** Drop Odds / Codex List Glyph */
export function DrawerCodexIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2.2" y="2.5" width="11.6" height="11" stroke="currentColor" strokeWidth="1.4" />
      <line x1="5" y1="6" x2="11" y2="6" stroke="currentColor" strokeWidth="1.4" />
      <line x1="5" y1="9" x2="9.5" y2="9" stroke="currentColor" strokeWidth="1.4" />
      <line x1="5" y1="11.5" x2="8" y2="11.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

/** Leaderboard / Trophy Bars Glyph */
export function DrawerBoardIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="8" width="3.2" height="5.5" stroke="currentColor" strokeWidth="1.4" />
      <rect x="6.4" y="3" width="3.2" height="10.5" stroke="currentColor" strokeWidth="1.4" />
      <rect x="10.8" y="6" width="3.2" height="7.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

/** Animated Industrial Quarry Pickaxe SVG for Manual/Auto Rock Striking */
export function PickaxeToolSvg({ size = 76, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  const pal = useArcadePalette()
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      className={`arc-pickaxe-svg${className ? ` ${className}` : ''}`}
    >
      <defs>
        <linearGradient id={`pxBlade-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f4f4f5" />
          <stop offset="50%" stopColor="#a1a1aa" />
          <stop offset="100%" stopColor="#3f3f46" />
        </linearGradient>
        <linearGradient id={`pxHandle-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#b47b44" />
          <stop offset="100%" stopColor="#5c3a1e" />
        </linearGradient>
      </defs>
      {/* Shaft handle */}
      <path
        d="M27 25L65 63L59 69L21 31Z"
        fill={`url(#pxHandle-${uid})`}
        stroke="#18181b"
        strokeWidth="1.6"
        strokeLinejoin="miter"
      />
      {/* Grip bands */}
      <line x1="48" y1="52" x2="54" y2="46" stroke={pal.bright} strokeWidth="2.2" />
      <line x1="53" y1="57" x2="59" y2="51" stroke={pal.bright} strokeWidth="2.2" />
      {/* Forged steel dual-tip pick head */}
      <path
        d="M11 45C15 30 25 18 42 12L46 18C35 24 27 32 21 44L11 45Z"
        fill={`url(#pxBlade-${uid})`}
        stroke="#ffffff"
        strokeWidth="1.2"
        strokeLinejoin="miter"
      />
      {/* Center collar */}
      <rect
        x="21"
        y="20"
        width="11"
        height="11"
        transform="rotate(45 26.5 25.5)"
        fill={pal.mid}
        stroke="#ffffff"
        strokeWidth="1.2"
      />
    </svg>
  )
}

/** Rotating Tactical Sonar Drill Icon while Probing a Mines Tile */
export function MineDrillGlyph({ size = 28 }: { size?: number }) {
  const pal = useArcadePalette()
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="arc-drill-svg">
      <circle cx="16" cy="16" r="12" stroke={pal.bright} strokeWidth="1.4" strokeDasharray="5 4" />
      <circle cx="16" cy="16" r="6.5" stroke="#ffffff" strokeWidth="1.3" strokeOpacity="0.8" />
      <polygon points="16,6 19,16 16,26 13,16" fill={pal.mid} />
      <polygon points="6,16 16,13 26,16 16,19" fill="#ffffff" fillOpacity="0.88" />
    </svg>
  )
}

/** Club Felt Physical Casino Chip Stack for Blackjack & Hi-Lo Tables (Denomination-Colored) */
export function PokerChipStackSvg({
  stacks = 1,
  bet,
  symbol = 'SS',
}: {
  stacks?: 1 | 2
  bet: number
  symbol?: string
}) {
  const pal = useArcadePalette()
  const layers = bet >= 50 ? 4 : bet >= 20 ? 3 : 2
  const chipColor =
    bet >= 50
      ? { top: '#27272a', side: '#141418', rim: '#fde047' }
      : bet >= 20
        ? { top: pal.mid, side: pal.deep, rim: '#fef08a' }
        : { top: '#16a34a', side: '#14532d', rim: '#bbf7d0' }

  const renderStack = (ox: number) => (
    <g transform={`translate(${ox}, 0)`}>
      {Array.from({ length: layers }).map((_, i) => {
        const cy = 24 - i * 4.5
        return (
          <g key={i}>
            <ellipse cx="18" cy={cy + 2} rx="14" ry="5.5" fill="#090a0d" />
            <ellipse cx="18" cy={cy} rx="14" ry="5.5" fill={i === layers - 1 ? chipColor.top : chipColor.side} stroke={chipColor.rim} strokeWidth="1.15" />
            <ellipse cx="18" cy={cy} rx="8.5" ry="3.2" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="0.9" strokeDasharray="3 2" />
          </g>
        )
      })}
    </g>
  )
  return (
    <div className="arc-felt-chip-pot eco-num" aria-label={`${bet} ${symbol}`}>
      <svg width={stacks === 2 ? 64 : 38} height="32" viewBox={`0 0 ${stacks === 2 ? 64 : 38} 32`} fill="none" aria-hidden="true">
        {renderStack(1)}
        {stacks === 2 && renderStack(26)}
      </svg>
      <span className="arc-felt-chip-pot-val">
        {bet} {symbol}
      </span>
    </div>
  )
}

/** Mechanical Vault Lock Core Emblem for Codebreaker Header (Reacts to filledCount 0..4 & status) */
export function VaultLockCoreGlyph({
  status = 'idle',
  filledCount = 0,
  size = 48,
}: {
  status?: 'idle' | 'active' | 'scanning' | 'won' | 'lost'
  filledCount?: number
  size?: number
}) {
  const pal = useArcadePalette()
  const ringColor =
    status === 'won'
      ? '#34d399'
      : status === 'lost'
        ? '#ef4444'
        : status === 'scanning'
          ? '#fde047'
          : status === 'active'
            ? pal.bright
            : 'rgba(255,255,255,0.36)'

  const clamped = Math.max(0, Math.min(4, filledCount))
  const dialRot = status === 'won' ? 180 : clamped * 45

  // 4 Quadrant Lock Arcs (Top-Right, Bottom-Right, Bottom-Left, Top-Left)
  const quadArcs = [
    'M 26 4.5 A 19.5 19.5 0 0 1 43.5 22',
    'M 43.5 26 A 19.5 19.5 0 0 1 26 43.5',
    'M 22 43.5 A 19.5 19.5 0 0 1 4.5 26',
    'M 4.5 22 A 19.5 19.5 0 0 1 22 4.5',
  ]

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={`arc-vault-dial is-${status}`}
    >
      {/* Brushed titanium outer casing */}
      <circle cx="24" cy="24" r="22.5" fill="rgba(8, 10, 14, 0.72)" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
      {/* 4 sequential digit-lock quadrant indicator arcs */}
      {quadArcs.map((d, idx) => {
        const lit = status === 'won' || status === 'scanning' || idx < clamped
        return (
          <path
            key={idx}
            d={d}
            stroke={lit ? ringColor : 'rgba(255,255,255,0.14)'}
            strokeWidth={lit ? '2.4' : '1.4'}
            strokeLinecap="square"
          />
        )
      })}
      {/* Rotating precision tumbler core */}
      <g
        className="arc-vault-dial-rotor"
        style={{
          transform: `rotate(${dialRot}deg)`,
          transformOrigin: '24px 24px',
        }}
      >
        <circle cx="24" cy="24" r="14.5" fill="rgba(16, 18, 24, 0.88)" stroke={ringColor} strokeWidth="1.3" strokeOpacity="0.82" />
        <circle cx="24" cy="24" r="10.5" stroke="rgba(255,255,255,0.22)" strokeWidth="0.9" strokeDasharray="2 3" />
        <line x1="24" y1="6.5" x2="24" y2="11.5" stroke={ringColor} strokeWidth="2" />
        <line x1="24" y1="36.5" x2="24" y2="41.5" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <line x1="6.5" y1="24" x2="11.5" y2="24" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
        <line x1="36.5" y1="24" x2="41.5" y2="24" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
      </g>
      {status === 'won' ? (
        <path d="M17.5 24.5L22 29L31 19.5" stroke="#34d399" strokeWidth="2.8" strokeLinecap="square" strokeLinejoin="miter" />
      ) : status === 'lost' ? (
        <path d="M18.5 18.5L29.5 29.5M29.5 18.5L18.5 29.5" stroke="#ef4444" strokeWidth="2.6" strokeLinecap="square" />
      ) : (
        <>
          <circle cx="24" cy="24" r="5" fill={ringColor} fillOpacity="0.2" stroke={ringColor} strokeWidth="1.4" />
          <circle cx="24" cy="24" r="2" fill={ringColor} />
        </>
      )}
    </svg>
  )
}

/** Perspective Octagonal Obsidian & Brass Extraction Pedestal Altar for Quarry Blind Box */
export function QuarryAltarPedestal({
  rarity,
  active = false,
}: {
  rarity?: 'common' | 'uncommon' | 'rare' | 'legendary' | string
  active?: boolean
}) {
  const uid = useId().replace(/:/g, '')
  const pal = useArcadePalette()
  const glow =
    rarity === 'legendary'
      ? { main: '#f5b82e', bright: '#fef08a' }
      : rarity === 'rare'
        ? { main: pal.mid, bright: pal.bright }
        : rarity === 'uncommon'
          ? { main: '#34d399', bright: '#a7f3d0' }
          : active
            ? { main: pal.mid, bright: pal.bright }
            : { main: 'rgba(255,255,255,0.4)', bright: 'rgba(255,255,255,0.75)' }

  return (
    <div className={`arc-quarry-pedestal${rarity ? ` is-rarity-${rarity}` : ''}${active ? ' is-active' : ''}`} aria-hidden="true">
      <svg className="arc-quarry-pedestal-svg" viewBox="0 0 320 74" fill="none">
        <defs>
          <radialGradient id={`pedGlow-${uid}`} cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor={glow.bright} stopOpacity="0.46" />
            <stop offset="58%" stopColor={glow.main} stopOpacity="0.16" />
            <stop offset="100%" stopColor={glow.main} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`pedMetal-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2c2e38" />
            <stop offset="48%" stopColor="#171920" />
            <stop offset="100%" stopColor="#090a0e" />
          </linearGradient>
          <linearGradient id={`pedRim-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(255,255,255,0.06)" />
            <stop offset="50%" stopColor={glow.bright} stopOpacity="0.72" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.06)" />
          </linearGradient>
        </defs>

        {/* Ground contact drop shadow */}
        <ellipse cx="160" cy="60" rx="146" ry="12" fill="#000000" fillOpacity="0.62" />

        {/* Sculpted octagonal brushed titanium plinth body */}
        <polygon
          points="56,28 264,28 296,46 264,62 56,62 24,46"
          fill={`url(#pedMetal-${uid})`}
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1.2"
        />
        {/* Top beveled stage plate */}
        <polygon
          points="70,20 250,20 282,36 250,50 70,50 38,36"
          fill="#12141b"
          stroke={`url(#pedRim-${uid})`}
          strokeWidth="1.4"
        />

        {/* Ambient energy glow pool on altar deck */}
        <ellipse cx="160" cy="34" rx="110" ry="18" fill={`url(#pedGlow-${uid})`} />

        {/* Concentric calibration target rings */}
        <ellipse cx="160" cy="34" rx="92" ry="12.5" stroke={glow.bright} strokeOpacity="0.45" strokeWidth="1" strokeDasharray="6 5" />
        <ellipse cx="160" cy="34" rx="58" ry="7.8" stroke={glow.main} strokeOpacity="0.68" strokeWidth="1.2" />

        {/* Four precision mechanical corner clamps */}
        <polygon points="62,36 74,31 79,34 67,39" fill="#3f4250" stroke={glow.bright} strokeWidth="0.9" strokeOpacity="0.7" />
        <polygon points="258,36 246,31 241,34 253,39" fill="#3f4250" stroke={glow.bright} strokeWidth="0.9" strokeOpacity="0.7" />
        <line x1="160" y1="19" x2="160" y2="24" stroke={glow.bright} strokeWidth="1.4" strokeOpacity="0.7" />
        <line x1="160" y1="45" x2="160" y2="51" stroke={glow.bright} strokeWidth="1.4" strokeOpacity="0.7" />

        {/* Center illuminated emitter slot */}
        <ellipse cx="160" cy="34" rx="22" ry="3.2" fill={glow.bright} fillOpacity="0.34" />
      </svg>
    </div>
  )
}

/** Turbo Speed Lightning Bolt Glyph for Arcade HUD */
export function TurboBoltIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <polygon
        points="9.4,1.5 3.4,9.1 7.6,9.1 6.6,14.5 12.6,6.9 8.4,6.9"
        fill="currentColor"
      />
    </svg>
  )
}
