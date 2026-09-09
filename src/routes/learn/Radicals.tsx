import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import radicalsJson from '../../content/jp/radicals.json'

interface RadicalJsonRow {
  prompt: string
  answer: string
  tags: string[]
}

function kangxiNumber(tags: string[], index: number): number {
  const tag = tags.find((t) => /^kangxi-\d+$/.test(t))
  return tag ? Number(tag.slice('kangxi-'.length)) : index + 1
}

const RADICALS = (radicalsJson as RadicalJsonRow[]).map((r, i) => ({
  n: kangxiNumber(r.tags, i),
  glyph: r.prompt,
  meaning: r.answer,
}))

export function Radicals() {
  const [q, setQ] = useState('')
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return RADICALS
    return RADICALS.filter(
      (r) => r.glyph.includes(needle) || r.meaning.toLowerCase().includes(needle),
    )
  }, [q])

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Kangxi radicals</h1>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        The 214 classical radicals kanji are built from, in traditional order.
      </p>

      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Filter by glyph or meaning"
        aria-label="Filter radicals"
        className="mt-4 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
      />

      <table className="mt-4 w-full border-collapse text-sm">
        <thead>
          <tr className="text-left text-[var(--text-dim)]">
            <th className="w-12 py-2 font-medium">#</th>
            <th className="w-16 py-2 font-medium">Radical</th>
            <th className="py-2 font-medium">Meaning</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n} className="border-t border-[var(--border)]">
              <td className="py-2 text-[var(--text-dim)]">{r.n}</td>
              <td className="py-2 text-xl">{r.glyph}</td>
              <td className="py-2">{r.meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="mt-4 text-sm text-[var(--text-dim)]">
          No radicals match “{q}”.
        </p>
      )}

      <p className="mt-8 text-sm">
        <Link to="/learn" className="text-[var(--accent)] underline">
          Back to Learn
        </Link>
      </p>
    </section>
  )
}
