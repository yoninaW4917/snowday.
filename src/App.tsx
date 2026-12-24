import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { lazy, Suspense, useEffect } from 'react'
import { SoundToggle } from './components/AudioControls/SoundToggle'
import { MotionToggle } from './components/AudioControls/MotionToggle'
import { Garland } from './components/Navigation/Garland'
import { Cursor } from './components/SnowParticles/Cursor'
import { FrostLens } from './components/SnowParticles/FrostLens'
import { useAudio } from './hooks/useAudio'
import { useShortcuts } from './hooks/useShortcuts'
import { ActivityPage } from './pages/ActivityPage'
import { Closing } from './pages/Closing'
import { Landing } from './pages/Landing'
import { Loader } from './pages/Loader'
import { Playground } from './pages/Playground'
import { isActivity, useCalm, useStore, viewFromHash } from './state/store'

const World = lazy(() => import('./components/WinterEnvironment/World'))

export default function App() {
  const view = useStore((s) => s.view)
  const time = useStore((s) => s.time)
  const ready = useStore((s) => s.ready)
  const calm = useCalm()
  useAudio()
  useShortcuts()

  useEffect(() => {
    const sync = () => useStore.setState({ view: viewFromHash() })
    addEventListener('popstate', sync)
    addEventListener('hashchange', sync)
    return () => {
      removeEventListener('popstate', sync)
      removeEventListener('hashchange', sync)
    }
  }, [])

  return (
    <MotionConfig reducedMotion={calm ? 'always' : 'never'}>
      <div className="app" data-view={view} data-time={view === 'closing' ? 'night' : time} data-calm={calm || undefined}>
        <Suspense fallback={null}>
          <World />
        </Suspense>
        <div className="vignette" aria-hidden />
        <FrostLens />

        {ready && (
          <div className="ui">
            <AnimatePresence mode="wait">
              {view === 'landing' && <Landing key="landing" />}
              {view === 'playground' && <Playground key="playground" />}
              {view === 'closing' && <Closing key="closing" />}
              {isActivity(view) && <ActivityPage key={view} activity={view} />}
            </AnimatePresence>
            <AnimatePresence>{view !== 'landing' && view !== 'closing' && <Garland key="garland" />}</AnimatePresence>
            <div className="toggles">
              <MotionToggle />
              <SoundToggle />
            </div>
          </div>
        )}

        {/* With reduced motion the camera cuts between places; this softens the cut. */}
        <AnimatePresence>
          {calm && ready && (
            <motion.div key={`veil-${view}`} className="veil" aria-hidden initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} exit={{ opacity: 0 }} transition={{ duration: 0.8, times: [0, 0.3, 0.45, 1] }} />
          )}
        </AnimatePresence>
        <Loader />
        <Cursor />
      </div>
    </MotionConfig>
  )
}
