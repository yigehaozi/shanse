interface BrandMarkProps {
  size?: number
  className?: string
  inverted?: boolean
}

/**
 * Precision Swiss Industrial geometric emblem for 山色 (Shanse · Shanse):
 * "叠峰双 S" — Twin parallel diagonal mountain ridges forming a fluid S-cadence
 * with a misty lower-left foothill ("山色有无中") and a top-right Vermilion keystone (#FF4D00).
 * Strictly centered & flush-aligned on a 36×36 grid (x: 5..31, y: 7.5..28.5).
 */
export function BrandMark({ size = 28, className, inverted = false }: BrandMarkProps) {
  const fg = inverted ? 'var(--bg)' : 'currentColor'

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {inverted && <rect width="36" height="36" fill="currentColor" />}
      {/* Upper mountain S-ribbon (x: 5..24.5, y: 7.5..17.5) */}
      <path d="M5 17.5L15 7.5H24.5L14.5 17.5H5Z" fill={fg} />
      {/* Lower echoing mountain ridge (x: 11.5..31, y: 18.5..28.5) */}
      <path d="M11.5 28.5L21.5 18.5H31L21 28.5H11.5Z" fill={fg} />
      {/* Lower-left misty foothill echo ("山色有无中", flush left x: 5 & bottom y: 28.5) */}
      <path d="M5 28.5L11.5 22V28.5H5Z" fill={fg} fillOpacity="0.34" />
      {/* Top-right Vermilion keystone square (flush top y: 7.5 & right x: 31) */}
      <rect x="25.5" y="7.5" width="5.5" height="5.5" fill="var(--accent, #FF4D00)" />
    </svg>
  )
}

interface BrandLogoProps {
  size?: number
  label?: string
  sublabel?: string
  showText?: boolean
}

const HAS_CJK_RE = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/

export function BrandLogo({ size = 28, label = '山色', sublabel, showText = true }: BrandLogoProps) {
  const trimmed = label.trim()
  const isCjk = HAS_CJK_RE.test(trimmed)
  const display = isCjk ? trimmed : trimmed.toUpperCase()
  const dot = display.indexOf('.')

  return (
    <span className="sw-logo-lockup">
      <BrandMark size={size} className="sw-logo-mark" />
      {showText && trimmed && (
        <span className="sw-logo-text">
          <strong className={`sw-logo-word${isCjk ? ' is-cjk' : ''}`}>
            {dot >= 0 ? (
              <>
                {display.slice(0, dot)}
                <span>.</span>
                {display.slice(dot + 1)}
              </>
            ) : (
              display
            )}
          </strong>
          {sublabel && <em className="sw-logo-sub">{sublabel}</em>}
        </span>
      )}
    </span>
  )
}
