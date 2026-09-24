"use client"

import { useEffect, useState } from "react"
import { trackMicrophone } from "@/components/orb"
import { MIC_ERRORS } from "../libs/recognition"

/**
 * Abre el micrófono elegido y devuelve su pista de audio.
 * Sin esa pista, Chrome a veces no le pasa audio al reconocimiento.
 */
export function useMicrophone(micId: string, enabled: boolean) {
  const [track, setTrack] = useState<MediaStreamTrack | null>(null)
  const [error, setError] = useState("")
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let stream: MediaStream | undefined
    let cancelled = false

    navigator.mediaDevices
      .getUserMedia({
        audio: {
          deviceId: micId ? { exact: micId } : undefined,
          echoCancellation: true,
          noiseSuppression: true
        }
      })
      .then((result) => {
        stream = result
        if (cancelled) return stream.getTracks().forEach((item) => item.stop())
        setError("")
        setTrack(stream.getAudioTracks()[0])
      })
      .catch((reason: Error) =>
        setError(
          MIC_ERRORS[reason.name] ?? "No pudimos abrir el micrófono. Reintenta."
        )
      )

    return () => {
      cancelled = true
      stream?.getTracks().forEach((item) => item.stop())
      setTrack(null)
    }
  }, [micId, enabled, attempt])

  useEffect(() => (track ? trackMicrophone(track) : undefined), [track])

  function retry() {
    setError("")
    setAttempt((value) => value + 1)
  }

  return { track, error, retry }
}
