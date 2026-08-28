import type { DeckMapping } from '../db'

// Field-name heuristics for the auto-guessed mapping. The user corrects the
// guess on the field-mapping screen; these just pick a sane starting point.
const PROMPT_RE = /front|expression|word|kanji|term|question/i
const ANSWER_RE = /back|meaning|def|english|translation|reading|answer/i

/**
 * Guess which fields are the prompt and which are the answer from their names.
 * A field matching {@link PROMPT_RE} goes to the prompt; otherwise one matching
 * {@link ANSWER_RE} goes to the answer. If neither side matched anything, fall
 * back to field 0 → prompt, field 1 → answer.
 */
export function guessMapping(fieldNames: string[]): DeckMapping {
  const promptFields: number[] = []
  const answerFields: number[] = []

  fieldNames.forEach((name, i) => {
    if (PROMPT_RE.test(name)) promptFields.push(i)
    else if (ANSWER_RE.test(name)) answerFields.push(i)
  })

  if (promptFields.length === 0 && fieldNames.length > 0) {
    promptFields.push(0)
  }
  if (answerFields.length === 0 && fieldNames.length > 1) {
    const firstFree = fieldNames.findIndex((_, i) => !promptFields.includes(i))
    answerFields.push(firstFree === -1 ? 1 : firstFree)
  }

  return { promptFields, answerFields, reverse: false }
}

/** Join the given field indices' values with a space, skipping missing ones. */
export function joinFields(fields: string[], indices: number[]): string {
  return indices
    .map((i) => fields[i] ?? '')
    .join(' ')
    .trim()
}

/** Strip HTML tags and collapse whitespace — for previews and the A4 stub. */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
