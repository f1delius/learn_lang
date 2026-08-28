// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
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

  it('throws a plain error when no collection database is present', async () => {
    const apkg = zipSync({ media: strToU8('{}') })

    await expect(parseApkg(apkg)).rejects.toThrow(/no anki collection database/i)
  })
})

describe('parseApkg — modern .anki21b', () => {
  it('decompresses zstd and reads the v18 schema into the same shape as legacy', async () => {
    const { decks } = await parseApkg(fixture('synthetic-modern.apkg'))

    expect(decks.map((d) => d.deckName)).toEqual([
      'Cloze Deck B1',
      'Test Deck B1',
      'Test Deck B1::Sub',
    ])

    const basic = decks.find((d) => d.deckName === 'Test Deck B1')!
    expect(basic).toMatchObject({
      noteTypeName: 'Basic B1',
      fieldNames: ['Front', 'Back'], // stored out of order; sorted by `ord`
      isCloze: false,
    })
    const byGuid = notesByGuid(basic.notes)
    expect(byGuid['mod-note-1'].fields).toEqual(['cat', 'gato'])
    expect(byGuid['mod-note-1'].tags).toEqual(['animal', 'pet'])
    expect(byGuid['mod-note-2'].fields).toEqual(['dog', 'perro'])
  })

  it('converts the 0x1f deck-name separator to "::" for nested decks', async () => {
    const { decks } = await parseApkg(fixture('synthetic-modern.apkg'))
    const sub = decks.find((d) => d.deckName === 'Test Deck B1::Sub')!

    expect(sub.notes.map((n) => n.guid)).toEqual(['mod-note-3'])
    expect(sub.notes[0].fields).toEqual(['good morning', 'buenos días'])
  })

  it('flags cloze note types via their {{c1::…}} markup', async () => {
    const { decks } = await parseApkg(fixture('synthetic-modern.apkg'))
    const cloze = decks.find((d) => d.deckName === 'Cloze Deck B1')!

    expect(cloze.noteTypeName).toBe('Cloze B1')
    expect(cloze.isCloze).toBe(true)
  })

  it('decompresses the protobuf media manifest and extracts images only', async () => {
    const { media } = await parseApkg(fixture('synthetic-modern.apkg'))

    expect(media.map((m) => m.name)).toEqual(['dot.png']) // sound.mp3 left behind
    expect([...media[0].data.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
  })
})

describe('parseApkg — media', () => {
  it('returns [] for a legacy fixture with no media', async () => {
    const { media } = await parseApkg(fixture('synthetic.apkg'))
    expect(media).toEqual([])
  })
})
