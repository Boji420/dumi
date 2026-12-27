export type Phase = 'idle' | 'recording' | 'transcribing' | 'refining' | 'inserting' | 'done' | 'error'

export interface Replacement { from: string; to: string }
export type RefineStyle = 'clean' | 'polished' | 'concise' | 'custom'

export interface Settings {
  holdKey: number // Windows virtual key code, 0 = off
  toggleShortcut: string
  pasteLastShortcut: string
  micId: string
  language: string
  model: string
  useGpu: boolean
  insertMode: 'paste' | 'type'
  trailingSpace: boolean
  removeFillers: boolean
  fixNames: boolean
  sounds: boolean
  keepHistory: boolean
  startAtLogin: boolean
  setup: 'new' | 'offer-turbo' | 'done' // what the first start still has to do
  vocabulary: string[]
  replacements: Replacement[]
  refine: {
    enabled: boolean
    model: string
    style: RefineStyle
    custom: string
    url: string
    timeoutSec: number
  }
}

export const TURBO = 'ggml-large-v3-turbo-q5_0.bin'
export const SMALL = 'ggml-small-q5_1.bin' // part of the installer

export const DEFAULTS: Settings = {
  holdKey: 0xa3,
  toggleShortcut: 'Control+Alt+D',
  pasteLastShortcut: 'Control+Alt+V',
  micId: 'default',
  language: 'auto',
  model: SMALL,
  useGpu: true,
  insertMode: 'paste',
  trailingSpace: true,
  removeFillers: true,
  fixNames: true,
  sounds: true,
  keepHistory: true,
  startAtLogin: false,
  setup: 'new',
  vocabulary: [],
  replacements: [],
  refine: { enabled: false, model: '', style: 'clean', custom: '', url: 'http://127.0.0.1:11434', timeoutSec: 15 },
}

export const HOLD_KEYS: { vk: number; label: string }[] = [
  { vk: 0xa3, label: 'Right Ctrl' },
  { vk: 0xa5, label: 'Right Alt' },
  { vk: 0xa1, label: 'Right Shift' },
  { vk: 0x13, label: 'Pause' },
  { vk: 0x91, label: 'Scroll Lock' },
  { vk: 0x78, label: 'F9' },
  { vk: 0, label: 'Off' },
]

export interface HistoryItem {
  id: string
  at: number
  text: string
  raw: string
  refined: boolean
  app: string
  seconds: number
  processMs: number
  peaks: number[]
}

export interface ModelInfo {
  file: string
  name: string
  note: string
  sizeMB: number
  installed: boolean
  bundled: boolean
  progress: number | null // 0..1 while downloading
}

export type EngineState = 'stopped' | 'starting' | 'ready' | 'error'

export interface AppState {
  phase: Phase
  message: string
  engine: { state: EngineState; device: string; detail: string }
  shortcutErrors: string[]
}

export interface OllamaStatus {
  running: boolean
  installed: boolean
  models: { name: string; sizeMB: number }[]
  pull: { name: string; progress: number; detail: string } | null
  error: string
}

export interface OverlayState { phase: Phase; message: string; hint: string }
export interface Recording { wav: ArrayBuffer; seconds: number; rms: number; peaks: number[] }

export interface Api {
  getSettings(): Promise<Settings>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  getState(): Promise<AppState>
  getHistory(): Promise<HistoryItem[]>
  deleteHistory(id: string): Promise<void>
  clearHistory(): Promise<void>
  copy(text: string): Promise<void>
  toggleNote(): Promise<void>
  getModels(): Promise<ModelInfo[]>
  downloadModel(file: string): Promise<void>
  cancelDownload(file: string): Promise<void>
  deleteModel(file: string): Promise<void>
  restartEngine(): Promise<void>
  ollamaStatus(): Promise<OllamaStatus>
  ollamaStart(): Promise<OllamaStatus>
  ollamaPull(name: string): Promise<void>
  refineTest(text: string): Promise<{ text: string; ms: number; error: string }>
  openOllamaSite(): Promise<void>
  on(channel: 'state' | 'history' | 'models' | 'ollama' | 'settings', cb: () => void): () => void
}

export interface OverlayApi {
  onStart(cb: (o: { micId: string; sounds: boolean }) => void): void
  onStop(cb: (o: { discard: boolean }) => void): void
  onState(cb: (s: OverlayState) => void): void
  data(r: Recording): void
  error(message: string): void
}
