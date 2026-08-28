import { describe, expect, it } from 'vitest'
import { requeue } from './requeue'

describe('requeue', () => {
  it('reinserts the card ~gap positions after the current one', () => {
    const q = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
    // answered index 0 ("a"); default gap 5 → reappears at position 6
    expect(requeue(q, 0, 'a')).toEqual([
      'a', 'b', 'c', 'd', 'e', 'f', 'a', 'g', 'h',
    ])
  })

  it('clamps to the end when the queue is nearly finished', () => {
    const q = ['a', 'b', 'c']
    expect(requeue(q, 1, 'b')).toEqual(['a', 'b', 'c', 'b'])
  })

  it('does not mutate the input', () => {
    const q = ['a', 'b']
    requeue(q, 0, 'a')
    expect(q).toEqual(['a', 'b'])
  })
})
