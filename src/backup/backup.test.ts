import { beforeEach, describe, expect, it } from 'vitest'
import { db, DEFAULT_SETTINGS, type Card, type Deck } from '../db'
import { recordReview } from '../srs'
import { exportBackup, importBackup, parseBackup } from './backup'

const deckRow: Deck = {
  id: 'd1',
  name: 'Deck',
  sourceHash: 'h',
  noteTypeName: 'Basic',
  fieldNames: ['F', 'B'],
  mapping: { promptFields: [0], answerFields: [1], reverse: false },
  newPerDay: 20,
  answerMode: 'type',
  createdAt: 0,
  updatedAt: 0,
  deviceId: 'A',
}

const cardRow: Card = {
  id: 'c1',
  noteId: 'n1',
  deckId: 'd1',
  direction: 'fwd',
  promptText: 'p',
  answerRaw: 'a',
  acceptedAnswers: ['a'],
}

async function reset(): Promise<void> {
  await db.transaction(
    'rw',
    [db.deck, db.note, db.card, db.reviewLog, db.scheduler, db.settings, db.mediaBlob],
    async () => {
      await Promise.all([
        db.deck.clear(),
        db.note.clear(),
        db.card.clear(),
        db.reviewLog.clear(),
        db.scheduler.clear(),
        db.mediaBlob.clear(),
      ])
      await db.settings.put({ id: 'singleton', ...DEFAULT_SETTINGS })
    },
  )
}

beforeEach(reset)

describe('exportBackup / parseBackup', () => {
  it('round-trips a validated file', async () => {
    await db.deck.add(deckRow)
    await db.card.add(cardRow)
    await recordReview({
      cardId: 'c1',
      answerText: 'a',
      correct: true,
      fuzzy: false,
      latencyMs: 2000,
      grade: 3,
      source: 'auto',
    })

    const file = await exportBackup()
    expect(file.format).toBe('learn_lang-backup')
    expect(() => parseBackup(JSON.parse(JSON.stringify(file)))).not.toThrow()
    expect(file.data.deck).toHaveLength(1)
    expect(file.data.reviewLog).toHaveLength(1)
    expect(file.data.scheduler).toHaveLength(1)
  })

  it('rejects junk', () => {
    expect(() => parseBackup({ nope: true })).toThrow()
  })

  it('carries media blobs through a replace round-trip', async () => {
    await db.deck.add(deckRow)
    await db.mediaBlob.put({
      deckId: 'd1',
      filename: 'cat.png',
      dataUri: 'data:image/png;base64,AAAA',
    })
    const file = await exportBackup()

    await reset()
    await importBackup(parseBackup(JSON.parse(JSON.stringify(file))), 'replace')

    expect(await db.mediaBlob.get(['d1', 'cat.png'])).toMatchObject({
      dataUri: 'data:image/png;base64,AAAA',
    })
  })
})

describe('importBackup — replace', () => {
  it('wipes and reloads verbatim', async () => {
    await db.deck.add(deckRow)
    await db.card.add(cardRow)
    await recordReview({
      cardId: 'c1',
      answerText: 'a',
      correct: true,
      fuzzy: false,
      latencyMs: 2000,
      grade: 3,
      source: 'auto',
    })
    const file = await exportBackup()

    await reset()
    await db.deck.add({ ...deckRow, id: 'other', name: 'Stale' })

    await importBackup(file, 'replace')

    expect((await db.deck.toArray()).map((d) => d.id)).toEqual(['d1'])
    expect(await db.reviewLog.count()).toBe(1)
    expect((await db.scheduler.get('c1'))?.reps).toBe(1)
  })
})

describe('importBackup — merge', () => {
  it('unions review logs and refolds the scheduler', async () => {
    await db.deck.add(deckRow)
    await db.card.add(cardRow)
    await recordReview({
      cardId: 'c1',
      answerText: 'a',
      correct: true,
      fuzzy: false,
      latencyMs: 2000,
      grade: 3,
      source: 'auto',
    })
    const fromPeer = await exportBackup()
    // rename the one event so it looks like a different device's review
    fromPeer.data.reviewLog[0] = {
      ...fromPeer.data.reviewLog[0],
      id: 'peer-event',
      deviceId: 'B',
      seq: 1,
      ts: fromPeer.data.reviewLog[0].ts + 1000,
    }

    await importBackup(fromPeer, 'merge')

    expect(await db.reviewLog.count()).toBe(2)
    expect((await db.scheduler.get('c1'))?.reps).toBe(2)
  })
})
