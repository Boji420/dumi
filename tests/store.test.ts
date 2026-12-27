import { mkdtempSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { importMurmur, Store } from '../src/main/store'
import { TURBO } from '../src/shared/types'

const folder = () => mkdtempSync(join(tmpdir(), 'думи-'))

it('carries settings and history over from Murmur once, and leaves the original alone', () => {
  const [old, dir] = [folder(), folder()]
  const settings = JSON.stringify({ language: 'bg', vocabulary: ['Мария'], micId: 'abc', refine: { enabled: true, model: 'qwen2.5:3b' } })
  writeFileSync(join(old, 'settings.json'), settings)
  writeFileSync(join(old, 'history.json'), JSON.stringify([{ id: '1', text: 'Здравей' }]))
  importMurmur(old, dir)
  const s = new Store(dir)
  expect(s.settings).toMatchObject({ language: 'bg', vocabulary: ['Мария'], micId: 'default', model: TURBO, setup: 'offer-turbo', refine: { enabled: true, model: 'qwen2.5:3b', style: 'clean' } })
  expect(s.history).toHaveLength(1)
  expect(readFileSync(join(old, 'settings.json'), 'utf8')).toBe(settings)

  s.update({ language: 'en' })
  importMurmur(old, dir)
  expect(new Store(dir).settings.language).toBe('en')
})

it('starts fresh without Murmur, and survives a damaged old file', () => {
  const dir = folder()
  importMurmur('', dir)
  expect(new Store(dir).settings.setup).toBe('new')

  const [old, next] = [folder(), folder()]
  writeFileSync(join(old, 'settings.json'), '{oops')
  importMurmur(old, next)
  expect(new Store(next).settings.language).toBe('auto')
  expect(existsSync(join(old, 'settings.json'))).toBe(true)
})
