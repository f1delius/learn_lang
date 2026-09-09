import Dexie, { type EntityTable } from 'dexie'

/** One Japanese sentence and its English translation. */
export interface ExampleSentence {
  jp: string
  en: string
}

/** All sentences indexed under one dictionary headword, shortest first. */
export interface ExampleRow {
  /** normalized headword — see {@link import('./parse').exampleKey} */
  headword: string
  sentences: ExampleSentence[]
}

export interface ExampleMeta {
  id: 'singleton'
  /** source release date, from {@link import('./sources').EXAMPLES_RELEASE} */
  version: string
  loadedAt: number
  headwordCount: number
}

/**
 * A sentence DB kept separate from `learn_lang` (review data), exactly like the
 * D2 dictionary: it's large, re-downloadable, and never part of a JSON backup.
 * Deleting it just means the next study session shows no examples until it's
 * fetched again.
 */
export type LearnLangExamplesDB = Dexie & {
  examples: EntityTable<ExampleRow, 'headword'>
  exampleMeta: EntityTable<ExampleMeta, 'id'>
}

export function defineExamplesSchema(db: Dexie): void {
  db.version(1).stores({
    examples: 'headword',
    exampleMeta: 'id',
  })
}

export const examplesDb = new Dexie('learn_lang_examples') as LearnLangExamplesDB
defineExamplesSchema(examplesDb)
