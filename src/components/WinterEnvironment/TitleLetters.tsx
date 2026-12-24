import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CatmullRomCurve3, Group, Vector3 } from 'three'
import { useStore } from '@/state/store'
import { audio } from '@/utilities/audio'
import { quality } from '@/utilities/device'
import { damp, noise2, spring } from '@/utilities/math'
import { meshSDF, sdCapsule, smin } from '@/utilities/sdf'
import { burst } from '../SnowParticles/Bursts'
import { hoverCursor } from '../SnowParticles/cursorState'
import { M } from './materials'
import { groundHeight, PLACES } from './terrain'
import { oCentre, UPRIGHT } from './views'

type P = [number, number]
const curve = (pts: P[], n: number): P[] =>
  new CatmullRomCurve3(pts.map(([x, y]) => new Vector3(x, y, 0)), false, 'centripetal').getPoints(n).map((v) => [v.x, v.y])
const ellipse = (cx: number, cy: number, rx: number, ry: number, n = 20): P[] =>
  Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * rx, cy + Math.sin((i / n) * Math.PI * 2) * ry])

/** Letter skeletons in units of cap height. The puffiness comes from the SDF. */
const GLYPHS: { char: string; w: number; strokes: P[][] }[] = [
  { char: 'S', w: 0.62, strokes: [curve([[0.58, 0.8], [0.44, 0.96], [0.24, 0.98], [0.06, 0.84], [0.08, 0.64], [0.3, 0.52], [0.52, 0.4], [0.6, 0.21], [0.46, 0.04], [0.22, 0.01], [0.02, 0.17]], 22)] },
  { char: 'N', w: 0.64, strokes: [[[0, 0], [0, 1], [0.64, 0], [0.64, 1]]] },
  { char: 'O', w: 0.88, strokes: [ellipse(0.44, 0.5, 0.44, 0.5)] },
  { char: 'W', w: 1, strokes: [[[0, 1], [0.24, 0], [0.5, 0.7], [0.76, 0], [1, 1]]] },
  { char: 'D', w: 0.66, strokes: [[[0, 0], [0, 1]], curve([[0, 1], [0.3, 0.98], [0.58, 0.8], [0.66, 0.5], [0.58, 0.2], [0.3, 0.02], [0, 0]], 16)] },
  { char: 'A', w: 0.74, strokes: [[[0, 0], [0.37, 1], [0.74, 0]], [[0.15, 0.32], [0.59, 0.32]]] },
  { char: 'Y', w: 0.7, strokes: [[[0, 1], [0.35, 0.48], [0.7, 1]], [[0.35, 0.48], [0.35, 0]]] },
]

const R = 0.158

function letterGeometry(g: (typeof GLYPHS)[number], seed: number) {
  const segs = g.strokes.flatMap((s) => s.slice(1).map((b, i) => [s[i][0], s[i][1], b[0], b[1]] as const))
  return meshSDF(
    (x, y, z) => {
      let d = 1e9
      let cap = 1e9
      for (const [ax, ay, bx, by] of segs) {
        d = smin(d, sdCapsule(x, y, z * 0.92, ax, ay, bx, by, R), 0.05)
        // A second, slightly raised skin becomes the fresh snow sitting on top.
        cap = Math.min(cap, sdCapsule(x, y - 0.055, z * 0.88, ax, ay, bx, by, R * 0.93))
      }
      const lumps = (noise2(x * 5 + seed * 7, y * 5 + z * 4) - 0.5) * 0.022 + (noise2(x * 13 + z * 9, y * 13 + seed) - 0.5) * 0.007
      return smin(d, cap, 0.03) + lumps
    },
    [-R - 0.08, -R - 0.08, -R - 0.09],
    [g.w + R + 0.08, 1 + R + 0.14, R + 0.09],
    quality.tier === 'low' ? 0.036 : 0.028,
  )
}

const GAP = 0.38
const JITTER = [
  { r: 0.05, y: 0 }, { r: -0.035, y: 0.03 }, { r: 0.02, y: -0.02 }, { r: 0.03, y: 0.02 },
  { r: -0.05, y: 0 }, { r: 0.04, y: 0.03 }, { r: -0.06, y: -0.01 },
]

