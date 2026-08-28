import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ensurePersistentStorageOnce,
  requestPersistentStorage,
  storagePersisted,
} from './storage'

function stubStorage(value: Partial<StorageManager> | undefined) {
  Object.defineProperty(navigator, 'storage', {
    value,
    configurable: true,
  })
}

afterEach(() => {
  stubStorage(undefined)
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('storagePersisted', () => {
  it('returns null when the API is missing', async () => {
    stubStorage({})
    expect(await storagePersisted()).toBeNull()
  })

  it('reflects the browser state', async () => {
    stubStorage({ persisted: () => Promise.resolve(true) })
    expect(await storagePersisted()).toBe(true)
  })
})

describe('requestPersistentStorage', () => {
  it('does not re-request when already persisted', async () => {
    const persist = vi.fn(() => Promise.resolve(true))
    stubStorage({ persisted: () => Promise.resolve(true), persist })
    expect(await requestPersistentStorage()).toBe(true)
    expect(persist).not.toHaveBeenCalled()
  })

  it('requests when not yet persisted', async () => {
    const persist = vi.fn(() => Promise.resolve(false))
    stubStorage({ persisted: () => Promise.resolve(false), persist })
    expect(await requestPersistentStorage()).toBe(false)
    expect(persist).toHaveBeenCalledOnce()
  })
})

describe('ensurePersistentStorageOnce', () => {
  it('requests once and not again on later runs', async () => {
    const persist = vi.fn(() => Promise.resolve(true))
    stubStorage({ persisted: () => Promise.resolve(false), persist })
    await ensurePersistentStorageOnce()
    await ensurePersistentStorageOnce()
    expect(persist).toHaveBeenCalledOnce()
  })
})
