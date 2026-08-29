import { describe, expect, it } from 'vitest'
import { foldKana, formKeys, normalizeTerm, queryKeys } from './normalize'

describe('normalizeTerm', () => {
  it('strips tags, folds width, lowercases, trims', () => {
    expect(normalizeTerm('  <b>Ｃａｆé</b>  ')).toBe('café')
  })
  it('leaves Japanese script alone', () => {
    expect(normalizeTerm('　猫　')).toBe('猫')
  })
})

describe('foldKana', () => {
  it('converts katakana to hiragana', () => {
    expect(foldKana('ネコ')).toBe('ねこ')
  })
  it('passes kanji and latin through', () => {
    expect(foldKana('猫 cat')).toBe('猫 cat')
  })
})

describe('formKeys', () => {
  it('a kanji form is one exact key', () => {
    expect(formKeys('猫')).toEqual(['猫'])
  })
  it('a katakana form is findable by hiragana and as typed', () => {
    expect(formKeys('ネコ').sort()).toEqual(['ねこ', 'ネコ'])
  })
})

describe('queryKeys', () => {
  it('adds a romaji→kana reading', () => {
    expect(queryKeys('neko')).toContain('ねこ')
  })
  it('folds a katakana query to hiragana', () => {
    expect(queryKeys('ネコ')).toContain('ねこ')
  })
  it('is empty for blank input', () => {
    expect(queryKeys('   ')).toEqual([])
  })
})
