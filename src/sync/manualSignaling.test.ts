import { describe, expect, it } from 'vitest'
import { decodeSignal, encodeSignal, ManualSyncPeer } from './manualSignaling'

const sdp = (kind: string): string =>
  `v=0\r\no=- 0 0 IN IP4 0.0.0.0\r\ns=-\r\nt=0 0\r\na=${kind}\r\n` +
  'a=candidate:1 1 udp 2113937151 192.168.1.20 54321 typ host generation 0\r\n'.repeat(
    6,
  )

describe('encodeSignal / decodeSignal', () => {
  it('round-trips a session description', () => {
    const desc = { type: 'offer' as const, sdp: sdp('offer') }
    expect(decodeSignal(encodeSignal(desc))).toEqual(desc)
  })

  it('compresses well below the raw JSON size', () => {
    const desc = { type: 'answer' as const, sdp: sdp('answer') }
    const raw = JSON.stringify({ v: 1, t: desc.type, s: desc.sdp }).length
    expect(encodeSignal(desc).length).toBeLessThan(raw / 2)
  })

  it('rejects a garbage blob', () => {
    expect(() => decodeSignal('not-a-real-code')).toThrow(/not a valid/)
    expect(() => decodeSignal('////')).toThrow(/not a valid/)
  })

  it('rejects a blob of the wrong kind', () => {
    const offer = encodeSignal({ type: 'offer', sdp: sdp('offer') })
    expect(() => decodeSignal(offer, 'answer')).toThrow(/expected an answer/)
  })
})

// ---- a minimal fake RTCPeerConnection pair (jsdom has no WebRTC) ----

type Listener = (e: unknown) => void

class FakeChannel {
  readyState = 'connecting'
  peer: FakeChannel | null = null
  private listeners = new Map<string, Listener[]>()

  addEventListener(type: string, fn: Listener): void {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }
  emit(type: string, e: unknown): void {
    for (const fn of this.listeners.get(type) ?? []) fn(e)
  }
  open(): void {
    this.readyState = 'open'
    this.emit('open', undefined)
  }
  send(data: string): void {
    queueMicrotask(() => this.peer?.emit('message', { data }))
  }
  close(): void {
    this.readyState = 'closed'
  }
}

class FakeConnection {
  iceGatheringState = 'complete'
  connectionState = 'new'
  localDescription: RTCSessionDescriptionInit | null = null
  remoteDescription: RTCSessionDescriptionInit | null = null
  channel: FakeChannel | null = null
  private listeners = new Map<string, Listener[]>()

  addEventListener(type: string, fn: Listener): void {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }
  removeEventListener(type: string, fn: Listener): void {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((f) => f !== fn),
    )
  }
  emit(type: string, e: unknown): void {
    for (const fn of this.listeners.get(type) ?? []) fn(e)
  }
  createDataChannel(): FakeChannel {
    this.channel = new FakeChannel()
    return this.channel
  }
  createOffer(): Promise<RTCSessionDescriptionInit> {
    return Promise.resolve({ type: 'offer', sdp: sdp('offer') })
  }
  createAnswer(): Promise<RTCSessionDescriptionInit> {
    return Promise.resolve({ type: 'answer', sdp: sdp('answer') })
  }
  setLocalDescription(d: RTCSessionDescriptionInit): Promise<void> {
    this.localDescription = d
    return Promise.resolve()
  }
  setRemoteDescription(d: RTCSessionDescriptionInit): Promise<void> {
    this.remoteDescription = d
    return Promise.resolve()
  }
  close(): void {
    this.connectionState = 'closed'
    this.channel?.close()
  }
}

describe('ManualSyncPeer', () => {
  it('completes a QR/paste handshake and carries messages both ways', async () => {
    const conns: FakeConnection[] = []
    const createConnection = ((): RTCPeerConnection => {
      const c = new FakeConnection()
      conns.push(c)
      return c as unknown as RTCPeerConnection
    }) as unknown as (config: RTCConfiguration) => RTCPeerConnection

    const { peer: host, blob: offer } = await ManualSyncPeer.offer({
      createConnection,
    })
    const { peer: guest, blob: answer } = await ManualSyncPeer.answer(offer, {
      createConnection,
    })
    await host.accept(answer)

    // Simulate a successful ICE connection: link the data channels and open them.
    const [hostConn, guestConn] = conns
    const hostChannel = hostConn.channel!
    const guestChannel = new FakeChannel()
    hostChannel.peer = guestChannel
    guestChannel.peer = hostChannel
    guestConn.emit('datachannel', { channel: guestChannel })
    hostChannel.open()
    guestChannel.open()

    const a = await host.connected()
    const b = await guest.connected()

    const seenByB: unknown[] = []
    const seenByA: unknown[] = []
    b.onMessage((m) => void seenByB.push(m))
    a.onMessage((m) => void seenByA.push(m))

    a.send({ type: 'hello', deviceId: 'H', cursors: {}, deckIds: [] })
    b.send({ type: 'hello', deviceId: 'G', cursors: {}, deckIds: [] })
    await new Promise((r) => setTimeout(r))

    expect(seenByB).toEqual([
      { type: 'hello', deviceId: 'H', cursors: {}, deckIds: [] },
    ])
    expect(seenByA).toEqual([
      { type: 'hello', deviceId: 'G', cursors: {}, deckIds: [] },
    ])
  })

  it('rejects connected() when a bad offer is passed to answer()', async () => {
    const createConnection = ((): RTCPeerConnection =>
      new FakeConnection() as unknown as RTCPeerConnection) as unknown as (
      config: RTCConfiguration,
    ) => RTCPeerConnection
    await expect(
      ManualSyncPeer.answer('garbage', { createConnection }),
    ).rejects.toThrow(/not a valid/)
  })
})
