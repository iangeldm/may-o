"use client"

import { useState } from "react"
import { speak, stopSpeaking } from "../libs/speaker"
import type { ReadAloud } from "../types"
import { useVoiceSetting } from "./use-voice-setting"

/** El botón "Leer en voz alta": qué respuesta suena y cómo leer o callar. */
export function useReadAloud(): ReadAloud {
  const [voiceId] = useVoiceSetting("voice")
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const [error, setError] = useState("")

  function stop() {
    stopSpeaking()
    setSpeakingId(null)
  }

  function toggle(id: string, text: string) {
    if (speakingId === id) return stop()

    setSpeakingId(id)
    setError("")
    speak(text, voiceId, (speechError) => {
      setSpeakingId((current) => (current === id ? null : current))
      if (speechError) setError(speechError)
    })
  }

  return { speakingId, error, toggle, stop }
}
