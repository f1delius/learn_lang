# learn_lang

A vocab-first, local-first language-learning PWA. Import Anki `.apkg` decks, review
by typing the meaning, and let speed-aware FSRS scheduling decide what you see next.
All data lives in the browser (IndexedDB) — no backend, no accounts.

The build is phased. See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
for the full plan and per-phase status. The MVP daily loop (**Phases A1–A6**) is
in place: import an `.apkg`, study by typing the meaning, speed-aware FSRS
scheduling, JSON backup. Next up is **A7** (PWA / offline).

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # vitest
npm run build    # tsc -b && vite build  → dist/
npm run lint     # oxlint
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
