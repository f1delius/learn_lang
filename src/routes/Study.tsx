import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../db'
import { ReviewSession } from '../review/ReviewSession'

export function Study() {
  const { deckId } = useParams()
  const [searchParams] = useSearchParams()
  const cram = searchParams.get('cram') === '1'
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
      key={`${cram ? 'cram' : 'study'}-${round}`}
      deckId={deck.id}
      deckName={deck.name}
      cram={cram}
      onRestart={() => setRound((r) => r + 1)}
    />
  )
}
