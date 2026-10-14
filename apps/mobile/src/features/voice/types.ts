// Copiado de may-o/src/features/voice/types.ts (scripts/sync-shared.mjs). No editar aquí.
/** Una voz. Id: "browser:<voz>", "openai:nova" o "elevenlabs:<id>". */
export interface VoiceOption {
  id: string
  name: string
  provider: "browser" | "openai" | "elevenlabs"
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
