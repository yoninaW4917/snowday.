import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Matrix4, Shape, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { noise2, rng, TAU } from '@/utilities/math'
import { meshSDF, sdRoundBox, smin } from '@/utilities/sdf'

/** Strip to position/normal/color, non-indexed, so anything can be merged with anything. */
export function paint(geo: BufferGeometry, color: string | Color, m?: Matrix4) {
  const g = geo.index ? geo.toNonIndexed() : geo
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
  if (m) g.applyMatrix4(m)
  const c = new Color(color)
  const n = g.attributes.position.count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3)
  g.setAttribute('color', new BufferAttribute(arr, 3))
  return g
}

export const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, rot?: Matrix4) => {
  const g = new BoxGeometry(w, h, d)
  if (rot) g.applyMatrix4(rot)
  g.translate(x, y, z)
  return paint(g, color)
}

export const cyl = (rt: number, rb: number, h: number, x: number, y: number, z: number, color: string, seg = 12) => {
  const g = new CylinderGeometry(rt, rb, h, seg)
  g.translate(x, y, z)
  return paint(g, color)
}

export const merge = (list: BufferGeometry[]) => mergeGeometries(list, false)!

/** Conifer: drooping, scalloped skirts stacked on a trunk. Unit height. */
export function buildConifer(seed: number, layers = 6, around = 16) {
  const rand = rng(seed)
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const inner = new Color('#1d4257')
  const outer = new Color('#54889b')
  const c = new Color()
  for (let l = 0; l < layers; l++) {
    const t = l / (layers - 1)
    const y0 = 0.14 + t * 0.7
    const R = 0.27 * Math.pow(1 - t * 0.86, 0.92)
    const H = 0.27 - t * 0.06
    const lobes = 7 - Math.round(t * 2)
    const phase = rand() * TAU
    const lean = (rand() - 0.5) * 0.02
    const rings = [
      { r: 0.02, y: H, k: 0 },
      { r: 0.42, y: H * 0.56, k: 0.2 },
      { r: 0.78, y: H * 0.2, k: 0.65 },
      { r: 1, y: -0.02, k: 1 },
      { r: 0.55, y: 0.03, k: -0.35 },
    ]
    const base = pos.length / 3
    rings.forEach((ring) => {
      for (let i = 0; i <= around; i++) {
        const a = (i / around) * TAU
        const lobe = Math.pow(Math.abs(Math.sin((a * lobes) / 2 + phase)), 0.7)
        const s = 1 + Math.max(0, ring.k) * (lobe - 0.55) * 0.38
        const r = ring.r * R * s
        pos.push(Math.cos(a) * r + lean, y0 + ring.y - Math.max(0, ring.k) * lobe * 0.028, Math.sin(a) * r)
        c.copy(inner).lerp(outer, Math.max(0, ring.k) * (0.45 + lobe * 0.55))
        if (ring.k < 0) c.multiplyScalar(0.55)
        col.push(c.r, c.g, c.b)
      }
    })
    const row = around + 1
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < around; i++) {
        const a = base + j * row + i
        idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
      }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  const flat = g.toNonIndexed()
  return merge([flat, cyl(0.018, 0.03, 0.2, 0, 0.08, 0, '#4b4660', 7)])
}

export interface HouseSpec {
  w: number
  d: number
  h: number
  roof: number
  wall: string
  trim: string
  chimney?: boolean
  dormer?: boolean
  spire?: boolean
}

export interface HouseParts {
  solid: BufferGeometry
  snow: BufferGeometry
  glow: BufferGeometry
  /** chimney mouth, for smoke */
  smoke: Vector3 | null
}

/** A thick, soft slab of snow lying on a gabled roof. */
export function snowRoof(w: number, d: number, eave: number, roof: number, t: number, step: number) {
  const half = w / 2 + 0.24
  const ang = Math.atan2(roof, w / 2)
  const len = Math.hypot(half, half * Math.tan(ang))
  const s = Math.sin(ang)
  const c = Math.cos(ang)
  const ridge = eave + roof
  const slab = (x: number, y: number, z: number) => {
    const px = x
    const py = y - ridge - t * 0.35
    const u = px * c - py * s
    const v = px * s + py * c
    const wobble = (noise2(z * 1.7 + w * 3, u * 1.4) - 0.5) * 0.12
    return sdRoundBox(u - len / 2, v - 0.05, z, len / 2 + wobble, t * (0.85 + noise2(u * 1.3, z * 1.3) * 0.5), d / 2 + 0.24 + wobble, t * 0.8)
  }
  return meshSDF(
    (x, y, z) => smin(slab(x, y, z), slab(-x, y, z), t * 1.3),
    [-half - 0.5, eave - 0.75, -d / 2 - 0.6],
    [half + 0.5, ridge + t * 2 + 0.3, d / 2 + 0.6],
    step,
  )
}

