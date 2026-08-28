import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db, type Grade } from '../db'
import { currentStreak } from './streak'
import type { SessionStats } from './useReviewSession'

const GRADE_LABEL: Record<Grade, string> = {
  1: 'Again',
  2: 'Hard',
  3: 'Good',
  4: 'Easy',
}
const GRADES: Grade[] = [1, 2, 3, 4]

function mmss(ms: number): string {
  const total = Math.round(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

interface Props {
  stats: SessionStats
  elapsedMs: number
  cram?: boolean
  onRestart: () => void
}

export function Summary({ stats, elapsedMs, cram = false, onRestart }: Props) {
  const streak = useLiveQuery(
    async () =>
      currentStreak(
        (await db.reviewLog.toArray()).map((r) => r.ts),
        Date.now(),
      ),
    [],
  )

  const accuracy = stats.reviewed
    ? Math.round((stats.correct / stats.reviewed) * 100)
    : 0
  const avgLatencyMs = stats.reviewed
    ? Math.round(stats.totalLatencyMs / stats.reviewed)
    : 0

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">
        {cram ? 'Cram complete' : 'Session complete'}
      </h1>
      {cram && stats.reviewed > 0 && (
        <p className="mt-1 text-sm text-[var(--text-dim)]">
          Cram answers don&apos;t change your schedule.
        </p>
      )}

      {stats.reviewed === 0 ? (
        <p className="mt-2 text-[var(--text-dim)]">No cards reviewed.</p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-[var(--text-dim)]">Reviewed</dt>
              <dd className="text-lg font-semibold">{stats.reviewed}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-dim)]">Accuracy</dt>
              <dd className="text-lg font-semibold">{accuracy}%</dd>
            </div>
            <div>
              <dt className="text-[var(--text-dim)]">Avg time</dt>
              <dd className="text-lg font-semibold">
                {(avgLatencyMs / 1000).toFixed(1)}s
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-dim)]">Elapsed</dt>
              <dd className="text-lg font-semibold">{mmss(elapsedMs)}</dd>
            </div>
          </dl>

          <div className="mt-6">
            <h2 className="text-sm font-medium text-[var(--text-dim)]">Grades</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {GRADES.map((g) => (
                <li key={g} className="flex items-center gap-3">
                  <span className="w-12">{GRADE_LABEL[g]}</span>
                  <span
                    className="inline-block h-3 rounded bg-[var(--accent)]"
                    style={{
                      width: `${stats.reviewed ? (stats.grades[g] / stats.reviewed) * 12 : 0}rem`,
                    }}
                  />
                  <span className="text-[var(--text-dim)]">{stats.grades[g]}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      <p className="mt-6 text-sm">
        {streak && streak > 0
          ? `🔥 ${streak}-day streak`
          : 'Study tomorrow to start a streak.'}
      </p>

      <div className="mt-6 flex items-center gap-4 text-sm">
        <button
          type="button"
          onClick={onRestart}
          className="rounded-md bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-contrast)]"
        >
          Study more
        </button>
        <Link to="/" className="text-[var(--accent)] underline">
          Back to decks
        </Link>
      </div>
    </section>
  )
}
