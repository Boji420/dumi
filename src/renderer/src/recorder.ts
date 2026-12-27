import type { Recording } from '../../shared/types'

const RATE = 16000 // what Whisper expects
const TAIL_MS = 160 // people let go of the key while still finishing the last word

const WORKLET = `registerProcessor('tap', class extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0][0]; if (c) this.port.postMessage(c.slice(0)); return true }
})`

export function encodeWav(chunks: Float32Array[], rate = RATE): ArrayBuffer {
  const n = chunks.reduce((a, c) => a + c.length, 0)
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, n * 2, true)
  let o = 44
  for (const c of chunks) for (const x of c) {
    const s = Math.max(-1, Math.min(1, x))
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true)
    o += 2
  }
  return buf
}

/** The recording's own outline, 0..100, drawn as the voiceprint. */
export function voiceprint(chunks: Float32Array[], points = 72): number[] {
  const n = chunks.reduce((a, c) => a + c.length, 0)
  if (!n) return []
  const sums = new Float64Array(points)
  const counts = new Float64Array(points)
  let i = 0
  for (const c of chunks) for (const x of c) {
    const p = Math.min(points - 1, Math.floor((i++ / n) * points))
    sums[p] += x * x
    counts[p]++
  }
  const rms = Array.from(sums, (s, k) => Math.sqrt(s / Math.max(1, counts[k])))
  const top = Math.max(...rms, 1e-6)
  return rms.map((r) => Math.round((r / top) * 100))
}

export class Recorder {
  level = 0
  private chunks: Float32Array[] = []
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private opening: Promise<void> | null = null

  constructor(private lost: () => void) {}

  start(micId: string): Promise<void> {
    this.opening = this.open(micId)
    return this.opening
  }

  private async open(micId: string) {
    this.close()
    this.chunks = []
    const audio = (deviceId?: string): MediaStreamConstraints => ({
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true,
      },
    })
    try {
      this.stream = await navigator.mediaDevices.getUserMedia(audio(micId === 'default' ? undefined : micId))
    } catch (e) {
      // The chosen microphone was unplugged: use whatever Windows uses.
      if (micId === 'default' || (e as Error).name !== 'OverconstrainedError') throw e
      this.stream = await navigator.mediaDevices.getUserMedia(audio())
    }
    this.stream.getTracks()[0].onended = () => this.lost()
    const ctx = new AudioContext({ sampleRate: RATE })
    this.ctx = ctx
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
    await ctx.audioWorklet.addModule(url)
    URL.revokeObjectURL(url)
    const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0 })
    tap.port.onmessage = (e: MessageEvent<Float32Array>) => {
      this.chunks.push(e.data)
      let s = 0
      for (const x of e.data) s += x * x
      this.level = Math.max(Math.sqrt(s / e.data.length), this.level * 0.9)
    }
    ctx.createMediaStreamSource(this.stream).connect(tap)
    await ctx.resume()
  }

  async stop(discard: boolean): Promise<Recording | null> {
    await this.opening?.catch(() => {})
    if (discard) {
      this.close()
      return null
    }
    await new Promise((r) => setTimeout(r, TAIL_MS))
    const chunks = this.chunks
    this.close()
    const n = chunks.reduce((a, c) => a + c.length, 0)
    let sum = 0
    for (const c of chunks) for (const x of c) sum += x * x
    return { wav: encodeWav(chunks), seconds: n / RATE, rms: n ? Math.sqrt(sum / n) : 0, peaks: voiceprint(chunks) }
  }

  private close() {
    this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop() })
    void this.ctx?.close()
    this.stream = null
    this.ctx = null
    this.level = 0
  }
}

export function micError(e: Error): string {
  if (e.name === 'NotAllowedError') return 'Windows blocks the microphone. Allow it in Windows Settings, Privacy, Microphone.'
  if (e.name === 'NotFoundError') return 'No microphone found. Plug one in and try again.'
  if (e.name === 'NotReadableError') return 'Another app is holding the microphone.'
  return `Microphone problem: ${e.message}`
}
