import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { syncManager, type SyncSnapshot } from './manager'
import type { Channel } from './session'

export interface UseSync extends SyncSnapshot {
  pairAsHost: () => Promise<string>
  pairAsGuest: (raw: string) => Promise<void>
  syncNow: () => Promise<void>
  unpair: () => Promise<void>
  runManualSession: (channel: Channel) => Promise<void>
}

/** Live view of the shared {@link syncManager} plus its actions. Mounting this
 * also kicks `init()` — joining the paired room if one exists. */
export function useSync(): UseSync {
  const snapshot = useSyncExternalStore(
    syncManager.subscribe,
    syncManager.getSnapshot,
  )

  useEffect(() => {
    void syncManager.init()
  }, [])

  return {
    ...snapshot,
    pairAsHost: useCallback(() => syncManager.pairAsHost(), []),
    pairAsGuest: useCallback((raw: string) => syncManager.pairAsGuest(raw), []),
    syncNow: useCallback(() => syncManager.syncNow(), []),
    unpair: useCallback(() => syncManager.unpair(), []),
    runManualSession: useCallback(
      (channel: Channel) => syncManager.runManualSession(channel),
      [],
    ),
  }
}
