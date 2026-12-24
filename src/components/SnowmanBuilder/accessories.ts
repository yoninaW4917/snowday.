import {
  BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, LatheGeometry, Matrix4, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { noise2, TAU } from '@/utilities/math'
import { cyl, merge, paint } from '../WinterEnvironment/geometry'
import type { Kind } from './model'

/**
 * Accessories are modelled for a ball of radius 1 and scaled to fit.
 * Hats: origin at the crown, +y out. Face pieces: origin on the surface, +z out.
 */
const lathe = (pts: [number, number][], color: string, seg = 28) =>
  paint(new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg), color)

const recolor = (g: BufferGeometry, fn: (x: number, y: number, z: number) => string) => {
  const p = g.attributes.position
  const c = g.attributes.color
  const col = new Color()
  // Colour whole triangles so knit stripes stay crisp.
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
    col.set(fn(x, y, z))
    for (let k = 0; k < 3; k++) c.setXYZ(i + k, col.r, col.g, col.b)
  }
  return g
}

const tube = (pts: [number, number, number][], r: number, color: string, seg = 14) =>
  paint(new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), seg, r, 7), color)

const ball = (r: number, x: number, y: number, z: number, color: string, sx = 1, sy = 1, sz = 1) => {
  const g = new SphereGeometry(r, 14, 10)
  g.scale(sx, sy, sz)
  g.translate(x, y, z)
  return paint(g, color)
}

const COAL = '#2a3352'

function topHat() {
  return merge([
    lathe([[0, -0.1], [1.02, -0.16], [1.1, -0.1], [1.06, -0.05], [0.68, -0.02], [0.64, 0.1]], '#2b3a68'),
    lathe([[0.645, 0.06], [0.665, 0.08], [0.665, 0.3], [0.645, 0.32]], '#a98fd8'),
    lathe([[0.635, 0.3], [0.62, 0.7], [0.68, 1.06], [0.62, 1.12], [0, 1.1]], '#2b3a68'),
  ])
}

function beanie() {
  const dome = paint(new SphereGeometry(0.9, 36, 18, 0, TAU, 0, Math.PI * 0.5), '#6f95da')
  dome.scale(1, 0.98, 1)
  dome.translate(0, -0.2, 0)
  recolor(dome, (_x, y) => (Math.floor((y + 0.2) * 7) % 3 === 1 ? '#f1f5ff' : '#6f95da'))
  const cuff = new TorusGeometry(0.88, 0.15, 10, 48)
  cuff.rotateX(Math.PI / 2)
  cuff.scale(1, 1.35, 1)
  cuff.translate(0, -0.18, 0)
  const knit = recolor(paint(cuff, '#f1f5ff'), (x, _y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * 48) % 2 ? '#e6ecfb' : '#d2dcf5'))
  const pom = new SphereGeometry(0.29, 18, 14)
  const p = pom.attributes.position
  for (let i = 0; i < p.count; i++) {
    const k = 0.88 + noise2(p.getX(i) * 22, p.getY(i) * 22 + p.getZ(i) * 17) * 0.3
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k)
  }
  pom.computeVertexNormals()
  pom.translate(0, 0.84, 0)
  return merge([dome, knit, paint(pom, '#f6f9ff')])
}

function bucket() {
  const handle = tube([[-0.76, -0.06, 0], [-0.62, -0.2, 0.62], [0, -0.26, 0.92], [0.62, -0.2, 0.62], [0.76, -0.06, 0]], 0.028, '#5c6b98', 24)
  return merge([
    lathe([[0.8, -0.2], [0.85, -0.2], [0.85, -0.12], [0.8, -0.1], [0.58, 0.86], [0.55, 0.9], [0, 0.88]], '#b7c5e4'),
    lathe([[0.725, 0.2], [0.75, 0.22], [0.735, 0.28], [0.71, 0.28]], '#93a4cd'),
    handle,
  ])
}

function scarf(a: string, b: string) {
  // Origin: neck centre. Radius 1 = neck radius.
  const ring = new TorusGeometry(1, 0.25, 12, 60)
  ring.rotateX(Math.PI / 2)
  ring.scale(1, 0.86, 1)
  const wrap = recolor(paint(ring, a), (x, _y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * 20) % 2 ? a : b))
  const tail = (x: number, len: number, tilt: number) => {
    const g = new CapsuleGeometry(0.21, len, 5, 12, 12)
    g.scale(1, 1, 0.42)
    const m = new Matrix4().makeRotationZ(tilt)
    const piece = recolor(paint(g, a), (_x, y) => (Math.floor((y + 4) * 5.2) % 2 ? a : b))
    piece.translate(0, -len / 2, 0)
    piece.applyMatrix4(m)
    piece.applyMatrix4(new Matrix4().makeRotationX(-0.34))
    piece.translate(x, -0.12, 1.1)
    return piece
  }
  return merge([wrap, tail(0.42, 0.92, 0.12), tail(0.62, 0.66, 0.36), ball(0.23, 0.46, 0, 1.08, b, 1, 1, 0.75)])
}

