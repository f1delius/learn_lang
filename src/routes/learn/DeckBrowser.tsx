import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { DEFAULT_SETTINGS, db, type Scheduler } from '../../db'
import { DictPanel } from '../../dict/DictPanel'
import { CardHtml } from '../../review/CardHtml'
import { cardStatus, type CardStatus } from '../../review/cardStatus'
import { speak, speechText } from '../../review/tts'
import { useHasJapaneseVoice } from '../../review/useJapaneseVoice'

const PAGE = 100

const STATUS_LABEL: Record<CardStatus, string> = {
  new: 'New',
  learning: 'Learning',
  review: 'Review',
  mastered: 'Mastered',
  suspended: 'Suspended',
  leech: 'Leech',
}

const STATUS_CLASS: Record<CardStatus, string> = {
  new: 'bg-[var(--bg-elev)] text-[var(--text-dim)]',
  learning: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  review: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  mastered: 'bg-green-500/15 text-green-700 dark:text-green-300',
  suspended: 'bg-[var(--bg-elev)] text-[var(--text-dim)]',
  leech: 'bg-red-500/15 text-red-700 dark:text-red-300',
}

type StatusFilter = 'all' | 'new' | 'learning' | 'due' | 'mastered' | 'leech'
const STATUS_FILTERS: StatusFilter[] = [
  'all',
  'new',
  'learning',
  'due',
  'mastered',
  'leech',
]
// The `due` chip means a card in the FSRS review state.
const FILTER_STATUS: Record<Exclude<StatusFilter, 'all'>, CardStatus> = {
  new: 'new',
  learning: 'learning',
  due: 'review',
  mastered: 'mastered',
  leech: 'leech',
}

type Sort = 'prompt' | 'due' | 'lapses'
const SORT_LABEL: Record<Sort, string> = {
  prompt: 'Prompt',
  due: 'Due date',
  lapses: 'Lapses',
}

function plainText(html: string): string {
  return (
    new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ??
    ''
  )
}

/**
 * `/learn/browse/:deckId` — every card in a deck with its scheduling status,
 * text/status filters, audio and an inline dictionary lookup (G2). Read-only:
 * it never writes `card`, `reviewLog` or `scheduler`.
 */
