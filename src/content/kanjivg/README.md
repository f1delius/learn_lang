# Vendored KanjiVG stroke-order diagrams

One cleaned SVG per bundled grade-1 kanji, named by Unicode code point
(`04e00.svg` = 一). Generated and committed by
[`scripts/fetch-kanjivg.mjs`](../../../scripts/fetch-kanjivg.mjs) from a pinned
[KanjiVG](https://kanjivg.tagaini.net) release — run `npm run kanjivg:fetch` to
refresh.

The cleaning step drops KanjiVG's XML preamble and private `kvg:` namespace and
replaces the hard-coded stroke colour with `currentColor` so the diagram follows
the page theme. KanjiVG's own stroke-number `<text>` elements are kept.

## Licence

KanjiVG is copyright © 2009–2024 Ulrich Apel and released under
[Creative Commons Attribution-Share Alike 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
These derived files are distributed under the same licence. The app credits
KanjiVG under each rendered diagram (see `src/review/StrokeOrder.tsx`).
