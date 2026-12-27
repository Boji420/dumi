import { app, BrowserWindow, clipboard, ipcMain, Menu, nativeImage, screen, session, shell, Tray } from 'electron'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Api, AppState, OverlayState, Recording, Settings } from '../shared/types'
import { HOLD_KEYS, SMALL } from '../shared/types'
import { Dictation } from './dictation'
import { Hotkeys } from './hotkeys'
import { Models } from './models'
import { Refiner } from './refine'
import { importMurmur, Store } from './store'
import { NO_MEMORY, Whisper } from './whisper'

const customData = process.env.DUMI_DATA_DIR
if (customData) app.setPath('userData', customData)
if (!app.requestSingleInstanceLock()) app.exit(0)

const vendor = app.isPackaged ? join(process.resourcesPath, 'vendor') : join(app.getAppPath(), 'vendor')
const icon = (name: string) => nativeImage.createFromPath(join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'resources', name))

let main: BrowserWindow | null = null
let overlay: BrowserWindow
let tray: Tray
let quitting = false

importMurmur(process.env.DUMI_IMPORT_DIR ?? (customData ? '' : join(app.getPath('appData'), 'Murmur')), app.getPath('userData'))
const store = new Store(app.getPath('userData'))
const notify = (channel: string) => main?.webContents.send(`changed:${channel}`)
const refiner = new Refiner(() => notify('ollama'))
const models = new Models(join(vendor, 'models'), join(app.getPath('userData'), 'models'), () => notify('models'))
const whisper = new Whisper(join(vendor, 'whisper'), () => { notify('state'); updateTray() })
const dictation = new Dictation({
  store, whisper, refiner,
  hotkeys: () => hotkeys,
  overlay: {
    start: (o) => overlay.webContents.send('rec:start', o),
    stop: (o) => overlay.webContents.send('rec:stop', o),
    state: showOverlay,
  },
  changed: () => { notify('state'); updateTray() },
  historyChanged: () => notify('history'),
})
const hotkeys = new Hotkeys({
  holdStart: () => dictation.begin({ hold: true }),
  holdEnd: () => dictation.holdEnd(),
  holdAbort: () => dictation.holdAbort(),
  toggle: () => dictation.toggle(),
  pasteLast: () => void dictation.pasteLast(),
  cancel: () => dictation.cancel(),
})

const startEngine = () => {
  const { model, useGpu } = store.settings
  const m = models.resolve(model)
  return whisper.start(m && { ...m, useGpu }).catch((e: Error) => {
    // Working with the small model beats not working at all.
    const small = m && m.file !== SMALL && e.message === NO_MEMORY ? models.resolve(SMALL) : null
    if (small && store.settings.model === model) return whisper.start({ ...small, name: `Small, not enough free memory for ${m!.name},`, useGpu })
  }).catch(() => {}) // shown through the engine state
}

/** Runs once on a new computer, with the small model that comes with the app. */
async function firstStart() {
  const m = models.resolve(store.settings.model)
  if (!m) return startEngine()
  try {
    const clip = readFileSync(join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'resources', 'check.wav'))
    const { useGpu, fast } = await whisper.pickDevice({ ...m, useGpu: true }, clip)
    store.update({ useGpu, setup: fast ? 'offer-turbo' : 'done' })
    notify('settings')
  } catch { /* shown through the engine state, and tried again at the next start */ }
}

function load(win: BrowserWindow, page: string) {
  const dev = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && dev) void win.loadURL(`${dev}/${page}`)
  else void win.loadFile(join(__dirname, '../renderer', page))
}

const webPreferences = { preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true }

function createOverlay() {
  overlay = new BrowserWindow({
    width: 400, height: 96, show: false, frame: false, transparent: true, resizable: false, movable: false,
    focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false,
    webPreferences: { ...webPreferences, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  })
  overlay.setAlwaysOnTop(true, 'screen-saver')
  overlay.setIgnoreMouseEvents(true)
  load(overlay, 'overlay.html')
  overlay.webContents.on('render-process-gone', () => {
    dictation.fail('The recorder closed unexpectedly. Try again.')
    overlay.webContents.reload()
  })
}

function showOverlay(s: OverlayState) {
  if (!overlay || overlay.isDestroyed()) return
  overlay.webContents.send('overlay:state', s)
  if (s.phase === 'recording') {
    const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const [w, h] = [400, 96]
    overlay.setBounds({ x: Math.round(workArea.x + (workArea.width - w) / 2), y: workArea.y + workArea.height - h - 12, width: w, height: h })
  }
  // The page fades itself out, so the window hides a moment later.
  if (s.phase === 'idle') setTimeout(() => { if (dictation.phase === 'idle') overlay.hide() }, 260)
  else if (!overlay.isVisible()) overlay.showInactive()
}

function openMain() {
  if (main) {
    if (main.isMinimized()) main.restore()
    main.show()
    main.focus()
    return
  }
  main = new BrowserWindow({
    width: 1080, height: 740, minWidth: 780, minHeight: 560, show: false, title: 'Dumi', icon: icon('icon.png'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#6b7080', height: 40 },
    backgroundColor: '#eceef2', webPreferences,
  })
  main.once('ready-to-show', () => main?.show())
  main.on('close', (e) => {
    if (quitting) return
    e.preventDefault()
    main?.hide() // dictation keeps working from the tray
  })
  main.on('closed', () => { main = null })
  load(main, 'index.html')
}

function updateTray() {
  if (!tray) return
  const s = store.settings
  const recording = dictation.phase === 'recording'
  tray.setToolTip(whisper.state === 'ready' ? 'Dumi is ready' : whisper.state === 'starting' ? 'Dumi is loading' : 'Dumi needs attention')
  const hold = HOLD_KEYS.find((k) => k.vk === s.holdKey && k.vk)
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: hold ? `Hold ${hold.label} to dictate` : 'Hold to dictate is off', enabled: false },
    { type: 'separator' },
    { label: recording ? 'Finish note' : 'Record a note', click: () => dictation.toggle(true) },
    { label: 'Open Dumi', click: openMain },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]))
}

