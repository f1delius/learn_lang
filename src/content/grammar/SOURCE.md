# Source: Yokubi grammar guide

The Markdown chapters in this directory (`*.md`, plus `manifest.json`) are
vendored from **[Yokubi — The Common Grammar Guide](https://github.com/Morgawr/yokubi)**
by **Morg** ([yoku.bi](https://yoku.bi)), a beginner-friendly Japanese grammar
guide and spiritual successor to Sakubi.

- Pinned commit: `b1c0938b0bda58e20c6ccd21288b46711b438239` (main, fetched 2026-09-11).
- License: **CC BY 4.0** ([license](https://creativecommons.org/licenses/by/4.0/),
  [legal code](https://creativecommons.org/licenses/by/4.0/legalcode.txt)).
  This is **not** CC0/public domain — the plan that scoped this phase said CC0,
  which was wrong; CC BY permits redistribution and modification, including
  commercially, provided the work is attributed. Attribution is given on the
  in-app guide index — see `src/routes/learn/Grammar.tsx`.
- Note: the older *Sakubi* guide Yokubi is based on **is** CC0, but Yokubi
  itself is a substantial rewrite released under its own CC BY 4.0 license
  (see the vendored `credits.md` / `faq.md`).

## What `scripts/fetch-grammar.mjs` changes from the original

Re-running `npm run grammar:fetch` re-derives every file in this directory
from upstream (safe to overwrite). It:

- Parses `src/SUMMARY.md` (the mdBook table of contents) into `manifest.json`
  — an ordered `{ slug, title, group }` list, one entry per chapter.
- Drops each chapter's own leading `# Title` line — `manifest.json`'s `title`
  (from SUMMARY.md, often more descriptive, e.g. "Lesson 0: ...") is shown
  once by the app's own page heading instead.
- Converts Yokubi's `{f|漢字|かな}` furigana macro to literal `<ruby>漢字<rt>かな</rt></ruby>`
  HTML (mdBook does this via a Python preprocessor at site-build time; here
  it's baked into the committed Markdown once, since it's used only 4 times
  across the whole guide).
- Drops the two YouTube `<iframe>` embeds (need internet; player chrome is
  site-specific) and one site-logo image reference — this app doesn't vendor
  images for G3.
- Rewrites cross-lesson Markdown links (`[Lesson 5](../Lesson5.md)`) to in-app
  routes (`/learn/grammar/section1-part1-lesson5`).

Everything else — prose, headings, tables, the `<pre>` example blocks, `<b>`/
`<div class="warning">` formatting — is passed through unchanged and rendered
with `react-markdown` (+ `remark-gfm` for tables, `rehype-raw` for the raw
HTML the guide uses throughout). See `src/routes/learn/GrammarChapter.tsx`.
