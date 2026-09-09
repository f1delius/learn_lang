import { useCallback, useEffect, useRef, useState } from 'react'
import { db, type AnswerMode, type Card, type Grade, type ReviewSource } from '../db'
import { match } from '../matching'
import {
  buildCramQueue,
  buildQueue,
  deriveGrade,
  recordReview,
  undoLastReview,
} from '../srs'
import { buildChoices } from './buildChoices'
import { requeue } from './requeue'

export type Phase = 'loading' | 'empty' | 'teach' | 'prompt' | 'reveal' | 'done'

export interface Reveal {
  answerText: string
  correct: boolean
  fuzzy: boolean
  latencyMs: number
  autoGrade: Grade
}

export interface SessionStats {
  reviewed: number
  correct: number
  totalLatencyMs: number
  grades: Record<Grade, number>
}

const ZERO_STATS: SessionStats = {
  reviewed: 0,
  correct: 0,
  totalLatencyMs: 0,
  grades: { 1: 0, 2: 0, 3: 0, 4: 0 },
}

interface Snapshot {
  queue: Card[]
  index: number
  stats: SessionStats
}

export interface ReviewSessionApi {
  phase: Phase
  card: Card | undefined
  /** how the current card is answered; `'choice'` decks show {@link choices} */
  answerMode: AnswerMode
  /** the four options for the current card in choice mode, else null */
  choices: string[] | null
  reveal: Reveal | null
  overrideGrade: Grade | null
  stats: SessionStats
  /** current queue length (grows when a card is requeued) */
  total: number
  /** cards answered so far (0-based index into the queue) */
  position: number
  canUndo: boolean
  /** epoch ms the queue finished building, or 0 while loading */
  startedAt: number
  submit: (answerText: string) => void
  setOverride: (grade: Grade) => void
  commit: () => void
  /** leave the `teach` view and quiz the same card */
  learn: () => void
  undo: () => void
  end: () => void
}

/**
 * The `(teach?) → prompt → reveal → next` review state machine for one deck.
 * A brand-new card (no `scheduler` row) is shown once in the `teach` phase
 * before its first quiz when `settings.teachNewCards` is on (F1); `learn()`
 * advances to `prompt`. "Already taught this session" is tracked in memory, so a
 * lapse requeue or `undo()` never re-teaches. Builds the queue once on mount
 * ({@link buildQueue}), grades each answer by speed
 * ({@link deriveGrade}), writes it through {@link recordReview}, and requeues
 * lapses within the session. One level of undo, matching {@link undoLastReview}.
 *
 * The session is tied to the component instance — remount (e.g. a changed
 * `key`) to start a fresh one.
 *
 * In `cram` mode the queue is every card in the deck (schedule ignored,
 * shuffled) and each answer is logged with `source: 'cram'`, so `scheduler`
 * rows never move.
 */
