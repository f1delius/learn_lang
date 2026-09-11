import { describe, expect, it } from 'vitest'
import { State } from 'ts-fsrs'
import type { Scheduler } from '../db'
import { cardStatus } from './cardStatus'

const SETTINGS = { leechThreshold: 4 }

function sched(over: Partial<Scheduler>): Scheduler {
  return {
    cardId: 'c',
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
  }
}

describe('cardStatus', () => {
  it('is new when there is no scheduler row', () => {
    expect(cardStatus(undefined, SETTINGS)).toBe('new')
  })

  it('is review for a scheduled review card, even one due in the future', () => {
    expect(
      cardStatus(sched({ state: State.Review, due: Date.now() + 1e9 }), SETTINGS),
    ).toBe('review')
  })

  it('is learning while in the (re)learning state', () => {
    expect(cardStatus(sched({ state: State.Learning }), SETTINGS)).toBe('learning')
    expect(cardStatus(sched({ state: State.Relearning }), SETTINGS)).toBe(
      'learning',
    )
  })

  it('is mastered once retired by stability', () => {
    expect(cardStatus(sched({ mastered: true }), SETTINGS)).toBe('mastered')
  })

  it('is leech at the lapse threshold', () => {
    expect(cardStatus(sched({ lapses: 4 }), SETTINGS)).toBe('leech')
    expect(cardStatus(sched({ lapses: 3 }), SETTINGS)).toBe('review')
  })

  it('leech overrides mastered', () => {
    expect(cardStatus(sched({ lapses: 5, mastered: true }), SETTINGS)).toBe(
      'leech',
    )
  })

  it('suspended wins over everything', () => {
    expect(
      cardStatus(
        sched({ suspended: true, mastered: true, lapses: 9 }),
        SETTINGS,
      ),
    ).toBe('suspended')
  })
})
