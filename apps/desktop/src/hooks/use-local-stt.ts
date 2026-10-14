"use client"

import { useSyncExternalStore } from "react"
import { hasLocalStt } from "@/libs/audio/local-stt"

const subscribe = () => () => {}

/** `true` en el escritorio (whisper local); `false` en el servidor y en la web. */
export function useLocalStt(): boolean {
  return useSyncExternalStore(subscribe, hasLocalStt, () => false)
}
