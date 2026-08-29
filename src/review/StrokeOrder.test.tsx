import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { StrokeOrder } from './StrokeOrder'

describe('<StrokeOrder>', () => {
  it('renders a numbered diagram per kanji once its SVG loads', async () => {
    render(<StrokeOrder kanji={['三', '川']} />)

    const three = await screen.findByLabelText('Stroke order for 三')
    expect(three.querySelector('svg')).not.toBeNull()
    expect(three.querySelectorAll('path').length).toBeGreaterThan(0)
    expect(three.querySelector('text')?.textContent).toBe('1')

    expect(
      await screen.findByLabelText('Stroke order for 川'),
    ).toBeInTheDocument()
    expect(screen.getByText(/KanjiVG/)).toBeInTheDocument()
  })

  it('renders nothing when no kanji has a vendored diagram', async () => {
    const { container } = render(<StrokeOrder kanji={['鬱']} />)
    await waitFor(() => {
      expect(container).toBeEmptyDOMElement()
    })
  })
})
