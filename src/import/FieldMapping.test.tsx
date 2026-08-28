import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ParsedDeck } from '../anki'
import { FieldMapping } from './FieldMapping'

const deck: ParsedDeck = {
  deckName: 'Vocab',
  noteTypeName: 'Basic',
  fieldNames: ['Front', 'Back', 'Notes'],
  isCloze: false,
  notes: [
    { guid: 'g1', fields: ['cat', 'gato', 'a pet'], tags: [] },
    { guid: 'g2', fields: ['dog', 'perro', ''], tags: [] },
  ],
}

describe('FieldMapping', () => {
  it('pre-selects the guessed prompt and answer fields', () => {
    render(<FieldMapping deck={deck} onConfirm={vi.fn()} />)

    expect(screen.getByLabelText('Front as prompt')).toBeChecked()
    expect(screen.getByLabelText('Back as answer')).toBeChecked()
    expect(screen.getByLabelText('Front as answer')).not.toBeChecked()
  })

  it('confirms the mapping the user ends up with', async () => {
    const onConfirm = vi.fn()
    render(<FieldMapping deck={deck} onConfirm={onConfirm} />)

    await userEvent.click(screen.getByLabelText('Notes as answer'))
    await userEvent.click(
      screen.getByLabelText('Also create reverse cards (answer → prompt)'),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Import deck' }))

    expect(onConfirm).toHaveBeenCalledWith({
      promptFields: [0],
      answerFields: [1, 2],
      reverse: true,
    })
  })

  it('keeps prompt and answer mutually exclusive per field', async () => {
    render(<FieldMapping deck={deck} onConfirm={vi.fn()} />)

    await userEvent.click(screen.getByLabelText('Front as answer'))

    expect(screen.getByLabelText('Front as answer')).toBeChecked()
    expect(screen.getByLabelText('Front as prompt')).not.toBeChecked()
  })

  it('disables confirm until both sides have a field', async () => {
    render(<FieldMapping deck={deck} onConfirm={vi.fn()} />)
    const confirm = screen.getByRole('button', { name: 'Import deck' })

    expect(confirm).toBeEnabled()
    await userEvent.click(screen.getByLabelText('Back as answer'))
    expect(confirm).toBeDisabled()
  })
})
