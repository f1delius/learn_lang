// Ask the browser to keep our IndexedDB data from being evicted under storage
// pressure. Chrome decides heuristically (no prompt); Firefox prompts the user.

const REQUESTED_KEY = 'll-persist-requested'

export async function storagePersisted(): Promise<boolean | null> {
  if (!navigator.storage?.persisted) return null
  return navigator.storage.persisted()
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

/** Run once on startup: request persistence the first time only. */
export async function ensurePersistentStorageOnce(): Promise<void> {
  try {
    if (localStorage.getItem(REQUESTED_KEY)) return
    localStorage.setItem(REQUESTED_KEY, '1')
    await requestPersistentStorage()
  } catch {
    // storage API or localStorage unavailable — nothing to do
  }
}
