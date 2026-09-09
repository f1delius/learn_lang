import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { db, type Card, type Deck } from '../db'
import { useReviewSession } from './useReviewSession'

const deck: Deck = {
  id: 'd1',
  name: 'D',
  sourceHash: 'h',
  noteTypeName: 'Basic',
  fieldNames: ['F', 'B'],
  mapping: { promptFields: [0], answerFields: [1], reverse: false },
  newPerDay: 20,
  answerMode: 'type',
  createdAt: 0,
  updatedAt: 0,
  deviceId: 'A',
}

function card(id: string): Card {
  return {
    id,
    noteId: `n${id}`,
    deckId: 'd1',
    direction: 'fwd',
    promptText: `P-${id}`,
    answerRaw: `a-${id}`,
    acceptedAnswers: [`a-${id}`],
  }
}

beforeEach(async () => {
  await db.transaction(
    'rw',
    [db.deck, db.card, db.reviewLog, db.scheduler, db.settings],
    async () => {
      await Promise.all([
        db.deck.clear(),
        db.card.clear(),
        db.reviewLog.clear(),
        db.scheduler.clear(),
      ])
      await db.deck.add(deck)
      await db.settings.update('singleton', { teachNewCards: true })
    },
  )
})

describe('useReviewSession — F1 teach phase', () => {
  it('starts a brand-new card in `teach`; learn() advances to `prompt`', async () => {
    await db.card.add(card('1'))
    const { result } = renderHook(() => useReviewSession('d1'))

    await waitFor(() => expect(result.current.phase).toBe('teach'))
    act(() => result.current.learn())
    expect(result.current.phase).toBe('prompt')
  })

  it('starts a card that already has a scheduler row straight in `prompt`', async () => {
    await db.card.add(card('1'))
    await db.scheduler.put({
      cardId: '1',
      due: Date.now() - 1000,
      stability: 1,
      difficulty: 5,
      state: 2,
      reps: 1,
      lapses: 0,
      lastReviewTs: Date.now() - 1000,
      medianLatencyMs: 1000,
      mastered: false,
      suspended: false,
    })
    const { result } = renderHook(() => useReviewSession('d1'))

    await waitFor(() => expect(result.current.phase).toBe('prompt'))
  })

  it('does not re-teach a card after a wrong answer + undo', async () => {
    await db.card.add(card('1'))
    const { result } = renderHook(() => useReviewSession('d1'))

    await waitFor(() => expect(result.current.phase).toBe('teach'))
    act(() => result.current.learn())

    await act(async () => {
      result.current.submit('wrong')
    })
    await waitFor(() => expect(result.current.phase).toBe('reveal'))
    await act(async () => {
      result.current.commit()
    })
    // one new card, answered wrong → requeued as the same card, not re-taught
    await waitFor(() => expect(result.current.phase).toBe('prompt'))

    await act(async () => {
      result.current.undo()
    })
    // undo re-folds the card back to no reviews; it returns to prompt, not teach
    await waitFor(() => expect(result.current.canUndo).toBe(false))
    expect(result.current.phase).toBe('prompt')
    expect(await db.reviewLog.count()).toBe(0)
    expect(await db.scheduler.count()).toBe(0)
  })

  it('skips the teach phase when teachNewCards is off', async () => {
    await db.settings.update('singleton', { teachNewCards: false })
    await db.card.add(card('1'))
    const { result } = renderHook(() => useReviewSession('d1'))

    await waitFor(() => expect(result.current.phase).toBe('prompt'))
  })
})
