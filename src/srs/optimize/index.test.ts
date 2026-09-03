import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, DEFAULT_SETTINGS, type Card, type ReviewLog } from '../../db'
import {
  isValidWeightSet,
  NotEnoughReviewsError,
  optimizeAndApply,
  optimizerAvailable,
  resetToDefaultParameters,
} from './index'

// A real optimizer output — 21 finite weights.
const WEIGHTS = [
  0.6099, 0.799, 0.964, 1.2127, 6.5297, 0.624, 3.0537, 0.049, 1.6611, 0.3714,
  0.5849, 1.7017, 0.0177, 0.5069, 1.8376, 0.568, 1.7134, 0.5265, 0.0895, 0.0773,
  0.1,
]

const CARD: Card = {
  id: 'c1',
  noteId: 'n1',
  deckId: 'd1',
  direction: 'fwd',
  promptText: 'p',
  answerRaw: 'a',
  acceptedAnswers: ['a'],
}

function ev(id: string): ReviewLog {
  return {
    id,
    cardId: 'c1',
    deckId: 'd1',
    ts: 0,
    deviceId: 'A',
    seq: 0,
    answerText: 'a',
    correct: true,
    fuzzy: false,
    latencyMs: 2000,
    grade: 3,
    source: 'auto',
  }
}

function setIsolated(value: boolean | undefined) {
  Object.defineProperty(globalThis, 'crossOriginIsolated', {
    value,
    configurable: true,
  })
}

beforeEach(async () => {
  await db.settings.put({ id: 'singleton', ...DEFAULT_SETTINGS })
  await db.card.clear()
  await db.reviewLog.clear()
  await db.scheduler.clear()
})

afterEach(() => setIsolated(undefined))

describe('isValidWeightSet', () => {
  it('accepts 21 finite numbers', () => {
    expect(isValidWeightSet(WEIGHTS)).toBe(true)
  })
  it('rejects the wrong length', () => {
    expect(isValidWeightSet(WEIGHTS.slice(0, 19))).toBe(false)
    expect(isValidWeightSet([...WEIGHTS, 0.5])).toBe(false)
  })
  it('rejects non-finite values', () => {
    expect(isValidWeightSet([...WEIGHTS.slice(0, 20), NaN])).toBe(false)
    expect(isValidWeightSet([...WEIGHTS.slice(0, 20), Infinity])).toBe(false)
  })
})

describe('optimizerAvailable', () => {
  it('is false without cross-origin isolation', () => {
    setIsolated(undefined)
    expect(optimizerAvailable()).toBe(false)
    setIsolated(false)
    expect(optimizerAvailable()).toBe(false)
  })
  it('is true when the page is cross-origin isolated', () => {
    setIsolated(true)
    expect(optimizerAvailable()).toBe(true)
  })
})

describe('optimizeAndApply — guards', () => {
  it('refuses when the page is not cross-origin isolated', async () => {
    setIsolated(false)
    await expect(optimizeAndApply()).rejects.toThrow(/cross-origin/i)
  })

  it('refuses below the minimum review count', async () => {
    setIsolated(true)
    await db.card.add(CARD)
    await db.reviewLog.bulkPut([ev('e1'), ev('e2'), ev('e3')])
    await expect(optimizeAndApply()).rejects.toBeInstanceOf(NotEnoughReviewsError)
  })
})

describe('resetToDefaultParameters', () => {
  it('clears trained weights and refolds every card', async () => {
    await db.settings.update('singleton', { fsrsWeights: WEIGHTS })
    await db.card.add(CARD)
    await db.reviewLog.bulkPut([{ ...ev('e1'), ts: 1000 }])

    await resetToDefaultParameters()

    expect((await db.settings.get('singleton'))?.fsrsWeights).toBeNull()
    expect(await db.scheduler.get('c1')).toBeDefined()
  })
})
