/**
 * Where the Japanese dictionary data comes from. The two zips are staged into
 * `public/dict/` by `npm run dict:fetch` (see scripts/fetch-dict.mjs) and served
 * same-origin — GitHub release assets have no CORS headers, so the browser can't
 * pull them straight from the release. Bump `JMDICT_RELEASE` here and in the
 * script together.
 */
export const JMDICT_RELEASE = '3.6.2+20260824122934'

export const DICT_ASSETS = {
  jmdict: 'jmdict-eng.json.zip',
  kanjidic: 'kanjidic2-en.json.zip',
} as const

/** Resolve a staged asset against the app's base path (handles project Pages). */
export function dictAssetUrl(file: string): string {
  return `${import.meta.env.BASE_URL}dict/${file}`
}
