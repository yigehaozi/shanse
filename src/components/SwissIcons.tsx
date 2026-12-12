/**
 * Shanse · Original Swiss Industrial Vector Icon Library
 * 100% hand-drawn from scratch on a strict 16×16 architectural grid.
 * Zero external icon libraries, zero third-party SVG paths, zero system emojis.
 * Sharp miter joins · Square caps · Monochrome stroke="currentColor" + optional Vermilion focal accent.
 */

import { useId } from 'react'

export interface SwissIconProps {
  size?: number
  className?: string
  strokeWidth?: number
}

const BASE = {
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'square' as const,
  strokeLinejoin: 'miter' as const,
  'aria-hidden': true as const,
}

function cls(extra?: string) {
  return extra ? `sw-ico ${extra}` : 'sw-ico'
}

/** Crisp architectural close X (replaces raw × / ✕) */
export function CloseIcon({ size = 13, className, strokeWidth = 1.75 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5" />
    </svg>
  )
}

/** Crisp architectural checkmark (replaces raw ✓) */
export function CheckIcon({ size = 13, className, strokeWidth = 1.9 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.6 8.3 6.2 11.9 13.4 4.1" />
    </svg>
  )
}

/** Crisp plus mark (replaces raw + in icon buttons) */
export function PlusIcon({ size = 13, className, strokeWidth = 1.75 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 2.8v10.4M2.8 8h10.4" />
    </svg>
  )
}

/** Directional arrows (replace raw ← → ↑ ↓ ↗) */
export function ArrowLeftIcon({ size = 13, className, strokeWidth = 1.65 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M13 8H3.4M7.2 4 3.2 8l4 4" />
    </svg>
  )
}

export function ArrowRightIcon({ size = 13, className, strokeWidth = 1.65 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M3 8h9.6M8.8 4l4 4-4 4" />
    </svg>
  )
}

export function ArrowUpIcon({ size = 13, className, strokeWidth = 1.65 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 13V3.4M4 7.2 8 3.2l4 4" />
    </svg>
  )
}

export function ArrowDownIcon({ size = 13, className, strokeWidth = 1.65 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 3v9.6M4 8.8l4 4 4-4" />
    </svg>
  )
}

export function ArrowUpRightIcon({ size = 13, className, strokeWidth = 1.65 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M4.2 11.8 11.8 4.2M5.5 4h6.5v6.5" />
    </svg>
  )
}

/** Right-angle reply / context branch (replaces raw ↳) */
export function ReplyCornerIcon({ size = 12, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M3.5 2.5v7h8.8M9.4 6.7l3 2.8-3 2.8" />
    </svg>
  )
}

/** Enter / return key glyph (replaces raw ↵) */
export function EnterKeyIcon({ size = 12, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M12.5 3.5v5.5H3.6M6.5 6.2 3.5 9l3 2.8" />
    </svg>
  )
}

/** Chevrons (replace raw ▾ ▴ ‹ ›) */
export function ChevronDownIcon({ size = 11, className, strokeWidth = 1.8 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M3.2 5.6 8 10.4l4.8-4.8" />
    </svg>
  )
}

export function ChevronUpIcon({ size = 11, className, strokeWidth = 1.8 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M3.2 10.4 8 5.6l4.8 4.8" />
    </svg>
  )
}

export function ChevronLeftIcon({ size = 12, className, strokeWidth = 1.8 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M10.2 3.2 5.4 8l4.8 4.8" />
    </svg>
  )
}

export function ChevronRightIcon({ size = 12, className, strokeWidth = 1.8 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M5.8 3.2 10.6 8l-4.8 4.8" />
    </svg>
  )
}

/** Refresh / retry loop (replaces raw ↻) */
export function RefreshIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M13 8a5 5 0 1 1-1.3-3.4" />
      <path d="M12.6 2.2v3.2H9.4" />
    </svg>
  )
}

/** History / recent loop (replaces raw ↺) */
export function HistoryIcon({ size = 12, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M3 8a5 5 0 1 0 1.3-3.4" />
      <path d="M3.4 2.2v3.2h3.2" />
      <path d="M8 5.4V8l2 1.2" />
    </svg>
  )
}

/** Undo & Redo arrows (replace raw ↶ ↷ in editor) */
export function UndoIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M6.2 3.4 3 6.4l3.2 3" />
      <path d="M3.4 6.4h6.4a3.2 3.2 0 1 1 0 6.4H7.2" />
    </svg>
  )
}

export function RedoIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M9.8 3.4 13 6.4l-3.2 3" />
      <path d="M12.6 6.4H6.2a3.2 3.2 0 1 0 0 6.4h2.6" />
    </svg>
  )
}

/** Task checkbox list icon (replaces raw ☑ in editor) */
export function TaskCheckIcon({ size = 13, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="12" height="12" />
      <path d="M4.8 8.2 7 10.4 11.4 5.6" />
    </svg>
  )
}

/** Upload & Download architectural trays */
export function UploadIcon({ size = 13, className, strokeWidth = 1.65 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 10.2V2.6M4.8 5.8 8 2.6l3.2 3.2" />
      <path d="M2.4 10.6v2.8h11.2v-2.8" />
    </svg>
  )
}

export function DownloadIcon({ size = 13, className, strokeWidth = 1.65 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 2.4V10M4.8 6.8 8 10l3.2-3.2" />
      <path d="M2.4 10.6v2.8h11.2v-2.8" />
    </svg>
  )
}

/** 3-square Swiss overflow ellipsis (replaces raw ··· or circle dots) */
export function EllipsisIcon({ size = 14, className }: SwissIconProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden="true" className={cls(className)}>
      <rect x="2" y="6.8" width="2.4" height="2.4" />
      <rect x="6.8" y="6.8" width="2.4" height="2.4" />
      <rect x="11.6" y="6.8" width="2.4" height="2.4" />
    </svg>
  )
}

/** Crisp 4-point Swiss architectural star (replaces raw ★) */
export function StarIcon({ size = 13, className, filled = false }: SwissIconProps & { filled?: boolean }) {
  return (
    <svg
      {...BASE}
      width={size}
      height={size}
      strokeWidth={1.5}
      fill={filled ? 'currentColor' : 'none'}
      className={cls(className)}
    >
      <path d="M8 1.8 9.9 5.8 14.2 6.3 11 9.3 11.9 13.6 8 11.4 4.1 13.6 5 9.3 1.8 6.3 6.1 5.8 8 1.8Z" />
    </svg>
  )
}

