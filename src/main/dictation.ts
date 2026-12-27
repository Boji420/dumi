import { randomUUID } from 'node:crypto'
import type { OverlayState, Phase, Recording } from '../shared/types'
import type { Hotkeys } from './hotkeys'
import { insertText } from './insert'
import { fixNames } from './names'
import { REJECTED, type Refiner } from './refine'
import type { Store } from './store'
import { applyReplacements, removeFillers, vocabularyPrompt } from './text'
import type { Whisper } from './whisper'
import { foreground } from './win32'

const MAX_SECONDS = 300
const TAP_MS = 250 // a shorter press of the hold key is an accident
const SILENCE_RMS = 0.0006

interface Deps {
  store: Store
  whisper: Whisper
  refiner: Refiner
  hotkeys(): Hotkeys
  overlay: {
    start(o: { micId: string; sounds: boolean }): void
    stop(o: { discard: boolean }): void
    state(s: OverlayState): void
  }
  changed(): void
  historyChanged(): void
}

export class Dictation {
  phase: Phase = 'idle'
  message = ''
  private startedAt = 0
  private noteOnly = false
  private viaHold = false
  private run = 0 // increases whenever earlier work must no longer have an effect
  private limit: NodeJS.Timeout | null = null
  private settle: NodeJS.Timeout | null = null

  constructor(private d: Deps) {}

  private set(phase: Phase, message = '', hint = '') {
    this.phase = phase
    this.message = message
    if (this.settle) clearTimeout(this.settle)
    this.settle = null
    this.d.overlay.state({ phase, message, hint })
    this.d.hotkeys().captureEscape(phase === 'recording' || phase === 'transcribing' || phase === 'refining')
    this.d.changed()
    if (phase === 'done' || phase === 'error') {
      this.settle = setTimeout(() => this.set('idle'), phase === 'done' ? 1100 : 4500)
    }
  }

  private get busy() {
    return this.phase === 'transcribing' || this.phase === 'refining' || this.phase === 'inserting'
  }

  begin(o: { hold: boolean; note?: boolean }) {
    if (this.phase === 'recording' || this.busy) return
    this.run++
    this.viaHold = o.hold
    this.noteOnly = !!o.note
    this.startedAt = Date.now()
    this.set('recording', '', o.hold ? 'Release to insert' : 'Esc to cancel')
    const { micId, sounds } = this.d.store.settings
    this.d.overlay.start({ micId, sounds })
    this.limit = setTimeout(() => this.finish(), MAX_SECONDS * 1000)
  }

  finish() {
    if (this.phase !== 'recording') return
    if (this.viaHold && Date.now() - this.startedAt < TAP_MS) return this.cancel()
    if (this.limit) clearTimeout(this.limit)
    this.set('transcribing')
    this.d.overlay.stop({ discard: false })
  }

  toggle(note = false) {
    if (this.phase === 'recording') this.finish()
    else this.begin({ hold: false, note })
  }

  holdEnd() {
    if (this.viaHold) this.finish()
  }

  holdAbort() {
    if (this.viaHold && this.phase === 'recording') this.cancel()
  }

  cancel() {
    if (this.phase === 'recording') this.d.overlay.stop({ discard: true })
    else if (this.phase !== 'transcribing' && this.phase !== 'refining') return
    if (this.limit) clearTimeout(this.limit)
    this.run++
    this.set('idle')
  }

  fail(message: string) {
    if (this.limit) clearTimeout(this.limit)
    this.run++
    this.set('error', message)
  }

  async received(rec: Recording) {
    if (this.phase !== 'transcribing') return
    const run = this.run
    const stale = () => run !== this.run
    const s = this.d.store.settings
    const t0 = Date.now()
    try {
      if (rec.rms < SILENCE_RMS) return this.fail('The microphone was silent. Check which one is selected in Settings.')
      const heard = await this.d.whisper.transcribe(Buffer.from(rec.wav), {
        language: s.language,
        prompt: vocabularyPrompt(s.vocabulary),
      })
      if (stale()) return
      if (!heard) return this.fail('No words heard')

      const said = s.removeFillers ? removeFillers(heard) : heard
      if (!said) return this.fail('No words heard')
      const names = (t: string) => (s.fixNames ? fixNames(t, s.vocabulary, s.replacements) : { text: t, names: [] })
      const named = names(said)
      let text = applyReplacements(named.text, s.replacements)
      let refined = false
      let note = ''
      if (s.refine.enabled) {
        this.set('refining')
        try {
          text = applyReplacements(names(await this.d.refiner.refine(text, s.refine, [...s.vocabulary, ...named.names])).text, s.replacements)
          refined = true
        } catch (e) {
          const reason = (e as Error).message
          if (reason !== REJECTED) note = `${reason}, original text used`
        }
        if (stale()) return
      }
      const processMs = Date.now() - t0

      const target = foreground()
      const own = target.pid === process.pid
      let result = 'inserted'
      this.set('inserting')
      if (!this.noteOnly) result = await insertText(text + (s.trailingSpace ? ' ' : ''), s.insertMode)
      if (s.keepHistory) {
        this.d.store.add({
          id: randomUUID(), at: Date.now(), text, raw: heard, refined, processMs,
          app: this.noteOnly ? 'Note' : own ? 'Dumi' : target.app, seconds: rec.seconds, peaks: rec.peaks,
        })
        this.d.historyChanged()
      }
      if (stale()) return
      if (result === 'copied-elevated') this.fail('That app runs as administrator. Text copied, press Ctrl+V.')
      else if (result === 'copied-failed') this.fail('Could not insert. Text copied, press Ctrl+V.')
      else if (note) this.fail(note)
      else this.set('done', this.noteOnly ? 'Saved' : s.refine.enabled && !refined ? 'Inserted as spoken' : 'Inserted')
    } catch (e) {
      if (!stale()) this.fail((e as Error).message)
    }
  }

  async pasteLast() {
    const last = this.d.store.history[0]
    if (!last || this.phase === 'recording' || this.busy) return
    const s = this.d.store.settings
    const result = await insertText(last.text + (s.trailingSpace ? ' ' : ''), s.insertMode)
    if (result !== 'inserted') this.fail('Could not insert. Text copied, press Ctrl+V.')
  }
}
