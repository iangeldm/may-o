"use client"

import { useSyncExternalStore } from "react"
import {
  DEFAULT_SETTINGS,
  type VoiceSetting,
  readSetting,
  subscribeSettings,
  writeSetting
} from "../libs/settings"

/** Un ajuste de voz guardado, como `useState`, compartido entre dictado y llamada. */
export function useVoiceSetting(name: VoiceSetting) {
  const value = useSyncExternalStore(
    subscribeSettings,
    () => readSetting(name),
    () => DEFAULT_SETTINGS[name]
  )

  return [value, (next: string) => writeSetting(name, next)] as const
}
