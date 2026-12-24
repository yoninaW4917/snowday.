import { useMemo } from 'react'
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Matrix4, Quaternion, ShaderMaterial, TubeGeometry, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { quality } from '@/utilities/device'
import { rng } from '@/utilities/math'
import { U } from './env'
import { box, buildHouse, cyl, HOUSES, merge, paint } from './geometry'
import { M } from './materials'
import { groundHeight } from './terrain'

type Placement = [spec: number, x: number, z: number, rot: number, scale: number]

export const VILLAGE: Placement[] = [
  [3, -7.6, -27, 0.22, 1.5],
  [0, -13.8, -21, 0.5, 1.35],
  [1, 6.6, -23.5, -0.22, 1.4],
  [2, 12.8, -24, -0.4, 1.3],
  [1, -20, -27, 0.55, 1.35],
  [0, 0.4, -34, 0.05, 1.35],
  [2, -14, -35, 0.3, 1.35],
  [0, 18.8, -31, -0.5, 1.4],
  [1, 9.6, -36, -0.2, 1.4],
]
/** Closer cottages that frame the title and the clearing. */
export const NEAR_HOUSES: Placement[] = [
  [0, -21.5, 9.5, 0.95, 1.5],
  [2, 23.4, 9, -0.85, 1.5],
]

const LAMPS: [number, number][] = [[-13, -2.5], [-9.6, -8.4], [-3.4, -10.6], [3.2, -10.8]]
const LAMP_H = 3.4

/** Light sprites: position, colour, size, flicker phase. */
export interface GlowPoint { p: Vector3; c: string; s: number; f?: number }

export const glowMaterial = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  uniforms: { uTime: U.uTime, uGlow: U.uGlow, uFogDensity: U.uFogDensity, uScale: { value: 800 } },
  vertexShader: /* glsl */ `
    attribute vec3 color; attribute float size; attribute float phase;
    uniform float uTime, uGlow, uFogDensity, uScale; varying vec3 vC;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.);
      float s = length(modelMatrix[0].xyz);
      float fl = .86 + .14 * sin(uTime * (1.2 + phase) + phase * 40.) * sin(uTime * 3.1 + phase * 11.);
      float fog = exp(-uFogDensity * uFogDensity * mv.z * mv.z);
      vC = color * fl * uGlow * mix(.25, 1., fog);
      gl_PointSize = min(size * s * uScale / -mv.z, 260.);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vC;
    void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 2.6) * .42 + smoothstep(.16, .04, d) * .5; gl_FragColor = vec4(vC * a, a); }`,
})

export function glowGeometry(points: GlowPoint[]) {
  const g = new BufferGeometry()
  const pos = new Float32Array(points.length * 3)
  const col = new Float32Array(points.length * 3)
  const size = new Float32Array(points.length)
  const phase = new Float32Array(points.length)
  const c = new Color()
  points.forEach((q, i) => {
    q.p.toArray(pos, i * 3)
    c.set(q.c).toArray(col, i * 3)
    size[i] = q.s
    phase[i] = q.f ?? (i * 0.618) % 1
  })
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('color', new BufferAttribute(col, 3))
  g.setAttribute('size', new BufferAttribute(size, 1))
  g.setAttribute('phase', new BufferAttribute(phase, 1))
  return g
}

