"use client"

import { useEffect, useEffectEvent, useState } from "react"
import { SITE } from "@/config/site"
import {
  RECOGNITION_ERRORS,
  getRecognition,
  isUserTalking
} from "../libs/recognition"

// Silencio que da la frase por terminada (así se puede pausar al hablar).
const PAUSE_MS = SITE.voice.pauseMs

interface ListeningOptions {
  /** Pista del micrófono (sin ella no escucha). */
  track: MediaStreamTrack | null
  language: string
  /** `false` = micrófono en pausa. */
  enabled: boolean
  /** La IA piensa o habla: lo que se oiga puede ser su eco. */
  aiBusy: boolean
  answerText: string
  onPhrase: (text: string) => void
  /** Empezaste a hablar mientras la IA respondía. */
  onInterrupt: () => void
}

/**
 * Escucha toda la llamada. Descarta el eco de la IA y, si eres tú, la
 * interrumpe. Si el navegador cierra la sesión, se vuelve a abrir.
 */
export function useListening({
  track,
  language,
  enabled,
  aiBusy,
  answerText,
  onPhrase,
  onInterrupt
}: ListeningOptions) {
  const [heard, setHeard] = useState("")
  const [error, setError] = useState("")
  const [round, setRound] = useState(0)

  const phrase = useEffectEvent(onPhrase)
  const interrupt = useEffectEvent(onInterrupt)
  const isEcho = useEffectEvent(
    (text: string) => aiBusy && !isUserTalking(text, answerText)
  )
  const aiIsBusy = useEffectEvent(() => aiBusy)

  useEffect(() => {
    const Recognition = getRecognition()
    if (!Recognition || !track || !enabled) return

    const recognition = new Recognition()
    recognition.lang = language
    recognition.interimResults = true
    recognition.continuous = true

    let from = 0 // desde qué resultado empieza tu frase actual
    let total = 0 // cuántos resultados van en esta sesión
    let text = ""
    let interrupted = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false
    let failed = false

    function finishPhrase() {
      clearTimeout(timer)
      from = total
      const done = text.trim()
      text = ""
      interrupted = false
      setHeard("")
      if (done) phrase(done)
    }

    recognition.onstart = () => setError("")
    recognition.onresult = (event) => {
      total = event.results.length
      let current = ""
      for (let index = from; index < total; index += 1) {
        current += event.results[index][0].transcript
      }

      if (!interrupted && aiIsBusy()) {
        if (isEcho(current)) {
          if (event.results[total - 1].isFinal) from = total
          return
        }
        interrupted = true
        interrupt()
      }

      text = current
      setHeard(current)
      clearTimeout(timer)
      timer = setTimeout(finishPhrase, PAUSE_MS)
    }
    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return
      failed = true
      setError(
        RECOGNITION_ERRORS[event.error] ?? "No pudimos escucharte. Reintenta."
      )
    }
    recognition.onend = () => {
      if (cancelled || failed) return
      finishPhrase()
      setRound((value) => value + 1)
    }

    recognition.start(track)
    return () => {
      cancelled = true
      clearTimeout(timer)
      recognition.stop()
    }
  }, [track, enabled, language, round])

  return { heard, error }
}
