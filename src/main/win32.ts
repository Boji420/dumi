import koffi from 'koffi'
import { basename } from 'node:path'

const user32 = koffi.load('user32.dll')
const kernel32 = koffi.load('kernel32.dll')
const advapi32 = koffi.load('advapi32.dll')

const GetAsyncKeyState = user32.func('int16 __stdcall GetAsyncKeyState(int vk)')
const SendInput = user32.func('uint32 __stdcall SendInput(uint32 n, const void *inputs, int size)')
const GetForegroundWindow = user32.func('intptr __stdcall GetForegroundWindow()')
const GetWindowThreadProcessId = user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr hwnd, _Out_ uint32 *pid)')
const OpenProcess = kernel32.func('intptr __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)')
const CloseHandle = kernel32.func('bool __stdcall CloseHandle(intptr h)')
const QueryFullProcessImageNameW = kernel32.func(
  'bool __stdcall QueryFullProcessImageNameW(intptr h, uint32 flags, void *name, _Inout_ uint32 *size)',
)
const OpenProcessToken = advapi32.func('bool __stdcall OpenProcessToken(intptr process, uint32 access, _Out_ intptr *token)')
const GetTokenInformation = advapi32.func(
  'bool __stdcall GetTokenInformation(intptr token, int cls, void *info, uint32 len, _Out_ uint32 *ret)',
)
const GlobalMemoryStatusEx = kernel32.func('bool __stdcall GlobalMemoryStatusEx(void *status)')
const CreateJobObjectW = kernel32.func('intptr __stdcall CreateJobObjectW(void *attr, void *name)')
const SetInformationJobObject = kernel32.func('bool __stdcall SetInformationJobObject(intptr job, int cls, void *info, uint32 len)')
const AssignProcessToJobObject = kernel32.func('bool __stdcall AssignProcessToJobObject(intptr job, intptr process)')

export const isDown = (vk: number): boolean => (GetAsyncKeyState(vk) & 0x8000) !== 0

const MODIFIERS = [0x10, 0x11, 0x12, 0x5b, 0x5c]
export const anyModifierDown = () => MODIFIERS.some(isDown)

/** Any ordinary key other than `except` and the modifiers. Means the user is doing a normal shortcut. */
export function otherKeyDown(except: number): boolean {
  for (let vk = 0x08; vk <= 0xe2; vk++) {
    if (vk === except || (vk >= 0x10 && vk <= 0x12) || vk === 0x5b || vk === 0x5c || (vk >= 0xa0 && vk <= 0xa5)) continue
    if (isDown(vk)) return true
  }
  return false
}

const KEYUP = 0x2
const UNICODE = 0x4
function send(events: { vk?: number; scan?: number; flags: number }[]): boolean {
  const SIZE = 40 // sizeof(INPUT) on x64
  const buf = Buffer.alloc(SIZE * events.length)
  events.forEach((e, i) => {
    const o = i * SIZE
    buf.writeUInt32LE(1, o) // INPUT_KEYBOARD
    buf.writeUInt16LE(e.vk ?? 0, o + 8)
    buf.writeUInt16LE(e.scan ?? 0, o + 10)
    buf.writeUInt32LE(e.flags, o + 12)
  })
  return SendInput(events.length, buf, SIZE) === events.length
}

export const sendCtrlV = () =>
  send([
    { vk: 0x11, scan: 0x1d, flags: 0 },
    { vk: 0x56, scan: 0x2f, flags: 0 },
    { vk: 0x56, scan: 0x2f, flags: KEYUP },
    { vk: 0x11, scan: 0x1d, flags: KEYUP },
  ])

/** Types one chunk of text without touching the clipboard. */
export function typeChunk(text: string): boolean {
  const events: { vk?: number; scan?: number; flags: number }[] = []
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    events.push({ scan: c, flags: UNICODE }, { scan: c, flags: UNICODE | KEYUP })
  }
  return events.length === 0 || send(events)
}

export interface Foreground { hwnd: number; pid: number; app: string; elevated: boolean }

export function foreground(): Foreground {
  const hwnd = Number(GetForegroundWindow())
  const out = [0]
  if (hwnd) GetWindowThreadProcessId(hwnd, out)
  const pid = out[0]
  const info: Foreground = { hwnd, pid, app: '', elevated: false }
  const proc = pid ? OpenProcess(0x1000, false, pid) : 0 // PROCESS_QUERY_LIMITED_INFORMATION
  if (!Number(proc)) return info
  try {
    const name = Buffer.alloc(2048)
    const size = [1024]
    if (QueryFullProcessImageNameW(proc, 0, name, size)) {
      info.app = basename(name.toString('utf16le', 0, size[0] * 2)).replace(/\.exe$/i, '')
    }
    const token = [0]
    if (OpenProcessToken(proc, 0x8, token)) {
      const elevation = Buffer.alloc(4)
      if (GetTokenInformation(token[0], 20, elevation, 4, [0])) info.elevated = elevation.readUInt32LE(0) !== 0
      CloseHandle(token[0])
    } else {
      info.elevated = true // a normal process may not even ask: it runs as administrator
    }
  } finally {
    CloseHandle(proc)
  }
  return info
}

/** How much memory Windows can still hand out, in MB (RAM plus page file). */
export function availableMemoryMB(): number {
  const status = Buffer.alloc(64)
  status.writeUInt32LE(64, 0)
  return GlobalMemoryStatusEx(status) ? Number(status.readBigUInt64LE(32) / 1048576n) : Infinity
}

let job: number | bigint = 0
/** Ties a child process to this one: Windows ends it when Dumi ends, even after a crash. */
export function dieWithUs(pid: number) {
  if (!Number(job)) {
    job = CreateJobObjectW(null, null)
    const info = Buffer.alloc(144) // JOBOBJECT_EXTENDED_LIMIT_INFORMATION
    info.writeUInt32LE(0x2000, 16) // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    SetInformationJobObject(job, 9, info, info.length)
  }
  const proc = OpenProcess(0x0101, false, pid) // PROCESS_SET_QUOTA | PROCESS_TERMINATE
  if (!Number(proc)) return
  AssignProcessToJobObject(job, proc)
  CloseHandle(proc)
}
