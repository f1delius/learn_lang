import * as Comlink from 'comlink'
import { db } from '../../db'
import { rebuildAllCards } from '../rebuildCard'
import { collectTrainingData } from './collectTrainingData'
import type { OptimizeWorkerApi } from './worker'

export { collectTrainingData } from './collectTrainingData'
export type { TrainingData } from './collectTrainingData'

/** FSRS needs a fair amount of history before a personal fit beats the defaults. */
export const MIN_REVIEWS_TO_OPTIMIZE = 1000

/** FSRS-6 has 21 weights. */
const FSRS6_WEIGHT_COUNT = 21

/** A well-formed FSRS-6 weight set: 21 finite numbers. */
export function isValidWeightSet(weights: readonly number[]): boolean {
  return (
    weights.length === FSRS6_WEIGHT_COUNT &&
    weights.every((w) => Number.isFinite(w))
  )
}

/**
 * The optimizer wasm imports a shared `WebAssembly.Memory`, which browsers only
 * grant on a cross-origin-isolated page (COOP + COEP response headers). The
 * plain static deploy can't send those; see the README for local serving.
 */
export function optimizerAvailable(): boolean {
  return (
    typeof globalThis !== 'undefined' && globalThis.crossOriginIsolated === true
  )
}

export class NotEnoughReviewsError extends Error {
  readonly have: number
  constructor(have: number) {
    super(
      `Optimizing needs ${MIN_REVIEWS_TO_OPTIMIZE} reviews; you have ${have}.`,
    )
    this.name = 'NotEnoughReviewsError'
    this.have = have
  }
}

export class OptimizerUnavailableError extends Error {
  constructor() {
    super('The optimizer needs a cross-origin-isolated page.')
    this.name = 'OptimizerUnavailableError'
  }
}

export interface OptimizeResult {
  weights: number[]
  reviewCount: number
  cardCount: number
}

/**
 * Train FSRS-6 weights on this device's `reviewLog` (in a worker), store them on
 * the `settings` singleton, and refold every card so the new schedule applies.
 */
export async function optimizeAndApply(): Promise<OptimizeResult> {
  if (!optimizerAvailable()) throw new OptimizerUnavailableError()

  const data = await collectTrainingData()
  if (data.reviewCount < MIN_REVIEWS_TO_OPTIMIZE) {
    throw new NotEnoughReviewsError(data.reviewCount)
  }

  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  })
  const remote = Comlink.wrap<OptimizeWorkerApi>(worker)
  let weights: number[]
  try {
    weights = await remote.optimize(
      Comlink.transfer(data, [
        data.cids.buffer,
        data.eases.buffer,
        data.ids.buffer,
        data.types.buffer,
      ]),
    )
  } finally {
    worker.terminate()
  }

  if (!isValidWeightSet(weights)) {
    throw new Error('The optimizer returned invalid parameters.')
  }

  await db.settings.update('singleton', { fsrsWeights: weights })
  await rebuildAllCards()
  return { weights, reviewCount: data.reviewCount, cardCount: data.cardCount }
}

/** Drop trained weights, returning to the `ts-fsrs` defaults, and refold. */
export async function resetToDefaultParameters(): Promise<void> {
  await db.settings.update('singleton', { fsrsWeights: null })
  await rebuildAllCards()
}
