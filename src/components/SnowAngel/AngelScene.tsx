import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CapsuleGeometry, Group, PlaneGeometry, Plane, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry } from 'three'
import { useStore } from '@/state/store'
import { audio } from '@/utilities/audio'
import { quality } from '@/utilities/device'
import { clamp, damp, noise2 } from '@/utilities/math'
import { burst } from '../SnowParticles/Bursts'
import { setCursor } from '../SnowParticles/cursorState'
import { env } from '../WinterEnvironment/env'
import { merge, paint } from '../WinterEnvironment/geometry'
import { M, snowyMaterial } from '../WinterEnvironment/materials'
import { onPlane, onStage } from '../WinterEnvironment/stage'
import { groundHeight, PLACES } from '../WinterEnvironment/terrain'
import { useAngel } from './angelState'
import { dig, digLine, fillIn, maskTexture, PATCH, settle } from './snowMask'

const [AX, AZ] = PLACES.angel
const AY = groundHeight(AX, AZ)
const LIFT = 0.17

// Figure proportions, metres, head toward -z.
const SHOULDER = { x: 0.25, z: -0.4 }
const HIP = { x: 0.14, z: 0.36 }
const ARM = 0.98
const LEG = 1.16
const ARM_RANGE = [0.36, 2.55] as const
const LEG_RANGE = [0.05, 0.72] as const

const cap = (r: number, len: number, color: string) => {
  const g = new CapsuleGeometry(r, len, 6, 14)
  g.rotateX(Math.PI / 2)
  return paint(g, color)
}
const orb = (r: number, x: number, y: number, z: number, color: string, sx = 1, sy = 1, sz = 1) =>
  paint(new SphereGeometry(r, 18, 14).scale(sx, sy, sz).translate(x, y, z), color)

const COAT = '#6a8fdc'
const COAT_DARK = '#4f73c4'

function figure() {
  const torso: BufferGeometry[] = [
    paint(new SphereGeometry(0.36, 24, 18).scale(1, 0.72, 1.42).translate(0, 0.02, 0), COAT),
    paint(new TorusGeometry(0.33, 0.055, 8, 28).scale(1, 1, 0.8).translate(0, 0.02, 0.36), COAT_DARK),
    ...[-0.2, 0.02, 0.24].map((z) => orb(0.042, 0, 0.27 - Math.abs(z) * 0.12, z, '#f0d3a0')),
    // Scarf
    paint(new TorusGeometry(0.21, 0.09, 9, 26).rotateX(0.1).scale(1.1, 1, 1).translate(0, 0.07, -0.5), '#c9566d'),
    // Head, cheeks, sleeping lashes, small smile
    orb(0.27, 0, 0.1, -0.8, '#f4d2c0', 1, 0.95, 1),
    orb(0.055, -0.15, 0.3, -0.72, '#eda79d', 1.2, 0.5, 1), orb(0.055, 0.15, 0.3, -0.72, '#eda79d', 1.2, 0.5, 1),
    ...[-1, 1].map((s) => paint(new TorusGeometry(0.05, 0.012, 5, 12, Math.PI).rotateX(-Math.PI / 2 + Math.PI).translate(s * 0.095, 0.352, -0.82), '#3a3350')),
    paint(new TorusGeometry(0.06, 0.012, 5, 12, Math.PI).rotateX(Math.PI / 2).translate(0, 0.352, -0.7), '#a5525a'),
    orb(0.032, 0, 0.375, -0.765, '#eeb8a5'),
    // Hat
    paint(new SphereGeometry(0.3, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.09, -0.86), '#f3f6ff'),
    paint(new TorusGeometry(0.285, 0.07, 9, 30).translate(0, 0.09, -0.87), '#a892dd'),
    orb(0.12, 0, 0.09, -1.2, '#a892dd'),
  ]
  const arm = merge([
    cap(0.115, 0.6, COAT).translate(0, 0, 0.36),
    paint(new TorusGeometry(0.115, 0.04, 7, 18).translate(0, 0, 0.72), '#f3f6ff'),
    orb(0.13, 0, 0, 0.87, '#c9566d', 0.95, 0.75, 1.15), orb(0.055, 0.1, 0.02, 0.8, '#c9566d'),
  ])
  const leg = merge([
    cap(0.145, 0.66, '#3b4f86').translate(0, 0, 0.42),
    orb(0.155, 0, 0.06, 0.96, '#6b5a72', 0.9, 1.25, 0.95),
    paint(new TorusGeometry(0.145, 0.045, 7, 18).translate(0, 0, 0.8), '#f3f6ff'),
  ])
  return { torso: merge(torso), arm, leg }
}

