"use client"

import { useSyncExternalStore } from "react"
import { SITE } from "@/config/site"

// Ajustes de voz de este navegador (voz, micrófono e idioma) en `localStorage`.

const KEYS = SITE.voice.storageKeys

type VoiceSetting = keyof typeof KEYS

/** Voz y micrófono vacíos = los del sistema. */
const DEFAULT_SETTINGS: Record<VoiceSetting, string> = {
  voice: "",
  mic: "",
  language: SITE.voice.defaultLanguage,
  echo: "on",
  noise: "on",
  gain: "on"
}

// Si el navegador no deja guardar (modo privado), se recuerdan en memoria.
const memory: Partial<Record<VoiceSetting, string>> = {}
// Quién quiere enterarse de los cambios (para `useSyncExternalStore`).
const listeners = new Set<() => void>()

/** Un ajuste de voz guardado, como `useState`, compartido entre dictado y llamada. */
export function useVoiceSetting(name: VoiceSetting) {
  const value = useSyncExternalStore(
    subscribe,
    () => readSetting(name),
    () => DEFAULT_SETTINGS[name]
  )

  return [value, (next: string) => writeSetting(name, next)] as const
}

/**
 * Lo que se le pide al micrófono elegido (lo usan el dictado, la llamada y el
 * asistente): cancelar el eco de los parlantes, quitar ruido y nivelar el
 * volumen, según Configuración → Escritorio.
 */
export function micConstraints(): MediaTrackConstraints {
  const micId = readSetting("mic")
  return {
    deviceId: micId ? { exact: micId } : undefined,
    echoCancellation: readSetting("echo") !== "off",
    noiseSuppression: readSetting("noise") !== "off",
    autoGainControl: readSetting("gain") !== "off"
  }
}

function readSetting(name: VoiceSetting): string {
  if (memory[name] !== undefined) return memory[name]
  try {
    return localStorage.getItem(KEYS[name]) ?? DEFAULT_SETTINGS[name]
  } catch {
    return DEFAULT_SETTINGS[name]
  }
}

function writeSetting(name: VoiceSetting, value: string): void {
  try {
    localStorage.setItem(KEYS[name], value)
  } catch {
    memory[name] = value
  }
  listeners.forEach((listener) => listener())
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  window.addEventListener("storage", onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener("storage", onChange)
  }
}
