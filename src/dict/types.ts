/** Trimmed dictionary shapes — only the fields the lookup UI shows. Folded down
 * from the jmdict-simplified / kanjidic2 JSON at ingest time. */

export interface DictSense {
  /** Part-of-speech tag codes (e.g. `n`, `v5r`, `adj-i`) — expanded via
   * {@link DictMeta.posTags} for display. */
  partOfSpeech: string[]
  /** `field` / `misc` / `dialect` tag codes worth surfacing (e.g. `col`, `arch`). */
  labels: string[]
  /** English gloss strings. */
  glosses: string[]
}

export interface DictWord {
  /** JMdict entry id. */
  id: string
  kanji: string[]
  kana: string[]
  /** Any kanji or kana form flagged common in JMdict. */
  common: boolean
  senses: DictSense[]
}

/** A {@link DictWord} plus the normalized surface forms it's indexed by. */
export interface DictWordRow extends DictWord {
  forms: string[]
}

export interface DictKanji {
  literal: string
  strokeCount: number | null
  grade: number | null
  jlpt: number | null
  frequency: number | null
  onReadings: string[]
  kunReadings: string[]
  meanings: string[]
  nanori: string[]
}

export interface DictMeta {
  id: 'singleton'
  jmdictVersion: string
  jmdictDate: string
  kanjidicVersion: string
  wordCount: number
  kanjiCount: number
  loadedAt: number
  /** JMdict tag code → human description, for expanding {@link DictSense}. */
  posTags: Record<string, string>
}

export interface DictLookupResult {
  words: DictWord[]
  kanji: DictKanji[]
}

export type DictLoadPhase =
  | 'download-jmdict'
  | 'parse-jmdict'
  | 'store-words'
  | 'download-kanjidic'
  | 'store-kanji'
  | 'done'

export interface DictLoadProgress {
  phase: DictLoadPhase
  /** 0–1 within the current phase when known, else null (indeterminate). */
  ratio: number | null
}
