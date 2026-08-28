// @vitest-environment node
import initSqlJs from 'sql.js'
import { describe, expect, it } from 'vitest'
import { openSqlite } from './sqlite'
import { adaptV18 } from './v18Adapter'

const US = String.fromCharCode(0x1f)

/** Build a minimal modern Anki collection (schema-v18 shape) in memory. */
async function collection(input: {
  notetypes: [id: number, name: string][]
  fields: [ntid: number, ord: number, name: string][]
  decks: [id: number, name: string][]
  notes: [id: number, guid: string, mid: number, tags: string, flds: string][]
  cards: [nid: number, did: number][]
}) {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.run(
    'CREATE TABLE notetypes (id, name);' +
      'CREATE TABLE fields (ntid, ord, name);' +
      'CREATE TABLE decks (id, name);' +
      'CREATE TABLE notes (id, guid, mid, tags, flds);' +
      'CREATE TABLE cards (id, nid, did, ord)',
  )
  for (const r of input.notetypes) db.run('INSERT INTO notetypes VALUES (?, ?)', r)
  for (const r of input.fields) db.run('INSERT INTO fields VALUES (?, ?, ?)', r)
  for (const r of input.decks) db.run('INSERT INTO decks VALUES (?, ?)', r)
  for (const r of input.notes) db.run('INSERT INTO notes VALUES (?, ?, ?, ?, ?)', r)
  input.cards.forEach((c, i) => db.run('INSERT INTO cards VALUES (?, ?, ?, 0)', [i + 1, ...c]))
  const bytes = db.export()
  db.close()
  return openSqlite(bytes)
}

describe('adaptV18', () => {
  it('orders field names by ord and converts the deck-name separator', async () => {
    const db = await collection({
      notetypes: [[1, 'Basic']],
      fields: [
        [1, 1, 'Back'],
        [1, 0, 'Front'],
      ],
      decks: [[10, `Japanese${US}Vocab`]],
      notes: [[1, 'g1', 1, ' pet ', `ねこ${US}cat`]],
      cards: [[1, 10]],
    })

    const decks = adaptV18(db)
    db.close()

    expect(decks).toHaveLength(1)
    expect(decks[0]).toMatchObject({
      deckName: 'Japanese::Vocab',
      noteTypeName: 'Basic',
      fieldNames: ['Front', 'Back'],
      isCloze: false,
    })
    expect(decks[0].notes[0].tags).toEqual(['pet'])
  })

  it('flags a note type as cloze from its field markup', async () => {
    const db = await collection({
      notetypes: [[5, 'Cloze']],
      fields: [
        [5, 0, 'Text'],
        [5, 1, 'Extra'],
      ],
      decks: [[10, 'Vocab']],
      notes: [[1, 'g1', 5, '', `{{c1::Paris}} is the capital${US}`]],
      cards: [[1, 10]],
    })

    const decks = adaptV18(db)
    db.close()

    expect(decks[0].isCloze).toBe(true)
  })

  it('skips notes that have no cards', async () => {
    const db = await collection({
      notetypes: [[1, 'Basic']],
      fields: [
        [1, 0, 'Front'],
        [1, 1, 'Back'],
      ],
      decks: [[10, 'D']],
      notes: [
        [1, 'kept', 1, '', `a${US}b`],
        [2, 'orphan', 1, '', `c${US}d`],
      ],
      cards: [[1, 10]],
    })

    const decks = adaptV18(db)
    db.close()

    expect(decks[0].notes.map((n) => n.guid)).toEqual(['kept'])
  })
})
