import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  defineSchema,
  SCHEMA_VERSION,
  type Card,
  type Deck,
  type LearnLangDB,
  type Note,
  type ReviewLog,
  type Scheduler,
} from '../db'
import { rebuildCard } from '../srs'
import { createChannelPair } from './memoryChannel'
import { SyncSession } from './session'

const DAY = 86_400_000
const T0 = 1_700_000_000_000

let counter = 0
const opened: LearnLangDB[] = []

async function makeDevice(deviceId: string): Promise<LearnLangDB> {
  const db = new Dexie(`sync-test-${deviceId}-${counter++}`) as LearnLangDB
  defineSchema(db)
  await db.open()
  opened.push(db)
  await db.meta.add({ id: 'singleton', deviceId, schemaVersion: SCHEMA_VERSION })
  await db.settings.add({ id: 'singleton', ...DEFAULT_SETTINGS })
  return db
}

afterEach(async () => {
  while (opened.length > 0) {
    const db = opened.pop()!
    db.close()
    await db.delete()
  }
})

const NOTES: Note[] = [
  { id: 'n1', deckId: 'deck1', ankiGuid: 'g1', fields: ['ichi', 'one'], tags: [] },
  { id: 'n2', deckId: 'deck1', ankiGuid: 'g2', fields: ['ni', 'two'], tags: [] },
]
const CARDS: Card[] = [
  { id: 'c1', noteId: 'n1', deckId: 'deck1', direction: 'fwd', promptText: 'ichi', answerRaw: 'one', acceptedAnswers: ['one'] },
  { id: 'c2', noteId: 'n2', deckId: 'deck1', direction: 'fwd', promptText: 'ni', answerRaw: 'two', acceptedAnswers: ['two'] },
]

function deckRow(deviceId: string, updatedAt: number): Deck {
  return {
    id: 'deck1',
    name: 'Deck One',
    sourceHash: 'hash1',
    noteTypeName: 'Basic',
    fieldNames: ['Front', 'Back'],
    mapping: { promptFields: [0], answerFields: [1], reverse: false },
    newPerDay: 20,
    answerMode: 'type',
    createdAt: T0,
    updatedAt,
    deviceId,
  }
}

async function seedDeck(
  db: LearnLangDB,
  deviceId: string,
  updatedAt = T0,
): Promise<void> {
  await db.deck.add(deckRow(deviceId, updatedAt))
  await db.note.bulkAdd(NOTES)
  await db.card.bulkAdd(CARDS)
}

async function review(
  db: LearnLangDB,
  o: {
    cardId: string
    deviceId: string
    seq: number
    ts: number
    grade: 1 | 2 | 3 | 4
    latencyMs?: number
  },
): Promise<void> {
  const row: ReviewLog = {
    id: `${o.deviceId}#${o.seq}`,
    cardId: o.cardId,
    deckId: 'deck1',
    ts: o.ts,
    deviceId: o.deviceId,
    seq: o.seq,
    answerText: '',
    correct: o.grade > 1,
    fuzzy: false,
    latencyMs: o.latencyMs ?? 3000,
    grade: o.grade,
    source: 'auto',
  }
  await db.reviewLog.add(row)
  await rebuildCard(o.cardId, db)
}

