import { useState } from 'react'
import type { AppState, Settings } from '../../../shared/types'
import { errorText, Row, Switch, useLive } from '../ui'

export function Speech({ settings, state, save }: { settings: Settings; state: AppState; save: (p: Partial<Settings>) => void }) {
  const [models] = useLive(() => window.dumi.getModels(), ['models'])
  const [error, setError] = useState('')
  const act = (p: Promise<void>) => { setError(''); p.catch((e) => setError(errorText(e))) }
  const e = state.engine
  return (
    <>
      <h1>Speech model</h1>
      <p className="lead">The model turns sound into words, right here on your computer. Recordings are never uploaded or saved.</p>
      <section>
        <ul className="models">
          {models?.map((m) => {
            const chosen = settings.model === m.file
            return (
              <li key={m.file} className={chosen ? 'chosen' : ''}>
                <div>
                  <strong>{m.name}</strong> <small>{m.sizeMB} MB</small>
                  <p>{m.note}</p>
                </div>
                <div className="model-actions">
                  {m.progress !== null ? (
                    <><progress value={m.progress} /><span>{Math.round(m.progress * 100)}%</span><button className="quiet" onClick={() => void window.dumi.cancelDownload(m.file)}>Cancel</button></>
                  ) : !m.installed ? (
                    <button onClick={() => act(window.dumi.downloadModel(m.file))}>Download</button>
                  ) : chosen ? (
                    <span className="in-use">In use</span>
                  ) : (
                    <>
                      {!m.bundled && <button className="quiet" onClick={() => act(window.dumi.deleteModel(m.file))}>Delete</button>}
                      <button onClick={() => save({ model: m.file })}>Use</button>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      <section>
        <Row label="Use the graphics card" note="Much faster. Dumi switches to the processor by itself if the card cannot be used.">
          {(id) => <Switch id={id} on={settings.useGpu} onChange={(useGpu) => save({ useGpu })} />}
        </Row>
        <Row label="Engine" note={e.state === 'ready' ? `${e.detail} on ${e.device}${e.device === 'CPU' && e.detail === 'Turbo' ? '. This is slow without a graphics card, Small answers sooner.' : ''}` : e.state === 'starting' ? `Loading ${e.detail}` : e.detail || 'Stopped'}>
          {(id) => <button id={id} disabled={e.state === 'starting'} onClick={() => void window.dumi.restartEngine()}>Restart</button>}
        </Row>
      </section>
    </>
  )
}
