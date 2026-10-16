/** Una voz. Id: "browser:<voz>", "openai:nova", "elevenlabs:<id>" o "local:<voz>". */
export interface VoiceOption {
  id: string
  name: string
  /** "local": Piper en el escritorio (sin internet). */
  provider: "browser" | "openai" | "elevenlabs" | "local"
  description: string
  /** Muestra de audio (ElevenLabs la da gratis). */
  previewUrl?: string
}

export interface ReadAloud {
  speakingId: string | null
  error: string
  /** Lee esa respuesta; si ya sonaba, la calla. */
  toggle: (id: string, text: string) => void
  stop: () => void
}
