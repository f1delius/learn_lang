import { dictDb, type LearnLangDictDB } from './db'
import { toDictKanji, toDictWordRow, type RawJMWord, type RawKanjiChar } from './transform'

const CHUNK = 2000

export interface RawJMdict {
  version: string
  dictDate: string
  tags: Record<string, string>
  words: RawJMWord[]
}

export interface RawKanjidic {
  version: string
  characters: RawKanjiChar[]
}

/** Transform + write `source` in `CHUNK`-sized slices, so we never hold a second
 * full copy of the ~200k rows in memory alongside the parsed JSON. */
async function ingestInChunks<In, Out>(
  source: In[],
  transform: (item: In) => Out,
  put: (chunk: Out[]) => Promise<unknown>,
  onProgress?: (ratio: number) => void,
): Promise<number> {
  let written = 0
  for (let i = 0; i < source.length; i += CHUNK) {
    const chunk = source.slice(i, i + CHUNK).map(transform)
    await put(chunk)
    written += chunk.length
    onProgress?.(Math.min(1, (i + CHUNK) / source.length))
  }
  return written
}

/** Replace the word table with the folded entries from a parsed JMdict file. */
export async function ingestJmdict(
  data: RawJMdict,
  onProgress?: (ratio: number) => void,
  db: LearnLangDictDB = dictDb,
): Promise<number> {
  await db.words.clear()
  return ingestInChunks(
    data.words,
    toDictWordRow,
    (chunk) => db.words.bulkPut(chunk),
    onProgress,
  )
}

/** Replace the kanji table with the folded characters (those that carry
 * readings and meanings) from a parsed KANJIDIC2 file. */
export async function ingestKanjidic(
  data: RawKanjidic,
  onProgress?: (ratio: number) => void,
  db: LearnLangDictDB = dictDb,
): Promise<number> {
  await db.kanji.clear()
  return ingestInChunks(
    data.characters.filter((c) => c.readingMeaning),
    toDictKanji,
    (chunk) => db.kanji.bulkPut(chunk),
    onProgress,
  )
}
