import { describe, expect, it } from 'vitest'
import { wantsKanaInput } from './kanaInput'

describe('wantsKanaInput', () => {
  it('is true when an accepted answer is all kana', () => {
    expect(wantsKanaInput({ acceptedAnswers: ['ねこ'] })).toBe(true)
    expect(wantsKanaInput({ acceptedAnswers: ['cat', 'ねこ'] })).toBe(true)
  })

  it('is false for romaji, English, or kanji-containing answers', () => {
    expect(wantsKanaInput({ acceptedAnswers: ['neko'] })).toBe(false)
    expect(wantsKanaInput({ acceptedAnswers: ['cat'] })).toBe(false)
    expect(wantsKanaInput({ acceptedAnswers: ['猫'] })).toBe(false)
    expect(wantsKanaInput({ acceptedAnswers: [] })).toBe(false)
  })
})
