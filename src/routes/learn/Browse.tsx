import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'

/** `/learn/browse` — pick a deck to read through card by card (G2). */
export function Browse() {
  const decks = useLiveQuery(async () => {
    const rows = await db.deck.toArray()
    rows.sort((a, b) => a.name.localeCompare(b.name))
    return Promise.all(
      rows.map(async (d) => ({
        id: d.id,
        name: d.name,
        count: await db.card.where('deckId').equals(d.id).count(),
      })),
    )
  }, [])

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Browse a deck</h1>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        Read through every card in a deck — not just what's due — with search,
        audio and dictionary lookup. Nothing here changes your schedule.
      </p>

      {decks && decks.length === 0 && (
        <p className="mt-6 text-sm text-[var(--text-dim)]">
          No decks yet.{' '}
          <Link to="/import" className="text-[var(--accent)] underline">
            Import a deck
          </Link>{' '}
          or add{' '}
          <Link to="/starter" className="text-[var(--accent)] underline">
            starter content
          </Link>
          .
        </p>
      )}

      {decks && decks.length > 0 && (
        <ul className="mt-6 divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {decks.map((d) => (
            <li key={d.id}>
              <Link
                to={`/learn/browse/${d.id}`}
                className="flex items-center justify-between py-3 hover:text-[var(--accent)]"
              >
                <span className="font-medium">{d.name}</span>
                <span className="text-sm text-[var(--text-dim)]">
                  {d.count} {d.count === 1 ? 'card' : 'cards'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-8 text-sm">
        <Link to="/learn" className="text-[var(--accent)] underline">
          Back to Learn
        </Link>
      </p>
    </section>
  )
}
