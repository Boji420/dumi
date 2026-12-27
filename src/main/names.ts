import type { Replacement } from '../shared/types'

/**
 * Speech recognition spells by sound, so "Yeat" comes out as "Yeet". This puts well-known names right.
 * `heard` holds wrong spellings, lower case. With `near`, the topic must fit as well, because the wrong
 * spelling is also an ordinary word. With `capital`, it must also have been written like a name.
 */
interface Name { name: string; heard: string[]; near?: RegExp; capital?: true }

const word = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`, 'iu')
const MUSIC = word('rap|rappers?|raps|songs?|albums?|tracks?|music|mixtape|concert|spotify|playlist|lyrics|verse|singers?|artists?|feat|ft|listen|listening|listened|рапър|рапъри|песен|песни|песента|албум|албума|музика|концерт|слушам|слушах|слуша')
const GAME = word('play|playing|played|game|games|gaming|skins?|squad|lobby|battle|epic|игра|играя|играем|играх|скин')
const AI = word('ai|model|models|anthropic|chatgpt|gpt|chatbot|prompt|prompts|opus|sonnet|haiku')

const NAMES: Name[] = [
  // Music
  { name: 'Yeat', heard: ['yeet', 'yeete', 'yeates'], near: MUSIC },
  { name: 'Playboi Carti', heard: ['playboy carti', 'playboy cardi', 'playboi cardi', 'playboy cardy', 'playboy carty'] },
  { name: 'Central Cee', heard: ['central c', 'central see', 'central sea'] },
  { name: 'Travis Scott', heard: ['travis scot'] },
  { name: 'Kendrick Lamar', heard: ['kendrick lamarr', 'kendrik lamar', 'kendrick lemar'] },
  { name: 'Kanye West', heard: ['kanya west', 'kanye vest', 'conya west'] },
  { name: 'The Weeknd', heard: ['the weekend'], near: MUSIC, capital: true },
  { name: 'Ariana Grande', heard: ['ariana grandy', 'arianna grande', 'ariana grandi'] },
  { name: 'Metro Boomin', heard: ['metro booming', 'metro boomen'] },
  { name: 'Don Toliver', heard: ['don tolliver', 'don taliver'] },
  { name: 'Lil Uzi Vert', heard: ['little uzi vert', 'lil uzi vurt', 'lil uzi verte', 'lil oozy vert'] },
  { name: 'Lil Wayne', heard: ['little wayne', 'lil wane'] },
  { name: 'Lil Yachty', heard: ['little yachty', 'lil yachti', 'lil yati'] },
  { name: 'Juice WRLD', heard: ['juice world'], near: MUSIC },
  { name: 'A$AP Rocky', heard: ['asap rocky', 'a sap rocky'] },
  { name: 'Baby Keem', heard: ['baby keen', 'baby keim'] },
  { name: 'Gunna', heard: ['gunner'], near: MUSIC, capital: true },
  { name: 'SZA', heard: ['siza', 'scissa'], near: MUSIC },
  { name: 'Billie Eilish', heard: ['billy eilish', 'billie eyelish', 'billy eyelish', 'billie elish', 'billy elish'] },
  { name: 'Dua Lipa', heard: ['dua leepa', 'doa lipa', 'dualipa'] },
  { name: 'Post Malone', heard: ['post malon', 'post maloan'] },
  { name: '50 Cent', heard: ['fifty cent'], near: MUSIC },
  { name: 'NBA YoungBoy', heard: ['nba young boy', 'nba youngboy'] },
  // People online
  { name: 'MrBeast', heard: ['mr beast', 'mr. beast', 'mister beast'] },
  { name: 'IShowSpeed', heard: ['i show speed', 'ishow speed', 'ishowspeed'] },
  { name: 'Kai Cenat', heard: ['kai sanat', 'kai senat', 'kai cenet', 'kai senate', 'kai cinnat'] },
  { name: 'PewDiePie', heard: ['pewdie pie', 'pewdiepie', 'pewty pie'] },
  // AI and code
  { name: 'Claude Code', heard: ['cloud code', 'clod code', 'clawed code', 'claud code', 'claude code'] },
  { name: 'Claude', heard: ['clod', 'claud'], near: AI },
  { name: 'Claude', heard: ['cloud'], near: word('anthropic|opus|sonnet|haiku'), capital: true },
  { name: 'ChatGPT', heard: ['chat gpt', 'chat g p t', 'chat gbt', 'chatgpt', 'chad gpt'] },
  { name: 'OpenAI', heard: ['open ai'] },
  { name: 'Ollama', heard: ['olama', 'o llama', 'oh llama'] },
  { name: 'Wispr Flow', heard: ['whisper flow', 'wisper flow', 'wesper flow', 'vesper flow'] },
  { name: 'Hugging Face', heard: ['huggingface', 'hugging phase'] },
  { name: 'GitHub', heard: ['git hub', 'get hub', 'github'] },
  { name: 'Vercel', heard: ['versel', 'vercell', 'versell', 'vercel'] },
  { name: 'Supabase', heard: ['superbase', 'supa base', 'super base'] },
  { name: 'Next.js', heard: ['next js', 'nextjs', 'next.js', 'next jay s'] },
  { name: 'Node.js', heard: ['node js', 'nodejs', 'node.js'] },
  { name: 'JavaScript', heard: ['java script', 'javascript'] },
  { name: 'TypeScript', heard: ['type script', 'typescript'] },
  { name: 'VS Code', heard: ['vs code', 'v s code', 'vscode'] },
  // Apps and games
  { name: 'YouTube', heard: ['you tube', 'youtube'] },
  { name: 'TikTok', heard: ['tick tock', 'tik tok', 'tick tok'], near: word('videos?|post|posted|app|viral|scroll|scrolling|followers?|watch|watching|watched|youtube|instagram') },
  { name: 'WhatsApp', heard: ["what's app", 'whats app', 'whatsapp'] },
  { name: 'PlayStation', heard: ['play station', 'playstation'] },
  { name: 'Counter-Strike', heard: ['counter strike', 'counterstrike'] },
  { name: 'Valorant', heard: ['valerant', 'valorent', 'valourant', 'velorant'] },
  { name: 'Fortnite', heard: ['fortnight', 'fort night', 'fort nite', 'fortnite'], near: GAME },
  { name: 'Roblox', heard: ['row blocks', 'robloks', 'roblocks'], near: GAME },
  { name: 'Minecraft', heard: ['mine craft', 'mindcraft', 'minecraft'], near: GAME },
]

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const phrase = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}_.@/-])${s.split(' ').map(esc).join('\\s+')}(?![\\p{L}\\p{N}_@/])`, 'giu')
const isCapital = (s: string) => /^\p{Lu}/u.test(s)
const startsSentence = (text: string, at: number) => /(^|[.!?…]\s*)["“„(]?$/u.test(text.slice(0, at))

const BUILT_IN = NAMES.flatMap((n) => n.heard.map((h) => ({ ...n, h, re: phrase(h) })))

/** Two English spellings with the same key are said the same way: yeet and yeat, versel and vercel. */
export function soundKey(w: string): string {
  return w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/z/g, 's')
    .replace(/ee|ea|ie/g, 'i').replace(/y$/, 'i').replace(/(.)\1+/gu, '$1').replace(/(?<=..)e$/, '')
}

