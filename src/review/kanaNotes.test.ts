import { describe, expect, it } from 'vitest'
import { kanaNote } from './kanaNotes'

describe('kanaNote', () => {
  it('returns null for non-kana or multi-character input', () => {
    expect(kanaNote('猫')).toBeNull()
    expect(kanaNote('yo')).toBeNull()
    expect(kanaNote('')).toBeNull()
    expect(kanaNote('ねこ')).toBeNull()
  })

  it('describes a base hiragana with position and an example word', () => {
    expect(kanaNote('よ')).toEqual({
      kana: 'よ',
      script: 'Hiragana',
      romaji: 'yo',
      position: 'Y-row · O-column',
      example: { word: 'よる', meaning: 'night' },
      note: undefined,
    })
  })

  it('describes a base katakana with a loanword example', () => {
    expect(kanaNote('カ')).toMatchObject({
      script: 'Katakana',
      romaji: 'ka',
      position: 'K-row · A-column',
      example: { word: 'カメラ', meaning: 'camera' },
    })
  })

  it('marks the vowels and syllabic n', () => {
    expect(kanaNote('あ')?.position).toBe('Vowel · A')
    expect(kanaNote('ん')?.position).toBe('Syllabic n')
    expect(kanaNote('ん')?.note).toMatch(/Never begins a word/)
  })

  it('derives dakuten and handakuten from the plain kana', () => {
    expect(kanaNote('が')).toMatchObject({
      position: 'K-row · A-column · voiced',
      note: 'が = か + dakuten ゛',
    })
    expect(kanaNote('ぱ')).toMatchObject({
      position: 'H-row · A-column · semi-voiced',
      note: 'ぱ = は + handakuten ゜',
    })
    expect(kanaNote('ボ')).toMatchObject({
      script: 'Katakana',
      note: 'ボ = ホ + dakuten ゛',
    })
  })

  it('describes a yōon as a contraction', () => {
    expect(kanaNote('きゃ')).toMatchObject({
      romaji: 'kya',
      position: 'Contracted (yōon)',
      note: 'き + small ゃ',
    })
    expect(kanaNote('ショ')).toMatchObject({
      script: 'Katakana',
      romaji: 'sho',
      note: 'シ + small ョ',
    })
  })

  it('flags を as a particle with no example', () => {
    const note = kanaNote('を')
    expect(note?.example).toBeUndefined()
    expect(note?.note).toMatch(/particle/)
  })
})
