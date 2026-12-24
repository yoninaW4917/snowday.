import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, SphereGeometry, TorusGeometry, Vector3,
} from 'three'
import { useStore } from '@/state/store'
import { audio } from '@/utilities/audio'
import { clamp, damp, noise2, smoothstep } from '@/utilities/math'
import { meshSDF, sdRoundBox, smin } from '@/utilities/sdf'
import { burst } from '../SnowParticles/Bursts'
import { setCursor } from '../SnowParticles/cursorState'
import { env, pointer } from '../WinterEnvironment/env'
import { box, buildConifer, cyl, merge, paint } from '../WinterEnvironment/geometry'
import { M } from '../WinterEnvironment/materials'
import { onStage, screenRay } from '../WinterEnvironment/stage'
import { groundHeight } from '../WinterEnvironment/terrain'
import { framing, standoff, UPRIGHT } from '../WinterEnvironment/views'
import { ROUND, useGame } from './game'
import { BALL_R, lob, simulate, trace, TRUNKS, WALLS, type Hit, type Sphere } from './physics'

const HAND = new Vector3(10, 1.62, 2.5)
const GUIDE = 26
const MAX_BALLS = 10
const MAX_SPLATS = 36

type TargetDef =
  | { type: 'sled'; z: number; y: number; r: number; from: number; to: number; speed: number; pts: number; phase: number }
  | { type: 'rival'; x: number; z: number; pts: number; phase: number }
  | { type: 'star'; pts: number; r: number }

const TARGETS: TargetDef[] = [
  { type: 'sled', z: -2.8, y: 1.0, r: 0.52, from: 7.4, to: 12.8, speed: 0.62, pts: 10, phase: 0 },
  { type: 'sled', z: -7.2, y: 1.15, r: 0.55, from: 6.6, to: 14.8, speed: 0.5, pts: 20, phase: 2 },
  { type: 'sled', z: -11.6, y: 1.35, r: 0.58, from: 5.6, to: 15.4, speed: 0.44, pts: 30, phase: 4 },
  { type: 'rival', x: 6.2, z: -6.5, pts: 25, phase: 0.4 },
  { type: 'rival', x: 13.5, z: -9.6, pts: 25, phase: 2.1 },
  { type: 'rival', x: 8.9, z: -14.5, pts: 35, phase: 3.6 },
  { type: 'star', pts: 50, r: 0.5 },
]

interface TargetLive { down: number; flip: number; up: number; clock: number; thrown: boolean; pos: Vector3; armed: boolean }
interface Ball { live: boolean; p: Vector3; v: Vector3; acc: number; spin: number; hostile: boolean }

function fort(w: number, h: number, d: number, seed: number) {
  return meshSDF(
    (x, y, z) => {
      let s = sdRoundBox(x, y - h * 0.3, z, w, h * 0.78, d, 0.2)
      for (let i = -1; i <= 1; i++) s = smin(s, sdRoundBox(x - i * w * 0.68, y - h * 1.12, z, w * 0.2, h * 0.3, d * 0.86, 0.15), 0.16)
      s = smin(s, y + h * 0.42 + Math.hypot(x / (w * 1.25), z / (d * 2.6)) * 0.35 - 0.12, 0.4)
      return s + (noise2(x * 2.4 + seed, y * 2.4 + z * 2) - 0.5) * 0.11
    },
    [-w - 0.7, -h * 0.75, -d - 0.9], [w + 0.7, h * 1.75, d + 0.9], 0.12,
  )
}

