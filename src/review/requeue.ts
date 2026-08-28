/**
 * Reinsert `card` roughly `gap` cards after the current position, so a lapsed
 * card (grade 1 / "Again") comes back later in the same session instead of
 * immediately. Clamps to the end of the queue.
 *
 * `index` is the position just answered; the next card to show is `index + 1`,
 * so the earliest the card can reappear is `index + 1 + gap`.
 */
export function requeue<T>(
  queue: T[],
  index: number,
  card: T,
  gap = 5,
): T[] {
  const next = [...queue]
  const at = Math.min(next.length, index + 1 + gap)
  next.splice(at, 0, card)
  return next
}
