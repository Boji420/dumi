import { useState } from 'react'
import type { RefineStyle, Settings } from '../../../shared/types'
import { errorText, Row, Switch, useLive } from '../ui'

const STYLES: { id: RefineStyle; name: string; note: string }[] = [
  { id: 'clean', name: 'Clean', note: 'Removes “um” and false starts. Your words stay yours.' },
  { id: 'polished', name: 'Polished', note: 'Rewrites into clear, well-built sentences.' },
  { id: 'concise', name: 'Concise', note: 'Keeps the facts, drops the rest.' },
  { id: 'custom', name: 'Custom', note: 'Follows your own instruction.' },
]
const SUGGESTED = [
  { name: 'qwen2.5:3b', note: '1.9 GB, the best balance' },
  { name: 'gemma3:1b', note: '0.8 GB, light, changes your words more' },
  { name: 'gemma3:4b', note: '3.3 GB, needs a lot of free memory' },
]
const SAMPLE = 'um so I was thinking we should uh we should meet on thursday no wait friday at like 3 pm to go over the the budget'

export function Refine({ settings, save }: { settings: Settings; save: (p: Partial<Settings>) => void }) {
  const [status, reload] = useLive(() => window.dumi.ollamaStatus(), ['ollama', 'settings'])
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const [sample, setSample] = useState(SAMPLE)
  const [result, setResult] = useState<{ text: string; ms: number; error: string } | null>(null)
  const [testing, setTesting] = useState(false)
  const r = settings.refine
  const set = (p: Partial<Settings['refine']>) => save({ refine: { ...r, ...p } })

  // Turning it on should just work: take the best model that is already here.
  const enable = async (enabled: boolean) => {
    if (!enabled || r.model) return set({ enabled })
    let s = await window.dumi.ollamaStatus()
    if (!s.running && s.installed) s = await window.dumi.ollamaStart()
    const have = s.models.map((m) => m.name)
    set({ enabled, model: SUGGESTED.find((m) => have.includes(m.name))?.name ?? have[0] ?? '' })
    reload()
  }
  const start = async () => {
    setStarting(true)
    setError((await window.dumi.ollamaStart()).error)
    setStarting(false)
    reload()
  }
  const pull = async (model: string) => {
    setError('')
    try {
      await window.dumi.ollamaPull(model)
      setName('')
      if (!r.model) set({ model })
    } catch (e) {
      setError(errorText(e))
    }
  }
  const test = async () => {
    setTesting(true)
    setResult(await window.dumi.refineTest(sample))
    setTesting(false)
  }

  return (
    <>
      <h1>Refine</h1>
      <p className="lead">A second AI on this computer can tidy each dictation before it is written. It runs in Ollama, which is free. If it is slow or unavailable, you get the plain transcript.</p>

      <section>
        <Row label="Clean up every dictation with AI" note={r.enabled && !r.model ? 'Choose an AI model below first.' : undefined}>
          {(id) => <Switch id={id} on={r.enabled} onChange={(on) => void enable(on)} />}
        </Row>
        <Row label="Remove filler words" note="Takes out “um”, “you know” and doubled words. Works without the AI.">
          {(id) => <Switch id={id} on={settings.removeFillers} onChange={(removeFillers) => save({ removeFillers })} />}
        </Row>
        <fieldset className="styles">
          <legend>Style</legend>
          {STYLES.map((s) => (
            <label key={s.id}>
              <input type="radio" name="style" checked={r.style === s.id} onChange={() => set({ style: s.id })} />
              <strong>{s.name}</strong>
              <span>{s.note}</span>
            </label>
          ))}
        </fieldset>
        {r.style === 'custom' && (
          <textarea
            defaultValue={r.custom} onBlur={(e) => set({ custom: e.target.value })} rows={3} aria-label="Your instruction"
            placeholder="Rewrite as a friendly message to a client."
          />
        )}
      </section>

      <section>
        <h2>AI model</h2>
        {!status ? null : !status.running ? (
          <div className="notice">
            {status.installed ? <p>Ollama is installed but not running.</p> : (
              <p>This part is optional, dictation works without it. To use it: get the free Ollama app, install it, come back and press Check again, then download an AI model here. It needs about 3 GB of free memory.</p>
            )}
            {status.installed
              ? <button className="primary" disabled={starting} onClick={() => void start()}>{starting ? 'Starting' : 'Start Ollama'}</button>
              : <><button className="primary" onClick={() => void window.dumi.openOllamaSite()}>Get Ollama</button><button onClick={reload}>Check again</button></>}
          </div>
        ) : (
          <>
            {status.models.length > 0 && (
              <Row label="Model to use">
                {(id) => (
                  <select id={id} value={r.model} onChange={(e) => set({ model: e.target.value })}>
                    <option value="">Choose a model</option>
                    {r.model && !status.models.some((m) => m.name === r.model) && <option value={r.model}>{r.model} (missing)</option>}
                    {status.models.map((m) => <option key={m.name} value={m.name}>{m.name}, {(m.sizeMB / 1000).toFixed(1)} GB</option>)}
                  </select>
                )}
              </Row>
            )}
            {status.pull ? (
              <div className="progress-row">
                <span>Downloading {status.pull.name}</span>
                <progress value={status.pull.progress} />
                <span>{Math.round(status.pull.progress * 100)}%</span>
              </div>
            ) : (
              <>
                {SUGGESTED.filter((s) => !status.models.some((m) => m.name === s.name)).map((s) => (
                  <Row key={s.name} label={s.name} note={s.note}>
                    {(id) => <button id={id} onClick={() => void pull(s.name)}>Download</button>}
                  </Row>
                ))}
                <form className="inline" onSubmit={(e) => { e.preventDefault(); void pull(name) }}>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Another model from ollama.com" aria-label="Ollama model name" />
                  <button disabled={!name.trim()}>Download</button>
                </form>
              </>
            )}
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {status?.running && r.model && (
        <section>
          <h2>Try it</h2>
          <textarea value={sample} onChange={(e) => setSample(e.target.value)} rows={3} aria-label="Text to refine" />
          <div className="inline"><button className="primary" disabled={testing || !sample.trim()} onClick={() => void test()}>{testing ? 'Refining' : 'Refine this'}</button></div>
          {result && (result.error
            ? <p className="error" role="alert">{result.error}</p>
            : <blockquote>{result.text}<footer>{(result.ms / 1000).toFixed(1)} s</footer></blockquote>)}
        </section>
      )}
    </>
  )
}
