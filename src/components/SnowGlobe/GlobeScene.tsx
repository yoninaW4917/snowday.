import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, DynamicDrawUsage, Group, LatheGeometry, Matrix4, Mesh, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Quaternion, ShaderMaterial, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { isCalm, useStore } from '@/state/store'
import { audio } from '@/utilities/audio'
import { quality } from '@/utilities/device'
import { clamp, damp, noise2, spring, TAU } from '@/utilities/math'
import { meshSDF, smin } from '@/utilities/sdf'
import { setCursor } from '../SnowParticles/cursorState'
import { env, U } from '../WinterEnvironment/env'
import { box, buildConifer, buildHouse, cyl, HOUSES, merge, paint } from '../WinterEnvironment/geometry'
import { M, plain } from '../WinterEnvironment/materials'
import { onStage } from '../WinterEnvironment/stage'
import { groundHeight, PLACES } from '../WinterEnvironment/terrain'
import { glowGeometry, glowMaterial, windowMaterial, type GlowPoint } from '../WinterEnvironment/Village'
import { useGlobe } from './globeState'
import { GLASS, GlobeSnow, moundHeight } from './snowSim'

const [GX, GZ] = PLACES.globe
const GY = groundHeight(GX, GZ)
const R = 0.94
const CENTRE = 1.98
const TRACK = 0.66

const HOMES: [spec: number, x: number, z: number, rot: number, s: number][] = [
  [3, -0.13, -0.3, 0.12, 0.092],
  [0, -0.47, 0.02, 0.7, 0.078],
  [1, 0.27, -0.26, -0.4, 0.08],
  [2, 0.45, 0.06, -0.95, 0.07],
  [1, -0.42, -0.38, 0.5, 0.066],
]
const TREES: [number, number, number][] = [
  [-0.62, -0.32, 0.34], [-0.26, -0.58, 0.4], [0.1, -0.62, 0.36], [0.48, -0.46, 0.38], [0.66, -0.2, 0.28], [-0.72, -0.05, 0.24], [0.05, -0.12, 0.2], [-0.24, 0.2, 0.17], [0.28, 0.16, 0.16],
]
const LAMPS: [number, number][] = [[-0.12, 0.12], [0.2, 0.02], [-0.3, 0.42], [0.36, 0.38]]

function village() {
  const solid: BufferGeometry[] = []
  const snow: BufferGeometry[] = []
  const glow: BufferGeometry[] = []
  const lights: GlowPoint[] = []
  const m = new Matrix4()
  const q = new Quaternion()
  const up = new Vector3(0, 1, 0)
  for (const [spec, x, z, rot, s] of HOMES) {
    m.compose(new Vector3(x, moundHeight(x, z) - 0.012, z), q.setFromAxisAngle(up, rot), new Vector3(s, s, s))
    const k = buildHouse(HOUSES[spec], 0.24)
    solid.push(k.solid.applyMatrix4(m))
    snow.push(k.snow.applyMatrix4(m))
    glow.push(k.glow.applyMatrix4(m))
    const h = HOUSES[spec]
    lights.push({ p: new Vector3(0, 1.2, h.d / 2 + 0.4).applyMatrix4(m), c: '#ff9a45', s: 0.3 })
  }
  TREES.forEach(([x, z, s], i) => {
    const t = buildConifer(i + 3, 5, 14)
    t.scale(s * 0.95, s, s * 0.95)
    t.translate(x, moundHeight(x, z) - 0.01, z)
    solid.push(t)
  })
  LAMPS.forEach(([x, z]) => {
    const y = moundHeight(x, z)
    solid.push(cyl(0.005, 0.007, 0.17, x, y + 0.085, z, '#2c3c68', 6))
    glow.push(box(0.022, 0.03, 0.022, x, y + 0.18, z, '#ffffff'))
    lights.push({ p: new Vector3(x, y + 0.185, z + 0.02), c: '#ffb765', s: 0.24 })
  })
  // Railway: sleepers and a pair of rails hugging the glass
  const railY = (a: number) => moundHeight(Math.cos(a) * TRACK, Math.sin(a) * TRACK) + 0.012
  for (const off of [-0.022, 0.022]) {
    const pts = Array.from({ length: 48 }, (_, i) => {
      const a = (i / 48) * TAU
      return new Vector3(Math.cos(a) * (TRACK + off), railY(a) + 0.006, Math.sin(a) * (TRACK + off))
    })
    solid.push(paint(new TubeGeometry(new CatmullRomCurve3(pts, true), 90, 0.0045, 4, true), '#53659a'))
  }
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * TAU
    const g = box(0.075, 0.007, 0.016, 0, 0, 0, '#7f6b86')
    g.rotateY(-a)
    g.translate(Math.cos(a) * TRACK, railY(a), Math.sin(a) * TRACK)
    solid.push(g)
  }

  const ground = new CircleGeometry(1, 72, 0, TAU)
  // Rebuild as a polar grid so the mound has vertices to rise with.
  const pos: number[] = []
  const idx: number[] = []
  const rings = 26
  const seg = 72
  for (let j = 0; j <= rings; j++)
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU
      const r = (j / rings) * 0.925
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      pos.push(x, moundHeight(x, z), z)
      if (j < rings && i < seg) {
        const k = j * (seg + 1) + i
        idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1)
      }
    }
  ground.dispose()
  const mound = new BufferGeometry()
  mound.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  mound.setIndex(idx)
  mound.computeVertexNormals()

  return { solid: merge(solid), snow: mergeGeometries(snow, false)!, glow: merge(glow), lights: glowGeometry(lights), mound, railY }
}

