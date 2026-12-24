import { clamp, damp, noise2 } from '@/utilities/math'

/** Everything in here is in globe space: glass radius 1. */
export const GLASS = 1
const WALL = 0.955

/** The little hill the village stands on. */
export function moundHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  return -0.36 + 0.15 * Math.exp(-((x + 0.12) ** 2 + (z + 0.3) ** 2) / 0.16) + (noise2(x * 5 + 4, z * 5) - 0.5) * 0.035 * (1 - r) - r * r * 0.05
}

/**
 * Glycerine-thick snow. `energy` is how stirred the liquid is; flakes ride a
 * cheap curl field while it lasts, then sink at their own terminal speed and
 * go to sleep where they land.
 */
export class GlobeSnow {
  readonly pos: Float32Array
  readonly alpha: Float32Array
  private vel: Float32Array
  private asleep: Uint8Array
  energy = 0.55
  private swirl = 0
  private t = 0

  constructor(readonly n: number) {
    this.pos = new Float32Array(n * 3)
    this.vel = new Float32Array(n * 3)
    this.alpha = new Float32Array(n).fill(1)
    this.asleep = new Uint8Array(n)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283
      const r = Math.sqrt(Math.random()) * 0.88
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const floating = i % 3 === 0
      this.pos.set([x * (floating ? 0.8 : 1), floating ? Math.random() * 1 - 0.3 : moundHeight(x, z) + 0.012, z * (floating ? 0.8 : 1)], i * 3)
      this.asleep[i] = floating ? 0 : 1
    }
  }

  /** ax..az: acceleration of the glass this frame; spin: its angular velocity. */
  step(dt: number, ax: number, ay: number, az: number, spin: number) {
    this.t += dt
    const jolt = Math.hypot(ax, ay, az)
    this.energy = clamp(this.energy + jolt * dt * 0.09 + Math.abs(spin) * dt * 0.05, 0, 1.25)
    this.energy *= Math.exp(-0.42 * dt)
    // Liquid lags behind the glass, so a spin leaves a visible swirl.
    this.swirl = damp(this.swirl, -spin * 0.5, 1.8, dt)
    const { pos, vel, asleep, n, t } = this
    const e = this.energy
    const wake = clamp((e - 0.16) * 2.4) * dt * 3.2
    const drag = 1 - Math.exp(-3.4 * dt)
    for (let i = 0; i < n; i++) {
      const j = i * 3
      if (asleep[i]) {
        if (Math.random() < wake) {
          asleep[i] = 0
          vel[j + 1] = 0.4 + Math.random() * 1.1 * e
        } else if (i % 47 === 0 && Math.random() < dt * 0.05) {
          // A few flakes are always in the air.
          asleep[i] = 0
          vel[j + 1] = 0.7
        } else continue
      }
      let x = pos[j], y = pos[j + 1], z = pos[j + 2]
      const w = i * 0.37
      const k = 3.1 + (i % 5) * 0.5
      const fx = Math.sin(y * k + t * 1.1 + w) + Math.cos(z * k * 1.3 - t * 0.7)
      const fy = Math.sin(z * k + t * 0.9 + w) + Math.cos(x * k * 1.2 + t * 1.3)
      const fz = Math.sin(x * k - t * 1.0 + w) + Math.cos(y * k * 1.1 + t * 0.8)
      const terminal = 0.13 + (i % 7) * 0.018
      const gx = fx * e * 0.62 - z * this.swirl
      const gy = fy * e * 0.6 + e * 0.22 - terminal
      const gz = fz * e * 0.62 + x * this.swirl
      vel[j] += (gx - vel[j]) * drag - ax * dt * 0.3
      vel[j + 1] += (gy - vel[j + 1]) * drag - ay * dt * 0.3
      vel[j + 2] += (gz - vel[j + 2]) * drag - az * dt * 0.3
      x += vel[j] * dt
      y += vel[j + 1] * dt
      z += vel[j + 2] * dt
      const r = Math.hypot(x, y, z)
      if (r > WALL) {
        const s = WALL / r
        x *= s; y *= s; z *= s
        const vn = (vel[j] * x + vel[j + 1] * y + vel[j + 2] * z) / (WALL * WALL)
        if (vn > 0) { vel[j] -= 1.3 * vn * x; vel[j + 1] -= 1.3 * vn * y; vel[j + 2] -= 1.3 * vn * z }
      }
      const floor = moundHeight(x, z) + 0.01
      if (y < floor) {
        y = floor
        if (e < 0.34) { asleep[i] = 1; vel[j] = vel[j + 1] = vel[j + 2] = 0 }
        else vel[j + 1] = Math.abs(vel[j + 1]) * 0.4
      }
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z
    }
  }
}
