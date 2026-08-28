import * as Comlink from 'comlink'
import type { ParseResult } from './parseApkg'
import type { ApkgWorkerApi } from './worker'

export { UnsupportedFormatError } from './errors'
export { parseApkg } from './parseApkg'
export type { ParseResult, ParsedDeck, ParsedNote } from './parseApkg'

/**
 * Parse an `.apkg` off the main thread. Spins up a one-shot module worker,
 * hands it the file bytes (transferred, not copied), and tears it down.
 */
export async function parseApkgInWorker(file: Blob): Promise<ParseResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  })
  const api = Comlink.wrap<ApkgWorkerApi>(worker)
  try {
    return await api.parse(Comlink.transfer(bytes, [bytes.buffer]))
  } finally {
    worker.terminate()
  }
}
