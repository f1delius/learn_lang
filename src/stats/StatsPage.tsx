import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import {
  computeStats,
  type DayCount,
  type MaturityBucket,
  type MaturityCounts,
  type RetentionWeek,
  type StatsData,
} from './computeStats'

const MATURITY_ORDER: MaturityBucket[] = [
  'new',
  'learning',
  'young',
  'mature',
  'mastered',
]
const MATURITY_LABEL: Record<MaturityBucket, string> = {
  new: 'New',
  learning: 'Learning',
  young: 'Young',
  mature: 'Mature',
  mastered: 'Mastered',
}
// The ordinal blue ramp (index 0 = New … 4 = Mastered).
const MATURITY_COLOR: Record<MaturityBucket, string> = {
  new: 'var(--viz-1)',
  learning: 'var(--viz-2)',
  young: 'var(--viz-3)',
  mature: 'var(--viz-4)',
  mastered: 'var(--viz-5)',
}

// Heatmap intensity buckets: [empty, 1–2, 3–5, 6–10, 11+].
const HEAT_COLORS = [
  'var(--border)',
  'var(--viz-2)',
  'var(--viz-3)',
  'var(--viz-4)',
  'var(--viz-5)',
]
function heatLevel(count: number): number {
  if (count === 0) return 0
  if (count <= 2) return 1
  if (count <= 5) return 2
  if (count <= 10) return 3
  return 4
}

function total(counts: MaturityCounts): number {
  return MATURITY_ORDER.reduce((n, k) => n + counts[k], 0)
}

export function StatsPage() {
  const stats = useLiveQuery(() => computeStats(), [])

  if (!stats) {
    return <p className="text-[var(--text-dim)]">Loading…</p>
  }

  const hasData =
    stats.totalReviews > 0 || total(stats.maturityOverall) > 0

  return (
    <section className="space-y-10">
      <h1 className="text-2xl font-semibold tracking-tight">Stats</h1>

      {!hasData ? (
        <p className="text-[var(--text-dim)]">
          Nothing to chart yet.{' '}
          <Link to="/" className="text-[var(--accent)] underline">
            Study a deck
          </Link>{' '}
          and come back.
        </p>
      ) : (
        <>
          <Totals stats={stats} />
          <Heatmap days={stats.reviewsPerDay} />
          <Retention weeks={stats.retentionByWeek} />
          <Forecast days={stats.forecast} />
          <Maturity stats={stats} />
          <Leeches leeches={stats.leeches} threshold={stats.leechThreshold} />
        </>
      )}
    </section>
  )
}

function Totals({ stats }: { stats: StatsData }) {
  const m = stats.maturityOverall
  const tiles = [
    { label: 'Reviews', value: stats.totalReviews.toLocaleString() },
    { label: 'Day streak', value: String(stats.currentStreak) },
    { label: 'Cards', value: String(total(m)) },
    { label: 'Mature + mastered', value: String(m.mature + m.mastered) },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map((t) => (
        <div
          key={t.label}
          className="rounded-lg border border-[var(--border)] px-3 py-2"
        >
          <div className="text-xl font-semibold tabular-nums">{t.value}</div>
          <div className="text-xs text-[var(--text-dim)]">{t.label}</div>
        </div>
      ))}
    </div>
  )
}

