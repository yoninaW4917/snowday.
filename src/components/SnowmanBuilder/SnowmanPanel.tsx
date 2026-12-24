import { useEffect, useState } from 'react'
import { audio } from '@/utilities/audio'
import { SnowCap } from '../ui/SnowCap'
import { defaultSpot, ITEMS, R_MAX, R_MIN, useSnowman, useTray } from './model'
import { savePostcard } from './postcard'
import { thumbnails } from './thumbnails'

export function useSnowmanHint() {
  const message = useTray((s) => s.message)
  const say = useTray((s) => s.say)
  const n = useSnowman((s) => s.stack.length)
  const finished = useSnowman((s) => s.finished)
  const worn = useSnowman((s) => s.worn.length)
  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => say(''), 4200)
    return () => clearTimeout(id)
  }, [message, say])
  if (message) return message
  if (n === 0) return 'Drag a snowball onto the ring. Roll it along the ground first to make it bigger.'
  if (n === 1) return 'Good base. Set the next one on top.'
  if (n === 2) return 'One more for the head.'
  if (finished) return 'It blinked. Tap your snowman to say hello.'
  if (!worn) return 'Now a face. Pull things off the shelf and put them wherever you like.'
  return 'Eyes and a nose will bring it to life. Drag anything to move it.'
}

export function SnowmanPanel() {
  const { balls, stack, selected, select, resize, stackBall, wear, reset } = useSnowman()
  const setItem = useTray((s) => s.setItem)
  const say = useTray((s) => s.say)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => {
      try { setThumbs(thumbnails()) } catch { /* no graphics right now: the tray keeps its labels */ }
    }, 30)
    return () => clearTimeout(id)
  }, [])

  const place = (item: string) => {
    const spot = defaultSpot(item)
    if (!spot) return say('It needs something to sit on. Stack a snowball first.')
    wear(item, spot.ball, spot.dir)
    audio.place()
  }
  const loose = [...balls].filter((b) => !stack.includes(b.id)).sort((a, b) => b.r - a.r)[0]
  const slotName = (id: number) => {
    const i = stack.indexOf(id)
    return i < 0 ? 'Loose snowball' : ['Bottom', 'Middle', 'Head'][i]
  }

  return (
    <div className="shelf-wrap">
      <div className="shelf-tools">
        <div className="sizer">
          <div role="radiogroup" aria-label="Snowball to resize" className="sizer-balls">
            {balls.map((b) => (
              <button key={b.id} role="radio" aria-checked={selected === b.id} aria-label={`${slotName(b.id)} ${b.id + 1}`} onClick={() => select(b.id)}>
                <i style={{ width: 12 + b.r * 19, height: 12 + b.r * 19 }} />
              </button>
            ))}
          </div>
          <label>
            <span>{slotName(selected)}</span>
            <input
              type="range" className="slider" min={R_MIN} max={R_MAX} step={0.01} value={balls[selected].r}
              aria-label={`Size of ${slotName(selected).toLowerCase()}`}
              onChange={(e) => { resize(selected, +e.target.value); audio.crunch(0.6) }}
            />
          </label>
        </div>
        <div className="row">
          {loose && <button className="btn quiet" onClick={() => { stackBall(loose.id); audio.place() }}>Stack for me</button>}
          <button
            className="btn" disabled={!stack.length || saving}
            onClick={async () => { setSaving(true); const ok = await savePostcard(); setSaving(false); say(ok ? 'Postcard saved to your downloads.' : 'The camera froze. Try once more.') }}
          >
            {saving ? 'Developing…' : 'Save a postcard'}
          </button>
          <button className="link" onClick={() => { reset(); audio.impact(0.8) }}>Start over</button>
        </div>
      </div>
      <div className="shelf">
        <SnowCap className="shelf-cap" />
        <ul className="tray" aria-label="Accessories. Drag onto the snowman, or press to place.">
          {ITEMS.map((it) => (
            <li key={it.id}>
              <button
                className="tray-item" aria-label={it.label} title={it.label}
                onPointerDown={(e) => { if (e.button === 0) setItem(it.id) }}
                onClick={() => place(it.id)}
                onContextMenu={(e) => e.preventDefault()}
              >
                {thumbs[it.id] && <img src={thumbs[it.id]} alt="" draggable={false} />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
