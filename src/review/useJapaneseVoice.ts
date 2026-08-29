import { useEffect, useState } from 'react'
import { japaneseVoice } from './tts'

/**
 * Whether a Japanese `speechSynthesis` voice is installed. The voice list can
 * populate asynchronously, so this re-checks on the `voiceschanged` event.
 */
export function useHasJapaneseVoice(): boolean {
  const [has, setHas] = useState(() => japaneseVoice() !== null)

  useEffect(() => {
    const synth = globalThis.speechSynthesis
    if (!synth) return
    const update = () => setHas(japaneseVoice() !== null)
    update()
    synth.addEventListener('voiceschanged', update)
    return () => synth.removeEventListener('voiceschanged', update)
  }, [])

  return has
}
