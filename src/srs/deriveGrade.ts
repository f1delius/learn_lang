import type { Grade } from '../db'

export interface SpeedConfig {
  /** answers faster than this are "easy" (settings.speedFastMs) */
  speedFastMs: number
  /** answers slower than this are "hard" (settings.speedSlowMs) */
  speedSlowMs: number
}

export interface CardSpeedStats {
  /** how many times this card has been reviewed (scheduler.reps) */
  reps: number
  /** scheduler.medianLatencyMs — 0 until the card has any history */
  medianLatencyMs: number
}

export interface AnswerOutcome {
  correct: boolean
  fuzzy: boolean
  latencyMs: number
}

/** Once a card has this many reviews, its own median latency starts to matter. */
const BLEND_START_REPS = 5
/** ...and by this many reviews the caps are fully personalised. */
const BLEND_FULL_REPS = 15
const FAST_MEDIAN_FACTOR = 0.6
const SLOW_MEDIAN_FACTOR = 1.8

/**
 * The fast/slow latency thresholds for a card. New cards use the global
 * settings; once a card has ≥5 reviews the thresholds blend linearly toward
 * `0.6× / 1.8×` its own median answer time, reaching that fully at 15 reviews.
 */
export function speedCaps(
  stats: CardSpeedStats,
  config: SpeedConfig,
): { fastCap: number; slowCap: number } {
  const { speedFastMs, speedSlowMs } = config
  if (stats.reps < BLEND_START_REPS || stats.medianLatencyMs <= 0) {
    return { fastCap: speedFastMs, slowCap: speedSlowMs }
  }
  const t = Math.min(
    1,
    (stats.reps - BLEND_START_REPS) / (BLEND_FULL_REPS - BLEND_START_REPS),
  )
  const lerp = (from: number, to: number) => from + t * (to - from)
  return {
    fastCap: lerp(speedFastMs, FAST_MEDIAN_FACTOR * stats.medianLatencyMs),
    slowCap: lerp(speedSlowMs, SLOW_MEDIAN_FACTOR * stats.medianLatencyMs),
  }
}

/**
 * Turn an answer's correctness and speed into an FSRS rating (no grade buttons):
 * - wrong → 1 (Again)
 * - right but fuzzy, or slower than `slowCap` → 2 (Hard)
 * - right and faster than `fastCap` → 4 (Easy)
 * - right, normal speed → 3 (Good)
 */
export function deriveGrade(
  outcome: AnswerOutcome,
  stats: CardSpeedStats,
  config: SpeedConfig,
): Grade {
  if (!outcome.correct) return 1
  const { fastCap, slowCap } = speedCaps(stats, config)
  if (outcome.fuzzy || outcome.latencyMs > slowCap) return 2
  if (outcome.latencyMs < fastCap) return 4
  return 3
}