function applySettings(before: Settings | null) {
  const s = store.settings
  if (!before || before.holdKey !== s.holdKey || before.toggleShortcut !== s.toggleShortcut || before.pasteLastShortcut !== s.pasteLastShortcut) hotkeys.apply(s)
  if (!before && s.setup === 'new') void firstStart()
  else if (!before || before.model !== s.model || before.useGpu !== s.useGpu) void startEngine()
  if (before && before.startAtLogin !== s.startAtLogin && app.isPackaged) app.setLoginItemSettings({ openAtLogin: s.startAtLogin, args: ['--hidden'] })
  if (s.refine.enabled && (!before?.refine.enabled || before.refine.model !== s.refine.model)) {
    void refiner.startServer(s.refine.url).then((st) => {
      if (st.running) refiner.warmUp(s.refine)
      notify('ollama')
    })
  }
  updateTray()
}

const handlers: { [K in Exclude<keyof Api, 'on'>]: (...a: Parameters<Api[K]>) => unknown } = {
  getSettings: () => store.settings,
  setSettings: (patch) => {
    const before = store.settings
    store.update(patch)
    applySettings(before)
    notify('settings')
    notify('state')
    return store.settings
  },
  getState: (): AppState => ({
    phase: dictation.phase,
    message: dictation.message,
    engine: { state: whisper.state, device: whisper.device, detail: whisper.detail },
    shortcutErrors: hotkeys.errors,
  }),
  getHistory: () => store.history,
  deleteHistory: (id) => { store.remove(String(id)); notify('history') },
  clearHistory: () => { store.remove(null); notify('history') },
  copy: (text) => clipboard.writeText(String(text)),
  toggleNote: () => dictation.toggle(true),
  getModels: () => models.list(),
  downloadModel: async (file) => {
    await models.download(file)
    if (whisper.state === 'error' || store.settings.model === file) void startEngine()
  },
  cancelDownload: (file) => models.cancel(file),
  deleteModel: async (file) => {
    if (store.settings.model === file) throw new Error('Choose another model first.')
    models.remove(file)
  },
  restartEngine: () => startEngine(),
  ollamaStatus: () => refiner.status(store.settings.refine.url),
  ollamaStart: () => refiner.startServer(store.settings.refine.url),
  ollamaPull: (name) => refiner.pullModel(store.settings.refine.url, String(name).trim()),
  refineTest: async (text) => {
    const t = Date.now()
    try {
      return { text: await refiner.refine(text, store.settings.refine, store.settings.vocabulary), ms: Date.now() - t, error: '' }
    } catch (e) {
      return { text: '', ms: Date.now() - t, error: (e as Error).message }
    }
  },
  openOllamaSite: () => shell.openExternal('https://ollama.com/download/windows'),
}

app.on('second-instance', openMain)
app.on('window-all-closed', () => {})
app.on('before-quit', () => { quitting = true })
app.on('will-quit', () => { hotkeys.dispose(); whisper.stop() })

void app.whenReady().then(() => {
  app.setAppUserModelId('com.bozhi.dumi')
  Menu.setApplicationMenu(null)
  // Only this app's own pages exist, and the microphone is the only permission they get.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'media'))
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media')
  app.on('web-contents-created', (_e, wc) => {
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    wc.on('will-navigate', (e) => e.preventDefault())
  })

  for (const [name, fn] of Object.entries(handlers)) {
    ipcMain.handle(name, (_e, ...args) => (fn as (...a: unknown[]) => unknown)(...args))
  }
  ipcMain.on('rec:data', (_e, r: Recording) => void dictation.received(r))
  ipcMain.on('rec:error', (_e, m: string) => dictation.fail(String(m)))

  tray = new Tray(icon('tray.png'))
  tray.on('click', openMain)
  createOverlay()
  applySettings(null)
  if (!process.argv.includes('--hidden')) openMain()
})
