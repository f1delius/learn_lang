import { isKana } from 'wanakana'
import type { Card } from '../db'

/**
 * True when a card's expected answer is Japanese kana, so the answer box should
 * bind a wanakana IME (romaji → kana as you type). Mirrors the kana branch in
 * {@link match}, which already accepts romaji for a kana answer.
 */
export function wantsKanaInput(card: Pick<Card, 'acceptedAnswers'>): boolean {
  return card.acceptedAnswers.some((answer) => isKana(answer))
}
