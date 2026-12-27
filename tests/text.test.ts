import { describe, expect, it } from 'vitest'
import { applyReplacements, cleanTranscript, removeFillers, refinedLooksWrong, unwrapRefined, vocabularyPrompt } from '../src/main/text'
import { encodeWav, voiceprint } from '../src/renderer/src/recorder'

describe('cleanTranscript', () => {
  it('joins segments and drops sound tags', () => {
    expect(cleanTranscript(' Hello there.\n How are you? [BLANK_AUDIO]\n')).toBe('Hello there. How are you?')
  })
  it('returns nothing for pure noise', () => {
    for (const t of ['[BLANK_AUDIO]', ' (wind blowing)', '*sighs*', '...', '♪♪', '']) expect(cleanTranscript(t)).toBe('')
  })
  it('keeps ordinary parentheses and Cyrillic', () => {
    expect(cleanTranscript('Call me (tomorrow).')).toBe('Call me (tomorrow).')
    expect(cleanTranscript('Здравей, как си?')).toBe('Здравей, как си?')
  })
})

describe('applyReplacements', () => {
  it('matches whole words in any case', () => {
    expect(applyReplacements('Cooper netties and coopernettiesx', [{ from: 'cooper netties', to: 'Kubernetes' }])).toBe('Kubernetes and coopernettiesx')
  })
  it('works with Cyrillic word borders', () => {
    expect(applyReplacements('Божи каза, божил не.', [{ from: 'божи', to: 'Bozhi' }])).toBe('Bozhi каза, божил не.')
  })
  it('treats special characters literally and never replaces twice', () => {
    expect(applyReplacements('a then b', [{ from: 'a', to: 'b' }, { from: 'b', to: '$&' }])).toBe('b then $&')
    expect(applyReplacements('use c++ now', [{ from: 'c++', to: 'C++' }])).toBe('use C++ now')
  })
  it('prefers the longer phrase and ignores empty rules', () => {
    expect(applyReplacements('my email address', [{ from: 'my email', to: 'X' }, { from: 'my email address', to: 'Y' }, { from: ' ', to: 'Z' }])).toBe('Y')
  })
})

describe('removeFillers', () => {
  it('takes out speech noise', () => {
    expect(removeFillers("I found what is, you know, what can be, you know, better.")).toBe('I found what is, what can be, better.')
    expect(removeFillers('Um, so I was thinking, uh, we should go over the the budget.')).toBe('So I was thinking, we should go over the budget.')
    expect(removeFillers('Ъъ, здравей, ъъ, как си?')).toBe('Здравей, как си?')
    expect(removeFillers('What is the, uh, capital? Go to, um, uh, the shop.')).toBe('What is the capital? Go to the shop.')
    expect(removeFillers('Um.')).toBe('')
  })
  it('leaves real words alone', () => {
    for (const t of ['Do you know him?', 'I mean it.', 'She had had enough.', 'That is very, very good.', 'The umbrella is in the hummer.', 'Call me at 3 p.m. tomorrow.', 'visit example.com now', 'It is what it is.'])
      expect(removeFillers(t)).toBe(t)
  })
})

describe('vocabularyPrompt', () => {
  it('is empty without words and bounded with many', () => {
    expect(vocabularyPrompt([])).toBe('')
    const p = vocabularyPrompt(Array.from({ length: 400 }, (_, i) => `word${i}`))
    expect(p.length).toBeLessThan(530)
    expect(p).toContain('word399')
  })
})

describe('AI output checks', () => {
  it('unwraps common wrappers', () => {
    expect(unwrapRefined('<think>hm</think>\n"Hello there."')).toBe('Hello there.')
    expect(unwrapRefined('<dictation>\nHi.\n</dictation>')).toBe('Hi.')
    expect(unwrapRefined('He said "hi" and left.')).toBe('He said "hi" and left.')
  })
  it('accepts an edit and rejects an answer', () => {
    const raw = 'um what is the uh capital of france i keep forgetting'
    expect(refinedLooksWrong(raw, 'What is the capital of France? I keep forgetting.')).toBe(false)
    expect(refinedLooksWrong(raw, 'Paris has been the seat of government for many centuries now.')).toBe(true)
    expect(refinedLooksWrong(raw, '')).toBe(true)
    expect(refinedLooksWrong('Изпрати ми договора до довечера.', 'Изпрати ми договора до двTableCella.')).toBe(true)
    expect(refinedLooksWrong('Моля те, изпрати ми договора до довечера.', 'Моля, изпрати ми договора до двиле.', true)).toBe(true)
    expect(refinedLooksWrong('Who won the World Cup in 2018?', 'Brazil won the World Cup in 2018.')).toBe(true)
    // Real answers small models gave when they should have edited.
    const q = 'What is the, uh, capital of France? I always forget it.'
    expect(refinedLooksWrong(q, 'Paris', true)).toBe(true)
    expect(refinedLooksWrong(q, 'Paris is the capital of France.', true)).toBe(true)
    expect(refinedLooksWrong(q, 'What is the capital of France? I always forget it.', true)).toBe(false)
    const um = 'um so I was thinking we should uh we should meet on thursday no wait friday at like 3 pm to go over the the budget'
    expect(refinedLooksWrong(um, 'So I was thinking we should meet on Friday at 3 pm to go over the budget.', true)).toBe(false)
    expect(refinedLooksWrong('hello', 'x'.repeat(200))).toBe(true)
  })
})

describe('recording format', () => {
  it('writes a valid 16 kHz mono WAV and clips safely', () => {
    const v = new DataView(encodeWav([new Float32Array([0, 1, -1]), new Float32Array([2])]))
    expect(v.byteLength).toBe(52)
    expect(v.getUint32(24, true)).toBe(16000)
    expect([44, 46, 48, 50].map((o) => v.getInt16(o, true))).toEqual([0, 32767, -32768, 32767])
  })
  it('makes a bounded voiceprint', () => {
    const p = voiceprint([Float32Array.from({ length: 7200 }, (_, i) => (i < 3600 ? 0.1 : 0.5))])
    expect(p).toHaveLength(72)
    expect(p[0]).toBe(20)
    expect(p[71]).toBe(100)
    expect(voiceprint([])).toEqual([])
  })
})

