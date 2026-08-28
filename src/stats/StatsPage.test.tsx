import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { State } from 'ts-fsrs'
import { db, type Card, type Deck, type ReviewLog, type Scheduler } from '../db'
import { StatsPage } from './StatsPage'

const NOW = Date.now()

const deckRow: Deck = {
  id: 'd1',
  name: 'Spanish',
  sourceHash: 'h',
  noteTypeName: 'Basic',
  fieldNames: ['Front', 'Back'],
  mapping: null,
  newPerDay: 20,
  answerMode: 'type',
  createdAt: 0,
  updatedAt: 0,
  deviceId: 'dev',
}

function card(id: string): Card {
  return {
    id,
    noteId: id,
    deckId: 'd1',
    direction: 'fwd',
    promptText: `prompt ${id}`,
    answerRaw: 'a',
    acceptedAnswers: ['a'],
  }
}

function sched(cardId: string, over: Partial<Scheduler>): Scheduler {
  return {
    cardId,
    due: NOW,
    stability: 1,
    difficulty: 5,
    state: State.Review,
    reps: 1,
    lapses: 0,
    lastReviewTs: NOW,
    medianLatencyMs: 1000,
    mastered: false,
    suspended: false,
    ...over,
  }
}

function log(id: string, cardId: string): ReviewLog {
  return {
    id,
    cardId,
    deckId: 'd1',
    ts: NOW - 86_400_000,
    deviceId: 'dev',
    seq: Number(id.slice(1)),
    answerText: 'a',
    correct: true,
    fuzzy: false,
    latencyMs: 1000,
    grade: 3,
    source: 'auto',
  }
}

beforeEach(async () => {
  await db.transaction(
    'rw',
    [db.deck, db.card, db.scheduler, db.reviewLog],
    async () => {
      await Promise.all([
        db.deck.clear(),
        db.card.clear(),
        db.scheduler.clear(),
        db.reviewLog.clear(),
      ])
    },
  )
})

function renderStats() {
  return render(
    <MemoryRouter>
      <StatsPage />
    </MemoryRouter>,
  )
}

describe('StatsPage', () => {
  it('shows an empty state before any study', async () => {
    renderStats()
    expect(
      await screen.findByRole('link', { name: 'Study a deck' }),
    ).toBeInTheDocument()
  })

  it('renders the dashboard sections and a leech row once there is data', async () => {
    await db.deck.add(deckRow)
    await db.card.bulkAdd([card('c1'), card('c2')])
    await db.scheduler.bulkAdd([
      sched('c1', { lapses: 5 }),
      sched('c2', { mastered: true }),
    ])
    await db.reviewLog.bulkAdd([log('r1', 'c1'), log('r2', 'c1'), log('r3', 'c1')])

    renderStats()

    expect(await screen.findByText('Reviews per day')).toBeInTheDocument()
    expect(screen.getByText('Card maturity')).toBeInTheDocument()
    expect(screen.getByText('Leeches')).toBeInTheDocument()
    // the leech card shows up in the table
    expect(await screen.findByText('prompt c1')).toBeInTheDocument()
  })
})
