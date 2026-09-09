import { isKana, toHiragana, toKatakana, toRomaji } from 'wanakana'

/** Learning aid shown on the reveal screen for a single-kana prompt. */
export interface KanaNote {
  /** the kana as prompted (kept in the studied script) */
  kana: string
  script: 'Hiragana' | 'Katakana'
  romaji: string
  /** gojūon slot, e.g. "K-row · I-column", "Vowel · A", "Syllabic n" */
  position: string
  /** a common word using this kana, in the studied script */
  example?: { word: string; meaning: string }
  /** how a modified kana is built, or a usage caveat */
  note?: string
}

type Base = {
  row: string | null
  col: 'a' | 'i' | 'u' | 'e' | 'o'
  hira?: [string, string]
  kata?: [string, string]
  note?: string
}

// The 46 base kana, keyed by hiragana glyph. `hira` / `kata` are a common word
// in that script; a few kana never begin a native/loan word, so they carry a
// `note` instead. Modified kana (dakuten / handakuten / yōon) are derived below.
const BASE: Record<string, Base> = {
  あ: { row: null, col: 'a', hira: ['あめ', 'rain'], kata: ['アイス', 'ice cream'] },
  い: { row: null, col: 'i', hira: ['いぬ', 'dog'], kata: ['イギリス', 'England'] },
  う: { row: null, col: 'u', hira: ['うみ', 'sea'], kata: ['ウール', 'wool'] },
  え: { row: null, col: 'e', hira: ['えき', 'station'], kata: ['エアコン', 'air conditioner'] },
  お: { row: null, col: 'o', hira: ['おと', 'sound'], kata: ['オレンジ', 'orange'] },
  か: { row: 'K', col: 'a', hira: ['かさ', 'umbrella'], kata: ['カメラ', 'camera'] },
  き: { row: 'K', col: 'i', hira: ['き', 'tree'], kata: ['キロ', 'kilo'] },
  く: { row: 'K', col: 'u', hira: ['くつ', 'shoes'], kata: ['クラス', 'class'] },
  け: { row: 'K', col: 'e', hira: ['けさ', 'this morning'], kata: ['ケーキ', 'cake'] },
  こ: { row: 'K', col: 'o', hira: ['こども', 'child'], kata: ['コーヒー', 'coffee'] },
  さ: { row: 'S', col: 'a', hira: ['さかな', 'fish'], kata: ['サラダ', 'salad'] },
  し: { row: 'S', col: 'i', hira: ['しま', 'island'], kata: ['シーツ', 'bed sheet'] },
  す: { row: 'S', col: 'u', hira: ['すし', 'sushi'], kata: ['スープ', 'soup'] },
  せ: { row: 'S', col: 'e', hira: ['せかい', 'world'], kata: ['セーター', 'sweater'] },
  そ: { row: 'S', col: 'o', hira: ['そら', 'sky'], kata: ['ソファ', 'sofa'] },
  た: { row: 'T', col: 'a', hira: ['たまご', 'egg'], kata: ['タクシー', 'taxi'] },
  ち: { row: 'T', col: 'i', hira: ['ちず', 'map'], kata: ['チーズ', 'cheese'] },
  つ: { row: 'T', col: 'u', hira: ['つき', 'moon'], kata: ['ツアー', 'tour'] },
  て: { row: 'T', col: 'e', hira: ['てがみ', 'letter'], kata: ['テレビ', 'television'] },
  と: { row: 'T', col: 'o', hira: ['とり', 'bird'], kata: ['トマト', 'tomato'] },
  な: { row: 'N', col: 'a', hira: ['なつ', 'summer'], kata: ['ナイフ', 'knife'] },
  に: { row: 'N', col: 'i', hira: ['にく', 'meat'], kata: ['ニュース', 'news'] },
  ぬ: { row: 'N', col: 'u', hira: ['ぬの', 'cloth'], kata: ['ヌードル', 'noodles'] },
  ね: { row: 'N', col: 'e', hira: ['ねこ', 'cat'], kata: ['ネクタイ', 'necktie'] },
  の: { row: 'N', col: 'o', hira: ['のり', 'seaweed'], kata: ['ノート', 'notebook'] },
  は: { row: 'H', col: 'a', hira: ['はな', 'flower'], kata: ['ハム', 'ham'] },
  ひ: { row: 'H', col: 'i', hira: ['ひと', 'person'], kata: ['ヒーター', 'heater'] },
  ふ: { row: 'H', col: 'u', hira: ['ふゆ', 'winter'], kata: ['フォーク', 'fork'] },
  へ: { row: 'H', col: 'e', hira: ['へや', 'room'], kata: ['ヘリコプター', 'helicopter'] },
  ほ: { row: 'H', col: 'o', hira: ['ほし', 'star'], kata: ['ホテル', 'hotel'] },
  ま: { row: 'M', col: 'a', hira: ['まど', 'window'], kata: ['マスク', 'mask'] },
  み: { row: 'M', col: 'i', hira: ['みず', 'water'], kata: ['ミルク', 'milk'] },
  む: { row: 'M', col: 'u', hira: ['むし', 'insect'], kata: ['ムード', 'mood'] },
  め: { row: 'M', col: 'e', hira: ['めがね', 'glasses'], kata: ['メニュー', 'menu'] },
  も: { row: 'M', col: 'o', hira: ['もも', 'peach'], kata: ['モデル', 'model'] },
  や: { row: 'Y', col: 'a', hira: ['やま', 'mountain'], kata: ['タイヤ', 'tyre'] },
  ゆ: { row: 'Y', col: 'u', hira: ['ゆき', 'snow'], kata: ['ユーモア', 'humour'] },
  よ: { row: 'Y', col: 'o', hira: ['よる', 'night'], kata: ['ヨーグルト', 'yoghurt'] },
  ら: { row: 'R', col: 'a', hira: ['さくら', 'cherry blossom'], kata: ['ラジオ', 'radio'] },
  り: { row: 'R', col: 'i', hira: ['りんご', 'apple'], kata: ['リボン', 'ribbon'] },
  る: { row: 'R', col: 'u', hira: ['はる', 'spring'], kata: ['ルール', 'rule'] },
  れ: { row: 'R', col: 'e', hira: ['れきし', 'history'], kata: ['レストラン', 'restaurant'] },
  ろ: { row: 'R', col: 'o', hira: ['ろく', 'six'], kata: ['ロボット', 'robot'] },
  わ: { row: 'W', col: 'a', hira: ['わたし', 'I, me'], kata: ['ワイン', 'wine'] },
  を: {
    row: 'W',
    col: 'o',
    note: 'Object-marking particle only — it never appears inside a word.',
  },
  ん: {
    row: null,
    col: 'a',
    note: 'Never begins a word, e.g. ほん "book" / パン "bread".',
  },
}

