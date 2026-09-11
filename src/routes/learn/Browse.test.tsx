import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { db, type Deck } from '../../db'
import { Browse } from './Browse'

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

function renderBrowse() {
  return render(
    <MemoryRouter>
      <Browse />
    </MemoryRouter>,
  )
}

describe('<Browse>', () => {
  it('points to import when there are no decks', async () => {
    renderBrowse()
    expect(
      await screen.findByRole('link', { name: 'Import a deck' }),
    ).toBeInTheDocument()
  })

  it('lists each deck with its card count, linking to its browser', async () => {
    await db.deck.add(deckRow)
    await db.card.bulkAdd([
      { id: 'c1', noteId: 'n1', deckId: 'd1', direction: 'fwd', promptText: 'cat', answerRaw: 'gato', acceptedAnswers: ['gato'] },
      { id: 'c2', noteId: 'n2', deckId: 'd1', direction: 'fwd', promptText: 'dog', answerRaw: 'perro', acceptedAnswers: ['perro'] },
    ])

    renderBrowse()

    expect(await screen.findByText('Spanish')).toBeInTheDocument()
    expect(screen.getByText('2 cards')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Spanish/ })).toHaveAttribute(
      'href',
      '/learn/browse/d1',
    )
  })
})
