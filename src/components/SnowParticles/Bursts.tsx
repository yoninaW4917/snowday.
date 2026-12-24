import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, PerspectiveCamera, ShaderMaterial } from 'three'
import { isCalm } from '@/state/store'
import { env, U } from '../WinterEnvironment/env'

const MAX = 900
const pos = new Float32Array(MAX * 3)
const vel = new Float32Array(MAX * 3)
const look = new Float32Array(MAX * 2) // size, alpha
const life = new Float32Array(MAX)
const span = new Float32Array(MAX)
const scale = new Float32Array(MAX)
const floor = new Float32Array(MAX)
let head = 0
let active = 0

export interface BurstOptions {
  x: number
  y: number
  z: number
  n: number
  speed: number
  /** radius of the emitting blob */
  spread?: number
  size?: number
  /** bias direction, e.g. a surface normal */
  dir?: [number, number, number]
  ground?: number
}

/** Throw a puff of loose snow into the shared pool. */
export function burst(o: BurstOptions) {
  const n = Math.round(o.n * (isCalm() ? 0.4 : 1))
  const [dx, dy, dz] = o.dir ?? [0, 0.55, 0]
  for (let i = 0; i < n; i++) {
    const k = head
    head = (head + 1) % MAX
    const th = Math.random() * Math.PI * 2
    const u = Math.random() * 2 - 1
    const r = Math.sqrt(1 - u * u)
    const nx = r * Math.cos(th)
    const nz = r * Math.sin(th)
    const s = (o.spread ?? 0.1) * Math.random()
    pos.set([o.x + nx * s, o.y + u * s, o.z + nz * s], k * 3)
    const v = o.speed * (0.25 + Math.random() * 0.85)
    vel.set([(nx * 0.75 + dx) * v, (u * 0.75 + dy) * v, (nz * 0.75 + dz) * v], k * 3)
    span[k] = life[k] = 0.55 + Math.random() * 0.9
    scale[k] = (o.size ?? 0.14) * (0.35 + Math.pow(Math.random(), 2) * 1.5)
    floor[k] = o.ground ?? -50
  }
  active = Math.max(active, 1)
}

export function Bursts() {
  const { geometry, material } = useMemo(() => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage))
    geometry.setAttribute('look', new BufferAttribute(look, 2).setUsage(DynamicDrawUsage))
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uScale: { value: 800 }, uRim: U.uRim, uNight: U.uNight, uSunColor: U.uSunColor },
      vertexShader: /* glsl */ `attribute vec2 look; uniform float uScale; varying float vA;
        void main(){ vec4 mv = viewMatrix * vec4(position, 1.); vA = look.y; gl_PointSize = look.y <= 0. ? 0. : min(look.x * uScale / -mv.z, 90.); gl_Position = look.y <= 0. ? vec4(2.,2.,2.,1.) : projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform vec3 uRim, uSunColor; uniform float uNight; varying float vA;
        void main(){ vec2 q = gl_PointCoord * 2. - 1.; float d = length(q);
          float light = clamp(.62 - q.y * .4 - q.x * .15, 0., 1.);
          vec3 c = mix(uRim * .85, vec3(1.), light * (1. - uNight * .35));
          gl_FragColor = vec4(c, vA * smoothstep(1., .35, d)); 
          #include <colorspace_fragment>
        }`,
    })
    return { geometry, material }
  }, [])

  useFrame(({ camera, size, viewport }, rawDt) => {
    if (!active) return
    const dt = Math.min(rawDt, 0.04)
    active = 0
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) { look[i * 2 + 1] = 0; continue }
      active++
      life[i] -= dt
      const j = i * 3
      const drag = Math.exp(-2.1 * dt)
      vel[j] = vel[j] * drag + env.wind.x * 5 * dt
      vel[j + 1] = vel[j + 1] * drag - 6.2 * dt
      vel[j + 2] = vel[j + 2] * drag + env.wind.y * 5 * dt
      pos[j] += vel[j] * dt
      pos[j + 1] = Math.max(floor[i], pos[j + 1] + vel[j + 1] * dt)
      pos[j + 2] += vel[j + 2] * dt
      const t = life[i] / span[i]
      look[i * 2] = scale[i] * (1.25 - t * 0.4)
      look[i * 2 + 1] = Math.max(0, Math.min(1, t * 1.8)) * 0.92
    }
    geometry.attributes.position.needsUpdate = true
    geometry.attributes.look.needsUpdate = true
    material.uniforms.uScale.value = (size.height * viewport.dpr) / (2 * Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360))
  })

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={9} />
}
