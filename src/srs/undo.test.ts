import { beforeEach, describe, expect, it } from 'vitest'
import { nanoid } from 'nanoid'
import { db, type Card, type ReviewLog } from '../db'
import { recordReview } from './recordReview'
import { undoLastReview } from './undo'

const CARD: Card = {
  id: 'c1',
  noteId: 'n1',
  deckId: 'd1',
  direction: 'fwd',
  promptText: 'p',
  answerRaw: 'a',
  acceptedAnswers: ['a'],
}

async function review(grade: 1 | 2 | 3 | 4): Promise<void> {
  await recordReview({
    cardId: 'c1',
    answerText: 'a',
    correct: grade !== 1,
    fuzzy: false,
    latencyMs: 2000,
    grade,
    source: 'auto',
  })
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

describe('undoLastReview', () => {
  it('pops the last event and refolds the card', async () => {
    await review(3)
    await review(3)

    const undone = await undoLastReview()

    expect(undone).toBe('c1')
    expect(await db.reviewLog.count()).toBe(1)
    expect((await db.scheduler.get('c1'))?.reps).toBe(1)
  })

  it('reverts the card to "new" once its last event is undone', async () => {
    await review(3)

    expect(await undoLastReview()).toBe('c1')
    expect(await db.reviewLog.count()).toBe(0)
    expect(await db.scheduler.get('c1')).toBeUndefined()
  })

  it('returns null when this device has no reviews to undo', async () => {
    expect(await undoLastReview()).toBeNull()
  })

  it('never removes a peer\'s events', async () => {
    const remote: ReviewLog = {
      id: nanoid(),
      cardId: 'c1',
      deckId: 'd1',
      ts: Date.now() + 10_000,
      deviceId: 'REMOTE',
      seq: 99,
      answerText: 'a',
      correct: true,
      fuzzy: false,
      latencyMs: 1000,
      grade: 3,
      source: 'auto',
    }
    await db.reviewLog.add(remote)
    await review(3)

    expect(await undoLastReview()).toBe('c1')

    const left = await db.reviewLog.toArray()
    expect(left).toHaveLength(1)
    expect(left[0].deviceId).toBe('REMOTE')

    // nothing local remains to undo
    expect(await undoLastReview()).toBeNull()
  })
})
