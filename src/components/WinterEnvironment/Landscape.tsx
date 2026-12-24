import { useLayoutEffect, useMemo, useRef } from 'react'
import { CircleGeometry, InstancedMesh, MeshBasicMaterial, Object3D, ShaderMaterial } from 'three'
import { quality } from '@/utilities/device'
import { rng, TAU } from '@/utilities/math'
import { U } from './env'
import { buildConifer } from './geometry'
import { M, snowyMaterial } from './materials'
import { uNoise } from './noiseTexture'
import { buildMountains, buildTerrain, groundHeight, pondDistance, PLACES, POND } from './terrain'
import { NEAR_HOUSES, VILLAGE } from './Village'

const mountainMaterial = snowyMaterial({ vertexColors: true }, { haze: 0.74 })

export function Ground() {
  const terrain = useMemo(() => buildTerrain(170, quality.tier === 'low' ? 96 : 136), [])
  const mountains = useMemo(() => buildMountains(62, 190, quality.tier === 'low' ? 180 : 260, 26), [])
  return (
    <>
      <mesh geometry={terrain} material={M.ground} receiveShadow />
      <mesh geometry={mountains} material={mountainMaterial} />
    </>
  )
}

export function Pond() {
  const geo = useMemo(() => new CircleGeometry(1.25, 64).rotateX(-Math.PI / 2).scale(POND.rx, 1, POND.rz), [])
  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        uniforms: { uSky: U.uRim, uTime: U.uTime, uFogColor: U.uFogColor, uNight: U.uNight, uCover: U.uCover, uSunColor: U.uSunColor, uNoise },
        vertexShader: /* glsl */ `varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vP; uniform vec3 uSky, uFogColor, uSunColor; uniform float uTime, uNight, uCover;
          uniform sampler2D uNoise; float noise(vec2 p){ return texture2D(uNoise, p * .125).r; }
          float arc(vec2 p, vec2 c, float r, float w){ return smoothstep(w, 0., abs(length(p - c) - r)); }
          void main(){
            vec3 v = normalize(cameraPosition - vP);
            float fres = pow(1. - v.y, 2.2);
            vec2 p = vP.xz;
            vec2 q = (p - vec2(${POND.x.toFixed(2)}, ${POND.z.toFixed(2)})) / vec2(${POND.rx.toFixed(2)}, ${POND.rz.toFixed(2)});
            // Shoreline is drawn here, not by the mesh, so it stays soft at any resolution
            float shore = length(q) + (noise(normalize(q) * 1.4 + 3.) - .5) * .3 + (noise(p * 2.6) - .5) * .05;
            vec3 deep = mix(vec3(.20,.42,.70), vec3(.03,.06,.17), uNight);
            vec3 col = mix(deep, uSky * 1.12, .34 + fres * .6);
            col = mix(col, col * vec3(.72,.82,.95), smoothstep(.72, 1., shore));
            float marks = arc(p, vec2(-1.8,.9), 1.1, .022) + arc(p, vec2(-.2,-.1), 1.3, .018) + arc(p, vec2(-2.7,-.6), 1.7, .016) + arc(p, vec2(.6,1.6), 1.5, .018);
            float crack = smoothstep(.012, .0, abs(noise(p * .9) - .5));
            col += (marks * .2 + crack * .13) * mix(1., .4, uNight);
            // Wind-blown dusting that thickens as snow lies
            float dust = smoothstep(.62 - uCover * .22, .86, noise(p * vec2(.7, 1.5) + 4.) * .7 + noise(p * 4.) * .3 + shore * .12);
            col = mix(col, mix(uSky * 1.1, vec3(1.), .35 * (1. - uNight)), dust * .7);
            gl_FragColor = vec4(col, 1. - smoothstep(.97, 1.03, shore));
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  return <mesh geometry={geo} material={material} position={[POND.x, POND.y, POND.z]} />
}

/** Keep trees away from anything a visitor needs to see or play with. */
function clearOf(x: number, z: number) {
  if (Math.hypot((x - 2) / 17.5, (z + 1) / 13.5) < 1) return false
  if (x > 1 && x < 19 && z < 6 && z > -17) return false
  if (x < -11 && x > -28 && z > -1 && z < 15) return false // keeps morning light on the snowman
  if (z > 9 && Math.abs(x) < 15.5 + Math.max(0, z - 24) * 0.42) return false
  if (Math.abs(x) < 3.4 && z < -12 && z > -40) return false
  return ![...VILLAGE, ...NEAR_HOUSES].some(([, hx, hz, , s]) => Math.hypot(x - hx, z - hz) < 3.4 * s)
}

export function Forest() {
  const variants = useMemo(() => [buildConifer(3), buildConifer(11, 7), buildConifer(29, 5)], [])
  const refs = useRef<(InstancedMesh | null)[]>([])
  const spots = useMemo(() => {
    const rand = rng(77)
    const list: { x: number; z: number; s: number; r: number; v: number }[] = []
    // Hand-placed framing trees first, then a seeded scatter.
    const hero: [number, number, number][] = [
      [-17.4, 25, 8.6], [-20.5, 21, 10], [17.8, 24.6, 9.2], [21.5, 20, 7.6], [15.8, 17.5, 6.4], [-15.4, 16.5, 5.6],
      [-14.5, -9.5, 7.6], [-16.8, -4, 6.2], [-12.4, -14, 8.4], [4.2, -14.6, 6.6], [19.8, -3.5, 7.4], [18.4, -10.5, 8.6], [21.5, 2.5, 6],
    ]
    hero.forEach(([x, z, s], i) => list.push({ x, z, s, r: rand() * TAU, v: i % 3 }))
    let guard = 0
    while (list.length < quality.trees && guard++ < 6000) {
      const a = rand() * TAU
      const rad = 15 + Math.pow(rand(), 0.8) * 54
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad - 4
      if (!clearOf(x, z)) continue
      if (list.some((t) => Math.hypot(t.x - x, t.z - z) < 1.5)) continue
      list.push({ x, z, s: 4 + rand() * 5.2, r: rand() * TAU, v: Math.floor(rand() * 3) })
    }
    return list
  }, [])
  // Six batches: three shapes, near and far. Only near trees are ever inside a shadow map.
  const byVariant = useMemo(
    () => [0, 1, 2, 3, 4, 5].map((b) => spots.filter((s) => s.v === b % 3 && (Math.hypot(s.x, s.z + 2) < 27) === b < 3)),
    [spots],
  )

  useLayoutEffect(() => {
    const o = new Object3D()
    byVariant.forEach((group, v) => {
      const mesh = refs.current[v]
      if (!mesh) return
      group.forEach((t, i) => {
        o.position.set(t.x, groundHeight(t.x, t.z) - 0.15, t.z)
        o.rotation.set(0, t.r, 0)
        o.scale.set(t.s * 1.02, t.s, t.s * 1.02)
        o.updateMatrix()
        mesh.setMatrixAt(i, o.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    })
  }, [byVariant])

  return byVariant.map((group, v) => (
    <instancedMesh
      key={v}
      ref={(m) => { refs.current[v] = m }}
      args={[variants[v % 3], M.tree, group.length]}
      castShadow={v < 3}
      receiveShadow
      frustumCulled={false}
    />
  ))
}

/** Little trails of boot prints linking the places you can play. */
export function Footprints() {
  const ref = useRef<InstancedMesh>(null!)
  const geo = useMemo(() => new CircleGeometry(0.5, 14).rotateX(-Math.PI / 2).scale(0.19, 1, 0.34), [])
  const mat = useMemo(() => new MeshBasicMaterial({ color: '#6d8fcb', transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), [])
  const steps = useMemo(() => {
    const out: [number, number, number][] = []
    const trail = (pts: [number, number][]) => {
      let foot = 1
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i]
        const [bx, bz] = pts[i + 1]
        const len = Math.hypot(bx - ax, bz - az)
        const dx = (bx - ax) / len
        const dz = (bz - az) / len
        for (let d = 0; d < len; d += 0.52) {
          foot *= -1
          const x = ax + dx * d - dz * 0.15 * foot
          const z = az + dz * d + dx * 0.15 * foot
          if (pondDistance(x, z) > 1.1) out.push([x, z, Math.atan2(dx, dz)])
        }
      }
    }
    const [sx, sz] = PLACES.snowman
    trail([[0.4, 22], [0.3, 15], [-0.6, 10], [-1.2, 8.4]])
    trail([[-1.6, 8.2], [-4.6, 4.4], [sx + 0.8, sz + 1.9]])
    trail([[-0.4, 8.2], [1, 7.4]])
    trail([[7.1, 5.6], [8.6, 4.8], [9.8, 3.6]])
    trail([[4.2, 2.3], [3.4, 0.2], [1.4, -3.8]])
    trail([[0.2, -6.4], [-0.8, -11], [0.2, -17], [0.6, -24]])
    return out
  }, [])
  useLayoutEffect(() => {
    const o = new Object3D()
    steps.forEach(([x, z, r], i) => {
      const e = 0.2
      o.position.set(x, groundHeight(x, z) + 0.022, z)
      o.rotation.set(Math.atan2(groundHeight(x, z - e) - groundHeight(x, z + e), 2 * e), r, 0)
      o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [steps])
  return <instancedMesh ref={ref} args={[geo, mat, steps.length]} renderOrder={1} />
}
