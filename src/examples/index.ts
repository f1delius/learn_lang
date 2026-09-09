import * as Comlink from 'comlink'
import type { ExampleLoadProgress } from './load'
import type { ExamplesWorkerApi } from './worker'

export { examplesDb } from './db'
export type { ExampleMeta, ExampleRow, ExampleSentence } from './db'
export { clearExamples } from './load'
export type { ExampleLoadProgress } from './load'
export { lookupExample } from './lookup'

/** Download and ingest the example sentences in a one-shot worker. */
export async function loadExamplesInWorker(
  onProgress: (p: ExampleLoadProgress) => void,
): Promise<void> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  })
  const api = Comlink.wrap<ExamplesWorkerApi>(worker)
  try {
    await api.load(Comlink.proxy(onProgress))
  } finally {
    worker.terminate()
  }
}
