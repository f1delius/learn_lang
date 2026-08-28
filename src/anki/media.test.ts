// @vitest-environment node
/// <reference types="node" />
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { decodeMediaEntries, extractMedia } from './media'

/** Hand-encode a `MediaEntries` protobuf (all names short, lengths < 128). */
function encodeEntries(names: string[]): Uint8Array {
  const out: number[] = []
  for (const name of names) {
    const nb = [...strToU8(name)]
    const entry = [0x0a, nb.length, ...nb] // MediaEntry { string name = 1 }
    out.push(0x0a, entry.length, ...entry) // MediaEntries { repeated entries = 1 }
  }
  return new Uint8Array(out)
}

// A 1×1 PNG — real magic bytes so we can tell it survived extraction intact.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
const MP3 = strToU8('ID3 not really audio')

describe('decodeMediaEntries', () => {
  it('reads each entry name in order', () => {
    expect(decodeMediaEntries(encodeEntries(['cat.png', 'meow.mp3', 'x.jpg']))).toEqual(
      ['cat.png', 'meow.mp3', 'x.jpg'],
    )
  })

  it('returns [] for an empty message', () => {
    expect(decodeMediaEntries(new Uint8Array())).toEqual([])
  })
})

describe('extractMedia', () => {
  it('pulls images out of a legacy (JSON manifest) archive, skipping audio', () => {
    const manifest = strToU8(JSON.stringify({ '0': 'cat.png', '1': 'meow.mp3' }))
    const zip = zipSync({ media: manifest, 0: PNG, 1: MP3 })

    const media = extractMedia(zip, manifest, false)

    expect(media).toHaveLength(1)
    expect(media[0].name).toBe('cat.png')
    expect([...media[0].data.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
  })

  it('reads a modern (protobuf manifest) archive', () => {
    const manifest = encodeEntries(['dog.jpg', 'bark.mp3'])
    const zip = zipSync({ media: manifest, 0: PNG, 1: MP3 })

    const media = extractMedia(zip, manifest, true)

    expect(media.map((m) => m.name)).toEqual(['dog.jpg'])
    expect([...media[0].data.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
  })

  it('returns [] when there is no manifest or no images', () => {
    expect(extractMedia(new Uint8Array(), undefined, false)).toEqual([])

    const manifest = strToU8(JSON.stringify({ '0': 'only.mp3' }))
    const zip = zipSync({ media: manifest, 0: MP3 })
    expect(extractMedia(zip, manifest, false)).toEqual([])
  })
})
