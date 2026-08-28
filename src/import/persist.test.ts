import { beforeEach, describe, expect, it } from 'vitest'
import type { MediaFile, ParsedDeck } from '../anki'
import { db, type DeckMapping } from '../db'
import { persistParsedDeck } from './persist'

const FWD: DeckMapping = { promptFields: [0], answerFields: [1], reverse: false }
const BOTH: DeckMapping = { promptFields: [0], answerFields: [1], reverse: true }

function deck(notes: ParsedDeck['notes']): ParsedDeck {
  return {
    deckName: 'Test',
    noteTypeName: 'Basic',
    fieldNames: ['Front', 'Back'],
    isCloze: false,
    notes,
  }
}

const THREE = deck([
  { guid: 'g1', fields: ['cat', 'gato'], tags: [] },
  { guid: 'g2', fields: ['dog', 'perro'], tags: ['animal'] },
  { guid: 'g3', fields: ['sun', 'sol'], tags: [] },
])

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

describe('persistParsedDeck — fresh import', () => {
  it('writes a deck, its notes, and one forward card per note', async () => {
    const res = await persistParsedDeck('hash', THREE, FWD)

    expect(res).toMatchObject({ created: true, noteCount: 3, cardCount: 3 })
    expect(await db.deck.count()).toBe(1)
    expect(await db.note.count()).toBe(3)

    const cards = await db.card.toArray()
    expect(cards).toHaveLength(3)
    expect(cards.every((c) => c.direction === 'fwd')).toBe(true)
    const g1 = (await db.note.toArray()).find((n) => n.ankiGuid === 'g1')!
    const c1 = cards.find((c) => c.noteId === g1.id)!
    expect(c1).toMatchObject({
      promptText: 'cat',
      answerRaw: 'gato',
      acceptedAnswers: ['gato'],
    })
  })

  it('stores the chosen mapping on the deck row', async () => {
    await persistParsedDeck('hash', THREE, FWD)
    expect((await db.deck.toArray())[0].mapping).toEqual(FWD)
  })

  it('creates reverse cards when the mapping asks for them', async () => {
    const res = await persistParsedDeck('hash', THREE, BOTH)

    expect(res.cardCount).toBe(6)
    const cards = await db.card.toArray()
    const rev = cards.filter((c) => c.direction === 'rev')
    expect(rev).toHaveLength(3)
    expect(rev.map((c) => c.promptText).sort()).toEqual(['gato', 'perro', 'sol'])
  })

  it('skips cards with an empty prompt or answer and reports the count', async () => {
    const d = deck([
      { guid: 'g1', fields: ['word', 'meaning'], tags: [] },
      { guid: 'g2', fields: ['welcome', ''], tags: [] },
    ])
    const res = await persistParsedDeck('hash', d, FWD)

    expect(res).toMatchObject({ noteCount: 2, cardCount: 1, skippedCards: 1 })
    expect(await db.note.count()).toBe(2)
    expect(await db.card.count()).toBe(1)
  })

  it('does not create a deck that produces no cards', async () => {
    const d = deck([{ guid: 'g1', fields: ['front', ''], tags: [] }])
    const res = await persistParsedDeck('hash', d, FWD)

    expect(res).toMatchObject({ created: false, cardCount: 0 })
    expect(await db.deck.count()).toBe(0)
    expect(await db.note.count()).toBe(0)
  })
})

describe('persistParsedDeck — re-import (same sourceHash)', () => {
  it('updates content in place without duplicating', async () => {
    await persistParsedDeck('hash', THREE, FWD)
    const cardIdsBefore = (await db.card.toArray()).map((c) => c.id).sort()

    const changed = deck([
      { guid: 'g1', fields: ['cat', 'GATO'], tags: [] },
      { guid: 'g2', fields: ['dog', 'perro'], tags: ['animal'] },
      { guid: 'g3', fields: ['sun', 'sol'], tags: [] },
    ])
    const res = await persistParsedDeck('hash', changed, FWD)

    expect(res.created).toBe(false)
    expect(await db.deck.count()).toBe(1)
    expect(await db.note.count()).toBe(3)
    expect(await db.card.count()).toBe(3)
    // card ids are preserved so scheduler / reviewLog stay attached
    expect((await db.card.toArray()).map((c) => c.id).sort()).toEqual(cardIdsBefore)

    const g1 = (await db.note.toArray()).find((n) => n.ankiGuid === 'g1')!
    const c1 = (await db.card.toArray()).find((c) => c.noteId === g1.id)!
    expect(c1.answerRaw).toBe('GATO')
  })

  it('keeps the original mapping even if a different one is passed', async () => {
    await persistParsedDeck('hash', THREE, FWD)
    await persistParsedDeck('hash', THREE, BOTH)

    // BOTH would have made 6 cards; the stored FWD mapping keeps it at 3.
    expect(await db.card.count()).toBe(3)
    expect((await db.deck.toArray())[0].mapping).toEqual(FWD)
  })

  it('treats a different note type in the same file as its own deck', async () => {
    await persistParsedDeck('hash', THREE, FWD)
    const other: ParsedDeck = { ...THREE, noteTypeName: 'Reversed' }
    await persistParsedDeck('hash', other, FWD)

    expect(await db.deck.count()).toBe(2)
  })
})

describe('persistParsedDeck — media', () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
  const media: MediaFile[] = [
    { name: 'cat.png', data: PNG },
    { name: 'unused.png', data: PNG },
  ]
  const withImage = deck([
    { guid: 'g1', fields: ['<img src="cat.png">', 'a cat'], tags: [] },
    { guid: 'g2', fields: ['plain', 'answer'], tags: [] },
  ])

  it('stores only the images a card references, keyed by deck + filename', async () => {
    const { deckId } = await persistParsedDeck('hash', withImage, FWD, media)

    const rows = await db.mediaBlob.where('deckId').equals(deckId).toArray()
    expect(rows.map((r) => r.filename)).toEqual(['cat.png'])
    expect(rows[0].dataUri).toBe(
      `data:image/png;base64,${Buffer.from(PNG).toString('base64')}`,
    )
  })

  it('replaces a deck’s media on re-import', async () => {
    const { deckId } = await persistParsedDeck('hash', withImage, FWD, media)
    expect(await db.mediaBlob.where('deckId').equals(deckId).count()).toBe(1)

    // same file, image reference gone → its blob should be dropped
    const noImage = deck([
      { guid: 'g1', fields: ['cat', 'a cat'], tags: [] },
      { guid: 'g2', fields: ['plain', 'answer'], tags: [] },
    ])
    await persistParsedDeck('hash', noImage, FWD, [])
    expect(await db.mediaBlob.where('deckId').equals(deckId).count()).toBe(0)
  })
})
