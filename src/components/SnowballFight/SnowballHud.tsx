import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef } from 'react'
import { useStore } from '@/state/store'
import { rng } from '@/utilities/math'
import { SnowCap } from '../ui/SnowCap'
import { ROUND, useGame } from './game'

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** Snow that hits the lens slides down and melts. */
function Splat() {
  const splat = useGame((s) => s.splat)
  const blobs = useMemo(() => {
    const r = rng(splat * 31 + 7)
    return Array.from({ length: 16 }, (_, i) => {
      const a = r() * 6.28
      const d = i === 0 ? 0 : 8 + r() * 24
      return { x: 50 + Math.cos(a) * d, y: 46 + Math.sin(a) * d * 0.9, s: i === 0 ? 30 : 3 + r() * 12 }
    })
  }, [splat])
  return (
    <AnimatePresence>
      {splat > 0 && (
        <motion.div key={splat} className="splat" aria-hidden initial={{ opacity: 1, scale: 0.7 }} animate={{ opacity: [1, 1, 0], scale: 1, y: [0, 8, 90] }} transition={{ duration: 2, times: [0, 0.35, 1], scale: { duration: 0.12 } }}>
          {blobs.map((b, i) => <i key={i} style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.s}vmin`, height: `${b.s}vmin` }} />)}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function SnowballHud() {
  const { phase, score, combo, time, hits, throws, newBest, popups, restart } = useGame()
  const best = useStore((s) => s.best)
  const again = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (phase === 'over') again.current?.focus({ preventScroll: true }) }, [phase])
  const left = Math.ceil(time)

  return (
    <>
      <Splat />
      <div className="popups" aria-hidden>
        <AnimatePresence>
          {popups.map((p) => (
            <motion.span
              key={p.id} data-big={p.big || undefined} style={{ left: `${p.x}%`, top: `${p.y}%` }}
              initial={{ y: 0, scale: 0.4, opacity: 0 }} animate={{ y: -56, scale: 1, opacity: 1 }} exit={{ opacity: 0, y: -80 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            >{p.text}</motion.span>
          ))}
        </AnimatePresence>
      </div>
      <div className="score">
        <SnowCap className="score-cap" />
        <motion.strong key={score} initial={{ scale: score ? 1.22 : 1 }} animate={{ scale: 1 }}>{score}</motion.strong>
        <span>{combo > 1 ? `${combo} in a row` : best ? `Best ${best}` : 'points'}</span>
      </div>
      <div className="clock" data-low={(phase === 'playing' && left <= 10) || undefined}>
        <svg viewBox="0 0 64 64" aria-hidden>
          <circle cx="32" cy="32" r="28" className="clock-track" />
          <circle cx="32" cy="32" r="28" className="clock-hand" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - time / ROUND} />
        </svg>
        <strong role="timer" aria-label={`${left} seconds left`}>{left}</strong>
      </div>
      {phase !== 'over' && <button className="btn quiet restart" onClick={restart}>Restart</button>}
      <AnimatePresence>
        {phase === 'over' && (
          <motion.section className="result" role="dialog" aria-label="Round over" initial={{ y: 60, opacity: 0, rotate: -2 }} animate={{ y: 0, opacity: 1, rotate: 0 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 17 }}>
            <SnowCap className="result-cap" seed={1} />
            <p className="serif">{newBest ? 'Your best round yet' : hits > 14 ? 'They will remember this' : 'Gloves off, cocoa on'}</p>
            <strong className="result-score">{score}</strong>
            <p className="serif">{plural(hits, 'hit')} from {plural(throws, 'throw')}{newBest ? '' : `. Best is ${best}.`}</p>
            <button ref={again} className="btn" onClick={restart}>Play again</button>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  )
}