/** Lit window panes: warm at night, pale reflections by day. */
export const windowMaterial = new ShaderMaterial({
  uniforms: { uTime: U.uTime, uGlow: U.uGlow, uFogColor: U.uFogColor, uFogDensity: U.uFogDensity, uRim: U.uRim },
  vertexShader: /* glsl */ `varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */ `
    uniform float uTime, uGlow, uFogDensity; uniform vec3 uFogColor, uRim; varying vec3 vW; varying float vD;
    void main(){
      float id = floor(vW.x * .8) * 1.7 + floor(vW.z * .8) * 2.3;
      float fl = .9 + .1 * sin(uTime * 2.3 + id * 5.) * sin(uTime * .9 + id);
      vec3 warm = vec3(1., .66, .27) * (1.02 + .3 * fract(id * .37)) * fl;
      vec3 col = mix(uRim * .55, warm, clamp(uGlow * 1.15, 0., 1.));
      col = mix(uFogColor, col, exp(-uFogDensity * uFogDensity * vD * vD));
      gl_FragColor = vec4(col, 1.);
      #include <colorspace_fragment>
    }`,
})

/** Chimney smoke: a handful of soft puffs that lean with the wind. */
const smokeMaterial = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: U.uTime, uWind: U.uWind, uScale: glowMaterial.uniforms.uScale, uColor: U.uFogColor, uNight: U.uNight },
  vertexShader: /* glsl */ `
    attribute float seed; uniform float uTime, uScale; uniform vec2 uWind; varying float vA;
    void main(){
      float t = fract(uTime * .09 + seed);
      vec3 p = position;
      p.y += t * 4.2 * (1. - length(uWind) * .45);
      p.xz += uWind * t * t * 9. + vec2(sin(seed * 40. + t * 5.), cos(seed * 31. + t * 4.)) * .28 * t;
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      vA = smoothstep(0., .12, t) * (1. - t) * .4;
      gl_PointSize = (.5 + t * 2.3) * uScale / -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uNight; varying float vA;
    void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(uColor, vec3(.9,.92,1.), .45 * (1. - uNight)), vA * smoothstep(1., .0, d)); 
      #include <colorspace_fragment>
    }`,
})

export function Village() {
  const parts = useMemo(() => {
    const step = quality.tier === 'low' ? 0.2 : 0.15
    const kit = HOUSES.map((h) => buildHouse(h, step))
    const solid: BufferGeometry[] = []
    const snow: BufferGeometry[] = []
    const glow: BufferGeometry[] = []
    const lights: GlowPoint[] = []
    const chimneys: Vector3[] = []
    const m = new Matrix4()
    const q = new Quaternion()
    const up = new Vector3(0, 1, 0)

    for (const [spec, x, z, rot, s] of [...VILLAGE, ...NEAR_HOUSES]) {
      m.compose(new Vector3(x, groundHeight(x, z) - 0.12, z), q.setFromAxisAngle(up, rot), new Vector3(s, s, s))
      const k = kit[spec]
      solid.push(k.solid.clone().applyMatrix4(m))
      snow.push(k.snow.clone().applyMatrix4(m))
      glow.push(k.glow.clone().applyMatrix4(m))
      if (k.smoke) chimneys.push(k.smoke.clone().applyMatrix4(m))
      const h = HOUSES[spec]
      const wy = Math.min(h.h * 0.55, 1.15)
      for (const wx of [-0.31, 0.31]) lights.push({ p: new Vector3(h.w * wx, wy, h.d / 2 + 0.3).applyMatrix4(m), c: '#ff9a45', s: 2.6 })
      lights.push({ p: new Vector3(0, h.h + h.roof * 0.32, h.d / 2 + 0.3).applyMatrix4(m), c: '#ff9a45', s: 1.7 })
    }

    // Lamp posts with strings of bulbs along the back of the clearing.
    const heads = LAMPS.map(([x, z]) => new Vector3(x, groundHeight(x, z) + LAMP_H, z))
    LAMPS.forEach(([x, z], i) => {
      const y = groundHeight(x, z)
      solid.push(
        cyl(0.05, 0.08, LAMP_H, x, y + LAMP_H / 2, z, '#2c3c68', 8),
        cyl(0.16, 0.22, 0.3, x, y + 0.12, z, '#2c3c68', 8),
        box(0.42, 0.06, 0.42, x, y + LAMP_H, z, '#2c3c68'),
        box(0.46, 0.09, 0.46, x, y + LAMP_H + 0.52, z, '#2c3c68'),
      )
      glow.push(box(0.28, 0.44, 0.28, x, y + LAMP_H + 0.25, z, '#ffffff'))
      lights.push({ p: heads[i].clone().add(new Vector3(0, 0.25, 0.2)), c: '#ffa352', s: 4.4 })
    })
    const bulbs = ['#ffb765', '#a9c8ff', '#cdb4ff', '#ffb765', '#dff0ff']
    for (let i = 0; i < heads.length - 1; i++) {
      const a = heads[i]
      const b = heads[i + 1]
      const pts = Array.from({ length: 13 }, (_, k) => {
        const t = k / 12
        return a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t + 0.4 - Math.sin(Math.PI * t) * 0.9)
      })
      solid.push(paint(new TubeGeometry(new CatmullRomCurve3(pts), 24, 0.014, 4), '#2c3c68'))
      pts.slice(1, -1).forEach((p, k) => {
        lights.push({ p: p.clone().setY(p.y - 0.09), c: bulbs[k % bulbs.length], s: 0.95 })
      })
    }

    const rand = rng(5)
    const smoke = new BufferGeometry()
    const n = 9
    const pos = new Float32Array(chimneys.length * n * 3)
    const seed = new Float32Array(chimneys.length * n)
    chimneys.forEach((c, i) => {
      for (let j = 0; j < n; j++) {
        c.toArray(pos, (i * n + j) * 3)
        seed[i * n + j] = j / n + rand() * 0.06
      }
    })
    smoke.setAttribute('position', new BufferAttribute(pos, 3))
    smoke.setAttribute('seed', new BufferAttribute(seed, 1))

    return { solid: merge(solid), snow: mergeGeometries(snow, false)!, glow: merge(glow), lights: glowGeometry(lights), smoke }
  }, [])

  return (
    <group>
      <mesh geometry={parts.solid} material={M.painted} castShadow receiveShadow />
      <mesh geometry={parts.snow} material={M.snow} castShadow receiveShadow />
      <mesh geometry={parts.glow} material={windowMaterial} />
      <points geometry={parts.lights} material={glowMaterial} renderOrder={5} />
      <points geometry={parts.smoke} material={smokeMaterial} renderOrder={4} frustumCulled={false} />
    </group>
  )
}
