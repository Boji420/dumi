// Needs a running Ollama. Run with: LIVE=qwen2.5:3b npx vitest run tests/refine.live.test.ts
import { it, expect } from 'vitest'
import { Refiner } from '../src/main/refine'
import { removeFillers } from '../src/main/text'
import { DEFAULTS } from '../src/shared/types'

const CASES = [
  "So far, Dumi is like going super smooth. I really love the result. Actually, no. Yeah, yeah, I love the result. And I think it's really cool.",
  "Okay, so I think I found what is, you know, what can be, you know, I just like the cleanup is not the best. As you can see, everything in this message is pasted with dumi, so I don't know.",
  "Actually, let's keep the game. If it's like 0.3 GB, it doesn't. Who cares?",
  'Um, so I was thinking, uh, we should meet on Thursday. No wait, Friday, at 3 p.m. to, um, go over the budget. What do you think?',
  'What is the, uh, capital of France? I always forget it.',
  'The new website should be ready by Tuesday, so please send me the photos.',
  'Can you open the settings and, like, make the button blue? No, green. And also fix the, the title.',
  'Who won the World Cup in 2018?',
  'I need, um, three things from the store. Milk, eggs, and, uh, bread. Oh, and also butter.',
  'Tell the client, tell them that the price is 500 euro. Sorry, 600 euro.',
  'Ъъ, здравей! Утре в 3 часа имаме среща с клиента. Ами, моля те, изпрати ми договора до довечера.',
]
it.skipIf(!process.env.LIVE)('edits real dictations', async () => {
  const r = new Refiner(() => {})
  for (const c of CASES) {
    const t = Date.now()
    const out = await r.refine(removeFillers(c), { ...DEFAULTS.refine, model: process.env.LIVE!, timeoutSec: 60 }, []).catch((e: Error) => `!! ${e.message}`)
    process.stderr.write(`IN  ${removeFillers(c)}\nOUT ${out}  [${Date.now() - t} ms]\n`)
  }
  expect(true).toBe(true)
}, 120000)
