import { useParams } from 'react-router-dom'

export function Study() {
  const { deckId } = useParams()
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Study</h1>
      <p className="mt-2 text-[var(--text-dim)]">
        Review session for deck <code>{deckId}</code> lands in Phase A6.
      </p>
    </section>
  )
}
