import { motion } from 'framer-motion'
import { useStore } from '@/state/store'

const count = (n: number, one: string, many: string) => (n === 1 ? `one ${one}` : `${n} ${many}`)

/** The quiet end of the day: the camera looks up, and the site says goodnight. */
export function Closing() {
  const go = useStore((s) => s.go)
  const { stats, best } = useStore()
  const deeds = [
    stats.snowmen && `built ${count(stats.snowmen, 'snowman', 'snowmen')}`,
    stats.angels && `left ${count(stats.angels, 'angel', 'angels')} in the snow`,
    stats.thrown && `threw ${count(stats.thrown, 'snowball', 'snowballs')}${best ? ` (best round: ${best})` : ''}`,
    stats.shakes && `shook the globe ${stats.shakes === 1 ? 'once' : `${stats.shakes} times`}`,
  ].filter(Boolean) as string[]
  const line = deeds.length > 1 ? `${deeds.slice(0, -1).join(', ')} and ${deeds.at(-1)}` : deeds[0]
  const rise = (d: number) => ({ initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { delay: 1.4 + d, duration: 1.1 } })

  return (
    <motion.main className="page closing" exit={{ opacity: 0, transition: { duration: 0.3 } }}>
      <motion.h1 {...rise(0)}>Goodnight, snow.</motion.h1>
      <motion.p className="serif" {...rise(0.4)}>{line ? `So far you have ${line}.` : 'The snow is untouched tonight. It will wait for you.'}</motion.p>
      <motion.div className="row" {...rise(0.8)}>
        <button className="btn" onClick={() => go('playground')}>Stay a little longer</button>
        <button className="link" onClick={() => go('landing')}>Back to the beginning</button>
      </motion.div>
      <motion.footer className="serif" {...rise(1.4)}>SNOWDAY keeps itself in your browser. Your snowman will be here when you come back.</motion.footer>
    </motion.main>
  )
}
