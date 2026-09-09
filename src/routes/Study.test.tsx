import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { db, DEFAULT_SETTINGS, type Card, type Deck } from '../db'
import { Study } from './Study'

const deckRow: Deck = {
  id: 'd1',
  name: 'Spanish',
  sourceHash: 'h',
  noteTypeName: 'Basic',
  fieldNames: ['F', 'B'],
  mapping: { promptFields: [0], answerFields: [1], reverse: false },
  newPerDay: 20,
  answerMode: 'type',
  createdAt: 0,
  updatedAt: 0,
  deviceId: 'A',
}

const cards: Card[] = [
  {
    id: 'c1',
    noteId: 'n1',
    deckId: 'd1',
    direction: 'fwd',
    promptText: 'PROMPT-CAT',
    answerRaw: 'cat',
    acceptedAnswers: ['cat'],
  },
  {
    id: 'c2',
    noteId: 'n2',
    deckId: 'd1',
    direction: 'fwd',
    promptText: 'PROMPT-DOG',
    answerRaw: 'dog',
    acceptedAnswers: ['dog'],
  },
]

function renderStudy(entry = '/study/d1') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/study/:deckId" element={<Study />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  await db.transaction(
    'rw',
    [db.deck, db.card, db.reviewLog, db.scheduler, db.settings],
    async () => {
      await Promise.all([
        db.deck.clear(),
        db.card.clear(),
        db.reviewLog.clear(),
        db.scheduler.clear(),
      ])
      await db.deck.add(deckRow)
      await db.card.bulkAdd(cards)
      // these tests exercise grading / requeue / media, not the F1 teach step
      await db.settings.update('singleton', { teachNewCards: false })
    },
  )
})

afterEach(() => vi.unstubAllGlobals())

