import { useCallback, useEffect, useRef, useState } from 'react'
import * as QRCode from 'qrcode'
import { ManualSyncPeer } from './manualSignaling'
import { QrScanner } from './QrScanner'
import { useSync } from './useSync'

/**
 * `/sync` → "Offline pairing" — the Part C3 fallback. Two devices exchange their
 * WebRTC offer/answer by QR or pasted text, with no signalling server. For when
 * `trystero`'s public relays are blocked, or for a fully third-party-free sync
 * between two devices on the same Wi-Fi.
 */

type Phase =
  | { k: 'idle' }
  | { k: 'busy' }
  | { k: 'host-show'; offer: string; qr: string }
  | { k: 'host-connecting' }
  | { k: 'guest-input' }
  | { k: 'guest-show'; answer: string; qr: string }
  | { k: 'connected' }
  | { k: 'error'; message: string }

async function toQr(text: string): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      width: 300,
      margin: 1,
      errorCorrectionLevel: 'L',
    })
  } catch {
    // Too much data for a QR — the copyable text box is the fallback.
    return ''
  }
}

const messageOf = (err: unknown): string =>
  err instanceof Error ? err.message : 'something went wrong'

export function OfflinePairing() {
  const { runManualSession } = useSync()
  const peerRef = useRef<ManualSyncPeer | null>(null)
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<Phase>({ k: 'idle' })

  const dropPeer = useCallback(() => {
    peerRef.current?.close()
    peerRef.current = null
  }, [])

  useEffect(() => dropPeer, [dropPeer])

  const reset = useCallback(() => {
    dropPeer()
    setPhase({ k: 'idle' })
  }, [dropPeer])

  /** Drive one side of the exchange: create a peer, show its code, wait for the
   * data channel, then sync. `make` returns the peer and the blob to display. */
  const run = useCallback(
    async (
      make: () => Promise<{ peer: ManualSyncPeer; blob: string }>,
      show: (blob: string, qr: string) => Phase,
    ) => {
      dropPeer()
      setPhase({ k: 'busy' })
      let peer: ManualSyncPeer | null = null
      try {
        const created = await make()
        peer = created.peer
        peerRef.current = peer
        setPhase(show(created.blob, await toQr(created.blob)))
        const channel = await peer.connected()
        if (peerRef.current !== peer) return
        await runManualSession(channel)
        setPhase({ k: 'connected' })
      } catch (err) {
        if (peer && peerRef.current !== peer) return // torn down deliberately
        setPhase({ k: 'error', message: messageOf(err) })
      }
    },
    [dropPeer, runManualSession],
  )

  const startHost = useCallback(
    () =>
      run(
        () => ManualSyncPeer.offer(),
        (offer, qr) => ({ k: 'host-show', offer, qr }),
      ),
    [run],
  )

  const joinFromOffer = useCallback(
    (raw: string) =>
      run(
        () => ManualSyncPeer.answer(raw.trim()),
        (answer, qr) => ({ k: 'guest-show', answer, qr }),
      ),
    [run],
  )

  const acceptAnswer = useCallback(async (raw: string) => {
    try {
      await peerRef.current?.accept(raw.trim())
      setPhase({ k: 'host-connecting' })
    } catch (err) {
      setPhase({ k: 'error', message: messageOf(err) })
    }
  }, [])

  if (!open) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-sm text-[var(--text-dim)] underline underline-offset-4 hover:text-[var(--text)]"
        >
          Offline pairing (no third-party servers)
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3 rounded-md border border-[var(--border)] p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">Offline pairing</h2>
        <button
          type="button"
          onClick={() => {
            reset()
            setOpen(false)
          }}
          className="text-xs text-[var(--text-dim)] hover:text-[var(--text)]"
        >
          Close
        </button>
      </div>
      <p className="text-sm text-[var(--text-dim)]">
        No signalling server: the two devices trade their connection details by
        QR or pasted text. A public STUN server may be contacted to discover this
        device&apos;s address — it never sees your data. Works between two devices
        on the same Wi-Fi.
      </p>

      {phase.k === 'idle' && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void startHost()}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)]"
          >
            Start on this device
          </button>
          <button
            type="button"
            onClick={() => setPhase({ k: 'guest-input' })}
            className="rounded-md border border-[var(--border)] px-4 py-2 text-sm"
          >
            Join from this device
          </button>
        </div>
      )}

      {phase.k === 'busy' && (
        <p className="text-sm text-[var(--text-dim)]">Preparing…</p>
      )}

      {phase.k === 'host-show' && (
        <div className="space-y-4">
          <CodeDisplay
            qr={phase.qr}
            blob={phase.offer}
            caption="1. Scan or paste this on your other device"
          />
          <div className="space-y-2">
            <p className="text-sm font-medium">
              2. Then scan or paste the code it shows back
            </p>
            <CodeInput
              label="Answer code"
              cta="Connect"
              onSubmit={acceptAnswer}
            />
          </div>
        </div>
      )}

      {phase.k === 'host-connecting' && (
        <p className="text-sm text-[var(--text-dim)]">
          Connecting to your other device…
        </p>
      )}

      {phase.k === 'guest-input' && (
        <div className="space-y-2">
          <p className="text-sm font-medium">
            Scan or paste the code from the other device
          </p>
          <CodeInput
            label="Pairing code"
            cta="Continue"
            onSubmit={joinFromOffer}
          />
        </div>
      )}

      {phase.k === 'guest-show' && (
        <div className="space-y-2">
          <CodeDisplay
            qr={phase.qr}
            blob={phase.answer}
            caption="Scan or paste this back on the other device"
          />
          <p className="text-sm text-[var(--text-dim)]">
            Connecting once it accepts this code…
          </p>
        </div>
      )}

      {phase.k === 'connected' && (
        <div className="space-y-3">
          <p className="text-sm">
            ✓ Synced with your other device. Check the activity below.
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
          >
            Done
          </button>
        </div>
      )}

      {phase.k === 'error' && (
        <div className="space-y-3">
          <p className="text-sm text-[var(--accent)]">
            Couldn&apos;t sync — {phase.message}. Start again with a fresh code.
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
          >
            Try again
          </button>
        </div>
      )}
    </div>
  )
}

function CodeDisplay({
  qr,
  blob,
  caption,
}: {
  qr: string
  blob: string
  caption: string
}) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{caption}</p>
      {qr ? (
        <img
          src={qr}
          alt="Pairing QR code"
          width={300}
          height={300}
          className="rounded-md border border-[var(--border)] bg-white p-2"
        />
      ) : (
        <p className="text-xs text-[var(--text-dim)]">
          This code is too detailed for a QR — copy the text instead.
        </p>
      )}
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md bg-[var(--bg-elev)] px-2 py-1 text-xs">
          {blob}
        </code>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(blob)
            setCopied(true)
          }}
          className="shrink-0 rounded-md border border-[var(--border)] px-2 py-1 text-xs"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  )
}

function CodeInput({
  label,
  cta,
  onSubmit,
}: {
  label: string
  cta: string
  onSubmit: (raw: string) => void
}) {
  const [text, setText] = useState('')
  const scan = useCallback((t: string) => onSubmit(t), [onSubmit])
  return (
    <div className="space-y-2">
      <QrScanner onScan={scan} />
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        aria-label={label}
        placeholder={label}
        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 font-mono text-xs"
      />
      <button
        type="button"
        onClick={() => onSubmit(text)}
        disabled={!text.trim()}
        className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)] disabled:opacity-50"
      >
        {cta}
      </button>
    </div>
  )
}
