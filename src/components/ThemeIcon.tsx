import type { ThemeMode } from '../hooks/useTheme'

/**
 * Original Swiss Industrial Theme Icons (16×16 architectural grid, sharp miter joins).
 * Hand-drawn from scratch for Shanse — zero external icon libraries.
 */
export function ThemeIcon({ mode, size = 15 }: { mode: ThemeMode; size?: number }) {
  return (
    <svg
      className="is-visible sw-ico"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      {mode === 'auto' ? (
        <>
          <rect x="2" y="2.5" width="12" height="8.5" />
          <path d="M5.5 13.8h5M8 11v2.8" />
        </>
      ) : mode === 'light' ? (
        <>
          <rect x="5.4" y="5.4" width="5.2" height="5.2" />
          <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
        </>
      ) : (
        <path d="M12.8 10.2A5.6 5.6 0 0 1 5.8 3.2 5.8 5.8 0 1 0 12.8 10.2Z" />
      )}
    </svg>
  )
}
