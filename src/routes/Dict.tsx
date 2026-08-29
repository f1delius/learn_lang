import { DictPanel } from '../dict/DictPanel'

/** `/dict` — a standalone Japanese dictionary search over JMdict + KANJIDIC. */
export function Dict() {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Dictionary</h1>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        Look up Japanese words and kanji — readings, meanings, JLPT level and
        stroke count. Works offline once downloaded.
      </p>
      <div className="mt-6">
        <DictPanel autoFocus />
      </div>
    </section>
  )
}
