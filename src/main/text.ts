import type { Replacement } from '../shared/types'

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Joins whisper segments and drops sound tags such as [BLANK_AUDIO] or (music). */
export function cleanTranscript(raw: string): string {
  const text = raw
    .replace(/\[[^\]\n]{1,40}\]/g, ' ')
    .replace(/[♪♫]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  // The whole result is one sound tag: "(wind blowing)", "*sighs*"
  if (/^(\([^)]*\)|\*[^*]*\*)[.!]?$/.test(text)) return ''
  return /[\p{L}\p{N}]/u.test(text) ? text : ''
}

const FILLER = 'u+[hm]+|e+r+m+|h+m+|ъ{2,}|you know|i mean'
const SOUND = /(?<![\p{L}\p{N}'’-])(?:u+[hm]+|e+r+m+|ъ{2,})(?![\p{L}\p{N}'’-])/giu

/**
 * Removes speech noise without AI: um, uh, "you know" between commas, and stuttered words.
 * Only patterns that are safe on their own; "you know him" and "I mean it" stay.
 */
export function removeFillers(text: string): string {
  let t = text
  const between = new RegExp(`,\\s*(?:${FILLER})\\s*(?=[,.!?…])`, 'giu')
  // "the, uh, budget": no comma belongs after a word like "the"
  const afterSmallWord = new RegExp(`(?<![\\p{L}\\p{N}'’-])(the|a|an|to|of|my|your|our|with|for|at|from|and|but|or|is|are|was|were|need|want|have|has|и|или|но|е|са|на|в|с|за|от|до),\\s*(?:u+[hm]+|e+r+m+|h+m+|ъ{2,}),`, 'giu')
  for (let last = ''; last !== t; ) {
    last = t
    t = t.replace(afterSmallWord, '$1')
    t = t.replace(between, '')
  }
  return t
    .replace(new RegExp(`(^|[.!?…]\\s+)(?:(?:${FILLER}),\\s*)+(\\p{L}?)`, 'giu'), (_m, start: string, next: string) => start + next.toUpperCase())
    .replace(new RegExp(`${SOUND.source}[,.…]*`, 'giu'), '')
    // "the the", "we, we"; real doubles such as "had had" and "very very" stay
    .replace(/(?<![\p{L}\p{N}'’-])(the|a|an|i|we|you|he|she|it|they|to|of|in|is|and|but|my|на|в|и|да|се|че|аз|той|тя|ние|за)(?:,?\s+\1)+(?![\p{L}\p{N}'’-])/giu, '$1')
    .replace(/\s+([,.!?…])/g, '$1')
    .replace(/([,])(?:\s*,)+/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.]+/, '')
    .trim()
}

/** Exact spellings the user asked for. Whole words, any case. One pass, so results are never replaced again. */
export function applyReplacements(text: string, rules: Replacement[]): string {
  const live = rules.filter((r) => r.from.trim()).sort((a, b) => b.from.length - a.from.length)
  if (!live.length) return text
  const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
  const map = new Map(live.map((r) => [key(r.from), r.to]))
  const alternatives = live.map((r) => key(r.from).split(' ').map(esc).join('\\s+')).join('|')
  const re = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`, 'giu')
  return text.replace(re, (m) => map.get(key(m)) ?? m)
}

/** Whisper only reads the last ~224 tokens of a prompt, so the list is kept short, newest words first. */
export function vocabularyPrompt(words: string[], maxChars = 500): string {
  const picked: string[] = []
  let length = 0
  for (const w of [...words].reverse()) {
    if (length + w.length + 2 > maxChars) break
    picked.push(w)
    length += w.length + 2
  }
  return picked.length ? `Glossary: ${picked.join(', ')}.` : ''
}

/** Removes wrappers small models like to add around their answer. */
export function unwrapRefined(out: string): string {
  let t = out.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
  t = t.replace(/^```\w*\n([\s\S]*?)\n?```$/, '$1').trim()
  t = t.replace(/^<\/?(?:dictation|text|output)>\s*|\s*<\/?(?:dictation|text|output)>$/g, '').trim()
  const quoted = /^["“„]([^"“”„]*)["”“]$/.exec(t)
  return quoted ? quoted[1].trim() : t
}

/** True when the AI answered, translated or invented instead of editing. `strict` is for styles that must keep the wording. */
export function refinedLooksWrong(raw: string, out: string, strict = false): boolean {
  if (!out) return true
  if (out.length > raw.length * 1.6 + 40) return true
  // A question that lost its question mark was answered, not edited.
  if (raw.includes('?') && !out.includes('?')) return true
  // Small models sometimes glue Latin and Cyrillic letters into one broken word.
  const mixed = /[A-Za-z][\u0400-\u04ff]|[\u0400-\u04ff][A-Za-z]/
  if (mixed.test(out) && !mixed.test(raw)) return true
  // Compare word beginnings, so "meet" and "meeting" count as the same word.
  const stems = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).map((w) => w.slice(0, 4)))
  const before = stems(raw)
  const after = stems(out)
  if (before.size < 3) return false
  const shared = [...after].filter((w) => before.has(w)).length
  const kept = shared / before.size
  const familiar = after.size ? shared / after.size : 0
  // Small models misspell Bulgarian. When only tidying, a word nobody said is a mistake.
  if (strict && [...after].some((w) => /[\u0400-\u04ff]/.test(w) && !before.has(w))) return true
  return strict ? kept < 0.6 || familiar < 0.7 : kept < 0.25 || familiar < 0.4
}
