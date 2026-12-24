import { BufferAttribute, BufferGeometry } from 'three'

/**
 * Soft snow forms are modelled as signed distance fields and polygonised with
 * naive surface nets. Smooth unions give the packed, hand-rolled look that
 * primitive meshes never quite manage.
 */
export type SDF = (x: number, y: number, z: number) => number

export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

export const sdCapsule = (
  px: number, py: number, pz: number,
  ax: number, ay: number, bx: number, by: number,
  r: number,
) => {
  const pax = px - ax
  const pay = py - ay
  const bax = bx - ax
  const bay = by - ay
  const h = Math.min(1, Math.max(0, (pax * bax + pay * bay) / (bax * bax + bay * bay || 1)))
  return Math.hypot(pax - bax * h, pay - bay * h, pz) - r
}

export const sdRoundBox = (
  x: number, y: number, z: number,
  hx: number, hy: number, hz: number, r: number,
) => {
  const qx = Math.abs(x) - hx + r
  const qy = Math.abs(y) - hy + r
  const qz = Math.abs(z) - hz + r
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
    Math.min(Math.max(qx, qy, qz), 0) - r
  )
}

type V3 = [number, number, number]

export function meshSDF(sdf: SDF, min: V3, max: V3, step: number): BufferGeometry {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1
  const ny = Math.ceil((max[1] - min[1]) / step) + 1
  const nz = Math.ceil((max[2] - min[2]) / step) + 1
  const field = new Float32Array(nx * ny * nz)
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)

  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        field[at(i, j, k)] = sdf(min[0] + i * step, min[1] + j * step, min[2] + k * step)

  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  const vertexAt = new Int32Array(nx * ny * nz).fill(-1)
  const e = step * 0.5

  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let count = 0
        let sx = 0
        let sy = 0
        let sz = 0
        const cross = (ai: number, aj: number, ak: number, bi: number, bj: number, bk: number) => {
          const a = field[at(i + ai, j + aj, k + ak)]
          const b = field[at(i + bi, j + bj, k + bk)]
          if (a < 0 === b < 0) return
          const t = a / (a - b)
          sx += ai + (bi - ai) * t
          sy += aj + (bj - aj) * t
          sz += ak + (bk - ak) * t
          count++
        }
        for (let a = 0; a < 2; a++)
          for (let b = 0; b < 2; b++) {
            cross(0, a, b, 1, a, b)
            cross(a, 0, b, a, 1, b)
            cross(a, b, 0, a, b, 1)
          }
        if (!count) continue
        const x = min[0] + (i + sx / count) * step
        const y = min[1] + (j + sy / count) * step
        const z = min[2] + (k + sz / count) * step
        const gx = sdf(x + e, y, z) - sdf(x - e, y, z)
        const gy = sdf(x, y + e, z) - sdf(x, y - e, z)
        const gz = sdf(x, y, z + e) - sdf(x, y, z - e)
        const gl = Math.hypot(gx, gy, gz) || 1
        vertexAt[at(i, j, k)] = positions.length / 3
        positions.push(x, y, z)
        normals.push(gx / gl, gy / gl, gz / gl)
      }

  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) indices.push(a, c, b, a, d, c)
    else indices.push(a, b, c, a, c, d)
  }

  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = field[at(i, j, k)] < 0
        if (s !== field[at(i + 1, j, k)] < 0)
          quad(vertexAt[at(i, j - 1, k - 1)], vertexAt[at(i, j, k - 1)], vertexAt[at(i, j, k)], vertexAt[at(i, j - 1, k)], !s)
        if (s !== field[at(i, j + 1, k)] < 0)
          quad(vertexAt[at(i - 1, j, k - 1)], vertexAt[at(i - 1, j, k)], vertexAt[at(i, j, k)], vertexAt[at(i, j, k - 1)], !s)
        if (s !== field[at(i, j, k + 1)] < 0)
          quad(vertexAt[at(i - 1, j - 1, k)], vertexAt[at(i, j - 1, k)], vertexAt[at(i, j, k)], vertexAt[at(i - 1, j, k)], !s)
      }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geo.setIndex(indices)
  return geo
}