/** The user's own words. They asked for these spellings, so sounding the same is enough. */
function fixOwnWords(text: string, words: string[]): string {
  for (const own of words) {
    const parts = own.trim().split(/\s+/)
    const keys = parts.map(soundKey)
    if (keys.some((k) => k.length < 3)) continue
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${parts.map(() => "[\\p{L}\\p{N}'’]+").join('\\s+')}(?![\\p{L}\\p{N}])`, 'gu')
    // Overlapping matches matter for phrases, so walk word by word.
    for (let m: RegExpExecArray | null; (m = re.exec(text)); ) {
      const same = m[0].split(/\s+/).every((w, i) => soundKey(w.replace(/['’]s$/, '')) === keys[i])
      // "yeet" in the middle of a sentence is the ordinary word; "Yeet" is the name.
      if (!same || (isCapital(own) && parts.length === 1 && !isCapital(m[0]))) {
        re.lastIndex = m.index + m[0].split(/\s/)[0].length
        continue
      }
      const fixed = own.trim() + (/['’]s$/.exec(m[0])?.[0] ?? '')
      text = text.slice(0, m.index) + fixed + text.slice(m.index + m[0].length)
      re.lastIndex = m.index + fixed.length
    }
  }
  return text
}

/** Returns the text with names put right, and the names it contains, so the AI clean-up can keep them. */
export function fixNames(text: string, words: string[], rules: Replacement[]): { text: string; names: string[] } {
  const taken = new Set(rules.map((r) => r.from.trim().toLowerCase())) // the user's own rule decides
  const names = new Set<string>()
  for (const n of BUILT_IN) {
    if (taken.has(n.h) || (n.near && !n.near.test(text))) continue
    text = text.replace(n.re, (m: string, at: number, all: string) => {
      if (n.capital && (!isCapital(m) || startsSentence(all, at))) return m
      names.add(n.name)
      return n.name
    })
  }
  return { text: fixOwnWords(text, words), names: [...names] }
}
