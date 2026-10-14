import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionResultEvent
} from "expo-speech-recognition"
import { setLevel } from "@/components/orb/libs/voice-level"

/*
 * El reconocimiento de voz (expo-speech-recognition). Su módulo nativo no
 * viene en Expo Go: se carga si existe y, si no, la voz avisa que hace falta
 * la app completa (development build) en vez de cerrar la app.
 */

type Module =
  typeof import("expo-speech-recognition").ExpoSpeechRecognitionModule

let recognizer: Module | null = null
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  recognizer = require("expo-speech-recognition").ExpoSpeechRecognitionModule
} catch {
  recognizer = null
}

/** Hay reconocimiento de voz en este equipo. */
export function canRecognize(): boolean {
  try {
    return Boolean(recognizer?.isRecognitionAvailable())
  } catch {
    return false
  }
}

/** Pide permiso de micrófono y reconocimiento; `false` si no lo dan. */
export async function askMicrophone(): Promise<boolean> {
  if (!recognizer) return false
  const result = await recognizer.requestPermissionsAsync()
  return result.granted
}

export interface RecognitionEvents {
  onResult: (text: string, isFinal: boolean) => void
  onError: (code: string) => void
  onEnd: () => void
}

/** Empieza a escuchar; devuelve cómo pararlo. */
export function listen(
  language: string,
  { continuous }: { continuous: boolean },
  events: RecognitionEvents
): () => void {
  if (!recognizer) {
    events.onError("not-available")
    return () => {}
  }
  const subscriptions = [
    recognizer.addListener(
      "result",
      (event: ExpoSpeechRecognitionResultEvent) =>
        events.onResult(event.results[0]?.transcript ?? "", event.isFinal)
    ),
    recognizer.addListener("error", (event: ExpoSpeechRecognitionErrorEvent) =>
      events.onError(event.error)
    ),
    recognizer.addListener("end", () => events.onEnd()),
    // Para el orbe: de -2 a 10, y bajo 0 no se oye nada.
    recognizer.addListener("volumechange", ({ value }: { value: number }) =>
      setLevel("user", value / 10)
    )
  ]

  recognizer.start({
    lang: language,
    interimResults: true,
    continuous,
    addsPunctuation: true,
    volumeChangeEventOptions: { enabled: true, intervalMillis: 100 }
  })

  return () => {
    subscriptions.forEach((subscription) => subscription.remove())
    try {
      recognizer?.stop()
    } catch {}
  }
}

/** Mensaje en español para un error del reconocimiento. */
export function recognitionError(code: string): string {
  const messages: Record<string, string> = {
    "not-available":
      "La voz necesita la app completa: instálala con un development build (no funciona en Expo Go).",
    "not-allowed":
      "No hay permiso para usar el micrófono. Actívalo en Ajustes.",
    "service-not-allowed": "Este equipo no permite reconocer la voz.",
    "audio-capture": "No encontramos un micrófono.",
    network: "El reconocimiento de voz necesita internet. Revisa tu conexión.",
    "language-not-supported":
      "El reconocimiento de voz no entiende este idioma. Elige otro."
  }
  return messages[code] ?? "No pudimos escucharte. Reintenta."
}
