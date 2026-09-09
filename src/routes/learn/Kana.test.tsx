import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Kana } from './Kana'

const { speak } = vi.hoisted(() => ({ speak: vi.fn() }))
vi.mock('../../review/tts', () => ({
  speak,
  japaneseVoice: () => null,
}))

function renderKana() {
  return render(
    <MemoryRouter>
      <Kana />
    </MemoryRouter>,
  )
}

describe('<Kana>', () => {
  it('renders the hiragana grid and switches to katakana', async () => {
    renderKana()
    expect(screen.getByRole('button', { name: 'あ (a)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'きゃ (kya)' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'katakana' }))
    expect(screen.getByRole('button', { name: 'ア (a)' })).toBeInTheDocument()
  })

  it('speaks a kana when tapped', async () => {
    speak.mockClear()
    renderKana()
    await userEvent.click(screen.getByRole('button', { name: 'か (ka)' }))
    expect(speak).toHaveBeenCalledWith('か')
  })
})
