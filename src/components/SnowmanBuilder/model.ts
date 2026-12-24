import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { clamp } from '@/utilities/math'

export type Kind = 'hat' | 'scarf' | 'eyes' | 'nose' | 'mouth' | 'button' | 'arms'
export type Vec3 = [number, number, number]

export interface Item {
  id: string
  kind: Kind
  label: string
}

export const ITEMS: Item[] = [
  { id: 'eyes-coal', kind: 'eyes', label: 'Coal eyes' },
  { id: 'eyes-button', kind: 'eyes', label: 'Button eyes' },
  { id: 'eyes-sleepy', kind: 'eyes', label: 'Sleepy eyes' },
  { id: 'nose-carrot', kind: 'nose', label: 'Carrot nose' },
  { id: 'nose-crooked', kind: 'nose', label: 'Crooked carrot' },
  { id: 'mouth-pebble', kind: 'mouth', label: 'Pebble smile' },
  { id: 'hat-top', kind: 'hat', label: 'Top hat' },
  { id: 'hat-beanie', kind: 'hat', label: 'Bobble hat' },
  { id: 'hat-bucket', kind: 'hat', label: 'Bucket' },
  { id: 'scarf-berry', kind: 'scarf', label: 'Berry scarf' },
  { id: 'scarf-blue', kind: 'scarf', label: 'Blue scarf' },
  { id: 'scarf-lilac', kind: 'scarf', label: 'Lilac scarf' },
  { id: 'button-coal', kind: 'button', label: 'Coal button' },
  { id: 'button-brass', kind: 'button', label: 'Brass button' },
  { id: 'arms-twig', kind: 'arms', label: 'Twig arms' },
  { id: 'arms-mitten', kind: 'arms', label: 'Mitten arms' },
]
export const itemById = (id: string) => ITEMS.find((i) => i.id === id)!

export interface Ball { id: number; r: number; x: number; z: number }
export interface Attachment { key: number; item: string; ball: number; dir: Vec3 }

export const R_MIN = 0.3
export const R_MAX = 0.92

const freshBalls = (): Ball[] => [
  { id: 0, r: 0.68, x: -1.55, z: 0.3 },
  { id: 1, r: 0.5, x: 1.62, z: 0.2 },
  { id: 2, r: 0.38, x: 1.12, z: 1.25 },
]

interface SnowmanState {
  balls: Ball[]
  /** ball ids, bottom first */
  stack: number[]
  worn: Attachment[]
  selected: number
  /** counted once per snowman */
  finished: boolean
  nextKey: number
  resize: (id: number, r: number) => void
  select: (id: number) => void
  lift: (id: number) => void
  stackBall: (id: number) => void
  drop: (id: number, x: number, z: number) => void
  wear: (item: string, ball: number, dir: Vec3) => void
  takeOff: (key: number) => void
  finish: () => void
  reset: () => void
}

export const useSnowman = create<SnowmanState>()(
  persist(
    (set) => ({
      balls: freshBalls(),
      stack: [],
      worn: [],
      selected: 0,
      finished: false,
      nextKey: 1,
      resize: (id, r) => set((s) => ({ balls: s.balls.map((b) => (b.id === id ? { ...b, r: clamp(r, R_MIN, R_MAX) } : b)) })),
      select: (id) => set({ selected: id }),
      lift: (id) => set((s) => ({ stack: s.stack.filter((b) => b !== id), selected: id })),
      stackBall: (id) => set((s) => ({ stack: [...s.stack.filter((b) => b !== id), id], selected: id })),
      drop: (id, x, z) => set((s) => ({ balls: s.balls.map((b) => (b.id === id ? { ...b, x, z } : b)) })),
      wear: (item, ball, dir) =>
        set((s) => {
          const kind = itemById(item).kind
          let worn = s.worn
          if (kind !== 'button') worn = worn.filter((a) => itemById(a.item).kind !== kind)
          else {
            const buttons = worn.filter((a) => itemById(a.item).kind === 'button')
            if (buttons.length >= 7) worn = worn.filter((a) => a !== buttons[0])
          }
          return { worn: [...worn, { key: s.nextKey, item, ball, dir }], nextKey: s.nextKey + 1 }
        }),
      takeOff: (key) => set((s) => ({ worn: s.worn.filter((a) => a.key !== key) })),
      finish: () => set({ finished: true }),
      reset: () => set({ balls: freshBalls(), stack: [], worn: [], selected: 0, finished: false }),
    }),
    { name: 'snowday-snowman', version: 1 },
  ),
)

/** Centre heights of the stacked balls, bottom first. */
export function stackHeights(stack: number[], balls: Ball[]) {
  const out: number[] = []
  let y = 0
  stack.forEach((id, i) => {
    const r = balls.find((b) => b.id === id)!.r
    if (i === 0) y = r * 0.87
    else y += (balls.find((b) => b.id === stack[i - 1])!.r + r) * 0.8
    out.push(y)
  })
  return out
}

/** Sensible default spot for a tap or key press instead of a drag. */
export function defaultSpot(item: string): { ball: number; dir: Vec3 } | null {
  const { stack, worn } = useSnowman.getState()
  if (!stack.length) return null
  const head = stack[stack.length - 1]
  const body = stack[Math.max(0, stack.length - 2)]
  switch (itemById(item).kind) {
    case 'eyes': return { ball: head, dir: [0, 0.24, 1] }
    case 'nose': return { ball: head, dir: [0, -0.02, 1] }
    case 'mouth': return { ball: head, dir: [0, -0.34, 1] }
    case 'hat': return { ball: head, dir: [0.06, 1, 0] }
    case 'scarf': return { ball: body, dir: [0, 1, 0] }
    case 'arms': return { ball: body, dir: [1, 0.22, 0] }
    case 'button': {
      const n = worn.filter((a) => itemById(a.item).kind === 'button').length
      const lower = n >= 3 && stack.length > 2 ? stack[0] : body
      const k = n >= 3 && stack.length > 2 ? n - 3 : n
      return { ball: lower, dir: [0, 0.42 - (k % 4) * 0.38, 1] }
    }
  }
}

/** Items being dragged out of the tray; the scene picks this up. */
interface TrayDrag { item: string | null; message: string; say: (m: string) => void; setItem: (i: string | null) => void }
export const useTray = create<TrayDrag>()((set) => ({
  item: null,
  message: '',
  say: (message) => set({ message }),
  setItem: (item) => set({ item }),
}))
