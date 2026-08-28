import { describe, expect, it } from 'vitest'
import { levenshtein } from './levenshtein'

describe('levenshtein', () => {
  it('is 0 for identical strings', () => {
    expect(levenshtein('', '')).toBe(0)
    expect(levenshtein('cat', 'cat')).toBe(0)
  })

  it('is the other length when one string is empty', () => {
    expect(levenshtein('', 'abc')).toBe(3)
    expect(levenshtein('abc', '')).toBe(3)
  })

  it('counts a single edit of each kind as 1', () => {
    expect(levenshtein('cat', 'car')).toBe(1) // substitute
    expect(levenshtein('cat', 'cats')).toBe(1) // insert
    expect(levenshtein('cats', 'cat')).toBe(1) // delete
  })

  it('counts a transposition as 2 edits', () => {
    expect(levenshtein('ab', 'ba')).toBe(2)
    expect(levenshtein('recieve', 'receive')).toBe(2)
  })

  it('handles the classic kitten/sitting case', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3)
  })

  it('works on multi-byte kana', () => {
    expect(levenshtein('ねこ', 'ねっこ')).toBe(1)
  })
})
