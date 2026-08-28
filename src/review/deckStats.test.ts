import { beforeEach, describe, expect, it } from 'vitest'
import { State } from 'ts-fsrs'
import { db, type Card, type Deck, type Scheduler } from '../db'
import { deckStats } from './deckStats'

const NOW = 1_000_000

const deckRow: Deck = {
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
}

function card(id: string, noteId = id): Card {
  return {
    id,
    noteId,
    deckId: 'd1',
    direction: 'fwd',
    promptText: 'p',
    answerRaw: 'a',
    acceptedAnswers: ['a'],
  }
}

function sched(cardId: string, over: Partial<Scheduler>): Scheduler {
  return {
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
  }
}

beforeEach(async () => {
  await db.transaction('rw', [db.deck, db.card, db.scheduler], async () => {
    await db.deck.clear()
    await db.card.clear()
    await db.scheduler.clear()
    await db.deck.add(deckRow)
  })
})

describe('deckStats', () => {
  it('categorises cards into due / learning / fresh / mastered', async () => {
    await db.card.bulkAdd([
      card('due1'), card('due2'),
      card('learn1'),
      card('new1'), card('new2'), card('new3'),
      card('mast1'),
      card('future1'),
    ])
    await db.scheduler.bulkAdd([
      sched('due1', { due: NOW - 100 }),
      sched('due2', { due: NOW }),
      sched('learn1', { state: State.Learning, due: NOW - 50 }),
      sched('mast1', { mastered: true, due: NOW - 10 }),
      sched('future1', { due: NOW + 5000 }),
    ])

    const s = await deckStats('d1', NOW)
    expect(s).toMatchObject({ due: 2, learning: 1, fresh: 3, mastered: 1 })
  })

  it('counts suspended cards separately and keeps them out of due', async () => {
    await db.card.bulkAdd([card('due1'), card('susp1')])
    await db.scheduler.bulkAdd([
      sched('due1', { due: NOW - 100 }),
      sched('susp1', { due: NOW - 100, suspended: true }),
    ])

    const s = await deckStats('d1', NOW)
    expect(s).toMatchObject({ due: 1, suspended: 1, toStudy: 1 })
  })

  it('reports how many cards buildQueue would serve', async () => {
    await db.card.bulkAdd([card('a'), card('b'), card('c')])
    await db.scheduler.add(sched('a', { due: NOW - 1 }))
    // b, c are fresh; newPerDay 20 so all three are studyable
    expect((await deckStats('d1', NOW)).toStudy).toBe(3)
  })
})
