import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULTS, TURBO, type HistoryItem, type Settings } from '../shared/types'

const MAX_HISTORY = 500

function read<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch (e) {
    // Keep a damaged file for rescue instead of silently overwriting it.
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
      try { renameSync(file, `${file}.damaged`) } catch { /* nothing more to do */ }
    }
    return null
  }
}

function write(file: string, value: unknown) {
  writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 1))
  renameSync(`${file}.tmp`, file)
}

export function mergeSettings(saved: Partial<Settings> | null): Settings {
  return { ...DEFAULTS, ...saved, refine: { ...DEFAULTS.refine, ...saved?.refine } }
}

/** Dumi was called Murmur until 0.1.1. Copies settings and history over once; the old folder stays untouched. */
export function importMurmur(oldDir: string, dir: string) {
  const files = ['settings.json', 'history.json']
  if (!oldDir || files.some((f) => existsSync(join(dir, f))) || !files.some((f) => existsSync(join(oldDir, f)))) return
  mkdirSync(dir, { recursive: true })
  for (const f of files) if (existsSync(join(oldDir, f))) copyFileSync(join(oldDir, f), join(dir, f))
  const saved = read<Partial<Settings>>(join(dir, 'settings.json'))
  write(join(dir, 'settings.json'), mergeSettings({
    model: TURBO, // Murmur's default, and no longer part of the installer
    ...saved,
    setup: (saved?.model ?? TURBO) === TURBO ? 'offer-turbo' : 'done',
    micId: 'default', // microphone ids are only valid inside one app
    startAtLogin: false, // Windows still has the old app registered, not this one
  }))
}

export class Store {
  settings: Settings
  history: HistoryItem[]
  private settingsFile: string
  private historyFile: string

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true })
    this.settingsFile = join(dir, 'settings.json')
    this.historyFile = join(dir, 'history.json')
    this.settings = mergeSettings(read<Settings>(this.settingsFile))
    this.history = read<HistoryItem[]>(this.historyFile) ?? []
  }

  update(patch: Partial<Settings>) {
    this.settings = mergeSettings({ ...this.settings, ...patch })
    write(this.settingsFile, this.settings)
  }

  add(item: HistoryItem) {
    this.history = [item, ...this.history].slice(0, MAX_HISTORY)
    write(this.historyFile, this.history)
  }

  remove(id: string | null) {
    this.history = id === null ? [] : this.history.filter((h) => h.id !== id)
    write(this.historyFile, this.history)
  }
}
