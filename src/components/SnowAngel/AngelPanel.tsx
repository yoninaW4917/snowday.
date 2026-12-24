import { audio } from '@/utilities/audio'
import { useAngel } from './angelState'

export function useAngelHint() {
  const { phase, wings, gown } = useAngel()
  if (phase === 'falling') return 'Arms out, fall back…'
  if (phase === 'standing') return 'Careful getting up.'
  if (phase === 'done') return 'There it is. Draw a halo with your finger, or make another.'
  if (wings < 0.75) return 'Take a hand and sweep it up and down.'
  if (gown < 0.75) return 'Lovely wings. Now swing the legs for the gown.'
  return 'That is a proper angel. Stand up and have a look.'
}

const Meter = ({ label, v }: { label: string; v: number }) => (
  <div className="meter" role="progressbar" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
    <span>{label}</span><i><b style={{ width: `${Math.min(1, v) * 100}%` }} /></i>
  </div>
)

export function AngelPanel() {
  const { phase, wings, gown, flap, stand, fresh, set } = useAngel()
  const full = wings >= 0.75 && gown >= 0.75
  return (
    <div className="dock">
      {phase === 'lying' && (
        <>
          <Meter label="Wings" v={wings} />
          <Meter label="Gown" v={gown} />
          <button className="btn quiet" onClick={() => set({ flap: flap + 1 })}>Flap for me</button>
          <button className={`btn ${full ? 'glow' : 'quiet'}`} onClick={() => set({ stand: stand + 1 })}>Stand up</button>
        </>
      )}
      {(phase === 'done' || phase === 'lying') && (
        <button className={phase === 'done' ? 'btn' : 'link'} onClick={() => { set({ fresh: fresh + 1 }); audio.tap() }}>
          {phase === 'done' ? 'Fresh snow, new angel' : 'Clear the snow'}
        </button>
      )}
    </div>
  )
}
