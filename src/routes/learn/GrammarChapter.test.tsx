import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { GrammarChapter } from './GrammarChapter'

function renderChapter(slug: string) {
  return render(
    <MemoryRouter initialEntries={[`/learn/grammar/${slug}`]}>
      <Routes>
        <Route path="/learn/grammar/:slug" element={<GrammarChapter />} />
        <Route path="/learn/grammar" element={<p>Grammar guide index</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('<GrammarChapter>', () => {
  it('renders a chapter heading, its content and a table', async () => {
    renderChapter('section1-part1-lesson10')
    expect(
      screen.getByRole('heading', { name: 'Lesson 10: The て form' }),
    ).toBeInTheDocument()
    // this chapter has two tables — assert at least one loaded, not exactly one
    expect((await screen.findAllByRole('table')).length).toBeGreaterThan(0)
  })

  it('links prev/next through the guide order', async () => {
    renderChapter('section1-part1-lesson10')
    await screen.findAllByRole('table')
    expect(
      screen.getByRole('link', { name: /Lesson 9: Past verbs/ }),
    ).toHaveAttribute('href', '/learn/grammar/section1-part1-lesson9')
    expect(
      screen.getByRole('link', {
        name: /Lesson 11: The て form as auxiliary/,
      }),
    ).toHaveAttribute('href', '/learn/grammar/section1-part1-lesson11')
  })

  it('renders furigana macros as ruby text', async () => {
    renderChapter('section2-part3-lesson35')
    // こと also appears as plain text elsewhere in the lesson — target the
    // furigana reading specifically.
    expect(
      await screen.findByText('こと', { selector: 'rt' }),
    ).toBeInTheDocument()
  })

  it('redirects an unknown slug to the chapter list', async () => {
    renderChapter('not-a-real-chapter')
    expect(await screen.findByText('Grammar guide index')).toBeInTheDocument()
  })
})
