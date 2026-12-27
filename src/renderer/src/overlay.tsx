import '@fontsource-variable/onest'
import './overlay.css'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { OverlayState } from '../../shared/types'
import { micError, Recorder } from './recorder'

const recorder = new Recorder(() => window.overlay.error('The microphone was disconnected.'))
let session = 0
let sounds = true

function blip(from: number, to: number) {
  if (!sounds) return
  const ctx = new AudioContext()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const t = ctx.currentTime
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + 0.09)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.05, t + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + 0.14)
  osc.onended = () => void ctx.close()
}

window.overlay.onStart((o) => {
  sounds = o.sounds
  const mine = ++session
  recorder.start(o.micId).then(
    () => { if (mine === session) blip(420, 640) },
    (e: Error) => { if (mine === session) window.overlay.error(micError(e)) },
  )
})
window.overlay.onStop(async ({ discard }) => {
  session++
  const rec = await recorder.stop(discard)
  if (rec) {
    window.overlay.data(rec)
    blip(640, 420)
  }
})

const BARS = 40

/** The live voice, newest sound on the right, drawn as one ink stroke. */
function Wave({ live }: { live: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const history = useRef<number[]>(Array(BARS).fill(0))
  useEffect(() => {
    const c = canvas.current!
    const g = c.getContext('2d')!
    const scale = window.devicePixelRatio || 1
    c.width = 132 * scale
    c.height = 32 * scale
    g.scale(scale, scale)
    g.strokeStyle = '#ffffff'
    g.lineCap = 'round'
    g.lineWidth = 2
    if (live) history.current.fill(0)
    let frame = 0
    let last = 0
    const draw = (t: number) => {
      frame = requestAnimationFrame(draw)
      if (t - last < 33) return
      last = t
      const h = history.current
      h.push(live ? Math.min(1, Math.sqrt(recorder.level * 1.5)) : 0.16 + 0.14 * Math.sin(t / 130))
      h.shift()
      g.clearRect(0, 0, 132, 32)
      g.beginPath()
      h.forEach((v, i) => {
        const x = 2 + i * (128 / (BARS - 1))
        const y = Math.max(0.5, v * 14)
        g.moveTo(x, 16 - y)
        g.lineTo(x, 16 + y)
      })
      g.stroke()
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [live])
  return <canvas ref={canvas} className="wave" aria-hidden />
}

function Timer() {
  const [s, set] = useState(0)
  useEffect(() => {
    const t0 = Date.now()
    const id = setInterval(() => set(Math.floor((Date.now() - t0) / 1000)), 250)
    return () => clearInterval(id)
  }, [])
  return <span className="time">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
}

const LABEL: Partial<Record<OverlayState['phase'], string>> = { transcribing: 'Writing', refining: 'Refining', inserting: 'Inserting' }

function Overlay() {
  const [s, set] = useState<OverlayState>({ phase: 'idle', message: '', hint: '' })
  useEffect(() => {
    // While fading out, keep showing what was there.
    window.overlay.onState((n) => set((old) => (n.phase === 'idle' ? { ...old, phase: 'idle' } : n)))
  }, [])
  const recording = s.phase === 'recording'
  const waiting = s.phase in LABEL
  return (
    <div className={`pill ${s.phase}`} role="status">
      {(recording || waiting) && <Wave live={recording} />}
      {recording && <Timer />}
      {recording && <span className="hint">{s.hint}</span>}
      {waiting && <span>{LABEL[s.phase]}</span>}
      {!recording && !waiting && <span>{s.message}</span>}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Overlay />)
