import { motion } from 'framer-motion'
import { useEffect } from 'react'
import { SnowCap } from '@/components/ui/SnowCap'
import { rigInput } from '@/components/WinterEnvironment/views'
import { useStore } from '@/state/store'
import { audio } from '@/utilities/audio'
import { clamp } from '@/utilities/math'
import { quality } from '@/utilities/device'

export function Landing() {
  const go = useStore((s) => s.go)

  // Scrolling walks toward the title; far enough and you are through it.
  useEffect(() => {
    let touchY = 0
    let done = false
    const push = (d: number) => {
      rigInput.scrub = clamp(rigInput.scrub + d)
      if (rigInput.scrub >= 1 && !done) { done = true; go('playground') }
    }
    const wheel = (e: WheelEvent) => push(e.deltaY / 1500)
    const start = (e: TouchEvent) => { touchY = e.touches[0].clientY }
    const move = (e: TouchEvent) => { push((touchY - e.touches[0].clientY) / 420); touchY = e.touches[0].clientY }
    addEventListener('wheel', wheel, { passive: true })
    addEventListener('touchstart', start, { passive: true })
    addEventListener('touchmove', move, { passive: true })
    return () => {
      removeEventListener('wheel', wheel)
      removeEventListener('touchstart', start)
      removeEventListener('touchmove', move)
    }
  }, [go])

  return (
    <motion.main className="page landing" exit={{ opacity: 0, y: 40, transition: { duration: 0.45 } }}>
      <h1 className="sr-only">SNOWDAY</h1>
      <div className="landing-copy">
        <motion.p className="serif subtitle" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 1 }}>
          A little winter, whenever you need it.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2, type: 'spring', stiffness: 90, damping: 14 }}>
          <button className="cta" onClick={() => go('playground')} onPointerEnter={() => audio.hover()}>
            <SnowCap className="cta-cap" />
            ENTER THE SNOW
          </button>
        </motion.div>
      </div>
      <motion.p className="interactive-note" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }}>
        <svg viewBox="0 0 44 24" aria-hidden><path d="M3 15c5-9 11 6 17-2s9 3 13-3" pathLength={1} /><circle r="4" /></svg>
        {quality.coarse ? 'Everything here can be touched. Try a letter.' : 'Everything here can be touched. Stir the air, poke a letter.'}
      </motion.p>
    </motion.main>
  )
}
