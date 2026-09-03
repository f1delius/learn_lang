import { db } from '../../db'
import { canonicalOrder } from '../rebuildCard'

/**
 * `reviewLog` reshaped into the four parallel arrays `fsrs-browser`'s
 * `computeParametersAnki` expects — the same columns Anki's `revlog` table has.
 */
export interface TrainingData {
  /** `eases.length` — the number of reviews fed to the optimizer. */
  reviewCount: number
  /** Distinct cards those reviews belong to. */
  cardCount: number
  /** A synthetic per-card id (Anki uses the real card id only as a group key). */
  cids: BigInt64Array
  /** Ratings, 1–4. */
  eases: Uint8Array
  /** Review timestamps, epoch milliseconds. */
  ids: BigInt64Array
  /** Anki `revlog.type`: 0 = Learning, 1 = Review. */
  types: Uint8Array
}

const LEARNING = 0
const REVIEW = 1

/**
 * Build {@link TrainingData} from every non-`cram` review, grouped by card and
 * ordered within each card by {@link canonicalOrder}. The first review of a card
 * is tagged `Learning` and the rest `Review`; that is all `fsrs-rs`'s
 * `anki_to_fsrs` needs to keep the full history and bucket it into days.
 */
export async function collectTrainingData(): Promise<TrainingData> {
  const rows = (await db.reviewLog.toArray()).filter((r) => r.source !== 'cram')

  const byCard = new Map<string, typeof rows>()
  for (const r of rows) {
    const list = byCard.get(r.cardId)
    if (list) list.push(r)
    else byCard.set(r.cardId, [r])
  }

  const cids: bigint[] = []
  const eases: number[] = []
  const ids: bigint[] = []
  const types: number[] = []

  let nextCid = 1n
  for (const list of byCard.values()) {
    list.sort(canonicalOrder)
    const cid = nextCid++
    list.forEach((r, i) => {
      cids.push(cid)
      eases.push(r.grade)
      ids.push(BigInt(r.ts))
      types.push(i === 0 ? LEARNING : REVIEW)
    })
  }

  return {
    reviewCount: eases.length,
    cardCount: byCard.size,
    cids: BigInt64Array.from(cids),
    eases: Uint8Array.from(eases),
    ids: BigInt64Array.from(ids),
    types: Uint8Array.from(types),
  }
}
