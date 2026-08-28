import { State } from 'ts-fsrs'
import { db, DEFAULT_SETTINGS, type ReviewLog, type Scheduler } from '../db'
import { stripHtml } from '../matching/normalize'
import { currentStreak } from '../review/streak'

/** Default leech threshold — the user can change it in Settings (`leechThreshold`). */
export const LEECH_LAPSES = 4
/** A review card counts as "mature" once its stability reaches this many days. */
export const MATURE_STABILITY_DAYS = 21

const HEATMAP_WEEKS = 26
const RETENTION_WEEKS = 12
const FORECAST_DAYS = 30

export type MaturityBucket =
  | 'new'
  | 'learning'
  | 'young'
  | 'mature'
  | 'mastered'

export type MaturityCounts = Record<MaturityBucket, number>

export interface DayCount {
  /** local calendar day, `YYYY-MM-DD` */
  day: string
  count: number
}

export interface RetentionWeek {
  /** local date of the week's Sunday, `YYYY-MM-DD` */
  weekStart: string
  reviews: number
  correct: number
  /** `correct / reviews`, or `null` for a week with no recall attempts */
  retention: number | null
}

export interface DeckMaturity {
  deckId: string
  deckName: string
  counts: MaturityCounts
}

export interface Leech {
  cardId: string
  deckId: string
  deckName: string
  /** prompt with HTML stripped, whitespace collapsed */
  prompt: string
  lapses: number
  due: number
  suspended: boolean
}

export interface StatsData {
  generatedAt: number
  totalReviews: number
  /** consecutive days up to today with at least one review */
  currentStreak: number
  /** one entry per day for the last `HEATMAP_WEEKS` weeks, ending today */
  reviewsPerDay: DayCount[]
  /** one entry per week for the last `RETENTION_WEEKS` weeks */
  retentionByWeek: RetentionWeek[]
  /** one entry per day for the next `FORECAST_DAYS` days (overdue folded into day 0) */
  forecast: DayCount[]
  maturityByDeck: DeckMaturity[]
  maturityOverall: MaturityCounts
  /** lapse count at which a card is listed as a leech */
  leechThreshold: number
  leeches: Leech[]
}

function startOfDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function addDays(ts: number, n: number): number {
  const d = new Date(ts)
  d.setDate(d.getDate() + n)
  return d.getTime()
}

/** Local date of the Sunday that starts `ts`'s week. */
function startOfWeek(ts: number): number {
  const d = new Date(startOfDay(ts))
  d.setDate(d.getDate() - d.getDay())
  return d.getTime()
}

