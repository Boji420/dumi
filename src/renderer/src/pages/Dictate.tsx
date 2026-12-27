import { useState } from 'react'
import { HOLD_KEYS, TURBO, type AppState, type HistoryItem, type Settings } from '../../../shared/types'
import { errorText, useLive, Voiceprint } from '../ui'

const day = (t: number) => {
  const d = new Date(t)
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5)
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <button className="quiet" onClick={() => { void window.dumi.copy(text); setDone(true); setTimeout(() => setDone(false), 1200) }}>
      {done ? 'Copied' : 'Copy'}
    </button>
  )
}

function Item({ h }: { h: HistoryItem }) {
  const [original, setOriginal] = useState(false)
  return (
    <li className="item">
      <div className="item-meta">
        <time>{new Date(h.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</time>
        <span title={h.app}>{h.app}</span>
      </div>
      <p>{original ? h.raw : h.text}</p>
      <div className="item-actions">
        {h.raw !== h.text && <button className="quiet" onClick={() => setOriginal(!original)}>{original ? 'Show result' : 'Show original'}</button>}
        <CopyButton text={original ? h.raw : h.text} />
        <button className="quiet" onClick={() => void window.dumi.deleteHistory(h.id)}>Delete</button>
      </div>
    </li>
  )
}

/** Shown once, on computers whose graphics card is quick enough. */
function TurboOffer({ save }: { save: (p: Partial<Settings>) => void }) {
  const [models] = useLive(() => window.dumi.getModels(), ['models'])
  const [error, setError] = useState('')
  const turbo = models?.find((m) => m.file === TURBO)
  if (!turbo) return null
  const get = async () => {
    setError('')
    try {
      if (!turbo.installed) await window.dumi.downloadModel(TURBO)
      // Cancelling ends the download without an error, so look before switching.
      if ((await window.dumi.getModels()).find((m) => m.file === TURBO)?.installed) save({ model: TURBO, setup: 'done' })
    } catch (e) {
      setError(errorText(e))
    }
  }
  return (
    <div className="notice offer">
      <p>
        <strong>This computer can run Turbo.</strong> It makes far fewer mistakes, above all outside English. One free download of {turbo.sizeMB} MB.
        {error && <span className="error" role="alert"> {error}</span>}
      </p>
      {turbo.progress !== null ? (
        <><progress value={turbo.progress} /><span>{Math.round(turbo.progress * 100)}%</span><button onClick={() => void window.dumi.cancelDownload(TURBO)}>Cancel</button></>
      ) : (
        <><button className="primary" onClick={() => void get()}>{turbo.installed ? 'Use Turbo' : 'Download'}</button><button onClick={() => save({ setup: 'done' })}>Not now</button></>
      )}
    </div>
  )
}

export function Dictate({ settings, state, save }: { settings: Settings; state: AppState; save: (p: Partial<Settings>) => void }) {
  const [history] = useLive(() => window.dumi.getHistory(), ['history'])
  if (!history) return null
  const hold = HOLD_KEYS.find((k) => k.vk && k.vk === settings.holdKey)?.label
  const toggle = settings.toggleShortcut.replace('Control', 'Ctrl').split('+').join(' + ')
  const [last, ...rest] = history
  const recording = state.phase === 'recording'
  const busy = ['transcribing', 'refining', 'inserting'].includes(state.phase)
  const groups = rest.reduce<[string, HistoryItem[]][]>((g, h) => {
    const d = day(h.at)
    if (g.at(-1)?.[0] === d) g.at(-1)![1].push(h)
    else g.push([d, [h]])
    return g
  }, [])

  return (
    <>
      {settings.setup === 'offer-turbo' && <TurboOffer save={save} />}
      <section className="hero">
        {last ? (
          <>
            <Voiceprint key={last.id} peaks={last.peaks} className="hero-print" />
            <h1 className={last.text.length > 220 ? 'long' : last.text.length > 56 ? 'medium' : ''}>{last.text}</h1>
            <div className="hero-foot">
              <span>{day(last.at)}, {new Date(last.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>
              {last.app && <span>{last.app}</span>}
              <span>{last.seconds.toFixed(1)} s spoken, {(last.processMs / 1000).toFixed(1)} s to write</span>
              <span>{last.refined ? 'Cleaned up by AI' : 'AI clean-up off or skipped'}</span>
              <CopyButton text={last.text} />
              <button className="quiet" onClick={() => void window.dumi.deleteHistory(last.id)}>Delete</button>
            </div>
          </>
        ) : (
          <h1>{hold ? `Hold ${hold.replace(' ', '\u00a0')} and talk.` : toggle ? `Press ${toggle} and talk.` : 'Set a key to start talking.'}</h1>
        )}
      </section>

      <div className="dictate-bar">
        <button className="primary" disabled={busy} onClick={() => void window.dumi.toggleNote()}>
          {recording ? 'Finish note' : busy ? 'Writing' : 'Record a note'}
        </button>
        <p>
          {last && hold && <>Hold <kbd>{hold}</kbd> in any app to write there. </>}
          {!last && 'Let go, and the words appear wherever your cursor is. '}
          {hold && toggle && <>For hands-free, press <kbd>{toggle}</kbd> to start and stop.</>}
        </p>
      </div>

      {groups.map(([d, items]) => (
        <section key={d} className="day">
          <h2>{d}</h2>
          <ul>{items.map((h) => <Item key={h.id} h={h} />)}</ul>
        </section>
      ))}
    </>
  )
}
