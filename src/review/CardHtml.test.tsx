import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { db } from '../db'
import { CardHtml } from './CardHtml'

const DATA_URI = 'data:image/png;base64,iVBORw0KGgo='

beforeEach(async () => {
  await db.mediaBlob.clear()
  await db.mediaBlob.put({ deckId: 'd1', filename: 'cat.png', dataUri: DATA_URI })
})

describe('CardHtml', () => {
  it('inlines a stored image as a data: URI', async () => {
    render(<CardHtml html='look: <img src="cat.png">' deckId="d1" />)

    await waitFor(() => {
      expect(document.querySelector('img')?.getAttribute('src')).toBe(DATA_URI)
    })
  })

  it('drops an <img> with no matching stored blob', async () => {
    render(<CardHtml html='<img src="missing.png">gone' deckId="d1" />)

    await screen.findByText('gone')
    expect(document.querySelector('img')).toBeNull()
  })

  it('renders plain formatting without touching the database', () => {
    render(<CardHtml html="a <b>bold</b> word" deckId="d1" />)
    expect(screen.getByText('bold').tagName).toBe('B')
  })
})
