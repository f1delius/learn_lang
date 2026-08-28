import { liveQuery, type Subscription } from 'dexie'
import { db, type LearnLangDB } from '../db'
import {
  decodePairing,
  encodePairing,
  newSecret,
  type PairingPayload,
} from './pairing'
import { type Channel, type MergeSummary, SyncSession } from './session'
import { joinSyncRoom, type JoinSyncRoom, type SyncRoom } from './trysteroRoom'

/**
 * Owns the P2P sync lifecycle for the whole app (Part C2): joins the paired
 * `trystero` room, runs a {@link SyncSession} per connected peer, re-syncs
 * automatically when the local log grows, and exposes a small observable
 * snapshot for the `/sync` screen.
 *
 * One instance — {@link syncManager} — is shared; `useSync` reads it and the
 * nav-mounted layout calls `init()`.
 */

export type SyncStatus = 'off' | 'connecting' | 'online'

export interface SyncLogEntry {
  ts: number
  text: string
}

export interface SyncSnapshot {
  status: SyncStatus
  /** A completed handshake exists — a real peer row is persisted. */
  paired: boolean
  peerCount: number
  lastSyncedAt: number | null
  log: SyncLogEntry[]
}

export interface SyncManagerOptions {
  autoSyncDebounceMs?: number
}

/** The host's placeholder row between "showed the QR" and the first handshake. */
const PENDING_PEER = ''
const MAX_LOG = 30

const EMPTY: SyncSnapshot = {
  status: 'off',
  paired: false,
  peerCount: 0,
  lastSyncedAt: null,
  log: [],
}

export class SyncManager {
  private readonly database: LearnLangDB
  private readonly joinRoomFn: JoinSyncRoom
  private readonly autoSyncDebounceMs: number

  private snapshot: SyncSnapshot = EMPTY
  private readonly listeners = new Set<() => void>()

  private room: SyncRoom | null = null
  private connecting: Promise<void> | null = null
  private readonly channels = new Map<string, Channel>()

  private logSub: Subscription | null = null
  private logCount: number | null = null
  private autoSyncTimer: ReturnType<typeof setTimeout> | null = null

  private pending: MergeSummary = { events: 0, decks: 0 }
  private flushTimer: ReturnType<typeof setTimeout> | null = null

  constructor(
    database: LearnLangDB = db,
    joinRoomFn: JoinSyncRoom = joinSyncRoom,
    options: SyncManagerOptions = {},
  ) {
    this.database = database
    this.joinRoomFn = joinRoomFn
    this.autoSyncDebounceMs = options.autoSyncDebounceMs ?? 1500
  }

  // ---- observable snapshot ----

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  getSnapshot = (): SyncSnapshot => this.snapshot

