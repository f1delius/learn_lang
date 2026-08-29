import { describe, expect, it } from 'vitest'
import {
  toDictKanji,
  toDictWord,
  wordForms,
  type RawJMWord,
  type RawKanjiChar,
} from './transform'

const neko: RawJMWord = {
  id: '1467640',
  kanji: [{ text: '猫', common: true, tags: [] }],
  kana: [{ text: 'ねこ', common: true, tags: [] }],
  sense: [
    {
      partOfSpeech: ['n'],
      field: [],
      misc: ['uk'],
      dialect: [],
      gloss: [
        { lang: 'eng', text: 'cat (Felis catus)' },
        { lang: 'dut', text: 'kat' },
      ],
    },
    {
      partOfSpeech: ['n'],
      field: [],
      misc: [],
      dialect: [],
      gloss: [{ lang: 'eng', text: 'shamisen' }],
    },
  ],
}

describe('toDictWord', () => {
  it('keeps only English glosses and flags common', () => {
    const w = toDictWord(neko)
    expect(w.common).toBe(true)
    expect(w.kanji).toEqual(['猫'])
    expect(w.senses[0].glosses).toEqual(['cat (Felis catus)'])
    expect(w.senses[0].labels).toEqual(['uk'])
    expect(w.senses[1].glosses).toEqual(['shamisen'])
  })
})

describe('wordForms', () => {
  it('indexes every kanji and kana form, kana-folded', () => {
    const forms = wordForms({
      ...neko,
      kana: [{ text: 'ネコ', common: false, tags: [] }],
    })
    expect(forms).toContain('猫')
    expect(forms).toContain('ねこ')
  })
})

const mizu: RawKanjiChar = {
  literal: '水',
  misc: { grade: 1, strokeCounts: [4], frequency: 223, jlptLevel: 4 },
  readingMeaning: {
    groups: [
      {
        readings: [
          { type: 'pinyin', value: 'shui3' },
          { type: 'ja_on', value: 'スイ' },
          { type: 'ja_kun', value: 'みず' },
          { type: 'ja_kun', value: 'みず-' },
        ],
        meanings: [
          { lang: 'en', value: 'water' },
          { lang: 'fr', value: 'eau' },
        ],
      },
    ],
    nanori: ['み', 'みな'],
  },
}

describe('toDictKanji', () => {
  it('splits on/kun readings and keeps English meanings', () => {
    const k = toDictKanji(mizu)
    expect(k).toMatchObject({
      literal: '水',
      strokeCount: 4,
      grade: 1,
      jlpt: 4,
      onReadings: ['スイ'],
      kunReadings: ['みず', 'みず-'],
      meanings: ['water'],
      nanori: ['み', 'みな'],
    })
  })
})
