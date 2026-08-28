import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  addBundledDeck,
  BUNDLED_DECKS,
  bundledSourceHash,
  installedBundledHashes,
} from '../content/bundledDecks'

export function Starter() {
  const installed = useLiveQuery(() => installedBundledHashes(), [])
  const [busyId, setBusyId] = useState<string | null>(null)

  const add = async (id: string) => {
    const deck = BUNDLED_DECKS.find((d) => d.id === id)
    if (!deck) return
    setBusyId(id)
    try {
      await addBundledDeck(deck)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Starter content</h1>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        Bundled Japanese decks to start studying without an Anki file. Adding a
        deck again refreshes its cards and keeps your review history.
      </p>

      <ul className="mt-6 divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {BUNDLED_DECKS.map((d) => {
          const isInstalled = installed?.has(bundledSourceHash(d.id)) ?? false
          const busy = busyId === d.id
          return (
            <li key={d.id} className="flex items-start justify-between gap-4 py-4">
              <div>
                <div className="font-medium">{d.name}</div>
                <div className="text-sm text-[var(--text-dim)]">{d.description}</div>
                <div className="mt-1 text-xs text-[var(--text-dim)]">
                  {d.rows.length} cards
                  {isInstalled && ' · added'}
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void add(d.id)}
                className={[
                  'shrink-0 rounded-md border px-3 py-1.5 text-sm disabled:opacity-50',
                  isInstalled
                    ? 'border-[var(--border)] text-[var(--text-dim)]'
                    : 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]',
                ].join(' ')}
              >
                {busy ? 'Adding…' : isInstalled ? 'Re-add' : 'Add to my decks'}
              </button>
            </li>
          )
        })}
      </ul>

      <p className="mt-6 text-xs text-[var(--text-dim)]">
        Radical and kanji glosses follow standard reference lists and align with
        the EDRDG{' '}
        <a
          href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project"
          className="underline"
          target="_blank"
          rel="noreferrer"
        >
          KANJIDIC
        </a>{' '}
        project (© EDRDG, CC BY-SA 4.0).
      </p>

      <p className="mt-4 text-sm">
        <Link to="/" className="text-[var(--accent)] underline">
          Back to your decks
        </Link>
      </p>
    </section>
  )
}
