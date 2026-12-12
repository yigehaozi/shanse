import type { ReactionKind } from './types'

export function EyeIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className="sw-ico"
    >
      <path d="M1.5 8 4.4 4.2h7.2L14.5 8l-2.9 3.8H4.4L1.5 8Z" />
      <rect x="6.6" y="6.6" width="2.8" height="2.8" />
    </svg>
  )
}

export function HeartIcon({ size = 13, filled = false }: { size?: number; filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className="sw-ico"
    >
      <path d="M8 13.4 2.2 7.8V4.6L4.6 2.6 8 5.4l3.4-2.8 2.4 2v3.2L8 13.4Z" />
    </svg>
  )
}

export function CommentIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className="sw-ico"
    >
      <path d="M2 2.4h12v8.4H6.4L3 13.6v-2.8H2V2.4Z" />
      <path d="M5 5.8h6M5 8.2h3.6" />
    </svg>
  )
}

export function RssIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className="sw-ico"
    >
      <path d="M2.6 7.4A6 6 0 0 1 8.6 13.4" />
      <path d="M2.6 2.8A10.6 10.6 0 0 1 13.2 13.4" />
      <rect x="2.4" y="11.4" width="2.4" height="2.4" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function ListIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className="sw-ico"
    >
      <path d="M5.6 4h8M5.6 8h8M5.6 12h8" />
      <rect x="2.2" y="3.2" width="1.6" height="1.6" fill="currentColor" stroke="none" />
      <rect x="2.2" y="7.2" width="1.6" height="1.6" fill="currentColor" stroke="none" />
      <rect x="2.2" y="11.2" width="1.6" height="1.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function MenuIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className="sw-ico"
    >
      <path d="M2.2 4h11.6M2.2 8h11.6M2.2 12h11.6" />
    </svg>
  )
}

/**
 * Custom Swiss Industrial 2-Tone Geometric Reaction Icons (zero system emoji).
 * Strict 16×16 architectural grid, sharp miter joins, subtle Vermilion focal accent.
 */
export function ReactionIcon({
  kind,
  active = false,
  size = 14,
}: {
  kind: ReactionKind
  active?: boolean
  size?: number
}) {
  const accent = active ? 'currentColor' : 'var(--accent)'

  switch (kind) {
    case 'insight':
      // Sharp geometric voltage bolt with Vermilion tip dot
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="square"
          strokeLinejoin="miter"
          aria-hidden="true"
        >
          <path
            d="M9.6 1.5 3.6 9h4.1L6.4 14.5 12.4 7H8.3l1.3-5.5Z"
            fill={active ? 'currentColor' : 'none'}
            fillOpacity={active ? 0.16 : 0}
          />
          <rect x="7.1" y="7.2" width="1.8" height="1.8" fill={accent} stroke="none" />
        </svg>
      )

    case 'spoton':
      // Precision optical bullseye crosshair with Vermilion center target
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="square"
          strokeLinejoin="miter"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="10" height="10" />
          <path d="M8 1v2M8 13v2M1 8h2M13 8h2" />
          <rect x="6.5" y="6.5" width="3" height="3" fill={accent} stroke="none" />
        </svg>
      )

    case 'useful':
      // Architectural 45° open-end utility spanner
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="square"
          strokeLinejoin="miter"
          aria-hidden="true"
        >
          <path d="M13.6 4.4 11.3 6.7 9.3 4.7 11.6 2.4a3.5 3.5 0 0 0-4.4 4.8l-4.9 4.9 1.6 1.6 4.9-4.9a3.5 3.5 0 0 0 4.8-4.4Z" />
          <rect x="3.5" y="10.9" width="1.6" height="1.6" fill={accent} stroke="none" />
        </svg>
      )

    case 'cheers':
      // Minimalist rectilinear espresso cup + saucer + vertical aroma lines
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="square"
          strokeLinejoin="miter"
          aria-hidden="true"
        >
          <path d="M2.4 6.4h8.2v5.4H2.4V6.4Z" />
          <path d="M10.6 7.6h2.6v3h-2.6" />
          <path d="M1.8 14h9.4" />
          <path d="M5.1 2.2v2.2" stroke={accent} />
          <path d="M7.9 2.9v1.5" />
        </svg>
      )
  }
}

export function BookmarkOutlineIcon({ size = 13, filled = false }: { size?: number; filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d="M3.5 2h9v12l-4.5-3.1L3.5 14V2Z" />
    </svg>
  )
}

export function QuoteCiteIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d="M2.5 5h4v4.2L4.2 12H2.5l1.6-2.8H2.5V5Z" />
      <path d="M9.5 5h4v4.2L11.2 12H9.5l1.6-2.8H9.5V5Z" />
    </svg>
  )
}

export function DownloadExportIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d="M8 2.2v7.6" />
      <path d="M4.8 7 8 10.2 11.2 7" />
      <path d="M2.5 11.5v2h11v-2" />
    </svg>
  )
}

export function PrinterIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d="M4.5 5.5V2.2h7v3.3" />
      <path d="M4.5 11.5H2.2V5.5h11.6v6h-2.3" />
      <rect x="4.5" y="9.2" width="7" height="4.6" />
    </svg>
  )
}

export function MarkdownDocIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <rect x="1.8" y="3.2" width="12.4" height="9.6" />
      <path d="M4.2 10.2V5.8l2 2.4 2-2.4v4.4" />
      <path d="M11.2 5.8v4.2m0 0-1.4-1.4m1.4 1.4 1.4-1.4" />
    </svg>
  )
}

/** Crisp Swiss Industrial architectural checkmark (replaces raw ✓ symbol) */
export function SwissCheckIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d="M2.8 8.4 6.4 12 13.4 4.2" />
    </svg>
  )
}

/** 2×2 Swiss architectural grid icon for All Circles rail item (replaces raw ⊞) */
export function CircleGridIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="4.8" height="4.8" />
      <rect x="9.2" y="2" width="4.8" height="4.8" />
      <rect x="2" y="9.2" width="4.8" height="4.8" />
      <rect x="9.2" y="9.2" width="4.8" height="4.8" />
    </svg>
  )
}

/** Swiss geometric signal bell icon for Notifications rail item (replaces raw ◉) */
export function SignalBellIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d="M4.2 7a3.8 3.8 0 0 1 7.6 0v3.5l1.4 1.5H2.8l1.4-1.5V7Z" />
      <path d="M6.4 13.8h3.2" />
    </svg>
  )
}

/** Swiss geometric identity badge icon for Account rail item (replaces raw ◈) */
export function IdentityPassIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <rect x="2" y="2.5" width="12" height="11" />
      <rect x="6.2" y="5" width="3.6" height="3.2" />
      <path d="M4.5 11.4c0-1.4 1.3-2.1 3.5-2.1s3.5.7 3.5 2.1" />
    </svg>
  )
}
