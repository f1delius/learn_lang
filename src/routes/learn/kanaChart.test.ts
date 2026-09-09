import { describe, expect, it } from 'vitest'
import hiragana from '../../content/jp/hiragana.json'
import katakana from '../../content/jp/katakana.json'
import { buildKanaChart, type KanaRow } from './kanaChart'

describe('buildKanaChart', () => {
  it('places every bundled kana — no unresolved layout key', () => {
    // toCell throws on a missing row, so a clean build means the layout tables
    // and the committed decks still agree.
    expect(() => buildKanaChart(hiragana as KanaRow[])).not.toThrow()
    expect(() => buildKanaChart(katakana as KanaRow[])).not.toThrow()

    const cells = buildKanaChart(hiragana as KanaRow[]).flatMap((s) =>
      s.rows.flatMap((r) => r.cells.filter((c) => c !== null)),
    )
    expect(cells).toHaveLength(hiragana.length)
  })

  it('resolves the same grid position to each script’s glyph', () => {
    const hira = buildKanaChart(hiragana as KanaRow[])
    const kata = buildKanaChart(katakana as KanaRow[])

    expect(hira[0].rows[0].cells[0]).toEqual({ kana: 'あ', romaji: 'a' })
    expect(kata[0].rows[0].cells[0]).toEqual({ kana: 'ア', romaji: 'a' })
    // し → primary rōmaji is "shi", not "shi; si"
    expect(hira[0].rows[2].cells[1]).toEqual({ kana: 'し', romaji: 'shi' })
  })

  it('exposes the three chart sections with vowel headers', () => {
    const sections = buildKanaChart(hiragana as KanaRow[])
    expect(sections.map((s) => s.id)).toEqual(['gojuon', 'dakuten', 'yoon'])
    expect(sections[0].cols).toEqual(['a', 'i', 'u', 'e', 'o'])
    expect(sections[2].cols).toEqual(['a', 'u', 'o'])
  })
})