function Heatmap({ days }: { days: DayCount[] }) {
  // `days` starts on a Sunday, so every 7 entries is one column (week).
  const weeks: DayCount[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))

  return (
    <div>
      <SectionHead
        title="Reviews per day"
        sub="Last 26 weeks. Darker means more reviews."
      />
      <div className="mt-3 overflow-x-auto">
        <div className="flex gap-[3px]">
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-[3px]">
              {week.map((d) => (
                <div
                  key={d.day}
                  title={`${d.count} review${d.count === 1 ? '' : 's'} · ${d.day}`}
                  className="h-[11px] w-[11px] rounded-[2px]"
                  style={{ background: HEAT_COLORS[heatLevel(d.count)] }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1 text-xs text-[var(--text-dim)]">
        <span>less</span>
        {HEAT_COLORS.map((c) => (
          <span
            key={c}
            className="h-[11px] w-[11px] rounded-[2px]"
            style={{ background: c }}
          />
        ))}
        <span>more</span>
      </div>
    </div>
  )
}

function Retention({ weeks }: { weeks: RetentionWeek[] }) {
  const W = 640
  const H = 160
  const PAD = { top: 12, right: 12, bottom: 22, left: 34 }
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom

  const x = (i: number) =>
    PAD.left + (weeks.length <= 1 ? 0 : (i / (weeks.length - 1)) * plotW)
  const y = (r: number) => PAD.top + (1 - r) * plotH

  // Break the path where a week has no recall attempts.
  const segments = useMemo(() => {
    const out: { i: number; r: number }[][] = []
    let run: { i: number; r: number }[] = []
    weeks.forEach((w, i) => {
      if (w.retention === null) {
        if (run.length) out.push(run)
        run = []
      } else {
        run.push({ i, r: w.retention })
      }
    })
    if (run.length) out.push(run)
    return out
  }, [weeks])

  const anyData = segments.length > 0

  return (
    <div>
      <SectionHead
        title="Retention"
        sub="Share of recall attempts answered correctly, by week. Target line at 90%."
      />
      {!anyData ? (
        <p className="mt-2 text-sm text-[var(--text-dim)]">
          Not enough review history yet.
        </p>
      ) : (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mt-3 w-full"
          role="img"
          aria-label="Weekly retention line chart"
        >
          {[0, 0.5, 0.9, 1].map((tick) => (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--border)"
                strokeWidth={tick === 0.9 ? 1.5 : 1}
                strokeDasharray={tick === 0.9 ? '4 3' : undefined}
              />
              <text
                x={PAD.left - 6}
                y={y(tick) + 3}
                textAnchor="end"
                fontSize="10"
                fill="var(--text-dim)"
              >
                {Math.round(tick * 100)}%
              </text>
            </g>
          ))}
          {segments.map((seg, si) => (
            <polyline
              key={si}
              fill="none"
              stroke="var(--viz-3)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={seg.map((p) => `${x(p.i)},${y(p.r)}`).join(' ')}
            />
          ))}
          {weeks.map((w, i) =>
            w.retention === null ? null : (
              <circle
                key={w.weekStart}
                cx={x(i)}
                cy={y(w.retention)}
                r={3}
                fill="var(--viz-3)"
              >
                <title>{`${w.weekStart}: ${Math.round(w.retention * 100)}% (${w.correct}/${w.reviews})`}</title>
              </circle>
            ),
          )}
          <text
            x={PAD.left}
            y={H - 6}
            fontSize="10"
            fill="var(--text-dim)"
          >
            {weeks[0]?.weekStart}
          </text>
          <text
            x={W - PAD.right}
            y={H - 6}
            textAnchor="end"
            fontSize="10"
            fill="var(--text-dim)"
          >
            {weeks.at(-1)?.weekStart}
          </text>
        </svg>
      )}
    </div>
  )
}

function Forecast({ days }: { days: DayCount[] }) {
  const max = Math.max(1, ...days.map((d) => d.count))
  return (
    <div>
      <SectionHead
        title="Due forecast"
        sub="Cards coming due over the next 30 days (overdue shown on day 1)."
      />
      <div className="mt-3 flex h-36 items-end gap-[3px]">
        {days.map((d, i) => (
          <div
            key={d.day}
            title={`${d.count} due · ${d.day}`}
            className="flex-1 rounded-t-[2px]"
            style={{
              height: `${(d.count / max) * 100}%`,
              minHeight: d.count > 0 ? 2 : 0,
              background: i === 0 ? 'var(--viz-5)' : 'var(--viz-3)',
            }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-[var(--text-dim)]">
        <span>today</span>
        <span>+30d</span>
      </div>
    </div>
  )
}

function Maturity({ stats }: { stats: StatsData }) {
  const rows = [
    { deckId: '__all__', deckName: 'All decks', counts: stats.maturityOverall },
    ...stats.maturityByDeck,
  ]
  return (
    <div>
      <SectionHead title="Card maturity" sub="Where each deck's cards sit." />
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-dim)]">
        {MATURITY_ORDER.map((b) => (
          <span key={b} className="flex items-center gap-1">
            <span
              className="h-3 w-3 rounded-[2px]"
              style={{ background: MATURITY_COLOR[b] }}
            />
            {MATURITY_LABEL[b]}
          </span>
        ))}
      </div>
      <div className="mt-3 space-y-3">
        {rows.map((row) => {
          const t = total(row.counts)
          return (
            <div key={row.deckId}>
              <div className="flex justify-between text-sm">
                <span className={row.deckId === '__all__' ? 'font-medium' : ''}>
                  {row.deckName}
                </span>
                <span className="text-[var(--text-dim)] tabular-nums">
                  {MATURITY_ORDER.map((b) => row.counts[b]).join(' · ')}
                </span>
              </div>
              <div className="mt-1 flex h-3 gap-[2px] overflow-hidden rounded-[2px]">
                {t === 0 ? (
                  <div className="flex-1 bg-[var(--border)]" />
                ) : (
                  MATURITY_ORDER.map((b) =>
                    row.counts[b] === 0 ? null : (
                      <div
                        key={b}
                        title={`${MATURITY_LABEL[b]}: ${row.counts[b]}`}
                        style={{
                          width: `${(row.counts[b] / t) * 100}%`,
                          background: MATURITY_COLOR[b],
                        }}
                      />
                    ),
                  )
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Leeches({
  leeches,
  threshold,
}: {
  leeches: StatsData['leeches']
  threshold: number
}) {
  return (
    <div>
      <SectionHead
        title="Leeches"
        sub={`Cards with ${threshold} or more lapses — the ones fighting back. Suspend them in Settings.`}
      />
      {leeches.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--text-dim)]">
          No leeches. Nice.
        </p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-xs text-[var(--text-dim)]">
            <tr>
              <th className="py-1 pr-3 font-medium">Card</th>
              <th className="py-1 pr-3 font-medium">Deck</th>
              <th className="py-1 text-right font-medium">Lapses</th>
            </tr>
          </thead>
          <tbody>
            {leeches.map((l) => (
              <tr key={l.cardId} className="border-t border-[var(--border)]">
                <td className="max-w-[20rem] truncate py-1 pr-3">
                  {l.prompt}
                  {l.suspended && (
                    <span className="ml-2 text-xs text-[var(--text-dim)]">
                      (suspended)
                    </span>
                  )}
                </td>
                <td className="py-1 pr-3 text-[var(--text-dim)]">{l.deckName}</td>
                <td className="py-1 text-right tabular-nums">{l.lapses}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function SectionHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <h2 className="font-medium">{title}</h2>
      <p className="text-sm text-[var(--text-dim)]">{sub}</p>
    </div>
  )
}