/** Geometric status indicators (replace raw ● ■ ◆) */
export function StatusDotIcon({ size = 8, className }: SwissIconProps) {
  return (
    <svg viewBox="0 0 10 10" width={size} height={size} fill="currentColor" aria-hidden="true" className={cls(className)}>
      <rect x="2" y="2" width="6" height="6" />
    </svg>
  )
}

export function DomainTierIcon({
  tier,
  size = 10,
  className,
}: {
  tier: 'active' | 'vault' | 'inquire'
  size?: number
  className?: string
}) {
  if (tier === 'active') {
    return (
      <svg viewBox="0 0 12 12" width={size} height={size} fill="currentColor" aria-hidden="true" className={cls(className)}>
        <circle cx="6" cy="6" r="3.6" />
      </svg>
    )
  }
  if (tier === 'vault') {
    return (
      <svg viewBox="0 0 12 12" width={size} height={size} fill="currentColor" aria-hidden="true" className={cls(className)}>
        <rect x="2.4" y="2.4" width="7.2" height="7.2" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 12 12" width={size} height={size} fill="currentColor" aria-hidden="true" className={cls(className)}>
      <path d="M6 1.5 10.5 6 6 10.5 1.5 6 6 1.5Z" />
    </svg>
  )
}

/** Swiss sharp search lens */
export function SearchIcon({ size = 14, className, strokeWidth = 1.7 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.2" y="2.2" width="8.6" height="8.6" />
      <path d="m10.8 10.8 3 3" />
    </svg>
  )
}

/** Swiss sharp user silhouette */
export function UserIcon({ size = 14, className, strokeWidth = 1.65 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="5.4" y="2.2" width="5.2" height="5.2" />
      <path d="M2.5 13.8v-2.4L4.4 9.8h7.2l1.9 1.6v2.4" />
    </svg>
  )
}

/** Swiss sharp globe with meridian & equator (replaces Lucide rounded globe) */
export function GlobeGridIcon({ size = 14, className, strokeWidth = 1.5 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <circle cx="8" cy="8" r="5.8" />
      <path d="M2.2 8h11.6M8 2.2v11.6" />
      <path d="M5.4 2.8c-1.4 3.2-1.4 7.2 0 10.4M10.6 2.8c1.4 3.2 1.4 7.2 0 10.4" />
    </svg>
  )
}

/** Swiss sharp copy overlapping rectangles */
export function CopyIcon({ size = 13, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="5.5" y="5.5" width="8.2" height="8.2" />
      <path d="M3.5 10.5H2.3V2.3h8.2v1.2" />
    </svg>
  )
}

/** Swiss sharp DNS / telemetry radar probe */
export function DnsRadarIcon({ size = 13, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2.2" width="12" height="4.4" />
      <rect x="2" y="9.4" width="12" height="4.4" />
      <path d="M4.5 4.4h1.6M4.5 11.6h1.6M9.5 4.4h2M9.5 11.6h2" />
    </svg>
  )
}

/** Swiss sharp link chain */
export function LinkChainIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M6.5 9.5 9.5 6.5" />
      <path d="M7.5 4.5 9.8 2.2l4 4-2.3 2.3" />
      <path d="M8.5 11.5 6.2 13.8l-4-4 2.3-2.3" />
    </svg>
  )
}

/** Swiss sharp geometric inbox tray */
export function InboxIcon({ size = 16, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="3" width="12" height="10" />
      <path d="M2 8.8h3.4l1.2 1.8h2.8l1.2-1.8H14" />
    </svg>
  )
}

/** Swiss sharp image / banner placeholder frames */
export function ImageFrameIcon({ size = 18, className, strokeWidth = 1.45 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="12" height="12" />
      <rect x="4.8" y="4.8" width="2" height="2" fill="currentColor" stroke="none" />
      <path d="m14 10.6-3.4-3.4-6.4 6.4" />
    </svg>
  )
}

export function BannerFrameIcon({ size = 20, className, strokeWidth = 1.45 }: SwissIconProps) {
  return (
    <svg
      viewBox="0 0 22 14"
      width={size}
      height={Math.round((size * 14) / 22)}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={cls(className)}
    >
      <rect x="1.2" y="1.2" width="19.6" height="11.6" />
      <rect x="4.8" y="4" width="2" height="2" fill="currentColor" stroke="none" />
      <path d="M1.6 11.4 8.2 6.2l3.8 3.2 2.8-2.2 5.6 4.2" />
    </svg>
  )
}

/** Swiss sharp sliders (preferences) */
export function SlidersIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2 4h12M2 8h12M2 12h12" />
      <rect x="4.5" y="2.5" width="3" height="3" fill="currentColor" />
      <rect x="9.5" y="6.5" width="3" height="3" fill="currentColor" />
      <rect x="5.5" y="10.5" width="3" height="3" fill="currentColor" />
    </svg>
  )
}

/** Swiss sharp digital ID pass card */
export function IdCardIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2.5" width="12" height="11" />
      <rect x="4.5" y="5" width="3" height="3" />
      <path d="M9.5 5.8h2.5M9.5 8h2.5M4.5 10.6h7.5" />
    </svg>
  )
}

/** Swiss sharp sign-out / exit door */
export function LogoutIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M6.5 2.5H2.8v11h3.7M10.5 5l3 3-3 3M6.2 8h7" />
    </svg>
  )
}

/** Swiss sharp 4-quadrant circles grid */
export function CirclesQuadIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.2" y="2.2" width="5" height="5" />
      <rect x="8.8" y="2.2" width="5" height="5" />
      <rect x="2.2" y="8.8" width="5" height="5" />
      <rect x="8.8" y="8.8" width="5" height="5" fill="currentColor" />
    </svg>
  )
}

/** Swiss sharp architectural calendar grid */
export function CalendarIcon({ size = 14, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="3.4" width="12" height="10.6" />
      <path d="M2 6.8h12M5.2 1.8v2.6M10.8 1.8v2.6" />
      <rect x="4.5" y="9" width="2" height="2" fill="currentColor" stroke="none" />
      <rect x="8.2" y="9" width="2" height="2" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss sharp geometric share channel icons (100% original 16×16 architectural glyphs) */
export function ShareXIcon({ size = 14, className, strokeWidth = 1.75 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.6 2.6h2.8l8 10.8h-2.8l-8-10.8Z" />
      <path d="M13 2.6 2.8 13.4" />
    </svg>
  )
}

export function ShareTelegramIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M13.8 2.4 2 7.2l4 1.6 1.6 4.4 2-2.6 3.2 2.4 1-10.6Z" />
      <path d="M6 8.8 13.4 2.8" />
    </svg>
  )
}

