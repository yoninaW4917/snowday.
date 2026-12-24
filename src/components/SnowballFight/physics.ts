import { Vector3 } from 'three'
import { env } from '../WinterEnvironment/env'
import { groundHeight } from '../WinterEnvironment/terrain'

export const GRAVITY = 9.8
export const BALL_R = 0.17
const STEP = 1 / 120

export interface Box { x: number; y: number; z: number; hx: number; hy: number; hz: number }
export interface Trunk { x: number; z: number; r: number; h: number; id: number }

export const WALLS: Box[] = [
  { x: 6.3, y: 0.62, z: -5.6, hx: 1.75, hy: 0.72, hz: 0.4 },
  { x: 13.4, y: 0.66, z: -8.6, hx: 1.9, hy: 0.78, hz: 0.42 },
  { x: 8.9, y: 0.7, z: -13.4, hx: 1.8, hy: 0.86, hz: 0.45 },
]
export const TRUNKS: Trunk[] = [
  { x: 3.9, z: -9.6, r: 1.35, h: 5.6, id: 0 },
  { x: 16.6, z: -13, r: 1.6, h: 6.8, id: 1 },
]

export interface Sphere { x: number; y: number; z: number; r: number }
export type Hit =
  | { kind: 'ground' | 'wall'; point: Vector3; normal: Vector3 }
  | { kind: 'tree'; point: Vector3; normal: Vector3; id: number }
  | { kind: 'target'; point: Vector3; normal: Vector3; id: number }

const closest = new Vector3()

/** One fixed step of gravity and wind, then collision against the world. */
export function advance(p: Vector3, v: Vector3, targets: Sphere[] | null): Hit | null {
  v.y -= GRAVITY * STEP
  v.x += env.wind.x * 3.4 * STEP
  v.z += env.wind.y * 3.4 * STEP
  p.addScaledVector(v, STEP)

  if (targets)
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i]
      if (t.r <= 0) continue
      const dx = p.x - t.x, dy = p.y - t.y, dz = p.z - t.z
      const rr = t.r + BALL_R
      if (dx * dx + dy * dy + dz * dz < rr * rr)
        return { kind: 'target', id: i, point: p.clone(), normal: new Vector3(dx, dy, dz).normalize() }
    }
  for (const b of WALLS) {
    closest.set(
      Math.max(b.x - b.hx, Math.min(p.x, b.x + b.hx)),
      Math.max(b.y - b.hy, Math.min(p.y, b.y + b.hy)),
      Math.max(b.z - b.hz, Math.min(p.z, b.z + b.hz)),
    )
    if (closest.distanceToSquared(p) < BALL_R * BALL_R) {
      const n = p.clone().sub(closest)
      if (n.lengthSq() < 1e-6) n.set(0, 0, 1)
      return { kind: 'wall', point: closest.clone(), normal: n.normalize() }
    }
  }
  for (const t of TRUNKS) {
    const h = (p.y - 0.7) / t.h
    if (h < 0 || h > 1) continue
    const r = t.r * (1 - h) + BALL_R
    const dx = p.x - t.x, dz = p.z - t.z
    if (dx * dx + dz * dz < r * r) return { kind: 'tree', id: t.id, point: p.clone(), normal: new Vector3(dx, 0.3, dz).normalize() }
  }
  const g = groundHeight(p.x, p.z)
  if (p.y < g + BALL_R * 0.5) return { kind: 'ground', point: p.clone().setY(g), normal: new Vector3(0, 1, 0) }
  return null
}

/** Run whole fixed steps for `dt`, carrying the remainder in `acc`. */
export function simulate(p: Vector3, v: Vector3, acc: number, dt: number, targets: Sphere[] | null) {
  acc += dt
  while (acc >= STEP) {
    acc -= STEP
    const hit = advance(p, v, targets)
    if (hit) return { acc: 0, hit }
  }
  return { acc, hit: null }
}

/** Sample the arc for the aiming guide. */
export function trace(from: Vector3, vel: Vector3, points: Vector3[], every = 6) {
  const p = from.clone()
  const v = vel.clone()
  let n = 0
  let hit: Hit | null = null
  for (let i = 1; n < points.length && i < 400; i++) {
    hit = advance(p, v, null)
    if (hit) break
    if (i % every === 0) points[n++].copy(p)
  }
  return { count: n, hit }
}

/** Launch velocity that lands on `to` after a flight at roughly `speed`. */
export function lob(from: Vector3, to: Vector3, speed: number) {
  const t = Math.max(0.28, from.distanceTo(to) / speed)
  const v = to.clone().sub(from).divideScalar(t)
  v.y += 0.5 * GRAVITY * t
  v.x -= 0.5 * env.wind.x * 3.4 * t
  v.z -= 0.5 * env.wind.y * 3.4 * t
  return v
}
