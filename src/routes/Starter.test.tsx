import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { db } from '../db'
import { BUNDLED_DECKS, bundledSourceHash } from '../content/bundledDecks'
import { Starter } from './Starter'

beforeEach(async () => {
  await db.transaction(
    'rw',
    [db.deck, db.note, db.card, db.mediaBlob],
    async () => {
      await Promise.all([
        db.deck.clear(),
        db.note.clear(),
        db.card.clear(),
        db.mediaBlob.clear(),
      ])
    },
  )
})

function renderStarter() {
  return render(
    <MemoryRouter>
      <Starter />
    </MemoryRouter>,
  )
}

async function rowFor(name: string): Promise<HTMLElement> {
  const heading = await screen.findByText(name)
  return heading.closest('li') as HTMLElement
}

describe('Starter content screen', () => {
  it('adds a bundled deck and flips the button to "Re-add"', async () => {
    renderStarter()
    const row = await rowFor(BUNDLED_DECKS[0].name)

    await userEvent.click(
      within(row).getByRole('button', { name: 'Add to my decks' }),
    )

    expect(
      await within(row).findByRole('button', { name: 'Re-add' }),
    ).toBeInTheDocument()

    const decks = await db.deck
      .where('sourceHash')
      .equals(bundledSourceHash('jp-hiragana'))
      .toArray()
    expect(decks).toHaveLength(1)
    expect(await db.card.where('deckId').equals(decks[0].id).count()).toBe(
      BUNDLED_DECKS[0].rows.length,
    )
  })

  it('re-adding does not create a second deck', async () => {
    renderStarter()
    const row = await rowFor(BUNDLED_DECKS[2].name) // radicals

    await userEvent.click(
      within(row).getByRole('button', { name: 'Add to my decks' }),
    )
    await userEvent.click(
      await within(row).findByRole('button', { name: 'Re-add' }),
    )
    await within(row).findByRole('button', { name: 'Re-add' })

    expect(
      await db.deck
        .where('sourceHash')
        .equals(bundledSourceHash('jp-radicals'))
        .count(),
    ).toBe(1)
  })
})
