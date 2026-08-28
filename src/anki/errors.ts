/**
 * Thrown when an `.apkg` uses the modern `collection.anki21b` format (zstd +
 * schema v18). Legacy parsing is Phase A2; modern support is Phase B1.
 */
export class UnsupportedFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnsupportedFormatError'
  }
}
