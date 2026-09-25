// Voces del navegador (Web Speech API): gratis y sin claves.

/*
 * Las voces llegan tarde ("voiceschanged"): se guardan aquí para `useSyncExternalStore`.
 * Algunos navegadores (Edge) repiten voces: se dejan únicas por `voiceURI`.
 */
let voices: SpeechSynthesisVoice[] = []
const EMPTY: SpeechSynthesisVoice[] = []

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window
}

export function subscribeVoices(onChange: () => void): () => void {
  if (!canSpeak()) return () => {}

  const update = () => {
    const unique = new Map(
      window.speechSynthesis.getVoices().map((voice) => [voice.voiceURI, voice])
    )
    voices = [...unique.values()].sort((a, b) => {
      const aSpanish = a.lang.startsWith("es") ? 0 : 1
      const bSpanish = b.lang.startsWith("es") ? 0 : 1
      return aSpanish - bSpanish || a.name.localeCompare(b.name)
    })
    onChange()
  }

  update()
  window.speechSynthesis.addEventListener("voiceschanged", update)
  return () =>
    window.speechSynthesis.removeEventListener("voiceschanged", update)
}

export function getVoices(): SpeechSynthesisVoice[] {
  return voices
}

export function getServerVoices(): SpeechSynthesisVoice[] {
  return EMPTY
}
