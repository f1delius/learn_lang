import { strToU8, zipSync } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dictDb } from './db'
import { loadDictionary } from './load'
import { lookup } from './lookup'
import type { DictLoadProgress } from './types'

function zipJson(name: string, value: unknown): Uint8Array {
  return zipSync({ [name]: strToU8(JSON.stringify(value)) })
}

const jmdict = {
  version: '3.6.2',
  dictDate: '2026-08-24',
  tags: { n: 'noun' },
  words: [
    {
      id: 'neko',
      kanji: [{ text: '猫', common: true, tags: [] }],
      kana: [{ text: 'ねこ', common: true, tags: [] }],
      sense: [
        { partOfSpeech: ['n'], field: [], misc: [], dialect: [], gloss: [{ lang: 'eng', text: 'cat' }] },
      ],
    },
  ],
}

const kanjidic = {
  version: '3.6.2',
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
}

function fakeFetcher(map: Record<string, Uint8Array | number>): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const hit = map[url]
    if (typeof hit === 'number' || hit == null) {
      return new Response('nope', { status: typeof hit === 'number' ? hit : 404 })
    }
    return new Response(hit as unknown as BodyInit, {
      status: 200,
      headers: { 'content-length': String(hit.length) },
    })
  }) as unknown as typeof fetch
}

const urls = { jmdict: '/dict/jmdict.zip', kanjidic: '/dict/kanjidic.zip' }

beforeEach(async () => {
  await Promise.all([dictDb.words.clear(), dictDb.kanji.clear(), dictDb.dictMeta.clear()])
})

describe('loadDictionary', () => {
  it('downloads, ingests, records meta, and is then searchable', async () => {
    const phases: DictLoadProgress['phase'][] = []
    await loadDictionary((p) => phases.push(p.phase), {
      fetcher: fakeFetcher({
        [urls.jmdict]: zipJson('jmdict-eng-3.6.2.json', jmdict),
        [urls.kanjidic]: zipJson('kanjidic2-en-3.6.2.json', kanjidic),
      }),
      urls,
    })

    const meta = await dictDb.dictMeta.get('singleton')
    expect(meta).toMatchObject({ wordCount: 1, kanjiCount: 1, jmdictVersion: '3.6.2' })
    expect(meta?.posTags.n).toBe('noun')
    expect(phases).toContain('done')

    const byReading = await lookup('ねこ')
    expect(byReading.words[0].senses[0].glosses).toEqual(['cat'])

    const byKanji = await lookup('猫')
    expect(byKanji.kanji[0].literal).toBe('猫')
  })

  it('throws a helpful error when an asset is missing', async () => {
    await expect(
      loadDictionary(() => {}, {
        fetcher: fakeFetcher({ [urls.jmdict]: 404, [urls.kanjidic]: 404 }),
        urls,
      }),
    ).rejects.toThrow(/dict:fetch/)
    expect(await dictDb.dictMeta.get('singleton')).toBeUndefined()
  })
})
