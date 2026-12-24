import { useEffect, useState } from 'react'
import { useStore } from '@/state/store'

/** A snowball rolls and grows until the valley is ready, then the white opens. */
export function Loader() {
  const ready = useStore((s) => s.ready)
  const [stage, setStage] = useState<'rolling' | 'opening' | 'gone'>('rolling')
  useEffect(() => {
    if (!ready) return
    const a = setTimeout(() => setStage('opening'), 500)
    const b = setTimeout(() => setStage('gone'), 2100)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [ready])
  if (stage === 'gone') return null
  return (
    <div className="loader" data-stage={stage} role="status">
      <div className="loader-track"><i /><b /></div>
      <p className="serif">Waiting for snow</p>
    </div>
  )
}
