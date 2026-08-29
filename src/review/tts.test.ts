import { afterEach, describe, expect, it, vi } from 'vitest'
import { pickJapaneseVoice, speak, speechText } from './tts'

const voice = (lang: string, name = lang): SpeechSynthesisVoice =>
  ({
    lang,
    name,
    default: false,
    localService: true,
    voiceURI: name,
  }) as SpeechSynthesisVoice

const card = (promptText: string, answerRaw: string) => ({ promptText, answerRaw })

describe('speechText', () => {
  it('speaks the prompt when it carries the Japanese', () => {
    expect(speechText(card('猫', 'cat'))).toBe('猫')
  })

  it('falls back to the answer for a reverse (meaning → JP) card', () => {
    expect(speechText(card('cat', 'ねこ'))).toBe('ねこ')
  })

  it('returns null when there is nothing Japanese to say', () => {
    expect(speechText(card('cat', 'a small feline'))).toBeNull()
    expect(speechText(card('word[1]', 'gloss'))).toBeNull()
  })

  it('strips HTML and collapses whitespace', () => {
    expect(speechText(card('<b>元気</b> &nbsp; です', 'well'))).toBe('元気 です')
  })

  it('reads the furigana reading, dropping the brackets and the notation space', () => {
    // like Anki, the space that separates space-delimited reading fields is
    // swallowed into the match — `は 元気[げんき]` → `はげんき`
    expect(speechText(card('私[わたし]は 元気[げんき]です', 'I am well'))).toBe(
      'わたしはげんきです',
    )
  })
})

describe('pickJapaneseVoice', () => {
  it('finds a Japanese voice regardless of case', () => {
    const ja = voice('JA-JP', 'Kyoko')
    expect(pickJapaneseVoice([voice('en-US'), ja])).toBe(ja)
  })

  it('returns null when none is Japanese', () => {
    expect(pickJapaneseVoice([voice('en-US'), voice('fr-FR')])).toBeNull()
  })
})

describe('speak', () => {
  class FakeUtterance {
    text: string
    voice: SpeechSynthesisVoice | null = null
    lang = ''
    constructor(text: string) {
      this.text = text
    }
  }

  function stubSynth(voices: SpeechSynthesisVoice[]) {
    const state = { spoken: [] as FakeUtterance[], cancels: 0 }
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => voices,
      speak: (u: FakeUtterance) => state.spoken.push(u),
      cancel: () => {
        state.cancels += 1
      },
    })
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    return state
  }

  afterEach(() => vi.unstubAllGlobals())

  it('speaks with the Japanese voice, cancelling anything in progress', () => {
    const ja = voice('ja-JP', 'Kyoko')
    const state = stubSynth([voice('en-US'), ja])

    speak('ねこ')

    expect(state.spoken).toHaveLength(1)
    expect(state.spoken[0].text).toBe('ねこ')
    expect(state.spoken[0].voice).toBe(ja)
    expect(state.cancels).toBe(1)
  })

  it('stays silent when no Japanese voice is installed', () => {
    const state = stubSynth([voice('en-US'), voice('fr-FR')])
    speak('ねこ')
    expect(state.spoken).toHaveLength(0)
  })

  it('is a no-op — not an error — when speech synthesis is unavailable', () => {
    expect(() => speak('ねこ')).not.toThrow()
  })
})
