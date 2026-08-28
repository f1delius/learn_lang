import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db, type Card, type Deck } from '../db'
import { Study } from './Study'

const deckRow: Deck = {
  id: 'd1',
  name: 'Spanish',
  sourceHash: 'h',
  noteTypeName: 'Basic',
  fieldNames: ['F', 'B'],
  mapping: { promptFields: [0], answerFields: [1], reverse: false },
  newPerDay: 20,
  createdAt: 0,
  updatedAt: 0,
  deviceId: 'A',
}

const cards: Card[] = [
  {
    id: 'c1',
    noteId: 'n1',
    deckId: 'd1',
    direction: 'fwd',
    promptText: 'PROMPT-CAT',
    answerRaw: 'cat',
    acceptedAnswers: ['cat'],
  },
  {
    id: 'c2',
    noteId: 'n2',
    deckId: 'd1',
    direction: 'fwd',
    promptText: 'PROMPT-DOG',
    answerRaw: 'dog',
    acceptedAnswers: ['dog'],
  },
]

function renderStudy() {
  return render(
    <MemoryRouter initialEntries={['/study/d1']}>
      <Routes>
        <Route path="/study/:deckId" element={<Study />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  await db.transaction('rw', [db.deck, db.card, db.reviewLog, db.scheduler], async () => {
    await Promise.all([
      db.deck.clear(),
      db.card.clear(),
      db.reviewLog.clear(),
      db.scheduler.clear(),
    ])
    await db.deck.add(deckRow)
    await db.card.bulkAdd(cards)
  })
})

describe('Study — review loop', () => {
  it('records one review per answer and requeues the wrong card', async () => {
    const user = userEvent.setup()
    renderStudy()

    // card 1 — answer correctly
    await screen.findByText('PROMPT-CAT')
    await user.type(screen.getByLabelText('Your answer'), 'cat{Enter}')
    await screen.findByText('Correct')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    // card 2 — answer wrong
    await screen.findByText('PROMPT-DOG')
    await user.type(screen.getByLabelText('Your answer'), 'zzz{Enter}')
    await screen.findByText('Incorrect')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    // wrong card is requeued: still studying, queue grew to 3
    await screen.findByText('2 / 3')
    expect(screen.queryByText('Session complete')).not.toBeInTheDocument()

    const logs = (await db.reviewLog.toArray()).sort((a, b) => a.seq - b.seq)
    expect(logs).toHaveLength(2)
    expect(logs[0]).toMatchObject({ cardId: 'c1', correct: true })
    expect(logs[1]).toMatchObject({ cardId: 'c2', correct: false, grade: 1 })
  })

  it('shows a not-found message for an unknown deck', async () => {
    render(
      <MemoryRouter initialEntries={['/study/nope']}>
        <Routes>
          <Route path="/study/:deckId" element={<Study />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Deck not found')).toBeInTheDocument()
  })
})
