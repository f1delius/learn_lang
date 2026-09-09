import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import hiraganaJson from '../../content/jp/hiragana.json'
import katakanaJson from '../../content/jp/katakana.json'
import { speak } from '../../review/tts'
import { useHasJapaneseVoice } from '../../review/useJapaneseVoice'
import { buildKanaChart, type KanaRow } from './kanaChart'

const HIRAGANA = hiraganaJson as KanaRow[]
const KATAKANA = katakanaJson as KanaRow[]

export function Kana() {
  const [script, setScript] = useState<'hiragana' | 'katakana'>('hiragana')
  const hasVoice = useHasJapaneseVoice()
  const sections = useMemo(
    () => buildKanaChart(script === 'hiragana' ? HIRAGANA : KATAKANA),
    [script],
  )

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Kana</h1>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        The full gojūon plus dakuten, handakuten and yōon, with rōmaji.
        {hasVoice && ' Tap a kana to hear it.'}
      </p>

      <div className="mt-4 inline-flex rounded-md border border-[var(--border)] p-0.5 text-sm">
        {(['hiragana', 'katakana'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setScript(s)}
            className={[
              'rounded px-3 py-1 capitalize',
              script === s
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'text-[var(--text-dim)]',
            ].join(' ')}
          >
            {s}
          </button>
        ))}
      </div>

      {sections.map((section) => (
        <div key={section.id} className="mt-8">
          <h2 className="text-lg font-medium">{section.title}</h2>
          <div className="mt-2 overflow-x-auto">
            <table className="border-collapse">
              <tbody>
                {section.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.cells.map((cell, ci) =>
                      cell ? (
                        <td key={ci} className="p-0.5">
                          <button
                            type="button"
                            onClick={() => speak(cell.kana)}
                            aria-label={`${cell.kana} (${cell.romaji})`}
                            className="flex h-14 w-14 flex-col items-center justify-center rounded-md border border-[var(--border)] hover:border-[var(--accent)]"
                          >
                            <span className="text-xl leading-none">
                              {cell.kana}
                            </span>
                            <span className="mt-1 text-xs text-[var(--text-dim)]">
                              {cell.romaji}
                            </span>
                          </button>
                        </td>
                      ) : (
                        <td key={ci} className="p-0.5" />
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <p className="mt-8 text-sm">
        <Link to="/learn" className="text-[var(--accent)] underline">
          Back to Learn
        </Link>
      </p>
    </section>
  )
}
