import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three'
import { rng } from '@/utilities/math'

const N = 256

/** Periodic gradient noise, `cells` lattice points across the tile. */
function periodic(cells: number, seed: number) {
  const rand = rng(seed)
  const g = Array.from({ length: cells * cells }, () => { const a = rand() * Math.PI * 2; return [Math.cos(a), Math.sin(a)] })
  const at = (x: number, y: number) => g[(((y % cells) + cells) % cells) * cells + (((x % cells) + cells) % cells)]
  return (u: number, v: number) => {
    const x = u * cells, y = v * cells
    const xi = Math.floor(x), yi = Math.floor(y)
    const fx = x - xi, fy = y - yi
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
    const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    const d = (ix: number, iy: number) => { const q = at(xi + ix, yi + iy); return q[0] * (fx - ix) + q[1] * (fy - iy) }
    const a = d(0, 0) + (d(1, 0) - d(0, 0)) * ux
    const b = d(0, 1) + (d(1, 1) - d(0, 1)) * ux
    return a + (b - a) * uy
  }
}

/**
 * One small tileable texture replaces every per-pixel noise loop:
 *   R  soft fbm (clouds, snow edges)     GB  ripple slope d/dx, d/dy
 *   A  finer fbm, decorrelated from R
 * Baking it took the valley from slideshow to smooth on integrated GPUs.
 */
function bake() {
  const octave = (base: number, count: number, seed: number) => {
    const layers = Array.from({ length: count }, (_, i) => periodic(base * 2 ** i, seed + i))
    return (u: number, v: number) => layers.reduce((s, f, i) => s + f(u, v) * 0.5 ** i, 0)
  }
  const soft = octave(4, 5, 11)
  const fine = octave(8, 4, 57)
  const ripple = octave(4, 4, 91)
  const h = new Float32Array(N * N)
  const data = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = ripple(x / N, y / N)
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x
      const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]
      const dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]
      data[i * 4] = byte(soft(x / N, y / N) * 0.75 + 0.5)
      data[i * 4 + 1] = byte(dx * 4 + 0.5)
      data[i * 4 + 2] = byte(dy * 4 + 0.5)
      data[i * 4 + 3] = byte(fine(x / N, y / N) * 0.75 + 0.5)
    }
  const t = new DataTexture(data, N, N, RGBAFormat, UnsignedByteType)
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

export const uNoise = { value: bake() }
