import { useEffect, useRef } from 'react'
import { isCalm } from '@/state/store'
import { quality } from '@/utilities/device'

interface Dust { x: number; y: number; vx: number; vy: number; r: number; life: number; span: number }

/** A small snowball for a cursor, shedding powder on a 2D canvas as it moves. */
export function Cursor() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const ball = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (quality.coarse) return
    const cv = canvas.current!
    const el = ball.current!
    const ctx = cv.getContext('2d')!
    const dust: Dust[] = []
    let raf = 0
    let lx = -1
    let ly = -1
    let prev = 0
    let roll = 0
    const resize = () => { cv.width = innerWidth; cv.height = innerHeight }
    resize()

    const frame = (now: number) => {
      const dt = Math.min(0.04, (now - prev) / 1000 || 0.016)
      prev = now
      ctx.clearRect(0, 0, cv.width, cv.height)
      for (let i = dust.length - 1; i >= 0; i--) {
        const d = dust[i]
        d.life -= dt
        if (d.life <= 0) { dust.splice(i, 1); continue }
        d.vy += 190 * dt
        d.vx *= 0.97
        d.x += d.vx * dt
        d.y += d.vy * dt
        const a = d.life / d.span
        ctx.globalAlpha = a * 0.9
        ctx.fillStyle = '#fff'
        ctx.shadowColor = 'rgba(70,105,175,.55)'
        ctx.shadowBlur = 3
        ctx.beginPath()
        ctx.arc(d.x, d.y, d.r * (0.5 + a * 0.5), 0, 6.283)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      raf = dust.length ? requestAnimationFrame(frame) : 0
    }

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      document.documentElement.classList.add('has-cursor')
      const overUi = (e.target as Element | null)?.closest?.('button, a, input, [role=slider], [data-hot]')
      document.documentElement.classList.toggle('over-ui', !!overUi)
      const dx = lx < 0 ? 0 : e.clientX - lx
      const dy = ly < 0 ? 0 : e.clientY - ly
      lx = e.clientX
      ly = e.clientY
      roll += dx * 1.6
      el.style.transform = `translate3d(${lx}px, ${ly}px, 0)`
      el.style.setProperty('--roll', `${roll}deg`)
      const speed = Math.hypot(dx, dy)
      if (speed > 7 && !isCalm() && dust.length < 90) {
        const n = Math.min(3, Math.ceil(speed / 22))
        for (let i = 0; i < n; i++) {
          const span = 0.35 + Math.random() * 0.5
          dust.push({ x: lx - dx * Math.random(), y: ly - dy * Math.random(), vx: dx * 1.4 + (Math.random() - 0.5) * 50, vy: dy * 0.8 - 20 - Math.random() * 40, r: 0.8 + Math.random() * 2.3, life: span, span })
        }
        if (!raf) raf = requestAnimationFrame(frame)
      }
    }
    const leave = () => document.documentElement.classList.remove('has-cursor')
    const down = () => el.classList.add('is-down')
    const up = () => el.classList.remove('is-down')
    addEventListener('pointermove', move, { passive: true })
    addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    addEventListener('resize', resize)
    document.documentElement.addEventListener('mouseleave', leave)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('resize', resize)
      document.documentElement.removeEventListener('mouseleave', leave)
      leave()
    }
  }, [])

  if (quality.coarse) return null
  return (
    <div aria-hidden className="cursor-layer">
      <canvas ref={canvas} />
      <div ref={ball} className="cursor"><i /></div>
    </div>
  )
}
