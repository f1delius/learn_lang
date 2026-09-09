import { z } from 'zod'
import { db, DEFAULT_SETTINGS, SCHEMA_VERSION } from '../db'
import { rebuildAllCards } from '../srs'

const grade = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
])

export const deckSchema = z.object({
  id: z.string(),
  name: z.string(),
  sourceHash: z.string(),
  noteTypeName: z.string(),
  fieldNames: z.array(z.string()),
  mapping: z
    .object({
      promptFields: z.array(z.number()),
      answerFields: z.array(z.number()),
      reverse: z.boolean(),
    })
    .nullable(),
  newPerDay: z.number(),
  // Added in B3; older backups omit it.
  answerMode: z.union([z.literal('type'), z.literal('choice')]).default('type'),
  // Exact-match-only toggle; older backups omit it.
  strictMatch: z.boolean().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
  deviceId: z.string(),
})

export const noteSchema = z.object({
  id: z.string(),
  deckId: z.string(),
  ankiGuid: z.string(),
  fields: z.array(z.string()),
  tags: z.array(z.string()),
})

export const cardSchema = z.object({
  id: z.string(),
  noteId: z.string(),
  deckId: z.string(),
  direction: z.union([z.literal('fwd'), z.literal('rev')]),
  promptText: z.string(),
  answerRaw: z.string(),
  acceptedAnswers: z.array(z.string()),
})

export const reviewLogSchema = z.object({
  id: z.string(),
  cardId: z.string(),
  deckId: z.string(),
  ts: z.number(),
  deviceId: z.string(),
  seq: z.number(),
  answerText: z.string(),
  correct: z.boolean(),
  fuzzy: z.boolean(),
  latencyMs: z.number(),
  grade,
  source: z.union([
    z.literal('auto'),
    z.literal('override'),
    // Added in B5; older backups never have it.
    z.literal('cram'),
  ]),
})

const schedulerSchema = z.object({
  cardId: z.string(),
  due: z.number(),
  stability: z.number(),
  difficulty: z.number(),
  state: z.number(),
  reps: z.number(),
  lapses: z.number(),
  lastReviewTs: z.number(),
  medianLatencyMs: z.number(),
  mastered: z.boolean(),
  // Added in B5; older backups omit it.
  suspended: z.boolean().default(false),
})

export const settingsSchema = z.object({
  id: z.literal('singleton'),
  targetRetention: z.number(),
  maximumInterval: z.number(),
  masteryStabilityDays: z.number(),
  speedFastMs: z.number(),
  speedSlowMs: z.number(),
  // Added in B3; older backups omit them.
  speedFastMsChoice: z.number().default(DEFAULT_SETTINGS.speedFastMsChoice),
  speedSlowMsChoice: z.number().default(DEFAULT_SETTINGS.speedSlowMsChoice),
  // Added in B5; older backups omit them.
  leechThreshold: z.number().default(DEFAULT_SETTINGS.leechThreshold),
  autoSuspendLeeches: z.boolean().default(DEFAULT_SETTINGS.autoSuspendLeeches),
  // Added in D4; older backups omit it.
  speakOnReveal: z.boolean().default(DEFAULT_SETTINGS.speakOnReveal),
  // Added in F1; older backups omit it.
  teachNewCards: z.boolean().default(DEFAULT_SETTINGS.teachNewCards),
  // Added in F2; older backups omit it.
  showExamples: z.boolean().default(DEFAULT_SETTINGS.showExamples),
  // Added in E1; older backups omit it.
  fsrsWeights: z.array(z.number()).nullable().default(DEFAULT_SETTINGS.fsrsWeights),
  theme: z.union([z.literal('system'), z.literal('light'), z.literal('dark')]),
  lastBackupAt: z.number().nullable(),
})

const syncStateSchema = z.object({
  peerId: z.string(),
  // Added in C2; older backups omit them.
  secret: z.string().default(''),
  lastSeqSeen: z.number(),
  lastSyncedAt: z.number().nullable().default(null),
})

