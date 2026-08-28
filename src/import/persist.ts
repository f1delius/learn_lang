import { nanoid } from 'nanoid'
import type { MediaFile, ParsedDeck } from '../anki'
import {
  db,
  type Card,
  type DeckMapping,
  type Direction,
  type MediaBlob,
  type Note,
} from '../db'
import { deriveAcceptedAnswers } from '../matching'
import { joinFields } from './mapping'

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

function directionsFor(mapping: DeckMapping): Direction[] {
  return mapping.reverse ? ['fwd', 'rev'] : ['fwd']
}

const IMG_SRC = /<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi

const MIME: Record<string, string> = {
  png: 'image/png', apng: 'image/apng', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif',
  bmp: 'image/bmp', ico: 'image/x-icon', tif: 'image/tiff', tiff: 'image/tiff',
}

function mimeFor(name: string): string {
  return MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'
}

/** `data:<mime>;base64,…` for an image, encoded once at import time. */
function toDataUri(name: string, data: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < data.length; i += 0x8000) {
    bin += String.fromCharCode(...data.subarray(i, i + 0x8000))
  }
  return `data:${mimeFor(name)};base64,${btoa(bin)}`
}

/** Filenames referenced by `<img src>` across every card, URL-decoded. */
function referencedImages(cards: Card[]): Set<string> {
  const names = new Set<string>()
  for (const card of cards) {
    for (const html of [card.promptText, card.answerRaw]) {
      IMG_SRC.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = IMG_SRC.exec(html))) {
        const src = m[1].trim()
        try {
          names.add(decodeURIComponent(src))
        } catch {
          names.add(src)
        }
      }
    }
  }
  return names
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
  media: MediaFile[] = [],
): Promise<DeckPersistResult> {
  const tables = [db.meta, db.deck, db.note, db.card, db.mediaBlob]
  return db.transaction('rw', tables, async () => {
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
          acceptedAnswers: deriveAcceptedAnswers(answerRaw),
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
        answerMode: 'type',
        createdAt: now,
        updatedAt: now,
        deviceId,
      })
    }
    await db.note.bulkPut(noteRows)
    await db.card.bulkPut(cardRows)

    // Store (only) the images these cards reference, replacing any from a prior
    // import of this deck. CardHtml swaps them into the HTML at review time.
    const referenced = referencedImages(cardRows)
    await db.mediaBlob.where('deckId').equals(deckId).delete()
    const mediaRows: MediaBlob[] = media
      .filter((m) => referenced.has(m.name))
      .map((m) => ({
        deckId,
        filename: m.name,
        dataUri: toDataUri(m.name, m.data),
      }))
    if (mediaRows.length > 0) await db.mediaBlob.bulkPut(mediaRows)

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
