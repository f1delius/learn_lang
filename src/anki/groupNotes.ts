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

/** Note type metadata, however the schema stores it (JSON models in legacy,
 * `notetypes` + `fields` tables in v18). */
export interface NoteTypeInfo {
  name: string
  /** Field names ordered by their `ord`. */
  fieldNames: string[]
  /** True when the schema itself marks the note type as cloze. v18 keeps this in
   * a protobuf blob we don't decode, so it passes `false` and relies on the
   * `{{c1::…}}` markup check below. */
  isCloze: boolean
}

export interface RawNote {
  id: number
  guid: string
  mid: number
  tags: string
  flds: string
}
export interface RawCard {
  nid: number
  did: number
}

// Anki joins a note's fields with the ASCII unit-separator control character.
const FIELD_SEPARATOR = String.fromCharCode(0x1f)
const CLOZE_MARKUP = /\{\{c\d+::/

/**
 * Group raw `notes` / `cards` rows into `ParsedDeck`s, resolving note-type and
 * deck names through the caller's schema-specific lookups. Notes are grouped by
 * (deck, note type); a note whose cards span several decks appears once per deck.
 */
export function groupNotes(
  notes: RawNote[],
  cards: RawCard[],
  noteType: (mid: number) => NoteTypeInfo | undefined,
  deckName: (did: number) => string | undefined,
): ParsedDeck[] {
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
    const model = noteType(group.modelId)
    const name = deckName(group.deckId)
    if (!model || name === undefined) continue

    const isCloze =
      model.isCloze ||
      group.notes.some((n) => n.fields.some((f) => CLOZE_MARKUP.test(f)))

    result.push({
      deckName: name,
      noteTypeName: model.name,
      fieldNames: model.fieldNames,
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