function sledGeometry(r: number) {
  const disc = (rad: number, t: number, z: number, color: string) => {
    const g = new CylinderGeometry(rad, rad, t, 36)
    g.rotateX(Math.PI / 2)
    g.translate(0, 0, z)
    return paint(g, color)
  }
  const face = merge([
    disc(r, 0.09, 0, '#f4f7ff'), disc(r * 0.8, 0.1, 0.006, '#5f86d6'), disc(r * 0.55, 0.11, 0.012, '#f4f7ff'), disc(r * 0.29, 0.12, 0.018, '#e27a63'),
  ])
  const base = merge([
    box(0.07, 0.62, 0.07, 0, -r - 0.22, -0.02, '#6b5a72'),
    box(0.9, 0.06, 0.34, 0, -r - 0.5, 0, '#7f6b86'),
    box(1.08, 0.05, 0.05, 0, -r - 0.62, 0.15, '#4a5b8c'), box(1.08, 0.05, 0.05, 0, -r - 0.62, -0.15, '#4a5b8c'),
  ])
  return { face, base }
}

function rivalGeometry(i: number) {
  const ball = (r: number, y: number) => new SphereGeometry(r, 26, 18).translate(0, y, 0)
  const snow = [paint(ball(0.52, 0.1), '#f4f7ff'), paint(ball(0.36, 0.78), '#f4f7ff')]
  const nose = new ConeGeometry(0.06, 0.34, 9)
  nose.rotateX(Math.PI / 2)
  nose.translate(0, 0.78, 0.5)
  const scarf = new TorusGeometry(0.31, 0.085, 8, 26)
  scarf.rotateX(Math.PI / 2)
  scarf.translate(0, 0.5, 0)
  const eye = (x: number) => paint(new SphereGeometry(0.045, 8, 6).translate(x, 0.87, 0.325), '#24304f')
  const brow = (x: number, s: number) => paint(new CylinderGeometry(0.018, 0.018, 0.16, 5).rotateZ(Math.PI / 2 + s * 0.45).translate(x, 0.97, 0.33), '#24304f')
  const colors = ['#c9566d', '#3f66b5', '#8f78cc']
  return merge([
    ...snow, paint(nose, '#f08b45'), paint(scarf, colors[i]), eye(-0.13), eye(0.13), brow(-0.13, -1), brow(0.13, 1),
    cyl(0.36, 0.38, 0.05, 0, 1.08, 0, '#2b3a68', 20), cyl(0.23, 0.25, 0.32, 0, 1.24, 0, '#2b3a68', 20), cyl(0.252, 0.255, 0.07, 0, 1.13, 0, colors[i], 20),
  ])
}

function starGeometry() {
  const parts: BufferGeometry[] = []
  for (let i = 0; i < 5; i++) {
    const c = new ConeGeometry(0.2, 0.46, 4, 1)
    c.scale(1, 1, 0.6)
    c.translate(0, 0.3, 0)
    c.rotateZ((i / 5) * Math.PI * 2)
    parts.push(paint(c, '#ffd78e'))
  }
  parts.push(paint(new SphereGeometry(0.22, 12, 8).scale(1, 1, 0.7), '#ffe9bd'))
  return merge(parts)
}

