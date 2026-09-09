import { describe, expect, it } from 'vitest'
import { deriveAcceptedAnswers } from './deriveAcceptedAnswers'

describe('deriveAcceptedAnswers', () => {
  it('splits on ; , / | and newlines', () => {
    expect(deriveAcceptedAnswers('big; large, huge')).toEqual([
      'big',
      'large',
      'huge',
    ])
    expect(deriveAcceptedAnswers('he / him')).toEqual(['he', 'him'])
    expect(deriveAcceptedAnswers('cat | dog\nbird')).toEqual([
      'cat',
      'dog',
      'bird',
    ])
  })

  it('normalises each part', () => {
    expect(deriveAcceptedAnswers('<b>Café</b>; the Dog')).toEqual([
      'cafe',
      'dog',
    ])
  })

  it('expands a parenthetical into with- and without- variants', () => {
    expect(deriveAcceptedAnswers('to run (quickly)')).toEqual([
      'to run',
      'to run quickly',
    ])
  })

  it('collapses variants that normalise to the same string', () => {
    expect(deriveAcceptedAnswers('(the) house')).toEqual(['house'])
  })

  it('dedupes and drops empties', () => {
    expect(deriveAcceptedAnswers('Cat; cat;; CAT ; ')).toEqual(['cat'])
  })

  it('strips Anki [sound:…] markup from a reading field', () => {
    expect(deriveAcceptedAnswers('yo[sound:yo.mp3]')).toEqual(['yo'])
    expect(deriveAcceptedAnswers('shi; si [sound:shi.mp3]')).toEqual([
      'shi',
      'si',
    ])
  })

  it('returns an empty list for blank input', () => {
    expect(deriveAcceptedAnswers('')).toEqual([])
    expect(deriveAcceptedAnswers('  ;  / ')).toEqual([])
  })
})
