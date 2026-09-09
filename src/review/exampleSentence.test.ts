import { describe, expect, it } from 'vitest'
import { exampleHeadword } from './exampleSentence'

const card = (promptText: string, answerRaw: string) => ({ promptText, answerRaw })

describe('exampleHeadword', () => {
  it('takes the first Japanese run from the prompt side', () => {
    expect(exampleHeadword(card('猫', 'cat'))).toBe('猫')
    expect(exampleHeadword(card('食べる (to eat)', 'eat'))).toBe('食べる')
  })

  it('falls back to the answer side for a reverse card', () => {
    expect(exampleHeadword(card('cat', '猫'))).toBe('猫')
  })

  it('drops the reading, keeping the base, for 漢字[かな] furigana', () => {
    expect(exampleHeadword(card('食[た]べる', 'to eat'))).toBe('食べる')
  })

  it('is null when neither side has Japanese', () => {
    expect(exampleHeadword(card('gato', 'cat'))).toBeNull()
  })
})
