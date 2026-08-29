import { isKanji } from 'wanakana'
import { hasStrokeOrder } from '../content/kanjivg'
import type { Card } from '../db'

/**
 * The distinct kanji on the card's Japanese side that have a vendored KanjiVG
 * stroke-order diagram (D5). The prompt side wins over the answer — mirrors
 * {@link speechText} — so a forward (kanji → meaning) card diagrams its prompt
 * and a reverse card its answer. Empty when there's nothing to show.
 */
export function strokeOrderKanji(
  card: Pick<Card, 'promptText' | 'answerRaw'>,
): string[] {
  for (const html of [card.promptText, card.answerRaw]) {
    const text =
      new DOMParser().parseFromString(html, 'text/html').body.textContent ?? ''
    const kanji = [...new Set(text)].filter(isKanji)
    if (kanji.length) return kanji.filter(hasStrokeOrder)
  }
  return []
}
