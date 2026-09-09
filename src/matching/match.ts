import { isKana, toKana, toRomaji } from 'wanakana'
import { levenshtein } from './levenshtein'
import { normalize } from './normalize'

export interface MatchResult {
  /** the typed answer counts as right */
  correct: boolean
  /** right, but only after diacritic / typo / romaji tolerance — worth flagging */
  fuzzy: boolean
}

/**
 * Decide whether `input` answers a card. `acceptedAnswers` is normally the
 * output of {@link deriveAcceptedAnswers}, but every value is re-normalised
 * here so a caller may also pass raw field text.
 *
 * - normalised exact hit → correct, not fuzzy
 * - within Levenshtein `max(1, floor(len / 6))` of an accepted answer → correct, fuzzy
 *   (skipped when `opts.strict` — e.g. kana rōmaji decks, where "su" and "so"
 *   are both real answers a single edit apart)
 * - accepted answer is kana → also accept its romaji (either direction) → correct, not fuzzy
 * - empty input, or nothing matched → not correct
 */
export function match(
  input: string,
  acceptedAnswers: string[],
  opts: { strict?: boolean } = {},
): MatchResult {
  const normalizedInput = normalize(input)
  if (!normalizedInput) return { correct: false, fuzzy: false }

  const accepted = acceptedAnswers
    .map((answer) => normalize(answer))
    .filter(Boolean)
  if (accepted.length === 0) return { correct: false, fuzzy: false }

  if (accepted.includes(normalizedInput)) return { correct: true, fuzzy: false }

  for (const answer of accepted) {
    if (opts.strict) break
    const tolerance = Math.max(1, Math.floor(answer.length / 6))
    if (levenshtein(normalizedInput, answer) <= tolerance) {
      return { correct: true, fuzzy: true }
    }
  }

  for (const answer of accepted) {
    if (
      isKana(answer) &&
      (toKana(normalizedInput) === answer || toRomaji(answer) === normalizedInput)
    ) {
      return { correct: true, fuzzy: false }
    }
  }

  return { correct: false, fuzzy: false }
}
