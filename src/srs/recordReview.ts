import Dexie from 'dexie'
import { nanoid } from 'nanoid'
import { db, type Grade, type ReviewSource } from '../db'
import { rebuildCard } from './rebuildCard'

export interface RecordReviewInput {
  cardId: string
  answerText: string
  correct: boolean
  fuzzy: boolean
  latencyMs: number
  grade: Grade
  source: ReviewSource
}

/** The next per-device sequence number (monotonic, gap-free per device). */
async function nextSeq(deviceId: string): Promise<number> {
  const last = await db.reviewLog
    .where('[deviceId+seq]')
    .between([deviceId, Dexie.minKey], [deviceId, Dexie.maxKey])
    .last()
  return (last?.seq ?? 0) + 1
}

/**
 * Append one immutable review event to `reviewLog`, then refold the card's
 * `scheduler` row from it. This is the only way review state changes.
 */
export async function recordReview(input: RecordReviewInput): Promise<void> {
  const [meta, card] = await Promise.all([
    db.meta.get('singleton'),
    db.card.get(input.cardId),
  ])
  if (!card) throw new Error(`recordReview: unknown card ${input.cardId}`)
  const deviceId = meta?.deviceId ?? 'unknown'

  await db.transaction('rw', db.reviewLog, async () => {
    await db.reviewLog.add({
      id: nanoid(),
      cardId: input.cardId,
      deckId: card.deckId,
      ts: Date.now(),
      deviceId,
      seq: await nextSeq(deviceId),
      answerText: input.answerText,
      correct: input.correct,
      fuzzy: input.fuzzy,
      latencyMs: input.latencyMs,
      grade: input.grade,
      source: input.source,
    })
  })

  await rebuildCard(input.cardId)
}
