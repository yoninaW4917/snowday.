import { Component, useEffect, useState, type ReactNode } from 'react'

/** Can this page draw right now? Browsers refuse for a while after a GPU reset. */
export function canDraw() {
  const gl = document.createElement('canvas').getContext('webgl2')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!gl
}

/** Contains a failed WebGL start so it can't take the interface down with it. Other errors pass through. */
export class GraphicsBoundary extends Component<{ onFail: () => void; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    if (/webgl/i.test(error.message)) this.props.onFail()
  }
  render() {
    const { error } = this.state
    if (error && !/webgl/i.test(error.message)) throw error
    return error ? null : this.props.children
  }
}

const RETRY_MS = 5000
const GIVE_UP = 36 // about three minutes; browsers lift the block sooner than that

/** Shown while there is no graphics context. Keeps trying, so nobody has to reload. */
export function Asleep({ onWake }: { onWake: () => void }) {
  const [tries, setTries] = useState(0)
  const stuck = tries >= GIVE_UP
  const attempt = () => {
    if (canDraw()) onWake()
    else setTries((n) => n + 1)
  }
  useEffect(() => {
    if (stuck) return
    const id = setTimeout(attempt, tries ? RETRY_MS : 1200)
    return () => clearTimeout(id)
  }, [tries, stuck]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="stage-lost" role="status">
      <p>{stuck ? 'This browser can’t draw the valley right now. Restarting it usually helps.' : 'The graphics card dozed off. Waking it up…'}</p>
      <button className="btn" onClick={attempt}>Try now</button>
    </div>
  )
}
