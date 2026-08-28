import { z } from 'zod'
import {
  cardSchema,
  deckSchema,
  noteSchema,
  reviewLogSchema,
  settingsSchema,
} from '../backup/backup'

/**
 * Wire messages for the peer-to-peer sync handshake (Part C). Transport-agnostic:
 * Phase C1 exchanges these over an in-memory channel; C2/C3 carry the same
 * shapes over WebRTC. Every inbound message is `zod`-parsed before use — a peer
 * is not trusted to send well-formed data.
 */

/** Opening handshake: who I am, how far I've seen each device's log, and which
 * decks I already hold (so the peer sends full content only for decks I lack). */
export const helloMessage = z.object({
  type: z.literal('hello'),
  deviceId: z.string(),
  cursors: z.record(z.string(), z.number()),
  deckIds: z.array(z.string()),
  /** Set only on a Hello sent to answer another Hello. An echo draws no further
   * echo, so any `syncNow` (which sends one plain Hello) still ends with both
   * sides having exchanged cursors — needed for incremental sync in C2. */
  isEcho: z.boolean().optional(),
})

/** A batch of append-only review events the peer may be missing. */
export const eventsMessage = z.object({
  type: z.literal('events'),
  rows: z.array(reviewLogSchema),
})

/** Mutable records the peer already holds, reconciled last-write-wins.
 * `settings` is carried for a later phase — C1 does not apply it, because the
 * `settings` singleton has no `updatedAt` / `deviceId` to reconcile on yet. */
export const recordsMessage = z.object({
  type: z.literal('records'),
  decks: z.array(deckSchema),
  settings: settingsSchema.optional(),
})

/** The full content of one deck, sent once when the peer reports not having it. */
export const deckContentMessage = z.object({
  type: z.literal('deckContent'),
  deck: deckSchema,
  notes: z.array(noteSchema),
  cards: z.array(cardSchema),
})

export const syncMessage = z.discriminatedUnion('type', [
  helloMessage,
  eventsMessage,
  recordsMessage,
  deckContentMessage,
])

export type Hello = z.infer<typeof helloMessage>
export type Events = z.infer<typeof eventsMessage>
export type Records = z.infer<typeof recordsMessage>
export type DeckContent = z.infer<typeof deckContentMessage>
export type SyncMessage = z.infer<typeof syncMessage>
