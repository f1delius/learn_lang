import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { deriveAcceptedAnswers } from '../matching'
import {
  addBundledDeck,
  BUNDLED_DECKS,
  bundledSourceHash,
  toParsedDeck,
} from './bundledDecks'

beforeEach(async () => {
  await db.transaction(
    'rw',
    [db.deck, db.note, db.card, db.mediaBlob],
    async () => {
      await Promise.all([
        db.deck.clear(),
        db.note.clear(),
        db.card.clear(),
        db.mediaBlob.clear(),
      ])
    },
  )
})

describe('bundled deck content', () => {
  it('has four decks with unique ids and well-formed rows', () => {
    expect(BUNDLED_DECKS.map((d) => d.id)).toEqual([
      'jp-hiragana',
      'jp-katakana',
      'jp-radicals',
      'jp-kanji-grade1',
    ])
    for (const deck of BUNDLED_DECKS) {
      expect(deck.rows.length).toBeGreaterThan(0)
      for (const row of deck.rows) {
        expect(row.prompt.trim()).not.toBe('')
        expect(row.answer.trim()).not.toBe('')
        // every row yields at least one thing the matcher will accept
        expect(deriveAcceptedAnswers(row.answer).length).toBeGreaterThan(0)
      }
    }
  })

  it('covers the expected kana / radical / kanji counts', () => {
    const byId = Object.fromEntries(BUNDLED_DECKS.map((d) => [d.id, d]))
    expect(byId['jp-hiragana'].rows).toHaveLength(104)
    expect(byId['jp-katakana'].rows).toHaveLength(104)
    expect(byId['jp-radicals'].rows).toHaveLength(214)
    expect(byId['jp-kanji-grade1'].rows).toHaveLength(80)

    const hira = new Map(byId['jp-hiragana'].rows.map((r) => [r.prompt, r.answer]))
    expect(hira.get('あ')).toBe('a')
    expect(hira.get('を')).toBe('wo; o')
  })

  it('kanji answers accept the meaning and expose the reading', () => {
    const kanji = BUNDLED_DECKS[3].rows
    const ichi = kanji.find((r) => r.prompt === '一')!
    expect(ichi.answer).toBe('one (いち いつ ひと.つ)')
    const accepted = deriveAcceptedAnswers(ichi.answer)
    expect(accepted).toContain('one')
  })

  it('toParsedDeck yields stable guids and the prompt/answer layout', () => {
    const parsed = toParsedDeck(BUNDLED_DECKS[0])
    expect(parsed.fieldNames).toEqual(['Prompt', 'Answer'])
    expect(parsed.isCloze).toBe(false)
    expect(parsed.notes[0].guid).toBe('jp-hiragana-0')
    expect(parsed.notes[0].fields).toHaveLength(2)
  })
})

describe('addBundledDeck', () => {
  it('persists a bundled deck through the shared import path', async () => {
    const res = await addBundledDeck(BUNDLED_DECKS[0])

    expect(res.created).toBe(true)
    const deck = (await db.deck.toArray())[0]
    expect(deck.sourceHash).toBe(bundledSourceHash('jp-hiragana'))
    expect(deck.mapping).toEqual({
      promptFields: [0],
      answerFields: [1],
      reverse: false,
    })
    expect(await db.card.where('deckId').equals(deck.id).count()).toBe(104)
    // kana decks start in strict (exact-match) mode
    expect(deck.strictMatch).toBe(true)
  })

  it('leaves non-kana bundled decks tolerant', async () => {
    await addBundledDeck(BUNDLED_DECKS[2]) // radicals
    expect((await db.deck.toArray())[0].strictMatch).toBeFalsy()
  })

  it('a re-add does not clobber the user turning strict off', async () => {
    const res = await addBundledDeck(BUNDLED_DECKS[0])
    await db.deck.update(res.deckId, { strictMatch: false })
    await addBundledDeck(BUNDLED_DECKS[0])
    expect((await db.deck.get(res.deckId))?.strictMatch).toBe(false)
  })

  it('is idempotent — re-adding updates in place and keeps card ids', async () => {
    await addBundledDeck(BUNDLED_DECKS[2]) // radicals
    const before = (await db.card.toArray()).map((c) => c.id).sort()

    const res = await addBundledDeck(BUNDLED_DECKS[2])
    expect(res.created).toBe(false)
    expect(await db.deck.count()).toBe(1)
    expect(await db.card.count()).toBe(214)
    expect((await db.card.toArray()).map((c) => c.id).sort()).toEqual(before)
  })
})
