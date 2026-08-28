import type { ParsedDeck, ParseResult } from '../anki'
import { sha256Hex } from '../anki/hash'

/**
 * Parse delimited text into rows of string cells. Follows the usual CSV rules:
 * a cell wrapped in double quotes may contain the delimiter, line breaks, or
 * quotes, and a literal quote inside such a cell is written `""`. `\r\n`, `\r`
 * and `\n` all end a row. Fully blank lines are left for the caller to drop.
 */
export function parseDelimited(text: string, delimiter: ',' | '\t'): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let started = false

  const endCell = () => {
    row.push(cell)
    cell = ''
    started = true
  }
  const endRow = () => {
    endCell()
    rows.push(row)
    row = []
    started = false
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch !== '"') {
        cell += ch
      } else if (text[i + 1] === '"') {
        cell += '"'
        i++
      } else {
        quoted = false
      }
      continue
    }
    if (ch === '"') quoted = true
    else if (ch === delimiter) endCell()
    else if (ch === '\n') endRow()
    else if (ch === '\r') {
      endRow()
      if (text[i + 1] === '\n') i++
    } else cell += ch
  }
  if (started || cell !== '' || quoted) endRow()
  return rows
}

const EXT_RE = /\.(csv|tsv)$/i

function deckNameFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').replace(EXT_RE, '').trim()
  return base || 'Imported deck'
}

/**
 * Turn a CSV/TSV file's text into a {@link ParsedDeck} for the shared
 * field-mapping + persistence flow. The first row names the fields; every later
 * row is one note. A `.tsv` name selects tab as the delimiter, otherwise comma.
 */
export function buildDelimitedDeck(fileName: string, text: string): ParsedDeck {
  const delimiter = /\.tsv$/i.test(fileName) ? '\t' : ','
  const rows = parseDelimited(text.replace(/^\uFEFF/, ''), delimiter).filter(
    (cells) => cells.some((c) => c.trim() !== ''),
  )
  if (rows.length === 0) throw new Error('This file is empty.')

  const fieldNames = rows[0].map((name) => name.trim())
  while (fieldNames.length > 0 && fieldNames[fieldNames.length - 1] === '') {
    fieldNames.pop()
  }
  if (fieldNames.length < 2 || fieldNames.some((n) => n === '')) {
    throw new Error(
      'The first row must name at least two columns (for example: Front,Back).',
    )
  }

  const dataRows = rows.slice(1)
  if (dataRows.length === 0) {
    throw new Error('This file has a header row but no cards below it.')
  }

  return {
    deckName: deckNameFromFileName(fileName),
    noteTypeName: 'CSV',
    fieldNames,
    isCloze: false,
    notes: dataRows.map((cells, i) => ({
      guid: `row-${i}`,
      fields: fieldNames.map((_, col) => cells[col] ?? ''),
      tags: [],
    })),
  }
}

/**
 * Read a CSV/TSV file into the same {@link ParseResult} shape the `.apkg`
 * worker produces, so the import UI can treat both the same way. Parsing is
 * cheap, so unlike `.apkg` it runs on the main thread.
 */
export async function parseDelimitedFile(file: File): Promise<ParseResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const sourceHash = await sha256Hex(bytes)
  const text = new TextDecoder().decode(bytes)
  return { sourceHash, media: [], decks: [buildDelimitedDeck(file.name, text)] }
}
