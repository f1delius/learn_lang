# Implementation Plan: "learn_lang" — vocab-first language learning web app

A phased build. **Each phase is designed to be executed in its own fresh session.**
Every session should read the four "Shared context" sections below, then the one phase
it is doing, then work only within that phase's scope.

---

## Status

| Phase | Name | Status |
|---|---|---|
| A1 | Scaffold + data layer + deploy | ✅ done |
| A2 | Anki `.apkg` parser (legacy schema) | ✅ done |
| A3 | Import flow + field mapping + persistence | ✅ done |
| A4 | Answer-matching library | ✅ done |
| A5 | SRS core | ✅ done |
| A6 | Review session + home + settings + wire-up | ✅ done |
| A7 | PWA / offline / deploy hardening | ✅ done |
| B1 | Modern `.anki21b` format | ✅ done |
| B2 | Media (images) from `.apkg` | ✅ done |
| B3 | Multiple-choice answer mode | ✅ done |
| B4 | Stats screen | ✅ done |
| B5 | Leech detection + cram mode | ✅ done |
| B6 | CSV / TSV import | ✅ done |
| C1 | Sync protocol + merge logic | ✅ done |
| C2 | WebRTC transport via `trystero` + QR pairing | ✅ done (2-device WebRTC test pending) |
| C3 | Pure QR/paste SDP fallback transport | ✅ done (2-device WiFi test pending) |
| D1 | Bundled JP kana/radical/kanji decks + starter screen | ✅ done |
| D2 | Dictionary lookup (JMdict + KANJIDIC2) | ✅ done |
| D3 | Furigana rendering + `wanakana` IME input | ✅ done |
| D4 | TTS pronunciation | ✅ done |
| D5 | KanjiVG stroke-order diagrams | ✅ done |
| E1 | FSRS parameter self-optimization | ✅ done (needs a cross-origin-isolated page — see Phase E1 note) |
| E2 | Full Anki template rendering + audio | ⬜ not started |

Each phase ticks its own row and commits.

---

## Context

The user wants a vocab-first language-learning website that **imports Anki decks
(`.apkg`)** so any language can be studied (Japanese first: hiragana, katakana, radicals,
vocab). Core loop: a card is shown → the user **types or picks the meaning** → the app
grades it partly by **how fast and correctly** it was answered → that grade drives a
spaced-repetition scheduler so known cards appear less often, and cards whose memory is
very stable leave the daily queue for occasional review.

The repo is currently empty (only a `CLAUDE.md` of coding guidelines). This is greenfield.
The first deliverable that matters is **Part A** — the smallest thing usable every day.
Everything else (modern Anki format, media, sync, Japanese content, stats) is staged
behind it as independent follow-on phases.

---

## Shared context 1 — Locked decisions

| Area | Choice | Consequence |
|------|--------|-------------|
| Storage | **Local-first**, browser IndexedDB, no backend, no accounts | All logic is client-side |
| Sync | **Peer-to-peer over WebRTC**, no server the user runs (Part C) | Merge model must be conflict-free by construction |
| Scheduler | **FSRS-6** (`ts-fsrs`) + **speed-based auto-grading** (no grade buttons) + **mastery retirement** by memory-stability threshold | |
| MVP scope | **Generic Anki import + typed-answer review.** Language-agnostic. Japanese content is Part D | |
| Frontend | **React + Vite + TypeScript** | |
| Hosting | Static build → free static host (Cloudflare Pages / GitHub Pages) for HTTPS + PWA install | Host holds no user data |

**On "retire after 1000 solves":** met via FSRS *stability*, not a counter. With real
spacing you reach year-long intervals after ~10 good reps, never 1000. Raw review count is
still shown on the card for satisfaction, but retirement is `stability >= threshold`.

---

## Shared context 2 — Architecture

```
                 ┌─────────────────────────────────────────────┐
                 │  React SPA (PWA, installable, offline)       │
  .apkg file ───▶│  import worker: fflate → fzstd → sql.js      │
                 │        → notes / fields / decks              │
                 │                                             │
                 │  Dexie (IndexedDB)                           │
                 │   • deck, note, card          (content)      │
                 │   • reviewLog  (append-only, SOURCE OF TRUTH)│
                 │   • scheduler  (materialized from reviewLog) │
                 │   • settings, syncState                      │
                 │                                             │
                 │  srs/       ts-fsrs wrapper, speed→grade,    │
                 │             replay, queue builder            │
                 │  matching/  normalize + fuzzy + wanakana     │
                 │  sync/      WebRTC merge (Part C)            │
                 └─────────────────────────────────────────────┘
```

**Central principle — event sourcing for review state.** Every answer is written as an
immutable row to `reviewLog`. The `scheduler` store (due date, stability, difficulty,
state, mastered flag) is a **materialized view**: recompute a card's scheduler row by
folding that card's `reviewLog` entries (sorted by `ts`) through FSRS from an empty card.
This is the natural FSRS design, and it makes:
- **undo** = pop the last event, re-fold;
- **stats** = aggregate the log;
- **P2P sync** = union the two devices' logs by event `id`, re-fold affected cards →
  both devices converge deterministically, no conflict resolution needed.