const mediaBlobSchema = z.object({
  deckId: z.string(),
  filename: z.string(),
  dataUri: z.string(),
})

const metaSchema = z.object({
  id: z.literal('singleton'),
  deviceId: z.string(),
  schemaVersion: z.number(),
})

export const backupSchema = z.object({
  format: z.literal('learn_lang-backup'),
  schemaVersion: z.number(),
  exportedAt: z.number(),
  data: z.object({
    deck: z.array(deckSchema),
    note: z.array(noteSchema),
    card: z.array(cardSchema),
    reviewLog: z.array(reviewLogSchema),
    scheduler: z.array(schedulerSchema),
    settings: z.array(settingsSchema),
    syncState: z.array(syncStateSchema),
    meta: z.array(metaSchema),
    // Added in B2; older backups omit it.
    mediaBlob: z.array(mediaBlobSchema).default([]),
  }),
})

export type BackupFile = z.infer<typeof backupSchema>
export type ImportMode = 'replace' | 'merge'

/** Serialise every store into one plain object for a downloadable JSON file. */
export async function exportBackup(): Promise<BackupFile> {
  const [
    deck,
    note,
    card,
    reviewLog,
    scheduler,
    settings,
    syncState,
    meta,
    mediaBlob,
  ] = await Promise.all([
    db.deck.toArray(),
    db.note.toArray(),
    db.card.toArray(),
    db.reviewLog.toArray(),
    db.scheduler.toArray(),
    db.settings.toArray(),
    db.syncState.toArray(),
    db.meta.toArray(),
    db.mediaBlob.toArray(),
  ])
  return {
    format: 'learn_lang-backup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    data: {
      deck,
      note,
      card,
      reviewLog,
      scheduler,
      settings,
      syncState,
      meta,
      mediaBlob,
    },
  }
}

/** Validate untrusted JSON as a {@link BackupFile}. Throws `ZodError` if not. */
export function parseBackup(json: unknown): BackupFile {
  return backupSchema.parse(json)
}

const CONTENT_TABLES = [
  db.deck,
  db.note,
  db.card,
  db.reviewLog,
  db.scheduler,
  db.settings,
  db.syncState,
  db.meta,
  db.mediaBlob,
]

/**
 * Load a validated backup.
 * - `replace`: wipe every store and load the file verbatim (device identity and
 *   all history become the file's).
 * - `merge`: union rows by primary key — `reviewLog` is append-only so this is
 *   conflict-free — keeping this device's `meta`/`scheduler`, then refold every
 *   card so scheduler state reflects the combined log.
 */
export async function importBackup(
  file: BackupFile,
  mode: ImportMode,
): Promise<void> {
  const d = file.data

  if (mode === 'replace') {
    await db.transaction('rw', CONTENT_TABLES, async () => {
      await Promise.all(CONTENT_TABLES.map((t) => t.clear()))
      await db.deck.bulkAdd(d.deck)
      await db.note.bulkAdd(d.note)
      await db.card.bulkAdd(d.card)
      await db.reviewLog.bulkAdd(d.reviewLog)
      await db.scheduler.bulkAdd(d.scheduler)
      await db.settings.bulkAdd(d.settings)
      await db.syncState.bulkAdd(d.syncState)
      await db.meta.bulkAdd(d.meta)
      await db.mediaBlob.bulkAdd(d.mediaBlob)
    })
    return
  }

  await db.transaction('rw', CONTENT_TABLES, async () => {
    await db.deck.bulkPut(d.deck)
    await db.note.bulkPut(d.note)
    await db.card.bulkPut(d.card)
    await db.reviewLog.bulkPut(d.reviewLog)
    await db.settings.bulkPut(d.settings)
    await db.syncState.bulkPut(d.syncState)
    await db.mediaBlob.bulkPut(d.mediaBlob)
  })
  await rebuildAllCards()
}