/** SNOWDAY, rolled out of snow and standing in the valley. Poke a letter. */
export function TitleLetters() {
  const view = useStore((s) => s.view)
  const aspect = useThree((s) => s.size.width / s.size.height)
  const stacked = aspect < UPRIGHT
  const root = useRef<Group>(null!)
  const letters = useRef<(Group | null)[]>([])
  const motion = useRef(GLYPHS.map(() => ({ s: 1, sv: 0, r: 0, rv: 0, hover: 0 })))
  const [shown, setShown] = useState(true)
  const geos = useMemo(() => GLYPHS.map(letterGeometry), [])

  useEffect(() => {
    // Once we have flown through, the letters are behind us: stop drawing them.
    if (view === 'landing') return setShown(true)
    const id = setTimeout(() => setShown(false), 2600)
    return () => clearTimeout(id)
  }, [view])

  const layout = useMemo(() => {
    const H = stacked ? 3.1 : 3.15
    const rows = stacked ? [[0, 1, 2, 3], [4, 5, 6]] : [[0, 1, 2, 3, 4, 5, 6]]
    const out: { x: number; y: number; z: number }[] = []
    rows.forEach((row, ri) => {
      const total = row.reduce((w, i) => w + GLYPHS[i].w, 0) + GAP * (row.length - 1)
      let x = -total / 2
      row.forEach((i) => {
        const base = (rows.length - 1 - ri) * 1.36
        out[i] = { x: (x + GLYPHS[i].w / 2) * H, y: (base + JITTER[i].y) * H, z: Math.sin(i * 2.1) * 0.35 }
        x += GLYPHS[i].w + GAP
      })
    })
    return { H, pos: out }
  }, [stacked])

  const [X, Z] = PLACES.letters
  const ground = useMemo(() => groundHeight(X, Z) + 0.35, [X, Z])
  oCentre.x = X + layout.pos[2].x
  oCentre.y = ground + layout.pos[2].y + layout.H * 0.5
  oCentre.z = Z + layout.pos[2].z

  useFrame((_, rawDt) => {
    if (!shown) return
    const dt = Math.min(rawDt, 0.033)
    motion.current.forEach((m, i) => {
      ;[m.s, m.sv] = spring(m.s, m.sv, 1 + m.hover * 0.045, 190, 9, dt)
      ;[m.r, m.rv] = spring(m.r, m.rv, 0, 130, 6, dt)
      const g = letters.current[i]
      if (!g) return
      g.scale.set(layout.H * (2 - m.s), layout.H * m.s, layout.H * (2 - m.s))
      g.rotation.z = JITTER[i].r + m.r
      g.position.y = damp(g.position.y, layout.pos[i].y, 12, dt)
    })
  })

  const shed = (i: number, n: number, speed: number) => {
    const p = layout.pos[i]
    burst({ x: X + p.x, y: ground + p.y + layout.H * 1.05, z: Z + p.z + 0.3, n, speed, spread: layout.H * 0.35, size: 0.16 })
  }

  return (
    <group ref={root} position={[X, ground, Z]} visible={shown}>
      {GLYPHS.map((g, i) => (
        <group
          key={g.char + i}
          ref={(el) => { letters.current[i] = el }}
          position={[layout.pos[i].x, layout.pos[i].y, layout.pos[i].z]}
          scale={layout.H}
          onPointerOver={(e) => {
            if (view !== 'landing') return
            e.stopPropagation()
            motion.current[i].hover = 1
            motion.current[i].rv += (Math.random() - 0.5) * 0.9
            hoverCursor(true)
            shed(i, 9, 0.7)
          }}
          onPointerOut={() => {
            motion.current[i].hover = 0
            hoverCursor(false)
          }}
          onPointerDown={(e) => {
            if (view !== 'landing') return
            e.stopPropagation()
            motion.current[i].sv = -3.4
            motion.current[i].rv += (Math.random() - 0.5) * 3
            shed(i, 46, 2.6)
            audio.impact(0.7)
          }}
        >
          <mesh geometry={geos[i]} material={M.packed} position={[-g.w / 2, 0, 0]} castShadow receiveShadow />
        </group>
      ))}
    </group>
  )
}
