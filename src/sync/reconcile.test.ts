import { describe, expect, it } from 'vitest'
import type { Deck, ReviewLog } from '../db'
import type { SyncMessage } from './messages'
import { cursorsOf, reconcile } from './reconcile'

function ev(o: Partial<ReviewLog> & Pick<ReviewLog, 'id'>): ReviewLog {
  return {
    cardId: 'c1',
    deckId: 'd1',
    ts: 0,
    deviceId: 'A',
    seq: 1,
    answerText: '',
    correct: true,
    fuzzy: false,
    latencyMs: 3000,
    grade: 3,
    source: 'auto',
    ...o,
  }
}

function deck(o: Partial<Deck> & Pick<Deck, 'id'>): Deck {
  return {
    name: 'Deck',
    sourceHash: 'h',
    noteTypeName: 'Basic',
    fieldNames: ['Front', 'Back'],
    mapping: null,
    newPerDay: 20,
    answerMode: 'type',
    createdAt: 0,
    updatedAt: 0,
    deviceId: 'A',
    ...o,
  }
}

const events = (rows: ReviewLog[]): SyncMessage => ({ type: 'events', rows })
const records = (decks: Deck[]): SyncMessage => ({ type: 'records', decks })

describe('cursorsOf', () => {
  it('takes the highest seq per device', () => {
    expect(
      cursorsOf([
        ev({ id: 'a', deviceId: 'A', seq: 1 }),
        ev({ id: 'b', deviceId: 'A', seq: 3 }),
        ev({ id: 'c', deviceId: 'A', seq: 2 }),
        ev({ id: 'd', deviceId: 'B', seq: 5 }),
      ]),
    ).toEqual({ A: 3, B: 5 })
  })
})

describe('reconcile', () => {
  it('unions the review log by id and reports what was added', () => {
    const r = reconcile(
      { reviewLog: [ev({ id: 'e1' }), ev({ id: 'e2' })], decks: [] },
      [events([ev({ id: 'e2' }), ev({ id: 'e3', cardId: 'c9' })])],
    )
    expect(r.addedEvents.map((e) => e.id)).toEqual(['e3'])
    expect(r.reviewLog.map((e) => e.id).sort()).toEqual(['e1', 'e2', 'e3'])
    expect(r.affectedCardIds).toEqual(['c9'])
  })

  it('never mutates an existing event even if the peer resends it changed', () => {
    const mine = ev({ id: 'e1', grade: 4 })
    const r = reconcile({ reviewLog: [mine], decks: [] }, [
      events([ev({ id: 'e1', grade: 1 })]),
    ])
    expect(r.addedEvents).toEqual([])
    expect(r.reviewLog).toEqual([mine])
  })

  it('takes a deck whose updatedAt is newer', () => {
    const incoming = deck({ id: 'd1', updatedAt: 200, name: 'new' })
    const r = reconcile(
      { reviewLog: [], decks: [deck({ id: 'd1', updatedAt: 100, name: 'old' })] },
      [records([incoming])],
    )
    expect(r.changedDecks).toEqual([incoming])
    expect(r.decks).toEqual([incoming])
  })

  it('keeps the local deck when the peer copy is older', () => {
    const mine = deck({ id: 'd1', updatedAt: 200 })
    const r = reconcile({ reviewLog: [], decks: [mine] }, [
      records([deck({ id: 'd1', updatedAt: 100 })]),
    ])
    expect(r.changedDecks).toEqual([])
    expect(r.decks).toEqual([mine])
  })

  it('breaks an updatedAt tie by deviceId', () => {
    const won = reconcile(
      { reviewLog: [], decks: [deck({ id: 'd1', updatedAt: 100, deviceId: 'A' })] },
      [records([deck({ id: 'd1', updatedAt: 100, deviceId: 'B' })])],
    )
    expect(won.changedDecks).toHaveLength(1)

    const lost = reconcile(
      { reviewLog: [], decks: [deck({ id: 'd1', updatedAt: 100, deviceId: 'B' })] },
      [records([deck({ id: 'd1', updatedAt: 100, deviceId: 'A' })])],
    )
    expect(lost.changedDecks).toEqual([])
  })

  it('adds a deck the peer has and we do not', () => {
    const r = reconcile({ reviewLog: [], decks: [] }, [
      records([deck({ id: 'd2' })]),
    ])
    expect(r.changedDecks.map((d) => d.id)).toEqual(['d2'])
  })

  it('applies several messages in one call', () => {
    const r = reconcile({ reviewLog: [ev({ id: 'e1' })], decks: [] }, [
      events([ev({ id: 'e2', cardId: 'c1' })]),
      events([ev({ id: 'e3', cardId: 'c2' })]),
      records([deck({ id: 'd1', updatedAt: 5 })]),
    ])
    expect(r.addedEvents.map((e) => e.id).sort()).toEqual(['e2', 'e3'])
    expect(r.affectedCardIds.sort()).toEqual(['c1', 'c2'])
    expect(r.changedDecks).toHaveLength(1)
    expect(r.cursors).toEqual({ A: 1 })
  })

  it('ignores hello and deckContent messages', () => {
    const r = reconcile({ reviewLog: [], decks: [] }, [
      { type: 'hello', deviceId: 'B', cursors: {}, deckIds: [] },
      {
        type: 'deckContent',
        deck: deck({ id: 'd9' }),
        notes: [],
        cards: [],
      },
    ])
    expect(r.addedEvents).toEqual([])
    expect(r.changedDecks).toEqual([])
  })
})
