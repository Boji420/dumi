import { contextBridge, ipcRenderer } from 'electron'
import type { Api, OverlayApi } from '../shared/types'

const call = (name: string) => (...args: unknown[]) => ipcRenderer.invoke(name, ...args)
const names = [
  'getSettings', 'setSettings', 'getState', 'getHistory', 'deleteHistory', 'clearHistory', 'copy', 'toggleNote', 'getModels',
  'downloadModel', 'cancelDownload', 'deleteModel', 'restartEngine', 'ollamaStatus', 'ollamaStart', 'ollamaPull', 'refineTest',
  'openOllamaSite',
] satisfies (keyof Api)[]

const api = {
  ...Object.fromEntries(names.map((n) => [n, call(n)])),
  on: (channel: string, cb: () => void) => {
    const listener = () => cb()
    ipcRenderer.on(`changed:${channel}`, listener)
    return () => ipcRenderer.removeListener(`changed:${channel}`, listener)
  },
} as unknown as Api

const overlay: OverlayApi = {
  onStart: (cb) => void ipcRenderer.on('rec:start', (_e, o) => cb(o)),
  onStop: (cb) => void ipcRenderer.on('rec:stop', (_e, o) => cb(o)),
  onState: (cb) => void ipcRenderer.on('overlay:state', (_e, s) => cb(s)),
  data: (r) => ipcRenderer.send('rec:data', r),
  error: (m) => ipcRenderer.send('rec:error', m),
}

contextBridge.exposeInMainWorld('dumi', api)
contextBridge.exposeInMainWorld('overlay', overlay)
