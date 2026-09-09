import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import kanjiJson from '../../content/jp/kanji-grade1.json'
import { StrokeOrder } from '../../review/StrokeOrder'

interface KanjiJsonRow {
  prompt: string
  answer: string
  tags: string[]
}

interface KanjiEntry {
  glyph: string
  gloss: string
  readings: string[]
}

// `answer` is `gloss (reading reading …)` — the same `(…)` convention the
// matcher's deriveAcceptedAnswers expects.
const KANJI: KanjiEntry[] = (kanjiJson as KanjiJsonRow[]).map((r) => {
  const m = r.answer.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  return {
    glyph: r.prompt,
    gloss: (m ? m[1] : r.answer).trim(),
    readings: m ? m[2].split(/\s+/).filter(Boolean) : [],
  }
})

export function Kanji() {
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState(KANJI[0].glyph)

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return KANJI
    return KANJI.filter(
      (k) =>
        k.glyph.includes(needle) ||
        k.gloss.toLowerCase().includes(needle) ||
        k.readings.some((r) => r.includes(needle)),
    )
  }, [q])

  const entry = KANJI.find((k) => k.glyph === selected) ?? null
  const strokeKanji = useMemo(() => (entry ? [entry.glyph] : []), [entry])

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Kanji (Grade 1)</h1>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        The 80 first-grade kyōiku kanji. Pick one for its readings and stroke
        order.
      </p>

      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Filter by glyph, meaning or reading"
        aria-label="Filter kanji"
        className="mt-4 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
      />

      <div className="mt-4 flex flex-wrap gap-2">
        {shown.map((k) => (
          <button
            key={k.glyph}
            type="button"
            onClick={() => setSelected(k.glyph)}
            aria-label={k.glyph}
            aria-pressed={k.glyph === selected}
            className={[
              'flex h-12 w-12 items-center justify-center rounded-md border text-2xl',
              k.glyph === selected
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'border-[var(--border)] hover:border-[var(--accent)]',
            ].join(' ')}
          >
            {k.glyph}
          </button>
        ))}
      </div>
      {shown.length === 0 && (
        <p className="mt-4 text-sm text-[var(--text-dim)]">
          No kanji match “{q}”.
        </p>
      )}

      {entry && (
        <div className="mt-8 rounded-lg border border-[var(--border)] bg-[var(--bg-elev)] p-4">
          <div className="flex items-baseline gap-4">
            <span className="text-5xl leading-none">{entry.glyph}</span>
            <div>
              <div className="font-medium">{entry.gloss}</div>
              {entry.readings.length > 0 && (
                <div className="mt-1 text-sm text-[var(--text-dim)]">
                  {entry.readings.join('、')}
                </div>
              )}
            </div>
          </div>
          <StrokeOrder kanji={strokeKanji} />
        </div>
      )}

      <p className="mt-8 text-sm">
        <Link to="/learn" className="text-[var(--accent)] underline">
          Back to Learn
        </Link>
      </p>
    </section>
  )
}