export function ShareBroadcastIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.2" y="7.2" width="7.2" height="6.4" />
      <rect x="4.8" y="9.4" width="2" height="2" fill="currentColor" stroke="none" />
      <path d="M9.6 3.8A4.8 4.8 0 0 1 13.8 8.2" />
      <path d="M9.6 6.4A2.2 2.2 0 0 1 11.4 8.2" />
    </svg>
  )
}

export function ShareNetworkIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="12" height="12" />
      <rect x="4.4" y="4.4" width="1.6" height="1.6" fill="currentColor" stroke="none" />
      <path d="M5.2 7.4v4M8 11.4v-4h3.2v4" />
    </svg>
  )
}

/** Swiss sharp architectural faceted diamond — Vanity UID distinction emblem */
export function VanityDiamondIcon({ size = 12, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 1.8 14.2 8 8 14.2 1.8 8 8 1.8Z" />
      <rect x="6.5" y="6.5" width="3" height="3" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss sharp architectural octothorpe (#) — Numeric UID identifier glyph */
export function HashIdIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M6.2 2.2 4.8 13.8M11.2 2.2 9.8 13.8M2.2 5.8h11.6M2.2 10.2h11.6" />
    </svg>
  )
}

/** Swiss sharp architectural QR matrix finder pattern */
export function QrMatrixIcon({ size = 13, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="4.6" height="4.6" />
      <rect x="9.4" y="2" width="4.6" height="4.6" />
      <rect x="2" y="9.4" width="4.6" height="4.6" />
      <rect x="9.4" y="9.4" width="2" height="2" fill="currentColor" stroke="none" />
      <rect x="12.2" y="12.2" width="2" height="2" fill="currentColor" stroke="none" />
      <rect x="12.2" y="9.4" width="1.6" height="1.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss sharp asymmetric bento grid — Admin Overview Dashboard */
export function NavDashboardIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="5.2" height="7" />
      <rect x="9" y="2" width="5" height="4.2" fill="currentColor" stroke="none" />
      <rect x="9" y="8" width="5" height="6" />
      <rect x="2" y="10.8" width="5.2" height="3.2" />
    </svg>
  )
}

/** Swiss sharp editorial manuscript folio — Admin Content Publishing */
export function NavContentIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.2" y="2" width="11.6" height="12" />
      <path d="M5 5.4h6M5 8.2h6M5 11h3.6" />
    </svg>
  )
}

/** Swiss sharp hexagonal bastion shield — Admin Engagement & Moderation */
export function NavShieldIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 1.8 13.6 3.8v4.5L8 14.2 2.4 8.3V3.8L8 1.8Z" />
      <path d="M5.6 8 7.3 9.7 10.6 6.2" />
    </svg>
  )
}

/** Swiss sharp broadcast / growth prism — Admin Operations & Assets */
export function NavOperationsIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.2 12.8h11.6" />
      <path d="M3.4 9.8 6.6 6.4 9.4 8.6 13.2 3.4" />
      <path d="M10.4 3.4h2.8v2.8" />
    </svg>
  )
}

/** Swiss sharp architectural vault lock with square vermilion-ready keyhole */
export function VaultLockIcon({ size = 24, className, strokeWidth = 1.5 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M4.8 7.2V4.2h6.4v3" />
      <rect x="2.6" y="7.2" width="10.8" height="7" />
      <rect className="sw-vault-keyhole" x="7" y="9.5" width="2" height="2.4" fill="var(--accent)" stroke="none" />
    </svg>
  )
}

/** Swiss sharp geometric optical aperture — reveal password */
export function EyeOpenIcon({ size = 14, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M1.6 8 4.8 4.4h6.4L14.4 8l-3.2 3.6H4.8L1.6 8Z" />
      <rect x="6.7" y="6.7" width="2.6" height="2.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss sharp geometric masked aperture — hide password */
export function EyeClosedIcon({ size = 14, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M1.6 8 4.8 4.4h6.4L14.4 8l-3.2 3.6H4.8L1.6 8Z" />
      <path d="M2.2 13.8 13.8 2.2" />
    </svg>
  )
}

/** Swiss sharp architectural shield with diagonal bar — 403 Regional / Access Restriction */
export function ShieldBlockIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 1.8 13.6 3.8v4.5L8 14.2 2.4 8.3V3.8L8 1.8Z" />
      <path d="M4.8 10.6 11.2 4.8" />
    </svg>
  )
}

/** Swiss sharp architectural warning prism — 500 / 502 / 503 Service & Runtime Errors */
export function AlertTriangleIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 2.2 14.2 13.4H1.8L8 2.2Z" />
      <path d="M8 6.2v3.6" />
      <rect x="7.1" y="11" width="1.8" height="1.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss sharp architectural square chronometer — 429 Rate Limit */
export function ClockGaugeIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="12" height="12" />
      <path d="M8 4.8V8l2.6 1.8" />
    </svg>
  )
}

/** Swiss sharp crosshair reticle — 404 Not Found & IP Diagnostic Target */
export function RadarCompassIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="3" y="3" width="10" height="10" />
      <path d="M8 1.4v2.6M8 12v2.6M1.4 8H4M12 8h2.6" />
      <rect x="6.8" y="6.8" width="2.4" height="2.4" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss sharp stacked frames — Copy Diagnostic / Ticket */
export function CopyDocIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="5.4" y="5.4" width="8.4" height="8.4" />
      <path d="M10.6 5.4V2.2H2.2v8.4h3.2" />
    </svg>
  )
}

/** Swiss sharp meridian grid frame — Geo Access & Regional Policy */
export function GlobeFilterIcon({ size = 14, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="12" height="12" />
      <path d="M2 8h12M8 2v12M5 2v12M11 2v12" />
    </svg>
  )
}

/** Swiss sharp three-column equal-width poll bar chart — Poll Thread Type */
export function PollBarsIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2 13.5h12" />
      <rect x="2.5" y="7.5" width="2.6" height="6" />
      <rect x="6.7" y="2.5" width="2.6" height="11" />
      <rect x="10.9" y="5.5" width="2.6" height="8" />
    </svg>
  )
}

/** Swiss sharp architectural archive box + outward arrow — Resource Thread Type */
export function ResourceBoxIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M9 2.5H2.5v11h11V7" />
      <path d="M9.5 2.5h4v4" />
      <path d="M13.5 2.5 7.5 8.5" />
    </svg>
  )
}

/** Swiss sharp symmetric dual-stance balance — Debate Thread Type */
export function DebateScaleIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 2.2v11.3M4.5 13.5h7" />
      <path d="M2.5 4.8h11" />
      <rect x="2.2" y="6.8" width="3.4" height="3.2" />
      <rect x="10.4" y="6.8" width="3.4" height="3.2" />
    </svg>
  )
}

