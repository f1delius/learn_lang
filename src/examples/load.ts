import { gunzipSync, strFromU8 } from 'fflate'
import { examplesDb } from './db'
import { parseExamples } from './parse'
import { EXAMPLES_ASSET, EXAMPLES_RELEASE, exampleAssetUrl } from './sources'

type Fetcher = typeof fetch

export interface ExampleLoadDeps {
  fetcher?: Fetcher
  url?: string
}

export type ExampleLoadPhase = 'download' | 'parse' | 'store' | 'done'

export interface ExampleLoadProgress {
  phase: ExampleLoadPhase
  /** 0–1 within the current phase when known, else null (indeterminate). */
  ratio: number | null
}

const STORE_CHUNK = 4000

/** Read the whole response body, reporting a download ratio when the length is known. */
async function readBytes(
  res: Response,
  onRatio: (ratio: number | null) => void,
): Promise<Uint8Array> {
  const total = Number(res.headers.get('content-length')) || 0
  if (!res.body || total === 0) {
    onRatio(null)
    return new Uint8Array(await res.arrayBuffer())
  }
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.length
    onRatio(received / total)
  }
  const bytes = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

/**
 * Download the Tanaka Corpus, parse it, and fill the example-sentence DB.
 * Heavy (a ~33 MB text parse) — the app runs it in a worker via
 * {@link import('./index').loadExamplesInWorker}; kept injectable here so it's
 * testable with a fake fetcher.
 */
export async function loadExamples(
  onProgress: (p: ExampleLoadProgress) => void,
  deps: ExampleLoadDeps = {},
): Promise<void> {
  const fetcher = deps.fetcher ?? fetch
  const url = deps.url ?? exampleAssetUrl(EXAMPLES_ASSET)

  onProgress({ phase: 'download', ratio: 0 })
  const res = await fetcher(url)
  if (!res.ok) {
    throw new Error(
      `Example sentences download failed (HTTP ${res.status}). Run \`npm run examples:fetch\`, or try again when you're online.`,
    )
  }
  let bytes = await readBytes(res, (ratio) =>
    onProgress({ phase: 'download', ratio }),
  )
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes)

  onProgress({ phase: 'parse', ratio: null })
  const map = parseExamples(strFromU8(bytes))
  const rows = [...map].map(([headword, sentences]) => ({ headword, sentences }))

  onProgress({ phase: 'store', ratio: 0 })
  await examplesDb.examples.clear()
  for (let i = 0; i < rows.length; i += STORE_CHUNK) {
    await examplesDb.examples.bulkPut(rows.slice(i, i + STORE_CHUNK))
    onProgress({ phase: 'store', ratio: Math.min(1, (i + STORE_CHUNK) / rows.length) })
  }

  await examplesDb.exampleMeta.put({
    id: 'singleton',
    version: EXAMPLES_RELEASE,
    loadedAt: Date.now(),
    headwordCount: rows.length,
  })
  onProgress({ phase: 'done', ratio: 1 })
}

export async function clearExamples(): Promise<void> {
  await examplesDb.transaction(
    'rw',
    [examplesDb.examples, examplesDb.exampleMeta],
    async () => {
      await Promise.all([
        examplesDb.examples.clear(),
        examplesDb.exampleMeta.clear(),
      ])
    },
  )
}
