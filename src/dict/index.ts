import * as Comlink from 'comlink'
import type { DictLoadProgress } from './types'
import type { DictWorkerApi } from './worker'

export { dictDb } from './db'
export { clearDictionary } from './load'
export { lookup, lookupKanji, lookupWords } from './lookup'
export type {
  DictKanji,
  DictLoadProgress,
  DictLookupResult,
  DictMeta,
  DictSense,
  DictWord,
} from './types'

/** Download and ingest the dictionary in a one-shot worker. */
export async function loadDictionaryInWorker(
  onProgress: (p: DictLoadProgress) => void,
): Promise<void> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  })
  const api = Comlink.wrap<DictWorkerApi>(worker)
  try {
    await api.load(Comlink.proxy(onProgress))
  } finally {
    worker.terminate()
  }
}
