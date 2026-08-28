import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useParams } from 'react-router-dom'
import { db } from '../db'
import { ReviewSession } from '../review/ReviewSession'

export function Study() {
  const { deckId } = useParams()
  const [round, setRound] = useState(0)
  const deck = useLiveQuery(async () => {
    if (!deckId) return null
    return (await db.deck.get(deckId)) ?? null
  }, [deckId])

  if (deck === undefined) {
    return <p className="text-[var(--text-dim)]">Loading…</p>
  }

  if (deck === null) {
    return (
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Deck not found</h1>
        <p className="mt-2 text-sm">
          <Link to="/" className="text-[var(--accent)] underline">
            Back to your decks
          </Link>
        </p>
      </section>
    )
  }

  return (
    <ReviewSession
      key={round}
      deckId={deck.id}
      deckName={deck.name}
      onRestart={() => setRound((r) => r + 1)}
    />
  )
}
