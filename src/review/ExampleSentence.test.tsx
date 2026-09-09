import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { db } from '../db'
import { examplesDb } from '../examples/index'
import { ExampleSentence } from './ExampleSentence'

const tick = () => new Promise((r) => setTimeout(r, 20))

async function seedDataset() {
  await examplesDb.examples.put({
    headword: '猫',
    sentences: [{ jp: '猫が好きです。', en: 'I like cats.' }],
  })
  await examplesDb.exampleMeta.put({
    id: 'singleton',
    version: '2026-09-05',
    loadedAt: Date.now(),
    headwordCount: 1,
  })
}

beforeEach(async () => {
  await Promise.all([examplesDb.examples.clear(), examplesDb.exampleMeta.clear()])
  await db.settings.update('singleton', { showExamples: true })
})

describe('<ExampleSentence>', () => {
  it('renders nothing when the dataset is not downloaded', async () => {
    const { container } = render(<ExampleSentence headword="猫" deckId="d1" />)
    await tick()
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the sentence and translation once the dataset is present', async () => {
    await seedDataset()
    render(<ExampleSentence headword="猫" deckId="d1" />)

    expect(await screen.findByText('猫が好きです。')).toBeInTheDocument()
    expect(screen.getByText('I like cats.')).toBeInTheDocument()
    expect(screen.getByText(/Tanaka Corpus/)).toBeInTheDocument()
  })

  it('renders nothing for a card with no Japanese word', async () => {
    await seedDataset()
    const { container } = render(<ExampleSentence headword={null} deckId="d1" />)
    await tick()
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing when showExamples is off', async () => {
    await seedDataset()
    await db.settings.update('singleton', { showExamples: false })
    const { container } = render(<ExampleSentence headword="猫" deckId="d1" />)
    await tick()
    expect(container).toBeEmptyDOMElement()
  })
})
