import { useCallback, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { examplesDb } from './db'
import { clearExamples, loadExamplesInWorker } from './index'
import type { ExampleLoadProgress, ExampleMeta } from './index'

type LoadStatus =
  | { status: 'idle' }
  | { status: 'loading'; progress: ExampleLoadProgress }
  | { status: 'error'; error: string }

interface Snapshot {
  load: LoadStatus
  /** bumped when a worker load finishes, so the live query re-reads even if
   * Dexie's cross-context change notification misses the worker's writes. */
  nonce: number
}

// Module-level so an in-flight load survives navigating away from the page.
let snap: Snapshot = { load: { status: 'idle' }, nonce: 0 }
const listeners = new Set<() => void>()

function update(patch: Partial<Snapshot>): void {
  snap = { ...snap, ...patch }
  for (const l of listeners) l()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export async function startExamplesLoad(): Promise<void> {
  if (snap.load.status === 'loading') return
  update({ load: { status: 'loading', progress: { phase: 'download', ratio: 0 } } })
  try {
    await loadExamplesInWorker((progress) =>
      update({ load: { status: 'loading', progress } }),
    )
    update({ load: { status: 'idle' }, nonce: snap.nonce + 1 })
  } catch (e) {
    update({
      load: {
        status: 'error',
        error: e instanceof Error ? e.message : 'Example sentences load failed.',
      },
    })
  }
}

export interface UseExamples {
  meta: ExampleMeta | undefined
  /** true once the sentences are downloaded and indexed. */
  ready: boolean
  loading: boolean
  progress: ExampleLoadProgress | null
  error: string | null
  load: () => void
  remove: () => Promise<void>
}

export function useExamples(): UseExamples {
  const { load, nonce } = useSyncExternalStore(subscribe, () => snap)
  const meta = useLiveQuery(() => examplesDb.exampleMeta.get('singleton'), [nonce])
  const remove = useCallback(() => clearExamples(), [])

  return {
    meta,
    ready: meta != null,
    loading: load.status === 'loading',
    progress: load.status === 'loading' ? load.progress : null,
    error: load.status === 'error' ? load.error : null,
    load: () => void startExamplesLoad(),
    remove,
  }
}
