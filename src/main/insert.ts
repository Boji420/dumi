import { clipboard, ClipboardItem } from 'electron'
import { anyModifierDown, foreground, sendCtrlV, typeChunk } from './win32'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export type InsertResult = 'inserted' | 'copied-elevated' | 'copied-failed'

async function typeText(text: string): Promise<boolean> {
  // Line breaks go in as they are; small chunks keep slow apps from dropping keys.
  const clean = text.replace(/\r?\n/g, '\r')
  for (let i = 0; i < clean.length; i += 24) {
    if (!typeChunk(clean.slice(i, i + 24))) return false
    await sleep(8)
  }
  return true
}

/** Formats that can be put back. Copied files and app-specific data are not among them. */
const RESTORABLE = /^(text\/(plain|html|rtf)|image\/png)$/
/** Windows leaves clipboard content with this marker out of the Win+V history. */
const NO_HISTORY = 'electron application/osclipboard;format="ExcludeClipboardContentFromMonitorProcessing"'

/** A full copy of the clipboard, or null when some of it could not be restored later. */
async function snapshot(): Promise<ClipboardItem[] | null> {
  const copies: ClipboardItem[] = []
  for (const item of await clipboard.read()) {
    if (item.types.some((t) => !RESTORABLE.test(t))) return null
    const data: Record<string, Blob> = {}
    for (const t of item.types) data[t] = (await item.getType(t)) as Blob
    if (item.types.length) copies.push(new ClipboardItem(data))
  }
  return copies
}

export async function insertText(text: string, mode: 'paste' | 'type'): Promise<InsertResult> {
  // A held Ctrl or Alt would turn the paste into another shortcut.
  for (let i = 0; i < 100 && anyModifierDown(); i++) await sleep(15)

  if (foreground().elevated) {
    await clipboard.writeText(text)
    return 'copied-elevated'
  }

  const saved = mode === 'paste' ? await snapshot().catch(() => null) : null
  if (!saved) {
    if (await typeText(text)) return 'inserted'
    await clipboard.writeText(text)
    return 'copied-failed'
  }

  await clipboard.write([new ClipboardItem({ 'text/plain': text, [NO_HISTORY]: new Blob([new Uint8Array(4)]) })])
  await sleep(30)
  if (!sendCtrlV()) return 'copied-failed'
  await sleep(400) // the target reads the clipboard when it handles the keys
  if ((await clipboard.readText()) === text) {
    if (saved.length) await clipboard.write(saved)
    else clipboard.clear()
  }
  return 'inserted'
}
