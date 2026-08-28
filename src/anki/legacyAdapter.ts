import {
  groupNotes,
  type NoteTypeInfo,
  type ParsedDeck,
  type RawCard,
  type RawNote,
} from './groupNotes'
import type { SqliteDb } from './sqlite'

export type { ParsedDeck, ParsedNote } from './groupNotes'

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

/**
 * Read a legacy (`collection.anki2` / `collection.anki21`, schema v11) Anki
 * collection into `ParsedDeck`s.
 */
export function adaptLegacy(db: SqliteDb): ParsedDeck[] {
  const [col] = db.query<ColRow>('SELECT models, decks FROM col')
  if (!col) throw new Error('Anki collection has no `col` row.')

  const models = JSON.parse(col.models) as Record<string, AnkiModel>
  const deckInfo = JSON.parse(col.decks) as Record<string, AnkiDeckInfo>
  const notes = db.query<RawNote>('SELECT id, guid, mid, tags, flds FROM notes')
  const cards = db.query<RawCard>('SELECT nid, did FROM cards')

  const noteType = (mid: number): NoteTypeInfo | undefined => {
    const model = models[String(mid)]
    if (!model) return undefined
    return {
      name: model.name,
      fieldNames: [...model.flds]
        .sort((a, b) => a.ord - b.ord)
        .map((field) => field.name),
      isCloze:
        model.type === 1 || model.tmpls.some((t) => t.qfmt.includes('{{cloze:')),
    }
  }
  const deckName = (did: number): string | undefined => deckInfo[String(did)]?.name

  return groupNotes(notes, cards, noteType, deckName)
}
