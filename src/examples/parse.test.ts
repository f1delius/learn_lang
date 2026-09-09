import { describe, expect, it } from 'vitest'
import { exampleKey, parseExamples } from './parse'

// A handful of Tanaka Corpus lines: A: (日本語\tEnglish#ID=…) then B: (headwords).
const FIXTURE = [
  'A: 猫が好きです。\tI like cats.#ID=1_1',
  'B: 猫(ねこ) が(#2028930) 好き(すき) です',
  'A: 私は猫を飼っています。\tI have a cat.#ID=1_2',
  'B: 私(わたし)[01] は 猫(ねこ) を 飼う{飼っています}',
  'A: 犬は猫を追いかけた。\tThe dog chased the cat.#ID=1_3',
  'B: 犬(いぬ) は 猫(ねこ) を 追いかける{追いかけた}',
  'A: テレビを見る。\tWatch television.#ID=1_4',
  'B: テレビ を 見る',
  // an A: line with no following B: line is skipped
  'A: これは無視される。\tThis is ignored.#ID=1_5',
  '',
].join('\n')

describe('parseExamples', () => {
  const map = parseExamples(FIXTURE)

  it('indexes a sentence under every headword on its B: line', () => {
    expect(map.get('犬')?.map((s) => s.jp)).toEqual(['犬は猫を追いかけた。'])
    expect(map.get('私')?.map((s) => s.jp)).toEqual(['私は猫を飼っています。'])
    expect(map.get('猫')).toHaveLength(3)
  })

  it('keeps sentences shortest-first and strips the #ID tail from English', () => {
    const neko = map.get('猫')!
    expect(neko[0]).toEqual({ jp: '猫が好きです。', en: 'I like cats.' })
    expect(neko.map((s) => s.jp.length)).toEqual([...neko.map((s) => s.jp.length)].sort((a, b) => a - b))
  })

  it('normalizes headword keys the D2 way (katakana → hiragana)', () => {
    expect(exampleKey('テレビ')).toBe('てれび')
    expect(map.get('てれび')?.[0].jp).toBe('テレビを見る。')
    expect(map.get('テレビ')).toBeUndefined()
  })

  it('skips an A: line with no B: line', () => {
    expect([...map.values()].flat().some((s) => s.jp.includes('無視'))).toBe(false)
  })

  it('dedupes a headword repeated within one B: line', () => {
    const m = parseExamples('A: 猫猫。\tCat cat.#ID=2_1\nB: 猫(ねこ) 猫(ねこ)\n')
    expect(m.get('猫')).toEqual([{ jp: '猫猫。', en: 'Cat cat.' }])
  })
})
