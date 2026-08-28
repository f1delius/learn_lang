import { beforeEach, describe, expect, it } from 'vitest'
import { State } from 'ts-fsrs'
import { db, type Card, type Deck, type ReviewLog, type Scheduler } from '../db'
import { computeStats, LEECH_LAPSES } from './computeStats'

const NOW = new Date('2026-08-28T12:00:00').getTime()
const DAY = 86_400_000

const deckRow: Deck = {
  id: 'd1',
  name: 'Deck One',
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

function card(id: string, over: Partial<Card> = {}): Card {
  return {
    id,
    noteId: id,
    deckId: 'd1',
    direction: 'fwd',
    promptText: 'prompt',
    answerRaw: 'a',
    acceptedAnswers: ['a'],
    ...over,
  }
}

function sched(cardId: string, over: Partial<Scheduler> = {}): Scheduler {
  return {
    cardId,
    due: NOW,
    stability: 1,
    difficulty: 5,
    state: State.Review,
    reps: 1,
    lapses: 0,
    lastReviewTs: NOW,
    medianLatencyMs: 1000,
    mastered: false,
    suspended: false,
    ...over,
  }
}

let seq = 0
function log(cardId: string, ts: number, correct: boolean): ReviewLog {
  seq += 1
  return {
    id: `r${seq}`,
    cardId,
    deckId: 'd1',
    ts,
    deviceId: 'A',
    seq,
    answerText: 'x',
    correct,
    fuzzy: false,
    latencyMs: 1000,
    grade: correct ? 3 : 1,
    source: 'auto',
  }
}

beforeEach(async () => {
  seq = 0
  await db.transaction(
    'rw',
    [db.deck, db.card, db.scheduler, db.reviewLog],
    async () => {
      await Promise.all([
        db.deck.clear(),
        db.card.clear(),
        db.scheduler.clear(),
        db.reviewLog.clear(),
      ])
      await db.deck.add(deckRow)
    },
  )
})

describe('computeStats', () => {
  it('totalReviews and reviewsPerDay reconcile with the reviewLog', async () => {
    await db.reviewLog.bulkAdd([
      log('c1', NOW - 1 * DAY, true),
      log('c1', NOW - 1 * DAY, true),
      log('c1', NOW - 3 * DAY, false),
      log('c2', NOW - 10 * DAY, true),
    ])

    const s = await computeStats(NOW)
    expect(s.totalReviews).toBe(4)
    // window is 26 weeks, so every review above is inside it
    const summed = s.reviewsPerDay.reduce((n, d) => n + d.count, 0)
    expect(summed).toBe(4)
    expect(s.reviewsPerDay.at(-1)?.day).toBe('2026-08-28')
    expect(s.reviewsPerDay.find((d) => d.day === '2026-08-27')?.count).toBe(2)
    expect(s.reviewsPerDay.find((d) => d.day === '2026-08-25')?.count).toBe(1)
  })

  it('true retention ignores each card\'s first exposure', async () => {
    // c1: first review (ignored) + 3 recall attempts, 2 correct → 2/3 this week
    await db.reviewLog.bulkAdd([
      log('c1', NOW - 5 * DAY, false),
      log('c1', NOW - 4 * DAY, true),
      log('c1', NOW - 3 * DAY, false),
      log('c1', NOW - 2 * DAY, true),
      // c2: only ever seen once → contributes nothing
      log('c2', NOW - 2 * DAY, true),
    ])

    const s = await computeStats(NOW)
    const thisWeek = s.retentionByWeek.at(-1)
    expect(thisWeek).toMatchObject({ reviews: 3, correct: 2 })
    expect(thisWeek?.retention).toBeCloseTo(2 / 3)
  })

  it('retention weeks with no recall attempts are null', async () => {
    const s = await computeStats(NOW)
    expect(s.retentionByWeek).toHaveLength(12)
    expect(s.retentionByWeek.every((w) => w.retention === null)).toBe(true)
  })

  it('forecast buckets non-mastered due dates over the next 30 days, overdue on day 0', async () => {
    await db.card.bulkAdd([card('c1'), card('c2'), card('c3'), card('c4'), card('c5')])
    await db.scheduler.bulkAdd([
      sched('c1', { due: NOW - 2 * DAY }), // overdue → day 0
      sched('c2', { due: NOW + 1 * DAY }),
      sched('c3', { due: NOW + 1 * DAY }),
      sched('c4', { due: NOW + 40 * DAY }), // out of window
      sched('c5', { due: NOW + 3 * DAY, mastered: true }), // excluded
    ])

    const s = await computeStats(NOW)
    expect(s.forecast).toHaveLength(30)
    expect(s.forecast[0]).toMatchObject({ day: '2026-08-28', count: 1 })
    expect(s.forecast[1].count).toBe(2)
    const total = s.forecast.reduce((n, d) => n + d.count, 0)
    expect(total).toBe(3)
  })

  it('maturity buckets partition every card and match the scheduler state', async () => {
    await db.card.bulkAdd([
      card('fresh'),
      card('learn'),
      card('young'),
      card('mature'),
      card('mast'),
    ])
    await db.scheduler.bulkAdd([
      sched('learn', { state: State.Learning }),
      sched('young', { state: State.Review, stability: 5 }),
      sched('mature', { state: State.Review, stability: 90 }),
      sched('mast', { mastered: true }),
    ])

    const s = await computeStats(NOW)
    expect(s.maturityOverall).toEqual({
      new: 1,
      learning: 1,
      young: 1,
      mature: 1,
      mastered: 1,
    })
    const sum = Object.values(s.maturityOverall).reduce((a, b) => a + b, 0)
    expect(sum).toBe(5)
    expect(s.maturityByDeck).toHaveLength(1)
    expect(s.maturityByDeck[0].counts).toEqual(s.maturityOverall)
  })

  it('leeches are the cards at or above the lapse threshold, worst first', async () => {
    await db.card.bulkAdd([
      card('a', { promptText: '<b>hard</b> word' }),
      card('b'),
      card('c'),
    ])
    await db.scheduler.bulkAdd([
      sched('a', { lapses: LEECH_LAPSES }),
      sched('b', { lapses: LEECH_LAPSES + 3 }),
      sched('c', { lapses: LEECH_LAPSES - 1 }),
    ])

    const s = await computeStats(NOW)
    expect(s.leeches.map((l) => l.cardId)).toEqual(['b', 'a'])
    expect(s.leeches[1]).toMatchObject({
      prompt: 'hard word',
      deckName: 'Deck One',
      lapses: LEECH_LAPSES,
    })
  })
})
