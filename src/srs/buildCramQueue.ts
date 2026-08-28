import { db, type Card } from '../db'

/** Fisher–Yates, returns a new array. */
function shuffle<T>(items: T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Every card in `deckId` for a cram session — schedule and mastery ignored,
 * shuffled, at most one card per note. Suspended cards are still excluded.
 * Cram answers are logged with `source: 'cram'` and never touch `scheduler`.
 */
export async function buildCramQueue(deckId: string): Promise<Card[]> {
  const cards = await db.card.where('deckId').equals(deckId).toArray()
  const schedulers = await db.scheduler.bulkGet(cards.map((c) => c.id))
  const suspended = new Set<string>()
  for (const s of schedulers) if (s?.suspended) suspended.add(s.cardId)

  const seenNotes = new Set<string>()
  const queue: Card[] = []
  for (const c of shuffle(cards)) {
    if (suspended.has(c.id) || seenNotes.has(c.noteId)) continue
    seenNotes.add(c.noteId)
    queue.push(c)
  }
  return queue
}