export function useReviewSession(deckId: string, cram = false): ReviewSessionApi {
  const [phase, setPhase] = useState<Phase>('loading')
  const [queue, setQueue] = useState<Card[]>([])
  const [index, setIndex] = useState(0)
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [overrideGrade, setOverrideGrade] = useState<Grade | null>(null)
  const [stats, setStats] = useState<SessionStats>(ZERO_STATS)
  const [canUndo, setCanUndo] = useState(false)
  const [startedAt, setStartedAt] = useState(0)
  const [answerMode, setAnswerMode] = useState<AnswerMode>('type')
  const [choices, setChoices] = useState<string[] | null>(null)

  const shownAtRef = useRef(0)
  const teachRef = useRef(true)
  const taughtRef = useRef<Set<string>>(new Set())
  const speedRef = useRef({ speedFastMs: 2500, speedSlowMs: 9000 })
  const modeRef = useRef<AnswerMode>('type')
  const strictRef = useRef(false)
  const answerPoolRef = useRef<string[]>([])
  const snapshotRef = useRef<Snapshot | null>(null)
  const busyRef = useRef(false)

  /**
   * `'teach'` when `c` is a new card (no `scheduler` row) that the teach step
   * is on for and hasn't been taught yet this session, else `'prompt'`.
   */
  const startPhaseFor = useCallback(
    async (c: Card | undefined): Promise<'teach' | 'prompt'> => {
      if (!c || !teachRef.current || taughtRef.current.has(c.id)) return 'prompt'
      return (await db.scheduler.get(c.id)) ? 'prompt' : 'teach'
    },
    [],
  )

  /** Fresh shuffled options for `c`, or null outside choice mode. */
  const choicesFor = useCallback(
    (c: Card | undefined): string[] | null =>
      modeRef.current === 'choice' && c
        ? buildChoices(c.answerRaw, answerPoolRef.current)
        : null,
    [],
  )

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const [settings, deck] = await Promise.all([
        db.settings.get('singleton'),
        db.deck.get(deckId),
      ])
      if (cancelled) return
      const mode: AnswerMode = deck?.answerMode ?? 'type'
      modeRef.current = mode
      strictRef.current = deck?.strictMatch ?? false
      setAnswerMode(mode)
      if (settings) {
        teachRef.current = settings.teachNewCards
        speedRef.current =
          mode === 'choice'
            ? {
                speedFastMs: settings.speedFastMsChoice,
                speedSlowMs: settings.speedSlowMsChoice,
              }
            : {
                speedFastMs: settings.speedFastMs,
                speedSlowMs: settings.speedSlowMs,
              }
      }
      if (mode === 'choice') {
        answerPoolRef.current = (
          await db.card.where('deckId').equals(deckId).toArray()
        ).map((c) => c.answerRaw)
        if (cancelled) return
      }
      const q = cram
        ? await buildCramQueue(deckId)
        : await buildQueue(deckId, Date.now())
      if (cancelled) return
      const startPhase = await startPhaseFor(q[0])
      if (cancelled) return
      const now = Date.now()
      shownAtRef.current = now
      setStartedAt(now)
      setQueue(q)
      setChoices(choicesFor(q[0]))
      setPhase(q.length === 0 ? 'empty' : startPhase)
    })()
    return () => {
      cancelled = true
    }
  }, [deckId, cram, choicesFor, startPhaseFor])

  const card = queue[index]

  const submit = useCallback(
    (answerText: string) => {
      if (phase !== 'prompt' || !card || busyRef.current) return
      busyRef.current = true
      const latencyMs = Date.now() - shownAtRef.current
      void (async () => {
        const m = match(answerText, card.acceptedAnswers, {
          strict: strictRef.current,
        })
        const s = await db.scheduler.get(card.id)
        const autoGrade = deriveGrade(
          { correct: m.correct, fuzzy: m.fuzzy, latencyMs },
          { reps: s?.reps ?? 0, medianLatencyMs: s?.medianLatencyMs ?? 0 },
          speedRef.current,
        )
        setReveal({
          answerText,
          correct: m.correct,
          fuzzy: m.fuzzy,
          latencyMs,
          autoGrade,
        })
        setOverrideGrade(null)
        setCanUndo(false)
        setPhase('reveal')
        busyRef.current = false
      })()
    },
    [phase, card],
  )

  const commit = useCallback(() => {
    if (phase !== 'reveal' || !card || !reveal || busyRef.current) return
    busyRef.current = true
    const grade = overrideGrade ?? reveal.autoGrade
    const source: ReviewSource = cram
      ? 'cram'
      : overrideGrade !== null && overrideGrade !== reveal.autoGrade
        ? 'override'
        : 'auto'
    snapshotRef.current = { queue, index, stats }
    void (async () => {
      await recordReview({
        cardId: card.id,
        answerText: reveal.answerText,
        correct: reveal.correct,
        fuzzy: reveal.fuzzy,
        latencyMs: reveal.latencyMs,
        grade,
        source,
      })
      const grades = { ...stats.grades }
      grades[grade] += 1
      const nextStats: SessionStats = {
        reviewed: stats.reviewed + 1,
        correct: stats.correct + (reveal.correct ? 1 : 0),
        totalLatencyMs: stats.totalLatencyMs + reveal.latencyMs,
        grades,
      }
      const nextQueue = grade === 1 ? requeue(queue, index, card) : queue
      const nextIndex = index + 1
      const nextPhase =
        nextIndex >= nextQueue.length
          ? 'done'
          : await startPhaseFor(nextQueue[nextIndex])
      setStats(nextStats)
      setQueue(nextQueue)
      setIndex(nextIndex)
      setChoices(choicesFor(nextQueue[nextIndex]))
      setReveal(null)
      setOverrideGrade(null)
      setCanUndo(true)
      shownAtRef.current = Date.now()
      setPhase(nextPhase)
      busyRef.current = false
    })()
  }, [
    phase,
    card,
    reveal,
    overrideGrade,
    queue,
    index,
    stats,
    cram,
    choicesFor,
    startPhaseFor,
  ])

  const learn = useCallback(() => {
    if (phase !== 'teach' || !card || busyRef.current) return
    taughtRef.current.add(card.id)
    shownAtRef.current = Date.now()
    setPhase('prompt')
  }, [phase, card])

  const undo = useCallback(() => {
    const snap = snapshotRef.current
    if (!canUndo || !snap || busyRef.current) return
    busyRef.current = true
    void (async () => {
      await undoLastReview()
      setQueue(snap.queue)
      setIndex(snap.index)
      setStats(snap.stats)
      setChoices(choicesFor(snap.queue[snap.index]))
      setReveal(null)
      setOverrideGrade(null)
      setCanUndo(false)
      snapshotRef.current = null
      shownAtRef.current = Date.now()
      setPhase('prompt')
      busyRef.current = false
    })()
  }, [canUndo, choicesFor])

  const end = useCallback(() => {
    setPhase((p) => (p === 'loading' ? p : 'done'))
  }, [])

  return {
    phase,
    card,
    answerMode,
    choices,
    reveal,
    overrideGrade,
    stats,
    total: queue.length,
    position: index,
    canUndo,
    startedAt,
    submit,
    setOverride: setOverrideGrade,
    commit,
    learn,
    undo,
    end,
  }
}
