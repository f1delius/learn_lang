import { useRegisterSW } from 'virtual:pwa-register/react'

// Shows a small toast when a new build has been picked up by the service worker.
// `registerType: 'autoUpdate'` fetches the update; the reload swaps in new assets.
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null

  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elev)] px-4 py-3 text-sm shadow-lg"
    >
      <span>A new version is available.</span>
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="rounded-md bg-[var(--accent)] px-3 py-1 font-medium text-[var(--accent-contrast)]"
      >
        Reload
      </button>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="text-[var(--text-dim)] hover:text-[var(--text)]"
      >
        Dismiss
      </button>
    </div>
  )
}
