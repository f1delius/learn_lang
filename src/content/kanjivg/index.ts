// Vendored KanjiVG stroke-order diagrams for the bundled grade-1 kanji (D5).
// The SVGs are cleaned and committed by scripts/fetch-kanjivg.mjs; they're
// loaded lazily so only the glyphs actually shown on a card are fetched.

/** `char` → its Unicode code point as KanjiVG's 5-digit lowercase-hex file name. */
function fileName(char: string): string | undefined {
  const cp = char.codePointAt(0)
  return cp === undefined ? undefined : cp.toString(16).padStart(5, '0')
}

const loaders = import.meta.glob<string>('./*.svg', {
  query: '?raw',
  import: 'default',
})

/** Loader by code-point file name (`04e00`), derived from the glob keys. */
const byName = new Map<string, () => Promise<string>>(
  Object.entries(loaders).map(([path, load]) => [
    path.slice(path.lastIndexOf('/') + 1, -'.svg'.length),
    load,
  ]),
)

/** Whether a vendored stroke-order diagram exists for `char`. */
export function hasStrokeOrder(char: string): boolean {
  const name = fileName(char)
  return name !== undefined && byName.has(name)
}

/** The cleaned stroke-order SVG for `char`, or null when none is vendored. */
export function loadStrokeOrder(char: string): Promise<string> | null {
  const name = fileName(char)
  const load = name === undefined ? undefined : byName.get(name)
  return load ? load() : null
}