const HEIGHT = /* glsl */ `float sdH(vec2 uv){ vec2 m = texture2D(uMask, uv).rg; float d = smoothstep(0., 1., m.r); return min(m.g, .85) * (1. - d) * .2 - d * .36; }`

function snowSurface() {
  const mat = snowyMaterial({ color: '#f1f5ff' }, { snow: true, ripple: 0.4 })
  const inner = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, r) => {
    inner.call(mat, shader, r)
    shader.uniforms.uMask = { value: maskTexture }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uMask; varying vec2 vMuv;
        ${HEIGHT}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vMuv = position.xz / ${PATCH.toFixed(2)} + .5;
        float sdEdge = 1. - smoothstep(.36, .49, length(vMuv - .5));
        float sdMask = sdH(vMuv);
        transformed.y += (sdMask * .42) * sdEdge + ${LIFT.toFixed(3)} * sdEdge - (1. - sdEdge) * .14;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uMask; varying vec2 vMuv;
        ${HEIGHT}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float sdM = sdH(vMuv);
        // Packed snow scatters bluer; pushed-up snow stays bright.
        diffuseColor.rgb *= mix(vec3(1.), vec3(.60, .73, .97), smoothstep(-.02, -.36, sdM));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ float e = .0032;
          float n0 = sdH(vMuv + vec2(e, e)), n1 = sdH(vMuv + vec2(-e, e)), n2 = sdH(vMuv + vec2(e, -e)), n3 = sdH(vMuv - vec2(e, e));
          vec2 g = vec2(n0 + n2 - n1 - n3, n0 + n1 - n2 - n3) / (4. * e * ${PATCH.toFixed(2)}) * .8;
          normal = normalize(normal - (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz);
        }
        #include <normal_fragment_maps>`,
      )
  }
  mat.customProgramCacheKey = () => 'angel-surface'
  return mat
}

