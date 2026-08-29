import { describe, expect, it } from 'vitest'
import { applyFurigana } from './furigana'

describe('applyFurigana', () => {
  it('converts a bare reading token to <ruby>', () => {
    expect(applyFurigana('私[わたし]')).toBe('<ruby>私<rt>わたし</rt></ruby>')
  })

  it('keeps okurigana that trails the bracket', () => {
    expect(applyFurigana('食[た]べる')).toBe(
      '<ruby>食<rt>た</rt></ruby>べる',
    )
  })

  it('converts furigana nested in formatting and keeps the rest of the text', () => {
    expect(applyFurigana('<b>私[わたし]</b>はアンです。')).toBe(
      '<b><ruby>私<rt>わたし</rt></ruby></b>はアンです。',
    )
  })

  it('eats one leading space between reading tokens', () => {
    expect(applyFurigana('今日[きょう] 私[わたし]')).toBe(
      '<ruby>今日<rt>きょう</rt></ruby><ruby>私<rt>わたし</rt></ruby>',
    )
  })

  it('leaves non-kana brackets alone', () => {
    expect(applyFurigana('apple[1]')).toBe('apple[1]')
    expect(applyFurigana('see figure[2] below')).toBe('see figure[2] below')
  })

  it('does not touch brackets inside tag attributes', () => {
    expect(applyFurigana('<img src="a[1].png" alt="pic">')).toBe(
      '<img src="a[1].png" alt="pic">',
    )
  })

  it('passes plain text through untouched', () => {
    expect(applyFurigana('a <b>bold</b> word')).toBe('a <b>bold</b> word')
  })
})