const DEVOICE: Record<string, string> = {
  が: 'か', ぎ: 'き', ぐ: 'く', げ: 'け', ご: 'こ',
  ざ: 'さ', じ: 'し', ず: 'す', ぜ: 'せ', ぞ: 'そ',
  だ: 'た', ぢ: 'ち', づ: 'つ', で: 'て', ど: 'と',
  ば: 'は', び: 'ひ', ぶ: 'ふ', べ: 'へ', ぼ: 'ほ',
  ぱ: 'は', ぴ: 'ひ', ぷ: 'ふ', ぺ: 'へ', ぽ: 'ほ',
}
const HANDAKUTEN = new Set(['ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ'])

function posLabel(base: Base): string {
  return base.row === null
    ? `Vowel · ${base.col.toUpperCase()}`
    : `${base.row}-row · ${base.col.toUpperCase()}-column`
}

/**
 * The learning note for a single-kana prompt, or null when `raw` isn't one kana
 * (or a two-kana yōon like きゃ). Position is derived from the gojūon table;
 * example words come from {@link BASE} for the 46 base kana, with a build note
 * for dakuten / handakuten / yōon.
 */
export function kanaNote(raw: string): KanaNote | null {
  const kana = raw.trim()
  if (!kana || kana.length > 2 || !isKana(kana)) return null

  const script: KanaNote['script'] =
    (kana.codePointAt(0) ?? 0) >= 0x30a0 ? 'Katakana' : 'Hiragana'
  const hira = toHiragana(kana)
  const romaji = toRomaji(kana)
  const pick = (b: Base) => (script === 'Katakana' ? b.kata : b.hira)

  // yōon — a full kana followed by a small ゃ / ゅ / ょ
  if (hira.length === 2 && 'ゃゅょ'.includes(hira[1])) {
    const lead = script === 'Katakana' ? kana[0] : hira[0]
    return {
      kana,
      script,
      romaji,
      position: 'Contracted (yōon)',
      note: `${lead} + small ${kana[1]}`,
    }
  }

  const base = BASE[hira]
  if (base) {
    const ex = pick(base)
    return {
      kana,
      script,
      romaji,
      position: hira === 'ん' ? 'Syllabic n' : posLabel(base),
      example: ex ? { word: ex[0], meaning: ex[1] } : undefined,
      note: base.note,
    }
  }

  // dakuten / handakuten — derive from the plain kana it modifies
  const plain = DEVOICE[hira]
  if (plain && BASE[plain]) {
    const mark = HANDAKUTEN.has(hira) ? 'handakuten ゜' : 'dakuten ゛'
    const plainInScript = script === 'Katakana' ? toKatakana(plain) : plain
    return {
      kana,
      script,
      romaji,
      position: `${posLabel(BASE[plain])} · ${
        HANDAKUTEN.has(hira) ? 'semi-voiced' : 'voiced'
      }`,
      note: `${kana} = ${plainInScript} + ${mark}`,
    }
  }

  return null
}