describe('Study — review loop', () => {
  it('records one review per answer and requeues the wrong card', async () => {
    const user = userEvent.setup()
    renderStudy()

    // card 1 — answer correctly
    await screen.findByText('PROMPT-CAT')
    await user.type(screen.getByLabelText('Your answer'), 'cat{Enter}')
    await screen.findByText('Correct')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    // card 2 — answer wrong
    await screen.findByText('PROMPT-DOG')
    await user.type(screen.getByLabelText('Your answer'), 'zzz{Enter}')
    await screen.findByText('Incorrect')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    // wrong card is requeued: still studying, queue grew to 3
    await screen.findByText('2 / 3')
    expect(screen.queryByText('Session complete')).not.toBeInTheDocument()

    const logs = (await db.reviewLog.toArray()).sort((a, b) => a.seq - b.seq)
    expect(logs).toHaveLength(2)
    expect(logs[0]).toMatchObject({ cardId: 'c1', correct: true })
    expect(logs[1]).toMatchObject({ cardId: 'c2', correct: false, grade: 1 })
  })

  it('binds a kana IME for a kana-answer card and grades the romaji', async () => {
    await db.transaction('rw', [db.card], async () => {
      await db.card.clear()
      await db.card.add({
        id: 'k1',
        noteId: 'kn1',
        deckId: 'd1',
        direction: 'fwd',
        promptText: '猫',
        answerRaw: 'ねこ',
        acceptedAnswers: ['ねこ'],
      })
    })
    const user = userEvent.setup()
    renderStudy()

    await screen.findByText('猫')
    const box = screen.getByLabelText('Your answer') as HTMLInputElement
    await user.type(box, 'neko')
    expect(box.value).toBe('ねこ')

    await user.type(box, '{Enter}')
    await screen.findByText('Correct')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    const logs = await db.reviewLog.toArray()
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ cardId: 'k1', correct: true })
  })

  it('grades multiple-choice picks and requeues a wrong one', async () => {
    const choiceCards: Card[] = ['cat', 'dog', 'bird', 'fish'].map((w, i) => ({
      id: `cc${i}`,
      noteId: `cn${i}`,
      deckId: 'd1',
      direction: 'fwd',
      promptText: `PICK-${w.toUpperCase()}`,
      answerRaw: w,
      acceptedAnswers: [w],
    }))
    await db.transaction('rw', [db.deck, db.card, db.settings], async () => {
      await db.deck.clear()
      await db.card.clear()
      // zero choice caps → any elapsed time counts as "slow", so a correct pick
      // grades 2 (Hard). Type-mode caps (9000ms) would grade it 3/4 — proving the
      // review uses the choice-specific caps.
      await db.settings.put({
        id: 'singleton',
        ...DEFAULT_SETTINGS,
        teachNewCards: false,
        speedFastMsChoice: 0,
        speedSlowMsChoice: 0,
      })
      await db.deck.add({ ...deckRow, answerMode: 'choice' })
      await db.card.bulkAdd(choiceCards)
    })

    const user = userEvent.setup()
    renderStudy()

    await screen.findByText('PICK-CAT')
    const options = await screen.findAllByRole('button', {
      name: /(cat|dog|bird|fish)/,
    })
    expect(options).toHaveLength(4)
    // exactly one option is the correct answer
    expect(options.filter((b) => /cat$/.test(b.textContent ?? ''))).toHaveLength(1)

    // pick wrong → grade 1, card requeued
    await user.click(options.find((b) => /dog$/.test(b.textContent ?? ''))!)
    await screen.findByText('Incorrect')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await screen.findByText('1 / 5') // queue grew by one

    // next card: pick right → graded via the (tight) choice caps
    await screen.findByText('PICK-DOG')
    const opts2 = await screen.findAllByRole('button', {
      name: /(cat|dog|bird|fish)/,
    })
    await user.click(opts2.find((b) => /dog$/.test(b.textContent ?? ''))!)
    await screen.findByText('Correct')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await screen.findByText('PICK-BIRD') // next prompt → both reviews are persisted

    const logs = (await db.reviewLog.toArray()).sort((a, b) => a.seq - b.seq)
    expect(logs).toHaveLength(2)
    expect(logs[0]).toMatchObject({ cardId: 'cc0', correct: false, grade: 1 })
    expect(logs[1]).toMatchObject({ cardId: 'cc1', correct: true, grade: 2 })
    // scheduler row materialised from the log
    expect(await db.scheduler.get('cc1')).toMatchObject({ reps: 1 })
  })

  it('cram mode logs a cram review and leaves the schedule untouched', async () => {
    const user = userEvent.setup()
    renderStudy('/study/d1?cram=1')

    expect(await screen.findByText('Cram')).toBeInTheDocument()
    await screen.findByText(/PROMPT-(CAT|DOG)/)
    await user.type(screen.getByLabelText('Your answer'), 'cat{Enter}')
    await screen.findByText(/Correct|Incorrect/)
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    const logs = await db.reviewLog.toArray()
    expect(logs).toHaveLength(1)
    expect(logs[0].source).toBe('cram')
    // cram never materialises a scheduler row
    expect(await db.scheduler.count()).toBe(0)
  })

  it('speaks the Japanese term on reveal when a JP voice is available', async () => {
    const spoken: string[] = []
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [{ lang: 'ja-JP', name: 'Kyoko' }],
      speak: (u: { text: string }) => spoken.push(u.text),
      cancel: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    })
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string
        voice: unknown
        lang = ''
        constructor(t: string) {
          this.text = t
        }
      },
    )
    await db.transaction('rw', [db.card], async () => {
      await db.card.clear()
      await db.card.add({
        id: 'j1',
        noteId: 'jn1',
        deckId: 'd1',
        direction: 'fwd',
        promptText: '犬[いぬ]',
        answerRaw: 'dog',
        acceptedAnswers: ['dog'],
      })
    })
    const user = userEvent.setup()
    renderStudy()

    await screen.findByLabelText('Your answer')
    await user.type(screen.getByLabelText('Your answer'), 'dog{Enter}')
    await screen.findByText('Correct')

    await waitFor(() => expect(spoken).toContain('いぬ'))
    // and it can be replayed from the reveal screen
    await user.click(screen.getByRole('button', { name: /Replay/ }))
    expect(spoken).toEqual(['いぬ', 'いぬ'])
  })

  it('shows a stroke-order diagram on reveal for a bundled kanji', async () => {
    await db.transaction('rw', [db.card], async () => {
      await db.card.clear()
      await db.card.add({
        id: 'sk1',
        noteId: 'skn1',
        deckId: 'd1',
        direction: 'fwd',
        promptText: '山',
        answerRaw: 'mountain',
        acceptedAnswers: ['mountain'],
      })
    })
    const user = userEvent.setup()
    renderStudy()

    await screen.findByText('山')
    await user.type(screen.getByLabelText('Your answer'), 'mountain{Enter}')
    await screen.findByText('Correct')

    const diagram = await screen.findByLabelText('Stroke order for 山')
    expect(diagram.querySelector('svg')).not.toBeNull()
  })

  it('shows the dictionary lookup on the reveal screen', async () => {
    const user = userEvent.setup()
    renderStudy()

    await screen.findByText('PROMPT-CAT')
    await user.type(screen.getByLabelText('Your answer'), 'cat{Enter}')
    await screen.findByText('Correct')

    // panel is shown automatically; dictionary isn't downloaded in tests → the
    // compact prompt offers the download
    expect(
      await screen.findByRole('button', { name: /Download the dictionary/ }),
    ).toBeInTheDocument()
  })

  it('does not fuzzy-accept a one-char typo when the deck is strict', async () => {
    await db.transaction('rw', [db.deck, db.card], async () => {
      await db.deck.update('d1', { strictMatch: true })
      await db.card.clear()
      await db.card.add({
        id: 's1',
        noteId: 'sn1',
        deckId: 'd1',
        direction: 'fwd',
        promptText: 'そ',
        answerRaw: 'so',
        acceptedAnswers: ['so'],
      })
    })
    const user = userEvent.setup()
    renderStudy()

    await screen.findByText('そ')
    await user.type(screen.getByLabelText('Your answer'), 'su{Enter}')
    expect(await screen.findByText('Incorrect')).toBeInTheDocument()
  })

  it('shows a gojūon note on reveal for a kana prompt', async () => {
    await db.transaction('rw', [db.card], async () => {
      await db.card.clear()
      await db.card.add({
        id: 'kn1',
        noteId: 'knn1',
        deckId: 'd1',
        direction: 'fwd',
        promptText: 'よ',
        answerRaw: 'yo',
        acceptedAnswers: ['yo'],
      })
    })
    const user = userEvent.setup()
    renderStudy()

    await screen.findByText('よ')
    await user.type(screen.getByLabelText('Your answer'), 'yo{Enter}')
    await screen.findByText('Correct')

    expect(await screen.findByText(/Y-row · O-column/)).toBeInTheDocument()
    expect(screen.getByText(/night/)).toBeInTheDocument()
  })

  it('shows a not-found message for an unknown deck', async () => {
    render(
      <MemoryRouter initialEntries={['/study/nope']}>
        <Routes>
          <Route path="/study/:deckId" element={<Study />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Deck not found')).toBeInTheDocument()
  })
})
