import { beforeEach, describe, expect, it } from 'vitest'
import { dictDb } from './db'
import { ingestJmdict, ingestKanjidic, type RawJMdict, type RawKanjidic } from './ingest'

const jmdict: RawJMdict = {
  version: '3.6.2',
  dictDate: '2026-08-24',
  tags: { n: 'noun (common) (futsuumeishi)' },
  words: [
    {
      id: '1',
      kanji: [{ text: '猫', common: true, tags: [] }],
      kana: [{ text: 'ねこ', common: true, tags: [] }],
      sense: [
        {
          partOfSpeech: ['n'],
          field: [],
          misc: [],
          dialect: [],
          gloss: [{ lang: 'eng', text: 'cat' }],
        },
      ],
    },
  ],
}

const kanjidic: RawKanjidic = {
  version: '3.6.2',
  characters: [
    {
      literal: '猫',
      misc: { grade: 8, strokeCounts: [11], frequency: 1188, jlptLevel: 2 },
      readingMeaning: {
        groups: [
          {
            readings: [{ type: 'ja_kun', value: 'ねこ' }],
            meanings: [{ lang: 'en', value: 'cat' }],
          },
        ],
        nanori: [],
      },
    },
    // no readingMeaning → skipped
    {
      literal: '々',
      misc: { grade: null, strokeCounts: [3], frequency: null, jlptLevel: null },
      readingMeaning: null,
    },
  ],
}

beforeEach(async () => {
  await Promise.all([dictDb.words.clear(), dictDb.kanji.clear()])
})

describe('ingestJmdict', () => {
  it('folds words into indexed rows', async () => {
    const count = await ingestJmdict(jmdict)
    expect(count).toBe(1)
    const row = await dictDb.words.get('1')
    expect(row?.forms).toContain('ねこ')
    expect(row?.senses[0].glosses).toEqual(['cat'])
  })

  it('replaces any previous contents', async () => {
    await dictDb.words.put({
      id: 'stale',
      kanji: [],
      kana: [],
      common: false,
      senses: [],
      forms: ['stale'],
    })
    await ingestJmdict(jmdict)
    expect(await dictDb.words.get('stale')).toBeUndefined()
  })
})

describe('ingestKanjidic', () => {
  it('stores characters with readings and drops those without', async () => {
    const count = await ingestKanjidic(kanjidic)
    expect(count).toBe(1)
    expect((await dictDb.kanji.get('猫'))?.strokeCount).toBe(11)
    expect(await dictDb.kanji.get('々')).toBeUndefined()
  })
})
