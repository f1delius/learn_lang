import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  type Card as FsrsCard,
  type FSRS,
} from 'ts-fsrs'
import type { Grade } from '../db'

export type { FsrsCard }

export interface SchedulerConfig {
  targetRetention: number
  maximumInterval: number
  /** 21 FSRS-6 weights from E1's optimizer, or `null`/absent for the defaults. */
  fsrsWeights?: number[] | null
}

/**
 * A `ts-fsrs` instance configured from the user's settings. Fuzz stays off so
 * that replaying the same review history always yields the same schedule
 * (see {@link rebuildCard}) — this holds for both the default weights and the
 * per-device weights E1 trains.
 */
export function makeFsrs(config: SchedulerConfig): FSRS {
  return fsrs(
    generatorParameters({
      request_retention: config.targetRetention,
      maximum_interval: config.maximumInterval,
      enable_fuzz: false,
      ...(config.fsrsWeights ? { w: config.fsrsWeights } : {}),
    }),
  )
}

/** A fresh, never-reviewed card due at `ts`. */
export function emptyCard(ts: number): FsrsCard {
  return createEmptyCard(ts)
}

/**
 * Apply one review to `card` at time `ts`. `grade` is our 1–4 scale, which is
 * exactly Anki's / FSRS's `Rating` (1 Again, 2 Hard, 3 Good, 4 Easy).
 */
export function applyReview(
  f: FSRS,
  card: FsrsCard,
  ts: number,
  grade: Grade,
): FsrsCard {
  return f.next(card, ts, grade).card
}