/** Swiss sharp geometric location marker — Event Venue / Location */
export function MapPinIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 14 3.2 8.2V2.6h9.6v5.6L8 14Z" />
      <rect x="6.6" y="5.2" width="2.8" height="2.8" />
    </svg>
  )
}

/** Swiss sharp architectural info square — Circle Info / Details Drawer */
export function InfoSquareIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="12" height="12" />
      <rect x="7.1" y="4.5" width="1.8" height="1.8" fill="currentColor" stroke="none" />
      <path d="M8 7.8v3.8" />
    </svg>
  )
}

/** Faceted mountain-stone prism with architectural vermilion cut — Shanshi (山石 · SS) currency */
export function ShanshiCoinIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 1.8 13.8 6.2 11.4 13.8H4.6L2.2 6.2 8 1.8Z" />
      <path d="M2.6 6.4 8 8.8l5.4-2.4M8 8.8v4.8" />
      <path d="M8 1.8 10.6 5.2 8 6.4 5.4 5.2 8 1.8Z" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Sharp square architectural chop / personal seal — Custom Seal */
export function SealStampIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.2" y="2.2" width="11.6" height="11.6" />
      <path d="M5 5.2h6M8 5.2v5.6M5.2 10.8h5.6" />
    </svg>
  )
}

/** Twin sharp upward chevrons over baseline — Bump Thread (擦亮顶帖) */
export function BumpUpIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M3.5 7.4 8 2.9l4.5 4.5" />
      <path d="M3.5 11.6 8 7.1l4.5 4.5" />
      <path d="M3 13.8h10" />
    </svg>
  )
}

/** Architectural four-point diamond prism + corner tick — Vermilion Highlight Card */
export function SparkHighlightIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 1.8 9.9 6.1 14.2 8 9.9 9.9 8 14.2 6.1 9.9 1.8 8 6.1 6.1 8 1.8Z" />
      <rect x="7.1" y="7.1" width="1.8" height="1.8" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Architectural bounty frame with center focal stone — Q&A Bounty */
export function BountyIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M5.2 2.2h5.6l3 3v5.6l-3 3H5.2l-3-3V5.2l3-3Z" />
      <path d="M8 4.4v1.8M8 9.8v1.8M4.4 8h1.8M9.8 8h1.8" />
      <rect x="7" y="7" width="2" height="2" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Architectural structured account ledger sheet — Coin Ledger / Statement */
export function LedgerIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.2" y="2" width="11.6" height="12" />
      <path d="M2.2 5.4h11.6M6.2 5.4V14M8.4 8.2h3.2M8.4 11h3.2" />
    </svg>
  )
}

/** Architectural market pavilion with precision stepped awning — Shanshi Market / Shop */
export function MarketStoreIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2 5.6 3.4 2.4h9.2L14 5.6H2Z" />
      <path d="M3 5.6v8h10v-8" />
      <path d="M6.4 13.6V9.2h3.2v4.4" />
      <rect x="7.1" y="3.4" width="1.8" height="1.2" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Architectural Swiss pennant flag & mast — Quests / Missions Hub */
export function QuestFlagIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M3.2 2v12" />
      <path d="M3.2 2.6h10l-2.3 3.2 2.3 3.2h-10" />
      <rect x="5.4" y="4.9" width="2" height="2" fill="var(--accent)" stroke="none" />
    </svg>
  )
}

/** Octagonal Swiss medal with twin tail ribbons — Medals / Honor Gallery */
export function MedalRibbonIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M5.6 2h4.8l2.4 2.4v4.4L10.4 11H5.6L3.2 8.8V4.4L5.6 2Z" />
      <path d="M5.5 11v3.2L8 12.6l2.5 1.6V11" />
      <rect x="6.9" y="5.4" width="2.2" height="2.2" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Structured Swiss industrial satchel / inventory bag — My Bag */
export function BagSatchelIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.2" y="5" width="11.6" height="8.8" />
      <path d="M5.4 5V3.4C5.4 2.6 6.2 2.2 8 2.2s2.6.4 2.6 1.2V5" />
      <path d="M2.2 8.4h11.6" />
      <rect x="7" y="7.5" width="2" height="2" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Swiss precision 3×3 arcade grid module — Shanshi Arcade / Games */
export function ArcadeGridIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="12" height="12" />
      <path d="M6 2v12M10 2v12M2 6h12M2 10h12" />
      <rect x="6.5" y="6.5" width="3" height="3" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Geometric stone quarry pickaxe — Quarry & Mines */
export function MinePickIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.6 13.4 10.6 5.4" />
      <path d="M4.4 2.6 9.4 4.2 11.8 6.6 13.4 11.6" />
      <rect x="9.6" y="4.4" width="2" height="2" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Architectural caliper corner brackets — Avatar Frame cosmetic */
export function FrameCornerIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.2 5.4V2.2h3.2M10.6 2.2h3.2v3.2M13.8 10.6v3.2h-3.2M5.4 13.8H2.2v-3.2" />
      <rect x="5.4" y="5.4" width="5.2" height="5.2" />
      <rect x="7.1" y="7.1" width="1.8" height="1.8" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Twin geometric rising pulse bars — Dew Double Check-in Boost */
export function DewBoostIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 2.2 12.4 7.6 10.6 13.4H5.4L3.6 7.6 8 2.2Z" />
      <path d="M6.2 9.4 8 7.4l1.8 2" />
      <rect x="7.1" y="10.4" width="1.8" height="1.8" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** 4-slot architectural cipher dial — Swiss Codebreaker */
export function CipherLockIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="3.5" width="12" height="9" />
      <path d="M5 3.5v9M8 3.5v9M11 3.5v9" />
      <rect x="5.6" y="7" width="1.8" height="2" fill="var(--accent, #FF4D00)" stroke="none" />
      <rect x="8.6" y="7" width="1.8" height="2" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss sharp architectural bin — Delete / Remove row */
export function TrashIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.2 4.2h11.6M5.8 4.2V2.4h4.4v1.8" />
      <path d="M3.6 4.2v9.4h8.8V4.2M6.4 6.8v4.4M9.6 6.8v4.4" />
    </svg>
  )
}

