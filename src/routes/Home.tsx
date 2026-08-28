import { Link } from 'react-router-dom'

export function Home() {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Your decks</h1>
      <p className="mt-2 text-[var(--text-dim)]">
        No decks yet.{' '}
        <Link to="/import" className="text-[var(--accent)] underline">
          Import an Anki deck
        </Link>{' '}
        to get started.
      </p>
    </section>
  )
}
