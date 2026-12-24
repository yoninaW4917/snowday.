import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const ACTIVITIES = ['snowman', 'snowball', 'angel', 'weather', 'globe'] as const
export type Activity = (typeof ACTIVITIES)[number]
export type View = 'landing' | 'playground' | Activity | 'closing'
export type TimeOfDay = 'morning' | 'day' | 'sunset' | 'night'
export type Motion = 'auto' | 'calm' | 'full'

export const isActivity = (v: View): v is Activity => (ACTIVITIES as readonly string[]).includes(v)

const VIEWS: readonly string[] = ['landing', 'playground', ...ACTIVITIES, 'closing']
export const viewFromHash = (): View => {
  const key = location.hash.replace(/^#\/?/, '')
  return VIEWS.includes(key) ? (key as View) : 'landing'
}

interface Weather {
  time: TimeOfDay
  /** 0 = still air, 1 = blizzard */
  snowfall: number
  /** radians; 0 blows toward +x */
  windDir: number
  windPower: number
  fog: number
}

interface Stats {
  snowmen: number
  angels: number
  thrown: number
  shakes: number
}

interface Store extends Weather {
  view: View
  ready: boolean
  sound: boolean
  motion: Motion
  best: number
  stats: Stats
  go: (view: View) => void
  setReady: () => void
  setWeather: (w: Partial<Weather>) => void
  toggleSound: () => void
  toggleMotion: () => void
  recordScore: (score: number) => void
  count: (key: keyof Stats, by?: number) => void
}

export const DEFAULT_WEATHER: Weather = {
  time: 'morning',
  snowfall: 0.45,
  windDir: 0.35,
  windPower: 0.18,
  fog: 0.15,
}

const mediaCalm = matchMedia('(prefers-reduced-motion: reduce)')

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...DEFAULT_WEATHER,
      view: viewFromHash(),
      ready: false,
      sound: false,
      motion: 'auto',
      best: 0,
      stats: { snowmen: 0, angels: 0, thrown: 0, shakes: 0 },
      go: (view) => {
        if (get().view === view) return
        set({ view })
        const hash = view === 'landing' ? '' : `#/${view}`
        if (location.hash !== hash) history.pushState(null, '', hash || location.pathname + location.search)
      },
      setReady: () => set({ ready: true }),
      setWeather: (w) => set(w),
      toggleSound: () => set((s) => ({ sound: !s.sound })),
      toggleMotion: () => set({ motion: isCalm() ? 'full' : 'calm' }),
      recordScore: (score) => set((s) => ({ best: Math.max(s.best, score) })),
      count: (key, by = 1) => set((s) => ({ stats: { ...s.stats, [key]: s.stats[key] + by } })),
    }),
    {
      name: 'snowday',
      version: 1,
      partialize: ({ time, snowfall, windDir, windPower, fog, sound, motion, best, stats }) => ({
        time, snowfall, windDir, windPower, fog, sound, motion, best, stats,
      }),
    },
  ),
)

/** Reduced motion: the visitor's explicit choice wins over the OS preference. */
export function isCalm(): boolean {
  const m = useStore.getState().motion
  return m === 'calm' || (m === 'auto' && mediaCalm.matches)
}

export const useCalm = () =>
  useStore((s) => s.motion === 'calm' || (s.motion === 'auto' && mediaCalm.matches))
