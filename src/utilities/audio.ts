import { useStore } from '@/state/store'
import { clamp } from './math'

/**
 * Every sound in SNOWDAY is synthesised: filtered noise for wind and snow,
 * detuned sines for the glassy UI notes. Nothing is created until the visitor
 * has both interacted and switched sound on.
 */
const PENTATONIC = [523.25, 587.33, 698.46, 783.99, 880, 1046.5, 1174.66, 1396.91]

class WinterAudio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private reverb!: ConvolverNode
  private noise!: AudioBuffer
  private windGain!: GainNode
  private windFilter!: BiquadFilterNode
  private whistleGain!: GainNode
  private hushGain!: GainNode
  private musicTimer = 0
  private lastCrunch = 0

  /** Call from a user gesture, or when the preference changes. */
  sync(enabled: boolean) {
    if (enabled && !this.ctx) this.build()
    if (!this.ctx) return
    if (enabled) void this.ctx.resume()
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setTargetAtTime(enabled ? 0.8 : 0, now, enabled ? 0.6 : 0.12)
    clearTimeout(this.musicTimer)
    if (enabled) this.scheduleMusic()
    else setTimeout(() => !useStore.getState().sound && this.ctx?.suspend(), 700)
  }

  private get live() {
    return this.ctx && useStore.getState().sound ? this.ctx : null
  }

  private build() {
    const ctx = (this.ctx = new AudioContext())
    this.master = ctx.createGain()
    this.master.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    this.master.connect(limiter).connect(ctx.destination)

    this.noise = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = this.noise.getChannelData(c)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }

    const impulse = ctx.createBuffer(2, ctx.sampleRate * 2.8, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = impulse.getChannelData(c)
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2)
    }
    this.reverb = ctx.createConvolver()
    this.reverb.buffer = impulse
    const wet = ctx.createGain()
    wet.gain.value = 0.35
    this.reverb.connect(wet).connect(this.master)

    // Low body of the wind, slowly breathing.
    this.windGain = ctx.createGain()
    this.windGain.gain.value = 0.1
    this.windFilter = ctx.createBiquadFilter()
    this.windFilter.type = 'lowpass'
    this.windFilter.frequency.value = 320
    this.loop(0.7).connect(this.windFilter).connect(this.windGain).connect(this.master)
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.09
    const depth = ctx.createGain()
    depth.gain.value = 110
    lfo.connect(depth).connect(this.windFilter.frequency)
    lfo.start()

    // A thin whistle that only appears when it blows hard.
    this.whistleGain = ctx.createGain()
    this.whistleGain.gain.value = 0
    const whistle = ctx.createBiquadFilter()
    whistle.type = 'bandpass'
    whistle.frequency.value = 820
    whistle.Q.value = 14
    depth.connect(whistle.frequency)
    this.loop(1).connect(whistle).connect(this.whistleGain).connect(this.master)

    // Snowfall hush: barely-there high air.
    this.hushGain = ctx.createGain()
    this.hushGain.gain.value = 0.006
    const hush = ctx.createBiquadFilter()
    hush.type = 'highpass'
    hush.frequency.value = 5200
    this.loop(0.9).connect(hush).connect(this.hushGain).connect(this.master)
  }

  private loop(rate: number) {
    const src = this.ctx!.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    src.playbackRate.value = rate
    src.start(0, Math.random() * 3)
    return src
  }

  /** Follow the live weather. */
  weather(wind: number, snow: number) {
    const ctx = this.live
    if (!ctx) return
    const t = ctx.currentTime
    this.windGain.gain.setTargetAtTime(0.06 + wind * 0.5, t, 0.5)
    this.whistleGain.gain.setTargetAtTime(Math.pow(clamp(wind), 2.5) * 0.5, t, 0.6)
    this.hushGain.gain.setTargetAtTime(0.003 + snow * 0.016, t, 0.5)
  }

  private burst(o: { type: BiquadFilterType; from: number; to: number; q?: number; gain: number; attack?: number; decay: number; wet?: boolean }) {
    const ctx = this.live
    if (!ctx) return
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = o.type
    f.Q.value = o.q ?? 0.8
    f.frequency.setValueAtTime(o.from, t)
    f.frequency.exponentialRampToValueAtTime(o.to, t + o.decay)
    const g = ctx.createGain()
    const attack = o.attack ?? 0.004
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(o.gain, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + o.decay)
    src.connect(f).connect(g)
    g.connect(this.master)
    if (o.wet) g.connect(this.reverb)
    src.start(t, Math.random() * 3)
    src.stop(t + attack + o.decay + 0.05)
  }

  private bell(freq: number, gain: number, decay = 1.1, delay = 0) {
    const ctx = this.live
    if (!ctx) return
    const t = ctx.currentTime + delay
    for (const [ratio, level] of [[1, 1], [2.01, 0.32], [4.8, 0.09]]) {
      const osc = ctx.createOscillator()
      osc.frequency.value = freq * ratio
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(gain * level, t + 0.006)
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay / ratio ** 0.5)
      osc.connect(g)
      g.connect(this.master)
      g.connect(this.reverb)
      osc.start(t)
      osc.stop(t + decay + 0.1)
    }
  }

  hover = () => this.bell(PENTATONIC[5], 0.012, 0.3)
  tap = () => this.bell(PENTATONIC[2 + Math.floor(Math.random() * 3)], 0.05, 0.6)
  throw = () => this.burst({ type: 'bandpass', from: 500, to: 1900, q: 1.4, gain: 0.35, attack: 0.05, decay: 0.24 })
  impact = (hard = 1) => {
    this.burst({ type: 'lowpass', from: 1500, to: 160, gain: 0.6 * hard, decay: 0.2 })
    this.burst({ type: 'highpass', from: 2600, to: 5200, gain: 0.09 * hard, decay: 0.32 })
  }
  /** Compressing snow; self-throttled so it can be called every frame while dragging. */
  crunch = (amount = 1) => {
    const now = performance.now()
    if (now - this.lastCrunch < 70) return
    this.lastCrunch = now
    this.burst({ type: 'bandpass', from: 900 + Math.random() * 900, to: 500, q: 1.6, gain: 0.16 * clamp(amount, 0.2, 1.4), decay: 0.09 })
  }
  place = () => {
    this.burst({ type: 'lowpass', from: 900, to: 140, gain: 0.4, decay: 0.14 })
    this.bell(PENTATONIC[3], 0.03, 0.5)
  }
  score = (step = 0) => {
    this.bell(PENTATONIC[Math.min(step, 5)], 0.08, 0.9)
    this.bell(PENTATONIC[Math.min(step + 2, 7)], 0.06, 0.9, 0.07)
  }
  travel = () => {
    this.burst({ type: 'bandpass', from: 260, to: 1200, q: 0.7, gain: 0.16, attack: 0.7, decay: 1.2, wet: true })
    ;[0, 2, 3, 5, 7].forEach((n, i) => this.bell(PENTATONIC[n], 0.026, 1.8, 0.16 + i * 0.11))
  }
  cheer = () => [0, 2, 4, 5, 7].forEach((n, i) => this.bell(PENTATONIC[n], 0.06, 1.4, i * 0.09))
  shake = (amount: number) => this.burst({ type: 'highpass', from: 3200, to: 1800, gain: 0.05 * clamp(amount, 0.2, 1.4), attack: 0.03, decay: 0.3, wet: true })

  /** Sparse music-box phrases, never quite repeating. */
  private scheduleMusic() {
    this.musicTimer = window.setTimeout(() => {
      if (!this.live) return
      const start = Math.floor(Math.random() * 4)
      const steps = 2 + Math.floor(Math.random() * 3)
      for (let i = 0; i < steps; i++) {
        const n = clamp(start + Math.round(Math.random() * 4 - 1.5), 0, 7)
        this.bell(PENTATONIC[n] / 2, 0.028, 3.2, i * (0.42 + Math.random() * 0.2))
      }
      this.scheduleMusic()
    }, 3500 + Math.random() * 5000)
  }
}

export const audio = new WinterAudio()
