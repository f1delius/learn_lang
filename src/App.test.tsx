import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'

describe('App shell', () => {
  it('renders the nav and the home placeholder', async () => {
    render(<App />)
    expect(
      screen.getByRole('link', { name: 'Home' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Import' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'Your decks' }),
    ).toBeInTheDocument()
  })
})
