import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  defineSchema,
  SCHEMA_VERSION,
  type Card,
  type Deck,
  type LearnLangDB,
  type Note,
  type ReviewLog,
  type Scheduler,
} from '../db'
import { rebuildCard } from '../srs'
import { SyncManager } from './manager'
import { createChannelPair } from './memoryChannel'
import { decodePairing } from './pairing'
import type { JoinSyncRoom, JoinSyncRoomHooks } from './trysteroRoom'

const DAY = 86_400_000
const T0 = 1_700_000_000_000

let counter = 0
const opened: LearnLangDB[] = []
const managers: SyncManager[] = []

function track(m: SyncManager): SyncManager {
  managers.push(m)
  return m
}

async function makeDevice(deviceId: string): Promise<LearnLangDB> {
  const db = new Dexie(`mgr-test-${deviceId}-${counter++}`) as LearnLangDB
  defineSchema(db)
  await db.open()
  opened.push(db)
  await db.meta.add({ id: 'singleton', deviceId, schemaVersion: SCHEMA_VERSION })
  await db.settings.add({ id: 'singleton', ...DEFAULT_SETTINGS })
  return db
}

afterEach(async () => {
  while (managers.length > 0) await managers.pop()!.dispose()
  while (opened.length > 0) {
    const db = opened.pop()!
    db.close()
    await db.delete()
  }
})

const NOTES: Note[] = [
  { id: 'n1', deckId: 'deck1', ankiGuid: 'g1', fields: ['ichi', 'one'], tags: [] },
  { id: 'n2', deckId: 'deck1', ankiGuid: 'g2', fields: ['ni', 'two'], tags: [] },
]
const CARDS: Card[] = [
  { id: 'c1', noteId: 'n1', deckId: 'deck1', direction: 'fwd', promptText: 'ichi', answerRaw: 'one', acceptedAnswers: ['one'] },
  { id: 'c2', noteId: 'n2', deckId: 'deck1', direction: 'fwd', promptText: 'ni', answerRaw: 'two', acceptedAnswers: ['two'] },
]

async function seedDeck(db: LearnLangDB, deviceId: string): Promise<void> {
  const deck: Deck = {
    id: 'deck1',
    name: 'Deck One',
    sourceHash: 'hash1',
    noteTypeName: 'Basic',
    fieldNames: ['Front', 'Back'],
    mapping: { promptFields: [0], answerFields: [1], reverse: false },
    newPerDay: 20,
    answerMode: 'type',
    createdAt: T0,
    updatedAt: T0,
    deviceId,
  }
  await db.deck.add(deck)
  await db.note.bulkAdd(NOTES)
  await db.card.bulkAdd(CARDS)
}

async function review(
  db: LearnLangDB,
  o: { cardId: string; deviceId: string; seq: number; ts: number; grade: 1 | 2 | 3 | 4 },
): Promise<void> {
  const row: ReviewLog = {
    id: `${o.deviceId}#${o.seq}`,
    cardId: o.cardId,
    deckId: 'deck1',
    ts: o.ts,
    deviceId: o.deviceId,
    seq: o.seq,
    answerText: '',
    correct: o.grade > 1,
    fuzzy: false,
    latencyMs: 3000,
    grade: o.grade,
    source: 'auto',
  }
  await db.reviewLog.add(row)
  await rebuildCard(o.cardId, db)
}

const byId = (rows: ReviewLog[]): ReviewLog[] =>
  [...rows].sort((a, b) => (a.id < b.id ? -1 : 1))
const byCardId = (rows: Scheduler[]): Scheduler[] =>
  [...rows].sort((a, b) => (a.cardId < b.cardId ? -1 : 1))

/** A fake `trystero` network: managers that join with the same secret get a
 * connected in-memory {@link createChannelPair} between them. */
function fakeNetwork() {
  interface Member {
    id: string
    hooks: JoinSyncRoomHooks
  }
  const rooms = new Map<string, Member[]>()
  const pairs: ReturnType<typeof createChannelPair>[] = []
  let n = 0

  const join: JoinSyncRoom = async (secret, hooks) => {
    const self: Member = { id: `peer-${n++}`, hooks }
    const members = rooms.get(secret) ?? []
    for (const other of members) {
      const pair = createChannelPair()
      pairs.push(pair)
      other.hooks.onPeer(self.id, pair.a)
      self.hooks.onPeer(other.id, pair.b)
    }
    members.push(self)
    rooms.set(secret, members)
    return {
      leave: async () => {
        const list = (rooms.get(secret) ?? []).filter((m) => m !== self)
        rooms.set(secret, list)
        for (const other of list) other.hooks.onPeerLeave?.(self.id)
      },
    }
  }

  const settleAll = async (): Promise<void> => {
    for (const p of pairs) await p.settle()
  }
  const errors = (): unknown[] => pairs.flatMap((p) => p.errors)
  return { join, settleAll, errors }
}

async function until(cond: () => Promise<boolean>): Promise<void> {
  for (let i = 0; i < 200; i++) {
    await new Promise((r) => setTimeout(r, 2))
    if (await cond()) return
  }
  throw new Error('condition not reached in time')
}

