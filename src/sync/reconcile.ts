import type { Deck, ReviewLog } from '../db'
import type { SyncMessage } from './messages'

export interface LocalState {
  reviewLog: ReviewLog[]
  decks: Deck[]
}

export interface ReconcileResult {
  /** The full merged review log, deduplicated by `id`. */
  reviewLog: ReviewLog[]
  /** The full merged deck set after last-write-wins. */
  decks: Deck[]
  /** Events not previously held locally — the caller appends these. */
  addedEvents: ReviewLog[]
  /** Decks that are new or that the peer's copy superseded — the caller `put`s these. */
  changedDecks: Deck[]
  /** Cards that gained at least one event and must be refolded. */
  affectedCardIds: string[]
  /** Highest `seq` seen per `deviceId` across the merged log. */
  cursors: Record<string, number>
}

/** Highest `seq` per `deviceId` — the "how far have I seen you" cursor a peer needs. */
export function cursorsOf(rows: ReviewLog[]): Record<string, number> {
  const cursors: Record<string, number> = {}
  for (const row of rows) {
    if (row.seq > (cursors[row.deviceId] ?? 0)) cursors[row.deviceId] = row.seq
  }
  return cursors
}

/** Later `updatedAt` wins; a `deviceId` string comparison breaks a tie. */
function supersedes(incoming: Deck, current: Deck): boolean {
  return incoming.updatedAt !== current.updatedAt
    ? incoming.updatedAt > current.updatedAt
    : incoming.deviceId > current.deviceId
}

/**
 * Merge a peer's messages into the local content. Pure — reads nothing, writes
 * nothing; the caller persists the {@link ReconcileResult} and refolds every
 * `affectedCardIds` entry.
 *
 * - `reviewLog` is append-only, so a union by `id` is conflict-free.
 * - `deck` rows are mutable; they reconcile last-write-wins by `updatedAt`.
 * - `Hello` / `DeckContent` messages are ignored here — the session handles them.
 */
export function reconcile(
  local: LocalState,
  messages: SyncMessage[],
): ReconcileResult {
  const eventById = new Map(local.reviewLog.map((row) => [row.id, row]))
  const addedEvents: ReviewLog[] = []
  const deckById = new Map(local.decks.map((deck) => [deck.id, deck]))
  const changedDecks: Deck[] = []

  for (const message of messages) {
    if (message.type === 'events') {
      for (const row of message.rows) {
        if (eventById.has(row.id)) continue
        eventById.set(row.id, row)
        addedEvents.push(row)
      }
    } else if (message.type === 'records') {
      for (const deck of message.decks) {
        const current = deckById.get(deck.id)
        if (current && !supersedes(deck, current)) continue
        deckById.set(deck.id, deck)
        changedDecks.push(deck)
      }
    }
  }

  const reviewLog = [...eventById.values()]
  return {
    reviewLog,
    decks: [...deckById.values()],
    addedEvents,
    changedDecks,
    affectedCardIds: [...new Set(addedEvents.map((row) => row.cardId))],
    cursors: cursorsOf(reviewLog),
  }
}
