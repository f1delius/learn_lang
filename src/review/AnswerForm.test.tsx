import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AnswerForm } from './AnswerForm'

const noop = () => {}

describe('AnswerForm', () => {
  it('submits the typed text on Enter', async () => {
    const onSubmit = vi.fn()
    render(<AnswerForm canUndo={false} onSubmit={onSubmit} onUndo={noop} />)

    await userEvent.type(screen.getByLabelText('Your answer'), 'cat{Enter}')
    expect(onSubmit).toHaveBeenCalledWith('cat')
  })

  it('submits an empty string from the skip button', async () => {
    const onSubmit = vi.fn()
    render(<AnswerForm canUndo={false} onSubmit={onSubmit} onUndo={noop} />)

    await userEvent.click(screen.getByRole('button', { name: /skip/i }))
    expect(onSubmit).toHaveBeenCalledWith('')
  })

  it('converts romaji to kana as you type when kanaInput is set', async () => {
    const onSubmit = vi.fn()
    render(
      <AnswerForm canUndo={false} kanaInput onSubmit={onSubmit} onUndo={noop} />,
    )
    const box = screen.getByLabelText('Your answer') as HTMLInputElement

    await userEvent.type(box, 'kanji')
    expect(box.value).toBe('かんじ')

    await userEvent.type(box, '{Enter}')
    expect(onSubmit).toHaveBeenCalledWith('かんじ')
  })

  it('leaves romaji alone without kanaInput', async () => {
    render(<AnswerForm canUndo={false} onSubmit={noop} onUndo={noop} />)
    const box = screen.getByLabelText('Your answer') as HTMLInputElement

    await userEvent.type(box, 'kanji')
    expect(box.value).toBe('kanji')
  })
})
