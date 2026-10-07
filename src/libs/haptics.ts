import { useSyncExternalStore } from "react"
import AsyncStorage from "@react-native-async-storage/async-storage"
import * as Haptics from "expo-haptics"
import { IS_PHONE_OS } from "@/theme/platform"

/*
 * Vibración discreta en las acciones clave (enviar, detener, confirmar algo
 * que no se deshace). Se apaga en Configuración → General; el ajuste vive en
 * este equipo, como los de voz.
 */

const KEY = "mayo.haptics"

let enabled = true
const listeners = new Set<() => void>()

AsyncStorage.getItem(KEY)
  .then((saved) => {
    if (saved === null) return
    enabled = saved !== "off"
    listeners.forEach((listener) => listener())
  })
  .catch(() => {})

type Kind = "tap" | "select" | "success" | "warning"

/** Una vibración corta, si el teléfono la tiene y la persona no la apagó. */
export function haptic(kind: Kind = "tap"): void {
  if (!enabled || !IS_PHONE_OS) return
  const done =
    kind === "select"
      ? Haptics.selectionAsync()
      : kind === "success"
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : kind === "warning"
          ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
  done.catch(() => {})
}

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

/** El interruptor de Configuración, como `useState`. */
export function useHapticsSetting() {
  const value = useSyncExternalStore(subscribe, () => enabled)
  return [
    value,
    (next: boolean) => {
      enabled = next
      AsyncStorage.setItem(KEY, next ? "on" : "off").catch(() => {})
      listeners.forEach((listener) => listener())
      if (next) haptic("select")
    }
  ] as const
}
