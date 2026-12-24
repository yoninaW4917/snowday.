import { useRef, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { motion } from 'framer-motion'
import { DEFAULT_WEATHER, useStore, type TimeOfDay } from '@/state/store'
import { audio } from '@/utilities/audio'
import { clamp } from '@/utilities/math'
import { env } from '../WinterEnvironment/env'
import { SnowCap } from '../ui/SnowCap'

const PRESETS = [
  { id: 'light', label: 'Light snow', w: { snowfall: 0.3, windPower: 0.14, fog: 0.15 } },
  { id: 'heavy', label: 'Heavy snow', w: { snowfall: 0.66, windPower: 0.32, fog: 0.4 } },
  { id: 'blizzard', label: 'Blizzard', w: { snowfall: 1, windPower: 1, fog: 0.7 } },
] as const

const TIMES: { id: TimeOfDay; label: string; a: number }[] = [
  { id: 'morning', label: 'Morning', a: 162 },
  { id: 'day', label: 'Daytime', a: 114 },
  { id: 'sunset', label: 'Sunset', a: 66 },
  { id: 'night', label: 'Night', a: 18 },
]

const COMPASS = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east']
const heading = (r: number) => COMPASS[((Math.round((r / (Math.PI * 2)) * 8) % 8) + 8) % 8]
const strength = (p: number) => (p < 0.05 ? 'Still' : p < 0.25 ? 'A breath' : p < 0.5 ? 'Breezy' : p < 0.8 ? 'Strong' : 'Howling')

/** Wind dial: drag anywhere on the face. Angle is direction, reach is strength. */
function WindDial() {
  const dir = useStore((s) => s.windDir)
  const power = useStore((s) => s.windPower)
  const set = useStore((s) => s.setWeather)
  const ref = useRef<HTMLDivElement>(null)

  const steer = (e: RPointerEvent) => {
    const b = ref.current!.getBoundingClientRect()
    const x = e.clientX - b.left - b.width / 2
    const y = e.clientY - b.top - b.height / 2
    set({ windDir: Math.atan2(-y, x), windPower: clamp(Math.hypot(x, y) / (b.width * 0.4)) })
  }
  const key = (e: KeyboardEvent) => {
    const turn = Math.PI / 12
    const patch =
      e.key === 'ArrowLeft' ? { windDir: dir + turn }
      : e.key === 'ArrowRight' ? { windDir: dir - turn }
      : e.key === 'ArrowUp' ? { windPower: clamp(power + 0.08) }
      : e.key === 'ArrowDown' ? { windPower: clamp(power - 0.08) } : null
    if (!patch) return
    e.preventDefault()
    set(patch)
  }
  const len = 14 + power * 27
  const tx = 60 + Math.cos(dir) * len
  const ty = 60 - Math.sin(dir) * len
  return (
    <div className="instrument">
      <div
        ref={ref}
        className="dial"
        role="slider"
        tabIndex={0}
        aria-label="Wind. Left and right arrows turn it, up and down change strength."
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(power * 100)}
        aria-valuetext={`${strength(power)}, blowing ${heading(dir)}`}
        onKeyDown={key}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); steer(e); audio.tap() }}
        onPointerMove={(e) => e.buttons && steer(e)}
      >
        <svg viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="56" className="dial-face" />
          {[14, 27.5, 41].map((r) => <circle key={r} cx="60" cy="60" r={r} className="dial-ring" />)}
          {Array.from({ length: 32 }, (_, i) => {
            const a = (i / 32) * Math.PI * 2
            const l = i % 8 === 0 ? 8 : i % 4 === 0 ? 5.5 : 3
            return <line key={i} x1={60 + Math.cos(a) * 53} y1={60 + Math.sin(a) * 53} x2={60 + Math.cos(a) * (53 - l)} y2={60 + Math.sin(a) * (53 - l)} className="dial-tick" />
          })}
          <line x1="60" y1="60" x2={tx} y2={ty} className="dial-needle" />
          <line x1="60" y1="60" x2={60 - Math.cos(dir) * 11} y2={60 + Math.sin(dir) * 11} className="dial-needle" />
          <circle cx="60" cy="60" r="4.5" className="dial-hub" />
          <circle cx={tx} cy={ty} r="8" className="dial-knob" />
        </svg>
      </div>
      <p className="instrument-label">Wind<span>{strength(power)}</span></p>
    </div>
  )
}

