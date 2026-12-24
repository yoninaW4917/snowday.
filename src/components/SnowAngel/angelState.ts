import { create } from 'zustand'

interface AngelState {
  phase: 'falling' | 'lying' | 'standing' | 'done'
  /** 0..1 how full the wings and gown are */
  wings: number
  gown: number
  /** bumped by the interface to ask the scene for something */
  flap: number
  stand: number
  fresh: number
  set: (p: Partial<AngelState>) => void
}

export const useAngel = create<AngelState>()((set) => ({
  phase: 'falling',
  wings: 0,
  gown: 0,
  flap: 0,
  stand: 0,
  fresh: 0,
  set: (p) => set(p),
}))
