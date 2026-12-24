import { useGlobe } from './globeState'

export function useGlobeHint() {
  const flurry = useGlobe((s) => s.flurry)
  if (flurry > 0.6) return 'Whiteout in the village. Give it a moment.'
  if (flurry > 0.25) return 'It is coming down softly now.'
  return 'Turn it slowly to look around. Turn it fast and see what happens.'
}

export function GlobePanel() {
  const { spinning, train, shakes, turn, settle, set } = useGlobe()
  return (
    <div className="dock">
      <div className="row">
        <button className="btn round" aria-label="Turn left" onClick={() => set({ turn: turn - 1 })}><Arrow flip /></button>
        <button className="btn" onClick={() => set({ shakes: shakes + 1 })}>Shake the globe</button>
        <button className="btn round" aria-label="Turn right" onClick={() => set({ turn: turn + 1 })}><Arrow /></button>
      </div>
      <Switch label="Train" on={train} onClick={() => set({ train: !train })} />
      <Switch label="Slow turn" on={spinning} onClick={() => set({ spinning: !spinning })} />
      <button className="link" onClick={() => set({ settle: settle + 1 })}>Let it settle</button>
    </div>
  )
}

const Arrow = ({ flip }: { flip?: boolean }) => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden style={flip ? { transform: 'scaleX(-1)' } : undefined}><path d="M5 15a7.5 5 0 1 0 5-8.5M10 3v4l4 .5" transform="matrix(-1 0 0 1 24 1)" /></svg>
)
const Switch = ({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) => (
  <button className="switch" role="switch" aria-checked={on} onClick={onClick}><i />{label}</button>
)
