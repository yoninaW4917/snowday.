import { groundHeight, PLACES } from '../WinterEnvironment/terrain'
import type { Activity } from '@/state/store'

/** DOM markers register here; HotspotProjector pins them to the 3D world. */
export const hotspotEls = new Map<Activity, HTMLElement>()

const at = (key: keyof typeof PLACES, lift: number, dx = 0, dz = 0): [number, number, number] => {
  const [x, z] = PLACES[key]
  return [x + dx, groundHeight(x + dx, z + dz) + lift, z + dz]
}
export const ANCHORS: Record<Activity, [number, number, number]> = {
  snowman: at('snowman', 2.7),
  snowball: at('snowball', 2.1, -0.6, -6),
  angel: at('angel', 0.75),
  weather: at('weather', 4.9),
  globe: at('globe', 2.75),
}
