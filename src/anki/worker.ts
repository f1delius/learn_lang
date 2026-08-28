import * as Comlink from 'comlink'
// Vite rewrites this to a local asset URL, bundled with the app (never a CDN).
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { parseApkg, type ParseResult } from './parseApkg'

const api = {
  parse(bytes: Uint8Array): Promise<ParseResult> {
    return parseApkg(bytes, { wasmUrl })
  },
}

export type ApkgWorkerApi = typeof api

Comlink.expose(api)
