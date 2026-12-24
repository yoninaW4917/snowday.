import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { NoToneMapping, PCFShadowMap } from 'three'
import { useStore } from '@/state/store'
import { easeOff, quality } from '@/utilities/device'
import { clamp } from '@/utilities/math'
import { AngelScene } from '../SnowAngel/AngelScene'
import { SnowballScene } from '../SnowballFight/SnowballScene'
import { GlobeScene } from '../SnowGlobe/GlobeScene'
import { SnowmanScene } from '../SnowmanBuilder/SnowmanScene'
import { HotspotProjector } from '../Navigation/HotspotProjector'
import { Bursts } from '../SnowParticles/Bursts'
import { Snowfall } from '../SnowParticles/Snowfall'
import { CameraRig } from './CameraRig'
import { pointer } from './env'
import { EnvDriver } from './EnvDriver'
import { Asleep, canDraw, GraphicsBoundary } from './graphics'
import { Footprints, Forest, Ground, Pond } from './Landscape'
import { Sky } from './Sky'
import { TitleLetters } from './TitleLetters'
import { Village } from './Village'
import { WeatherStation } from './WeatherStation'

const MIN_DPR = quality.tier === 'low' ? 0.85 : 1

/** Announces the first painted frames, then trades resolution for frame rate if needed. */
function Heartbeat({ dpr, setDpr }: { dpr: number; setDpr: (dpr: number) => void }) {
  const frames = useRef(0)
  const slow = useRef({ t: 0, n: 0, good: 0, stalls: 0, ceiling: quality.maxDpr })
  useFrame((_, dt) => {
    frames.current++
    if (frames.current === 4) useStore.getState().setReady()
    const s = slow.current
    // One long frame is a hidden tab or a hitch; several in a row is a card in trouble, so act at once.
    s.stalls = dt > 0.25 ? s.stalls + 1 : 0
    if (s.stalls ? s.stalls < 4 : frames.current < 150) return
    s.t += dt
    s.n++
    if (s.t < 2) return
    const avg = s.t / s.n
    s.t = s.n = 0
    if (avg > 1 / 42 && dpr > MIN_DPR) {
      // Too heavy at this size: step down, and remember not to climb back here.
      s.ceiling = dpr - 0.125
      s.good = 0
      setDpr(Math.max(MIN_DPR, dpr - 0.25))
    } else if (avg < 1 / 55 && ++s.good >= 3 && dpr + 0.125 <= Math.min(s.ceiling, devicePixelRatio)) {
      s.good = 0
      setDpr(dpr + 0.125)
    }
  })
  return null
}

function usePointerTracking() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const x = (e.clientX / innerWidth) * 2 - 1
      const y = 1 - (e.clientY / innerHeight) * 2
      if (pointer.inside) {
        pointer.vx = clamp(pointer.vx + (x - pointer.x) * 6, -4, 4)
        pointer.vy = clamp(pointer.vy + (y - pointer.y) * 6, -4, 4)
      }
      pointer.x = x
      pointer.y = y
      pointer.inside = true
    }
    const up = (e: PointerEvent) => {
      pointer.down = false
      if (e.pointerType === 'touch') pointer.inside = false
    }
    const down = () => { pointer.down = true }
    const out = () => { pointer.inside = false }
    addEventListener('pointermove', move, { passive: true })
    addEventListener('pointerdown', down, { passive: true })
    addEventListener('pointerup', up, { passive: true })
    addEventListener('pointercancel', up, { passive: true })
    document.documentElement.addEventListener('mouseleave', out)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      document.documentElement.removeEventListener('mouseleave', out)
    }
  }, [])
}

/** The valley. Mounted once; every activity lives inside it. */
export default function World() {
  usePointerTracking()
  const [awake, setAwake] = useState(canDraw)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  // Held here, not set on the renderer directly: the canvas reapplies its props on every resize.
  const [dpr, setDpr] = useState(() => clamp(devicePixelRatio, 1, quality.maxDpr))
  const sleep = () => {
    canvas.current = null
    setAwake(false)
  }
  const wake = () => {
    easeOff()
    setDpr(MIN_DPR)
    setAwake(true)
  }
  // A lost context gets a fresh canvas. Reloading instead can leave the page blocked from drawing at all.
  if (!awake) return <Asleep onWake={wake} />
  return (
    <div className="stage" aria-hidden>
      <GraphicsBoundary onFail={sleep}>
        <Canvas
          flat
          dpr={dpr}
          shadows={{ type: PCFShadowMap }}
          gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NoToneMapping }}
          camera={{ fov: 34, near: 0.1, far: 420, position: [0, 4, 60] }}
          onCreated={(state) => {
            const el = (canvas.current = state.gl.domElement)
            // Retired canvases drop their context on purpose; only the current one matters.
            el.addEventListener('webglcontextlost', () => { if (canvas.current === el) sleep() })
            if (import.meta.env.DEV) Object.assign(window, { __snowday: state })
          }}
        >
          <EnvDriver />
          <CameraRig />
          <Heartbeat dpr={dpr} setDpr={setDpr} />
          <Sky />
          <Ground />
          <Pond />
          <Forest />
          <Footprints />
          <Village />
          <WeatherStation />
          <TitleLetters />
          <SnowmanScene />
          <SnowballScene />
          <AngelScene />
          <GlobeScene />
          <Bursts />
          <Snowfall />
          <HotspotProjector />
        </Canvas>
      </GraphicsBoundary>
    </div>
  )
}
