import { SITE } from "@/config/site"

// Ajustes de voz de este navegador (voz, micrófono e idioma) en `localStorage`.

const KEYS = SITE.voice.storageKeys

export type VoiceSetting = keyof typeof KEYS

/** Voz y micrófono vacíos = los del sistema. */
export const DEFAULT_SETTINGS: Record<VoiceSetting, string> = {
  voice: "",
  mic: "",
  language: SITE.voice.defaultLanguage
}

// Si el navegador no deja guardar (modo privado), se recuerdan en memoria.
const memory: Partial<Record<VoiceSetting, string>> = {}
// Quién quiere enterarse de los cambios (para `useSyncExternalStore`).
const listeners = new Set<() => void>()

export function readSetting(name: VoiceSetting): string {
  if (memory[name] !== undefined) return memory[name]
  try {
    return localStorage.getItem(KEYS[name]) ?? DEFAULT_SETTINGS[name]
  } catch {
    return DEFAULT_SETTINGS[name]
  }
}

export function writeSetting(name: VoiceSetting, value: string): void {
  try {
    localStorage.setItem(KEYS[name], value)
  } catch {
    memory[name] = value
  }
  listeners.forEach((listener) => listener())
}

export function subscribeSettings(onChange: () => void): () => void {
  listeners.add(onChange)
  window.addEventListener("storage", onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener("storage", onChange)
  }
}
