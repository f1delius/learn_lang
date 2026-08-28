import { describe, expect, it } from 'vitest'
import { guessMapping, joinFields, plainText } from './mapping'

describe('guessMapping', () => {
  it('maps Front → prompt, Back → answer', () => {
    expect(guessMapping(['Front', 'Back'])).toEqual({
      promptFields: [0],
      answerFields: [1],
      reverse: false,
    })
  })

  it('classifies every field by name', () => {
    expect(guessMapping(['Expression', 'Meaning', 'Reading'])).toEqual({
      promptFields: [0],
      answerFields: [1, 2],
      reverse: false,
    })
  })

  it('falls back to field 0 / field 1 when no name matches', () => {
    expect(guessMapping(['col1', 'col2', 'col3'])).toEqual({
      promptFields: [0],
      answerFields: [1],
      reverse: false,
    })
  })

  it('leaves the answer empty when there is only one field', () => {
    expect(guessMapping(['Only'])).toEqual({
      promptFields: [0],
      answerFields: [],
      reverse: false,
    })
  })

  it('picks the first non-prompt field for the answer fallback', () => {
    // "Word" matches the prompt regex; nothing matches the answer regex.
    expect(guessMapping(['Word', 'Gloss'])).toEqual({
      promptFields: [0],
      answerFields: [1],
      reverse: false,
    })
  })
})

describe('joinFields', () => {
  it('joins the selected indices with a space', () => {
    expect(joinFields(['a', 'b', 'c'], [0, 2])).toBe('a c')
  })

  it('skips missing indices and trims', () => {
    expect(joinFields(['a', 'b'], [5])).toBe('')
  })
})

describe('plainText', () => {
  it('strips tags and collapses whitespace', () => {
    expect(plainText('<b>私</b>\n  です ')).toBe('私 です')
  })
})
