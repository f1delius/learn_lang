import { isRomaji, toHiragana } from 'wanakana'

/** Lowercase, NFKC, strip tags, collapse whitespace. Leaves Japanese script
 * untouched (NFKC just unifies full/half-width forms). */
export function normalizeTerm(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Katakana → hiragana; romaji, kanji and latin text pass through untouched. */
export function foldKana(term: string): string {
  return toHiragana(term, { passRomaji: true })
}

/** Index keys for one surface form: the kana-folded form, plus the raw
 * normalized form when it differs (so kanji stays an exact-match lookup and a
 * katakana word is also findable by its hiragana reading). */
export function formKeys(term: string): string[] {
  const norm = normalizeTerm(term)
  if (!norm) return []
  const folded = foldKana(norm)
  return folded === norm ? [norm] : [folded, norm]
}

/** Keys to try for a user's query. Adds a romaji→kana reading so "neko" finds
 * ねこ. */
export function queryKeys(query: string): string[] {
  const norm = normalizeTerm(query)
  if (!norm) return []
  const keys = new Set<string>([norm, foldKana(norm)])
  if (isRomaji(norm)) {
    const kana = toHiragana(norm)
    if (kana !== norm) keys.add(kana)
  }
  return [...keys]
}
