import { useId, type CSSProperties } from 'react'
import { useThemeSkin } from '../hooks/useTheme'
import type { PlayingCard } from './economyApi'

interface SwissPlayingCardProps {
  card: PlayingCard
  size?: 'sm' | 'md' | 'lg'
  badge?: string
  status?: 'win' | 'loss' | 'skip' | 'start'
  className?: string
  /** Trigger 3D Y-axis card flip entrance (dealer hole-card reveal & Hi-Lo reveal) */
  flipReveal?: boolean
  /** Optional staggered choreographed deal delay (ms) */
  dealDelayMs?: number
}

/** 100% hand-drawn sharp-edged geometric suit glyph (zero Unicode suits, CSS-scalable in fullscreen) */
function SuitGlyph({
  suit,
  size,
  role,
}: {
  suit: NonNullable<PlayingCard['suit']>
  size: number
  role: 'corner' | 'center'
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      className={`eco-card-suit-svg is-${role}`}
    >
      {suit === 'diamonds' && <polygon points="8,1.3 14.2,8 8,14.7 1.8,8" />}
      {suit === 'hearts' && <polygon points="8,14.3 1.7,7.4 1.7,3.9 4.8,2.1 8,5.1 11.2,2.1 14.3,3.9 14.3,7.4" />}
      {suit === 'spades' && (
        <polygon points="8,1.5 14.1,8.6 11.5,11.2 8.9,9.8 8.9,12.3 11.3,14.3 4.7,14.3 7.1,12.3 7.1,9.8 4.5,11.2 1.9,8.6" />
      )}
      {suit === 'clubs' && (
        <>
          <polygon points="8,1.5 11.1,4.6 8,7.5 4.9,4.6" />
          <polygon points="4.4,5.8 7.4,8.6 4.4,11.4 1.5,8.6" />
          <polygon points="11.6,5.8 14.5,8.6 11.6,11.4 8.6,8.6" />
          <polygon points="7.1,8.2 8.9,8.2 8.9,12.4 11.3,14.3 4.7,14.3 7.1,12.4" />
        </>
      )}
    </svg>
  )
}

/** Inline suit path geometry for embedding inside bespoke Court / Ace centerpiece SVGs */
function SuitPathInBox({ suit, cx, cy, scale = 1, fill }: { suit: NonNullable<PlayingCard['suit']>; cx: number; cy: number; scale?: number; fill: string }) {
  return (
    <g transform={`translate(${cx}, ${cy}) scale(${scale}) translate(-8, -8)`} fill={fill}>
      {suit === 'diamonds' && <polygon points="8,1.3 14.2,8 8,14.7 1.8,8" />}
      {suit === 'hearts' && <polygon points="8,14.3 1.7,7.4 1.7,3.9 4.8,2.1 8,5.1 11.2,2.1 14.3,3.9 14.3,7.4" />}
      {suit === 'spades' && (
        <polygon points="8,1.5 14.1,8.6 11.5,11.2 8.9,9.8 8.9,12.3 11.3,14.3 4.7,14.3 7.1,12.3 7.1,9.8 4.5,11.2 1.9,8.6" />
      )}
      {suit === 'clubs' && (
        <>
          <polygon points="8,1.5 11.1,4.6 8,7.5 4.9,4.6" />
          <polygon points="4.4,5.8 7.4,8.6 4.4,11.4 1.5,8.6" />
          <polygon points="11.6,5.8 14.5,8.6 11.6,11.4 8.6,8.6" />
          <polygon points="7.1,8.2 8.9,8.2 8.9,12.4 11.3,14.3 4.7,14.3 7.1,12.4" />
        </>
      )}
    </g>
  )
}

