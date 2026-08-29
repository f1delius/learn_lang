import { isKana } from 'wanakana'

// Anki furigana notation: a run of non-space text immediately followed by a
// bracketed reading — `私[わたし]`, `食[た]べる`, `<b>私[わたし]</b>はアンです。`.
// Anki also swallows one leading space so space-delimited reading fields read as
// connected words; we do the same (the space is part of the match, dropped).
const FURIGANA = / ?([^\s>[\]]+?)\[([^[\]]+?)\]/g

/**
 * Rewrite `漢字[かな]` furigana notation to `<ruby>` markup so {@link CardHtml}
 * shows readings above the base text. Only fires when the bracketed text is kana,
 * leaving `word[1]`-style brackets in non-Japanese decks alone. Works on text
 * content only, so it can't damage tag attributes. Run before sanitising — the
 * emitted `<ruby>`/`<rt>` are on the sanitiser's allowlist.
 */
export function applyFurigana(html: string): string {
  if (!html.includes('[')) return html

  const doc = new DOMParser().parseFromString(html, 'text/html')
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  const textNodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    textNodes.push(node as Text)
  }

  for (const node of textNodes) {
    const text = node.data
    const out = doc.createDocumentFragment()
    let cursor = 0
    FURIGANA.lastIndex = 0
    for (let m = FURIGANA.exec(text); m; m = FURIGANA.exec(text)) {
      const [whole, base, reading] = m
      if (!isKana(reading)) continue
      if (m.index > cursor) out.append(text.slice(cursor, m.index))
      const ruby = doc.createElement('ruby')
      ruby.append(base)
      const rt = doc.createElement('rt')
      rt.append(reading)
      ruby.append(rt)
      out.append(ruby)
      cursor = m.index + whole.length
    }
    if (cursor === 0) continue // no furigana in this node
    if (cursor < text.length) out.append(text.slice(cursor))
    node.replaceWith(out)
  }

  return doc.body.innerHTML
}
