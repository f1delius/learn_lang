import initSqlJs, { type Database, type SqlJsConfig } from 'sql.js'

/** A minimal read-only view over an opened SQLite database. */
export interface SqliteDb {
  /** Run a SELECT and map each row to a plain `{ column: value }` object. */
  query<T>(sql: string): T[]
  close(): void
}

let sqlJsPromise: Promise<Awaited<ReturnType<typeof initSqlJs>>> | null = null

function loadSqlJs(wasmUrl?: string) {
  if (!sqlJsPromise) {
    // In the browser/worker Vite gives us a local asset URL (the WASM must not
    // come from a CDN — CSP / offline). In Node (tests) sql.js finds the WASM
    // next to its own dist folder, so no config is needed.
    const config: SqlJsConfig = wasmUrl ? { locateFile: () => wasmUrl } : {}
    sqlJsPromise = initSqlJs(config)
  }
  return sqlJsPromise
}

export async function openSqlite(
  bytes: Uint8Array,
  opts?: { wasmUrl?: string },
): Promise<SqliteDb> {
  const SQL = await loadSqlJs(opts?.wasmUrl)
  const db: Database = new SQL.Database(bytes)
  return {
    query<T>(sql: string): T[] {
      const [result] = db.exec(sql)
      if (!result) return []
      return result.values.map((row) => {
        const obj: Record<string, unknown> = {}
        result.columns.forEach((col, i) => {
          obj[col] = row[i]
        })
        return obj as T
      })
    },
    close() {
      db.close()
    },
  }
}
