import { describe, expect, it } from 'vitest'
import { normalize } from './normalize'

describe('normalize', () => {
  it('strips HTML tags', () => {
    expect(normalize('<b>Cat</b>')).toBe('cat')
    expect(normalize('to <i>run</i> fast')).toBe('to run fast')
  })

  it('drops Anki [sound:…] markup', () => {
    expect(normalize('yo[sound:yo.mp3]')).toBe('yo')
    expect(normalize('to run [sound:rec 01.ogg] fast')).toBe('to run fast')
  })

  it('decodes HTML entities', () => {
    expect(normalize('rock &amp; roll')).toBe('rock & roll')
    expect(normalize('caf&#233;')).toBe('cafe')
    expect(normalize('caf&#xe9;')).toBe('cafe')
    expect(normalize('a&nbsp;b')).toBe('b') // "a " is a dropped leading article
  })

  it('folds Latin diacritics', () => {
    expect(normalize('café')).toBe('cafe')
    expect(normalize('naïve')).toBe('naive')
    expect(normalize('CRÈME BRÛLÉE')).toBe('creme brulee')
  })

  it('leaves Japanese text and its voiced marks intact', () => {
    expect(normalize('　ねこ　')).toBe('ねこ')
    expect(normalize('がっこう')).toBe('がっこう')
  })

  it('applies NFKC (ligatures, full-width forms)', () => {
    expect(normalize('ﬁsh')).toBe('fish')
    expect(normalize('Ｃａｔ')).toBe('cat')
  })

  it('lowercases and collapses whitespace', () => {
    expect(normalize('  TO \n\t RUN ')).toBe('to run')
  })

  it('strips surrounding punctuation but keeps it internally', () => {
    expect(normalize('cat!')).toBe('cat')
    expect(normalize('"cat".')).toBe('cat')
    expect(normalize('¿cómo?')).toBe('como')
    expect(normalize("don't")).toBe("don't")
  })

  it('drops a leading article', () => {
    expect(normalize('the cat')).toBe('cat')
    expect(normalize('A Dog')).toBe('dog')
    expect(normalize('an apple')).toBe('apple')
  })

  it('only drops an article that is a whole leading word', () => {
    expect(normalize('theory')).toBe('theory')
    expect(normalize('the the')).toBe('the')
    expect(normalize('a')).toBe('a')
  })

  it('returns empty for blank or tag-only input', () => {
    expect(normalize('')).toBe('')
    expect(normalize('   \n  ')).toBe('')
    expect(normalize('<br>')).toBe('')
  })
})
