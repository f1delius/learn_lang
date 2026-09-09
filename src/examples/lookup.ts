import { examplesDb, type ExampleSentence, type LearnLangExamplesDB } from './db'
import { exampleKey } from './parse'

/**
 * The shortest example sentence for `headword`, or null when the headword is
 * empty, the dataset isn't downloaded, or nothing matches.
 */
export async function lookupExample(
  headword: string,
  db: LearnLangExamplesDB = examplesDb,
): Promise<ExampleSentence | null> {
  const key = exampleKey(headword)
  if (!key) return null
  const row = await db.examples.get(key)
  return row?.sentences[0] ?? null
}
