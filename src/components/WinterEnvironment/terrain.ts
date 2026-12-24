import { BufferAttribute, PlaneGeometry, BufferGeometry } from 'three'
import { clamp, fbm, noise2, ridged, smoothstep, TAU } from '@/utilities/math'

/** Where everything happens. x, z on the valley floor. */
export const PLACES = {
  snowman: [-7, 0],
  globe: [-2.9, 6.2],
  angel: [3.1, 6.4],
  weather: [0.4, -5],
  snowball: [10, 4],
  letters: [0, 24],
} as const

/** Height of the valley floor: calm in the clearing, rolling outside it. */
export function groundHeight(x: number, z: number) {
  const d = Math.hypot((x - 2) / 20, (z + 1) / 15)
  let edge = smoothstep(0.85, 2.1, d)
  const corridor = smoothstep(11, 18, z) * (1 - smoothstep(20, 36, Math.abs(x)))
  edge *= 1 - corridor * 0.86
  const rolling = fbm(x * 0.05 + 4, z * 0.05 + 9, 3) * 6.5 - 1.2
  const slope = smoothstep(-15, -46, z) * 7 + smoothstep(24, 60, Math.abs(x)) * 5
  const soft = (noise2(x * 0.32, z * 0.32) - 0.5) * 0.16
  return edge * rolling + slope + soft - smoothstep(1.42, 1.02, pondDistance(x, z)) * 0.24
}

export const POND = { x: -1.1, z: 0.4, rx: 3.3, rz: 2.2, y: -0.1 }

/** < 1 inside the frozen pond, with a slightly wandering shoreline. */
export function pondDistance(x: number, z: number) {
  const dx = (x - POND.x) / POND.rx
  const dz = (z - POND.z) / POND.rz
  return Math.hypot(dx, dz) + (noise2(Math.atan2(dz, dx) * 1.6 + 8, 3) - 0.5) * 0.24
}

export function buildTerrain(size: number, segments: number) {
  const geo = new PlaneGeometry(size, size, segments, segments)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position as BufferAttribute
  // On squarish screens the opening shot stands far back, so the near edge is
  // pulled out behind the camera. It only stretches cells nobody looks at closely.
  const near = size * 0.4
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i)
    if (z > near) p.setZ(i, near + (z - near) * 5)
    p.setY(i, groundHeight(p.getX(i), p.getZ(i)))
  }
  geo.computeVertexNormals()
  // Sink the ground beneath the snow-angel patch so its hollows have room to be
  // deep. Done after the normals, so the join stays invisible in the light.
  const [ax, az] = PLACES.angel
  for (let i = 0; i < p.count; i++)
    p.setY(i, p.getY(i) - smoothstep(2.7, 1.9, Math.hypot(p.getX(i) - ax, p.getZ(i) - az)) * 0.7)
  geo.deleteAttribute('uv')
  return geo
}

/** A full ring of ridged peaks with snow on the shallow faces, rock on the steep ones. */
export function buildMountains(inner: number, outer: number, around: number, across: number) {
  const pos: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= across; j++)
    for (let i = 0; i <= around; i++) {
      const t = j / across
      const a = (i / around) * TAU
      const r = inner + (outer - inner) * t
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const ca = Math.cos(a) * 3.4
      const sa = Math.sin(a) * 3.4
      const peaks = ridged(ca + 5.3 + t * 1.6, sa + 2.1 + t * 1.2, 5)
      const envelope = smoothstep(0, 0.55, t) * (0.65 + 0.5 * noise2(ca * 0.9 + 3, sa * 0.9))
      pos.push(x, 1.5 + envelope * (6 + peaks * 58) * (0.75 + t * 0.4), z)
    }
  const row = around + 1
  for (let j = 0; j < across; j++)
    for (let i = 0; i < around; i++) {
      const a = j * row + i
      idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const n = geo.attributes.normal
  const colors = new Float32Array(n.count * 3)
  for (let i = 0; i < n.count; i++) {
    const y = pos[i * 3 + 1]
    const snow = clamp(smoothstep(0.5, 0.78, n.getY(i) + (noise2(pos[i * 3] * 0.35, y * 0.3 + pos[i * 3 + 2] * 0.35) - 0.5) * 0.35) + smoothstep(12, 5, y))
    colors[i * 3] = 0.1 + snow * 0.79
    colors[i * 3 + 1] = 0.16 + snow * 0.76
    colors[i * 3 + 2] = 0.36 + snow * 0.63
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3))
  return geo
}
