import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Settings as SettingsRow, type ThemePref } from '../db'
import { rebuildAllCards } from '../srs'
import {
  exportBackup,
  importBackup,
  parseBackup,
  type ImportMode,
} from '../backup/backup'
import {
  MIN_REVIEWS_TO_OPTIMIZE,
  optimizeAndApply,
  optimizerAvailable,
  resetToDefaultParameters,
} from '../srs/optimize'
import { requestPersistentStorage, storagePersisted } from '../pwa/storage'
import { useAppUpdate } from '../pwa/useAppUpdate'
import { useDict } from '../dict/useDict'
import { useExamples } from '../examples/useExamples'
import { useHasJapaneseVoice } from '../review/useJapaneseVoice'

const THEMES: ThemePref[] = ['system', 'light', 'dark']
const THEME_LABEL: Record<ThemePref, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
}
const STALE_MS = 7 * 86_400_000

// Fields that change the schedule and so need every card refolded on save.
const REBUILD_KEYS = [
  'targetRetention',
  'maximumInterval',
  'masteryStabilityDays',
] as const

const NUMERIC_FIELDS: {
  key: keyof Pick<
    SettingsRow,
    | 'targetRetention'
    | 'maximumInterval'
    | 'masteryStabilityDays'
    | 'speedFastMs'
    | 'speedSlowMs'
    | 'speedFastMsChoice'
    | 'speedSlowMsChoice'
    | 'leechThreshold'
  >
  label: string
  step: string
  min: string
  max?: string
}[] = [
  { key: 'targetRetention', label: 'Target retention', step: '0.01', min: '0.7', max: '0.99' },
  { key: 'maximumInterval', label: 'Maximum interval (days)', step: '1', min: '1' },
  { key: 'masteryStabilityDays', label: 'Mastery threshold — stability (days)', step: '1', min: '1' },
  { key: 'speedFastMs', label: 'Fast-answer cap (ms)', step: '100', min: '0' },
  { key: 'speedSlowMs', label: 'Slow-answer cap (ms)', step: '100', min: '0' },
  { key: 'speedFastMsChoice', label: 'Fast-answer cap — choice mode (ms)', step: '100', min: '0' },
  { key: 'speedSlowMsChoice', label: 'Slow-answer cap — choice mode (ms)', step: '100', min: '0' },
  { key: 'leechThreshold', label: 'Leech threshold (lapses)', step: '1', min: '1' },
]

type FormKey = (typeof NUMERIC_FIELDS)[number]['key']
type FormState = Record<FormKey, string>

