import { motion } from 'framer-motion'
import { ACTIVITIES, useStore } from '@/state/store'
import { audio } from '@/utilities/audio'
import { ACTIVITY_INFO, Icon } from './activities'

const sag = (x: number) => 2 + 15 * (1 - (2 * x - 1) ** 2)

/** The activity selector: a string of lights. The one you are in is lit. */
export function Garland() {
  const view = useStore((s) => s.view)
  const go = useStore((s) => s.go)
  const wire = Array.from({ length: 41 }, (_, i) => {
    const x = i / 40
    return `${i ? 'L' : 'M'}${(x * 100).toFixed(1)} ${sag(x).toFixed(2)}`
  }).join('')

  return (
    <motion.nav
      className="garland"
      aria-label="Activities"
      initial={{ y: -150 }}
      animate={{ y: 0 }}
      exit={{ y: -150 }}
      transition={{ type: 'spring', stiffness: 70, damping: 13, delay: 0.25 }}
    >
      <svg className="wire" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden><path d={wire} vectorEffect="non-scaling-stroke" /></svg>
      <ul>
        {ACTIVITIES.map((a, i) => {
          const x = 0.1 + i * 0.2
          const on = view === a
          return (
            <li key={a} style={{ left: `${x * 100}%`, top: `${sag(x) * 2}px` }}>
              <motion.button
                className="bulb"
                aria-current={on ? 'page' : undefined}
                onClick={() => go(a)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && audio.hover()}
                style={{ originY: 0, originX: 0.5 }}
                whileHover={{ rotate: [0, 11, -8, 5, -2, 0], transition: { duration: 1.1 } }}
                whileTap={{ scale: 0.94 }}
              >
                <span className="socket" />
                <span className="glass"><Icon>{ACTIVITY_INFO[a].icon}</Icon></span>
                <span className="bulb-tag">{ACTIVITY_INFO[a].short}</span>
              </motion.button>
            </li>
          )
        })}
      </ul>
    </motion.nav>
  )
}