Sync *code* is Part C. The *log* exists from Phase A1.

### Data model (Dexie stores — define all of these in Phase A1, even if unused yet)

```ts
deck        { id, name, sourceHash, noteTypeName, fieldNames: string[],
              mapping: { promptFields: number[], answerFields: number[], reverse: boolean } | null,
              newPerDay: number, createdAt, updatedAt, deviceId }
note        { id, deckId, ankiGuid, fields: string[], tags: string[] }
card        { id, noteId, deckId, direction: 'fwd' | 'rev',
              promptText: string, answerRaw: string, acceptedAnswers: string[] }
reviewLog   { id, cardId, deckId, ts, deviceId, seq,
              answerText, correct: boolean, fuzzy: boolean, latencyMs,
              grade: 1 | 2 | 3 | 4, source: 'auto' | 'override' }
scheduler   { cardId, due, stability, difficulty, state, reps, lapses,
              lastReviewTs, medianLatencyMs, mastered: boolean }
settings    { id: 'singleton', targetRetention, maximumInterval, masteryStabilityDays,
              speedFastMs, speedSlowMs, theme, lastBackupAt }
syncState   { peerId, lastSeqSeen }
meta        { id: 'singleton', deviceId, schemaVersion }
```

---

## Shared context 3 — Tech stack

| Purpose | Package | Notes |
|---|---|---|
| Framework | `react`, `react-dom`, `react-router-dom`, `vite`, `typescript` | TS strict mode |
| Storage | `dexie`, `dexie-react-hooks` | |
| Unzip | `fflate` | `unzipSync` |
| zstd decompress | `fzstd` | only for `.anki21b` (Part B1) |
| SQLite (read-only) | `sql.js` | WASM; run in a Web Worker via `comlink` |
| Worker RPC | `comlink` | keep parsing off the main thread |
| Scheduler | `ts-fsrs` | `fsrs()`, `createEmptyCard()`, `f.next(card, now, rating)`; `Rating` 1=Again 2=Hard 3=Good 4=Easy |
| JP kana | `wanakana` | romaji↔kana (used in matching from Phase A4; IME input in Part D) |
| Validation | `zod` | import/export + sync message schemas |
| IDs | `nanoid` | |
| PWA | `vite-plugin-pwa` | Workbox |
| Sync (Part C) | `trystero` + `qrcode` + `@zxing/browser` | |
| Charts (B4) | TBD — **load the `dataviz` skill first** | |
| Protobuf (B1) | `protobufjs` + Anki's `proto/anki/notetypes.proto` | |
| Styling | `tailwindcss` | not load-bearing; swap if preferred |
| Tests | `vitest`, `@testing-library/react`, `jsdom` | `playwright` optional for E2E |

---

## Shared context 4 — Conventions (all phases)

- **Follow the repo `CLAUDE.md`:** minimum code that solves the problem, no speculative
  abstraction, surgical changes, state assumptions, verify with tests.
- TypeScript strict. No `any` in committed code.
- Tests colocated (`foo.ts` + `foo.test.ts`). Pure logic (`anki/`, `matching/`, `srs/`,
  `sync/`) must have unit tests; UI phases get at least one RTL smoke test of the flow.
- **Git:** repo is initialized in A1. Commit at the end of each phase with a clear message.
  Each session starts from a clean, committed tree.
- **Progress tracking:** A1 copies this file to `docs/IMPLEMENTATION_PLAN.md` in the repo
  and adds a status table. Every later phase ticks its row and commits.
- Do not start a later phase's work "while you're in there." One phase per session.

---

## Phase index

**Part A — MVP (do strictly in order).** After A7 the app is usable daily.

| Phase | Name | Depends on | Deliverable |
|---|---|---|---|
| A1 | Scaffold + data layer + deploy | — | App shell, Dexie schema, CI/deploy, plan copied into repo |
| A2 | Anki `.apkg` parser (legacy schema) | A1 | `parseApkg()` lib + tests (no UI) |
| A3 | Import flow + field mapping + persistence | A1, A2 | Import a deck via UI, map fields, data persists |
| A4 | Answer-matching library | A1 | `grade(input, card)` lib + tests (no UI) |
| A5 | SRS core | A1 | `deriveGrade`, `rebuildCard` (replay), `buildQueue`, mastery + tests |
| A6 | Review session + home + settings + wire-up | A2–A5 | **Full daily loop works end to end** |
| A7 | PWA / offline / deploy hardening | A6 | Installable, works in airplane mode |

*A2 and A4 are independent of each other — either order, or parallel sessions.*

**Part B — Post-MVP (independent; any order after Part A).**