/** Swiss sharp octagonal precision dial wheel with vermilion top pointer — Fortune Wheel */
export function FortuneWheelIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M5.6 2.6h4.8l3 3v4.8l-3 3H5.6l-3-3V5.6l3-3Z" />
      <path d="M8 2.6v10.8M2.6 8h10.8M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" strokeWidth={1.15} />
      <polygon points="8,4.6 6.5,1.4 9.5,1.4" fill="var(--accent, #FF4D00)" stroke="none" />
      <rect x="6.7" y="6.7" width="2.6" height="2.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss sharp twin playing cards with geometric vermilion diamond — Blackjack */
export function PlayingCardIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.4" y="2.2" width="8" height="10.4" />
      <path d="M10.4 4.2h3.2v10H5.6v-1.6" />
      <polygon points="6.4,5.4 8.2,7.4 6.4,9.4 4.6,7.4" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Swiss sharp opposing vertical scale arrows — Hi-Lo Cascade */
export function HiLoScaleIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M5 13V3M2.6 5.4 5 3l2.4 2.4" />
      <path d="M11 3v10M8.6 10.6 11 13l2.4-2.4" />
      <rect x="4.1" y="2.2" width="1.8" height="1.8" fill="var(--accent, #FF4D00)" stroke="none" />
    </svg>
  )
}

/** Swiss sharp architectural speaker + acoustic wave bars — Arcade Sound On */
export function SoundOnIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2 6h2.8L8.4 3v10L4.8 10H2V6Z" />
      <path d="M11 5.6v4.8" />
      <path d="M13.6 3.8v8.4" stroke="var(--accent, #FF4D00)" />
    </svg>
  )
}

/** Swiss sharp architectural speaker + crisp diagonal X — Arcade Sound Muted */
export function SoundOffIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2 6h2.8L8.4 3v10L4.8 10H2V6Z" />
      <path d="M10.8 5.6 14 10.4M14 5.6l-3.2 4.8" />
    </svg>
  )
}

/**
 * Handcrafted 6-realm progressive geometric micro-emblem for 30-tier Shanshi Growth Badges.
 * Optically vertical-centered on the 16×16 grid to match uppercase monospace cap-height (LV.N).
 */
export function LevelRealmEmblem({
  tone = 'stone',
  level = 1,
  size = 11,
  className,
  strokeWidth = 1.65,
}: SwissIconProps & { tone?: string; level?: number }) {
  const isApexPeak = level >= 30
  if (isApexPeak) {
    // LV.30 Exclusive Shanse Twin Peaks — optically lifted so wide triangular base balances uppercase cap-height
    return (
      <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
        <path d="M2.2 11.2 5.8 4 8.2 8 10.8 2.4 13.8 11.2Z" />
        <path d="M2.2 12.9h11.6" />
      </svg>
    )
  }
  if (tone === 'vermilion' || tone === 'gold') {
    // Realm 6: Sovereign Crown Seal — optically centered above bottom baseline
    return (
      <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
        <path d="M2.6 11.1V4.1l3 3L8 2.5l2.4 4.6 3-3v7Z" />
        <path d="M2.6 12.9h10.8" />
      </svg>
    )
  }
  if (tone === 'ink') {
    // Realm 5: Compass Astral Star (strictly symmetric around y=8.0)
    return (
      <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
        <path d="M8 2 9.6 6.4 14 8 9.6 9.6 8 14 6.4 9.6 2 8 6.4 6.4Z" />
      </svg>
    )
  }
  if (tone === 'summit') {
    // Realm 4: Precision Octagon Wheel (strictly symmetric around y=8.0)
    return (
      <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
        <path d="M5.6 2.6h4.8l3 3v4.8l-3 3H5.6l-3-3V5.6l3-3Z" />
        <path d="M8 5.4v5.2M5.4 8h5.2" />
      </svg>
    )
  }
  if (tone === 'ridge') {
    // Realm 3: Hexagonal Faceted Prism with Spine (strictly symmetric around y=8.0)
    return (
      <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
        <path d="M8 2.2 13 5v6l-5 2.8L3 11V5l5-2.8Z" />
        <path d="M8 2.2v11.6" />
      </svg>
    )
  }
  if (tone === 'mist' || tone === 'pine') {
    // Realm 2: Machined Double Titanium Chevron (optically centered, distinct from owner diamond)
    return (
      <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
        <path d="M2.6 7.8 8 3 13.4 7.8" />
        <path d="M2.6 12.6 8 7.8 13.4 12.6" />
      </svg>
    )
  }
  // Realm 1: Single Machined Stone Diamond (strictly symmetric around y=8.0)
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 2.5 13.2 8 8 13.5 2.8 8 8 2.5Z" />
    </svg>
  )
}

