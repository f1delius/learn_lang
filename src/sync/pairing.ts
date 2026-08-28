import { z } from 'zod'
import { nanoid } from 'nanoid'
import { sha256Hex } from '../anki/hash'

/**
 * Pairing tokens for the WebRTC transport (Part C2). The host generates a
 * {@link PairingPayload}, shows it as a QR (and copyable text); the guest scans
 * or pastes it. Both sides then join the same `trystero` room.
 */

/** Namespaces our swarm on the public relays so device discovery only ever
 * turns up other learn_lang installs. */
export const SYNC_APP_ID = 'learn_lang-sync-v1'

/** What a pairing QR encodes. `secret` is the shared pairing token: it never
 * reaches a relay (only {@link deriveRoomId}'s hash does) and it keys
 * `trystero`'s SDP encryption, so the handshake is unreadable to the relay. */
export const pairingPayloadSchema = z.object({
  v: z.literal(1),
  secret: z.string().min(1),
  deviceId: z.string().min(1),
})
export type PairingPayload = z.infer<typeof pairingPayloadSchema>

export function newSecret(): string {
  return nanoid(24)
}

export function encodePairing(payload: PairingPayload): string {
  return JSON.stringify(payload)
}

/** Parse an untrusted scanned/pasted string. Throws if it isn't a pairing code. */
export function decodePairing(raw: string): PairingPayload {
  return pairingPayloadSchema.parse(JSON.parse(raw))
}

/** The `trystero` room id — a hash of the secret, so the relay that helps peers
 * find each other never learns the secret itself. */
export function deriveRoomId(secret: string): Promise<string> {
  return sha256Hex(new TextEncoder().encode(`${SYNC_APP_ID}:${secret}`))
}
