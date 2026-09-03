import { describe, expect, it } from 'vitest'
import { applyReview, emptyCard, makeFsrs } from './fsrs'

const BASE = { targetRetention: 0.9, maximumInterval: 365 }

// A real optimizer output — deliberately different from the ts-fsrs defaults.
const WEIGHTS = [
  0.6099, 0.799, 0.964, 1.2127, 6.5297, 0.624, 3.0537, 0.049, 1.6611, 0.3714,
  0.5849, 1.7017, 0.0177, 0.5069, 1.8376, 0.568, 1.7134, 0.5265, 0.0895, 0.0773,
  0.1,
]

/** Schedule two good reviews a day apart and return the resulting due time. */
function twoGoodReviews(config: Parameters<typeof makeFsrs>[0]): number {
  const f = makeFsrs(config)
  let card = emptyCard(0)
  card = applyReview(f, card, 0, 3)
  card = applyReview(f, card, 86_400_000, 3)
  return card.due.getTime()
}

describe('makeFsrs', () => {
  it('treats null / absent weights as the defaults', () => {
    expect(twoGoodReviews(BASE)).toBe(twoGoodReviews({ ...BASE, fsrsWeights: null }))
  })

  it('uses the trained weights when given', () => {
    expect(twoGoodReviews({ ...BASE, fsrsWeights: WEIGHTS })).not.toBe(
      twoGoodReviews(BASE),
    )
  })

  it('is deterministic with trained weights (fuzz stays off)', () => {
    const a = twoGoodReviews({ ...BASE, fsrsWeights: WEIGHTS })
    const b = twoGoodReviews({ ...BASE, fsrsWeights: [...WEIGHTS] })
    expect(a).toBe(b)
  })
})
