import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './ui/Layout'
import { Home } from './routes/Home'
import { Import } from './routes/Import'
import { Study } from './routes/Study'
import { Settings } from './routes/Settings'
import { StatsPage } from './stats/StatsPage'
import { UpdatePrompt } from './pwa/UpdatePrompt'

// Pairing pulls in the WebRTC, QR-encode and camera-decode libs — keep them out
// of the initial load.
const Sync = lazy(() =>
  import('./routes/Sync').then((m) => ({ default: m.Sync })),
)

export default function App() {
  return (
    <HashRouter>
      <UpdatePrompt />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="import" element={<Import />} />
          <Route path="study/:deckId" element={<Study />} />
          <Route path="stats" element={<StatsPage />} />
          <Route
            path="sync"
            element={
              <Suspense fallback={<p className="text-[var(--text-dim)]">Loading…</p>}>
                <Sync />
              </Suspense>
            }
          />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
