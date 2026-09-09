import { useDeferredValue, useEffect, useState } from 'react'
import { lookup } from './index'
import type {
  DictKanji,
  DictLoadProgress,
  DictLookupResult,
  DictWord,
} from './types'
import { useDict } from './useDict'

const PHASE_LABEL: Record<DictLoadProgress['phase'], string> = {
  'download-jmdict': 'Downloading JMdict',
  'parse-jmdict': 'Reading JMdict',
  'store-words': 'Building the word index',
  'download-kanjidic': 'Downloading KANJIDIC',
  'store-kanji': 'Building the kanji index',
  done: 'Done',
}

interface Props {
  initialQuery?: string
  autoFocus?: boolean
  /** shrink the pre-download prompt to a single line (embedded in the review screen) */
  compact?: boolean
}

export function DictPanel({
  initialQuery = '',
  autoFocus = false,
  compact = false,
}: Props) {
  const dict = useDict()
  const [query, setQuery] = useState(initialQuery)
  const deferred = useDeferredValue(query)
  const trimmed = deferred.trim()
  const [hits, setHits] = useState<{
    query: string
    result: DictLookupResult
  } | null>(null)

  const posLabel = (code: string): string => dict.meta?.posTags[code] ?? code

  useEffect(() => {
    if (!dict.ready || !trimmed) return
    let live = true
    void lookup(trimmed).then((result) => {
      if (live) setHits({ query: trimmed, result })
    })
    return () => {
      live = false
    }
  }, [trimmed, dict.ready])

  if (!dict.ready) {
    return <DictInstall dict={dict} compact={compact} />
  }

  // Only show results that match what's currently typed (drops stale hits while
  // a newer query resolves, and clears when the box is emptied).
  const result = hits && hits.query === trimmed ? hits.result : null
  const empty =
    trimmed !== '' &&
    result != null &&
    result.words.length === 0 &&
    result.kanji.length === 0

  return (
    <div>
      <input
        type="search"
        value={query}
        autoFocus={autoFocus}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Japanese word, reading, rōmaji or kanji"
        aria-label="Dictionary search"
        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
      />

      {empty && (
        <p className="mt-4 text-sm text-[var(--text-dim)]">
          No matches for “{trimmed}”.
        </p>
      )}

      {result && result.kanji.length > 0 && (
        <section className="mt-4">
          {result.kanji.map((k) => (
            <KanjiEntry key={k.literal} kanji={k} />
          ))}
        </section>
      )}

      {result && result.words.length > 0 && (
        <section className="mt-4">
          {result.words.map((w) => (
            <WordEntry key={w.id} word={w} posLabel={posLabel} />
          ))}
        </section>
      )}

      <Attribution />
    </div>
  )
}

function DictInstall({
  dict,
  compact = false,
}: {
  dict: ReturnType<typeof useDict>
  compact?: boolean
}) {
  const { loading, progress, error, load } = dict

  if (compact && !loading) {
    return (
      <div>
        <button
          type="button"
          onClick={load}
          className="text-sm text-[var(--text-dim)] underline"
        >
          Download the dictionary (~13&nbsp;MB) for readings and example words
        </button>
        {error && <p className="mt-2 text-sm text-[var(--accent)]">{error}</p>}
        <Attribution />
      </div>
    )
  }

  return (
    <div className="rounded-md border border-[var(--border)] p-4">
      <p className="text-sm">
        The Japanese dictionary (JMdict + KANJIDIC, ~13&nbsp;MB) downloads once and
        is then stored on this device for offline use.
      </p>
      {error && <p className="mt-2 text-sm text-[var(--accent)]">{error}</p>}
      {loading && progress ? (
        <div className="mt-3">
          <p className="text-sm text-[var(--text-dim)]">
            {PHASE_LABEL[progress.phase]}
            {progress.ratio != null && ` — ${Math.round(progress.ratio * 100)}%`}
            …
          </p>
          <div className="mt-1 h-1 w-full rounded bg-[var(--bg-elev)]">
            <div
              className="h-1 rounded bg-[var(--accent)] transition-[width]"
              style={{ width: `${(progress.ratio ?? 0.5) * 100}%` }}
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={load}
          className="mt-3 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)]"
        >
          Download dictionary
        </button>
      )}
      <Attribution />
    </div>
  )
}

function WordEntry({
  word,
  posLabel,
}: {
  word: DictWord
  posLabel: (code: string) => string
}) {
  const headword = word.kanji[0] ?? word.kana[0]
  return (
    <article className="border-b border-[var(--border)] py-3 last:border-b-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-xl" lang="ja">
          {headword}
        </span>
        {word.kana.length > 0 && word.kanji.length > 0 && (
          <span className="text-[var(--text-dim)]" lang="ja">
            {word.kana.join('、')}
          </span>
        )}
        {word.common && (
          <span className="rounded bg-[var(--bg-elev)] px-1.5 py-0.5 text-xs uppercase tracking-wide text-[var(--text-dim)]">
            common
          </span>
        )}
      </div>
      <ol className="mt-1 list-inside list-decimal space-y-0.5 text-sm">
        {word.senses.map((sense, i) => (
          <li key={i}>
            {sense.partOfSpeech.length > 0 && (
              <span className="mr-1 italic text-[var(--text-dim)]">
                {sense.partOfSpeech.map(posLabel).join(', ')}
              </span>
            )}
            {sense.glosses.join('; ')}
          </li>
        ))}
      </ol>
    </article>
  )
}

function KanjiEntry({ kanji }: { kanji: DictKanji }) {
  return (
    <article className="flex gap-4 border-b border-[var(--border)] py-3 last:border-b-0">
      <span className="text-4xl leading-none" lang="ja">
        {kanji.literal}
      </span>
      <div className="min-w-0 text-sm">
        <p>{kanji.meanings.join(', ') || '—'}</p>
        <dl className="mt-1 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 text-[var(--text-dim)]">
          {kanji.onReadings.length > 0 && (
            <>
              <dt>On</dt>
              <dd lang="ja">{kanji.onReadings.join('、')}</dd>
            </>
          )}
          {kanji.kunReadings.length > 0 && (
            <>
              <dt>Kun</dt>
              <dd lang="ja">{kanji.kunReadings.join('、')}</dd>
            </>
          )}
          <dt>Strokes</dt>
          <dd>{kanji.strokeCount ?? '—'}</dd>
          {kanji.jlpt != null && (
            <>
              <dt>JLPT</dt>
              <dd>N{kanji.jlpt}</dd>
            </>
          )}
          {kanji.grade != null && kanji.grade <= 10 && (
            <>
              <dt>Grade</dt>
              <dd>{kanji.grade}</dd>
            </>
          )}
        </dl>
      </div>
    </article>
  )
}

function Attribution() {
  return (
    <p className="mt-4 text-xs text-[var(--text-dim)]">
      Dictionary data from{' '}
      <a
        className="underline"
        href="https://www.edrdg.org/jmdict/j_jmdict.html"
        target="_blank"
        rel="noreferrer"
      >
        JMdict
      </a>{' '}
      and{' '}
      <a
        className="underline"
        href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project"
        target="_blank"
        rel="noreferrer"
      >
        KANJIDIC
      </a>
      , © the{' '}
      <a
        className="underline"
        href="https://www.edrdg.org/"
        target="_blank"
        rel="noreferrer"
      >
        Electronic Dictionary Research and Development Group
      </a>
      , used under{' '}
      <a
        className="underline"
        href="https://creativecommons.org/licenses/by-sa/4.0/"
        target="_blank"
        rel="noreferrer"
      >
        CC BY-SA 4.0
      </a>
      .
    </p>
  )
}
