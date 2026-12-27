import { expect, it } from 'vitest'
import { fixNames, soundKey } from '../src/main/names'

const fix = (t: string, words: string[] = [], rules: { from: string; to: string }[] = []) => fixNames(t, words, rules).text

it('puts well-known names right', () => {
  const cases: [string, string][] = [
    ['I was listening to the new album by the rapper Yeet, and it is really good.', 'I was listening to the new album by the rapper Yeat, and it is really good.'],
    ['See, how it said cloud code.', 'See, how it said Claude Code.'],
    ['Playboy Cardi just dropped a new song with Central C.', 'Playboi Carti just dropped a new song with Central Cee.'],
    ["Yeet's new song is out.", "Yeat's new song is out."],
    ['I made it with next js and put it on versel.', 'I made it with Next.js and put it on Vercel.'],
    ['I feel Wesper Flow was smarter.', 'I feel Wispr Flow was smarter.'],
    ['This song by The Weekend is great.', 'This song by The Weeknd is great.'],
    ['Do you want to play fortnight or valerant?', 'Do you want to play Fortnite or Valorant?'],
    ['Слушам новата песен на Yeet.', 'Слушам новата песен на Yeat.'],
  ]
  for (const [heard, meant] of cases) expect(fix(heard)).toBe(meant)
})

it('leaves ordinary words alone', () => {
  for (const t of [
    'I can see a cloud in the sky, and yeet is a funny word.', 'I saved the code in the cloud.', 'We listen to music on the weekend.',
    'He was away for a fortnight.', 'Google Cloud is a new model of hosting.', 'The gunner fired.', 'Mail me at bob@github.com or see https://github.com/x.',
    'The clock goes tick tock.', 'Open the central cabinet.', 'It costs fifty cents.', 'Здравей, как си?',
  ]) expect(fix(t)).toBe(t)
})

it('uses the words the user added, by sound', () => {
  expect(soundKey('Yeet')).toBe(soundKey('Yeat'))
  expect(fix('I like Yeet a lot.', ['Yeat'])).toBe('I like Yeat a lot.')
  expect(fix('Do not yeet the ball.', ['Yeat'])).toBe('Do not yeet the ball.')
  expect(fix("I met Katherin and Sofya's friend.", ['Katherine', 'Sofia'])).toBe("I met Katherine and Sofya's friend.")
  expect(fix('Mario called Maria.', ['Maria'])).toBe('Mario called Maria.')
  expect(fix('Ask the new Anna Filips please.', ['Anna Philips'])).toBe('Ask the new Anna Philips please.')
})

it('lets the user overrule it and reports the names', () => {
  expect(fix('Open cloud code.', [], [{ from: 'Cloud Code', to: 'X' }])).toBe('Open cloud code.')
  expect(fixNames('Ask chat gpt.', [], []).names).toEqual(['ChatGPT'])
})
