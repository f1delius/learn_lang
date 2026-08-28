/**
 * Levenshtein edit distance — the minimum number of single-character
 * insertions, deletions, or substitutions to turn `a` into `b`. Iterative,
 * two-row implementation; operates on UTF-16 code units, which is fine for the
 * Latin and kana answer strings this app compares.
 */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length

  let prevRow = Array.from({ length: b.length + 1 }, (_, i) => i)
  const currRow = new Array<number>(b.length + 1)

  for (let i = 1; i <= a.length; i++) {
    currRow[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      currRow[j] = Math.min(
        prevRow[j] + 1,
        currRow[j - 1] + 1,
        prevRow[j - 1] + cost,
      )
    }
    prevRow = currRow.slice()
  }

  return prevRow[b.length]
}
