import { useCallback, useEffect, useState } from 'react'
import * as QRCode from 'qrcode'
import { OfflinePairing } from '../sync/OfflinePairing'
import { QrScanner } from '../sync/QrScanner'
import { useSync, type UseSync } from '../sync/useSync'

/**
 * `/sync` — pair this device with another over an encrypted peer-to-peer
 * connection, then keep their decks and review history in step.
 */
export function Sync() {
  const sync = useSync()

  return (
    <section className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">Sync</h1>

      <p className="text-sm text-[var(--text-dim)]">
        Your decks and review history are sent <strong>directly</strong> between
        your paired devices over an encrypted WebRTC connection. Only the
        connection handshake passes through public relay servers, and it&apos;s
        encrypted with your pairing code — no review data and nothing readable
        ever leaves your devices.
      </p>

      {sync.paired ? <Connected sync={sync} /> : <Pairing sync={sync} />}

      <OfflinePairing />

      <ActivityLog log={sync.log} />
    </section>
  )
}

function Pairing({ sync }: { sync: UseSync }) {
  const { pairAsHost, pairAsGuest, unpair } = sync
  const [mode, setMode] = useState<'idle' | 'host' | 'guest'>('idle')
  const [payload, setPayload] = useState('')
  const [qr, setQr] = useState('')
  const [pasted, setPasted] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (mode !== 'host') return
    let alive = true
    void pairAsHost().then(async (p) => {
      if (!alive) return
      setPayload(p)
      setQr(await QRCode.toDataURL(p, { width: 240, margin: 1 }))
    })
    return () => {
      alive = false
    }
  }, [mode, pairAsHost])

  const submitGuest = useCallback(
    async (raw: string) => {
      setError('')
      try {
        await pairAsGuest(raw.trim())
      } catch {
        setError('That doesn’t look like a pairing code.')
      }
    },
    [pairAsGuest],
  )
  const onScan = useCallback(
    (text: string) => void submitGuest(text),
    [submitGuest],
  )

  const cancel = () => {
    void unpair()
    setMode('idle')
    setPayload('')
    setQr('')
  }

  if (mode === 'idle') {
    return (
      <div className="space-y-3">
        <h2 className="font-medium">Pair a device</h2>
        <p className="text-sm text-[var(--text-dim)]">
          On one device show the code; on the other, scan or paste it.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setMode('host')}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)]"
          >
            Show a pairing code
          </button>
          <button
            type="button"
            onClick={() => setMode('guest')}
            className="rounded-md border border-[var(--border)] px-4 py-2 text-sm"
          >
            Scan or paste a code
          </button>
        </div>
      </div>
    )
  }

  if (mode === 'host') {
    return (
      <div className="space-y-3">
        <h2 className="font-medium">Scan this on your other device</h2>
        {qr ? (
          <img
            src={qr}
            alt="Pairing QR code"
            className="rounded-md border border-[var(--border)] bg-white p-2"
            width={240}
            height={240}
          />
        ) : (
          <p className="text-sm text-[var(--text-dim)]">Generating…</p>
        )}
        {payload && (
          <div className="space-y-1">
            <p className="text-xs text-[var(--text-dim)]">
              …or paste this code on the other device:
            </p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md bg-[var(--bg-elev)] px-2 py-1 text-xs">
                {payload}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(payload)
                  setCopied(true)
                }}
                className="shrink-0 rounded-md border border-[var(--border)] px-2 py-1 text-xs"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}
        <p className="text-sm text-[var(--text-dim)]">
          Waiting for the other device to connect…
        </p>
        <button
          type="button"
          onClick={cancel}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
        >
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <h2 className="font-medium">Scan or paste the code</h2>
      <QrScanner onScan={onScan} />
      <textarea
        value={pasted}
        onChange={(e) => setPasted(e.target.value)}
        rows={3}
        aria-label="Pairing code"
        placeholder="Paste the pairing code here"
        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 font-mono text-xs"
      />
      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => void submitGuest(pasted)}
          disabled={!pasted.trim()}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)] disabled:opacity-50"
        >
          Connect
        </button>
        <button
          type="button"
          onClick={() => setMode('idle')}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
        >
          Back
        </button>
      </div>
    </div>
  )
}

function Connected({ sync }: { sync: UseSync }) {
  const [confirmUnpair, setConfirmUnpair] = useState(false)

  return (
    <div className="space-y-3">
      <h2 className="font-medium">Paired</h2>
      <p className="text-sm">
        {sync.status === 'online'
          ? `Connected — ${sync.peerCount} device${sync.peerCount === 1 ? '' : 's'} online`
          : 'Offline — will sync when the other device opens the app'}
      </p>
      <p className="text-xs text-[var(--text-dim)]">
        Last synced:{' '}
        {sync.lastSyncedAt
          ? new Date(sync.lastSyncedAt).toLocaleString()
          : 'never'}
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void sync.syncNow()}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)]"
        >
          Sync now
        </button>
        {confirmUnpair ? (
          <button
            type="button"
            onClick={() => void sync.unpair()}
            className="rounded-md border border-[var(--accent)] px-3 py-1.5 text-sm text-[var(--accent)]"
          >
            Confirm unpair
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmUnpair(true)}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
          >
            Unpair
          </button>
        )}
      </div>
    </div>
  )
}

function ActivityLog({ log }: { log: UseSync['log'] }) {
  if (log.length === 0) return null
  return (
    <div>
      <h2 className="font-medium">Activity</h2>
      <ul className="mt-2 space-y-1 text-sm text-[var(--text-dim)]">
        {[...log]
          .reverse()
          .slice(0, 10)
          .map((entry, i) => (
            <li key={`${entry.ts}-${i}`} className="flex gap-3">
              <span className="tabular-nums">
                {new Date(entry.ts).toLocaleTimeString()}
              </span>
              <span>{entry.text}</span>
            </li>
          ))}
      </ul>
    </div>
  )
}
