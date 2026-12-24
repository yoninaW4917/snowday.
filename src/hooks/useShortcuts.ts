import { useEffect } from 'react'
import { ACTIVITIES, useStore } from '@/state/store'

/** Esc steps back, 1 to 5 jump to an activity, M toggles sound. */
export function useShortcuts() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const { view, go, toggleSound } = useStore.getState()
      if (e.key === 'Escape') {
        if (view === 'playground') go('landing')
        else if (view !== 'landing') go('playground')
      } else if (e.key.toLowerCase() === 'm') toggleSound()
      else if (view !== 'landing' && /^[1-5]$/.test(e.key)) go(ACTIVITIES[+e.key - 1])
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
}
