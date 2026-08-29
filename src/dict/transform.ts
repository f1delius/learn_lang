import { formKeys } from './normalize'
import type { DictKanji, DictWord, DictWordRow } from './types'

/* Minimal views of the jmdict-simplified / kanjidic2 JSON — only the fields we
 * read. See https://scriptin.github.io/jmdict-simplified/ for the full schema. */

interface RawJMForm {
  text: string
  common: boolean
  tags: string[]
}
interface RawJMSense {
  partOfSpeech: string[]
  field: string[]
  misc: string[]
  dialect: string[]
  gloss: { lang: string; text: string }[]
}
export interface RawJMWord {
  id: string
  kanji: RawJMForm[]
  kana: RawJMForm[]
  sense: RawJMSense[]
}

interface RawKReading {
  type: string
  value: string
}
export interface RawKanjiChar {
  literal: string
  misc: {
    grade: number | null
    strokeCounts: number[]
    frequency: number | null
    jlptLevel: number | null
  }
  readingMeaning: {
    groups: { readings: RawKReading[]; meanings: { lang: string; value: string }[] }[]
    nanori: string[]
  } | null
}

function uniq(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))]
}

export function toDictWord(raw: RawJMWord): DictWord {
  return {
    id: raw.id,
    kanji: raw.kanji.map((k) => k.text),
    kana: raw.kana.map((k) => k.text),
    common:
      raw.kanji.some((k) => k.common) || raw.kana.some((k) => k.common),
    senses: raw.sense.map((s) => ({
      partOfSpeech: s.partOfSpeech,
      labels: uniq([...s.field, ...s.misc, ...s.dialect]),
      glosses: s.gloss.filter((g) => g.lang === 'eng').map((g) => g.text),
    })),
  }
}

/** Multi-entry index keys for a word: every kanji and kana surface form. */
export function wordForms(raw: RawJMWord): string[] {
  const forms: string[] = []
  for (const f of [...raw.kanji, ...raw.kana]) forms.push(...formKeys(f.text))
  return uniq(forms)
}

export function toDictWordRow(raw: RawJMWord): DictWordRow {
  return { ...toDictWord(raw), forms: wordForms(raw) }
}

export function toDictKanji(raw: RawKanjiChar): DictKanji {
  const groups = raw.readingMeaning?.groups ?? []
  const readings = (type: string) =>
    uniq(
      groups.flatMap((g) =>
        g.readings.filter((r) => r.type === type).map((r) => r.value),
      ),
    )
  return {
    literal: raw.literal,
    strokeCount: raw.misc.strokeCounts[0] ?? null,
    grade: raw.misc.grade,
    jlpt: raw.misc.jlptLevel,
    frequency: raw.misc.frequency,
    onReadings: readings('ja_on'),
    kunReadings: readings('ja_kun'),
    meanings: uniq(
      groups.flatMap((g) =>
        g.meanings.filter((m) => m.lang === 'en').map((m) => m.value),
      ),
    ),
    nanori: raw.readingMeaning?.nanori ?? [],
  }
}
