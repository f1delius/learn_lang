import { normalize } from '../matching'

/**
 * Build the options for a multiple-choice prompt (B3): the card's own raw answer
 * plus up to `count - 1` distractors sampled from `pool` (other cards' raw
 * answers in the same deck), then shuffled.
 *
 * Distractors are deduped by {@link normalize}d form and never share that form
 * with the correct answer, so exactly one option is right. Fewer than `count`
 * options come back only when the pool has too few distinct answers.
 */
export function buildChoices(
  answerRaw: string,
  pool: string[],
  count = 4,
  rand: () => number = Math.random,
): string[] {
  const taken = new Set<string>([normalize(answerRaw)])
  const distractors: string[] = []
  for (const candidate of shuffle(pool, rand)) {
    const key = normalize(candidate)
    if (!key || taken.has(key)) continue
    taken.add(key)
    distractors.push(candidate)
    if (distractors.length === count - 1) break
  }
  return shuffle([answerRaw, ...distractors], rand)
}

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
