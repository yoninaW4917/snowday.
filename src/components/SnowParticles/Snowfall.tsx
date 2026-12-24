import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, PerspectiveCamera, Raycaster, ShaderMaterial, Vector2, Vector3 } from 'three'
import { isCalm } from '@/state/store'
import { quality } from '@/utilities/device'
import { damp } from '@/utilities/math'
import { env, pointer, U } from '../WinterEnvironment/env'
import { glowMaterial } from '../WinterEnvironment/Village'

const BOX = new Vector3(46, 26, 46)

/**
 * Falling snow in a box that travels with the camera. Every flake has its own
 * weight, flutter and size; big near ones go soft like an out-of-focus lens,
 * mid-distance ones resolve into six-armed crystals. The pointer pushes air.
 */
export function Snowfall() {
  const ray = useMemo(() => new Raycaster(), [])
  const drift = useRef(new Vector3())
  const push = useRef(new Vector2())
  const { geometry, material } = useMemo(() => {
    const n = quality.flakes
    const base = new Float32Array(n * 3)
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      base.set([Math.random(), Math.random(), Math.random()], i * 3)
      seed.set([i / n, Math.pow(Math.random(), 2.4), Math.random(), Math.random()], i * 4)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(base, 3))
    geometry.setAttribute('seed', new BufferAttribute(seed, 4))
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: U.uTime, uNight: U.uNight, uRim: U.uRim,
        uBox: { value: BOX }, uCentre: { value: new Vector3() }, uDrift: { value: new Vector3() },
        uAmount: { value: 0.3 }, uScale: { value: 800 }, uStorm: { value: 0 },
        uRayO: { value: new Vector3() }, uRayD: { value: new Vector3(0, 0, -1) }, uPush: { value: new Vector3() }, uPushAmt: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform vec3 uBox, uCentre, uDrift, uRayO, uRayD, uPush;
        uniform float uTime, uAmount, uScale, uStorm, uPushAmt;
        varying float vA; varying float vPx; varying float vRot; varying float vBokeh;
        void main(){
          float weight = .55 + seed.y * .9 + seed.z * .35;
          vec3 p = position * uBox + uDrift * vec3(1.25 - seed.y * .4, weight, 1.25 - seed.y * .4);
          float fl = uTime * (.6 + seed.z);
          p.x += sin(fl + seed.w * 40.) * (.35 + seed.w * .5);
          p.z += cos(fl * .8 + seed.z * 40.) * (.35 + seed.w * .5);
          p = mod(p - uCentre + uBox * .5, uBox) - uBox * .5 + uCentre;

          // Air pushed by the pointer: flakes slide off its ray and follow its motion.
          vec3 rel = p - uRayO; float along = max(dot(rel, uRayD), 0.);
          vec3 off = rel - uRayD * along; float dist = length(off);
          float reach = .55 + along * .085;
          float f = exp(-dist * dist / (reach * reach)) * uPushAmt;
          p += (off / max(dist, .05)) * f * reach * .8 + uPush * f * along * .09;

          vec4 mv = viewMatrix * vec4(p, 1.);
          float z = -mv.z;
          float size = mix(.045, .17, seed.y) * (1. + uStorm * .25);
          float px = size * uScale / z;
          vBokeh = smoothstep(9., 34., px);
          vPx = min(px, 58.);
          float edge = 1. - smoothstep(.36, .5, max(abs(p.x - uCentre.x) / uBox.x, abs(p.z - uCentre.z) / uBox.z));
          vA = smoothstep(.45, 1.6, z) * edge * mix(.95, .26, vBokeh) * smoothstep(0., .06, uAmount - seed.x);
          vA *= clamp(px / 1.7, .2, 1.);
          vRot = seed.w * 6.28 + uTime * (seed.z - .5) * 1.4;
          gl_PointSize = seed.x > uAmount ? 0. : max(vPx, 1.7);
          gl_Position = seed.x > uAmount ? vec4(2., 2., 2., 1.) : projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uRim; uniform float uNight;
        varying float vA; varying float vPx; varying float vRot; varying float vBokeh;
        void main(){
          vec2 q = gl_PointCoord * 2. - 1.;
          float d = length(q);
          float soft = smoothstep(1., mix(.15, .62, vBokeh), d);
          float shape = soft;
          if (vPx > 9. && vBokeh < .8) {
            float a = atan(q.y, q.x) + vRot;
            float k = 1.0472; a = abs(mod(a + k * .5, k) - k * .5);
            vec2 r = vec2(cos(a), sin(a)) * d;
            float arm = smoothstep(.085, .02, r.y) * smoothstep(.96, .86, r.x);
            vec2 b = r - vec2(.5, 0.); float br = smoothstep(.07, .015, abs(b.y - b.x * 1.7)) * step(0., b.x) * step(b.x, .2);
            float crystal = max(max(arm, br), smoothstep(.24, .12, d));
            shape = mix(soft * .55 + crystal * .6, soft, vBokeh);
          }
          vec3 col = mix(vec3(1.), mix(vec3(.96,.98,1.), uRim, .3), uNight * .5);
          gl_FragColor = vec4(col, vA * min(shape, 1.));
          #include <colorspace_fragment>
        }`,
    })
    return { geometry, material }
  }, [])

  useFrame(({ camera, size, viewport }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const cam = camera as PerspectiveCamera
    const u = material.uniforms
    const calm = isCalm()
    const storm = Math.max(0, env.snowfall - 0.4) / 0.6
    const speed = calm ? 0.5 : 1
    drift.current.x += (env.wind.x * 15 + env.gust * 0.6) * dt * speed
    drift.current.z += (env.wind.y * 15 + env.gust * 4.5) * dt * speed
    drift.current.y -= (0.95 + storm * 2.4) * dt * speed
    u.uDrift.value.copy(drift.current)
    cam.getWorldDirection(u.uCentre.value)
    u.uCentre.value.multiplyScalar(15).add(cam.position)
    u.uAmount.value = Math.min(1, (0.05 + Math.pow(env.snowfall, 1.35) * 0.95 + env.gust * 0.12) * (calm ? 0.45 : 1))
    u.uStorm.value = storm
    const scale = (size.height * viewport.dpr) / (2 * Math.tan((cam.fov * Math.PI) / 360))
    u.uScale.value = scale
    glowMaterial.uniforms.uScale.value = scale

    ray.setFromCamera(push.current.set(pointer.x, pointer.y), cam)
    u.uRayO.value.copy(ray.ray.origin)
    u.uRayD.value.copy(ray.ray.direction)
    const e = cam.matrixWorld.elements
    u.uPush.value.set(
      e[0] * pointer.vx + e[4] * pointer.vy,
      e[1] * pointer.vx + e[5] * pointer.vy,
      e[2] * pointer.vx + e[6] * pointer.vy,
    )
    const goal = pointer.inside && !calm ? 1 : 0
    u.uPushAmt.value = damp(u.uPushAmt.value, goal, 4, dt)
  })

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={10} />
}
