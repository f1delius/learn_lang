import { describe, expect, it } from 'vitest'
import type { Grade } from '../db'
import {
  deriveGrade,
  speedCaps,
  type AnswerOutcome,
  type CardSpeedStats,
  type SpeedConfig,
} from './deriveGrade'

const CONFIG: SpeedConfig = { speedFastMs: 2500, speedSlowMs: 9000 }
const NEW: CardSpeedStats = { reps: 0, medianLatencyMs: 0 }

const outcome = (o: Partial<AnswerOutcome>): AnswerOutcome => ({
  correct: true,
  fuzzy: false,
  latencyMs: 5000,
  ...o,
})

describe('deriveGrade', () => {
  const cases: [string, AnswerOutcome, Grade][] = [
    ['wrong → Again', outcome({ correct: false }), 1],
    ['wrong even if fast → Again', outcome({ correct: false, latencyMs: 100 }), 1],
    ['fuzzy but correct → Hard', outcome({ fuzzy: true, latencyMs: 1000 }), 2],
    ['slow but correct → Hard', outcome({ latencyMs: 12000 }), 2],
    ['fast and correct → Easy', outcome({ latencyMs: 1000 }), 4],
    ['normal and correct → Good', outcome({ latencyMs: 5000 }), 3],
    ['exactly fastCap → Good (not <)', outcome({ latencyMs: 2500 }), 3],
    ['exactly slowCap → Good (not >)', outcome({ latencyMs: 9000 }), 3],
  ]

  it.each(cases)('%s', (_label, o, expected) => {
    expect(deriveGrade(o, NEW, CONFIG)).toBe(expected)
  })
})

describe('speedCaps', () => {
  it('uses the global settings for cards with < 5 reviews', () => {
    expect(speedCaps({ reps: 4, medianLatencyMs: 4000 }, CONFIG)).toEqual({
      fastCap: 2500,
      slowCap: 9000,
    })
  })

  it('is fully personalised by 15 reviews', () => {
    expect(speedCaps({ reps: 15, medianLatencyMs: 4000 }, CONFIG)).toEqual({
      fastCap: 0.6 * 4000,
      slowCap: 1.8 * 4000,
    })
  })

  it('blends linearly between 5 and 15 reviews', () => {
    // t = (10 - 5) / 10 = 0.5
    expect(speedCaps({ reps: 10, medianLatencyMs: 4000 }, CONFIG)).toEqual({
      fastCap: 2500 + 0.5 * (2400 - 2500),
      slowCap: 9000 + 0.5 * (7200 - 9000),
    })
  })

  it('falls back to global settings when the card has no recorded latency', () => {
    expect(speedCaps({ reps: 20, medianLatencyMs: 0 }, CONFIG)).toEqual({
      fastCap: 2500,
      slowCap: 9000,
    })
  })
})