/** Throw, collide, score. All targets are plain spheres to the physics. */
export function SnowballScene() {
  const { camera, size } = useThree()
  const active = useStore((s) => s.view === 'snowball')
  const round = useGame((s) => s.round)

  const geo = useMemo(() => ({
    forts: WALLS.map((w, i) => fort(w.hx, w.hy, w.hz, i * 7)),
    sleds: TARGETS.flatMap((t) => (t.type === 'sled' ? [sledGeometry(t.r)] : [])),
    rivals: [0, 1, 2].map(rivalGeometry),
    star: starGeometry(),
    trees: [buildConifer(41, 7), buildConifer(52, 6)],
    ball: new SphereGeometry(1, 16, 12),
    berm: fort(1.5, 0.34, 0.34, 40),
  }), [])
  const guideMat = useMemo(() => new MeshBasicMaterial({ color: '#2f55a8', transparent: true, opacity: 0.8, depthWrite: false }), [])
  const markMat = useMemo(() => new MeshBasicMaterial({ color: '#2f55a8', transparent: true, opacity: 0.7, side: DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), [])

  const guide = useRef<InstancedMesh>(null!)
  const mark = useRef<Mesh>(null!)
  const shots = useRef<InstancedMesh>(null!)
  const splats = useRef<InstancedMesh>(null!)
  const hand = useRef<Mesh>(null!)
  const nodes = useRef<(Group | null)[]>([])
  const faces = useRef<(Group | null)[]>([])
  const trees = useRef<(Group | null)[]>([])
  const o = useMemo(() => new Object3D(), [])
  const points = useMemo(() => Array.from({ length: GUIDE }, () => new Vector3()), [])

  // The camera's distance depends on the screen; the hand keeps pace with it.
  const aspect = size.width / size.height
  const stand = framing('snowball', aspect)
  const upright = aspect < UPRIGHT
  HAND.set(10, upright ? 1 : 1.62, stand.target[2] + standoff(stand, aspect) - (upright ? 4.6 : 3.6))

  const aim = useRef({ on: false, id: -1, x0: 0, y0: 0, dx: 0, dy: 0, key: false, yaw: 0, reach: 0.5, load: 1 })
  const balls = useRef<Ball[]>(Array.from({ length: MAX_BALLS }, () => ({ live: false, p: new Vector3(), v: new Vector3(), acc: 0, spin: 0, hostile: false })))
  const stains = useRef(Array.from({ length: MAX_SPLATS }, () => ({ p: new Vector3(), n: new Vector3(0, 1, 0), s: 0, life: 0 })))
  const stainHead = useRef(0)
  const shakeTree = useRef([0, 0])
  const live = useRef<TargetLive[]>(TARGETS.map((t) => ({ down: 0, flip: 0, up: t.type === 'rival' ? 0 : 1, clock: 'phase' in t ? t.phase : 0, thrown: false, pos: new Vector3(), armed: true })))
  const spheres = useRef<Sphere[]>(TARGETS.map(() => ({ x: 0, y: 0, z: 0, r: 0 })))

  useEffect(() => {
    balls.current.forEach((b) => { b.live = false })
    stains.current.forEach((s) => { s.life = 0 })
    live.current.forEach((l, i) => {
      const t = TARGETS[i]
      l.down = 0
      l.clock = 'phase' in t ? t.phase : 0
      l.thrown = false
    })
  }, [round])

  /** Slingshot: pull back and down, the throw goes forward and up. */
  const velocity = (out: Vector3) => {
    const a = aim.current
    let yaw: number, reach: number
    if (a.key) {
      yaw = a.yaw
      reach = a.reach
    } else {
      const unit = Math.min(size.width, size.height) * 0.42
      yaw = clamp(-a.dx / unit, -1.2, 1.2) * 0.62
      reach = clamp(Math.max(a.dy, 0) / unit)
    }
    const speed = 9.5 + reach * 10.5
    const pitch = 0.12 + reach * 0.3
    return out.set(Math.sin(yaw) * Math.cos(pitch) * speed, Math.sin(pitch) * speed, -Math.cos(yaw) * Math.cos(pitch) * speed)
  }

  const launch = (from: Vector3, v: Vector3, hostile: boolean) => {
    const b = balls.current.find((q) => !q.live)
    if (!b) return
    b.live = true
    b.p.copy(from)
    b.v.copy(v)
    b.acc = 0
    b.hostile = hostile
    audio.throw()
    if (hostile) return
    aim.current.load = 0
    const g = useGame.getState()
    useStore.getState().count('thrown')
    if (g.phase === 'ready') g.set({ phase: 'playing', throws: 1 })
    else g.set({ throws: g.throws + 1 })
    burst({ x: from.x, y: from.y, z: from.z, n: 8, speed: 1.3, spread: 0.1, size: 0.08, dir: [0, 0.3, -1] })
  }

  useEffect(() => {
    if (!active) return
    useGame.getState().restart()
    setCursor('aim')
    const v = new Vector3()
    const a = aim.current
    const down = (e: PointerEvent) => {
      if (!onStage(e) || e.button !== 0 || a.on || useGame.getState().phase === 'over') return
      Object.assign(a, { on: true, id: e.pointerId, key: false, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 })
    }
    const move = (e: PointerEvent) => {
      if (!a.on || e.pointerId !== a.id) return
      a.dx = e.clientX - a.x0
      a.dy = e.clientY - a.y0
    }
    const up = (e: PointerEvent) => {
      if (!a.on || e.pointerId !== a.id) return
      a.on = false
      if (a.load < 0.7) return
      const pull = Math.hypot(a.dx, a.dy)
      if (pull < 12) {
        // A plain tap throws at whatever is under the finger.
        const ray = screenRay(e.clientX, e.clientY, camera)
        let best = 1e9
        const to = new Vector3()
        for (const s of spheres.current) {
          if (s.r <= 0) continue
          const oc = to.set(s.x, s.y, s.z).sub(ray.origin)
          const along = oc.dot(ray.direction)
          const miss = Math.sqrt(Math.max(0, oc.lengthSq() - along * along))
          if (miss < s.r * 1.5 && along < best) best = along
        }
        if (best > 1e8) {
          for (let t = 5; t < 40; t += 0.25) {
            const p = ray.at(t, to)
            if (p.y < groundHeight(p.x, p.z) || p.z < -14) { best = t; break }
          }
        }
        launch(HAND, lob(HAND, ray.at(Math.min(best, 30), to), 18), false)
      } else if (a.dy > 4 || Math.abs(a.dx) > 20) launch(HAND, velocity(v), false)
    }
    const cancel = () => { a.on = false }
    const key = (e: KeyboardEvent) => {
      if (useGame.getState().phase === 'over') return
      const onControl = (e.target as HTMLElement)?.closest?.('button, a, input')
      const step = e.shiftKey ? 0.012 : 0.035
      if (e.key === 'ArrowLeft') { a.yaw = clamp(a.yaw - step, -0.6, 0.6); a.key = true }
      else if (e.key === 'ArrowRight') { a.yaw = clamp(a.yaw + step, -0.6, 0.6); a.key = true }
      else if (e.key === 'ArrowUp') { a.reach = clamp(a.reach + step); a.key = true }
      else if (e.key === 'ArrowDown') { a.reach = clamp(a.reach - step); a.key = true }
      else if (e.key === ' ' && !onControl) { a.key = true; if (a.load >= 0.7) launch(HAND, velocity(v), false) }
      else return
      e.preventDefault()
    }
    addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
    addEventListener('keydown', key)
    return () => {
      removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel)
      removeEventListener('keydown', key)
      a.on = a.key = false
      setCursor('idle')
    }
  }, [active, camera, size]) // eslint-disable-line react-hooks/exhaustive-deps

  const toScreen = (p: Vector3) => {
    const s = p.clone().project(camera)
    return [((s.x + 1) / 2) * 100, ((1 - s.y) / 2) * 100] as const
  }

  const resolve = (hit: Hit) => {
    const { point: p, normal: n } = hit
    audio.impact(hit.kind === 'ground' ? 0.6 : 1)
    burst({ x: p.x, y: p.y, z: p.z, n: hit.kind === 'ground' ? 26 : 44, speed: 3.1, spread: 0.12, size: 0.15, dir: [n.x, n.y + 0.35, n.z], ground: groundHeight(p.x, p.z) })
    const g = useGame.getState()
    if (hit.kind === 'wall' || hit.kind === 'ground') {
      const s = stains.current[stainHead.current++ % MAX_SPLATS]
      s.p.copy(p)
      s.n.copy(n)
      s.s = 0.2 + Math.random() * 0.12
      s.life = 9
    }
    if (hit.kind === 'tree') {
      const t = TRUNKS[hit.id]
      shakeTree.current[hit.id] = 1
      burst({ x: t.x, y: 3.2, z: t.z + 0.6, n: 80, speed: 1.4, spread: 1.6, size: 0.17, dir: [0, -0.5, 0.2], ground: 0 })
    }
    if (hit.kind === 'target') {
      const def = TARGETS[hit.id]
      const l = live.current[hit.id]
      l.down = def.type === 'sled' ? 1.5 : def.type === 'rival' ? 2.2 : 6
      l.flip = 1
      const combo = Math.min(g.combo + 1, 5)
      const pts = def.pts * combo
      if (g.phase === 'playing') g.set({ score: g.score + pts, combo, hits: g.hits + 1 })
      const [sx, sy] = toScreen(p)
      g.popup(sx, sy, combo > 1 ? `+${pts}  ×${combo}` : `+${pts}`, def.pts >= 35)
      audio.score(combo - 1)
    } else if (g.combo) g.set({ combo: 0 })
  }

  const from = useMemo(() => new Vector3(), [])
  const vel = useMemo(() => new Vector3(), [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.033)
    const g = useGame.getState()
    const a = aim.current

    // Clock
    if (active && g.phase === 'playing') {
      const time = Math.max(0, g.time - dt)
      if (time === 0) {
        const newBest = g.score > useStore.getState().best
        useStore.getState().recordScore(g.score)
        g.set({ time, phase: 'over', newBest, combo: 0 })
        audio.cheer()
        a.on = false
      } else if (Math.ceil(time * 10) !== Math.ceil(g.time * 10)) g.set({ time })
      else useGame.setState({ time }, false)
    }
    const urgency = g.phase === 'playing' ? 1 + (1 - g.time / ROUND) * 0.7 : 1

    // Targets
    TARGETS.forEach((t, i) => {
      const l = live.current[i]
      const node = nodes.current[i]
      if (!node) return
      l.down = Math.max(0, l.down - dt)
      l.flip = damp(l.flip, l.down > 0 ? 1 : 0, l.down > 0 ? 16 : 6, dt)
      l.clock += dt * urgency
      const s = spheres.current[i]
      if (t.type === 'sled') {
        const k = 0.5 + 0.5 * Math.sin(l.clock * t.speed + t.phase)
        const x = t.from + (t.to - t.from) * k
        const y = groundHeight(x, t.z) + t.y + Math.sin(l.clock * 5) * 0.015
        node.position.set(x, y, t.z)
        const face = faces.current[i]
        if (face) face.rotation.x = -l.flip * 1.45
        Object.assign(s, { x, y, z: t.z, r: l.down > 0 ? 0 : t.r * 0.94 })
      } else if (t.type === 'rival') {
        const cycle = l.clock % 5.4
        const wants = l.down > 0 ? 0 : smoothstep(0.6, 0.95, cycle) * (1 - smoothstep(3.7, 4.05, cycle))
        l.up = damp(l.up, wants, 12, dt)
        const y = groundHeight(t.x, t.z) - 1.15 + l.up * 1.45
        node.position.set(t.x, y, t.z)
        const windup = active && l.down <= 0 ? smoothstep(1.6, 2.3, cycle) * (1 - smoothstep(2.35, 2.5, cycle)) : 0
        node.rotation.set(-windup * 0.4 + l.flip * 0.5, Math.sin(l.clock * 2) * 0.2 * (1 - windup), 0)
        node.scale.set(1 + windup * 0.07, 1 - windup * 0.1, 1 + windup * 0.07)
        if (cycle < 0.5) l.thrown = false
        if (active && g.phase === 'playing' && cycle > 2.35 && cycle < 2.6 && !l.thrown && l.up > 0.8) {
          l.thrown = true
          from.set(t.x, y + 1.65, t.z + 0.3) // clear of the wall it hides behind
          const to = camera.position.clone().add(vel.set((Math.random() - 0.5) * 1.6, -0.25, 0))
          launch(from, lob(from, to, 12.5), true)
        }
        Object.assign(s, { x: t.x, y: y + 0.6, z: t.z, r: l.up > 0.45 && l.down <= 0 ? 0.6 : 0 })
      } else {
        const show = l.down <= 0 ? 1 : 0
        l.up = damp(l.up, show, 4, dt)
        const x = 11.2 + Math.sin(l.clock * 0.42) * 3.2
        const y = 4.6 + Math.sin(l.clock * 0.9) * 0.45
        node.position.set(x, y + (1 - l.up) * 3, -9.6)
        node.rotation.set(0, Math.sin(l.clock * 1.4) * 0.6, Math.sin(l.clock) * 0.12)
        node.scale.setScalar(Math.max(0.001, l.up))
        Object.assign(s, { x, y, z: -9.6, r: show ? t.r : 0 })
      }
    })

    // Balls in flight
    balls.current.forEach((b, i) => {
      if (b.live) {
        const res = simulate(b.p, b.v, b.acc, dt, b.hostile ? null : spheres.current)
        b.acc = res.acc
        b.spin += dt * 9
        if (b.hostile && b.p.z > camera.position.z - 0.9) {
          b.live = false
          audio.impact(1.1)
          if (active && g.phase === 'playing') g.set({ splat: g.splat + 1, combo: 0 })
        } else if (res.hit) {
          b.live = false
          if (b.hostile) {
            burst({ x: b.p.x, y: b.p.y, z: b.p.z, n: 24, speed: 2, spread: 0.1, size: 0.13, ground: groundHeight(b.p.x, b.p.z) })
          } else resolve(res.hit)
        } else if (Math.abs(b.p.x - 10) > 60 || b.p.z < -80) b.live = false
        else if (Math.random() < 0.5) burst({ x: b.p.x, y: b.p.y, z: b.p.z, n: 1, speed: 0.3, spread: 0.06, size: 0.08, dir: [0, 0, 0] })
      }
      o.position.copy(b.p)
      o.rotation.set(b.spin, b.spin * 0.7, 0)
      o.scale.setScalar(b.live ? BALL_R : 0)
      o.updateMatrix()
      shots.current.setMatrixAt(i, o.matrix)
    })
    shots.current.instanceMatrix.needsUpdate = true

    // Snow left on walls
    stains.current.forEach((s, i) => {
      s.life = Math.max(0, s.life - dt)
      const k = s.s * smoothstep(0, 1.2, s.life)
      o.position.copy(s.p)
      o.up.set(0, 1, 0)
      o.lookAt(from.copy(s.p).add(s.n))
      o.scale.set(k, k * 0.9, k * 0.3)
      o.updateMatrix()
      splats.current.setMatrixAt(i, o.matrix)
    })
    splats.current.instanceMatrix.needsUpdate = true

    shakeTree.current = shakeTree.current.map((v, i) => {
      const t = trees.current[i]
      if (t) t.rotation.z = Math.sin(env.time * 24) * v * 0.05
      return damp(v, 0, 3.5, dt)
    })

    // Hand, guide and landing mark
    a.load = Math.min(1, a.load + dt * 3.4)
    const aiming = active && g.phase !== 'over' && (a.key || (a.on && Math.hypot(a.dx, a.dy) > 12))
    const unit = Math.min(size.width, size.height)
    const pullX = a.on ? clamp(a.dx / unit, -0.4, 0.4) : 0
    const pullY = a.on ? clamp(a.dy / unit, -0.1, 0.4) : 0
    const h = hand.current
    h.visible = active && g.phase !== 'over'
    h.position.x = damp(h.position.x, HAND.x + pullX * 1.3 + pointer.x * 0.1, 18, dt)
    h.position.y = damp(h.position.y, HAND.y - pullY * 0.8 - (1 - a.load) * 0.9, 18, dt)
    h.position.z = damp(h.position.z, HAND.z + pullY * 1.2, 18, dt)
    h.scale.setScalar(BALL_R * (0.35 + a.load * 0.6))

    if (aiming) {
      const { count, hit } = trace(HAND, velocity(vel), points)
      for (let i = 0; i < GUIDE; i++) {
        o.position.copy(points[i])
        o.rotation.set(0, 0, 0)
        o.scale.setScalar(i < count ? 0.07 * clamp(points[i].distanceTo(camera.position) / 10, 0.4, 1) : 0)
        o.updateMatrix()
        guide.current.setMatrixAt(i, o.matrix)
      }
      guide.current.instanceMatrix.needsUpdate = true
      mark.current.visible = !!hit
      if (hit) {
        mark.current.position.copy(hit.point).addScaledVector(hit.normal, 0.05)
        mark.current.lookAt(from.copy(hit.point).add(hit.normal))
        mark.current.scale.setScalar(0.34 + Math.sin(env.time * 6) * 0.03)
      }
    } else mark.current.visible = false
    guide.current.visible = aiming
    guideMat.color.set(env.pal.night > 0.5 ? '#cfe0ff' : '#2f55a8')
    markMat.color.copy(guideMat.color)
  })

  let sled = 0
  let rival = 0
  return (
    <group>
      {WALLS.map((w, i) => (
        <mesh key={i} geometry={geo.forts[i]} material={M.packed} position={[w.x, groundHeight(w.x, w.z), w.z]} castShadow receiveShadow />
      ))}
      <mesh geometry={geo.berm} material={M.packed} position={[7.9, groundHeight(8, 2.3) + 0.05, 2.1]} rotation-y={0.2} castShadow receiveShadow />
      <mesh geometry={geo.berm} material={M.packed} position={[12.2, groundHeight(12, 2.3) + 0.05, 2]} rotation-y={-0.2} castShadow receiveShadow />
      {TRUNKS.map((t, i) => (
        <group key={i} ref={(g) => { trees.current[i] = g }} position={[t.x, groundHeight(t.x, t.z) - 0.1, t.z]} scale={t.h + 0.9}>
          <mesh geometry={geo.trees[i]} material={M.tree} castShadow receiveShadow />
        </group>
      ))}
      {TARGETS.map((t, i) => {
        if (t.type === 'sled') {
          const g = geo.sleds[sled++]
          return (
            <group key={i} name={`target-${i}`} ref={(n) => { nodes.current[i] = n }}>
              <group ref={(n) => { faces.current[i] = n }} position={[0, -t.r, 0]}>
                <mesh geometry={g.face} material={M.plain} position={[0, t.r, 0]} castShadow receiveShadow />
              </group>
              <mesh geometry={g.base} material={M.plain} castShadow />
            </group>
          )
        }
        return (
          <group key={i} name={`target-${i}`} ref={(n) => { nodes.current[i] = n }}>
            <mesh geometry={t.type === 'rival' ? geo.rivals[rival++] : geo.star} material={M.plain} castShadow />
          </group>
        )
      })}
      <instancedMesh ref={shots} args={[geo.ball, M.packed, MAX_BALLS]} castShadow frustumCulled={false} />
      <instancedMesh ref={splats} args={[geo.ball, M.packed, MAX_SPLATS]} frustumCulled={false} />
      <instancedMesh ref={guide} args={[geo.ball, guideMat, GUIDE]} frustumCulled={false} visible={false} renderOrder={6} />
      <mesh ref={mark} material={markMat} visible={false} renderOrder={6}>
        <ringGeometry args={[0.72, 1, 36]} />
      </mesh>
      <mesh ref={hand} geometry={geo.ball} material={M.packed} position={HAND.toArray()} castShadow visible={false} />
    </group>
  )
}
