import { useCallback, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { dictDb } from './db'
import { clearDictionary, loadDictionaryInWorker } from './index'
import type { DictLoadProgress, DictMeta } from './types'

type LoadStatus =
  | { status: 'idle' }
  | { status: 'loading'; progress: DictLoadProgress }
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

export async function startDictLoad(): Promise<void> {
  if (snap.load.status === 'loading') return
  update({ load: { status: 'loading', progress: { phase: 'download-jmdict', ratio: 0 } } })
  try {
    await loadDictionaryInWorker((progress) =>
      update({ load: { status: 'loading', progress } }),
    )
    update({ load: { status: 'idle' }, nonce: snap.nonce + 1 })
  } catch (e) {
    update({
      load: {
        status: 'error',
        error: e instanceof Error ? e.message : 'Dictionary load failed.',
      },
    })
  }
}

export interface UseDict {
  meta: DictMeta | undefined
  /** true once the dictionary is downloaded and indexed. */
  ready: boolean
  loading: boolean
  progress: DictLoadProgress | null
  error: string | null
  load: () => void
  remove: () => Promise<void>
}

export function useDict(): UseDict {
  const { load, nonce } = useSyncExternalStore(subscribe, () => snap)
  const meta = useLiveQuery(() => dictDb.dictMeta.get('singleton'), [nonce])
  const remove = useCallback(() => clearDictionary(), [])

  return {
    meta,
    ready: meta != null,
    loading: load.status === 'loading',
    progress: load.status === 'loading' ? load.progress : null,
    error: load.status === 'error' ? load.error : null,
    load: () => void startDictLoad(),
    remove,
  }
}
