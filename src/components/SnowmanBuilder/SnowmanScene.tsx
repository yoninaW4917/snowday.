import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Plane, Quaternion, RingGeometry, Vector3,
} from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { isCalm, useStore } from '@/state/store'
import { audio } from '@/utilities/audio'
import { clamp, damp, noise2, spring } from '@/utilities/math'
import { burst } from '../SnowParticles/Bursts'
import { setCursor } from '../SnowParticles/cursorState'
import { env, pointer } from '../WinterEnvironment/env'
import { M } from '../WinterEnvironment/materials'
import { camera35mm, onPlane, screenRay } from '../WinterEnvironment/stage'
import { groundHeight, PLACES } from '../WinterEnvironment/terrain'
import { accessory, fit } from './accessories'
import { itemById, stackHeights, useSnowman, useTray, type Attachment, type Vec3 } from './model'

const [PX, PZ] = PLACES.snowman
const PY = groundHeight(PX, PZ)
const UP = new Vector3(0, 1, 0)
const FWD = new Vector3(0, 0, 1)

interface Live { p: Vector3; v: Vector3; q: Quaternion; s: number; sv: number; r: number }
type Drag =
  | { type: 'ball'; id: number; moved: number; onGround: boolean; near: boolean; x0: number; y0: number }
  | { type: 'item'; item: string; x0: number; y0: number; moved: number; fromTray: boolean; spot: { ball: number; dir: Vec3 } | null }

function ballGeometry() {
  let g = mergeVertices(new IcosahedronGeometry(1, 18).deleteAttribute('uv').deleteAttribute('normal'))
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const k = 1 + (noise2(x * 2.6 + 9, y * 2.6 + z * 2.1) - 0.5) * 0.075 + (noise2(x * 8 + z * 5, y * 8 - z * 3) - 0.5) * 0.022
    p.setXYZ(i, x * k, y * k, z * k)
  }
  g.computeVertexNormals()
  return g
}

const tmp = new Vector3()
const tmp2 = new Vector3()
const tq = new Quaternion()

/** Position and orientation for a piece in its ball's local space. */
function pose(kind: string, dir: Vec3, r: number, pos: Vector3, quat: Quaternion) {
  const d = tmp2.set(...dir).normalize()
  if (kind === 'hat') {
    pos.copy(d).multiplyScalar(r * 0.8)
    quat.setFromUnitVectors(UP, d)
  } else if (kind === 'scarf') {
    pos.set(0, r * 0.84, 0)
    quat.identity()
  } else {
    pos.copy(d).multiplyScalar(r * 0.985)
    quat.setFromUnitVectors(FWD, d)
    // Keep faces upright: setFromUnitVectors alone would roll them.
    if (kind !== 'arms') {
      const yaw = Math.atan2(d.x, d.z)
      const pitch = -Math.asin(clamp(d.y, -1, 1))
      quat.setFromAxisAngle(UP, yaw).multiply(tq.setFromAxisAngle(tmp.set(1, 0, 0), pitch))
    }
  }
}

function Piece({ item, dir, r, onGrab, alive }: { item: string; dir: Vec3; r: number; alive?: boolean; onGrab?: (e: ThreeEvent<PointerEvent>) => void }) {
  const kind = itemById(item).kind
  const group = useRef<Group>(null!)
  const geo = accessory(item)
  const scale = fit(kind, r)
  const pop = useRef({ s: 0.55, v: 0 })
  const waveSeed = useMemo(() => Math.random() * 10, [])

  useFrame((_, dt) => {
    const g = group.current
    ;[pop.current.s, pop.current.v] = spring(pop.current.s, pop.current.v, 1, 260, 14, Math.min(dt, 0.03))
    pose(kind, dir, r, g.position, g.quaternion)
    const s = scale * pop.current.s
    g.scale.set(s, s, s)
    if (kind === 'eyes' && alive) {
      const t = (env.time + waveSeed) % 4.2
      g.scale.y = s * (t < 0.16 ? 0.12 : 1)
    }
    if (kind === 'arms') {
      g.position.set(0, 0, 0)
      g.quaternion.identity()
    }
  })

  if (kind === 'arms') {
    const side = clamp(dir[1], -0.5, 0.7)
    return (
      <group ref={group} userData={{ arms: true }}>
        {[-1, 1].map((s) => (
          <group key={s} rotation={[0, (s * Math.PI) / 2, 0]}>
            <mesh geometry={geo} material={M.plain} castShadow position={[0, (side * r) / scale, (Math.sqrt(1 - side * side) * r * 0.94) / scale]} rotation={[-side * 0.25, 0, 0]} onPointerDown={onGrab} />
          </group>
        ))}
      </group>
    )
  }
  return (
    <group ref={group}>
      <mesh geometry={geo} material={M.plain} castShadow receiveShadow onPointerDown={onGrab} />
    </group>
  )
}

