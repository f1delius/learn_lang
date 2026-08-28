import { beforeEach, describe, expect, it } from 'vitest'
import { db, DEFAULT_SETTINGS, type Card, type ReviewLog } from '../db'
import { rebuildCard } from './rebuildCard'
import { recordReview } from './recordReview'

const DAY = 86_400_000

const CARD: Card = {
  id: 'c1',
  noteId: 'n1',
  deckId: 'd1',
  direction: 'fwd',
  promptText: 'prompt',
  answerRaw: 'answer',
  acceptedAnswers: ['answer'],
}

beforeEach(async () => {
  await db.transaction(
    'rw',
    [db.card, db.reviewLog, db.scheduler, db.settings],
    async () => {
      await db.card.clear()
      await db.reviewLog.clear()
      await db.scheduler.clear()
      await db.settings.put({ id: 'singleton', ...DEFAULT_SETTINGS })
      await db.card.add(CARD)
    },
  )
})

function ev(id: string, ts: number, grade: ReviewLog['grade']): ReviewLog {
  return {
    id,
    cardId: 'c1',
    deckId: 'd1',
    ts,
    deviceId: 'A',
    seq: 0,
    answerText: '',
    correct: grade !== 1,
    fuzzy: false,
    latencyMs: 2000,
    grade,
    source: 'auto',
  }
}

/** Seed a history that lands the card in FSRS Review state, then rebuild. */
async function makeMatureCard(base: number): Promise<void> {
  await db.reviewLog.bulkPut([
    ev('h1', base, 3),
    ev('h2', base + DAY, 3),
    ev('h3', base + 4 * DAY, 3),
  ])
  await rebuildCard('c1')
}

describe('recordReview', () => {
  it('appends a review event and folds the scheduler row from it', async () => {
    await recordReview({
      cardId: 'c1',
      answerText: 'answr',
      correct: true,
      fuzzy: true,
      latencyMs: 3200,
      grade: 2,
      source: 'auto',
    })

    const logs = await db.reviewLog.toArray()
    expect(logs).toHaveLength(1)
    const { deviceId } = (await db.meta.get('singleton'))!
    expect(logs[0]).toMatchObject({
      cardId: 'c1',
      deckId: 'd1',
      deviceId,
      seq: 1,
      answerText: 'answr',
      correct: true,
      fuzzy: true,
      latencyMs: 3200,
      grade: 2,
      source: 'auto',
    })
    expect(logs[0].id).toEqual(expect.any(String))
    expect(logs[0].ts).toBeGreaterThan(0)

    expect(await db.scheduler.get('c1')).toMatchObject({ cardId: 'c1', reps: 1 })
  })

  it('increments the per-device seq on each call', async () => {
    for (const grade of [3, 3, 1] as const) {
      await recordReview({
        cardId: 'c1',
        answerText: 'x',
        correct: grade !== 1,
        fuzzy: false,
        latencyMs: 2000,
        grade,
        source: 'auto',
      })
    }

    const seqs = (await db.reviewLog.toArray()).map((r) => r.seq).sort()
    expect(seqs).toEqual([1, 2, 3])
    expect((await db.scheduler.get('c1'))?.reps).toBe(3)
  })

  it('auto-suspends a card when a lapse reaches the leech threshold', async () => {
    await db.settings.update('singleton', {
      autoSuspendLeeches: true,
      leechThreshold: 1,
    })
    await makeMatureCard(Date.now() - 30 * DAY)
    expect((await db.scheduler.get('c1'))?.lapses).toBe(0)

    await recordReview({
      cardId: 'c1',
      answerText: '',
      correct: false,
      fuzzy: false,
      latencyMs: 1000,
      grade: 1,
      source: 'auto',
    })

    const s = await db.scheduler.get('c1')
    expect(s?.lapses).toBeGreaterThanOrEqual(1)
    expect(s?.suspended).toBe(true)
  })

  it('does not auto-suspend when the setting is off', async () => {
    await db.settings.update('singleton', { leechThreshold: 1 })
    await makeMatureCard(Date.now() - 30 * DAY)
    await recordReview({
      cardId: 'c1',
      answerText: '',
      correct: false,
      fuzzy: false,
      latencyMs: 1000,
      grade: 1,
      source: 'auto',
    })
    expect((await db.scheduler.get('c1'))?.suspended).toBe(false)
  })

  it('a cram review neither schedules a new card nor moves an existing schedule', async () => {
    await recordReview({
      cardId: 'c1',
      answerText: 'x',
      correct: true,
      fuzzy: false,
      latencyMs: 1000,
      grade: 3,
      source: 'cram',
    })
    expect(await db.scheduler.get('c1')).toBeUndefined()
    expect(await db.reviewLog.count()).toBe(1)

    await makeMatureCard(Date.now() - 30 * DAY)
    const before = await db.scheduler.get('c1')
    await recordReview({
      cardId: 'c1',
      answerText: '',
      correct: false,
      fuzzy: false,
      latencyMs: 1000,
      grade: 1,
      source: 'cram',
    })
    expect(await db.scheduler.get('c1')).toEqual(before)
  })

  it('rejects a review for an unknown card', async () => {
    await expect(
      recordReview({
        cardId: 'nope',
        answerText: 'x',
        correct: true,
        fuzzy: false,
        latencyMs: 1000,
        grade: 3,
        source: 'auto',
      }),
    ).rejects.toThrow(/unknown card/)
  })
})
