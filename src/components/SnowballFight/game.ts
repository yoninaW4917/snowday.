import { create } from 'zustand'

export const ROUND = 60

interface Popup { id: number; x: number; y: number; text: string; big: boolean }

interface GameState {
  phase: 'ready' | 'playing' | 'over'
  score: number
  combo: number
  time: number
  hits: number
  throws: number
  newBest: boolean
  popups: Popup[]
  /** increments whenever a rival lands one on you */
  splat: number
  /** bumped to tell the scene to reset its targets */
  round: number
  set: (p: Partial<GameState>) => void
  restart: () => void
  popup: (x: number, y: number, text: string, big?: boolean) => void
}

let popId = 0
export const useGame = create<GameState>()((set, get) => ({
  phase: 'ready',
  score: 0,
  combo: 0,
  time: ROUND,
  hits: 0,
  throws: 0,
  newBest: false,
  popups: [],
  splat: 0,
  round: 0,
  set: (p) => set(p),
  restart: () => set((s) => ({ phase: 'ready', score: 0, combo: 0, time: ROUND, hits: 0, throws: 0, newBest: false, popups: [], round: s.round + 1 })),
  popup: (x, y, text, big = false) => {
    const id = ++popId
    set((s) => ({ popups: [...s.popups.slice(-5), { id, x, y, text, big }] }))
    setTimeout(() => set({ popups: get().popups.filter((p) => p.id !== id) }), 950)
  },
}))
