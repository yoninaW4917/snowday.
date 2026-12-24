import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BackSide, Color, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three'
import { env, U } from './env'
import { uNoise } from './noiseTexture'

/** Gradient dome with drifting clouds, sun or moon, stars and a shy aurora. Drawn after all solids, so hidden sky costs nothing. */
export function Sky() {
  const mesh = useRef<Mesh>(null!)
  const drift = useRef(new Vector2())
  const material = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTime: U.uTime,
          uNight: U.uNight,
          uNoise,
          uZenith: { value: new Color() },
          uMid: { value: new Color() },
          uHorizon: { value: new Color() },
          uSun: { value: new Color() },
          uDisk: { value: new Vector3() },
          uDrift: { value: new Vector2() },
          uStorm: { value: 0 },
          uHaze: { value: 0 },
          uHazeColor: U.uFogColor,
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          uniform float uTime, uNight, uStorm, uHaze;
          uniform vec3 uZenith, uMid, uHorizon, uSun, uDisk, uHazeColor;
          uniform vec2 uDrift; uniform sampler2D uNoise;
          float hash(vec2 p){ uvec2 q = uvec2(ivec2(floor(p + .5))) * uvec2(1597334677U, 3812015801U); uint n = (q.x ^ q.y) * 1597334677U; return float(n) / 4294967295.; }
          float noise(vec2 p){ return texture2D(uNoise, p * .125).a; }
          float fbm(vec2 p){ return texture2D(uNoise, p * .125).r; }
          void main(){
            vec3 d = normalize(vDir);
            float h = max(d.y, 0.);
            vec3 col = mix(uHorizon, uMid, smoothstep(0., .22, h));
            col = mix(col, uZenith, smoothstep(.14, .72, h));

            float sd = max(dot(d, uDisk), 0.);
            col += uSun * (pow(sd, 9.) * .16 + pow(sd, 70.) * .22) * (1. - uNight * .55) * (1. - uStorm * .8);
            float disk = smoothstep(mix(.9984, .9990, uNight), mix(.9988, .9993, uNight), dot(d, uDisk));
            // Craters keep the moon from reading as a hole punch.
            float craters = 1. - uNight * .16 * smoothstep(.45, .7, noise(d.xy * 90.));
            col = mix(col, mix(uSun * 1.05 + .12, vec3(.93, .96, 1.) * craters, uNight), disk * (1. - uStorm));

            // Stars
            vec2 sp = d.xz / (d.y + .55) * 85.;
            vec2 id = floor(sp); float r = hash(id);
            vec2 so = fract(sp) - .5 - (vec2(hash(id + 31.), hash(id + 77.)) - .5) * .6;
            float star = step(.93, r) * smoothstep(.13 * r, .0, length(so)) * (.55 + .45 * sin(uTime * (1. + r * 2.) + r * 80.));
            col += star * uNight * smoothstep(.03, .3, d.y) * (1. - uStorm) * vec3(.85, .92, 1.);

            // Aurora: folded curtains, night only
            if (uNight > .01) {
              float ax = d.x * 2.4 + fbm(vec2(d.x * 2.2, uTime * .03)) * 1.6;
              float curtain = smoothstep(.36, .74, fbm(vec2(ax * 1.6, uTime * .05))) * 1.5;
              float ridge = .3 + .11 * sin(ax * 2.1 + uTime * .06);
              float band = smoothstep(ridge - .06, ridge + .03, d.y) * smoothstep(ridge + .42, ridge, d.y);
              vec3 au = mix(vec3(.18, .62, .74), vec3(.48, .36, .85), smoothstep(ridge, ridge + .3, d.y));
              col += au * band * curtain * .42 * uNight * step(d.z, .4) * (1. - uStorm);
            }

            // Clouds, projected on a flat ceiling
            if (d.y > .015) {
              vec2 cp = d.xz / (d.y + .16) * 1.05 + uDrift;
              vec2 cq = cp * vec2(.62, 1.15); cq += (fbm(cp * .5) - .5) * 1.4;
              float n = fbm(cq) * .72 + fbm(cq * 2.7 + 3.1) * .28;
              float cover = mix(.5, .22, uStorm);
              float c = smoothstep(cover, cover + .24, n);
              float lit = clamp((fbm(cq - uDisk.xz * .28) - fbm(cq)) * -2.2 + .62, 0., 1.);
              vec3 cc = mix(mix(uMid, uHorizon, .55), mix(uHorizon, vec3(1.), .8 * (1. - uNight)) + uSun * .06, lit);
              cc = mix(cc, mix(uMid, uHorizon, .4), uStorm * .8);
              col = mix(col, cc, c * smoothstep(.015, .2, d.y) * mix(.92, .5, uNight * (1. - uStorm)));
            }
            col = mix(col, uHazeColor, clamp(uHaze * smoothstep(.5, -.02, d.y) + smoothstep(.055, -.01, d.y) * .75, 0., 1.));
            gl_FragColor = vec4(col + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )

  useFrame(({ camera }, dt) => {
    const u = material.uniforms
    const p = env.pal
    mesh.current.position.copy(camera.position)
    u.uZenith.value.copy(p.zenith)
    u.uMid.value.copy(p.mid)
    u.uHorizon.value.copy(p.horizon)
    u.uSun.value.copy(p.sun)
    u.uDisk.value.copy(p.disk)
    drift.current.x -= (0.006 + env.wind.x * 0.05) * Math.min(dt, 0.05)
    drift.current.y -= env.wind.y * 0.05 * Math.min(dt, 0.05)
    u.uDrift.value.copy(drift.current)
    const storm = Math.min(1, Math.max(0, env.snowfall - 0.5) / 0.5)
    u.uStorm.value = storm
    u.uHaze.value = Math.min(1, env.fog * 0.8 + storm * 0.6)
  })

  return (
    <mesh ref={mesh} material={material} renderOrder={50} frustumCulled={false}>
      <sphereGeometry args={[300, 32, 24]} />
    </mesh>
  )
}
