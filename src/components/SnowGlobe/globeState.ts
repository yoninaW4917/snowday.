import { create } from 'zustand'

interface GlobeState {
  spinning: boolean
  train: boolean
  /** bumped by the interface */
  shakes: number
  turn: number
  settle: number
  /** 0 calm .. 1 whiteout, sampled a few times a second for the caption */
  flurry: number
  set: (p: Partial<GlobeState>) => void
}
export const useGlobe = create<GlobeState>()((set) => ({
  spinning: true, train: true, shakes: 0, turn: 0, settle: 0, flurry: 0,
  set: (p) => set(p),
}))
