import { globalShortcut } from 'electron'
import type { Settings } from '../shared/types'
import { isDown, otherKeyDown } from './win32'

export interface HotkeyHandlers {
  holdStart(): void
  holdEnd(): void
  holdAbort(): void
  toggle(): void
  pasteLast(): void
  cancel(): void
}

export class Hotkeys {
  errors: string[] = []
  private timer: NodeJS.Timeout | null = null
  private held = false
  private blocked = false

  constructor(private on: HotkeyHandlers) {}

  apply(s: Settings) {
    globalShortcut.unregisterAll()
    this.errors = []
    this.register(s.toggleShortcut, () => this.on.toggle())
    this.register(s.pasteLastShortcut, () => this.on.pasteLast())
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    if (this.held) this.on.holdAbort()
    this.held = false
    if (s.holdKey) {
      this.blocked = isDown(s.holdKey)
      this.timer = setInterval(() => this.poll(s.holdKey), 15)
    }
  }

  private register(accelerator: string, cb: () => void) {
    if (!accelerator) return
    let ok = false
    try { ok = globalShortcut.register(accelerator, cb) } catch { /* not a valid shortcut */ }
    if (!ok) this.errors.push(accelerator)
  }

  private poll(vk: number) {
    const down = isDown(vk)
    if (!down) {
      this.blocked = false
      if (this.held) {
        this.held = false
        this.on.holdEnd()
      }
      return
    }
    if (this.blocked) return
    if (otherKeyDown(vk)) {
      // Right Ctrl + C is a normal shortcut, not dictation.
      this.blocked = true
      if (this.held) {
        this.held = false
        this.on.holdAbort()
      }
    } else if (!this.held) {
      this.held = true
      this.on.holdStart()
    }
  }

  /** Esc is only taken from other apps while a recording runs. */
  captureEscape(active: boolean) {
    if (active) {
      if (!globalShortcut.isRegistered('Escape')) globalShortcut.register('Escape', () => this.on.cancel())
    } else {
      globalShortcut.unregister('Escape')
    }
  }

  dispose() {
    if (this.timer) clearInterval(this.timer)
    globalShortcut.unregisterAll()
  }
}
