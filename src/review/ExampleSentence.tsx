import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import {
  examplesDb,
  lookupExample,
  type ExampleSentence as Sentence,
} from '../examples/index'
import { CardHtml } from './CardHtml'

interface Props {
  /** result of {@link import('./exampleSentence').exampleHeadword} */
  headword: string | null
  deckId: string
}

/**
 * One short Tanaka Corpus sentence using the card's word, with its English
 * translation, shown under the accepted-answers line on reveal (F2). Renders
 * nothing when examples are switched off, the dataset isn't downloaded, the card
 * has no Japanese word, or there's no matching sentence.
 */
export function ExampleSentence({ headword, deckId }: Props) {
  const showExamples = useLiveQuery(
    () => db.settings.get('singleton').then((r) => r?.showExamples ?? true),
    [],
    true,
  )
  const ready = useLiveQuery(
    () => examplesDb.exampleMeta.get('singleton').then((m) => m != null),
    [],
    false,
  )
  const [hit, setHit] = useState<{ headword: string; sentence: Sentence } | null>(
    null,
  )

  useEffect(() => {
    if (!showExamples || !ready || !headword) return
    let live = true
    void lookupExample(headword).then((sentence) => {
      if (live && sentence) setHit({ headword, sentence })
    })
    return () => {
      live = false
    }
  }, [showExamples, ready, headword])

  // Only show a hit that's for the current card and still enabled.
  const sentence =
    showExamples && ready && hit && hit.headword === headword
      ? hit.sentence
      : null
  if (!sentence) return null

  return (
    <div className="mt-4 border-t border-[var(--border)] pt-3">
      <CardHtml html={sentence.jp} deckId={deckId} className="text-base" />
      <p className="mt-0.5 text-sm text-[var(--text-dim)]">{sentence.en}</p>
      <p className="mt-1 text-xs text-[var(--text-dim)]">
        Example: Tanaka Corpus (CC&nbsp;BY)
      </p>
    </div>
  )
}
