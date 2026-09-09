import { isKana, isKanji } from 'wanakana'
import type { Card } from '../db'

// Anki furigana notation `漢字[かな]` — keep the base word, drop the reading.
// Mirrors src/review/furigana.ts / speechText, but takes the base, not the kana.
const FURIGANA = / ?([^\s>[\]]+?)\[([^[\]]+?)\]/g

function toPlain(html: string): string {
  const text =
    new DOMParser().parseFromString(html, 'text/html').body.textContent ?? ''
  return text.replace(FURIGANA, (whole, base: string, reading: string) =>
    isKana(reading) ? base : whole,
  )
}

/**
 * The word to look an example sentence up by: the first run of Japanese
 * characters on the card. The prompt side wins over the answer — like
 * {@link import('./strokeOrder').strokeOrderKanji} and
 * {@link import('./tts').speechText} — so a forward (JP → meaning) card keys off
 * its prompt and a reverse card off its answer. Null when neither side has any.
 */
export function exampleHeadword(
  card: Pick<Card, 'promptText' | 'answerRaw'>,
): string | null {
  for (const html of [card.promptText, card.answerRaw]) {
    let run = ''
    for (const ch of toPlain(html)) {
      if (isKana(ch) || isKanji(ch)) run += ch
      else if (run) break
    }
    if (run) return run
  }
  return null
}
