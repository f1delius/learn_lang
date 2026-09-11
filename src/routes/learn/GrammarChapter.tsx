import type { ComponentPropsWithoutRef } from 'react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import ReactMarkdown, { type ExtraProps } from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import remarkGfm from 'remark-gfm'
import { grammarManifest, loadChapter } from '../../content/grammar'

const LAST_READ_KEY = 'learn_lang:grammar:lastRead'

function rememberLastRead(slug: string): void {
  try {
    localStorage.setItem(LAST_READ_KEY, slug)
  } catch {
    // private browsing / storage disabled — losing the "last read" nicety is fine
  }
}

// Internal cross-lesson links were rewritten to app routes (`/learn/grammar/
// <slug>`) when the guide was vendored — send those through the router instead
// of a full page reload; everything else (yoku.bi's own external links) opens
// in a new tab.
function MarkdownLink({
  href,
  children,
  node: _node,
  ...rest
}: ComponentPropsWithoutRef<'a'> & ExtraProps) {
  if (href?.startsWith('/')) {
    return <Link to={href}>{children}</Link>
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" {...rest}>
      {children}
    </a>
  )
}

// The guide's tables can be wider than a phone screen — scroll the table
// itself rather than letting it overflow the page.
function MarkdownTable({
  node: _node,
  ...rest
}: ComponentPropsWithoutRef<'table'> & ExtraProps) {
  return (
    <div className="overflow-x-auto">
      <table {...rest} />
    </div>
  )
}

/**
 * `/learn/grammar/:slug` — one chapter of the bundled Yokubi guide (G3),
 * rendered from vendored Markdown with prev/next links through the guide's
 * order. An unknown slug redirects to the chapter list.
 */
export function GrammarChapter() {
  const { slug = '' } = useParams()
  const index = grammarManifest.chapters.findIndex((c) => c.slug === slug)
  const chapter = index === -1 ? null : grammarManifest.chapters[index]
  const prev = index > 0 ? grammarManifest.chapters[index - 1] : null
  const next =
    index !== -1 && index < grammarManifest.chapters.length - 1
      ? grammarManifest.chapters[index + 1]
      : null

  // Keyed by slug (rather than reset-then-set) so a prev/next click shows
  // "Loading…" instead of the previous chapter's stale body for one render.
  const [loaded, setLoaded] = useState<{ slug: string; text: string } | null>(
    null,
  )

  useEffect(() => {
    if (!chapter) return
    const load = loadChapter(chapter.slug)
    if (!load) return
    let live = true
    void load.then((text) => {
      if (live) setLoaded({ slug: chapter.slug, text })
    })
    return () => {
      live = false
    }
  }, [chapter])

  const body = chapter && loaded?.slug === chapter.slug ? loaded.text : null

  useEffect(() => {
    if (chapter) rememberLastRead(chapter.slug)
  }, [chapter])

  if (!chapter) return <Navigate to="/learn/grammar" replace />

  return (
    <section>
      <p className="text-sm">
        <Link to="/learn/grammar" className="text-[var(--accent)] underline">
          Grammar guide
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        {chapter.title}
      </h1>

      <div className="grammar-content mt-6">
        {body === null ? (
          <p className="text-[var(--text-dim)]">Loading…</p>
        ) : (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeRaw]}
            components={{ a: MarkdownLink, table: MarkdownTable }}
          >
            {body}
          </ReactMarkdown>
        )}
      </div>

      <nav className="mt-8 flex items-center justify-between gap-4 border-t border-[var(--border)] pt-4 text-sm">
        {prev ? (
          <Link
            to={`/learn/grammar/${prev.slug}`}
            className="text-[var(--accent)] underline"
          >
            ← {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            to={`/learn/grammar/${next.slug}`}
            className="text-right text-[var(--accent)] underline"
          >
            {next.title} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </section>
  )
}
