import type { SqliteDb } from './sqlite'

/** One imported note, ready for the field-mapping step (Phase A3). */
export interface ParsedNote {
  guid: string
  fields: string[]
  tags: string[]
}

/** All notes of one note type within one deck. A file that mixes decks or note
 * types yields several of these. */
export interface ParsedDeck {
  deckName: string
  noteTypeName: string
  fieldNames: string[]
  /** Cloze note types are flagged here and skipped by the importer in the MVP. */
  isCloze: boolean
  notes: ParsedNote[]
}

interface AnkiField {
  name: string
  ord: number
}
interface AnkiTemplate {
  qfmt: string
}
interface AnkiModel {
  name: string
  /** 0 = standard, 1 = cloze. */
  type: number
  flds: AnkiField[]
  tmpls: AnkiTemplate[]
}
interface AnkiDeckInfo {
  name: string
}

interface ColRow {
  models: string
  decks: string
}
interface NoteRow {
  id: number
  guid: string
  mid: number
  tags: string
  flds: string
}
interface CardRow {
  nid: number
  did: number
}

// Anki joins a note's fields with the ASCII unit-separator control character.
const FIELD_SEPARATOR = String.fromCharCode(0x1f)

/**
 * Read a legacy (`collection.anki2` / `collection.anki21`, schema v11) Anki
 * collection into `ParsedDeck`s. Notes are grouped by (deck, note type); a note
 * whose cards live in several decks appears once per deck.
 */
export function adaptLegacy(db: SqliteDb): ParsedDeck[] {
  const [col] = db.query<ColRow>('SELECT models, decks FROM col')
  if (!col) throw new Error('Anki collection has no `col` row.')

  const models = JSON.parse(col.models) as Record<string, AnkiModel>
  const deckInfo = JSON.parse(col.decks) as Record<string, AnkiDeckInfo>
  const notes = db.query<NoteRow>('SELECT id, guid, mid, tags, flds FROM notes')
  const cards = db.query<CardRow>('SELECT nid, did FROM cards')

  const deckIdsByNote = new Map<number, Set<number>>()
  for (const card of cards) {
    let set = deckIdsByNote.get(card.nid)
    if (!set) {
      set = new Set()
      deckIdsByNote.set(card.nid, set)
    }
    set.add(card.did)
  }

  interface Group {
    deckId: number
    modelId: number
    notes: ParsedNote[]
  }
  const groups = new Map<string, Group>()
  for (const note of notes) {
    const deckIds = deckIdsByNote.get(note.id)
    if (!deckIds) continue // note with no cards — nothing to study

    const parsed: ParsedNote = {
      guid: note.guid,
      fields: note.flds.split(FIELD_SEPARATOR),
      tags: note.tags.trim().split(/\s+/).filter(Boolean),
    }
    for (const deckId of deckIds) {
      const key = [deckId, note.mid].join(':')
      let group = groups.get(key)
      if (!group) {
        group = { deckId, modelId: note.mid, notes: [] }
        groups.set(key, group)
      }
      group.notes.push(parsed)
    }
  }

  const result: ParsedDeck[] = []
  for (const group of groups.values()) {
    const model = models[String(group.modelId)]
    const deck = deckInfo[String(group.deckId)]
    if (!model || !deck) continue

    const fieldNames = [...model.flds]
      .sort((a, b) => a.ord - b.ord)
      .map((field) => field.name)
    const isCloze =
      model.type === 1 || model.tmpls.some((t) => t.qfmt.includes('{{cloze:'))

    result.push({
      deckName: deck.name,
      noteTypeName: model.name,
      fieldNames,
      isCloze,
      notes: group.notes,
    })
  }

  result.sort(
    (a, b) =>
      a.deckName.localeCompare(b.deckName) ||
      a.noteTypeName.localeCompare(b.noteTypeName),
  )
  return result
}
