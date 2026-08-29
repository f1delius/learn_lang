import { useEffect, useState } from 'react'
import { loadStrokeOrder } from '../content/kanjivg'

interface Props {
  /** kanji to diagram — each must have a vendored SVG (see strokeOrderKanji).
   * Memoise at the call site: a new array each render reloads the SVGs. */
  kanji: string[]
}

/**
 * Numbered KanjiVG stroke-order diagrams for the kanji on a revealed card (D5).
 * SVGs load lazily and inherit `currentColor`; renders nothing until at least
 * one resolves, so a card with no vendored glyph shows no empty box.
 */
export function StrokeOrder({ kanji }: Props) {
  const [svgs, setSvgs] = useState<Record<string, string>>({})

  useEffect(() => {
    let live = true
    void Promise.all(
      kanji.map(async (k) => [k, await loadStrokeOrder(k)] as const),
    ).then((pairs) => {
      if (live) {
        setSvgs(
          Object.fromEntries(
            pairs.filter((p): p is [string, string] => p[1] !== null),
          ),
        )
      }
    })
    return () => {
      live = false
    }
  }, [kanji])

  const ready = kanji.filter((k) => svgs[k])
  if (!ready.length) return null

  return (
    <figure className="mt-6">
      <figcaption className="text-sm text-[var(--text-dim)]">Stroke order</figcaption>
      <div className="mt-2 flex flex-wrap gap-3">
        {ready.map((k) => (
          <div
            key={k}
            role="img"
            aria-label={`Stroke order for ${k}`}
            className="h-28 w-28 rounded-md border border-[var(--border)] bg-[var(--bg)] p-1 text-[var(--text)] [&_svg]:h-full [&_svg]:w-full"
            dangerouslySetInnerHTML={{ __html: svgs[k] }}
          />
        ))}
      </div>
      <figcaption className="mt-1.5 text-xs text-[var(--text-dim)]">
        Diagrams from{' '}
        <a
          href="https://kanjivg.tagaini.net"
          className="underline"
          target="_blank"
          rel="noreferrer"
        >
          KanjiVG
        </a>{' '}
        (© Ulrich Apel, CC BY-SA 3.0).
      </figcaption>
    </figure>
  )
}
