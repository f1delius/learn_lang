import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type MediaBlob } from '../db'
import { applyFurigana } from './furigana'
import { sanitizeHtml } from './sanitize'

interface Props {
  html: string
  deckId: string
  className?: string
}

const HAS_IMG = /<img\b/i
const IMG_TAG = /<img\b[^>]*>/gi
const SRC_ATTR = /\bsrc="([^"]*)"/i

function decodeRef(src: string): string {
  try {
    return decodeURIComponent(src)
  } catch {
    return src
  }
}

/**
 * Render sanitized Anki card HTML, swapping each `<img src="file.png">` for the
 * matching {@link MediaBlob} stored on import (B2), inlined as a `data:` URI.
 * Images with no stored blob are dropped rather than left as broken links.
 */
export function CardHtml({ html, deckId, className }: Props) {
  const sanitized = useMemo(() => sanitizeHtml(applyFurigana(html)), [html])
  const hasImg = HAS_IMG.test(sanitized)

  const blobs = useLiveQuery<MediaBlob[]>(
    () =>
      hasImg
        ? db.mediaBlob.where('deckId').equals(deckId).toArray()
        : Promise.resolve([]),
    [deckId, hasImg],
  )

  const src = useMemo(() => {
    const map = new Map<string, string>()
    for (const b of blobs ?? []) map.set(b.filename, b.dataUri)
    return map
  }, [blobs])

  const finalHtml = useMemo(() => {
    if (!hasImg) return sanitized
    return sanitized.replace(IMG_TAG, (tag) => {
      const raw = tag.match(SRC_ATTR)?.[1] ?? ''
      const uri = src.get(raw) ?? src.get(decodeRef(raw))
      return uri ? `<img src="${uri}" alt="">` : ''
    })
  }, [sanitized, src, hasImg])

  return (
    <div
      className={`card-html ${className ?? ''}`}
      dangerouslySetInnerHTML={{ __html: finalHtml }}
    />
  )
}
