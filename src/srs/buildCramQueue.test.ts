import { beforeEach, describe, expect, it } from 'vitest'
import { State } from 'ts-fsrs'
import { db, type Card, type Scheduler } from '../db'
import { buildCramQueue } from './buildCramQueue'

async function addCard(id: string, noteId = id): Promise<void> {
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
    due: 0,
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

const idset = (q: Card[]) => new Set(q.map((c) => c.id))

beforeEach(async () => {
  await db.transaction('rw', [db.card, db.scheduler], async () => {
    await db.card.clear()
    await db.scheduler.clear()
  })
})

describe('buildCramQueue', () => {
  it('includes every card regardless of schedule or mastery', async () => {
    await addCard('new1')
    await addCard('due1')
    await addCard('future1')
    await addCard('mast1')
    await addSched('due1', { due: -1000 })
    await addSched('future1', { due: 999_999_999_999 })
    await addSched('mast1', { mastered: true, due: 999_999_999_999 })

    expect(idset(await buildCramQueue('d1'))).toEqual(
      new Set(['new1', 'due1', 'future1', 'mast1']),
    )
  })

  it('excludes suspended cards', async () => {
    await addCard('a')
    await addCard('b')
    await addSched('b', { suspended: true })

    expect(idset(await buildCramQueue('d1'))).toEqual(new Set(['a']))
  })

  it('never returns two cards from the same note', async () => {
    await addCard('fwd', 'shared')
    await addCard('rev', 'shared')
    await addCard('solo', 'solo')

    const q = await buildCramQueue('d1')
    expect(q).toHaveLength(2)
    expect(new Set(q.map((c) => c.noteId))).toEqual(new Set(['shared', 'solo']))
  })
})