export function buildHouse(o: HouseSpec, step = 0.14): HouseParts {
  const solid: BufferGeometry[] = []
  const snow: BufferGeometry[] = []
  const glow: BufferGeometry[] = []
  const { w, d, h, roof, wall, trim } = o

  const pane = (x: number, y: number, z: number, pw: number, ph: number, side: boolean) => {
    const sgn = Math.sign(side ? x : z)
    const place = (bw: number, bh: number, bt: number, u: number, v: number, off: number, color: string) =>
      side
        ? box(bt, bh, bw, x + sgn * off, y + v, z + u, color)
        : box(bw, bh, bt, x + u, y + v, z + sgn * off, color)
    glow.push(place(pw, ph, 0.04, 0, 0, 0.02, '#ffffff'))
    solid.push(
      place(0.045, ph, 0.07, 0, 0, 0.03, trim),
      place(pw, 0.045, 0.07, 0, 0.04, 0.03, trim),
      place(0.07, ph + 0.12, 0.1, -pw / 2 - 0.02, 0, 0.03, trim),
      place(0.07, ph + 0.12, 0.1, pw / 2 + 0.02, 0, 0.03, trim),
      place(pw + 0.2, 0.08, 0.18, 0, -ph / 2 - 0.04, 0.06, trim),
      place(pw + 0.14, 0.07, 0.1, 0, ph / 2 + 0.03, 0.03, trim),
    )
  }

  solid.push(box(w + 0.12, 0.5, d + 0.12, 0, 0.05, 0, '#8189ad'))
  solid.push(box(w, h, d, 0, h / 2, 0, wall))
  const gable = new Shape()
  gable.moveTo(-w / 2, 0)
  gable.lineTo(w / 2, 0)
  gable.lineTo(0, roof)
  const prism = new ExtrudeGeometry(gable, { depth: d, bevelEnabled: false })
  prism.translate(0, h, -d / 2)
  solid.push(paint(prism, wall))

  // Roof boards and barge boards peek out beneath the snow.
  const ang = Math.atan2(roof, w / 2)
  const len = Math.hypot(w / 2 + 0.2, (w / 2 + 0.2) * Math.tan(ang))
  for (const s of [-1, 1]) {
    const m = new Matrix4().makeRotationZ(-s * ang)
    solid.push(box(len, 0.1, d + 0.42, (s * (w / 2 + 0.2)) / 2, h + roof - (len * Math.sin(ang)) / 2 + 0.02, 0, trim, m))
  }
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) solid.push(box(0.13, h, 0.13, x, h / 2, z, trim))

  // Front: door between two windows, attic light above.
  solid.push(box(0.62, 1.12, 0.1, 0, 0.72, d / 2 + 0.02, '#31456f'))
  solid.push(box(0.8, 0.1, 0.36, 0, 1.36, d / 2 + 0.14, trim))
  solid.push(box(0.9, 0.16, 0.5, 0, 0.16, d / 2 + 0.26, '#9aa3c4'))
  glow.push(box(0.26, 0.26, 0.03, 0, 1.02, d / 2 + 0.075, '#ffffff'))
  const wy = Math.min(h * 0.55, 1.15)
  pane(-w * 0.31, wy, d / 2, w * 0.19, 0.6, false)
  pane(w * 0.31, wy, d / 2, w * 0.19, 0.6, false)
  pane(0, h + roof * 0.32, d / 2, 0.42, 0.46, false)
  if (h > 2.3) {
    pane(-w * 0.24, h - 0.5, d / 2, 0.42, 0.52, false)
    pane(w * 0.24, h - 0.5, d / 2, 0.42, 0.52, false)
  }
  for (const s of [-1, 1]) for (const z of [-d * 0.22, d * 0.22]) pane((s * w) / 2, wy, z, 0.46, 0.58, true)

  snow.push(snowRoof(w, d, h, roof, 0.17, step))

  let smoke: Vector3 | null = null
  if (o.chimney) {
    const cx = w * 0.26
    const cz = -d * 0.18
    const top = h + roof * 0.62 + 0.75
    solid.push(box(0.42, 1.5, 0.42, cx, top - 0.75, cz, '#8d86ab'), box(0.52, 0.12, 0.52, cx, top, cz, '#726d94'))
    snow.push(meshSDF((x, y, z) => sdRoundBox(x - cx, y - top - 0.12, z - cz, 0.3, 0.12, 0.3, 0.1), [cx - 0.5, top - 0.2, cz - 0.5], [cx + 0.5, top + 0.5, cz + 0.5], step))
    smoke = new Vector3(cx, top + 0.3, cz)
  }
  if (o.spire) {
    const th = h + roof + 1.7
    solid.push(box(1.25, th, 1.25, 0, th / 2, d / 2 - 0.1, wall))
    const cone = new ConeGeometry(1.12, 3.2, 4, 1)
    cone.rotateY(Math.PI / 4)
    cone.translate(0, th + 1.55, d / 2 - 0.1)
    solid.push(paint(cone, '#5e76ad'))
    solid.push(box(0.05, 0.7, 0.05, 0, th + 3.4, d / 2 - 0.1, '#e8c98a'), box(0.34, 0.05, 0.05, 0, th + 3.5, d / 2 - 0.1, '#e8c98a'))
    glow.push(box(0.5, 0.86, 0.04, 0, th - 0.85, d / 2 + 0.55, '#ffffff'))
    glow.push(box(0.34, 0.5, 0.04, 0, th - 2.5, d / 2 + 0.55, '#ffffff'))
    snow.push(meshSDF((x, y, z) => sdRoundBox(x, y - th - 0.02, z - d / 2 + 0.1, 0.78, 0.13, 0.78, 0.11), [-1, th - 0.3, d / 2 - 1.1], [1, th + 0.4, d / 2 + 0.9], step))
    solid.push(box(0.84, 1.36, 0.08, 0, 0.78, d / 2 + 0.55, '#31456f'))
  }

  return { solid: merge(solid), snow: mergeGeometries(snow, false)!, glow: merge(glow), smoke }
}

export const HOUSES: HouseSpec[] = [
  { w: 3.1, d: 3.6, h: 1.9, roof: 1.75, wall: '#b9c6e6', trim: '#4a5b8c', chimney: true },
  { w: 2.7, d: 3, h: 2.6, roof: 1.6, wall: '#93a7d6', trim: '#eef2fc', chimney: true },
  { w: 3.6, d: 3.2, h: 1.8, roof: 2, wall: '#c9bfe2', trim: '#5a5488', chimney: true },
  { w: 2.9, d: 4.6, h: 2.5, roof: 2, wall: '#dbe4f6', trim: '#5f78b0', spire: true },
]
