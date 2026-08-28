import { describe, expect, it } from 'vitest'
import {
  decodePairing,
  deriveRoomId,
  encodePairing,
  newSecret,
  type PairingPayload,
} from './pairing'

const payload: PairingPayload = { v: 1, secret: 'sekret', deviceId: 'dev-a' }

describe('pairing payload', () => {
  it('round-trips through encode/decode', () => {
    expect(decodePairing(encodePairing(payload))).toEqual(payload)
  })

  it('rejects a non-JSON string', () => {
    expect(() => decodePairing('not json')).toThrow()
  })

  it('rejects JSON that is missing fields', () => {
    expect(() => decodePairing(JSON.stringify({ v: 1, secret: 'x' }))).toThrow()
    expect(() => decodePairing(JSON.stringify({ ...payload, v: 2 }))).toThrow()
  })

  it('newSecret returns a fresh non-empty token each call', () => {
    expect(newSecret()).not.toBe(newSecret())
    expect(newSecret().length).toBeGreaterThan(10)
  })
})

describe('deriveRoomId', () => {
  it('is deterministic for a secret', async () => {
    expect(await deriveRoomId('abc')).toBe(await deriveRoomId('abc'))
  })

  it('differs for different secrets and hides the secret', async () => {
    const room = await deriveRoomId('abc')
    expect(room).not.toBe(await deriveRoomId('abd'))
    expect(room).not.toContain('abc')
    expect(room).toMatch(/^[0-9a-f]{64}$/)
  })
})