/** Watchmaker Guilloché Luxury Card Back (Theme-Aware across Swiss / Minimal / Paper) */
function HorologicalCardBackSvg({ compact = false }: { compact?: boolean }) {
  const uid = useId().replace(/:/g, '')
  const skin = useThemeSkin()
  const pal =
    skin === 'minimal'
      ? { bgA: '#162241', bgB: '#0c1326', foil: '#91a7ff', gold: '#cbd5e1', core: '#5c7cfa' }
      : skin === 'paper'
        ? { bgA: '#172b24', bgB: '#0d1915', foil: '#d9a441', gold: '#6cc8a7', core: '#409c7e' }
        : { bgA: '#1c1918', bgB: '#0f0e0e', foil: '#d9a441', gold: '#ff7033', core: '#ff4d00' }

  return (
    <svg
      className="eco-card-back-svg"
      viewBox="0 0 100 140"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`cbBg-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={pal.bgA} />
          <stop offset="100%" stopColor={pal.bgB} />
        </linearGradient>
        <pattern id={`cbGuil-${uid}`} width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M6 0L12 6L6 12L0 6Z" stroke={pal.foil} strokeOpacity="0.18" strokeWidth="0.6" />
          <circle cx="6" cy="6" r="0.8" fill={pal.foil} fillOpacity="0.24" />
        </pattern>
      </defs>

      {/* Base dark lacquer panel */}
      <rect x="0" y="0" width="100" height="140" fill={`url(#cbBg-${uid})`} />

      {/* Fine diamond guilloché engraving */}
      <rect x="8" y="8" width="84" height="124" fill={`url(#cbGuil-${uid})`} />

      {/* Outer & inner gold/foil double framing with chamfer corners */}
      <rect x="5" y="5" width="90" height="130" stroke={pal.foil} strokeOpacity="0.72" strokeWidth="1" />
      <rect x="9" y="9" width="82" height="122" stroke={pal.foil} strokeOpacity="0.32" strokeWidth="0.75" />

      {/* Corner architectural rivets */}
      <polygon points="12,12 15,15 12,18 9,15" fill={pal.foil} fillOpacity="0.65" />
      <polygon points="88,12 91,15 88,18 85,15" fill={pal.foil} fillOpacity="0.65" />
      <polygon points="12,122 15,125 12,128 9,125" fill={pal.foil} fillOpacity="0.65" />
      <polygon points="88,122 91,125 88,128 85,125" fill={pal.foil} fillOpacity="0.65" />

      {/* Center Horological Compass-Rose & Shanshi Mountain Medallion */}
      <g transform="translate(50, 70)">
        {!compact && (
          <>
            <line x1="0" y1="-44" x2="0" y2="-28" stroke={pal.foil} strokeOpacity="0.52" strokeWidth="0.9" />
            <line x1="0" y1="28" x2="0" y2="44" stroke={pal.foil} strokeOpacity="0.52" strokeWidth="0.9" />
            <polygon points="0,-46 3,-42 0,-38 -3,-42" fill={pal.foil} fillOpacity="0.7" />
            <polygon points="0,38 3,42 0,46 -3,42" fill={pal.foil} fillOpacity="0.7" />
          </>
        )}
        <circle cx="0" cy="0" r="24" fill={pal.bgB} fillOpacity="0.88" stroke={pal.foil} strokeWidth="1.2" />
        <circle cx="0" cy="0" r="19" stroke={pal.foil} strokeOpacity="0.45" strokeWidth="0.75" strokeDasharray="2.5 2.5" />
        <polygon points="0,-14 14,0 0,14 -14,0" stroke={pal.gold} strokeWidth="1.1" fill={pal.core} fillOpacity="0.18" />
        <polygon points="0,-8 8,0 0,8 -8,0" fill={pal.core} stroke="#ffffff" strokeWidth="0.7" strokeOpacity="0.65" />
        <circle cx="0" cy="0" r="2.2" fill="#ffffff" />
      </g>
    </svg>
  )
}

/** Museum-Grade Centerpiece Artwork for Ace (A), Court Cards (K / Q / J), and Pip Cards (2-10) */
function AtelierCardCenterpiece({
  rank,
  suit,
  isRed,
}: {
  rank: string
  suit: NonNullable<PlayingCard['suit']>
  isRed: boolean
}) {
  const suitColor = isRed ? '#c8261d' : '#18181f'
  const gold = '#b8892a'
  const goldSoft = 'rgba(184, 137, 42, 0.24)'
  const isCourt = rank === 'K' || rank === 'Q' || rank === 'J'
  const isAce = rank === 'A'

  if (isAce) {
    return (
      <svg
        className="eco-card-atelier-svg is-ace"
        viewBox="0 0 80 108"
        fill="none"
        aria-hidden="true"
      >
        {/* Inner filigree architectural frame */}
        <rect x="6" y="6" width="68" height="96" stroke={gold} strokeOpacity="0.34" strokeWidth="0.9" />
        <polygon points="40,12 68,54 40,96 12,54" stroke={gold} strokeOpacity="0.28" strokeWidth="0.8" />
        {/* Sovereign Octagonal Medallion */}
        <circle cx="40" cy="54" r="26" stroke={gold} strokeOpacity="0.55" strokeWidth="1.1" />
        <circle cx="40" cy="54" r="21" stroke={suitColor} strokeOpacity="0.18" strokeWidth="0.8" strokeDasharray="2 2.5" />
        {/* Cardinal compass ticks */}
        <line x1="40" y1="22" x2="40" y2="28" stroke={gold} strokeWidth="1.2" />
        <line x1="40" y1="80" x2="40" y2="86" stroke={gold} strokeWidth="1.2" />
        <line x1="10" y1="54" x2="16" y2="54" stroke={gold} strokeWidth="1.2" />
        <line x1="64" y1="54" x2="70" y2="54" stroke={gold} strokeWidth="1.2" />
        {/* Grand center suit */}
        <SuitPathInBox suit={suit} cx={40} cy={54} scale={2.15} fill={suitColor} />
        {/* Top & bottom sovereign diamond pips */}
        <polygon points="40,14 43,17.5 40,21 37,17.5" fill={gold} />
        <polygon points="40,87 43,90.5 40,94 37,90.5" fill={gold} />
      </svg>
    )
  }

  if (isCourt) {
    return (
      <svg
        className="eco-card-atelier-svg is-court"
        viewBox="0 0 80 108"
        fill="none"
        aria-hidden="true"
      >
        {/* Double-ink Swiss Art-Deco Court Plaque */}
        <rect x="7" y="7" width="66" height="94" fill={goldSoft} fillOpacity="0.36" stroke={gold} strokeWidth="1.2" />
        <rect x="11" y="11" width="58" height="86" stroke={suitColor} strokeOpacity="0.28" strokeWidth="0.8" />
        {/* Symmetric diagonal guilloché accents */}
        <line x1="11" y1="25" x2="25" y2="11" stroke={gold} strokeOpacity="0.5" strokeWidth="0.9" />
        <line x1="69" y1="25" x2="55" y2="11" stroke={gold} strokeOpacity="0.5" strokeWidth="0.9" />
        <line x1="11" y1="83" x2="25" y2="97" stroke={gold} strokeOpacity="0.5" strokeWidth="0.9" />
        <line x1="69" y1="83" x2="55" y2="97" stroke={gold} strokeOpacity="0.5" strokeWidth="0.9" />

        {/* Top Heraldic Crown / Diadem / Shield Crest */}
        {rank === 'K' && (
          <g>
            <polygon points="24,34 27,20 34,27 40,17 46,27 53,20 56,34" fill={gold} stroke={suitColor} strokeWidth="1" strokeLinejoin="miter" />
            <rect x="24" y="34" width="32" height="4" fill={suitColor} />
            <circle cx="40" cy="27" r="2" fill="#ffffff" />
            {/* Mirrored bottom imperial motif */}
            <polygon points="26,74 30,86 40,80 50,86 54,74" fill={gold} fillOpacity="0.65" />
          </g>
        )}

        {rank === 'Q' && (
          <g>
            <polygon points="25,35 30,22 40,29 50,22 55,35" fill={gold} stroke={suitColor} strokeWidth="1" />
            <polygon points="40,15 44,21 40,26 36,21" fill={suitColor} stroke={gold} strokeWidth="0.9" />
            <rect x="25" y="35" width="30" height="3.5" fill={suitColor} />
            {/* Mirrored filigree floral diamond */}
            <polygon points="40,74 51,82 40,90 29,82" stroke={gold} strokeWidth="1.1" fill={goldSoft} />
            <polygon points="40,78 45,82 40,86 35,82" fill={suitColor} />
          </g>
        )}

        {rank === 'J' && (
          <g>
            {/* Armored Halberd Spire + Geometric Shield */}
            <polygon points="40,16 52,24 50,36 40,41 30,36 28,24" fill={suitColor} stroke={gold} strokeWidth="1.2" />
            <polygon points="40,21 45,28 40,35 35,28" fill={gold} />
            {/* Lower crossed chevron sash */}
            <path d="M24 78L40 88L56 78" stroke={gold} strokeWidth="2.2" fill="none" />
            <path d="M29 73L40 80L51 73" stroke={suitColor} strokeOpacity="0.6" strokeWidth="1.3" fill="none" />
          </g>
        )}

        {/* Central Royal Suit Medallion */}
        <polygon points="40,41 55,56 40,71 25,56" fill="#fffdf7" stroke={gold} strokeWidth="1.2" />
        <SuitPathInBox suit={suit} cx={40} cy={56} scale={1.45} fill={suitColor} />
      </svg>
    )
  }

  // Pip Cards (2 - 10): Clean Swiss Precision Inner Balance Frame + Crisp Central Suit
  return (
    <svg
      className="eco-card-atelier-svg is-pip"
      viewBox="0 0 80 108"
      fill="none"
      aria-hidden="true"
    >
      <rect x="10" y="10" width="60" height="88" stroke={gold} strokeOpacity="0.22" strokeWidth="0.85" />
      <line x1="26" y1="26" x2="54" y2="26" stroke={gold} strokeOpacity="0.38" strokeWidth="0.9" />
      <line x1="26" y1="82" x2="54" y2="82" stroke={gold} strokeOpacity="0.38" strokeWidth="0.9" />
      <polygon points="40,23.5 42.5,26 40,28.5 37.5,26" fill={gold} fillOpacity="0.65" />
      <polygon points="40,79.5 42.5,82 40,84.5 37.5,82" fill={gold} fillOpacity="0.65" />
      <SuitPathInBox suit={suit} cx={40} cy={54} scale={1.9} fill={suitColor} />
    </svg>
  )
}

export function SwissPlayingCard({
  card,
  size = 'md',
  badge,
  status,
  className,
  flipReveal = false,
  dealDelayMs,
}: SwissPlayingCardProps) {
  const animStyle: CSSProperties | undefined =
    typeof dealDelayMs === 'number' && dealDelayMs > 0 ? { animationDelay: `${dealDelayMs}ms` } : undefined

  if (card.hidden || !card.rank || !card.suit) {
    return (
      <div
        className={`eco-card is-back is-size-${size}${className ? ` ${className}` : ''}`}
        style={animStyle}
        aria-label="Hidden Card"
      >
        <div className="eco-card-back-grid">
          <HorologicalCardBackSvg compact={size === 'sm'} />
        </div>
      </div>
    )
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds'
  const isCourt = card.rank === 'K' || card.rank === 'Q' || card.rank === 'J'
  const isAce = card.rank === 'A'
  const cornerSize = size === 'sm' ? 10 : size === 'lg' ? 14 : 12
  const centerSize = size === 'sm' ? 18 : size === 'lg' ? 34 : 24

  return (
    <div
      className={`eco-card is-face is-size-${size}${isRed ? ' is-red' : ' is-ink'}${
        isCourt ? ' is-court' : isAce ? ' is-ace' : ''
      }${status ? ` is-status-${status}` : ''}${flipReveal ? ' is-flip-reveal' : ''}${
        className ? ` ${className}` : ''
      }`}
      style={animStyle}
      aria-label={`${card.rank} ${card.suit}`}
    >
      <div className="eco-card-corner is-top eco-num">
        <span className="eco-card-rank">{card.rank}</span>
        <SuitGlyph suit={card.suit} size={cornerSize} role="corner" />
      </div>

      <div className="eco-card-center">
        {size === 'sm' ? (
          <SuitGlyph suit={card.suit} size={centerSize} role="center" />
        ) : (
          <AtelierCardCenterpiece rank={card.rank} suit={card.suit} isRed={isRed} />
        )}
      </div>

      <div className="eco-card-corner is-bot eco-num" aria-hidden="true">
        <span className="eco-card-rank">{card.rank}</span>
        <SuitGlyph suit={card.suit} size={cornerSize} role="corner" />
      </div>
      {badge && <span className="eco-card-badge eco-num">{badge}</span>}
    </div>
  )
}
