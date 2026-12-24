import { motion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { ACTIVITY_INFO } from '@/components/Navigation/activities'
import { AngelPanel, useAngelHint } from '@/components/SnowAngel/AngelPanel'
import { SnowballHud } from '@/components/SnowballFight/SnowballHud'
import { useGame } from '@/components/SnowballFight/game'
import { GlobePanel, useGlobeHint } from '@/components/SnowGlobe/GlobePanel'
import { SnowmanPanel, useSnowmanHint } from '@/components/SnowmanBuilder/SnowmanPanel'
import { WeatherPanel } from '@/components/WeatherSimulator/WeatherPanel'
import { useStore, type Activity } from '@/state/store'
import { quality } from '@/utilities/device'

const useSnowballHint = () => {
  const phase = useGame((s) => s.phase)
  if (phase === 'ready') return `Pull back like a slingshot, then let go. ${quality.coarse ? 'Tap' : 'Click'} a target for a quick throw. The clock starts with your first one.`
  if (phase === 'over') return 'Time.'
  return 'Rivals pop up behind the walls. Hit them before they hit you.'
}
const useWeatherHint = () => {
  const s = useStore((st) => st.snowfall)
  return s > 0.85 ? 'Hold on to your hat. Watch the trees and the chimney smoke.' : 'Drag the wind, fill the tubes, move the sun. The valley answers.'
}

const PARTS: Record<Activity, { Panel: () => React.JSX.Element; useHint: () => string }> = {
  snowman: { Panel: SnowmanPanel, useHint: useSnowmanHint },
  snowball: { Panel: SnowballHud, useHint: useSnowballHint },
  angel: { Panel: AngelPanel, useHint: useAngelHint },
  weather: { Panel: WeatherPanel, useHint: useWeatherHint },
  globe: { Panel: GlobePanel, useHint: useGlobeHint },
}

export function ActivityPage({ activity }: { activity: Activity }) {
  const go = useStore((s) => s.go)
  const { Panel, useHint } = PARTS[activity]
  const hint = useHint()
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [])

  return (
    <motion.main className="page activity" data-activity={activity} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.55, duration: 0.5 } }} exit={{ opacity: 0, transition: { duration: 0.22 } }}>
      <header className="masthead">
        <button className="back" onClick={() => go('playground')}>
          <svg viewBox="0 0 24 24" className="icon" aria-hidden><path d="M20 12H5M11 5l-7 7 7 7" /></svg>Playground
        </button>
        <div className="note">
          <h1 ref={title} tabIndex={-1}>{ACTIVITY_INFO[activity].title}</h1>
          <motion.p key={hint} className="serif hint" role="status" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>{hint}</motion.p>
        </div>
      </header>
      <Panel />
    </motion.main>
  )
}
