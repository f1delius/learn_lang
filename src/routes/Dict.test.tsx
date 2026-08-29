import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { dictDb } from '../dict/db'
import { Dict } from './Dict'

beforeEach(async () => {
  await Promise.all([
    dictDb.words.clear(),
    dictDb.kanji.clear(),
    dictDb.dictMeta.clear(),
  ])
})

function renderDict() {
  return render(
    <MemoryRouter>
      <Dict />
    </MemoryRouter>,
  )
}

describe('Dict', () => {
  it('offers a download when the dictionary is not loaded', async () => {
    renderDict()
    expect(
      await screen.findByRole('button', { name: 'Download dictionary' }),
    ).toBeInTheDocument()
  })

  it('searches loaded data and shows readings and glosses', async () => {
    await dictDb.dictMeta.put({
      id: 'singleton',
      jmdictVersion: '3.6.2',
      jmdictDate: '2026-08-24',
      kanjidicVersion: '3.6.2',
      wordCount: 1,
      kanjiCount: 0,
      loadedAt: Date.now(),
      posTags: { n: 'noun' },
    })
    await dictDb.words.put({
      id: 'neko',
      kanji: ['猫'],
      kana: ['ねこ'],
      common: true,
      senses: [{ partOfSpeech: ['n'], labels: [], glosses: ['cat'] }],
      forms: ['猫', 'ねこ'],
    })

    renderDict()
    const box = await screen.findByRole('searchbox', { name: 'Dictionary search' })
    await userEvent.type(box, 'ねこ')

    expect(await screen.findByText(/cat/)).toBeInTheDocument()
    expect(screen.getByText('noun')).toBeInTheDocument()
  })
})