function train() {
  const engine = merge([
    paint(cyl(0.026, 0.026, 0.09, 0, 0, 0, '#c9566d', 12).rotateX(Math.PI / 2).translate(0, 0.05, 0.02), '#c9566d'),
    box(0.056, 0.06, 0.045, 0, 0.062, -0.04, '#a9405a'), box(0.066, 0.01, 0.056, 0, 0.096, -0.04, '#f4f7ff'),
    cyl(0.012, 0.008, 0.036, 0, 0.09, 0.045, '#2b3a68', 8), box(0.056, 0.014, 0.13, 0, 0.022, 0, '#2b3a68'),
  ])
  const car = (c: string) => merge([box(0.054, 0.05, 0.095, 0, 0.052, 0, c), box(0.062, 0.012, 0.104, 0, 0.082, 0, '#f4f7ff'), box(0.05, 0.012, 0.1, 0, 0.022, 0, '#2b3a68')])
  const panes = merge([-0.028, 0, 0.028].flatMap((z) => [box(0.057, 0.018, 0.016, 0, 0.057, z, '#fff')]))
  return { engine, cars: [car('#5f86d6'), car('#a892dd')], panes }
}

const glassMaterial = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uRim: U.uRim, uSunColor: U.uSunColor, uSunDir: U.uSunDir, uNight: U.uNight },
  vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uRim, uSunColor, uSunDir; uniform float uNight; varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main(){
      vec3 n = normalize(vN), v = normalize(vV);
      float f = pow(1. - max(dot(n, v), 0.), 2.6);
      vec3 r = reflect(-v, n);
      // Sky above, snowfield below, bent around the rim
      vec3 envc = mix(uRim * .9 + .1, vec3(1.) * (1. - uNight * .7), smoothstep(.1, -.5, r.y) * .6);
      float key = pow(max(dot(r, normalize(uSunDir + vec3(0., .25, .5))), 0.), 160.) * 1.5;
      // A curved window-shaped highlight, the way glass is always painted
      vec3 side = normalize(cross(vec3(0.,1.,0.), v)); vec3 upv = cross(v, side);
      vec2 s = vec2(dot(n, side), dot(n, upv));
      float arc = smoothstep(.055, .0, abs(length(s) - .80)) * smoothstep(.5, .95, dot(normalize(s), normalize(vec2(-.75, .65))));
      float low = smoothstep(.03, .0, abs(length(s) - .87)) * smoothstep(.75, 1., dot(normalize(s), normalize(vec2(.7, -.7)))) * .5;
      float gleam = arc * .75 + low + key;
      float a = clamp(f * .72 + gleam * .8 + .03, 0., .94);
      vec3 col = mix(envc, vec3(1.) , clamp(gleam, 0., 1.));
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`,
})

function brassPlate() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  const draw = () => {
    const x = c.getContext('2d')!
    x.fillStyle = '#e2c48f'
    x.fillRect(0, 0, 512, 128)
    x.strokeStyle = '#a27f4a'
    x.lineWidth = 5
    x.strokeRect(12, 12, 488, 104)
    x.fillStyle = '#54401f'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.font = 'italic 600 62px "Ibarra Real Nova", serif'
    x.fillText('A little winter', 256, 66)
    tex.needsUpdate = true
  }
  draw()
  void document.fonts.load('italic 600 62px "Ibarra Real Nova"').then(draw)
  return tex
}

export function GlobeScene() {
  const { camera } = useThree()
  const active = useStore((s) => s.view === 'globe')
  const parts = useMemo(village, [])
  const loco = useMemo(train, [])
  const sim = useMemo(() => new GlobeSnow(quality.tier === 'low' ? 700 : 1500), [])

  const statics = useMemo(() => {
    const stump = meshSDF(
      (x, y, z) => {
        const a = Math.atan2(z, x)
        const r = Math.hypot(x, z)
        const root = 0.62 + Math.max(0, 0.34 - y) * (0.34 + 0.22 * Math.sin(a * 5)) + Math.sin(a * 13) * 0.012
        return Math.max(r - root, y - 0.76, -y - 0.2) * 0.8
      },
      [-1.3, -0.25, -1.3], [1.3, 0.9, 1.3], 0.075,
    )
    const snow = meshSDF(
      (x, y, z) => {
        const r = Math.hypot(x, z)
        const a = Math.atan2(z, x)
        const cap = Math.hypot(Math.max(r - 0.56 - Math.sin(a * 4) * 0.03, 0), y - 0.79) - 0.09
        const drift = y + 0.04 - 0.3 * Math.exp(-((r - 0.86) ** 2) / 0.05) * (0.6 + 0.4 * Math.sin(a * 3 + 1))
        return smin(cap, r < 1.5 ? drift : 1, 0.05) + (noise2(x * 4, z * 4) - 0.5) * 0.03
      },
      [-1.45, -0.25, -1.45], [1.45, 1, 1.45], 0.07,
    )
    const prof = (pts: [number, number][]) => new LatheGeometry(pts.map((p) => new Vector2(...p)), 64)
    const base = merge([
      paint(prof([[0.0, -1.16], [0.74, -1.16], [0.79, -1.13], [0.79, -1.07], [0.75, -1.04]]), '#dfe8fa'),
      paint(prof([[0.75, -1.04], [0.73, -0.98], [0.7, -0.8], [0.66, -0.7], [0.62, -0.66]]), '#2c4684'),
      paint(prof([[0.62, -0.67], [0.67, -0.65], [0.68, -0.61], [0.64, -0.575], [0.4, -0.6]]), '#dfe8fa'),
    ])
    // Below the snow line the globe is filled: a bowl following the glass.
    const bowl = prof(Array.from({ length: 14 }, (_, i) => {
      const a = -Math.PI / 2 + 0.2 + (i / 13) * (Math.PI / 2 - 0.2 - 0.415)
      return [Math.cos(a) * 0.985, Math.sin(a) * 0.985] as [number, number]
    }))
    const plate = new PlaneGeometry(0.62, 0.155, 12, 1)
    const p = plate.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sqrt(0.735 ** 2 - p.getX(i) ** 2) - p.getY(i) * 0.17)
    plate.computeVertexNormals()
    plate.translate(0, -0.9, 0)
    return { stump, snow, base, bowl, plate, glass: new SphereGeometry(GLASS, 64, 48) }
  }, [])
  const mats = useMemo(() => ({ bark: plain('#7d6a86'), plate: new MeshLambertMaterial({ map: brassPlate() }) }), [])

  const flakes = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(sim.pos, 3).setUsage(DynamicDrawUsage))
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uScale: { value: 800 }, uNight: U.uNight },
      vertexShader: /* glsl */ `uniform float uScale; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); float k = fract(position.x * 91. + float(gl_VertexID) * .618); float px = (.011 + k * .013) * uScale / -mv.z; vA = clamp(px / 1.6, .25, 1.); gl_PointSize = max(px, 1.6); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform float uNight; varying float vA; void main(){ float d = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(mix(vec3(1.), vec3(.86,.92,1.), uNight), smoothstep(1., .4, d) * vA * .95); 
        #include <colorspace_fragment>
      }`,
    })
    return { g, mat }
  }, [sim])

  const rig = useRef<Group>(null!)
  const spin = useRef<Group>(null!)
  const cars = useRef<(Group | null)[]>([])
  const light = useRef<PointLight>(null!)
  const beam = useRef<Mesh>(null!)
  const s = useRef({ x: 0, y: 0, vx: 0, vy: 0, gx: 0, gy: 0, yaw: 0.2, yawV: 0, tilt: 0, tiltGoal: 0, shake: 0, train: 0, report: 0 })
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const homing = useRef(false)

  useEffect(() => {
    if (!active) return
    let { shakes, turn, settle } = useGlobe.getState()
    const st = s.current
    const off = useGlobe.subscribe((g) => {
      if (g.shakes !== shakes) {
        shakes = g.shakes
        st.shake = 0.9
        if (isCalm()) sim.energy = 1
        audio.shake(1.2)
        useStore.getState().count('shakes')
      }
      if (g.settle !== settle) {
        settle = g.settle
        sim.energy = 0
        Object.assign(st, { shake: 0, yaw: st.yaw % TAU, yawV: 0 })
        homing.current = true
      }
      if (g.turn !== turn) {
        st.yawV += (g.turn - turn) * 2.4
        turn = g.turn
      }
    })
    const down = (e: PointerEvent) => {
      if (!onStage(e) || e.button !== 0 || drag.current) return
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      setCursor('grabbing')
    }
    const move = (e: PointerEvent) => {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      const dx = e.clientX - d.x
      const dy = e.clientY - d.y
      d.x = e.clientX
      d.y = e.clientY
      const k = 5.2 / Math.min(innerWidth, innerHeight)
      st.yawV = clamp(st.yawV + dx * k * 1.5, -9, 9)
      st.gx = clamp(st.gx + dx * k * 0.34, -0.34, 0.34)
      st.gy = clamp(st.gy - dy * k * 0.34, -0.12, 0.34)
      st.tiltGoal = clamp(st.tiltGoal + dy * k * 0.12, -0.18, 0.3)
      if (Math.hypot(dx, dy) > 26) audio.shake(Math.hypot(dx, dy) / 60)
    }
    const up = (e: PointerEvent) => {
      if (drag.current?.id !== e.pointerId) return
      drag.current = null
      setCursor('grab')
    }
    const key = (e: KeyboardEvent) => {
      const onControl = (e.target as HTMLElement)?.closest?.('button, a, input')
      if (e.key === 'ArrowLeft') st.yawV -= 1.6
      else if (e.key === 'ArrowRight') st.yawV += 1.6
      else if (e.key === ' ' && !onControl) useGlobe.getState().set({ shakes: useGlobe.getState().shakes + 1 })
      else return
      e.preventDefault()
    }
    // Shake the phone, shake the globe (where the browser allows it without a prompt).
    let lastJolt = 0
    const motion = (e: DeviceMotionEvent) => {
      const a = e.acceleration
      if (!a || Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) < 13 || performance.now() - lastJolt < 700) return
      lastJolt = performance.now()
      useGlobe.getState().set({ shakes: useGlobe.getState().shakes + 1 })
    }
    addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    addEventListener('keydown', key)
    addEventListener('devicemotion', motion)
    setCursor('grab')
    return () => {
      off()
      removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      removeEventListener('keydown', key)
      removeEventListener('devicemotion', motion)
      drag.current = null
      setCursor('idle')
    }
  }, [active, sim])

  useFrame(({ size, viewport }, rawDt) => {
    const dt = Math.min(rawDt, 0.033)
    const st = s.current
    const g = useGlobe.getState()
    if (st.shake > 0 && !isCalm()) {
      st.shake -= dt
      const a = st.shake * 24
      st.gx = Math.sin(a) * 0.3
      st.gy = 0.14 + Math.cos(a * 1.4) * 0.12
      st.yawV += Math.sin(a * 0.9) * dt * 9
    } else if (!drag.current) {
      st.gx = damp(st.gx, 0, 7, dt)
      st.gy = damp(st.gy, 0, 7, dt)
      st.tiltGoal = damp(st.tiltGoal, 0, 1.6, dt)
    }
    const pvx = st.vx
    const pvy = st.vy
    ;[st.x, st.vx] = spring(st.x, st.vx, st.gx, 150, 13, dt)
    ;[st.y, st.vy] = spring(st.y, st.vy, st.gy, 150, 13, dt)
    st.yawV = damp(st.yawV, g.spinning && active && !drag.current && !isCalm() ? 0.14 : 0, drag.current ? 7 : 1.5, dt)
    st.yaw += st.yawV * dt
    if (homing.current) {
      // Reset: turn back to the front by the shorter way round.
      if (drag.current || st.shake > 0) homing.current = false
      const d = Math.atan2(Math.sin(0.2 - st.yaw), Math.cos(0.2 - st.yaw))
      st.yaw += d * (1 - Math.exp(-3 * dt))
      if (Math.abs(d) < 0.02) homing.current = false
    }
    st.tilt = damp(st.tilt, st.tiltGoal, 8, dt)

    rig.current.position.set(st.x, CENTRE + Math.max(st.y, 0), 0)
    rig.current.rotation.set(st.tilt, 0, clamp(-st.vx * 0.05, -0.3, 0.3))
    spin.current.rotation.y = st.yaw

    // World acceleration turned into the globe's rotating frame.
    const ax = (st.vx - pvx) / dt / R
    const ay = (st.vy - pvy) / dt / R
    const c = Math.cos(st.yaw)
    const n = Math.sin(st.yaw)
    const near = active || camera.position.distanceTo(rig.current.position) < 26
    if (near) {
      sim.step(dt, clamp(ax * c, -26, 26), clamp(ay, -26, 26), clamp(ax * n, -26, 26), st.yawV)
      flakes.g.attributes.position.needsUpdate = true
    }
    flakes.mat.uniforms.uScale.value = ((size.height * viewport.dpr) / (2 * Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360))) * R

    if (g.train) st.train += dt * 0.34
    cars.current.forEach((car, i) => {
      if (!car) return
      const a = st.train - i * 0.178
      car.position.set(Math.cos(a) * TRACK, parts.railY(a) + 0.006, Math.sin(a) * TRACK)
      car.rotation.y = -a
    })
    const a = st.train + 0.16
    light.current.position.set(Math.cos(a) * TRACK, parts.railY(a) + 0.09, Math.sin(a) * TRACK)
    light.current.intensity = (0.05 + env.pal.night * 0.22) * (active ? 1 : 0)
    beam.current.visible = g.train
    ;(beam.current.material as ShaderMaterial).uniforms.uI.value = 0.2 + env.pal.glow * 0.45

    st.report += dt
    if (active && st.report > 0.4) {
      st.report = 0
      if (Math.abs(sim.energy - g.flurry) > 0.05) g.set({ flurry: sim.energy })
    }
  })

  const beamMat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2,
        uniforms: { uI: { value: 0.5 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: 'uniform float uI; varying vec2 vUv; void main(){ gl_FragColor = vec4(vec3(1.,.82,.5) * pow(vUv.y, 1.8) * uI, 1.); }',
      }),
    [],
  )

  return (
    <group position={[GX, GY, GZ]}>
      <mesh geometry={statics.stump} material={mats.bark} castShadow receiveShadow />
      <mesh geometry={statics.snow} material={M.snow} castShadow receiveShadow />
      <group ref={rig} position={[0, CENTRE, 0]} scale={R}>
        <mesh geometry={statics.base} material={M.plain} castShadow receiveShadow />
        <mesh geometry={statics.plate} material={mats.plate} />
        <group ref={spin}>
          <mesh geometry={statics.bowl} material={M.packed} />
          <mesh geometry={parts.mound} material={M.packed} receiveShadow />
          <mesh geometry={parts.solid} material={M.painted} castShadow receiveShadow />
          <mesh geometry={parts.snow} material={M.packed} castShadow />
          <mesh geometry={parts.glow} material={windowMaterial} />
          <points geometry={parts.lights} material={glowMaterial} renderOrder={5} />
          {[loco.engine, ...loco.cars].map((geo, i) => (
            <group key={i} ref={(el) => { cars.current[i] = el }}>
              <group>
                <mesh geometry={geo} material={M.plain} castShadow />
                {i > 0 && <mesh geometry={loco.panes} material={windowMaterial} />}
                {i === 0 && (
                  <mesh ref={beam} material={beamMat} position={[0, 0.03, 0.18]} rotation={[-Math.PI / 2 + 0.05, 0, 0]} renderOrder={6}>
                    <cylinderGeometry args={[0.012, 0.075, 0.24, 14, 1, true]} />
                  </mesh>
                )}
              </group>
            </group>
          ))}
          <pointLight ref={light} color="#ffc27a" distance={0.9} decay={1.4} />
          <points geometry={flakes.g} material={flakes.mat} renderOrder={7} frustumCulled={false} />
        </group>
        <mesh geometry={statics.glass} material={glassMaterial} renderOrder={8} />
      </group>
    </group>
  )
}
