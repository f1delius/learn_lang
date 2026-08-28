import { describe, expect, it } from 'vitest'
import { syncMessage } from './messages'

const deckInput = {
  id: 'd1',
  name: 'Deck',
  sourceHash: 'h',
  noteTypeName: 'Basic',
  fieldNames: ['Front', 'Back'],
  mapping: null,
  newPerDay: 20,
  createdAt: 0,
  updatedAt: 0,
  deviceId: 'A',
}

describe('syncMessage', () => {
  it('accepts a well-formed hello', () => {
    const msg = { type: 'hello', deviceId: 'A', cursors: { A: 3 }, deckIds: ['d1'] }
    expect(syncMessage.parse(msg)).toEqual(msg)
  })

  it('rejects an unknown message type', () => {
    expect(() => syncMessage.parse({ type: 'bogus' })).toThrow()
  })

  it('rejects an events message carrying a malformed row', () => {
    expect(() =>
      syncMessage.parse({ type: 'events', rows: [{ id: 'e1' }] }),
    ).toThrow()
  })

  it('parses a records message and fills deck.answerMode from the default', () => {
    const parsed = syncMessage.parse({ type: 'records', decks: [deckInput] })
    expect(parsed.type).toBe('records')
    if (parsed.type === 'records') {
      expect(parsed.decks[0].answerMode).toBe('type')
    }
  })
})
