import { normalize, stripHtml } from './normalize'

const SEPARATORS = /[;,/|\n]/

/**
 * Turn a raw answer field into the list of strings that count as a correct
 * answer. Strips HTML first, then splits on `;` `,` `/` `|` and newlines,
 * normalises each part, and expands a `(parenthetical)` fragment into two
 * variants — one keeping its text and one dropping it. Empties and duplicates
 * are removed.
 */
export function deriveAcceptedAnswers(raw: string): string[] {
  const answers = new Set<string>()

  for (const segment of stripHtml(raw).split(SEPARATORS)) {
    if (!segment.trim()) continue
    const variants = segment.includes('(')
      ? [segment.replace(/\([^)]*\)/g, ' '), segment.replace(/[()]/g, ' ')]
      : [segment]
    for (const variant of variants) {
      const normalized = normalize(variant)
      if (normalized) answers.add(normalized)
    }
  }

  return [...answers]
}
