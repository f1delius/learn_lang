import { useState } from 'react'

interface Props {
  canUndo: boolean
  onSubmit: (answerText: string) => void
  onUndo: () => void
}

/**
 * The answer box for one prompt. Mounted fresh per card (keyed on queue
 * position by the parent), so it always starts empty and focused.
 */
export function AnswerForm({ canUndo, onSubmit, onUndo }: Props) {
  const [input, setInput] = useState('')

  return (
    <div className="mt-8">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit(input)
        }}
      >
        <input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-label="Your answer"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-lg"
        />
        <div className="mt-3 flex items-center gap-3 text-sm">
          <button
            type="submit"
            className="rounded-md bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-contrast)]"
          >
            Check
          </button>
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
        <p className="mt-2 text-xs text-[var(--text-dim)]">
          Press Enter with an empty box if you don’t know it.
        </p>
      </form>
    </div>
  )
}
