// Stage the Tanaka Corpus example-sentence file for F2 (example sentences).
//
// `examples.utf.gz` is ~10 MB and can't live in the JS bundle or the Workbox
// precache — the plan calls for a lazy download on first use, mirroring the D2
// dictionary. It's fetched same-origin from public/examples/ (gitignored),
// staged here at build time.
//
// Run: npm run examples:fetch   (also run by the deploy workflow before the build)

import { createWriteStream } from 'node:fs'
import { mkdir, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'

// Pinned — bump together with EXAMPLES_RELEASE in src/examples/sources.ts.
// Tanaka Corpus (Jim Breen / WWWJDIC), CC BY 2.0 FR. examples.utf.gz as of
// 2026-09-05.
const URL = 'https://www.edrdg.org/pub/Nihongo/examples.utf.gz'

const OUT_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'public',
  'examples',
)
const DEST = join(OUT_DIR, 'examples.utf.gz')

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

await mkdir(OUT_DIR, { recursive: true })

if (await exists(DEST)) {
  console.log('✓ examples.utf.gz already present — skipping')
} else {
  console.log(`↓ ${URL}`)
  const res = await fetch(URL, { redirect: 'follow' })
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download examples.utf.gz: HTTP ${res.status}`)
  }
  await pipeline(Readable.fromWeb(res.body), createWriteStream(DEST))
  const { size } = await stat(DEST)
  console.log(`✓ examples.utf.gz (${(size / 1e6).toFixed(1)} MB)`)
}

console.log('Example sentences ready in public/examples/')
