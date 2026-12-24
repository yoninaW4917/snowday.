import { motion } from 'framer-motion'
import { useEffect } from 'react'
import { ACTIVITY_INFO } from '@/components/Navigation/activities'
import { hotspotEls } from '@/components/Navigation/hotspots'
import { setCursor } from '@/components/SnowParticles/cursorState'
import { onStage } from '@/components/WinterEnvironment/stage'
import { rigInput } from '@/components/WinterEnvironment/views'
import { ACTIVITIES, useStore } from '@/state/store'
import { audio } from '@/utilities/audio'
import { clamp } from '@/utilities/math'

export function Playground() {
  const go = useStore((s) => s.go)

  // Drag the valley to look around it; wheel to lean in.
  useEffect(() => {
    let last: { x: number; y: number; id: number } | null = null
    const down = (e: PointerEvent) => {
      if (!onStage(e)) return
      last = { x: e.clientX, y: e.clientY, id: e.pointerId }
      setCursor('grabbing')
    }
    const move = (e: PointerEvent) => {
      if (!last || e.pointerId !== last.id) return
      rigInput.yaw = clamp(rigInput.yaw - ((e.clientX - last.x) / innerWidth) * 1.5, -0.62, 0.62)
      rigInput.pitch = clamp(rigInput.pitch + ((e.clientY - last.y) / innerHeight) * 9, -3.5, 5)
      last = { x: e.clientX, y: e.clientY, id: e.pointerId }
    }
    const up = () => { last = null; setCursor('idle') }
    const wheel = (e: WheelEvent) => { rigInput.dolly = clamp(rigInput.dolly - e.deltaY / 900, -0.35, 1) }
    addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    addEventListener('wheel', wheel, { passive: true })
    return () => {
      removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      removeEventListener('wheel', wheel)
      setCursor('idle')
    }
  }, [])

  return (
    <motion.main className="page playground" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 1.3, duration: 0.7 } }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
      <h1 className="sr-only">The winter playground</h1>
      <button className="back wordmark" onClick={() => go('landing')} aria-label="SNOWDAY, back to the start">SNOWDAY</button>
      <div className="hotspots">
        {ACTIVITIES.map((a) => (
          <button
            key={a}
            className="hotspot"
            ref={(el) => { if (el) hotspotEls.set(a, el); else hotspotEls.delete(a) }}
            onClick={() => go(a)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && audio.hover()}
          >
            <span className="hotspot-tag">{ACTIVITY_INFO[a].title}</span>
            <i />
          </button>
        ))}
      </div>
      <footer className="playground-foot">
        <p className="serif">Drag to look around. Follow the footprints.</p>
        <button className="link" onClick={() => go('closing')}>Call it a day</button>
      </footer>
    </motion.main>
  )
}
