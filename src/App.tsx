import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Layout } from './ui/Layout'
import { Home } from './routes/Home'
import { Import } from './routes/Import'
import { Study } from './routes/Study'
import { Settings } from './routes/Settings'
import { StatsPage } from './stats/StatsPage'
import { AppUpdateProvider } from './pwa/AppUpdateProvider'
import { UpdatePrompt } from './pwa/UpdatePrompt'

// Pairing pulls in the WebRTC, QR-encode and camera-decode libs — keep them out
// of the initial load.
const Sync = lazy(() =>
  import('./routes/Sync').then((m) => ({ default: m.Sync })),
)

// The bundled starter decks are ~50 kB of JSON — only loaded when visited.
const Starter = lazy(() =>
  import('./routes/Starter').then((m) => ({ default: m.Starter })),
)

// The dictionary pulls in the ingest worker and lookup code — only on visit.
const Dict = lazy(() =>
  import('./routes/Dict').then((m) => ({ default: m.Dict })),
)

// The Learn area (G1) bundles the kana/radical/kanji reference JSON — lazy.
const Learn = lazy(() =>
  import('./routes/Learn').then((m) => ({ default: m.Learn })),
)
const LearnKana = lazy(() =>
  import('./routes/learn/Kana').then((m) => ({ default: m.Kana })),
)
const LearnRadicals = lazy(() =>
  import('./routes/learn/Radicals').then((m) => ({ default: m.Radicals })),
)
const LearnKanji = lazy(() =>
  import('./routes/learn/Kanji').then((m) => ({ default: m.Kanji })),
)
const LearnBrowse = lazy(() =>
  import('./routes/learn/Browse').then((m) => ({ default: m.Browse })),
)
const LearnDeckBrowser = lazy(() =>
  import('./routes/learn/DeckBrowser').then((m) => ({
    default: m.DeckBrowser,
  })),
)
const LearnGrammar = lazy(() =>
  import('./routes/learn/Grammar').then((m) => ({ default: m.Grammar })),
)
const LearnGrammarChapter = lazy(() =>
  import('./routes/learn/GrammarChapter').then((m) => ({
    default: m.GrammarChapter,
  })),
)

export default function App() {
  return (
    <AppUpdateProvider>
      <HashRouter>
        <UpdatePrompt />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="import" element={<Import />} />
            <Route
              path="starter"
              element={
                <Suspense fallback={<p className="text-[var(--text-dim)]">Loading…</p>}>
                  <Starter />
                </Suspense>
              }
            />
            <Route path="study/:deckId" element={<Study />} />
            <Route
              path="dict"
              element={
                <Suspense fallback={<p className="text-[var(--text-dim)]">Loading…</p>}>
                  <Dict />
                </Suspense>
              }
            />
            <Route
              path="learn"
              element={
                <Suspense fallback={<p className="text-[var(--text-dim)]">Loading…</p>}>
                  <Outlet />
                </Suspense>
              }
            >
              <Route index element={<Learn />} />
              <Route path="kana" element={<LearnKana />} />
              <Route path="radicals" element={<LearnRadicals />} />
              <Route path="kanji" element={<LearnKanji />} />
              <Route path="browse" element={<LearnBrowse />} />
              <Route path="browse/:deckId" element={<LearnDeckBrowser />} />
              <Route path="grammar" element={<LearnGrammar />} />
              <Route path="grammar/:slug" element={<LearnGrammarChapter />} />
            </Route>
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
    </AppUpdateProvider>
  )
}
