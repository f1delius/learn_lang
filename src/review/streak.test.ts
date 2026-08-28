import { describe, expect, it } from 'vitest'
import { currentStreak } from './streak'

const DAY = 86_400_000
const NOW = new Date('2026-08-28T10:00:00').getTime()

describe('currentStreak', () => {
  it('is 0 with no reviews', () => {
    expect(currentStreak([], NOW)).toBe(0)
  })

  it('counts today plus the run of preceding days', () => {
    const ts = [NOW, NOW - DAY, NOW - 2 * DAY, NOW - 3 * DAY]
    expect(currentStreak(ts, NOW)).toBe(4)
  })

  it('stops at the first missing day', () => {
    const ts = [NOW, NOW - DAY, NOW - 3 * DAY]
    expect(currentStreak(ts, NOW)).toBe(2)
  })

  it('measures from yesterday when today has no review yet', () => {
    const ts = [NOW - DAY, NOW - 2 * DAY]
    expect(currentStreak(ts, NOW)).toBe(2)
  })

  it('is 0 when the last review is older than yesterday', () => {
    expect(currentStreak([NOW - 3 * DAY], NOW)).toBe(0)
  })

  it('collapses several reviews on the same day', () => {
    const ts = [NOW, NOW - 1000, NOW - 2000, NOW - DAY]
    expect(currentStreak(ts, NOW)).toBe(2)
  })
})