| Phase | Name | Depends on |
|---|---|---|
| B1 | Modern `.anki21b` format (zstd + protobuf note types) | A2 |
| B2 | Media (images) from `.apkg` | A2/A3 (B1 for modern) |
| B3 | Multiple-choice answer mode | A6 |
| B4 | Stats screen (**load `dataviz` skill**) | A5/A6 |
| B5 | Leech detection + cram mode | A5/A6 |
| B6 | CSV / TSV import | A3 |

**Part C — Peer-to-peer sync.**

| Phase | Name | Depends on |
|---|---|---|
| C1 | Sync protocol + merge logic (in-memory channel, fully tested) | A5 |
| C2 | WebRTC transport via `trystero` + QR pairing UI | C1 |
| C3 | Pure QR/paste SDP fallback transport | C1 |

**Part D — Japanese pack.**

| Phase | Name | Depends on |
|---|---|---|
| D1 | Bundled hiragana / katakana / radicals / kanji decks + starter screen | A6 |
| D2 | Dictionary lookup (JMdict-simplified + KANJIDIC2) | A6 |
| D3 | Furigana `<ruby>` rendering + `wanakana` IME input | A6 |
| D4 | TTS pronunciation (`speechSynthesis`) | A6 |
| D5 | KanjiVG stroke-order diagrams | D1 |

**Part E — Advanced.**

| Phase | Name | Depends on |
|---|---|---|
| E1 | FSRS parameter self-optimization on the user's own log | A5 + review history |
| E2 | Full Anki template rendering (`{{#Field}}`, filters, `{{FrontSide}}`, CSS) + `[sound:]` audio | A2, B1, B2 |

---

# Part A — MVP

## Phase A1 — Scaffold + data layer + deploy

**Goal:** a deployed, empty React+TS app with the full Dexie schema and test/CI wiring.

**Preconditions:** empty repo (only `CLAUDE.md`).

**Deliverables:**
- `git init`; `.gitignore`; Vite + React + TS project (`npm create vite@latest . -- --template react-ts`).
- `tailwindcss` configured; `react-router-dom` with routes for `/` (Home), `/import`,
  `/study/:deckId`, `/settings` — all rendering placeholder components.
- `vitest` + `jsdom` + `@testing-library/react`; one passing smoke test.
- `src/db/schema.ts`: Dexie subclass declaring **every store** from "Shared context 2".
  `src/db/index.ts` exports a singleton `db`. On first open, seed `meta` with a generated
  `deviceId` (`nanoid`) and `settings` singleton with defaults
  (`targetRetention 0.9`, `maximumInterval 365`, `masteryStabilityDays 180`,
  `speedFastMs 2500`, `speedSlowMs 9000`, `theme 'system'`).
- `src/ui/` app shell: nav, theme (light/dark/system via a `data-theme` attribute + CSS
  variables), a `<Layout>`.
- Deploy: choose Cloudflare Pages **or** GitHub Pages; add config + a short `README`
  section on deploying. Confirm the deployed URL serves the shell over HTTPS.
- Copy this file to `docs/IMPLEMENTATION_PLAN.md`; add a status table (one row per phase,
  A1 = done). Add a line to the repo `CLAUDE.md` pointing new sessions at that doc.

**Exit / verify:** `npm run dev` shows the shell with working nav; `npm test` green;
`npm run build` succeeds; deployed URL loads; DevTools → Application → IndexedDB shows the
`learn_lang` DB with all stores and the seeded `meta`/`settings` rows.

**Commit:** `A1: project scaffold, Dexie schema, deploy pipeline`

---

## Phase A2 — Anki `.apkg` parser (legacy schema)

**Goal:** a pure function that turns a legacy `.apkg` into structured notes. No UI.

**Preconditions:** A1 committed.

**Deliverables (`src/anki/`):**
- `unzip.ts` — `fflate.unzipSync` → `Record<string, Uint8Array>`.
- `sqlite.ts` — lazy-init `sql.js` (WASM asset served locally, not from CDN), open bytes,
  helper to run a query → row objects.
- `legacyAdapter.ts` — for `collection.anki21` / `collection.anki2`:
  - read the single `col` row; `JSON.parse` its `models` (note types: ordered `flds`,
    `tmpls`, `css`) and `decks` (id → name).
  - `SELECT id, guid, mid, tags, flds FROM notes`; split `flds` on `\x1f` (0x1f).
  - `SELECT id, nid, did, ord FROM cards` (for deck attribution + which templates exist).
  - Group into `{ deckName, noteTypeName, fieldNames, notes: [{ guid, fields, tags }] }`.
    If a file spans multiple decks, return one result per deck.