  private emit(patch: Partial<SyncSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const fn of this.listeners) fn()
  }

  private log(text: string): void {
    this.emit({
      log: [...this.snapshot.log, { ts: Date.now(), text }].slice(-MAX_LOG),
    })
  }

  // ---- lifecycle ----

  /** Join the paired room if this device has a pairing. Idempotent. */
  async init(): Promise<void> {
    if (this.room) return
    if (this.connecting) return this.connecting
    const secret = await this.storedSecret()
    if (secret) await this.connect(secret)
  }

  async pairAsHost(): Promise<string> {
    await this.resetConnection()
    const meta = await this.database.meta.get('singleton')
    const secret = newSecret()
    await this.database.syncState.put({
      peerId: PENDING_PEER,
      secret,
      lastSeqSeen: 0,
      lastSyncedAt: null,
    })
    const payload: PairingPayload = {
      v: 1,
      secret,
      deviceId: meta?.deviceId ?? 'unknown',
    }
    this.log('Showing a pairing code')
    await this.connect(secret)
    return encodePairing(payload)
  }

  /** `raw` is an untrusted scanned/pasted string — {@link decodePairing} throws
   * if it isn't a pairing code. */
  async pairAsGuest(raw: string): Promise<void> {
    const payload = decodePairing(raw)
    await this.resetConnection()
    await this.database.syncState.put({
      peerId: payload.deviceId,
      secret: payload.secret,
      lastSeqSeen: 0,
      lastSyncedAt: null,
    })
    this.log('Pairing code accepted')
    this.emit({ paired: true })
    await this.connect(payload.secret)
  }

  /** Leave the room and drop subscriptions/timers, keeping the pairing on disk
   * (it re-connects on the next {@link init}). */
  async dispose(): Promise<void> {
    await this.resetConnection()
  }

  async unpair(): Promise<void> {
    await this.resetConnection()
    await this.database.syncState.clear()
    this.logCount = null
    this.snapshot = { ...EMPTY, log: [...this.snapshot.log, { ts: Date.now(), text: 'Unpaired' }].slice(-MAX_LOG) }
    for (const fn of this.listeners) fn()
  }

  /** Re-run the handshake with every connected peer now. `manual` drives the
   * log feedback: an auto-sync stays silent unless it actually pulls something. */
  async syncNow(manual = true): Promise<void> {
    const secret = await this.storedSecret()
    if (!secret || this.channels.size === 0) {
      if (manual) this.log('No connected device to sync with')
      return
    }
    if (manual) this.log('Syncing…')
    for (const channel of this.channels.values()) {
      this.startSession(secret, channel)
    }
    this.scheduleFlush()
  }

  /**
   * Run one sync exchange over a manually-signalled channel (C3 offline
   * pairing). There is no room and no persisted pairing — every use is a fresh
   * SDP exchange — so this just drives one {@link SyncSession} and folds the
   * result into the shared activity log / "last synced" time.
   */
  async runManualSession(channel: Channel): Promise<void> {
    this.log('Offline connection open — syncing…')
    const session = new SyncSession(this.database, channel, {
      onPeer: (deviceId) => {
        if (deviceId && deviceId !== 'unknown') {
          this.log(`Syncing with device ${deviceId.slice(0, 6)}…`)
        }
      },
      onMerge: (summary) => this.tallyMerge(summary),
    })
    await session.start()
    this.scheduleFlush()
  }

  private async storedSecret(): Promise<string | null> {
    const rows = await this.database.syncState.toArray()
    return rows.map((r) => r.secret).find(Boolean) ?? null
  }

  private async connect(secret: string): Promise<void> {
    if (this.connecting) return this.connecting
    const rows = await this.database.syncState.toArray()
    const paired = rows.some((r) => r.peerId !== PENDING_PEER && r.secret)
    const lastSyncedAt = rows
      .map((r) => r.lastSyncedAt)
      .filter((v): v is number => v !== null)
      .sort((a, b) => b - a)[0]
    this.emit({ status: 'connecting', paired, lastSyncedAt: lastSyncedAt ?? null })

    this.connecting = (async () => {
      this.room = await this.joinRoomFn(secret, {
        onPeer: (peerId, channel) => this.onPeer(secret, peerId, channel),
        onPeerLeave: (peerId) => this.onPeerLeave(peerId),
      })
      this.watchLocalLog()
    })()
    try {
      await this.connecting
    } finally {
      this.connecting = null
    }
  }

  private async resetConnection(): Promise<void> {
    await this.connecting?.catch(() => {})
    if (this.autoSyncTimer) clearTimeout(this.autoSyncTimer)
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.autoSyncTimer = null
    this.flushTimer = null
    this.logSub?.unsubscribe()
    this.logSub = null
    this.channels.clear()
    const room = this.room
    this.room = null
    await room?.leave()
  }

  private onPeer(secret: string, peerId: string, channel: Channel): void {
    this.channels.set(peerId, channel)
    this.emit({ status: 'online', peerCount: this.channels.size })
    this.log('Peer connected')
    this.startSession(secret, channel)
  }

  private onPeerLeave(peerId: string): void {
    if (!this.channels.delete(peerId)) return
    this.log('Peer disconnected')
    this.emit({
      peerCount: this.channels.size,
      status: this.channels.size > 0 ? 'online' : 'connecting',
    })
  }

  private startSession(secret: string, channel: Channel): void {
    const session = new SyncSession(this.database, channel, {
      onPeer: (deviceId) => void this.rememberPeer(secret, deviceId),
      onMerge: (summary) => this.tallyMerge(summary),
    })
    void session.start()
  }

  private async rememberPeer(secret: string, deviceId: string): Promise<void> {
    if (!deviceId || deviceId === 'unknown') return
    if (await this.database.syncState.get(deviceId)) return
    await this.database.syncState.put({
      peerId: deviceId,
      secret,
      lastSeqSeen: 0,
      lastSyncedAt: this.snapshot.lastSyncedAt,
    })
    await this.database.syncState.delete(PENDING_PEER)
    this.log(`Paired with device ${deviceId.slice(0, 6)}…`)
    this.emit({ paired: true })
  }

  // ---- auto-sync when this device's log grows while a peer is connected ----

  private watchLocalLog(): void {
    if (this.logSub) return
    this.logSub = liveQuery(() => this.database.reviewLog.count()).subscribe(
      (n) => {
        if (this.logCount === null || n === this.logCount) {
          this.logCount = n
          return
        }
        this.logCount = n
        if (this.channels.size > 0) this.scheduleAutoSync()
      },
      () => {},
    )
  }

  private scheduleAutoSync(): void {
    if (this.autoSyncTimer) clearTimeout(this.autoSyncTimer)
    this.autoSyncTimer = setTimeout(() => {
      this.autoSyncTimer = null
      void this.syncNow(false)
    }, this.autoSyncDebounceMs)
  }

  // ---- merge tally → one "last synced" bump + log line per quiet period ----

  private tallyMerge(summary: MergeSummary): void {
    this.pending.events += summary.events
    this.pending.decks += summary.decks
    this.scheduleFlush()
  }

  private scheduleFlush(): void {
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.flushTimer = setTimeout(() => void this.flush(), 1000)
  }

  private async flush(): Promise<void> {
    this.flushTimer = null
    const { events, decks } = this.pending
    this.pending = { events: 0, decks: 0 }

    const now = Date.now()
    await this.database.syncState.toCollection().modify((r) => {
      r.lastSyncedAt = now
    })
    this.emit({ lastSyncedAt: now })

    if (events === 0 && decks === 0) return
    const bits: string[] = []
    if (events > 0) bits.push(`${events} review${events === 1 ? '' : 's'}`)
    if (decks > 0) bits.push(`${decks} deck${decks === 1 ? '' : 's'}`)
    this.log(`Received ${bits.join(' + ')} from a peer`)
  }
}

export const syncManager = new SyncManager()
