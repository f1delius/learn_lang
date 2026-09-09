import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { db, type Card, type Deck } from '../db'
import { ReviewSession } from './ReviewSession'

const deckRow: Deck = {
  id: 'd1',
  name: 'Spanish',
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

const newCard: Card = {
  id: 'c1',
  noteId: 'n1',
  deckId: 'd1',
  direction: 'fwd',
  promptText: 'PROMPT-CAT',
  answerRaw: 'gato',
  acceptedAnswers: ['gato'],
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
      await db.deck.add(deckRow)
      await db.card.add(newCard)
      await db.settings.update('singleton', { teachNewCards: true })
    },
  )
})

describe('<ReviewSession> — F1 teach step', () => {
  it('shows the answer in the teach view, then quizzes on Quiz me', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ReviewSession deckId="d1" deckName="Spanish" onRestart={() => {}} />
      </MemoryRouter>,
    )

    // teach view: prompt + answer both visible, no quiz input yet
    await screen.findByText('PROMPT-CAT')
    expect(screen.getByText('gato')).toBeInTheDocument()
    expect(
      screen.getByText(/study it, then quiz yourself/i),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Your answer')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Quiz me/ }))

    // the quiz input appears and the latency timer starts here, not at teach
    const input = await screen.findByLabelText('Your answer')
    await user.type(input, 'gato{Enter}')
    await screen.findByText('Correct')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    const logs = await db.reviewLog.toArray()
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ cardId: 'c1', correct: true })
    expect(logs[0].latencyMs).toBeLessThan(2500)
  })
})
