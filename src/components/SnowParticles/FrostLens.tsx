import { useEffect, useRef } from 'react'
import { useStore } from '@/state/store'
import { rng } from '@/utilities/math'

/** Ice ferns that creep in from the edges of the screen when the weather turns. */
export function FrostLens() {
  const ref = useRef<HTMLCanvasElement>(null)
  const snowfall = useStore((s) => s.snowfall)
  const view = useStore((s) => s.view)

  useEffect(() => {
    const cv = ref.current!
    const draw = () => {
      const w = (cv.width = Math.min(1400, innerWidth))
      const h = (cv.height = Math.round((w * innerHeight) / innerWidth))
      const ctx = cv.getContext('2d')!
      const rand = rng(12)
      ctx.lineCap = 'round'
      const fern = (x: number, y: number, a: number, len: number, depth: number) => {
        let px = x
        let py = y
        const steps = Math.max(3, Math.floor(len / 7))
        for (let i = 0; i < steps; i++) {
          const k = 1 - i / steps
          a += (rand() - 0.5) * 0.12
          const nx = px + Math.cos(a) * 7
          const ny = py + Math.sin(a) * 7
          ctx.strokeStyle = `rgba(255,255,255,${0.1 + k * 0.4})`
          ctx.lineWidth = (depth === 0 ? 1.8 : 0.9) * k + 0.25
          ctx.beginPath()
          ctx.moveTo(px, py)
          ctx.lineTo(nx, ny)
          ctx.stroke()
          if (depth < 2 && i > 0) for (const s of [-1, 1]) if (rand() > 0.25) fern(nx, ny, a + s * 0.95, len * 0.3 * k, depth + 1)
          px = nx
          py = ny
        }
      }
      const rim = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.52)
      rim.addColorStop(0, 'rgba(235,243,255,0)')
      rim.addColorStop(1, 'rgba(235,243,255,.75)')
      ctx.fillStyle = rim
      ctx.fillRect(0, 0, w, h)
      const count = Math.round((w + h) / 46)
      for (let i = 0; i < count; i++) {
        const t = rand() * 2 * (w + h)
        const [x, y] = t < w ? [t, 0] : t < w + h ? [w, t - w] : t < 2 * w + h ? [t - w - h, h] : [0, t - 2 * w - h]
        const a = Math.atan2(h / 2 - y, w / 2 - x) + (rand() - 0.5) * 0.9
        const corner = Math.pow(Math.hypot((x - w / 2) / w, (y - h / 2) / h) * 1.42, 2)
        fern(x, y, a, (40 + rand() * 120) * (0.5 + corner), 0)
      }
    }
    draw()
    let id = 0
    const later = () => { clearTimeout(id); id = window.setTimeout(draw, 250) }
    addEventListener('resize', later)
    return () => { clearTimeout(id); removeEventListener('resize', later) }
  }, [])

  const amount = view === 'closing' ? 0 : Math.max(0, (snowfall - 0.62) / 0.38)
  return <canvas ref={ref} aria-hidden className="frost" style={{ opacity: amount * 0.85, transform: `scale(${1.14 - amount * 0.14})` }} />
}