/** Swiss sharp hierarchical document outline icon */
export function OutlineIcon({ size = 12, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.5 3.5h11" />
      <path d="M5.5 8h8" />
      <path d="M5.5 12.5h8" />
      <rect x="2.2" y="7.1" width="1.6" height="1.8" fill="currentColor" stroke="none" />
      <rect x="2.2" y="11.6" width="1.6" height="1.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss sharp document printer icon */
export function PrinterIcon({ size = 13, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M4.5 2H11.5V5.5H4.5Z" />
      <path d="M2 5.5H14V11H11.5M4.5 11H2V5.5" />
      <path d="M4.5 9H11.5V14H4.5Z" />
      <path d="M11 7.5H12" />
    </svg>
  )
}

/** Swiss sharp architectural AI neural-prism glyph (100% original geometric vector) */
export function AiAssistantIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 1.5L14.5 8L8 14.5L1.5 8Z" />
      <path d="M8 4.6L11.4 8L8 11.4L4.6 8Z" />
      <rect x="7.1" y="7.1" width="1.8" height="1.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

/**
 * Bespoke animated Zhishan (@ai) community AI employee emblem avatar.
 * 100% original SVG combining Eastern layered mountain silhouette ("山色/知山"),
 * Swiss precision grid ticks, 3D-layered tilted orbital telemetry ring with orbiting
 * twin satellites, breathing prism neural core, mountain ridge light-pulse, and subtle glass sheen.
 * Driven purely by CSS custom properties (--ai-av-*) + GPU-composited keyframes for 0ms 3-skin sync.
 */
export function AiAssistantAvatar({ size = 32, className }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  const sizeTier = size <= 24 ? 'is-xs' : size <= 36 ? 'is-sm' : 'is-lg'
  const showDetail = size >= 28
  const strokeOrbit = size <= 24 ? '1.8' : '1.45'

  return (
    <span
      className={`ai-avatar-plate is-animated ${sizeTier}${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`ai-bg-${uid}`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style={{ stopColor: 'var(--ai-av-bg-top)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--ai-av-bg-bottom)' }} />
          </linearGradient>
          <radialGradient id={`ai-glow-${uid}`} cx="50%" cy="35%" r="44%">
            <stop offset="0%" style={{ stopColor: 'var(--ai-av-glow)' }} />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
          <linearGradient id={`ai-sheen-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="46%" stopColor="rgba(255,255,255,0)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.22)" />
            <stop offset="54%" stopColor="rgba(255,255,255,0)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>

        {/* Backdrop plate & breathing radial neural aura */}
        <rect x="0" y="0" width="64" height="64" fill={`url(#ai-bg-${uid})`} />
        <rect className="ai-av-aura" x="0" y="0" width="64" height="64" fill={`url(#ai-glow-${uid})`} />

        {/* Subtle Swiss drafting grid lines */}
        {showDetail && (
          <g className="ai-av-grid" style={{ stroke: 'var(--ai-av-grid)' }} strokeWidth="0.9">
            <line x1="21.3" y1="0" x2="21.3" y2="64" />
            <line x1="42.7" y1="0" x2="42.7" y2="64" />
            <line x1="0" y1="21.3" x2="64" y2="21.3" />
            <line x1="0" y1="42.7" x2="64" y2="42.7" />
          </g>
        )}

        {/* Twinkling alpine sky star dust on medium/large avatars */}
        {showDetail && (
          <g className="ai-av-stars">
            <circle className="ai-av-star is-a" cx="12.5" cy="14.5" r="1.05" style={{ fill: 'var(--ai-av-core-inner)' }} />
            <circle className="ai-av-star is-b" cx="52.5" cy="12" r="0.95" style={{ fill: 'var(--ai-av-ridge-glow)' }} />
            <circle className="ai-av-star is-c" cx="54.5" cy="30.5" r="0.85" style={{ fill: 'var(--ai-av-core-inner)' }} />
          </g>
        )}

        {/* Back mountain silhouette (远峰) */}
        <path
          d="M0 54 L15 35 L29 46 L46 31 L64 49 L64 64 L0 64 Z"
          style={{ fill: 'var(--ai-av-mountain-back)' }}
        />

        {/* Front layered mountain silhouette (近峰叠岭) */}
        <path
          d="M0 64 L0 56 L22 39 L36 50 L49 38 L64 52 L64 64 Z"
          style={{ fill: 'var(--ai-av-mountain-front)' }}
        />

        {/* Crisp ridge highlight stroke + flowing alpine light pulse */}
        <path
          d="M0 56 L22 39 L36 50 L49 38 L64 52"
          style={{ stroke: 'var(--ai-av-ridge)' }}
          strokeWidth={size <= 24 ? '2.2' : '1.65'}
          strokeLinejoin="miter"
          strokeOpacity="0.72"
        />
        <path
          className="ai-av-ridge-flow"
          d="M0 56 L22 39 L36 50 L49 38 L64 52"
          pathLength={100}
          style={{ stroke: 'var(--ai-av-ridge-glow)' }}
          strokeWidth={size <= 24 ? '2.4' : '1.9'}
          strokeLinejoin="miter"
          strokeLinecap="round"
        />

        {/* Back half of tilted orbital ring (behind neural prism core for 3D depth) */}
        <g transform="translate(32 22) rotate(-16)">
          <path
            d="M -16.5 0 A 16.5 5.8 0 0 1 16.5 0"
            style={{ stroke: 'var(--ai-av-orbit)' }}
            strokeWidth={strokeOrbit}
            strokeOpacity="0.6"
          />
        </g>

        {/* Hovering & breathing Prism Neural Core (知山智核) */}
        <g className="ai-av-core">
          <path d="M32 10 L42.5 22 L32 34 L21.5 22 Z" style={{ fill: 'var(--ai-av-core-outer)' }} />
          <path d="M32 14.5 L38.5 22 L32 29.5 L25.5 22 Z" style={{ fill: 'var(--ai-av-bg-top)' }} />
          <path
            className="ai-av-core-spark"
            d="M32 17.6 L36 22 L32 26.4 L28 22 Z"
            style={{ fill: 'var(--ai-av-core-inner)' }}
          />
        </g>

        {/* Front half of tilted orbital ring + flowing energy dash + orbiting twin satellites */}
        <g transform="translate(32 22) rotate(-16)">
          <path
            d="M 16.5 0 A 16.5 5.8 0 0 1 -16.5 0"
            style={{ stroke: 'var(--ai-av-orbit)' }}
            strokeWidth={strokeOrbit}
            strokeOpacity="0.95"
          />
          <ellipse
            className="ai-av-orbit-flow"
            cx="0"
            cy="0"
            rx="16.5"
            ry="5.8"
            pathLength={100}
            style={{ stroke: 'var(--ai-av-core-inner)' }}
            strokeWidth={size <= 24 ? '1.7' : '1.35'}
            strokeLinecap="round"
          />
          <g className="ai-av-sat is-a">
            <circle cx="0" cy="0" r={size <= 24 ? '2.4' : '2.1'} style={{ fill: 'var(--ai-av-core-inner)' }} />
          </g>
          <g className="ai-av-sat is-b">
            <circle cx="0" cy="0" r={size <= 24 ? '1.9' : '1.65'} style={{ fill: 'var(--ai-av-core-outer)' }} />
          </g>
        </g>

        {/* Precision corner ticks on medium/large avatars */}
        {size >= 36 && (
          <g className="ai-av-corners" style={{ stroke: 'var(--ai-av-corner)' }} strokeWidth="1.4" strokeLinecap="square">
            <path d="M6 11 V6 H11" />
            <path d="M53 6 H58 V11" />
            <path d="M6 53 V58 H11" />
            <path d="M53 58 H58 V53" />
          </g>
        )}

        {/* Periodic subtle diagonal prism crystal sheen */}
        <rect
          className="ai-av-sheen"
          x="-64"
          y="-16"
          width="192"
          height="96"
          fill={`url(#ai-sheen-${uid})`}
          pointerEvents="none"
        />
      </svg>
    </span>
  )
}

/** Global forum pin (top double bar + vertical tack) */
export function GlobalPinIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M2.5 2.5H13.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" />
      <path
        d="M5 5.5H11L10 9.5H6L5 5.5Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path d="M8 9.5V14" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" />
    </svg>
  )
}

/** Essence / Digest gem badge */
export function EssenceGemIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 2.5H11.5L14 6L8 13.5L2 6L4.5 2.5Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path d="M2.5 6H13.5" stroke="currentColor" strokeWidth={strokeWidth * 0.85} strokeLinecap="square" />
    </svg>
  )
}

