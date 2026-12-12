/**
 * Pure Swiss Architectural Drafting Grid & Corner Registration Ticks
 * Zero WebGL blue/purple clouds, zero GPU fog — razor-thin 1px structural guides only.
 */
interface SpatialBackdropProps {
  modeIndex?: number
}

export function SpatialBackdrop({ modeIndex = 0 }: SpatialBackdropProps) {
  return (
    <div className="sw-grid-backdrop" data-mode-index={modeIndex} aria-hidden="true">
      <span className="sw-grid-v sw-grid-v-1" />
      <span className="sw-grid-v sw-grid-v-2" />
      <span className="sw-grid-h sw-grid-h-1" />
      <span className="sw-reg-mark sw-reg-tl">+</span>
      <span className="sw-reg-mark sw-reg-tr">+</span>
      <span className="sw-reg-mark sw-reg-bl">+</span>
      <span className="sw-reg-mark sw-reg-br">+</span>
    </div>
  )
}
