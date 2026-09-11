import { Link } from 'react-router-dom'

const PAGES = [
  {
    to: '/learn/kana',
    title: 'Kana',
    desc: 'Hiragana and katakana charts — gojūon, dakuten and yōon.',
  },
  {
    to: '/learn/radicals',
    title: 'Kangxi radicals',
    desc: 'The 214 radicals kanji are built from.',
  },
  {
    to: '/learn/kanji',
    title: 'Kanji (Grade 1)',
    desc: 'The 80 first-grade kyōiku kanji with readings and stroke order.',
  },
  {
    to: '/learn/browse',
    title: 'Browse a deck',
    desc: 'Read through every card in a deck with search, audio and lookup.',
  },
  {
    to: '/learn/grammar',
    title: 'Grammar guide',
    desc: 'A bundled beginner-to-intermediate grammar course (Yokubi, CC BY).',
  },
]

/** `/learn` — index of the reading and reference area, separate from review. */
export function Learn() {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Learn</h1>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        Reference charts and reading material, separate from your review queue.
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {PAGES.map((p) => (
          <li key={p.to}>
            <Link
              to={p.to}
              className="block rounded-lg border border-[var(--border)] p-4 hover:border-[var(--accent)]"
            >
              <div className="font-medium">{p.title}</div>
              <div className="mt-1 text-sm text-[var(--text-dim)]">{p.desc}</div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
