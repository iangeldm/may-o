"use client"

import { useEffect, useEffectEvent, useState } from "react"
import { SITE } from "@/config/site"
import { transcribeLocally } from "@/libs/audio/local-stt"
import { startPhraseListener } from "@/libs/audio/phrase-listener"
import { isUserTalking } from "../libs/recognition"

interface LocalListeningOptions {
  track: MediaStreamTrack | null
  language: string
  enabled: boolean
  /** La IA piensa o habla: lo que se oiga puede ser su eco. */
  aiBusy: boolean
  answerText: string
  onPhrase: (text: string) => void
  onInterrupt: () => void
}

// Mientras transcribe una frase, la llamada muestra esto como lo que oyó.
const HEARING = "…"

/**
 * La llamada en el escritorio: el detector de voz local corta cada frase y
 * whisper la transcribe. Igual que `useListening`, descarta el eco de la IA y,
 * si eres tú, la interrumpe.
 */
export function useLocalListening({
  track,
  language,
  enabled,
  aiBusy,
  answerText,
  onPhrase,
  onInterrupt
}: LocalListeningOptions) {
  const [heard, setHeard] = useState("")
  const [error, setError] = useState("")

  const phrase = useEffectEvent(onPhrase)
  const interrupt = useEffectEvent(onInterrupt)
  const isEcho = useEffectEvent(
    (text: string) => aiBusy && !isUserTalking(text, answerText)
  )
  const aiIsBusy = useEffectEvent(() => aiBusy)

  useEffect(() => {
    if (!track || !enabled) return
    let cancelled = false
    let stop: (() => void) | undefined

    startPhraseListener({
      track,
      endSilenceMs: SITE.voice.localPauseMs,
      onStart: () => setHeard(HEARING),
      onDiscard: () => setHeard(""),
      onPhrase: async (audio) => {
        try {
          const text = await transcribeLocally(audio, language)
          if (cancelled) return
          setHeard("")
          if (!text) return
          if (aiIsBusy()) {
            if (isEcho(text)) return
            interrupt()
          }
          phrase(text)
        } catch (reason) {
          if (cancelled) return
          setHeard("")
          setError(
            reason instanceof Error ? reason.message : "No pudimos transcribir."
          )
        }
      }
    })
      .then((listener) => {
        if (cancelled) listener.stop()
        else {
          setError("")
          stop = listener.stop
        }
      })
      .catch(() => setError("No pudimos preparar el detector de voz."))

    return () => {
      cancelled = true
      stop?.()
      setHeard("")
    }
  }, [track, enabled, language])

  return { heard, error }
}
