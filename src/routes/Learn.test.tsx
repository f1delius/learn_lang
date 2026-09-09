import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Learn } from './Learn'

describe('<Learn>', () => {
  it('links to each reference page', () => {
    render(
      <MemoryRouter>
        <Learn />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: /Kana/ })).toHaveAttribute(
      'href',
      '/learn/kana',
    )
    expect(screen.getByRole('link', { name: /Kangxi radicals/ })).toHaveAttribute(
      'href',
      '/learn/radicals',
    )
    expect(screen.getByRole('link', { name: /Kanji/ })).toHaveAttribute(
      'href',
      '/learn/kanji',
    )
  })
})
