import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { CatmullRomCurve3, PerspectiveCamera, Vector3 } from 'three'
import { isCalm, useStore, type View } from '@/state/store'
import { clamp, damp, easeInOut, lerp } from '@/utilities/math'
import { env, pointer } from './env'
import { groundHeight } from './terrain'
import { framing, oCentre, rigInput, standoff } from './views'

const shot = (view: View, aspect: number) => {
  const f = framing(view, aspect)
  const dist = standoff(f, aspect)
  const target = new Vector3(...f.target)
  const pos = target.clone().addScaledVector(new Vector3(...f.dir).normalize(), dist)
  pos.y = Math.max(pos.y, groundHeight(pos.x, pos.z) + 0.7)
  return { pos, target, fov: f.fov, parallax: f.parallax, dist }
}

/** Flies between shots. The world never unmounts; only the camera moves. */
export function CameraRig() {
  const view = useStore((s) => s.view)
  const { camera, size } = useThree()
  const flight = useRef<{ t: number; dur: number; path: CatmullRomCurve3 | null; from: Vector3; fromTarget: Vector3; fromFov: number } | null>(null)
  const look = useRef(new Vector3())
  const base = useRef(new Vector3())
  const fov = useRef(40)
  const last = useRef<View | null>(null)
  const par = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const prev = last.current
    last.current = view
    rigInput.yaw = rigInput.pitch = rigInput.dolly = 0
    const aspect = size.width / size.height
    const to = shot(view, aspect)
    if (prev === null || isCalm()) {
      // First frame, or reduced motion: cut (the veil in App covers it).
      const cut = () => {
        flight.current = null
        base.current.copy(to.pos)
        look.current.copy(to.target)
        fov.current = to.fov
        rigInput.scrub = 0
      }
      if (prev === null) cut()
      else {
        const id = setTimeout(cut, 260)
        return () => clearTimeout(id)
      }
      return
    }
    if (prev === view) return
    const through = (prev === 'landing' && view === 'playground') || (prev === 'playground' && view === 'landing')
    let path: CatmullRomCurve3 | null = null
    const from = base.current.clone()
    if (through) {
      const o = oCentre
      const mids = [new Vector3(o.x, o.y, o.z + 5), new Vector3(o.x, o.y, o.z), new Vector3(o.x * 0.8, o.y + 0.5, o.z - 4)]
      if (view === 'landing') mids.reverse()
      path = new CatmullRomCurve3([from, ...mids, to.pos], false, 'centripetal')
    }
    flight.current = {
      t: 0,
      dur: through ? 3.4 : clamp(1.35 + from.distanceTo(to.pos) * 0.035, 1.5, 2.6),
      path,
      from,
      fromTarget: look.current.clone(),
      fromFov: fov.current,
    }
    env.gust = 1
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const cam = camera as PerspectiveCamera
    const to = shot(view, size.width / size.height)
    const f = flight.current
    if (f) {
      f.t = Math.min(1, f.t + dt / f.dur)
      const k = easeInOut(f.t)
      if (f.path) {
        f.path.getPoint(k, base.current)
        // Keep looking down the valley through the letter, then settle on the playground.
        const lookK = clamp((k - 0.45) / 0.55)
        look.current.lerpVectors(f.fromTarget, to.target, lookK * lookK * (3 - 2 * lookK))
        if (view === 'playground' && lookK < 0.2) look.current.z = Math.min(look.current.z, base.current.z - 6)
      } else {
        base.current.lerpVectors(f.from, to.pos, k)
        base.current.y += Math.sin(Math.PI * k) * Math.min(2.4, f.from.distanceTo(to.pos) * 0.1)
        look.current.lerpVectors(f.fromTarget, to.target, k)
      }
      fov.current = lerp(f.fromFov, to.fov, k)
      rigInput.scrub = damp(rigInput.scrub, 0, 4, dt)
      if (f.t >= 1) flight.current = null
    } else if (last.current === view && !isCalm()) {
      base.current.lerp(to.pos, 1 - Math.exp(-5 * dt))
      look.current.lerp(to.target, 1 - Math.exp(-5 * dt))
      fov.current = damp(fov.current, to.fov, 5, dt)
    }

    const amount = isCalm() ? 0 : to.parallax
    par.current.x = damp(par.current.x, pointer.x * amount, 2.2, dt)
    par.current.y = damp(par.current.y, pointer.y * amount * 0.45, 2.2, dt)
    const breathe = isCalm() ? 0 : 1

    cam.position.copy(base.current)
    const off = cam.position.clone().sub(look.current)
    const yaw = rigInput.yaw + par.current.x * 0.035
    off.applyAxisAngle(UP, yaw)
    off.multiplyScalar(1 - rigInput.dolly * 0.35)
    if (view === 'landing') off.multiplyScalar(1 - rigInput.scrub * 0.4)
    cam.position.copy(look.current).add(off)
    cam.position.y += -par.current.y * 0.5 + rigInput.pitch + Math.sin(env.time * 0.45) * 0.05 * breathe
    cam.position.x += Math.sin(env.time * 0.31) * 0.06 * breathe
    if (rigInput.shake > 0.001 && breathe) {
      cam.position.x += (Math.random() - 0.5) * rigInput.shake * 0.16
      cam.position.y += (Math.random() - 0.5) * rigInput.shake * 0.16
      rigInput.shake = damp(rigInput.shake, 0, 8, dt)
    }
    cam.position.y = Math.max(cam.position.y, groundHeight(cam.position.x, cam.position.z) + 0.45)
    cam.lookAt(look.current)
    if (Math.abs(cam.fov - fov.current) > 0.001) {
      cam.fov = fov.current
      cam.updateProjectionMatrix()
    }
  }, -1)

  return null
}
const UP = new Vector3(0, 1, 0)