function dayKey(ts: number): string {
  const d = new Date(ts)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function emptyCounts(): MaturityCounts {
  return { new: 0, learning: 0, young: 0, mature: 0, mastered: 0 }
}

/** Which maturity bucket a card is in, given its scheduler row (or none). */
function maturityBucket(s: Scheduler | undefined): MaturityBucket {
  if (!s) return 'new'
  if (s.mastered) return 'mastered'
  if (s.state === State.Learning || s.state === State.Relearning) return 'learning'
  return s.stability >= MATURE_STABILITY_DAYS ? 'mature' : 'young'
}

/** Chronological order for one card's own log (ms `ts`, then `seq` as tiebreak). */
function byTime(a: ReviewLog, b: ReviewLog): number {
  return a.ts - b.ts || a.seq - b.seq
}

function reviewsPerDay(reviews: ReviewLog[], now: number): DayCount[] {
  const counts = new Map<string, number>()
  for (const r of reviews) {
    const k = dayKey(r.ts)
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  const today = startOfDay(now)
  const start = startOfWeek(addDays(today, -(HEATMAP_WEEKS * 7 - 1)))
  const out: DayCount[] = []
  for (let t = start; t <= today; t = addDays(t, 1)) {
    const k = dayKey(t)
    out.push({ day: k, count: counts.get(k) ?? 0 })
  }
  return out
}

/**
 * True retention by week: of every review that was *not* a card's first-ever
 * exposure (i.e. an actual recall attempt), what fraction was correct.
 */
function retentionByWeek(reviews: ReviewLog[], now: number): RetentionWeek[] {
  const byCard = new Map<string, ReviewLog[]>()
  for (const r of reviews) {
    const arr = byCard.get(r.cardId)
    if (arr) arr.push(r)
    else byCard.set(r.cardId, [r])
  }

  const agg = new Map<number, { reviews: number; correct: number }>()
  for (const arr of byCard.values()) {
    arr.sort(byTime)
    for (let i = 1; i < arr.length; i++) {
      const week = startOfWeek(arr[i].ts)
      const a = agg.get(week) ?? { reviews: 0, correct: 0 }
      a.reviews++
      if (arr[i].correct) a.correct++
      agg.set(week, a)
    }
  }

  const lastWeek = startOfWeek(now)
  const out: RetentionWeek[] = []
  for (let i = RETENTION_WEEKS - 1; i >= 0; i--) {
    const w = startOfWeek(addDays(lastWeek, -7 * i))
    const a = agg.get(w)
    out.push({
      weekStart: dayKey(w),
      reviews: a?.reviews ?? 0,
      correct: a?.correct ?? 0,
      retention: a && a.reviews > 0 ? a.correct / a.reviews : null,
    })
  }
  return out
}

function forecast(schedulers: Scheduler[], now: number): DayCount[] {
  const today = startOfDay(now)
  const out: DayCount[] = []
  const index = new Map<string, number>()
  for (let i = 0; i < FORECAST_DAYS; i++) {
    const k = dayKey(addDays(today, i))
    index.set(k, i)
    out.push({ day: k, count: 0 })
  }
  for (const s of schedulers) {
    if (s.mastered) continue
    const dueDay = s.due < today ? today : startOfDay(s.due)
    const i = index.get(dayKey(dueDay))
    if (i !== undefined) out[i].count++
  }
  return out
}

/** All stats for the dashboard, derived purely from `reviewLog` + `scheduler`. */
export async function computeStats(now: number = Date.now()): Promise<StatsData> {
  const [reviews, schedulers, cards, decks, settings] = await Promise.all([
    db.reviewLog.toArray(),
    db.scheduler.toArray(),
    db.card.toArray(),
    db.deck.toArray(),
    db.settings.get('singleton'),
  ])
  const leechThreshold = settings?.leechThreshold ?? DEFAULT_SETTINGS.leechThreshold

  const schedByCard = new Map(schedulers.map((s) => [s.cardId, s]))
  const cardById = new Map(cards.map((c) => [c.id, c]))
  const deckName = new Map(decks.map((d) => [d.id, d.name]))

  const maturityOverall = emptyCounts()
  const perDeck = new Map<string, MaturityCounts>()
  for (const d of decks) perDeck.set(d.id, emptyCounts())
  for (const c of cards) {
    const bucket = maturityBucket(schedByCard.get(c.id))
    maturityOverall[bucket]++
    const dc = perDeck.get(c.deckId)
    if (dc) dc[bucket]++
  }

  const maturityByDeck: DeckMaturity[] = decks
    .map((d) => ({
      deckId: d.id,
      deckName: d.name,
      counts: perDeck.get(d.id) ?? emptyCounts(),
    }))
    .sort((a, b) => a.deckName.localeCompare(b.deckName))

  const leeches: Leech[] = schedulers
    .filter((s) => s.lapses >= leechThreshold)
    .map((s) => {
      const card = cardById.get(s.cardId)
      const deckId = card?.deckId ?? ''
      return {
        cardId: s.cardId,
        deckId,
        deckName: deckName.get(deckId) ?? '(unknown deck)',
        prompt: card
          ? stripHtml(card.promptText).replace(/\s+/g, ' ').trim()
          : '(card missing)',
        lapses: s.lapses,
        due: s.due,
        suspended: s.suspended,
      }
    })
    .sort((a, b) => b.lapses - a.lapses || a.prompt.localeCompare(b.prompt))

  return {
    generatedAt: now,
    totalReviews: reviews.length,
    currentStreak: currentStreak(
      reviews.map((r) => r.ts),
      now,
    ),
    reviewsPerDay: reviewsPerDay(reviews, now),
    retentionByWeek: retentionByWeek(reviews, now),
    forecast: forecast(schedulers, now),
    maturityByDeck,
    maturityOverall,
    leechThreshold,
    leeches,
  }
}
