"use client"

import { useEffect, useRef, useState } from "react"
import { type Speaker, createSpeaker } from "../libs/speaker"
import { useVoiceSetting } from "./use-voice-setting"

/**
 * Lee en voz alta la respuesta mientras se escribe, frase por frase.
 * No lee la que ya estaba al abrir la llamada ni una interrumpida.
 */
export function useAnswerSpeaker(
  answer: { id: string; text: string } | undefined,
  busy: boolean
) {
  const [voiceId] = useVoiceSetting("voice")
  const [speaking, setSpeaking] = useState(false)
  const [error, setError] = useState("")

  const speakerRef = useRef<{ id: string; speaker: Speaker } | null>(null)
  const skipIdRef = useRef(answer?.id)

  useEffect(() => {
    if (!answer || answer.id === skipIdRef.current) return

    if (speakerRef.current?.id !== answer.id) {
      speakerRef.current?.speaker.stop()
      const speaker = createSpeaker(voiceId, {
        onStart: () => setSpeaking(true),
        onEnd: (reason) => {
          setSpeaking(false)
          if (reason) setError(reason)
        }
      })
      speakerRef.current = { id: answer.id, speaker }
    }

    const { speaker } = speakerRef.current
    if (busy) {
      speaker.add(answer.text)
    } else {
      speaker.finish(answer.text)
      skipIdRef.current = answer.id
    }
  }, [answer, busy, voiceId])

  useEffect(() => () => speakerRef.current?.speaker.stop(), [])

  function stop() {
    speakerRef.current?.speaker.stop()
    speakerRef.current = null
    skipIdRef.current = answer?.id
    setSpeaking(false)
  }

  return { speaking, error, clearError: () => setError(""), stop }
}
