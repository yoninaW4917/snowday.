import { Color, Vector2, Vector3 } from 'three'
import type { TimeOfDay } from '@/state/store'

/**
 * `env` is the living state of the valley. The store holds what the visitor
 * asked for; EnvDriver eases these values toward it every frame, and every
 * mesh, particle and sound reads from here. Kept outside React on purpose.
 */
export interface Palette {
  zenith: Color
  mid: Color
  horizon: Color
  sun: Color
  sunIntensity: number
  hemiSky: Color
  hemiGround: Color
  hemiIntensity: number
  light: Vector3
  disk: Vector3
  night: number
  glow: number
}

const palette = (p: {
  zenith: string; mid: string; horizon: string; sun: string; sunIntensity: number
  hemiSky: string; hemiGround: string; hemiIntensity: number
  light: [number, number, number]; disk: [number, number, number]; night: number; glow: number
}): Palette => ({
  zenith: new Color(p.zenith),
  mid: new Color(p.mid),
  horizon: new Color(p.horizon),
  sun: new Color(p.sun),
  sunIntensity: p.sunIntensity,
  hemiSky: new Color(p.hemiSky),
  hemiGround: new Color(p.hemiGround),
  hemiIntensity: p.hemiIntensity,
  light: new Vector3(...p.light).normalize(),
  disk: new Vector3(...p.disk).normalize(),
  night: p.night,
  glow: p.glow,
})

export const PALETTES: Record<TimeOfDay, Palette> = {
  morning: palette({
    zenith: '#5f8fd0', mid: '#a9c4ec', horizon: '#ecdcee',
    sun: '#ffeedb', sunIntensity: 2.85,
    hemiSky: '#a3c2f8', hemiGround: '#b9c6f0', hemiIntensity: 2.2,
    light: [-0.72, 0.62, 0.5], disk: [-0.5, 0.2, -1], night: 0, glow: 0.62,
  }),
  day: palette({
    zenith: '#3f86d8', mid: '#86b8ee', horizon: '#d9ebfb',
    sun: '#fffaf0', sunIntensity: 2.7,
    hemiSky: '#a6cafa', hemiGround: '#c4d6f8', hemiIntensity: 2.1,
    light: [0.5, 0.86, 0.45], disk: [0.5, 0.75, -0.8], night: 0, glow: 0.22,
  }),
  sunset: palette({
    zenith: '#43559f', mid: '#a48bc8', horizon: '#ffc4a6',
    sun: '#ffa674', sunIntensity: 3.0,
    hemiSky: '#8c93e0', hemiGround: '#a390cf', hemiIntensity: 1.75,
    light: [-0.85, 0.36, 0.22], disk: [-0.34, 0.075, -1], night: 0.12, glow: 1,
  }),
  night: palette({
    zenith: '#070f2b', mid: '#152656', horizon: '#34508f',
    sun: '#9fbcff', sunIntensity: 1.25,
    hemiSky: '#4263ab', hemiGround: '#2a4080', hemiIntensity: 1.4,
    light: [0.55, 0.7, 0.42], disk: [0.42, 0.42, -1], night: 1, glow: 1.25,
  }),
}

const clonePalette = (p: Palette): Palette => ({
  ...p,
  zenith: p.zenith.clone(), mid: p.mid.clone(), horizon: p.horizon.clone(),
  sun: p.sun.clone(), hemiSky: p.hemiSky.clone(), hemiGround: p.hemiGround.clone(),
  light: p.light.clone(), disk: p.disk.clone(),
})

export const env = {
  pal: clonePalette(PALETTES.morning),
  snowfall: 0.35,
  /** world-space wind velocity, magnitude 0..1 */
  wind: new Vector2(),
  windPower: 0.18,
  fog: 0.2,
  /** snow lying on roofs, branches and rails, 0..1 */
  cover: 0.5,
  /** short-lived boost while the camera travels */
  gust: 0,
  time: 0,
}

/** Pointer in normalised device coordinates plus its smoothed velocity. */
export const pointer = { x: 0, y: 0, vx: 0, vy: 0, down: false, inside: false }

/** Uniform objects shared by reference across all patched materials. */
export const U = {
  uTime: { value: 0 },
  uWind: { value: new Vector2() },
  uCover: { value: 0.5 },
  uGlow: { value: 0.6 },
  uNight: { value: 0 },
  uSunDir: { value: new Vector3(0, 1, 0) },
  uSunColor: { value: new Color() },
  uRim: { value: new Color() },
  uFogColor: { value: new Color() },
  uFogDensity: { value: 0.01 },
}
