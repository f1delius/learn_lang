import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Kanji } from './Kanji'

function renderKanji() {
  return render(
    <MemoryRouter>
      <Kanji />
    </MemoryRouter>,
  )
}

describe('<Kanji>', () => {
  it('shows a kanji’s readings and stroke-order diagram when selected', async () => {
    renderKanji()
    await userEvent.click(screen.getByRole('button', { name: '木' }))

    expect(screen.getByText('tree; wood')).toBeInTheDocument()
    expect(screen.getByText('もく、ぼく、き')).toBeInTheDocument()
    expect(
      await screen.findByLabelText('Stroke order for 木'),
    ).toBeInTheDocument()
  })

  it('filters the grid', async () => {
    renderKanji()
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Filter kanji' }),
      'water',
    )
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0]).toHaveAttribute('aria-label', '水')
  })
})
