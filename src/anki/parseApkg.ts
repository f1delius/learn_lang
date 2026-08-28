import { decompress } from 'fzstd'
import type { ParsedDeck } from './groupNotes'
import { sha256Hex } from './hash'
import { adaptLegacy } from './legacyAdapter'
import { openSqlite, type SqliteDb } from './sqlite'
import { unzipApkg } from './unzip'
import { adaptV18 } from './v18Adapter'

export type { ParsedDeck, ParsedNote } from './groupNotes'

export interface ParseResult {
  /** SHA-256 of the file bytes — a deck's `sourceHash` for re-import detection. */
  sourceHash: string
  decks: ParsedDeck[]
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

  let db: SqliteDb
  let adapt: (db: SqliteDb) => ParsedDeck[]
  if (legacyName) {
    db = await openSqlite(files[legacyName], opts)
    adapt = adaptLegacy
  } else if (files[MODERN_DB_NAME]) {
    db = await openSqlite(decompress(files[MODERN_DB_NAME]), opts)
    adapt = adaptV18
  } else {
    throw new Error('No Anki collection database found in this .apkg file.')
  }

  try {
    return { sourceHash, decks: adapt(db) }
  } finally {
    db.close()
  }
}
