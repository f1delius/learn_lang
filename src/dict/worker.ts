import * as Comlink from 'comlink'
import { loadDictionary } from './load'
import type { DictLoadProgress } from './types'

// Runs the ~115 MB JSON parse + IndexedDB writes off the main thread. The worker
// opens its own connection to `learn_lang_dict`; Dexie's cross-context live
// queries pick up the changes on the page.
const api = {
  load(onProgress: (p: DictLoadProgress) => void): Promise<void> {
    return loadDictionary((p) => void onProgress(p))
  },
}

export type DictWorkerApi = typeof api

Comlink.expose(api)
