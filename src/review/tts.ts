import { isKana, isKanji } from 'wanakana'
import type { Card } from '../db'

// Anki furigana notation `漢字[かな]` — speak the reading, which a voice renders
// unambiguously, and drop the brackets. Mirrors src/review/furigana.ts.
const FURIGANA = / ?([^\s>[\]]+?)\[([^[\]]+?)\]/g

/**
 * The card's Japanese-bearing side as speakable plain text, or null when the
 * card has nothing Japanese to pronounce. The prompt wins over the answer, so a
 * forward (JP → meaning) card speaks its prompt and a reverse card its answer.
 */
export function speechText(
  card: Pick<Card, 'promptText' | 'answerRaw'>,
): string | null {
  for (const html of [card.promptText, card.answerRaw]) {
    const text = toPlain(html)
    if ([...text].some((ch) => isKana(ch) || isKanji(ch))) return text
  }
  return null
}

function toPlain(html: string): string {
  const text =
    new DOMParser().parseFromString(html, 'text/html').body.textContent ?? ''
  return text
    .replace(FURIGANA, (whole, _base: string, reading: string) =>
      isKana(reading) ? reading : whole,
    )
    .replace(/\s+/g, ' ')
    .trim()
}

/** The first installed Japanese voice in `voices`, or null. */
export function pickJapaneseVoice(
  voices: SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  return voices.find((v) => v.lang.toLowerCase().startsWith('ja')) ?? null
}

/**
 * The installed Japanese `speechSynthesis` voice, or null when speech synthesis
 * is unavailable (older browsers, jsdom) or no Japanese voice is installed.
 */
export function japaneseVoice(): SpeechSynthesisVoice | null {
  const synth: SpeechSynthesis | undefined = globalThis.speechSynthesis
  return synth ? pickJapaneseVoice(synth.getVoices()) : null
}

/**
 * Speak `text` with the installed Japanese voice. A no-op — and never throws —
 * when speech synthesis is unavailable, no Japanese voice is installed, or
 * `text` is empty.
 */
export function speak(text: string): void {
  const synth: SpeechSynthesis | undefined = globalThis.speechSynthesis
  const Utterance: typeof SpeechSynthesisUtterance | undefined =
    globalThis.SpeechSynthesisUtterance
  const voice = japaneseVoice()
  if (!synth || !Utterance || !voice || !text) return
  synth.cancel()
  const u = new Utterance(text)
  u.voice = voice
  u.lang = voice.lang
  synth.speak(u)
}

/** Stop any in-progress utterance (moving to the next card, ending a session). */
export function stopSpeaking(): void {
  globalThis.speechSynthesis?.cancel()
}
