import { State } from 'ts-fsrs'
import { db, type Card, type Scheduler } from '../db'

/** Mastered cards mostly leave the queue; this many may still trickle back per day. */
const MASTERY_TRICKLE_PER_DAY = 5

/**
 * The ordered list of cards to study in `deckId` as of `now`:
 *   1. learning / relearning cards due by `now` (earliest first)
 *   2. review cards due by `now` (earliest first)
 *   3. up to `deck.newPerDay` brand-new cards
 *   4. up to 5 mastered cards that happen to be due (occasional refresh)
 *
 * At most one card per note — siblings (e.g. a forward and its reverse) are
 * buried so they never appear in the same session.
 */
export async function buildQueue(deckId: string, now: number): Promise<Card[]> {
  const deck = await db.deck.get(deckId)
  if (!deck) return []

  const cards = await db.card.where('deckId').equals(deckId).toArray()
  const schedulers = await db.scheduler.bulkGet(cards.map((c) => c.id))
  const byCard = new Map<string, Scheduler>()
  for (const s of schedulers) if (s) byCard.set(s.cardId, s)

  const learning: Card[] = []
  const review: Card[] = []
  const fresh: Card[] = []
  const masteredDue: Card[] = []

  for (const c of cards) {
    const s = byCard.get(c.id)
    if (!s) {
      fresh.push(c)
    } else if (s.suspended) {
      continue
    } else if (s.due > now) {
      continue
    } else if (s.mastered) {
      masteredDue.push(c)
    } else if (s.state === State.Learning || s.state === State.Relearning) {
      learning.push(c)
    } else {
      review.push(c)
    }
  }

  const byDue = (a: Card, b: Card) => byCard.get(a.id)!.due - byCard.get(b.id)!.due
  learning.sort(byDue)
  review.sort(byDue)
  masteredDue.sort(byDue)

  const ordered = [
    ...learning,
    ...review,
    ...fresh.slice(0, deck.newPerDay),
    ...masteredDue.slice(0, MASTERY_TRICKLE_PER_DAY),
  ]

  const seenNotes = new Set<string>()
  const queue: Card[] = []
  for (const c of ordered) {
    if (seenNotes.has(c.noteId)) continue
    seenNotes.add(c.noteId)
    queue.push(c)
  }
  return queue
}