export function Settings() {
  const settings = useLiveQuery(() => db.settings.get('singleton'), [])
  const decks = useLiveQuery(async () => {
    const rows = await db.deck.toArray()
    rows.sort((a, b) => a.name.localeCompare(b.name))
    return rows
  }, [])

  // Edits held here until "Save"; unset keys fall back to the stored value.
  const [edits, setEdits] = useState<Partial<FormState>>({})
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [importMode, setImportMode] = useState<ImportMode>('merge')
  const [importMsg, setImportMsg] = useState('')
  const [now] = useState(() => Date.now())

  if (!settings) {
    return <p className="text-[var(--text-dim)]">Loading…</p>
  }

  const fieldValue = (key: FormKey): string =>
    edits[key] ?? String(settings[key])

  const saveScheduler = async () => {
    const patch = {
      targetRetention: Number(fieldValue('targetRetention')),
      maximumInterval: Number(fieldValue('maximumInterval')),
      masteryStabilityDays: Number(fieldValue('masteryStabilityDays')),
      speedFastMs: Number(fieldValue('speedFastMs')),
      speedSlowMs: Number(fieldValue('speedSlowMs')),
      speedFastMsChoice: Number(fieldValue('speedFastMsChoice')),
      speedSlowMsChoice: Number(fieldValue('speedSlowMsChoice')),
      leechThreshold: Number(fieldValue('leechThreshold')),
    }
    if (Object.values(patch).some((n) => !Number.isFinite(n))) return
    const needsRebuild = REBUILD_KEYS.some((k) => patch[k] !== settings[k])
    setStatus('saving')
    await db.settings.update('singleton', patch)
    if (needsRebuild) await rebuildAllCards()
    setEdits({})
    setStatus('saved')
  }

  const exportNow = async () => {
    const file = await exportBackup()
    const blob = new Blob([JSON.stringify(file, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `learn_lang-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    await db.settings.update('singleton', { lastBackupAt: Date.now() })
  }

  const importFile = async (file: File | undefined) => {
    if (!file) return
    setImportMsg('')
    try {
      const parsed = parseBackup(JSON.parse(await file.text()))
      await importBackup(parsed, importMode)
      setImportMsg('Backup loaded.')
    } catch {
      setImportMsg('That file is not a valid learn_lang backup.')
    }
  }

  const backupStale =
    settings.lastBackupAt === null || now - settings.lastBackupAt > STALE_MS

  return (
    <section className="space-y-10">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>

      <div>
        <h2 className="font-medium">Theme</h2>
        <div className="mt-2 flex gap-2">
          {THEMES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={settings.theme === t}
              onClick={() => void db.settings.update('singleton', { theme: t })}
              className={[
                'rounded-md border px-3 py-1.5 text-sm',
                settings.theme === t
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'border-[var(--border)]',
              ].join(' ')}
            >
              {THEME_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="font-medium">Scheduler</h2>
        <div className="mt-2 grid max-w-md grid-cols-[1fr_max-content] items-center gap-x-4 gap-y-2 text-sm">
          {NUMERIC_FIELDS.map((f) => (
            <label key={f.key} className="contents">
              <span className="text-[var(--text-dim)]">{f.label}</span>
              <input
                type="number"
                value={fieldValue(f.key)}
                step={f.step}
                min={f.min}
                max={f.max}
                onChange={(e) => {
                  setEdits({ ...edits, [f.key]: e.target.value })
                  setStatus('idle')
                }}
                className="w-28 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1"
              />
            </label>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3 text-sm">
          <button
            type="button"
            onClick={() => void saveScheduler()}
            disabled={status === 'saving'}
            className="rounded-md bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-contrast)] disabled:opacity-50"
          >
            Save
          </button>
          {status === 'saving' && (
            <span className="text-[var(--text-dim)]">Refolding cards…</span>
          )}
          {status === 'saved' && (
            <span className="text-[var(--text-dim)]">Saved.</span>
          )}
        </div>
      </div>

      <div>
        <h2 className="font-medium">Decks</h2>
        {decks && decks.length === 0 && (
          <p className="mt-2 text-sm text-[var(--text-dim)]">No decks yet.</p>
        )}
        <div className="mt-2 space-y-2 text-sm">
          {decks?.map((d) => (
            <div
              key={d.id}
              id={`deck-${d.id}`}
              className="flex flex-wrap items-center justify-between gap-4"
            >
              <span>{d.name}</span>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-[var(--text-dim)]">
                  answer with
                  <select
                    value={d.answerMode ?? 'type'}
                    aria-label={`${d.name} answer mode`}
                    onChange={(e) => {
                      void db.deck.update(d.id, {
                        answerMode: e.target.value as 'type' | 'choice',
                        updatedAt: Date.now(),
                      })
                    }}
                    className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[var(--text)]"
                  >
                    <option value="type">typing</option>
                    <option value="choice">multiple choice</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 text-[var(--text-dim)]">
                  <input
                    type="checkbox"
                    checked={d.strictMatch ?? false}
                    aria-label={`${d.name} strict matching`}
                    onChange={(e) => {
                      void db.deck.update(d.id, {
                        strictMatch: e.target.checked,
                        updatedAt: Date.now(),
                      })
                    }}
                  />
                  strict (exact match)
                </label>
                <label className="flex items-center gap-2 text-[var(--text-dim)]">
                  new cards / day
                  <input
                    type="number"
                    min="0"
                    defaultValue={d.newPerDay}
                    aria-label={`${d.name} new cards per day`}
                    onBlur={(e) => {
                      const n = Number(e.target.value)
                      if (Number.isFinite(n) && n >= 0 && n !== d.newPerDay) {
                        void db.deck.update(d.id, {
                          newPerDay: n,
                          updatedAt: Date.now(),
                        })
                      }
                    }}
                    className="w-20 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[var(--text)]"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      <SchedulerOptimization optimized={settings.fsrsWeights !== null} />

      <Leeches autoSuspend={settings.autoSuspendLeeches} />

      <div>
        <h2 className="font-medium">Backup</h2>
        <p className="mt-1 text-sm text-[var(--text-dim)]">
          Everything lives in this browser. Export regularly — clearing site data
          or browser eviction wipes it.
        </p>
        {backupStale && (
          <p className="mt-2 rounded-md bg-[var(--bg-elev)] p-2 text-sm">
            {settings.lastBackupAt === null
              ? 'You have never backed up.'
              : 'Your last backup is over a week old.'}
          </p>
        )}
        <p className="mt-2 text-xs text-[var(--text-dim)]">
          Last backup:{' '}
          {settings.lastBackupAt
            ? new Date(settings.lastBackupAt).toLocaleString()
            : 'never'}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <button
            type="button"
            onClick={() => void exportNow()}
            className="rounded-md bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-contrast)]"
          >
            Export JSON
          </button>

          <fieldset className="flex items-center gap-2">
            {(['merge', 'replace'] as ImportMode[]).map((m) => (
              <label key={m} className="flex items-center gap-1">
                <input
                  type="radio"
                  name="import-mode"
                  checked={importMode === m}
                  onChange={() => setImportMode(m)}
                />
                {m}
              </label>
            ))}
          </fieldset>

          <label className="cursor-pointer rounded-md border border-[var(--border)] px-3 py-2">
            Import JSON
            <input
              type="file"
              accept="application/json,.json"
              aria-label="Backup JSON file"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                void importFile(file)
              }}
            />
          </label>
        </div>
        {importMsg && <p className="mt-2 text-sm">{importMsg}</p>}
      </div>

      <div>
        <h2 className="font-medium">Sync</h2>
        <p className="mt-1 text-sm text-[var(--text-dim)]">
          Pair another device on the{' '}
          <a href="#/sync" className="text-[var(--accent)] underline">
            Sync
          </a>{' '}
          page to keep decks and review history in step. Data travels directly
          between your devices over an encrypted peer-to-peer connection — only
          the connection handshake touches public relay servers, and it&apos;s
          encrypted with your pairing code.
        </p>
      </div>

      <Dictionary />

      <Pronunciation speakOnReveal={settings.speakOnReveal} />

      <ExampleSentences showExamples={settings.showExamples} />

      <NewCards teachNewCards={settings.teachNewCards} />

      <AppUpdates />

      <StoragePersistence />

      <DeviceId />
    </section>
  )
}

function Dictionary() {
  const { ready, meta, loading, progress, error, load, remove } = useDict()

  return (
    <div>
      <h2 className="font-medium">Japanese dictionary</h2>
      <p className="mt-1 text-sm text-[var(--text-dim)]">
        Powers word and kanji lookup on the{' '}
        <a href="#/dict" className="text-[var(--accent)] underline">
          Dictionary
        </a>{' '}
        page and from a review card. JMdict + KANJIDIC (~13&nbsp;MB) download once
        and are stored on this device.
      </p>
      {error && <p className="mt-2 text-sm text-[var(--accent)]">{error}</p>}
      {ready && meta ? (
        <div className="mt-2 text-sm">
          <p className="text-[var(--text-dim)]">
            {meta.wordCount.toLocaleString()} words,{' '}
            {meta.kanjiCount.toLocaleString()} kanji · JMdict {meta.jmdictVersion}{' '}
            ({meta.jmdictDate}) · added{' '}
            {new Date(meta.loadedAt).toLocaleDateString()}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 disabled:opacity-50"
            >
              {loading ? 'Updating…' : 'Re-download'}
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={loading}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        </div>
      ) : loading && progress ? (
        <p className="mt-2 text-sm text-[var(--text-dim)]">
          Downloading…
          {progress.ratio != null && ` ${Math.round(progress.ratio * 100)}%`}
        </p>
      ) : (
        <button
          type="button"
          onClick={load}
          className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)]"
        >
          Download dictionary
        </button>
      )}
    </div>
  )
}

function Pronunciation({ speakOnReveal }: { speakOnReveal: boolean }) {
  const hasVoice = useHasJapaneseVoice()

  return (
    <div>
      <h2 className="font-medium">Pronunciation</h2>
      <p className="mt-1 text-sm text-[var(--text-dim)]">
        Speak the Japanese word aloud when a card&apos;s answer is revealed, using
        your device&apos;s built-in text-to-speech. Your operating system needs a
        Japanese voice installed; there&apos;s also an <kbd>R</kbd> hotkey to
        replay it.
      </p>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={speakOnReveal}
          onChange={(e) =>
            void db.settings.update('singleton', {
              speakOnReveal: e.target.checked,
            })
          }
        />
        Speak the term on reveal
      </label>
      <p className="mt-2 text-sm text-[var(--text-dim)]">
        Japanese voice: {hasVoice ? 'detected' : 'none installed'}
      </p>
    </div>
  )
}

function ExampleSentences({ showExamples }: { showExamples: boolean }) {
  const { ready, meta, loading, progress, error, load, remove } = useExamples()

  return (
    <div>
      <h2 className="font-medium">Example sentences</h2>
      <p className="mt-1 text-sm text-[var(--text-dim)]">
        Show a short natural sentence using the card&apos;s word when its answer
        is revealed. The Tanaka Corpus (~10&nbsp;MB) downloads once and is stored
        on this device.
      </p>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={showExamples}
          onChange={(e) =>
            void db.settings.update('singleton', {
              showExamples: e.target.checked,
            })
          }
        />
        Show an example sentence on reveal
      </label>
      {error && <p className="mt-2 text-sm text-[var(--accent)]">{error}</p>}
      {ready && meta ? (
        <div className="mt-2 text-sm">
          <p className="text-[var(--text-dim)]">
            {meta.headwordCount.toLocaleString()} words · Tanaka Corpus{' '}
            {meta.version} · added{' '}
            {new Date(meta.loadedAt).toLocaleDateString()}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 disabled:opacity-50"
            >
              {loading ? 'Updating…' : 'Re-download'}
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={loading}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        </div>
      ) : loading && progress ? (
        <p className="mt-2 text-sm text-[var(--text-dim)]">
          Downloading…
          {progress.ratio != null && ` ${Math.round(progress.ratio * 100)}%`}
        </p>
      ) : (
        <button
          type="button"
          onClick={load}
          className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)]"
        >
          Download example sentences
        </button>
      )}
      <p className="mt-3 text-xs text-[var(--text-dim)]">
        Example sentences from the{' '}
        <a
          className="underline"
          href="https://www.edrdg.org/wiki/index.php/Tanaka_Corpus"
          target="_blank"
          rel="noreferrer"
        >
          Tanaka Corpus
        </a>
        , used under{' '}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by/2.0/fr/deed.en"
          target="_blank"
          rel="noreferrer"
        >
          CC BY 2.0 FR
        </a>
        .
      </p>
    </div>
  )
}

function NewCards({ teachNewCards }: { teachNewCards: boolean }) {
  return (
    <div>
      <h2 className="font-medium">New cards</h2>
      <p className="mt-1 text-sm text-[var(--text-dim)]">
        Show each brand-new card once — its answer, reading, and stroke order —
        before the first quiz, so the first review is recall rather than a cold
        guess.
      </p>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={teachNewCards}
          onChange={(e) =>
            void db.settings.update('singleton', {
              teachNewCards: e.target.checked,
            })
          }
        />
        Teach new cards before quizzing
      </label>
    </div>
  )
}

function AppUpdates() {
  const { updateReady, checkState, checkForUpdate, applyUpdate } = useAppUpdate()

  return (
    <div>
      <h2 className="font-medium">App updates</h2>
      <p className="mt-1 text-sm text-[var(--text-dim)]">
        The app updates itself in the background — on open and hourly. Check now,
        or reload to apply an update that&apos;s already downloaded.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          onClick={checkForUpdate}
          disabled={checkState === 'checking'}
          className="rounded-md border border-[var(--border)] px-3 py-2 disabled:opacity-50"
        >
          {checkState === 'checking' ? 'Checking…' : 'Check for updates'}
        </button>
        {updateReady && (
          <button
            type="button"
            onClick={applyUpdate}
            className="rounded-md bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-contrast)]"
          >
            Update now
          </button>
        )}
        <span className="text-[var(--text-dim)]">
          {updateReady
            ? 'An update is ready.'
            : checkState === 'checked'
              ? 'You’re on the latest version.'
              : checkState === 'error'
                ? 'Couldn’t check — try again when online.'
                : ''}
        </span>
      </div>
    </div>
  )
}

function SchedulerOptimization({ optimized }: { optimized: boolean }) {
  const reviewCount = useLiveQuery(
    () => db.reviewLog.filter((r) => r.source !== 'cram').count(),
    [],
  )
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [failed, setFailed] = useState(false)

  const available = optimizerAvailable()
  const have = reviewCount ?? 0
  const enough = have >= MIN_REVIEWS_TO_OPTIMIZE

  const run = async () => {
    setBusy(true)
    setMsg('')
    setFailed(false)
    try {
      const r = await optimizeAndApply()
      setMsg(
        `Trained on ${r.reviewCount.toLocaleString()} reviews across ` +
          `${r.cardCount.toLocaleString()} cards — every card refolded.`,
      )
    } catch (e) {
      setFailed(true)
      setMsg(e instanceof Error ? e.message : 'Optimization failed.')
    } finally {
      setBusy(false)
    }
  }

  const reset = async () => {
    setBusy(true)
    setMsg('')
    setFailed(false)
    try {
      await resetToDefaultParameters()
      setMsg('Back to the default FSRS-6 parameters — every card refolded.')
    } catch {
      setFailed(true)
      setMsg('Could not reset.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h2 className="font-medium">Scheduler optimization</h2>
      <p className="mt-1 text-sm text-[var(--text-dim)]">
        With {MIN_REVIEWS_TO_OPTIMIZE.toLocaleString()}+ reviews behind you, fit
        the FSRS-6 weights to <em>your</em> memory instead of the defaults.
        Training runs entirely on this device; every card is refolded afterwards.
      </p>
      <p className="mt-2 text-sm">
        {optimized
          ? 'Using your optimized parameters.'
          : 'Using the default FSRS-6 parameters.'}{' '}
        <span className="text-[var(--text-dim)]">
          · {have.toLocaleString()} reviews logged
          {available && !enough &&
            ` · ${(MIN_REVIEWS_TO_OPTIMIZE - have).toLocaleString()} to go`}
        </span>
      </p>
      {!available && (
        <p className="mt-2 rounded-md bg-[var(--bg-elev)] p-2 text-sm">
          Unavailable here — the optimizer needs a cross-origin-isolated page.
          Serve the app with <code>npm run preview</code> or{' '}
          <code>npm run serve</code> (see the README). The plain GitHub&nbsp;Pages
          build can&apos;t send the required headers.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          onClick={() => void run()}
          disabled={busy || !available || !enough}
          className="rounded-md bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-contrast)] disabled:opacity-50"
        >
          {busy ? 'Optimizing…' : 'Optimize scheduler'}
        </button>
        {optimized && !busy && (
          <button
            type="button"
            onClick={() => void reset()}
            className="rounded-md border border-[var(--border)] px-3 py-2"
          >
            Reset to defaults
          </button>
        )}
      </div>
      {msg && (
        <p
          className={[
            'mt-2 text-sm',
            failed ? 'text-[var(--accent)]' : 'text-[var(--text-dim)]',
          ].join(' ')}
        >
          {msg}
        </p>
      )}
    </div>
  )
}

function Leeches({ autoSuspend }: { autoSuspend: boolean }) {
  const suspended = useLiveQuery(async () => {
    const rows = await db.scheduler.filter((s) => s.suspended).toArray()
    const cards = await db.card.bulkGet(rows.map((s) => s.cardId))
    const deckNames = new Map((await db.deck.toArray()).map((d) => [d.id, d.name]))
    return rows
      .map((s, i) => {
        const card = cards[i]
        return {
          cardId: s.cardId,
          lapses: s.lapses,
          deckName: card ? (deckNames.get(card.deckId) ?? '—') : '—',
          prompt: card
            ? card.promptText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
            : '(card missing)',
        }
      })
      .sort((a, b) => b.lapses - a.lapses)
  }, [])

  return (
    <div>
      <h2 className="font-medium">Leeches</h2>
      <label className="mt-2 flex items-center gap-2 text-sm text-[var(--text-dim)]">
        <input
          type="checkbox"
          checked={autoSuspend}
          onChange={(e) =>
            void db.settings.update('singleton', {
              autoSuspendLeeches: e.target.checked,
            })
          }
        />
        Auto-suspend a card when it reaches the leech threshold
      </label>

      <div className="mt-3">
        <h3 className="text-sm font-medium">Suspended cards</h3>
        {!suspended || suspended.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--text-dim)]">None.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {suspended.map((c) => (
              <li key={c.cardId} className="flex items-center justify-between gap-4">
                <span className="min-w-0 truncate">
                  {c.prompt}{' '}
                  <span className="text-[var(--text-dim)]">
                    · {c.deckName} · {c.lapses} lapses
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void db.scheduler.update(c.cardId, { suspended: false })
                  }
                  className="shrink-0 rounded-md border border-[var(--border)] px-2 py-1 text-xs"
                >
                  Un-suspend
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function StoragePersistence() {
  const [state, setState] = useState<boolean | null>(null)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    void storagePersisted().then((r) => {
      setState(r)
      setChecked(true)
    })
  }, [])

  const request = async () => {
    setState(await requestPersistentStorage())
    setChecked(true)
  }

  return (
    <div>
      <h2 className="font-medium">Persistent storage</h2>
      <p className="mt-1 text-sm text-[var(--text-dim)]">
        When granted, the browser won&apos;t silently evict this app&apos;s data
        under storage pressure.
      </p>
      <p className="mt-2 text-sm">
        Status:{' '}
        {!checked
          ? '…'
          : state === null
            ? 'not supported in this browser'
            : state
              ? 'granted'
              : 'not granted'}
      </p>
      {checked && state === false && (
        <button
          type="button"
          onClick={() => void request()}
          className="mt-2 rounded-md border border-[var(--border)] px-3 py-2 text-sm"
        >
          Request persistent storage
        </button>
      )}
    </div>
  )
}

function DeviceId() {
  const meta = useLiveQuery(() => db.meta.get('singleton'), [])
  return (
    <p className="text-xs text-[var(--text-dim)]">
      Device ID <code>{meta?.deviceId ?? '…'}</code>
    </p>
  )
}
