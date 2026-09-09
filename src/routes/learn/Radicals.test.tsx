import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Radicals } from './Radicals'

function renderRadicals() {
  return render(
    <MemoryRouter>
      <Radicals />
    </MemoryRouter>,
  )
}

describe('<Radicals>', () => {
  it('lists all 214 radicals', () => {
    renderRadicals()
    // 214 data rows + 1 header row
    expect(screen.getAllByRole('row')).toHaveLength(215)
    expect(screen.getByRole('cell', { name: '一' })).toBeInTheDocument()
  })

  it('filters by meaning', async () => {
    renderRadicals()
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Filter radicals' }),
      'mountain',
    )
    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(2) // header + 山
    expect(within(rows[1]).getByText('山')).toBeInTheDocument()
  })
})
