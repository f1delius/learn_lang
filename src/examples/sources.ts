/**
 * Where the example-sentence data comes from. `examples.utf.gz` is the Tanaka
 * Corpus (Jim Breen / WWWJDIC), CC BY 2.0 FR — a word-indexed set of Japanese
 * sentences with English translations. It's staged into `public/examples/` by
 * `npm run examples:fetch` (see scripts/fetch-examples.mjs) and served
 * same-origin, the same way the D2 dictionary zips are. Bump `EXAMPLES_RELEASE`
 * here and in the script together.
 */
export const EXAMPLES_RELEASE = '2026-09-05'

export const EXAMPLES_ASSET = 'examples.utf.gz'

/** Resolve the staged asset against the app's base path (handles project Pages). */
export function exampleAssetUrl(file: string): string {
  return `${import.meta.env.BASE_URL}examples/${file}`
}
