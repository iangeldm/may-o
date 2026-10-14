import { useSyncExternalStore } from "react"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { SITE } from "@/config/site"

/*
 * Ajustes de voz de este equipo (voz e idioma), como los guarda la web en
 * `localStorage`. Se leen al abrir la app y se comparten entre dictado,
 * llamada y "Leer en voz alta".
 */

const KEYS = SITE.voice.storageKeys
type VoiceSetting = keyof typeof KEYS

const values: Record<VoiceSetting, string> = {
  voice: "",
  mic: "",
  language: SITE.voice.defaultLanguage
}
const listeners = new Set<() => void>()

// Lo guardado se carga una vez y avisa a quien ya lo esté mostrando.
for (const name of Object.keys(KEYS) as VoiceSetting[]) {
  AsyncStorage.getItem(KEYS[name])
    .then((saved) => {
      if (saved === null) return
      values[name] = saved
      listeners.forEach((listener) => listener())
    })
    .catch(() => {})
}

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

/** Un ajuste de voz guardado, como `useState`. */
export function useVoiceSetting(name: VoiceSetting) {
  const value = useSyncExternalStore(subscribe, () => values[name])
  return [
    value,
    (next: string) => {
      values[name] = next
      AsyncStorage.setItem(KEYS[name], next).catch(() => {})
      listeners.forEach((listener) => listener())
    }
  ] as const
}
