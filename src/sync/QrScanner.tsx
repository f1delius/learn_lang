import { useEffect, useRef, useState } from 'react'
import { BrowserQRCodeReader } from '@zxing/browser'
import type { IScannerControls } from '@zxing/browser'

/** Live camera QR reader for the pairing flow. Calls `onScan` with the decoded
 * text of the first code it sees. `onScan` must be stable (the effect that owns
 * the camera depends on it). */
export function QrScanner({ onScan }: { onScan: (text: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const reader = new BrowserQRCodeReader()
    let controls: IScannerControls | null = null
    let stopped = false

    reader
      .decodeFromVideoDevice(undefined, videoRef.current ?? undefined, (result) => {
        if (result) onScan(result.getText())
      })
      .then((c) => {
        if (stopped) c.stop()
        else controls = c
      })
      .catch(() => setError(true))

    return () => {
      stopped = true
      controls?.stop()
    }
  }, [onScan])

  if (error) {
    return (
      <p className="text-sm text-[var(--text-dim)]">
        Couldn&apos;t open the camera. Paste the code below instead.
      </p>
    )
  }

  return (
    <video
      ref={videoRef}
      className="w-full max-w-xs rounded-md border border-[var(--border)]"
    />
  )
}
