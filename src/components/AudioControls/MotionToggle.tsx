import { useCalm, useStore } from '@/state/store'

export function MotionToggle() {
  const calm = useCalm()
  const toggle = useStore((s) => s.toggleMotion)
  return (
    <button className="toggle" aria-pressed={calm} aria-label="Reduce motion" title={calm ? 'Motion is reduced' : 'Reduce motion'} onClick={toggle}>
      <svg viewBox="0 0 24 24" className="motion-icon" aria-hidden data-calm={calm || undefined}>
        <path d="M3 9c3-3 6 3 9 0s6 3 9 0" /><path d="M3 15c3-3 6 3 9 0s6 3 9 0" />
        {calm && <path d="M4 20 20 4" />}
      </svg>
    </button>
  )
}