export function DeckBrowser() {
  const { deckId = '' } = useParams()
  const hasVoice = useHasJapaneseVoice()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [sort, setSort] = useState<Sort>('prompt')
  const [limit, setLimit] = useState(PAGE)
  const [openDict, setOpenDict] = useState<string | null>(null)

  const data = useLiveQuery(async () => {
    const deck = await db.deck.get(deckId)
    if (!deck) return { missing: true as const }
    const cards = await db.card.where('deckId').equals(deckId).toArray()
    const schedRows = await db.scheduler.bulkGet(cards.map((c) => c.id))
    const settings = await db.settings.get('singleton')
    const byCard = new Map<string, Scheduler>()
    for (const s of schedRows) if (s) byCard.set(s.cardId, s)
    return {
      missing: false as const,
      deckName: deck.name,
      cards,
      byCard,
      leechThreshold:
        settings?.leechThreshold ?? DEFAULT_SETTINGS.leechThreshold,
    }
  }, [deckId])

  const rows = useMemo(() => {
    if (!data || data.missing) return []
    const { cards, byCard, leechThreshold } = data
    const needle = q.trim().toLowerCase()

    const enriched = cards.map((c) => {
      const sched = byCard.get(c.id)
      return {
        card: c,
        sched,
        status: cardStatus(sched, { leechThreshold }),
        prompt: plainText(c.promptText),
      }
    })

    const filtered = enriched.filter((r) => {
      if (status !== 'all' && r.status !== FILTER_STATUS[status]) return false
      if (!needle) return true
      return (
        r.prompt.toLowerCase().includes(needle) ||
        plainText(r.card.answerRaw).toLowerCase().includes(needle)
      )
    })

    filtered.sort((a, b) => {
      if (sort === 'prompt') return a.prompt.localeCompare(b.prompt)
      if (sort === 'due')
        return (a.sched?.due ?? Infinity) - (b.sched?.due ?? Infinity)
      return (b.sched?.lapses ?? -1) - (a.sched?.lapses ?? -1)
    })
    return filtered
  }, [data, q, status, sort])

  if (data?.missing) {
    return (
      <section>
        <p className="text-[var(--text-dim)]">That deck doesn't exist.</p>
        <p className="mt-4 text-sm">
          <Link to="/learn/browse" className="text-[var(--accent)] underline">
            Pick another deck
          </Link>
        </p>
      </section>
    )
  }

  const visible = rows.slice(0, limit)

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">
        {data?.deckName ?? 'Deck'}
      </h1>
      <p className="mt-1 text-sm text-[var(--text-dim)]">
        {rows.length} {rows.length === 1 ? 'card' : 'cards'}
        {data ? ` of ${data.cards.length}` : ''}
      </p>

      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setLimit(PAGE)
        }}
        placeholder="Filter by prompt or answer"
        aria-label="Filter cards"
        className="mt-4 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
      />

      <div className="mt-3 flex flex-wrap gap-1.5">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={status === f}
            onClick={() => {
              setStatus(f)
              setLimit(PAGE)
            }}
            className={[
              'rounded-full border px-3 py-1 text-xs capitalize',
              status === f
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'border-[var(--border)] text-[var(--text-dim)]',
            ].join(' ')}
          >
            {f}
          </button>
        ))}
      </div>

      <label className="mt-3 block text-sm text-[var(--text-dim)]">
        Sort by{' '}
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-sm text-[var(--text)]"
        >
          {(Object.keys(SORT_LABEL) as Sort[]).map((s) => (
            <option key={s} value={s}>
              {SORT_LABEL[s]}
            </option>
          ))}
        </select>
      </label>

      {rows.length === 0 && (
        <p className="mt-6 text-sm text-[var(--text-dim)]">No cards match.</p>
      )}

      <ul className="mt-4 divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {visible.map(({ card, sched, status: st }) => (
          <li key={card.id} className="py-3">
            <div className="flex items-start gap-3">
              <span
                className={[
                  'mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-xs font-medium',
                  STATUS_CLASS[st],
                ].join(' ')}
              >
                {STATUS_LABEL[st]}
              </span>
              <div className="min-w-0 flex-1">
                <CardHtml
                  html={card.promptText}
                  deckId={card.deckId}
                  className="text-lg leading-snug"
                />
                <CardHtml
                  html={card.answerRaw}
                  deckId={card.deckId}
                  className="mt-0.5 text-sm text-[var(--text-dim)]"
                />
                {card.acceptedAnswers.length > 1 && (
                  <p className="mt-0.5 text-xs text-[var(--text-dim)]">
                    Also accepted: {card.acceptedAnswers.join(', ')}
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-dim)]">
                  {st === 'review' && sched && (
                    <span>due {new Date(sched.due).toLocaleDateString()}</span>
                  )}
                  {sched && sched.lapses > 0 && (
                    <span>
                      {sched.lapses}{' '}
                      {sched.lapses === 1 ? 'lapse' : 'lapses'}
                    </span>
                  )}
                  {hasVoice && speechText(card) && (
                    <button
                      type="button"
                      onClick={() => {
                        const t = speechText(card)
                        if (t) speak(t)
                      }}
                      className="underline"
                    >
                      🔊 Speak
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setOpenDict((id) => (id === card.id ? null : card.id))
                    }
                    className="underline"
                  >
                    {openDict === card.id ? 'Hide dictionary' : 'Look up'}
                  </button>
                </div>
                {openDict === card.id && (
                  <div className="mt-2 rounded-md border border-[var(--border)] p-3">
                    <DictPanel
                      initialQuery={plainText(card.promptText)}
                      compact
                    />
                  </div>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {rows.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + PAGE)}
          className="mt-4 rounded-md border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-dim)]"
        >
          Show {Math.min(PAGE, rows.length - limit)} more
        </button>
      )}

      <p className="mt-8 text-sm">
        <Link to="/learn/browse" className="text-[var(--accent)] underline">
          All decks
        </Link>
      </p>
    </section>
  )
}
