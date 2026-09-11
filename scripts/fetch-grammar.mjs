// Vendor the Yokubi grammar guide for G3 (bundled grammar reference).
//
// Unlike fetch-dict.mjs / fetch-examples.mjs, the guide is small (~0.2 MB of
// markdown) so the transformed .md files are COMMITTED to the repo, not
// gitignored — this script is a maintenance tool to refresh the vendored copy
// from upstream, and does NOT need to run in CI.
//
// Source: https://github.com/Morgawr/yokubi ("Yokubi — The Common Grammar
// Guide" by Morg), pinned to a commit for reproducibility. Licensed CC BY 4.0
// — see src/content/grammar/SOURCE.md for the attribution this requires and
// exactly what this script changes from the original text.
//
// Run: npm run grammar:fetch

import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const OWNER = 'Morgawr'
const REPO = 'yokubi'
// Pinned 2026-09-11 — bump deliberately (SOURCE.md records the date/commit).
const COMMIT = 'b1c0938b0bda58e20c6ccd21288b46711b438239'
const RAW_BASE = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${COMMIT}/src/`

const OUT_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'src',
  'content',
  'grammar',
)

async function fetchText(relPath) {
  const res = await fetch(RAW_BASE + relPath)
  if (!res.ok) throw new Error(`${relPath}: HTTP ${res.status}`)
  return res.text()
}

/**
 * Yokubi's SUMMARY.md is an mdBook table of contents: a flat list of
 * `- [Title](path.md)` links (indentation = nesting, not tracked — reading
 * order is what matters), grouped under bare `# GROUP NAME` headings, with
 * `---` rules resetting the group (used both before the first group and
 * again before the trailing FAQ/Credits appendix).
 */
function parseSummary(text) {
  const entries = []
  let group = null
  let sawTitle = false
  for (const line of text.split('\n')) {
    if (/^---+\s*$/.test(line.trim())) {
      group = null
      continue
    }
    const heading = line.match(/^#\s+(.+?)\s*$/)
    if (heading) {
      if (!sawTitle) {
        sawTitle = true // the document's own "# Summary" title, not a group
        continue
      }
      group = heading[1].trim()
      continue
    }
    const link = line.match(/^\s*-?\s*\[([^\]]+)\]\(([^)]+)\)\s*$/)
    if (link) {
      entries.push({
        title: link[1].trim(),
        file: link[2].replace(/^\.\//, ''),
        group,
      })
    }
  }
  return entries
}

/** `Section1/Part1/Lesson0.md` -> `section1-part1-lesson0`. */
function slugify(filePath) {
  return filePath
    .replace(/\.md$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[\\/]+/g, '-')
    .toLowerCase()
}

/**
 * Clean up one chapter's raw markdown: drop the file's own leading `# Title`
 * (the manifest's `title` — from SUMMARY.md, often more descriptive, e.g.
 * "Lesson 0: ..." — is shown once by GrammarChapter's own page heading),
 * convert Yokubi's `{f|漢字|かな}` furigana macro to literal `<ruby>` HTML,
 * drop YouTube `<iframe>` embeds (need internet; site-specific chrome) and the
 * one vendored-site logo image reference, and rewrite cross-lesson links to
 * in-app routes.
 */
function transform(raw, filePath, slugFor) {
  let text = raw

  text = text.replace(/^\s*#[^\n]*\n+/, '')

  text = text.replace(
    /\{f\|([^{}|\n]+)\|([^{}|\n]+)\}/g,
    '<ruby>$1<rt>$2</rt></ruby>',
  )

  text = text.replace(/<iframe\b[\s\S]*?<\/iframe>\n*/gi, '')

  text = text.replace(/!\[[^\]]*\]\((?!data:|https?:)[^)]*\)\n?/g, '')

  const dir = path.posix.dirname(filePath)
  text = text.replace(
    /\]\(((?:\.\/)?[^)#]+\.md)(#[^)]*)?\)/g,
    (whole, href) => {
      const resolved = path.posix.normalize(path.posix.join(dir, href))
      const slug = slugFor.get(resolved)
      if (!slug) {
        console.warn(`  ! unresolved cross-link in ${filePath}: ${href}`)
        return whole
      }
      return `](/learn/grammar/${slug})`
    },
  )

  return text.trim() + '\n'
}

async function main() {
  const summary = parseSummary(await fetchText('SUMMARY.md'))

  const slugFor = new Map()
  for (const entry of summary) {
    const slug = slugify(entry.file)
    if ([...slugFor.values()].includes(slug)) {
      throw new Error(`slug collision: ${slug} (${entry.file})`)
    }
    slugFor.set(entry.file, slug)
  }

  await mkdir(OUT_DIR, { recursive: true })

  const chapters = []
  for (const entry of summary) {
    console.log(`↓ ${entry.file}`)
    const raw = await fetchText(entry.file)
    const body = transform(raw, entry.file, slugFor)
    const slug = slugFor.get(entry.file)
    await writeFile(path.join(OUT_DIR, `${slug}.md`), body, 'utf8')
    chapters.push({ slug, title: entry.title, group: entry.group })
  }

  await writeFile(
    path.join(OUT_DIR, 'manifest.json'),
    JSON.stringify({ sourceCommit: COMMIT, chapters }, null, 2) + '\n',
    'utf8',
  )

  console.log(`✓ ${chapters.length} chapters written to ${OUT_DIR}`)
}

await main()
