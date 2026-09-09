const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function fromCodePoint(n: number): string {
  return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => fromCodePoint(parseInt(dec, 10)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, name: string) =>
      NAMED_ENTITIES[name],
    )
}

// Anki writes audio references into field text as `[sound:file.mp3]`. Playback
// is E2; for matching and display the token is noise, so it goes here.
const ANKI_SOUND = /\[sound:[^\]]*\]/gi

/**
 * Strip HTML tags (replaced with a space), decode entities, and drop Anki
 * `[sound:…]` markup. Exposed so that answer-splitting can run this first —
 * otherwise a tag's `/` or an entity's `;` gets mistaken for an answer
 * separator, or a `[sound:…]` tag leaks into an accepted answer.
 */
export function stripHtml(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(ANKI_SOUND, ' ')
}

// Latin combining diacritical marks (U+0300–U+036F). Deliberately does not
// touch U+3099/U+309A, the Japanese voiced/semi-voiced sound marks.
const LATIN_DIACRITICS = /[\u0300-\u036f]/g

/**
 * Canonicalise a string for answer comparison: strip HTML tags, decode
 * entities, fold Latin diacritics ("café" → "cafe" — Japanese voiced marks are
 * left alone), lowercase, collapse whitespace, strip surrounding punctuation,
 * and drop a leading "a" / "an" / "the".
 */
export function normalize(s: string): string {
  const folded = stripHtml(s)
    .normalize('NFKC')
    .normalize('NFD')
    .replace(LATIN_DIACRITICS, '')
    .normalize('NFC')
    .toLowerCase()
  const collapsed = folded.replace(/\s+/g, ' ').trim()
  const depunctuated = collapsed
    .replace(/^\p{P}+/u, '')
    .replace(/\p{P}+$/u, '')
    .trim()
  return depunctuated.replace(/^(?:an?|the)\s+/, '')
}
