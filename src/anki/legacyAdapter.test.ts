// @vitest-environment node
import initSqlJs from 'sql.js'
import { describe, expect, it } from 'vitest'
import { adaptLegacy } from './legacyAdapter'
import { openSqlite } from './sqlite'

type ModelSpec = {
  name: string
  type: 0 | 1
  flds: { name: string; ord: number }[]
  qfmt?: string
}
type Row = [id: number, guid: string, mid: number, tags: string, flds: string]

/** Build a minimal legacy Anki collection (schema-v11 shape) in memory. */
async function collection(input: {
  models: Record<string, ModelSpec>
  decks: Record<string, string>
  notes: Row[]
  cards: [id: number, nid: number, did: number][]
}) {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.run(
    'CREATE TABLE col (models TEXT, decks TEXT);' +
      'CREATE TABLE notes (id, guid, mid, tags, flds);' +
      'CREATE TABLE cards (id, nid, did, ord)',
  )
  const models = Object.fromEntries(
    Object.entries(input.models).map(([id, m]) => [
      id,
      { name: m.name, type: m.type, flds: m.flds, tmpls: [{ qfmt: m.qfmt ?? '{{Front}}' }] },
    ]),
  )
  const decks = Object.fromEntries(
    Object.entries(input.decks).map(([id, name]) => [id, { name }]),
  )
  db.run('INSERT INTO col VALUES (?, ?)', [JSON.stringify(models), JSON.stringify(decks)])
  for (const n of input.notes) db.run('INSERT INTO notes VALUES (?, ?, ?, ?, ?)', n)
  for (const c of input.cards) db.run('INSERT INTO cards VALUES (?, ?, ?, 0)', c)
  const bytes = db.export()
  db.close()
  return openSqlite(bytes)
}

const basic: ModelSpec = {
  name: 'Basic',
  type: 0,
  flds: [
    { name: 'Front', ord: 0 },
    { name: 'Back', ord: 1 },
  ],
}

describe('adaptLegacy', () => {
  it('flags cloze note types', async () => {
    const db = await collection({
      models: {
        '5': {
          name: 'Cloze',
          type: 1,
          flds: [
            { name: 'Text', ord: 0 },
            { name: 'Extra', ord: 1 },
          ],
          qfmt: '{{cloze:Text}}',
        },
      },
      decks: { '10': 'Vocab' },
      notes: [[1, 'g1', 5, ' jp ', 'ねこ\x1fcat']],
      cards: [[1, 1, 10]],
    })

    const decks = adaptLegacy(db)
    db.close()

    expect(decks).toHaveLength(1)
    expect(decks[0].isCloze).toBe(true)
    expect(decks[0].notes[0].tags).toEqual(['jp'])
  })

  it('returns one result per deck when a file spans decks', async () => {
    const db = await collection({
      models: { '1': basic },
      decks: { '10': 'Deck A', '20': 'Deck B' },
      notes: [
        [1, 'a', 1, '', 'a-front\x1fa-back'],
        [2, 'b', 1, '', 'b-front\x1fb-back'],
      ],
      cards: [
        [1, 1, 10],
        [2, 2, 20],
      ],
    })

    const decks = adaptLegacy(db)
    db.close()

    expect(decks.map((d) => d.deckName)).toEqual(['Deck A', 'Deck B'])
    expect(decks[0].notes).toHaveLength(1)
    expect(decks[0].fieldNames).toEqual(['Front', 'Back'])
  })

  it('orders fields by their ord, not JSON order', async () => {
    const db = await collection({
      models: {
        '1': {
          name: 'Reversed',
          type: 0,
          flds: [
            { name: 'Second', ord: 1 },
            { name: 'First', ord: 0 },
          ],
        },
      },
      decks: { '10': 'D' },
      notes: [[1, 'a', 1, '', 'x\x1fy']],
      cards: [[1, 1, 10]],
    })

    const decks = adaptLegacy(db)
    db.close()

    expect(decks[0].fieldNames).toEqual(['First', 'Second'])
  })

  it('skips notes that have no cards', async () => {
    const db = await collection({
      models: { '1': basic },
      decks: { '10': 'D' },
      notes: [
        [1, 'kept', 1, '', 'a\x1fb'],
        [2, 'orphan', 1, '', 'c\x1fd'],
      ],
      cards: [[1, 1, 10]],
    })

    const decks = adaptLegacy(db)
    db.close()

    expect(decks[0].notes.map((n) => n.guid)).toEqual(['kept'])
  })
})
