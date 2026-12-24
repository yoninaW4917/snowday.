import { useStore } from '@/state/store'

/** Off by default; five little bars that dance only while sound is on. */
export function SoundToggle() {
  const sound = useStore((s) => s.sound)
  const toggle = useStore((s) => s.toggleSound)
  return (
    <button className="toggle" aria-pressed={sound} aria-label="Sound" title={sound ? 'Sound on (M)' : 'Sound off (M)'} onClick={toggle}>
      <span className="bars" data-on={sound || undefined} aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} />)}</span>
      <span className="toggle-text">{sound ? 'Sound on' : 'Sound off'}</span>
    </button>
  )
}
