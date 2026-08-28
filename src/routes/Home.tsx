import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'

export function Home() {
  const decks = useLiveQuery(async () => {
    const rows = await db.deck.toArray()
    rows.sort((a, b) => a.name.localeCompare(b.name))
    return Promise.all(
      rows.map(async (d) => ({
        id: d.id,
        name: d.name,
        noteTypeName: d.noteTypeName,
        cardCount: await db.card.where('deckId').equals(d.id).count(),
      })),
    )
  }, [])

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Your decks</h1>

      {decks && decks.length === 0 && (
        <p className="mt-2 text-[var(--text-dim)]">
          No decks yet.{' '}
          <Link to="/import" className="text-[var(--accent)] underline">
            Import an Anki deck
          </Link>{' '}
          to get started.
        </p>
      )}

      {decks && decks.length > 0 && (
        <>
          <ul className="mt-4 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {decks.map((d) => (
              <li key={d.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="font-medium">{d.name}</div>
                  <div className="text-sm text-[var(--text-dim)]">
                    {d.cardCount} card{d.cardCount === 1 ? '' : 's'} ·{' '}
                    {d.noteTypeName}
                  </div>
                </div>
                <Link
                  to={`/study/${d.id}`}
                  className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm hover:text-[var(--text)]"
                >
                  Study
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm">
            <Link to="/import" className="text-[var(--accent)] underline">
              Import another deck
            </Link>
          </p>
        </>
      )}
    </section>
  )
}
