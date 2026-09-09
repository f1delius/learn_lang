/**
 * Static gojūon layout for the `/learn/kana` reference grid (G1).
 *
 * The bundled kana decks (`src/content/jp/{hiragana,katakana}.json`) carry only a
 * broad `tags` category, not a grid position, so the row/column structure lives
 * here. Each layout cell names its deck row by the exact `answer` string — the
 * one field that's unique within a deck and identical between the two scripts —
 * so a single set of tables drives both the hiragana and katakana grids.
 * {@link buildKanaChart} resolves those keys against a deck's rows; a key with no
 * matching row means the bundled data drifted and throws (caught by the test).
 */

export interface KanaRow {
  prompt: string
  answer: string
}

export interface KanaCell {
  /** the kana glyph */
  kana: string
  /** primary rōmaji — the first `;`-separated reading */
  romaji: string
}

export interface KanaChartSection {
  id: string
  title: string
  /** vowel column headers */
  cols: string[]
  rows: { label: string; cells: (KanaCell | null)[] }[]
}

const AIUEO = ['a', 'i', 'u', 'e', 'o']
const AUO = ['a', 'u', 'o']

// Each grid row is `[consonant label, [answer key | null, …]]`. Keys are exact
// `answer` strings from the kana decks; `null` is a gap in the chart.
const GOJUON: [string, (string | null)[]][] = [
  ['', ['a', 'i', 'u', 'e', 'o']],
  ['k', ['ka', 'ki', 'ku', 'ke', 'ko']],
  ['s', ['sa', 'shi; si', 'su', 'se', 'so']],
  ['t', ['ta', 'chi; ti', 'tsu; tu', 'te', 'to']],
  ['n', ['na', 'ni', 'nu', 'ne', 'no']],
  ['h', ['ha', 'hi', 'fu; hu', 'he', 'ho']],
  ['m', ['ma', 'mi', 'mu', 'me', 'mo']],
  ['y', ['ya', null, 'yu', null, 'yo']],
  ['r', ['ra', 'ri', 'ru', 're', 'ro']],
  ['w', ['wa', null, null, null, 'wo; o']],
  ['n', ['n; nn', null, null, null, null]],
]

const DAKUTEN: [string, (string | null)[]][] = [
  ['g', ['ga', 'gi', 'gu', 'ge', 'go']],
  ['z', ['za', 'ji; zi', 'zu', 'ze', 'zo']],
  ['d', ['da', 'ji; di', 'zu; du', 'de', 'do']],
  ['b', ['ba', 'bi', 'bu', 'be', 'bo']],
  ['p', ['pa', 'pi', 'pu', 'pe', 'po']],
]

const YOON: [string, (string | null)[]][] = [
  ['ky', ['kya', 'kyu', 'kyo']],
  ['sh', ['sha; sya', 'shu; syu', 'sho; syo']],
  ['ch', ['cha; tya', 'chu; tyu', 'cho; tyo']],
  ['ny', ['nya', 'nyu', 'nyo']],
  ['hy', ['hya', 'hyu', 'hyo']],
  ['my', ['mya', 'myu', 'myo']],
  ['ry', ['rya', 'ryu', 'ryo']],
  ['gy', ['gya', 'gyu', 'gyo']],
  ['j', ['ja; zya; jya', 'ju; zyu; jyu', 'jo; zyo; jyo']],
  ['by', ['bya', 'byu', 'byo']],
  ['py', ['pya', 'pyu', 'pyo']],
]

function toCell(row: KanaRow | undefined, key: string): KanaCell {
  if (!row) throw new Error(`kanaChart: no kana row for answer "${key}"`)
  return { kana: row.prompt, romaji: key.split(';')[0].trim() }
}

/** Resolve the layout tables against one kana deck's rows. */
export function buildKanaChart(rows: KanaRow[]): KanaChartSection[] {
  const byAnswer = new Map(rows.map((r) => [r.answer, r]))
  const build = (grid: [string, (string | null)[]][]) =>
    grid.map(([label, keys]) => ({
      label,
      cells: keys.map((k) => (k === null ? null : toCell(byAnswer.get(k), k))),
    }))
  return [
    { id: 'gojuon', title: 'Gojūon', cols: AIUEO, rows: build(GOJUON) },
    {
      id: 'dakuten',
      title: 'Dakuten・handakuten',
      cols: AIUEO,
      rows: build(DAKUTEN),
    },
    { id: 'yoon', title: 'Yōon', cols: AUO, rows: build(YOON) },
  ]
}
