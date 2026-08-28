#!/usr/bin/env node
/**
 * Generate the bundled `hiragana.json` / `katakana.json` starter decks (D1).
 * Both outputs are committed.
 *
 *     node src/content/jp/make-kana.mjs
 *
 * The hiragana table is the source of truth; katakana glyphs are derived by the
 * fixed +0x60 codepoint offset between the two Unicode blocks, so the two decks
 * can never drift apart. Each row is `{ prompt, answer, tags }` where `answer`
 * is Hepburn rōmaji first, then kunrei / nihon-shiki variants the matcher should
 * also accept (`;`-separated — see matching/deriveAcceptedAnswers).
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** hiragana → [glyph, answer] for one category. */
const GOJUON = [
  ['あ', 'a'], ['い', 'i'], ['う', 'u'], ['え', 'e'], ['お', 'o'],
  ['か', 'ka'], ['き', 'ki'], ['く', 'ku'], ['け', 'ke'], ['こ', 'ko'],
  ['さ', 'sa'], ['し', 'shi; si'], ['す', 'su'], ['せ', 'se'], ['そ', 'so'],
  ['た', 'ta'], ['ち', 'chi; ti'], ['つ', 'tsu; tu'], ['て', 'te'], ['と', 'to'],
  ['な', 'na'], ['に', 'ni'], ['ぬ', 'nu'], ['ね', 'ne'], ['の', 'no'],
  ['は', 'ha'], ['ひ', 'hi'], ['ふ', 'fu; hu'], ['へ', 'he'], ['ほ', 'ho'],
  ['ま', 'ma'], ['み', 'mi'], ['む', 'mu'], ['め', 'me'], ['も', 'mo'],
  ['や', 'ya'], ['ゆ', 'yu'], ['よ', 'yo'],
  ['ら', 'ra'], ['り', 'ri'], ['る', 'ru'], ['れ', 're'], ['ろ', 'ro'],
  ['わ', 'wa'], ['を', 'wo; o'],
  ['ん', 'n; nn'],
]

const DAKUTEN = [
  ['が', 'ga'], ['ぎ', 'gi'], ['ぐ', 'gu'], ['げ', 'ge'], ['ご', 'go'],
  ['ざ', 'za'], ['じ', 'ji; zi'], ['ず', 'zu'], ['ぜ', 'ze'], ['ぞ', 'zo'],
  ['だ', 'da'], ['ぢ', 'ji; di'], ['づ', 'zu; du'], ['で', 'de'], ['ど', 'do'],
  ['ば', 'ba'], ['び', 'bi'], ['ぶ', 'bu'], ['べ', 'be'], ['ぼ', 'bo'],
]

const HANDAKUTEN = [
  ['ぱ', 'pa'], ['ぴ', 'pi'], ['ぷ', 'pu'], ['ぺ', 'pe'], ['ぽ', 'po'],
]

const YOON = [
  ['きゃ', 'kya'], ['きゅ', 'kyu'], ['きょ', 'kyo'],
  ['しゃ', 'sha; sya'], ['しゅ', 'shu; syu'], ['しょ', 'sho; syo'],
  ['ちゃ', 'cha; tya'], ['ちゅ', 'chu; tyu'], ['ちょ', 'cho; tyo'],
  ['にゃ', 'nya'], ['にゅ', 'nyu'], ['にょ', 'nyo'],
  ['ひゃ', 'hya'], ['ひゅ', 'hyu'], ['ひょ', 'hyo'],
  ['みゃ', 'mya'], ['みゅ', 'myu'], ['みょ', 'myo'],
  ['りゃ', 'rya'], ['りゅ', 'ryu'], ['りょ', 'ryo'],
  ['ぎゃ', 'gya'], ['ぎゅ', 'gyu'], ['ぎょ', 'gyo'],
  ['じゃ', 'ja; zya; jya'], ['じゅ', 'ju; zyu; jyu'], ['じょ', 'jo; zyo; jyo'],
  ['びゃ', 'bya'], ['びゅ', 'byu'], ['びょ', 'byo'],
  ['ぴゃ', 'pya'], ['ぴゅ', 'pyu'], ['ぴょ', 'pyo'],
]

const CATEGORIES = [
  ['gojuon', GOJUON],
  ['dakuten', DAKUTEN],
  ['handakuten', HANDAKUTEN],
  ['yoon', YOON],
]

// Hiragana U+3041–3096 → Katakana U+30A1–30F6.
const KATAKANA_OFFSET = 0x30a1 - 0x3041
const toKatakana = (hira) =>
  [...hira].map((ch) => String.fromCodePoint(ch.codePointAt(0) + KATAKANA_OFFSET)).join('')

function build(script) {
  const rows = []
  for (const [tag, entries] of CATEGORIES) {
    for (const [hira, answer] of entries) {
      rows.push({
        prompt: script === 'katakana' ? toKatakana(hira) : hira,
        answer,
        tags: [tag],
      })
    }
  }
  return rows
}

for (const script of ['hiragana', 'katakana']) {
  const rows = build(script)
  const path = fileURLToPath(new URL(`./${script}.json`, import.meta.url))
  writeFileSync(path, JSON.stringify(rows, null, 2) + '\n')
  console.log(`wrote ${path} (${rows.length} rows)`)
}
