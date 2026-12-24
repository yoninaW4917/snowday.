export interface Quality {
  coarse: boolean
  tier: 'low' | 'high'
  flakes: number
  shadowMap: number
  trees: number
  maxDpr: number
}

function detect(): Quality {
  const coarse = matchMedia('(pointer: coarse)').matches
  const small = Math.min(innerWidth, innerHeight) < 600
  const cores = navigator.hardwareConcurrency || 4
  const low = small || (coarse && cores <= 6) || cores <= 2
  return {
    coarse,
    tier: low ? 'low' : 'high',
    flakes: low ? 2600 : 7000,
    shadowMap: low ? 1024 : 2048,
    trees: low ? 130 : 240,
    maxDpr: 1.5,
  }
}

export const quality = detect()

const GENTLE = 'snowday-gentle'

/** After the graphics card has given up once, ask less of it for the rest of the visit. */
export function easeOff() {
  quality.maxDpr = 1
  quality.shadowMap = 1024
  try { sessionStorage.setItem(GENTLE, '1') } catch { /* storage blocked: applies until reload */ }
}

try { if (sessionStorage.getItem(GENTLE)) easeOff() } catch { /* storage blocked */ }
