import { isKanji } from 'wanakana'
import { dictDb, type LearnLangDictDB } from './db'
import { normalizeTerm, queryKeys } from './normalize'
import type { DictKanji, DictLookupResult, DictWord, DictWordRow } from './types'

const MAX_WORDS = 60

function score(row: DictWordRow, keys: Set<string>): number {
  let s = 0
  if (row.common) s -= 100
  if (row.forms.some((f) => keys.has(f))) s -= 20
  s += Math.min(...row.forms.map((f) => f.length), 99)
  return s
}

function stripForms({ forms: _forms, ...word }: DictWordRow): DictWord {
  return word
}

/** Unique kanji characters appearing in the raw query, in order. */
export function kanjiCharsIn(query: string): string[] {
  const seen = new Set<string>()
  for (const ch of query.normalize('NFKC')) {
    if (isKanji(ch) && !seen.has(ch)) seen.add(ch)
  }
  return [...seen]
}

export async function lookupWords(
  query: string,
  db: LearnLangDictDB = dictDb,
): Promise<DictWord[]> {
  const keys = queryKeys(query)
  if (keys.length === 0) return []
  const rows = await db.words.where('forms').anyOf(keys).distinct().toArray()
  const keySet = new Set(keys)
  return rows
    .sort((a, b) => score(a, keySet) - score(b, keySet))
    .slice(0, MAX_WORDS)
    .map(stripForms)
}

export async function lookupKanji(
  query: string,
  db: LearnLangDictDB = dictDb,
): Promise<DictKanji[]> {
  const chars = kanjiCharsIn(query)
  if (chars.length === 0) return []
  const rows = await db.kanji.bulkGet(chars)
  return rows.filter((r): r is DictKanji => r != null)
}

export async function lookup(
  query: string,
  db: LearnLangDictDB = dictDb,
): Promise<DictLookupResult> {
  if (!normalizeTerm(query)) return { words: [], kanji: [] }
  const [words, kanji] = await Promise.all([
    lookupWords(query, db),
    lookupKanji(query, db),
  ])
  return { words, kanji }
}
