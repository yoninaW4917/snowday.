import { CanvasTexture, LinearFilter, NoColorSpace } from 'three'
import { quality } from '@/utilities/device'

/**
 * The snow surface is a 2D canvas used as a height mask.
 * Red is how deep the snow is dug, green is how much was pushed aside. Both
 * only ever add, so overlapping strokes merge into one smooth hollow and the
 * order of stamping never matters. The shader turns them into relief.
 */
export const PATCH = 7.6
const SIZE = quality.tier === 'low' ? 512 : 768
const LEVEL = '#000'

const canvas = document.createElement('canvas')
canvas.width = canvas.height = SIZE
const ctx = canvas.getContext('2d')!
ctx.fillStyle = LEVEL
ctx.fillRect(0, 0, SIZE, SIZE)

export const maskTexture = new CanvasTexture(canvas)
maskTexture.colorSpace = NoColorSpace
maskTexture.generateMipmaps = false
maskTexture.minFilter = LinearFilter
maskTexture.flipY = false

const sprite = (stops: [number, string][]) => {
  const s = document.createElement('canvas')
  s.width = s.height = 128
  const c = s.getContext('2d')!
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  stops.forEach(([o, col]) => g.addColorStop(o, col))
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
  return s
}
const DIG = sprite([[0, 'rgba(255,0,0,.4)'], [0.5, 'rgba(255,0,0,.36)'], [0.78, 'rgba(255,0,0,.13)'], [1, 'rgba(255,0,0,0)']])
const RIDGE = sprite([[0, 'rgba(0,255,0,.1)'], [0.6, 'rgba(0,255,0,.12)'], [0.8, 'rgba(0,255,0,.05)'], [1, 'rgba(0,255,0,0)']])

const px = (v: number) => (v / PATCH + 0.5) * SIZE

/** Press a round brush into the snow at patch-local metres. */
export function dig(x: number, z: number, r: number, strength = 1) {
  const cx = px(x)
  const cy = px(z)
  const rr = (r / PATCH) * SIZE
  ctx.globalAlpha = strength
  ctx.globalCompositeOperation = 'lighter'
  const R = rr * 1.5
  ctx.drawImage(RIDGE, cx - R, cy - R, R * 2, R * 2)
  ctx.drawImage(DIG, cx - rr, cy - rr, rr * 2, rr * 2)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  maskTexture.needsUpdate = true
}

export function digLine(ax: number, az: number, bx: number, bz: number, r: number, strength = 1) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (r * 0.4)))
  for (let i = 0; i <= n; i++) dig(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, r, strength)
}

/** Fresh snow drifts back in; call each frame with a small amount, then `settle`. */
export function fillIn(alpha: number) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = LEVEL
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.globalAlpha = 1
  maskTexture.needsUpdate = true
}
export const settle = () => fillIn(1)
