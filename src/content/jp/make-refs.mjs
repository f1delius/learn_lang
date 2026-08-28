#!/usr/bin/env node
/**
 * Generate the bundled `radicals.json` (the 214 Kangxi radicals) and
 * `kanji-grade1.json` (the 80 first-grade kyōiku kanji) starter decks (D1).
 * Both outputs are committed.
 *
 *     node src/content/jp/make-refs.mjs
 *
 * The data below is the source of truth. `answer` is the English gloss the
 * learner types; `;` separates equally-correct alternatives and, for kanji, a
 * trailing `(…)` lists readings — shown on reveal, also accepted (see
 * matching/deriveAcceptedAnswers). Radical/kanji glosses follow standard
 * reference lists and align with the EDRDG KANJIDIC project (CC BY-SA); the
 * Starter screen carries the attribution.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// [glyph, English name]. Order = Kangxi radical number (1–214).
const RADICALS = [
  ['一', 'one'], ['丨', 'line; vertical stroke'], ['丶', 'dot'], ['丿', 'slash; bend'],
  ['乙', 'second; fishhook'], ['亅', 'hook'], ['二', 'two'], ['亠', 'lid'],
  ['人', 'person'], ['儿', 'legs'], ['入', 'enter'], ['八', 'eight'],
  ['冂', 'down box'], ['冖', 'cover'], ['冫', 'ice'], ['几', 'table'],
  ['凵', 'open box'], ['刀', 'knife'], ['力', 'power; strength'], ['勹', 'wrap'],
  ['匕', 'spoon'], ['匚', 'right open box'], ['匸', 'hiding enclosure'], ['十', 'ten'],
  ['卜', 'divination'], ['卩', 'seal'], ['厂', 'cliff'], ['厶', 'private'],
  ['又', 'again; right hand'], ['口', 'mouth'], ['囗', 'enclosure'], ['土', 'earth; soil'],
  ['士', 'scholar; knight'], ['夂', 'go'], ['夊', 'go slowly'], ['夕', 'evening'],
  ['大', 'big'], ['女', 'woman'], ['子', 'child'], ['宀', 'roof'],
  ['寸', 'inch; thumb'], ['小', 'small'], ['尢', 'lame'], ['尸', 'corpse'],
  ['屮', 'sprout'], ['山', 'mountain'], ['巛', 'river'], ['工', 'work'],
  ['己', 'oneself'], ['巾', 'turban; cloth'], ['干', 'dry; shield'], ['幺', 'short thread'],
  ['广', 'dotted cliff; lean-to'], ['廴', 'long stride'], ['廾', 'two hands'], ['弋', 'shoot; dart'],
  ['弓', 'bow'], ['彐', 'snout; pig snout'], ['彡', 'bristle; hair'], ['彳', 'step'],
  ['心', 'heart'], ['戈', 'halberd; spear'], ['戶', 'door'], ['手', 'hand'],
  ['支', 'branch'], ['攴', 'rap; strike'], ['文', 'script; literature'], ['斗', 'dipper; peck'],
  ['斤', 'axe'], ['方', 'square; direction'], ['无', 'not'], ['日', 'sun; day'],
  ['曰', 'say'], ['月', 'moon'], ['木', 'tree; wood'], ['欠', 'lack; yawn'],
  ['止', 'stop'], ['歹', 'death; bad'], ['殳', 'weapon; lance'], ['毋', 'do not'],
  ['比', 'compare'], ['毛', 'fur; hair'], ['氏', 'clan'], ['气', 'steam; air'],
  ['水', 'water'], ['火', 'fire'], ['爪', 'claw'], ['父', 'father'],
  ['爻', 'mix; trigram lines'], ['爿', 'half tree trunk; bed'], ['片', 'slice'], ['牙', 'fang'],
  ['牛', 'cow; ox'], ['犬', 'dog'], ['玄', 'profound; dark'], ['玉', 'jade; king'],
  ['瓜', 'melon'], ['瓦', 'tile'], ['甘', 'sweet'], ['生', 'life; birth'],
  ['用', 'use'], ['田', 'field'], ['疋', 'bolt of cloth'], ['疒', 'sickness'],
  ['癶', 'dotted tent; footsteps'], ['白', 'white'], ['皮', 'skin'], ['皿', 'dish'],
  ['目', 'eye'], ['矛', 'spear; lance'], ['矢', 'arrow'], ['石', 'stone'],
  ['示', 'spirit; altar'], ['禸', 'track'], ['禾', 'grain'], ['穴', 'cave; hole'],
  ['立', 'stand'], ['竹', 'bamboo'], ['米', 'rice'], ['糸', 'silk; thread'],
  ['缶', 'jar'], ['网', 'net'], ['羊', 'sheep'], ['羽', 'feather; wing'],
  ['老', 'old'], ['而', 'and; beard'], ['耒', 'plow'], ['耳', 'ear'],
  ['聿', 'brush'], ['肉', 'meat; flesh'], ['臣', 'minister; official'], ['自', 'self'],
  ['至', 'arrive'], ['臼', 'mortar'], ['舌', 'tongue'], ['舛', 'oppose; contrary'],
  ['舟', 'boat'], ['艮', 'stopping; limit'], ['色', 'color'], ['艸', 'grass'],
  ['虍', 'tiger stripes'], ['虫', 'insect'], ['血', 'blood'], ['行', 'walk enclosure; go'],
  ['衣', 'clothes'], ['襾', 'cover; west'], ['見', 'see'], ['角', 'horn'],
  ['言', 'speech; words'], ['谷', 'valley'], ['豆', 'bean'], ['豕', 'pig'],
  ['豸', 'badger; cat-like beast'], ['貝', 'shell; money'], ['赤', 'red'], ['走', 'run'],
  ['足', 'foot'], ['身', 'body'], ['車', 'cart; car'], ['辛', 'bitter'],
  ['辰', 'morning'], ['辵', 'walk; advance'], ['邑', 'city'], ['酉', 'wine; bird'],
  ['釆', 'distinguish'], ['里', 'village'], ['金', 'metal; gold'], ['長', 'long'],
  ['門', 'gate'], ['阜', 'mound; hill'], ['隶', 'slave; capture'], ['隹', 'short-tailed bird'],
  ['雨', 'rain'], ['靑', 'blue; green'], ['非', 'wrong; not'], ['面', 'face'],
  ['革', 'leather; hide'], ['韋', 'tanned leather'], ['韭', 'leek'], ['音', 'sound'],
  ['頁', 'leaf; head; page'], ['風', 'wind'], ['飛', 'fly'], ['食', 'eat; food'],
  ['首', 'head; neck'], ['香', 'fragrance'], ['馬', 'horse'], ['骨', 'bone'],
  ['高', 'tall; high'], ['髟', 'long hair'], ['鬥', 'fight'], ['鬯', 'sacrificial wine'],
  ['鬲', 'cauldron; tripod'], ['鬼', 'ghost; demon'], ['魚', 'fish'], ['鳥', 'bird'],
  ['鹵', 'salt'], ['鹿', 'deer'], ['麥', 'wheat'], ['麻', 'hemp'],
  ['黃', 'yellow'], ['黍', 'millet'], ['黑', 'black'], ['黹', 'embroidery; needlework'],
  ['黽', 'frog; toad'], ['鼎', 'tripod; cauldron'], ['鼓', 'drum'], ['鼠', 'rat; mouse'],
  ['鼻', 'nose'], ['齊', 'even; equal'], ['齒', 'tooth'], ['龍', 'dragon'],
  ['龜', 'turtle'], ['龠', 'flute'],
]

// [glyph, English gloss, readings]. Order = the standard grade-1 kyōiku list.
const KANJI = [
  ['一', 'one', 'いち いつ ひと.つ'],
  ['二', 'two', 'に ふた.つ'],
  ['三', 'three', 'さん み.つ'],
  ['四', 'four', 'し よん よ.つ'],
  ['五', 'five', 'ご いつ.つ'],
  ['六', 'six', 'ろく む.つ'],
  ['七', 'seven', 'しち なな.つ'],
  ['八', 'eight', 'はち や.つ'],
  ['九', 'nine', 'きゅう く ここの.つ'],
  ['十', 'ten', 'じゅう とお'],
  ['百', 'hundred', 'ひゃく'],
  ['千', 'thousand', 'せん ち'],
  ['上', 'above; up', 'じょう うえ あ.げる のぼ.る'],
  ['下', 'below; down', 'か げ した さ.げる くだ.る'],
  ['左', 'left', 'さ ひだり'],
  ['右', 'right', 'う ゆう みぎ'],
  ['中', 'middle; inside', 'ちゅう なか'],
  ['大', 'big', 'だい たい おお.きい'],
  ['小', 'small', 'しょう ちい.さい こ'],
  ['月', 'moon; month', 'げつ がつ つき'],
  ['日', 'day; sun', 'にち じつ ひ か'],
  ['年', 'year', 'ねん とし'],
  ['早', 'early; fast', 'そう はや.い'],
  ['木', 'tree; wood', 'もく ぼく き'],
  ['林', 'woods; grove', 'りん はやし'],
  ['山', 'mountain', 'さん やま'],
  ['川', 'river', 'せん かわ'],
  ['土', 'earth; soil', 'ど と つち'],
  ['空', 'sky; empty', 'くう そら あ.く から'],
  ['田', 'rice field; field', 'でん た'],
  ['天', 'heaven; sky', 'てん あま'],
  ['生', 'life; birth; raw', 'せい しょう い.きる う.まれる なま'],
  ['花', 'flower', 'か はな'],
  ['草', 'grass', 'そう くさ'],
  ['虫', 'insect', 'ちゅう むし'],
  ['犬', 'dog', 'けん いぬ'],
  ['人', 'person', 'じん にん ひと'],
  ['名', 'name', 'めい みょう な'],
  ['女', 'woman', 'じょ にょ おんな め'],
  ['男', 'man', 'だん なん おとこ'],
  ['子', 'child', 'し す こ'],
  ['目', 'eye', 'もく ま め'],
  ['耳', 'ear', 'じ みみ'],
  ['口', 'mouth', 'こう く くち'],
  ['手', 'hand', 'しゅ て'],
  ['足', 'foot; leg; suffice', 'そく あし た.りる'],
  ['見', 'see', 'けん み.る'],
  ['音', 'sound', 'おん いん おと ね'],
  ['力', 'power; strength', 'りょく りき ちから'],
  ['気', 'spirit; energy', 'き け'],
  ['円', 'circle; yen', 'えん まる.い'],
  ['入', 'enter', 'にゅう い.る はい.る'],
  ['出', 'exit; go out', 'しゅつ で.る だ.す'],
  ['立', 'stand', 'りつ た.つ'],
  ['休', 'rest', 'きゅう やす.む'],
  ['先', 'previous; ahead', 'せん さき'],
  ['夕', 'evening', 'せき ゆう'],
  ['本', 'book; origin; main', 'ほん もと'],
  ['文', 'writing; sentence', 'ぶん もん ふみ'],
  ['字', 'character; letter', 'じ あざ'],
  ['学', 'study; learning', 'がく まな.ぶ'],
  ['校', 'school', 'こう'],
  ['村', 'village', 'そん むら'],
  ['町', 'town', 'ちょう まち'],
  ['森', 'forest', 'しん もり'],
  ['正', 'correct', 'せい しょう ただ.しい まさ'],
  ['水', 'water', 'すい みず'],
  ['火', 'fire', 'か ひ'],
  ['玉', 'ball; jewel', 'ぎょく たま'],
  ['王', 'king', 'おう'],
  ['石', 'stone', 'せき こく いし'],
  ['竹', 'bamboo', 'ちく たけ'],
  ['糸', 'thread', 'し いと'],
  ['貝', 'shellfish; shell', 'かい'],
  ['車', 'car; wheel', 'しゃ くるま'],
  ['金', 'gold; money; metal', 'きん こん かね'],
  ['雨', 'rain', 'う あめ'],
  ['赤', 'red', 'せき あか.い'],
  ['青', 'blue; green', 'せい あお.い'],
  ['白', 'white', 'はく びゃく しろ.い しら'],
]

function writeJson(name, rows) {
  const path = fileURLToPath(new URL(`./${name}.json`, import.meta.url))
  writeFileSync(path, JSON.stringify(rows, null, 2) + '\n')
  console.log(`wrote ${path} (${rows.length} rows)`)
}

writeJson(
  'radicals',
  RADICALS.map(([prompt, answer], i) => ({
    prompt,
    answer,
    tags: ['kangxi', `kangxi-${i + 1}`],
  })),
)

writeJson(
  'kanji-grade1',
  KANJI.map(([prompt, gloss, readings]) => ({
    prompt,
    answer: `${gloss} (${readings})`,
    tags: ['grade-1', 'kyoiku'],
  })),
)
