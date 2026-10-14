// Copiado de may-o/src/features/voice/libs/recognition.ts (scripts/sync-shared.mjs). No editar aquí.
// Reconocimiento de voz del navegador: errores en español y cómo detectar el eco.

export const MIC_ERRORS: Record<string, string> = {
  NotAllowedError:
    "No hay permiso para usar el micrófono. Actívalo en el candado de la barra de direcciones.",
  NotFoundError: "No encontramos un micrófono conectado.",
  OverconstrainedError:
    "El micrófono elegido no está conectado. Elige otro en la lista.",
  NotReadableError: "Otra aplicación está usando el micrófono."
}

export const RECOGNITION_ERRORS: Record<string, string> = {
  "not-allowed": MIC_ERRORS.NotAllowedError,
  "service-not-allowed":
    "Este navegador no permite reconocer la voz. Prueba con Chrome o Edge.",
  "audio-capture": MIC_ERRORS.NotFoundError,
  network: "El reconocimiento de voz necesita internet. Revisa tu conexión.",
  "language-not-supported":
    "El reconocimiento de voz no entiende este idioma. Elige otro."
}

// Palabras que bastan para interrumpir a la IA.
const STOP_WORDS = [
  "para",
  "detente",
  "espera",
  "basta",
  "alto",
  "stop",
  "wait"
]

// "¡Hola, Qué tal!" → ["hola", "que", "tal"].
function toWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "") // quita las tildes
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
}

/**
 * Eres tú si dices sobre todo palabras que ella no dijo, o "para" / "espera".
 */
export function isUserTalking(heard: string, answer: string): boolean {
  const words = toWords(heard)
  const said = new Set(toWords(answer))
  const newWords = words.filter((word) => !said.has(word))

  if (words.length === 1) return STOP_WORDS.includes(newWords[0])
  return words.length >= 2 && newWords.length / words.length > 0.5
}

// Chrome y Edge; Safari con prefijo.
export function getRecognition() {
  if (typeof window === "undefined") return undefined
  return window.SpeechRecognition ?? window.webkitSpeechRecognition
}
