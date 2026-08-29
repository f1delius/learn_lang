import { beforeEach, describe, expect, it } from 'vitest'
import { dictDb } from './db'
import { ingestJmdict, ingestKanjidic } from './ingest'
import { kanjiCharsIn, lookup, lookupKanji, lookupWords } from './lookup'

beforeEach(async () => {
  await Promise.all([dictDb.words.clear(), dictDb.kanji.clear()])
  await ingestJmdict({
    version: '1',
    dictDate: '2026-01-01',
    tags: {},
    words: [
      {
        id: 'neko',
        kanji: [{ text: '猫', common: true, tags: [] }],
        kana: [{ text: 'ねこ', common: true, tags: [] }],
        sense: [
          { partOfSpeech: ['n'], field: [], misc: [], dialect: [], gloss: [{ lang: 'eng', text: 'cat' }] },
        ],
      },
      {
        id: 'neko-rare',
        kanji: [{ text: '寝子', common: false, tags: [] }],
        kana: [{ text: 'ねこ', common: false, tags: [] }],
        sense: [
          { partOfSpeech: ['n'], field: [], misc: [], dialect: [], gloss: [{ lang: 'eng', text: 'sleeping child' }] },
        ],
      },
      {
        id: 'shatsu',
        kanji: [],
        kana: [{ text: 'シャツ', common: true, tags: [] }],
        sense: [
          { partOfSpeech: ['n'], field: [], misc: [], dialect: [], gloss: [{ lang: 'eng', text: 'shirt' }] },
        ],
      },
    ],
  })
  await ingestKanjidic({
    version: '1',
    characters: [
      {
        literal: '猫',
        misc: { grade: 8, strokeCounts: [11], frequency: 1188, jlptLevel: 2 },
        readingMeaning: {
          groups: [{ readings: [{ type: 'ja_kun', value: 'ねこ' }], meanings: [{ lang: 'en', value: 'cat' }] }],
          nanori: [],
        },
      },
    ],
  })
})

describe('kanjiCharsIn', () => {
  it('pulls unique kanji, ignoring kana and latin', () => {
    expect(kanjiCharsIn('猫の子猫 cat')).toEqual(['猫', '子'])
  })
})

describe('lookupWords', () => {
  it('finds by kanji form', async () => {
    const words = await lookupWords('猫')
    expect(words.map((w) => w.id)).toContain('neko')
  })

  it('finds by kana reading and puts the common entry first', async () => {
    const words = await lookupWords('ねこ')
    expect(words[0].id).toBe('neko')
    expect(words.map((w) => w.id)).toContain('neko-rare')
  })

  it('finds by romaji', async () => {
    const words = await lookupWords('neko')
    expect(words.map((w) => w.id)).toContain('neko')
  })

  it('finds a katakana word by its hiragana reading', async () => {
    const words = await lookupWords('しゃつ')
    expect(words.map((w) => w.id)).toContain('shatsu')
  })

  it('does not leak the internal forms index', async () => {
    const [word] = await lookupWords('猫')
    expect(word).not.toHaveProperty('forms')
  })
})

describe('lookupKanji', () => {
  it('returns the character record with readings and stroke count', async () => {
    const [k] = await lookupKanji('子猫')
    expect(k).toMatchObject({ literal: '猫', strokeCount: 11, jlpt: 2 })
  })
})

describe('lookup', () => {
  it('returns words and kanji together', async () => {
    const r = await lookup('猫')
    expect(r.words.length).toBeGreaterThan(0)
    expect(r.kanji).toHaveLength(1)
  })
})
