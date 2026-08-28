import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { deckStats } from '../review/deckStats'

export function Home() {
  const decks = useLiveQuery(async () => {
    const rows = await db.deck.toArray()
    rows.sort((a, b) => a.name.localeCompare(b.name))
    const now = Date.now()
    return Promise.all(
      rows.map(async (d) => {
        const stats = await deckStats(d.id, now)
        return {
          id: d.id,
          name: d.name,
          newAvailable: Math.min(d.newPerDay, stats.fresh),
          stats,
        }
      }),
    )
  }, [])

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Your decks</h1>

      {decks && decks.length === 0 && (
        <p className="mt-2 text-[var(--text-dim)]">
          No decks yet.{' '}
          <Link to="/import" className="text-[var(--accent)] underline">
            Import a deck
          </Link>{' '}
          or add{' '}
          <Link to="/starter" className="text-[var(--accent)] underline">
            starter content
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
                    {d.stats.due} due · {d.newAvailable} new ·{' '}
                    {d.stats.learning} learning · {d.stats.mastered} mastered
                    {d.stats.suspended > 0 && ` · ${d.stats.suspended} suspended`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/study/${d.id}?cram=1`}
                    className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-dim)]"
                  >
                    Cram
                  </Link>
                  <Link
                    to={`/study/${d.id}`}
                    className={[
                      'rounded-md border px-3 py-1.5 text-sm',
                      d.stats.toStudy > 0
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'border-[var(--border)] text-[var(--text-dim)]',
                    ].join(' ')}
                  >
                    {d.stats.toStudy > 0 ? 'Study' : 'Review'}
                  </Link>
                </div>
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
