import type { Deck, LearnLangDB } from '../db'
import { rebuildCard } from '../srs'
import {
  type DeckContent,
  type Events,
  type Hello,
  type Records,
  type SyncMessage,
  syncMessage,
} from './messages'
import { cursorsOf, reconcile } from './reconcile'

/** The transport a {@link SyncSession} runs over. C1 uses an in-memory pair
 * ({@link createChannelPair}); C2 supplies a `trystero` WebRTC-backed one. */
export interface Channel {
  send(message: SyncMessage): void
  onMessage(handler: (message: unknown) => void | Promise<void>): void
}

/** What one merge added to the local store. */
export interface MergeSummary {
  events: number
  decks: number
}

/** Observers the C2 pairing UI attaches — persisting the peer and logging what
 * synced. Unused by the C1 in-memory tests. */
export interface SyncSessionOpts {
  /** The peer's app `deviceId`, learned from its `Hello`. */
  onPeer?: (deviceId: string) => void
  /** Called after each merge that changed the store. */
  onMerge?: (summary: MergeSummary) => void
}

/**
 * Drives one side of the sync handshake against a `LearnLangDB`:
 *
 *  1. `start()` sends `Hello` — device id, per-device log cursors, held deck ids.
 *  2. On a peer's `Hello`, replies with the events it lacks, metadata for the
 *     decks it shares, and full `DeckContent` for any deck it doesn't hold.
 *  3. On `Events` / `Records`, {@link reconcile}s into the local store and
 *     refolds every card that gained events.
 *  4. On `DeckContent`, adds a new deck and refolds its cards (their events may
 *     have arrived first).
 *
 * Messages are processed strictly in arrival order. Because the review log is
 * append-only and merged by `id`, and deck rows reconcile last-write-wins, two
 * sessions that exchange in either order — once or repeatedly — converge to the
 * same `reviewLog` and `scheduler` state.
 */
export class SyncSession {
  private readonly db: LearnLangDB
  private readonly channel: Channel
  private readonly opts: SyncSessionOpts
  /** Serialises handler runs so concurrent deliveries can't race the store. */
  private chain: Promise<void> = Promise.resolve()
  /** Cards awaiting a refold — held until their `card` row exists locally. */
  private readonly pendingCards = new Set<string>()

  constructor(db: LearnLangDB, channel: Channel, opts: SyncSessionOpts = {}) {
    this.db = db
    this.channel = channel
    this.opts = opts
  }

  async start(): Promise<void> {
    this.channel.onMessage((message) => this.run(message))
    await this.sendHello()
  }

  /** Queue one delivery behind the ones already in flight, but let its result
   * (and any error) reach the caller so a test can await / assert it. */
  private run(message: unknown): Promise<void> {
    const done = this.chain.then(() => this.handle(message))
    this.chain = done.then(
      () => {},
      () => {},
    )
    return done
  }

  private async handle(message: unknown): Promise<void> {
    const parsed = syncMessage.parse(message)
    switch (parsed.type) {
      case 'hello':
        return this.onHello(parsed)
      case 'events':
      case 'records':
        return this.onData(parsed)
      case 'deckContent':
        return this.onDeckContent(parsed)
    }
  }

  private async sendHello(isEcho = false): Promise<void> {
    const [reviewLog, decks, meta] = await Promise.all([
      this.db.reviewLog.toArray(),
      this.db.deck.toArray(),
      this.db.meta.get('singleton'),
    ])
    const hello: Hello = {
      type: 'hello',
      deviceId: meta?.deviceId ?? 'unknown',
      cursors: cursorsOf(reviewLog),
      deckIds: decks.map((deck) => deck.id),
    }
    if (isEcho) hello.isEcho = true
    this.channel.send(hello)
  }

  private async onHello(hello: Hello): Promise<void> {
    this.opts.onPeer?.(hello.deviceId)
    if (!hello.isEcho) await this.sendHello(true)
    const [reviewLog, decks] = await Promise.all([
      this.db.reviewLog.toArray(),
      this.db.deck.toArray(),
    ])

    const missing = reviewLog.filter(
      (row) => row.seq > (hello.cursors[row.deviceId] ?? 0),
    )
    if (missing.length > 0) this.channel.send({ type: 'events', rows: missing })

    const shared: Deck[] = []
    for (const deck of decks) {
      if (hello.deckIds.includes(deck.id)) {
        shared.push(deck)
        continue
      }
      const [notes, cards] = await Promise.all([
        this.db.note.where('deckId').equals(deck.id).toArray(),
        this.db.card.where('deckId').equals(deck.id).toArray(),
      ])
      this.channel.send({ type: 'deckContent', deck, notes, cards })
    }
    if (shared.length > 0) this.channel.send({ type: 'records', decks: shared })
  }

  private async onData(message: Events | Records): Promise<void> {
    const [reviewLog, decks] = await Promise.all([
      this.db.reviewLog.toArray(),
      this.db.deck.toArray(),
    ])
    const result = reconcile({ reviewLog, decks }, [message])
    if (result.addedEvents.length === 0 && result.changedDecks.length === 0) {
      return
    }

    await this.db.transaction(
      'rw',
      [this.db.reviewLog, this.db.deck],
      async () => {
        if (result.addedEvents.length > 0) {
          await this.db.reviewLog.bulkAdd(result.addedEvents)
        }
        if (result.changedDecks.length > 0) {
          await this.db.deck.bulkPut(result.changedDecks)
        }
      },
    )

    for (const cardId of result.affectedCardIds) this.pendingCards.add(cardId)
    await this.flushRebuilds()
    this.opts.onMerge?.({
      events: result.addedEvents.length,
      decks: result.changedDecks.length,
    })
  }

  private async onDeckContent(message: DeckContent): Promise<void> {
    const held = await this.db.deck.get(message.deck.id)
    if (!held) {
      // A deck is always imported with all of its notes and cards, so holding
      // the deck row implies holding its content — only add when it's new.
      await this.db.transaction(
        'rw',
        [this.db.deck, this.db.note, this.db.card],
        async () => {
          await this.db.deck.add(message.deck)
          await this.db.note.bulkAdd(message.notes)
          await this.db.card.bulkAdd(message.cards)
        },
      )
      this.opts.onMerge?.({ events: 0, decks: 1 })
    }
    for (const card of message.cards) this.pendingCards.add(card.id)
    await this.flushRebuilds()
  }

  /** Refold every pending card whose `card` row is present; leave the rest for
   * the `DeckContent` message that will bring them. */
  private async flushRebuilds(): Promise<void> {
    for (const cardId of [...this.pendingCards]) {
      if (!(await this.db.card.get(cardId))) continue
      await rebuildCard(cardId, this.db)
      this.pendingCards.delete(cardId)
    }
  }
}
