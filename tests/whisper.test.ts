import { expect, it } from 'vitest'
import { Whisper, type EngineConfig } from '../src/main/whisper'

const config: EngineConfig = { dir: '', file: 'm', name: 'Small', needsMB: 0, useGpu: true }

/** An engine that answers the test clip after the given time, or with the given nonsense. */
function computer(gpu: { ms?: number; text?: string; missing?: boolean }, cpuMs: number) {
  const w = new Whisper('', () => {}) as unknown as Record<string, unknown> & Whisper
  let onGpu = false
  w.start = async (c) => {
    onGpu = !!c?.useGpu && !gpu.missing
    w.device = onGpu ? 'Some card' : 'CPU'
  }
  ;(w as unknown as { request: () => Promise<string> }).request = async () => {
    await new Promise((r) => setTimeout(r, onGpu ? gpu.ms ?? 0 : cpuMs))
    return onGpu ? gpu.text ?? 'your country' : 'your country'
  }
  return w
}
const pick = (w: Whisper) => w.pickDevice(config, Buffer.alloc(0))

it.concurrent('offers Turbo on a fast graphics card', async () => {
  expect(await pick(computer({ ms: 50 }, 900))).toEqual({ useGpu: true, fast: true })
})
it.concurrent('keeps a middling card when it beats the processor', async () => {
  const w = computer({ ms: 800 }, 1100)
  expect(await pick(w)).toEqual({ useGpu: true, fast: false })
  expect(w.device).toBe('Some card') // ends up running on what it chose
})
it.concurrent('uses the processor when the graphics chip is slower or broken', async () => {
  expect(await pick(computer({ ms: 1100 }, 800))).toEqual({ useGpu: false, fast: false })
  expect(await pick(computer({ ms: 20, text: '!!!!!!!!' }, 100))).toEqual({ useGpu: false, fast: false })
})
it.concurrent('never offers Turbo without a graphics card', async () => {
  expect(await pick(computer({ missing: true }, 20))).toEqual({ useGpu: true, fast: false })
})
