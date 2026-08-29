import { strFromU8, unzipSync } from 'fflate'
import { dictDb } from './db'
import {
  ingestJmdict,
  ingestKanjidic,
  type RawJMdict,
  type RawKanjidic,
} from './ingest'
import { DICT_ASSETS, dictAssetUrl } from './sources'
import type { DictLoadProgress } from './types'

type Fetcher = typeof fetch

export interface LoadDeps {
  fetcher?: Fetcher
  urls?: { jmdict: string; kanjidic: string }
}

/** Fetch a `.json.zip` asset, unzip its single entry, and parse the JSON. */
async function fetchZipJson(
  url: string,
  fetcher: Fetcher,
  onBytes: (ratio: number | null) => void,
): Promise<unknown> {
  const res = await fetcher(url)
  if (!res.ok) {
    throw new Error(
      `Dictionary download failed (HTTP ${res.status}). Run \`npm run dict:fetch\`, or try again when you're online.`,
    )
  }

  const total = Number(res.headers.get('content-length')) || 0
  let bytes: Uint8Array
  if (res.body && total > 0) {
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let received = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      received += value.length
      onBytes(received / total)
    }
    bytes = new Uint8Array(received)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.length
    }
  } else {
    bytes = new Uint8Array(await res.arrayBuffer())
    onBytes(null)
  }

  const files = unzipSync(bytes)
  const name = Object.keys(files)[0]
  if (!name) throw new Error('Dictionary archive was empty.')
  return JSON.parse(strFromU8(files[name]))
}

/**
 * Download JMdict + KANJIDIC2, fold them into the dictionary DB, and record
 * {@link DictMeta}. Heavy (a ~115 MB JSON parse) — the app runs it in a worker
 * via {@link import('./index').loadDictionaryInWorker}; kept injectable here so
 * it's testable with a fake fetcher.
 */
export async function loadDictionary(
  onProgress: (p: DictLoadProgress) => void,
  deps: LoadDeps = {},
): Promise<void> {
  const fetcher = deps.fetcher ?? fetch
  const urls = deps.urls ?? {
    jmdict: dictAssetUrl(DICT_ASSETS.jmdict),
    kanjidic: dictAssetUrl(DICT_ASSETS.kanjidic),
  }

  onProgress({ phase: 'download-jmdict', ratio: 0 })
  const jm = (await fetchZipJson(urls.jmdict, fetcher, (ratio) =>
    onProgress({ phase: 'download-jmdict', ratio }),
  )) as RawJMdict
  onProgress({ phase: 'parse-jmdict', ratio: null })
  const wordCount = await ingestJmdict(jm, (ratio) =>
    onProgress({ phase: 'store-words', ratio }),
  )

  onProgress({ phase: 'download-kanjidic', ratio: 0 })
  const kd = (await fetchZipJson(urls.kanjidic, fetcher, (ratio) =>
    onProgress({ phase: 'download-kanjidic', ratio }),
  )) as RawKanjidic
  const kanjiCount = await ingestKanjidic(kd, (ratio) =>
    onProgress({ phase: 'store-kanji', ratio }),
  )

  await dictDb.dictMeta.put({
    id: 'singleton',
    jmdictVersion: jm.version,
    jmdictDate: jm.dictDate,
    kanjidicVersion: kd.version,
    wordCount,
    kanjiCount,
    loadedAt: Date.now(),
    posTags: jm.tags ?? {},
  })
  onProgress({ phase: 'done', ratio: 1 })
}

export async function clearDictionary(): Promise<void> {
  await dictDb.transaction(
    'rw',
    [dictDb.words, dictDb.kanji, dictDb.dictMeta],
    async () => {
      await Promise.all([
        dictDb.words.clear(),
        dictDb.kanji.clear(),
        dictDb.dictMeta.clear(),
      ])
    },
  )
}
