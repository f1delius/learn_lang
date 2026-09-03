import * as Comlink from 'comlink'
import init, { Fsrs } from 'fsrs-browser/fsrs_browser.js'
// Vite rewrites this to a local asset URL, bundled with the app (never a CDN).
import wasmUrl from 'fsrs-browser/fsrs_browser_bg.wasm?url'
import type { TrainingData } from './collectTrainingData'

// Anki's default "next day starts at 04:00"; only shifts day-boundary bucketing.
const NEXT_DAY_STARTS_AT_MIN = 4 * 60

const api = {
  /**
   * Fit FSRS-6 weights to the review history. Runs single-threaded — no
   * `initThreadPool` — which is plenty fast (tens of ms for a few thousand
   * reviews) and avoids needing a nested worker pool the host can't provide.
   */
  async optimize(data: TrainingData): Promise<number[]> {
    await init({ module_or_path: wasmUrl })
    const fsrs = new Fsrs()
    const minuteOffset =
      -new Date().getTimezoneOffset() - NEXT_DAY_STARTS_AT_MIN
    const weights = fsrs.computeParametersAnki(
      minuteOffset,
      data.cids,
      data.eases,
      data.ids,
      data.types,
      null,
      true, // enable_short_term → 21 weights, matching ts-fsrs' FSRS-6
      null,
      null,
    )
    return Array.from(weights)
  },
}

export type OptimizeWorkerApi = typeof api

Comlink.expose(api)
