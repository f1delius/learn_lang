import { State } from 'ts-fsrs'
import { db } from '../db'
import { buildQueue } from '../srs'

export interface DeckStats {
  /** review cards due by `now` (not mastered) */
  due: number
  /** learning / relearning cards due by `now` */
  learning: number
  /** cards never studied (before the per-day cap) */
  fresh: number
  /** cards retired by stability */
  mastered: number
  /** cards parked out of the queue (leech / manual suspend) */
  suspended: number
  /** how many cards `buildQueue` would actually serve right now */
  toStudy: number
}

/** Counts for the Home screen: the current state of one deck as of `now`. */
export async function deckStats(deckId: string, now: number): Promise<DeckStats> {
  const cards = await db.card.where('deckId').equals(deckId).toArray()
  const schedulers = await db.scheduler.bulkGet(cards.map((c) => c.id))

  let due = 0
  let learning = 0
  let fresh = 0
  let mastered = 0
  let suspended = 0
  for (const s of schedulers) {
    if (!s) {
      fresh++
    } else if (s.suspended) {
      suspended++
    } else if (s.mastered) {
      mastered++
    } else if (s.due > now) {
      // scheduled, not due yet — not counted
    } else if (s.state === State.Learning || s.state === State.Relearning) {
      learning++
    } else {
      due++
    }
  }

  const toStudy = (await buildQueue(deckId, now)).length
  return { due, learning, fresh, mastered, suspended, toStudy }
}
