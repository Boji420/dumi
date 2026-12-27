import { useCallback, useEffect, useId, useState, type ReactNode } from 'react'
import type { Api } from '../../shared/types'

/** Loads a value from the main process and reloads it whenever that side says it changed. */
export function useLive<T>(load: () => Promise<T>, channels: Parameters<Api['on']>[0][]): [T | null, () => void] {
  const [value, set] = useState<T | null>(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(() => void load().then(set), [])
  useEffect(() => {
    reload()
    const off = channels.map((c) => window.dumi.on(c, reload))
    return () => off.forEach((f) => f())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload])
  return [value, reload]
}

export const errorText = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '')

export function Row({ label, note, children }: { label: string; note?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="row">
      <div className="row-text">
        <label htmlFor={id}>{label}</label>
        {note && <p>{note}</p>}
      </div>
      <div className="row-control">{children(id)}</div>
    </div>
  )
}

export function Switch({ id, on, onChange }: { id: string; on: boolean; onChange: (v: boolean) => void }) {
  return <button id={id} type="button" role="switch" aria-checked={on} className="switch" onClick={() => onChange(!on)}><i /></button>
}

const NAMED: Record<string, string> = {
  ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', '+': 'Plus',
}

/** Click, press the keys, done. Backspace clears it. */
export function ShortcutField({ id, value, bad, onChange }: { id: string; value: string; bad: boolean; onChange: (v: string) => void }) {
  const [listening, setListening] = useState(false)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!listening) return
    if (e.key === 'Tab') return setListening(false)
    e.preventDefault()
    if (e.key === 'Escape') return setListening(false)
    if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey) {
      setListening(false)
      return onChange('')
    }
    if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return
    // The physical key, so a Cyrillic layout records the same shortcut as a Latin one.
    const key = /^Key([A-Z])$/.exec(e.code)?.[1] ?? /^Digit(\d)$/.exec(e.code)?.[1] ?? (/^F\d+$/.test(e.key) ? e.key : NAMED[e.key] ?? '')
    const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean)
    if (!key || (!mods.length && !/^F\d+$/.test(key))) return
    setListening(false)
    onChange([...mods, key].join('+'))
  }
  return (
    <button
      id={id} type="button" className={`shortcut${bad ? ' bad' : ''}`} onClick={() => setListening(true)} onKeyDown={onKeyDown}
      onBlur={() => setListening(false)}
    >
      {listening ? 'Press the keys' : value ? value.replace('Control', 'Ctrl').replace('Super', 'Win').split('+').join(' + ') : 'Not set'}
    </button>
  )
}

export function Voiceprint({ peaks, className = '' }: { peaks: number[]; className?: string }) {
  if (!peaks.length) return null
  const w = peaks.length * 4
  return (
    <svg className={`voiceprint ${className}`} viewBox={`0 0 ${w} 40`} preserveAspectRatio="none" aria-hidden>
      <path
        d={peaks.map((p, i) => { const h = Math.max(0.6, (p / 100) * 18); return `M${i * 4 + 2} ${20 - h}V${20 + h}` }).join('')}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
