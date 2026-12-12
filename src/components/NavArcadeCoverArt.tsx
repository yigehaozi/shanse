import { useId } from 'react'
import { useThemeSkin } from '../hooks/useTheme'

export type NavArcadeGameId = 'quarry' | 'codebreaker' | 'mines' | 'wheel' | 'blackjack' | 'hilo'

function useCoverPalette() {
  const skin = useThemeSkin()
  if (skin === 'minimal') {
    return {
      bright: '#91a7ff',
      mid: '#5c7cfa',
      deep: '#364fc7',
      gemTop: '#a5d8ff',
      gemMid: '#4dabf7',
      gemDeep: '#1971c2',
      gold: '#f5b82e',
      emerald: '#34d399',
      crimson: '#f87171',
    }
  }
  if (skin === 'paper') {
    return {
      bright: '#74d0af',
      mid: '#3e9979',
      deep: '#1f5945',
      gemTop: '#96f2d7',
      gemMid: '#38a883',
      gemDeep: '#1b5a45',
      gold: '#e8c468',
      emerald: '#58b392',
      crimson: '#e06c65',
    }
  }
  return {
    bright: '#ff8a50',
    mid: '#ff4d00',
    deep: '#b83200',
    gemTop: '#ffd166',
    gemMid: '#ff6b2b',
    gemDeep: '#c83400',
    gold: '#f5b82e',
    emerald: '#34d399',
    crimson: '#ef4444',
  }
}

