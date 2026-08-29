// Stage the Japanese dictionary source files for D2 (dictionary lookup).
//
// JMdict / KANJIDIC2 are ~13 MB compressed and can't live in the JS bundle or
// the Workbox precache. The plan calls for a lazy download on first use. GitHub
// release assets send no CORS headers, so the browser can't fetch them directly
// — instead we stage the two zips into public/dict/ (gitignored) at build time
// and the app fetches them same-origin the first time someone opens a lookup.
//
// Run: npm run dict:fetch   (also run by the deploy workflow before the build)

import { createWriteStream } from 'node:fs'
import { mkdir, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'

// Pinned — bump together with JMDICT_VERSION in src/dict/sources.ts.
const RELEASE = '3.6.2+20260824122934'
const BASE = `https://github.com/scriptin/jmdict-simplified/releases/download/${encodeURIComponent(RELEASE)}`

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'dict')

const FILES = [
  { remote: `jmdict-eng-${RELEASE}.json.zip`, local: 'jmdict-eng.json.zip' },
  { remote: `kanjidic2-en-${RELEASE}.json.zip`, local: 'kanjidic2-en.json.zip' },
]

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

async function download({ remote, local }) {
  const dest = join(OUT_DIR, local)
  if (await exists(dest)) {
    console.log(`✓ ${local} already present — skipping`)
    return
  }
  const url = `${BASE}/${encodeURIComponent(remote)}`
  console.log(`↓ ${url}`)
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download ${remote}: HTTP ${res.status}`)
  }
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest))
  const { size } = await stat(dest)
  console.log(`✓ ${local} (${(size / 1e6).toFixed(1)} MB)`)
}

await mkdir(OUT_DIR, { recursive: true })
for (const file of FILES) await download(file)
console.log('Dictionary sources ready in public/dict/')
