import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { DirectionalLight, FogExp2, HemisphereLight, Object3D, Vector3 } from 'three'
import { isCalm, useStore, type View } from '@/state/store'
import { audio } from '@/utilities/audio'
import { quality } from '@/utilities/device'
import { clamp, damp, lerp } from '@/utilities/math'
import { env, PALETTES, pointer, U } from './env'

/** Where the shadow map should spend its texels for each shot: x, z, half-extent. */
const FOCUS: Record<View, [number, number, number]> = {
  landing: [0, 23, 17],
  playground: [1, -1, 19],
  snowman: [-7, 0, 6],
  snowball: [10, -7, 14],
  angel: [3.1, 6.4, 5],
  weather: [0, -8, 18],
  globe: [-2.9, 6.2, 4],
  closing: [0, -20, 22],
}

/** Eases the live environment toward the chosen weather and feeds lights, fog, uniforms, audio. */
export function EnvDriver() {
  const { scene, gl } = useThree()
  const tick = useRef(0)
  const sun = useRef<DirectionalLight>(null!)
  const hemi = useRef<HemisphereLight>(null!)
  const target = useMemo(() => new Object3D(), [])
  const fog = useMemo(() => (scene.fog = new FogExp2('#dfeafa', 0.01)), [scene])
  const focus = useRef(new Vector3(0, 23, 17))
  const audioTick = useRef(0)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = useStore.getState()
    const calm = isCalm()
    const goal = PALETTES[s.view === 'closing' ? 'night' : s.time]
    const p = env.pal
    const k = 1 - Math.exp(-1.5 * dt)
    p.zenith.lerp(goal.zenith, k)
    p.mid.lerp(goal.mid, k)
    p.horizon.lerp(goal.horizon, k)
    p.sun.lerp(goal.sun, k)
    p.hemiSky.lerp(goal.hemiSky, k)
    p.hemiGround.lerp(goal.hemiGround, k)
    p.sunIntensity = lerp(p.sunIntensity, goal.sunIntensity, k)
    p.hemiIntensity = lerp(p.hemiIntensity, goal.hemiIntensity, k)
    p.night = lerp(p.night, goal.night, k)
    p.glow = lerp(p.glow, goal.glow, k)
    p.light.lerp(goal.light, k).normalize()
    p.disk.lerp(goal.disk, k).normalize()

    env.time += dt * (calm ? 0.35 : 1)
    env.snowfall = damp(env.snowfall, s.snowfall, 1.4, dt)
    env.fog = damp(env.fog, s.fog, 1.2, dt)
    env.gust = damp(env.gust, 0, 0.9, dt)
    const breath = 0.86 + 0.2 * Math.sin(env.time * 0.7) * Math.sin(env.time * 0.23 + 1)
    const power = s.windPower * breath
    env.windPower = damp(env.windPower, power, 1.6, dt)
    env.wind.x = damp(env.wind.x, Math.cos(s.windDir) * power, 1.6, dt)
    env.wind.y = damp(env.wind.y, -Math.sin(s.windDir) * power, 1.6, dt)
    // Snow lies down quickly and melts slowly.
    const coverGoal = 0.34 + s.snowfall * 0.62
    env.cover = damp(env.cover, coverGoal, coverGoal > env.cover ? 0.35 : 0.14, dt)

    const storm = clamp(env.snowfall - 0.55) / 0.45
    const dim = 1 - storm * 0.55 - env.fog * 0.18
    const l = sun.current
    l.color.copy(p.sun)
    l.intensity = p.sunIntensity * dim
    hemi.current.color.copy(p.hemiSky)
    hemi.current.groundColor.copy(p.hemiGround)
    hemi.current.intensity = p.hemiIntensity * (1 + storm * 0.22)

    const [fx, fz, ext] = FOCUS[s.view]
    focus.current.x = damp(focus.current.x, fx, 3, dt)
    focus.current.y = damp(focus.current.y, fz, 3, dt)
    focus.current.z = damp(focus.current.z, ext, 3, dt)
    target.position.set(focus.current.x, 0, focus.current.y)
    target.updateMatrixWorld()
    l.position.copy(target.position).addScaledVector(p.light, 48)
    const c = l.shadow.camera
    if (Math.abs(c.right - focus.current.z) > 0.02) {
      c.left = c.bottom = -focus.current.z
      c.right = c.top = focus.current.z
      c.updateProjectionMatrix()
    }
    l.shadow.normalBias = 0.02 + focus.current.z * 0.002

    fog.color.copy(p.horizon).lerp(p.mid, 0.35 + storm * 0.2)
    fog.density = 0.0052 + env.fog * 0.016 + storm * 0.02
    U.uTime.value = env.time
    U.uWind.value.copy(env.wind)
    U.uCover.value = env.cover
    U.uNight.value = p.night
    U.uGlow.value = Math.min(1.35, p.glow + storm * 0.5 + env.fog * 0.15)
    U.uSunDir.value.copy(p.light)
    U.uSunColor.value.copy(p.sun)
    U.uRim.value.copy(p.mid).multiplyScalar(1 - p.night * 0.25)
    U.uFogColor.value.copy(fog.color)
    U.uFogDensity.value = fog.density

    // Wide shots barely move, so their shadows can be redrawn at a fraction of the rate.
    const still = s.view === 'landing' || s.view === 'playground' || s.view === 'closing' || s.view === 'weather'
    gl.shadowMap.autoUpdate = false
    if (tick.current++ % (still ? 5 : 1) === 0) gl.shadowMap.needsUpdate = true

    pointer.vx = damp(pointer.vx, 0, 6, dt)
    pointer.vy = damp(pointer.vy, 0, 6, dt)

    audioTick.current += dt
    if (audioTick.current > 0.3) {
      audioTick.current = 0
      const indoors = s.view === 'globe' ? 0.35 : 1
      audio.weather((env.windPower + env.gust * 0.15) * indoors, env.snowfall)
    }
  }, -2)

  return (
    <>
      <primitive object={target} />
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={sun}
        target={target}
        castShadow
        shadow-mapSize={[quality.shadowMap, quality.shadowMap]}
        shadow-camera-near={1}
        shadow-camera-far={110}
        shadow-radius={4}
        shadow-bias={-0.0004}
      />
    </>
  )
}
