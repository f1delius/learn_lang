import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Grade } from '../db'
import { DictPanel } from '../dict/DictPanel'
import { AnswerForm } from './AnswerForm'
import { CardHtml } from './CardHtml'
import { ChoiceForm } from './ChoiceForm'
import { ExampleSentence } from './ExampleSentence'
import { exampleHeadword } from './exampleSentence'
import { wantsKanaInput } from './kanaInput'
import { KanaNoteCard } from './KanaNote'
import { kanaNote } from './kanaNotes'
import { StrokeOrder } from './StrokeOrder'
import { strokeOrderKanji } from './strokeOrder'
import { Summary } from './Summary'
import { speak, speechText, stopSpeaking } from './tts'
import { useHasJapaneseVoice } from './useJapaneseVoice'
import { useReviewSession } from './useReviewSession'

const GRADE_LABEL: Record<Grade, string> = {
  1: 'Again',
  2: 'Hard',
  3: 'Good',
  4: 'Easy',
}
const GRADES: Grade[] = [1, 2, 3, 4]

function mmss(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** The card prompt as plain text, for seeding a dictionary lookup. */
function plainText(html: string): string {
  return (
    new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ??
    ''
  )
}

interface Props {
  deckId: string
  deckName: string
  cram?: boolean
  onRestart: () => void
}

export function ReviewSession({ deckId, deckName, cram = false, onRestart }: Props) {
  const s = useReviewSession(deckId, cram)
  const [now, setNow] = useState(() => Date.now())

  const { phase, card, reveal, overrideGrade } = s
  const effectiveGrade: Grade | null = reveal
    ? (overrideGrade ?? reveal.autoGrade)
    : null

  // TTS: speak the card's Japanese side when the answer is revealed (D4).
  const speakOnReveal = useLiveQuery(
    () => db.settings.get('singleton').then((r) => r?.speakOnReveal ?? true),
    [],
    true,
  )
  const hasJaVoice = useHasJapaneseVoice()
  const term = card ? speechText(card) : null
  const canSpeak = hasJaVoice && term !== null

  // Kanji shown on the card that have a vendored stroke-order diagram (D5) —
  // on the reveal screen and the F1 teach view.
  const showAnswerSide = phase === 'reveal' || phase === 'teach'
  const strokeKanji = useMemo(
    () => (showAnswerSide && card ? strokeOrderKanji(card) : []),
    [showAnswerSide, card],
  )

  // The card's word to pull a Tanaka Corpus example sentence for (F2).
  const exHeadword = useMemo(
    () => (showAnswerSide && card ? exampleHeadword(card) : null),
    [showAnswerSide, card],
  )

  // Gojūon note when the prompt is a single kana.
  const kNote = useMemo(
    () => (card ? kanaNote(plainText(card.promptText)) : null),
    [card],
  )

  // running clock, stopped once the session ends
  useEffect(() => {
    if (phase === 'done' || phase === 'empty' || phase === 'loading') return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [phase])

  // speak the term when a card is revealed or shown in the teach view; stop it
  // when moving on or leaving
  useEffect(() => {
    if (showAnswerSide && speakOnReveal && term) speak(term)
    return stopSpeaking
  }, [showAnswerSide, s.position, speakOnReveal, term])

  // keyboard: Esc ends; in teach, Enter quizzes; in reveal, 1–4 override and
  // Enter continues; R replays the term whenever the answer side is showing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // let the dictionary search box keep its own keys (Esc clears it, etc.)
      const el = e.target as HTMLElement | null
      if (el?.tagName === 'INPUT' && el.getAttribute('type') === 'search') return
      if (e.key === 'Escape') {
        s.end()
        return
      }
      if (el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA') return
      if ((e.key === 'r' || e.key === 'R') && term && showAnswerSide) {
        e.preventDefault()
        speak(term)
        return
      }
      if (phase === 'teach') {
        if (e.key === 'Enter') {
          e.preventDefault()
          s.learn()
        }
        return
      }
      if (phase !== 'reveal') return
      if (e.key === 'Enter') {
        e.preventDefault()
        s.commit()
      } else if (e.key >= '1' && e.key <= '4') {
        e.preventDefault()
        s.setOverride(Number(e.key) as Grade)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, s, term, showAnswerSide])

  if (phase === 'loading') {
    return <p className="text-[var(--text-dim)]">Building your queue…</p>
  }

  if (phase === 'empty') {
    return (
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">{deckName}</h1>
        <p className="mt-2 text-[var(--text-dim)]">
          {cram
            ? 'This deck has no cards to cram.'
            : 'Nothing due right now. Come back later, or raise new cards per day in Settings.'}
        </p>
      </section>
    )
  }

  if (phase === 'done') {
    return (
      <Summary
        stats={s.stats}
        elapsedMs={now - s.startedAt}
        cram={cram}
        onRestart={onRestart}
      />
    )
  }

  const accuracy = s.stats.reviewed
    ? Math.round((s.stats.correct / s.stats.reviewed) * 100)
    : 0
  const progress = s.total ? Math.min(1, s.position / s.total) : 0

  return (
    <section>
      <div className="flex items-center gap-4 text-sm text-[var(--text-dim)]">
        {cram && (
          <span className="rounded bg-[var(--bg-elev)] px-1.5 py-0.5 text-xs font-medium uppercase tracking-wide">
            Cram
          </span>
        )}
        <span>
          {s.position} / {s.total}
        </span>
        <span>{accuracy}% correct</span>
        <span>{mmss(now - s.startedAt)}</span>
        <button
          type="button"
          onClick={s.end}
          className="ml-auto rounded-md border border-[var(--border)] px-2 py-1"
        >
          End
        </button>
      </div>
      <div className="mt-2 h-1 w-full rounded bg-[var(--bg-elev)]">
        <div
          className="h-1 rounded bg-[var(--accent)]"
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      {card && (
        <CardHtml
          html={card.promptText}
          deckId={deckId}
          className="mt-10 text-center text-3xl leading-snug"
        />
      )}

      {phase === 'teach' && card && (
        <div className="mt-8">
          <p className="text-sm font-medium text-[var(--text-dim)]">
            New card — study it, then quiz yourself
          </p>

          {canSpeak && (
            <button
              type="button"
              onClick={() => term && speak(term)}
              className="mt-3 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
            >
              🔊 Replay{' '}
              <span className="text-xs text-[var(--text-dim)]">R</span>
            </button>
          )}

          <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-[var(--text-dim)]">Answer</dt>
            <dd>
              <CardHtml html={card.answerRaw} deckId={deckId} />
            </dd>
            {card.acceptedAnswers.length > 1 && (
              <>
                <dt className="text-[var(--text-dim)]">Also accepted</dt>
                <dd>{card.acceptedAnswers.join(', ')}</dd>
              </>
            )}
          </dl>

          <ExampleSentence headword={exHeadword} deckId={deckId} />

          {strokeKanji.length > 0 && <StrokeOrder kanji={strokeKanji} />}

          <button
            type="button"
            autoFocus
            onClick={s.learn}
            className="mt-5 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)]"
          >
            Quiz me <span className="text-xs opacity-70">Enter</span>
          </button>
        </div>
      )}

      {phase === 'prompt' &&
        (s.answerMode === 'choice' && s.choices ? (
          <ChoiceForm
            key={s.position}
            choices={s.choices}
            deckId={deckId}
            canUndo={s.canUndo}
            onSubmit={s.submit}
            onUndo={s.undo}
          />
        ) : (
          <AnswerForm
            key={s.position}
            canUndo={s.canUndo}
            kanaInput={!!card && wantsKanaInput(card)}
            onSubmit={s.submit}
            onUndo={s.undo}
          />
        ))}

      {phase === 'reveal' && reveal && card && (
        <div className="mt-8">
          <p
            className={
              reveal.correct
                ? 'font-semibold text-green-600 dark:text-green-400'
                : 'font-semibold text-red-600 dark:text-red-400'
            }
          >
            {reveal.correct
              ? reveal.fuzzy
                ? 'Close — counted as correct'
                : 'Correct'
              : 'Incorrect'}
          </p>

          {canSpeak && (
            <button
              type="button"
              onClick={() => term && speak(term)}
              className="mt-3 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
            >
              🔊 Replay{' '}
              <span className="text-xs text-[var(--text-dim)]">R</span>
            </button>
          )}

          <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-[var(--text-dim)]">
              {s.answerMode === 'choice' ? 'You picked' : 'You typed'}
            </dt>
            <dd>
              {!reveal.answerText ? (
                <em>(nothing)</em>
              ) : s.answerMode === 'choice' ? (
                <CardHtml html={reveal.answerText} deckId={deckId} />
              ) : (
                reveal.answerText
              )}
            </dd>
            <dt className="text-[var(--text-dim)]">Answer</dt>
            <dd>
              <CardHtml html={card.answerRaw} deckId={deckId} />
            </dd>
            {card.acceptedAnswers.length > 1 && (
              <>
                <dt className="text-[var(--text-dim)]">Also accepted</dt>
                <dd>{card.acceptedAnswers.join(', ')}</dd>
              </>
            )}
          </dl>

          <ExampleSentence headword={exHeadword} deckId={deckId} />

          {strokeKanji.length > 0 && <StrokeOrder kanji={strokeKanji} />}

          <div className="mt-5">
            <div className="flex items-center gap-2">
              {GRADES.map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={effectiveGrade === g}
                  onClick={() => s.setOverride(g)}
                  className={[
                    'rounded-md border px-3 py-1.5 text-sm',
                    effectiveGrade === g
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'border-[var(--border)]',
                  ].join(' ')}
                >
                  {g} · {GRADE_LABEL[g]}
                </button>
              ))}
              <span className="ml-2 text-xs text-[var(--text-dim)]">
                {overrideGrade === null || overrideGrade === reveal.autoGrade
                  ? 'auto'
                  : 'override'}
              </span>
            </div>
            <button
              type="button"
              autoFocus
              onClick={s.commit}
              className="mt-4 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)]"
            >
              Continue
            </button>
          </div>

          <div className="mt-6 space-y-4 border-t border-[var(--border)] pt-4">
            {kNote && <KanaNoteCard note={kNote} />}
            <div>
              <p className="mb-2 text-sm font-medium text-[var(--text-dim)]">
                Look it up
              </p>
              <DictPanel
                key={s.position}
                initialQuery={plainText(card.promptText)}
                compact
              />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
