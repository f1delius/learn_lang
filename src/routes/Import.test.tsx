import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ParseResult } from '../anki'
import { db } from '../db'
import { Import } from './Import'

vi.mock('../anki', () => ({
  parseApkgInWorker: vi.fn(),
}))

const { parseApkgInWorker } = await import('../anki')

const parseResult: ParseResult = {
  sourceHash: 'hash-1',
  decks: [
    {
      deckName: 'Spanish',
      noteTypeName: 'Basic',
      fieldNames: ['Front', 'Back'],
      isCloze: false,
      notes: [
        { guid: 'g1', fields: ['cat', 'gato'], tags: [] },
        { guid: 'g2', fields: ['dog', 'perro'], tags: [] },
        { guid: 'g3', fields: ['sun', 'sol'], tags: [] },
      ],
    },
  ],
  media: [],
}

function renderImport() {
  return render(
    <MemoryRouter>
      <Import />
    </MemoryRouter>,
  )
}

async function pickFile() {
  const file = new File([new Uint8Array([1, 2, 3])], 'deck.apkg')
  await userEvent.upload(screen.getByLabelText('Deck file'), file)
}

async function pickTextFile(text: string, name: string) {
  const file = new File([text], name, { type: 'text/plain' })
  await userEvent.upload(screen.getByLabelText('Deck file'), file)
}

beforeEach(async () => {
  vi.mocked(parseApkgInWorker).mockReset()
  await db.transaction('rw', [db.deck, db.note, db.card], async () => {
    await Promise.all([db.deck.clear(), db.note.clear(), db.card.clear()])
  })
})

describe('Import flow', () => {
  it('parses a file, shows the mapping screen, and persists the deck', async () => {
    vi.mocked(parseApkgInWorker).mockResolvedValue(parseResult)
    renderImport()

    await pickFile()

    // field-mapping screen with the auto-guess applied
    expect(await screen.findByRole('heading', { name: 'Map fields' })).toBeInTheDocument()
    expect(screen.getByLabelText('Front as prompt')).toBeChecked()
    expect(screen.getByLabelText('Back as answer')).toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: 'Import deck' }))

    expect(await screen.findByRole('heading', { name: 'Import complete' })).toBeInTheDocument()
    expect(screen.getByRole('list')).toHaveTextContent('Imported Spanish — 3 cards')

    expect(await db.deck.where('sourceHash').equals('hash-1').count()).toBe(1)
    expect(await db.note.count()).toBe(3)
    expect(await db.card.count()).toBe(3)
  })

  it('re-importing the same file does not duplicate and skips the mapping screen', async () => {
    vi.mocked(parseApkgInWorker).mockResolvedValue(parseResult)

    renderImport()
    await pickFile()
    await userEvent.click(await screen.findByRole('button', { name: 'Import deck' }))
    await screen.findByRole('heading', { name: 'Import complete' })

    await userEvent.click(screen.getByRole('button', { name: 'Import another' }))
    await pickFile()

    // no mapping screen this time — straight to the result
    expect(await screen.findByRole('list')).toHaveTextContent('Updated Spanish — 3 cards')
    expect(await db.deck.count()).toBe(1)
    expect(await db.card.count()).toBe(3)
  })

  it('surfaces a parser error', async () => {
    vi.mocked(parseApkgInWorker).mockRejectedValue(new Error('No Anki collection database found.'))
    renderImport()

    await pickFile()

    expect(await screen.findByText('No Anki collection database found.')).toBeInTheDocument()
  })
})

describe('CSV / TSV import', () => {
  it('routes a CSV through the same mapping + persistence flow as .apkg', async () => {
    renderImport()
    await pickTextFile('Front,Back\ncat,gato\ndog,perro\n', 'spanish.csv')

    expect(await screen.findByRole('heading', { name: 'Map fields' })).toBeInTheDocument()
    expect(screen.getByLabelText('Front as prompt')).toBeChecked()
    expect(screen.getByLabelText('Back as answer')).toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: 'Import deck' }))

    expect(await screen.findByRole('heading', { name: 'Import complete' })).toBeInTheDocument()
    expect(screen.getByRole('list')).toHaveTextContent('Imported spanish — 2 cards')

    const decks = await db.deck.toArray()
    expect(decks).toHaveLength(1)
    expect(decks[0]).toMatchObject({ name: 'spanish', noteTypeName: 'CSV' })
    expect(parseApkgInWorker).not.toHaveBeenCalled()

    const cards = await db.card.toArray()
    expect(cards.map((c) => [c.promptText, c.answerRaw]).sort()).toEqual([
      ['cat', 'gato'],
      ['dog', 'perro'],
    ])
  })

  it('surfaces a helpful error for a single-column file', async () => {
    renderImport()
    await pickTextFile('Word\ncat\ndog\n', 'words.csv')

    expect(await screen.findByText(/at least two columns/i)).toBeInTheDocument()
    expect(await db.deck.count()).toBe(0)
  })
})
