# learn_lang

A vocab-first, local-first language-learning PWA. Import Anki `.apkg` decks, review
by typing the meaning, and let speed-aware FSRS scheduling decide what you see next.
All data lives in the browser (IndexedDB) — no backend, no accounts.

The build is phased. See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
for the full plan and per-phase status. Part A (the MVP) is complete: import an
`.apkg`, study by typing the meaning, speed-aware FSRS scheduling, JSON backup,
and (A7) an installable, fully offline PWA.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # vitest
npm run build      # tsc -b && vite build  → dist/
npm run lint       # oxlint
npm run dict:fetch # stage the Japanese dictionary sources (see below)
npm run kanjivg:fetch # re-vendor the KanjiVG stroke-order SVGs (committed)
```

Stack: React + Vite + TypeScript (strict), React Router (hash routing), Dexie
(IndexedDB), Tailwind CSS v4, Vitest + Testing Library.

## Deploy (GitHub Pages)

[.github/workflows/deploy.yml](.github/workflows/deploy.yml) builds and publishes
`dist/` on every push to `main`.

1. Push this repo to GitHub.
2. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push to `main`. The workflow runs tests, builds, and deploys; the environment
   URL is shown on the workflow run and under **Settings → Pages**.

The workflow sets Vite's `base` automatically: `/` for a `<user>.github.io` repo,
`/<repo-name>/` for a project site. To build for a project site locally, run
`VITE_BASE=/<repo-name>/ npm run build`.

Cloudflare Pages works too: build command `npm run build`, output directory `dist`,
leave `VITE_BASE` unset.

## PWA / offline

`vite-plugin-pwa` (Workbox) precaches the app shell and the `sql.js` WASM, so after
the first load the app installs to the home screen and the full review loop works
offline. The service worker is only active in production builds — use
`npm run build && npm run preview` to test it, not `npm run dev`. A new build is
fetched on app open and hourly (`registerType: 'autoUpdate'`); when one is ready
the app shows a "new version — reload" toast and a **Settings → App updates**
control with a manual "Check for updates" button. On first run the app calls
`navigator.storage.persist()`; its status is shown in **Settings → Persistent
storage**.

## Japanese dictionary (D2)

The **Dictionary** page and the "Look up in dictionary" button on a review card
search [JMdict] (words) and [KANJIDIC2] (kanji) — readings, meanings, JLPT level,
stroke count.

The two source files are ~13 MB compressed, so they are neither in the JS bundle
nor the Workbox precache. `npm run dict:fetch` stages them into `public/dict/`
(gitignored) from a pinned [jmdict-simplified] release; the deploy workflow runs
it before building so the app serves them **from its own origin** (GitHub release
assets send no CORS headers, so the browser can't pull them directly). The first
time someone opens a lookup, the app downloads both files, folds them into a
separate IndexedDB database (`learn_lang_dict`), and every lookup after that is
offline. **Settings → Japanese dictionary** shows what's loaded and can re-download
or remove it. It is never part of a JSON backup — removing it just means the next
lookup re-fetches.

To bump the dictionary version, change `JMDICT_RELEASE` in both
[scripts/fetch-dict.mjs](scripts/fetch-dict.mjs) and
[src/dict/sources.ts](src/dict/sources.ts).

JMdict and KANJIDIC2 are the property of the [Electronic Dictionary Research and
Development Group][EDRDG] and are used under [CC BY-SA 4.0]; the app credits them
on the Dictionary page.

## Stroke-order diagrams (D5)

Revealing a card that shows a bundled grade-1 kanji (or a radical that shares its
code point) displays a numbered [KanjiVG] stroke-order diagram. The 80 cleaned
SVGs are vendored under [src/content/kanjivg/](src/content/kanjivg/) and committed
— they're tiny, so they bundle and precache for offline review. Each is loaded
lazily, so a non-Japanese deck pulls none of them. `npm run kanjivg:fetch`
re-fetches from a pinned KanjiVG release (`TAG` in
[scripts/fetch-kanjivg.mjs](scripts/fetch-kanjivg.mjs)); the script strips the
`kvg:` namespace and swaps the hard-coded ink colour for `currentColor` so the
diagram follows the page theme.

KanjiVG is © Ulrich Apel and used under [CC BY-SA 3.0]; the app credits it under
each diagram.

[JMdict]: https://www.edrdg.org/jmdict/j_jmdict.html
[KANJIDIC2]: https://www.edrdg.org/wiki/index.php/KANJIDIC_Project
[jmdict-simplified]: https://github.com/scriptin/jmdict-simplified
[EDRDG]: https://www.edrdg.org/
[CC BY-SA 4.0]: https://creativecommons.org/licenses/by-sa/4.0/
[KanjiVG]: https://kanjivg.tagaini.net
[CC BY-SA 3.0]: https://creativecommons.org/licenses/by-sa/3.0/