/** Snowman builder: real 3D dragging, rolling, snapping and restacking. */
export function SnowmanScene() {
  const { camera, gl, scene } = useThree()
  const view = useStore((s) => s.view)
  const active = view === 'snowman'
  const balls = useSnowman((s) => s.balls)
  const stack = useSnowman((s) => s.stack)
  const worn = useSnowman((s) => s.worn)
  const finished = useSnowman((s) => s.finished)
  const trayItem = useTray((s) => s.item)

  const geo = useMemo(ballGeometry, [])
  const root = useRef<Group>(null!)
  const groups = useRef<(Group | null)[]>([])
  const live = useRef<Live[]>(
    balls.map((b) => ({ p: new Vector3(b.x, b.r * 0.9, b.z), v: new Vector3(), q: new Quaternion(), s: 1, sv: 0, r: b.r })),
  )
  const drag = useRef<Drag | null>(null)
  const held = useRef<Group>(null!)
  const ring = useRef<Mesh>(null!)
  const ringMat = useMemo(() => new MeshBasicMaterial({ color: '#4a78d0', transparent: true, opacity: 0, side: DoubleSide, depthWrite: false }), [])
  const ringGeo = useMemo(() => new RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2), [])
  const hop = useRef({ y: 0, v: 0, joy: 0, look: 0 })
  const plane = useMemo(() => new Plane(FWD.clone(), -PZ), [])
  const hit = useMemo(() => new Vector3(), [])

  const complete = stack.length === 3 && worn.some((w) => w.item.startsWith('eyes')) && worn.some((w) => w.item.startsWith('nose'))
  useEffect(() => {
    if (!complete || finished) return
    const id = setTimeout(() => {
      useSnowman.getState().finish()
      useStore.getState().count('snowmen')
      hop.current.v = 3.6
      hop.current.joy = 3
      audio.cheer()
      useTray.getState().say('It blinked. Tap your snowman to say hello.')
      burst({ x: PX, y: PY + 2.6, z: PZ, n: 90, speed: 3, spread: 0.7, size: 0.15 })
    }, 450)
    return () => clearTimeout(id)
  }, [complete, finished])

  // A clean photograph for the postcard: no guides, no flakes stuck to the lens.
  useEffect(() => {
    camera35mm.snap = () => {
      const cam = camera as PerspectiveCamera
      ring.current.visible = false
      const dpr = gl.getPixelRatio()
      gl.setPixelRatio(2)
      gl.render(scene, cam)
      const out = document.createElement('canvas')
      const src = gl.domElement
      out.width = src.width
      out.height = src.height
      out.getContext('2d')!.drawImage(src, 0, 0)
      ring.current.visible = true
      gl.setPixelRatio(dpr)
      gl.render(scene, cam)
      return out
    }
    return () => { camera35mm.snap = null }
  }, [camera, gl, scene])

  /** Nearest stacked ball under the pointer, with a forgiving margin. */
  const findSpot = (cx: number, cy: number, item: string) => {
    const { stack, balls } = useSnowman.getState()
    if (!stack.length) return null
    const ray = screenRay(cx, cy, camera)
    const kind = itemById(item).kind
    let best: { ball: number; dir: Vec3; t: number } | null = null
    for (const id of stack) {
      const r = balls[id].r
      const c = tmp.copy(live.current[id].p).add(root.current.position)
      const oc = tmp2.copy(ray.origin).sub(c)
      const b = oc.dot(ray.direction)
      const miss2 = oc.lengthSq() - b * b
      const reach = r * (kind === 'hat' ? 1.9 : kind === 'arms' ? 2 : 1.3)
      if (miss2 > reach * reach) continue
      const inside = Math.sqrt(Math.max(0, r * r - miss2))
      const t = -b - inside
      const n = ray.origin.clone().addScaledVector(ray.direction, t).sub(c).divideScalar(r)
      if (!best || miss2 < r * r && t < best.t) best = { ball: id, dir: [n.x, n.y, Math.max(n.z, 0.05)], t }
    }
    if (!best) return null
    const top = stack[stack.length - 1]
    if (kind === 'hat') return { ball: top, dir: [clamp(best.dir[0] * 0.5, -0.45, 0.45), 1, 0] as Vec3 }
    if (kind === 'scarf') {
      const i = stack.indexOf(best.ball)
      const below = best.dir[1] < 0 && i > 0 ? stack[i - 1] : i === stack.length - 1 && i > 0 ? stack[i - 1] : best.ball
      return { ball: below, dir: [0, 1, 0] as Vec3 }
    }
    if (kind === 'arms') return { ball: best.ball, dir: [1, clamp(best.dir[1], -0.4, 0.65), 0] as Vec3 }
    return { ball: best.ball, dir: best.dir }
  }

  useEffect(() => {
    if (!active) return
    const move = (e: PointerEvent) => {
      const d = drag.current
      if (!d) return
      d.moved = Math.max(d.moved, Math.hypot(e.clientX - d.x0, e.clientY - d.y0))
      if (d.type === 'item') {
        d.spot = findSpot(e.clientX, e.clientY, d.item)
        if (onPlane(e.clientX, e.clientY, camera, plane, hit)) held.current.position.lerp(hit.sub(root.current.position).setZ(1.1), 1)
        return
      }
      if (!onPlane(e.clientX, e.clientY, camera, plane, hit)) return
      const { balls, stack, resize } = useSnowman.getState()
      const b = balls[d.id]
      const l = live.current[d.id]
      const x = clamp(hit.x - PX, -3.1, 3.1)
      const y = hit.y - PY
      const heights = stackHeights(stack, balls)
      const top = heights.length ? heights[heights.length - 1] : 0
      d.onGround = y < b.r + 0.16
      d.near = Math.abs(x) < 0.85 && (!stack.length || y > top * 0.55)
      if (d.onGround && !d.near) {
        // Rolling along the ground picks up snow.
        const dx = x - l.p.x
        if (Math.abs(dx) > 0.004) {
          resize(d.id, b.r + Math.min(Math.abs(dx), 0.2) * 0.035)
          tq.setFromAxisAngle(tmp.set(0, 0, 1), -dx / b.r)
          l.q.premultiply(tq)
          audio.crunch(Math.abs(dx) * 8)
          if (Math.random() < 0.4) burst({ x: PX + l.p.x, y: PY + 0.08, z: PZ + l.p.z, n: 3, speed: 0.9, spread: 0.2, size: 0.1, ground: PY })
        }
      }
      l.p.x = x
      if (!d.near) l.p.y = Math.max(b.r * 0.9, y)
    }
    const up = (e: PointerEvent) => {
      const d = drag.current
      drag.current = null
      useTray.getState().setItem(null)
      setCursor('idle')
      if (!d) return
      const m = useSnowman.getState()
      if (d.type === 'ball') {
        const l = live.current[d.id]
        if (d.moved < 6 && m.finished && !d.near) hop.current.v = 3
        if (d.near) {
          m.stackBall(d.id)
          l.sv = -3
          audio.place()
          const n = m.stack.filter((s) => s !== d.id).length
          useTray.getState().say(['', 'Good base. Now the middle.', 'One more for the head.', 'Now give it a face.'][n + 1] ?? '')
          setTimeout(() => burst({ x: PX, y: PY + l.p.y - m.balls[d.id].r * 0.8, z: PZ + 0.3, n: 26, speed: 1.5, spread: 0.4, size: 0.12, ground: PY }), 90)
        } else m.drop(d.id, l.p.x, d.onGround ? l.p.z : 0.7)
        return
      }
      const overUi = !(e.target instanceof HTMLCanvasElement) && d.fromTray && d.moved < 10
      if (overUi) return // a tap on the tray; the tray's own click handler places it
      const spot = e.type === 'pointercancel' ? null : findSpot(e.clientX, e.clientY, d.item)
      if (spot) {
        m.wear(d.item, spot.ball, spot.dir)
        audio.place()
        const l = live.current[spot.ball]
        l.sv -= 1.1
        burst({ x: PX + l.p.x + spot.dir[0] * l.r, y: PY + l.p.y + spot.dir[1] * l.r, z: PZ + l.p.z + spot.dir[2] * l.r, n: 12, speed: 1.1, spread: 0.08, size: 0.09 })
      } else if (d.moved > 10) {
        const p = held.current.position
        burst({ x: PX + p.x, y: PY + p.y, z: PZ + p.z, n: 14, speed: 1, spread: 0.12, size: 0.09 })
        audio.crunch()
        if (!m.stack.length) useTray.getState().say('It needs something to sit on. Stack a snowball first.')
      }
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      drag.current = null
      useTray.getState().setItem(null)
    }
  }, [active, camera, plane]) // eslint-disable-line react-hooks/exhaustive-deps

  // Tray handed us something to carry.
  useEffect(() => {
    if (!trayItem || drag.current) return
    const x0 = ((pointer.x + 1) / 2) * innerWidth
    const y0 = ((1 - pointer.y) / 2) * innerHeight
    drag.current = { type: 'item', item: trayItem, x0, y0, moved: 0, fromTray: true, spot: null }
    held.current.position.set(0, -2, 1.1)
    setCursor('grabbing')
  }, [trayItem])

  const grabBall = (id: number) => (e: ThreeEvent<PointerEvent>) => {
    if (!active || drag.current) return
    e.stopPropagation()
    const m = useSnowman.getState()
    if (m.stack.includes(id) && m.finished) {
      // A finished snowman giggles when tapped; it can still be pulled apart after a longer drag.
      const x0 = e.clientX, y0 = e.clientY
      const wait = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 14) return
        stop()
        startBall(id, x0, y0)
      }
      const stop = () => { removeEventListener('pointermove', wait); removeEventListener('pointerup', tap) }
      const tap = () => {
        stop()
        hop.current.v = 3.2
        hop.current.joy = 2.2
        audio.score(2)
        burst({ x: PX, y: PY + 0.1, z: PZ + 0.5, n: 30, speed: 1.8, spread: 0.6, size: 0.12, ground: PY })
      }
      addEventListener('pointermove', wait)
      addEventListener('pointerup', tap)
      return
    }
    startBall(id, e.clientX, e.clientY)
  }
  const startBall = (id: number, x0: number, y0: number) => {
    const m = useSnowman.getState()
    const wasTop = m.stack.includes(id)
    m.lift(id)
    drag.current = { type: 'ball', id, moved: 0, onGround: false, near: wasTop, x0, y0 }
    live.current[id].sv = 1.6
    audio.crunch()
    setCursor('grabbing')
  }
  const grabPiece = (a: Attachment) => (e: ThreeEvent<PointerEvent>) => {
    if (!active || drag.current) return
    e.stopPropagation()
    const wornAt = live.current[a.ball].p
    held.current.position.set(wornAt.x, wornAt.y, 1.1)
    useSnowman.getState().takeOff(a.key)
    drag.current = { type: 'item', item: a.item, x0: e.clientX, y0: e.clientY, moved: 0, fromTray: false, spot: { ball: a.ball, dir: a.dir } }
    useTray.getState().setItem(a.item)
    setCursor('grabbing')
    audio.crunch(0.5)
  }

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.033)
    const { balls, stack } = useSnowman.getState()
    const heights = stackHeights(stack, balls)
    const d = drag.current
    const h = hop.current
    h.v -= 12 * dt
    h.y += h.v * dt
    if (h.y <= 0) {
      if (h.v < -2.4) {
        stack.forEach((id) => { live.current[id].sv = -1.6 })
        if (active) audio.impact(0.35)
        h.v = h.joy > 1 ? 2.2 : 0
        h.joy *= 0.4
      } else h.v = 0
      h.y = 0
    }
    const calm = isCalm()
    const lean = calm ? 0 : Math.sin(env.time * 0.9) * 0.014 + env.wind.x * 0.05
    h.look = damp(h.look, finished && !calm ? pointer.x * 0.42 : 0, 3, dt)

    balls.forEach((b) => {
      const l = live.current[b.id]
      const g = groups.current[b.id]
      if (!g) return
      l.r = damp(l.r, b.r, 14, dt)
      ;[l.s, l.sv] = spring(l.s, l.sv, 1, 240, 13, dt)
      const isHeld = d?.type === 'ball' && d.id === b.id
      const slot = stack.indexOf(b.id)
      if (isHeld) {
        if (d.near) {
          const top = heights.length ? heights[heights.length - 1] + (balls[stack[stack.length - 1]].r + b.r) * 0.8 : b.r * 0.87
          l.p.y = damp(l.p.y, top + 0.16, 16, dt)
          l.p.z = damp(l.p.z, 0, 12, dt)
          l.p.x = damp(l.p.x, l.p.x * 0.35, 12, dt)
          l.q.slerp(tq.identity(), 1 - Math.exp(-6 * dt))
        } else l.p.z = damp(l.p.z, d.onGround ? 1.15 : 0.7, 8, dt)
        l.v.set(0, 0, 0)
      } else if (slot >= 0) {
        l.p.x = damp(l.p.x, lean * heights[slot] * 1.4, 14, dt)
        l.p.z = damp(l.p.z, 0, 14, dt)
        const goal = heights[slot] + h.y * (1 + slot * 0.12)
        if (l.p.y > goal + 0.02 && h.y === 0) {
          l.v.y -= 14 * dt
          l.p.y += l.v.y * dt
          if (l.p.y <= goal) { l.p.y = goal; l.sv += l.v.y * 0.7; l.v.y = 0 }
        } else { l.p.y = h.y > 0 ? goal : damp(l.p.y, goal, 16, dt); l.v.y = 0 }
        const headTurn = slot === stack.length - 1 && stack.length > 1 ? h.look : h.look * 0.12
        tq.setFromAxisAngle(UP, headTurn)
        l.q.slerp(tq, 1 - Math.exp(-7 * dt))
      } else {
        const rest = l.r * 0.9
        l.p.x = damp(l.p.x, b.x, 10, dt)
        l.p.z = damp(l.p.z, b.z, 6, dt)
        if (l.p.y > rest + 0.01 || Math.abs(l.v.y) > 0.1) {
          l.v.y -= 13 * dt
          l.p.y += l.v.y * dt
          if (l.p.y <= rest) {
            l.p.y = rest
            if (l.v.y < -1.4) {
              l.sv += l.v.y * 0.9
              if (active) audio.impact(0.5)
              burst({ x: PX + l.p.x, y: PY + 0.1, z: PZ + l.p.z, n: 24, speed: 1.6, spread: 0.4, size: 0.12, ground: PY })
            }
            l.v.y *= -0.18
          }
        } else { l.p.y = damp(l.p.y, rest, 12, dt); l.v.y = 0 }
      }
      const s = clamp(l.s, 0.7, 1.3)
      g.position.copy(l.p)
      g.position.y -= (1 - s) * l.r * 0.8
      const mesh = g.children[0] as Group
      g.scale.set(2 - s, s, 2 - s)
      mesh.quaternion.copy(l.q)
      ;(mesh.children[0] as Mesh).scale.setScalar(l.r)
      if (slot >= 0) g.rotation.z = -lean * (1 + slot * 0.6)
      else g.rotation.z = 0
    })

    // Landing guide
    const show = active && d?.type === 'ball'
    // The empty plot stays marked, so there is always somewhere obvious to begin.
    ringMat.opacity = damp(ringMat.opacity, show ? (d.near ? 0.9 : 0.55) : active && !stack.length ? 0.4 : 0, 10, dt)
    if (show || !stack.length) {
      const b = show ? balls[d.id] : balls[0]
      const y = heights.length ? heights[heights.length - 1] + balls[stack[stack.length - 1]].r * 0.62 : 0.06
      const pulse = 1 + Math.sin(env.time * 5) * 0.04
      ring.current.position.set(0, y, 0)
      ring.current.scale.setScalar(b.r * (heights.length ? 0.85 : 1.12) * pulse)
    }

    // Carried accessory: preview on the snowman when it would stick, otherwise in the hand.
    if (d?.type === 'item') {
      const g = held.current
      const kind = itemById(d.item).kind
      const inner = g.children[0] as Group | undefined
      if (inner && d.spot) {
        const l = live.current[d.spot.ball]
        pose(kind, d.spot.dir, l.r, inner.position, inner.quaternion)
        inner.position.add(l.p).sub(g.position)
        if (kind === 'arms') { inner.position.x += 0; inner.quaternion.setFromAxisAngle(UP, Math.PI / 2) }
        inner.scale.setScalar(fit(kind, l.r) * 1.06)
      } else if (inner) {
        inner.position.set(0, 0, 0)
        inner.quaternion.setFromAxisAngle(UP, Math.sin(env.time * 2) * 0.3 + (kind === 'arms' ? 1 : 0))
        inner.scale.setScalar(kind === 'hat' || kind === 'scarf' ? 0.34 : 0.46)
      }
    }
  })

  const cursorProps = active
    ? { onPointerOver: () => !drag.current && setCursor('grab'), onPointerOut: () => !drag.current && setCursor('idle') }
    : {}

  return (
    <group ref={root} position={[PX, PY, PZ]}>
      {balls.map((b) => (
        <group key={b.id} ref={(g) => { groups.current[b.id] = g }} {...cursorProps}>
          <group>
            <mesh geometry={geo} material={M.packed} castShadow receiveShadow onPointerDown={grabBall(b.id)} />
            {worn.filter((w) => w.ball === b.id).map((w) => (
              <Piece key={w.key} item={w.item} dir={w.dir} r={b.r} alive={finished} onGrab={grabPiece(w)} />
            ))}
          </group>
        </group>
      ))}
      <mesh ref={ring} geometry={ringGeo} material={ringMat} renderOrder={3} />
      <group ref={held} visible={!!trayItem}>
        {trayItem && (
          <group>
            <mesh geometry={accessory(trayItem)} material={M.plain} castShadow />
          </group>
        )}
      </group>
    </group>
  )
}
