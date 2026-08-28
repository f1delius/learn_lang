import { useEffect } from 'react'
import { CardHtml } from './CardHtml'

interface Props {
  choices: string[]
  deckId: string
  canUndo: boolean
  onSubmit: (answerText: string) => void
  onUndo: () => void
}

/**
 * Pick-from-four answering for `answerMode: 'choice'` decks. Options render as
 * card HTML (images included); number keys 1–N pick. Submits the chosen option's
 * raw text, which the normal {@link match} pipeline then grades.
 */
export function ChoiceForm({ choices, deckId, canUndo, onSubmit, onUndo }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= choices.length) {
        e.preventDefault()
        onSubmit(choices[n - 1])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [choices, onSubmit])

  return (
    <div className="mt-8">
      <ul className="grid gap-3 sm:grid-cols-2">
        {choices.map((choice, i) => (
          <li key={`${i}-${choice}`}>
            <button
              type="button"
              onClick={() => onSubmit(choice)}
              className="flex w-full items-center gap-3 rounded-md border border-[var(--border)] px-3 py-3 text-left text-lg hover:border-[var(--accent)]"
            >
              <span className="text-sm text-[var(--text-dim)]">{i + 1}</span>
              <CardHtml html={choice} deckId={deckId} />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center gap-3 text-sm">
        <button
          type="button"
          onClick={() => onSubmit('')}
          className="rounded-md border border-[var(--border)] px-3 py-2"
        >
          Skip — I don’t know
        </button>
        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="ml-auto text-[var(--text-dim)] underline"
          >
            Undo last
          </button>
        )}
      </div>
    </div>
  )
}
