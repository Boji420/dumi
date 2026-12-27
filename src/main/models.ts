import { createHash } from 'node:crypto'
import { copyFileSync, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ModelInfo } from '../shared/types'

const BASE = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/'
const OFFLINE = 'The download stopped. Check your internet connection and try again.'
export const VAD_FILE = 'ggml-silero-v6.2.0.bin'

const CATALOG = [
  {
    file: 'ggml-large-v3-turbo-q5_0.bin', name: 'Turbo', sizeMB: 574, needsMB: 1800,
    note: 'Most accurate, including Bulgarian. Needs a fast graphics card, otherwise every dictation takes 10 seconds or more.',
    sha: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2',
  },
  {
    file: 'ggml-small-q5_1.bin', name: 'Small', sizeMB: 190, needsMB: 1100,
    note: 'Good English, weaker in other languages. Fine without a graphics card.',
    sha: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb',
  },
  {
    file: 'ggml-base-q5_1.bin', name: 'Base', sizeMB: 60, needsMB: 900,
    note: 'Lightest and quickest. Makes the most mistakes.',
    sha: '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898',
  },
]

export class Models {
  private active = new Map<string, { abort: AbortController; progress: number }>()

  constructor(private bundledDir: string, private userDir: string, private changed: () => void) {
    mkdirSync(userDir, { recursive: true })
  }

  /** Folder that holds the model, or null if it is not installed. */
  dirOf(file: string): string | null {
    return [this.userDir, this.bundledDir].find((d) => existsSync(join(d, file))) ?? null
  }

  list(): ModelInfo[] {
    return CATALOG.map(({ sha: _sha, needsMB: _needs, ...m }) => ({
      ...m,
      installed: this.dirOf(m.file) !== null,
      bundled: existsSync(join(this.bundledDir, m.file)),
      progress: this.active.get(m.file)?.progress ?? null,
    }))
  }

  /** The chosen model, or the best one that is installed. */
  resolve(wanted: string): { dir: string; file: string; name: string; needsMB: number } | null {
    const order = [wanted, ...CATALOG.map((m) => m.file)]
    for (const file of order) {
      const entry = CATALOG.find((m) => m.file === file)
      const dir = entry && this.dirOf(file)
      if (!entry || !dir) continue
      // The voice detector must sit beside the model, because the engine gets relative paths only.
      if (!existsSync(join(dir, VAD_FILE))) copyFileSync(join(this.bundledDir, VAD_FILE), join(dir, VAD_FILE))
      return { dir, file, name: entry.name, needsMB: entry.needsMB }
    }
    return null
  }

  async download(file: string): Promise<void> {
    const entry = CATALOG.find((m) => m.file === file)
    if (!entry || this.active.has(file)) return
    const abort = new AbortController()
    const job = { abort, progress: 0 }
    this.active.set(file, job)
    this.changed()
    const part = join(this.userDir, `${file}.part`)
    try {
      const res = await fetch(BASE + file, { signal: abort.signal }).catch((e) => { throw abort.signal.aborted ? e : new Error(OFFLINE) })
      if (!res.ok || !res.body) throw new Error(`The download server answered ${res.status}`)
      const total = Number(res.headers.get('content-length')) || entry.sizeMB * 1e6
      const hash = createHash('sha256')
      let received = 0
      let shown = 0
      const meter = new Transform({
        transform: (chunk: Buffer, _enc, next) => {
          hash.update(chunk)
          received += chunk.length
          job.progress = Math.min(received / total, 1)
          if (job.progress - shown > 0.01) {
            shown = job.progress
            this.changed()
          }
          next(null, chunk)
        },
      })
      await pipeline(Readable.fromWeb(res.body as never), meter, createWriteStream(part), { signal: abort.signal })
      if (hash.digest('hex') !== entry.sha) throw new Error('The downloaded file is damaged. Try again.')
      renameSync(part, join(this.userDir, file))
    } catch (e) {
      rmSync(part, { force: true })
      if (abort.signal.aborted) return
      const code = (e as NodeJS.ErrnoException).code ?? ''
      if (code === 'ENOSPC') throw new Error('The disk is full. Free some space and try again.')
      throw /^(UND_ERR|ECONN|ETIMEDOUT|ERR_STREAM)/.test(code) || (e as Error).message === 'terminated' ? new Error(OFFLINE) : e
    } finally {
      this.active.delete(file)
      this.changed()
    }
  }

  cancel(file: string) {
    this.active.get(file)?.abort.abort()
  }

  remove(file: string) {
    if (!CATALOG.some((m) => m.file === file)) return
    rmSync(join(this.userDir, file), { force: true })
    this.changed()
  }
}
