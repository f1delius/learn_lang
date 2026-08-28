import { unzipSync } from 'fflate'

/**
 * Unzip an `.apkg` (a plain ZIP). Only the collection database and the media
 * manifest are needed for parsing; the numbered media blobs are skipped to
 * avoid decompressing tens of MB of audio. Phase B2 widens this filter.
 */
export function unzipApkg(bytes: Uint8Array): Record<string, Uint8Array> {
  return unzipSync(bytes, {
    filter: (file) =>
      file.name.startsWith('collection.') || file.name === 'media',
  })
}
