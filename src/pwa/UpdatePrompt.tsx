import { useState } from 'react'
import { useAppUpdate } from './useAppUpdate'

// Small toast shown when a new build is installed and waiting for a reload.
// The same state drives the "Check for updates" controls in Settings.
export function UpdatePrompt() {
  const { updateReady, applyUpdate } = useAppUpdate()
  const [dismissed, setDismissed] = useState(false)

  if (!updateReady || dismissed) return null

  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elev)] px-4 py-3 text-sm shadow-lg"
    >
      <span>A new version is available.</span>
      <button
        type="button"
        onClick={applyUpdate}
        className="rounded-md bg-[var(--accent)] px-3 py-1 font-medium text-[var(--accent-contrast)]"
      >
        Reload
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="text-[var(--text-dim)] hover:text-[var(--text)]"
      >
        Dismiss
      </button>
    </div>
  )
}
