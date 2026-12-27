import { useState } from 'react'
import type { Settings } from '../../../shared/types'
import { Row, Switch } from '../ui'

type Props = { settings: Settings; save: (p: Partial<Settings>) => void }

export function Vocabulary({ settings, save }: Props) {
  const [word, setWord] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const words = settings.vocabulary
  const rules = settings.replacements

  const addWords = (e: React.FormEvent) => {
    e.preventDefault()
    const fresh = [...new Set(word.split(/[,\n]/).map((w) => w.trim()).filter((w) => w && !words.includes(w)))]
    if (fresh.length) save({ vocabulary: [...words, ...fresh] })
    setWord('')
  }
  const addRule = (e: React.FormEvent) => {
    e.preventDefault()
    if (!from.trim()) return
    const others = rules.filter((r) => r.from.toLowerCase() !== from.trim().toLowerCase())
    save({ replacements: [...others, { from: from.trim(), to: to.trim() }] })
    setFrom('')
    setTo('')
  }

  return (
    <>
      <h1>Vocabulary</h1>
      <section>
        <Row label="Fix names" note="Corrects well-known artists, apps and games, and your own words below, when they were written as they sound.">
          {(id) => <Switch id={id} on={settings.fixNames} onChange={(fixNames) => save({ fixNames })} />}
        </Row>
      </section>
      <section>
        <h2>Words to listen for</h2>
        <p className="lead">Names, brands and jargon. Dumi leans towards these spellings when it hears something close.</p>
        <form className="inline" onSubmit={addWords}>
          <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Kubernetes, Maria" aria-label="New words, separated by commas" />
          <button className="primary" disabled={!word.trim()}>Add</button>
        </form>
        {words.length > 0 && (
          <ul className="chips">
            {words.map((w) => (
              <li key={w}>{w}<button aria-label={`Remove ${w}`} onClick={() => save({ vocabulary: words.filter((x) => x !== w) })}>×</button></li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2>Always replace</h2>
        <p className="lead">When a word keeps coming out wrong, or to say something short and get something long, like “my email”.</p>
        <form className="inline" onSubmit={addRule}>
          <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="When I say" aria-label="When I say" />
          <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="Write" aria-label="Write" />
          <button className="primary" disabled={!from.trim()}>Add</button>
        </form>
        {rules.length > 0 && (
          <ul className="rules">
            {rules.map((r) => (
              <li key={r.from}>
                <span>{r.from}</span><span>{r.to || <em>nothing</em>}</span>
                <button className="quiet" onClick={() => save({ replacements: rules.filter((x) => x !== r) })}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