/** Precision 10px Poker / Arcade Token Chip Glyph (100% hand-drawn Swiss SVG) */
export function ArcadeChipGlyph({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.4" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="8" cy="8" r="3.1" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1.6" />
      <line x1="8" y1="1.6" x2="8" y2="3.8" stroke="currentColor" strokeWidth="1.6" />
      <line x1="8" y1="12.2" x2="8" y2="14.4" stroke="currentColor" strokeWidth="1.6" />
      <line x1="1.6" y1="8" x2="3.8" y2="8" stroke="currentColor" strokeWidth="1.6" />
      <line x1="12.2" y1="8" x2="14.4" y2="8" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

/**
 * 100% original geometric SVG miniature game stage covers for the 6 Shanshi Arcade titles.
 * Zero external icon libraries, zero Emoji, zero Unicode pseudo-icons.
 * Adapts its accent lighting live to `swiss` / `minimal` / `paper`.
 */
export function NavArcadeCoverArt({ game }: { game: NavArcadeGameId }) {
  const uid = useId().replace(/:/g, '')
  const pal = useCoverPalette()

  if (game === 'quarry') {
    return (
      <svg className="sw-np-arc-art" viewBox="0 0 160 64" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={`qa-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={pal.bright} stopOpacity="0.44" />
            <stop offset="100%" stopColor={pal.bright} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`qt-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff1b8" />
            <stop offset="55%" stopColor={pal.gold} />
            <stop offset="100%" stopColor={pal.mid} />
          </linearGradient>
          <linearGradient id={`qr-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={pal.mid} />
            <stop offset="100%" stopColor={pal.deep} />
          </linearGradient>
        </defs>
        <circle cx="80" cy="34" r="32" fill={`url(#qa-${uid})`} />
        <circle cx="80" cy="34" r="24" stroke={pal.bright} strokeOpacity="0.38" strokeWidth="1" strokeDasharray="4 4" />
        <circle cx="80" cy="34" r="18" stroke="rgba(255,255,255,0.14)" strokeWidth="0.9" />
        {/* Cardinal calibration ticks */}
        <line x1="80" y1="6" x2="80" y2="11" stroke={pal.gold} strokeWidth="1.4" />
        <line x1="80" y1="57" x2="80" y2="62" stroke={pal.gold} strokeWidth="1.4" />
        <line x1="51" y1="34" x2="56" y2="34" stroke={pal.bright} strokeWidth="1.4" />
        <line x1="104" y1="34" x2="109" y2="34" stroke={pal.bright} strokeWidth="1.4" />
        {/* Multi-faceted Shanshi crystal monolith */}
        <polygon points="80,12 97,25 80,31 63,25" fill={`url(#qt-${uid})`} />
        <polygon points="63,25 80,31 80,55 66,44" fill={pal.mid} />
        <polygon points="97,25 94,44 80,55 80,31" fill={`url(#qr-${uid})`} />
        <polygon points="80,12 71,25 80,31" fill="#ffffff" fillOpacity="0.28" />
        <polygon points="80,12 97,25 94,44 80,55 66,44 63,25" stroke="#ffe07d" strokeWidth="1.25" strokeLinejoin="miter" />
        <polyline points="63,25 80,31 97,25" stroke="rgba(255,255,255,0.55)" strokeWidth="1" />
        <line x1="80" y1="31" x2="80" y2="55" stroke="rgba(255,255,255,0.38)" strokeWidth="1" />
        {/* Glowing core diamond */}
        <polygon points="80,25 85,32 80,39 75,32" fill="#fff7cc" stroke={pal.mid} strokeWidth="0.9" />
        {/* Floating energy shards */}
        <polygon points="44,21 49,24 46,28" fill={pal.gold} fillOpacity="0.88" />
        <polygon points="116,22 111,26 115,29" fill={pal.bright} fillOpacity="0.88" />
        <polygon points="48,47 53,45 51,51" fill={pal.bright} fillOpacity="0.72" />
        <polygon points="112,46 107,49 110,53" fill={pal.gold} fillOpacity="0.72" />
      </svg>
    )
  }

  if (game === 'codebreaker') {
    return (
      <svg className="sw-np-arc-art" viewBox="0 0 160 64" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={`cb-${uid}`} cx="32%" cy="52%" r="42%">
            <stop offset="0%" stopColor={pal.emerald} stopOpacity="0.3" />
            <stop offset="100%" stopColor={pal.emerald} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="160" height="64" fill={`url(#cb-${uid})`} />
        {/* Mechanical Vault Lock Dial */}
        <g transform="translate(22, 10)">
          <circle cx="24" cy="24" r="20" stroke={pal.emerald} strokeOpacity="0.52" strokeWidth="1.3" strokeDasharray="4 3" />
          <circle cx="24" cy="24" r="13.5" fill="rgba(0,0,0,0.52)" stroke={pal.bright} strokeWidth="1.3" />
          <line x1="24" y1="5" x2="24" y2="10" stroke={pal.gold} strokeWidth="1.6" />
          <line x1="24" y1="38" x2="24" y2="43" stroke={pal.gold} strokeWidth="1.6" />
          <line x1="5" y1="24" x2="10" y2="24" stroke={pal.gold} strokeWidth="1.6" />
          <line x1="38" y1="24" x2="43" y2="24" stroke={pal.gold} strokeWidth="1.6" />
          <circle cx="24" cy="24" r="5" fill={pal.emerald} fillOpacity="0.24" stroke={pal.emerald} strokeWidth="1.3" />
          <circle cx="24" cy="24" r="2" fill={pal.emerald} />
        </g>
        {/* 4-Slot Illuminated Cipher Matrix */}
        <g transform="translate(76, 17)">
          {/* Exact hit (emerald) */}
          <rect x="0" y="2" width="14" height="22" rx="2" fill="rgba(52,211,153,0.16)" stroke={pal.emerald} strokeWidth="1.2" />
          <text x="7" y="17" textAnchor="middle" fill={pal.emerald} fontSize="11" fontWeight="800" fontFamily="ui-monospace, monospace">
            3
          </text>
          {/* Misplaced hit (gold) */}
          <rect x="17" y="2" width="14" height="22" rx="2" fill="rgba(245,184,46,0.16)" stroke={pal.gold} strokeWidth="1.2" />
          <text x="24" y="17" textAnchor="middle" fill={pal.gold} fontSize="11" fontWeight="800" fontFamily="ui-monospace, monospace">
            7
          </text>
          {/* Exact hit (emerald) */}
          <rect x="34" y="2" width="14" height="22" rx="2" fill="rgba(52,211,153,0.16)" stroke={pal.emerald} strokeWidth="1.2" />
          <text x="41" y="17" textAnchor="middle" fill={pal.emerald} fontSize="11" fontWeight="800" fontFamily="ui-monospace, monospace">
            9
          </text>
          {/* Active scanning slot */}
          <rect x="51" y="2" width="14" height="22" rx="2" fill="rgba(255,255,255,0.06)" stroke={pal.bright} strokeWidth="1.2" strokeDasharray="3 2" />
          <rect x="55" y="17" width="6" height="2" fill={pal.bright} />
          {/* Signal bars beneath cipher */}
          <rect x="0" y="29" width="14" height="3" fill={pal.emerald} />
          <rect x="17" y="29" width="14" height="3" fill={pal.gold} />
          <rect x="34" y="29" width="14" height="3" fill={pal.emerald} />
          <rect x="51" y="29" width="14" height="3" fill="rgba(255,255,255,0.18)" />
        </g>
      </svg>
    )
  }

  if (game === 'mines') {
    const tiles = [
      { col: 0, row: 0, kind: 'idle' },
      { col: 1, row: 0, kind: 'gem' },
      { col: 2, row: 0, kind: 'idle' },
      { col: 0, row: 1, kind: 'idle' },
      { col: 1, row: 1, kind: 'mine' },
      { col: 2, row: 1, kind: 'gem' },
      { col: 0, row: 2, kind: 'gem' },
      { col: 1, row: 2, kind: 'idle' },
      { col: 2, row: 2, kind: 'idle' },
    ] as const
    return (
      <svg className="sw-np-arc-art" viewBox="0 0 160 64" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={`mn-${uid}`} cx="50%" cy="54%" r="48%">
            <stop offset="0%" stopColor={pal.gemMid} stopOpacity="0.28" />
            <stop offset="100%" stopColor={pal.gemMid} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="80" cy="34" r="36" fill={`url(#mn-${uid})`} />
        {/* Tactical sonar arcs */}
        <circle cx="80" cy="34" r="29" stroke="rgba(255,255,255,0.1)" strokeWidth="1" strokeDasharray="3 4" />
        {/* 3x3 Tactical Mines Board */}
        <g transform="translate(53, 8)">
          {tiles.map((t) => {
            const x = t.col * 19
            const y = t.row * 17
            const cx = x + 8
            const cy = y + 7
            return (
              <g key={`${t.col}-${t.row}`}>
                <rect
                  x={x}
                  y={y}
                  width="16"
                  height="14"
                  rx="2"
                  fill={
                    t.kind === 'gem'
                      ? 'rgba(77, 171, 247, 0.16)'
                      : t.kind === 'mine'
                        ? 'rgba(239, 68, 68, 0.2)'
                        : 'rgba(255, 255, 255, 0.05)'
                  }
                  stroke={
                    t.kind === 'gem'
                      ? pal.gemTop
                      : t.kind === 'mine'
                        ? pal.crimson
                        : 'rgba(255, 255, 255, 0.16)'
                  }
                  strokeWidth="1"
                />
                {t.kind === 'gem' && (
                  <g>
                    <polygon
                      points={`${cx},${cy - 4.4} ${cx + 4.4},${cy - 0.6} ${cx + 2.4},${cy + 4.4} ${cx - 2.4},${cy + 4.4} ${cx - 4.4},${cy - 0.6}`}
                      fill={pal.gemMid}
                      stroke="#ffffff"
                      strokeWidth="0.7"
                    />
                    <polygon points={`${cx},${cy - 4.4} ${cx + 2.2},${cy - 0.6} ${cx},${cy + 1.4} ${cx - 2.2},${cy - 0.6}`} fill={pal.gemTop} />
                  </g>
                )}
                {t.kind === 'mine' && (
                  <g>
                    <line x1={cx} y1={cy - 4.5} x2={cx} y2={cy + 4.5} stroke={pal.crimson} strokeWidth="1.2" />
                    <line x1={cx - 4.5} y1={cy} x2={cx + 4.5} y2={cy} stroke={pal.crimson} strokeWidth="1.2" />
                    <circle cx={cx} cy={cy} r="3" fill="#18181b" stroke={pal.crimson} strokeWidth="1.1" />
                    <circle cx={cx} cy={cy} r="1.2" fill="#ffe066" />
                  </g>
                )}
              </g>
            )
          })}
        </g>
      </svg>
    )
  }

  if (game === 'wheel') {
    const cx = 80
    const cy = 35
    const r = 23
    const sectorColors = [
      pal.mid,
      '#1e2433',
      pal.gold,
      '#1a202c',
      pal.emerald,
      '#1e2433',
      pal.bright,
      '#1a202c',
    ]
    const sectors = sectorColors.map((fill, i) => {
      const a0 = ((i * 45 - 90) * Math.PI) / 180
      const a1 = (((i + 1) * 45 - 90) * Math.PI) / 180
      const x0 = (cx + r * Math.cos(a0)).toFixed(2)
      const y0 = (cy + r * Math.sin(a0)).toFixed(2)
      const x1 = (cx + r * Math.cos(a1)).toFixed(2)
      const y1 = (cy + r * Math.sin(a1)).toFixed(2)
      return { fill, d: `M${cx},${cy} L${x0},${y0} A${r},${r} 0 0,1 ${x1},${y1} Z` }
    })
    return (
      <svg className="sw-np-arc-art" viewBox="0 0 160 64" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={`wh-${uid}`} cx="50%" cy="55%" r="48%">
            <stop offset="0%" stopColor={pal.gold} stopOpacity="0.32" />
            <stop offset="100%" stopColor={pal.gold} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={cx} cy={cy} r="33" fill={`url(#wh-${uid})`} />
        {/* Outer bezel */}
        <circle cx={cx} cy={cy} r={r + 3.2} fill="rgba(0,0,0,0.55)" stroke={pal.gold} strokeOpacity="0.58" strokeWidth="1.2" />
        {/* 8 Illuminated Wheel Sectors */}
        {sectors.map((s, idx) => (
          <path key={idx} d={s.d} fill={s.fill} stroke="rgba(255,255,255,0.24)" strokeWidth="0.7" />
        ))}
        {/* Rim LED studs */}
        {Array.from({ length: 8 }).map((_, i) => {
          const ang = ((i * 45 - 67.5) * Math.PI) / 180
          return (
            <circle
              key={i}
              cx={cx + (r + 1.5) * Math.cos(ang)}
              cy={cy + (r + 1.5) * Math.sin(ang)}
              r="1.15"
              fill={i % 2 === 0 ? '#fff3bf' : pal.bright}
            />
          )
        })}
        {/* Brass Hub */}
        <circle cx={cx} cy={cy} r="5.5" fill="#141418" stroke={pal.gold} strokeWidth="1.6" />
        <circle cx={cx} cy={cy} r="2" fill="#fff3bf" />
        {/* Top Gold Pointer */}
        <polygon points={`${cx - 4.5},6 ${cx + 4.5},6 ${cx},15`} fill={pal.gold} stroke="#141418" strokeWidth="1" />
      </svg>
    )
  }

  if (game === 'blackjack') {
    return (
      <svg className="sw-np-arc-art" viewBox="0 0 160 64" fill="none" aria-hidden="true">
        {/* Club felt subtle gold betting arc */}
        <path d="M22,58 Q80,32 138,58" stroke="rgba(232,196,104,0.28)" strokeWidth="1" strokeDasharray="3 3" />
        {/* Back card (tilted left) */}
        <g transform="translate(52, 11) rotate(-9 14 20)">
          <rect x="0" y="0" width="28" height="40" rx="3" fill="#f4f2eb" stroke="rgba(20,20,24,0.45)" strokeWidth="1" />
          <text x="5" y="11" fill="#141418" fontSize="9.5" fontWeight="800" fontFamily="ui-monospace, monospace">
            K
          </text>
          {/* Geometric black diamond/spade emblem */}
          <polygon points="14,16 19,22 14,28 9,22" fill="#141418" />
          <rect x="13" y="27" width="2" height="4" fill="#141418" />
        </g>
        {/* Front card (Ace, tilted right) */}
        <g transform="translate(76, 12) rotate(7 14 20)">
          <rect x="0" y="0" width="29" height="41" rx="3" fill="#ffffff" stroke="rgba(20,20,24,0.38)" strokeWidth="1" />
          <text x="5" y="11" fill="#d92d20" fontSize="9.5" fontWeight="800" fontFamily="ui-monospace, monospace">
            A
          </text>
          {/* Crisp geometric ruby diamond */}
          <polygon points="14.5,14 21,22 14.5,30 8,22" fill="#d92d20" />
          <polygon points="14.5,18 17.5,22 14.5,26 11.5,22" fill="#ffffff" fillOpacity="0.28" />
        </g>
        {/* Stacked Casino Chips on Felt */}
        <g transform="translate(115, 34)">
          <ellipse cx="10" cy="18" rx="9" ry="3.4" fill="#090a0d" />
          <ellipse cx="10" cy="15.5" rx="9" ry="3.4" fill={pal.deep} stroke={pal.gold} strokeWidth="0.9" />
          <ellipse cx="10" cy="11.5" rx="9" ry="3.4" fill={pal.mid} stroke={pal.gold} strokeWidth="0.9" />
          <ellipse cx="10" cy="7.5" rx="9" ry="3.4" fill={pal.gold} stroke="#fff3bf" strokeWidth="0.9" />
          <ellipse cx="10" cy="7.5" rx="5.2" ry="1.8" fill="none" stroke="rgba(20,20,24,0.55)" strokeWidth="0.8" strokeDasharray="2 1.5" />
        </g>
      </svg>
    )
  }

  /* hilo */
  return (
    <svg className="sw-np-arc-art" viewBox="0 0 160 64" fill="none" aria-hidden="true">
      {/* Club felt betting line */}
      <path d="M22,58 Q80,34 138,58" stroke="rgba(232,196,104,0.24)" strokeWidth="1" strokeDasharray="3 3" />
      {/* Upward Emerald Wing Arrow (HI) */}
      <g transform="translate(30, 18)">
        <rect x="0" y="0" width="24" height="28" rx="3" fill="rgba(52,211,153,0.14)" stroke={pal.emerald} strokeOpacity="0.65" strokeWidth="1" />
        <polygon points="12,6 19,15 15,15 15,22 9,22 9,15 5,15" fill={pal.emerald} />
      </g>
      {/* Center Playing Card */}
      <g transform="translate(65, 11)">
        <rect x="0" y="0" width="30" height="42" rx="3" fill="#ffffff" stroke="rgba(20,20,24,0.4)" strokeWidth="1" />
        <text x="5" y="11" fill="#d92d20" fontSize="9.5" fontWeight="800" fontFamily="ui-monospace, monospace">
          7
        </text>
        <polygon points="15,15 21.5,22.5 15,30 8.5,22.5" fill="#d92d20" />
        <rect x="6" y="34" width="18" height="2.4" rx="1" fill={pal.gold} />
      </g>
      {/* Downward Crimson Wing Arrow (LO) */}
      <g transform="translate(106, 18)">
        <rect x="0" y="0" width="24" height="28" rx="3" fill="rgba(248,113,113,0.14)" stroke={pal.crimson} strokeOpacity="0.65" strokeWidth="1" />
        <polygon points="12,22 19,13 15,13 15,6 9,6 9,13 5,13" fill={pal.crimson} />
      </g>
    </svg>
  )
}
