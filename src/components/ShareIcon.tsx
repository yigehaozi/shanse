/**
 * Original Swiss Industrial Share Node Icon (16×16 architectural square nodes).
 * Hand-drawn from scratch for Shanse — zero external icon libraries.
 */
export function ShareIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className="sw-ico"
    >
      <rect x="10.2" y="2" width="3.6" height="3.6" />
      <rect x="2.2" y="6.2" width="3.6" height="3.6" />
      <rect x="10.2" y="10.4" width="3.6" height="3.6" />
      <path d="M5.8 7.2 10.2 4.6M5.8 8.8l4.4 2.6" />
    </svg>
  )
}
