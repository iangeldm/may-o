"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import { trackMicrophone } from "@/components/orb"
import { SITE } from "@/config/site"
import { transcribeLocally } from "@/libs/audio/local-stt"
import {
  type PhraseListener,
  startPhraseListener
} from "@/libs/audio/phrase-listener"
import { MIC_ERRORS } from "../libs/recognition"
import { micConstraints } from "./use-voice-setting"

interface LocalDictationOptions {
  micId: string
  language: string
  onTranscript: (text: string) => void
  onListeningChange?: (listening: boolean) => void
}

/**
 * Dictado en el escritorio: cada frase (al hacer una pausa) se transcribe con
 * whisper local y se escribe en el cuadro, sin esperar a que pares.
 */
export function useLocalDictation({
  micId,
  language,
  onTranscript,
  onListeningChange
}: LocalDictationOptions) {
  const [listening, setListening] = useState(false)
  const [pending, setPending] = useState(0)
  const [error, setError] = useState("")
  const stopRef = useRef<(() => void) | null>(null)

  // Se llama desde la grabación (fuera de un Effect): siempre la última versión.
  const transcriptRef = useRef(onTranscript)
  useEffect(() => {
    transcriptRef.current = onTranscript
  })
  const listeningChange = useEffectEvent((value: boolean) =>
    onListeningChange?.(value)
  )

  useEffect(() => {
    listeningChange(listening)
  }, [listening])

  useEffect(() => () => stopRef.current?.(), [])

  async function start() {
    setError("")
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...micConstraints(),
          deviceId: micId ? { exact: micId } : undefined
        }
      })
    } catch (reason) {
      const name = reason instanceof Error ? reason.name : ""
      setError(MIC_ERRORS[name] ?? "No pudimos abrir el micrófono. Reintenta.")
      return
    }
    const [track] = stream.getAudioTracks()
    const untrack = trackMicrophone(track)
    let listener: PhraseListener | null = null
    stopRef.current = () => {
      listener?.stop()
      untrack()
      stream.getTracks().forEach((item) => item.stop())
      stopRef.current = null
      setListening(false)
    }
    setListening(true)
    try {
      listener = await startPhraseListener({
        track,
        endSilenceMs: SITE.voice.dictationPauseMs,
        onPhrase: async (audio) => {
          setPending((value) => value + 1)
          try {
            const text = await transcribeLocally(audio, language)
            if (text) transcriptRef.current(text)
          } catch (reason) {
            setError(
              reason instanceof Error
                ? reason.message
                : "No pudimos transcribir."
            )
          } finally {
            setPending((value) => value - 1)
          }
        }
      })
    } catch {
      stopRef.current?.()
      setError("No pudimos preparar el detector de voz.")
    }
  }

  function toggle() {
    if (stopRef.current) stopRef.current()
    else void start()
  }

  return { listening, processing: pending > 0, error, toggle }
}
