import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { db, type Deck } from '../db'
import { Home } from './Home'

const deckRow: Deck = {
  id: 'd1',
  name: 'Spanish',
  sourceHash: 'h',
  noteTypeName: 'Basic',
  fieldNames: ['Front', 'Back'],
  mapping: { promptFields: [0], answerFields: [1], reverse: false },
  newPerDay: 20,
  answerMode: 'type',
  createdAt: 0,
  updatedAt: 0,
  deviceId: 'dev',
}

beforeEach(async () => {
  await db.transaction('rw', [db.deck, db.card], async () => {
    await Promise.all([db.deck.clear(), db.card.clear()])
  })
})

function renderHome() {
  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  )
}

describe('Home', () => {
  it('points to import when there are no decks', async () => {
    renderHome()
    expect(
      await screen.findByRole('link', { name: 'Import an Anki deck' }),
    ).toBeInTheDocument()
  })

  it('lists each deck with its counts and a Study link', async () => {
    await db.deck.add(deckRow)
    await db.card.bulkAdd([
      { id: 'c1', noteId: 'n1', deckId: 'd1', direction: 'fwd', promptText: 'cat', answerRaw: 'gato', acceptedAnswers: ['gato'] },
      { id: 'c2', noteId: 'n2', deckId: 'd1', direction: 'fwd', promptText: 'dog', answerRaw: 'perro', acceptedAnswers: ['perro'] },
    ])

    renderHome()

    expect(await screen.findByText('Spanish')).toBeInTheDocument()
    // two never-studied cards → "2 new"
    expect(screen.getByText(/0 due · 2 new · 0 learning · 0 mastered/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Study' })).toHaveAttribute(
      'href',
      '/study/d1',
    )
  })
})
