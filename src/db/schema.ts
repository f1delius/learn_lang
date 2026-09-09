import Dexie, { type EntityTable, type Table } from 'dexie'
import { deriveAcceptedAnswers } from '../matching'

/**
 * Data model — see docs/IMPLEMENTATION_PLAN.md "Shared context 2 — Architecture".
 * Every store is declared here from Phase A1, even the ones later phases fill in.
 * `reviewLog` is the append-only source of truth; `scheduler` is a materialized
 * view folded from it.
 */

// Bumped to 2 in B2 for the `mediaBlob` store, to 3 in B3 for `answerMode` /
// choice speed caps, to 4 in B5 for leech suspension + cram, to 5 in C2 for the
// P2P pairing secret on `syncState`, to 6 in D4 for `speakOnReveal`, to 7 in E1
// for `fsrsWeights`, to 8 to re-derive `acceptedAnswers` after `[sound:…]`
// stripping, to 9 in F1 for `teachNewCards`, to 10 in F2 for `showExamples`.
// Stored on `meta` and in backups.
export const SCHEMA_VERSION = 10

export type Direction = 'fwd' | 'rev'
export type Grade = 1 | 2 | 3 | 4
/** `'cram'` reviews are logged for stats but skipped when folding the schedule (B5). */
export type ReviewSource = 'auto' | 'override' | 'cram'
export type ThemePref = 'system' | 'light' | 'dark'
/** How the learner answers a card in review — free text or pick-from-four (B3). */
export type AnswerMode = 'type' | 'choice'

export interface DeckMapping {
  promptFields: number[]
  answerFields: number[]
  reverse: boolean
}

export interface Deck {
  id: string
  name: string
  sourceHash: string
  noteTypeName: string
  fieldNames: string[]
  mapping: DeckMapping | null
  newPerDay: number
  answerMode: AnswerMode
  /** exact-match only — no fuzzy typo tolerance (good for kana rōmaji, where
   * every neighbour is one edit away). Absent / false = tolerant matching. */
  strictMatch?: boolean
  createdAt: number
  updatedAt: number
  deviceId: string
}

export interface Note {
  id: string
  deckId: string
  ankiGuid: string
  fields: string[]
  tags: string[]
}

export interface Card {
  id: string
  noteId: string
  deckId: string
  direction: Direction
  promptText: string
  answerRaw: string
  acceptedAnswers: string[]
}

export interface ReviewLog {
  id: string
  cardId: string
  deckId: string
  ts: number
  deviceId: string
  seq: number
  answerText: string
  correct: boolean
  fuzzy: boolean
  latencyMs: number
  grade: Grade
  source: ReviewSource
}

export interface Scheduler {
  cardId: string
  due: number
  stability: number
  difficulty: number
  state: number
  reps: number
  lapses: number
  lastReviewTs: number
  medianLatencyMs: number
  mastered: boolean
  /** Excluded from `buildQueue`. Set by hand or auto on becoming a leech (B5). */
  suspended: boolean
}
// Note: no deckId on `scheduler` (per plan). buildQueue joins via `card`.

export interface Settings {
  id: 'singleton'
  targetRetention: number
  maximumInterval: number
  masteryStabilityDays: number
  speedFastMs: number
  speedSlowMs: number
  /** Fast/slow caps for `answerMode: 'choice'` decks — picking is quicker than
   * typing, so these are tighter than `speedFastMs` / `speedSlowMs` (B3). */
  speedFastMsChoice: number
  speedSlowMsChoice: number
  /** A card is a leech once its `lapses` reach this many (B5). */
  leechThreshold: number
  /** When true, a card is auto-suspended the moment it becomes a leech (B5). */
  autoSuspendLeeches: boolean
  /** Speak the Japanese term via `speechSynthesis` when a card is revealed (D4). */
  speakOnReveal: boolean
  /** Show a brand-new card (prompt, answer, reading, stroke order) once before
   * its first quiz, so the first review is recall, not a cold guess (F1). */
  teachNewCards: boolean
  /** Show a Tanaka Corpus example sentence on reveal, when the dataset has been
   * downloaded and the card's word matches one (F2). */
  showExamples: boolean
  /** 21 FSRS-6 weights trained on this device's own `reviewLog` (E1). `null` =
   * use `ts-fsrs` defaults. Set by "Optimize scheduler" in Settings. */
  fsrsWeights: number[] | null
  theme: ThemePref
  lastBackupAt: number | null
}

/** One paired peer (C2). All rows a device holds share the same `secret` — the
 * pairing token both sides use to derive their `trystero` room. Before the first
 * successful handshake the host keeps a single placeholder row (`peerId` empty)
 * so the room can be rejoined across reloads; it is replaced by a real
 * peer-`deviceId` row once a peer completes a sync. */
