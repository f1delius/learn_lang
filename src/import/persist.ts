import { nanoid } from 'nanoid'
import type { ParsedDeck } from '../anki'
import {
  db,
  type Card,
  type DeckMapping,
  type Direction,
  type Note,
} from '../db'
import { joinFields, plainText } from './mapping'

// Anki's own default. The Settings screen (A6) makes this per-deck editable.
const DEFAULT_NEW_PER_DAY = 20

export interface DeckPersistResult {
  deckId: string
  deckName: string
  /** false when the deck already existed (re-import) or produced no cards. */
  created: boolean
  noteCount: number
  cardCount: number
  /** cards dropped because their prompt or answer was empty. */
  skippedCards: number
}

/**
 * Placeholder for A4's `deriveAcceptedAnswers` (its `src/matching/` module does
 * not exist yet). A6 backfills real derivation on import.
 */
function stubAcceptedAnswers(answerRaw: string): string[] {
  const text = plainText(answerRaw).toLowerCase()
  return text ? [text] : []
}

function directionsFor(mapping: DeckMapping): Direction[] {
  return mapping.reverse ? ['fwd', 'rev'] : ['fwd']
}

function cardText(fields: string[], mapping: DeckMapping, direction: Direction) {
  const promptIdx =
    direction === 'fwd' ? mapping.promptFields : mapping.answerFields
  const answerIdx =
    direction === 'fwd' ? mapping.answerFields : mapping.promptFields
  return {
    promptText: joinFields(fields, promptIdx),
    answerRaw: joinFields(fields, answerIdx),
  }
}

/**
 * Write one {@link ParsedDeck} to IndexedDB. A deck is identified by its
 * `sourceHash` + name + note type: re-importing the same file updates note and
 * card *content* in place, keeping card `id`s (and therefore all `reviewLog` /
 * `scheduler` rows) and the mapping the user originally chose.
 */
export async function persistParsedDeck(
  sourceHash: string,
  parsed: ParsedDeck,
  mapping: DeckMapping,
): Promise<DeckPersistResult> {
  return db.transaction('rw', [db.meta, db.deck, db.note, db.card], async () => {
    const now = Date.now()
    const deviceId = (await db.meta.get('singleton'))?.deviceId ?? 'unknown'

    const existing = (
      await db.deck.where('sourceHash').equals(sourceHash).toArray()
    ).find(
      (d) => d.name === parsed.deckName && d.noteTypeName === parsed.noteTypeName,
    )

    const deckId = existing?.id ?? nanoid()
    const effectiveMapping = existing?.mapping ?? mapping
    const directions = directionsFor(effectiveMapping)

    const priorNotes = existing
      ? await db.note.where('deckId').equals(deckId).toArray()
      : []
    const noteIdByGuid = new Map(priorNotes.map((n) => [n.ankiGuid, n.id]))

    const priorCards = existing
      ? await db.card.where('deckId').equals(deckId).toArray()
      : []
    const cardIdByKey = new Map(
      priorCards.map((c) => [`${c.noteId}:${c.direction}`, c.id]),
    )

    const noteRows: Note[] = []
    const cardRows: Card[] = []
    let skippedCards = 0

    for (const pn of parsed.notes) {
      const noteId = noteIdByGuid.get(pn.guid) ?? nanoid()
      noteRows.push({
        id: noteId,
        deckId,
        ankiGuid: pn.guid,
        fields: pn.fields,
        tags: pn.tags,
      })

      for (const direction of directions) {
        const { promptText, answerRaw } = cardText(
          pn.fields,
          effectiveMapping,
          direction,
        )
        if (!promptText || !answerRaw) {
          skippedCards++
          continue
        }
        const cardId = cardIdByKey.get(`${noteId}:${direction}`) ?? nanoid()
        cardRows.push({
          id: cardId,
          noteId,
          deckId,
          direction,
          promptText,
          answerRaw,
          acceptedAnswers: stubAcceptedAnswers(answerRaw),
        })
      }
    }

    if (!existing && cardRows.length === 0) {
      return {
        deckId,
        deckName: parsed.deckName,
        created: false,
        noteCount: 0,
        cardCount: 0,
        skippedCards,
      }
    }

    if (existing) {
      await db.deck.update(deckId, {
        name: parsed.deckName,
        noteTypeName: parsed.noteTypeName,
        fieldNames: parsed.fieldNames,
        updatedAt: now,
      })
    } else {
      await db.deck.add({
        id: deckId,
        name: parsed.deckName,
        sourceHash,
        noteTypeName: parsed.noteTypeName,
        fieldNames: parsed.fieldNames,
        mapping,
        newPerDay: DEFAULT_NEW_PER_DAY,
        createdAt: now,
        updatedAt: now,
        deviceId,
      })
    }
    await db.note.bulkPut(noteRows)
    await db.card.bulkPut(cardRows)

    return {
      deckId,
      deckName: parsed.deckName,
      created: !existing,
      noteCount: noteRows.length,
      cardCount: cardRows.length,
      skippedCards,
    }
  })
}