/** Lie down, flap, stand up, admire. Limbs carve a canvas height mask as they sweep. */
export function AngelScene() {
  const { camera } = useThree()
  const active = useStore((s) => s.view === 'angel')
  const phase = useAngel((s) => s.phase)
  const fig = useMemo(figure, [])
  const surface = useMemo(snowSurface, [])
  const patch = useMemo(() => {
    const seg = quality.tier === 'low' ? 130 : 180
    const g = new PlaneGeometry(PATCH, PATCH, seg, seg)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      p.setY(i, groundHeight(AX + x, AZ + z) - AY + (noise2(x * 1.6 + 3, z * 1.6) - 0.5) * 0.05)
    }
    g.computeVertexNormals()
    return g
  }, [])

  const person = useRef<Group>(null!)
  const armL = useRef<Group>(null!)
  const armR = useRef<Group>(null!)
  const legL = useRef<Group>(null!)
  const legR = useRef<Group>(null!)
  const plane = useMemo(() => new Plane(new Vector3(0, 1, 0), -(AY + LIFT)), [])
  const hit = useMemo(() => new Vector3(), [])
  const pose = useRef({
    arm: 0.5, armGoal: 0.5, leg: 0.1, legGoal: 0.1,
    armSeen: [0.5, 0.5], legSeen: [0.1, 0.1],
    y: 3, vy: 0, clock: 0, auto: 0, fill: 0,
  })
  const drag = useRef<{ id: number; mode: 'arm' | 'leg' | 'free'; x: number; z: number } | null>(null)

  const flop = () => {
    const p = pose.current
    Object.assign(p, { arm: 0.5, armGoal: 0.5, leg: 0.1, legGoal: 0.1, armSeen: [0.5, 0.5], legSeen: [0.1, 0.1], y: 3.2, vy: 0, clock: 0, auto: 0 })
    useAngel.getState().set({ phase: 'falling', wings: 0, gown: 0 })
  }

  useEffect(() => {
    if (!active) return
    if (useAngel.getState().phase !== 'done') { settle(); flop() }
    let { flap, stand, fresh } = useAngel.getState()
    const off = useAngel.subscribe((s) => {
      if (s.flap !== flap) { flap = s.flap; pose.current.auto = 3.4 }
      if (s.stand !== stand) {
        stand = s.stand
        if (s.phase === 'lying') { pose.current.clock = 0; pose.current.auto = 0; s.set({ phase: 'standing' }); audio.throw() }
      }
      if (s.fresh !== fresh) {
        fresh = s.fresh
        pose.current.fill = 1.1
        audio.travel()
        burst({ x: AX, y: AY + 1.6, z: AZ, n: 160, speed: 1.2, spread: 3, size: 0.16, dir: [0, -0.4, 0], ground: AY })
        flop()
        pose.current.y = 6.5
      }
    })

    const local = (e: PointerEvent) => {
      if (!onPlane(e.clientX, e.clientY, camera, plane, hit)) return null
      return { x: hit.x - AX, z: hit.z - AZ }
    }
    const steer = (l: { x: number; z: number }) => {
      const p = pose.current
      const d = drag.current!
      const ax = Math.abs(l.x)
      if (d.mode === 'arm') p.armGoal = clamp(Math.atan2(ax - SHOULDER.x, l.z - SHOULDER.z), ...ARM_RANGE)
      if (d.mode === 'leg') p.legGoal = clamp(Math.atan2(ax - HIP.x, Math.max(0.2, l.z - HIP.z)), ...LEG_RANGE)
    }
    const down = (e: PointerEvent) => {
      if (!onStage(e) || e.button !== 0 || drag.current) return
      const l = local(e)
      if (!l) return
      const lying = useAngel.getState().phase === 'lying'
      const reach = Math.hypot(l.x, l.z)
      // Whichever limb is nearest to the touch is the one that moves.
      const p = pose.current
      const ax = Math.abs(l.x)
      const toLimb = (o: { x: number; z: number }, a: number, len: number) => {
        const dx = Math.sin(a), dz = Math.cos(a)
        const t = clamp((ax - o.x) * dx + (l.z - o.z) * dz, len * 0.25, len)
        return Math.hypot(ax - o.x - dx * t, l.z - o.z - dz * t)
      }
      const dArm = toLimb(SHOULDER, p.arm, ARM)
      const dLeg = toLimb(HIP, p.leg, LEG)
      const mode = !lying || (reach > 1.6 && Math.min(dArm, dLeg) > 0.4) ? 'free' : dArm < dLeg ? 'arm' : 'leg'
      pose.current.auto = 0
      drag.current = { id: e.pointerId, mode, ...l }
      setCursor(mode === 'free' ? 'brush' : 'grabbing')
      if (mode === 'free') dig(l.x, l.z, 0.13)
      else steer(l)
      audio.crunch()
    }
    const move = (e: PointerEvent) => {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      const l = local(e)
      if (!l) return
      if (d.mode === 'free') {
        const dist = Math.hypot(l.x - d.x, l.z - d.z)
        if (dist < 0.02) return
        digLine(d.x, d.z, l.x, l.z, 0.13)
        audio.crunch(dist * 6)
        if (Math.random() < 0.7) burst({ x: AX + l.x, y: AY + LIFT, z: AZ + l.z, n: 3, speed: 1.1, spread: 0.12, size: 0.07, ground: AY + 0.1, dir: [(l.x - d.x) * 6, 0.6, (l.z - d.z) * 6] })
      } else steer(l)
      d.x = l.x
      d.z = l.z
    }
    const up = (e: PointerEvent) => {
      if (drag.current?.id !== e.pointerId) return
      drag.current = null
      setCursor('idle')
    }
    const key = (e: KeyboardEvent) => {
      if (useAngel.getState().phase !== 'lying') return
      const p = pose.current
      if (e.key === 'ArrowUp') p.armGoal = clamp(p.armGoal + 0.22, ...ARM_RANGE)
      else if (e.key === 'ArrowDown') p.armGoal = clamp(p.armGoal - 0.22, ...ARM_RANGE)
      else if (e.key === 'ArrowRight') p.legGoal = clamp(p.legGoal + 0.12, ...LEG_RANGE)
      else if (e.key === 'ArrowLeft') p.legGoal = clamp(p.legGoal - 0.12, ...LEG_RANGE)
      else return
      p.auto = 0
      e.preventDefault()
    }
    addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    addEventListener('keydown', key)
    return () => {
      off()
      removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      removeEventListener('keydown', key)
      drag.current = null
      setCursor('idle')
    }
  }, [active, camera, plane, hit])

  const sweep = (arm: number, leg: number, puff: number) => {
    for (const s of [-1, 1]) {
      const sx = s * SHOULDER.x
      const hx = s * HIP.x
      if (puff !== 2) digLine(sx * 0.7, SHOULDER.z, sx + s * Math.sin(arm) * ARM, SHOULDER.z + Math.cos(arm) * ARM, 0.19, 0.55)
      if (puff !== 1) digLine(hx, HIP.z, hx + s * Math.sin(leg) * LEG, HIP.z + Math.cos(leg) * LEG, 0.22, 0.55)
    }
  }

  useFrame((_, rawDt) => {
    if (!active && phase !== 'standing') { if (person.current) person.current.visible = false; return }
    const dt = Math.min(rawDt, 0.033)
    const st = useAngel.getState()
    const p = pose.current
    const g = person.current
    p.clock += dt

    if (p.fill > 0) {
      p.fill -= dt
      if (p.fill <= 0) settle()
      else fillIn(0.09)
    }

    if (st.phase === 'falling') {
      if (p.fill <= 0 && p.clock > 0.7) {
        p.vy -= 11 * dt
        p.y += p.vy * dt
        if (p.y <= 0) {
          p.y = p.vy = 0
          for (let i = 0; i < 5; i++) {
            digLine(0, -0.32, 0, 0.34, 0.36, 0.6)
            dig(0, -0.84, 0.32, 0.6)
            sweep(p.arm, p.leg, 0)
          }
          audio.impact(1)
          burst({ x: AX, y: AY + 0.2, z: AZ, n: 110, speed: 2.8, spread: 0.8, size: 0.15, ground: AY })
          st.set({ phase: 'lying' })
        }
      }
    } else if (st.phase === 'lying') {
      if (p.auto > 0) {
        p.auto -= dt
        const k = 0.5 - 0.5 * Math.cos(p.auto * 4.6)
        p.armGoal = ARM_RANGE[0] + (ARM_RANGE[1] - ARM_RANGE[0]) * k
        p.legGoal = LEG_RANGE[0] + (LEG_RANGE[1] - LEG_RANGE[0]) * k
      }
      const pa = p.arm
      const pl = p.leg
      p.arm = damp(p.arm, p.armGoal, 13, dt)
      p.leg = damp(p.leg, p.legGoal, 13, dt)
      const da = p.arm - pa
      const dl = p.leg - pl
      const n = Math.ceil(Math.max(Math.abs(da), Math.abs(dl)) / 0.05)
      if (Math.abs(da) > 0.002 || Math.abs(dl) > 0.002) {
        const only = Math.abs(da) <= 0.002 ? 2 : Math.abs(dl) <= 0.002 ? 1 : 0
        for (let i = 1; i <= n; i++) sweep(pa + (da * i) / n, pl + (dl * i) / n, only)
        audio.crunch((Math.abs(da) + Math.abs(dl)) * 8)
        // Powder pushed ahead of the hands and boots
        for (const s of [-1, 1]) {
          if (Math.abs(da) > 0.012) {
            const r = ARM * (0.5 + Math.random() * 0.5)
            burst({ x: AX + s * (SHOULDER.x + Math.sin(p.arm) * r), y: AY + LIFT, z: AZ + SHOULDER.z + Math.cos(p.arm) * r, n: 2, speed: 1.4, spread: 0.1, size: 0.08, ground: AY + 0.1, dir: [s * Math.cos(p.arm) * Math.sign(da), 0.6, -Math.sin(p.arm) * Math.sign(da)] })
          }
          if (Math.abs(dl) > 0.006) burst({ x: AX + s * (HIP.x + Math.sin(p.leg) * LEG), y: AY + LIFT, z: AZ + HIP.z + Math.cos(p.leg) * LEG, n: 1, speed: 1.2, spread: 0.12, size: 0.08, ground: AY + 0.1 })
        }
        p.armSeen = [Math.min(p.armSeen[0], p.arm), Math.max(p.armSeen[1], p.arm)]
        p.legSeen = [Math.min(p.legSeen[0], p.leg), Math.max(p.legSeen[1], p.leg)]
        const wings = clamp((p.armSeen[1] - p.armSeen[0]) / 1.75)
        const gown = clamp((p.legSeen[1] - p.legSeen[0]) / 0.52)
        if (Math.abs(wings - st.wings) > 0.02 || Math.abs(gown - st.gown) > 0.02) st.set({ wings, gown })
      }
    } else if (st.phase === 'standing' && p.clock > 1.15) {
      st.set({ phase: 'done' })
      useStore.getState().count('angels')
      audio.cheer()
    }

    g.visible = st.phase !== 'done' && !(st.phase === 'falling' && (p.fill > 0 || p.clock < 0.7))
    const up = st.phase === 'standing' ? clamp(p.clock / 1.15) : 0
    g.position.set(0, 0.12 + p.y + Math.sin(up * Math.PI * 0.75) * 2.7, up * up * 5.4)
    g.rotation.x = up * 1.35
    const breathe = 1 + Math.sin(env.time * 1.9) * 0.012
    g.scale.set(1, breathe, 1)
    armR.current.rotation.y = p.arm
    armL.current.rotation.y = -p.arm
    legR.current.rotation.y = p.leg
    legL.current.rotation.y = -p.leg
  })

  return (
    <group position={[AX, AY, AZ]}>
      <mesh
        geometry={patch}
        material={surface}
        receiveShadow
        onPointerOver={() => active && !drag.current && setCursor('brush')}
        onPointerOut={() => active && !drag.current && setCursor('idle')}
      />
      <group ref={person} visible={false}>
        <mesh geometry={fig.torso} material={M.plain} castShadow receiveShadow />
        <group ref={armR} position={[SHOULDER.x, 0, SHOULDER.z]}><mesh geometry={fig.arm} material={M.plain} castShadow /></group>
        <group ref={armL} position={[-SHOULDER.x, 0, SHOULDER.z]} scale={[-1, 1, 1]}><mesh geometry={fig.arm} material={M.plain} castShadow /></group>
        <group ref={legR} position={[HIP.x, 0, HIP.z]}><mesh geometry={fig.leg} material={M.plain} castShadow /></group>
        <group ref={legL} position={[-HIP.x, 0, HIP.z]}><mesh geometry={fig.leg} material={M.plain} castShadow /></group>
      </group>
    </group>
  )
}
