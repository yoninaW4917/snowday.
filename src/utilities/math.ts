export const TAU = Math.PI * 2

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/** Frame-rate independent exponential approach. Higher lambda = snappier. */
export const damp = (a: number, b: number, lambda: number, dt: number) =>
  lerp(a, b, 1 - Math.exp(-lambda * dt))

/** Damped spring integration; returns [position, velocity]. */
export function spring(x: number, v: number, target: number, stiffness: number, damping: number, dt: number) {
  const nv = v + (-(x - target) * stiffness - v * damping) * dt
  return [x + nv * dt, nv] as const
}

/** Small seeded PRNG so the valley is the same valley on every visit. */
export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** Value noise in [0, 1]. */
export function noise2(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  return lerp(
    lerp(hash(xi, yi), hash(xi + 1, yi), u),
    lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u),
    v,
  )
}

export function fbm(x: number, y: number, octaves = 4) {
  let sum = 0
  let amp = 0.5
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x, y)
    norm += amp
    amp *= 0.5
    x = x * 2.03 + 17.1
    y = y * 2.03 + 9.2
  }
  return sum / norm
}

/** Ridged noise: sharp crests, used for the mountains. */
export function ridged(x: number, y: number, octaves = 5) {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let prev = 1
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise2(x, y) * 2 - 1)
    n *= n
    sum += n * amp * prev
    norm += amp
    prev = n
    amp *= 0.5
    x = x * 2.1 + 31.7
    y = y * 2.1 + 11.3
  }
  return sum / norm
}