- `parseApkg.ts` — orchestrates: unzip → detect DB file → **if `collection.anki21b`
  present, throw `UnsupportedFormatError` with a clear message** ("re-export from Anki with
  *Support older Anki versions* checked; modern format lands in a later update") → else
  legacy adapter. Detect cloze note types (`{{c1::`) and flag them (skip in MVP).
- `worker.ts` + `comlink` wrapper so callers do `await parseApkgInWorker(file)`.
- `sourceHash` helper: SHA-256 of the file bytes (for re-import detection).

**Test fixtures (`test/fixtures/`):**
- Ask the user to drop **one small real legacy `.apkg`** they own.
- Also generate a tiny deterministic fixture with Python `genanki` (script in
  `test/fixtures/make_fixture.py`, output committed) — 3 notes, 2 fields, known values.

**Exit / verify:** `vitest` — parsing the synthetic fixture returns exactly the known deck
name, field names, 3 notes with expected field values and `\x1f` handling; parsing a file
that contains only `collection.anki21b` throws `UnsupportedFormatError`.

**Commit:** `A2: legacy .apkg parser + fixtures`

---

## Phase A3 — Import flow + field mapping + persistence

**Goal:** user imports a deck through the UI and it lands in IndexedDB.

**Preconditions:** A1, A2 committed.

**Deliverables (`src/import/`):**
- `/import` route: drag-drop / file picker for `.apkg`; call the A2 worker; show progress
  and any `UnsupportedFormatError` / cloze-skipped message cleanly.
- **Field-mapping screen:** table of the first ~5 notes (columns = `fieldNames`).
  Radio/checkbox selectors for **prompt field(s)** and **answer field(s)**; a "also make
  reverse cards" toggle. Auto-guess: names matching
  `/front|expression|word|kanji|term|question/i` → prompt;
  `/back|meaning|def|english|translation|reading|answer/i` → answer; else field 0 → prompt,
  field 1 → answer.
- `persist.ts`: write `deck` (with `mapping`, `sourceHash`, `deviceId`, timestamps),
  `note` rows, and `card` rows. One `card` per note per direction. Compute
  `promptText` = joined prompt fields, `answerRaw` = joined answer fields, and
  `acceptedAnswers` (see A4's `deriveAcceptedAnswers` — if A4 not done yet, stub it to
  `[normalize(answerRaw)]` and backfill in A6). Re-import of a known `sourceHash` updates
  note/card content, keeps `mapping` and all `reviewLog`/`scheduler` rows.
- Home screen (`/`): list decks with a card count and a "Study" link (counts get real in A6).

**Exit / verify:** import the real fixture deck end to end; `deck`/`note`/`card` rows
appear in IndexedDB with correct counts; reload → deck still listed; re-importing the same
file doesn't duplicate. One RTL test drives the mapping screen with a mocked parse result.

**Commit:** `A3: apkg import flow + field mapping + persistence`

---

## Phase A4 — Answer-matching library

**Goal:** decide if a typed answer is correct, and whether it was a fuzzy/near match. No UI.

**Preconditions:** A1 committed. (Independent of A2/A3.)

**Deliverables (`src/matching/`):**
- `normalize.ts` — `normalize(s)`: strip HTML tags & decode entities, Unicode NFKC,
  lowercase, trim, collapse internal whitespace, strip surrounding punctuation, drop a
  leading `a|an|the`.
- `deriveAcceptedAnswers.ts` — from a raw answer field: split on `; , / | ` and newlines;
  normalize each; treat `(...)` parentheticals as an extra optional variant (with and
  without); dedupe; drop empties.
- `levenshtein.ts` — small iterative implementation.
- `match.ts` — `match(input, acceptedAnswers, opts): { correct: boolean; fuzzy: boolean }`:
  - normalized exact hit → `{ correct: true, fuzzy: false }`
  - Levenshtein ≤ `max(1, floor(len/6))` against any accepted → `{ correct: true, fuzzy: true }`
  - if any accepted answer `wanakana.isKana`: also compare `wanakana.toKana(input)` and
    `wanakana.toRomaji(accepted)` both directions before giving up
  - empty input → `{ correct: false, fuzzy: false }`
  - else → `{ correct: false, fuzzy: false }`

**Exit / verify:** `vitest` table tests: accents ("café" vs "cafe"), articles, trailing
punctuation, `;`/`/`-separated multi-answers, parentheticals, one-char typo = fuzzy,
two-char typo on a short word = wrong, romaji "neko" vs "ねこ" = correct.

**Commit:** `A4: answer normalization + fuzzy matching`

---

## Phase A5 — SRS core

**Goal:** the scheduling brain — derive a grade from speed, schedule with FSRS, and
recompute scheduler state by replay. No UI.

**Preconditions:** A1 committed. (A4 not strictly required but its types help.)

**Deliverables (`src/srs/`):**
- `fsrs.ts` — configured `ts-fsrs` instance from `settings`
  (`request_retention`, `maximum_interval`); helpers `emptyCard()`, `applyReview(card, ts, rating)`.
- `deriveGrade.ts` — `deriveGrade({ correct, fuzzy, latencyMs }, cardStats): 1|2|3|4`:
  - `!correct` → 1
  - `correct && (fuzzy || latencyMs > slowCap)` → 2
  - `correct && latencyMs < fastCap` → 4
  - else → 3
  - `fastCap`/`slowCap` = `settings.speedFastMs/speedSlowMs` until the card has ≥5
    reviews, then blend toward `0.6×` / `1.8×` the card's `medianLatencyMs`.
- `rebuildCard.ts` — `rebuildCard(cardId)`: load that card's `reviewLog` sorted by `ts`,
  fold through `applyReview` from `emptyCard()`, recompute `medianLatencyMs`, set
  `mastered = stability >= settings.masteryStabilityDays`, upsert the `scheduler` row.
  **Must be pure w.r.t. order of equal-`ts` events and idempotent over duplicate event
  `id`s** (dedupe by `id` first).
- `recordReview.ts` — `recordReview({ cardId, answerText, correct, fuzzy, latencyMs, grade, source })`:
  append a `reviewLog` row (`id` = `nanoid`, `seq` = per-device incrementing, `deviceId`
  from `meta`), then `rebuildCard(cardId)`.
- `buildQueue.ts` — `buildQueue(deckId, now)`: learning/relearning due now → review cards
  with `due <= now` (ascending) → new cards (no scheduler row) capped at `deck.newPerDay`.
  Exclude `mastered` cards except a trickle of up to 5/day whose `due <= now`. Never two
  cards from the same `noteId` in the returned list.
- `undo.ts` — `undoLastReview()`: delete the highest-`seq` local `reviewLog` row, rebuild
  that card.

**Exit / verify:** `vitest`:
- `deriveGrade` matrix (wrong / fuzzy / slow / normal / fast) → expected grades.
- **determinism:** build a card from a list of events, then from the same events shuffled
  and with each event duplicated once → identical `scheduler` row.
- wrong answer shortens `due` vs. a good answer; `mastered` flips once stability crosses
  the threshold.
- `buildQueue` respects `newPerDay`, ordering, sibling exclusion, mastery exclusion.

**Commit:** `A5: FSRS wrapper, speed grading, event replay, queue builder`

---

## Phase A6 — Review session + home + settings + wire-up

**Goal:** the complete daily loop. **This is the MVP.**

**Preconditions:** A2–A5 committed.

**Deliverables:**
- **Home (`/`):** each deck shows due / new / learning / mastered counts (from `scheduler`
  + `buildQueue`); "Study" → `/study/:deckId`; "Import" link. Empty state points to import.
- **Review (`src/review/`):** state machine `prompt → reveal → next`.
  - Build the queue once at session start (A5 `buildQueue`).
  - `prompt`: show `card.promptText` (sanitized HTML — use a tiny allowlist sanitizer or
    `textContent` for MVP), autofocus text input, start a latency timer, Enter submits.
    A hotkey (e.g. `?` or empty-Enter) = "I don't know".
  - `reveal`: run A4 `match` → `deriveGrade` → show correctness, the accepted answer(s),
    fuzzy diff if fuzzy, the auto-grade, and `1–4` override key hints. Enter → next.
    Overriding writes `source: 'override'`. On submit call A5 `recordReview`.
  - Grade 1 (Again) requeues the card ~5 positions later within the session.
  - Header: progress bar, remaining counts, running accuracy, elapsed. Esc → end early.
  - **Undo** button/hotkey before the next card loads (A5 `undoLastReview`).
- **Summary screen:** cards done, accuracy, avg latency, grade distribution, time, current
  streak (consecutive days with ≥1 review — store in `settings` or derive from `reviewLog`).
- **Settings (`/settings`):** edit `newPerDay` per deck; global `targetRetention`,
  `maximumInterval`, `masteryStabilityDays`, `speedFastMs`, `speedSlowMs`, `theme`.
  **JSON export** (all stores → downloadable file) and **JSON import** (validate with
  `zod`, replace or merge). Show `lastBackupAt` and a gentle "back up your data" note if
  stale. Changing scheduler settings triggers a rebuild of all cards.
- Backfill: if A3 stubbed `acceptedAnswers`, recompute via A4 `deriveAcceptedAnswers` on
  import now.

**Exit / verify (manual E2E):**
1. `npm run dev`; import a real deck (e.g. Kaishi 1.5k or a Core2000 legacy export).
2. Study a session: wrong answers come back within the session and get short intervals;
   fast-correct answers get longer intervals than slow-correct.
3. Reload → all progress persists. Export JSON, delete the IndexedDB, import JSON →
   identical deck list and due counts.
4. `npm run build` succeeds; deployed URL runs the full loop.
Plus one RTL test: mocked 2-card queue, answer one right and one wrong, assert a
`reviewLog` row per answer and that the wrong card is requeued.

**Commit:** `A6: review session, home counts, settings, JSON backup — MVP complete`

---

## Phase A7 — PWA / offline / deploy hardening

**Goal:** installable, fully offline-capable.

**Preconditions:** A6 committed.

**Deliverables:**
- `vite-plugin-pwa`: manifest (name, icons, `display: standalone`, theme colors),
  Workbox precache of the app shell + the `sql.js` WASM asset, `registerType: 'autoUpdate'`,
  an "update available — reload" toast.
- Call `navigator.storage.persist()` on first run; surface the result in Settings.
- App icons (maskable + regular) in `public/`.
- Verify the deployed site passes an installability check and the review loop works with
  DevTools "Offline" and on a real phone in airplane mode after first load.

**Exit / verify:** Lighthouse PWA checks pass; install to home screen on desktop + phone;
airplane mode → open app → study a cached deck → answers persist.

**Commit:** `A7: PWA manifest, offline precache, persistent storage`

---

# Part B — Post-MVP (independent; any order after Part A)

## Phase B1 — Modern `.anki21b` format
**Depends:** A2. **`src/anki/`.**
- `parseApkg.ts`: when `collection.anki21b` is present → `fzstd.decompress` → SQLite bytes.
- `v18Adapter.ts` for schema v18: field names from the `fields` table (`ntid, ord, name`),
  deck names from `decks`, note types from `notetypes`. Note/card reads are the same
  tables as legacy. Template `qfmt`/`afmt` live in protobuf `config` blobs — decode with
  `protobufjs` + Anki's `proto/anki/notetypes.proto` (vendored from
  `github.com/ankitects/anki`) **only if** E2 (template rendering) needs them; for field
  mapping they are not required.
