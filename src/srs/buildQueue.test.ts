import { beforeEach, describe, expect, it } from 'vitest'
import { State } from 'ts-fsrs'
import { db, type Card, type Deck, type Scheduler } from '../db'
import { buildQueue } from './buildQueue'

const NOW = 1_000_000

async function addDeck(over: Partial<Deck> = {}): Promise<void> {
  await db.deck.add({
    id: 'd1',
    name: 'Deck',
    sourceHash: 'h',
    noteTypeName: 'Basic',
    fieldNames: ['F', 'B'],
    mapping: null,
    newPerDay: 20,
    answerMode: 'type',
    createdAt: 0,
    updatedAt: 0,
    deviceId: 'A',
    ...over,
  })
}

async function addCard(id: string, noteId: string): Promise<void> {
  await db.card.add({
    id,
    noteId,
    deckId: 'd1',
    direction: 'fwd',
    promptText: 'p',
    answerRaw: 'a',
    acceptedAnswers: ['a'],
  })
}

async function addSched(cardId: string, over: Partial<Scheduler>): Promise<void> {
  await db.scheduler.add({
    cardId,
    due: NOW,
    stability: 1,
    difficulty: 5,
    state: State.Review,
    reps: 1,
    lapses: 0,
    lastReviewTs: 0,
    medianLatencyMs: 0,
    mastered: false,
    suspended: false,
    ...over,
  })
}

const ids = (q: Card[]) => q.map((c) => c.id)

beforeEach(async () => {
  await db.transaction('rw', [db.deck, db.card, db.scheduler], async () => {
    await db.deck.clear()
    await db.card.clear()
    await db.scheduler.clear()
  })
})

describe('buildQueue', () => {
  it('returns nothing for an unknown deck', async () => {
    expect(await buildQueue('missing', NOW)).toEqual([])
  })

  it('orders learning, then review, then new — and caps new at newPerDay', async () => {
    await addDeck({ newPerDay: 2 })
    await addCard('learn1', 'n-l')
    await addCard('rev1', 'n-r')
    await addCard('new1', 'n-1')
    await addCard('new2', 'n-2')
    await addCard('new3', 'n-3')
    await addSched('learn1', { state: State.Learning, due: NOW - 1000 })
    await addSched('rev1', { state: State.Review, due: NOW - 5000 })

    expect(ids(await buildQueue('d1', NOW))).toEqual([
      'learn1',
      'rev1',
      'new1',
      'new2',
    ])
  })

  it('orders due cards by their due time, earliest first', async () => {
    await addDeck()
    await addCard('a', 'na')
    await addCard('b', 'nb')
    await addCard('c', 'nc')
    await addSched('a', { state: State.Review, due: NOW - 100 })
    await addSched('b', { state: State.Review, due: NOW - 9000 })
    await addSched('c', { state: State.Review, due: NOW - 3000 })

    expect(ids(await buildQueue('d1', NOW))).toEqual(['b', 'c', 'a'])
  })

  it('excludes suspended cards even when due', async () => {
    await addDeck()
    await addCard('active', 'n1')
    await addCard('parked', 'n2')
    await addSched('active', { due: NOW - 1 })
    await addSched('parked', { due: NOW - 1, suspended: true })

    expect(ids(await buildQueue('d1', NOW))).toEqual(['active'])
  })

  it('excludes review cards that are not due yet', async () => {
    await addDeck()
    await addCard('due', 'n1')
    await addCard('future', 'n2')
    await addSched('due', { due: NOW - 1 })
    await addSched('future', { due: NOW + 1 })

    expect(ids(await buildQueue('d1', NOW))).toEqual(['due'])
  })

  it('buries siblings — never two cards from the same note', async () => {
    await addDeck({ newPerDay: 5 })
    await addCard('fwd', 'shared')
    await addCard('rev', 'shared')
    await addSched('fwd', { state: State.Review, due: NOW - 1000 })
    // 'rev' has no scheduler row → it is a "new" card for the same note

    expect(ids(await buildQueue('d1', NOW))).toEqual(['fwd'])
  })

  it('excludes mastered cards, but lets up to 5 due ones trickle back after new cards', async () => {
    await addDeck({ newPerDay: 1 })
    await addCard('new1', 'n-new')
    for (let i = 0; i < 6; i++) await addCard(`m${i}`, `n-m${i}`)
    await addCard('m-future', 'n-mf')

    for (let i = 0; i < 6; i++) {
      await addSched(`m${i}`, { mastered: true, due: NOW - (i + 1) * 1000 })
    }
    await addSched('m-future', { mastered: true, due: NOW + 10_000 })

    const queue = ids(await buildQueue('d1', NOW))
    expect(queue[0]).toBe('new1')
    const mastered = queue.filter((id) => id.startsWith('m'))
    expect(mastered).toHaveLength(5)
    expect(mastered).not.toContain('m-future')
    // earliest-due first: m5 (NOW-6000) ... m1 (NOW-2000)
    expect(mastered).toEqual(['m5', 'm4', 'm3', 'm2', 'm1'])
  })
})
