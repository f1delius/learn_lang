import type { SyncMessage } from './messages'
import { deriveRoomId, SYNC_APP_ID } from './pairing'
import type { Channel } from './session'

/**
 * The `trystero` WebRTC transport for Part C2. Wraps one room into a
 * per-peer {@link Channel} that a {@link SyncSession} runs over unchanged.
 *
 * `trystero` derives its SDP-encryption key from `password` (our pairing
 * secret), and the relay only ever sees {@link deriveRoomId}'s hash — so
 * nothing readable and no review data crosses public infrastructure.
 */

type Handler = (message: unknown) => void | Promise<void>

export interface SyncRoom {
  leave: () => Promise<void>
}

export interface JoinSyncRoomHooks {
  /** A peer's data channel is open — start a session over `channel`. */
  onPeer: (peerId: string, channel: Channel) => void
  onPeerLeave?: (peerId: string) => void
}

export type JoinSyncRoom = (
  secret: string,
  hooks: JoinSyncRoomHooks,
) => Promise<SyncRoom>

export const joinSyncRoom: JoinSyncRoom = async (secret, hooks) => {
  // Dynamically imported so merely importing the sync manager (for the hook or
  // the nav-mounted auto-connect) never pulls the WebRTC stack into the bundle
  // or a jsdom test.
  const { joinRoom } = await import('trystero/nostr')
  const roomId = await deriveRoomId(secret)
  const room = joinRoom({ appId: SYNC_APP_ID, password: secret }, roomId)

  type Send = (data: SyncMessage, target?: string) => Promise<unknown>
  type Receive = (cb: (data: SyncMessage, peerId: string) => void) => void
  const [sendAction, onAction] = room.makeAction('sync') as unknown as [
    Send,
    Receive,
  ]

  const handlers = new Map<string, Handler>()
  // Messages that arrive before their peer's session has registered a handler.
  const inbox = new Map<string, unknown[]>()

  onAction((data, peerId) => {
    const handler = handlers.get(peerId)
    if (handler) {
      void handler(data)
      return
    }
    const queue = inbox.get(peerId) ?? []
    queue.push(data)
    inbox.set(peerId, queue)
  })

  room.onPeerJoin((peerId) => {
    const channel: Channel = {
      send: (message) => void sendAction(message, peerId),
      onMessage: (handler) => {
        handlers.set(peerId, handler)
        const queued = inbox.get(peerId)
        if (queued) {
          inbox.delete(peerId)
          for (const message of queued) void handler(message)
        }
      },
    }
    hooks.onPeer(peerId, channel)
  })

  room.onPeerLeave((peerId) => {
    handlers.delete(peerId)
    inbox.delete(peerId)
    hooks.onPeerLeave?.(peerId)
  })

  return { leave: () => room.leave() }
}
