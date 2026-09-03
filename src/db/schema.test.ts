import { describe, expect, it } from 'vitest'
import { db } from './index'
import { DEFAULT_SETTINGS, SCHEMA_VERSION } from './schema'

describe('database schema', () => {
  it('declares every store from the data model', async () => {
    await db.open()
    const names = db.tables.map((t) => t.name).sort()
    expect(names).toEqual(
      [
        'card',
        'deck',
        'mediaBlob',
        'meta',
        'note',
        'reviewLog',
        'scheduler',
        'settings',
        'syncState',
      ].sort(),
    )
  })

  it('seeds meta with a generated deviceId on first open', async () => {
    const meta = await db.meta.get('singleton')
    expect(meta?.deviceId).toEqual(expect.any(String))
    expect(meta?.deviceId?.length).toBeGreaterThan(0)
    expect(meta?.schemaVersion).toBe(SCHEMA_VERSION)
  })

  it('seeds the settings singleton with defaults', async () => {
    const settings = await db.settings.get('singleton')
    expect(settings).toEqual({ id: 'singleton', ...DEFAULT_SETTINGS })
  })
})
