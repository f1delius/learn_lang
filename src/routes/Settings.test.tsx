import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db, DEFAULT_SETTINGS, type Card, type Deck, type Scheduler } from '../db'
import { Settings } from './Settings'

const deckRow: Deck = {
  id: 'd1',
  name: 'Spanish',
  sourceHash: 'h',
  noteTypeName: 'Basic',
  fieldNames: ['F', 'B'],
  mapping: null,
  newPerDay: 20,
  answerMode: 'type',
  createdAt: 0,
  updatedAt: 0,
  deviceId: 'A',
}

beforeEach(async () => {
  await db.transaction(
    'rw',
    [db.deck, db.settings, db.card, db.scheduler],
    async () => {
      await db.deck.clear()
      await db.card.clear()
      await db.scheduler.clear()
      await db.settings.put({ id: 'singleton', ...DEFAULT_SETTINGS })
      await db.deck.add(deckRow)
    },
  )
})

const suspendedCard: Card = {
  id: 'c1',
  noteId: 'n1',
  deckId: 'd1',
  direction: 'fwd',
  promptText: 'perro',
  answerRaw: 'dog',
  acceptedAnswers: ['dog'],
}

const suspendedSched: Scheduler = {
  cardId: 'c1',
  due: 0,
  stability: 1,
  difficulty: 5,
  state: 2,
  reps: 5,
  lapses: 6,
  lastReviewTs: 0,
  medianLatencyMs: 0,
  mastered: false,
  suspended: true,
}

describe('Settings', () => {
  it('persists a theme change', async () => {
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(await screen.findByRole('button', { name: 'Dark' }))

    await waitFor(async () => {
      expect((await db.settings.get('singleton'))?.theme).toBe('dark')
    })
  })

  it('persists a per-deck new-cards-per-day change on blur', async () => {
    const user = userEvent.setup()
    render(<Settings />)

    const input = await screen.findByLabelText('Spanish new cards per day')
    await user.clear(input)
    await user.type(input, '5')
    await user.tab()

    await waitFor(async () => {
      expect((await db.deck.get('d1'))?.newPerDay).toBe(5)
    })
  })

  it('lists a suspended card and un-suspends it', async () => {
    await db.card.add(suspendedCard)
    await db.scheduler.add(suspendedSched)
    const user = userEvent.setup()
    render(<Settings />)

    expect(await screen.findByText(/perro/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Un-suspend' }))

    await waitFor(async () => {
      expect((await db.scheduler.get('c1'))?.suspended).toBe(false)
    })
  })

  it('toggles auto-suspend', async () => {
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(
      await screen.findByRole('checkbox', {
        name: /Auto-suspend a card/,
      }),
    )
    await waitFor(async () => {
      expect((await db.settings.get('singleton'))?.autoSuspendLeeches).toBe(true)
    })
  })

  it('toggles speak-on-reveal', async () => {
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(
      await screen.findByRole('checkbox', {
        name: /Speak the term on reveal/,
      }),
    )
    await waitFor(async () => {
      expect((await db.settings.get('singleton'))?.speakOnReveal).toBe(false)
    })
  })

  it('saves scheduler settings', async () => {
    const user = userEvent.setup()
    render(<Settings />)

    const retention = await screen.findByRole('spinbutton', {
      name: 'Target retention',
    })
    await user.clear(retention)
    await user.type(retention, '0.85')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(async () => {
      expect((await db.settings.get('singleton'))?.targetRetention).toBe(0.85)
    })
  })

  it('shows the optimizer as unavailable without cross-origin isolation', async () => {
    render(<Settings />)

    expect(
      await screen.findByText(/cross-origin-isolated page/i),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Optimize scheduler' }),
    ).toBeDisabled()
  })

  it('resets trained weights to the defaults', async () => {
    await db.settings.update('singleton', { fsrsWeights: Array(21).fill(0.5) })
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(
      await screen.findByRole('button', { name: 'Reset to defaults' }),
    )

    await waitFor(async () => {
      expect((await db.settings.get('singleton'))?.fsrsWeights).toBeNull()
    })
  })
})
