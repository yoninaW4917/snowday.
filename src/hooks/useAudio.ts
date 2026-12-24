import { useEffect } from 'react'
import { useStore } from '@/state/store'
import { audio } from '@/utilities/audio'

/** Binds the sound preference to the engine. Nothing plays before a gesture. */
export function useAudio() {
  const sound = useStore((s) => s.sound)
  const view = useStore((s) => s.view)

  useEffect(() => {
    if (!sound) return audio.sync(false)
    if (navigator.userActivation?.hasBeenActive ?? false) return audio.sync(true)
    // Sound was left on last time: wait for the first touch of this visit.
    const start = () => audio.sync(useStore.getState().sound)
    addEventListener('pointerup', start, { once: true })
    addEventListener('keydown', start, { once: true })
    return () => {
      removeEventListener('pointerup', start)
      removeEventListener('keydown', start)
    }
  }, [sound])

  useEffect(() => { audio.travel() }, [view])

  useEffect(() => {
    const vis = () => audio.sync(!document.hidden && useStore.getState().sound && (navigator.userActivation?.hasBeenActive ?? true))
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [])
}
