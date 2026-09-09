import * as Comlink from 'comlink'
import { loadExamples, type ExampleLoadProgress } from './load'

// Runs the ~33 MB text parse + IndexedDB writes off the main thread. The worker
// opens its own connection to `learn_lang_examples`; Dexie's cross-context live
// queries pick up the changes on the page.
const api = {
  load(onProgress: (p: ExampleLoadProgress) => void): Promise<void> {
    return loadExamples((p) => void onProgress(p))
  },
}

export type ExamplesWorkerApi = typeof api

Comlink.expose(api)
