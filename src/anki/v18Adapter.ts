import {
  groupNotes,
  type NoteTypeInfo,
  type ParsedDeck,
  type RawCard,
  type RawNote,
} from './groupNotes'
import type { SqliteDb } from './sqlite'

interface NoteTypeRow {
  id: number
  name: string
}
interface FieldRow {
  ntid: number
  ord: number
  name: string
}
interface DeckRow {
  id: number
  name: string
}

// Anki stores nested deck names with the unit separator in place of "::".
const DECK_SEPARATOR = String.fromCharCode(0x1f)

/**
 * Read a modern (`collection.anki21b`, schema v18) Anki collection into
 * `ParsedDeck`s. Note-type and deck names come from their own tables
 * (`notetypes`, `fields`, `decks`) rather than the JSON blobs in `col`, which
 * modern collections leave empty. Template formats live in protobuf `config`
 * blobs we don't decode — field mapping doesn't need them, and cloze note types
 * are caught by the `{{c1::…}}` markup check in {@link groupNotes}.
 */
export function adaptV18(db: SqliteDb): ParsedDeck[] {
  const noteTypeRows = db.query<NoteTypeRow>('SELECT id, name FROM notetypes')
  const fieldRows = db.query<FieldRow>('SELECT ntid, ord, name FROM fields')
  const deckRows = db.query<DeckRow>('SELECT id, name FROM decks')
  const notes = db.query<RawNote>('SELECT id, guid, mid, tags, flds FROM notes')
  const cards = db.query<RawCard>('SELECT nid, did FROM cards')

  const fieldsByNoteType = new Map<number, FieldRow[]>()
  for (const row of fieldRows) {
    let list = fieldsByNoteType.get(row.ntid)
    if (!list) {
      list = []
      fieldsByNoteType.set(row.ntid, list)
    }
    list.push(row)
  }

  const noteTypes = new Map<number, NoteTypeInfo>(
    noteTypeRows.map((nt) => [
      nt.id,
      {
        name: nt.name,
        fieldNames: [...(fieldsByNoteType.get(nt.id) ?? [])]
          .sort((a, b) => a.ord - b.ord)
          .map((f) => f.name),
        isCloze: false,
      },
    ]),
  )
  const deckNames = new Map<number, string>(
    deckRows.map((d) => [d.id, d.name.split(DECK_SEPARATOR).join('::')]),
  )

  return groupNotes(
    notes,
    cards,
    (mid) => noteTypes.get(mid),
    (did) => deckNames.get(did),
  )
}
