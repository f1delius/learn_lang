import { beforeEach, describe, expect, it } from 'vitest'
import { db, DEFAULT_SETTINGS, type ReviewLog, type Scheduler } from '../db'
import { rebuildCard } from './rebuildCard'

const DAY = 86_400_000

function ev(o: Partial<ReviewLog> & Pick<ReviewLog, 'id'>): ReviewLog {
  return {
    cardId: 'c1',
    deckId: 'd1',
    ts: 0,
    deviceId: 'A',
    seq: 0,
    answerText: '',
    correct: true,
    fuzzy: false,
    latencyMs: 3000,
    grade: 3,
    source: 'auto',
    ...o,
  }
}

/** Reset the log, insert `rows`, rebuild card `c1`, return its scheduler row. */
async function replay(rows: ReviewLog[]): Promise<Scheduler> {
  await db.transaction('rw', [db.reviewLog, db.scheduler], async () => {
    await db.reviewLog.clear()
    await db.scheduler.clear()
    await db.reviewLog.bulkPut(rows)
  })
  await rebuildCard('c1')
  const row = await db.scheduler.get('c1')
  if (!row) throw new Error('expected a scheduler row')
  return row
}

beforeEach(async () => {
  await db.settings.put({ id: 'singleton', ...DEFAULT_SETTINGS })
  await db.reviewLog.clear()
  await db.scheduler.clear()
})