/** Bookmark ribbon (toggleable filled state) */
export function BookmarkFlagIcon({
  size = 13,
  className,
  strokeWidth = 1.6,
  filled = false,
}: SwissIconProps & { filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 2.5H12.5V13.5L8 10.5L3.5 13.5V2.5Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

/** Bell icon for thread watching */
export function BellWatchIcon({
  size = 13,
  className,
  strokeWidth = 1.6,
  filled = false,
}: SwissIconProps & { filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M8 2V3.5M4 7.5C4 5.3 5.8 3.5 8 3.5C10.2 3.5 12 5.3 12 7.5V11L13.5 12.5H2.5L4 11V7.5Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path d="M6.5 14H9.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" />
    </svg>
  )
}

/** Swiss angular quote marks for floor quoting */
export function QuoteMarksIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M2.5 4.5H6.5V8.5L4 12H2.5L4.5 8.5H2.5V4.5Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M9.5 4.5H13.5V8.5L11 12H9.5L11.5 8.5H9.5V4.5Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

/** Compact forum list rows icon */
export function LayoutCompactIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M2.5 3.5H13.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" />
      <path d="M2.5 8H13.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" />
      <path d="M2.5 12.5H13.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" />
    </svg>
  )
}

/** Preview cards layout icon */
export function LayoutCardsIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <rect x="2.5" y="2.5" width="11" height="4.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="miter" />
      <rect x="2.5" y="9" width="11" height="4.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="miter" />
    </svg>
  )
}

/** Section folder icon for forum board groups */
export function SectionFolderIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M2 3.5H6.5L8 5.2H14V12.5H2V3.5Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

/** Square pencil for editing replies */
export function EditPencilIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M10.5 2.5L13.5 5.5L6 13H3V10L10.5 2.5Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

/** Floor elevator up/down jump arrows */
export function ElevatorArrowsIcon({ size = 13, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M5 6.5L8 3L11 6.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" strokeLinejoin="miter" />
      <path d="M5 9.5L8 13L11 9.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" strokeLinejoin="miter" />
    </svg>
  )
}

/** Swiss geometric capital B — Bold Markdown formatting */
export function FormatBoldIcon({ size = 14, className, strokeWidth = 1.85 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M4.2 2.8v10.4" />
      <path d="M4.2 2.8h4.8l1.8 1.5v1.9L9 7.8H4.2" />
      <path d="M4.2 7.8h5.5l2 1.6v2.2l-2 1.6H4.2" />
    </svg>
  )
}

/** Swiss geometric slanted I with architectural serifs — Italic Markdown formatting */
export function FormatItalicIcon({ size = 14, className, strokeWidth = 1.65 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M6.4 2.8h5.2" />
      <path d="M4.4 13.2h5.2" />
      <path d="M9.4 2.8 6.6 13.2" />
    </svg>
  )
}

/** Swiss geometric stepped S bisected by horizontal rule — Strikethrough formatting */
export function FormatStrikeIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.2 8h11.6" />
      <path d="M11.2 4.6 9.8 3H6L4.6 4.4v1.4L6.2 6.6" />
      <path d="M9.8 9.4 11.4 10.2v1.4L10 13H6.2L4.8 11.4" />
    </svg>
  )
}

/** Swiss sharp angle brackets with slash — Inline Code formatting */
export function FormatCodeIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M5 4.4 2 8l3 3.6" />
      <path d="M11 4.4 14 8l-3 3.6" />
      <path d="M9.1 3.2 6.9 12.8" />
    </svg>
  )
}

/** Swiss geometric capital H — Section Heading formatting */
export function FormatHeadingIcon({ size = 14, className, strokeWidth = 1.7 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M3.8 2.8v10.4" />
      <path d="M12.2 2.8v10.4" />
      <path d="M3.8 8h8.4" />
    </svg>
  )
}

/** Swiss three square bullets with horizontal lines — Unordered List formatting */
export function FormatBulletListIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="3" width="2" height="2" fill="currentColor" stroke="none" />
      <rect x="2" y="7" width="2" height="2" fill="currentColor" stroke="none" />
      <rect x="2" y="11" width="2" height="2" fill="currentColor" stroke="none" />
      <path d="M6.2 4h7.6M6.2 8h7.6M6.2 12h7.6" />
    </svg>
  )
}

/** Swiss stacked architectural 1/2 numerals with lines — Ordered List formatting */
export function FormatOrderedListIcon({ size = 14, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.4 3h1.2v3.4M2.2 6.4h2.6" strokeWidth={1.3} />
      <path d="M2.2 9.4h2.6v2H2.2v2.1h2.8" strokeWidth={1.3} />
      <path d="M7.4 4.6h6.4M7.4 11.4h6.4" />
    </svg>
  )
}

/** Swiss rectangular code terminal frame with sharp brackets — Fenced Code Block */
export function FormatCodeBlockIcon({ size = 14, className, strokeWidth = 1.5 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="1.6" y="2" width="12.8" height="12" />
      <path d="M6.2 5.6 4 8l2.2 2.4" strokeWidth={1.45} />
      <path d="M9.8 5.6 12 8l-2.2 2.4" strokeWidth={1.45} />
    </svg>
  )
}

/** Swiss architectural 3×3 data grid — Markdown Table insertion */
export function FormatTableIcon({ size = 14, className, strokeWidth = 1.5 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2.4" width="12" height="11.2" />
      <path d="M2 5.8h12M2 9.6h12M6 5.8v7.8M10 5.8v7.8" />
    </svg>
  )
}

/** Swiss editorial horizontal rule between paragraph guides — Horizontal Divider */
export function FormatDividerIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M4.6 3.6h6.8" strokeOpacity="0.45" />
      <path d="M2 8h12" strokeWidth={1.85} />
      <path d="M4.6 12.4h6.8" strokeOpacity="0.45" />
    </svg>
  )
}

/** Swiss geometric square smile — Sticker & Expression picker trigger */
export function EmojiFaceIcon({ size = 14, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="12" height="12" />
      <path d="M5.6 6.2v.6M10.4 6.2v.6M5.4 10.2c.8.8 1.7.4 2.6.4s1.8.4 2.6-.4" />
    </svg>
  )
}

/** Swiss geometric built-in device authenticator (laptop/device screen with biometric sensor core) */
export function PasskeyDeviceIcon({ size = 15, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.2" y="2.5" width="11.6" height="8.5" />
      <path d="M1.2 13.5h13.6" />
      <rect x="6.5" y="5.2" width="3" height="3" />
    </svg>
  )
}

/** Swiss geometric hardware security key / roaming passkey emblem */
export function PasskeyKeyIcon({ size = 15, className, strokeWidth = 1.55 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="1.8" y="4.5" width="6.2" height="7" />
      <rect x="4.1" y="7" width="1.6" height="2" fill="currentColor" stroke="none" />
      <path d="M8 8h6.2M11.6 8v2.4M14.2 8v1.8" />
    </svg>
  )
}

