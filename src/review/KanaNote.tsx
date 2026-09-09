import type { KanaNote } from './kanaNotes'

/** Reveal-screen learning card for a single-kana prompt (see {@link kanaNote}). */
export function KanaNoteCard({ note }: { note: KanaNote }) {
  return (
    <div className="rounded-md border border-[var(--border)] p-3 text-sm">
      <div className="flex items-baseline gap-2">
        <span className="text-2xl leading-none" lang="ja">
          {note.kana}
        </span>
        <span className="text-[var(--text-dim)]">
          {note.romaji} · {note.script} · {note.position}
        </span>
      </div>
      {note.example && (
        <p className="mt-2">
          As in{' '}
          <span className="text-base" lang="ja">
            {note.example.word}
          </span>{' '}
          — {note.example.meaning}
        </p>
      )}
      {note.note && <p className="mt-1 text-[var(--text-dim)]">{note.note}</p>}
    </div>
  )
}