export interface SyncState {
  peerId: string
  secret: string
  lastSeqSeen: number
  lastSyncedAt: number | null
}

/** An image from an imported `.apkg`, keyed by `[deckId, filename]` so the same
 * file referenced by two decks is stored per deck (B2). Kept as a ready-to-use
 * `data:` URI so review-time rendering is a plain string swap. */
export interface MediaBlob {
  deckId: string
  filename: string
  /** `data:<mime>;base64,…` — drop straight into an `<img src>`. */
  dataUri: string
}

export interface Meta {
  id: 'singleton'
  deviceId: string
  schemaVersion: number
}

export type LearnLangDB = Dexie & {
  deck: EntityTable<Deck, 'id'>
  note: EntityTable<Note, 'id'>
  card: EntityTable<Card, 'id'>
  reviewLog: EntityTable<ReviewLog, 'id'>
  scheduler: EntityTable<Scheduler, 'cardId'>
  settings: EntityTable<Settings, 'id'>
  syncState: EntityTable<SyncState, 'peerId'>
  meta: EntityTable<Meta, 'id'>
  mediaBlob: Table<MediaBlob, [string, string]>
}

export const DEFAULT_SETTINGS: Omit<Settings, 'id'> = {
  targetRetention: 0.9,
  maximumInterval: 365,
  masteryStabilityDays: 180,
  speedFastMs: 2500,
  speedSlowMs: 9000,
  speedFastMsChoice: 1200,
  speedSlowMsChoice: 5000,
  leechThreshold: 4,
  autoSuspendLeeches: false,
  speakOnReveal: true,
  teachNewCards: true,
  showExamples: true,
  fsrsWeights: null,
  theme: 'system',
  lastBackupAt: null,
}

export function defineSchema(db: Dexie): void {
  db.version(1).stores({
    deck: 'id, sourceHash, updatedAt',
    note: 'id, deckId, ankiGuid',
    card: 'id, noteId, deckId',
    reviewLog: 'id, cardId, deckId, ts, [deviceId+seq]',
    scheduler: 'cardId, due, mastered',
    settings: 'id',
    syncState: 'peerId',
    meta: 'id',
  })
  db.version(2).stores({
    mediaBlob: '[deckId+filename], deckId',
  })
  // B3: no store/index change — backfill new columns on existing rows.
  db.version(3)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table('settings')
        .toCollection()
        .modify((s: Settings) => {
          s.speedFastMsChoice ??= DEFAULT_SETTINGS.speedFastMsChoice
          s.speedSlowMsChoice ??= DEFAULT_SETTINGS.speedSlowMsChoice
        })
      await tx
        .table('deck')
        .toCollection()
        .modify((d: Deck) => {
          d.answerMode ??= 'type'
        })
    })
  // B5: no store/index change — backfill leech columns.
  db.version(4)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table('settings')
        .toCollection()
        .modify((s: Settings) => {
          s.leechThreshold ??= DEFAULT_SETTINGS.leechThreshold
          s.autoSuspendLeeches ??= DEFAULT_SETTINGS.autoSuspendLeeches
        })
      await tx
        .table('scheduler')
        .toCollection()
        .modify((s: Scheduler) => {
          s.suspended ??= false
        })
    })
  // C2: no store/index change — backfill the pairing columns on `syncState`.
  db.version(5)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table('syncState')
        .toCollection()
        .modify((s: SyncState) => {
          s.secret ??= ''
          s.lastSyncedAt ??= null
        })
    })
  // D4: no store/index change — backfill the pronunciation toggle.
  db.version(6)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table('settings')
        .toCollection()
        .modify((s: Settings) => {
          s.speakOnReveal ??= DEFAULT_SETTINGS.speakOnReveal
        })
    })
  // E1: no store/index change — backfill the trained-weights slot.
  db.version(7)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table('settings')
        .toCollection()
        .modify((s: Settings) => {
          s.fsrsWeights ??= null
        })
    })
  // Re-derive acceptedAnswers so Anki `[sound:…]` markup that used to leak into
  // the match set (making typed answers read as wrong) is dropped.
  db.version(8)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table('card')
        .toCollection()
        .modify((c: Card) => {
          c.acceptedAnswers = deriveAcceptedAnswers(c.answerRaw)
        })
    })
  // F1: no store/index change — backfill the teach-step toggle.
  db.version(9)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table('settings')
        .toCollection()
        .modify((s: Settings) => {
          s.teachNewCards ??= DEFAULT_SETTINGS.teachNewCards
        })
    })
  // F2: no store/index change — backfill the example-sentences toggle.
  db.version(10)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table('settings')
        .toCollection()
        .modify((s: Settings) => {
          s.showExamples ??= DEFAULT_SETTINGS.showExamples
        })
    })
}
