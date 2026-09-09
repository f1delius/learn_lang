import { foldKana, normalizeTerm } from '../dict/normalize'
import type { ExampleSentence } from './db'

const HAS_KATAKANA = /[ァ-ヶヺ-ヿ]/

/** Stop collecting once a headword has this many candidates — bounds memory on
 * common particles/pronouns during the parse. */
const MAX_CANDIDATES = 40
/** Keep this many sentences per headword in the store, shortest first. */
const MAX_PER_HEADWORD = 8

/**
 * The store/lookup key for a headword: NFKC + lowercase + katakana→hiragana, so
 * a card's Japanese text and a corpus headword meet in the middle. Mirrors
 * `src/dict/normalize.ts` (which is what D2 uses).
 */
export function exampleKey(headword: string): string {
  const norm = normalizeTerm(headword)
  // katakana→hiragana only matters when there's katakana to fold — skip the
  // wanakana call otherwise (this runs ~1M times over the full corpus).
  return HAS_KATAKANA.test(norm) ? foldKana(norm) : norm
}

/** The dictionary headword at the start of one `B:` token, dropping the
 * `(reading)`, `[sense]`, `{surface form}`, `|n` and `~` annotations — e.g.
 * `彼(かれ)[01]` → `彼`, `事(こと){こと}` → `事`, `で(#2028980)` → `で`. */
function headwordOf(token: string): string {
  const m = /^[^\s()[\]{}|~]+/.exec(token)
  return m ? m[0] : ''
}

/**
 * Parse the Tanaka Corpus `examples.utf` text into `headword → sentences`.
 * Each entry is an `A:` line (`日本語\tEnglish#ID=…`) followed by a `B:` line
 * listing the dictionary headwords the sentence uses. Sentences are deduped per
 * headword and kept shortest-first, capped at {@link MAX_PER_HEADWORD}.
 */
export function parseExamples(text: string): Map<string, ExampleSentence[]> {
  // headword key → (jp → en); the inner map dedupes repeated sentences
  const acc = new Map<string, Map<string, string>>()
  const lines = text.split('\n')

  for (let i = 0; i < lines.length; i++) {
    const a = lines[i]
    if (!a.startsWith('A: ')) continue
    const b = lines[i + 1]
    if (!b || !b.startsWith('B: ')) continue
    i++ // consumed the B: line

    const tab = a.indexOf('\t')
    if (tab === -1) continue
    const jp = a.slice(3, tab).trim()
    let en = a.slice(tab + 1)
    const hash = en.indexOf('#ID=')
    if (hash !== -1) en = en.slice(0, hash)
    en = en.trim()
    if (!jp || !en) continue

    for (const token of b.slice(3).split(/\s+/)) {
      const key = exampleKey(headwordOf(token))
      if (!key) continue
      let sentences = acc.get(key)
      if (!sentences) acc.set(key, (sentences = new Map()))
      if (sentences.size >= MAX_CANDIDATES || sentences.has(jp)) continue
      sentences.set(jp, en)
    }
  }

  const out = new Map<string, ExampleSentence[]>()
  for (const [headword, pairs] of acc) {
    const sentences = [...pairs]
      .map(([jp, en]) => ({ jp, en }))
      .sort((x, y) => x.jp.length - y.jp.length)
      .slice(0, MAX_PER_HEADWORD)
    out.set(headword, sentences)
  }
  return out
}
