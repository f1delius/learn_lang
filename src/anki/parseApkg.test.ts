// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { UnsupportedFormatError } from './errors'
import { parseApkg } from './parseApkg'

function fixture(name: string): Uint8Array {
  const path = fileURLToPath(new URL(`../test/fixtures/${name}`, import.meta.url))
  return new Uint8Array(readFileSync(path))
}

function notesByGuid<T extends { guid: string }>(notes: T[]): Record<string, T> {
  return Object.fromEntries(notes.map((n) => [n.guid, n]))
}

describe('parseApkg — legacy .apkg', () => {
  it('parses the synthetic fixture into its known deck', async () => {
    const { decks } = await parseApkg(fixture('synthetic.apkg'))

    expect(decks).toHaveLength(1)
    expect(decks[0]).toMatchObject({
      deckName: 'Test Deck A2',
      noteTypeName: 'Basic A2',
      fieldNames: ['Front', 'Back'],
      isCloze: false,
    })
    expect(decks[0].notes).toHaveLength(3)
  })

  it('splits fields on the 0x1f separator and preserves Unicode', async () => {
    const { decks } = await parseApkg(fixture('synthetic.apkg'))
    const byGuid = notesByGuid(decks[0].notes)

    expect(byGuid['fixt-note-1'].fields).toEqual(['cat', 'gato'])
    expect(byGuid['fixt-note-2'].fields).toEqual(['dog', 'perro'])
    expect(byGuid['fixt-note-3'].fields).toEqual(['good morning', 'buenos días'])
  })

  it('parses tags, trimming Anki’s surrounding spaces', async () => {
    const { decks } = await parseApkg(fixture('synthetic.apkg'))
    const byGuid = notesByGuid(decks[0].notes)

    expect(byGuid['fixt-note-1'].tags).toEqual(['animal', 'pet'])
    expect(byGuid['fixt-note-2'].tags).toEqual([])
  })

  it('derives a stable sha-256 sourceHash from the file bytes', async () => {
    const first = await parseApkg(fixture('synthetic.apkg'))
    const second = await parseApkg(fixture('synthetic.apkg'))

    expect(first.sourceHash).toMatch(/^[0-9a-f]{64}$/)
    expect(first.sourceHash).toBe(second.sourceHash)
  })

  it('throws UnsupportedFormatError for a modern-only .anki21b package', async () => {
    const apkg = zipSync({
      'collection.anki21b': strToU8('zstd blob would go here'),
      media: strToU8('{}'),
    })

    await expect(parseApkg(apkg)).rejects.toBeInstanceOf(UnsupportedFormatError)
  })

  it('throws a plain error when no collection database is present', async () => {
    const apkg = zipSync({ media: strToU8('{}') })

    await expect(parseApkg(apkg)).rejects.toThrow(/no anki collection database/i)
  })
})
