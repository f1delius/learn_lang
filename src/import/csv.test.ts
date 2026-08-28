import { describe, expect, it } from 'vitest'
import { buildDelimitedDeck, parseDelimited } from './csv'

describe('parseDelimited', () => {
  it('splits plain comma rows', () => {
    expect(parseDelimited('a,b,c\n1,2,3', ',')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ])
  })

  it('splits tab rows', () => {
    expect(parseDelimited('a\tb\n1\t2', '\t')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('handles CRLF and a lone trailing newline', () => {
    expect(parseDelimited('a,b\r\n1,2\r\n', ',')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('keeps a quoted delimiter, newline, and escaped quote inside a cell', () => {
    expect(
      parseDelimited('name,note\n"Smith, J.","line 1\nline 2"\n"a ""quote""",x', ','),
    ).toEqual([
      ['name', 'note'],
      ['Smith, J.', 'line 1\nline 2'],
      ['a "quote"', 'x'],
    ])
  })

  it('preserves empty trailing cells', () => {
    expect(parseDelimited('a,b,\n1,,3', ',')).toEqual([
      ['a', 'b', ''],
      ['1', '', '3'],
    ])
  })

  it('returns no rows for empty input', () => {
    expect(parseDelimited('', ',')).toEqual([])
  })
})

describe('buildDelimitedDeck', () => {
  it('uses the header row as field names and one note per data row', () => {
    const deck = buildDelimitedDeck('spanish.csv', 'Front,Back\ncat,gato\ndog,perro\n')

    expect(deck).toMatchObject({
      deckName: 'spanish',
      noteTypeName: 'CSV',
      fieldNames: ['Front', 'Back'],
      isCloze: false,
    })
    expect(deck.notes).toEqual([
      { guid: 'row-0', fields: ['cat', 'gato'], tags: [] },
      { guid: 'row-1', fields: ['dog', 'perro'], tags: [] },
    ])
  })

  it('reads tabs for a .tsv file', () => {
    const deck = buildDelimitedDeck('vocab.tsv', 'Term\tGloss\n犬\tdog\n')
    expect(deck.fieldNames).toEqual(['Term', 'Gloss'])
    expect(deck.notes[0].fields).toEqual(['犬', 'dog'])
  })

  it('strips a UTF-8 BOM and trims header names', () => {
    const deck = buildDelimitedDeck('d.csv', '\uFEFF Front , Back \nq,a\n')
    expect(deck.fieldNames).toEqual(['Front', 'Back'])
  })

  it('pads short rows and ignores a trailing empty header column', () => {
    const deck = buildDelimitedDeck('d.csv', 'Front,Back,\nq\n')
    expect(deck.fieldNames).toEqual(['Front', 'Back'])
    expect(deck.notes[0].fields).toEqual(['q', ''])
  })

  it('drops fully blank lines', () => {
    const deck = buildDelimitedDeck('d.csv', 'Front,Back\n\ncat,gato\n\n')
    expect(deck.notes).toHaveLength(1)
  })

  it('falls back to a default deck name', () => {
    expect(buildDelimitedDeck('.csv', 'a,b\n1,2').deckName).toBe('Imported deck')
  })

  it('throws when the file is empty', () => {
    expect(() => buildDelimitedDeck('d.csv', '')).toThrow(/empty/i)
  })

  it('throws when there is only a header row', () => {
    expect(() => buildDelimitedDeck('d.csv', 'Front,Back\n')).toThrow(/no cards/i)
  })

  it('throws when there is only one column', () => {
    expect(() => buildDelimitedDeck('d.csv', 'Word\ncat\n')).toThrow(
      /at least two columns/i,
    )
  })
})
