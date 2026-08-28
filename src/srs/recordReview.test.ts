import { beforeEach, describe, expect, it } from 'vitest'
import { db, type Card } from '../db'
import { recordReview } from './recordReview'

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
    [db.card, db.reviewLog, db.scheduler],
    async () => {
      await db.card.clear()
      await db.reviewLog.clear()
      await db.scheduler.clear()
      await db.card.add(CARD)
    },
  )
})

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
