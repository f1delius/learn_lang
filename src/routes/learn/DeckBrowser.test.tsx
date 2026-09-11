import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { State } from 'ts-fsrs'
import { db, type Card, type Deck, type Scheduler } from '../../db'
import { DeckBrowser } from './DeckBrowser'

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

const cards: Card[] = [
  { id: 'new1', noteId: 'n1', deckId: 'd1', direction: 'fwd', promptText: 'cat', answerRaw: 'gato', acceptedAnswers: ['gato'] },
  { id: 'leech1', noteId: 'n2', deckId: 'd1', direction: 'fwd', promptText: 'dog', answerRaw: 'perro', acceptedAnswers: ['perro'] },
  { id: 'mast1', noteId: 'n3', deckId: 'd1', direction: 'fwd', promptText: 'sun', answerRaw: 'sol', acceptedAnswers: ['sol'] },
]

function sched(cardId: string, over: Partial<Scheduler>): Scheduler {
  return {
    cardId,
    due: Date.now() + 1e9,
    stability: 1,
    difficulty: 5,
    state: State.Review,
    reps: 1,
    lapses: 0,
    lastReviewTs: 0,
    medianLatencyMs: 0,
    mastered: false,
    suspended: false,
    ...over,
  }
}

beforeEach(async () => {
  await db.transaction(
    'rw',
    [db.deck, db.card, db.scheduler],
    async () => {
      await db.deck.clear()
      await db.card.clear()
      await db.scheduler.clear()
      await db.deck.add(deckRow)
      await db.card.bulkAdd(cards)
      await db.scheduler.bulkAdd([
        sched('leech1', { lapses: 4 }),
        sched('mast1', { mastered: true }),
      ])
    },
  )
})

function renderBrowser(deckId = 'd1') {
  return render(
    <MemoryRouter initialEntries={[`/learn/browse/${deckId}`]}>
      <Routes>
        <Route path="/learn/browse/:deckId" element={<DeckBrowser />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('<DeckBrowser>', () => {
  it('renders one row per card with the right status badge', async () => {
    renderBrowser()
    expect(await screen.findByText('cat')).toBeInTheDocument()
    expect(screen.getByText('dog')).toBeInTheDocument()
    expect(screen.getByText('sun')).toBeInTheDocument()
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.getByText('Leech')).toBeInTheDocument()
    expect(screen.getByText('Mastered')).toBeInTheDocument()
  })

  it('never writes to reviewLog or scheduler', async () => {
    renderBrowser()
    await screen.findByText('cat')
    expect(await db.reviewLog.count()).toBe(0)
    expect(await db.scheduler.count()).toBe(2)
  })

  it('filters by status', async () => {
    renderBrowser()
    await screen.findByText('cat')
    await userEvent.click(screen.getByRole('button', { name: 'leech' }))
    expect(screen.getByText('dog')).toBeInTheDocument()
    expect(screen.queryByText('cat')).not.toBeInTheDocument()
    expect(screen.queryByText('sun')).not.toBeInTheDocument()
  })

  it('filters by prompt text', async () => {
    renderBrowser()
    await screen.findByText('cat')
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Filter cards' }),
      'sun',
    )
    expect(screen.getByText('sun')).toBeInTheDocument()
    expect(screen.queryByText('cat')).not.toBeInTheDocument()
    expect(screen.queryByText('dog')).not.toBeInTheDocument()
  })

  it('shows an unknown deck as missing', async () => {
    renderBrowser('nope')
    expect(
      await screen.findByText("That deck doesn't exist."),
    ).toBeInTheDocument()
  })
})
