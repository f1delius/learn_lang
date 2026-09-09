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
leave `VITE_BASE` unset. A Cloudflare `_headers` file with the two cross-origin
isolation headers (see [Scheduler optimization](#scheduler-optimization-e1)) would
also light up the optimizer on the hosted build; GitHub Pages can't.

## Deploy (Vercel)

Live at <https://learnlang-navy.vercel.app>. [vercel.json](vercel.json) sets the
build command (it runs `dict:fetch` before `vite build`, like the Pages workflow)
and — because Vercel *can* send response headers — the two cross-origin isolation
headers, so **the scheduler optimizer works on this deploy** (see below). Leave
`VITE_BASE` unset; hash routing means no rewrite rules are needed.

Deploy from the CLI:

```bash
npm i -g vercel
vercel login
vercel --prod        # first run links/creates the project, then deploys
```

[.vercelignore](.vercelignore) keeps the upload to build inputs — without it the
CLI uploads `src/test/fixtures/` (the real ~117 MB Anki deck) and hits the 100 MB
limit. Push-to-deploy isn't wired up; connect the repo under the Vercel project's
**Settings → Git** if you want it.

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

## Scheduler optimization (E1)

Once a deck has ~1000 reviews behind it, **Settings → Scheduler optimization** can
fit the FSRS-6 weights to your own review history instead of the defaults. Training
runs in a Web Worker via [`fsrs-browser`] (the Open Spaced Repetition optimizer,
WASM); nothing leaves the browser. The trained weights are stored on the settings
singleton (and in JSON backups) and every card is refolded. "Reset to defaults"
clears them.

The optimizer WASM needs a **cross-origin-isolated** page (a shared
`WebAssembly.Memory`), which requires two response headers:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

GitHub Pages can't send custom headers, so **the optimizer is hidden on a Pages
deploy** — the button explains why. The Vercel deploy sends the pair (see
[Deploy (Vercel)](#deploy-vercel)), so it works there. To run it locally, use a
server that sends the pair (two options, both configured here):

| How | Command | Good for |
|---|---|---|
| Vite preview / dev | `npm run build && npm run preview -- --host` (or `npm run dev -- --host`) | quick local use |
| Standalone static server | `npm run build && npm run serve` | serving `dist/` like a real deploy, on the LAN |

Both bind `0.0.0.0`, so a phone on the same wifi can reach
`http://<laptop-ip>:<port>`. **But** `http://<lan-ip>` is not a secure context, so
cross-origin isolation won't engage on the phone over plain HTTP. Either:

- drop a self-signed cert at `certs/cert.pem` + `certs/key.pem` (e.g.
  `mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost <laptop-ip>`)
  — both `preview` and `serve` then switch to HTTPS automatically; or
- on the phone, add the origin under
  `chrome://flags/#unsafely-treat-insecure-origin-as-secure`.

On `http://localhost` (the laptop itself) it just works — localhost is already a
secure context.

[`fsrs-browser`]: https://github.com/open-spaced-repetition/fsrs-browser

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
