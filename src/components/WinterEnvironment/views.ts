import type { View } from '@/state/store'

/**
 * A view frames a rectangle (fitW x fitH, in metres) around a target, so the
 * same shot holds on a phone and on an ultrawide: distance is derived from
 * whichever side is tighter.
 */
interface Framing {
  target: [number, number, number]
  /** direction from target to camera */
  dir: [number, number, number]
  fov: number
  fitW: number
  fitH: number
  parallax: number
}

export interface ViewDef extends Framing {
  portrait?: Partial<Framing>
  /** a phone on its side: the copy needs more of the height */
  short?: Partial<Framing>
}

export const VIEWS: Record<View, ViewDef> = {
  landing: {
    target: [0, 1.95, 24], dir: [0, 0.055, 1], fov: 34, fitW: 28, fitH: 12.5, parallax: 1.5,
    portrait: { target: [0, 2.3, 24], fitW: 14.9, fitH: 19, fov: 40 },
    short: { target: [0, 0.2, 24], fitH: 14.5 },
  },
  playground: {
    target: [1, 3.2, -1], dir: [-0.02, 0.165, 1], fov: 42, fitW: 24.5, fitH: 14.5, parallax: 1.4,
    portrait: { target: [0.9, -0.2, -5.4], dir: [0, 0.95, 1], fov: 52, fitW: 23, fitH: 24 },
  },
  snowman: {
    target: [-7, 1.02, 0], dir: [0.1, 0.075, 1], fov: 34, fitW: 6.8, fitH: 5.9, parallax: 0.5,
    portrait: { target: [-7, 1.1, 0], fitW: 4.5, fitH: 7.6 },
  },
  snowball: {
    target: [10, 2.1, -8], dir: [0, 0.055, 1], fov: 44, fitW: 12, fitH: 11.4, parallax: 0.25,
    portrait: { target: [10, 1.4, -8], fov: 58, fitW: 9, fitH: 15 },
  },
  angel: {
    target: [3.1, 0.1, 6.55], dir: [0, 1, 0.34], fov: 36, fitW: 6.6, fitH: 6.4, parallax: 0.25,
    portrait: { target: [3.1, 0.1, 6.7], fitW: 4.7, fitH: 8.2 },
  },
  weather: {
    target: [-1.5, 2.3, -9], dir: [0.2, 0.14, 1], fov: 46, fitW: 16, fitH: 15, parallax: 1,
    portrait: { target: [0.2, 1.6, -7], fov: 58, fitW: 8.5, fitH: 19 },
  },
  globe: {
    target: [-2.9, 1.9, 6.2], dir: [0.12, 0.16, 1], fov: 30, fitW: 4, fitH: 3.7, parallax: 0.3,
    portrait: { target: [-2.9, 1.72, 6.2], fitW: 2.9, fitH: 5 },
  },
  closing: {
    target: [0, 22.5, -30], dir: [0.24, -0.28, 1], fov: 46, fitW: 26, fitH: 30, parallax: 1.2,
    portrait: { target: [0, 26, -30], dir: [0.16, -0.36, 1], fov: 58, fitW: 16, fitH: 34 },
  },
}

/** Below this width-to-height ratio we use the upright framings. */
export const UPRIGHT = 1

export const framing = (view: View, aspect: number): Framing => {
  const v = VIEWS[view]
  if (aspect < UPRIGHT) return { ...v, ...v.portrait }
  return innerHeight <= 560 ? { ...v, ...v.short } : v
}

/** How far the camera stands from its target so the whole framing fits. */
export const standoff = (f: Framing, aspect: number) => {
  const half = Math.tan((f.fov * Math.PI) / 360)
  return Math.max(f.fitH / 2 / half, f.fitW / 2 / (half * aspect))
}

/** Live camera offsets driven by the visitor (drag, wheel, landing scroll). */
export const rigInput = { yaw: 0, pitch: 0, dolly: 0, scrub: 0, shake: 0 }

/** Where the camera threads through the title: the hole in the "O". */
export const oCentre = { x: 0, y: 2, z: 24 }
