import { State } from 'ts-fsrs'
import type { Scheduler, Settings } from '../db'

export type CardStatus =
  | 'new'
  | 'learning'
  | 'review'
  | 'mastered'
  | 'suspended'
  | 'leech'

/**
 * The badge for one card in the deck browser (G2), from its `scheduler` row
 * (absent for a never-studied card) and the leech threshold in `settings`.
 *
 * Precedence: a never-studied card is always `new`; then the exception flags —
 * `suspended` wins over everything, then `leech` (`lapses >= leechThreshold`) —
 * then the positive `mastered` state, then the FSRS learning/review state.
 */
export function cardStatus(
  scheduler: Scheduler | undefined,
  settings: Pick<Settings, 'leechThreshold'>,
): CardStatus {
  if (!scheduler) return 'new'
  if (scheduler.suspended) return 'suspended'
  if (scheduler.lapses >= settings.leechThreshold) return 'leech'
  if (scheduler.mastered) return 'mastered'
  if (scheduler.state === State.Learning || scheduler.state === State.Relearning)
    return 'learning'
  return 'review'
}