describe('SyncManager', () => {
  it('pairAsHost returns a decodable payload and stores a placeholder row', async () => {
    const a = await makeDevice('A')
    const net = fakeNetwork()
    const ma = track(new SyncManager(a, net.join))

    const payload = await ma.pairAsHost()
    const decoded = decodePairing(payload)
    expect(decoded).toMatchObject({ v: 1, deviceId: 'A' })

    const rows = await a.syncState.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ peerId: '', secret: decoded.secret })
  })

  it('pairAsGuest rejects a bad code and leaves state untouched', async () => {
    const a = await makeDevice('A')
    const ma = track(new SyncManager(a, fakeNetwork().join))
    await expect(ma.pairAsGuest('not-a-code')).rejects.toThrow()
    expect(await a.syncState.count()).toBe(0)
  })

  it('converges two devices paired by code — decks and history', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A')
    await review(a, { cardId: 'c1', deviceId: 'A', seq: 1, ts: T0, grade: 3 })
    await review(a, { cardId: 'c2', deviceId: 'A', seq: 2, ts: T0, grade: 2 })

    const net = fakeNetwork()
    const ma = track(new SyncManager(a, net.join, { autoSyncDebounceMs: 10 }))
    const mb = track(new SyncManager(b, net.join, { autoSyncDebounceMs: 10 }))

    await mb.pairAsGuest(await ma.pairAsHost())

    await until(async () => {
      await net.settleAll()
      return (
        (await b.card.count()) === 2 && (await b.reviewLog.count()) === 2
      )
    })

    expect(net.errors()).toEqual([])
    expect(byId(await b.reviewLog.toArray())).toEqual(
      byId(await a.reviewLog.toArray()),
    )
    expect(byCardId(await b.scheduler.toArray())).toEqual(
      byCardId(await a.scheduler.toArray()),
    )
    expect(await b.deck.get('deck1')).toBeTruthy()
    expect((await a.syncState.toArray()).some((r) => r.peerId === 'B')).toBe(true)
    expect((await b.syncState.toArray()).some((r) => r.peerId === 'A')).toBe(true)
    expect(ma.getSnapshot().paired).toBe(true)
    expect(ma.getSnapshot().status).toBe('online')
  })

  it('auto-syncs a later review to the connected peer', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A')
    await review(a, { cardId: 'c1', deviceId: 'A', seq: 1, ts: T0, grade: 3 })

    const net = fakeNetwork()
    const ma = track(new SyncManager(a, net.join, { autoSyncDebounceMs: 10 }))
    const mb = track(new SyncManager(b, net.join, { autoSyncDebounceMs: 10 }))
    await mb.pairAsGuest(await ma.pairAsHost())
    await until(async () => {
      await net.settleAll()
      return (await b.reviewLog.count()) === 1
    })

    await review(a, { cardId: 'c2', deviceId: 'A', seq: 2, ts: T0 + DAY, grade: 3 })

    await until(async () => {
      await net.settleAll()
      return (await b.reviewLog.count()) === 2
    })
    expect(byId(await b.reviewLog.toArray())).toEqual(
      byId(await a.reviewLog.toArray()),
    )
  })

  it('runManualSession converges two devices over a manually-signalled channel', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A')
    await review(a, { cardId: 'c1', deviceId: 'A', seq: 1, ts: T0, grade: 3 })
    await review(a, { cardId: 'c2', deviceId: 'A', seq: 2, ts: T0, grade: 2 })

    const ma = track(new SyncManager(a, fakeNetwork().join))
    const mb = track(new SyncManager(b, fakeNetwork().join))

    const pair = createChannelPair()
    await Promise.all([
      ma.runManualSession(pair.a),
      mb.runManualSession(pair.b),
    ])
    await pair.settle()

    expect(pair.errors).toEqual([])
    expect(byId(await b.reviewLog.toArray())).toEqual(
      byId(await a.reviewLog.toArray()),
    )
    expect(byCardId(await b.scheduler.toArray())).toEqual(
      byCardId(await a.scheduler.toArray()),
    )
    expect(await b.deck.get('deck1')).toBeTruthy()
    expect(mb.getSnapshot().log.some((l) => /syncing/i.test(l.text))).toBe(true)
  })

  it('unpair clears the pairing and resets the snapshot', async () => {
    const a = await makeDevice('A')
    const b = await makeDevice('B')
    await seedDeck(a, 'A')
    const net = fakeNetwork()
    const ma = track(new SyncManager(a, net.join, { autoSyncDebounceMs: 10 }))
    const mb = track(new SyncManager(b, net.join, { autoSyncDebounceMs: 10 }))
    await mb.pairAsGuest(await ma.pairAsHost())
    await until(async () => {
      await net.settleAll()
      return (await b.deck.count()) === 1
    })

    await ma.unpair()
    expect(await a.syncState.count()).toBe(0)
    expect(ma.getSnapshot()).toMatchObject({ paired: false, status: 'off', peerCount: 0 })
  })
})
