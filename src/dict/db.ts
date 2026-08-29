import Dexie, { type EntityTable } from 'dexie'
import type { DictKanji, DictMeta, DictWordRow } from './types'

/**
 * A dictionary DB kept separate from `learn_lang` (review data): it's large,
 * re-downloadable, and never part of a JSON backup. Deleting it just means the
 * next lookup re-fetches the source files.
 */
export type LearnLangDictDB = Dexie & {
  words: EntityTable<DictWordRow, 'id'>
  kanji: EntityTable<DictKanji, 'literal'>
  dictMeta: EntityTable<DictMeta, 'id'>
}

export function defineDictSchema(db: Dexie): void {
  db.version(1).stores({
    // `*forms` — multiEntry index over every normalized surface form.
    words: 'id, *forms',
    kanji: 'literal',
    dictMeta: 'id',
  })
}

export const dictDb = new Dexie('learn_lang_dict') as LearnLangDictDB
defineDictSchema(dictDb)
