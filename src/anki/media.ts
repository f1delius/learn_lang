import { decompress } from 'fzstd'
import { unzipMediaBlobs } from './unzip'

/** One image file pulled out of an `.apkg`, ready to be stored as a blob. */
export interface MediaFile {
  /** Filename as referenced in card HTML, e.g. `cat.png`. */
  name: string
  data: Uint8Array
}

// Images we render inline. Audio (`[sound:…]`) and everything else stay in the
// archive — E2 handles them.
const IMAGE_EXT = /\.(a?png|jpe?g|gif|webp|svg|avif|bmp|ico|tiff?)$/i
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd]

/** Modern exports zstd-compress each media file (and the manifest); legacy ones
 * don't. Detect by magic bytes rather than trusting the format flag. */
function maybeUnzstd(bytes: Uint8Array): Uint8Array {
  const isZstd = ZSTD_MAGIC.every((b, i) => bytes[i] === b)
  return isZstd ? decompress(bytes) : bytes
}

/**
 * Decode the `name` of each entry in a modern `media` manifest, in order. Entry
 * index `i` corresponds to the zip file named `i`. The manifest is the protobuf
 * `MediaEntries { repeated MediaEntry entries = 1 }` with
 * `MediaEntry { string name = 1; … }`; only `name` is needed, so this reads the
 * wire format directly instead of pulling in a protobuf runtime.
 */
export function decodeMediaEntries(buf: Uint8Array): string[] {
  const names: string[] = []
  let p = 0

  const varint = (): number => {
    let result = 0
    let shift = 0
    for (;;) {
      const b = buf[p++]
      result += (b & 0x7f) * 2 ** shift
      if ((b & 0x80) === 0) return result
      shift += 7
    }
  }
  const skip = (wire: number): void => {
    if (wire === 0) varint()
    else if (wire === 1) p += 8
    else if (wire === 2) p += varint()
    else if (wire === 5) p += 4
  }

  while (p < buf.length) {
    const tag = varint()
    if (tag === 0x0a) {
      // entries[i] — a length-delimited MediaEntry submessage
      const end = p + varint()
      let name = ''
      while (p < end) {
        const inner = varint()
        if (inner === 0x0a) {
          const len = varint()
          name = new TextDecoder().decode(buf.subarray(p, p + len))
          p += len
        } else {
          skip(inner & 7)
        }
      }
      names.push(name)
    } else {
      skip(tag & 7)
    }
  }
  return names
}

function manifestNames(manifest: Uint8Array, modern: boolean): Map<string, string> {
  const byIndex = new Map<string, string>()
  if (modern) {
    decodeMediaEntries(maybeUnzstd(manifest)).forEach((name, i) => {
      byIndex.set(String(i), name)
    })
  } else {
    const json = JSON.parse(new TextDecoder().decode(manifest)) as Record<
      string,
      string
    >
    for (const [index, name] of Object.entries(json)) byIndex.set(index, name)
  }
  return byIndex
}

/**
 * Pull the image files out of an `.apkg`. Returns `[]` when the archive has no
 * `media` manifest or references no images.
 */
export function extractMedia(
  zipBytes: Uint8Array,
  manifest: Uint8Array | undefined,
  modern: boolean,
): MediaFile[] {
  if (!manifest) return []

  const wanted = new Map<string, string>() // zip entry name -> filename
  for (const [index, name] of manifestNames(manifest, modern)) {
    if (IMAGE_EXT.test(name)) wanted.set(index, name)
  }
  if (wanted.size === 0) return []

  const blobs = unzipMediaBlobs(zipBytes, new Set(wanted.keys()))
  const out: MediaFile[] = []
  for (const [index, name] of wanted) {
    const raw = blobs[index]
    if (!raw) continue
    out.push({ name, data: modern ? maybeUnzstd(raw) : raw })
  }
  return out
}
