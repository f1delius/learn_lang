import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Grammar } from './Grammar'

function renderGrammar() {
  return render(
    <MemoryRouter>
      <Grammar />
    </MemoryRouter>,
  )
}

describe('<Grammar>', () => {
  it('lists chapters from the vendored manifest, linking to their route', () => {
    renderGrammar()
    expect(screen.getByRole('link', { name: 'Introduction' })).toHaveAttribute(
      'href',
      '/learn/grammar/introduction',
    )
    expect(
      screen.getByRole('link', { name: /Lesson 0: The anatomy/ }),
    ).toHaveAttribute('href', '/learn/grammar/section1-part1-lesson0')
  })

  it('shows the CC BY attribution', () => {
    renderGrammar()
    expect(screen.getByText(/Yokubi/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by/4.0/',
    )
  })
})
