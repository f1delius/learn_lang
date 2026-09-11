import { Link } from 'react-router-dom'
import { grammarManifest, type GrammarChapterMeta } from '../../content/grammar'

/** Each chapter with whether it starts a new (or newly-ungrouped) run —
 * `group` changes twice: entering "ABSOLUTE BEGINNER" etc, and leaving it
 * again for the trailing FAQ/Credits appendix. */
function withGroupBoundaries(
  chapters: GrammarChapterMeta[],
): { chapter: GrammarChapterMeta; isNewGroup: boolean }[] {
  return chapters.map((chapter, i) => ({
    chapter,
    isNewGroup: i === 0 || chapters[i - 1].group !== chapter.group,
  }))
}

/** `/learn/grammar` — chapter list for the bundled Yokubi grammar guide (G3). */
export function Grammar() {
  const items = withGroupBoundaries(grammarManifest.chapters)

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Grammar guide</h1>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        A beginner-to-intermediate Japanese grammar course — read start to
        finish, or dip into a lesson as reference. Not spaced-repetition
        content, just reading.
      </p>

      <nav className="mt-6">
        {items.map(({ chapter: c, isNewGroup }) => {
          const isLesson = /^Lesson \d+:/.test(c.title)
          return (
            <div key={c.slug} className={isNewGroup ? 'mt-4' : ''}>
              {isNewGroup && c.group && (
                <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--text-dim)]">
                  {c.group}
                </h2>
              )}
              <Link
                to={`/learn/grammar/${c.slug}`}
                className={[
                  'block border-b border-[var(--border)] py-2 hover:text-[var(--accent)]',
                  isLesson ? 'pl-4 text-sm text-[var(--text-dim)]' : 'font-medium',
                ].join(' ')}
              >
                {c.title}
              </Link>
            </div>
          )
        })}
      </nav>

      <p className="mt-8 text-xs text-[var(--text-dim)]">
        Adapted from{' '}
        <a
          href="https://yoku.bi"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          Yokubi — The Common Grammar Guide
        </a>{' '}
        by Morg, used under{' '}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          CC BY 4.0
        </a>
        .
      </p>

      <p className="mt-4 text-sm">
        <Link to="/learn" className="text-[var(--accent)] underline">
          Back to Learn
        </Link>
      </p>
    </section>
  )
}
