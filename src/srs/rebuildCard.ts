import {
  db,
  DEFAULT_SETTINGS,
  type LearnLangDB,
  type ReviewLog,
  type Settings,
} from '../db'
import { applyReview, emptyCard, makeFsrs } from './fsrs'

/**
 * A canonical total order over review events. Sorting by this before folding
 * makes replay deterministic even when events arrive out of order or share a
 * timestamp (`ts` is only millisecond-precise, and P2P sync merges logs from
 * several devices). Also used by E1's optimizer to order each card's history.
 */
export function canonicalOrder(a: ReviewLog, b: ReviewLog): number {
  if (a.ts !== b.ts) return a.ts - b.ts
  if (a.deviceId !== b.deviceId) return a.deviceId < b.deviceId ? -1 : 1
  if (a.seq !== b.seq) return a.seq - b.seq
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid]
}

async function loadSettings(database: LearnLangDB): Promise<Settings> {
  return (
    (await database.settings.get('singleton')) ?? {
      id: 'singleton',
      ...DEFAULT_SETTINGS,
    }
  )
}

/**
 * Recompute a card's `scheduler` row by folding its entire `reviewLog` history
 * through FSRS from an empty card. Events are first deduplicated by `id` and
 * put in {@link canonicalOrder}, so the result is a pure function of the set of
 * events — the basis for undo, stats, and conflict-free P2P merge.
 *
 * With no events left (e.g. after undoing the only review) the scheduler row is
 * deleted and the card goes back to being "new".
 *
 * `database` defaults to the app singleton; P2P sync (Part C) passes a peer's
 * own `LearnLangDB` so it can refold cards in that database.
 */
export async function rebuildCard(
  cardId: string,
  database: LearnLangDB = db,
): Promise<void> {
  const rows = await database.reviewLog.where('cardId').equals(cardId).toArray()
  const events = [...new Map(rows.map((r) => [r.id, r])).values()]
    // `cram` reviews are recorded for stats only — they never move the schedule.
    .filter((r) => r.source !== 'cram')
    .sort(canonicalOrder)

  // Suspension is sticky user state, not derived from the log — carry it across.
  const suspended = (await database.scheduler.get(cardId))?.suspended ?? false

  if (events.length === 0) {
    await database.scheduler.delete(cardId)
    return
  }

  const settings = await loadSettings(database)
  const f = makeFsrs(settings)
  let card = emptyCard(events[0].ts)
  for (const ev of events) {
    card = applyReview(f, card, ev.ts, ev.grade)
  }

  await database.scheduler.put({
    cardId,
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    state: card.state,
    reps: card.reps,
    lapses: card.lapses,
    lastReviewTs: card.last_review?.getTime() ?? events[events.length - 1].ts,
    medianLatencyMs: median(events.map((e) => e.latencyMs)),
    mastered: card.stability >= settings.masteryStabilityDays,
    suspended,
  })
}

/**
 * Refold every card's `scheduler` row. Used after a settings change that
 * affects scheduling (`targetRetention`, `maximumInterval`,
 * `masteryStabilityDays`) or after a backup merge that added events.
 */
export async function rebuildAllCards(): Promise<void> {
  const ids = (await db.card.toCollection().primaryKeys()) as string[]
  for (const id of ids) await rebuildCard(id)
}
