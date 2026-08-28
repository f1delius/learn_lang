#!/usr/bin/env node
/**
 * Generate the deterministic modern (`.anki21b`, schema v18) `.apkg` fixture
 * used by the B1 parser tests. The output (`synthetic-modern.apkg`) is committed.
 *
 * genanki only writes the legacy format, and building a real modern export needs
 * a full Anki install, so this script hand-builds the v18 collection tables that
 * `v18Adapter` reads, zstd-compresses the SQLite bytes into `collection.anki21b`
 * (matching what Anki's exporter produces), and zips it.
 *
 *     node src/test/fixtures/make_modern_fixture.mjs
 *
 * Requires the `zstd` CLI on PATH. Only re-run if the expected values in
 * `src/anki/parseApkg.test.ts` change.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'
import initSqlJs from 'sql.js'

const US = String.fromCharCode(0x1f) // Anki's field / deck-name separator

const SQL = await initSqlJs()
const db = new SQL.Database()

// A trimmed v18 schema — only the tables and columns `v18Adapter` touches. Real
// modern collections keep an empty `col` row for backwards compatibility.
db.run(`
  CREATE TABLE col (models TEXT NOT NULL DEFAULT '{}', decks TEXT NOT NULL DEFAULT '{}');
  INSERT INTO col (models, decks) VALUES ('{}', '{}');
  CREATE TABLE notetypes (id INTEGER PRIMARY KEY, name TEXT NOT NULL, config BLOB);
  CREATE TABLE fields (ntid INTEGER, ord INTEGER, name TEXT NOT NULL, config BLOB, PRIMARY KEY (ntid, ord)) WITHOUT ROWID;
  CREATE TABLE decks (id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind BLOB);
  CREATE TABLE notes (id INTEGER PRIMARY KEY, guid TEXT NOT NULL, mid INTEGER NOT NULL, tags TEXT NOT NULL, flds TEXT NOT NULL);
  CREATE TABLE cards (id INTEGER PRIMARY KEY, nid INTEGER NOT NULL, did INTEGER NOT NULL, ord INTEGER NOT NULL);
`)

const BASIC = 100
const CLOZE = 200
db.run('INSERT INTO notetypes (id, name) VALUES (?, ?), (?, ?)', [
  BASIC, 'Basic B1', CLOZE, 'Cloze B1',
])
db.run('INSERT INTO fields (ntid, ord, name) VALUES (?,?,?),(?,?,?),(?,?,?),(?,?,?)', [
  // Deliberately out of order to prove the adapter sorts by `ord`.
  BASIC, 1, 'Back', BASIC, 0, 'Front',
  CLOZE, 0, 'Text', CLOZE, 1, 'Extra',
])

// Anki stores nested deck names with 0x1f in place of "::".
db.run('INSERT INTO decks (id, name) VALUES (?,?),(?,?),(?,?),(?,?)', [
  1, 'Default',
  10, 'Test Deck B1',
  11, `Test Deck B1${US}Sub`,
  20, 'Cloze Deck B1',
])

const notes = [
  [1, 'mod-note-1', BASIC, ' animal pet ', `cat${US}gato`],
  [2, 'mod-note-2', BASIC, '', `dog${US}perro`],
  [3, 'mod-note-3', BASIC, '', `good morning${US}buenos días`],
  [4, 'mod-note-4', CLOZE, '', `The capital of France is {{c1::Paris}}${US}`],
]
for (const n of notes) db.run('INSERT INTO notes VALUES (?,?,?,?,?)', n)

const cards = [
  [1, 1, 10], // note 1 → "Test Deck B1"
  [2, 2, 10], // note 2 → "Test Deck B1"
  [3, 3, 11], // note 3 → "Test Deck B1::Sub"
  [4, 4, 20], // note 4 → "Cloze Deck B1"
]
for (const c of cards) db.run('INSERT INTO cards VALUES (?,?,?,0)', c)

const sqliteBytes = Buffer.from(db.export())
db.close()

const tmp = mkdtempSync(join(tmpdir(), 'anki21b-'))
const rawPath = join(tmp, 'collection.anki21')
const zstPath = join(tmp, 'collection.anki21b')
writeFileSync(rawPath, sqliteBytes)
execFileSync('zstd', ['-q', '-f', '-o', zstPath, rawPath])

const apkg = zipSync({
  'collection.anki21b': new Uint8Array(readFileSync(zstPath)),
  media: new TextEncoder().encode('{}'),
})

const outPath = fileURLToPath(new URL('./synthetic-modern.apkg', import.meta.url))
writeFileSync(outPath, apkg)
console.log(`wrote ${outPath} (${apkg.length} bytes)`)
