import '@fontsource-variable/geologica'
import '@fontsource-variable/onest'
import './main.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Settings } from '../../shared/types'
import { Dictate } from './pages/Dictate'
import { Preferences } from './pages/Preferences'
import { Refine } from './pages/Refine'
import { Speech } from './pages/Speech'
import { Vocabulary } from './pages/Vocabulary'
import { useLive } from './ui'

const PAGES = ['Dictate', 'Vocabulary', 'Refine', 'Speech model', 'Settings'] as const

function App() {
  const [page, setPage] = useState<(typeof PAGES)[number]>('Dictate')
  const [settings] = useLive(() => window.dumi.getSettings(), ['settings'])
  const [state] = useLive(() => window.dumi.getState(), ['state'])
  if (!settings || !state) return null
  const save = (p: Partial<Settings>) => void window.dumi.setSettings(p)
  const e = state.engine
  return (
    <div className="app">
      <nav aria-label="Pages">
        <div className="brand">Dumi</div>
        {PAGES.map((p) => <button key={p} aria-current={p === page ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>)}
        <div className={`engine ${e.state}`} role="status">
          {e.state === 'ready' ? <>Ready<small>{e.detail} on {e.device}</small></>
            : e.state === 'starting' ? <>Loading {e.detail}</>
              : <>{e.detail || 'Speech engine is off'}<button className="quiet" onClick={() => void window.dumi.restartEngine()}>Restart</button></>}
        </div>
      </nav>
      <main key={page}>
        {state.phase === 'error' && <div className="toast" role="alert">{state.message}</div>}
        {page === 'Dictate' && <Dictate settings={settings} state={state} save={save} />}
        {page === 'Vocabulary' && <Vocabulary settings={settings} save={save} />}
        {page === 'Refine' && <Refine settings={settings} save={save} />}
        {page === 'Speech model' && <Speech settings={settings} state={state} save={save} />}
        {page === 'Settings' && <Preferences settings={settings} state={state} save={save} />}
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
