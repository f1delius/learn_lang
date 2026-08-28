import { useState } from 'react'
import { Link } from 'react-router-dom'
import { parseApkgInWorker } from '../anki'
import type { MediaFile, ParsedDeck } from '../anki'
import { db, type DeckMapping } from '../db'
import { parseDelimitedFile } from '../import/csv'
import { FieldMapping } from '../import/FieldMapping'
import { persistParsedDeck, type DeckPersistResult } from '../import/persist'

/** A deck from the file that will be written. `mapping` is preset for a
 * re-import; for a new deck the user picks it on the field-mapping screen. */
interface Mappable {
  parsed: ParsedDeck
  mapping?: DeckMapping
}

type Stage = 'idle' | 'parsing' | 'error' | 'mapping' | 'saving' | 'done'

interface State {
  stage: Stage
  fileName: string
  errorMessage: string
  sourceHash: string
  refresh: Mappable[]
  fresh: ParsedDeck[]
  mappings: DeckMapping[]
  /** Collection-wide images; `persistParsedDeck` keeps the ones each deck uses. */
  media: MediaFile[]
  clozeSkipped: number
  results: DeckPersistResult[]
}

const INITIAL: State = {
  stage: 'idle',
  fileName: '',
  errorMessage: '',
  sourceHash: '',
  refresh: [],
  fresh: [],
  mappings: [],
  media: [],
  clozeSkipped: 0,
  results: [],
}

export function Import() {
  const [state, setState] = useState<State>(INITIAL)
  const reset = () => setState(INITIAL)

  const runSave = async (
    sourceHash: string,
    refresh: Mappable[],
    fresh: ParsedDeck[],
    mappings: DeckMapping[],
    media: MediaFile[],
    clozeSkipped: number,
  ) => {
    setState((prev) => ({ ...prev, stage: 'saving' }))
    const results: DeckPersistResult[] = []
    for (const item of refresh) {
      results.push(
        await persistParsedDeck(sourceHash, item.parsed, item.mapping!, media),
      )
    }
    for (let i = 0; i < fresh.length; i++) {
      results.push(await persistParsedDeck(sourceHash, fresh[i], mappings[i], media))
    }
    setState((prev) => ({ ...prev, stage: 'done', results, clozeSkipped }))
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    const name = file.name.toLowerCase()
    const isApkg = name.endsWith('.apkg')
    const isDelimited = name.endsWith('.csv') || name.endsWith('.tsv')
    if (!isApkg && !isDelimited) {
      setState({
        ...INITIAL,
        stage: 'error',
        errorMessage: 'Please choose an .apkg, .csv, or .tsv file.',
      })
      return
    }
    setState({ ...INITIAL, stage: 'parsing', fileName: file.name })

    let parsed
    try {
      parsed = isApkg
        ? await parseApkgInWorker(file)
        : await parseDelimitedFile(file)
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Could not read this file.'
      setState({ ...INITIAL, stage: 'error', errorMessage })
      return
    }

    const { sourceHash, decks, media } = parsed
    const clozeSkipped = decks.filter((d) => d.isCloze).length
    const usable = decks.filter((d) => !d.isCloze)

    const priorRows = await db.deck.where('sourceHash').equals(sourceHash).toArray()
    const refresh: Mappable[] = []
    const fresh: ParsedDeck[] = []
    for (const d of usable) {
      const mapping = priorRows.find(
        (r) => r.name === d.deckName && r.noteTypeName === d.noteTypeName,
      )?.mapping
      if (mapping) refresh.push({ parsed: d, mapping })
      else fresh.push(d)
    }

    if (fresh.length === 0) {
      setState({ ...INITIAL, stage: 'saving', sourceHash, refresh, media, clozeSkipped })
      void runSave(sourceHash, refresh, [], [], media, clozeSkipped)
    } else {
      setState({ ...INITIAL, stage: 'mapping', sourceHash, refresh, fresh, media, clozeSkipped })
    }
  }

  const confirmMapping = (mapping: DeckMapping) => {
    const mappings = [...state.mappings, mapping]
    setState((prev) => ({ ...prev, mappings }))
    if (mappings.length === state.fresh.length) {
      void runSave(
        state.sourceHash,
        state.refresh,
        state.fresh,
        mappings,
        state.media,
        state.clozeSkipped,
      )
    }
  }

  if (state.stage === 'mapping') {
    return (
      <section>
        <FieldMapping
          key={state.mappings.length}
          deck={state.fresh[state.mappings.length]}
          position={{ index: state.mappings.length + 1, total: state.fresh.length }}
          onConfirm={confirmMapping}
        />
      </section>
    )
  }

  if (state.stage === 'done') {
    const imported = state.results.filter((r) => r.created)
    const updated = state.results.filter((r) => !r.created && r.noteCount > 0)
    return (
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Import complete</h1>
        <ul className="mt-4 space-y-1 text-sm">
          {imported.map((r) => (
            <li key={r.deckId}>
              Imported <span className="font-medium">{r.deckName}</span> —{' '}
              {r.cardCount} card{r.cardCount === 1 ? '' : 's'}
              {r.skippedCards > 0 ? ` (${r.skippedCards} skipped)` : ''}
            </li>
          ))}
          {updated.map((r) => (
            <li key={r.deckId}>
              Updated <span className="font-medium">{r.deckName}</span> —{' '}
              {r.cardCount} card{r.cardCount === 1 ? '' : 's'}
            </li>
          ))}
        </ul>
        {imported.length === 0 && updated.length === 0 && (
          <p className="mt-2 text-sm text-[var(--text-dim)]">
            Nothing was imported from this file.
          </p>
        )}
        {state.clozeSkipped > 0 && (
          <p className="mt-2 text-sm text-[var(--text-dim)]">
            {state.clozeSkipped} cloze note type
            {state.clozeSkipped === 1 ? '' : 's'} skipped — cloze cards aren’t
            supported yet.
          </p>
        )}
        <div className="mt-6 flex items-center gap-4 text-sm">
          <Link to="/" className="text-[var(--accent)] underline">
            View your decks
          </Link>
          <button
            type="button"
            onClick={reset}
            className="rounded-md border border-[var(--border)] px-3 py-1.5"
          >
            Import another
          </button>
        </div>
      </section>
    )
  }

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Import a deck</h1>

      {state.stage === 'parsing' && (
        <p className="mt-4 text-[var(--text-dim)]">Reading {state.fileName}…</p>
      )}
      {state.stage === 'saving' && (
        <p className="mt-4 text-[var(--text-dim)]">Saving…</p>
      )}
      {state.stage === 'error' && (
        <div className="mt-4">
          <p>{state.errorMessage}</p>
          <button
            type="button"
            onClick={reset}
            className="mt-3 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
          >
            Try another file
          </button>
        </div>
      )}
      {state.stage === 'idle' && (
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void onFile(e.dataTransfer.files[0])
          }}
          className="mt-4 flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-[var(--border)] px-6 py-12 text-center hover:border-[var(--accent)]"
        >
          <span className="font-medium">Drop a deck file here</span>
          <span className="text-sm text-[var(--text-dim)]">
            Anki .apkg, or a .csv / .tsv with a header row — or click to choose
          </span>
          <input
            type="file"
            accept=".apkg,.csv,.tsv"
            aria-label="Deck file"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              void onFile(file)
            }}
          />
        </label>
      )}
    </section>
  )
}
