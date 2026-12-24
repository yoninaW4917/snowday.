import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import { useStore } from '@/state/store'
import { ANCHORS, hotspotEls } from './hotspots'

const v = new Vector3()
/** Half the label's width, remembered per viewport so we never measure mid-frame twice. */
const widths = new WeakMap<HTMLElement, { at: number; half: number }>()
const EDGE = 10

export function HotspotProjector() {
  useFrame(({ camera, size }) => {
    if (useStore.getState().view !== 'playground') return
    camera.updateMatrixWorld()
    for (const [key, el] of hotspotEls) {
      v.set(...ANCHORS[key]).project(camera)
      const x = Math.min(size.width - 50, Math.max(50, ((v.x + 1) / 2) * size.width))
      const y = ((1 - v.y) / 2) * size.height
      let w = widths.get(el)
      if (!w || w.at !== size.width) {
        w = { at: size.width, half: (el.firstElementChild as HTMLElement).offsetWidth / 2 }
        widths.set(el, w)
      }
      // The dot stays on its spot; the label slides inwards to stay readable.
      const shift = Math.max(0, w.half + EDGE - x) - Math.max(0, x + w.half + EDGE - size.width)
      el.style.setProperty('--shift', `${shift.toFixed(1)}px`)
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    }
  })
  return null
}
