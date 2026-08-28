import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db, DEFAULT_SETTINGS, type Deck } from '../db'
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
  await db.transaction('rw', [db.deck, db.settings], async () => {
    await db.deck.clear()
    await db.settings.put({ id: 'singleton', ...DEFAULT_SETTINGS })
    await db.deck.add(deckRow)
  })
})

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
})