describe('rebuildCard', () => {
  it('removes the scheduler row when the card has no events', async () => {
    await db.scheduler.put({
      cardId: 'c1',
      due: 0,
      stability: 1,
      difficulty: 5,
      state: 2,
      reps: 3,
      lapses: 0,
      lastReviewTs: 0,
      medianLatencyMs: 0,
      mastered: false,
      suspended: false,
    })

    await rebuildCard('c1')

    expect(await db.scheduler.get('c1')).toBeUndefined()
  })

  it('materialises a scheduler row from a single review', async () => {
    const row = await replay([ev({ id: 'e1', ts: 1000, grade: 3, latencyMs: 4000 })])

    expect(row).toMatchObject({
      cardId: 'c1',
      reps: 1,
      lapses: 0,
      lastReviewTs: 1000,
      medianLatencyMs: 4000,
      mastered: false,
    })
    expect(row.due).toBeGreaterThan(1000)
  })

  it('stores the median of the event latencies', async () => {
    const odd = await replay([
      ev({ id: 'a', ts: 0, latencyMs: 2000 }),
      ev({ id: 'b', ts: DAY, latencyMs: 6000 }),
      ev({ id: 'c', ts: 2 * DAY, latencyMs: 4000 }),
    ])
    expect(odd.medianLatencyMs).toBe(4000)

    const even = await replay([
      ev({ id: 'a', ts: 0, latencyMs: 1000 }),
      ev({ id: 'b', ts: DAY, latencyMs: 4000 }),
    ])
    expect(even.medianLatencyMs).toBe(2500)
  })

  it('replays deterministically regardless of order or duplicate delivery', async () => {
    const events: ReviewLog[] = [
      ev({ id: 'e1', ts: 0, seq: 1, grade: 3, latencyMs: 4000 }),
      ev({ id: 'e2', ts: DAY, seq: 2, grade: 3, latencyMs: 3000 }),
      // e3 and e4 share a timestamp — the canonical order (by deviceId) must
      // still be fixed so the fold is deterministic.
      ev({ id: 'e3', ts: 3 * DAY, seq: 3, grade: 1, latencyMs: 9000 }),
      ev({ id: 'e4', ts: 3 * DAY, deviceId: 'B', seq: 1, grade: 3, latencyMs: 3500 }),
      ev({ id: 'e5', ts: 8 * DAY, seq: 4, grade: 4, latencyMs: 1500 }),
    ]

    const canonical = await replay(events)
    const reversed = await replay([...events].reverse())
    const shuffledWithDups = await replay([
      events[3],
      events[0],
      events[4],
      events[1],
      events[2],
      ...events,
    ])

    expect(reversed).toEqual(canonical)
    expect(shuffledWithDups).toEqual(canonical)
  })

  it('stays deterministic under E1 trained weights', async () => {
    // A real optimizer output — 21 finite FSRS-6 weights.
    await db.settings.update('singleton', {
      fsrsWeights: [
        0.6099, 0.799, 0.964, 1.2127, 6.5297, 0.624, 3.0537, 0.049, 1.6611,
        0.3714, 0.5849, 1.7017, 0.0177, 0.5069, 1.8376, 0.568, 1.7134, 0.5265,
        0.0895, 0.0773, 0.1,
      ],
    })
    const events: ReviewLog[] = [
      ev({ id: 'e1', ts: 0, seq: 1, grade: 3 }),
      ev({ id: 'e2', ts: DAY, seq: 2, grade: 4 }),
      ev({ id: 'e3', ts: 3 * DAY, seq: 3, grade: 1 }),
      ev({ id: 'e4', ts: 3 * DAY, deviceId: 'B', seq: 1, grade: 3 }),
      ev({ id: 'e5', ts: 9 * DAY, seq: 4, grade: 3 }),
    ]

    const canonical = await replay(events)
    const shuffledWithDups = await replay([
      events[4],
      events[1],
      events[3],
      events[0],
      events[2],
      ...events,
    ])

    expect(shuffledWithDups).toEqual(canonical)
    // and the trained weights actually changed the schedule vs. the defaults
    await db.settings.update('singleton', { fsrsWeights: null })
    const withDefaults = await replay(events)
    expect(withDefaults.due).not.toEqual(canonical.due)
  })

  it('schedules a wrong answer sooner than a good one', async () => {
    const good = await replay([ev({ id: 'g', ts: 0, grade: 3 })])
    const again = await replay([ev({ id: 'a', ts: 0, grade: 1 })])
    expect(again.due).toBeLessThan(good.due)

    const goodGood = await replay([
      ev({ id: 'g1', ts: 0, grade: 3 }),
      ev({ id: 'g2', ts: DAY, grade: 3 }),
    ])
    const goodAgain = await replay([
      ev({ id: 'a1', ts: 0, grade: 3 }),
      ev({ id: 'a2', ts: DAY, grade: 1 }),
    ])
    expect(goodAgain.due).toBeLessThan(goodGood.due)
    expect(goodAgain.stability).toBeLessThan(goodGood.stability)
  })

  it('ignores `cram` events when folding the schedule', async () => {
    const withCram = await replay([
      ev({ id: 'r1', ts: 0, grade: 3 }),
      ev({ id: 'c1e', ts: DAY, grade: 1, source: 'cram' }),
      ev({ id: 'c2e', ts: 2 * DAY, grade: 1, source: 'cram' }),
    ])
    const withoutCram = await replay([ev({ id: 'r1', ts: 0, grade: 3 })])

    expect(withCram.due).toBe(withoutCram.due)
    expect(withCram.stability).toBe(withoutCram.stability)
    expect(withCram.reps).toBe(1)
  })

  it('leaves a card new when only cram events exist', async () => {
    await db.reviewLog.bulkPut([ev({ id: 'only-cram', ts: 0, source: 'cram' })])
    await rebuildCard('c1')
    expect(await db.scheduler.get('c1')).toBeUndefined()
  })

  it('preserves `suspended` across a refold', async () => {
    await replay([ev({ id: 'r1', ts: 0, grade: 1 })])
    await db.scheduler.update('c1', { suspended: true })

    await rebuildCard('c1')
    expect((await db.scheduler.get('c1'))?.suspended).toBe(true)
  })

  it('flips `mastered` exactly when stability crosses the threshold', async () => {
    const events = [
      ev({ id: 'm1', ts: 0, grade: 4 }),
      ev({ id: 'm2', ts: 8 * DAY, grade: 4 }),
      ev({ id: 'm3', ts: 80 * DAY, grade: 4 }),
    ]
    const row = await replay(events)
    const s = row.stability
    expect(row.mastered).toBe(s >= DEFAULT_SETTINGS.masteryStabilityDays)

    await db.settings.update('singleton', { masteryStabilityDays: s - 1 })
    await rebuildCard('c1')
    expect((await db.scheduler.get('c1'))?.mastered).toBe(true)

    await db.settings.update('singleton', { masteryStabilityDays: s + 1 })
    await rebuildCard('c1')
    expect((await db.scheduler.get('c1'))?.mastered).toBe(false)
  })
})
