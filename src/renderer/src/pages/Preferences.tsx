import { useEffect, useState } from 'react'
import { HOLD_KEYS, type AppState, type Settings } from '../../../shared/types'
import { Row, ShortcutField, Switch } from '../ui'

const LANGUAGES = [
  ['auto', 'Detect automatically'], ['en', 'English'], ['bg', 'Български'], ['de', 'Deutsch'], ['es', 'Español'], ['fr', 'Français'],
  ['it', 'Italiano'], ['pt', 'Português'], ['ru', 'Русский'], ['uk', 'Українська'], ['ro', 'Română'], ['el', 'Ελληνικά'], ['tr', 'Türkçe'],
  ['pl', 'Polski'], ['nl', 'Nederlands'], ['sr', 'Српски'], ['mk', 'Македонски'], ['ja', '日本語'], ['zh', '中文'],
]

export function Preferences({ settings: s, state, save }: { settings: Settings; state: AppState; save: (p: Partial<Settings>) => void }) {
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const [confirming, setConfirming] = useState(false)
  useEffect(() => {
    const load = () => void navigator.mediaDevices.enumerateDevices().then((d) =>
      setMics(d.filter((x) => x.kind === 'audioinput' && x.deviceId !== 'default' && x.deviceId !== 'communications')))
    load()
    navigator.mediaDevices.addEventListener('devicechange', load)
    return () => navigator.mediaDevices.removeEventListener('devicechange', load)
  }, [])
  const taken = (a: string) => (state.shortcutErrors.includes(a) ? 'Another app already uses these keys. Choose different ones.' : undefined)

  return (
    <>
      <h1>Settings</h1>
      <section>
        <h2>Keys</h2>
        <Row label="Hold to talk" note="Hold while speaking, let go to insert.">
          {(id) => (
            <select id={id} value={s.holdKey} onChange={(e) => save({ holdKey: Number(e.target.value) })}>
              {HOLD_KEYS.map((k) => <option key={k.vk} value={k.vk}>{k.label}</option>)}
            </select>
          )}
        </Row>
        <Row label="Start and stop" note={taken(s.toggleShortcut) ?? 'Press once to start, again to insert. Esc cancels.'}>
          {(id) => <ShortcutField id={id} value={s.toggleShortcut} bad={!!taken(s.toggleShortcut)} onChange={(toggleShortcut) => save({ toggleShortcut })} />}
        </Row>
        <Row label="Insert the last dictation again" note={taken(s.pasteLastShortcut)}>
          {(id) => <ShortcutField id={id} value={s.pasteLastShortcut} bad={!!taken(s.pasteLastShortcut)} onChange={(pasteLastShortcut) => save({ pasteLastShortcut })} />}
        </Row>
      </section>
      <section>
        <h2>Voice</h2>
        <Row label="Microphone">
          {(id) => (
            <select id={id} value={s.micId} onChange={(e) => save({ micId: e.target.value })}>
              <option value="default">Windows default</option>
              {s.micId !== 'default' && !mics.some((m) => m.deviceId === s.micId) && <option value={s.micId}>Not connected</option>}
              {mics.map((m) => <option key={m.deviceId} value={m.deviceId}>{m.label || 'Microphone'}</option>)}
            </select>
          )}
        </Row>
        <Row label="Language" note="Choosing one is more reliable for short phrases.">
          {(id) => (
            <select id={id} value={s.language} onChange={(e) => save({ language: e.target.value })}>
              {LANGUAGES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
            </select>
          )}
        </Row>
        <Row label="Start and stop sounds">{(id) => <Switch id={id} on={s.sounds} onChange={(sounds) => save({ sounds })} />}</Row>
      </section>
      <section>
        <h2>Writing</h2>
        <Row label="Insert by" note="Pasting is instant, and your clipboard is put back afterwards. Typing helps in apps that block pasting.">
          {(id) => (
            <select id={id} value={s.insertMode} onChange={(e) => save({ insertMode: e.target.value as Settings['insertMode'] })}>
              <option value="paste">Pasting</option>
              <option value="type">Typing</option>
            </select>
          )}
        </Row>
        <Row label="Add a space at the end" note="So the next dictation does not stick to this one.">
          {(id) => <Switch id={id} on={s.trailingSpace} onChange={(trailingSpace) => save({ trailingSpace })} />}
        </Row>
      </section>
      <section>
        <h2>This computer</h2>
        <Row label="Open when Windows starts">{(id) => <Switch id={id} on={s.startAtLogin} onChange={(startAtLogin) => save({ startAtLogin })} />}</Row>
        <Row label="Keep a history" note="Text only, stored on this computer.">{(id) => <Switch id={id} on={s.keepHistory} onChange={(keepHistory) => save({ keepHistory })} />}</Row>
        <Row label="Clear the history" note={confirming ? 'This deletes every saved dictation for good.' : undefined}>
          {(id) => confirming ? (
            <>
              <button onClick={() => setConfirming(false)}>Keep it</button>
              <button id={id} className="danger" onClick={() => { void window.dumi.clearHistory(); setConfirming(false) }}>Delete all</button>
            </>
          ) : <button id={id} onClick={() => setConfirming(true)}>Clear</button>}
        </Row>
      </section>
    </>
  )
}
