import { unzipSync } from 'fflate'

/**
 * Unzip the parts of an `.apkg` (a plain ZIP) needed to read its structure: the
 * collection database and the `media` manifest. The numbered media blobs are
 * left compressed — they can be tens of MB of audio — and the specific images
 * B2 wants are pulled out afterwards with {@link unzipMediaBlobs}.
 */
export function unzipApkg(bytes: Uint8Array): Record<string, Uint8Array> {
  return unzipSync(bytes, {
    filter: (file) =>
      file.name.startsWith('collection.') || file.name === 'media',
  })
}

/**
 * Second pass over the same archive, decompressing only the numbered entries
 * named in `names` (the media files B2 has decided it wants).
 */
export function unzipMediaBlobs(
  bytes: Uint8Array,
  names: Set<string>,
): Record<string, Uint8Array> {
  if (names.size === 0) return {}
  return unzipSync(bytes, { filter: (file) => names.has(file.name) })
}
