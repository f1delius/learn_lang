import { describe, expect, it } from 'vitest'
import type { SyncMessage } from './messages'
import { createChannelPair } from './memoryChannel'

const hello = (deviceId: string): SyncMessage => ({
  type: 'hello',
  deviceId,
  cursors: {},
  deckIds: [],
})

describe('createChannelPair', () => {
  it("delivers each side's messages to the other", async () => {
    const pair = createChannelPair()
    const gotA: unknown[] = []
    const gotB: unknown[] = []
    pair.a.onMessage((m) => void gotA.push(m))
    pair.b.onMessage((m) => void gotB.push(m))

    pair.a.send(hello('A'))
    pair.b.send(hello('B'))
    await pair.settle()

    expect(gotB).toEqual([hello('A')])
    expect(gotA).toEqual([hello('B')])
    expect(pair.errors).toEqual([])
  })

  it('buffers messages sent before the peer registers a handler', async () => {
    const pair = createChannelPair()
    pair.a.send(hello('A'))

    const gotB: unknown[] = []
    pair.b.onMessage((m) => void gotB.push(m))
    await pair.settle()

    expect(gotB).toEqual([hello('A')])
  })

  it('collects handler errors instead of throwing', async () => {
    const pair = createChannelPair()
    pair.b.onMessage(() => {
      throw new Error('boom')
    })
    pair.a.send(hello('A'))
    await pair.settle()

    expect(pair.errors).toHaveLength(1)
    expect((pair.errors[0] as Error).message).toBe('boom')
  })
})
