import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { UseSync } from '../sync/useSync'
import { Sync } from './Sync'

vi.mock('qrcode', () => ({
  toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,QQ=='),
}))
vi.mock('../sync/QrScanner', () => ({ QrScanner: () => <div data-testid="scanner" /> }))

const offer = vi.fn().mockResolvedValue({
  peer: { connected: () => new Promise<never>(() => {}), close: vi.fn() },
  blob: 'OFFER_BLOB',
})
vi.mock('../sync/manualSignaling', () => ({
  ManualSyncPeer: {
    offer: () => offer(),
    answer: vi.fn(),
  },
}))

const hook = vi.fn<() => UseSync>()
vi.mock('../sync/useSync', () => ({ useSync: () => hook() }))

const PAYLOAD = '{"v":1,"secret":"s3cr3t","deviceId":"dev-a"}'

function base(over: Partial<UseSync> = {}): UseSync {
  return {
    status: 'off',
    paired: false,
    peerCount: 0,
    lastSyncedAt: null,
    log: [],
    pairAsHost: vi.fn().mockResolvedValue(PAYLOAD),
    pairAsGuest: vi.fn().mockResolvedValue(undefined),
    syncNow: vi.fn().mockResolvedValue(undefined),
    unpair: vi.fn().mockResolvedValue(undefined),
    runManualSession: vi.fn().mockResolvedValue(undefined),
    ...over,
  }
}

beforeEach(() => hook.mockReset())

describe('Sync page', () => {
  it('always explains that data goes peer-to-peer', () => {
    hook.mockReturnValue(base())
    render(<Sync />)
    expect(screen.getByText(/directly/)).toBeInTheDocument()
    expect(screen.getByText(/connection handshake/)).toBeInTheDocument()
  })

  it('shows a QR code and the raw payload when hosting', async () => {
    const state = base()
    hook.mockReturnValue(state)
    const user = userEvent.setup()
    render(<Sync />)

    await user.click(screen.getByRole('button', { name: 'Show a pairing code' }))

    expect(state.pairAsHost).toHaveBeenCalled()
    expect(await screen.findByRole('img', { name: /pairing qr/i })).toHaveAttribute(
      'src',
      'data:image/png;base64,QQ==',
    )
    expect(screen.getByText(PAYLOAD)).toBeInTheDocument()
  })

  it('passes a pasted code to pairAsGuest', async () => {
    const state = base()
    hook.mockReturnValue(state)
    const user = userEvent.setup()
    render(<Sync />)

    await user.click(screen.getByRole('button', { name: 'Scan or paste a code' }))
    await user.click(screen.getByLabelText('Pairing code'))
    await user.paste(PAYLOAD)
    await user.click(screen.getByRole('button', { name: 'Connect' }))

    expect(state.pairAsGuest).toHaveBeenCalledWith(PAYLOAD)
  })

  it('surfaces a bad-code error from pairAsGuest', async () => {
    const state = base({ pairAsGuest: vi.fn().mockRejectedValue(new Error('bad')) })
    hook.mockReturnValue(state)
    const user = userEvent.setup()
    render(<Sync />)

    await user.click(screen.getByRole('button', { name: 'Scan or paste a code' }))
    await user.click(screen.getByLabelText('Pairing code'))
    await user.paste('garbage')
    await user.click(screen.getByRole('button', { name: 'Connect' }))

    expect(await screen.findByText(/doesn.t look like a pairing code/i)).toBeInTheDocument()
  })

  it('shows status, last-synced, activity and a working Sync now when paired', async () => {
    const state = base({
      paired: true,
      status: 'online',
      peerCount: 1,
      lastSyncedAt: 1_700_000_000_000,
      log: [{ ts: 1_700_000_000_000, text: 'Received 2 reviews' }],
    })
    hook.mockReturnValue(state)
    const user = userEvent.setup()
    render(<Sync />)

    expect(screen.getByText(/1 device online/)).toBeInTheDocument()
    expect(screen.getByText(/Received 2 reviews/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sync now' }))
    expect(state.syncNow).toHaveBeenCalled()
  })

  it('offers a serverless offline pairing path that shows an offer code', async () => {
    hook.mockReturnValue(base())
    const user = userEvent.setup()
    render(<Sync />)

    await user.click(
      screen.getByRole('button', { name: /offline pairing/i }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Start on this device' }),
    )

    expect(offer).toHaveBeenCalled()
    expect(await screen.findByText('OFFER_BLOB')).toBeInTheDocument()
    expect(
      screen.getByText(/no signalling server/i),
    ).toBeInTheDocument()
  })

  it('confirms before unpairing', async () => {
    const state = base({ paired: true, status: 'online', peerCount: 1 })
    hook.mockReturnValue(state)
    const user = userEvent.setup()
    render(<Sync />)

    await user.click(screen.getByRole('button', { name: 'Unpair' }))
    expect(state.unpair).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm unpair' }))
    await waitFor(() => expect(state.unpair).toHaveBeenCalled())
  })
})
