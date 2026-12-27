import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { cpus } from 'node:os'
import { join } from 'node:path'
import type { EngineState } from '../shared/types'
import { cleanTranscript } from './text'
import { VAD_FILE } from './models'
import { availableMemoryMB, dieWithUs } from './win32'

export const NO_MEMORY = 'Not enough free memory for this speech model. Close some apps or choose a smaller model.'

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = createServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number }
      s.close(() => resolve(port))
    })
  })

function silence(): Buffer {
  const wav = Buffer.alloc(44 + 32000) // one second, 16 kHz, 16 bit, mono
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(32000, 40)
  return wav
}

/** Small this quick on the 11 second clip means Turbo needs about three seconds at most. */
const FAST_MS = 700

export interface EngineConfig { dir: string; file: string; name: string; needsMB: number; useGpu: boolean }

export class Whisper {
  state: EngineState = 'stopped'
  device = ''
  detail = ''
  private proc: ChildProcess | null = null
  private url = ''
  private starting: Promise<void> | null = null
  private config: EngineConfig | null = null
  private log = ''

  constructor(private exeDir: string, private changed: () => void) {}

  private set(state: EngineState, detail = '') {
    this.state = state
    this.detail = detail
    this.changed()
  }

  /** Starts (or restarts) the engine with this configuration. */
  start(config: EngineConfig | null): Promise<void> {
    const previous = this.starting
    const run = (async () => {
      await previous?.catch(() => {})
      this.stop()
      this.config = config
      if (!config) {
        this.set('error', 'No speech model is installed. Download one under Speech model.')
        throw new Error(this.detail)
      }
      // Loading anyway would starve the other open apps, and they could lose work.
      if (availableMemoryMB() < config.needsMB) throw new Error(NO_MEMORY)
      this.set('starting', config.name)
      try {
        await this.launch(config, config.useGpu)
      } catch (e) {
        if (!config.useGpu) throw e
        await this.launch(config, false)
      }
      // The first run compiles graphics programs. Do that now instead of during the first dictation.
      await this.request(silence(), { language: 'en', prompt: '' }, false).catch(() => {})
      this.set('ready', config.name)
    })()
    this.starting = run
    run.catch((e: Error) => {
      if (this.starting === run) this.set('error', e.message)
    }).finally(() => {
      if (this.starting === run) this.starting = null
    })
    return run
  }

  /**
   * First start: finds out what this computer is good at, by transcribing a known clip.
   * Weak graphics chips can be slower than the processor, and broken drivers write nonsense.
   */
  async pickDevice(config: EngineConfig, clip: Buffer): Promise<{ useGpu: boolean; fast: boolean }> {
    const time = async (useGpu: boolean) => {
      await this.start({ ...config, useGpu })
      const t = Date.now()
      const text = await this.request(clip, { language: 'en', prompt: '' }).catch(() => '')
      return /country/i.test(text) ? Date.now() - t : Infinity
    }
    const gpu = await time(true)
    if (this.device === 'CPU') return { useGpu: true, fast: false } // the fallback already happened
    if (gpu <= FAST_MS) return { useGpu: true, fast: true }
    if (gpu <= (await time(false))) {
      await this.start({ ...config, useGpu: true })
      return { useGpu: true, fast: false }
    }
    return { useGpu: false, fast: false }
  }

  stop() {
    const p = this.proc
    this.proc = null
    p?.kill()
    if (p) this.set('stopped')
  }

  private async launch(c: EngineConfig, gpu: boolean) {
    const port = await freePort()
    // An unguessable path: other programs and web pages cannot use the local engine.
    const secret = `/${randomBytes(16).toString('hex')}`
    this.url = `http://127.0.0.1:${port}${secret}`
    this.log = ''
    const threads = Math.max(2, Math.min(8, Math.floor(cpus().length / 2)))
    const args = [
      '-m', c.file, '--host', '127.0.0.1', '--port', String(port), '--request-path', secret,
      '-t', String(threads), '-l', 'auto', '-sns', '--vad', '-vm', VAD_FILE, '-vp', '120',
      ...(gpu ? [] : ['-ng']),
    ]
    const proc = spawn(join(this.exeDir, 'whisper-server.exe'), args, { cwd: c.dir, windowsHide: true })
    this.proc = proc
    let gone = false
    const onData = (d: Buffer) => { this.log = (this.log + d.toString()).slice(-20000) }
    proc.stdout.on('data', onData)
    proc.stderr.on('data', onData)
    proc.on('error', (e) => { gone = true; this.log += String(e) })
    proc.on('exit', () => {
      gone = true
      if (this.proc === proc) {
        this.proc = null
        if (this.state === 'ready') this.set('stopped', 'The speech engine closed. It restarts with the next dictation.')
      }
    })
    if (proc.pid) dieWithUs(proc.pid)

    const deadline = Date.now() + 90_000
    while (Date.now() < deadline) {
      if (gone) throw new Error(this.explain())
      try {
        const r = await fetch(`${this.url}/health`, { signal: AbortSignal.timeout(2000) })
        if (r.ok) {
          const gpuName = /ggml_vulkan: 0 = ([^(|\r\n]+)/.exec(this.log)?.[1]?.trim()
          this.device = /using Vulkan0 backend/.test(this.log) ? gpuName ?? 'Graphics card' : 'CPU'
          return
        }
      } catch { /* still loading */ }
      await new Promise((r) => setTimeout(r, 120))
    }
    proc.kill()
    throw new Error('The speech engine took too long to start.')
  }

  private explain(): string {
    if (/ENOENT|EACCES|EPERM/.test(this.log)) return 'The speech engine is missing or blocked. An antivirus may have removed it. Install Dumi again.'
    if (/mem_buffer != NULL|bad.?alloc|failed to allocate|OutOfDeviceMemory|out of memory/i.test(this.log)) {
      return NO_MEMORY
    }
    const last = this.log.trim().split('\n').filter((l) => /error|fail|assert/i.test(l)).pop()
    return `The speech engine stopped while starting.${last ? ` ${last.trim().slice(0, 160)}` : ''}`
  }

  async transcribe(wav: Buffer, o: { language: string; prompt: string }): Promise<string> {
    for (let attempt = 0; ; attempt++) {
      if (this.starting) await this.starting
      else if (!this.proc) await this.start(this.config)
      try {
        return await this.request(wav, o)
      } catch (e) {
        // If the engine died mid-request, start it once more, on the CPU this time.
        if (attempt || this.proc) throw e
        await this.start(this.config && { ...this.config, useGpu: false })
      }
    }
  }

  private async request(wav: Buffer, o: { language: string; prompt: string }, vad = true): Promise<string> {
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'speech.wav')
    form.append('response_format', 'json')
    form.append('temperature', '0')
    form.append('language', o.language)
    form.append('vad', String(vad))
    if (o.prompt) form.append('prompt', o.prompt)
    let res: Response
    try {
      res = await fetch(`${this.url}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(300_000) })
    } catch (e) {
      await new Promise((r) => setTimeout(r, 200)) // let the exit event arrive first
      throw new Error('The speech engine did not answer.', { cause: e })
    }
    const body = (await res.json().catch(() => null)) as { text?: string; error?: string } | null
    if (!res.ok || !body || typeof body.text !== 'string') {
      throw new Error(body?.error ? `Speech engine: ${body.error}` : `The speech engine answered ${res.status}.`)
    }
    return cleanTranscript(body.text)
  }
}
