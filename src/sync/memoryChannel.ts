import type { Channel } from './session'

type Handler = (message: unknown) => void | Promise<void>

interface ChannelPair {
  a: Channel
  b: Channel
  /** Resolves once both sides have finished processing every in-flight message. */
  settle: () => Promise<void>
  /** Errors thrown by either side's message handler, in completion order. */
  errors: unknown[]
}

/**
 * A connected pair of in-process {@link Channel}s for exercising sync without a
 * real transport. A message sent on one side is delivered to the other on a
 * microtask; messages sent before the peer registers a handler are buffered and
 * flushed on registration.
 */
export function createChannelPair(): ChannelPair {
  const inflight = new Set<Promise<unknown>>()
  const errors: unknown[] = []
  const ends: Record<'a' | 'b', { handler: Handler | null; inbox: unknown[] }> = {
    a: { handler: null, inbox: [] },
    b: { handler: null, inbox: [] },
  }

  function dispatch(side: 'a' | 'b', message: unknown): void {
    const { handler } = ends[side]
    if (!handler) {
      ends[side].inbox.push(message)
      return
    }
    const done = Promise.resolve()
      .then(() => handler(message))
      .catch((error: unknown) => {
        errors.push(error)
      })
      .finally(() => {
        inflight.delete(done)
      })
    inflight.add(done)
  }

  function endpoint(self: 'a' | 'b', peer: 'a' | 'b'): Channel {
    return {
      send: (message) => dispatch(peer, message),
      onMessage: (handler) => {
        ends[self].handler = handler
        for (const message of ends[self].inbox.splice(0)) dispatch(self, message)
      },
    }
  }

  async function settle(): Promise<void> {
    while (inflight.size > 0) await Promise.allSettled([...inflight])
  }

  return { a: endpoint('a', 'b'), b: endpoint('b', 'a'), errors, settle }
}
