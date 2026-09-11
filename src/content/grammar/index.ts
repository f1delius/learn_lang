// Vendored Yokubi grammar guide (G3). The .md chapters + manifest.json are
// fetched and cleaned by scripts/fetch-grammar.mjs — see SOURCE.md for
// attribution and exactly what the script changes from the upstream text.
import manifestJson from './manifest.json'

export interface GrammarChapterMeta {
  slug: string
  title: string
  group: string | null
}

export const grammarManifest = manifestJson as {
  sourceCommit: string
  chapters: GrammarChapterMeta[]
}

// Loaded lazily, one chapter at a time (mirrors src/content/kanjivg/index.ts)
// — `!./SOURCE.md` excludes the attribution file, which isn't a chapter.
const loaders = import.meta.glob<string>(['./*.md', '!./SOURCE.md'], {
  query: '?raw',
  import: 'default',
})

/** The chapter's cleaned Markdown body, or null when `slug` isn't a known chapter. */
export function loadChapter(slug: string): Promise<string> | null {
  const load = loaders[`./${slug}.md`]
  return load ? load() : null
}
