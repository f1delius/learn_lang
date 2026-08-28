import { decompress } from 'fzstd'
import type { ParsedDeck } from './groupNotes'
import { sha256Hex } from './hash'
import { adaptLegacy } from './legacyAdapter'
import { extractMedia, type MediaFile } from './media'
import { openSqlite, type SqliteDb } from './sqlite'
import { unzipApkg } from './unzip'
import { adaptV18 } from './v18Adapter'

export type { ParsedDeck, ParsedNote } from './groupNotes'
export type { MediaFile } from './media'

export interface ParseResult {
  /** SHA-256 of the file bytes — a deck's `sourceHash` for re-import detection. */
  sourceHash: string
  decks: ParsedDeck[]
  /** Image files referenced by cards, extracted from the archive (B2). Audio is
   * left in the archive for E2. */
  media: MediaFile[]
}

// Legacy schema-v11 collections, newest first. `.anki2` is often only a stub
// when a modern export also ships `.anki21`, so prefer `.anki21`.
const LEGACY_DB_NAMES = ['collection.anki21', 'collection.anki2'] as const
// Modern (schema v18): a zstd-compressed SQLite database.
const MODERN_DB_NAME = 'collection.anki21b'

/**
 * Parse an `.apkg` into structured decks/notes. No UI, no persistence. Handles
 * both the legacy (`collection.anki2` / `.anki21`) and modern
 * (`collection.anki21b`, zstd + schema v18) export formats.
 */
export async function parseApkg(
  bytes: Uint8Array,
  opts?: { wasmUrl?: string },
): Promise<ParseResult> {
  const files = unzipApkg(bytes)
  const sourceHash = await sha256Hex(bytes)

  const legacyName = LEGACY_DB_NAMES.find((name) => files[name])
  const modern = !legacyName && !!files[MODERN_DB_NAME]

  let dbBytes: Uint8Array
  let adapt: (db: SqliteDb) => ParsedDeck[]
  if (legacyName) {
    dbBytes = files[legacyName]
    adapt = adaptLegacy
  } else if (modern) {
    dbBytes = decompress(files[MODERN_DB_NAME])
    adapt = adaptV18
  } else {
    throw new Error('No Anki collection database found in this .apkg file.')
  }

  const db = await openSqlite(dbBytes, opts)
  let decks: ParsedDeck[]
  try {
    decks = adapt(db)
  } finally {
    db.close()
  }

  return { sourceHash, decks, media: extractMedia(bytes, files.media, modern) }
}
