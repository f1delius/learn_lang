import { beforeEach, describe, expect, it } from 'vitest'
import { db, type ReviewLog } from '../../db'
import { collectTrainingData } from './collectTrainingData'

const DAY = 86_400_000

function ev(o: Partial<ReviewLog> & Pick<ReviewLog, 'id' | 'cardId'>): ReviewLog {
  return {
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

beforeEach(async () => {
  await db.reviewLog.clear()
})

describe('collectTrainingData', () => {
  it('returns empty arrays for an empty log', async () => {
    const d = await collectTrainingData()
    expect(d).toMatchObject({ reviewCount: 0, cardCount: 0 })
    expect(d.eases).toHaveLength(0)
    expect(d.cids).toHaveLength(0)
  })

  it('groups by card, orders each history, and tags first vs later reviews', async () => {
    await db.reviewLog.bulkPut([
      ev({ id: 'b2', cardId: 'cB', ts: 5 * DAY, grade: 4 }),
      ev({ id: 'a1', cardId: 'cA', ts: 1 * DAY, grade: 3 }),
      ev({ id: 'b1', cardId: 'cB', ts: 2 * DAY, grade: 1 }),
      ev({ id: 'a2', cardId: 'cA', ts: 3 * DAY, grade: 2 }),
    ])

    const d = await collectTrainingData()

    expect(d.reviewCount).toBe(4)
    expect(d.cardCount).toBe(2)
    // cA's two reviews first (insertion order of the group), then cB's.
    expect([...d.cids]).toEqual([1n, 1n, 2n, 2n])
    expect([...d.eases]).toEqual([3, 2, 1, 4])
    expect([...d.ids]).toEqual([
      BigInt(1 * DAY),
      BigInt(3 * DAY),
      BigInt(2 * DAY),
      BigInt(5 * DAY),
    ])
    // first review of each card = Learning (0), the rest = Review (1)
    expect([...d.types]).toEqual([0, 1, 0, 1])
  })

  it('excludes cram reviews', async () => {
    await db.reviewLog.bulkPut([
      ev({ id: 'r1', cardId: 'cA', ts: DAY }),
      ev({ id: 'cram1', cardId: 'cA', ts: 2 * DAY, source: 'cram' }),
      ev({ id: 'r2', cardId: 'cA', ts: 3 * DAY }),
    ])

    const d = await collectTrainingData()

    expect(d.reviewCount).toBe(2)
    expect([...d.ids]).toEqual([BigInt(DAY), BigInt(3 * DAY)])
    expect([...d.types]).toEqual([0, 1])
  })

  it('drops a card whose only reviews are cram', async () => {
    await db.reviewLog.bulkPut([
      ev({ id: 'r1', cardId: 'cA', ts: DAY }),
      ev({ id: 'c1', cardId: 'cB', ts: DAY, source: 'cram' }),
    ])

    const d = await collectTrainingData()

    expect(d.cardCount).toBe(1)
    expect([...d.cids]).toEqual([1n])
  })

  it('orders equal-timestamp events canonically (by deviceId)', async () => {
    await db.reviewLog.bulkPut([
      ev({ id: 'z', cardId: 'cA', ts: DAY, deviceId: 'B', grade: 4 }),
      ev({ id: 'a', cardId: 'cA', ts: DAY, deviceId: 'A', grade: 2 }),
    ])

    const d = await collectTrainingData()

    expect([...d.eases]).toEqual([2, 4])
  })
})
