import { beforeEach, describe, expect, it } from 'vitest'
import { examplesDb } from './db'
import { lookupExample } from './lookup'

beforeEach(async () => {
  await examplesDb.examples.clear()
  await examplesDb.examples.bulkPut([
    {
      headword: '猫',
      sentences: [
        { jp: '猫だ。', en: "It's a cat." },
        { jp: '私は猫を飼っています。', en: 'I have a cat.' },
      ],
    },
    { headword: 'てれび', sentences: [{ jp: 'テレビを見る。', en: 'Watch TV.' }] },
  ])
})

describe('lookupExample', () => {
  it('returns the first (shortest) sentence for a headword', async () => {
    expect(await lookupExample('猫')).toEqual({ jp: '猫だ。', en: "It's a cat." })
  })

  it('normalizes the query headword (katakana → hiragana)', async () => {
    expect((await lookupExample('テレビ'))?.jp).toBe('テレビを見る。')
  })

  it('returns null for an empty headword or no match', async () => {
    expect(await lookupExample('')).toBeNull()
    expect(await lookupExample('犬')).toBeNull()
  })
})
