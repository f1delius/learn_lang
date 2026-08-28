/** Local calendar-day key for a timestamp. */
function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function shiftDay(ts: number, days: number): number {
  const d = new Date(ts)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

/**
 * How many consecutive days up to `now` have at least one review. Today counts
 * if it has a review; if it doesn't yet, the streak is measured from yesterday
 * so a day still in progress doesn't read as broken.
 */
export function currentStreak(reviewTimestamps: number[], now: number): number {
  if (reviewTimestamps.length === 0) return 0

  const days = new Set(reviewTimestamps.map(dayKey))
  let cursor = days.has(dayKey(now)) ? now : shiftDay(now, -1)
  let streak = 0
  while (days.has(dayKey(cursor))) {
    streak++
    cursor = shiftDay(cursor, -1)
  }
  return streak
}
