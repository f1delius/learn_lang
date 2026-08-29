// Vendor KanjiVG stroke-order SVGs for the bundled grade-1 kanji deck (D5).
//
// KanjiVG (© Ulrich Apel, https://kanjivg.tagaini.net) is CC BY-SA 3.0. Output
// lands in src/content/kanjivg/<codepoint>.svg — one cleaned SVG per kanji,
// small enough to bundle and precache for offline review — and is committed.
// Re-run to refresh; existing files are overwritten.
//
// Run: npm run kanjivg:fetch

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DECK = join(ROOT, 'src', 'content', 'jp', 'kanji-grade1.json')
const OUT_DIR = join(ROOT, 'src', 'content', 'kanjivg')

// Pinned KanjiVG release — bump deliberately.
const TAG = 'r20260714'
const BASE = `https://raw.githubusercontent.com/KanjiVG/kanjivg/${TAG}/kanji`

/** KanjiVG names files by 5-digit lowercase-hex code point (`一` → `04e00`). */
const hex = (char) => char.codePointAt(0).toString(16).padStart(5, '0')

/** Drop KanjiVG's XML preamble and private `kvg:` namespace, and swap the
 * hard-coded ink colour for `currentColor` so the diagram follows the page
 * theme and scales to its container. */
function clean(svg) {
  return (
    svg
      .slice(svg.indexOf('<svg')) // strip xml decl, licence comment, DOCTYPE
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\s+xmlns:kvg="[^"]*"/g, '')
      .replace(/\s+kvg:[\w-]+="[^"]*"/g, '')
      .replace(/\s+id="[^"]*"/g, '')
      .replace(/\s+on\w+="[^"]*"/g, '')
      .replace(/(<svg[^>]*?)\s+width="[^"]*"\s+height="[^"]*"/, '$1')
      .replace(/stroke:#000000/g, 'stroke:currentColor')
      .replace(/fill:#808080/g, 'fill:currentColor;opacity:.55')
      .replace(/>\s+</g, '><')
      .trim() + '\n'
  )
}

const rows = JSON.parse(await readFile(DECK, 'utf8'))
await mkdir(OUT_DIR, { recursive: true })

let ok = 0
const missing = []
for (const { prompt } of rows) {
  const name = hex(prompt)
  const res = await fetch(`${BASE}/${name}.svg`)
  if (!res.ok) {
    missing.push(`${prompt} (${name}): HTTP ${res.status}`)
    continue
  }
  await writeFile(join(OUT_DIR, `${name}.svg`), clean(await res.text()))
  ok += 1
}

console.log(`wrote ${ok} stroke-order SVGs to src/content/kanjivg/`)
if (missing.length) {
  console.warn(`missing ${missing.length}:\n  ${missing.join('\n  ')}`)
  process.exitCode = 1
}
