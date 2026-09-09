import type { ParsedDeck } from '../anki'
import { db, type DeckMapping } from '../db'
import { persistParsedDeck, type DeckPersistResult } from '../import/persist'
import hiragana from './jp/hiragana.json'
import katakana from './jp/katakana.json'
import radicals from './jp/radicals.json'
import kanjiGrade1 from './jp/kanji-grade1.json'

/** One card in a bundled deck: `answer` may hold `;`-separated alternatives and,
 * for kanji, a trailing `(readings)` fragment (see matching/deriveAcceptedAnswers). */
export interface BundledRow {
  prompt: string
  answer: string
  tags?: string[]
}

export interface BundledDeck {
  /** Stable — forms the synthetic `sourceHash` and the note `guid`s, so re-adding
   * updates the same deck in place. Never change it for an existing deck. */
  id: string
  name: string
  description: string
  noteTypeName: string
  rows: BundledRow[]
}

const FIELD_NAMES = ['Prompt', 'Answer']
const MAPPING: DeckMapping = {
  promptFields: [0],
  answerFields: [1],
  reverse: false,
}

export const BUNDLED_DECKS: BundledDeck[] = [
  {
    id: 'jp-hiragana',
    name: 'Japanese: Hiragana',
    description:
      'The 46 gojūon plus dakuten, handakuten and yōon — read each kana, type its rōmaji.',
    noteTypeName: 'Kana',
    rows: hiragana as BundledRow[],
  },
  {
    id: 'jp-katakana',
    name: 'Japanese: Katakana',
    description: 'Every katakana with its rōmaji — the same coverage as the hiragana deck.',
    noteTypeName: 'Kana',
    rows: katakana as BundledRow[],
  },
  {
    id: 'jp-radicals',
    name: 'Japanese: Kangxi radicals',
    description:
      'The 214 classical radicals kanji are built from — glyph to English name.',
    noteTypeName: 'Radical',
    rows: radicals as BundledRow[],
  },
  {
    id: 'jp-kanji-grade1',
    name: 'Japanese: Kanji (Grade 1)',
    description:
      'The 80 first-grade kyōiku kanji — glyph to meaning, with readings shown on reveal.',
    noteTypeName: 'Kanji',
    rows: kanjiGrade1 as BundledRow[],
  },
]

/** The `sourceHash` a bundled deck persists under — no real file, so it's synthetic. */
export const bundledSourceHash = (id: string): string => `bundled:${id}`

/** Shape a bundled deck like a parsed `.apkg` deck for the shared import path. */
export function toParsedDeck(deck: BundledDeck): ParsedDeck {
  return {
    deckName: deck.name,
    noteTypeName: deck.noteTypeName,
    fieldNames: FIELD_NAMES,
    isCloze: false,
    notes: deck.rows.map((row, i) => ({
      guid: `${deck.id}-${i}`,
      fields: [row.prompt, row.answer],
      tags: row.tags ?? [],
    })),
  }
}

/**
 * Add a bundled deck to the collection through the same `persistParsedDeck` path
 * `.apkg` / CSV imports use. Idempotent: the fixed `sourceHash` + stable `guid`s
 * mean a second call updates card content in place and keeps every card `id`
 * (and so all `reviewLog` / `scheduler` rows).
 */
// Kana decks are answered in rōmaji, where "su" and "so" are one edit apart —
// fuzzy matching would wave those through. Default them to strict, but only
// while the user hasn't made a choice (`strictMatch` still unset), so turning
// it off in Settings survives a re-add.
const STRICT_BY_DEFAULT = new Set(['jp-hiragana', 'jp-katakana'])

export async function addBundledDeck(
  deck: BundledDeck,
): Promise<DeckPersistResult> {
  const result = await persistParsedDeck(
    bundledSourceHash(deck.id),
    toParsedDeck(deck),
    MAPPING,
  )
  if (STRICT_BY_DEFAULT.has(deck.id)) {
    const row = await db.deck.get(result.deckId)
    if (row && row.strictMatch === undefined) {
      await db.deck.update(result.deckId, { strictMatch: true })
    }
  }
  return result
}

/** `sourceHash`es of the bundled decks already in the collection. */
export async function installedBundledHashes(): Promise<Set<string>> {
  const hashes = BUNDLED_DECKS.map((d) => bundledSourceHash(d.id))
  const rows = await db.deck.where('sourceHash').anyOf(hashes).toArray()
  return new Set(rows.map((r) => r.sourceHash))
}