function eyes(style: 'coal' | 'button' | 'sleepy') {
  const out: BufferGeometry[] = []
  for (const s of [-1, 1]) {
    const x = s * 0.31
    const z = -0.05
    if (style === 'coal') out.push(ball(0.115, x, 0, z + 0.03, COAL, 1, 1.12, 0.7), ball(0.03, x - 0.035, 0.05, z + 0.1, '#eef4ff'))
    if (style === 'button') {
      const disc = new CylinderGeometry(0.145, 0.145, 0.06, 22)
      disc.rotateX(Math.PI / 2)
      disc.translate(x, 0, z + 0.05)
      const rim = new TorusGeometry(0.13, 0.024, 8, 24)
      rim.translate(x, 0, z + 0.08)
      out.push(paint(disc, '#5d7cc4'), paint(rim, '#8facea'))
      for (const [hx, hy] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) out.push(ball(0.021, x + hx * 0.042, hy * 0.042, z + 0.085, '#1f2f5c'))
    }
    if (style === 'sleepy') out.push(tube([[x - 0.13, 0.03, z - 0.01], [x - 0.06, -0.045, z + 0.05], [x + 0.06, -0.045, z + 0.05], [x + 0.13, 0.03, z - 0.01]], 0.032, COAL))
  }
  return merge(out)
}

function carrot(crooked: boolean) {
  const seg = 22
  const g = new CylinderGeometry(0.012, 0.15, 1, 14, seg)
  g.rotateX(Math.PI / 2)
  g.translate(0, 0, 0.42)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i)
    const t = z + 0.08
    const ringy = 1 + Math.sin(t * 38 + p.getX(i) * 6) * 0.035
    const bend = crooked ? [Math.sin(t * 5) * 0.09, t * t * 0.34] : [0, -t * 0.03]
    p.setXYZ(i, p.getX(i) * ringy + bend[0], p.getY(i) * ringy + bend[1], z * (crooked ? 0.86 : 1))
  }
  g.computeVertexNormals()
  return recolor(paint(g, '#f08b45'), (_x, _y, z) => (Math.sin(z * 38) > 0.9 ? '#d9713a' : '#f2924c'))
}

const smile = () =>
  merge([-2, -1, 0, 1, 2].map((i) => {
    const x = i * 0.14
    return ball(0.055, x, i * i * 0.032 - 0.05, -0.02 - Math.abs(i) * 0.025, COAL, 1.1, 1, 0.75)
  }))

function button(coal: boolean) {
  if (coal) return ball(0.13, 0, 0, 0.02, COAL, 1.05, 0.95, 0.7)
  const disc = new CylinderGeometry(0.14, 0.15, 0.07, 22)
  disc.rotateX(Math.PI / 2)
  disc.translate(0, 0, 0.03)
  const rim = new TorusGeometry(0.115, 0.022, 8, 22)
  rim.translate(0, 0, 0.066)
  return merge([paint(disc, '#d9b071'), paint(rim, '#f0d3a0'), ball(0.018, -0.035, 0, 0.066, '#7d5d33'), ball(0.018, 0.035, 0, 0.066, '#7d5d33')])
}

/** One arm reaching along +z; the scene mirrors it for the other side. */
function arm(mitten: boolean) {
  const bark = '#6b5a72'
  const parts = [tube([[0, 0, -0.25], [0.02, 0.06, 0.4], [0, 0.2, 0.85], [0.02, 0.46, 1.28]], 0.05, bark, 16)]
  if (mitten) {
    parts.push(ball(0.2, 0.02, 0.6, 1.36, '#d5657a', 0.75, 1.15, 0.95), ball(0.085, 0.02, 0.56, 1.17, '#d5657a'))
    parts.push(paint(cyl(0.15, 0.13, 0.13, 0, 0, 0, '#f3f6ff', 14).rotateX(0.4).translate(0.02, 0.4, 1.25), '#f3f6ff'))
  } else {
    parts.push(
      tube([[0.01, 0.38, 1.16], [0, 0.66, 1.24], [0, 0.84, 1.2]], 0.026, bark, 8),
      tube([[0.01, 0.42, 1.22], [0, 0.56, 1.46], [0, 0.62, 1.62]], 0.026, bark, 8),
      tube([[0.01, 0.2, 0.84], [0.02, 0.18, 1.06], [0.01, 0.26, 1.2]], 0.024, bark, 8),
    )
  }
  return merge(parts)
}

const BUILDERS: Record<string, () => BufferGeometry> = {
  'hat-top': topHat,
  'hat-beanie': beanie,
  'hat-bucket': bucket,
  'scarf-berry': () => scarf('#c9566d', '#f2dbe4'),
  'scarf-blue': () => scarf('#3f66b5', '#c3d6f7'),
  'scarf-lilac': () => scarf('#a892dd', '#f4f0ff'),
  'eyes-coal': () => eyes('coal'),
  'eyes-button': () => eyes('button'),
  'eyes-sleepy': () => eyes('sleepy'),
  'nose-carrot': () => carrot(false),
  'nose-crooked': () => carrot(true),
  'mouth-pebble': smile,
  'button-coal': () => button(true),
  'button-brass': () => button(false),
  'arms-twig': () => arm(false),
  'arms-mitten': () => arm(true),
}

const cache = new Map<string, BufferGeometry>()
export function accessory(id: string) {
  let g = cache.get(id)
  if (!g) cache.set(id, (g = BUILDERS[id]()))
  return g
}

/** How a piece scales with the ball it sits on. */
export const fit = (kind: Kind, r: number) =>
  kind === 'hat' ? r * 0.92 : kind === 'scarf' ? r * 0.62 : 0.2 + r * 0.5
