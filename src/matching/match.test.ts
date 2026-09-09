import { describe, expect, it } from 'vitest'
import { match, type MatchResult } from './match'

const correct: MatchResult = { correct: true, fuzzy: false }
const fuzzy: MatchResult = { correct: true, fuzzy: true }
const wrong: MatchResult = { correct: false, fuzzy: false }

const cases: [string, string, string[], MatchResult][] = [
  ['exact', 'cat', ['cat'], correct],
  ['case / whitespace', '  CAT ', ['cat'], correct],
  ['accent on input', 'café', ['cafe'], correct],
  ['accent on accepted', 'cafe', ['café'], correct],
  ['leading article on input', 'the cat', ['cat'], correct],
  ['leading article on accepted', 'cat', ['the cat'], correct],
  ['trailing punctuation', 'cat.', ['cat'], correct],
  ['HTML in accepted', 'cat', ['<b>cat</b>'], correct],
  ['Anki [sound:…] in accepted', 'yo', ['yo[sound:yo.mp3]'], correct],
  ['one of several accepted', 'huge', ['big', 'large', 'huge'], correct],
  ['one-char typo, short word', 'caat', ['cat'], fuzzy],
  ['one-char typo, longer word', 'helllo', ['hello'], fuzzy],
  ['two-char typo, short word', 'xyt', ['cat'], wrong],
  ['two swapped letters, mid word', 'recieve', ['receive'], wrong],
  ['plain wrong', 'dog', ['cat'], wrong],
  ['empty input', '', ['cat'], wrong],
  ['whitespace input', '   ', ['cat'], wrong],
  ['no accepted answers', 'cat', [], wrong],
  ['only empty accepted answers', 'cat', ['', '  '], wrong],
  ['romaji typed for a kana answer', 'neko', ['ねこ'], correct],
  ['romaji for a kana answer with punctuation', 'neko', ['ねこ。'], correct],
  ['wrong romaji for a kana answer', 'inu', ['ねこ'], wrong],
]

describe('match', () => {
  it.each(cases)('%s', (_label, input, accepted, expected) => {
    expect(match(input, accepted)).toEqual(expected)
  })

  describe('strict mode', () => {
    it('rejects a one-char typo that tolerant matching would accept', () => {
      expect(match('su', ['so'])).toEqual(fuzzy)
      expect(match('su', ['so'], { strict: true })).toEqual(wrong)
      expect(match('caat', ['cat'], { strict: true })).toEqual(wrong)
    })

    it('still accepts an exact hit', () => {
      expect(match('so', ['so'], { strict: true })).toEqual(correct)
      expect(match('  SO ', ['so'], { strict: true })).toEqual(correct)
    })

    it('still accepts romaji for a kana answer', () => {
      expect(match('neko', ['ねこ'], { strict: true })).toEqual(correct)
    })
  })
})