const byId = (rows: ReviewLog[]): ReviewLog[] =>
  [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
const byCardId = (rows: Scheduler[]): Scheduler[] =>
  [...rows].sort((a, b) => (a.cardId < b.cardId ? -1 : 1))

async function runSync(a: LearnLangDB, b: LearnLangDB): Promise<unknown[]> {
  const pair = createChannelPair()
  const sa = new SyncSession(a, pair.a)
  const sb = new SyncSession(b, pair.b)
  await sa.start()
  await sb.start()
  await pair.settle()
  return pair.errors
}

async function expectConverged(a: LearnLangDB, b: LearnLangDB): Promise<void> {
  expect(byId(await a.reviewLog.toArray())).toEqual(byId(await b.reviewLog.toArray()))
  expect(byCardId(await a.scheduler.toArray())).toEqual(
    byCardId(await b.scheduler.toArray()),
  )
}

describe('SyncSession', () => {
  it('converges two devices that reviewed the same and different cards', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A')
    await seedDeck(b, 'B')

    await review(a, { cardId: 'c1', deviceId: 'A', seq: 1, ts: T0, grade: 3 })
    await review(a, { cardId: 'c1', deviceId: 'A', seq: 2, ts: T0 + 2 * DAY, grade: 4 })
    await review(b, { cardId: 'c1', deviceId: 'B', seq: 1, ts: T0 + DAY, grade: 1 })
    await review(b, { cardId: 'c2', deviceId: 'B', seq: 2, ts: T0 + DAY, grade: 3 })

    expect(await runSync(a, b)).toEqual([])

    await expectConverged(a, b)
    expect(await a.reviewLog.count()).toBe(4)
    // c1 folded all three of its events on both sides
    expect((await a.scheduler.get('c1'))?.reps).toBe(3)
  })

  it('transfers a whole deck to a device that lacks it', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A')
    await review(a, { cardId: 'c1', deviceId: 'A', seq: 1, ts: T0, grade: 3 })
    await review(a, { cardId: 'c2', deviceId: 'A', seq: 2, ts: T0, grade: 2 })

    expect(await runSync(a, b)).toEqual([])

    expect(await b.deck.get('deck1')).toEqual(await a.deck.get('deck1'))
    expect(await b.note.toArray()).toEqual(await a.note.toArray())
    expect(await b.card.toArray()).toEqual(await a.card.toArray())
    await expectConverged(a, b)
  })

  it('is idempotent — syncing again adds no rows and changes no state', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A')
    await seedDeck(b, 'B')
    await review(a, { cardId: 'c1', deviceId: 'A', seq: 1, ts: T0, grade: 3 })
    await review(b, { cardId: 'c2', deviceId: 'B', seq: 1, ts: T0, grade: 3 })

    await runSync(a, b)
    const log = byId(await a.reviewLog.toArray())
    const sched = byCardId(await a.scheduler.toArray())

    expect(await runSync(a, b)).toEqual([])
    expect(await runSync(b, a)).toEqual([])

    expect(byId(await a.reviewLog.toArray())).toEqual(log)
    expect(byCardId(await a.scheduler.toArray())).toEqual(sched)
    await expectConverged(a, b)
  })

  it('reaches the same state whichever side starts first', async () => {
    async function build(): Promise<[LearnLangDB, LearnLangDB]> {
      const a = await makeDevice('A')
      const b = await makeDevice('B')
      await seedDeck(a, 'A')
      await seedDeck(b, 'B')
      await review(a, { cardId: 'c1', deviceId: 'A', seq: 1, ts: T0, grade: 4 })
      await review(b, { cardId: 'c1', deviceId: 'B', seq: 1, ts: T0 + DAY, grade: 1 })
      await review(b, { cardId: 'c2', deviceId: 'B', seq: 2, ts: T0, grade: 3 })
      return [a, b]
    }

    const [a1, b1] = await build()
    const p1 = createChannelPair()
    await new SyncSession(a1, p1.a).start()
    await new SyncSession(b1, p1.b).start()
    await p1.settle()

    const [a2, b2] = await build()
    const p2 = createChannelPair()
    await new SyncSession(b2, p2.b).start() // B first this time
    await new SyncSession(a2, p2.a).start()
    await p2.settle()

    await expectConverged(a1, b1)
    await expectConverged(a2, b2)
    expect(byId(await a1.reviewLog.toArray())).toEqual(byId(await a2.reviewLog.toArray()))
    expect(byCardId(await a1.scheduler.toArray())).toEqual(
      byCardId(await a2.scheduler.toArray()),
    )
  })

  it('reports the peer deviceId and merged counts to the opts callbacks', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A')
    await seedDeck(b, 'B') // both hold deck1 — only the event transfers
    await review(a, { cardId: 'c1', deviceId: 'A', seq: 1, ts: T0, grade: 3 })

    const pair = createChannelPair()
    const peers: string[] = []
    const merges: { events: number; decks: number }[] = []
    await new SyncSession(a, pair.a).start()
    await new SyncSession(b, pair.b, {
      onPeer: (id) => peers.push(id),
      onMerge: (m) => merges.push(m),
    }).start()
    await pair.settle()

    expect([...new Set(peers)]).toEqual(['A'])
    expect(merges.reduce((n, m) => n + m.events, 0)).toBe(1)
    await expectConverged(a, b)
  })

  it('propagates a one-sided re-sync via the Hello echo', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A')
    await seedDeck(b, 'B')

    const pair = createChannelPair()
    await new SyncSession(a, pair.a).start()
    await new SyncSession(b, pair.b).start() // B's long-lived session
    await pair.settle()

    // A reviews again, then only A opens a fresh session on the same channel.
    await review(a, { cardId: 'c1', deviceId: 'A', seq: 1, ts: T0 + DAY, grade: 3 })
    await new SyncSession(a, pair.a).start()
    await pair.settle()

    await expectConverged(a, b)
    expect(await b.reviewLog.count()).toBe(1)
  })

  it('reconciles deck metadata last-write-wins on both sides', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A', T0 + 5 * DAY) // A re-imported the deck later
    await seedDeck(b, 'B', T0)

    expect(await runSync(a, b)).toEqual([])

    for (const db of [a, b]) {
      const deck = await db.deck.get('deck1')
      expect(deck?.deviceId).toBe('A')
      expect(deck?.updatedAt).toBe(T0 + 5 * DAY)
    }
  })
})
