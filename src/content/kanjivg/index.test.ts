import { describe, expect, it } from 'vitest'
import { hasStrokeOrder, loadStrokeOrder } from './index'

describe('kanjivg vendored diagrams', () => {
  it('reports a diagram for every bundled grade-1 kanji', async () => {
    const rows: { prompt: string }[] = (
      await import('../jp/kanji-grade1.json')
    ).default
    expect(rows).toHaveLength(80)
    for (const { prompt } of rows) {
      expect(hasStrokeOrder(prompt)).toBe(true)
    }
  })

  it('has no diagram for an un-vendored character', () => {
    expect(hasStrokeOrder('鬱')).toBe(false)
    expect(hasStrokeOrder('a')).toBe(false)
    expect(hasStrokeOrder('')).toBe(false)
  })

  it('loads a cleaned, theme-following SVG', async () => {
    const svg = await loadStrokeOrder('五')
    expect(svg).toContain('<svg')
    expect(svg).toContain('<path')
    expect(svg).toContain('viewBox="0 0 109 109"')
    // cleaned: no private namespace, no hard-coded ink colour
    expect(svg).not.toContain('kvg:')
    expect(svg).not.toContain('#000000')
    expect(svg).toContain('stroke:currentColor')
    // numbered diagram — KanjiVG's stroke numbers survive the clean
    expect(svg).toMatch(/<text[^>]*>1<\/text>/)
  })

  it('returns null for an un-vendored character', () => {
    expect(loadStrokeOrder('鬱')).toBeNull()
  })
})
