import { describe, expect, it } from 'vitest'
import { normalize } from '../matching'
import { buildChoices } from './buildChoices'

// Deterministic PRNG so shuffles are reproducible in tests.
function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

const POOL = ['dog', 'bird', 'fish', 'horse', 'snake', 'cat']

describe('buildChoices', () => {
  it('returns `count` options including the correct answer', () => {
    const choices = buildChoices('cat', POOL, 4, seeded(1))
    expect(choices).toHaveLength(4)
    expect(choices).toContain('cat')
  })

  it('never repeats the correct answer as a distractor', () => {
    // "the cat" normalises to "cat", so it must not slip in alongside "cat".
    const choices = buildChoices('cat', ['the cat', 'CAT', 'dog', 'bird'], 4, seeded(2))
    expect(choices.filter((c) => normalize(c) === 'cat')).toHaveLength(1)
  })

  it('has no duplicate options by normalised form', () => {
    const choices = buildChoices('cat', ['dog', 'Dog', 'dog ', 'bird', 'fish'], 4, seeded(3))
    const keys = choices.map(normalize)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('caps at the number of distinct answers available', () => {
    const choices = buildChoices('cat', ['dog', 'dog', 'dog'], 4, seeded(4))
    expect(choices.sort()).toEqual(['cat', 'dog'])
  })

  it('skips empty pool entries', () => {
    const choices = buildChoices('cat', ['', '   ', '<br>', 'dog'], 4, seeded(5))
    expect(choices.sort()).toEqual(['cat', 'dog'])
  })

  it('places the answer at different positions across cards', () => {
    const rand = seeded(7)
    const positions = new Set<number>()
    for (let i = 0; i < 20; i++) {
      positions.add(buildChoices('cat', POOL, 4, rand).indexOf('cat'))
    }
    expect(positions.size).toBeGreaterThan(1)
  })
})
