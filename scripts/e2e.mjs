// End-to-end check of a built app: node scripts/e2e.mjs <Dumi.exe> <fresh|cpu|import> [screenshot folder]
// Uses its own data folder, no shortcuts and Chromium's fake microphone, so it cannot disturb a running copy.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { page, sleep, until } from './cdp.mjs'

const [exe, mode, shots] = process.argv.slice(2)
const port = 9400 + ['fresh', 'cpu', 'import'].indexOf(mode)
const data = mkdtempSync(join(tmpdir(), 'dumi-e2e-'))
const keys = { holdKey: 0, toggleShortcut: '', pasteLastShortcut: '', sounds: false }
let old = ''
if (mode === 'import') {
  old = join(data, 'old')
  mkdirSync(old)
  writeFileSync(join(old, 'settings.json'), JSON.stringify({ ...keys, language: 'en', vocabulary: ['Мария'], micId: 'gone', model: 'ggml-large-v3-turbo-q5_0.bin' }))
  writeFileSync(join(old, 'history.json'), JSON.stringify([{ id: '1', at: Date.now(), text: 'Kept from before', raw: 'Kept from before', refined: false, app: 'Note', seconds: 1, processMs: 1, peaks: [10, 90, 30] }]))
} else writeFileSync(join(data, 'settings.json'), JSON.stringify(keys))

const app = spawn(exe, [`--remote-debugging-port=${port}`, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${resolve('tests/jfk.wav')}%noloop`],
  { env: { ...process.env, DUMI_DATA_DIR: data, DUMI_IMPORT_DIR: old }, stdio: 'ignore' })
const failed = []
let state = null // the last engine state, to explain a timeout
const check = (name, ok, extra = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, extra); if (!ok) failed.push(name) }
try {
  const p = await page(port, 'index.html')
  const get = (what) => p.eval(`window.dumi.${what}`)
  const t = Date.now()
  await until(async () => (state = await get('getState()')) && (await get('getSettings()')).setup !== 'new' && ['ready', 'error'].includes(state.engine.state), 60000, 'the first start')
  const { engine } = await get('getState()')
  const s = await get('getSettings()')
  check('engine ready', engine.state === 'ready', `${engine.detail} on ${engine.device}, ${Date.now() - t} ms, setup ${s.setup}`)
  await sleep(300)
  const text = await p.eval('document.body.innerText')
  check('says Dumi, never Murmur', text.includes('Dumi') && !/murmur/i.test(text))
  const offer = text.includes('can run Turbo')
  if (mode === 'cpu') check('processor used, Turbo not offered', engine.device === 'CPU' && s.setup === 'done' && !offer)
  if (mode === 'fresh') check('Turbo offered on a fast card', engine.device !== 'CPU' && offer)
  if (mode === 'import') {
    check('settings and history came over', s.vocabulary[0] === 'Мария' && s.micId === 'default' && text.includes('Kept from before') && offer)
    check('old folder unchanged', JSON.parse(readFileSync(join(old, 'settings.json'), 'utf8')).micId === 'gone')
  }
  if (shots) await p.shot(join(shots, `${mode}.png`))
  const before = (await get('getHistory()')).length
  await get('toggleNote()')
  await sleep(6000)
  await get('toggleNote()')
  const [h] = await until(async () => { const l = await get('getHistory()'); return l.length > before && l }, 40000, 'the dictation')
  check('dictation written', /fellow americans/i.test(h.text), `${h.processMs} ms: ${h.text}`)
  if (shots) {
    for (const name of ['Speech model', 'Refine']) {
      await p.eval(`[...document.querySelectorAll('nav button')].find((b) => b.textContent === '${name}').click()`)
      await sleep(1200)
      await p.shot(join(shots, `${mode}-${name.split(' ')[0].toLowerCase()}.png`))
    }
  }
  check('no errors in the console', !p.logs.length, p.logs.join('\n'))
  p.close()
} catch (e) { check(e.message, false, JSON.stringify(state)) } finally { app.kill() }
process.exit(failed.length ? 1 : 0)
