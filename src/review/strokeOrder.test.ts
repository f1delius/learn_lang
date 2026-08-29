import { describe, expect, it } from 'vitest'
import { strokeOrderKanji } from './strokeOrder'

const card = (promptText: string, answerRaw: string) => ({ promptText, answerRaw })

describe('strokeOrderKanji', () => {
  it('picks the kanji from a forward (kanji → meaning) card prompt', () => {
    expect(strokeOrderKanji(card('山', 'mountain (さん やま)'))).toEqual(['山'])
  })

  it('falls back to the answer for a reverse (meaning → kanji) card', () => {
    expect(strokeOrderKanji(card('river', '川'))).toEqual(['川'])
  })

  it('returns each distinct vendored kanji once, in order', () => {
    expect(strokeOrderKanji(card('山川山', 'x'))).toEqual(['山', '川'])
  })

  it('drops kanji with no vendored diagram', () => {
    // 鬱 is not in the bundled grade-1 deck
    expect(strokeOrderKanji(card('鬱', 'gloom'))).toEqual([])
  })

  it('ignores brackets and HTML, reading only the kanji', () => {
    expect(strokeOrderKanji(card('<b>三[さん]</b>', 'three'))).toEqual(['三'])
  })

  it('is empty for a card with no Japanese', () => {
    expect(strokeOrderKanji(card('cat', 'a small feline'))).toEqual([])
  })
})
