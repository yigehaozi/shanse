/**
 * Original Swiss Industrial Contact Icons (email envelope & dual-bubble chat).
 * Hand-drawn on a strict 16×16 architectural grid — zero external icon libraries.
 */
export function ContactIcon({ kind, size = 15 }: { kind: 'email' | 'wechat'; size?: number }) {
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
      {kind === 'email' ? (
        <>
          <rect x="1.8" y="3.2" width="12.4" height="9.6" />
          <path d="M2.2 3.8 8 8.4l5.8-4.6" />
        </>
      ) : (
        <>
          <path d="M1.8 2.6h8.4v6.2H5.6L3.2 10.8V8.8H1.8V2.6Z" />
          <path d="M10.2 6.6h4v5.6h-1.4v1.6l-2-1.6H6.2V8.8" />
          <rect x="4.2" y="5" width="1.2" height="1.2" fill="currentColor" stroke="none" />
          <rect x="6.8" y="5" width="1.2" height="1.2" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  )
}
