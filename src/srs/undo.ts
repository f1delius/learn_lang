import Dexie from 'dexie'
import { db } from '../db'
import { rebuildCard } from './rebuildCard'

/**
 * Undo the most recent review made *on this device*: delete its `reviewLog` row
 * (the highest local `seq`) and refold the affected card. Returns that card's
 * id, or `null` if this device has recorded no reviews.
 *
 * Only local events are touched, so undo can never remove a peer's history.
 */
export async function undoLastReview(): Promise<string | null> {
  const meta = await db.meta.get('singleton')
  const deviceId = meta?.deviceId ?? 'unknown'

  const last = await db.reviewLog
    .where('[deviceId+seq]')
    .between([deviceId, Dexie.minKey], [deviceId, Dexie.maxKey])
    .last()
  if (!last) return null

  await db.reviewLog.delete(last.id)
  await rebuildCard(last.cardId)
  return last.cardId
}
