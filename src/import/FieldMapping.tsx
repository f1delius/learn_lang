import { useState } from 'react'
import type { ParsedDeck } from '../anki'
import type { DeckMapping } from '../db'
import { guessMapping, joinFields, plainText } from './mapping'

interface Props {
  deck: ParsedDeck
  onConfirm: (mapping: DeckMapping) => void
  busy?: boolean
  /** 1-based position when a file holds several decks. */
  position?: { index: number; total: number }
}

const SAMPLE_COUNT = 3

/**
 * Field-mapping screen: pick which fields form the prompt and which form the
 * answer, seeded from {@link guessMapping}. Prompt / answer are mutually
 * exclusive per field.
 */
export function FieldMapping({ deck, onConfirm, busy, position }: Props) {
  // Seeded once from the name-based guess; the parent remounts this component
  // (via `key`) for each deck in a multi-deck file.
  const [prompt, setPrompt] = useState(
    () => new Set(guessMapping(deck.fieldNames).promptFields),
  )
  const [answer, setAnswer] = useState(
    () => new Set(guessMapping(deck.fieldNames).answerFields),
  )
  const [reverse, setReverse] = useState(false)

  const setRole = (role: 'prompt' | 'answer', i: number) => {
    const flip = (set: Set<number>, mine: boolean) => {
      const next = new Set(set)
      if (!mine) next.delete(i)
      else if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    }
    setPrompt((prev) => flip(prev, role === 'prompt'))
    setAnswer((prev) => flip(prev, role === 'answer'))
  }

  const promptIdx = [...prompt].sort((a, b) => a - b)
  const answerIdx = [...answer].sort((a, b) => a - b)
  const samples = deck.notes.slice(0, SAMPLE_COUNT)
  const first = deck.notes[0]
  const canConfirm = !busy && prompt.size > 0 && answer.size > 0

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Map fields</h1>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        <span className="font-medium text-[var(--text)]">{deck.deckName}</span>{' '}
        · {deck.noteTypeName} · {deck.notes.length} notes
        {position && position.total > 1
          ? ` · deck ${position.index} of ${position.total}`
          : ''}
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-[var(--text-dim)]">
              <th className="py-2 pr-4 font-medium">Field</th>
              <th className="px-2 py-2 font-medium">Prompt</th>
              <th className="px-2 py-2 font-medium">Answer</th>
              {samples.map((_, i) => (
                <th key={i} className="px-2 py-2 font-medium">
                  e.g. {i + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {deck.fieldNames.map((name, i) => (
              <tr key={i} className="border-b border-[var(--border)]">
                <td className="py-2 pr-4 font-medium">{name}</td>
                <td className="px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label={`${name} as prompt`}
                    checked={prompt.has(i)}
                    disabled={busy}
                    onChange={() => setRole('prompt', i)}
                  />
                </td>
                <td className="px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label={`${name} as answer`}
                    checked={answer.has(i)}
                    disabled={busy}
                    onChange={() => setRole('answer', i)}
                  />
                </td>
                {samples.map((note, s) => (
                  <td
                    key={s}
                    className="max-w-[12rem] truncate px-2 py-2 text-[var(--text-dim)]"
                  >
                    {plainText(note.fields[i] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={reverse}
          disabled={busy}
          onChange={(e) => setReverse(e.target.checked)}
        />
        Also create reverse cards (answer → prompt)
      </label>

      {first && (
        <dl className="mt-4 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 rounded-md bg-[var(--bg-elev)] p-3 text-sm">
          <dt className="text-[var(--text-dim)]">Prompt</dt>
          <dd className="truncate">
            {plainText(joinFields(first.fields, promptIdx)) || '—'}
          </dd>
          <dt className="text-[var(--text-dim)]">Answer</dt>
          <dd className="truncate">
            {plainText(joinFields(first.fields, answerIdx)) || '—'}
          </dd>
        </dl>
      )}

      <button
        type="button"
        disabled={!canConfirm}
        onClick={() =>
          onConfirm({
            promptFields: promptIdx,
            answerFields: answerIdx,
            reverse,
          })
        }
        className="mt-6 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)] disabled:opacity-50"
      >
        {position && position.index < position.total ? 'Next deck' : 'Import deck'}
      </button>
    </div>
  )
}
