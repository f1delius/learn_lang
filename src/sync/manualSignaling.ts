import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'
import { z } from 'zod'
import type { Channel } from './session'

/**
 * Serverless WebRTC signalling for Part C3 — the offline fallback for when
 * `trystero`'s public infrastructure is blocked or unwanted.
 *
 * One device calls {@link ManualSyncPeer.offer} and shows the returned blob (as
 * a QR and as copyable text); the other calls {@link ManualSyncPeer.answer} with
 * it and shows *its* blob back; the first device passes that to {@link accept}.
 * Both sides then `await` {@link connected} for the {@link Channel} a
 * `SyncSession` runs over, unchanged.
 *
 * Non-trickle: each side waits for ICE gathering to finish and bundles every
 * candidate into the one blob, so a single exchange each way is enough. A public
 * STUN server is contacted only to discover this device's own address — there is
 * no signalling server, and no review data ever leaves the two devices.
 */

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
]
const DEFAULT_GATHER_TIMEOUT_MS = 3000

export type RtcConnectionFactory = (
  config: RTCConfiguration,
) => RTCPeerConnection

export interface ManualPeerOptions {
  /** Override the STUN server(s). Pass `[]` for host-candidates only (same LAN). */
  iceServers?: RTCIceServer[]
  /** How long to wait for ICE gathering before bundling the candidates we have. */
  gatherTimeoutMs?: number
  /** Test seam — defaults to `new RTCPeerConnection(config)`. */
  createConnection?: RtcConnectionFactory
}

const signalSchema = z.object({
  v: z.literal(1),
  t: z.enum(['offer', 'answer']),
  s: z.string().min(1),
})

/** Compress a session description into a short ASCII blob for a QR / text box. */
export function encodeSignal(desc: RTCSessionDescriptionInit): string {
  if (!desc.sdp) throw new Error('session description has no SDP')
  const json = JSON.stringify({ v: 1, t: desc.type, s: desc.sdp })
  return bytesToBase64(deflateSync(strToU8(json)))
}

/** Parse an untrusted scanned/pasted blob back into a session description. */
export function decodeSignal(
  blob: string,
  expect?: 'offer' | 'answer',
): RTCSessionDescriptionInit {
  let parsed: z.infer<typeof signalSchema>
  try {
    parsed = signalSchema.parse(
      JSON.parse(strFromU8(inflateSync(base64ToBytes(blob.trim())))),
    )
  } catch {
    throw new Error('that is not a valid pairing code')
  }
  if (expect && parsed.t !== expect) {
    throw new Error(`expected an ${expect} code, got an ${parsed.t} code`)
  }
  return { type: parsed.t, sdp: parsed.s }
}

export class ManualSyncPeer {
  private readonly pc: RTCPeerConnection
  private readonly ready: Promise<Channel>
  private settle!: (channel: Channel) => void
  private reject!: (err: unknown) => void
  private done = false

  private constructor(pc: RTCPeerConnection) {
    this.pc = pc
    this.ready = new Promise<Channel>((resolve, reject) => {
      this.settle = resolve
      this.reject = reject
    })
    // Keep an unobserved rejection quiet if the UI closes before it awaits.
    this.ready.catch(() => {})
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed') {
        this.abort(new Error('the connection could not be established'))
      }
    })
  }

  /** Host side: build an offer to show. Finish with {@link accept}. */
  static async offer(
    opts: ManualPeerOptions = {},
  ): Promise<{ peer: ManualSyncPeer; blob: string }> {
    const pc = makeConnection(opts)
    const peer = new ManualSyncPeer(pc)
    peer.bindChannel(pc.createDataChannel('sync'))
    await pc.setLocalDescription(await pc.createOffer())
    await waitForIceGathering(
      pc,
      opts.gatherTimeoutMs ?? DEFAULT_GATHER_TIMEOUT_MS,
    )
    return { peer, blob: encodeSignal(localDescription(pc)) }
  }

  /** Guest side: consume the host's offer blob, produce an answer to show back. */
  static async answer(
    offerBlob: string,
    opts: ManualPeerOptions = {},
  ): Promise<{ peer: ManualSyncPeer; blob: string }> {
    const pc = makeConnection(opts)
    const peer = new ManualSyncPeer(pc)
    pc.addEventListener('datachannel', (e) => peer.bindChannel(e.channel))
    await pc.setRemoteDescription(decodeSignal(offerBlob, 'offer'))
    await pc.setLocalDescription(await pc.createAnswer())
    await waitForIceGathering(
      pc,
      opts.gatherTimeoutMs ?? DEFAULT_GATHER_TIMEOUT_MS,
    )
    return { peer, blob: encodeSignal(localDescription(pc)) }
  }

  /** Host side: complete the handshake with the guest's answer blob. */
  async accept(answerBlob: string): Promise<void> {
    await this.pc.setRemoteDescription(decodeSignal(answerBlob, 'answer'))
  }

  /** The sync {@link Channel}, once the data channel is open. */
  connected(): Promise<Channel> {
    return this.ready
  }

  /** Tear down — rejects a still-pending {@link connected}. */
  close(): void {
    this.abort(new Error('closed'))
    this.pc.close()
  }

  private bindChannel(dc: RTCDataChannel): void {
    dc.addEventListener('open', () => {
      if (this.done) return
      this.done = true
      this.settle(wrapDataChannel(dc))
    })
    dc.addEventListener('error', () =>
      this.abort(new Error('the data channel failed')),
    )
  }

  private abort(err: unknown): void {
    if (this.done) return
    this.done = true
    this.reject(err)
  }
}

function makeConnection(opts: ManualPeerOptions): RTCPeerConnection {
  const config: RTCConfiguration = {
    iceServers: opts.iceServers ?? DEFAULT_ICE_SERVERS,
  }
  const create =
    opts.createConnection ?? ((c: RTCConfiguration) => new RTCPeerConnection(c))
  return create(config)
}

function localDescription(pc: RTCPeerConnection): RTCSessionDescriptionInit {
  const desc = pc.localDescription
  if (!desc) throw new Error('no local description after ICE gathering')
  return { type: desc.type, sdp: desc.sdp }
}

/** Resolve once ICE gathering completes, or after `timeoutMs` with whatever
 * candidates were gathered (some networks never emit `complete`). */
function waitForIceGathering(
  pc: RTCPeerConnection,
  timeoutMs: number,
): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise<void>((resolve) => {
    const finish = (): void => {
      clearTimeout(timer)
      pc.removeEventListener('icegatheringstatechange', onChange)
      resolve()
    }
    const onChange = (): void => {
      if (pc.iceGatheringState === 'complete') finish()
    }
    const timer = setTimeout(finish, timeoutMs)
    pc.addEventListener('icegatheringstatechange', onChange)
  })
}

/** Wrap a data channel as a sync {@link Channel}, buffering any messages that
 * arrive before the `SyncSession` registers its handler. */
function wrapDataChannel(dc: RTCDataChannel): Channel {
  const inbox: unknown[] = []
  let handler: ((message: unknown) => void | Promise<void>) | null = null
  dc.addEventListener('message', (e: MessageEvent<string>) => {
    const message: unknown = JSON.parse(e.data)
    if (handler) void handler(message)
    else inbox.push(message)
  })
  return {
    send: (message) => dc.send(JSON.stringify(message)),
    onMessage: (h) => {
      handler = h
      for (const message of inbox.splice(0)) void h(message)
    },
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
