// Formatting tags worth keeping from an Anki field. `<img>` is handled
// specially below (src + alt only). Everything else (scripts, styles, links,
// event handlers, inline styles) is dropped — full template rendering is E2.
const ALLOWED_TAGS = new Set([
  'B', 'STRONG', 'I', 'EM', 'U', 'S', 'BR', 'DIV', 'P', 'SPAN',
  'UL', 'OL', 'LI', 'RUBY', 'RT', 'RP', 'SUB', 'SUP', 'SMALL',
])

const VOID_TAGS = new Set(['BR'])

// Tags whose text content must go too, not just the tag.
const DROP_CONTENT = new Set(['SCRIPT', 'STYLE', 'HEAD', 'TITLE', 'NOSCRIPT'])

function escapeText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttr(s: string): string {
  return escapeText(s).replace(/"/g, '&quot;')
}

function serialize(node: Node): string {
  let out = ''
  node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      out += escapeText(child.textContent ?? '')
      return
    }
    if (child.nodeType !== Node.ELEMENT_NODE) return
    const el = child as Element
    const tag = el.tagName
    if (DROP_CONTENT.has(tag)) return
    if (tag === 'IMG') {
      // Keep the reference to media the importer stored; CardHtml resolves it to
      // a blob: URL. Every other attribute (onerror, style, …) is dropped.
      const src = el.getAttribute('src')?.trim() ?? ''
      if (src) {
        const alt = el.getAttribute('alt') ?? ''
        out += `<img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}">`
      }
      return
    }
    const inner = serialize(el)
    if (!ALLOWED_TAGS.has(tag)) {
      out += inner // unwrap: keep the text, drop the tag
    } else if (VOID_TAGS.has(tag)) {
      out += `<${tag.toLowerCase()}>`
    } else {
      const name = tag.toLowerCase()
      out += `<${name}>${inner}</${name}>`
    }
  })
  return out
}

/**
 * Turn a raw Anki field into HTML that is safe to pass to
 * `dangerouslySetInnerHTML`: an allowlist of formatting tags, every attribute
 * removed. Not a full sanitizer contract — it rebuilds the string from a parsed
 * tree, so anything not in {@link ALLOWED_TAGS} simply never makes it to output.
 */
export function sanitizeHtml(html: string): string {
  // Anki `[sound:file.mp3]` markup — no audio playback yet (E2), so drop it
  // rather than show the raw token.
  const doc = new DOMParser().parseFromString(
    html.replace(/\[sound:[^\]]*\]/gi, ''),
    'text/html',
  )
  return serialize(doc.body)
}
