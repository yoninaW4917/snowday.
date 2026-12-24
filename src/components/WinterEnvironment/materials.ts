import { Color, MeshLambertMaterial, type MeshLambertMaterialParameters, type WebGLProgramParametersWithUniforms } from 'three'
import { U } from './env'
import { uNoise } from './noiseTexture'

const NOISE = /* glsl */ `
uniform sampler2D uNoise;
float sdHash(vec2 p){ uvec2 q = uvec2(ivec2(floor(p + .5))) * uvec2(1597334677U, 3812015801U); uint n = (q.x ^ q.y) * 1597334677U; return float(n) / 4294967295.; }
`

interface SnowyOptions {
  /** settle snow on upward faces according to the live accumulation */
  cover?: boolean
  /** bend with the wind; value is the sway at 1 unit above the origin */
  sway?: number
  /** the surface *is* snow: bluish rim, glints, wind-rippled normals */
  snow?: boolean
  /** strength of the ripple normals (snow only) */
  ripple?: number
  /** 0..1, how much of the scene fog reaches this surface */
  haze?: number
}

const SNOW_ALBEDO = new Color('#f1f5ff')

/**
 * All solid things in the valley share one lighting model: Lambert with a soft
 * sky-coloured rim, optional snow cover, wind sway, and glints. That shared
 * response is what holds the picture together.
 */
export function snowyMaterial(params: MeshLambertMaterialParameters, o: SnowyOptions = {}) {
  const mat = new MeshLambertMaterial(params)
  const uniforms = { uSnowAlbedo: { value: SNOW_ALBEDO }, uNoise }
  mat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, U, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos; varying vec3 vWNor;
        uniform float uTime; uniform vec2 uWind;`,
      )
      .replace(
        '#include <project_vertex>',
        `mat4 sdModel = modelMatrix;
        #ifdef USE_INSTANCING
          sdModel = modelMatrix * instanceMatrix;
        #endif
        vec4 sdWorld = sdModel * vec4(transformed, 1.0);
        ${o.sway ? `
        vec3 sdOrigin = sdModel[3].xyz;
        float sdH = max(0., sdWorld.y - sdOrigin.y);
        float sdPhase = uTime * 1.3 + sdOrigin.x * .35 + sdOrigin.z * .27;
        float sdW = length(uWind);
        float sdBend = sdH * sdH * ${o.sway.toFixed(4)};
        sdWorld.xz += uWind * sdBend * (.7 + .3 * sin(sdPhase * 2.1) + .15 * sin(sdPhase * 5.3));
        sdWorld.x += sin(sdPhase) * sdBend * (.05 + sdW * .12);` : ''}
        vWPos = sdWorld.xyz;
        vWNor = normalize(mat3(sdModel) * objectNormal);
        vec4 mvPosition = viewMatrix * sdWorld;
        gl_Position = projectionMatrix * mvPosition;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos; varying vec3 vWNor;
        uniform float uCover, uNight, uTime; uniform vec3 uSnowAlbedo, uRim, uSunColor;
        float sdSnow = ${o.snow ? '1.' : '0.'};
        ${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${o.cover ? `
        float sdUp = normalize(vWNor).y;
        float sdN = texture2D(uNoise, vWPos.xz * .8 + vWPos.y * vec2(.55, -.4)).r;
        float sdTh = mix(1.12, .12, uCover);
        sdSnow = smoothstep(sdTh, sdTh + .22, sdUp + (sdN - .5) * .9);
        diffuseColor.rgb = mix(diffuseColor.rgb, uSnowAlbedo, sdSnow);` : ''}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${o.snow && o.ripple ? `
        { vec2 q = vWPos.xz + vWPos.y * .6;
          float near = 1. - smoothstep(7., 24., length(vViewPosition));
          // Broad drifts, wind ripples across them, and grain up close
          vec2 g = (texture2D(uNoise, q * .035).gb - .5) * .9;
          vec2 r = (texture2D(uNoise, mat2(.8, .6, -.6, .8) * q * vec2(.13, .2)).gb - .5) * .75; g += mat2(.8, -.6, .6, .8) * r;
          g += (texture2D(uNoise, q * .74).gb - .5) * near * .55;
          normal = normalize(normal - (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz * ${o.ripple.toFixed(3)});
        }` : ''}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 sdView = normalize(vViewPosition);
        float sdFres = pow(1. - clamp(dot(normal, sdView), 0., 1.), 3.);
        outgoingLight += uRim * sdFres * mix(.10, .26, sdSnow);
        if (sdSnow > .5) {
          float sdDist = length(vViewPosition);
          vec2 cell = floor((vWPos.xz + vWPos.y * .7) * 26.);
          float h = sdHash(cell);
          vec2 local = fract((vWPos.xz + vWPos.y * .7) * 26.) - .5;
          float tw = sin(h * 90. + dot(sdView, vec3(23., 31., 17.)) * 3. + uTime * .6);
          float glint = step(.968, h) * smoothstep(.55, 1., tw) * smoothstep(.34, .05, length(local));
          outgoingLight += (uSunColor * .8 + .2) * glint * (1. - smoothstep(7., 22., sdDist)) * mix(.75, .4, uNight);
        }
        #include <opaque_fragment>`,
      )
    if (o.haze !== undefined)
      shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
        float sdFog = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(sdFog * ${o.haze.toFixed(2)} + smoothstep(16., 2., vWPos.y) * .35, 0., 1.));`)
  }
  mat.customProgramCacheKey = () => JSON.stringify(o)
  return mat
}

/** One shared instance per surface keeps program switches low. */
export const M = {
  ground: snowyMaterial({ color: SNOW_ALBEDO }, { snow: true, ripple: 0.62 }),
  snow: snowyMaterial({ color: SNOW_ALBEDO }, { snow: true, ripple: 0.3 }),
  packed: snowyMaterial({ color: '#f6f9ff' }, { snow: true, ripple: 0.3 }),
  painted: snowyMaterial({ vertexColors: true }, { cover: true }),
  plain: snowyMaterial({ vertexColors: true }),
  tree: snowyMaterial({ vertexColors: true }, { cover: true, sway: 0.0075 }),
}

export const plain = (color: string, extra: MeshLambertMaterialParameters = {}) =>
  snowyMaterial({ color, ...extra })
