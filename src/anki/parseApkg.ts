import { UnsupportedFormatError } from './errors'
import { sha256Hex } from './hash'
import { adaptLegacy, type ParsedDeck } from './legacyAdapter'
import { openSqlite } from './sqlite'
import { unzipApkg } from './unzip'

export type { ParsedDeck, ParsedNote } from './legacyAdapter'

export interface ParseResult {
  /** SHA-256 of the file bytes — a deck's `sourceHash` for re-import detection. */
  sourceHash: string
  decks: ParsedDeck[]
}

// Legacy schema-v11 collections, newest first. `.anki2` is often only a stub
// when a modern export also ships `.anki21`, so prefer `.anki21`.
const LEGACY_DB_NAMES = ['collection.anki21', 'collection.anki2'] as const
const MODERN_DB_NAME = 'collection.anki21b'

/**
 * Parse a legacy `.apkg` into structured decks/notes. No UI, no persistence.
 * Throws {@link UnsupportedFormatError} for modern (`collection.anki21b`) files.
 */
export async function parseApkg(
  bytes: Uint8Array,
  opts?: { wasmUrl?: string },
): Promise<ParseResult> {
  const files = unzipApkg(bytes)
  const sourceHash = await sha256Hex(bytes)

  const legacyName = LEGACY_DB_NAMES.find((name) => files[name])
  if (!legacyName) {
    if (files[MODERN_DB_NAME]) {
      throw new UnsupportedFormatError(
        'This deck uses the modern Anki export format. Re-export it from Anki ' +
          'with “Support older Anki versions” checked — modern-format import ' +
          'lands in a later update.',
      )
    }
    throw new Error('No Anki collection database found in this .apkg file.')
  }

  const db = await openSqlite(files[legacyName], opts)
  try {
    return { sourceHash, decks: adaptLegacy(db) }
  } finally {
    db.close()
  }
}