/** The day as an arc. Drag the sun across it, or pick a station. */
function SkyArc() {
  const time = useStore((s) => s.time)
  const set = useStore((s) => s.setWeather)
  const svg = useRef<SVGSVGElement>(null)
  const at = (deg: number) => [100 + Math.cos((deg * Math.PI) / 180) * 80, 92 - Math.sin((deg * Math.PI) / 180) * 72] as const
  const now = TIMES.find((t) => t.id === time)!
  const [kx, ky] = at(now.a)
  const pick = (id: TimeOfDay) => {
    if (id === useStore.getState().time) return
    set({ time: id })
    audio.tap()
  }
  const steer = (e: RPointerEvent) => {
    const b = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - b.left) / b.width) * 200 - 100
    const y = 92 - ((e.clientY - b.top) / b.height) * 104
    const deg = (Math.atan2(Math.max(y, 0), x) * 180) / Math.PI
    pick(TIMES.reduce((a, t) => (Math.abs(t.a - deg) < Math.abs(a.a - deg) ? t : a)).id)
  }
  return (
    <div className="instrument sky-arc">
      <div className="arc-wrap">
        <svg
          ref={svg}
          viewBox="0 0 200 104"
          aria-hidden
          data-hot
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); steer(e) }}
          onPointerMove={(e) => e.buttons && steer(e)}
        >
          <path d="M20 92A80 72 0 0 1 180 92" className="arc-line" />
          <line x1="6" y1="92" x2="194" y2="92" className="arc-ground" />
          <path d="M58 92l14-19 9 11 11-17 17 25z M112 92l12-14 14 14z" className="arc-hills" />
          {TIMES.map((t) => { const [x, y] = at(t.a); return <circle key={t.id} cx={x} cy={y} r="3" className="arc-stop" /> })}
          <motion.g initial={false} animate={{ x: kx, y: ky }} transition={{ type: 'spring', stiffness: 120, damping: 15 }}>
            {time === 'night' ? (
              <path d="M4.5-11.5A12 12 0 1 0 11.5 4.5 9.5 9.5 0 0 1 4.5-11.5Z" className="arc-moon" />
            ) : (
              <>
                {Array.from({ length: 10 }, (_, i) => <line key={i} x1="0" y1="-14" x2="0" y2="-18" transform={`rotate(${i * 36})`} className={`arc-ray ${time}`} />)}
                <circle r="11" className={`arc-sun ${time}`} />
              </>
            )}
          </motion.g>
        </svg>
      </div>
      <div className="arc-times" role="radiogroup" aria-label="Time of day">
        {TIMES.map((t) => (
          <button key={t.id} role="radio" aria-checked={t.id === time} onClick={() => pick(t.id)}>{t.label}</button>
        ))}
      </div>
    </div>
  )
}

/** Vertical glass tubes that fill with snow or mist. */
function Tube({ label, value, onChange, kind, word }: { label: string; value: number; onChange: (v: number) => void; kind: 'snow' | 'mist'; word: string }) {
  return (
    <label className={`instrument tube ${kind}`}>
      <span className="tube-glass">
        <span className="tube-fill" style={{ height: `${8 + value * 92}%` }}><i /></span>
        <span className="tube-marks" />
        <input
          type="range" min={0} max={1} step={0.01} value={value}
          aria-label={label} aria-valuetext={word}
          onChange={(e) => onChange(+e.target.value)}
        />
      </span>
      <span className="instrument-label">{label}<span>{word}</span></span>
    </label>
  )
}

export function WeatherPanel() {
  const { snowfall, fog, windPower, setWeather } = useStore()
  const preset = PRESETS.find((p) => Math.abs(p.w.snowfall - snowfall) < 0.02 && Math.abs(p.w.windPower - windPower) < 0.02)?.id

  const gust = () => {
    env.gust = 1.6
    env.windPower = Math.min(1.5, env.windPower + 0.9)
    const d = useStore.getState().windDir
    env.wind.x += Math.cos(d) * 1.1
    env.wind.y -= Math.sin(d) * 1.1
    audio.travel()
  }

  return (
    <div className="machine">
      <SnowCap seed={1} className="machine-cap" />
      <div className="machine-row">
        <WindDial />
        <SkyArc />
        <div className="tubes">
          <Tube label="Snow" kind="snow" value={snowfall} word={snowfall < 0.04 ? 'None' : snowfall < 0.5 ? 'Light' : snowfall < 0.85 ? 'Heavy' : 'Blizzard'} onChange={(v) => setWeather({ snowfall: v })} />
          <Tube label="Fog" kind="mist" value={fog} word={fog < 0.1 ? 'Clear' : fog < 0.5 ? 'Hazy' : 'Thick'} onChange={(v) => setWeather({ fog: v })} />
        </div>
      </div>
      <div className="machine-keys">
        <div role="group" aria-label="Snowfall presets" className="keys">
          {PRESETS.map((p) => (
            <button key={p.id} className="key" aria-pressed={preset === p.id} onClick={() => { setWeather(p.w); audio.tap() }}>{p.label}</button>
          ))}
        </div>
        <button className="btn" onClick={gust}>Send a gust</button>
        <button className="link" onClick={() => { setWeather(DEFAULT_WEATHER); audio.tap() }}>Reset the weather</button>
      </div>
    </div>
  )
}