/** Handcrafted geometric GitHub brand mark (inherits currentColor across light & dark) */
export function GitHubMarkIcon({ size = 15, className }: SwissIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      className={cls(className)}
    >
      <path d="M8 0.5a7.5 7.5 0 0 0-2.37 14.62c.38.07.52-.16.52-.36v-1.3c-2.1.46-2.54-.89-2.54-.89-.34-.88-.84-1.11-.84-1.11-.69-.47.05-.46.05-.46.76.05 1.16.78 1.16.78.68 1.16 1.77.82 2.2.63.07-.49.26-.82.48-1.01-1.68-.19-3.44-.84-3.44-3.73 0-.82.3-1.5.78-2.03-.08-.19-.34-.96.07-2 0 0 .64-.2 2.08.78a7.2 7.2 0 0 1 3.78 0c1.44-.98 2.08-.78 2.08-.78.41 1.04.15 1.81.07 2 .49.53.78 1.2.78 2.03 0 2.9-1.77 3.54-3.45 3.72.27.24.52.7.52 1.41v2.09c0 .2.13.44.52.36A7.5 7.5 0 0 0 8 0.5Z" />
    </svg>
  )
}

/** Handcrafted Google multicolor geometric G brand mark */
export function GoogleMarkIcon({ size = 15, className }: SwissIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      className={cls(className)}
    >
      <path
        fill="#4285F4"
        d="M17.16 9.2c0-.61-.05-1.2-.16-1.77H9.18v3.35h4.47a3.82 3.82 0 0 1-1.66 2.51v2.09h2.68c1.57-1.45 2.49-3.58 2.49-6.18Z"
      />
      <path
        fill="#34A853"
        d="M9.18 17.32c2.25 0 4.13-.75 5.51-2.02l-2.68-2.09c-.74.5-1.7.8-2.83.8-2.18 0-4.03-1.47-4.69-3.45H1.72v2.15a8.33 8.33 0 0 0 7.46 4.61Z"
      />
      <path
        fill="#FBBC05"
        d="M4.49 10.56a5 5 0 0 1 0-3.12V5.29H1.72a8.33 8.33 0 0 0 0 7.42l2.77-2.15Z"
      />
      <path
        fill="#EA4335"
        d="M9.18 3.99c1.22 0 2.32.42 3.18 1.24l2.39-2.39C13.3 1.49 11.42.68 9.18.68a8.33 8.33 0 0 0-7.46 4.61l2.77 2.15c.66-1.98 2.51-3.45 4.69-3.45Z"
      />
    </svg>
  )
}

/** Swiss sharp angular lightning bolt for Check-in Crit Card */
export function CritBoltIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M9.5 1.5L3.2 9h4.6L6.5 14.5L12.8 7H8.2L9.5 1.5Z" />
    </svg>
  )
}

/** Swiss faceted shield with frost calibration mark for Streak Freeze Shield */
export function FreezeShieldIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 1.6L13.4 3.6v4.6c0 3.2-2.2 5.2-5.4 6.3C4.8 13.4 2.6 11.4 2.6 8.2V3.6L8 1.6Z" />
      <path d="M8 5.2v5.4M5.6 7.9h4.8" />
    </svg>
  )
}

/** Swiss nib & double-up chevron for 24h Ink Double Earnings Booster */
export function InkBoostIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M2.5 13.5h11" />
      <path d="M4.5 9.8L8 6.3l3.5 3.5" />
      <path d="M4.5 6.2L8 2.7l3.5 3.5" />
    </svg>
  )
}

/** Swiss notched precision coupon / discount voucher icon */
export function CouponTagIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M1.8 3.6h12.4v3h-1.2v2.8h1.2v3H1.8v-3H3V6.6H1.8v-3Z" />
      <path d="M6.2 10.2l3.6-4.4" />
      <rect x="5.5" y="5.5" width="1.3" height="1.3" fill="currentColor" stroke="none" />
      <rect x="9.2" y="9.2" width="1.3" height="1.3" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss geometric defusal shield with hazard cross for Mines Safety Shield */
export function MineShieldIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <path d="M8 1.6L13.4 3.6v4.6c0 3.2-2.2 5.2-5.4 6.3C4.8 13.4 2.6 11.4 2.6 8.2V3.6L8 1.6Z" />
      <path d="M6.1 6.1l3.8 3.8M9.9 6.1l-3.8 3.8" />
    </svg>
  )
}

/** Swiss twin stacked playing cards for Blackjack Free Entry Chip */
export function BlackjackCardIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="5.6" y="2" width="8.2" height="10.4" />
      <path d="M5.6 4.4H2.4v9.6h7.8v-1.6" />
      <path d="M9.7 5.2L11.4 7.2 9.7 9.2 8 7.2Z" />
    </svg>
  )
}

/** Swiss geometric color swatch fan for Nickname Colors & Identity Styles */
export function PaletteSwatchIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2" width="5.2" height="12" />
      <path d="M7.2 3.2L11.8 4.4L9.2 14H7.2" />
      <path d="M10.4 7.4L14 9.5L11.4 14H9.2" />
      <rect x="3.9" y="10.2" width="1.4" height="1.4" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Swiss digital identity pass card theme icon */
export function IdCardThemeIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="1.8" y="3" width="12.4" height="10" />
      <path d="M1.8 6h12.4" />
      <rect x="3.6" y="7.8" width="2.8" height="3.2" />
      <path d="M8.2 8.4h4M8.2 10.6h2.8" />
    </svg>
  )
}

/** Swiss square seal ink finish icon */
export function SealFinishIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2.2" y="2.2" width="11.6" height="11.6" />
      <rect x="4.8" y="4.8" width="6.4" height="6.4" />
      <path d="M8 4.8v6.4M4.8 8h6.4" />
    </svg>
  )
}

/** Swiss architectural left binding spine icon for Floor Ink Spine cosmetics */
export function FloorSpineIcon({ size = 15, className, strokeWidth = 1.6 }: SwissIconProps) {
  return (
    <svg {...BASE} width={size} height={size} strokeWidth={strokeWidth} className={cls(className)}>
      <rect x="2" y="2.4" width="2.6" height="11.2" fill="currentColor" stroke="none" />
      <rect x="2" y="2.4" width="12" height="11.2" />
      <path d="M6.8 5.6h5M6.8 8.4h4.2M6.8 11.2h3" />
    </svg>
  )
}