- Remove the `UnsupportedFormatError` path; add a modern `.apkg` fixture.
**Verify:** modern fixture parses to the same shape as legacy; both fixture types covered.
**Commit:** `B1: modern .anki21b (zstd + v18 schema) import`

## Phase B2 — Media (images)
**Depends:** A2/A3 (+B1 for modern media manifest). **`src/anki/` + `src/review/`.**
- Parse the `media` mapping (legacy JSON `{"0":"x.png"}`; modern = protobuf `MediaEntries`).
- Store referenced images as blobs in a new `mediaBlob` store keyed by `deckId + filename`.
- Rewrite `<img src="x.png">` in prompt/answer HTML to `blob:` URLs at render time.
- Audio `[sound:x]` stays deferred to E2.
**Verify:** a deck with image cards renders the images offline.
**Commit:** `B2: image media import + rendering`

## Phase B3 — Multiple-choice answer mode
**Depends:** A6. **`src/review/`.**
- Per-deck setting: `answerMode: 'type' | 'choice'`. Choice mode shows 4 options (correct
  + 3 distractors sampled from other cards' `answerRaw` in the same deck, deduped).
- `deriveGrade` uses tighter speed caps for choice mode (add `speedFastMsChoice` etc.).
**Verify:** choice sessions record reviews and schedule correctly; distractors never equal
the answer.
**Commit:** `B3: multiple-choice answer mode`

## Phase B4 — Stats screen
**Depends:** A5/A6. **`src/stats/`. Load the `dataviz` skill before writing chart code.**
- Reviews-per-day heatmap, retention over time, due-date forecast (next 30 days),
  per-deck maturity breakdown (new / learning / young / mature / mastered), leech list
  (cards with ≥ N lapses). All from `reviewLog` + `scheduler`.
**Verify:** numbers reconcile with raw store counts on a known dataset.
**Commit:** `B4: stats dashboard`

## Phase B5 — Leech detection + cram mode
**Depends:** A5/A6.
- Leech: when `lapses >= threshold`, tag the card and optionally auto-suspend (setting).
  Suspended cards are excluded from `buildQueue`; a Settings list to un-suspend.
- Cram: study a deck ignoring schedule; reviews are recorded with `source: 'cram'` and do
  **not** update `scheduler` (filter them out in `rebuildCard`).
**Verify:** leech auto-suspend fires at the threshold; cram answers don't move `due`.
**Commit:** `B5: leech handling + cram mode`

## Phase B6 — CSV / TSV import
**Depends:** A3. **`src/import/`.**
- Parse CSV/TSV (header row = field names) and route into the **same field-mapping screen**
  and `persist.ts` as `.apkg`. `sourceHash` = hash of file contents.
**Verify:** a 2-column CSV imports and studies identically to an equivalent `.apkg`.
**Commit:** `B6: CSV/TSV import`

---

# Part C — Peer-to-peer sync

## Phase C1 — Sync protocol + merge logic
**Depends:** A5. **`src/sync/` — no transport yet; test over an in-memory channel.**
- Define message schemas (`zod`): `Hello { deviceId, cursors: Record<deviceId, seq> }`,
  `Events { rows: reviewLog[] }`, `Records { decks: deck[], settings? }`,
  `DeckContent { deck, notes, cards }`.
- `reconcile(local, remoteMessages)`:
  - union `reviewLog` by `id`; track per-device max `seq`.
  - `deck` / `settings`: last-write-wins by `updatedAt`, `deviceId` as tiebreak.
  - unknown `deckId` on a peer → request/send full `DeckContent` once.
  - after merge, `rebuildCard` for every card that gained events.
- `SyncSession` class driving the handshake over an injected `{ send, onMessage }` pair.
**Verify:** `vitest` — two in-memory `SyncSession`s with divergent logs (including the
same card reviewed on both sides) end with **identical `scheduler` rows and `reviewLog`
sets** on both. Run the exchange in both directions and repeated — still converged.
**Commit:** `C1: conflict-free sync protocol + merge (in-memory tested)`

## Phase C2 — WebRTC transport via `trystero` + pairing UI
**Depends:** C1. **`src/sync/`.**
- `trystero` (torrent or nostr strategy) room id derived from a shared secret. Pairing:
  device A shows a QR encoding `{ secret, deviceId }` (`qrcode`); device B scans it
  (`@zxing/browser`) and joins the room. Persist paired peers in `syncState`.
- Wire `trystero` actions to `SyncSession.send`/`onMessage`. Auto-sync whenever both apps
  are open; manual "Sync now" button; show last-synced time and a short merge log.
- Only SDP passes through public infra — never user data. Document this in Settings.
**Verify:** on two real devices, pair by QR, study different cards on each, confirm both
converge to the same due counts and history.
**Commit:** `C2: WebRTC P2P sync via trystero + QR pairing`

## Phase C3 — Pure QR/paste SDP fallback
**Depends:** C1. **`src/sync/`.**
- Manual signaling with `RTCPeerConnection` (non-trickle: wait for ICE gathering complete,
  bundle into one blob). Laptop shows offer QR → phone scans → phone shows answer QR →
  laptop scans (webcam) **or** paste the blob as text. Public STUN as best effort; on the
  same WiFi host candidates usually connect without it.
- Same `SyncSession` on top. Present as "Offline pairing (no third-party servers)".
**Verify:** with network tools blocking `trystero`'s infra, two devices on the same WiFi
still sync via the QR/paste path.
**Commit:** `C3: serverless QR/paste sync fallback`

---

# Part D — Japanese pack

## Phase D1 — Bundled decks + starter screen
**Depends:** A6.
- Ship curated JSON decks in `src/content/jp/`: hiragana (+dakuten/combos), katakana,
  the 214 Kangxi radicals (glyph → name/meaning), and a kanji set (start with jōyō grade
  1–2 or JLPT N5: kanji → meaning + reading). Each row: prompt, answer(s), tags.
- "Starter content" screen: one-click "Add to my decks" → routes through `persist.ts`
  (synthetic `sourceHash` per bundled deck; idempotent).
- Attribution note for any EDRDG-derived data (CC-BY-SA).
**Verify:** add each bundled deck and study it; re-adding doesn't duplicate.
**Commit:** `D1: bundled Japanese kana/radical/kanji decks`

## Phase D2 — Dictionary lookup
**Depends:** A6. **`src/dict/`.**
- Ingest `JMdict-simplified` (JSON) + `KANJIDIC2` into a dedicated Dexie DB or a prebuilt
  index shipped as a static asset (watch bundle size — consider lazy download on first use).
- Lookup UI: from a review card ("what's this?") and a standalone search page. Show
  readings, glosses, JLPT level, stroke count.
- Attribution (EDRDG, CC-BY-SA) in the UI.
**Verify:** searching a known word/kanji returns correct readings and glosses offline
after first load.
**Commit:** `D2: JMdict + KANJIDIC dictionary lookup`

## Phase D3 — Furigana + IME input
**Depends:** A6.
- Render `<ruby>` furigana when a reading field/pattern is present (`漢字[かんじ]` Anki
  syntax → `<ruby>`).
- `wanakana.bind` on the answer input for kana-answer cards so romaji typing produces kana.
**Verify:** furigana displays correctly; typing "kanji" yields "かんじ" in the input.
**Commit:** `D3: furigana rendering + wanakana IME input`

## Phase D4 — TTS pronunciation
**Depends:** A6.
- `speechSynthesis` with a Japanese voice; auto-play on reveal (setting) + a replay
  hotkey. Graceful no-op when no JP voice is installed.
**Verify:** reveal speaks the term on a device with a JP voice; silent + no error without.
**Commit:** `D4: text-to-speech pronunciation`

## Phase D5 — Stroke-order diagrams
**Depends:** D1. **`src/content/kanjivg/`.**
- Vendor KanjiVG SVGs (CC-BY-SA) for the bundled kanji; show an animated or numbered
  stroke-order diagram on the kanji card's reveal.
**Verify:** stroke order shows for bundled kanji; missing glyphs degrade gracefully.
**Commit:** `D5: KanjiVG stroke-order diagrams`

---

# Part E — Advanced

## Phase E1 — FSRS parameter self-optimization
**Depends:** A5 + accumulated review history.
- Add an optimizer (ts-fsrs optimizer API, or the OSR wasm optimizer) that trains FSRS
  weights on the user's own `reviewLog`. Settings action "Optimize scheduler"; store the
  trained weights; rebuild all cards. Guard behind a minimum review count (~1000).
**Verify:** optimization produces weights, persists them, and a full rebuild still passes
the A5 determinism tests.
**Commit:** `E1: FSRS parameter optimization on personal history`

> **Built (2026-09-03) — gated on cross-origin isolation.**
> - `ts-fsrs` (5.4.1, FSRS-6) has no optimizer, so E1 uses `fsrs-browser` (the "OSR wasm
>   optimizer" the plan names). Its `computeParametersAnki` runs **single-threaded** — no
>   `initThreadPool` — which is fast (verified: ~17 ms for ~1,900 reviews) and needs no
>   worker pool. Its 21-weight output feeds `ts-fsrs` via `generatorParameters({ w })`.
> - But every published FSRS-optimizer wasm imports a **shared `WebAssembly.Memory`**,
>   which browsers only grant on a **cross-origin-isolated** page (COOP `same-origin` +
>   COEP `require-corp`). GitHub Pages can't send headers, so the optimizer is **hidden on
>   the plain deploy** — `optimizerAvailable()` (`globalThis.crossOriginIsolated`) gates
>   the Settings UI, and `optimizeAndApply()` throws `OptimizerUnavailableError` otherwise.
> - Two ways to get isolation when running locally (both send the header pair): the Vite
>   dev/preview server (`vite.config.ts` `server`/`preview` headers) and a standalone
>   `npm run serve` (`scripts/serve.mjs`) for a built `dist/`. Both take an optional
>   `certs/` self-signed cert so a LAN phone gets a secure context. See the README.
> - `src/srs/optimize/`: `collectTrainingData()` reshapes `reviewLog` (non-`cram`, grouped
>   by card, canonical order, first review tagged Learning) into Anki-`revlog` columns;
>   `worker.ts` runs the wasm off-thread via Comlink; `optimizeAndApply()` guards on
>   isolation + the 1,000-review minimum, stores `settings.fsrsWeights`, and
>   `rebuildAllCards()`. `resetToDefaultParameters()` clears them. `makeFsrs` passes `w`
>   when weights are set; fuzz stays off so replay is still deterministic (tested).
> - A `coi-serviceworker` shim in the Workbox SW would let the optimizer work on the plain
>   GitHub Pages deploy too — deferred as a separate change.

## Phase E2 — Full Anki template rendering + audio
**Depends:** A2, B1, B2.
- `src/anki/template.ts`: render `qfmt`/`afmt` with `{{Field}}`, `{{FrontSide}}`,
  `{{#Field}}`/`{{^Field}}`/`{{/Field}}`, and the common filters (`{{type:}}`,
  `{{hint:}}`, `{{furigana:}}`, `{{kana:}}`, cloze). Scope the note type's CSS to the card
  container (prefix/shadow DOM). Play `[sound:x]` via the B2 media store.
- New per-deck toggle: "render Anki template" vs. "field mapping" (default stays field
  mapping — it's simpler and enough for the type-the-meaning loop).
**Verify:** a deck with a non-trivial template (conditionals + styling + audio) renders
close to Anki; field-mapping decks are unaffected.
**Commit:** `E2: full Anki card template rendering + audio`

---

## Global verification (after Part A, re-check after each later part)

- `npm test` green; `npm run build` clean; deployed URL runs the full loop.
- Import a real deck → study → reload → state persists.
- JSON export → wipe IndexedDB → import → identical state.
- (After C2) two devices converge after studying different cards.
- (After D1) bundled Japanese decks studiable end to end.

## Open risks

- **Serverless WebRTC** needs a fresh signaling exchange each session; `trystero` hides it
  behind public infra (soft dependency), the QR/paste path is fully independent but manual.
  Escape hatch if it's annoying: a tiny self-hostable signaling worker.
- **Local-first data loss** — browser eviction. Mitigations: `navigator.storage.persist()`,
  visible stale-backup nag, one-click JSON export. Consider periodic auto-export to a
  chosen directory (File System Access API) as a later nicety.
- **Dictionary bundle size** (D2) — JMdict is large; lazy-download + IndexedDB cache
  rather than precache.
- **`sql.js` WASM** must be self-hosted (CSP / offline), not pulled from a CDN.
- **FSRS optimizer needs cross-origin isolation** (E1) — every published optimizer wasm
  imports shared memory, which browsers gate behind COOP/COEP. The feature ships but is
  hidden on the plain GitHub Pages deploy; `npm run preview` / `npm run serve` send the
  headers for local use. A `coi-serviceworker` shim in the Workbox SW would unblock the
  hosted deploy. See the Phase E1 note.
