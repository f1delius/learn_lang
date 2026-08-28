import Dexie from 'dexie'
import { nanoid } from 'nanoid'
import {
  DEFAULT_SETTINGS,
  defineSchema,
  SCHEMA_VERSION,
  type LearnLangDB,
} from './schema'

const db = new Dexie('learn_lang') as LearnLangDB
defineSchema(db)

// Runs once, only when the database is first created.
db.on('populate', () => {
  db.meta.add({
    id: 'singleton',
    deviceId: nanoid(),
    schemaVersion: SCHEMA_VERSION,
  })
  db.settings.add({ id: 'singleton', ...DEFAULT_SETTINGS })
})

export { db }
export * from './schema'
